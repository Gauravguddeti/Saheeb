/**
 * api.ts — Typed fetch client for the Saheeb backend (proxied via Next.js → FastAPI)
 */

import { getToken } from "./auth"

const BASE = "/api"

class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
    this.name = "ApiError"
  }
}

async function request<T>(
  path: string,
  opts: RequestInit = {},
  auth = true,
): Promise<T> {
  const headers: Record<string, string> = {
    ...(opts.body && !(opts.body instanceof FormData)
      ? { "Content-Type": "application/json" }
      : {}),
    ...(opts.headers as Record<string, string> | undefined),
  }

  if (auth) {
    const token = getToken()
    if (token) headers["Authorization"] = `Bearer ${token}`
  }

  const res = await fetch(`${BASE}${path}`, { ...opts, headers })

  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: "Unknown error" }))
    throw new ApiError(res.status, body.detail || `HTTP ${res.status}`)
  }

  return res.json() as Promise<T>
}

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const authApi = {
  register: (email: string, name: string, password: string) =>
    request<{ token: string; user: { id: string; email: string; name: string } }>(
      "/auth/register",
      { method: "POST", body: JSON.stringify({ email, name, password }) },
      false,
    ),

  login: (email: string, password: string) =>
    request<{ token: string; user: { id: string; email: string; name: string } }>(
      "/auth/login",
      { method: "POST", body: JSON.stringify({ email, password }) },
      false,
    ),

  me: () =>
    request<{ id: string; email: string; name: string }>("/auth/me"),
}

// ─── Conversations ────────────────────────────────────────────────────────────
export interface Conversation {
  id: string
  user_id: string
  title: string
  preview: string
  pinned: number
  folder: string
  created_at: string
  updated_at: string
  messages?: Message[]
}

export interface Message {
  id: string
  conversation_id: string
  role: "user" | "assistant"
  content: string
  attachments: Attachment[]
  created_at: string
}

export interface Attachment {
  type: "image" | "document"
  name: string
  url?: string
  data?: string  // base64
}

export const conversationsApi = {
  list: () => request<Conversation[]>("/conversations"),

  create: () => request<Conversation>("/conversations", { method: "POST" }),

  get: (id: string) => request<Conversation & { messages: Message[] }>(`/conversations/${id}`),

  update: (id: string, data: { title?: string; pinned?: boolean; folder?: string }) =>
    request<{ ok: boolean }>(`/conversations/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    request<{ ok: boolean }>(`/conversations/${id}`, { method: "DELETE" }),

  /** Streaming chat — returns the raw Response so caller can consume SSE */
  chatStream: (convId: string, message: string): Promise<Response> => {
    const token = getToken()
    return fetch(`${BASE}/conversations/${convId}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ message, conversation_id: convId }),
    })
  },
}

// ─── Legacy anonymous chat (kept for backward compatibility) ──────────────────
export const chatApi = {
  stream: (message: string, history: { role: string; content: string }[]): Promise<Response> => {
    const token = getToken()
    return fetch(`${BASE}/chat/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ message, history }),
    })
  },
}

// ─── Challan Audits ───────────────────────────────────────────────────────────
export interface ChallanAudit {
  id: string
  user_id: string
  image_filename: string | null
  extracted_data: {
    sections?: string[]
    offence?: string
    fine_amount?: string
    vehicle_number?: string | null
    date?: string | null
  }
  audit_result: Record<string, unknown>
  is_valid: boolean | null
  charged_fine: string
  legal_fine: string
  verdict: string
  advice_text: string
  created_at: string
}

export const challansApi = {
  list: () => request<ChallanAudit[]>("/challans"),

  delete: (id: string) =>
    request<{ ok: boolean }>(`/challans/${id}`, { method: "DELETE" }),

  audit: (file: File, convId?: string, userContent?: string, imageThumbnail?: string): Promise<Response> => {
    const token = getToken()
    const form = new FormData()
    form.append("file", file)
    if (convId) form.append("conv_id", convId)
    if (userContent) form.append("user_content", userContent)
    if (imageThumbnail) form.append("image_thumbnail", imageThumbnail)
    return fetch(`${BASE}/audit-challan`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    })
  },
}
