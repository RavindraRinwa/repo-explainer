import { fetchRaw } from "./github";
import { embedTexts } from "./gemini";
import { isSafePath } from "./parse";
import type { RepoData } from "./types";

// ---- Tunables -------------------------------------------------------------
const MAX_FILES = 150; // files considered for the index
const MAX_CHUNKS = 500; // hard cap on embedded chunks per repo
const MAX_FILE_BYTES = 60_000; // skip very large files
const GROUP = 12; // files fetched + embedded per step (each step is atomic)
const BUILD_BUDGET_MS = 25_000; // max time one search call may spend building the index
const TTL = 30 * 60 * 1000;
const MAX_REPOS = 4; // repos kept in memory per instance
const TOP_K = 3;
const MAX_PER_FILE = 2; // keep results diverse

const CHUNK_MAX_LINES = 60;
const CHUNK_SOFT_LINES = 35; // after this many lines, prefer to break at a blank line
const CHUNK_MAX_CHARS = 2000;
const CHUNK_OVERLAP = 8;
const LINE_CLIP = 240;

// ---- Types ----------------------------------------------------------------
export type Chunk = { path: string; start: number; end: number; text: string }; // 1-based inclusive lines
export type Hit = Chunk & { score: number };

type State = {
  at: number;
  files: string[];
  eligible: number; // eligible files before the MAX_FILES cut
  next: number; // cursor into files
  skipped: number; // files that could not be fetched / were binary
  capped: boolean; // stopped because MAX_CHUNKS was reached
  chunks: Chunk[];
  vecs: Float32Array[];
  error?: string;
  building?: Promise<void>;
};

export type SearchResult = { hits: Hit[]; coverage: string; warning?: string };

// ---- File selection -------------------------------------------------------
const CODE =
  /\.(ts|tsx|js|jsx|mjs|cjs|py|java|go|rs|c|h|cpp|cc|hpp|cs|rb|php|swift|kt|scala|vue|svelte|sql|sh|lua|dart|ex|exs)$/i;
const DOC = /\.(md|mdx|ya?ml|toml)$/i;
const TESTISH =
  /(^|\/)(tests?|__tests__|spec|e2e|fixtures?|__snapshots__|mocks?)\/|\.(test|spec)\.[a-z]+$/i;

export function selectFiles(tree: { path: string; size: number }[]): {
  files: string[];
  eligible: number;
} {
  const ok = tree.filter(
    (f) =>
      f.size > 0 &&
      f.size <= MAX_FILE_BYTES &&
      isSafePath(f.path) &&
      (CODE.test(f.path) || DOC.test(f.path)),
  );
  const rank = (p: string) => (CODE.test(p) ? (TESTISH.test(p) ? 1 : 0) : 2); // app code, then tests, then docs/config
  const depth = (p: string) => p.split("/").length;
  const sorted = [...ok].sort(
    (a, b) =>
      rank(a.path) - rank(b.path) ||
      depth(a.path) - depth(b.path) ||
      a.path.localeCompare(b.path),
  );
  return {
    files: sorted.slice(0, MAX_FILES).map((f) => f.path),
    eligible: ok.length,
  };
}

// ---- Chunking -------------------------------------------------------------
export function chunkFile(path: string, content: string): Chunk[] {
  const lines = content
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => (l.length > LINE_CLIP ? l.slice(0, LINE_CLIP) + "…" : l));
  const out: Chunk[] = [];
  let start = 0;
  while (start < lines.length) {
    let end = start; // exclusive
    let chars = 0;
    while (
      end < lines.length &&
      end - start < CHUNK_MAX_LINES &&
      chars + lines[end].length + 1 <= CHUNK_MAX_CHARS
    ) {
      chars += lines[end].length + 1;
      end++;
      if (
        end - start >= CHUNK_SOFT_LINES &&
        end < lines.length &&
        lines[end].trim() === ""
      )
        break; // clean boundary
    }
    if (end === start) end = start + 1; // a single over-long line still makes progress
    const text = lines.slice(start, end).join("\n");
    if (text.replace(/\s/g, "").length >= 40)
      out.push({ path, start: start + 1, end, text });
    if (end >= lines.length) break;
    start = Math.max(end - CHUNK_OVERLAP, start + 1);
  }
  return out;
}

const embedInput = (c: Chunk) => `File: ${c.path}\n${c.text}`;

// ---- Ranking --------------------------------------------------------------
export function rank(
  query: Float32Array,
  vecs: Float32Array[],
  chunks: Chunk[],
  k = TOP_K,
): Hit[] {
  const scored = chunks.map((c, i) => {
    const v = vecs[i];
    let dot = 0;
    for (let j = 0; j < v.length && j < query.length; j++)
      dot += v[j] * query[j];
    return { ...c, score: dot };
  });
  scored.sort((a, b) => b.score - a.score);
  const perFile = new Map<string, number>();
  const out: Hit[] = [];
  for (const h of scored) {
    const n = perFile.get(h.path) ?? 0;
    if (n >= MAX_PER_FILE) continue;
    perFile.set(h.path, n + 1);
    out.push(h);
    if (out.length >= k) break;
  }
  return out;
}

// ---- Index store (per serverless instance; a miss just rebuilds) ----------
const store = new Map<string, State>();

function getState(r: RepoData): State {
  const key = `${r.owner}/${r.repo}`.toLowerCase();
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit;
  const { files, eligible } = selectFiles(r.tree);
  const s: State = {
    at: Date.now(),
    files,
    eligible,
    next: 0,
    skipped: 0,
    capped: false,
    chunks: [],
    vecs: [],
  };
  store.delete(key);
  store.set(key, s);
  while (store.size > MAX_REPOS)
    store.delete(store.keys().next().value as string);
  return s;
}

const isComplete = (s: State) => s.capped || s.next >= s.files.length;

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (x: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

// Processes whole groups of files until done or out of time. Each group is appended
// only after its embeddings succeed, so a failure leaves the index consistent and the
// next call resumes at the same group.
async function advance(s: State, r: RepoData, deadline: number) {
  while (!isComplete(s) && Date.now() < deadline) {
    const group = s.files.slice(s.next, s.next + GROUP);
    const texts = await mapLimit(group, 12, (p) =>
      fetchRaw(r.owner, r.repo, r.branch, p).catch(() => null),
    );

    const fresh: Chunk[] = [];
    let skipped = 0;
    group.forEach((p, i) => {
      const t = texts[i];
      if (t == null || t.includes("\u0000")) skipped++;
      else fresh.push(...chunkFile(p, t));
    });

    const room = MAX_CHUNKS - s.chunks.length;
    const take = fresh.slice(0, room);
    if (take.length) {
      const vecs = await embedTexts(take.map(embedInput), "doc"); // may throw: nothing below runs
      s.chunks.push(...take);
      s.vecs.push(...vecs);
    }
    s.skipped += skipped;
    s.next += group.length;
    s.at = Date.now();
    if (take.length < fresh.length) s.capped = true;
  }
}

async function ensureIndex(
  s: State,
  r: RepoData,
  emit?: (msg: string) => void,
) {
  if (s.building) return s.building;
  if (isComplete(s)) return;
  emit?.(
    s.next === 0
      ? "Indexing code for semantic search (first search takes a moment)…"
      : "Continuing code index…",
  );
  s.building = (async () => {
    try {
      await advance(s, r, Date.now() + BUILD_BUDGET_MS);
      s.error = undefined;
    } catch (e: any) {
      s.error = e?.message || "Indexing failed";
    }
  })().finally(() => {
    s.building = undefined;
  });
  return s.building;
}

export async function semanticSearch(
  r: RepoData,
  query: string,
  emit?: (msg: string) => void,
): Promise<SearchResult> {
  const s = getState(r);
  await ensureIndex(s, r, emit);
  if (!s.chunks.length)
    throw new Error(s.error || "No indexable source files found in this repo.");

  const [q] = await embedTexts([query.slice(0, 1000)], "query");
  const hits = rank(q, s.vecs, s.chunks);

  const done = s.capped ? s.chunks.length : s.next;
  const coverage = isComplete(s)
    ? `${s.next - s.skipped} files indexed${s.capped ? " (chunk limit reached, later files not indexed)" : ""}${s.eligible > s.files.length ? `; ${s.eligible - s.files.length} lower-priority files skipped` : ""}`
    : `partial index: ${done - s.skipped} of ${s.files.length} files so far`;
  const warning = !isComplete(s)
    ? s.error
      ? `Indexing stopped early: ${s.error}`
      : "Indexing is still in progress; searching again may find more."
    : undefined;
  return { hits, coverage, warning };
}
