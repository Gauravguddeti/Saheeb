"use client"

import { createContext, useContext, useEffect, useState, useCallback } from "react"
import { saveAuth, clearAuth, getToken, getUser, User } from "@/lib/auth"
import { authApi } from "@/lib/api"

interface AuthContextValue {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (email: string, name: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  login: async () => {},
  register: async () => {},
  logout: () => {},
})

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // Rehydrate from localStorage + optionally validate token with server
  useEffect(() => {
    const storedUser = getUser()
    const token = getToken()
    if (storedUser && token) {
      setUser(storedUser)
      // Silently validate in background
      authApi.me()
        .then((fresh) => setUser(fresh))
        .catch(() => {
          clearAuth()
          setUser(null)
        })
        .finally(() => setLoading(false))
    } else {
      setLoading(false)
    }
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login(email, password)
    saveAuth(res.token, res.user)
    setUser(res.user)
  }, [])

  const register = useCallback(async (email: string, name: string, password: string) => {
    const res = await authApi.register(email, name, password)
    saveAuth(res.token, res.user)
    setUser(res.user)
  }, [])

  const logout = useCallback(() => {
    clearAuth()
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
