import { fetchLanguages, fetchReadme, fetchRepoMeta, fetchTree } from "./github";
import { detectEntryPoints, detectStack, loadDeps } from "./deps";
import type { RepoData } from "./types";

// Per-instance cache. Vercel is serverless, so this is only an optimisation:
// a miss just means we re-fetch from GitHub. Nothing depends on it.
const store = new Map<string, { at: number; data: RepoData }>();
const TTL = 10 * 60 * 1000;

export async function getRepoData(owner: string, repo: string): Promise<RepoData> {
  const key = `${owner}/${repo}`.toLowerCase();
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;

  const meta = await fetchRepoMeta(owner, repo);
  const [tree, languages, readme] = await Promise.all([
    fetchTree(owner, repo, meta.branch),
    fetchLanguages(owner, repo).catch(() => ({})),
    fetchReadme(owner, repo).catch(() => ""),
  ]);
  const deps = await loadDeps(owner, repo, tree);

  const data: RepoData = {
    owner, repo, ...meta, tree, readme, languages, deps,
    stack: detectStack(deps),
    entryPoints: detectEntryPoints(tree),
  };
  store.set(key, { at: Date.now(), data });
  return data;
}
