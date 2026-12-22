-- Permite salvar jogos sem público informado (publico = null).
-- Execute este arquivo no SQL Editor do Supabase.

begin;

alter table public.jogos
  alter column publico drop not null;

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

commit;
