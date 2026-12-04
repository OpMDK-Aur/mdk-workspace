-- Aurelia: estado de la suscripción que gestiona el equipo y fecha de cancelación.
-- NO ejecutar sin autorización. Base de producción.
-- Solo agrega 4 columnas opcionales (NULL, sin default) a una tabla chica (una fila por cliente).
-- En Postgres agregar una columna NULL sin default es instantáneo: no reescribe la tabla.
-- NULL en estado_suscripcion = se deriva del estado en Aurelia (Activo, Trial o Inactivo).

SET statement_timeout = '15s';
SET lock_timeout = '3s';

ALTER TABLE public.aurelia_onboarding_seguimiento
  ADD COLUMN IF NOT EXISTS estado_suscripcion text CHECK (estado_suscripcion IN ('activo', 'trial', 'en_configuracion', 'inactivo', 'solicita_cancelacion', 'solicita_bajar_plan', 'solicita_subir_plan')),
  ADD COLUMN IF NOT EXISTS fecha_cancelacion date,
  ADD COLUMN IF NOT EXISTS estado_suscripcion_por uuid REFERENCES public.colaboradores(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS estado_suscripcion_at timestamptz;
