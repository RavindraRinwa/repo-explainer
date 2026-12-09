export type TreeEntry = { path: string; size: number };
export type Dep = { name: string; version: string; dev: boolean };

export type RepoData = {
  owner: string;
  repo: string;
  branch: string;
  description: string | null;
  stars: number;
  tree: TreeEntry[];
  readme: string;
  languages: Record<string, number>;
  deps: Dep[];
  stack: string[];
  entryPoints: string[];
};

export type AgentEvent =
  | { type: "text"; text: string }
  | { type: "tool"; name: string; arg: string }
  | { type: "status"; message: string }
  | { type: "suggestions"; items: string[] }
  | { type: "files"; files: string[] }
  | { type: "error"; message: string }
  | { type: "done" };
