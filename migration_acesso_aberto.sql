-- Libera acesso total (leitura e escrita) em todas as tabelas do projeto
-- para uso pessoal aberto sem restrição por user_id/domínio.
-- Execute este script uma vez no SQL Editor do Supabase.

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
      -- Remove políticas antigas restritas por auth.uid() = user_id
      for pol in
        select policyname
        from pg_policies
        where schemaname = 'public'
          and tablename = tbl
      loop
        execute format('drop policy if exists %I on public.%I', pol.policyname, tbl);
      end loop;

      -- Mantém RLS ativo com política aberta para anon e authenticated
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
