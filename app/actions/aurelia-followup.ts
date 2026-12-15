'use server'

import { createClient as createAdminClient } from '@/lib/supabase/admin'
import { getAureliaViewer } from '@/lib/aurelia/access'
import { AURELIA_SUPABASE_PAUSED, PAUSED_MESSAGE } from '@/lib/aurelia/supabase-pause'
import { DEV_COMMENTS_TABLE, DEV_TASKS_TABLE, FOLLOWUP_TABLE, OBSERVATIONS_TABLE, RUBROS_TABLE, getCustomRubros } from '@/lib/aurelia/followup'
import { COMMENTS_MIGRATION_MESSAGE, HEALTH_MIGRATION_MESSAGE, HEALTH_VALUES_MIGRATION_MESSAGE, SUBSCRIPTION_MIGRATION_MESSAGE, SUBSCRIPTION_VALUES_MIGRATION_MESSAGE, isCheckViolation, PROCESS_MIGRATION_MESSAGE, isManualHealth, isSubscriptionState, isOnboardingProcess, RUBROS, RUBRO_MIGRATION_MESSAGE, NEW_RUBROS_MIGRATION_MESSAGE, MAX_RUBRO_CHARS, cleanRubroName, sameRubro, MIGRATION_MESSAGE, SURVEY_COUNT, isMissingColumn, isDevCategory, isDevStage, isMissingTable, parseDateOnly, parseScore, type DevCategory, type DevStage, type Survey } from '@/lib/aurelia/followup-shared'
import { todayInArgentina } from '@/lib/aurelia/time-shared'
import { MAX_COMMENT_CHARS } from '@/lib/aurelia/comment-format'
import { notifyMentions } from '@/lib/aurelia/comment-notify'

type Result = { error: string | null }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function requireViewer() {
  if (AURELIA_SUPABASE_PAUSED) throw new Error(PAUSED_MESSAGE)
  const viewer = await getAureliaViewer()
  if (!viewer) throw new Error('Tu sesión expiró. Volvé a iniciar sesión.')
  if (!viewer.canAccess) throw new Error('No tenés acceso a Aurelia.')
  return viewer
}

const cleanText = (value: string | null | undefined, max: number) => {
  const text = String(value ?? '').trim().slice(0, max)
  return text || null
}

function validateClientId(value: string | null | undefined, required: boolean) {
  const id = String(value ?? '').trim()
  if (!id) {
    if (required) throw new Error('Elegí un cliente.')
    return null
  }
  if (id.length > 100) throw new Error('Cliente inválido.')
  return id
}

function validateMemberId(value: string | null | undefined) {
  const id = String(value ?? '').trim()
  if (!id) return null
  if (!UUID.test(id)) throw new Error('Colaborador inválido.')
  return id
}

function check(error: { code?: string; message: string } | null) {
  if (error) throw new Error(isMissingTable(error) ? MIGRATION_MESSAGE : error.message)
}

async function run(action: () => Promise<void>): Promise<Result> {
  try {
    await action()
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'No se pudo guardar.' }
  }
}

export async function saveOnboardingFollowup(input: { clientId: string; clientName: string | null; primeraReunion: string | null; cierreOnboarding: string | null; encuestas: Survey[] }): Promise<Result> {
  return run(async () => {
    const viewer = await requireViewer()
    const clientId = validateClientId(input.clientId, true)
    const primeraReunion = parseDateOnly(input.primeraReunion)
    const cierreOnboarding = parseDateOnly(input.cierreOnboarding)
    if (primeraReunion && cierreOnboarding && cierreOnboarding < primeraReunion) throw new Error('El cierre del onboarding no puede ser anterior a la primera reunión.')
    const surveys: Record<string, string | number | null> = {}
    for (let index = 0; index < SURVEY_COUNT; index += 1) {
      const survey = input.encuestas?.[index]
      surveys[`encuesta_${index + 1}_fecha`] = parseDateOnly(survey?.fecha)
      surveys[`encuesta_${index + 1}_nota`] = parseScore(survey?.nota)
    }
    const { error } = await createAdminClient().from(FOLLOWUP_TABLE).upsert({
      aurelia_client_id: clientId,
      aurelia_client_name: cleanText(input.clientName, 200),
      fecha_primer_reunion: primeraReunion,
      fecha_cierre_onboarding: cierreOnboarding,
      ...surveys,
      actualizado_por: viewer.userId,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'aurelia_client_id' })
    check(error)
  })
}

/** Fija el estado del cliente a mano, o lo devuelve al calculado con `null`. */
export async function setClientHealth(input: { clientId: string; clientName: string | null; health: string | null }): Promise<Result> {
  return run(async () => {
    const viewer = await requireViewer()
    const clientId = validateClientId(input.clientId, true)
    if (input.health !== null && !isManualHealth(input.health)) throw new Error('Estado inválido.')
    const manual = input.health !== null
    const { error } = await createAdminClient().from(FOLLOWUP_TABLE).upsert({
      aurelia_client_id: clientId,
      aurelia_client_name: cleanText(input.clientName, 200),
      estado_manual: manual ? input.health : null,
      estado_manual_por: manual ? viewer.userId : null,
      estado_manual_at: manual ? new Date().toISOString() : null,
    }, { onConflict: 'aurelia_client_id' })
    if (error && isMissingColumn(error)) throw new Error(HEALTH_MIGRATION_MESSAGE)
    if (error && isCheckViolation(error)) throw new Error(HEALTH_VALUES_MIGRATION_MESSAGE)
    check(error)
  })
}

/** Estado de la suscripción (null = el de Aurelia) y fecha de cancelación. */
export async function setSubscriptionState(input: { clientId: string; clientName: string | null; estado: string | null; fechaCancelacion: string | null }): Promise<Result> {
  return run(async () => {
    const viewer = await requireViewer()
    const clientId = validateClientId(input.clientId, true)
    if (input.estado !== null && !isSubscriptionState(input.estado)) throw new Error('Estado de suscripción inválido.')
    const { error } = await createAdminClient().from(FOLLOWUP_TABLE).upsert({
      aurelia_client_id: clientId,
      aurelia_client_name: cleanText(input.clientName, 200),
      estado_suscripcion: input.estado,
      fecha_cancelacion: parseDateOnly(input.fechaCancelacion),
      estado_suscripcion_por: viewer.userId,
      estado_suscripcion_at: new Date().toISOString(),
    }, { onConflict: 'aurelia_client_id' })
    if (error && isMissingColumn(error)) throw new Error(SUBSCRIPTION_MIGRATION_MESSAGE)
    if (error && isCheckViolation(error)) throw new Error(SUBSCRIPTION_VALUES_MIGRATION_MESSAGE)
    check(error)
  })
}

/** Marca el proceso de onboarding del cliente: VPO, NPO o sin definir (null). */
export async function setOnboardingProcess(input: { clientId: string; clientName: string | null; proceso: string | null }): Promise<Result> {
  return run(async () => {
    await requireViewer()
    const clientId = validateClientId(input.clientId, true)
    if (input.proceso !== null && !isOnboardingProcess(input.proceso)) throw new Error('Proceso de onboarding inválido.')
    const { error } = await createAdminClient().from(FOLLOWUP_TABLE).upsert({
      aurelia_client_id: clientId,
      aurelia_client_name: cleanText(input.clientName, 200),
      proceso_onboarding: input.proceso,
    }, { onConflict: 'aurelia_client_id' })
    if (error && isMissingColumn(error)) throw new Error(PROCESS_MIGRATION_MESSAGE)
    check(error)
  })
}

/** El rubro tal como está guardado (de la lista fija o de los creados por el equipo), o null si no existe. */
async function knownRubro(value: string) {
  const fixed = RUBROS.find((item) => sameRubro(item, value))
  if (fixed) return fixed
  return (await getCustomRubros()).find((item) => sameRubro(item, value)) ?? null
}

async function saveClientRubro(clientId: ReturnType<typeof validateClientId>, clientName: string | null, rubro: string | null) {
  const { error } = await createAdminClient().from(FOLLOWUP_TABLE).upsert({
    aurelia_client_id: clientId,
    aurelia_client_name: cleanText(clientName, 200),
    rubro,
  }, { onConflict: 'aurelia_client_id' })
  if (error && isMissingColumn(error)) throw new Error(RUBRO_MIGRATION_MESSAGE)
  check(error)
}

export async function setClientRubro(input: { clientId: string; clientName: string | null; rubro: string | null }): Promise<Result> {
  return run(async () => {
    await requireViewer()
    const clientId = validateClientId(input.clientId, true)
    const rubro = input.rubro === null ? null : await knownRubro(String(input.rubro))
    if (input.rubro !== null && !rubro) throw new Error('Rubro inválido.')
    await saveClientRubro(clientId, input.clientName, rubro)
  })
}

/**
 * Crea un rubro nuevo (queda para todos los clientes) y se lo pone al cliente.
 * Si ya existe con otras tildes o mayúsculas, usa el que está.
 */
export async function createClientRubro(input: { clientId: string; clientName: string | null; nombre: string }): Promise<Result & { rubro: string | null }> {
  let rubro: string | null = null
  const result = await run(async () => {
    const viewer = await requireViewer()
    const clientId = validateClientId(input.clientId, true)
    const nombre = cleanRubroName(String(input.nombre ?? ''))
    if (!nombre) throw new Error(`Escribí el rubro (hasta ${MAX_RUBRO_CHARS} caracteres).`)
    rubro = await knownRubro(nombre)
    if (!rubro) {
      const { error } = await createAdminClient().from(RUBROS_TABLE).insert({ nombre, creado_por: viewer.userId })
      if (error && isMissingTable(error)) throw new Error(NEW_RUBROS_MIGRATION_MESSAGE)
      // Otra persona lo creó al mismo tiempo: sirve igual.
      if (error && error.code !== '23505') check(error)
      rubro = (await knownRubro(nombre)) ?? nombre
    }
    await saveClientRubro(clientId, input.clientName, rubro)
  })
  return { ...result, rubro: result.error ? null : rubro }
}

export async function addOnboardingObservation(input: { clientId: string; clientName: string | null; fecha: string | null; comentario: string }): Promise<Result> {
  return run(async () => {
    const viewer = await requireViewer()
    const clientId = validateClientId(input.clientId, true)
    const comentario = cleanText(input.comentario, MAX_COMMENT_CHARS)
    if (!comentario) throw new Error('Escribí el comentario.')
    const clientName = cleanText(input.clientName, 200)
    const { data, error } = await createAdminClient()
      .from(OBSERVATIONS_TABLE)
      .insert({
        aurelia_client_id: clientId,
        aurelia_client_name: clientName,
        fecha: parseDateOnly(input.fecha) ?? todayInArgentina(),
        comentario,
        autor_id: viewer.userId,
      })
      .select('id')
      .single()
    check(error)
    if (data?.id) await notifyMentions({ observationId: String(data.id), authorId: viewer.userId, clientName, text: comentario })
  })
}

/** Solo quien escribió el comentario puede editarlo. */
export async function updateOnboardingObservation(id: string, comentario: string): Promise<Result> {
  return run(async () => {
    const viewer = await requireViewer()
    if (!UUID.test(String(id))) throw new Error('Comentario inválido.')
    const text = cleanText(comentario, MAX_COMMENT_CHARS)
    if (!text) throw new Error('El comentario no puede quedar vacío.')
    const admin = createAdminClient()
    const { data: current, error: readError } = await admin.from(OBSERVATIONS_TABLE).select('autor_id,comentario,aurelia_client_name').eq('id', id).maybeSingle()
    check(readError)
    if (!current) throw new Error('El comentario ya no existe.')
    if (current.autor_id !== viewer.userId) throw new Error('Solo quien escribió el comentario puede editarlo.')
    const { error } = await admin.from(OBSERVATIONS_TABLE).update({ comentario: text }).eq('id', id).eq('autor_id', viewer.userId)
    check(error)
    await notifyMentions({ observationId: id, authorId: viewer.userId, clientName: current.aurelia_client_name as string | null, text, previous: String(current.comentario ?? '') })
  })
}

export async function deleteOnboardingObservation(id: string): Promise<Result> {
  return run(async () => {
    await requireViewer()
    if (!UUID.test(String(id))) throw new Error('Observación inválida.')
    const { error } = await createAdminClient().from(OBSERVATIONS_TABLE).delete().eq('id', id)
    check(error)
  })
}

type DevTaskInput = {
  titulo: string
  descripcion: string | null
  etapa: DevStage
  categoria: DevCategory
  fechaPedido: string | null
  fechaFin: string | null
  asignadoId: string | null
  clientId: string | null
  clientName: string | null
  /** Se manda solo si cambió, así crear/editar sigue andando antes de correr la migración de prioridad. */
  prioridad?: boolean
}

const PRIORITY_MIGRATION_MESSAGE = 'Para marcar prioridad falta correr scripts/aurelia-tareas-prioridad-comentarios.sql.'

function checkTask(error: { code?: string; message: string } | null) {
  if (error && isMissingColumn(error)) throw new Error(PRIORITY_MIGRATION_MESSAGE)
  check(error)
}

/** Confirma que la prioridad quedó guardada; si la columna no vuelve, la API todavía no la ve. */
function assertPriority(values: { prioridad?: boolean }, rows: Record<string, unknown>[] | null) {
  if (typeof values.prioridad !== 'boolean') return
  const saved = rows?.[0]?.prioridad
  if (saved !== values.prioridad) throw new Error(`${PRIORITY_MIGRATION_MESSAGE} Si ya la corriste, ejecutá NOTIFY pgrst, 'reload schema'; para que la API vea la columna nueva.`)
}

function devTaskValues(input: DevTaskInput) {
  const titulo = cleanText(input.titulo, 200)
  if (!titulo) throw new Error('Poné un título.')
  if (!isDevStage(input.etapa)) throw new Error('Etapa inválida.')
  if (!isDevCategory(input.categoria)) throw new Error('Categoría inválida.')
  const fechaPedido = parseDateOnly(input.fechaPedido) ?? todayInArgentina()
  const fechaFin = parseDateOnly(input.fechaFin)
  if (fechaFin && fechaFin < fechaPedido) throw new Error('La fecha de fin no puede ser anterior a la fecha del pedido.')
  const clientId = validateClientId(input.clientId, false)
  return {
    titulo,
    descripcion: cleanText(input.descripcion, 10000),
    etapa: input.etapa,
    categoria: input.categoria,
    fecha_pedido: fechaPedido,
    fecha_fin: fechaFin,
    asignado_a: validateMemberId(input.asignadoId),
    aurelia_client_id: clientId,
    aurelia_client_name: clientId ? cleanText(input.clientName, 200) : null,
    ...(typeof input.prioridad === 'boolean' ? { prioridad: input.prioridad } : {}),
  }
}

export async function createDevTask(input: DevTaskInput): Promise<Result> {
  return run(async () => {
    const viewer = await requireViewer()
    const values = devTaskValues(input)
    const { data, error } = await createAdminClient().from(DEV_TASKS_TABLE).insert({ ...values, creado_por: viewer.userId, posicion: Date.now() / 1000 }).select('*')
    checkTask(error)
    assertPriority(values, data)
  })
}

export async function updateDevTask(id: string, input: DevTaskInput): Promise<Result> {
  return run(async () => {
    await requireViewer()
    if (!UUID.test(String(id))) throw new Error('Tarea inválida.')
    const values = devTaskValues(input)
    const { data, error } = await createAdminClient().from(DEV_TASKS_TABLE).update({ ...values, updated_at: new Date().toISOString() }).eq('id', id).select('*')
    checkTask(error)
    if (!data?.length) throw new Error('La tarea ya no existe.')
    assertPriority(values, data)
  })
}

/** Mueve una tarea de columna (y de categoría dentro del Backlog) y la deja al final. */
export async function moveDevTask(id: string, etapa: DevStage, categoria?: DevCategory): Promise<Result> {
  return run(async () => {
    await requireViewer()
    if (!UUID.test(String(id))) throw new Error('Tarea inválida.')
    if (!isDevStage(etapa)) throw new Error('Etapa inválida.')
    if (categoria !== undefined && !isDevCategory(categoria)) throw new Error('Categoría inválida.')
    const { error } = await createAdminClient().from(DEV_TASKS_TABLE).update({
      etapa,
      ...(categoria ? { categoria } : {}),
      posicion: Date.now() / 1000,
      updated_at: new Date().toISOString(),
    }).eq('id', id)
    check(error)
  })
}

export async function deleteDevTask(id: string): Promise<Result> {
  return run(async () => {
    await requireViewer()
    if (!UUID.test(String(id))) throw new Error('Tarea inválida.')
    const { error } = await createAdminClient().from(DEV_TASKS_TABLE).delete().eq('id', id)
    check(error)
  })
}

function checkComment(error: { code?: string; message: string } | null) {
  if (error) throw new Error(isMissingTable(error) ? COMMENTS_MIGRATION_MESSAGE : error.message)
}

function commentText(value: string) {
  const text = cleanText(value, 4000)
  if (!text) throw new Error('Escribí un comentario.')
  return text
}

export async function addDevComment(taskId: string, contenido: string): Promise<Result> {
  return run(async () => {
    const viewer = await requireViewer()
    if (!UUID.test(String(taskId))) throw new Error('Tarea inválida.')
    const { error } = await createAdminClient().from(DEV_COMMENTS_TABLE).insert({ tarea_id: taskId, autor_id: viewer.userId, contenido: commentText(contenido) })
    checkComment(error)
  })
}

/** Solo el autor puede editar o borrar su comentario: el filtro por `autor_id` lo garantiza en la consulta. */
export async function updateDevComment(id: string, contenido: string): Promise<Result> {
  return run(async () => {
    const viewer = await requireViewer()
    if (!UUID.test(String(id))) throw new Error('Comentario inválido.')
    const { data, error } = await createAdminClient()
      .from(DEV_COMMENTS_TABLE)
      .update({ contenido: commentText(contenido), editado: true, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('autor_id', viewer.userId)
      .select('id')
    checkComment(error)
    if (!data?.length) throw new Error('Solo podés editar tus comentarios.')
  })
}

export async function deleteDevComment(id: string): Promise<Result> {
  return run(async () => {
    const viewer = await requireViewer()
    if (!UUID.test(String(id))) throw new Error('Comentario inválido.')
    const { data, error } = await createAdminClient().from(DEV_COMMENTS_TABLE).delete().eq('id', id).eq('autor_id', viewer.userId).select('id')
    checkComment(error)
    if (!data?.length) throw new Error('Solo podés borrar tus comentarios.')
  })
}
