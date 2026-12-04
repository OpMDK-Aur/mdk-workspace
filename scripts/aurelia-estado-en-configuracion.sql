-- Aurelia: agrega el estado de suscripción "En configuración" (en_configuracion).
-- NO ejecutar sin autorización. Base de producción.
-- Solo reemplaza el CHECK de una columna en una tabla chica (una fila por cliente):
-- no reescribe la tabla ni toca datos. Se agrega NOT VALID y se valida aparte para
-- que el bloqueo exclusivo dure lo mínimo; si la tabla está ocupada, corta a los 3 s.

SET statement_timeout = '15s';
SET lock_timeout = '3s';

BEGIN;

ALTER TABLE public.aurelia_onboarding_seguimiento
  DROP CONSTRAINT IF EXISTS aurelia_onboarding_seguimiento_estado_suscripcion_check;

ALTER TABLE public.aurelia_onboarding_seguimiento
  ADD CONSTRAINT aurelia_onboarding_seguimiento_estado_suscripcion_check
  CHECK (estado_suscripcion IN ('activo', 'trial', 'en_configuracion', 'inactivo', 'solicita_cancelacion', 'solicita_bajar_plan', 'solicita_subir_plan'))
  NOT VALID;

COMMIT;

ALTER TABLE public.aurelia_onboarding_seguimiento
  VALIDATE CONSTRAINT aurelia_onboarding_seguimiento_estado_suscripcion_check;
