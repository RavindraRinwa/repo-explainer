"use client";
import CopyButton from "./CopyButton";
import Markdown from "./Markdown";

export type ChatMsg = {
  role: "user" | "assistant";
  text: string;
  files?: string[];
  suggestions?: string[];
  status?: string;
  error?: string;
};

export default function Message({
  m,
  onOpenFile,
  onAsk,
}: {
  m: ChatMsg;
  onOpenFile: (p: string) => void;
  onAsk?: (q: string) => void; // only passed for the latest answer, while idle
}) {
  if (m.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-lg bg-accent px-3.5 py-2 text-sm text-accent-ink">
          {m.text}
        </div>
      </div>
    );
  }
  return (
    <div className="min-w-0">
      {m.text && <Markdown text={m.text} />}
      {m.status && (
        <p className="mt-2 animate-pulse font-mono text-sm text-muted">
          {m.status}
        </p>
      )}
      {!m.text && !m.status && !m.error && (
        <p className="text-sm text-muted">Thinking…</p>
      )}
      {m.error && (
        <p className="mt-2 text-sm text-red-600 dark:text-red-400">{m.error}</p>
      )}
      {m.files && m.files.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted">Files read:</span>
          {m.files.map((f) => (
            <button
              key={f}
              onClick={() => onOpenFile(f)}
              className="rounded border border-line px-1.5 py-0.5 font-mono hover:border-accent"
            >
              {f}
            </button>
          ))}
        </div>
      )}
      {m.text && !m.status && (
        <div className="mt-1">
          <CopyButton text={m.text} label="Copy answer" />
        </div>
      )}
      {onAsk && m.suggestions && m.suggestions.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-xs text-muted">Suggested follow-ups</p>
          <div className="flex flex-wrap gap-2">
            {m.suggestions.map((s) => (
              <button
                key={s}
                onClick={() => onAsk(s)}
                className="btn text-left"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
