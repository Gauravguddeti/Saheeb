import Link from "next/link"
import { Scale, Shield, Camera, Mic, ArrowRight, CheckCircle2, Zap, BookOpen } from "lucide-react"

const FEATURES = [
  {
    icon: Scale,
    title: "AI Legal Advisor",
    description:
      "Ask anything about the Motor Vehicles Act 1988 (with 2019 amendments). Get exact section numbers, correct fines, and your rights — instantly.",
    color: "text-violet-500",
    bg: "bg-violet-500/10",
  },
  {
    icon: Shield,
    title: "Panic Button",
    description:
      "Got pulled over? Activate silent Live Encounter Mode. The app listens, cross-checks the cop's claims against the MVA in real-time, and vibrates if they're lying.",
    color: "text-red-500",
    bg: "bg-red-500/10",
  },
  {
    icon: Camera,
    title: "Challan OCR Audit",
    description:
      "Photograph your challan. Our AI reads it, looks up the legal fine, and tells you in seconds whether you're being overcharged — with advice on contesting it.",
    color: "text-emerald-500",
    bg: "bg-emerald-500/10",
  },
  {
    icon: BookOpen,
    title: "Personal Challan History",
    description:
      "Every challan you scan is saved to your account. Track how much you've been charged, which ones were legitimate, and which ones were overcharged.",
    color: "text-blue-500",
    bg: "bg-blue-500/10",
  },
]

const HOW_IT_WORKS = [
  { step: "01", title: "Create a free account", desc: "Sign up in 30 seconds. No phone number required." },
  { step: "02", title: "Describe your situation", desc: "Type or speak in English or Hinglish. Ask anything traffic-related." },
  { step: "03", title: "Get exact legal guidance", desc: "Receive the correct section, fine amount, and a script to talk to the officer." },
]

const STATS = [
  { value: "250+", label: "MVA Sections covered" },
  { value: "2019", label: "Amendments included" },
  { value: "<2s", label: "Average response time" },
  { value: "Free", label: "Always" },
]

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {/* ── Nav ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2 font-bold text-lg tracking-tight">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-sm font-black">
              S
            </span>
            Saheeb
          </div>
          <nav className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-zinc-900 dark:bg-white px-4 py-1.5 text-sm font-semibold text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-200 transition-colors"
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden px-4 py-24 sm:py-36">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.03] dark:opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #000 1px, transparent 1px), linear-gradient(to bottom, #000 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />
        <div className="relative mx-auto max-w-4xl text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-1.5 text-sm text-zinc-600 dark:text-zinc-400 shadow-sm">
            <Zap className="h-3.5 w-3.5 text-yellow-500" />
            India&apos;s first AI traffic rights guardian
          </div>

          <h1 className="text-4xl font-extrabold tracking-tighter sm:text-6xl md:text-7xl leading-[1.04]">
            Know your rights.
            <br />
            <span className="bg-gradient-to-r from-violet-600 to-blue-500 bg-clip-text text-transparent">
              Every. Single. Time.
            </span>
          </h1>

          <p className="mt-6 text-lg text-zinc-500 dark:text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            Beat corrupt traffic cops, audit challans for fraud, and get exact Motor Vehicles Act guidance —
            all in seconds, in English or Hinglish.
          </p>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 dark:bg-white px-6 py-3 text-base font-semibold text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-100 transition-colors shadow-lg"
            >
              Start for free
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 px-6 py-3 text-base font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
            >
              Sign in
            </Link>
          </div>
          <p className="mt-4 text-xs text-zinc-400 dark:text-zinc-500">
            Free forever · No credit card · Based on MVA 1988 + 2019 Amendments
          </p>
        </div>
      </section>

      {/* ── Stats ────────────────────────────────────────────────────── */}
      <section className="border-y border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50">
        <div className="mx-auto max-w-5xl px-4 py-10 grid grid-cols-2 sm:grid-cols-4 gap-8 text-center">
          {STATS.map((s) => (
            <div key={s.label}>
              <div className="text-3xl font-black tracking-tight text-zinc-900 dark:text-zinc-100">{s.value}</div>
              <div className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Features ──────────────────────────────────────────────────── */}
      <section className="px-4 py-24">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-14">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Everything you need on the road</h2>
            <p className="mt-3 text-zinc-500 dark:text-zinc-400 max-w-xl mx-auto">
              Four powerful features, one simple app. Built for every Indian driver.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-5">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
              >
                <div className={`mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl ${f.bg}`}>
                  <f.icon className={`h-5 w-5 ${f.color}`} />
                </div>
                <h3 className="text-base font-bold mb-1.5">{f.title}</h3>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">{f.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How it works ──────────────────────────────────────────────── */}
      <section className="px-4 py-20 bg-zinc-50 dark:bg-zinc-900/40">
        <div className="mx-auto max-w-4xl">
          <div className="text-center mb-14">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">How it works</h2>
          </div>
          <div className="grid sm:grid-cols-3 gap-8">
            {HOW_IT_WORKS.map((item) => (
              <div key={item.step} className="text-center sm:text-left">
                <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 font-black text-sm">
                  {item.step}
                </div>
                <h3 className="font-bold text-base mb-1">{item.title}</h3>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Trust signals ────────────────────────────────────────────── */}
      <section className="px-4 py-20">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Designed for real situations</h2>
          <p className="mt-3 text-zinc-500 dark:text-zinc-400">
            Every answer is grounded in the actual Motor Vehicles Act — not vague advice.
          </p>
          <ul className="mt-8 grid sm:grid-cols-2 gap-3 text-left max-w-xl mx-auto">
            {[
              "Cite exact section numbers & fine amounts",
              "Works in English, Hindi & Hinglish",
              "Covers MV Act 1988 + 2019 amendments",
              "Silence mode — no audio during encounters",
              "Challan OCR spots overcharging instantly",
              "Your data stays private — JWT-secured",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Final CTA ────────────────────────────────────────────────── */}
      <section className="px-4 py-20 border-t border-zinc-100 dark:border-zinc-800">
        <div className="mx-auto max-w-xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight">Ready to drive with confidence?</h2>
          <p className="mt-3 text-zinc-500 dark:text-zinc-400">Join thousands of Indian drivers who know their rights.</p>
          <Link
            href="/signup"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-zinc-900 dark:bg-white px-8 py-3.5 text-base font-bold text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-100 transition-colors shadow-lg"
          >
            Create free account
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────────────── */}
      <footer className="border-t border-zinc-100 dark:border-zinc-800 px-4 py-8">
        <div className="mx-auto max-w-5xl flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-zinc-400 dark:text-zinc-500">
          <div className="flex items-center gap-2 font-semibold text-zinc-700 dark:text-zinc-300">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-black">S</span>
            Saheeb
          </div>
          <p>AI-generated information only. Not a substitute for professional legal advice.</p>
          <p>© {new Date().getFullYear()} Saheeb</p>
        </div>
      </footer>
    </div>
  )
}
