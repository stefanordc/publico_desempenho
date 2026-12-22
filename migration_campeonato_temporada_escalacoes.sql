-- Formato da temporada (europeu/latino), escopo de escalações nos campeonatos
-- e suporte a clubes e estádios preenchidos apenas pelo nome em jogos e jogos futuros.
-- Execute este arquivo no SQL Editor do Supabase.

begin;

-- 1. Novas perguntas no cadastro de campeonatos
alter table public.campeonatos
  add column if not exists formato_temporada text
    check (formato_temporada is null or formato_temporada in ('europeu', 'latino')),
  add column if not exists escalacao_modo text not null default 'todos'
    check (escalacao_modo in ('todos', 'com_elenco'));

-- Preenche formato_temporada nos campeonatos já existentes com base no país
update public.campeonatos
set formato_temporada = case
  when lower(btrim(coalesce(pais, ''))) in (
    'brasil', 'brazil', 'argentina', 'estados unidos', 'japão', 'japao',
    'uruguai', 'chile', 'colômbia', 'colombia', 'paraguai', 'noruega',
    'suécia', 'suecia', 'china'
  ) then 'latino'
  else 'europeu'
end
where formato_temporada is null;

-- 2. Suporte a estádio preenchido apenas pelo nome (sem buscar cadastro) e clubes sem cadastro em jogos
alter table public.jogos
  add column if not exists casa_nome text,
  add column if not exists fora_nome text,
  add column if not exists estadio_nome text;

alter table public.jogos
  alter column casa_id drop not null,
  alter column fora_id drop not null,
  alter column estadio_id drop not null,
  alter column capacidade drop not null,
  alter column publico drop not null;

-- Permite jogos onde ambos os clubes possam não estar cadastrados no modo com_elenco
alter table public.jogos
  drop constraint if exists jogos_ao_menos_um_clube_cadastrado;

alter table public.jogos
  drop constraint if exists jogos_casa_id_ou_nome,
  add constraint jogos_casa_id_ou_nome
    check (casa_id is not null or nullif(btrim(coalesce(casa_nome, '')), '') is not null),
  drop constraint if exists jogos_fora_id_ou_nome,
  add constraint jogos_fora_id_ou_nome
    check (fora_id is not null or nullif(btrim(coalesce(fora_nome, '')), '') is not null);

-- Permite ocupação nula quando o estádio não tem capacidade cadastrada
do $$
begin
  alter table public.jogos alter column ocupacao drop not null;
exception
  when undefined_column then null;
  when others then null;
end
$$;

do $$
begin
  alter table public.jogos
    alter column ocupacao set expression as (
      coalesce(
        ocupacao_manual,
        case
          when publico is not null and capacidade is not null and capacidade > 0
            then round(publico::numeric * 100 / capacidade::numeric, 2)
          else null
        end
      )
    );
exception
  when undefined_column then null;
  when feature_not_supported then null;
  when others then null;
end
$$;

-- Atualiza trigger de snapshot de capacidade para aceitar estádio sem cadastro (estadio_id nulo)
create or replace function public.jogos_capacidade_snapshot()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  atual integer;
begin
  if new.estadio_id is null then
    new.capacidade := null;
    return new;
  end if;
  select capacidade into atual from public.estadios where id = new.estadio_id;
  if tg_op = 'INSERT' then
    new.capacidade := atual;
  elsif new.estadio_id is distinct from old.estadio_id then
    new.capacidade := atual;
  elsif new.capacidade is distinct from atual then
    new.capacidade := old.capacidade;
  end if;
  return new;
end
$function$;

-- 3. Suporte a clubes preenchidos apenas pelo nome em jogos futuros
alter table public.jogos_futuros
  add column if not exists casa_nome text,
  add column if not exists fora_nome text;

alter table public.jogos_futuros
  alter column casa_id drop not null,
  alter column fora_id drop not null;

alter table public.jogos_futuros
  drop constraint if exists jogos_futuros_casa_id_ou_nome,
  add constraint jogos_futuros_casa_id_ou_nome
    check (casa_id is not null or nullif(btrim(coalesce(casa_nome, '')), '') is not null),
  drop constraint if exists jogos_futuros_fora_id_ou_nome,
  add constraint jogos_futuros_fora_id_ou_nome
    check (fora_id is not null or nullif(btrim(coalesce(fora_nome, '')), '') is not null);

create or replace function public.jogos_futuros_sem_duplicidade()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  camp_formato text;
  rodada_norm text := lower(btrim(new.rodada));
  temp_norm text := lower(btrim(new.temporada));
  new_casa_key text := coalesce(new.casa_id::text, 'nome:' || lower(btrim(coalesce(new.casa_nome, ''))));
  new_fora_key text := coalesce(new.fora_id::text, 'nome:' || lower(btrim(coalesce(new.fora_nome, ''))));
begin
  if new_casa_key = new_fora_key then
    raise exception using errcode = '23514', message = 'Mandante e visitante precisam ser diferentes.';
  end if;

  select formato into camp_formato
  from public.campeonatos
  where id = new.campeonato_id;

  if exists (
    select 1
    from public.jogos_futuros jf
    where jf.campeonato_id = new.campeonato_id
      and lower(btrim(jf.temporada)) = temp_norm
      and lower(btrim(jf.rodada)) = rodada_norm
      and coalesce(jf.casa_id::text, 'nome:' || lower(btrim(coalesce(jf.casa_nome, '')))) = new_casa_key
      and coalesce(jf.fora_id::text, 'nome:' || lower(btrim(coalesce(jf.fora_nome, '')))) = new_fora_key
      and jf.id is distinct from new.id
  ) then
    raise exception using errcode = '23505', message = 'Este confronto já está cadastrado nesta rodada e temporada.';
  end if;

  if coalesce(camp_formato, '') <> 'misto' then
    if exists (
      select 1
      from public.jogos_futuros jf
      where jf.campeonato_id = new.campeonato_id
        and lower(btrim(jf.temporada)) = temp_norm
        and coalesce(jf.casa_id::text, 'nome:' || lower(btrim(coalesce(jf.casa_nome, '')))) = new_casa_key
        and coalesce(jf.fora_id::text, 'nome:' || lower(btrim(coalesce(jf.fora_nome, '')))) = new_fora_key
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

commit;
