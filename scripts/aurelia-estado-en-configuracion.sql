-- Aurelia: agrega el estado de suscripción "En configuración" (en_configuracion).
-- NO ejecutar sin autorización. Base de producción.
-- Solo reemplaza el CHECK de una columna en una tabla chica (una fila por cliente):
-- no reescribe la tabla ni toca datos. Borra TODOS los CHECK que mencionan
-- estado_suscripcion (sin depender de su nombre) y crea uno solo con la lista nueva.
-- Se puede correr más de una vez. Si la tabla está ocupada, corta a los 3 s.

SET statement_timeout = '15s';
SET lock_timeout = '3s';

BEGIN;

DO $$
DECLARE
  constraint_name text;
BEGIN
  FOR constraint_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.aurelia_onboarding_seguimiento'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%estado_suscripcion%'
  LOOP
    EXECUTE format('ALTER TABLE public.aurelia_onboarding_seguimiento DROP CONSTRAINT %I', constraint_name);
  END LOOP;
END $$;

ALTER TABLE public.aurelia_onboarding_seguimiento
  ADD CONSTRAINT aurelia_onboarding_seguimiento_estado_suscripcion_check
  CHECK (estado_suscripcion IN ('activo', 'trial', 'en_configuracion', 'inactivo', 'solicita_cancelacion', 'solicita_bajar_plan', 'solicita_subir_plan'))
  NOT VALID;

COMMIT;

ALTER TABLE public.aurelia_onboarding_seguimiento
  VALIDATE CONSTRAINT aurelia_onboarding_seguimiento_estado_suscripcion_check;

-- Verificación: tiene que devolver una sola fila, con 'en_configuracion' en la lista.
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'public.aurelia_onboarding_seguimiento'::regclass
  AND contype = 'c'
  AND pg_get_constraintdef(oid) ILIKE '%estado_suscripcion%';
