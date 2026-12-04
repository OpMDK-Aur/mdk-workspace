-- Aurelia: proceso de onboarding de cada cliente. VPO = viejo proceso, NPO = nuevo proceso.
-- NO ejecutar sin autorización. Base de producción (MDK Workspace).
-- Solo agrega 1 columna opcional (NULL, sin default) a una tabla chica (una fila por cliente).
-- NULL = todavía no se definió.

SET statement_timeout = '15s';
SET lock_timeout = '3s';

ALTER TABLE public.aurelia_onboarding_seguimiento
  ADD COLUMN IF NOT EXISTS proceso_onboarding text CHECK (proceso_onboarding IN ('vpo', 'npo'));
