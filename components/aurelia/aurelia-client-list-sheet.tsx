'use client'

import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { formatMoney, type AureliaClient } from '@/lib/aurelia/metrics'
import { AureliaClientsTable } from './aurelia-clients-table'

export type ClientList = { key: string; title: string; description: string; clients: AureliaClient[]; href: string }

/** Listado de clientes de una tarjeta del tablero, igual que el de MRR, bajas o activaciones. */
export function AureliaClientListSheet({ list, currency, onClose, onOpenClient }: { list: ClientList | null; currency: string; onClose: () => void; onOpenClient: (client: AureliaClient) => void }) {
  const clients = list?.clients ?? []
  const totalMrr = clients.reduce((sum, client) => sum + client.mrr, 0)
  return (
    <Sheet open={list !== null} onOpenChange={(open) => { if (!open) onClose() }}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-4xl">
        <SheetHeader className="border-b">
          <SheetTitle>{list?.title}</SheetTitle>
          <SheetDescription>
            {`${list?.description ?? ''} ${clients.length.toLocaleString('es-AR')} ${clients.length === 1 ? 'cliente' : 'clientes'}`}
            {totalMrr > 0 ? ` · ${formatMoney(totalMrr, currency)} de MRR` : ''}
          </SheetDescription>
          {list && (
            <Button asChild variant="outline" size="sm" className="self-start">
              <Link href={list.href}>
                Ver en Clientes
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </SheetHeader>
        <div className="p-4">
          {list && <AureliaClientsTable key={list.key} bare clients={clients} currency={currency} onOpenClient={onOpenClient} />}
        </div>
      </SheetContent>
    </Sheet>
  )
}
