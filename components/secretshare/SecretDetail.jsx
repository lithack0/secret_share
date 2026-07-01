'use client'

import { useEffect, useState, useCallback } from 'react'
import Header from './Header'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Copy, Download, RotateCcw, Loader2, ShieldCheck, ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api'

function StatusBadge({ status }) {
  const map = {
    invited: { label: 'Invited', className: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30' },
    registered: { label: 'Registered', className: 'bg-blue-500/15 text-blue-400 border-blue-500/30' },
    fragment_stored: { label: 'Fragment Secured', className: 'bg-green-500/15 text-green-400 border-green-500/30' },
  }
  const m = map[status] || { label: status, className: 'bg-muted text-muted-foreground' }
  return (
    <Badge variant="outline" className={m.className}>
      {m.label}
    </Badge>
  )
}

export default function SecretDetail({ id, user, navigate, onLogout }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    try {
      const d = await apiFetch(`/secrets/${id}`)
      setData(d)
    } catch (err) {
      toast.error(err.message)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!data?.activeRecovery) return
    if (data.secret.status === 'recovered') return
    const interval = setInterval(load, 3000)
    return () => clearInterval(interval)
  }, [data, load])

  const requestRecovery = async () => {
    setLoading(true)
    try {
      await apiFetch(`/secrets/${id}/recover`, { method: 'POST' })
      toast.success('Recovery requested. Distributors can now release their shares.')
      load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }

  const copyLink = (token) => {
    const url = `${window.location.origin}/?view=invite&token=${token}`
    navigator.clipboard.writeText(url)
    toast.success('Invite link copied!')
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-background">
        <Header user={user} navigate={navigate} onLogout={onLogout} />
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    )
  }

  const { secret, distributions, activeRecovery } = data
  const securedCount = distributions.filter((d) => d.status === 'fragment_stored').length

  return (
    <div className="min-h-screen bg-background">
      <Header user={user} navigate={navigate} onLogout={onLogout} />
      <main className="container py-8 max-w-3xl space-y-6">
        <Button variant="ghost" size="sm" onClick={() => navigate('dashboard')}>
          <ArrowLeft className="w-4 h-4 mr-1" /> Back to Dashboard
        </Button>

        <Card>
          <CardHeader>
            <CardTitle>{secret.fileName}</CardTitle>
            <CardDescription>
              {secret.threshold}-of-{secret.totalShares} threshold &middot; {(secret.fileSizeBytes / 1024).toFixed(1)} KB
              &middot; {securedCount}/{secret.totalShares} fragments secured
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {secret.status === 'recovered' ? (
              <div className="p-4 rounded-lg bg-green-500/10 border border-green-500/30 flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-2 text-green-400">
                  <ShieldCheck className="w-5 h-5" /> Threshold reached — file reconstructed!
                </div>
                <a href={`/api/secrets/${secret.id}/download`}>
                  <Button size="sm">
                    <Download className="w-4 h-4 mr-1" /> Download File
                  </Button>
                </a>
              </div>
            ) : activeRecovery ? (
              <div className="p-4 rounded-lg bg-orange-500/10 border border-orange-500/30 space-y-2">
                <p className="text-orange-400 font-medium">
                  Recovery in progress — {activeRecovery.collected}/{secret.threshold} shares released
                </p>
                <Progress value={(activeRecovery.collected / secret.threshold) * 100} />
                <p className="text-sm text-muted-foreground">
                  Waiting for distributors to enter their passkeys from their dashboards.
                </p>
              </div>
            ) : (
              <Button onClick={requestRecovery} disabled={loading}>
                {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                <RotateCcw className="w-4 h-4 mr-2" /> Request Recovery
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Distributors</CardTitle>
            <CardDescription>Share each invite link with the corresponding trusted person</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {distributions.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border flex-wrap">
                <div>
                  <p className="font-medium">{d.label}</p>
                  <p className="text-xs text-muted-foreground">Invited {new Date(d.createdAt).toLocaleDateString()}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={d.status} />
                  {d.status !== 'fragment_stored' && (
                    <Button size="sm" variant="outline" onClick={() => copyLink(d.inviteToken)}>
                      <Copy className="w-4 h-4 mr-1" /> Copy Link
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
