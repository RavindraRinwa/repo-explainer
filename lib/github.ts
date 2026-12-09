import type { TreeEntry } from "./types";

export class HttpError extends Error {
  constructor(
    message: string,
    public status = 500,
  ) {
    super(message);
  }
}

const headers = (): Record<string, string> => ({
  Accept: "application/vnd.github+json",
  ...(process.env.GITHUB_TOKEN
    ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
    : {}),
});

async function gh(path: string) {
  const r = await fetch(`https://api.github.com${path}`, {
    headers: headers(),
    cache: "no-store",
  });
  if (r.status === 404)
    throw new HttpError("Repo or file not found. It may be private.", 404);
  if (r.status === 403 || r.status === 429)
    throw new HttpError(
      "GitHub rate limit reached. Set GITHUB_TOKEN or try again later.",
      429,
    );
  if (!r.ok) throw new HttpError(`GitHub error ${r.status}`, 502);
  return r.json();
}

const b64 = (s: string) => Buffer.from(s, "base64").toString("utf8");

export async function fetchRepoMeta(owner: string, repo: string) {
  const j = await gh(`/repos/${owner}/${repo}`);
  return {
    branch: j.default_branch as string,
    description: (j.description ?? null) as string | null,
    stars: (j.stargazers_count ?? 0) as number,
  };
}

// Skip noise: dependencies, build output, binaries, lockfiles, big files.
const SKIP =
  /(^|\/)(node_modules|dist|build|\.next|vendor|\.git)\/|\.(lock|png|jpe?g|gif|svg|ico|woff2?|ttf|eot|pdf|zip|mp4|map)$|\.min\.js$|package-lock\.json$|pnpm-lock\.yaml$/i;

export async function fetchTree(
  owner: string,
  repo: string,
  branch: string,
): Promise<TreeEntry[]> {
  const j = await gh(
    `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
  );
  return (j.tree as any[])
    .filter(
      (f) => f.type === "blob" && !SKIP.test(f.path) && (f.size ?? 0) < 100_000,
    )
    .slice(0, 3000)
    .map((f) => ({ path: f.path as string, size: (f.size ?? 0) as number }));
}

export async function fetchLanguages(
  owner: string,
  repo: string,
): Promise<Record<string, number>> {
  return gh(`/repos/${owner}/${repo}/languages`);
}

export async function fetchReadme(
  owner: string,
  repo: string,
): Promise<string> {
  const j = await gh(`/repos/${owner}/${repo}/readme`);
  return b64(j.content ?? "").slice(0, 20_000);
}

export async function fetchFile(
  owner: string,
  repo: string,
  path: string,
): Promise<string> {
  const enc = path.split("/").map(encodeURIComponent).join("/");
  const j = await gh(`/repos/${owner}/${repo}/contents/${enc}`);
  if (Array.isArray(j) || j.type !== "file" || !j.content)
    throw new HttpError("Not a readable file", 400);
  return b64(j.content);
}

// Raw file download. Unlike the REST contents API this is not counted against the
// GitHub API rate limit, which matters when indexing many files. Public repos only.
export async function fetchRaw(
  owner: string,
  repo: string,
  branch: string,
  path: string,
): Promise<string> {
  const enc = (s: string) => s.split("/").map(encodeURIComponent).join("/");
  const r = await fetch(
    `https://raw.githubusercontent.com/${owner}/${repo}/${enc(branch)}/${enc(path)}`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!r.ok) throw new HttpError(`Raw fetch failed (${r.status})`, r.status);
  return r.text();
}
