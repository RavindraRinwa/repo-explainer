const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const model = () => process.env.GEMINI_MODEL || "gemini-2.5-flash";
const headers = () => ({
  "Content-Type": "application/json",
  "x-goog-api-key": process.env.GEMINI_API_KEY ?? "",
});

function assertKey() {
  if (!process.env.GEMINI_API_KEY)
    throw new Error("GEMINI_API_KEY is not set on the server.");
}

// One-shot call used by /api/explain and /api/summary.
export async function callGemini(
  prompt: string,
  system?: string,
  generationConfig?: object,
): Promise<string> {
  assertKey();
  const res = await fetch(`${BASE}/${model()}:generateContent`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      ...(generationConfig ? { generationConfig } : {}),
    }),
  });
  if (!res.ok)
    throw new Error(
      `Gemini error ${res.status}: ${(await res.text()).slice(0, 200)}`,
    );
  const d = await res.json();
  return (d.candidates?.[0]?.content?.parts ?? [])
    .map((p: any) => p.text ?? "")
    .join("");
}

// Streaming call used by the agent loop. Text chunks go to onText as they arrive;
// the full list of parts (text + any functionCall parts) is returned at the end.
export async function streamTurn(
  body: object,
  onText: (t: string) => void,
): Promise<any[]> {
  assertKey();
  const res = await fetch(`${BASE}/${model()}:streamGenerateContent?alt=sse`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body)
    throw new Error(
      `Gemini error ${res.status}: ${(await res.text()).slice(0, 200)}`,
    );

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  const parts: any[] = [];
  let buf = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      try {
        const chunk = JSON.parse(line.slice(5).trim());
        for (const p of chunk.candidates?.[0]?.content?.parts ?? []) {
          if (p.functionCall) {
            parts.push(p);
          } else if (typeof p.text === "string" && !p.thought) {
            onText(p.text);
            const last = parts[parts.length - 1];
            if (last && typeof last.text === "string" && !last.functionCall)
              last.text += p.text;
            else parts.push({ text: p.text });
          }
        }
      } catch {
        /* ignore partial/non-JSON lines */
      }
    }
  }
  return parts;
}

// ---------------------------------------------------------------------------
// Embeddings (used by lib/semantic.ts)
// ---------------------------------------------------------------------------
const embedModel = () =>
  process.env.GEMINI_EMBED_MODEL || "gemini-embedding-001";
const EMBED_DIMS = 768; // gemini-embedding-001 defaults to 3072; 768 is plenty and 4x smaller in memory
const EMBED_BATCH = 100; // API limit per batchEmbedContents call
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function normalize(v: number[]): Float32Array {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] / n;
  return out;
}

async function embedBatch(
  texts: string[],
  kind: "doc" | "query",
  m: string,
): Promise<Float32Array[]> {
  const isGemini = m.includes("gemini-embedding");
  const taskType =
    kind === "doc"
      ? "RETRIEVAL_DOCUMENT"
      : isGemini
        ? "CODE_RETRIEVAL_QUERY"
        : "RETRIEVAL_QUERY";
  const body = JSON.stringify({
    requests: texts.map((t) => ({
      model: `models/${m}`,
      content: { parts: [{ text: t.slice(0, 6000) }] },
      taskType,
      ...(isGemini ? { outputDimensionality: EMBED_DIMS } : {}),
    })),
  });

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${BASE}/${m}:batchEmbedContents`, {
      method: "POST",
      headers: headers(),
      body,
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) {
      const d = await res.json();
      const list: any[] = d.embeddings ?? [];
      if (list.length !== texts.length)
        throw new Error(
          "Embedding API returned an unexpected number of vectors.",
        );
      return list.map((e) => normalize(e.values ?? []));
    }
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    const detail = (await res.text()).slice(0, 200);
    if (res.status === 404)
      throw new Error(
        `Embedding model "${m}" not found. Check GEMINI_EMBED_MODEL.`,
      );
    if (res.status === 429)
      throw new Error("Embedding quota reached. Try again in a minute.");
    throw new Error(`Embedding error ${res.status}: ${detail}`);
  }
}

// Returns one L2-normalised vector per input text (so cosine similarity = dot product).
export async function embedTexts(
  texts: string[],
  kind: "doc" | "query",
): Promise<Float32Array[]> {
  assertKey();
  const m = embedModel();
  const batches: string[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH)
    batches.push(texts.slice(i, i + EMBED_BATCH));
  const out: Float32Array[][] = new Array(batches.length);
  let next = 0;
  const worker = async () => {
    while (next < batches.length) {
      const i = next++;
      out[i] = await embedBatch(batches[i], kind, m);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(3, batches.length) }, worker),
  );
  return out.flat();
}
