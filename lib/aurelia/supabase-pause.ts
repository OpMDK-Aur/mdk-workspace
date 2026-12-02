/**
 * Pausa temporal de las lecturas y escrituras de Aurelia contra Supabase para
 * aliviar la base. Solo sigue activo el listado de clientes (clientes,
 * suscripciones y planes del CRM) y el control de acceso. Volver a `false`
 * para reactivar todo.
 */
export const AURELIA_SUPABASE_PAUSED = false

export const PAUSED_MESSAGE = 'Pausado temporalmente para aliviar la base de datos: por ahora solo se carga el listado de clientes.'

export const pausedData = { available: false as const, message: PAUSED_MESSAGE }
