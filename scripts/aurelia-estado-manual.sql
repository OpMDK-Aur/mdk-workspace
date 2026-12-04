-- Aurelia: estado del cliente (Crítico / Atención / OK) elegido a mano por el equipo.
-- NO ejecutar sin autorización. Base de producción.
-- Solo agrega 3 columnas opcionales (NULL, sin default) a una tabla chica (una fila por cliente).
-- En Postgres agregar una columna NULL sin default es instantáneo: no reescribe la tabla.
-- NULL en estado_manual = se usa el estado calculado por las alertas.

SET statement_timeout = '15s';
SET lock_timeout = '3s';

ALTER TABLE public.aurelia_onboarding_seguimiento
  ADD COLUMN IF NOT EXISTS estado_manual text CHECK (estado_manual IN ('critical', 'warning', 'setup', 'ok')),
  ADD COLUMN IF NOT EXISTS estado_manual_por uuid REFERENCES public.colaboradores(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS estado_manual_at timestamptz;
