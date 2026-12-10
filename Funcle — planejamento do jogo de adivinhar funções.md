# Funcle — planejamento do jogo de adivinhar funções

Dec 8, 2026 · @Atru

## Visão geral

Funcle é um jogo web, em português e inglês: aparece o gráfico de uma função escondida e o jogador digita a expressão. Cada palpite é desenhado por cima do alvo, e o jogador ajusta até as curvas coincidirem.

**Loop de uma rodada**

1. O gráfico alvo aparece numa janela fixa.
2. O jogador digita `f(x)` e vê o palpite desenhado ao vivo.
3. Ao testar, o servidor confere a resposta.
4. Acerto gera pontos. Erro mostra a proximidade e o jogador ajusta.

**Público:** estudantes de ensino médio e vestibular, universitários de Cálculo e curiosos por matemática.

**Objetivos do projeto**

- Partidas curtas, de 3 a 5 minutos, que dão vontade de jogar de novo.
- Um projeto full-stack completo para portfólio: front, banco, login, lógica no servidor e deploy.
- Um desafio diário com ranking, que traz o jogador de volta todo dia.

**Fora da v1:** app nativo, multiplayer em tempo real e monetização.

## Regras e modos de jogo

Toda rodada usa a mesma janela, x e y de −6 a 6. A pontuação cai a cada tentativa e a cada dica usada.

**Pontuação por rodada**

```latex
\text{pontos} = \max\big(20,\; 100 - 20\,(\text{tentativas} - 1) - \text{custo das dicas}\big)
```

**Modos**

| Modo | Como funciona | Ranking |
| --- | --- | --- |
| Clássico | 5 rodadas; a dificuldade sobe a cada rodada | Melhor pontuação da semana |
| Diário | 1 função igual para todos, até 6 tentativas | Menos tentativas; desempate pelo tempo |
| Infinito | Rodadas sem fim, 3 vidas; pular ou errar 6 vezes custa uma vida | Maior sequência de acertos |
| Transformações | Mostra a função base; o jogador acha a, b, c e d | Sem ranking (modo de estudo) |

**Dicas** (descontam pontos)

| Dica | Custo |
| --- | --- |
| Mostrar o valor de f(0) | 10 |
| Marcar as raízes no gráfico | 15 |
| Revelar a família (reta, parábola, seno…) | 25 |

**Feedback depois de cada tentativa**

- O palpite fica desenhado por cima do alvo.
- Um medidor de proximidade mostra a porcentagem dos pontos em que as curvas quase batem.
- No diário, o resultado vira uma grade de quadradinhos para compartilhar, como no Wordle: um por tentativa, colorido pela proximidade.

## Gerador de funções e níveis

As funções saem de um gerador, não de uma lista fixa. Ele aplica transformações a uma função base, com parâmetros pequenos, e descarta gráficos ruins de jogar.

```latex
f(x) = a \cdot g\big(b\,(x - c)\big) + d
```

`g` é a função base; `a` e `b` esticam ou invertem; `c` e `d` deslocam. Parâmetros inteiros ou meios (0,5) deixam a resposta sempre digitável.

| Nível | Função base g | Parâmetros | Exemplo |
| --- | --- | --- | --- |
| 1 | x (reta) | a de −3 a 3, sem 0; d de −4 a 4 | 2x − 1 |
| 2 | x² | a em ±0,5, ±1, ±2; c e d de −3 a 3 | −(x − 2)² + 3 |
| 3 | abs(x), sqrt(x), x³ | a, c e d pequenos | abs(x + 1) − 2 |
| 4 | 2^x, e^x, ln(x), 1/x | a, c e d pequenos | 2^(x − 1) − 3 |
| 5 | sen(x), cos(x) | a de 1 a 3; b em 0,5, 1, 2; d de −2 a 2 | 2sen(x) + 1 |
| 6 | Soma de duas bases | Dois termos simples | x²/4 + sen(x) |

**Filtro de jogabilidade** (se falhar, sorteia de novo)

- Pelo menos 30% dos pontos amostrados caem dentro da janela visível.
- O gráfico varia o bastante em y; nada que pareça uma reta horizontal sem ser.
- Nenhum parâmetro anula a função (a = 0, b = 0).
- Não repete a função das últimas 20 rodadas do jogador.

**Sorteio reproduzível:** o gerador usa um PRNG com semente (por exemplo, mulberry32). No modo diário, a semente é a data (`2026-12-08`), então todos recebem a mesma função. A dificuldade do diário sobe ao longo da semana: segunda no nível 2, domingo no nível 5.

## Validação da resposta

O palpite está certo quando dá os mesmos valores do alvo em 401 pontos da janela. Não se compara o texto, então qualquer forma equivalente vale.

**Pipeline**

1. Normalizar: vírgula vira ponto, `sen` vira `sin`, `tg` vira `tan`, `ln` vira `log` (no mathjs, `log` é o logaritmo natural), `raiz` e `√` viram `sqrt`. O mathjs já entende multiplicação implícita (`2x`, `3(x+1)`), então só se insere parêntese quando falta, como em `sen x` → `sin(x)`.
2. Ler com `math.parse` (mathjs) e percorrer a árvore com uma lista branca: só `x`, números, `pi`, `e`, os operadores + − \* / ^ e as funções permitidas. Qualquer outro nó é recusado.
3. Compilar a árvore numa função JS própria, com `Math.*` (não com `math.compile`), e avaliar em 401 pontos, com x = (i − 200) × 3 / 100 para i de 0 a 400. A conta parte de inteiros, então x = 0 sai exato. Com `Math.*`, raiz e log de negativo já dão `NaN` em vez de número complexo.
4. Tratar como indefinido todo resultado complexo (`sqrt(-1)`, `(-8)^(1/3)`), `NaN`, infinito ou com valor absoluto acima de 1.000.000 (corte das assíntotas).
5. Comparar cada ponto em que o alvo é definido: |palpite − alvo| ≤ 0,000001 + 0,0001 × |alvo|.
6. Exigir o mesmo domínio: onde o alvo é indefinido, o palpite também tem que ser.
7. Calcular a proximidade: a porcentagem de pontos com diferença abaixo de 0,1. Ela alimenta o medidor.

**Casos difíceis**

| Caso | Exemplo | Tratamento |
| --- | --- | --- |
| Formas equivalentes | (x+1)^2 e x^2+2x+1 | Aceitas pela amostragem |
| Domínio diferente | alvo sqrt(x), palpite sqrt(abs(x)) | Recusado: o palpite existe onde o alvo não existe |
| Resultado complexo | sqrt(x) com x < 0, (−8)^(1/3) | O mathjs devolve número complexo; o validador trata como indefinido |
| Assíntota | 1/x e ln(x) em x = 0 | x = 0 é amostrado exato; valores infinitos ou acima de 1.000.000 contam como indefinidos |
| Nomes em português | sen, tg, ln, raiz, √ | Convertidos na normalização para sin, tan, log e sqrt |
| Periódicas | sen(x) e sen(x + 2pi) | Aceitas: são a mesma função |
| Coincide só na janela | Curva que só difere fora de \[−6, 6\] | Aceita: o jogo julga o que se vê |
| Erro de digitação | sen x, 2(x | Mensagem de sintaxe, sem gastar tentativa |

## Arquitetura e stack

O navegador desenha e faz o preview; as edge functions sorteiam, conferem e pontuam; o Postgres guarda tudo atrás de RLS.

&#91;embedded content: arquitetura · navegador, edge functions e banco\]

O gerador e o validador são o mesmo código TypeScript: o navegador usa no preview e as edge functions usam como juiz.

| Camada | Escolha | Por quê |
| --- | --- | --- |
| Front | React + Vite + TypeScript | Tipos pegam erros no gerador e no validador |
| Gráfico | Canvas 2D próprio | Controle total do desenho e do destaque do trecho que coincide |
| Parser | mathjs | `parse` com lista branca; roda no navegador e no Deno |
| Estado | Zustand | Simples para rodada, tentativas e dicas |
| Idiomas | react-i18next | Português e inglês, com os textos fora dos componentes |
| Lógica secreta | Supabase Edge Functions (Deno) | Gera, valida e pontua longe do cliente |
| Banco e login | Supabase Postgres + Auth (anônimo e Google) | RLS, views de ranking; joga sem cadastro e vincula ao Google depois |
| Agendamento | pg\_cron no Supabase | Cria o desafio do dia à meia-noite de Brasília (`0 3 * * *`, em UTC) |
| Deploy | Vercel (front) e Supabase (back) | Deploy a cada push |
| Testes | Vitest | Gerador e validador são funções puras, fáceis de testar |

**Estrutura de pastas**

```
funcle/
├─ src/               telas, canvas, estado
├─ shared/            gerador, validador, PRNG
├─ supabase/
│  ├─ functions/
│  │  ├─ _shared/      cópia de shared/
│  │  ├─ start-round/
│  │  └─ submit-guess/
│  └─ migrations/     tabelas, RLS, views
└─ tests/             Vitest
```

## Modelo de dados no Supabase

As expressões ficam em tabelas que o cliente não consegue ler. Só as edge functions, com a service role, escrevem rodadas e tentativas.

| Tabela | Campos principais | Quem lê | Quem escreve |
| --- | --- | --- | --- |
| `profiles` | id (= auth.users.id), username único (nulo para anônimos), created\_at | Todos | O próprio usuário |
| `rounds` | id, user\_id, mode, level, daily\_date, solved, attempts, hints\_used, points, started\_at, finished\_at | O dono da rodada | Só edge function |
| `round_secrets` | round\_id, expression | Ninguém pelo cliente | Só edge function |
| `attempts` | id, round\_id, guess, correct, proximity, created\_at | O dono da rodada | Só edge function |
| `daily_challenges` | date, level, expression | Ninguém pelo cliente | Edge function agendada |
| `leaderboard_daily` (view) | date, username, attempts, tempo | Todos | Calculada a partir de `rounds` |
| `leaderboard_weekly` (view) | semana, username, pontos | Todos | Calculada a partir de `rounds` |

**Regras de RLS**

- RLS ligado em todas as tabelas.
- `round_secrets` e `daily_challenges` ficam sem nenhuma policy. Assim, o cliente não lê nada; a service role ignora RLS.
- `rounds` e `attempts` têm só policy de `select` com `user_id = auth.uid()`, sem `insert` nem `update` pelo cliente.
- Índice único parcial em `rounds (user_id, daily_date)` quando `mode = 'daily'`: uma rodada diária por conta.

**Login anônimo**

- Na primeira visita, o app chama `signInAnonymously()`. O jogador já tem um `auth.uid()`, e as mesmas regras de RLS valem para todo mundo.
- Ao entrar com Google, a conta anônima é vinculada com `linkIdentity()`: o `user_id` não muda, então rodadas e estatísticas continuam lá.
- As views de ranking filtram `is_anonymous = false` (do JWT ou de `auth.users`) e exigem username.
- Contas anônimas sem atividade há 30 dias são apagadas por um job do pg\_cron.
- Ligar o CAPTCHA do Supabase no login anônimo, para ninguém criar contas em massa.

## Ranking e anti-trapaça

O cliente nunca vê a expressão e nunca calcula os próprios pontos. Tudo que entra no ranking passa pelo servidor.

**O que fica no servidor**

- A expressão da rodada. O cliente recebe só a lista de pontos (x, y) para desenhar o alvo.
- A conferência de cada palpite e o cálculo dos pontos, a partir das tentativas e dicas registradas.
- O relógio: o tempo é medido entre `started_at` e o acerto, ambos gravados pelo banco.

**Limites**

- No máximo 1 tentativa por segundo e 30 por rodada, contadas em `attempts`.
- Uma rodada diária por conta (índice único).
- Qualquer um joga com conta anônima, mas só quem vincula o Google e escolhe um username aparece no ranking.
- O desafio diário vira à meia-noite de Brasília: o pg\_cron roda às 03:00 UTC (o Brasil não tem mais horário de verão).

**Rankings**

| Ranking | Critério | Desempate |
| --- | --- | --- |
| Diário | Menos tentativas | Menor tempo |
| Semanal (clássico) | Maior pontuação numa partida | Partida feita primeiro |
| Infinito | Maior sequência de acertos | Menos dicas usadas |

**Limite aceito:** com os pontos do gráfico, alguém pode descobrir a função ajustando curvas no Desmos. Isso é o próprio jogo jogado em outra tela, e o desempate pelo tempo já pune quem faz isso.

## Telas e UX

São seis telas, pensadas primeiro para o celular. A tela de jogo é a mais importante: o gráfico ocupa a largura toda.

| Tela | O que tem |
| --- | --- |
| Início | Botões dos modos, desafio do dia com contagem regressiva, login com Google, seletor de idioma |
| Jogo | Gráfico, campo `f(x)` com preview ao vivo, teclado na tela, Testar, Dica e Pular, medidor de proximidade, histórico de tentativas |
| Resultado | Pontos, a função revelada, botão de compartilhar |
| Ranking | Abas Diário, Semanal e Infinito, com a posição do jogador destacada |
| Perfil | Username e estatísticas: acertos por família, sequência, média de tentativas |
| Como jogar | Três passos e a sintaxe aceita |

**Detalhes que fazem diferença**

- **Preview ao vivo:** o palpite é desenhado enquanto o jogador digita, com 200 ms de atraso. Só o botão Testar gasta tentativa.
- **Como o sistema leu:** abaixo do campo, a expressão aparece formatada com KaTeX. Isso mostra erros de parênteses antes de testar.
- **Teclado na tela:** fica abaixo do campo `f(x)`, no celular e no computador.
  - Teclas: dígitos, vírgula, x, + − × ÷, ^, ( ), π, e, √, abs, sen, cos, tg, ln, apagar e limpar.
  - Funções entram já com o parêntese aberto (`sen(`), e o cursor fica dentro.
  - No celular, o teclado do sistema não abre (`inputmode="none"`); no computador, o teclado físico continua funcionando junto.
  - As teclas inserem o texto que a normalização entende, então o validador não muda.
- **Cores com redundância:** alvo azul e grosso, palpite laranja e tracejado. Quem não distingue cores ainda diferencia as curvas.
- **Trecho que coincide:** onde as curvas batem, a linha do palpite fica verde. É a pista mais útil do jogo.

## Roadmap

São seis fases, de 7 a 11 semanas no total, começando já em dezembro de 2026. Cada fase só começa quando o gate da anterior está cumprido.

&#91;embedded content: roadmap · 6 fases, cada uma com um gate\]

A fase 3 é o ponto de decisão: se 5 pessoas jogam sem precisar de explicação, vale investir em diário e ranking. O protótipo do chat já adianta parte da fase 1.

### Fase 0 · Fundação

- [x] Criar o repositório e o projeto Vite + React + TypeScript
- [x] Configurar ESLint, Prettier, Vitest e i18n (português e inglês)
- [x] Criar o projeto no Supabase e instalar a CLI
- [x] Ligar o repositório à Vercel e publicar a página vazia (funcle-three.vercel.app)

### Fase 1 · Núcleo local

- [x] Validador: normalização, parse com lista branca, amostragem, domínio e proximidade
- [x] Testes com todos os casos difíceis da seção de validação
- [x] PRNG com semente e gerador dos níveis 1 a 3, com filtro de jogabilidade
- [x] Canvas: grade, eixos, alvo, palpite e trecho que coincide
- [x] Tela de jogo com preview ao vivo, teclado na tela e 5 rodadas locais

### Fase 2 · Servidor

- [x] Migrations: tabelas, RLS e índice único do diário
- [x] Edge function `start-round`: sorteia, grava o segredo e devolve só os pontos
- [x] Edge function `submit-guess`: valida, grava a tentativa e calcula os pontos
- [x] Login anônimo na primeira visita, vínculo com Google e perfil com username
- [x] Conferir na aba Network que a expressão nunca chega ao navegador

### Fase 3 · Jogo completo

- [x] Níveis 4 a 6
- [x] Dicas com custo, medidor de proximidade e histórico de tentativas
- [x] Modos clássico e infinito
- [x] Telas de início, resultado e como jogar
- [x] KaTeX abaixo do campo e ajustes do teclado no celular
- [ ] Teste com 5 pessoas, anotando onde elas travam

### Fase 4 · Diário e ranking

- [x] `daily_challenges` criado pelo pg\_cron à meia-noite de Brasília
- [x] Ranking diário e semanal, mais o ranking do infinito (funções no banco em vez de views)
- [x] Tela de ranking
- [x] Grade de quadradinhos para compartilhar

### Fase 5 · Lançamento

- [x] Modo transformações
- [x] Tela de perfil com estatísticas
- [x] Vercel Analytics (falta ligar no painel da Vercel)
- [ ] README em inglês com um GIF do jogo (texto pronto; falta o GIF)
- [ ] Post de lançamento

## Riscos, decisões e próximos passos

O maior risco é o escopo crescer e o jogo não ficar pronto. Por isso, cada fase só avança com o gate cumprido.

| Risco | Efeito | Como reduzir |
| --- | --- | --- |
| Escopo cresce | Projeto não termina | Modos extras só depois da fase 4 |
| Difícil demais no começo | Jogador desiste na 1ª rodada | Começar nos níveis 1 e 2 |
| Digitar matemática no celular | Frustração | Teclado na tela e preview com KaTeX |
| Validador erra | Acerto recusado ou erro aceito | Testes no Vitest com todos os casos difíceis |
| Tempo dividido com o plano de estudos das férias e a AtruDev | Fases atrasam | Funcle é o projeto prático do plano de estudos; cada fase tem gate |

**Decisões**

| Tema | Decisão |
| --- | --- |
| Nome | Funcle; domínio livre |
| Calendário | Começa agora, como projeto prático do plano de estudos das férias |
| Gráfico | Canvas 2D próprio |
| Login | Anônimo na primeira visita; Google na v1 para entrar no ranking |
| Dicas | Todas pagas, inclusive a primeira |
| Teclado | Na tela, em todos os dispositivos |
| Idioma | Português e inglês desde o início |

**Pendente**

- [ ] Registrar o domínio do Funcle antes de divulgar o nome.

**Próximos passos**

1. Registrar o domínio.
2. Fase 0: criar o repositório, o projeto no Supabase e o deploy vazio.
3. Fase 1: começar pelo validador, com os testes dos casos difíceis, antes de qualquer tela.
