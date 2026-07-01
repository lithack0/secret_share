'use client'

import { useEffect, useState } from 'react'
import Header from './Header'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Plus, FileLock2, Users, Loader2, KeyRound, CheckCircle2, Clock, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api'

function StatusBadge({ status }) {
  const map = {
    invited: { label: 'Invited', className: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30' },
    registered: { label: 'Registered', className: 'bg-blue-500/15 text-blue-400 border-blue-500/30' },
    fragment_stored: { label: 'Fragment Secured', className: 'bg-green-500/15 text-green-400 border-green-500/30' },
    active: { label: 'Active', className: 'bg-blue-500/15 text-blue-400 border-blue-500/30' },
    recovery_requested: { label: 'Recovery Requested', className: 'bg-orange-500/15 text-orange-400 border-orange-500/30' },
    recovered: { label: 'Recovered', className: 'bg-green-500/15 text-green-400 border-green-500/30' },
  }
  const m = map[status] || { label: status, className: 'bg-muted text-muted-foreground' }
  return (
    <Badge variant="outline" className={m.className}>
      {m.label}
    </Badge>
  )
}

function ReleaseDialog({ open, onOpenChange, distribution, onReleased }) {
  const [passkey, setPasskey] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    setLoading(true)
    try {
      const data = await apiFetch(`/distributions/${distribution.id}/release`, {
        method: 'POST',
        body: JSON.stringify({ passkey }),
      })
      if (data.reconstructed) {
        toast.success('Threshold reached! The owner can now download the file.')
      } else {
        toast.success(`Share released. ${data.collected}/${data.threshold} shares collected so far.`)
      }
      setPasskey('')
      onOpenChange(false)
      onReleased()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Release your fragment</DialogTitle>
          <DialogDescription>
            Enter your passkey to decrypt and release your share for &quot;{distribution?.secret?.fileName}&quot;. This action is
            logged.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="release-passkey">Passkey</Label>
          <Input
            id="release-passkey"
            type="password"
            value={passkey}
            onChange={(e) => setPasskey(e.target.value)}
            placeholder="Your personal passkey"
          />
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={loading || !passkey} className="w-full">
            {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Release Share
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function Dashboard({ user, navigate, onLogout }) {
  const [mySecrets, setMySecrets] = useState(null)
  const [myShares, setMyShares] = useState(null)
  const [releaseTarget, setReleaseTarget] = useState(null)

  const loadData = async () => {
    try {
      const [secretsData, sharesData] = await Promise.all([apiFetch('/secrets'), apiFetch('/distributions/mine')])
      setMySecrets(secretsData.secrets)
      setMyShares(sharesData.distributions)
    } catch (err) {
      toast.error(err.message)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  return (
    <div className="min-h-screen bg-background">
      <Header user={user} navigate={navigate} onLogout={onLogout} />
      <main className="container py-8 space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold">Dashboard</h1>
            <p className="text-muted-foreground">Manage secrets you own and fragments you&apos;re safeguarding</p>
          </div>
          <Button onClick={() => navigate('new-secret')}>
            <Plus className="w-4 h-4 mr-2" /> New Secret
          </Button>
        </div>

        <Tabs defaultValue="owned">
          <TabsList>
            <TabsTrigger value="owned">
              <FileLock2 className="w-4 h-4 mr-2" />
              My Secrets
            </TabsTrigger>
            <TabsTrigger value="holding">
              <Users className="w-4 h-4 mr-2" />
              Shares I Hold
            </TabsTrigger>
          </TabsList>

          <TabsContent value="owned" className="space-y-4 mt-6">
            {mySecrets === null && <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />}
            {mySecrets?.length === 0 && (
              <Card className="border-dashed border-border">
                <CardContent className="py-12 text-center text-muted-foreground">
                  You haven&apos;t created any secrets yet. Click &quot;New Secret&quot; to split and encrypt your first file.
                </CardContent>
              </Card>
            )}
            {mySecrets?.map((s) => (
              <Card
                key={s.id}
                className="cursor-pointer hover:border-blue-500/50 transition-colors"
                onClick={() => navigate('secret', { id: s.id })}
              >
                <CardContent className="py-4 flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <p className="font-medium">{s.fileName}</p>
                    <p className="text-sm text-muted-foreground">
                      {s.threshold}-of-{s.totalShares} threshold &middot; {(s.fileSizeBytes / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <StatusBadge status={s.status} />
                </CardContent>
              </Card>
            ))}
          </TabsContent>

          <TabsContent value="holding" className="space-y-4 mt-6">
            {myShares === null && <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />}
            {myShares?.length === 0 && (
              <Card className="border-dashed border-border">
                <CardContent className="py-12 text-center text-muted-foreground">
                  You&apos;re not holding any fragments yet. You&apos;ll see them here once you accept an invite link.
                </CardContent>
              </Card>
            )}
            {myShares?.map((d) => (
              <Card key={d.id}>
                <CardContent className="py-4 flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <p className="font-medium">{d.secret?.fileName || 'Unknown file'}</p>
                    <p className="text-sm text-muted-foreground">
                      Owned by {d.ownerName} &middot; {d.secret?.threshold}-of-{d.secret?.totalShares}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge status={d.status} />
                    {d.status !== 'fragment_stored' && (
                      <Button size="sm" variant="outline" onClick={() => navigate('invite', { token: d.inviteToken })}>
                        <KeyRound className="w-4 h-4 mr-1" /> Finish Setup
                      </Button>
                    )}
                    {d.status === 'fragment_stored' && d.activeRecoveryId && !d.alreadyReleasedForActiveRecovery && (
                      <Button size="sm" onClick={() => setReleaseTarget(d)}>
                        <ShieldAlert className="w-4 h-4 mr-1" /> Release Share
                      </Button>
                    )}
                    {d.status === 'fragment_stored' && d.activeRecoveryId && d.alreadyReleasedForActiveRecovery && (
                      <Badge variant="outline" className="bg-blue-500/15 text-blue-400 border-blue-500/30">
                        <Clock className="w-3 h-3 mr-1" /> Waiting on others
                      </Badge>
                    )}
                    {d.status === 'fragment_stored' && !d.activeRecoveryId && (
                      <Badge variant="outline" className="bg-green-500/15 text-green-400 border-green-500/30">
                        <CheckCircle2 className="w-3 h-3 mr-1" /> Secured
                      </Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </TabsContent>
        </Tabs>
      </main>

      <ReleaseDialog
        open={!!releaseTarget}
        onOpenChange={(v) => !v && setReleaseTarget(null)}
        distribution={releaseTarget}
        onReleased={loadData}
      />
    </div>
  )
}
