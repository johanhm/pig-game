/** Reuse only a completed, same-workflow, same-repository push whose exact
 * immutable SHA passed every required job. A cache miss or API failure is
 * never a quality-gate success: the caller runs the complete test matrix. */
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const commitPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const repositoryPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const workflowPath = ".github/workflows/ci.yml";
const maxValidationAgeMs = 24 * 60 * 60 * 1000;
const bases = ["root", "pages"];
const shards = [1, 2, 3, 4, 5, 6, "physical-walk", "full-campaign"];
export const requiredJobs = [
  "Verify",
  ...bases.map((target) => `Build (${target})`),
  ...bases.flatMap((target) => shards.map((shard) => `Browser (${target}, ${shard})`)),
];

const positiveId = (id) => Number.isSafeInteger(id) && id > 0;
export function isTrustedRun(run, expected) {
  return (
    positiveId(run?.id) &&
    run.id !== expected.currentRun &&
    run.head_sha === expected.sha &&
    run.event === "push" &&
    run.status === "completed" &&
    run.conclusion === "success" &&
    Number.isFinite(Date.parse(run.updated_at)) &&
    Date.parse(run.updated_at) <= expected.now &&
    expected.now - Date.parse(run.updated_at) <= maxValidationAgeMs &&
    run.workflow_id === expected.workflowId &&
    typeof run.path === "string" &&
    run.path.split("@")[0] === workflowPath &&
    run.repository?.id === expected.repositoryId &&
    run.head_repository?.id === expected.repositoryId &&
    run.repository?.full_name === expected.repository &&
    run.head_repository?.full_name === expected.repository
  );
}
export function validatedJobs(jobs, run) {
  if (!Array.isArray(jobs)) return false;
  return requiredJobs.every((name) => {
    const matching = jobs.filter((job) => job.name === name);
    return (
      matching.length === 1 &&
      matching[0].status === "completed" &&
      matching[0].conclusion === "success" &&
      (!run || (matching[0].run_id === run.id && matching[0].head_sha === run.head_sha))
    );
  });
}
export function validatedArtifacts(artifacts, run) {
  if (!Array.isArray(artifacts)) return false;
  return bases.every((base) => {
    const matching = artifacts.filter((artifact) => artifact.name === `production-${base}`);
    return (
      matching.length === 1 &&
      matching[0].expired === false &&
      positiveId(matching[0].id) &&
      matching[0].size_in_bytes > 0 &&
      (!run ||
        (/^sha256:[a-f0-9]{64}$/.test(matching[0].digest ?? "") &&
          matching[0].workflow_run?.id === run.id &&
          matching[0].workflow_run?.head_sha === run.head_sha &&
          matching[0].workflow_run?.repository_id === run.repository.id &&
          matching[0].workflow_run?.head_repository_id === run.head_repository.id))
    );
  });
}
export async function findReusableRun({
  apiUrl,
  repository,
  repositoryId,
  sha,
  currentRun,
  token,
  fetcher = globalThis.fetch,
  now = Date.now(),
}) {
  if (
    !commitPattern.test(sha ?? "") ||
    !repositoryPattern.test(repository ?? "") ||
    !positiveId(repositoryId) ||
    !positiveId(currentRun) ||
    !token
  )
    return null;
  let base;
  try {
    base = new URL(apiUrl);
  } catch {
    return null;
  }
  if (base.protocol !== "https:" || base.username || base.password) return null;
  const root = `${base.href.replace(/\/$/, "")}/repos/${repository}`;
  async function get(suffix) {
    const response = await fetcher(`${root}${suffix}`, {
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw Error(`GitHub Actions lookup HTTP ${response.status}`);
    return response.json();
  }
  try {
    const workflow = await get("/actions/workflows/ci.yml");
    if (!positiveId(workflow.id) || workflow.path !== workflowPath) return null;
    const expected = { sha, repository, repositoryId, currentRun, workflowId: workflow.id, now };
    const listing = await get(
      `/actions/workflows/${workflow.id}/runs?event=push&status=success&head_sha=${sha}&per_page=30`,
    );
    if (!Array.isArray(listing.workflow_runs)) return null;
    // Avoid unbounded polling. Only completed immutable runs may be reused;
    // racing, ambiguous, expired or unsuccessful evidence takes the full path.
    for (const run of listing.workflow_runs
      .filter((run) => isTrustedRun(run, expected))
      .slice(0, 5)) {
      const jobs = await get(`/actions/runs/${run.id}/jobs?filter=latest&per_page=100`);
      if (jobs.total_count !== jobs.jobs?.length || !validatedJobs(jobs.jobs, run)) continue;
      const artifacts = await get(`/actions/runs/${run.id}/artifacts?per_page=100`);
      if (
        artifacts.total_count !== artifacts.artifacts?.length ||
        !validatedArtifacts(artifacts.artifacts, run)
      )
        continue;
      return {
        runId: run.id,
        artifactId: artifacts.artifacts.find((artifact) => artifact.name === "production-pages").id,
      };
    }
  } catch (error) {
    // API errors are an optimization miss, not permission to bypass tests.
    console.warn(
      `CI reuse unavailable: ${error instanceof Error ? error.message : "lookup failed"}`,
    );
  }
  return null;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const run = await findReusableRun({
    apiUrl: process.env.GITHUB_API_URL,
    repository: process.env.GITHUB_REPOSITORY,
    repositoryId: Number(process.env.GITHUB_REPOSITORY_ID),
    sha: process.env.GITHUB_SHA,
    currentRun: Number(process.env.GITHUB_RUN_ID),
    token: process.env.GITHUB_TOKEN,
  });
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `run_id=${run?.runId ?? ""}\nartifact_id=${run?.artifactId ?? ""}\n`,
  );
  console.log(
    run
      ? `Reusing complete exact-SHA validation from Actions run ${run.runId}, artifact ${run.artifactId}`
      : "No complete verified exact-SHA artifact; running every quality gate.",
  );
}
