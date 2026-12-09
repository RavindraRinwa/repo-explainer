import { Suspense } from "react";
import Workspace from "@/components/Workspace";

export default function RepoPage() {
  return (
    <Suspense fallback={<p className="p-6 text-muted">Loading…</p>}>
      <Workspace />
    </Suspense>
  );
}
