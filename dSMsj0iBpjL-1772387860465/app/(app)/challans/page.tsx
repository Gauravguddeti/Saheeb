"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { AlertCircle, ArrowLeft, CheckCircle, FileSearch, Receipt, Trash2 } from "lucide-react"
import { challansApi, type ChallanAudit } from "@/lib/api"
import { useAuth } from "@/contexts/AuthContext"
import { useRouter } from "next/navigation"

function VerdictBadge({ isValid, verdict }: { isValid: boolean | null; verdict: string }) {
  if (isValid === true)
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700 border border-green-200 dark:bg-green-950 dark:text-green-400 dark:border-green-800">
        <CheckCircle className="h-3 w-3" /> {verdict || "Valid"}
      </span>
    )
  if (isValid === false)
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 border border-red-200 dark:bg-red-950 dark:text-red-400 dark:border-red-800">
        <AlertCircle className="h-3 w-3" /> {verdict || "Invalid"}
      </span>
    )
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 border border-amber-200 dark:bg-amber-950 dark:text-amber-400 dark:border-amber-800">
      <AlertCircle className="h-3 w-3" /> {verdict || "Unclear"}
    </span>
  )
}

function ChallanCard({
  audit,
  onDelete,
}: {
  audit: ChallanAudit
  onDelete: (id: string) => void
}) {
  const [deleting, setDeleting] = useState(false)

  async function handleDelete() {
    if (!confirm("Delete this audit record?")) return
    setDeleting(true)
    try {
      await challansApi.delete(audit.id)
      onDelete(audit.id)
    } catch {
      alert("Failed to delete. Please try again.")
    } finally {
      setDeleting(false)
    }
  }

  const date = new Date(audit.created_at).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 space-y-4">
      {/* Header row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Receipt className="h-4 w-4 shrink-0 text-zinc-400" />
          <span className="text-xs text-zinc-400">{date}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <VerdictBadge isValid={audit.is_valid} verdict={audit.verdict} />
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="rounded-full p-1 text-zinc-300 hover:bg-zinc-100 hover:text-red-500 dark:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-red-400 transition-colors"
            title="Delete record"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Fine comparison */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-zinc-100 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-[10px] uppercase tracking-wide text-zinc-400 mb-1">Charged Fine</div>
          <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">{audit.charged_fine || "—"}</div>
        </div>
        <div className="rounded-xl border border-zinc-100 bg-zinc-50 p-3 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-[10px] uppercase tracking-wide text-zinc-400 mb-1">Legal Fine</div>
          <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">{audit.legal_fine || "—"}</div>
        </div>
      </div>

      {/* Extracted details */}
      <div className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
        {audit.extracted_data?.offence && (
          <div>
            <span className="text-zinc-400">Offence: </span>
            {audit.extracted_data.offence}
          </div>
        )}
        {audit.extracted_data?.vehicle_number && (
          <div>
            <span className="text-zinc-400">Vehicle: </span>
            {audit.extracted_data.vehicle_number}
          </div>
        )}
        {Array.isArray(audit.extracted_data?.sections) && audit.extracted_data.sections.length > 0 && (
          <div>
            <span className="text-zinc-400">Sections: </span>
            {(audit.extracted_data.sections as string[]).join(", ")}
          </div>
        )}
        {typeof audit.extracted_data?.sections === "string" && (
          <div>
            <span className="text-zinc-400">Sections: </span>
            {audit.extracted_data.sections}
          </div>
        )}
      </div>

      {/* Advice */}
      {audit.advice_text && (
        <p className="text-xs text-zinc-500 leading-relaxed dark:text-zinc-400">{audit.advice_text}</p>
      )}
    </div>
  )
}

export default function ChallansPage() {
  const { user, loading: authLoading } = useAuth()
  const router = useRouter()
  const [audits, setAudits] = useState<ChallanAudit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login")
    }
  }, [user, authLoading, router])

  useEffect(() => {
    if (!user) return
    challansApi
      .list()
      .then((data) => setAudits(data))
      .catch((err) => setError(err.message || "Failed to load challan history"))
      .finally(() => setLoading(false))
  }, [user])

  function handleDelete(id: string) {
    setAudits((prev) => prev.filter((a) => a.id !== id))
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <div className="mx-auto max-w-4xl px-4 py-8">
        {/* Back nav */}
        <Link
          href="/dashboard"
          className="mb-6 inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
        >
          <ArrowLeft className="h-4 w-4" /> Back to chat
        </Link>

        {/* Page title */}
        <div className="mb-8">
          <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <FileSearch className="h-6 w-6 text-zinc-500" />
            Challan Audit History
          </h1>
          <p className="mt-1 text-sm text-zinc-500">All challan audits performed under your account.</p>
        </div>

        {/* States */}
        {loading && (
          <div className="flex items-center gap-3 text-sm text-zinc-500 py-12 justify-center">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-600" />
            Loading audit records…
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-400">
            {error}
          </div>
        )}

        {!loading && !error && audits.length === 0 && (
          <div className="rounded-2xl border border-dashed border-zinc-300 p-12 text-center dark:border-zinc-700">
            <Receipt className="mx-auto mb-3 h-10 w-10 text-zinc-300 dark:text-zinc-700" />
            <p className="text-sm font-medium text-zinc-500">No challan audits yet</p>
            <p className="mt-1 text-xs text-zinc-400">
              Upload a challan image in the chat to get an instant audit.
            </p>
            <Link
              href="/dashboard"
              className="mt-4 inline-flex items-center gap-1 rounded-full bg-zinc-900 px-4 py-2 text-xs text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Go to chat
            </Link>
          </div>
        )}

        {!loading && !error && audits.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            {audits.map((audit) => (
              <ChallanCard key={audit.id} audit={audit} onDelete={handleDelete} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
