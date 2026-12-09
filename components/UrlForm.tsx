"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isSafeName, parseUrl } from "@/lib/parse";
import { addRecent } from "@/lib/recent";

const EXAMPLES = ["expressjs/express", "pallets/click", "tj/commander.js"];

export default function UrlForm() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

  const go = (raw: string) => {
    const p = parseUrl(raw);
    if (!p || !isSafeName(p.owner) || !isSafeName(p.repo)) {
      setError("Enter a GitHub URL like https://github.com/owner/repo");
      return;
    }
    addRecent(`${p.owner}/${p.repo}`);
    router.push(`/repo?owner=${encodeURIComponent(p.owner)}&repo=${encodeURIComponent(p.repo)}`);
  };

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(value);
        }}
        className="flex flex-col gap-2 sm:flex-row"
      >
        <input
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError("");
          }}
          placeholder="https://github.com/owner/repo"
          aria-label="GitHub repository URL"
          className="min-w-0 flex-1 rounded-md border border-line bg-panel px-3 py-2 font-mono text-sm placeholder:text-muted"
        />
        <button type="submit" className="btn-primary">Explore repo</button>
      </form>
      {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <p className="mt-3 text-sm text-muted">
        Try{" "}
        {EXAMPLES.map((e, i) => (
          <span key={e}>
            <button type="button" onClick={() => go(e)} className="font-mono text-accent hover:underline">{e}</button>
            {i < EXAMPLES.length - 1 ? ", " : ""}
          </span>
        ))}
      </p>
    </div>
  );
}
