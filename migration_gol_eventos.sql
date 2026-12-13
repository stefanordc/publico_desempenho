-- Eventos de gol com autor e assistente opcional por partida (habilita Duplas de ataque).
-- Execute este arquivo no SQL Editor do Supabase.

begin;

create table if not exists public.jogo_gol_eventos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  jogo_id uuid not null references public.jogos(id) on delete cascade,
  clube_id uuid not null references public.clubes(id) on delete restrict,
  lado text not null check (lado in ('casa', 'fora')),
  autor_id uuid not null references public.jogadores(id) on delete restrict,
  assistente_id uuid references public.jogadores(id) on delete restrict,
  ordem smallint not null default 1 check (ordem >= 1),
  created_at timestamptz not null default now(),
  check (assistente_id is null or assistente_id <> autor_id)
);

create index if not exists idx_jogo_gol_eventos_jogo
  on public.jogo_gol_eventos (jogo_id);

-- RLS aberta para anon e authenticated (padrão do projeto)
do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'jogo_gol_eventos'
  loop
    execute format('drop policy if exists %I on public.jogo_gol_eventos', pol.policyname);
  end loop;

  alter table public.jogo_gol_eventos enable row level security;
  create policy jogo_gol_eventos_public_all
    on public.jogo_gol_eventos
    for all to anon, authenticated
    using (true) with check (true);
  grant select, insert, update, delete on table public.jogo_gol_eventos to anon, authenticated;
end
$$;

commit;
