-- Adiciona data estimada aos jogos adiados (tanto em jogos_futuros quanto em jogos)
alter table public.jogos_futuros add column if not exists data_estimada date;
alter table public.jogos add column if not exists data_estimada date;

notify pgrst, 'reload schema';
