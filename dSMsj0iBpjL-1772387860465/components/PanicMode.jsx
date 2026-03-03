"use client"
import { useState, useRef, useEffect, useCallback } from "react"

const API_URL = "/api"
const FLUSH_INTERVAL_MS = 6000

export default function PanicMode({ onClose }) {
  const [isListening, setIsListening] = useState(false)
  const [transcript, setTranscript] = useState("")
  const [currentAlert, setCurrentAlert] = useState(null)
  const [alertHistory, setAlertHistory] = useState([])
  const [status, setStatus] = useState("idle") // idle | listening | analyzing | error

  const recognitionRef = useRef(null)
  const bufferRef = useRef("")
  const flushTimerRef = useRef(null)
  const flashRef = useRef(null)

  const triggerAlert = useCallback((alertText) => {
    setCurrentAlert({ text: alertText, timestamp: new Date() })
    setAlertHistory((prev) => [{ text: alertText, timestamp: new Date() }, ...prev.slice(0, 9)])
    if (navigator.vibrate) navigator.vibrate([400, 100, 400, 100, 400])
    if (flashRef.current) {
      flashRef.current.style.opacity = "1"
      setTimeout(() => { if (flashRef.current) flashRef.current.style.opacity = "0" }, 2000)
    }
  }, [])

  const flushBuffer = useCallback(async () => {
    const chunk = bufferRef.current.trim()
    bufferRef.current = ""
    if (!chunk) return
    setStatus("analyzing")
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null
      const res = await fetch(`${API_URL}/analyze-encounter`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ transcript_chunk: chunk }),
      })
      if (!res.ok) return
      const data = await res.json()
      if (!data.is_safe && data.alert) triggerAlert(data.alert)
      else setCurrentAlert(null)
    } catch {
      // Silent fail — don't disrupt the user during a real encounter
    } finally {
      setStatus("listening")
    }
  }, [triggerAlert])

  const startListening = useCallback(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) { setStatus("error"); return }

    const recognition = new SpeechRecognition()
    recognition.lang = "en-IN"
    recognition.continuous = true
    recognition.interimResults = true

    recognition.onresult = (event) => {
      const allText = Array.from(event.results).map((r) => r[0].transcript).join(" ")
      setTranscript(allText)
      bufferRef.current = allText
    }
    recognition.onerror = (e) => { if (e.error !== "no-speech") setStatus("error") }
    recognition.onend = () => {
      if (recognitionRef.current === recognition) recognition.start()
    }

    recognitionRef.current = recognition
    recognition.start()
    setIsListening(true)
    setStatus("listening")
    flushTimerRef.current = setInterval(flushBuffer, FLUSH_INTERVAL_MS)
  }, [flushBuffer])

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      const r = recognitionRef.current
      recognitionRef.current = null
      r.stop()
    }
    if (flushTimerRef.current) { clearInterval(flushTimerRef.current); flushTimerRef.current = null }
    flushBuffer()
    setIsListening(false)
    setStatus("idle")
  }, [flushBuffer])

  useEffect(() => () => {
    if (recognitionRef.current) { const r = recognitionRef.current; recognitionRef.current = null; r.stop() }
    if (flushTimerRef.current) clearInterval(flushTimerRef.current)
  }, [])

  const statusMap = {
    idle: { label: "● STANDBY", color: "text-zinc-400" },
    listening: { label: "🔴 LIVE — RECORDING", color: "text-red-400" },
    analyzing: { label: "⚡ ANALYZING...", color: "text-yellow-400" },
    error: { label: "⚠️ MIC UNAVAILABLE", color: "text-orange-400" },
  }
  const { label: statusLabel, color: statusColor } = statusMap[status] || statusMap.idle

  return (
    <div className="fixed inset-0 z-[200] flex flex-col bg-zinc-950 text-white">
      {/* Screen flash overlay */}
      <div
        ref={flashRef}
        className="pointer-events-none absolute inset-0 z-10 bg-red-500 transition-opacity duration-300"
        style={{ opacity: 0 }}
      />

      {/* Header */}
      <div className="relative z-20 flex items-center justify-between border-b border-zinc-800 bg-zinc-900/80 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-red-600 px-3 py-1 text-xs font-bold tracking-widest text-white">
            🚨 ENCOUNTER MODE
          </span>
          <span className={`text-xs font-mono font-semibold ${statusColor}`}>{statusLabel}</span>
        </div>
        <button
          onClick={() => { stopListening(); onClose() }}
          className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-700"
        >
          ✕ EXIT
        </button>
      </div>

      {/* Main content */}
      <div className="relative z-20 flex flex-1 flex-col items-center justify-center gap-6 p-6">
        {currentAlert ? (
          <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-red-950/60 p-6 text-center shadow-2xl shadow-red-900/40">
            <div className="mb-3 text-4xl">🚨</div>
            <p className="mb-4 text-lg font-bold leading-snug text-red-200">{currentAlert.text}</p>
            <button
              onClick={() => setCurrentAlert(null)}
              className="rounded-full bg-red-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-red-600"
            >
              Dismiss
            </button>
          </div>
        ) : (
          <div
            className={`flex flex-col items-center gap-3 rounded-2xl border px-12 py-10 transition-all duration-500 ${
              isListening
                ? "border-red-500/50 bg-red-950/30 shadow-2xl shadow-red-900/30"
                : "border-zinc-700 bg-zinc-900"
            }`}
          >
            <div className="text-5xl">{isListening ? "🎙️" : "🛡️"}</div>
            <div className="text-xl font-bold tracking-wide">
              {isListening ? "MONITORING..." : "PRESS START"}
            </div>
            {isListening && (
              <div className="text-sm text-zinc-400">Listening for rights violations</div>
            )}
          </div>
        )}

        <button
          onClick={isListening ? stopListening : startListening}
          className={`rounded-full px-10 py-3 text-sm font-bold tracking-wide transition-all ${
            isListening
              ? "bg-red-600 shadow-lg shadow-red-900/40 hover:bg-red-700"
              : "bg-white text-zinc-900 shadow-lg hover:bg-zinc-100"
          }`}
        >
          {isListening ? "⏹ STOP MONITORING" : "▶ START MONITORING"}
        </button>
      </div>

      {/* Transcript */}
      {transcript && (
        <div className="relative z-20 border-t border-zinc-800 bg-zinc-900/60 px-4 py-3">
          <div className="mb-1 text-[10px] font-bold tracking-widest text-zinc-500">TRANSCRIPT</div>
          <p className="text-sm text-zinc-400 leading-relaxed line-clamp-3">{transcript}</p>
        </div>
      )}

      {/* Alert history */}
      {alertHistory.length > 0 && (
        <div className="relative z-20 max-h-36 overflow-y-auto border-t border-zinc-800 bg-zinc-900/60 px-4 py-3">
          <div className="mb-2 text-[10px] font-bold tracking-widest text-zinc-500">ALERT LOG</div>
          <div className="flex flex-col gap-1.5">
            {alertHistory.map((a, i) => (
              <div key={i} className="flex items-start gap-2 text-xs">
                <span className="shrink-0 font-mono text-zinc-500">
                  {a.timestamp.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                </span>
                <span className="text-red-300">{a.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="relative z-20 border-t border-zinc-800 bg-zinc-900/60 px-4 py-3 text-center text-xs text-zinc-500">
        💡 Keep your phone screen-down. App will vibrate if a violation is detected. Monitoring is silent and discreet.
      </div>
    </div>
  )
}
