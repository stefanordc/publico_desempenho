-- Atualiza os tipos de campeonato (mata_mata, pontos_corridos, misto)
-- e permite registrar jogos em campeonatos Mata-mata ou Misto com apenas um clube cadastrado
-- (armazenando o nome do adversário não cadastrado em casa_nome/fora_nome).
-- Execute este arquivo no SQL Editor do Supabase.

begin;

-- 1. Atualiza o check constraint de formato em campeonatos
do $$
declare
  con record;
begin
  for con in
    select conname
    from pg_constraint
    where conrelid = 'public.campeonatos'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%formato%'
  loop
    execute format('alter table public.campeonatos drop constraint if exists %I', con.conname);
  end loop;
end
$$;

update public.campeonatos
set formato = 'misto'
where formato = 'fases';

update public.campeonatos
set formato = 'pontos_corridos'
where formato is null;

alter table public.campeonatos
  add column if not exists formato text,
  add constraint campeonatos_formato_check
    check (formato is null or formato in ('mata_mata', 'pontos_corridos', 'misto'));

-- 2. Permite que um dos clubes da partida não esteja cadastrado em public.clubes
alter table public.jogos
  alter column casa_id drop not null,
  alter column fora_id drop not null,
  add column if not exists casa_nome text,
  add column if not exists fora_nome text;

alter table public.jogos
  drop constraint if exists jogos_ao_menos_um_clube_cadastrado,
  add constraint jogos_ao_menos_um_clube_cadastrado
    check (casa_id is not null or fora_id is not null);

alter table public.jogos
  drop constraint if exists jogos_casa_id_ou_nome,
  add constraint jogos_casa_id_ou_nome
    check (casa_id is not null or nullif(btrim(casa_nome), '') is not null);

alter table public.jogos
  drop constraint if exists jogos_fora_id_ou_nome,
  add constraint jogos_fora_id_ou_nome
    check (fora_id is not null or nullif(btrim(fora_nome), '') is not null);

-- 3. Atualiza o trigger de unicidade de clube por rodada para lidar com casa_id/fora_id nulos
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
       and new.casa_id is not distinct from old.casa_id
       and new.fora_id is not distinct from old.fora_id then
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
      and (
        (new.casa_id is not null and (j.casa_id = new.casa_id or j.fora_id = new.casa_id))
        or (new.fora_id is not null and (j.casa_id = new.fora_id or j.fora_id = new.fora_id))
      )
  ) then
    raise exception using errcode = '23514', message = 'Um dos clubes já possui jogo cadastrado nesta rodada do campeonato.';
  end if;
  return new;
end
$function$;

commit;
