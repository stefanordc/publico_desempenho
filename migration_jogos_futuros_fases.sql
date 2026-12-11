-- Formatos e fases por temporada nos campeonatos, jogos futuros e jogos adiados.
-- Execute este arquivo no SQL Editor do Supabase.

begin;

-- 1. Formato do campeonato (nulo = padrão/pontos corridos; apenas uma opção entre mata_mata, fases e misto)
alter table public.campeonatos
  add column if not exists formato text
  check (formato is null or formato in ('mata_mata', 'fases', 'misto'));

-- 2. Regras de fases por temporada (para campeonatos de fases)
create table if not exists public.campeonato_fases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  campeonato_id uuid not null references public.campeonatos(id) on delete cascade,
  temporada_inicio text not null,
  temporada_inicio_ano integer not null check (temporada_inicio_ano >= 1850 and temporada_inicio_ano <= 2200),
  fases text[] not null check (coalesce(array_length(fases, 1), 0) >= 1),
  created_at timestamptz not null default now(),
  unique (campeonato_id, temporada_inicio_ano)
);

create index if not exists idx_campeonato_fases_camp
  on public.campeonato_fases (campeonato_id, temporada_inicio_ano);

-- 3. Marcador de jogo adiado na tabela de jogos existentes
alter table public.jogos
  add column if not exists adiado boolean not null default false;

-- 4. Tabela de jogos futuros (rodada, casa e fora antes da realização da partida)
create table if not exists public.jogos_futuros (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  campeonato_id uuid not null references public.campeonatos(id) on delete cascade,
  temporada text not null,
  rodada text not null,
  casa_id uuid not null references public.clubes(id) on delete restrict,
  fora_id uuid not null references public.clubes(id) on delete restrict,
  adiado boolean not null default false,
  created_at timestamptz not null default now(),
  check (casa_id <> fora_id)
);

create index if not exists idx_jogos_futuros_camp_temp
  on public.jogos_futuros (campeonato_id, temporada);

-- 5. Validação contra jogos futuros duplicados (mesmo mandante x visitante na mesma temporada)
-- Permitido repetir o mesmo confronto na mesma temporada apenas em campeonatos com formato = 'misto'.
create or replace function public.jogos_futuros_sem_duplicidade()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  camp_formato text;
  rodada_norm text := lower(btrim(new.rodada));
  temp_norm text := lower(btrim(new.temporada));
begin
  select formato into camp_formato
  from public.campeonatos
  where id = new.campeonato_id;

  -- Nunca permite o mesmo confronto duplicado na mesma rodada
  if exists (
    select 1
    from public.jogos_futuros jf
    where jf.campeonato_id = new.campeonato_id
      and lower(btrim(jf.temporada)) = temp_norm
      and lower(btrim(jf.rodada)) = rodada_norm
      and jf.casa_id = new.casa_id
      and jf.fora_id = new.fora_id
      and jf.id is distinct from new.id
  ) then
    raise exception using errcode = '23505', message = 'Este confronto já está cadastrado nesta rodada e temporada.';
  end if;

  -- Em campeonatos não mistos, nunca permite repetir mandante x visitante na mesma temporada
  if coalesce(camp_formato, '') <> 'misto' then
    if exists (
      select 1
      from public.jogos_futuros jf
      where jf.campeonato_id = new.campeonato_id
        and lower(btrim(jf.temporada)) = temp_norm
        and jf.casa_id = new.casa_id
        and jf.fora_id = new.fora_id
        and jf.id is distinct from new.id
    ) then
      raise exception using errcode = '23505', message = 'Este confronto (mesmo mandante e visitante) já está cadastrado nesta temporada. Repetição só é permitida em campeonatos mistos.';
    end if;
  end if;

  return new;
end
$function$;

drop trigger if exists trg_jogos_futuros_sem_duplicidade on public.jogos_futuros;
create trigger trg_jogos_futuros_sem_duplicidade
  before insert or update on public.jogos_futuros
  for each row execute function public.jogos_futuros_sem_duplicidade();

-- 6. RLS aberta para anon e authenticated (padrão do projeto)
do $$
declare
  tbl text;
  pol record;
  target_tables text[] := array['campeonato_fases', 'jogos_futuros'];
begin
  foreach tbl in array target_tables loop
    for pol in
      select policyname
      from pg_policies
      where schemaname = 'public'
        and tablename = tbl
    loop
      execute format('drop policy if exists %I on public.%I', pol.policyname, tbl);
    end loop;

    execute format('alter table public.%I enable row level security', tbl);
    execute format(
      'create policy %I on public.%I for all to anon, authenticated using (true) with check (true)',
      tbl || '_public_all',
      tbl
    );
    execute format('grant select, insert, update, delete on table public.%I to anon, authenticated', tbl);
  end loop;
end
$$;

commit;
