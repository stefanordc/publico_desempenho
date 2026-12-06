-- 1. Tabela de jogadores
create table if not exists public.jogadores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  nome_popular text not null,
  nome_completo text,
  posicao text not null,
  data_nascimento date,
  nacionalidade text,
  valor_mercado bigint
    check (valor_mercado is null or valor_mercado >= 0),
  clube_id uuid
    references public.clubes(id) on delete restrict,
  numero_camisa integer
    check (numero_camisa is null
      or (numero_camisa >= 1 and numero_camisa <= 999)),
  imagem text,
  created_at timestamptz not null default now()
);

alter table public.jogadores
  add column if not exists posicao text,
  add column if not exists nacionalidade text,
  add column if not exists numero_camisa integer
    check (numero_camisa is null
      or (numero_camisa >= 1 and numero_camisa <= 999)),
  alter column nome_completo drop not null,
  alter column data_nascimento drop not null,
  alter column valor_mercado drop not null,
  alter column clube_id drop not null;

create index if not exists idx_jogadores_user_clube
  on public.jogadores (user_id, clube_id);

alter table public.jogadores enable row level security;

drop policy if exists "jogadores_own_all" on public.jogadores;
create policy "jogadores_own_all"
  on public.jogadores
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 2. Novos campos na tabela de jogos
alter table public.jogos
  add column if not exists posicao_casa integer
    check (posicao_casa is null or posicao_casa >= 1),
  add column if not exists posicao_fora integer
    check (posicao_fora is null or posicao_fora >= 1),
  add column if not exists formacao_casa text,
  add column if not exists formacao_fora text,
  add column if not exists gols_contra_casa integer
    not null default 0 check (gols_contra_casa >= 0),
  add column if not exists gols_contra_fora integer
    not null default 0 check (gols_contra_fora >= 0),
  add column if not exists tecnico_casa_id uuid
    references public.jogadores(id) on delete restrict,
  add column if not exists tecnico_fora_id uuid
    references public.jogadores(id) on delete restrict;

-- 3. Tabela de escalacoes por jogo
create table if not exists public.jogo_jogadores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  jogo_id uuid not null
    references public.jogos(id) on delete cascade,
  clube_id uuid not null
    references public.clubes(id) on delete restrict,
  jogador_id uuid not null
    references public.jogadores(id) on delete restrict,
  lado text not null check (lado in ('casa', 'fora')),
  tipo text not null check (tipo in ('titular', 'reserva')),
  substituido boolean not null default false,
  ordem smallint not null check (ordem >= 1),
  created_at timestamptz not null default now(),
  unique (jogo_id, jogador_id)
);

create index if not exists idx_jogo_jogadores_jogo
  on public.jogo_jogadores (user_id, jogo_id);

alter table public.jogo_jogadores enable row level security;

drop policy if exists "jogo_jogadores_own_all"
  on public.jogo_jogadores;
create policy "jogo_jogadores_own_all"
  on public.jogo_jogadores
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Tabela de autores dos gols por jogo
create table if not exists public.jogo_gols (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  jogo_id uuid not null
    references public.jogos(id) on delete cascade,
  clube_id uuid not null
    references public.clubes(id) on delete restrict,
  jogador_id uuid not null
    references public.jogadores(id) on delete restrict,
  lado text not null check (lado in ('casa', 'fora')),
  gols integer not null default 1 check (gols >= 1),
  created_at timestamptz not null default now(),
  unique (jogo_id, lado, jogador_id)
);

create index if not exists idx_jogo_gols_jogo
  on public.jogo_gols (user_id, jogo_id);

alter table public.jogo_gols enable row level security;

drop policy if exists "jogo_gols_own_all"
  on public.jogo_gols;
create policy "jogo_gols_own_all"
  on public.jogo_gols
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 5. Tabela de clubes mandantes por estadio (permite varios clubes no mesmo estadio)
create table if not exists public.estadio_clubes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  estadio_id uuid not null
    references public.estadios(id) on delete cascade,
  clube_id uuid not null
    references public.clubes(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (estadio_id, clube_id)
);

create index if not exists idx_estadio_clubes_estadio
  on public.estadio_clubes (user_id, estadio_id);

alter table public.estadio_clubes enable row level security;

drop policy if exists "estadio_clubes_own_all" on public.estadio_clubes;
create policy "estadio_clubes_own_all"
  on public.estadio_clubes
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

insert into public.estadio_clubes (user_id, estadio_id, clube_id)
select e.user_id, e.id, e.clube_id
from public.estadios e
where e.clube_id is not null
on conflict (estadio_id, clube_id) do nothing;
