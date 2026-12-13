-- Tabela de autores de assistências por jogo.
-- Execute este arquivo no SQL Editor do Supabase.

begin;

create table if not exists public.jogo_assistencias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  jogo_id uuid not null references public.jogos(id) on delete cascade,
  clube_id uuid not null references public.clubes(id) on delete restrict,
  jogador_id uuid not null references public.jogadores(id) on delete restrict,
  lado text not null check (lado in ('casa', 'fora')),
  assistencias integer not null default 1 check (assistencias >= 1),
  created_at timestamptz not null default now(),
  unique (jogo_id, lado, jogador_id)
);

create index if not exists idx_jogo_assistencias_jogo
  on public.jogo_assistencias (jogo_id);

-- RLS aberta para anon e authenticated (padrão do projeto)
do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'jogo_assistencias'
  loop
    execute format('drop policy if exists %I on public.jogo_assistencias', pol.policyname);
  end loop;

  alter table public.jogo_assistencias enable row level security;
  create policy jogo_assistencias_public_all
    on public.jogo_assistencias
    for all to anon, authenticated
    using (true) with check (true);
  grant select, insert, update, delete on table public.jogo_assistencias to anon, authenticated;
end
$$;

commit;
