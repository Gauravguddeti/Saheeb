import Link from "next/link"

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex flex-col">
      {/* Minimal nav */}
      <header className="px-4 py-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-bold text-base tracking-tight text-zinc-900 dark:text-zinc-100 hover:opacity-80 transition-opacity"
        >
          <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-black">
            S
          </span>
          Saheeb
        </Link>
      </header>

      {/* Centered card */}
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        {children}
      </main>

      <footer className="py-4 text-center text-xs text-zinc-400 dark:text-zinc-500">
        AI-generated information only · Not legal advice
      </footer>
    </div>
  )
}
