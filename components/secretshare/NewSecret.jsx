'use client'

import { useState } from 'react'
import Header from './Header'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { UploadCloud, FileText, Loader2, Check, Copy, ArrowRight } from 'lucide-react'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api'

export default function NewSecret({ user, navigate, onLogout }) {
  const [file, setFile] = useState(null)
  const [totalShares, setTotalShares] = useState(3)
  const [threshold, setThreshold] = useState(2)
  const [labels, setLabels] = useState(['', '', '', ''])
  const [dragOver, setDragOver] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)

  const handleFile = (f) => {
    if (!f) return
    if (f.size > 5 * 1024 * 1024) {
      toast.error('File too large. Max 5MB for this MVP.')
      return
    }
    setFile(f)
  }

  const handleSubmit = async () => {
    if (!file) return toast.error('Please choose a file first')
    setLoading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('threshold', String(threshold))
      formData.append('totalShares', String(totalShares))
      formData.append('labels', JSON.stringify(labels.slice(0, totalShares)))
      const data = await apiFetch('/secrets', { method: 'POST', body: formData })
      setResult(data)
      toast.success('Secret split and encrypted successfully!')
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

  if (result) {
    return (
      <div className="min-h-screen bg-background">
        <Header user={user} navigate={navigate} onLogout={onLogout} />
        <main className="container py-10 max-w-2xl">
          <Card className="border-green-500/30">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Check className="w-5 h-5 text-green-500" /> Secret split into {result.distributions.length} encrypted
                fragments
              </CardTitle>
              <CardDescription>
                Share each unique link below with the corresponding distributor. Each of them must set their own
                passkey to secure their fragment. Reconstruction requires {result.secret.threshold} of{' '}
                {result.secret.totalShares} fragments.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {result.distributions.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border bg-card">
                  <div className="min-w-0">
                    <p className="font-medium">{d.label}</p>
                    <p className="text-xs text-muted-foreground truncate max-w-xs">{`${window.location.origin}/?view=invite&token=${d.inviteToken}`}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => copyLink(d.inviteToken)}>
                    <Copy className="w-4 h-4 mr-1" /> Copy Link
                  </Button>
                </div>
              ))}
              <Button className="w-full mt-4" onClick={() => navigate('secret', { id: result.secret.id })}>
                Go to Secret Dashboard <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      <Header user={user} navigate={navigate} onLogout={onLogout} />
      <main className="container py-10 max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Create a New Secret</h1>
          <p className="text-muted-foreground">
            Your file is encrypted and split using Shamir&apos;s Secret Sharing before storage.
          </p>
        </div>

        <Card>
          <CardContent className="pt-6 space-y-6">
            <div
              className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
                dragOver ? 'border-blue-500 bg-blue-500/5' : 'border-border'
              }`}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                handleFile(e.dataTransfer.files?.[0])
              }}
              onClick={() => document.getElementById('file-input').click()}
            >
              <input id="file-input" type="file" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
              {file ? (
                <div className="flex flex-col items-center gap-2">
                  <FileText className="w-8 h-8 text-blue-500" />
                  <p className="font-medium">{file.name}</p>
                  <p className="text-sm text-muted-foreground">{(file.size / 1024).toFixed(1)} KB</p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 text-muted-foreground">
                  <UploadCloud className="w-8 h-8" />
                  <p>Drag & drop a file here, or click to browse</p>
                  <p className="text-xs">Max 5MB for this MVP</p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Total Distributors (N)</Label>
                <div className="flex gap-2">
                  {[2, 3, 4].map((n) => (
                    <Button
                      key={n}
                      type="button"
                      variant={totalShares === n ? 'default' : 'outline'}
                      onClick={() => {
                        setTotalShares(n)
                        if (threshold > n) setThreshold(n)
                      }}
                      className="flex-1"
                    >
                      {n}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label>Threshold Required (K)</Label>
                <div className="flex gap-2">
                  {Array.from({ length: totalShares - 1 }, (_, i) => i + 2).map((k) => (
                    <Button
                      key={k}
                      type="button"
                      variant={threshold === k ? 'default' : 'outline'}
                      onClick={() => setThreshold(k)}
                      className="flex-1"
                    >
                      {k}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <Label>Distributor Labels (optional nicknames)</Label>
              {Array.from({ length: totalShares }, (_, i) => i).map((i) => (
                <Input
                  key={i}
                  placeholder={`Distributor ${i + 1} (e.g. "Alice")`}
                  value={labels[i]}
                  onChange={(e) => {
                    const next = [...labels]
                    next[i] = e.target.value
                    setLabels(next)
                  }}
                />
              ))}
            </div>

            <Button className="w-full" size="lg" onClick={handleSubmit} disabled={loading}>
              {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Encrypt & Split Secret
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
