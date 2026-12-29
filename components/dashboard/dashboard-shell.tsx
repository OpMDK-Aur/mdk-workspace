'use client'

import { useEffect } from 'react'
import { useTheme } from 'next-themes'
import type { CSSProperties } from 'react'
import type { User } from '@supabase/supabase-js'
import type { Profile } from '@/lib/types'
import { Sidebar } from './sidebar'
import { ActiveTimerBar } from '@/components/time-tracking/active-timer-bar'
import { NotificationAlertProvider } from './notification-alert'
import { AURELIA_HOME, resolveUnitAccess } from '@/lib/business-units'
import { AureliaTimerBar } from '@/components/aurelia/aurelia-timer-bar'
import { useAureliaRunning } from '@/components/aurelia/use-aurelia-time'
import { useTimerStore } from '@/lib/time-tracking/timer-store'
import { usePathname } from 'next/navigation'

interface DashboardShellProps {
  user: User
  profile: Profile | null
  children: React.ReactNode
}

export function DashboardShell({ user, profile, children }: DashboardShellProps) {
  const { setTheme } = useTheme()
  const pathname = usePathname()
  const unitAccess = resolveUnitAccess(profile?.role_name, profile?.unidades_negocio)
  // Con acceso a las dos unidades, la barra sigue al timer que está corriendo para que no
  // "desaparezca" al cambiar de módulo; si no corre ninguno (o corren los dos), decide la pantalla.
  const bothUnits = unitAccess.aurelia && unitAccess.mdk
  const aureliaRunning = useAureliaRunning(bothUnits)
  const mdkRunning = useTimerStore((state) => state.isRunning)
  const onAureliaScreen = pathname.startsWith(AURELIA_HOME)
  const showAureliaTimer = unitAccess.aurelia && (!unitAccess.mdk || (aureliaRunning !== mdkRunning ? aureliaRunning : onAureliaScreen))
  const accentHue = profile?.accent_hue ?? 55
  const accentStyles = {
    '--primary': `oklch(0.7 0.18 ${accentHue})`,
    '--accent': `oklch(0.7 0.18 ${accentHue})`,
    '--ring': `oklch(0.7 0.18 ${accentHue})`,
  } as CSSProperties

  // Sync saved theme and accent color from DB on mount
  useEffect(() => {
    if (profile?.theme) {
      setTheme(profile.theme)
    }
    if (profile?.accent_hue != null) {
      const hue = profile.accent_hue
      document.documentElement.style.setProperty('--primary', `oklch(0.7 0.18 ${hue})`)
      document.documentElement.style.setProperty('--accent', `oklch(0.7 0.18 ${hue})`)
      document.documentElement.style.setProperty('--ring', `oklch(0.7 0.18 ${hue})`)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.theme, profile?.accent_hue])

  return (
    <div className="flex h-screen bg-background overflow-hidden" style={accentStyles}>
      <Sidebar
        user={user}
        profile={profile}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        {showAureliaTimer ? <AureliaTimerBar /> : unitAccess.mdk && <ActiveTimerBar />}
        <main className="flex-1 overflow-auto relative">
          {children}
        </main>
      </div>
      <NotificationAlertProvider />
    </div>
  )
}
