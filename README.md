# Público & Desempenho

Aplicação web estática (HTML, CSS, JavaScript) conectada ao projeto Supabase `publico_desempenho`. O banco já foi estruturado e não usa dados de demonstração.

## Executar localmente

1. Extraia o ZIP.
2. Abra o terminal na pasta que contém `index.html`.
3. Execute `python3 server.py` (ou `python server.py` no Windows) para suportar recarregamento (F5) em todas as URLs de página/aba (ex.: `/cadastros/jogadores`).
4. Abra http://localhost:8081 no navegador.
5. No painel do Supabase, habilite Anonymous Sign-Ins em Authentication (uma única vez). O aplicativo inicia uma sessão automática, sem e-mail ou senha.

É necessária conexão com a internet para carregar o SDK e acessar o Supabase. Não há instalação de dependências locais. Para hospedagem estática, publique os três arquivos `index.html`, `style.css` e `app.js`.

## Regras

- Taxa de ocupação: ao mudar a capacidade de um estádio, o app pergunta se deve atualizar os jogos já cadastrados (também há o botão Atualizar jogos em Cadastros > Estádios). Na lista de jogos, o botão ✎ define uma taxa manual ou volta ao cálculo automático. Requer `migration_ocupacao_dinamica.sql`.

- Jogos Realizados, Jogos Futuros, Jogos Adiados e Formatos/Fases de Campeonatos: requer `migration_jogos_futuros_fases.sql` executado no SQL Editor do Supabase. Em Jogos Realizados, a última rodada com escalação informada é filtrada automaticamente com botões de rodada anterior/próxima. Em Jogos Futuros, cole partidas no formato `Rodada    Casa    Fora`, vincule clubes não reconhecidos e evite confrontos duplicados na mesma temporada (permitido apenas em campeonatos marcados como Misto). Marcar `Adiado` move o jogo para Jogos Adiados até que a escalação seja informada.

- No cadastro de partidas, os botões Fixar ao lado de Data, Campeonato e Rodada mantêm os valores bloqueados para os próximos jogos. Clique em Fixado · soltar para liberar o campo. As preferências são guardadas no navegador por sessão de usuário e não interferem na edição de partidas existentes.

- A sessão anônima é mantida pelo navegador e cada sessão de usuário acessa apenas os próprios registros (RLS). Use o mesmo navegador, perfil e endereço localhost:8081; limpar os dados do site ou trocar de navegador pode impedir o acesso aos registros anteriores. A chave pública está no frontend; nenhuma chave administrativa é usada.
- Imagens são coladas pelo clipboard e redimensionadas para até 720 px; ficam no banco como data URL. Não há upload de arquivos.
- A capacidade é armazenada por partida, preservando o histórico; o banco calcula o vencedor e a ocupação.
- Público por clube considera apenas mandantes. Evolução por mês; por campeonato, evolução por rodada. Sem filtro de campeonato, rodadas com mesmo rótulo são agrupadas entre campeonatos. Use o filtro de ano para separar períodos.
- Média de ocupação é a média aritmética das taxas individuais. Aproveitamento = pontos / (3 × jogos) × 100. Vitória = 3, empate = 1, derrota = 0. Não são aplicadas punições ou regras especiais de campeonatos.
- Os dados permanecem armazenados no Supabase. Atualizações dos arquivos não alteram os registros.

## Validação

Sintaxe JavaScript verificada via Node. Banco criado e consultado via Supabase MCP; teste de ponta a ponta no navegador com sessão anônima ainda não realizado.

- A lista de jogos exibe 50 partidas por página, respeita os filtros e mantém o formulário ao navegar entre páginas. As análises continuam usando todos os jogos.

- Listas pesquisáveis: primeira opção correspondente destacada; Enter ou Tab confirma a opção após digitação. Campeonatos e clubes aparecem sem o país no rótulo. No registro de partidas, os clubes são filtrados pelo país do campeonato e não podem se repetir como mandante e visitante.

- Todos os valores de público, incluindo médias e tooltips dos gráficos, são exibidos arredondados a inteiros. O cálculo interno permanece preciso; taxas de ocupação mantêm duas casas decimais.

- O campo Público no registro e na edição de partidas formata milhares automaticamente (ex.: 12.123). O banco recebe somente o número inteiro e a ocupação utiliza esse valor.

- Ao pressionar Tab no campo Fora, a seleção da lista é confirmada primeiro. Se o estádio já estiver selecionado e tiver capacidade válida, o foco segue diretamente para Público. Sem estádio selecionado, Tab segue para Estádio. Shift+Tab mantém a navegação reversa.

- Após salvar uma partida com sucesso, o foco retorna ao campo Casa do novo formulário, mantendo os campos fixados. Em caso de erro, não há redirecionamento do foco.

### Clubes por rodada
O cadastro de jogos omite mandantes e visitantes já utilizados na mesma rodada, campeonato e ano civil. Durante a edição, a partida editada é ignorada. O Supabase também valida essa regra ao gravar.

### Versão 11
A seleção por Tab confirma a opção e move o foco no mesmo evento. O estádio é preenchido se houver um único cadastro ou, se houver vários, é sugerido o estádio do último jogo do mandante disponível. A seleção manual continua possível. O identificador de versão aparece abaixo do seletor de tema.

### Versão 12
Ao confirmar Casa ou Fora com clique, Enter ou Tab, o foco avança automaticamente para Gols casa ou Público, respectivamente. Se o estádio ainda não estiver selecionado, o foco segue para Estádio. A digitação e as setas não confirmam a seleção; Shift+Tab continua voltando.

### Versão 13
Na tela de Jogos, o botão + Cadastrar ao lado de Estádio abre um diálogo com nome, país, clube, capacidade e foto por Ctrl+V. Clube mandante e país são sugeridos. O estádio é salvo no Supabase, selecionado na partida sem recriar o formulário e o foco segue para Público. Cancelar mantém o formulário original.

### Versão 14
Ao selecionar Casa, se restar exatamente um visitante elegível na rodada, ele será preenchido automaticamente. Tab em Gols fora pula os campos já selecionados e segue para Público ou Estádio quando necessário. Os seletores de estádio exibem apenas o nome.

### Versão 58
Ao usar **Vincular existente**, **Cadastrar** ou **Mover** em um jogador não identificado, o vínculo fica salvo no Supabase (pelo ID do perfil no Transfermarkt; sem URL, por clube + camisa + nome) e é aplicado nas próximas colagens. Requer `migration_vinculos_jogadores.sql`.

### Versão 59
Vínculo automático quando há um único candidato no clube: mesma camisa e nomes compatíveis (ex.: "Aitor Paredes" e "Paredes") ou nome completo idêntico ao do perfil. O vínculo é salvo sem perguntar. Para corrigir, troque o jogador no campo da escalação e salve o jogo: o vínculo passa a apontar para o jogador escolhido.

### Versão 75
Em Jogos Realizados, a primeira coluna tem um checkbox por linha; o do cabeçalho seleciona apenas os jogos exibidos na página atual (até 50), que podem ser excluídos em massa. O checkbox ao lado de Ações, que marcava todos os jogos filtrados como adiados, foi removido. A página Danger (`/danger`) exclui todos os jogos (realizados, adiados e futuros) de um campeonato em uma temporada, após digitar EXCLUIR.

### Versão 90
No cadastro de campeonatos, foram adicionadas duas perguntas obrigatórias:
1. **Formato da temporada**: Europeu (`2026/2027`) ou Latino (`2026`).
2. **Busca de escalações**: todos os times ou somente clubes que possuírem elenco cadastrado. Quando marcado para buscar somente dos clubes com elenco cadastrado, clubes sem elenco não têm escalação buscada/exigida, clubes sem cadastro são salvos apenas com o nome encontrado, e para mandantes sem cadastro o estádio também é preenchido com o nome recebido sem buscar cadastro.

Requer `migration_campeonato_temporada_escalacoes.sql` executado no SQL Editor do Supabase.
