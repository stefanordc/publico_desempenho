-- Vínculos salvos entre linhas coladas de escalação e jogadores cadastrados.
create table if not exists public.jogador_vinculos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  chave text not null unique,
  jogador_id uuid not null references public.jogadores(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists idx_jogador_vinculos_jogador
  on public.jogador_vinculos (jogador_id);

alter table public.jogador_vinculos enable row level security;

drop policy if exists "jogador_vinculos_public_all" on public.jogador_vinculos;
create policy "jogador_vinculos_public_all"
  on public.jogador_vinculos
  for all to anon, authenticated using (true) with check (true);

grant select, insert, update, delete on table public.jogador_vinculos to anon, authenticated;
