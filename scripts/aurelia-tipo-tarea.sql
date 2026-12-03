-- Tipo de tarea del timer de Aurelia (RE / TO / SE).
-- Agregar una columna nullable sin default es un cambio solo de metadatos en
-- Postgres: no reescribe la tabla. El lock_timeout evita quedarse esperando si
-- otra transacción tiene la tabla tomada.
SET lock_timeout = '3s';
SET statement_timeout = '10s';

ALTER TABLE public.entradas_de_tiempo_aurelia
  ADD COLUMN IF NOT EXISTS tipo_tarea text;
