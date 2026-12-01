import { redirect } from 'next/navigation'

// El Controller ahora es la vista "Con alertas" de Clientes; se mantiene la URL para links viejos.
export default function AureliaControllerPage() {
  redirect('/dashboard/aurelia/clientes?vista=alerts')
}
