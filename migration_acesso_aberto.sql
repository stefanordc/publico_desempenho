-- Libera acesso total (leitura e escrita) em todas as tabelas do projeto
-- para uso pessoal aberto sem restrição por user_id/domínio.
-- Também ajusta FKs compostas, constraints de unicidade e triggers que antes
-- exigiam o mesmo user_id entre registros relacionados.

begin;

-- 1. Substitui FKs compostas (user_id, *_id) por FKs simples (*_id)
alter table public.estadios
  drop constraint if exists estadios_user_id_clube_id_fkey;
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'estadios_clube_id_fkey'
  ) then
    alter table public.estadios
      add constraint estadios_clube_id_fkey
      foreign key (clube_id) references public.clubes(id);
  end if;
end
$$;

alter table public.jogos
  drop constraint if exists jogos_user_id_campeonato_id_fkey,
  drop constraint if exists jogos_user_id_casa_id_fkey,
  drop constraint if exists jogos_user_id_fora_id_fkey,
  drop constraint if exists jogos_user_id_estadio_id_fkey;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'jogos_campeonato_id_fkey') then
    alter table public.jogos
      add constraint jogos_campeonato_id_fkey
      foreign key (campeonato_id) references public.campeonatos(id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'jogos_casa_id_fkey') then
    alter table public.jogos
      add constraint jogos_casa_id_fkey
      foreign key (casa_id) references public.clubes(id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'jogos_fora_id_fkey') then
    alter table public.jogos
      add constraint jogos_fora_id_fkey
      foreign key (fora_id) references public.clubes(id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'jogos_estadio_id_fkey') then
    alter table public.jogos
      add constraint jogos_estadio_id_fkey
      foreign key (estadio_id) references public.estadios(id);
  end if;
end
$$;

-- 2. Substitui unicidades por (user_id, ...) por unicidades globais
alter table public.campeonatos
  drop constraint if exists campeonatos_user_id_nome_pais_key;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'campeonatos_nome_pais_key') then
    alter table public.campeonatos
      add constraint campeonatos_nome_pais_key unique (nome, pais);
  end if;
end
$$;

alter table public.clubes
  drop constraint if exists clubes_user_id_nome_pais_key;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'clubes_nome_pais_key') then
    alter table public.clubes
      add constraint clubes_nome_pais_key unique (nome, pais);
  end if;
end
$$;

alter table public.estadios
  drop constraint if exists estadios_user_id_nome_pais_clube_id_key;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'estadios_nome_pais_clube_id_key') then
    alter table public.estadios
      add constraint estadios_nome_pais_clube_id_key unique (nome, pais, clube_id);
  end if;
end
$$;

alter table public.jogos
  drop constraint if exists jogos_user_id_data_campeonato_id_casa_id_fora_id_key;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'jogos_data_campeonato_id_casa_id_fora_id_key') then
    alter table public.jogos
      add constraint jogos_data_campeonato_id_casa_id_fora_id_key
      unique (data, campeonato_id, casa_id, fora_id);
  end if;
end
$$;

-- 3. Evita perda de dados se usuários anônimos forem removidos e permite user_id nulo
alter table public.campeonatos
  alter column user_id drop not null,
  drop constraint if exists campeonatos_user_id_fkey,
  add constraint campeonatos_user_id_fkey foreign key (user_id) references auth.users(id) on delete set null;

alter table public.clubes
  alter column user_id drop not null,
  drop constraint if exists clubes_user_id_fkey,
  add constraint clubes_user_id_fkey foreign key (user_id) references auth.users(id) on delete set null;

alter table public.estadios
  alter column user_id drop not null,
  drop constraint if exists estadios_user_id_fkey,
  add constraint estadios_user_id_fkey foreign key (user_id) references auth.users(id) on delete set null;

alter table public.jogos
  alter column user_id drop not null,
  drop constraint if exists jogos_user_id_fkey,
  add constraint jogos_user_id_fkey foreign key (user_id) references auth.users(id) on delete set null;

alter table public.jogadores alter column user_id drop not null;
alter table public.jogo_jogadores alter column user_id drop not null;
alter table public.jogo_gols alter column user_id drop not null;
alter table public.estadio_clubes alter column user_id drop not null;

-- 4. Atualiza funções de trigger para não filtrar por user_id
create or replace function public.jogos_capacidade_snapshot()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if tg_op = 'INSERT' then
    select capacidade into new.capacidade from public.estadios where id = new.estadio_id;
  elsif new.estadio_id is distinct from old.estadio_id then
    select capacidade into new.capacidade from public.estadios where id = new.estadio_id;
  else
    new.capacidade := old.capacidade;
  end if;
  return new;
end
$function$;

create or replace function public.jogos_clube_rodada_unica()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  ano integer := extract(year from new.data);
  rodada_normal text := lower(btrim(new.rodada));
begin
  if tg_op = 'UPDATE' then
    if new.campeonato_id = old.campeonato_id
       and extract(year from new.data) = extract(year from old.data)
       and lower(btrim(new.rodada)) = lower(btrim(old.rodada))
       and new.casa_id = old.casa_id
       and new.fora_id = old.fora_id then
      return new;
    end if;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.campeonato_id::text || '|' || ano::text || '|' || rodada_normal, 0)
  );
  if exists(
    select 1
    from public.jogos j
    where j.campeonato_id = new.campeonato_id
      and extract(year from j.data) = ano
      and lower(btrim(j.rodada)) = rodada_normal
      and j.id <> new.id
      and (j.casa_id in (new.casa_id, new.fora_id) or j.fora_id in (new.casa_id, new.fora_id))
  ) then
    raise exception using errcode = '23514', message = 'Um dos clubes já possui jogo cadastrado nesta rodada do campeonato.';
  end if;
  return new;
end
$function$;

-- 5. Libera políticas RLS em todas as tabelas do projeto
do $$
declare
  tbl text;
  pol record;
  target_tables text[] := array[
    'campeonatos',
    'clubes',
    'estadios',
    'jogos',
    'jogadores',
    'jogo_jogadores',
    'jogo_gols',
    'estadio_clubes'
  ];
begin
  foreach tbl in array target_tables loop
    if to_regclass('public.' || tbl) is not null then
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
    end if;
  end loop;
end
$$;

commit;
