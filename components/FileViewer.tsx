"use client";
import { useEffect, useState } from "react";
import { langFor } from "@/lib/lang";
import CodeBlock from "./CodeBlock";
import CopyButton from "./CopyButton";
import Markdown from "./Markdown";

const MAX_LINES = 2000;

export default function FileViewer({ owner, repo, path }: { owner: string; repo: string; path: string }) {
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [explain, setExplain] = useState<{ loading: boolean; text?: string; error?: string } | null>(null);

  useEffect(() => {
    setCode(null);
    setError("");
    setExplain(null);
    const q = new URLSearchParams({ owner, repo, path });
    fetch(`/api/file?${q}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Failed to load file");
        setCode(j.content);
      })
      .catch((e) => setError(e.message));
  }, [owner, repo, path]);

  async function runExplain() {
    setExplain({ loading: true });
    try {
      const r = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner, repo, path }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Failed to explain");
      setExplain({ loading: false, text: j.explanation });
    } catch (e: any) {
      setExplain({ loading: false, error: e.message });
    }
  }

  const lines = code?.split("\n") ?? [];
  const shown = lines.length > MAX_LINES ? lines.slice(0, MAX_LINES).join("\n") : code ?? "";

  return (
    <div className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 flex-1 break-all font-mono text-sm font-medium">{path}</h2>
        {code !== null && <CopyButton text={code} label="Copy file" />}
        <button className="btn-primary" onClick={runExplain} disabled={code === null || explain?.loading}>
          {explain?.loading ? "Explaining…" : "Explain this file"}
        </button>
      </div>

      {error && <p className="mt-4 text-sm text-red-600 dark:text-red-400">{error}</p>}
      {code === null && !error && <p className="mt-4 text-sm text-muted">Loading file…</p>}
      {code !== null && (
        <>
          <CodeBlock code={shown} lang={langFor(path)} lineNumbers />
          {lines.length > MAX_LINES && (
            <p className="text-sm text-muted">Showing the first {MAX_LINES} of {lines.length} lines.</p>
          )}
        </>
      )}

      {explain?.error && <p className="mt-4 text-sm text-red-600 dark:text-red-400">{explain.error}</p>}
      {explain?.text && (
        <section className="mt-6 rounded-md border border-line bg-panel p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Explanation</h3>
            <CopyButton text={explain.text} label="Copy explanation" />
          </div>
          <Markdown text={explain.text} />
        </section>
      )}
    </div>
  );
}
