'use client'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import Header from './Header'
import { Shield, Split, Lock, Users, KeyRound, ArrowRight } from 'lucide-react'

const HERO_IMAGE = 'https://images.unsplash.com/photo-1639815188546-c43c240ff4df'
const LOCK_IMAGE = 'https://images.unsplash.com/photo-1660732106134-f3009a1e90ea'

export default function LandingPage({ navigate, user, onLogout }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header user={user} navigate={navigate} onLogout={onLogout} />

      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-blue-950/40 via-background to-background pointer-events-none" />
        <div className="container relative py-24 grid lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-blue-500/30 bg-blue-500/10 text-blue-400 text-sm">
              <Shield className="w-4 h-4" /> Shamir&apos;s Secret Sharing + AES-256-GCM
            </div>
            <h1 className="text-4xl md:text-5xl font-bold leading-tight">
              Split your secrets.
              <br />
              Trust no single point of failure.
            </h1>
            <p className="text-lg text-muted-foreground max-w-lg">
              SecretShare encrypts your sensitive files and splits the encryption key into fragments
              distributed among people you trust. No single fragment can reveal your secret — only a
              threshold combined together can unlock it.
            </p>
            <div className="flex gap-3">
              <Button size="lg" onClick={() => navigate(user ? 'dashboard' : 'auth')}>
                {user ? 'Go to Dashboard' : 'Get Started'} <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </div>
          <div className="relative rounded-2xl overflow-hidden border border-border shadow-2xl">
            <img src={HERO_IMAGE} alt="Encrypted data fragments" className="w-full h-80 object-cover" />
          </div>
        </div>
      </section>

      <section className="container py-16">
        <h2 className="text-2xl font-bold text-center mb-2">How it works</h2>
        <p className="text-center text-muted-foreground mb-10">
          A hybrid cryptography pattern used by tools like HashiCorp Vault
        </p>
        <div className="grid md:grid-cols-4 gap-6">
          {[
            { icon: Lock, title: 'Encrypt', desc: 'Your file is encrypted with a random AES-256 key (DEK).' },
            { icon: Split, title: 'Split', desc: "The DEK is split into N shares using Shamir's Secret Sharing." },
            { icon: Users, title: 'Distribute', desc: 'Each trusted Distributor secures one share with their own passkey.' },
            { icon: KeyRound, title: 'Reconstruct', desc: 'Once K-of-N shares are released, the file is decrypted again.' },
          ].map((f, i) => (
            <Card key={i} className="bg-card border-border">
              <CardContent className="pt-6 space-y-3">
                <div className="w-10 h-10 rounded-lg bg-blue-600/10 flex items-center justify-center">
                  <f.icon className="w-5 h-5 text-blue-500" />
                </div>
                <p className="font-semibold">{f.title}</p>
                <p className="text-sm text-muted-foreground">{f.desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="container py-16 grid lg:grid-cols-2 gap-12 items-center">
        <div className="relative rounded-2xl overflow-hidden border border-border order-2 lg:order-1">
          <img src={LOCK_IMAGE} alt="Secure storage" className="w-full h-72 object-cover" />
        </div>
        <div className="space-y-4 order-1 lg:order-2">
          <h2 className="text-2xl font-bold">No single point of trust</h2>
          <p className="text-muted-foreground">
            Even SecretShare&apos;s operators can&apos;t read a fragment without the Distributor&apos;s personal
            passkey. Files are encrypted at the application layer with AES-256-GCM before ever
            touching storage, and every sensitive action is audit-logged.
          </p>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li>&bull; Choose 2–4 distributors and any K-of-N threshold</li>
            <li>&bull; Passkeys are never stored — only used to derive encryption keys</li>
            <li>&bull; Rate-limited passkey attempts protect against brute force</li>
          </ul>
        </div>
      </section>

      <section className="container py-20 text-center">
        <h2 className="text-3xl font-bold mb-4">Ready to split your first secret?</h2>
        <Button size="lg" onClick={() => navigate(user ? 'dashboard' : 'auth')}>
          {user ? 'Go to Dashboard' : 'Get Started Free'} <ArrowRight className="w-4 h-4 ml-2" />
        </Button>
      </section>
    </div>
  )
}
