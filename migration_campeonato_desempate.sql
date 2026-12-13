-- Critérios de desempate por campeonato (armazenados em ordem como JSONB).
-- Execute este arquivo no SQL Editor do Supabase.

begin;

alter table public.campeonatos
  add column if not exists criterios_desempate jsonb;

commit;
