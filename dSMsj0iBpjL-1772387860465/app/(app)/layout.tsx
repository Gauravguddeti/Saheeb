"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { AuthProvider, useAuth } from "@/contexts/AuthContext"

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login")
    }
  }, [user, loading, router])

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-white dark:bg-zinc-950">
        <div className="flex flex-col items-center gap-3">
          <div className="flex items-center gap-2 font-bold text-lg">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-sm font-black">
              S
            </span>
            Saheeb
          </div>
          <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
        </div>
      </div>
    )
  }

  if (!user) return null

  return <>{children}</>
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <AuthGuard>{children}</AuthGuard>
    </AuthProvider>
  )
}
