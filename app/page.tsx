import RecentRepos from "@/components/RecentRepos";
import ThemeToggle from "@/components/ThemeToggle";
import UrlForm from "@/components/UrlForm";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col px-5 py-6">
      <header className="flex items-center justify-between">
        <span className="font-mono text-sm text-muted">repo-explainer</span>
        <ThemeToggle />
      </header>

      <section className="my-auto py-16">
        <h1 className="max-w-xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Ask any public repo how it works
        </h1>
        <p className="mt-4 max-w-xl text-muted">
          Paste a GitHub URL. The agent opens the files it needs and answers with file and line references.
        </p>
        <div className="mt-8">
          <UrlForm />
        </div>
        <RecentRepos />
      </section>
    </main>
  );
}
