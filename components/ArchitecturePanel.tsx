"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Markdown from "./Markdown";
import MermaidDiagram from "./MermaidDiagram";

export default function ArchitecturePanel({ owner, repo, active }: { owner: string; repo: string; active: boolean }) {
  const [state, setState] = useState<{ summary: string; mermaid: string } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const started = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await fetch("/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ owner, repo }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Failed to summarise");
      setState(j);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [owner, repo]);

  // Generate lazily the first time the tab is opened, so it doesn't spend LLM quota on every page load.
  useEffect(() => {
    if (active && !started.current) {
      started.current = true;
      load();
    }
  }, [active, load]);

  return (
    <div className="p-4 sm:p-5">
      {loading && <p className="text-sm text-muted">Analysing the repo structure…</p>}
      {error && (
        <div>
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          <button className="btn mt-2" onClick={load}>Try again</button>
        </div>
      )}
      {state && (
        <div className="space-y-6">
          <Markdown text={state.summary} />
          {state.mermaid && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Module diagram</h3>
              <MermaidDiagram code={state.mermaid} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
