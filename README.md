# 🏎️ Asfalto Neon Multiplayer

Jogo de corrida arcade com **dois modos**: **🤖 Offline** contra 7 bots (sem internet, dificuldade Fácil/Normal/Difícil) e **🌐 Multiplayer** de verdade — você cria uma sala, manda o código pros amigos, e todo mundo corre junto de qualquer celular ou computador, com chat em grupo, chat individual (DM), garagem, troca de cor e moedas por posição.

## Versão 13.1 — correção urgente: largada instantânea, sem falhas e sem travas

Relato do Halano na 13.0: *"o jogo ficou bugado, a partida não começa"* — e o reforço: *"sem falhas e travas ao iniciar a partida, por favor"*. Causa raiz: o primeiro frame da corrida gerava **todas as texturas PBR e montava o mundo 3D de forma síncrona** (no Ultra, 13 conjuntos de até 2048px — memória e tempo demais pro iPhone) e **qualquer exceção nesse caminho matava o loop do jogo** (o próximo frame só era agendado no fim do frame atual), deixando HUD/contagem na tela e o carro parado pra sempre.

Correções:

- **Pré-aquecimento no menu:** texturas PBR (uma a uma, em tempo ocioso), montagem do mundo do circuito e compilação dos shaders (cena + pós-processamento) acontecem **antes do clique de correr** — ao abrir o jogo, trocar de circuito, trocar preset ou entrar numa sala. No caminho do botão não há nada pesado síncrono.
- **Largada que nunca espera gráfico:** se o mundo 3D ainda não estiver pronto (ou falhar), a corrida começa **na hora** no visual simples (fallback 2D) e o 3D entra sozinho quando ficar pronto, sem engasgo.
- **Loop que nunca morre:** cada frame roda protegido; um erro de renderização degrada o visual (aviso amigável na tela) em vez de congelar a partida. **Watchdog de largada:** contagem offline/solo que estoura o tempo larga a corrida de qualquer jeito; no multiplayer, o `race_start` garante o loop vivo.
- **Fallbacks em tudo:** PBR que falha vira textura simples; pós-processamento com detecção real de suporte (WebGL2/MSAA fora do celular, teto de resolução do alvo, erro de GL detectado e pós desligado); reflexo dinâmico (CubeCamera) e showroom protegidos; contexto WebGL perdido cai pro 2D e o restaurado re-prepara o 3D.
- **Memória sob controle no celular:** textura PBR com teto de 1024px em aparelho de toque (2048 só no desktop), normal/roughness menores e cache de texturas com teto apertado.
- Testado em harness headless com o fluxo completo (clique → contagem → largada → corrida) offline, solo e multiplayer, nos presets Básico/Alto/Ultra, com falhas simuladas de PBR, pós, render, CubeCamera e sem WebGL — **a partida começa em todos os cenários**, contagem visível no clique e largada nos 3s da contagem.

## Versão 13.0 — FASE 1: gráficos de verdade (PBR, carros detalhados, pós de cinema)

Plano aprovado pelo Halano: o Asfalto Neon vai virar aplicativo de sucesso, sem se limitar a "só um site". A **fase 1** é o salto gráfico dentro do teto da web — **sem nenhum asset de terceiros**: tudo continua gerado por código/arte original.

- **Texturas PBR em alta resolução:** asfalto, concreto/calçada, chão (grama/terra/areia), fachadas, telhados e rocha ganham conjuntos **cor + normal (relevo) + rugosidade** gerados proceduralmente em canvas — **2048px no Ultra, 1024px no Médio/Alto, 512px no Básico leve** — gerados uma vez e **cacheados** entre corridas e trocas de mapa, com anisotropia máxima do aparelho. O asfalto é montado em **trechos com variante, offset e escala próprios**, então a repetição da textura não fica óbvia ao longo dos 4,2 km; óleo/vidro ficam lisos no mapa de rugosidade, concreto/terra ásperos.
- **Carros muito mais detalhados:** carroceria com **perfil curvo por tipo** (hatch, sedã, cupê, super, hyper, EV, SUV, V8), para-lamas com arco, capô com vincos, teto pintado e colunas, vidros com moldura, faróis com carcaça, lente/projetor e DRL em LED, grade com filetes, para-choque curvo e splitter, difusor com aletas, espelhos com haste e face de vidro, linha de cintura, vãos de porta, antena barbatana e endplates do aerofólio. Rodas com **pneu torus com sulcos, lábio do aro, raios duplos (split-spoke)**, disco e pinça de freio. Cada um dos 13 mantém silhueta própria reconhecível.
- **Trânsito variado:** hatch, sedã, SUV, **picape com caçamba, caminhão baú e ônibus** com faixa de janelas, em **cores reais de rua** (branco, prata, preto, cinza, vinho, azul…) — nos dois sentidos, como antes.
- **Pós-processamento de cinema (shader próprio):** **bloom seletivo** por luminância (sol, faróis e letreiros florescem), **vinheta de lente**, **grão de filme sutil**, **aberração cromática mínima** nas bordas em alta velocidade, **FXAA** e **MSAA** do alvo de renderização (WebGL2) nos presets Alto/Ultra, e **profundidade de campo leve** no showroom/pódio. No **Básico o pós desliga** e o jogo renderiza direto; se o fps cair, o pós cede antes da resolução (rede de segurança).
- **Luz e cenário mais densos:** sombras suaves por preset, oclusão de contato, reflexos dinâmicos e clearcoat refinados, **feixe volumétrico leve dos faróis** à noite e no túnel de Mônaco, **fios entre postes**, **pontos de ônibus** com abrigo de vidro, copas de árvore em **3 camadas**, arbustos e tufos de grama instanciados, segunda fileira de prédios com fachada de verdade, montanhas com **textura de rocha** e mar/lago com **normal animado e brilho do sol (glitter path)**. Densidade por preset e **pista limpa** mantida (auditoria de folgas).
- **Desempenho:** instancing no cenário, texturas por preset geradas uma vez e cacheadas, qualidade adaptativa como rede de segurança. Gameplay arcade, menus/HUD limpos, configurações, offline/multiplayer, XP/amigos e loja sem cobrança **inalterados**.
- **Limite honesto:** é o teto da web procedural no navegador do celular — um salto real de material, detalhe e acabamento de cinema, mas ainda não é fotorrealismo de console nem fotografia. As próximas fases do plano (lojas de aplicativos, monetização e retenção) dependem das contas do Halano.

## Versão 12.0 — visual fotorrealista/natural (grade de câmera)

Pedido: Halano não gostou do design gráfico quente/saturado da 11.0 e pediu **mais realista, tipo foto**. A **gameplay arcade da 11.0 continua igual** (derrubadas, manobras, boost, trânsito, score) — mudou o visual:

- **Grade de cor natural:** removida a saturação quente; cores fiéis, contraste suave, brancos neutros, céu azul natural com halo físico do sol e exposição/tone mapping ACES calibrados como câmera (sem estourar).
- **Luz realista:** sol direcional com sombras suaves e longas, luz hemisférica céu/chão, oclusão de contato sob os carros, reflexos dinâmicos (CubeCamera) e pintura clearcoat da 10.0 mantidos e refinados.
- **Materiais com textura:** asfalto granulado com remendos, manchas e faixas gastas; calçadas de concreto com juntas e sujeira; fachadas variadas com escorrimento, ar-condicionado e vitrines discretas; vegetação natural; mar/lago com ondulação animada e reflexo; montanhas com perspectiva aérea (névoa atmosférica).
- **Carros mais realistas:** grade, faróis com lente/projetor, placa, maçanetas, saias laterais, rodas com raios finos, disco e pinça de freio, vidros refletindo o céu, sem neon sob o carro.
- **Motion blur discreto:** só nas bordas em altíssima velocidade, sem linhas de velocidade exageradas; câmera estável estilo foto/vídeo real, FOV de lente.
- **HUD e menus limpos:** tipografia fina, sem cores neon berrantes (HUD arcade funcional, mas refinado); splash/showroom em estúdio neutro. Fallback 2D com a mesma grade natural (dia claro, asfalto cinza, placas amarelas de curva).
- Respeita **preset/resolução**: Básico leve, Ultra com reflexo dinâmico na corrida e tudo ligado. **Limite honesto:** é o teto da web procedural — visual natural e convincente, não fotografia de verdade nem fotorrealismo de console.

## Versão 11.0 — gameplay arcade: derrubadas, manobras, boost e score

Pedido: gameplay e gráfico no clima do vídeo de referência (arcade agressivo), **recriados com identidade própria** — sem copiar marca, HUD, textos, carros ou arte de nenhum jogo comercial.

- **Sensação de velocidade:** câmera baixa e perto, FOV abrindo forte com velocidade/boost, motion blur radial nas bordas, linhas de velocidade e vibração sutil.
- **Derrubadas:** bater o rival forte, contra a parede ou no trânsito derruba — câmera lenta breve, banner **DERRUBADA! +pontos**, contador e **SCORE** na tela; o rival capota com faíscas e respawna atrás. Bots também tentam derrubar você e uns aos outros. No multiplayer a derrubada é visual/local (protocolo intacto, score local).
- **Manobras enchem o boost:** quase-batida, contramão, drift longo, salto e vácuo — popup ★ com pontos e carga de boost. Manter o boost aceso sem bater sobe o **multiplicador x2/x3/x4** (chamas laranja → azuis); bater forte zera.
- **Batida do jogador:** impacto forte = **TEMPO DE IMPACTO** em câmera lenta, vinheta de dano, respawn rápido na pista perdendo tempo/posição — sem game over.
- **Trânsito vivo nos dois sentidos** (contramão nas faixas da esquerda), rivais agressivos, rampas/atalhos mantidos.
- **HUD arcade** (novo padrão, trocável nas configurações): POS/LAP nos cantos, velocidade grande em **mph** (km/h pequeno), barra de boost em chamas no topo, SCORE/multiplicador/derrubadas e popups de manobra.
- **Gráfico no clima do vídeo:** cores saturadas e quentes, céu dramático, asfalto escuro com brilho, pintura viva com reflexo (reflexos dinâmicos/clearcoat/clima da 10.0 mantidos), motion blur forte e faíscas exageradas — respeitando preset/resolução.
- **Áudio:** motor gritando, boost, vento, batidas fortes e som abafado na câmera lenta, reutilizando os arquivos existentes sem travar.

## Versão 10.0 — reflexos dinâmicos, pintura clearcoat, pupila e clima dinâmico

Pedido: cenário "igual à vida real" com ray tracing, pintura multicamada, tone mapping/HDR com adaptação de pupila e clima dinâmico. **Realidade técnica, sem fingir:** WebGL no navegador do iPhone não tem ray tracing de hardware como um PS5 — então a 10.0 usa as técnicas reais da web que chegam mais perto:

- **Reflexos dinâmicos de verdade (CubeCamera):** o carro do jogador reflete o entorno renderizado em tempo real nas 6 faces de um cubo — pista, prédios, céu e carros próximos aparecem na lataria e no vidro. No menu/showroom/pódio funciona do preset Médio pra cima (como no PS5 padrão, que usa RT em menus/garagem); **no Ultra, também durante a corrida** (como o PS5 Pro), com ritmo/resolução adaptativos pra não derrubar o fps. O asfalto molhado e o mar/lago usam a mesma textura dinâmica no Ultra. No **Básico**, reflexo dinâmico desligado.
- **Pintura automotiva multicamada:** material físico com tinta base, partículas metálicas/perolizadas (micro-textura de flocos) e **verniz clearcoat** por cima (`MeshPhysicalMaterial`), com brilho perolizado sutil da cor de destaque. Vidro também com clearcoat. No Básico, pintura simples e leve.
- **Tone mapping + exposição adaptativa (pupila):** ACES com exposição que se adapta como o olho — clareia dentro do **túnel de Mônaco**, ofusca ao sair pra luz e reabre devagar; chuva/nuvens escurecem, sol forte fecha a "pupila".
- **Clima e atmosfera dinâmicos:** a hora do dia evolui devagar durante a corrida (sol anda pelo céu, luz muda), nuvens em **duas camadas** de aglomerados com cobertura variável, umidade/temperatura afetando névoa e brilho, e **chuva leve ocasional** (conforme o mapa) com spray e asfalto mais reflexivo. Temperatura, umidade e condição aparecem no **cartão do circuito**. No Básico, clima fixo e leve.
- Tudo respeita **preset gráfico e resolução** das configurações, com qualidade adaptativa como rede de segurança (só sombras/reflexo cedem; a resolução escolhida fica).

## Versão 9.0 — 2 voltas, curvas fechadas, relevo e reflexo do sol

- **Bugs corrigidos**: (1) cenário 2D aparecendo após cruzar a chegada — a desaceleração pós-linha agora continua no 3D até o pódio, sem resíduo 2D; (2) botão de voltar ao fim da corrida — agora **🏠 INÍCIO** leva pra tela inicial (só o carro) em offline, contra o relógio e multiplayer (no multiplayer também há VOLTAR AO LOBBY), com estado limpo.
- **+1 volta**: corridas de **2 voltas** (8,4 km) no mesmo traçado, HUD VOLTA 1/2 → 2/2 com aviso na virada, minimapa do traçado, bots e multiplayer sincronizados (servidor envia `laps`/`lapLength` e a volta de cada piloto), chegada só na 2ª volta. Recorde contra o relógio recomeça na nova distância.
- **Mapa renomeado**: título somente **Mossoró**, abaixo somente **Mossoró-RN · Brasil**.
- **Mapa-múndi de verdade**: continentes reconhecíveis desenhados por coordenadas reais (lon/lat, sem copiar imagem de mapa) e cada pino no lugar real — Mossoró no RN, Barcelona na Espanha, Mônaco na Riviera, Canberra no sudeste da Austrália; circuitos fictícios em lugares plausíveis. Ao selecionar, o mapa dá **zoom suave no pino**.
- **Gráficos pesados**: 6 curvas mais fechadas e variadas, pista que **sobe e desce** (ladeiras visíveis à frente, câmera acompanhando), **reflexo do sol** reforçado na pintura/vidro/cromo, brilho especular no asfalto e calçadas, mar/lago espelhado, sol estourando no céu, picos nevados, iluminação/sombras refinadas — respeitando preset e resolução escolhidos (Básico continua leve; Ultra pesa). Cenário construído por volta e reusado na 2ª, sem dobrar o custo.
- **Câmera de terceira pessoa mais perto** do carro.

## Versão 8.0 — abertura minimalista, home só com o carro e 4 cidades novas

- **Abertura:** só o nome do jogo, minimalista, em fundo preto (toque para começar desbloqueia áudio e horizontal).
- **Tela inicial:** somente o carro girando no showroom; **Offline/Multiplayer** ficam na aba **Correr**; alteração de nome **somente** nas configurações ⚙️.
- **4 circuitos novos** (7 no total, pinos no mapa-múndi nos lugares certos), desenhados por código e inspirados nas cidades — sem copiar imagens do Google Maps:
  - **Mossoró (RN):** avenidas largas, comércios baixos com letreiros, palmeiras, arbustos de caatinga, caixa d'água e torre de igreja ao fundo, céu forte do sertão.
  - **Barcelona · Eixample:** quarteirões clássicos, praças octogonais com fonte, torres ao fundo, palmeiras e o Mediterrâneo ao lado.
  - **Mônaco · Riviera:** prédios altos colados, barreiras vermelho/branco, porto com iates e **túnel curto** com luzes internas.
  - **Canberra · Lago:** avenidas arborizadas, lago, torre-monumento e prédio branco com gramado no teto ao fundo, colinas verdes.
- **Resolução e preset de verdade:** a altura interna dos canvases 3D/2D é exatamente a escolhida (144p…Full HD+, sem teto escondido nem redução adaptativa de tamanho); as configurações mostram o valor aplicado (ex.: 2560×1440 · Ultra · sombras 4096).
- **Gameplay estilo GT:** semáforo de largada com 5 luzes, zebras vermelho/branco, placas de distância 150/100/50, grama/áreas de escape, HUD completo e **CHEGADA com a posição grande** antes do pódio.

## Versão 7.0 — configurações, níveis/XP, amigos por código e carros distintos

- **⚙️ Configurações** no canto superior da tela inicial: nome do piloto, nível/XP, código de jogador, HUD da corrida (Completo GT / Minimalista / Sem HUD), **resolução de 144p até Full HD+** (pede confirmação e aplica na hora) e **preset gráfico** (Básico/Médio/Alto/Ultra: sombras, partículas, densidade do cenário, distância de desenho). Tudo salvo no aparelho.
- **Níveis por XP**: cada corrida dá XP por posição (dificuldade e online pesam mais), barra de progresso na barra superior e nas configurações, nível no pódio e **bônus em moedas ao subir de nível**.
- **Login Google/Facebook (preparado, ainda NÃO ativo)**: a interface e a arquitetura estão prontas, mas login de verdade exige aplicativos de desenvolvedor do Halano + banco de dados — sem isso, nenhum login é fingido. Enquanto isso, o progresso fica salvo no aparelho e dá pra **exportar/importar por código de backup** nas configurações. Passo a passo pra ativar:
  1. **Google**: criar projeto no Google Cloud Console → ativar a tela de consentimento OAuth → criar credencial OAuth 2.0 (Web) com o domínio do jogo → guardar Client ID/Secret.
  2. **Facebook**: criar app no Meta for Developers → adicionar "Login do Facebook" → configurar o domínio/URLs de redirecionamento → guardar App ID/Secret.
  3. **Banco de dados**: adicionar um banco persistente ao servidor (ex.: Postgres no Render ou serviço equivalente) pra guardar conta, progresso, amigos e XP por usuário.
  4. **Servidor**: rotas de login (OAuth), sessão e sincronização do save; as credenciais entram como variáveis de ambiente no Render, nunca no código.
- **Código de jogador (AN-XXXXXX)**: cada jogador tem o seu, salvo no aparelho. Dá pra **adicionar amigo pelo código**, ver **quem está online**, **convidar amigo online pra corrida** (o convite aparece na tela dele; aceitar entra na sala) e **chat privado** com amigo. Presença/pedidos/convites vivem na memória do servidor: se ele reiniciar, zeram — a lista de amigos fica salva no aparelho de cada um (banco entra junto com o login).
- **13 carros realmente distintos**: silhueta, largura/altura, rodas, lanternas (barra/dividida/total/redondas), escapamentos e detalhes próprios por modelo, na garagem (cada um na sua cor), no 3D, no showroom e no pódio. Logo abaixo do carro selecionado ficam cor, faixa, **aerofólio (Sem/Baixo/Normal/GT alto)** e **rodas (Cromo/Preta/Colorida/Dourada)**, com prévia imediata.
- **Cenário mais detalhado ao redor da pista**: cercas vivas, bancos, toldos de lojas e segunda fileira de prédios na cidade/neon; faróis e guarda-sóis na costa — sempre fora do asfalto (auditoria de folga mantida).
- **Travamento com áudio corrigido**: no máximo 2 loops de motor decodificando por vez (os outros pausam), vento/drift/freio só quando soam, volumes quantizados, atualizações ~7x/s e síntese com metade das automações.
- **Frame pós-chegada corrigido**: ao cruzar a linha, o carro desacelera com a câmera seguindo (sem frame congelado) e o pódio entra com transição suave na interface atual.

## Versão 6.0 — bugs corrigidos, 13 carros, física avançada e motor em arquivo

- **Detalhes no meio da pista (corrigido na causa)**: no 3D, prédios e arquibancadas tinham largura/profundidade trocadas em relação à rotação e invadiam o asfalto; copas de árvores/frondes, letreiros, postes, semáforos, chevrons e pilares de viaduto foram recuados, e as faixas de reflexo desenhadas no asfalto foram removidas. No fallback 2D: zebra direita com largura errada, chevrons projetados dentro da pista, reflexos no meio do asfalto e escala lateral da projeção — tudo corrigido. Só obstáculos e nitro (intencionais) ficam na pista.
- **Abertura/showroom corrigidos**: o carro do menu não aparecia por um bug de CSS (regra com especificidade maior escondia o canvas 3D). Agora o showroom mostra o carro girando sobre a plataforma (rodas girando), com **splash de abertura** estilo GT ("toque para começar" desbloqueia o áudio e tenta a horizontal). Sem WebGL, o fundo é um showroom 2D animado — nunca tela vazia.
- **Horizontal desde o início, sem aviso bloqueante**: fullscreen + trava de paisagem no primeiro toque; em pé, o layout se adapta e continua utilizável (só um ícone discreto ↔).
- **13 carros personalizáveis**: novos Pico City (🪙 800, custo-benefício), Onda Elétrica (sedã elétrico com LED total), Duna Coupé (SUV coupé), Rubi V8 e Zênite Absoluto (🪙 60.000, coleção) — silhuetas originais inspiradas nas referências, sem marcas reais. Cada carro tem potência, peso, aderência, freio e PP; personalização de **faixa, aerofólio e rodas** além da cor, refletida no showroom, corrida, cockpit e pódio.
- **Física avançada**: torque por marcha/RPM e potência/peso, arrasto aerodinâmico, freio por aderência, transferência de peso (pitch/roll visuais), subesterço em alta, drift controlado com slip, limite de aderência lateral nas curvas, salto de rampa com gravidade e pouso, bots com torque semelhante.
- **Motor em loops de arquivo por RPM** (idle/low/mid/high com crossfade + vento por velocidade + blip de redução): toca como mídia no iPhone, sem depender do WebAudio que a chavinha de silencioso abafa; a síntese vira camada baixa opcional. Freio/drift/nitro/batidas mantidos, com cooldowns.
- **Mapa de circuitos corrigido**: pinos com área de toque maior, navegação ‹ › entre circuitos, botão de correr claro pra dono/não-dono (sem alert), seleção robusta.
- **Pódio no visual mais recente**: painel no mesmo estilo do menu premium/mapa-múndi, carro no pódio 3D com a personalização escolhida.

## Versão 5.0 — menu showroom, mapa-múndi de circuitos, HUD novo e áudio completo

- **Menu inicial premium (clima Gran Turismo, arte original)**: barra superior elegante com piloto, créditos (moedas), carro atual com miniatura e índice de desempenho (PP) e relógio; ao fundo, **showroom 3D** com o carro do jogador girando devagar sobre plataforma com anel de luz, chão refletivo e iluminação de estúdio; ícones inferiores limpos (Correr, Amigos, Garagem, Circuitos, Loja, Créditos). Sem WebGL, o fundo cai pra prévia 2D do circuito.
- **Escolha de circuito num mapa-múndi**: mapa azul estilizado desenhado por código (continentes simplificados originais) com pinos luminosos nos 3 circuitos fictícios — **Circuito Avenida Aurora** (Cidade Ensolarada), **Circuito Costa do Farol** (Costa Ensolarada) e **Circuito Distrito Neon** (Noite Neon) — cartão do circuito com o traçado desenhado, distância/curvas/faixas/pilotos e botão de correr. No multiplayer o dono da sala escolhe e os outros veem (protocolo de mapa inalterado).
- **HUD estilo GT**: posição grande com volta e %, lista de pilotos à esquerda com diferença em segundos, minimapa do traçado no canto superior direito, velocímetro com **marcha e barra de giro (RPM)** e nitro embaixo, no centro.
- **Câmeras**: botão 📷 ou tecla **C** alterna entre câmera atrás, **cockpit** (painel, volante que gira com a direção, retrovisor e tela central) e capô. A preferência fica salva.
- **Áudio da partida refeito**: motor **sintetizado por RPM e marcha** (6 marchas, tom contínuo subindo e caindo nas trocas, com som de troca de marcha), chiado de **freio**, **drift**, **nitro**, **batidas fraca/média/forte** conforme o impacto, contagem, chegada, clique e música de menu. Sons originais gerados por código (`public/audio/*.mp3` + síntese), desbloqueio no primeiro toque com aviso claro, botão de mudo controlando tudo, efeitos pré-carregados no menu e atualizações limitadas pra não travar a corrida. Se a síntese não estiver disponível, o motor em arquivo assume como reserva.
- **Fim de corrida no visual 3D**: fundo com o carro do jogador no **pódio** do showroom (confete incluso), painel elegante de classificação com tempos, moedas ganhas, seu tempo/recorde e botões **Correr de novo / Menu** — vale offline, contra o relógio e multiplayer.
- **Cenário e gameplay**: arquibancadas com público e outdoors genéricos ao longo da pista, direção mais firme em alta velocidade, freio mais forte, drift com freio+direção gerando nitro, bots com ponto de freada próprio, ritmo com leve elástico e troca de faixa progressiva.

## Versão 4.0 — gráficos 3D de verdade, pista larga e física de impacto

- **Corrida em 3D real (WebGL/Three.js)**: a pista virou uma cena 3D de verdade, no clima dos jogos de corrida de celular — câmera baixa atrás do carro, pintura metálica com reflexo do ambiente, vidro escuro, rodas girando e esterçando, lanternas LED, sombras do sol, neblina de profundidade e céu com brilho do sol. Arte e modelos 100% originais e procedurais (texturas e geometria geradas por código, sem copiar carro/marca de ninguém). O Three.js vem de CDN e fica em cache depois da primeira visita; **se o CDN ou o WebGL falharem, o jogo volta sozinho pro renderizador canvas anterior** — menu, multiplayer, garagem e loja não quebram.
- **Cidade Ensolarada** (mapa `cidade` refeito): avenida larga de dia com prédios 3D dos dois lados, palmeiras e árvores, postes, semáforos, letreiros, viadutos e asfalto com brilho de rua molhada + spray atrás dos pneus em alta velocidade. **Costa Ensolarada** mantém a identidade (mar à direita, areia, palmeiras) e a **Noite Neon** ganhou letreiros acesos refletindo no asfalto molhado, faróis do jogador e estrelas.
- **Pista bem mais larga**: 5 faixas (~20 m). Bots, trânsito, obstáculos e nitro se espalham pela largura toda, e nenhum objeto decorativo fica no meio da pista (prédios/postes/árvores sempre na calçada ou além — inclusive corrigido no renderizador reserva).
- **Física de impacto melhor**: batida carro-carro com caixa de colisão de verdade — ninguém atravessa ninguém (separação posicional), quem bate atrás perde velocidade e empurra o outro (transferência de momento), impacto lateral joga os dois pros lados e gira a carroceria, com faíscas no ponto da batida, tremida e som. Vale pra bots (inclusive bot x bot), trânsito e obstáculos; no multiplayer o rival online continua sendo colisão local (protocolo inalterado, só o limite lateral do servidor acompanhou a pista larga).
- **Qualidade adaptativa com teto alto**: resolução, sombras e distância de desenho se ajustam sozinhos pra não virar slideshow — no celular começa forte e só cai se o fps pedir.

## Versão 3.0 — offline, batidas, obstáculos e menu novo

- **Menu inicial minimalista** estilo jogos de corrida atuais: carro em destaque, título forte e dois botões grandes — **Offline** e **Multiplayer** — com as abas (Amigos, Carros, Mapa, Loja, Créditos) logo acima, sem poluir a tela.
- **Offline contra 7 bots**: os bots aceleram, freiam nas curvas, trocam de faixa, desviam de obstáculos/trânsito, usam nitro nas retas, erram de vez em quando e disputam posição até o fim. Moedas por posição iguais às do online (1º = 800 … 8º = 80). O treino contra o relógio continua como opção menor no menu.
- **Batidas entre carros**: encostar em bot, rival online ou trânsito empurra seu carro pro lado, derruba a velocidade, solta faíscas, treme a tela e toca o som de batida (com cooldown pra não pesar). No multiplayer a colisão é local, sem mudar o protocolo.
- **Obstáculos na pista**: cones, tonéis, caixas, barreiras e **rampas** (passe rápido pra voar e ganhar nitro). Bater desacelera e empurra. As posições são **determinísticas por mapa** (mesma seed em todo cliente): no multiplayer todo mundo vê os mesmos obstáculos, sem tráfego extra.
- **Nitro na pista**: garrafas azuis brilhantes coletáveis enchem a barra (+38), também determinísticas por mapa; os bots também coletam.
- **Linha de chegada chamativa**: pórtico grande quadriculado com "🏁 CHEGADA 🏁", bandeiras ondulando, luzes piscando, fogos e chuva de confete ao cruzar.
- **Gráficos reforçados sem pesar**: céu com gradiente mais rico e halo de atmosfera, segunda camada de nuvens em parallax, pintura metálica com flocos e reflexo do horizonte nos carros, brilho central e filetes luminosos nas bordas do asfalto, chamas de nitro dos bots e mais linhas de velocidade — tudo sprite/gradiente em cache, qualidade adaptativa mantida.

## Como jogar

1. Abra o link do jogo, escolha seu nome de piloto.
2. **Criar sala** → aparece um código de 5 letras. Mande pros amigos.
3. Amigos abrem o mesmo link, digitam o código e **Entrar na sala** (até 8 pilotos).
4. O dono da sala clica em **Iniciar corrida**. Contagem 3, 2, 1… VAI!
5. Controles: no celular, botões na tela (◀ ▶, FREIO, NITRO) — o jogo inteiro é na horizontal, desde o menu. No computador: setas ou A/D pra dirigir, **espaço** pro nitro, seta pra baixo ou S pra frear. Som no botão **🔊/🔇**.
6. Ao terminar, você ganha moedas conforme a posição (1º = 800 … 8º = 80) e pode comprar carros melhores na garagem. Moedas, carros e cor ficam salvos no seu navegador.

## 🗂️ Abas da tela de início

O menu é organizado em abas grandes, tudo na horizontal:

- **🏁 Correr** — menu showroom: nome do piloto, **Offline contra 7 bots** (com dificuldade), **Multiplayer** (criar sala / entrar com código) e **contra o relógio** como opção menor (200 moedas por treino, +300 ao bater o recorde).
- **👥 Amigos** — criar um grupo com amigos (sala) ou entrar com o código, e conversar: **chat em grupo** da sala e **conversas individuais (DM)** com cada piloto. O chat funciona dentro da sala, com quem estiver nela.
- **🚗 Garagem** — garagem completa com **13 carros**, ícone de cada um na cor escolhida, velocidade máxima, aceleração, preços e moedas. Novos na versão 2.2: **Cometa S** (🪙 6.200, top 303 km/h) e **Eclipse Neon X** (🪙 19.500, top 348 km/h, o mais rápido da garagem), cada modelo com visual próprio (aerofólio, faixa, tomada de ar no teto, barra de LED).
- **🌍 Circuitos** — mapa-múndi azul com pinos nos 3 circuitos fictícios (Avenida Aurora, Costa do Farol e Distrito Neon), cartão com traçado e botão de correr: **Cidade Ensolarada** (avenida larga de dia, prédios 3D, palmeiras, semáforos e viadutos), **Costa Ensolarada** (dia de sol, mar, praia, palmeiras, montanhas e ponte) ou **Noite Neon** 🌃 (cidade à noite com lua, estrelas, letreiros acesos, zebras e barreiras em ciano/rosa, reflexos fortes no asfalto molhado e faróis do jogador). O mapa escolhido pelo **dono da sala** vale pra corrida de todo mundo; quem entra vê o mapa atual.
- **🛒 Loja** — pacotes de moedas pra comprar os carros da garagem (pagamento em breve, ver abaixo).
- **ℹ️ Créditos** — créditos do criador do jogo.

**Som no iPhone:** a música e os efeitos agora são **arquivos de áudio de verdade** (`public/audio/*.mp3`, gerados por código) tocados como mídia — no iPhone isso funciona bem melhor que o som sintetizado ao vivo (WebAudio), que a chavinha de silencioso corta. Enquanto o navegador não liberar, aparece o aviso **"🔊 Toque para ativar o som"** no topo: basta tocar em qualquer lugar da tela.

**Desempenho com som na corrida (rodada agressiva):** durante a partida toca **um único loop de áudio** (o motor) — o chiado de drift virou efeito curto com cooldown de 1,4s, sem loop separado decodificando; cada efeito tem **1 elemento** reutilizado, cooldowns maiores (nitro 1,5s, quase-batida ~1s, batida 0,65s) e nada de play/pause repetido. O tom/volume do motor só é ajustado **~4× por segundo**, em degraus grandes e só quando muda, com `preservesPitch=false` (sem o processamento pesado de time-stretch do iPhone). No desenho: menos segmentos de pista e objetos laterais conforme a qualidade, sprites pré-escalados no tamanho de uso, reflexo espelhado do carro desligado no celular, partículas com teto de 120, fogos só na chegada, HUD a 5×/s (ranking 1×/s), gradientes/brilhos pré-renderizados ou em cache e zero alocação de objetos nos loops quentes. A **qualidade adaptativa** começa em qualidade média no celular (DPR ≤ 1,25) pra largar fluida: se sobrar fps ela sobe sozinha, se travar ela cai rápido (resolução interna menor, mesmo tamanho na tela).

**Pista em linha reta com curvas + minimapa:** o traçado agora é desenhado de verdade — **70% de reta** pra acelerar fundo e **4 curvas espaçadas e sinalizadas** (setas verdes só nelas), com entrada/saída suaves, relevo mantido e **força centrífuga**: na reta o carro fica estável, na curva ele é jogado pra fora e você precisa corrigir no volante (vale pros 2 mapas, mesmo traçado). No canto da tela da corrida fica o **minimapa** com o trajeto completo (largada verde, chegada marcada), você em destaque dourado e os outros pilotos nas cores deles, em tempo real — o trajeto é pré-renderizado e só os pontos se movem (atualiza junto do HUD, 5×/s).

**Som da corrida ainda mais leve:** o motor agora tem **volume fixo e só 3 degraus de tom** (troca no máximo a cada 8s, com histerese — nada de `playbackRate` contínuo), os efeitos de nitro/drift/quase-batida **saíram da corrida** (ficam só motor + batida, e a fanfarra na chegada), a música do menu **pausa de verdade** ao largar (sem fade decodificando junto) e **todos os áudios são pré-carregados no menu** — nenhum arquivo é carregado/decodificado durante a partida. Motor e efeitos essenciais foram regerados **mono, 22 kHz, ~40 kbps** (motor: 19 KB → 8 KB).

**Versão 2.2 — gráficos + conteúdo:** visual da corrida mais rico sem pesar no celular (tudo pré-renderizado ou em cache, nenhum `shadowBlur` nem gradiente novo por frame): nuvens tingidas por tema (pôr do sol rosado, noite escura), passarinhos ao longe, veleiros no mar da Costa, núcleo quente do sol, faixas de desgaste dos pneus no asfalto, brilho das lanternas em todos os carros, **neon sob o seu carro** (pulsa com o nitro), **luz de freio acesa** ao frear, antenas/caixas d'água nos telhados dos prédios e o mapa **Noite Neon** completo. Conteúdo novo: 2 carros (**Cometa S** e **Eclipse Neon X**), rivais agora aparecem com o modelo de carro que escolheram, e o modo **treino solo contra o relógio** na aba Jogar.

**Visual mais 3D:** câmera mais baixa e perto do carro (carro maior na tela, com sombra projetada, rolagem da carroceria e **rodas virando** nas curvas), **FOV que abre** com a velocidade e o nitro, balanço lateral da câmera e **inclinação da pista (banking)** nas curvas, **relevo com subidas e descidas** (o horizonte e o meio da pista sobem/descem), prédios com **face lateral** (caixa 3D simples fugindo pro ponto de fuga), guard-rail contínuo sobre as barreiras, montanhas em **duas camadas de parallax**, **neblina de profundidade** no horizonte e rivais/trânsito com escala de proximidade mais marcada nas ultrapassagens — tudo pré-renderizado ou em cache pra não custar o desempenho.

## 🛒 Loja de moedas (pagamento em breve)

A aba **🛒 Loja** já mostra os pacotes de moedas (1.000 por R$ 4,99 · 5.500 por R$ 19,99 · 15.000 por R$ 44,99 · 40.000 por R$ 99,99), o saldo atual e serve pra comprar os carros da garagem. **O pagamento ainda não está ativado**: tocar em "Comprar" só mostra o aviso de que falta conectar a conta de pagamentos — nenhuma compra é simulada e nenhuma moeda é creditada sem pagamento real confirmado. Nenhum dado de cartão é pedido dentro do jogo.

### O que o Halano precisa fazer pra ativar (Mercado Pago)

1. **Conta no Mercado Pago** — o Halano já tem uma; é ela que vai receber o dinheiro das vendas, via **Pix e cartão**.
2. Criar uma **aplicação** no painel de desenvolvedores do Mercado Pago (mercadopago.com.br/developers) e gerar as **credenciais de produção**. A credencial secreta (Access Token) vai **só como variável de ambiente no Render** — nunca no código, nunca no GitHub, nunca mandada por mensagem.
3. Avisar o Muse que a conta está pronta (sem mandar a senha nem o token pelo chat): aí a integração é feita no servidor — criar a preferência de pagamento (Checkout Pro), mandar o jogador pra página do Mercado Pago e creditar as moedas só depois da confirmação do pagamento (webhook).
4. **Taxas:** o Mercado Pago cobra uma taxa por venda (varia conforme Pix/cartão e prazo de recebimento) — conferir a tabela atual no site deles antes de fechar os preços dos pacotes.
5. **Obrigações de quem vende:** vender de verdade gera obrigações fiscais (declarar a renda, e dependendo do volume, formalizar como MEI/empresa) e de consumidor (ex.: reembolso em até 7 dias em compra online). Vale se informar antes de abrir a loja pro público.

> Pra creditar moedas compradas de forma confiável entre aparelhos, o ideal futuro é o jogador ter uma conta no jogo (hoje moedas/garagem ficam no navegador de cada um).

## 📱 Jogo todo na horizontal + som

O jogo agora é **totalmente na horizontal, desde a tela de início**: menu, lobby, garagem, chat e resultados foram adaptados ao formato paisagem em colunas (garagem à esquerda com o **ícone de cada carro ao lado do nome**, na cor escolhida; criar/entrar na sala e chat no meio; prévia da pista à direita). No lobby, cada piloto aparece com o **mini ícone do carro dele**. No primeiro toque no celular, o jogo já tenta entrar em **tela cheia e travar a orientação na horizontal**; se o aparelho estiver em pé, aparece o aviso **"Gire o celular"** também no menu (com opção de continuar assim mesmo). No computador, o layout aproveita a largura da janela sem forçar tela cheia.

**Som em arquivos MP3 originais gerados por código** (pasta `public/audio/`, nenhum áudio com direitos autorais): **música temática** estilo corrida arcade (124 BPM, loop de ~15s) tocando no menu/lobby/garagem, que abaixa e some durante a corrida — quando assume o **motor em loop que sobe de tom com a velocidade**, **nitro**, **chiado de drift**, **batida**, **quase-batida**, contagem 3-2-1-VAI, fanfarra e moedas na chegada e cliques nos botões. A música volta nos resultados e no menu, e pausa ao sair da aba. O botão **🔊/🔇** (no topo do menu e no HUD da corrida) liga/desliga tudo e a preferência fica salva. Como os navegadores exigem, o áudio só começa **depois do primeiro toque/clique** na tela.

O visual da corrida foi refeito, todo desenhado por código (arte original, sem copiar nenhum jogo comercial). O mapa atual é uma **cidade europeia ao entardecer**, inspirada no clima dos vídeos de gameplay que serviram de referência:

- **Céu de pôr do sol** (azul → rosa → laranja) com sol baixo, nuvens tingidas, **skyline com cúpulas e torres sineiras**, rio com ponte de arcos e lampiões ao fundo e **holofotes varrendo o céu**.
- **Prédios clássicos dos dois lados da pista** (sprites pré-renderizados): fachadas quentes com janelas acesas, sacadas com flores, toldos vermelhos listrados, vitrines e **letreiros neon verticais genéricos** (HOTEL, PIZZA, BAR, CAFÉ…). Postes de luz acesos com brilho e árvores na calçada completam a rua.
- **Pista urbana:** calçadas de pedra, **barreiras laterais de concreto** com faixa vermelha/branca, trechos de **paralelepípedo** alternando com **asfalto molhado e brilhante** (reflexos tremulantes das luzes, do seu carro e das lanternas), ponte de pedra sobre a pista, **fortaleza iluminada** num trecho do percurso e **setas verdes luminosas (>>>)** avisando as curvas.
- **Intro cinematográfica na largada:** durante a contagem (sincronizada pra todo mundo), a câmera sobrevoa o asfalto com **"BEM-VINDO"** e o código da sala pintados na pista, dá zoom no seu carro e a contagem 3-2-1 aparece estilizada, sem atrasar a corrida.
- **Efeitos especiais:** **fogos de artifício** em trechos da corrida e na chegada, drift com mais fumaça e **marcas de pneu**, quase-batida com anel de luz + bônus de nitro, chamas de nitro maiores, faíscas aprimoradas, linhas de velocidade e **textos arcade** ("QUASE! +NITRO", "DRIFT!", "COOL!", "ULTRAPASSOU!", "LÍDER!").
- **Supercarros detalhados** (pré-renderizados pra manter o desempenho): aerofólio, vidro com reflexo, lanternas de LED com brilho, difusor, escapamentos, rodas largas, faixa de corrida e reflexos na pintura — com variações de modelo/cor pros rivais e pro trânsito, inclinação nas trocas de faixa e vibração em alta velocidade.
- **HUD estilo arcade:** posição grande (ex.: 3/8), % da distância, velocidade KM/H grande, cronômetro, barra de nitro no topo e ranking lateral discreto. Controles de toque grandes, redondos e translúcidos nos cantos inferiores.

## 📲 Instalar como app

O jogo é um **PWA**: dá pra instalar no celular ou computador direto do navegador, sem loja de aplicativos. Ele ganha ícone na tela inicial, abre em tela cheia na horizontal e continua sendo o mesmo jogo multiplayer (precisa de internet pra jogar, como antes).

- **Android (Chrome):** abra o link do jogo e toque no botão **📲 Instalar app** que aparece na tela inicial do jogo (ou no menu ⋮ do Chrome → **Instalar app** / **Adicionar à tela inicial**).
- **iPhone/iPad (Safari):** abra o link, toque em **Compartilhar** (quadrado com seta pra cima) → **Adicionar à Tela de Início** → **Adicionar**.
- **Computador (Chrome/Edge):** abra o link e clique no ícone de instalar na barra de endereço (ou no botão **📲 Instalar app** do jogo).

> Pra instalar, o jogo precisa estar hospedado com **HTTPS** (o link do Render já é). Rodando local em `http://localhost` também funciona pra teste.

---

## Hospedar no Render (grátis)

1. Crie uma conta em [render.com](https://render.com) (dá pra entrar com o GitHub).
2. Suba esta pasta para um repositório no GitHub (ou use o upload manual, se disponível).
3. No Render: **New + → Web Service** e conecte o repositório.
4. Configure:
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
5. Clique em **Create Web Service** e aguarde o deploy.
6. Pronto: o Render te dá um link tipo `https://asfalto-neon.onrender.com` — é esse link que você manda pros amigos.

> ⚠️ No plano grátis, o servidor "dorme" após ~15 min sem uso e demora uns 30–60 segundos pra acordar no primeiro acesso. Normal.

## Hospedar no Railway

1. Crie uma conta em [railway.app](https://railway.app).
2. **New Project → Deploy from GitHub repo** e escolha o repositório do jogo.
3. O Railway detecta Node sozinho e roda `npm start`. Se pedir, defina:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
4. Em **Settings → Networking**, clique em **Generate Domain** pra gerar o link público.
5. Mande o link pros amigos.

> O Railway cobra por uso depois dos créditos iniciais; o Render grátis costuma ser suficiente pra jogar com amigos.

## Rodar no seu computador (teste local)

Precisa do [Node.js](https://nodejs.org) instalado (versão 18 ou mais nova).

```bash
cd asfalto-neon-multiplayer
npm install
npm start
```

Abra `http://localhost:3000` no navegador. Pra testar multiplayer sozinho, abra o link em duas abas/janelas (ou no celular, usando o IP do computador na mesma rede Wi-Fi, ex.: `http://192.168.0.10:3000`).

Pra mudar a porta: `PORT=8080 npm start` (no Windows PowerShell: `$env:PORT=8080; npm start`).

---

## Estrutura do projeto

```
asfalto-neon-multiplayer/
├── package.json      ← dependência única: ws
├── server.js         ← servidor HTTP + WebSocket (salas, corrida, chat)
└── public/
    ├── index.html          ← tela do jogo
    ├── style.css           ← visual neon, responsivo/horizontal
    ├── game.js             ← jogo em canvas + garagem/moedas (localStorage)
    ├── manifest.webmanifest← PWA: nome, ícone, tela cheia horizontal
    ├── sw.js               ← service worker (cache do app, network-first)
    ├── audio/              ← música e efeitos MP3 originais gerados por código
    └── icons/              ← ícones do app (192, 512 e Apple)
```

## Como o multiplayer funciona

- O servidor (`server.js`) serve a página e mantém as salas em memória.
- Cada jogador conecta via **WebSocket**. Criar sala gera um código de 5 caracteres; entrar usa esse código.
- Durante a corrida, cada cliente envia sua posição (distância, velocidade, faixa) 10x por segundo; o servidor repassa pros outros, que desenham seu carro na pista e atualizam o ranking ao vivo.
- Chat em grupo vai pra sala toda; DM vai só pro piloto escolhido.
- Moedas, carros comprados e cor ficam no `localStorage` de cada navegador (não há conta/login).

## Limitações honestas

- As salas vivem na memória do servidor: se ele reiniciar, as salas somem (é só criar outra).
- Não há anti-trapaça: a posição de cada jogador vem do próprio navegador dele. Pra jogar entre amigos, tudo bem.
- Gráficos são pseudo-3D em canvas 2D (estilo arcade, arte original desenhada por código), não 3D realista de console — a meta é lembrar o clima dos arcades de supercarro, sem copiar arte de nenhum jogo comercial.
- A tela cheia automática pode ser bloqueada pelo navegador quando não houve toque recente (ex.: quem entrou na sala e o dono iniciou); nesse caso a corrida ocupa a tela inteira via CSS e o botão ⛶ ativa a tela cheia de verdade. No iPhone/Safari não existe tela cheia de elemento — instalar como app (PWA) resolve.
- Sem login: trocar de navegador/aparelho zera moedas e garagem.

---

## 🚀 Lançamento nas lojas (Play Store / App Store)

Kit completo em [`lojas/`](lojas/FICHA-LOJAS.md): ficha das lojas em pt-BR,
classificação etária, respostas de segurança de dados/privacidade, checklist
do Halano (contas de desenvolvedor: Play US$ 25 uma vez; Apple US$ 99/ano) e
o que já está pronto.

- **Android (primeiro):** TWA via Bubblewrap — config em
  `lojas/android/twa-manifest.json` (package `com.halano.asfaltoneon`),
  ícones adaptativos, splash, gráfico de destaque e modelo de
  `assetlinks.json`. Gerar o AAB: ver `lojas/android/README-ANDROID.md`
  (precisa de Node + JDK 17; não compilado neste ambiente).
- **iOS (depois):** Capacitor — config em `lojas/capacitor/`, ícone 1024 e
  splash. Exige Mac/Xcode + Apple Developer: ver `lojas/ios/README-IOS.md`.
- **Privacidade:** `public/privacidade.html` (URL pública
  `/privacidade.html` após deploy), linkada nos Créditos do jogo.
- **Compras:** moedas dentro dos apps das lojas exigem Google Play
  Billing/Apple IAP (15–30%); Mercado Pago vale só na web/PWA. A flag
  `STORE_PLATFORM` em `public/game.js` já troca o comportamento da loja
  conforme a plataforma, sem cobrança real implementada.
