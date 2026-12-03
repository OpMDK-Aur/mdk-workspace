-- Minutas y transcripciones de reuniones (Google Meet / Gemini) de los clientes
-- de Aurelia, sincronizadas desde el Drive de cada colaborador.
-- Tabla nueva y vacía: crearla y sus índices no toca ninguna tabla existente.
SET lock_timeout = '3s';
SET statement_timeout = '15s';

CREATE TABLE IF NOT EXISTS public.aurelia_transcripciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aurelia_client_id text NOT NULL,
  aurelia_client_name text,
  titulo text NOT NULL,
  fecha_reunion timestamptz,
  contenido text NOT NULL,
  google_doc_id text NOT NULL,
  google_doc_url text,
  vinculo text NOT NULL DEFAULT 'automatico' CHECK (vinculo IN ('automatico', 'manual', 'descartado')),
  subido_por uuid REFERENCES public.colaboradores(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (aurelia_client_id, google_doc_id)
);

CREATE INDEX IF NOT EXISTS aurelia_transcripciones_cliente_fecha_idx
  ON public.aurelia_transcripciones (aurelia_client_id, fecha_reunion DESC);
CREATE INDEX IF NOT EXISTS aurelia_transcripciones_doc_idx
  ON public.aurelia_transcripciones (google_doc_id);

-- 'descartado' = desvinculada a mano: se guarda para que la búsqueda automática
-- no la vuelva a cargar. Esto actualiza la tabla si ya se había creado sin ese valor.
ALTER TABLE public.aurelia_transcripciones DROP CONSTRAINT IF EXISTS aurelia_transcripciones_vinculo_check;
ALTER TABLE public.aurelia_transcripciones ADD CONSTRAINT aurelia_transcripciones_vinculo_check
  CHECK (vinculo IN ('automatico', 'manual', 'descartado'));

-- Solo el servidor (service role) lee y escribe; sin políticas, nadie más accede.
ALTER TABLE public.aurelia_transcripciones ENABLE ROW LEVEL SECURITY;
