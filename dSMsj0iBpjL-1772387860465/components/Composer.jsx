"use client"

import { useRef, useState, forwardRef, useImperativeHandle, useEffect } from "react"
import { Send, Loader2, Plus, Mic, MicOff, X, FileImage } from "lucide-react"
import ComposerActionsPopover from "./ComposerActionsPopover"
import { cls } from "./utils"

const Composer = forwardRef(function Composer({ onSend, busy }, ref) {
  const [value, setValue] = useState("")
  const [sending, setSending] = useState(false)
  const [lineCount, setLineCount] = useState(1)
  const inputRef = useRef(null)

  // ── File attachment ────────────────────────────────────────────────────────
  const fileInputRef = useRef(null)
  const [attachedFile, setAttachedFile] = useState(null)
  const [filePreview, setFilePreview] = useState(null)

  // ── Voice STT ──────────────────────────────────────────────────────────────
  const recognitionRef = useRef(null)
  const [recording, setRecording] = useState(false)

  useEffect(() => {
    if (inputRef.current) {
      const textarea = inputRef.current
      const lineHeight = 24
      const minHeight = 24
      textarea.style.height = "auto"
      const scrollHeight = textarea.scrollHeight
      const calculatedLines = Math.max(1, Math.ceil(scrollHeight / lineHeight))
      setLineCount(calculatedLines)
      if (calculatedLines <= 12) {
        textarea.style.height = `${Math.max(minHeight, scrollHeight)}px`
        textarea.style.overflowY = "hidden"
      } else {
        textarea.style.height = `${12 * lineHeight}px`
        textarea.style.overflowY = "auto"
      }
    }
  }, [value])

  // Revoke object URL on unmount
  useEffect(() => {
    return () => { if (filePreview) URL.revokeObjectURL(filePreview) }
  }, [filePreview])

  useImperativeHandle(ref, () => ({
    insertTemplate: (templateContent) => {
      setValue((prev) => {
        const newValue = prev ? `${prev}\n\n${templateContent}` : templateContent
        setTimeout(() => {
          inputRef.current?.focus()
          const length = newValue.length
          inputRef.current?.setSelectionRange(length, length)
        }, 0)
        return newValue
      })
    },
    focus: () => inputRef.current?.focus(),
    triggerAttach: () => fileInputRef.current?.click(),
  }), [])

  // ── Voice recording ────────────────────────────────────────────────────────
  function toggleRecording() {
    if (recording) {
      recognitionRef.current?.stop()
      setRecording(false)
      return
    }
    const SR = (typeof window !== "undefined") &&
      (window.SpeechRecognition || window.webkitSpeechRecognition)
    if (!SR) {
      alert("Voice input requires Chrome or Edge. Not supported in this browser.")
      return
    }
    const rec = new SR()
    rec.continuous = false
    rec.interimResults = true
    rec.lang = "en-IN"
    rec.onresult = (e) => {
      const transcript = Array.from(e.results).map((r) => r[0].transcript).join("")
      setValue(transcript)
    }
    rec.onerror = () => setRecording(false)
    rec.onend = () => setRecording(false)
    rec.start()
    recognitionRef.current = rec
    setRecording(true)
  }

  // ── File handling ──────────────────────────────────────────────────────────
  function handleFileSelect(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setAttachedFile(file)
    if (file.type.startsWith("image/")) {
      if (filePreview) URL.revokeObjectURL(filePreview)
      setFilePreview(URL.createObjectURL(file))
    } else {
      setFilePreview(null)
    }
    e.target.value = ""
  }

  function removeAttachment() {
    if (filePreview) URL.revokeObjectURL(filePreview)
    setAttachedFile(null)
    setFilePreview(null)
  }

  // ── Send ───────────────────────────────────────────────────────────────────
  async function handleSend() {
    if ((!value.trim() && !attachedFile) || sending) return
    setSending(true)
    const fileToSend = attachedFile
    const textToSend = value
    try {
      await onSend?.(textToSend, fileToSend)
      setValue("")
      setAttachedFile(null)
      setFilePreview(null)
      inputRef.current?.focus()
    } finally {
      setSending(false)
    }
  }

  const hasContent = value.trim().length > 0 || !!attachedFile

  return (
    <div className="border-t border-zinc-200/60 p-4 dark:border-zinc-800">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.pdf"
        className="hidden"
        onChange={handleFileSelect}
      />

      <div className={cls(
        "mx-auto flex flex-col rounded-3xl border bg-white shadow-sm dark:bg-zinc-950 transition-all duration-200",
        "max-w-3xl border-zinc-200 dark:border-zinc-800",
        recording && "ring-2 ring-red-400",
      )}>
        {/* File preview strip */}
        {attachedFile && (
          <div className="flex items-center gap-3 px-4 pt-3 pb-1">
            {filePreview ? (
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700">
                <img src={filePreview} alt="attachment" className="h-full w-full object-cover" />
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
                <FileImage className="h-4 w-4" />
              </div>
            )}
            <div className="flex flex-col gap-0.5 min-w-0 flex-1">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 truncate">{attachedFile.name}</span>
              <span className="text-[10px] text-zinc-400">
                {filePreview ? "Challan image — will be auto-audited" : attachedFile.type || "File"}
              </span>
            </div>
            <button
              onClick={removeAttachment}
              className="shrink-0 rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Recording indicator */}
        {recording && (
          <div className="flex items-center gap-2 px-4 pt-3 pb-1 text-xs text-red-500">
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-red-500" />
            Listening… speak now (en-IN)
          </div>
        )}

        {/* Textarea area */}
        <div className="flex-1 px-4 pt-4 pb-2">
          <textarea
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={
              recording
                ? "Listening..."
                : attachedFile
                ? "Add a message or just send to audit the challan..."
                : "How can I help you today?"
            }
            rows={1}
            className={cls(
              "w-full resize-none bg-transparent text-sm outline-none placeholder:text-zinc-400 transition-all duration-200",
              "min-h-[24px] text-left leading-6",
            )}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                handleSend()
              }
            }}
          />
        </div>

        {/* Bottom toolbar: + on left, mic/send on right */}
        <div className="flex items-center justify-between px-3 pb-3">
          <ComposerActionsPopover onAttach={() => fileInputRef.current?.click()}>
            <button
              className="inline-flex shrink-0 items-center justify-center rounded-full p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-300 transition-colors"
              title="Add attachment"
            >
              <Plus className="h-5 w-5" />
            </button>
          </ComposerActionsPopover>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={toggleRecording}
              className={cls(
                "inline-flex items-center justify-center rounded-full p-2 transition-colors",
                recording
                  ? "bg-red-500 text-white hover:bg-red-600"
                  : "text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300",
              )}
              title={recording ? "Stop recording" : "Voice input (en-IN)"}
            >
              {recording ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>
            <button
              onClick={handleSend}
              disabled={sending || busy || !hasContent}
              className={cls(
                "inline-flex shrink-0 items-center justify-center rounded-full p-2.5 transition-colors",
                hasContent
                  ? "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
                  : "bg-zinc-200 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-600 cursor-not-allowed",
              )}
            >
              {sending || busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-2 max-w-3xl px-1 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
        AI can make mistakes. Verify important legal information independently.
      </div>
    </div>
  )
})

export default Composer
