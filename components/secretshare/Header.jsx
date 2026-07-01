'use client'

import { Shield, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'

export default function Header({ user, navigate, onLogout = () => {} }) {
  return (
    <header className="border-b border-border bg-card/40 backdrop-blur sticky top-0 z-40">
      <div className="container flex items-center justify-between h-16">
        <button
          onClick={() => navigate(user ? 'dashboard' : 'landing')}
          className="flex items-center gap-2 font-semibold text-lg"
        >
          <Shield className="w-6 h-6 text-blue-500" />
          <span>SecretShare</span>
        </button>
        {user ? (
          <div className="flex items-center gap-3">
            <Avatar className="w-7 h-7 hidden sm:flex">
              <AvatarImage src={user.picture || undefined} alt={user.name} />
              <AvatarFallback className="bg-blue-600/20 text-blue-400 text-xs">
                {(user.name || user.email || '?').slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="text-sm text-muted-foreground hidden sm:inline">{user.name}</span>
            <Button variant="ghost" size="sm" onClick={onLogout}>
              <LogOut className="w-4 h-4 mr-1" /> Logout
            </Button>
          </div>
        ) : (
          <Button size="sm" onClick={() => navigate('auth')}>
            Sign In
          </Button>
        )}
      </div>
    </header>
  )
}
