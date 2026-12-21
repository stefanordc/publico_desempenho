-- Preserva o número da camisa usado pelo jogador em cada partida (snapshot histórico).
-- Ao alterar a camisa de um jogador ao longo da temporada, os jogos anteriores mantêm o número usado em cada jogo.

begin;

alter table public.jogo_jogadores
  add column if not exists numero_camisa integer
  check (numero_camisa is null or (numero_camisa >= 1 and numero_camisa <= 999));

update public.jogo_jogadores jj
set numero_camisa = j.numero_camisa
from public.jogadores j
where jj.jogador_id = j.id
  and jj.numero_camisa is null
  and j.numero_camisa is not null;

commit;
