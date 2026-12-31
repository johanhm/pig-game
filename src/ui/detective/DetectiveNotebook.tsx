import { useId, useState } from "react";
import type {
  DeductionIssue,
  DeductionSubmission,
  EvidenceKind,
  getNotebook,
} from "../../domain/detective";
import { GameIcon, type GameIconName } from "../art";
import "./detective.css";

export type DetectiveNotebookView = ReturnType<typeof getNotebook>;
export interface DetectiveNotebookProps {
  notebook: DetectiveNotebookView;
  issues: readonly DeductionIssue[];
  onSubmit: (submission: DeductionSubmission) => void;
  getHint: (questionId: string, level: 0 | 1 | 2) => string | null;
  onClose?: () => void;
  /** In GameModal, use its one bounded scroll and persistent header. */
  embedded?: boolean;
}

type EvidenceView = DetectiveNotebookView["evidence"][number];
type StageView = NonNullable<DetectiveNotebookView["stage"]>;
type Tab = "mission" | "facts" | "suspects" | "timeline" | "hypothesis";
type Draft = { optionId: string; evidenceIds: string[] };
const emptyDraft: Draft = { optionId: "", evidenceIds: [] };
const tabs: readonly { id: Tab; label: string; icon: GameIconName }[] = [
  { id: "mission", label: "Uppdrag", icon: "detective.tab.mission" },
  { id: "facts", label: "Fynd", icon: "detective.tab.evidence" },
  { id: "suspects", label: "Misstänkta", icon: "detective.tab.people" },
  { id: "timeline", label: "Tidslinje", icon: "detective.evidence.timeline" },
  { id: "hypothesis", label: "Hypotes", icon: "detective.tab.deductions" },
];
const kindLabels: Record<EvidenceKind, string> = {
  physical: "Fysiskt fynd",
  witness: "Vittnesmål",
  document: "Dokument",
  observation: "Iakttagelse",
};
const kindIcons: Record<EvidenceKind, GameIconName> = {
  physical: "detective.evidence.physical",
  witness: "detective.evidence.statement",
  document: "detective.evidence.document",
  observation: "detective.evidence.observation",
};

function EvidenceCard({ card }: { card: EvidenceView }) {
  return (
    <article className="detective-card">
      <div className="detective-card-meta">
        <GameIcon name={kindIcons[card.kind]} size={23} /> {kindLabels[card.kind]}
        {card.time && <span> · {card.time}</span>}
      </div>
      <h3>{card.title}</h3>
      <p>{card.text}</p>
      <small>{card.location}</small>
    </article>
  );
}
function filterEvidence(cards: readonly EvidenceView[], search: string): EvidenceView[] {
  const term = search.trim().toLocaleLowerCase("sv-SE");
  if (!term) return [...cards];
  return cards.filter((card) =>
    [card.title, card.text, card.location, kindLabels[card.kind]].some((value) =>
      value.toLocaleLowerCase("sv-SE").includes(term),
    ),
  );
}
function SearchEvidence({
  value,
  onChange,
  label = "Sök bland fynd",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  return (
    <label className="detective-search">
      <span>
        <GameIcon name="detective.search" size={17} /> {label}
      </span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        placeholder="Titel, plats eller ord…"
      />
    </label>
  );
}
function Facts({ evidence }: { evidence: readonly EvidenceView[] }) {
  const [search, setSearch] = useState("");
  const shown = filterEvidence(evidence, search);
  return (
    <section aria-label="Insamlade fynd">
      <p>
        Läs vad du faktiskt har sett och hört. Ett vittnesmål är en uppgift, inte automatiskt ett
        bevis.
      </p>
      <SearchEvidence value={search} onChange={setSearch} />
      <p className="detective-count" role="status">
        {shown.length} av {evidence.length} fynd
      </p>
      {shown.length === 0 ? (
        <p>
          {evidence.length === 0
            ? "Anteckningsboken är tom. Undersök omgivningen eller prata med ett vittne."
            : "Inga fynd matchar sökningen."}
        </p>
      ) : (
        <div className="detective-card-list">
          {shown.map((card) => (
            <EvidenceCard key={card.id} card={card} />
          ))}
        </div>
      )}
    </section>
  );
}
function Suspects({ stage, evidence }: { stage: StageView; evidence: readonly EvidenceView[] }) {
  const suspects = stage.questions.find((question) => question.id === "who");
  const witnesses = evidence.filter((card) => card.kind === "witness");
  return (
    <section aria-label="Misstänkta och vittnen">
      <h3>Vilka kan vara inblandade?</h3>
      {suspects ? (
        <ul className="detective-suspects">
          {suspects.options.map((option) => (
            <li key={option.id}>
              <strong>{option.label}</strong>
              <span>Pröva berättelsen mot fynden.</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          Ingen person behöver pekas ut i den här utredningen ännu. Börja med vad vittnena faktiskt
          har sett och hört.
        </p>
      )}
      <h3>Insamlade vittnesmål</h3>
      {witnesses.length ? (
        <div className="detective-card-list">
          {witnesses.map((card) => (
            <EvidenceCard key={card.id} card={card} />
          ))}
        </div>
      ) : (
        <p>Inga vittnesmål ännu.</p>
      )}
    </section>
  );
}
function Timeline({ evidence }: { evidence: readonly EvidenceView[] }) {
  const dated = evidence
    .filter((card) => card.time)
    .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  const undated = evidence.length - dated.length;
  return (
    <section aria-label="Tidslinje över kända händelser">
      <p>Endast tider från dina insamlade fynd visas här. Jämför när något faktiskt hände.</p>
      {dated.length ? (
        <ol className="detective-timeline">
          {dated.map((card) => (
            <li key={card.id}>
              <time>{card.time}</time>
              <EvidenceCard card={card} />
            </li>
          ))}
        </ol>
      ) : (
        <p>Du har ännu inga daterade uppgifter.</p>
      )}
      {undated > 0 && (
        <p className="detective-count">{undated} fynd utan säker tid finns under Fynd.</p>
      )}
    </section>
  );
}

function Hypothesis({
  stage,
  evidence,
  issues,
  onSubmit,
  getHint,
}: {
  stage: StageView;
  evidence: readonly EvidenceView[];
  issues: readonly DeductionIssue[];
  onSubmit: DetectiveNotebookProps["onSubmit"];
  getHint: DetectiveNotebookProps["getHint"];
}) {
  const inputId = useId();
  const [draft, setDraft] = useState<Record<string, Draft>>({});
  const [questionId, setQuestionId] = useState(stage.questions[0]?.id ?? "");
  const [hints, setHints] = useState<Record<string, string[]>>({});
  const [search, setSearch] = useState("");
  const question = stage.questions.find((entry) => entry.id === questionId) ?? stage.questions[0];
  if (!question) return <p>Det finns inga frågor för den här utredningen.</p>;
  const selected = draft[question.id] ?? emptyDraft;
  const knownIds = new Set(evidence.map((card) => card.id));
  const selectedIds = selected.evidenceIds.filter((id) => knownIds.has(id));
  const selectedHintLines = hints[question.id] ?? [];
  const shown = filterEvidence(evidence, search);
  const answerCount = stage.questions.filter((q) => draft[q.id]?.optionId).length;
  const activeIssues = issues.filter(
    (issue) => issue.questionId === question.id || !issue.questionId,
  );
  function updateDraft(patch: Partial<Draft>) {
    const id = question?.id;
    if (!id) return;
    setDraft((old) => ({ ...old, [id]: { ...(old[id] ?? emptyDraft), ...patch } }));
  }
  function submit() {
    onSubmit({
      stageId: stage.id,
      answers: stage.questions.flatMap((q) => {
        const entry = draft[q.id];
        return entry?.optionId
          ? [
              {
                questionId: q.id,
                optionId: entry.optionId,
                evidenceIds: entry.evidenceIds.filter((id) => knownIds.has(id)),
              },
            ]
          : [];
      }),
    });
  }
  function showNextHint() {
    const level = selectedHintLines.length;
    if (level > 2 || !question) return;
    const hint = getHint(question.id, level as 0 | 1 | 2);
    if (hint !== null)
      setHints((old) => ({ ...old, [question.id]: [...(old[question.id] ?? []), hint] }));
  }
  return (
    <section aria-label="Bygg din hypotes">
      <p>
        Välj ett svar och de insamlade fynd som styrker det. Gissa inte bara rätt; visa varför din
        teori håller.
      </p>
      <nav aria-label="Frågor" className="detective-question-nav">
        {stage.questions.map((q, index) => (
          <button
            key={q.id}
            data-question-id={q.id}
            type="button"
            aria-current={question.id === q.id ? "step" : undefined}
            onClick={() => {
              setQuestionId(q.id);
              setSearch("");
            }}
          >
            {index + 1}. {q.prompt}
            {draft[q.id]?.optionId && <span className="detective-answered"> · Svar valt</span>}
            {issues.some((issue) => issue.questionId === q.id) && (
              <span className="detective-review"> · Granska</span>
            )}
          </button>
        ))}
      </nav>
      <p className="detective-count">
        {answerCount} av {stage.questions.length} frågor besvarade
      </p>
      <fieldset className="detective-options">
        <legend>{question.prompt}</legend>
        {question.options.map((option) => (
          <label key={option.id} className="detective-choice">
            <input
              type="radio"
              data-option-id={option.id}
              name={`${inputId}-${question.id}`}
              value={option.id}
              checked={selected.optionId === option.id}
              onChange={() => updateDraft({ optionId: option.id })}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="detective-proof">
        <legend>Vad styrker ditt svar?</legend>
        <p className="detective-count" role="status">
          {selectedIds.length} belägg valda
        </p>
        {selectedIds.length > 0 && (
          <div className="detective-picked" aria-label="Valda belägg">
            {selectedIds.map((id) => (
              <button
                key={id}
                type="button"
                aria-label={`Ta bort ${evidence.find((card) => card.id === id)?.title ?? id}`}
                onClick={() =>
                  updateDraft({ evidenceIds: selectedIds.filter((chosen) => chosen !== id) })
                }
              >
                {evidence.find((card) => card.id === id)?.title} <span aria-hidden="true">×</span>
              </button>
            ))}
          </div>
        )}
        <SearchEvidence value={search} onChange={setSearch} label="Hitta belägg" />
        {shown.length ? (
          <div className="detective-proof-list">
            {shown.map((card) => (
              <label className="detective-choice detective-proof-choice" key={card.id}>
                <input
                  type="checkbox"
                  data-evidence-id={card.id}
                  checked={selectedIds.includes(card.id)}
                  onChange={(event) =>
                    updateDraft({
                      evidenceIds: event.currentTarget.checked
                        ? [...selectedIds, card.id]
                        : selectedIds.filter((id) => id !== card.id),
                    })
                  }
                />
                <span>
                  <strong>{card.title}</strong>
                  <small>
                    {kindLabels[card.kind]} · {card.location}
                  </small>
                  <span>{card.text}</span>
                </span>
              </label>
            ))}
          </div>
        ) : (
          <p>
            {evidence.length ? "Inga fynd matchar sökningen." : "Hitta ledtrådar i världen först."}
          </p>
        )}
      </fieldset>
      {activeIssues.length > 0 && (
        <div className="detective-feedback" role="alert">
          <h3>Utredningen är inte klar</h3>
          {activeIssues.map((issue, index) => (
            <p key={`${issue.questionId}-${issue.kind}-${index}`}>
              <strong>
                {issue.kind === "missing-proof"
                  ? "Fler belägg behövs: "
                  : issue.kind === "wrong-answer"
                    ? "Pröva en annan slutsats: "
                    : "Kontrollera: "}
              </strong>
              {issue.feedback}
            </p>
          ))}
        </div>
      )}
      <section className="detective-hints" aria-label="Frivilliga ledtrådar">
        <h3>
          <GameIcon name="detective.hint" size={20} /> Fastnat?
        </h3>
        <p>Be om hjälp stegvis. Sista ledtråden kan avslöja slutsatsen.</p>
        {selectedHintLines.length > 0 && (
          <ol>
            {selectedHintLines.map((hint, index) => (
              <li key={index}>{hint}</li>
            ))}
          </ol>
        )}
        <button type="button" disabled={selectedHintLines.length >= 3} onClick={showNextHint}>
          {selectedHintLines.length === 2
            ? "Visa tydlig förklaring"
            : selectedHintLines.length >= 3
              ? "Alla ledtrådar visade"
              : "Ge mig en ledtråd"}
        </button>
      </section>
      <button className="detective-submit" type="button" onClick={submit}>
        <GameIcon name="detective.deduction.submit" size={22} /> Pröva hela hypotesen
      </button>
    </section>
  );
}
function ActiveNotebook({
  notebook,
  issues,
  onSubmit,
  getHint,
}: Omit<DetectiveNotebookProps, "onClose"> & {
  notebook: DetectiveNotebookView & { stage: StageView };
}) {
  const [tab, setTab] = useState<Tab>("facts");
  return (
    <>
      <nav aria-label="Anteckningsbokens delar" className="detective-tabs">
        {tabs.map((item) => (
          <button
            type="button"
            key={item.id}
            aria-current={item.id === tab ? "page" : undefined}
            onClick={() => setTab(item.id)}
          >
            <GameIcon name={item.icon} size={23} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
      <div hidden={tab !== "mission"}>
        <section className="detective-mission" aria-label="Aktivt uppdrag">
          <div className="detective-mission-heading">
            <GameIcon name="detective.tab.mission" size={32} />
            <div>
              <p>Aktiv delutredning</p>
              <h3>{notebook.stage.name}</h3>
            </div>
          </div>
          <p>{notebook.stage.intro}</p>
          <p className="detective-objective">
            <strong>Vad behöver du göra?</strong> {notebook.stage.objective}
          </p>
          <div className="detective-mission-progress">
            <GameIcon name="detective.case.done" size={28} />
            <div>
              <strong>{notebook.completedStageIds.length} av 6 delutredningar lösta</strong>
              <progress
                max={6}
                value={notebook.completedStageIds.length}
                aria-label="Lösta delutredningar"
              />
            </div>
          </div>
          <p className="detective-count">{notebook.evidence.length} insamlade fynd</p>
          <button type="button" onClick={() => setTab("facts")}>
            <GameIcon name="detective.tab.evidence" size={21} /> Läs fynden
          </button>
          <button type="button" onClick={() => setTab("hypothesis")}>
            <GameIcon name="detective.tab.deductions" size={21} /> Pröva en hypotes
          </button>
        </section>
      </div>
      <div hidden={tab !== "facts"}>
        <Facts evidence={notebook.evidence} />
      </div>
      <div hidden={tab !== "suspects"}>
        <Suspects stage={notebook.stage} evidence={notebook.evidence} />
      </div>
      <div hidden={tab !== "timeline"}>
        <Timeline evidence={notebook.evidence} />
      </div>
      <div hidden={tab !== "hypothesis"}>
        <Hypothesis
          stage={notebook.stage}
          evidence={notebook.evidence}
          issues={issues}
          onSubmit={onSubmit}
          getHint={getHint}
        />
      </div>
    </>
  );
}
export function DetectiveNotebook({
  notebook,
  issues,
  onSubmit,
  getHint,
  onClose,
  embedded = false,
}: DetectiveNotebookProps) {
  const titleId = useId();
  const stage = notebook.stage;
  return (
    <section
      className={`detective-notebook${embedded ? " detective-notebook--embedded" : ""}`}
      aria-labelledby={titleId}
      onKeyDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <header className="detective-header">
        <div>
          <p className="detective-kicker">
            <GameIcon name="detective.notebook" size={23} /> Detektivens anteckningsbok
          </p>
          <h2 id={titleId}>{stage?.name ?? "Utredningen är avslutad"}</h2>
        </div>
        {onClose && (
          <button className="detective-close" type="button" onClick={onClose}>
            Stäng <GameIcon name="menu.close" size={20} />
          </button>
        )}
      </header>
      <p>{stage?.intro ?? "Alla fall är lösta. Du kan läsa dina tidigare fynd."}</p>
      {stage && (
        <p className="detective-objective">
          <strong>Uppdrag:</strong> {stage.objective}
        </p>
      )}
      <p className="detective-count">
        {notebook.completedStageIds.length} av 6 delutredningar lösta · {notebook.evidence.length}{" "}
        fynd · {notebook.attempts} hypotesförsök
      </p>
      {stage ? (
        <ActiveNotebook
          key={stage.id}
          notebook={{ ...notebook, stage }}
          issues={issues}
          onSubmit={onSubmit}
          getHint={getHint}
        />
      ) : (
        <Facts evidence={notebook.evidence} />
      )}
    </section>
  );
}
