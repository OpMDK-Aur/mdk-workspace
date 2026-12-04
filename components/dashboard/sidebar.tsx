'use client'

import { useState, useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { LogoMDK, LogoMDKMark } from '@/components/logo-mdk'
import Link from 'next/link'
import type { User } from '@supabase/supabase-js'
import type { Profile } from '@/lib/types'
import { createClient, getAuthUser } from '@/lib/supabase/client'
import { isMaster } from '@/lib/permissions'
import { resolveUnitAccess } from '@/lib/business-units'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  LayoutDashboard,
  Users,
  Settings,
  LogOut,
  ChevronDown,
  Bell,
  Home,
  Sparkles,
  ChevronRight,
  Clock,
  BarChart3,
  Building2,
  LineChart,
  ClockCheck,
  Map,
  Smile,
  FileText,
  Gem,
  SquareKanban,
} from 'lucide-react'
import { KeyboardArrowLeftIcon, KeyboardArrowRightIcon, LinkedServicesIcon, ManageAccountsIcon, SdkIcon } from '@/components/icons/material-symbols'
import { UserSettingsDialog } from './user-settings-dialog'
import { NotificationsPanel } from './notifications-panel'
import { ConexaNavGroup } from './conexa-nav'
import { CONEXA_NEW_UNTIL } from '@/lib/conexa/views'

interface SidebarProps {
  user: User
  profile: Profile | null
}

// Navigation structure
interface NavItem {
  id: string
  name: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  badge?: 'tasks' | 'proximamente' | 'nuevo'
  badgeUntil?: string // ISO date — badge shows only before this date
  moduleId?: string
  masterOnly?: boolean
}

interface NavSection {
  id: string
  title?: string
  items: NavItem[]
  moduleId?: string // Section-level module requirement
}

const conexaItem: NavItem = { id: 'conexa', name: 'Conexa', href: '/dashboard/conexa', icon: Sparkles, badge: 'nuevo', badgeUntil: CONEXA_NEW_UNTIL }
const AURELIA_DASHBOARD_HREF = '/dashboard/aurelia'
// Sección Aurelia: unidad de negocio separada de MDK.
const aureliaItems: NavItem[] = [
  { id: 'aurelia', name: 'Dashboard', href: AURELIA_DASHBOARD_HREF, icon: Gem },
  { id: 'aurelia-clientes', name: 'Clientes', href: '/dashboard/aurelia/clientes', icon: Users },
  { id: 'aurelia-desarrollo', name: 'Tareas dev', href: '/dashboard/aurelia/desarrollo', icon: SquareKanban },
]
/** Quien solo tiene Aurelia SaaS no ve el menú de MDK, así que Entradas de tiempo va en el de Aurelia. */
const aureliaTimeItem: NavItem = { id: 'aurelia-time', name: 'Entradas de tiempo', href: '/dashboard/time', icon: Clock }

// Main navigation items (no section header)
const mainItems: NavItem[] = [
  { id: 'tasks', name: 'Tareas', href: '/dashboard/tasks', icon: LayoutDashboard, badge: 'tasks' },
]

// Sub-items for Tareas (nested under mainItems)
const tareasSubItems: NavItem[] = [
  { id: 'time', name: 'Entradas de tiempo', href: '/dashboard/time', icon: Clock },
  { id: 'reports', name: 'Mis horas', href: '/dashboard/reports', icon: BarChart3 },
]

// Primary navigation items (below Tareas)
const primaryItems: NavItem[] = [
  { id: 'clients', name: 'Clientes', href: '/dashboard/clients', icon: Building2 },
  { id: 'performance', name: 'Performance', href: '/dashboard/performance', icon: LineChart },
]

// Administration section
const adminItems: NavItem[] = [
  { id: 'time-settings', name: 'Control de horas', href: '/dashboard/admin/horas', icon: ClockCheck, moduleId: 'control_horas' },
  { id: 'service-map', name: 'Mapa de servicio', href: '/dashboard/admin/mapa-servicio', icon: Map, moduleId: 'mapa_servicio' },
  { id: 'nps', name: 'NPS', href: '/dashboard/admin/nps', icon: Smile, moduleId: 'nps' },
  { id: 'facturacion', name: 'Facturacion', href: '/dashboard/saldos', icon: FileText, moduleId: 'facturacion' },
  { id: 'colaboradores', name: 'Usuarios', href: '/dashboard/colaboradores', icon: Users, moduleId: 'colaboradores_accesos' },
]

// Integraciones section (formerly Platforms)
const platformItems: NavItem[] = [
  { id: 'apps', name: 'Conectores', href: '/dashboard/apps', icon: LinkedServicesIcon },
  { id: 'ad-accounts', name: 'Cuentas publicitarias', href: '/dashboard/platform', icon: ManageAccountsIcon },
]

export function Sidebar({
  user,
  profile,
}: SidebarProps) {
  const router = useRouter()
  const pathname = usePathname()
  const supabase = createClient()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [isHydrated, setIsHydrated] = useState(false)
  const [wasCollapsed, setWasCollapsed] = useState(false)
  const [notificationCount, setNotificationCount] = useState(0)
  const [notificationsPanelOpen, setNotificationsPanelOpen] = useState(false)
  
  // Hydrate collapsed state from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('sidebar-collapsed')
    if (saved === 'true') {
      setIsCollapsed(true)
    }
    setIsHydrated(true)
  }, [])
  
  // Persist collapsed state to localStorage
  useEffect(() => {
    if (isHydrated) {
      localStorage.setItem('sidebar-collapsed', String(isCollapsed))
    }
  }, [isCollapsed, isHydrated])
  
  // Collapsible section states - open by default if pathname matches
  const [tareasOpen, setTareasOpen] = useState(() =>
    pathname.startsWith('/dashboard/tasks') || 
    pathname.startsWith('/dashboard/time') || 
    pathname.startsWith('/dashboard/reports')
  )
  const [adminOpen, setAdminOpen] = useState(() => 
    adminItems.some(item => pathname.startsWith(item.href.split('?')[0]))
  )
  const [platformsOpen, setPlatformsOpen] = useState(() =>
    platformItems.some(item => pathname.startsWith(item.href.split('?')[0]))
  )
  
  // Task count for badge
  const [taskCount, setTaskCount] = useState(0)

  // Get user role - normalize to expected format
  const userRole = profile?.role_name || profile?.role || 'Usuario'
  const userModulos = profile?.modulos_habilitados || []
  const userIsMaster = isMaster(userRole)
  const unitAccess = resolveUnitAccess(profile?.role_name, profile?.unidades_negocio)

  // Fetch unread notification count
  useEffect(() => {
    async function fetchNotificationCount() {
      const { data: { user: authUser } } = await getAuthUser()
      if (!authUser?.email) return
      
      const { data: colaborador } = await supabase
        .from('colaboradores')
        .select('id')
        .eq('email', authUser.email)
        .single()
      
      if (!colaborador) return
      
      const { count, error } = await supabase
        .from('notificaciones')
        .select('*', { count: 'exact', head: true })
        .eq('colaborador_id', colaborador.id)
        .eq('leida', false)
      
      if (!error && count !== null) {
        setNotificationCount(count)
      }
    }
    fetchNotificationCount()

    const channel = supabase
      .channel('notificaciones_count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notificaciones' }, () => {
        fetchNotificationCount()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [supabase])

  // Fetch pending task count
  useEffect(() => {
    async function fetchTaskCount() {
      if (!profile?.id) return
      
      const { count, error } = await supabase
        .from('tareas')
        .select('*', { count: 'exact', head: true })
        .or(`responsable_id.eq.${profile.id},responsable_ids.cs.{${profile.id}}`)
        .eq('estado', 'pendiente')
      
      if (!error && count !== null) {
        setTaskCount(count)
      }
    }
    fetchTaskCount()

    const channel = supabase
      .channel('tareas_count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tareas' }, () => {
        fetchTaskCount()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [supabase, profile?.id])
  
  const openNotifications = () => {
    setWasCollapsed(isCollapsed)
    setNotificationsPanelOpen(true)
  }
  
  const closeNotifications = () => {
    setNotificationsPanelOpen(false)
    if (wasCollapsed) {
      setIsCollapsed(true)
    }
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/auth/login')
    router.refresh()
  }

  const initials =
    profile?.full_name
      ?.split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) ||
    user.email?.[0].toUpperCase() ||
    'U'

  // Check if item is active
  const isItemActive = (href: string) => {
    const basePath = href.split('?')[0]
    if (basePath === '/dashboard') return pathname === '/dashboard'
    // Las subpáginas de Aurelia tienen su propio ítem: Dashboard solo se marca en su tablero.
    if (basePath === AURELIA_DASHBOARD_HREF) return pathname === basePath
    return pathname === basePath || pathname.startsWith(basePath + '/')
  }

  // Render a navigation item
  const renderNavItem = (item: NavItem, collapsed = false, onCollapsedClick?: () => void) => {
    // Check masterOnly
    if (item.masterOnly && !userIsMaster) return null
    
    // Check moduleId - if specified, user must have the module enabled (or be Master)
    if (item.moduleId && !userIsMaster && !userModulos.includes(item.moduleId)) return null
    
    const isActive = isItemActive(item.href)
    const isComingSoon = item.badge === 'proximamente'
    const showNuevo = item.badge === 'nuevo' && (!item.badgeUntil || new Date() < new Date(item.badgeUntil))
    
    const handleNavClick = () => {
      // Collapse sidebar when navigating (only if not already collapsed)
      if (!isCollapsed) {
        setIsCollapsed(true)
      }
    }
    
    if (collapsed) {
      return (
        <Tooltip key={item.id}>
          <TooltipTrigger asChild>
            {isComingSoon ? (
              <div className="flex items-center justify-center h-9 w-full rounded-lg text-muted-foreground/50 cursor-default">
                <item.icon className="h-4 w-4 opacity-50" />
              </div>
            ) : (
              <Link
                href={item.href}
                onClick={onCollapsedClick}
                className={cn(
                  'flex items-center justify-center h-9 w-full rounded-lg transition-colors relative',
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.badge === 'tasks' && taskCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-primary text-[10px] font-medium text-primary-foreground flex items-center justify-center">
                    {taskCount > 9 ? '9+' : taskCount}
                  </span>
                )}
                {showNuevo && (
                  <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-primary ring-2 ring-card" />
                )}
              </Link>
            )}
          </TooltipTrigger>
          <TooltipContent side="right">
            {item.name}
            {isComingSoon && ' (Proximamente)'}
          </TooltipContent>
        </Tooltip>
      )
    }

    if (isComingSoon) {
      return (
        <div
          key={item.id}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-muted-foreground/50 cursor-default"
        >
          <item.icon className="h-4 w-4 opacity-50" />
          <span>{item.name}</span>
          <span className="ml-auto text-[10px] font-semibold uppercase tracking-wider bg-muted text-muted-foreground px-1.5 py-0.5 rounded">
            Pronto
          </span>
        </div>
      )
    }

    return (
      <Link
        key={item.id}
        href={item.href}
        onClick={handleNavClick}
        className={cn(
          'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
          isActive
            ? 'bg-primary/10 text-primary'
            : 'text-foreground hover:bg-muted'
        )}
      >
        <item.icon className="h-4 w-4" />
        <span>{item.name}</span>
        {item.badge === 'tasks' && taskCount > 0 && (
          <Badge className="ml-auto h-5 px-1.5 text-[10px] bg-primary text-primary-foreground">
            {taskCount > 99 ? '99+' : taskCount}
          </Badge>
        )}
        {showNuevo && (
          <Badge className="ml-auto h-5 px-1.5 text-[10px] font-semibold uppercase tracking-wider bg-primary text-primary-foreground">
            Nuevo
          </Badge>
        )}
      </Link>
    )
  }

  // Collapsed sidebar
  if (isCollapsed && !notificationsPanelOpen) {
    return (
      <TooltipProvider delayDuration={0}>
        <aside className="w-16 border-r border-border bg-card flex flex-col h-screen overflow-hidden">
          {/* Header */}
          <div className="p-2 border-b border-border shrink-0">
            <div className="flex flex-col items-center gap-2">
              <LogoMDKMark />
            </div>
          </div>

          {/* Quick actions */}
          <div className="p-2 border-b border-border flex flex-col items-center gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9"
                  onClick={() => router.push('/dashboard')}
                >
                  <Home className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Inicio</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="h-9 w-9 relative"
                  onClick={openNotifications}
                >
                  <Bell className="h-4 w-4" />
                  {notificationCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-primary text-[10px] font-medium text-primary-foreground flex items-center justify-center">
                      {notificationCount}
                    </span>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Notificaciones</TooltipContent>
            </Tooltip>
          </div>

          <ScrollArea className="flex-1 min-h-0">
            <div className="p-2 space-y-4">
              {/* Main items (Tareas + sub-items) */}
              <div className="space-y-1">
                {unitAccess.mdk && renderNavItem(conexaItem, true, () => setIsCollapsed(false))}
                {unitAccess.mdk && mainItems.map(item => renderNavItem(item, true))}
                {unitAccess.mdk && tareasSubItems.map(item => renderNavItem(item, true))}
              </div>

              {unitAccess.aurelia && (
                <div className="space-y-1 pt-2 border-t border-border" role="group" aria-label="Aurelia">
                  {aureliaItems.map(item => renderNavItem(item, true))}
                  {!unitAccess.mdk && renderNavItem(aureliaTimeItem, true)}
                </div>
              )}

              {/* Primary items (Clientes, Performance) */}
              {unitAccess.mdk && (
                <div className="space-y-1 pt-2 border-t border-border">
                  {primaryItems.map(item => renderNavItem(item, true))}
                </div>
              )}

              {/* Admin section - for Master users or users with admin module access */}
              {unitAccess.mdk && (userIsMaster || adminItems.some(item => item.moduleId && userModulos.includes(item.moduleId))) && (
                <div className="space-y-1 pt-2 border-t border-border">
                  {adminItems.map(item => renderNavItem(item, true))}
                </div>
              )}

              {/* Integraciones section: visible para todos los usuarios */}
              <div className="space-y-1 pt-2 border-t border-border">
                {platformItems.map(item => renderNavItem(item, true))}
              </div>
            </div>
          </ScrollArea>

          {/* Expand button */}
          <div className="p-2 border-t border-border shrink-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-full"
                  onClick={() => setIsCollapsed(false)}
                >
                  <KeyboardArrowRightIcon className="h-5 w-5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Expandir</TooltipContent>
            </Tooltip>
          </div>

          {/* User section */}
          <div className="p-2 border-t border-border shrink-0">
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-9 w-full">
                      <Avatar className="h-7 w-7">
                        {profile?.avatar_url && (
                          <AvatarImage src={profile.avatar_url} alt={profile.full_name || ''} />
                        )}
                        <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="right">{profile?.full_name || user.email}</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" side="right" className="w-56">
                <DropdownMenuItem onClick={() => setSettingsOpen(true)}>
                  <Settings className="mr-2 h-4 w-4" />
                  Mi perfil
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="text-destructive">
                  <LogOut className="mr-2 h-4 w-4" />
                  Cerrar sesion
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </aside>

        <UserSettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          user={user}
          profile={profile}
        />
      </TooltipProvider>
    )
  }

  // Expanded sidebar
  return (
    <TooltipProvider delayDuration={0}>
      <aside className="w-64 border-r border-border bg-card flex flex-col h-screen overflow-hidden">
        {notificationsPanelOpen ? (
          <NotificationsPanel onClose={closeNotifications} />
        ) : (
          <>
            {/* Header */}
            <div className="p-4 border-b border-border shrink-0">
              <div className="flex items-center justify-between">
                <LogoMDK />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      onClick={() => setIsCollapsed(true)}
                    >
                      <KeyboardArrowLeftIcon className="h-5 w-5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">Colapsar</TooltipContent>
                </Tooltip>
              </div>
              <p className="text-xs text-muted-foreground mt-1">Operations · v1.0</p>
            </div>

            {/* Quick actions bar */}
            <div className="px-4 py-2 border-b border-border flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => router.push('/dashboard')}
                  >
                    <Home className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Inicio</TooltipContent>
              </Tooltip>
              <Button 
                variant="ghost" 
                size="sm" 
                className="h-8 px-2 relative gap-1.5"
                onClick={openNotifications}
              >
                <Bell className="h-4 w-4" />
                <span className="text-xs">Bandeja de entrada</span>
                {notificationCount > 0 && (
                  <span className="h-4 w-4 rounded-full bg-primary text-[10px] font-medium text-primary-foreground flex items-center justify-center">
                    {notificationCount}
                  </span>
                )}
              </Button>
            </div>

            <ScrollArea className="flex-1 min-h-0">
              <div className="p-4 space-y-4">
                {/* Main navigation - Tareas with collapsible sub-items */}
                <div className="space-y-1">
                  {unitAccess.mdk && <ConexaNavGroup />}
                  {/* Tareas as collapsible parent */}
                  {unitAccess.mdk && (
                  <Collapsible open={tareasOpen} onOpenChange={setTareasOpen}>
                    <div className="flex items-center">
                      <Link
                        href="/dashboard/tasks"
                        className={cn(
                          'flex-1 flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                          isItemActive('/dashboard/tasks')
                            ? 'bg-primary/10 text-primary'
                            : 'text-foreground hover:bg-muted'
                        )}
                      >
                        <LayoutDashboard className="h-4 w-4" />
                        <span>Tareas</span>
                        {taskCount > 0 && (
                          <Badge className="ml-auto h-5 px-1.5 text-[10px] bg-primary text-primary-foreground">
                            {taskCount > 99 ? '99+' : taskCount}
                          </Badge>
                        )}
                      </Link>
                      <CollapsibleTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 shrink-0"
                        >
                          <ChevronRight className={cn('h-4 w-4 transition-transform', tareasOpen && 'rotate-90')} />
                        </Button>
                      </CollapsibleTrigger>
                    </div>
                    <CollapsibleContent className="space-y-1 mt-1">
                      {tareasSubItems.map(item => (
                        <Link
                          key={item.id}
                          href={item.href}
                          className={cn(
                            'w-full flex items-center gap-3 pl-7 pr-3 py-2 rounded-lg text-sm font-medium transition-colors',
                            isItemActive(item.href)
                              ? 'bg-primary/10 text-primary'
                              : 'text-foreground hover:bg-muted'
                          )}
                        >
                          <item.icon className="h-4 w-4" />
                          <span>{item.name}</span>
                        </Link>
                      ))}
                    </CollapsibleContent>
                  </Collapsible>
                  )}
                </div>

                {unitAccess.aurelia && (
                  <div className="space-y-1" role="group" aria-labelledby="sidebar-aurelia-title">
                    <p id="sidebar-aurelia-title" className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Aurelia</p>
                    {aureliaItems.map(item => renderNavItem(item))}
                    {!unitAccess.mdk && renderNavItem(aureliaTimeItem)}
                  </div>
                )}

                {/* Primary items (Clientes, Performance) */}
                {unitAccess.mdk && (
                  <div className="space-y-1">
                    {primaryItems.map(item => renderNavItem(item))}
                  </div>
                )}

                {/* Administration section - ONLY for Master users */}
                {unitAccess.mdk && (userIsMaster || adminItems.some(item => item.moduleId && userModulos.includes(item.moduleId))) && (
                  <div className="space-y-1">
                    <Collapsible open={adminOpen} onOpenChange={setAdminOpen}>
                      <div className="flex items-center">
                        <div
                          className={cn(
                            'flex-1 flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-default',
                            adminOpen ? 'text-foreground' : 'text-foreground hover:bg-muted'
                          )}
                        >
                          <Settings className="h-4 w-4" />
                          <span>Administracion</span>
                        </div>
                        <CollapsibleTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                          >
                            <ChevronRight className={cn('h-4 w-4 transition-transform', adminOpen && 'rotate-90')} />
                          </Button>
                        </CollapsibleTrigger>
                      </div>
                      <CollapsibleContent className="space-y-1 mt-1">
                        {adminItems.map(item => (
                          (userIsMaster || !item.moduleId || userModulos.includes(item.moduleId)) && (
                          <Link
                            key={item.id}
                            href={item.href}
                            className={cn(
                              'w-full flex items-center gap-3 pl-7 pr-3 py-2 rounded-lg text-sm font-medium transition-colors',
                              isItemActive(item.href)
                                ? 'bg-primary/10 text-primary'
                                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                            )}
                          >
                            <item.icon className="h-4 w-4" />
                            <span>{item.name}</span>
                          </Link>
                          )
                        ))}
                      </CollapsibleContent>
                    </Collapsible>
                  </div>
                )}

                {/* Integraciones section: visible para todos los usuarios */}
                {(
                  <div className="space-y-1">
                    <Collapsible open={platformsOpen} onOpenChange={setPlatformsOpen}>
                      <div className="flex items-center">
                        <div
                          className={cn(
                            'flex-1 flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-default',
                            platformsOpen ? 'text-foreground' : 'text-foreground hover:bg-muted'
                          )}
                        >
                          <SdkIcon className="h-4 w-4" />
                          <span>Integraciones</span>
                        </div>
                        <CollapsibleTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                          >
                            <ChevronRight className={cn('h-4 w-4 transition-transform', platformsOpen && 'rotate-90')} />
                          </Button>
                        </CollapsibleTrigger>
                      </div>
                      <CollapsibleContent className="space-y-1 mt-1">
                        {platformItems.map(item => (
                          <Link
                            key={item.id}
                            href={item.href}
                            className={cn(
                              'w-full flex items-center gap-3 pl-7 pr-3 py-2 rounded-lg text-sm font-medium transition-colors',
                              isItemActive(item.href)
                                ? 'bg-primary/10 text-primary'
                                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                            )}
                          >
                            <item.icon className="h-4 w-4" />
                            <span>{item.name}</span>
                          </Link>
                        ))}
                      </CollapsibleContent>
                    </Collapsible>
                  </div>
                )}
              </div>
            </ScrollArea>

            {/* User section — fixed at bottom */}
            <div className="p-4 border-t border-border shrink-0">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="w-full justify-start gap-3 px-2">
                    <Avatar className="h-8 w-8 shrink-0">
                      {profile?.avatar_url && (
                        <AvatarImage src={profile.avatar_url} alt={profile.full_name || ''} />
                      )}
                      <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 text-left min-w-0">
                      <p className="text-sm font-medium truncate">
                        {profile?.full_name || user.email?.split('@')[0]}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {profile?.puesto || 'Sin puesto'}
                      </p>
                    </div>
                    <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="top" className="w-56">
                  <DropdownMenuItem onClick={() => setSettingsOpen(true)}>
                    <Settings className="mr-2 h-4 w-4" />
                    Mi perfil
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout} className="text-destructive">
                    <LogOut className="mr-2 h-4 w-4" />
                    Cerrar sesion
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </>
        )}
      </aside>

      <UserSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        user={user}
        profile={profile}
      />
    </TooltipProvider>
  )
}
