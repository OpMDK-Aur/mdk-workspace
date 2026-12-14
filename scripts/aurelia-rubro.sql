-- Aurelia: rubro del negocio de cada cliente (lista en lib/aurelia/followup-shared.ts, RUBROS).
-- NO ejecutar sin autorización. Base de producción (MDK Workspace).
-- Solo agrega 1 columna opcional (NULL, sin default) a una tabla chica (una fila por cliente).
-- Sin CHECK: la lista se valida en el servidor y puede cambiar sin otra migración.

SET statement_timeout = '15s';
SET lock_timeout = '3s';

ALTER TABLE public.aurelia_onboarding_seguimiento
  ADD COLUMN IF NOT EXISTS rubro text;
