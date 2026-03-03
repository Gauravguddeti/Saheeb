import { useState, useRef, useEffect, useCallback } from 'react'

const API_URL = 'http://localhost:8000/api'

// How often (ms) to flush transcript buffer to backend for analysis
const FLUSH_INTERVAL_MS = 6000

export default function PanicMode({ onClose }) {
  const [isListening, setIsListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [currentAlert, setCurrentAlert] = useState(null)  // { text, timestamp }
  const [alertHistory, setAlertHistory] = useState([])
  const [status, setStatus] = useState('idle')  // idle | listening | analyzing | error

  const recognitionRef = useRef(null)
  const bufferRef = useRef('')       // accumulates new transcript between flushes
  const flushTimerRef = useRef(null)
  const flashRef = useRef(null)

  // ─── Flash screen on alert ─────────────────────────────────────────────
  const triggerAlert = useCallback((alertText) => {
    setCurrentAlert({ text: alertText, timestamp: new Date() })
    setAlertHistory(prev => [{ text: alertText, timestamp: new Date() }, ...prev.slice(0, 9)])

    // Haptic feedback
    if (navigator.vibrate) {
      navigator.vibrate([400, 100, 400, 100, 400])
    }

    // Flash the screen
    if (flashRef.current) {
      flashRef.current.classList.add('panic-flash--active')
      setTimeout(() => {
        if (flashRef.current) flashRef.current.classList.remove('panic-flash--active')
      }, 2000)
    }
  }, [])

  // ─── Flush buffer to backend ────────────────────────────────────────────
  const flushBuffer = useCallback(async () => {
    const chunk = bufferRef.current.trim()
    bufferRef.current = ''
    if (!chunk) return

    setStatus('analyzing')
    try {
      const res = await fetch(`${API_URL}/analyze-encounter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript_chunk: chunk }),
      })
      if (!res.ok) return

      const data = await res.json()
      if (!data.is_safe && data.alert) {
        triggerAlert(data.alert)
      } else {
        setCurrentAlert(null)
      }
    } catch {
      // Silently fail — don't interrupt user during a real encounter
    } finally {
      setStatus('listening')
    }
  }, [triggerAlert])

  // ─── Start continuous listening ─────────────────────────────────────────
  const startListening = useCallback(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setStatus('error')
      return
    }

    const recognition = new SpeechRecognition()
    recognition.lang = 'en-IN'
    recognition.continuous = true
    recognition.interimResults = true

    recognition.onresult = (event) => {
      const allText = Array.from(event.results)
        .map(r => r[0].transcript)
        .join(' ')
      setTranscript(allText)
      bufferRef.current = allText
    }

    recognition.onerror = (e) => {
      if (e.error !== 'no-speech') setStatus('error')
    }

    recognition.onend = () => {
      // Auto-restart if still supposed to be listening
      if (recognitionRef.current === recognition) {
        recognition.start()
      }
    }

    recognitionRef.current = recognition
    recognition.start()
    setIsListening(true)
    setStatus('listening')

    // Start periodic flush timer
    flushTimerRef.current = setInterval(flushBuffer, FLUSH_INTERVAL_MS)
  }, [flushBuffer])

  // ─── Stop everything ────────────────────────────────────────────────────
  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      const r = recognitionRef.current
      recognitionRef.current = null  // prevent auto-restart
      r.stop()
    }
    if (flushTimerRef.current) {
      clearInterval(flushTimerRef.current)
      flushTimerRef.current = null
    }
    // Do one final flush
    flushBuffer()
    setIsListening(false)
    setStatus('idle')
  }, [flushBuffer])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        const r = recognitionRef.current
        recognitionRef.current = null
        r.stop()
      }
      if (flushTimerRef.current) clearInterval(flushTimerRef.current)
    }
  }, [])

  const statusLabel = {
    idle: '● STANDBY',
    listening: '🔴 LIVE — RECORDING',
    analyzing: '⚡ ANALYZING...',
    error: '⚠️ MIC UNAVAILABLE',
  }[status]

  return (
    <div className="panic-overlay">
      {/* Screen flash layer */}
      <div className="panic-flash" ref={flashRef} />

      {/* Header bar */}
      <div className="panic-header">
        <div className="panic-header__badge">🚨 ENCOUNTER MODE</div>
        <div className="panic-header__status">{statusLabel}</div>
        <button className="panic-header__close" onClick={() => { stopListening(); onClose() }}>
          ✕ EXIT
        </button>
      </div>

      {/* Main alert / safe zone */}
      <div className="panic-main">
        {currentAlert ? (
          <div className="panic-alert-card">
            <div className="panic-alert-card__icon">🚨</div>
            <div className="panic-alert-card__text">{currentAlert.text}</div>
            <button className="panic-alert-card__dismiss" onClick={() => setCurrentAlert(null)}>
              Dismiss
            </button>
          </div>
        ) : (
          <div className={`panic-safe-zone ${isListening ? 'panic-safe-zone--active' : ''}`}>
            <div className="panic-safe-zone__icon">{isListening ? '🎙️' : '🛡️'}</div>
            <div className="panic-safe-zone__label">
              {isListening ? 'MONITORING...' : 'PRESS START'}
            </div>
            {isListening && (
              <div className="panic-safe-zone__sublabel">Listening for rights violations</div>
            )}
          </div>
        )}

        {/* Start / Stop button */}
        <button
          className={`panic-toggle-btn ${isListening ? 'panic-toggle-btn--stop' : 'panic-toggle-btn--start'}`}
          onClick={isListening ? stopListening : startListening}
        >
          {isListening ? '⏹ STOP MONITORING' : '▶ START MONITORING'}
        </button>
      </div>

      {/* Live transcript */}
      {transcript && (
        <div className="panic-transcript">
          <div className="panic-transcript__label">TRANSCRIPT</div>
          <div className="panic-transcript__text">{transcript}</div>
        </div>
      )}

      {/* Alert history */}
      {alertHistory.length > 0 && (
        <div className="panic-history">
          <div className="panic-history__label">ALERT LOG</div>
          {alertHistory.map((a, i) => (
            <div key={i} className="panic-history__item">
              <span className="panic-history__time">
                {a.timestamp.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
              <span className="panic-history__msg">{a.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Footer tip */}
      <div className="panic-footer">
        <p>💡 Keep your phone screen-down. App will vibrate if a violation is detected.</p>
        <p>No audio will be played — monitoring is silent and discreet.</p>
      </div>
    </div>
  )
}
