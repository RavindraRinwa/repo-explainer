"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { RepoData } from "@/lib/types";
import ArchitecturePanel from "./ArchitecturePanel";
import Chat from "./Chat";
import FileTree from "./FileTree";
import FileViewer from "./FileViewer";
import OverviewCard from "./OverviewCard";
import ThemeToggle from "./ThemeToggle";

type Tab = "chat" | "overview" | "architecture" | "file";

export default function Workspace() {
  const sp = useSearchParams();
  const owner = sp.get("owner") ?? "";
  const repo = sp.get("repo") ?? "";
  const [data, setData] = useState<RepoData | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("chat");
  const [file, setFile] = useState<string | null>(null);
  const [archSeen, setArchSeen] = useState(false);

  useEffect(() => {
    setData(null);
    setError("");
    setFile(null);
    setTab("chat");
    if (!owner || !repo) {
      setError("No repo selected. Go back and paste a GitHub URL.");
      return;
    }
    fetch("/api/repo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner, repo }),
    })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Failed to load repo");
        setData(j);
      })
      .catch((e) => setError(e.message));
  }, [owner, repo]);

  const select = (t: Tab) => {
    setTab(t);
    if (t === "architecture") setArchSeen(true);
  };
  const open = (p: string) => {
    setFile(p);
    setTab("file");
  };

  const tabs: { id: Tab; label: string }[] = [
    { id: "chat", label: "Chat" },
    { id: "overview", label: "Overview" },
    { id: "architecture", label: "Architecture" },
    ...(file ? [{ id: "file" as Tab, label: file.split("/").pop() ?? "File" }] : []),
  ];

  return (
    <div className="flex min-h-screen flex-col md:h-screen">
      <header className="flex items-center gap-3 border-b border-line bg-panel px-4 py-2.5">
        <Link href="/" className="text-sm text-muted hover:text-ink">← Back</Link>
        <h1 className="min-w-0 flex-1 truncate font-mono text-sm font-medium">{owner}/{repo}</h1>
        <ThemeToggle />
      </header>

      {error ? (
        <div className="p-6">
          <p className="text-red-600 dark:text-red-400">{error}</p>
          <Link href="/" className="btn mt-4">Try another repo</Link>
        </div>
      ) : !data ? (
        <p className="p-6 text-muted">Fetching the file tree from GitHub…</p>
      ) : (
        <div className="grid min-h-0 flex-1 md:grid-cols-[300px_1fr]">
          <aside className="flex max-h-64 min-h-0 flex-col border-b border-line bg-panel md:max-h-none md:border-b-0 md:border-r">
            <FileTree entries={data.tree} selected={file} onSelect={open} />
          </aside>

          <section className="flex min-h-[70vh] min-w-0 flex-col md:min-h-0">
            <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-line px-3 pt-2">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => select(t.id)}
                  className={`max-w-[14rem] truncate whitespace-nowrap border-b-2 px-3 py-2 text-sm ${
                    tab === t.id ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Panels stay mounted so chat history survives tab switches */}
            <div className={tab === "chat" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
              <Chat owner={owner} repo={repo} onOpenFile={open} />
            </div>
            <div className={tab === "overview" ? "min-h-0 flex-1 overflow-y-auto" : "hidden"}>
              <OverviewCard data={data} onOpenFile={open} />
            </div>
            <div className={tab === "architecture" ? "min-h-0 flex-1 overflow-y-auto" : "hidden"}>
              <ArchitecturePanel owner={owner} repo={repo} active={archSeen} />
            </div>
            {file && (
              <div className={tab === "file" ? "min-h-0 flex-1 overflow-y-auto" : "hidden"}>
                <FileViewer key={file} owner={owner} repo={repo} path={file} />
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
