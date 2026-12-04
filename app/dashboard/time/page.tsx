'use client'

import { useEffect, useState } from 'react'
import { EntriesList } from '@/components/time-entries/entries-list'
import { AureliaEntriesList } from '@/components/time-entries/aurelia-entries-list'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { resolveUnitAccess, type UnitAccess } from '@/lib/business-units'
import { createClient } from '@/lib/supabase/client'

// Roles con acceso de administrador (ver todas las marcaciones y filtrar por usuario)
const ADMIN_ROLES = ['master', 'administrador', 'direccion']

export default function TimePage() {
  const [isAdmin, setIsAdmin] = useState(false)
  const [userId, setUserId] = useState<string>()
  const [access, setAccess] = useState<UnitAccess>({ mdk: true, aurelia: false })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function checkRole() {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      
      if (user) {
        // entradas_de_tiempo.colaborador_id references colaboradores.id, not auth.users.id.
        // Resolve the collaborator by email before filtering the active tracking preview.
        const { data: colaborador } = await supabase
          .from('colaboradores')
          .select('id, rol_id, unidades_negocio, roles(nombre)')
          .eq('email', user.email)
          .single()

        setUserId(colaborador?.id ?? undefined)
        const roleRelation = colaborador?.roles as { nombre: string } | { nombre: string }[] | null
        const roleName = Array.isArray(roleRelation)
          ? roleRelation[0]?.nombre || ''
          : roleRelation?.nombre || ''
        setIsAdmin(ADMIN_ROLES.includes(roleName.trim().toLowerCase()))
        setAccess(resolveUnitAccess(roleName, colaborador?.unidades_negocio as string[] | null | undefined))
      }
      setLoading(false)
    }
    
    checkRole()
  }, [])

  if (loading) {
    return (
      <div className="max-w-5xl">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-foreground">Entradas de tiempo</h1>
          <p className="text-muted-foreground mt-1">Cargando...</p>
        </div>
      </div>
    )
  }

  const description = isAdmin ? 'Administra las marcaciones de tiempo de todos los usuarios' : 'Revisá y administrá tu tiempo registrado'

  return (
    <div className={isAdmin ? "max-w-6xl" : "max-w-4xl"}>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-foreground">Entradas de tiempo</h1>
        <p className="text-muted-foreground mt-1">{description}</p>
      </div>
      {access.mdk && access.aurelia ? (
        <Tabs defaultValue="mdk" className="flex flex-col gap-4">
          <TabsList className="w-fit">
            <TabsTrigger value="mdk">MDK</TabsTrigger>
            <TabsTrigger value="aurelia">Aurelia SaaS</TabsTrigger>
          </TabsList>
          <TabsContent value="mdk">
            <EntriesList isMaster={isAdmin} currentUserId={userId} />
          </TabsContent>
          <TabsContent value="aurelia">
            <AureliaEntriesList isAdmin={isAdmin} currentUserId={userId} />
          </TabsContent>
        </Tabs>
      ) : access.aurelia ? (
        <AureliaEntriesList isAdmin={isAdmin} currentUserId={userId} />
      ) : (
        <EntriesList isMaster={isAdmin} currentUserId={userId} />
      )}
    </div>
  )
}
