"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getRecent } from "@/lib/recent";

export default function RecentRepos() {
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => setItems(getRecent()), []);
  if (!items.length) return null;
  return (
    <div className="mt-10">
      <h2 className="text-sm font-medium text-muted">Recent repos</h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {items.map((r) => {
          const [owner, repo] = r.split("/");
          return (
            <li key={r}>
              <Link href={`/repo?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}`} className="btn font-mono">
                {r}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
