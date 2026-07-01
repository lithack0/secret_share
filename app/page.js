'use client'

import { Suspense, useEffect, useState, useCallback } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { Toaster } from '@/components/ui/sonner'
import { Loader2 } from 'lucide-react'
import LandingPage from '@/components/secretshare/LandingPage'
import AuthForm from '@/components/secretshare/AuthForm'
import Dashboard from '@/components/secretshare/Dashboard'
import NewSecret from '@/components/secretshare/NewSecret'
import SecretDetail from '@/components/secretshare/SecretDetail'
import InviteClaim from '@/components/secretshare/InviteClaim'

function AppContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const view = searchParams.get('view') || 'landing'

  const [user, setUser] = useState(undefined)
  const [googleProcessing, setGoogleProcessing] = useState(false)

  const fetchMe = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'include' })
      const data = await res.json()
      setUser(data.user || null)
    } catch {
      setUser(null)
    }
  }, [])

  useEffect(() => {
    fetchMe()
  }, [fetchMe])

  // Handle return from Emergent-managed Google auth: it appends #session_id=... to the URL
  useEffect(() => {
    const hash = window.location.hash
    if (hash && hash.includes('session_id=')) {
      const sessionId = hash.split('session_id=')[1].split('&')[0]
      setGoogleProcessing(true)
      fetch('/api/auth/google-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ session_id: sessionId }),
      })
        .then((res) => res.json())
        .then((data) => {
          window.history.replaceState(null, '', window.location.pathname + window.location.search)
          if (data.user) {
            setUser(data.user)
            navigate('dashboard')
          }
          setGoogleProcessing(false)
        })
        .catch(() => setGoogleProcessing(false))
    }
  }, [])

  const navigate = useCallback(
    (newView, extraParams = {}) => {
      const sp = new URLSearchParams()
      sp.set('view', newView)
      Object.entries(extraParams).forEach(([k, v]) => sp.set(k, v))
      router.push(`/?${sp.toString()}`)
    },
    [router]
  )

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    setUser(null)
    navigate('landing')
  }

  if (user === undefined || googleProcessing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
          {googleProcessing && <p className="text-sm text-muted-foreground">Signing you in with Google...</p>}
        </div>
      </div>
    )
  }

  if (view === 'invite') {
    const token = searchParams.get('token')
    return <InviteClaim token={token} user={user} onAuthed={fetchMe} navigate={navigate} />
  }

  if (view === 'auth') {
    return (
      <AuthForm
        onAuthed={(u) => {
          setUser(u)
          navigate('dashboard')
        }}
        navigate={navigate}
      />
    )
  }

  if (!user && (view === 'dashboard' || view === 'new-secret' || view === 'secret')) {
    return <AuthForm onAuthed={(u) => setUser(u)} navigate={navigate} />
  }

  if (view === 'new-secret' && user) {
    return <NewSecret user={user} navigate={navigate} onLogout={handleLogout} />
  }

  if (view === 'secret' && user) {
    const id = searchParams.get('id')
    return <SecretDetail id={id} user={user} navigate={navigate} onLogout={handleLogout} />
  }

  if (view === 'dashboard' && user) {
    return <Dashboard user={user} navigate={navigate} onLogout={handleLogout} />
  }

  return <LandingPage navigate={navigate} user={user} onLogout={handleLogout} />
}

const App = () => {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <AppContent />
      <Toaster />
    </Suspense>
  )
}

export default App
