-- Marcação de partidas disputadas com portões fechados (sem entrada de torcedores).
-- Execute este arquivo no SQL Editor do Supabase.

begin;

alter table public.jogos
  add column if not exists portoes_fechados boolean not null default false;

commit;
