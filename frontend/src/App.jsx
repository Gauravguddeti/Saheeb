import { useState, useRef, useEffect, useCallback } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import PanicMode from './PanicMode'
import ChallanAudit from './ChallanAudit'

const API_URL = 'http://localhost:8000/api'

const SUGGESTIONS = [
  "🚗 I forgot my licence and the cop is asking for ₹2000",
  "🍺 What's the penalty for drunk driving?",
  "⛑️ Fine for not wearing helmet?",
  "📱 Can I get fined for using phone while driving?",
  "🏎️ What happens if I get caught over-speeding?",
  "🛡️ A cop is demanding cash without giving a receipt",
]

function App() {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [isListening, setIsListening] = useState(false)
  const [streamingText, setStreamingText] = useState('')
  const [showPanic, setShowPanic] = useState(false)
  const [showChallan, setShowChallan] = useState(false)
  const chatAreaRef = useRef(null)
  const inputRef = useRef(null)
  const recognitionRef = useRef(null)

  // ─── Scroll to bottom ─────────────────────────────────────────────
  const scrollToBottom = useCallback(() => {
    const el = chatAreaRef.current
    if (el) {
      requestAnimationFrame(() => { el.scrollTop = el.scrollHeight })
    }
  }, [])

  useEffect(() => { scrollToBottom() }, [messages, loading, streamingText, scrollToBottom])

  useEffect(() => {
    if (error) {
      const t = setTimeout(() => setError(null), 4000)
      return () => clearTimeout(t)
    }
  }, [error])

  // ─── Voice Input (Web Speech API) ─────────────────────────────────
  const startVoice = useCallback(() => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      setError('Voice input not supported in this browser')
      return
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    const recognition = new SpeechRecognition()
    recognition.lang = 'en-IN'  // Indian English — handles Hinglish well
    recognition.interimResults = true
    recognition.continuous = false

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map(r => r[0].transcript)
        .join('')
      setInput(transcript)
    }

    recognition.onend = () => { setIsListening(false) }
    recognition.onerror = (e) => {
      setIsListening(false)
      if (e.error !== 'no-speech') setError(`Voice error: ${e.error}`)
    }

    recognitionRef.current = recognition
    recognition.start()
    setIsListening(true)
  }, [])

  const stopVoice = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop()
      setIsListening(false)
    }
  }, [])

  // ─── Send Message (with SSE streaming) ────────────────────────────
  const sendMessage = async (text) => {
    const userMsg = text.trim()
    if (!userMsg || loading) return

    const currentHistory = messages.map(m => ({
      role: m.role,
      content: m.content,
    }))

    setMessages(prev => [...prev, { role: 'user', content: userMsg }])
    setInput('')
    setLoading(true)
    setStreamingText('')
    setError(null)

    try {
      const res = await fetch(`${API_URL}/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg,
          history: currentHistory,
        }),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || `Server error (${res.status})`)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let fullResponse = ''
      let sources = []

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const text = decoder.decode(value, { stream: true })
        const lines = text.split('\n')

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const data = JSON.parse(line.slice(6))

            if (data.type === 'token') {
              fullResponse += data.content
              setStreamingText(fullResponse)
            } else if (data.type === 'sources') {
              sources = data.sources || []
            } else if (data.type === 'error') {
              throw new Error(data.message)
            }
          } catch (parseErr) {
            // Skip malformed SSE lines
            if (parseErr.message && !parseErr.message.includes('JSON')) throw parseErr
          }
        }
      }

      // Finalize: replace streaming text with actual message
      setStreamingText('')
      setMessages(prev => [...prev, {
        role: 'bot',
        content: fullResponse || "I couldn't generate a response. Please try again.",
        sources,
      }])

    } catch (err) {
      setStreamingText('')
      setError(err.message || 'Failed to connect to server')
      setMessages(prev => [...prev, {
        role: 'bot',
        content: "Couldn't reach the server. Make sure the backend is running (`python backend/server.py`). 🔧",
        sources: [],
      }])
    } finally {
      setLoading(false)
      inputRef.current?.focus()
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    sendMessage(input)
  }

  // ─── New Chat ─────────────────────────────────────────────────────
  const handleNewChat = () => {
    setMessages([])
    setInput('')
    setLoading(false)
    setStreamingText('')
    setError(null)
    inputRef.current?.focus()
  }

  // ─── Render ───────────────────────────────────────────────────────
  return (
    <div className="app">
      {/* Panic Mode Overlay */}
      {showPanic && <PanicMode onClose={() => setShowPanic(false)} />}

      {/* Challan Audit Overlay */}
      {showChallan && <ChallanAudit onClose={() => setShowChallan(false)} />}

      {/* Header */}
      <header className="header">
        <div className="header__icon">⚖️</div>
        <div className="header__text">
          <h1>Street-Smart Legal Advisor</h1>
          <p>Indian Motor Vehicle Act — Know Your Rights</p>
        </div>
        <div className="header__actions">
          <button
            className="header__challan-btn"
            onClick={() => setShowChallan(true)}
            title="Audit a challan"
          >
            📸 Audit Challan
          </button>
          {messages.length > 0 && (
            <button className="header__new-chat" onClick={handleNewChat} title="New Chat">
              ✦ New Chat
            </button>
          )}
          <div className="header__status">
            <span className="header__status-dot"></span>
            Online
          </div>
        </div>
      </header>

      {/* Chat Area */}
      <div className="chat-area" ref={chatAreaRef}>
        {messages.length === 0 && !streamingText ? (
          <div className="welcome">
            <div className="welcome__emoji">🚗</div>
            <h2 className="welcome__title">What's the situation?</h2>
            <p className="welcome__subtitle">
              Got pulled over? Confused about a fine? Ask anything about Indian traffic laws.
              I'll give you the exact section, fine, and your rights.
            </p>
            <div className="welcome__suggestions">
              {SUGGESTIONS.map((s, i) => (
                <button
                  key={i}
                  className="welcome__suggestion"
                  onClick={() => sendMessage(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg, i) => (
              <div key={i} className={`message message--${msg.role}`}>
                <div className="message__avatar">
                  {msg.role === 'user' ? '🧑' : '⚖️'}
                </div>
                <div className="message__bubble">
                  {msg.role === 'bot' ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {msg.content}
                    </ReactMarkdown>
                  ) : (
                    msg.content
                  )}
                  {msg.role === 'bot' && msg.sources && msg.sources.length > 0 && (
                    <div className="message__sources">
                      {msg.sources.map((src, j) => (
                        <span key={j} className="message__source">📄 {src}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {/* Streaming response */}
            {streamingText && (
              <div className="message message--bot">
                <div className="message__avatar">⚖️</div>
                <div className="message__bubble message__bubble--streaming">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {streamingText}
                  </ReactMarkdown>
                  <span className="streaming-cursor">▊</span>
                </div>
              </div>
            )}

            {/* Typing indicator (before streaming starts) */}
            {loading && !streamingText && (
              <div className="typing">
                <div className="typing__avatar">⚖️</div>
                <div className="typing__bubble">
                  <span className="typing__dot"></span>
                  <span className="typing__dot"></span>
                  <span className="typing__dot"></span>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Input Area */}
      <div className="input-area">
        <form className="input-area__form" onSubmit={handleSubmit}>
          <button
            type="button"
            className={`input-area__voice ${isListening ? 'input-area__voice--active' : ''}`}
            onClick={isListening ? stopVoice : startVoice}
            title={isListening ? 'Stop recording' : 'Voice input'}
            disabled={loading}
          >
            {isListening ? '⏹' : '🎤'}
          </button>
          <input
            ref={inputRef}
            className="input-area__input"
            type="text"
            placeholder={isListening ? 'Listening...' : 'Describe your situation...'}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            autoFocus
          />
          <button
            className="input-area__btn"
            type="submit"
            disabled={loading || !input.trim()}
            title="Send"
          >
            ➤
          </button>
        </form>
        <p className="input-area__hint">
          Powered by MVA 1988 + Hybrid Search · AI-generated, not legal advice
        </p>
      </div>

      {/* Floating Panic (SOS) Button */}
      {!showPanic && (
        <button
          className="panic-fab"
          onClick={() => setShowPanic(true)}
          title="Panic Mode — Live Encounter Monitor"
          aria-label="Activate Panic Mode"
        >
          🚨
        </button>
      )}

      {/* Error toast */}
      {error && <div className="error-toast">⚠️ {error}</div>}
    </div>
  )
}

export default App
