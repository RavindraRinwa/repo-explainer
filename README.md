# Repo Explainer

Paste a public GitHub URL and ask questions about the codebase. An agent reads only the files it needs (via tool calls) and answers with `path:line` references.

## Features

- Repo URL validation, recent repos (localStorage)
- Collapsible file tree with filter, junk files removed
- Overview: languages, detected stack, entry points, dependencies, README
- Chat agent with tools `read_file`, `search_code` (semantic, over code contents), `list_dir`, streamed answers, "Files read" chips
- File viewer with syntax highlighting, copy buttons, and "Explain this file" (block-by-block with line ranges)
- Architecture summary + Mermaid module diagram (falls back to source if invalid)
- Starter questions, plus 3 suggested follow-up questions after every answer (click to ask), dark mode

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in GEMINI_API_KEY and GITHUB_TOKEN
npm run dev                  # http://localhost:3000
```

## Deploy (Vercel)

1. Push to GitHub, import the repo in Vercel.
2. Add env vars: `GEMINI_API_KEY`, `GEMINI_MODEL` (optional), `GEMINI_EMBED_MODEL` (optional), `GITHUB_TOKEN`.
3. Deploy. Never commit `.env.local`.

## How it works

```
Landing -> /repo?owner=&repo=
  POST /api/repo     -> tree, readme, languages, deps, stack, entry points
  POST /api/chat     -> agent loop, streams NDJSON events (text | tool | status | files | suggestions | error | done)
  GET  /api/file     -> raw file content
  POST /api/explain  -> numbered-line explanation of one file
  POST /api/summary  -> architecture text + Mermaid (cached)
```

- The prompt holds the file _tree_ (paths only) and README; file _contents_ are fetched on demand by tools.
- `read_file` returns 300 numbered lines per call and supports `start_line` paging. Max 6 agent steps.
- Vercel is stateless: every request carries `{owner, repo}` and the server re-fetches on cache miss. The in-memory cache is only an optimisation.
- `owner`, `repo`, and `path` are validated (`lib/parse.ts`) before being placed in GitHub API URLs.
- API keys are read server-side only.

## Semantic code search (`lib/semantic.ts`)

`search_code` embeds the code, so questions like "where is retry logic handled?" find the right lines even when no file name matches.

- On the first search for a repo, up to 150 files (app code first, then tests, then docs/config) are fetched from `raw.githubusercontent.com` (not counted against the GitHub API limit), split into ~35-60 line overlapping chunks (max 500), and embedded with Gemini `gemini-embedding-001` (768 dims, same `GEMINI_API_KEY`).
- Search embeds the question, ranks chunks by cosine similarity, and returns the top 3 (max 2 per file) with `path:start-end` and numbered lines. Path matches are still listed alongside.
- The index lives in instance memory (30 min TTL, 4 repos). On Vercel a cold start just rebuilds it.
- Indexing is time-budgeted (25 s per call) and resumable: if it runs out of time or hits an embedding quota, the search answers from what is indexed, says the index is partial, and the next search continues. If embeddings are unavailable the tool falls back to path matching, so chat never breaks.
- Tuning knobs are constants at the top of `lib/semantic.ts`.

## Suggested follow-ups (`lib/suggest.ts`)

After the answer finishes, `/api/chat` makes one short Gemini call with the question history, the answer and the repo's file paths, and streams a `suggestions` event with up to 3 questions. The UI shows them as chips under the latest answer only; clicking one sends it as the next question.

- Best-effort: skipped if the call fails, takes over 8 s, or the answer already used most of the 60 s budget. The answer is never affected.
- Questions already asked are filtered out, and output is parsed defensively (JSON, fenced JSON, or plain lines).
- Costs one extra small Gemini request per answer.

## Limits

Public repos only. Files over 100 KB and binaries are skipped. Very large repos are capped at 3000 indexed files.

## Structure

```
app/            pages + API routes
components/     UI (Workspace, Chat, FileTree, FileViewer, ...)
lib/            github.ts, agent.ts, semantic.ts, gemini.ts, deps.ts, cache.ts, parse.ts, types.ts
```
