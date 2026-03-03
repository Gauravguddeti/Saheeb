"use client"

import { useState, forwardRef, useImperativeHandle, useRef } from "react"
import { Pencil, RefreshCw, Check, X, Square, BookOpen, AlertCircle, CheckCircle, ExternalLink } from "lucide-react"
import Link from "next/link"
import Message from "./Message"
import Composer from "./Composer"
import { cls, timeAgo } from "./utils"

function ThinkingMessage({ onPause }) {
  return (
    <Message role="assistant">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1">
          <div className="h-2 w-2 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.3s]"></div>
          <div className="h-2 w-2 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.15s]"></div>
          <div className="h-2 w-2 animate-bounce rounded-full bg-zinc-400"></div>
        </div>
        <span className="text-sm text-zinc-500">AI is thinking...</span>
        <button
          onClick={onPause}
          className="ml-auto inline-flex items-center gap-1 rounded-full border border-zinc-300 px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
        >
          <Square className="h-3 w-3" /> Pause
        </button>
      </div>
    </Message>
  )
}

function ChallanAuditCard({ data }) {
  if (!data) return <div className="text-sm text-zinc-500">Audit result unavailable.</div>

  // Payment receipt — show a "Paid" card instead of an audit card
  if (data.is_payment_receipt) {
    const { verdict, advice_text, extracted_data, receipt_data } = data
    return (
      <div className="space-y-3 text-sm">
        <div className="flex items-center gap-2 rounded-xl border px-3 py-2 font-medium text-green-600 bg-green-50 border-green-200 dark:bg-green-950 dark:border-green-800 dark:text-green-400">
          <CheckCircle className="h-4 w-4 shrink-0" />
          <span>Challan Already Paid</span>
        </div>
        {/* Receipt summary */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-700 overflow-hidden">
          <div className="grid grid-cols-2 divide-x divide-zinc-200 dark:divide-zinc-700">
            <div className="p-3 text-center">
              <div className="text-[10px] uppercase tracking-wide text-zinc-400 mb-1">Amount Paid</div>
              <div className="text-base font-semibold text-zinc-800 dark:text-zinc-200">
                {receipt_data?.total_amount_paid || extracted_data?.fine_amount || "—"}
              </div>
            </div>
            <div className="p-3 text-center">
              <div className="text-[10px] uppercase tracking-wide text-zinc-400 mb-1">Vehicle</div>
              <div className="text-base font-semibold text-zinc-800 dark:text-zinc-200">
                {receipt_data?.vehicle_number || extracted_data?.vehicle_number || "—"}
              </div>
            </div>
          </div>
        </div>
        {/* Receipt details */}
        <div className="space-y-1.5 rounded-xl border border-zinc-200 p-3 text-xs dark:border-zinc-700">
          {verdict && <div className="text-zinc-600 dark:text-zinc-400">{verdict}</div>}
          {receipt_data?.transaction_reference && (
            <div><span className="text-zinc-400">Ref: </span>{receipt_data.transaction_reference}</div>
          )}
          {receipt_data?.transaction_date && (
            <div><span className="text-zinc-400">Date: </span>{receipt_data.transaction_date}</div>
          )}
          {receipt_data?.challan_count && (
            <div><span className="text-zinc-400">Challans paid: </span>{receipt_data.challan_count}</div>
          )}
        </div>
        {advice_text && (
          <div className="rounded-xl bg-zinc-50 p-3 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
            {advice_text}
          </div>
        )}
      </div>
    )
  }

  const { is_valid, verdict, charged_fine, legal_fine, extracted_data, advice_text, audit_id } = data
  const verdictColor =
    is_valid === true ? "text-green-600 bg-green-50 border-green-200 dark:bg-green-950 dark:border-green-800 dark:text-green-400"
    : is_valid === false ? "text-red-600 bg-red-50 border-red-200 dark:bg-red-950 dark:border-red-800 dark:text-red-400"
    : "text-amber-600 bg-amber-50 border-amber-200 dark:bg-amber-950 dark:border-amber-800 dark:text-amber-400"
  const VerdictIcon = is_valid === true ? CheckCircle : is_valid === false ? AlertCircle : AlertCircle

  return (
    <div className="space-y-3 text-sm">
      {/* Verdict badge */}
      <div className={`flex items-center gap-2 rounded-xl border px-3 py-2 font-medium ${verdictColor}`}>
        <VerdictIcon className="h-4 w-4 shrink-0" />
        <span>{verdict || (is_valid ? "Valid Challan" : "Potentially Invalid Challan")}</span>
      </div>

      {/* Fine comparison */}
      {(charged_fine || legal_fine) && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-700 overflow-hidden">
          <div className="grid grid-cols-2 divide-x divide-zinc-200 dark:divide-zinc-700">
            <div className="p-3 text-center">
              <div className="text-[10px] uppercase tracking-wide text-zinc-400 mb-1">Charged Fine</div>
              <div className="text-base font-semibold text-zinc-800 dark:text-zinc-200">{charged_fine || "—"}</div>
            </div>
            <div className="p-3 text-center">
              <div className="text-[10px] uppercase tracking-wide text-zinc-400 mb-1">Legal Fine</div>
              <div className="text-base font-semibold text-zinc-800 dark:text-zinc-200">{legal_fine || "—"}</div>
            </div>
          </div>
        </div>
      )}

      {/* Extracted details */}
      {extracted_data && (
        <div className="space-y-1.5 rounded-xl border border-zinc-200 p-3 text-xs dark:border-zinc-700">
          {extracted_data.offence && <div><span className="text-zinc-400">Offence: </span>{extracted_data.offence}</div>}
          {extracted_data.vehicle_number && <div><span className="text-zinc-400">Vehicle: </span>{extracted_data.vehicle_number}</div>}
          {extracted_data.sections && <div><span className="text-zinc-400">Sections: </span>{extracted_data.sections}</div>}
          {extracted_data.date && <div><span className="text-zinc-400">Date: </span>{extracted_data.date}</div>}
        </div>
      )}

      {/* Advice */}
      {advice_text && (
        <div className="rounded-xl bg-zinc-50 p-3 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
          {advice_text}
        </div>
      )}

      {/* Link to history */}
      <Link
        href="/challans"
        className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:underline"
      >
        View all challan audits <ExternalLink className="h-3 w-3" />
      </Link>
    </div>
  )
}

const ChatPane = forwardRef(function ChatPane(
  { conversation, onSend, onEditMessage, onResendMessage, isThinking, onPauseThinking },
  ref,
) {
  const [editingId, setEditingId] = useState(null)
  const [draft, setDraft] = useState("")
  const [busy, setBusy] = useState(false)
  const composerRef = useRef(null)

  useImperativeHandle(
    ref,
    () => ({
      insertTemplate: (templateContent) => {
        composerRef.current?.insertTemplate(templateContent)
      },
    }),
    [],
  )

  if (!conversation) return null

  const tags = ["Certified", "Personalized", "Experienced", "Helpful"]
  const messages = Array.isArray(conversation.messages) ? conversation.messages : []
  const count = messages.length || conversation.messageCount || 0

  function startEdit(m) {
    setEditingId(m.id)
    setDraft(m.content)
  }
  function cancelEdit() {
    setEditingId(null)
    setDraft("")
  }
  function saveEdit() {
    if (!editingId) return
    onEditMessage?.(editingId, draft)
    cancelEdit()
  }
  function saveAndResend() {
    if (!editingId) return
    onEditMessage?.(editingId, draft)
    onResendMessage?.(editingId)
    cancelEdit()
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mb-2 text-3xl font-serif tracking-tight sm:text-4xl md:text-5xl">
          <span className="block leading-[1.05] font-sans text-2xl">{conversation.title}</span>
        </div>
        <div className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">
          Updated {timeAgo(conversation.updatedAt)} · {count} messages
        </div>

        <div className="mb-6 flex flex-wrap gap-2 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          {tags.map((t) => (
            <span
              key={t}
              className="inline-flex items-center rounded-full border border-zinc-200 px-3 py-1 text-xs text-zinc-700 dark:border-zinc-800 dark:text-zinc-200"
            >
              {t}
            </span>
          ))}
        </div>

        {messages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 p-6 text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
            No messages yet. Say hello to start.
          </div>
        ) : (
          <>
            {messages.map((m) => (
              <div key={m.id} className="space-y-2">
                {editingId === m.id ? (
                  <div className={cls("rounded-2xl border p-2", "border-zinc-200 dark:border-zinc-800")}>
                    <textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      className="w-full resize-y rounded-xl bg-transparent p-2 text-sm outline-none"
                      rows={3}
                    />
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        onClick={saveEdit}
                        className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-3 py-1.5 text-xs text-white dark:bg-white dark:text-zinc-900"
                      >
                        <Check className="h-3.5 w-3.5" /> Save
                      </button>
                      <button
                        onClick={saveAndResend}
                        className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Save & Resend
                      </button>
                      <button
                        onClick={cancelEdit}
                        className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs"
                      >
                        <X className="h-3.5 w-3.5" /> Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <Message role={m.role}>
                    {/* Image attachment preview for user messages */}
                    {m.role === "user" && m.imagePreview && (
                      <div className="mb-2">
                        <img
                          src={m.imagePreview}
                          alt="Attached challan"
                          className="max-h-48 rounded-xl border border-zinc-200 object-contain dark:border-zinc-700"
                        />
                      </div>
                    )}

                    {/* Message content or challan audit card */}
                    {m.type === "challan_audit" ? (
                      <ChallanAuditCard data={m.auditData} />
                    ) : (
                      <div className="whitespace-pre-wrap">{m.content}</div>
                    )}

                    {/* Source citations for bot messages */}
                    {m.role === "assistant" && m.sources?.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <span className="text-[11px] text-zinc-400 self-center mr-1">Sources:</span>
                        {m.sources.map((s) => (
                          <span
                            key={s}
                            className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                          >
                            <BookOpen className="h-3 w-3 shrink-0" />
                            {s.replace(/^.*[\\/]/, "").replace(/\.md$/, "").replace(/_/g, " ")}
                          </span>
                        ))}
                      </div>
                    )}

                    {m.role === "user" && (
                      <div className="mt-1 flex gap-2 text-[11px] text-zinc-500">
                        <button className="inline-flex items-center gap-1 hover:underline" onClick={() => startEdit(m)}>
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          className="inline-flex items-center gap-1 hover:underline"
                          onClick={() => onResendMessage?.(m.id)}
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> Resend
                        </button>
                      </div>
                    )}
                  </Message>
                )}
              </div>
            ))}
            {isThinking && <ThinkingMessage onPause={onPauseThinking} />}
          </>
        )}
      </div>

      <Composer
        ref={composerRef}
        onSend={async (text, file) => {
          if (!text?.trim() && !file) return
          setBusy(true)
          await onSend?.(text, file)
          setBusy(false)
        }}
        busy={busy}
      />
    </div>
  )
})

export default ChatPane
