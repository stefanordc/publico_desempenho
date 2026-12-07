-- Taxa de ocupação: edição manual por jogo e recálculo quando a capacidade do estádio muda.

alter table public.jogos
  add column if not exists ocupacao_manual numeric(7,2)
  check (ocupacao_manual is null or ocupacao_manual >= 0);

-- Se houver valor manual, ele vale. Senão, a taxa é calculada.
alter table public.jogos
  alter column ocupacao set expression as (
    coalesce(ocupacao_manual, round(publico::numeric * 100 / capacidade::numeric, 2))
  );

-- A capacidade do jogo continua guardada como foto do momento do cadastro,
-- mas agora pode ser atualizada para a capacidade atual do estádio.
create or replace function public.jogos_capacidade_snapshot()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  atual integer;
begin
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
