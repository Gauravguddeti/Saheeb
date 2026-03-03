"use client"

import React, { useEffect, useMemo, useRef, useState, useCallback } from "react"
import { Menu } from "lucide-react"
import Sidebar from "@/components/Sidebar"
import ChatPane from "@/components/ChatPane"
import PanicMode from "@/components/PanicMode"
import { useAuth } from "@/contexts/AuthContext"
import { conversationsApi, challansApi } from "@/lib/api"

export default function DashboardPage() {
  const { user, logout } = useAuth()

  // ── Theme ─────────────────────────────────────────────────────────────────
  const [theme, setTheme] = useState(() => {
    const saved = typeof window !== "undefined" && localStorage.getItem("theme")
    if (saved) return saved
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) return "dark"
    return "light"
  })
  useEffect(() => {
    try {
      if (theme === "dark") document.documentElement.classList.add("dark")
      else document.documentElement.classList.remove("dark")
      document.documentElement.setAttribute("data-theme", theme)
      document.documentElement.style.colorScheme = theme
      localStorage.setItem("theme", theme)
    } catch {}
  }, [theme])

  // ── Panic mode ──────────────────────────────────────────────────────────────
  const [panicMode, setPanicMode] = useState(false)

  // ── Sidebar state ─────────────────────────────────────────────────────────
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      const raw = localStorage.getItem("sidebar-collapsed")
      return raw ? JSON.parse(raw) : { pinned: true, recent: false, folders: true, templates: true }
    } catch {
      return { pinned: true, recent: false, folders: true, templates: true }
    }
  })
  useEffect(() => {
    try { localStorage.setItem("sidebar-collapsed", JSON.stringify(collapsed)) } catch {}
  }, [collapsed])

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      const saved = localStorage.getItem("sidebar-collapsed-state")
      return saved ? JSON.parse(saved) : false
    } catch { return false }
  })
  useEffect(() => {
    try { localStorage.setItem("sidebar-collapsed-state", JSON.stringify(sidebarCollapsed)) } catch {}
  }, [sidebarCollapsed])

  // ── Conversations ─────────────────────────────────────────────────────────
  const [conversations, setConversations] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [loadingConvs, setLoadingConvs] = useState(true)
  const [templates, setTemplates] = useState([])
  const [folders, setFolders] = useState([])

  // Load conversations from server
  useEffect(() => {
    conversationsApi.list()
      .then((list) => {
        setConversations(list.map((c) => ({ ...c, messages: [] })))
      })
      .catch(console.error)
      .finally(() => setLoadingConvs(false))
  }, [])

  // Load messages when conversation is selected
  useEffect(() => {
    if (!selectedId) return
    conversationsApi.get(selectedId)
      .then((data) => {
        const messages = (data.messages || []).map((m: any) => {
          // Restore challan audit cards
          if (m.role === "assistant" && typeof m.content === "string" && m.content.startsWith("__CHALLAN_AUDIT__")) {
            try {
              const auditData = JSON.parse(m.content.slice("__CHALLAN_AUDIT__".length))
              return { ...m, content: "", type: "challan_audit", auditData }
            } catch {}
          }
          // Restore image preview for user messages saved as JSON {text, img}
          if (m.role === "user" && typeof m.content === "string" && m.content.startsWith("{")) {
            try {
              const parsed = JSON.parse(m.content)
              if (parsed.text !== undefined && parsed.img !== undefined) {
                return { ...m, content: parsed.text, imagePreview: parsed.img }
              }
            } catch {}
          }
          return m
        })
        setConversations((prev) =>
          prev.map((c) => c.id === selectedId ? { ...c, messages } : c)
        )
      })
      .catch(console.error)
  }, [selectedId])

  // ── Search / filter ───────────────────────────────────────────────────────
  const [query, setQuery] = useState("")
  const searchRef = useRef(null)

  const filtered = useMemo(() => {
    if (!query.trim()) return conversations
    const q = query.toLowerCase()
    return conversations.filter(
      (c) => c.title?.toLowerCase().includes(q) || c.preview?.toLowerCase().includes(q)
    )
  }, [conversations, query])

  const pinned = filtered.filter((c) => c.pinned).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
  const recent = filtered
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    .slice(0, 20)

  const folderCounts = useMemo(() => {
    const map = Object.fromEntries(folders.map((f) => [f.name, 0]))
    for (const c of conversations) if (map[c.folder] != null) map[c.folder] += 1
    return map
  }, [conversations, folders])

  // ── Streaming state ───────────────────────────────────────────────────────
  const [isThinking, setIsThinking] = useState(false)
  const [thinkingConvId, setThinkingConvId] = useState(null)
  const [streamingText, setStreamingText] = useState("")
  const [streamingConvId, setStreamingConvId] = useState(null)
  const abortRef = useRef(null)

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "n") {
        e.preventDefault()
        createNewChat()
      }
      if (!e.metaKey && !e.ctrlKey && e.key === "/") {
        const tag = document.activeElement?.tagName?.toLowerCase()
        if (tag !== "input" && tag !== "textarea") {
          e.preventDefault()
          searchRef.current?.focus()
        }
      }
      if (e.key === "Escape" && sidebarOpen) setSidebarOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [sidebarOpen])

  // ── Actions ───────────────────────────────────────────────────────────────
  async function createNewChat() {
    try {
      const conv = await conversationsApi.create("New Chat")
      const item = { ...conv, messages: [] }
      setConversations((prev) => [item, ...prev])
      setSelectedId(item.id)
      setSidebarOpen(false)
    } catch (err) {
      console.error("Failed to create conversation:", err)
      // Fallback: local-only placeholder
      const id = Math.random().toString(36).slice(2)
      const item = {
        id,
        title: "New Chat",
        updatedAt: new Date().toISOString(),
        messageCount: 0,
        preview: "Say hello to start...",
        pinned: false,
        folder: null,
        messages: [],
      }
      setConversations((prev) => [item, ...prev])
      setSelectedId(id)
      setSidebarOpen(false)
    }
  }

  function createFolder() {
    const name = prompt("Folder name")
    if (!name) return
    if (folders.some((f) => f.name.toLowerCase() === name.toLowerCase()))
      return alert("Folder already exists.")
    setFolders((prev) => [...prev, { id: Math.random().toString(36).slice(2), name }])
  }

  async function deleteConversation(id: string) {
    // Optimistically remove from list
    setConversations((prev) => prev.filter((c) => c.id !== id))
    if (selectedId === id) setSelectedId(null)
    try {
      await conversationsApi.delete(id)
    } catch (err) {
      console.error("Failed to delete conversation:", err)
    }
  }

  async function togglePin(id: string) {
    const conv = conversations.find((c) => c.id === id)
    if (!conv) return
    const newPinned = !conv.pinned
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, pinned: newPinned } : c))
    )
    try {
      await conversationsApi.update(id, { pinned: newPinned })
    } catch (err) {
      console.error("Failed to pin/unpin:", err)
      // revert
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, pinned: conv.pinned } : c)))
    }
  }

  async function sendMessage(convId: string, content: string, file?: File) {
    // If an image file is attached, run challan audit instead of normal chat
    if (file && file.type.startsWith("image/")) {
      return handleChallanAudit(convId, content, file)
    }

    if (!content.trim()) return

    const now = new Date().toISOString()
    const userMsg = {
      id: Math.random().toString(36).slice(2),
      role: "user",
      content,
      createdAt: now,
    }

    // Optimistically add user message
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== convId) return c
        const msgs = [...(c.messages || []), userMsg]
        return { ...c, messages: msgs, updatedAt: now, preview: content.slice(0, 80) }
      })
    )

    setIsThinking(true)
    setThinkingConvId(convId)
    setStreamingText("")
    setStreamingConvId(convId)

    // Build history for streaming endpoint
    const conv = conversations.find((c) => c.id === convId)
    const history = (conv?.messages || []).map((m) => ({
      role: m.role,
      content: m.content,
    }))

    try {
      const controller = new AbortController()
      abortRef.current = controller

      const response = await conversationsApi.chatStream(convId, content)

      if (!response.ok) throw new Error(`Server error ${response.status}`)

      const reader = response.body?.getReader()
      const decoder = new TextDecoder()
      let accumulated = ""
      let buffer = ""
      let capturedSources: string[] = []

      setIsThinking(false)

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split("\n")
        buffer = lines.pop() ?? ""

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue
          const data = line.slice(6).trim()
          if (!data) continue
          try {
            const parsed = JSON.parse(data)
            if (parsed.type === "token") {
              accumulated += parsed.content
              setStreamingText(accumulated)
            } else if (parsed.type === "sources") {
              capturedSources = parsed.sources || []
            } else if (parsed.type === "done") {
              // Stream complete
            } else if (parsed.type === "error") {
              throw new Error(parsed.message || "Stream error")
            }
          } catch (parseErr) {
            // Fallback: treat as raw text chunk
            accumulated += data
            setStreamingText(accumulated)
          }
        }
      }

      // Finalize streamed message
      const botMsg = {
        id: Math.random().toString(36).slice(2),
        role: "assistant",
        content: accumulated || "Done.",
        sources: capturedSources,
        createdAt: new Date().toISOString(),
      }

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c
          // Auto-update title if it was "New Chat"
          const newTitle = c.title === "New Chat" && c.messages.length <= 1
            ? content.slice(0, 50)
            : c.title
          const msgs = [...(c.messages || []), botMsg]
          return {
            ...c,
            title: newTitle,
            messages: msgs,
            updatedAt: new Date().toISOString(),
            preview: botMsg.content.slice(0, 80),
          }
        })
      )
    } catch (err) {
      if (err.name === "AbortError") {
        // User paused — keep partial text
      } else {
        console.error("Stream error:", err)
        const errMsg = {
          id: Math.random().toString(36).slice(2),
          role: "assistant",
          content: "Sorry, there was an error. Please try again.",
          createdAt: new Date().toISOString(),
        }
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== convId) return c
            return { ...c, messages: [...(c.messages || []), errMsg] }
          })
        )
      }
    } finally {
      setIsThinking(false)
      setThinkingConvId(null)
      setStreamingText("")
      setStreamingConvId(null)
      abortRef.current = null
    }
  }

  async function handleChallanAudit(convId: string, content: string, file: File) {
    const now = new Date().toISOString()

    // Generate a compressed thumbnail (max 400px) as a persistent base64 data URL
    const imagePreview: string = await new Promise((resolve) => {
      const img = new Image()
      const blobUrl = URL.createObjectURL(file)
      img.onload = () => {
        URL.revokeObjectURL(blobUrl)
        const MAX = 400
        const scale = Math.min(MAX / img.width, MAX / img.height, 1)
        const canvas = document.createElement("canvas")
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL("image/jpeg", 0.75))
      }
      img.onerror = () => { URL.revokeObjectURL(blobUrl); resolve("") }
      img.src = blobUrl
    })

    // Add user message with image preview
    const userMsg = {
      id: Math.random().toString(36).slice(2),
      role: "user",
      content: content || "Please audit this challan.",
      imagePreview,
      createdAt: now,
    }
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== convId) return c
        return { ...c, messages: [...(c.messages || []), userMsg], updatedAt: now }
      })
    )

    setIsThinking(true)
    setThinkingConvId(convId)

    try {
      const response = await challansApi.audit(file, convId, content || "Please audit this challan.", imagePreview || undefined)
      if (!response.ok) throw new Error(`Audit failed: ${response.status}`)
      const data = await response.json()

      // Non-challan document — show as a regular text message
      if (!data.is_challan) {
        const textMsg = {
          id: Math.random().toString(36).slice(2),
          role: "assistant",
          content: data.message || data.description || "I couldn't identify this as a traffic challan. Please upload a clear photo of a challan notice or fine slip.",
          createdAt: new Date().toISOString(),
        }
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== convId) return c
            return { ...c, messages: [...(c.messages || []), textMsg], updatedAt: new Date().toISOString() }
          })
        )
        return
      }

      const botMsg = {
        id: Math.random().toString(36).slice(2),
        role: "assistant",
        content: "",
        type: "challan_audit",
        auditData: data,
        createdAt: new Date().toISOString(),
      }

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c
          const newTitle = c.title === "New Chat" && (c.messages || []).length <= 1
            ? "Challan Audit"
            : c.title
          return {
            ...c,
            title: newTitle,
            messages: [...(c.messages || []), botMsg],
            updatedAt: new Date().toISOString(),
            preview: `Challan audit: ${data.verdict || "completed"}`,
          }
        })
      )
    } catch (err) {
      console.error("Challan audit error:", err)
      const errMsg = {
        id: Math.random().toString(36).slice(2),
        role: "assistant",
        content: "Failed to audit the challan. Please ensure the image is clear and try again.",
        createdAt: new Date().toISOString(),
      }
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c
          return { ...c, messages: [...(c.messages || []), errMsg] }
        })
      )
    } finally {
      setIsThinking(false)
      setThinkingConvId(null)
    }
  }

  function editMessage(convId, messageId, newContent) {
    const now = new Date().toISOString()
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== convId) return c
        const msgs = (c.messages || []).map((m) =>
          m.id === messageId ? { ...m, content: newContent, editedAt: now } : m
        )
        return { ...c, messages: msgs }
      })
    )
  }

  function resendMessage(convId, messageId) {
    const conv = conversations.find((c) => c.id === convId)
    const msg = conv?.messages?.find((m) => m.id === messageId)
    if (!msg) return
    sendMessage(convId, msg.content)
  }

  function pauseThinking() {
    abortRef.current?.abort()
    setIsThinking(false)
    setThinkingConvId(null)
  }

  const composerRef = useRef(null)

  function handleUseTemplate(template) {
    composerRef.current?.insertTemplate(template.content)
  }

  const selected = conversations.find((c) => c.id === selectedId) || null

  // Inject streaming text as a transient last message for live display
  const selectedWithStreaming = selected && streamingConvId === selected.id && streamingText
    ? {
        ...selected,
        messages: [
          ...(selected.messages || []),
          {
            id: "__streaming__",
            role: "assistant",
            content: streamingText,
            createdAt: new Date().toISOString(),
            streaming: true,
          },
        ],
      }
    : selected

  return (
    <div className="h-screen w-full bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {panicMode && <PanicMode onClose={() => setPanicMode(false)} />}
      {/* Mobile top bar */}
      <div className="md:hidden sticky top-0 z-40 flex items-center gap-3 border-b border-zinc-200/60 bg-white/80 px-3 py-2 backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/70">
        <button
          onClick={() => setSidebarOpen(true)}
          className="inline-flex items-center justify-center rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          aria-label="Open sidebar"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2 text-sm font-semibold tracking-tight">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-black">S</span>
          Saheeb
        </div>
      </div>

      <div className="mx-auto flex h-[calc(100vh-0px)] max-w-[1400px]">
        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          theme={theme}
          setTheme={setTheme}
          collapsed={collapsed}
          setCollapsed={setCollapsed}
          sidebarCollapsed={sidebarCollapsed}
          setSidebarCollapsed={setSidebarCollapsed}
          conversations={conversations}
          pinned={pinned}
          recent={recent}
          folders={folders}
          folderCounts={folderCounts}
          selectedId={selectedId}
          onSelect={(id) => setSelectedId(id)}
          togglePin={togglePin}
          query={query}
          setQuery={setQuery}
          searchRef={searchRef}
          createFolder={createFolder}
          createNewChat={createNewChat}
          templates={templates}
          setTemplates={setTemplates}
          onUseTemplate={handleUseTemplate}
          onDelete={deleteConversation}
          user={user}
          onLogout={logout}
          onPanic={() => setPanicMode(true)}
        />

        <main className="relative flex min-w-0 flex-1 flex-col">
          {/* Empty state */}
          {!selected && (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-2xl font-black">
                S
              </div>
              <div>
                <h2 className="text-xl font-semibold">Know Your Traffic Rights</h2>
                <p className="mt-1 text-sm text-zinc-500">
                  Ask anything about the Motor Vehicles Act, penalties, or your rights during a traffic stop.
                </p>
              </div>
              <button
                onClick={createNewChat}
                className="rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-100"
              >
                Start new chat
              </button>

              {/* Quick prompts */}
              <div className="mt-2 flex flex-wrap justify-center gap-2 max-w-md">
                {[
                  "What is the fine for jumping a red light?",
                  "Can police seize my vehicle without reason?",
                  "What documents must I carry while driving?",
                  "Explain Section 185 of the Motor Vehicles Act",
                ].map((prompt) => (
                  <button
                    key={prompt}
                    onClick={async () => {
                      try {
                        const conv = await conversationsApi.create(prompt.slice(0, 50))
                        const item = { ...conv, messages: [] }
                        setConversations((prev) => [item, ...prev])
                        setSelectedId(item.id)
                        setTimeout(() => sendMessage(item.id, prompt), 100)
                      } catch {}
                    }}
                    className="rounded-full border border-zinc-200 px-3 py-1.5 text-xs text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selected && (
            <ChatPane
              ref={composerRef}
              conversation={selectedWithStreaming}
              onSend={(content, file) => selected && sendMessage(selected.id, content, file)}
              onEditMessage={(messageId, newContent) =>
                selected && editMessage(selected.id, messageId, newContent)
              }
              onResendMessage={(messageId) => selected && resendMessage(selected.id, messageId)}
              isThinking={isThinking && thinkingConvId === selected?.id}
              onPauseThinking={pauseThinking}
            />
          )}
        </main>
      </div>
    </div>
  )
}
