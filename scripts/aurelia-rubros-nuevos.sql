-- Aurelia: rubros que crea el equipo desde el selector (se suman a la lista fija RUBROS).
-- NO ejecutar sin autorización. Base de producción (MDK Workspace).
-- Crea una tabla nueva y vacía; no toca ninguna tabla existente.
-- Requiere antes scripts/aurelia-rubro.sql (columna rubro en el seguimiento).

SET statement_timeout = '15s';
SET lock_timeout = '3s';

CREATE TABLE IF NOT EXISTS public.aurelia_rubros (
  nombre text PRIMARY KEY CHECK (char_length(btrim(nombre)) BETWEEN 1 AND 60),
  creado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Sin repetidos por mayúsculas ("energía solar" = "Energía solar").
CREATE UNIQUE INDEX IF NOT EXISTS aurelia_rubros_nombre_lower_idx ON public.aurelia_rubros (lower(nombre));

-- Solo la usa el servidor con la service role, como el resto de las tablas de Aurelia.
ALTER TABLE public.aurelia_rubros ENABLE ROW LEVEL SECURITY;
