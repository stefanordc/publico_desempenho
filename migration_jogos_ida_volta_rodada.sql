-- Permite jogos de ida e volta na mesma rodada/fase em campeonatos mata-mata e mistos,
-- mantendo a trava de 1 jogo por clube por rodada nos campeonatos de pontos corridos.
-- Execute este arquivo no SQL Editor do Supabase.

begin;

create or replace function public.jogos_clube_rodada_unica()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  ano integer := extract(year from new.data);
  rodada_normal text := lower(btrim(new.rodada));
  camp_formato text;
  new_casa_key text := coalesce(new.casa_id::text, 'nome:' || lower(btrim(coalesce(new.casa_nome, ''))));
  new_fora_key text := coalesce(new.fora_id::text, 'nome:' || lower(btrim(coalesce(new.fora_nome, ''))));
begin
  if tg_op = 'UPDATE' then
    if new.campeonato_id = old.campeonato_id
       and extract(year from new.data) = extract(year from old.data)
       and lower(btrim(new.rodada)) = lower(btrim(old.rodada))
       and new.casa_id is not distinct from old.casa_id
       and new.fora_id is not distinct from old.fora_id
       and lower(btrim(coalesce(new.casa_nome, ''))) = lower(btrim(coalesce(old.casa_nome, '')))
       and lower(btrim(coalesce(new.fora_nome, ''))) = lower(btrim(coalesce(old.fora_nome, ''))) then
      return new;
    end if;
  end if;

  select formato into camp_formato
  from public.campeonatos
  where id = new.campeonato_id;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.campeonato_id::text || '|' || ano::text || '|' || rodada_normal, 0)
  );

  -- Em mata-mata e misto, permite ida e volta na mesma rodada/fase,
  -- bloqueando apenas a duplicação exata do mesmo mandante x visitante na mesma rodada.
  if coalesce(camp_formato, 'pontos_corridos') in ('mata_mata', 'misto', 'fases') then
    if exists(
      select 1
      from public.jogos j
      where j.campeonato_id = new.campeonato_id
        and extract(year from j.data) = ano
        and lower(btrim(j.rodada)) = rodada_normal
        and j.id <> new.id
        and coalesce(j.casa_id::text, 'nome:' || lower(btrim(coalesce(j.casa_nome, '')))) = new_casa_key
        and coalesce(j.fora_id::text, 'nome:' || lower(btrim(coalesce(j.fora_nome, '')))) = new_fora_key
    ) then
      raise exception using errcode = '23514', message = 'Este confronto (mesmo mandante e visitante) já está cadastrado nesta rodada do campeonato.';
    end if;
    return new;
  end if;

  -- Em pontos corridos, cada clube pode ter apenas 1 jogo por rodada no ano.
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
