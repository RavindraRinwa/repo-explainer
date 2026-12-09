"use client";
import { useEffect, useRef, useState } from "react";
import type { AgentEvent } from "@/lib/types";
import Message, { ChatMsg } from "./Message";

const STARTERS = [
  "Where is the entry point?",
  "How is the project structured?",
  "How does authentication work?",
  "Where are errors handled and returned to the client?",
  "What are the main dependencies and why are they used?",
  "How do I run this locally?",
];

const statusFor = (name: string, arg: string) =>
  name === "read_file"
    ? `Reading ${arg}…`
    : name === "search_code"
      ? `Searching code for "${arg}"…`
      : `Listing ${arg || "/"}…`;

export default function Chat({
  owner,
  repo,
  onOpenFile,
}: {
  owner: string;
  repo: string;
  onOpenFile: (p: string) => void;
}) {
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs]);

  async function send(q: string) {
    const text = q.trim();
    if (!text || busy) return;
    const history: ChatMsg[] = [
      ...msgs.filter((m) => m.text && !m.error),
      { role: "user", text },
    ];
    setMsgs((m) => [
      ...m,
      { role: "user", text },
      { role: "assistant", text: "" },
    ]);
    setInput("");
    setBusy(true);
    const patch = (fn: (m: ChatMsg) => ChatMsg) =>
      setMsgs((all) => all.map((m, i) => (i === all.length - 1 ? fn(m) : m)));

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          owner,
          repo,
          messages: history.map((m) => ({
            role: m.role === "user" ? "user" : "model",
            text: m.text,
          })),
        }),
      });
      if (!res.ok || !res.body)
        throw new Error(`Request failed (${res.status})`);

      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!line) continue;
          const ev: AgentEvent = JSON.parse(line);
          if (ev.type === "text")
            patch((m) => ({ ...m, text: m.text + ev.text, status: undefined }));
          else if (ev.type === "tool")
            patch((m) => ({ ...m, status: statusFor(ev.name, ev.arg) }));
          else if (ev.type === "status")
            patch((m) => ({ ...m, status: ev.message }));
          else if (ev.type === "suggestions")
            patch((m) => ({ ...m, suggestions: ev.items }));
          else if (ev.type === "files")
            patch((m) => ({ ...m, files: ev.files }));
          else if (ev.type === "error")
            patch((m) => ({ ...m, error: ev.message }));
        }
      }
    } catch (e: any) {
      patch((m) => ({ ...m, error: e.message || "Something went wrong" }));
    } finally {
      patch((m) => ({ ...m, status: undefined }));
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4 sm:p-5">
        {msgs.length === 0 ? (
          <div>
            <h2 className="text-lg font-semibold">Ask about {repo}</h2>
            <p className="mt-1 text-sm text-muted">
              The agent reads the files it needs and cites them as path:line.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="btn text-left"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          msgs.map((m, i) => (
            <Message
              key={i}
              m={m}
              onOpenFile={onOpenFile}
              onAsk={i === msgs.length - 1 && !busy ? send : undefined}
            />
          ))
        )}
        <div ref={end} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="flex gap-2 border-t border-line bg-panel p-3"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          rows={1}
          placeholder="Ask a question about this codebase"
          aria-label="Your question"
          className="max-h-32 min-h-[2.5rem] flex-1 resize-none rounded-md border border-line bg-bg px-3 py-2 text-sm placeholder:text-muted"
        />
        <button
          type="submit"
          className="btn-primary"
          disabled={busy || !input.trim()}
        >
          {busy ? "Working…" : "Ask"}
        </button>
      </form>
    </div>
  );
}
