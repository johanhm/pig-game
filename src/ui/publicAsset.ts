/** Vite rewrites imported assets, but public/ paths in authored data need the deployment base. */
export function publicAsset(path: string): string {
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, "")}`;
}
