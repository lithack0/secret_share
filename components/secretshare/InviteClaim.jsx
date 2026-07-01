'use client'

import { useEffect, useState, useCallback } from 'react'
import Header from './Header'
import AuthForm from './AuthForm'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Loader2, ShieldCheck, KeyRound, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api'

export default function InviteClaim({ token, user, onAuthed, navigate }) {
  const [info, setInfo] = useState(undefined) // undefined = loading, null = error
  const [error, setError] = useState(null)
  const [claiming, setClaiming] = useState(false)
  const [passkey, setPasskey] = useState('')
  const [confirmPasskey, setConfirmPasskey] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/invite/${token}`)
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Invalid invite link')
        setInfo(null)
        return
      }
      setInfo(data)
    } catch (e) {
      setError('Could not load invite')
      setInfo(null)
    }
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  // Auto-claim once logged in
  useEffect(() => {
    const doClaim = async () => {
      if (!user || !info || info.status !== 'invited' || claiming) return
      setClaiming(true)
      try {
        await apiFetch(`/invite/${token}/claim`, { method: 'POST' })
        await load()
      } catch (e) {
        toast.error(e.message)
      } finally {
        setClaiming(false)
      }
    }
    doClaim()
  }, [user, info?.status])

  const handleSetPasskey = async (e) => {
    e.preventDefault()
    if (passkey.length < 8) return toast.error('Passkey must be at least 8 characters')
    if (passkey !== confirmPasskey) return toast.error('Passkeys do not match')
    setSubmitting(true)
    try {
      await apiFetch(`/distributions/${info.distributionId}/passkey`, {
        method: 'POST',
        body: JSON.stringify({ passkey }),
      })
      setDone(true)
      toast.success('Your fragment is now securely encrypted!')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  if (info === undefined) {
    return (
      <div className="min-h-screen bg-background">
        <Header user={user} navigate={navigate} />
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background">
        <Header user={user} navigate={navigate} />
        <div className="flex justify-center py-20 px-4">
          <Card className="max-w-md w-full border-red-500/30">
            <CardContent className="py-8 text-center space-y-2">
              <AlertTriangle className="w-8 h-8 text-red-400 mx-auto" />
              <p className="font-medium">{error}</p>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <Header user={user} navigate={navigate} />
      <main className="flex justify-center py-12 px-4">
        {!user ? (
          <div className="w-full max-w-md space-y-4">
            <Card>
              <CardHeader className="text-center">
                <CardTitle>You&apos;ve been invited</CardTitle>
                <CardDescription>
                  <strong>{info.ownerName}</strong> has asked you to securely hold part of an encrypted secret (
                  {info.secret.threshold}-of-{info.secret.totalShares} scheme). Log in or create an account to continue.
                </CardDescription>
              </CardHeader>
            </Card>
            <AuthForm embedded onAuthed={onAuthed} />
          </div>
        ) : done || info.status === 'fragment_stored' ? (
          <Card className="max-w-md w-full border-green-500/30">
            <CardContent className="py-8 text-center space-y-3">
              <ShieldCheck className="w-10 h-10 text-green-500 mx-auto" />
              <p className="font-medium">Your fragment is securely encrypted with your passkey.</p>
              <p className="text-sm text-muted-foreground">
                Only you can release it when the owner requests recovery. Remember your passkey — it cannot be
                recovered if lost.
              </p>
              <Button className="w-full" onClick={() => navigate('dashboard')}>
                Go to Dashboard
              </Button>
            </CardContent>
          </Card>
        ) : claiming || info.status === 'invited' ? (
          <div className="flex flex-col items-center gap-3 text-muted-foreground">
            <Loader2 className="w-8 h-8 animate-spin" />
            <p>Claiming your invite...</p>
          </div>
        ) : (
          <Card className="max-w-md w-full">
            <CardHeader className="text-center">
              <div className="mx-auto mb-2 flex items-center justify-center w-12 h-12 rounded-xl bg-blue-600/10">
                <KeyRound className="w-6 h-6 text-blue-500" />
              </div>
              <CardTitle>Create your passkey</CardTitle>
              <CardDescription>
                This passkey encrypts your fragment of <strong>{info.secret.fileName}</strong>. It is never stored —
                only you know it. You&apos;ll need it again if {info.ownerName} requests recovery.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSetPasskey} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="passkey">Passkey</Label>
                  <Input
                    id="passkey"
                    type="password"
                    minLength={8}
                    value={passkey}
                    onChange={(e) => setPasskey(e.target.value)}
                    placeholder="At least 8 characters"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm-passkey">Confirm Passkey</Label>
                  <Input
                    id="confirm-passkey"
                    type="password"
                    minLength={8}
                    value={confirmPasskey}
                    onChange={(e) => setConfirmPasskey(e.target.value)}
                    placeholder="Repeat passkey"
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Secure My Fragment
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  )
}
