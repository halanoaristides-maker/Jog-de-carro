// Asfalto Neon Multiplayer — cliente (v12.1: 5 carros de coleção estilo miniatura + vistas de Mossoró/Barcelona reforçadas, sobre a base estável da v12.0; visual fotorrealista/natural, grade de câmera; gameplay arcade da v11 mantida — derrubadas, manobras/boost, score, slow-motion; reflexos dinâmicos, pintura clearcoat, exposição adaptativa e clima dinâmico da v10;
// HUD estilo GT, câmera de cockpit, áudio de motor por marcha; corrida 3D WebGL via race3d.js,
// com fallback canvas pseudo-3D se o WebGL/CDN falhar; sem build)
// Visual original desenhado por código: luz natural de foto, HUD limpo e discreto.
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CARS = [
  { id: 'vetor',   name: 'Vetor Hatch',     price: 0,     top: 235, accel: 62,  power: 150, weight: 1180, grip: 0.92, brake: 0.95, kind: 'Hatch urbano', color: '#2979ff' },
  { id: 'pico',    name: 'Pico City',       price: 800,   top: 242, accel: 66,  power: 165, weight: 1090, grip: 0.94, brake: 0.98, kind: 'Hatch leve · custo-benefício', color: '#00e676' },
  { id: 'impulso', name: 'Impulso Sedan',   price: 900,   top: 252, accel: 68,  power: 205, weight: 1420, grip: 0.95, brake: 1.00, kind: 'Sedã esportivo', color: '#90a4ae' },
  { id: 'falcao',  name: 'Falcão GT',       price: 2200,  top: 272, accel: 74,  power: 285, weight: 1380, grip: 1.00, brake: 1.05, kind: 'Cupê GT', color: '#ff5722' },
  { id: 'tempest', name: 'Tempestade R',    price: 4500,  top: 292, accel: 80,  power: 360, weight: 1410, grip: 1.04, brake: 1.10, kind: 'Cupê R', color: '#7c4dff' },
  { id: 'cometa',  name: 'Cometa S',        price: 6200,  top: 303, accel: 84,  power: 410, weight: 1395, grip: 1.07, brake: 1.13, kind: 'Esportivo S', color: '#00e5ff' },
  { id: 'vortex',  name: 'Vórtex V10',      price: 8000,  top: 312, accel: 87,  power: 470, weight: 1460, grip: 1.09, brake: 1.15, kind: 'V10 aspirado', color: '#ffd54a' },
  { id: 'onda',    name: 'Onda Elétrica',   price: 9800,  top: 318, accel: 92,  power: 530, weight: 1980, grip: 1.10, brake: 1.12, kind: 'Sedã elétrico · LED total', color: '#1565c0' },
  { id: 'duna',    name: 'Duna Coupé',      price: 12500, top: 306, accel: 86,  power: 440, weight: 2050, grip: 1.05, brake: 1.08, kind: 'SUV coupé', color: '#8d6e63' },
  { id: 'aurora',  name: 'Aurora Hyper GT', price: 14000, top: 335, accel: 95,  power: 650, weight: 1430, grip: 1.14, brake: 1.22, kind: 'Hyper GT', color: '#e040fb' },
  { id: 'eclipse', name: 'Eclipse Neon X',  price: 19500, top: 348, accel: 101, power: 760, weight: 1405, grip: 1.17, brake: 1.26, kind: 'Hyper neon', color: '#311b92' },
  { id: 'rubi',    name: 'Rubi V8',         price: 26000, top: 344, accel: 99,  power: 620, weight: 1470, grip: 1.16, brake: 1.28, kind: 'V8 italiano (original)', color: '#d50000' },
  { id: 'zenite',  name: 'Zênite Absoluto', price: 60000, top: 372, accel: 112, power: 980, weight: 1390, grip: 1.24, brake: 1.38, kind: 'Hipercarro de coleção', color: '#111111' },
  // v12.1: coleção estilo miniatura (arte original, nomes próprios — inspirados
  // no clima dos carrinhos colecionáveis, sem copiar marca/modelo de ninguém)
  { id: 'cranio',  name: 'Crânio Turbo',    price: 4200,  top: 286, accel: 88,  power: 455, weight: 1210, grip: 0.98, brake: 1.04, kind: 'Hot rod de coleção · caveira na grade', color: '#d4a017' },
  { id: 'duplo',   name: 'Motor Duplo X',   price: 8900,  top: 315, accel: 94,  power: 640, weight: 1350, grip: 1.06, brake: 1.12, kind: 'Coleção · dois motores expostos', color: '#7b1fa2' },
  { id: 'bolha',   name: 'Bolha Surf',      price: 6800,  top: 300, accel: 85,  power: 430, weight: 1280, grip: 1.05, brake: 1.10, kind: 'Picape futurista · cabine bolha', color: '#00838f' },
  { id: 'morcego', name: 'Morcego Noturno', price: 16500, top: 340, accel: 100, power: 720, weight: 1440, grip: 1.15, brake: 1.24, kind: 'Coleção noturna · barbatanas', color: '#14161c' },
  { id: 'muscle',  name: 'Muscle Flamejante', price: 5400, top: 295, accel: 90, power: 520, weight: 1490, grip: 1.00, brake: 1.06, kind: 'Muscle clássico · chamas', color: '#2e7d32' },
];
const COLORS = ['#ff2e88','#00e5ff','#ffd54a','#7c4dff','#00e676','#ff5722','#ffffff','#111111','#2979ff','#e040fb','#76ff03'];
const PRIZES = [800, 600, 450, 350, 250, 180, 120, 80];
const MAPS = [
  { id: 'cidade', name: 'Cidade Ensolarada', icon: '🌆🏛️', circuit: 'Circuito Avenida Aurora', place: 'Distrito Central · América do Norte fictícia', pin: [-104.99, 39.74], climate: { temp: 27, humidity: 52, label: '☀️ Ensolarado' }, // lon/lat reais do pino
    desc: 'Avenida larga de dia: prédios, palmeiras, semáforos, viadutos, arquibancadas e asfalto brilhando.' },
  { id: 'costa', name: 'Costa Ensolarada', icon: '🏖️🌴', circuit: 'Circuito Costa do Farol', place: 'Litoral Sul · América do Sul fictícia', pin: [-56.16, -34.90], climate: { temp: 29, humidity: 68, label: '🌤️ Brisa do mar' },
    desc: 'Dia de sol, mar azul, praia, palmeiras, montanhas e ponte sobre a baía.' },
  { id: 'neon', name: 'Noite Neon', icon: '🌃💜', circuit: 'Circuito Distrito Neon', place: 'Baía Leste · Ásia fictícia', pin: [139.69, 35.69], climate: { temp: 23, humidity: 78, label: '🌧️ Noite úmida' },
    desc: 'Cidade à noite: lua, estrelas, letreiros acesos e asfalto brilhando em ciano e rosa.' },
  { id: 'mossoro', name: 'Mossoró', icon: '🌵☀️', circuit: 'Mossoró', place: 'Mossoró-RN · Brasil', pin: [-37.34, -5.19], climate: { temp: 36, humidity: 34, label: '☀️ Sol forte do sertão' },
    desc: 'Avenidas largas, igreja branca com torre no centro, prédios baixos de telha vermelha, palmeiras e céu forte do sertão potiguar.' },
  { id: 'barcelona', name: 'Barcelona · Eixample', icon: '🏛️🌴', circuit: 'Circuito Eixample', place: 'Barcelona · Espanha', pin: [2.17, 41.39], climate: { temp: 26, humidity: 60, label: '🌤️ Mediterrâneo' },
    desc: 'Basílica monumental com torres e guindastes ao fundo, quarteirões de telhado de terracota, avenida arborizada e o Mediterrâneo ao lado.' },
  { id: 'monaco', name: 'Mônaco · Riviera', icon: '🛥️🏙️', circuit: 'Circuito Riviera de Mônaco', place: 'Mônaco · França · Riviera', pin: [7.42, 43.74], climate: { temp: 25, humidity: 64, label: '🌤️ Riviera' },
    desc: 'Circuito urbano apertado: prédios altos colados na pista, porto com iates, barreiras, zebras e um túnel curto.' },
  { id: 'canberra', name: 'Canberra · Lago', icon: '🦘🌳', circuit: 'Circuito Capital do Lago', place: 'Canberra · Austrália', pin: [149.13, -35.28], climate: { temp: 22, humidity: 48, label: '🌤️ Céu amplo' },
    desc: 'Capital australiana: avenidas largas arborizadas, lago brilhante, monumentos, colinas verdes e céu amplo.' },
];
const perfIndex = c => Math.round(120 + c.top * 1.05 + c.accel * 2.1 + c.power / Math.max(900, c.weight) * 260 + (c.grip - 0.9) * 180); // PP fictício

// ---------- estado salvo ----------
const save = JSON.parse(localStorage.getItem('asfaltoNeon') || '{}');
save.coins = save.coins ?? 250;
save.owned = save.owned || ['vetor'];
save.car = save.car || 'vetor';
save.color = save.color || COLORS[0];
save.name = save.name || '';
save.sound = save.sound !== false; // som ligado por padrão, preferência salva
save.map = MAPS.some(m => m.id === save.map) ? save.map : 'cidade';
save.difficulty = ['facil','normal','dificil'].includes(save.difficulty) ? save.difficulty : 'normal';
save.camera = ['chase','cockpit','hood'].includes(save.camera) ? save.camera : 'chase';
save.custom = save.custom || {};
save.custom.stripe = [0,1,2].includes(save.custom.stripe) ? save.custom.stripe : 1;
save.custom.wing = [0,1,2].includes(save.custom.wing) ? save.custom.wing : 1;
save.custom.wheels = [0,1,2,3].includes(save.custom.wheels) ? save.custom.wheels : 0;
save.custom.wing = [0,1,2,3].includes(save.custom.wing) ? save.custom.wing : 1;
// v7.0: XP/nível, código de jogador, amigos e configurações (tudo salvo no aparelho)
save.xp = Math.max(0, +save.xp || 0);
save.races = Math.max(0, +save.races || 0);
if (!/^AN-[A-Z0-9]{6}$/.test(save.playerCode || '')) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  save.playerCode = 'AN-' + Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}
save.friends = Array.isArray(save.friends) ? save.friends.filter(f => f && /^AN-[A-Z0-9]{6}$/.test(f.code)) : [];
save.settings = save.settings || {};
save.settings.hud = ['arcade','gt','minimal','none'].includes(save.settings.hud) ? save.settings.hud : 'arcade';
if (!save.settings.hudV11) { save.settings.hud = 'arcade'; save.settings.hudV11 = 1; } // v11: HUD arcade vira o padrão
save.settings.resolution = [144,240,360,480,720,1080,1440].includes(save.settings.resolution) ? save.settings.resolution : 1080;
save.settings.preset = ['basico','medio','alto','ultra'].includes(save.settings.preset) ? save.settings.preset : 'alto';
// níveis: XP acumulado pra chegar ao nível n (curva suave, recompensa ao subir)
function xpForLevel(n) { return Math.round(120 * Math.pow(Math.max(0, n - 1), 1.55)); }
function levelInfo(xp) {
  let level = 1;
  while (level < 100 && xp >= xpForLevel(level + 1)) level++;
  const cur = xpForLevel(level), next = xpForLevel(level + 1);
  return { level, into: xp - cur, span: Math.max(1, next - cur), next, pct: Math.min(100, (xp - cur) / Math.max(1, next - cur) * 100) };
}
let xpAwardedThisRace = false, lastXpHtml = '';
function awardRaceXP(place, total, mode) {
  if (xpAwardedThisRace) return '';
  xpAwardedThisRace = true;
  const before = levelInfo(save.xp).level;
  const posK = total > 1 ? (total - place) / (total - 1) : 0.5;
  let gain = Math.round(40 + posK * 110 + (place === 1 ? 35 : 0));
  if (mode === 'offline') gain = Math.round(gain * ({ facil: 0.8, normal: 1, dificil: 1.35 }[save.difficulty] || 1));
  if (mode === 'solo') gain = 45;
  if (mode === 'online') gain = Math.round(gain * 1.2);
  save.xp += gain; save.races++;
  const after = levelInfo(save.xp).level;
  let bonus = 0;
  if (after > before) { bonus = 250 * after; save.coins += bonus; }
  persist();
  lastXpHtml = `<div class="resXp">⭐ +${gain} XP · Nível ${after}</div>` +
    (after > before ? `<div class="resLevelUp">🎉 Você subiu pro nível ${after}! +${bonus.toLocaleString('pt-BR')} moedas de bônus</div>` : '');
  return lastXpHtml;
}
let currentMap = save.map; // mapa da partida (o do dono da sala vale pra todos)
let spritesReady = false; // vira true quando os sprites de carro são definidos
function persist() {
  localStorage.setItem('asfaltoNeon', JSON.stringify(save));
  $('coins').textContent = save.coins.toLocaleString('pt-BR');
  const sc = $('shopCoins'); if (sc) sc.textContent = save.coins.toLocaleString('pt-BR');
  updateTopbar();
}
// barra superior estilo GT: piloto, créditos, carro atual + índice, relógio
function updateTopbar() {
  const nm = $('tbName'); if (nm) nm.textContent = save.name || 'Piloto';
  const car = CARS.find(c => c.id === save.car) || CARS[0];
  const cn = $('tbCarName'); if (cn) cn.textContent = car.name;
  const cs = $('tbCarSpec'); if (cs) cs.textContent = `${car.top} km/h · acel. ${car.accel}`;
  const pp = $('tbPP'); if (pp) pp.textContent = 'PP ' + perfIndex(car);
  const img = $('tbCarImg'); if (img && spritesReady) img.src = carIconURL(save.car, save.color);
  const li = levelInfo(save.xp);
  const lv = $('tbLevel'); if (lv) lv.textContent = 'Nível ' + li.level;
  const xf = $('tbXpFill'); if (xf) xf.style.width = li.pct + '%';
}
function tickClock() {
  const el = $('tbClock'); if (!el) return;
  const d = new Date();
  el.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
tickClock(); setInterval(tickClock, 20000);
// v8.0: alteração de nome somente nas configurações (⚙️)

// ---------- garagem ----------
function renderGarage() {
  $('cars').innerHTML = CARS.map(c => {
    const owned = save.owned.includes(c.id);
    return `<div class="car ${save.car === c.id ? 'sel' : ''}" data-car="${c.id}">
      <img class="carIcon" data-icon-car="${c.id}" data-icon-color="${save.car === c.id ? save.color : c.color}" alt="">
      <div class="carInfo"><b>${c.name}</b><small>${c.kind} · PP ${perfIndex(c)}</small><small>${c.power} cv · ${c.weight.toLocaleString('pt-BR')} kg · Top ${c.top} km/h · acel. ${c.accel}</small>
      <span class="price">${owned ? (save.car === c.id ? '✅ Em uso' : 'Usar') : '🪙 ' + c.price.toLocaleString('pt-BR')}</span></div></div>`;
  }).join('');
  document.querySelectorAll('.car').forEach(el => el.onclick = () => {
    const car = CARS.find(c => c.id === el.dataset.car);
    if (!save.owned.includes(car.id)) {
      if (save.coins < car.price) return alert(`Faltam ${(car.price - save.coins).toLocaleString('pt-BR')} moedas para o ${car.name}.`);
      save.coins -= car.price; save.owned.push(car.id); sfxCoin();
    }
    save.car = car.id; persist(); renderGarage(); sendCar(); sfxClick();
  });
  $('colors').innerHTML = COLORS.map(c => `<div class="colorDot ${save.color === c ? 'sel' : ''}" data-color="${c}" style="background:${c}"></div>`).join('');
  const cr = $('customRow');
  if (cr) {
    const grp = (label, key, opts) => `<div class="custGrp"><span>${label}</span>${opts.map((o, i) => `<button class="custBtn ${save.custom[key] === i ? 'sel' : ''}" data-cust="${key}" data-val="${i}">${o}</button>`).join('')}</div>`;
    cr.innerHTML = grp('Faixa', 'stripe', ['Sem', 'Simples', 'Dupla']) + grp('Aerofólio', 'wing', ['Sem', 'Baixo', 'Normal', 'GT alto']) + grp('Rodas', 'wheels', ['Cromo', 'Preta', 'Colorida', 'Dourada']);
    cr.querySelectorAll('.custBtn').forEach(b => b.onclick = () => { save.custom[b.dataset.cust] = +b.dataset.val; persist(); renderGarage(); sfxClick(); });
  }
  const selCar = CARS.find(c => c.id === save.car) || CARS[0];
  const sn = $('selCarName'); if (sn) sn.textContent = selCar.name;
  const ss = $('selCarSpec'); if (ss) ss.textContent = `${selCar.kind} · PP ${perfIndex(selCar)} · ${selCar.power} cv · Top ${selCar.top} km/h`;
  fillCarIcons();
  const si = $('selCarImg'); if (si && spritesReady) si.src = carIconURL(save.car, save.color);
  document.querySelectorAll('.colorDot').forEach(el => el.onclick = () => { save.color = el.dataset.color; persist(); renderGarage(); sendCar(); sfxClick(); });
}
persist(); renderGarage();

// ---------- conexão (protocolo inalterado) ----------
const LAP_LEN = 4200, RACE_LAPS = 2; // v9.0: +1 volta (2 voltas no mesmo traçado)
let ws, myId = null, roomCode = null, isHost = false, lobbyPlayers = [], raceLength = LAP_LEN * RACE_LAPS, roomMap = null;
const rivals = new Map(); // id -> {name, progress, speed, lane, color, finished, place}
function connect() {
  // Na web/PWA/TWA o servidor é o próprio host da página. No app nativo
  // (Capacitor, arquivos locais), conecta no servidor público do jogo.
  const inNativeApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const proto = inNativeApp || location.protocol === 'https:' ? 'wss' : 'ws';
  const host = inNativeApp ? 'jog-de-carro.onrender.com' : location.host;
  ws = new WebSocket(`${proto}://${host}`);
  ws.onopen = () => { $('connStatus').textContent = '✅ Conectado ao servidor.'; sendHello(); };
  ws.onclose = () => { $('connStatus').textContent = '❌ Desconectado. Recarregue a página.'; };
  ws.onmessage = ev => handle(JSON.parse(ev.data));
}
connect();
function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function sendCar() { if (roomCode) send({ type: 'set_car', car: save.car, color: save.color }); }

function createRoom() { save.name = save.name || 'Piloto'; persist(); send({ type: 'create_room', name: save.name, car: save.car, color: save.color, map: save.map }); }
function joinRoom(code) { save.name = save.name || 'Piloto'; persist(); send({ type: 'join_room', code: (code || '').trim(), name: save.name, car: save.car, color: save.color }); }
$('createBtn').onclick = createRoom;
$('joinBtn').onclick = () => joinRoom($('code').value);
$('createGroupBtn').onclick = createRoom;
$('joinGroupBtn').onclick = () => joinRoom($('groupCode').value);

// ---------- abas da tela de início ----------
function showTab(name) {
  document.querySelectorAll('#tabs .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.tabPage').forEach(pg => pg.classList.toggle('active', pg.id === 'page-' + name));
  if (name === 'carros') fillCarIcons();
  if (name === 'loja') renderShop();
}
document.querySelectorAll('#tabs .tab').forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));

// ---------- escolha de mapa ----------
// mapa-múndi estilizado (continentes simplificados desenhados por código,
// arte original) com pinos nos 3 circuitos fictícios + cartão do circuito.
// Continentes reconhecíveis em coordenadas reais (lon/lat, projeção
// equirretangular desenhada por código — sem copiar imagem de mapa nenhum).
// Pinos idem: cada circuito no lugar real do planeta.
const WORLD_LAND = [
  [[-168,66],[-140,70],[-125,71],[-110,68],[-95,69],[-85,66],[-80,62],[-65,50],[-55,47],[-65,44],[-70,42],[-74,39],[-76,35],[-80,32],[-81,26],[-84,30],[-89,29],[-94,29],[-97,26],[-97,22],[-94,18],[-90,21],[-87,21],[-88,16],[-83,9],[-79,9],[-83,15],[-90,14],[-95,16],[-102,18],[-105,20],[-110,24],[-114,29],[-117,33],[-122,37],[-124,46],[-130,54],[-145,60],[-158,58],[-165,60]], // América do Norte
  [[-58,64],[-44,60],[-32,68],[-22,70],[-30,80],[-55,76],[-58,68]], // Groenlândia
  [[-79,9],[-72,12],[-64,10],[-52,5],[-44,-3],[-35,-8],[-39,-15],[-40,-22],[-48,-26],[-52,-33],[-58,-39],[-62,-41],[-65,-45],[-67,-50],[-68,-55],[-71,-54],[-73,-44],[-73,-37],[-71,-30],[-70,-20],[-75,-15],[-79,-8],[-80,-4],[-77,4]], // América do Sul (Mossoró fica na protuberância do RN)
  [[-9,37],[-2,37],[0,39],[3,42],[7,44],[10,44],[12,42],[14,42],[16,40],[18,40],[16,39],[15,38],[16,38],[13,41],[10,44],[13,45],[14,45],[19,42],[23,40],[23,37],[26,38],[28,41],[30,42],[28,45],[30,50],[28,55],[24,58],[21,60],[25,60],[30,60],[28,66],[20,70],[12,65],[5,60],[5,58],[8,57],[8,55],[5,53],[0,51],[-2,50],[-5,48],[-2,44],[-9,43]], // Europa (Iberia, Itália, Grécia, Escandinávia)
  [[-5,50],[-3,53],[-5,55],[-3,58],[-1,57],[1,53],[1,51]], // Ilhas Britânicas
  [[-6,35],[10,37],[20,32],[30,31],[34,28],[38,22],[43,12],[51,12],[48,5],[40,-5],[39,-15],[36,-22],[32,-28],[26,-34],[19,-35],[17,-28],[14,-18],[13,-10],[9,-1],[9,4],[-8,5],[-13,8],[-17,15],[-16,24],[-10,31]], // África
  [[30,36],[36,36],[42,38],[48,30],[56,27],[61,25],[66,25],[72,20],[76,10],[80,13],[84,19],[88,22],[92,16],[98,10],[100,6],[103,2],[104,8],[107,12],[109,15],[106,20],[110,20],[114,22],[118,25],[122,30],[122,37],[127,40],[130,42],[135,45],[140,50],[142,55],[150,60],[160,65],[170,66],[178,66],[170,70],[150,72],[130,72],[110,74],[90,75],[70,72],[55,69],[45,68],[35,65],[30,60],[28,50],[30,42]], // Ásia
  [[130,31],[133,34],[137,35],[140,36],[141,40],[142,44],[140,42],[139,38],[136,35],[132,33]], // Japão
  [[95,5],[104,0],[110,-3],[119,-2],[126,-1],[131,-3],[136,-2],[141,-3],[146,-6],[150,-9],[147,-9],[142,-8],[136,-7],[131,-8],[126,-9],[119,-9],[112,-7],[105,-6],[98,2]], // Indonésia/Nova Guiné simplificado
  [[113,-22],[114,-28],[115,-34],[118,-35],[124,-33],[130,-32],[133,-32],[136,-35],[138,-36],[140,-38],[145,-38],[150,-37],[153,-32],[153,-27],[151,-24],[149,-20],[146,-19],[143,-15],[142,-11],[142,-17],[140,-18],[136,-15],[136,-12],[132,-11],[130,-13],[126,-14],[122,-17],[118,-20],[114,-22]], // Austrália (Canberra no sudeste)
  [[167,-46],[172,-41],[174,-37],[176,-38],[174,-41],[169,-46]], // Nova Zelândia
];
const lonLatXY = ([lon, lat]) => [(lon + 180) / 360 * 100, (90 - lat) / 180 * 100]; // % no mapa
const landPath = pts => pts.map(([lon, lat], i) => {
  const [x, y] = lonLatXY([lon, lat]);
  return (i === 0 ? 'M' : 'L') + (x * 10).toFixed(1) + ',' + (y * 5).toFixed(1);
}).join(' ') + ' Z';
let worldBuilt = false;
function trackOutlinePath(w, h) {
  let pts; try { pts = trackPts; } catch (e) { pts = null; }
  if (!pts || !pts.length) return 'M20,90 L120,20 L280,60 L200,95 Z';
  // traçado real da pista (trackPts) desenhado como contorno do circuito
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const pt of pts) { minX = Math.min(minX, pt.x); maxX = Math.max(maxX, pt.x); minY = Math.min(minY, pt.y); maxY = Math.max(maxY, pt.y); }
  const pad = 16, k = Math.min((w - pad * 2) / (maxX - minX || 1), (h - pad * 2) / (maxY - minY || 1));
  const ox = (w - (maxX - minX) * k) / 2, oy = (h - (maxY - minY) * k) / 2;
  let d = '';
  for (let i = 0; i < pts.length; i += 4) {
    const pt = pts[i];
    d += (i === 0 ? 'M' : 'L') + (ox + (pt.x - minX) * k).toFixed(1) + ',' + (h - oy - (pt.y - minY) * k).toFixed(1);
  }
  return d;
}
function renderMaps() {
  const wm = $('worldMap');
  if (wm && !worldBuilt) {
    worldBuilt = true;
    const grid = Array.from({ length: 9 }, (_, i) =>
      `<line x1="${(i + 1) * 100}" y1="0" x2="${(i + 1) * 100}" y2="500"/><line x1="0" y1="${(i + 1) * 50}" x2="1000" y2="${(i + 1) * 50}"/>`).join('');
    wm.innerHTML = `<div id="worldInner"><svg viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
      <g stroke="rgba(140,190,235,.16)" stroke-width="1">${grid}</g>
      ${WORLD_LAND.map(pts => `<path d="${landPath(pts)}" fill="rgba(96,150,196,.55)" stroke="rgba(190,225,255,.75)" stroke-width="2" stroke-linejoin="round"/>`).join('')}
    </svg>` + MAPS.map(m => { const [px, py] = lonLatXY(m.pin); return `
      <button class="mapPin" data-map="${m.id}" style="left:${px}%;top:${py}%" aria-label="${esc(m.circuit)}">
        <span class="pinName">${esc(m.circuit.replace('Circuito ', ''))}</span><span class="pinDot"></span>
      </button>`; }).join('') + '</div>';
    wm.querySelectorAll('.mapPin').forEach(el => { el.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); selectMap(el.dataset.map); }; el.addEventListener('pointerup', ev => { ev.stopPropagation(); }); });
  }
  if (wm) wm.querySelectorAll('.mapPin').forEach(el => el.classList.toggle('sel', el.dataset.map === currentMap));
  const wi = $('worldInner'); // zoom suave no pino selecionado (lugar real)
  if (wi) { const sel = MAPS.find(x => x.id === currentMap); const [zx, zy] = sel ? lonLatXY(sel.pin) : [50, 50];
    wi.style.transformOrigin = zx + '% ' + zy + '%'; wi.style.transform = 'scale(1.5)'; }
  const m = MAPS.find(x => x.id === currentMap) || MAPS[0];
  const cc = $('circuitCard');
  if (cc) {
    const canRace = !roomCode || isHost;
    cc.innerHTML = `
      <div class="ccKicker">${m.icon} Circuito selecionado</div>
      <h3>${esc(m.circuit)}</h3>
      <div class="ccPlace">${esc(m.place)}</div>
      <svg class="ccTrack" viewBox="0 0 300 110" aria-hidden="true">
        <path d="${trackOutlinePath(300, 110)}" fill="none" stroke="rgba(255,255,255,.92)" stroke-width="5" stroke-linecap="round"/>
        <path d="${trackOutlinePath(300, 110)}" fill="none" stroke="#26304a" stroke-width="2.4" stroke-linecap="round"/>
      </svg>
      <div class="ccStats">
        <div><b>${(raceLength / 1000).toFixed(1).replace('.', ',')} km</b><small>Distância</small></div>
        <div><b>${RACE_LAPS}</b><small>Voltas</small></div>
        <div><b>6</b><small>Curvas</small></div>
        <div><b>8</b><small>Pilotos</small></div>
      </div>
      <p>${esc(m.desc)}</p>
      ${m.climate ? `<div class="ccClimate">${esc(m.climate.label)} · 🌡️ ${m.climate.temp}°C · 💧 umidade ${m.climate.humidity}% <small>(clima dinâmico na corrida: hora, nuvens, névoa e chuva leve mudam a luz e o asfalto)</small></div>` : ''}
      <div class="ccNav"><button id="mapPrev" aria-label="Circuito anterior">‹</button><span>${MAPS.indexOf(m) + 1} / ${MAPS.length}</span><button id="mapNext" aria-label="Próximo circuito">›</button></div>
      <button id="mapRaceBtn" ${canRace ? '' : 'disabled'}>${roomCode ? (isHost ? '🏁 INICIAR NESTE CIRCUITO' : 'Aguardando o dono iniciar…') : '🏁 CORRER OFFLINE AQUI'}</button>`;
    const stepMap = d => { const i = MAPS.findIndex(x => x.id === currentMap); selectMap(MAPS[(i + d + MAPS.length) % MAPS.length].id); };
    const pv = $('mapPrev'), nx = $('mapNext');
    if (pv) pv.onclick = () => stepMap(-1);
    if (nx) nx.onclick = () => stepMap(1);
    const btn = $('mapRaceBtn');
    if (btn) btn.onclick = () => {
      sfxClick();
      if (roomCode) { if (isHost) send({ type: 'start_race' }); }
      else startOffline();
    };
  }
  $('mapHint').textContent = !roomCode
    ? 'Toque num pino do mapa-múndi pra escolher o circuito. Ao criar a sala, ele vale pra corrida de todo mundo.'
    : isHost ? 'Você é o dono da sala: o circuito que escolher aqui vale pra corrida de todos.'
             : 'O circuito da partida é escolhido pelo dono da sala. Você está vendo o circuito atual.';
  if (spritesReady) fillCarIcons();
}
function selectMap(id) {
  if (!MAPS.some(m => m.id === id)) return;
  if (roomCode && !isHost) { $('mapHint').textContent = '🔒 Só o dono da sala troca o circuito — você está vendo o circuito atual da partida.'; return; }
  save.map = id; currentMap = id; persist(); renderMaps(); sfxClick();
  if (roomCode && isHost) send({ type: 'set_map', map: id });
}
renderMaps(); fillCarIcons();

// ---------- loja de moedas (frente pronta; pagamento ainda NÃO ativado) ----------
const COIN_PACKS = [
  { id: 'pack-1000',  coins: 1000,  priceBRL: 4.99,  tag: '' },
  { id: 'pack-5500',  coins: 5500,  priceBRL: 19.99, tag: '⭐ Popular' },
  { id: 'pack-15000', coins: 15000, priceBRL: 44.99, tag: '🔥 Melhor custo' },
  { id: 'pack-40000', coins: 40000, priceBRL: 99.99, tag: '👑 Pra zerar a garagem' },
];
const fmtBRL = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
// PLATAFORMA DE VENDA — flag simples para as lojas de aplicativos.
// Nas versões da Play Store/App Store, moedas virtuais SÓ podem ser vendidas
// pelo sistema oficial da loja (Google Play Billing / Apple IAP, taxa de
// 15-30%): Mercado Pago vale apenas na versão web/PWA. O empacotamento das
// lojas marca a plataforma via ?platform=play|appstore, via Capacitor
// (window.Capacitor) ou via TWA (document.referrer android-app://...).
const STORE_PLATFORM = (() => {
  const q = new URLSearchParams(location.search).get('platform');
  if (q === 'play' || q === 'appstore') return q;
  if (window.Capacitor && window.Capacitor.getPlatform) {
    const cp = window.Capacitor.getPlatform();
    if (cp === 'android') return 'play';
    if (cp === 'ios') return 'appstore';
  }
  if (document.referrer.startsWith('android-app://')) return 'play';
  return 'web';
})();
const IN_STORE_APP = STORE_PLATFORM !== 'web';
function renderShop() {
  const hint = $('shopHint');
  if (hint && IN_STORE_APP) hint.innerHTML = 'As moedas compradas servem pra comprar os carros da aba 🚗 Carros. Nesta versão, a compra é feita pelo sistema oficial da loja do seu aparelho — <b>em breve</b>. Nenhum dado de cartão é pedido dentro do jogo.';
  const sc = $('shopCoins'); if (sc) sc.textContent = save.coins.toLocaleString('pt-BR');
  $('packs').innerHTML = COIN_PACKS.map(p => `
    <div class="pack">
      ${p.tag ? `<span class="packTag">${p.tag}</span>` : ''}
      <div class="packCoins">🪙 ${p.coins.toLocaleString('pt-BR')}</div>
      <div class="packName">moedas</div>
      <button class="primary buyBtn" data-pack="${p.id}">Comprar · ${fmtBRL(p.priceBRL)}</button>
    </div>`).join('');
  document.querySelectorAll('.buyBtn').forEach(b => b.onclick = () => startCheckout(COIN_PACKS.find(p => p.id === b.dataset.pack)));
}
// CHECKOUT — integração futura com Mercado Pago (Pix/cartão), ainda não ativada.
// Quando a conta de pagamentos do Halano estiver conectada, o fluxo será:
//   1. Cliente chama o SERVIDOR (ex.: POST /api/checkout { packId }) — nunca o
//      Mercado Pago direto do navegador, e nunca coletando cartão no jogo.
//   2. Servidor cria a preferência de pagamento com a credencial secreta
//      (variável de ambiente no Render, fora do código) e devolve o link de
//      pagamento (init_point) do Checkout Pro.
//   3. Jogador paga na página do Mercado Pago (Pix ou cartão).
//   4. Servidor recebe a notificação (webhook), confirma o pagamento na API e
//      SÓ ENTÃO credita as moedas (idealmente numa conta do jogador no servidor).
// Até lá: nenhum botão credita moedas nem simula compra aprovada.
function startCheckout(pack) {
  const msg = $('shopMsg');
  msg.classList.remove('hidden');
  if (IN_STORE_APP) {
    // Versão de loja: aqui entrará Google Play Billing (Android) ou
    // Apple IAP (iOS) com os produtos cadastrados no console da loja.
    // Nunca direcionar para pagamento externo (Mercado Pago/Pix) daqui:
    // as lojas proíbem e podem remover o app.
    msg.innerHTML = `🛒 O pacote de <b>🪙 ${pack.coins.toLocaleString('pt-BR')} moedas</b> estará disponível em breve pelo sistema de compras oficial da loja. Por enquanto, dá pra ganhar moedas correndo: 1º lugar paga 800! 🏁`;
  } else {
    msg.innerHTML = `🛒 O pacote de <b>🪙 ${pack.coins.toLocaleString('pt-BR')} moedas</b> por <b>${fmtBRL(pack.priceBRL)}</b> ainda não pode ser comprado: falta conectar a conta de pagamentos do Halano (Mercado Pago) pra receber via Pix ou cartão. Assim que estiver ativa, a compra abre aqui — sem pedir dado de cartão dentro do jogo. Por enquanto, dá pra ganhar moedas correndo: 1º lugar paga 800! 🏁`;
  }
  sfxClick();
}
renderShop();
$('startBtn').onclick = () => send({ type: 'start_race' });
$('soloBtn').onclick = () => startSolo();
$('offlineBtn').onclick = () => startOffline();
function renderDifficulty() {
  document.querySelectorAll('.diffBtn').forEach(b => {
    b.classList.toggle('sel', b.dataset.diff === save.difficulty);
    b.onclick = () => { save.difficulty = b.dataset.diff; persist(); renderDifficulty(); sfxClick(); };
  });
}
renderDifficulty();
$('leaveBtn').onclick = () => send({ type: 'leave_room' });

function chatLine(html, cls) { const d = document.createElement('div'); if (cls) d.className = cls; d.innerHTML = html; $('chatLog').appendChild(d); $('chatLog').scrollTop = 1e9; }
function sendChat() {
  const text = $('chatInput').value.trim(); if (!text) return;
  const target = $('chatTarget').value;
  if (target === 'group') send({ type: 'chat_group', text });
  else send({ type: 'chat_dm', toId: +target, text });
  $('chatInput').value = '';
}
$('chatSend').onclick = sendChat;
$('chatInput').addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });

function handle(m) {
  if (m.type === 'welcome') myId = m.id;
  else if (m.type === 'error') alert(m.message);
  else if (m.type === 'joined') {
    roomCode = m.code; isHost = m.host; raceLength = m.raceLength || LAP_LEN * (m.laps || RACE_LAPS);
    if (m.map) { roomMap = m.map; currentMap = m.map; }
    showTab('jogar'); $('menuCard').classList.add('hidden'); $('lobbyCard').classList.remove('hidden'); $('chatCard').classList.remove('hidden');
    $('roomCode').textContent = m.code;
    $('friendsStatus').innerHTML = `Você está no grupo <b>${esc(m.code)}</b>${isHost ? ' (você é o dono 👑)' : ''}. Mande o código pros amigos entrarem e converse abaixo.`;
    renderMaps(); draw(false);
    if (pendingInviteCode) { send({ type: 'race_invite', toCode: pendingInviteCode, roomCode: m.code }); pendingInviteCode = null; }
    chatLine(`Você entrou na sala <b>${m.code}</b>.`, 'sys');
  } else if (m.type === 'left') {
    roomCode = null; roomMap = null; currentMap = save.map; exitRaceMode(); engineStop(); setMusicMode('menu');
    $('lobbyCard').classList.add('hidden'); $('chatCard').classList.add('hidden'); $('menuCard').classList.remove('hidden');
    $('friendsStatus').textContent = 'Você ainda não está em um grupo.';
    renderMaps(); draw(false);
  } else if (m.type === 'lobby') {
    lobbyPlayers = m.players;
    if (m.map && m.map !== currentMap) { roomMap = m.map; currentMap = m.map; renderMaps(); if (!racing && !countdownOn) draw(false); }
    else if (m.map) roomMap = m.map;
    $('players').innerHTML = m.players.map(p => { const pc = CARS.find(c => c.id === p.car); return `<li><span class="playerWho"><img class="playerCarIcon" data-icon-car="${esc(p.car)}" data-icon-color="${esc(p.color)}" alt=""><span>${esc(p.name)}${p.id === myId ? ' (você)' : ''}<small>${pc ? esc(pc.name) : ''}</small></span></span><span>${p.host ? '👑 dono' : ''}</span></li>`; }).join('');
    fillCarIcons();
    $('startBtn').classList.toggle('hidden', !isHost || m.racing);
    $('waitHost').classList.toggle('hidden', isHost || m.racing);
    const sel = $('chatTarget'); const cur = sel.value;
    sel.innerHTML = '<option value="group">Grupo da sala</option>' + m.players.filter(p => p.id !== myId).map(p => `<option value="${p.id}">DM: ${esc(p.name)}</option>`).join('');
    sel.value = [...sel.options].some(o => o.value === cur) ? cur : 'group';
  } else if (m.type === 'system') chatLine(esc(m.text), 'sys');
  else if (m.type === 'chat_group') chatLine(`<b>${esc(m.from)}:</b> ${esc(m.text)}`);
  else if (m.type === 'chat_dm') chatLine(m.mine ? `<b>Você → ${esc(m.to)}:</b> ${esc(m.text)}` : `<b>DM de ${esc(m.from)}:</b> ${esc(m.text)}`, 'dm');
  else if (m.type === 'presence') { for (const pl of m.players || []) presence.set(pl.code, pl); renderFriends(); }
  else if (m.type === 'presence_update') { presence.set(m.player.code, m.player); renderFriends(); }
  else if (m.type === 'friend_request') showFriendRequest(m);
  else if (m.type === 'friend_accepted') {
    if (!save.friends.some(f => f.code === m.fromCode)) save.friends.push({ code: m.fromCode, name: m.fromName });
    else save.friends.find(f => f.code === m.fromCode).name = m.fromName;
    persist(); sendHello(); renderFriends();
    $('friendMsg').textContent = `🎉 ${m.fromName} agora é seu amigo!`;
  }
  else if (m.type === 'race_invite') showRaceInvite(m);
  else if (m.type === 'dm_code') receiveFriendDm(m);
  else if (m.type === 'race_countdown') { if (m.map) { currentMap = m.map; renderMaps(); } if (m.raceLength) raceLength = m.raceLength; startCountdown(m.seconds); }
  else if (m.type === 'race_start') { if (m.map) currentMap = m.map; beginRace(); }
  else if (m.type === 'race_state') { for (const p of m.players) if (p.id !== myId) rivals.set(p.id, p); }
  else if (m.type === 'player_finished') chatLine(`🏁 ${esc(m.name)} terminou em ${m.place}º!`, 'sys');
  else if (m.type === 'race_results') showResults(m.results);
}

// ---------- canvas / tela cheia horizontal ----------
const canvas = $('game'), ctx = canvas.getContext('2d');
// Desempenho: DPR com teto menor no celular e escala adaptativa — se o fps
// cair durante a corrida, a resolução interna do canvas diminui sozinha
// (o tamanho na tela continua o mesmo) até o jogo voltar a ficar fluido.
const isCoarse = () => matchMedia('(pointer:coarse)').matches;
// Qualidade adaptativa: no celular começa em qualidade MÉDIA (DPR ≤1.25 e
// escala 0.85) pra largar fluida; se sobrar fps ela sobe, se travar cai rápido.
let perfScale = isCoarse() ? 0.85 : 1, frameEmaMs = 16, frameCount = 0, goodFrames = 0;
function resize() {
  if (window.Race3D && Race3D.supported) Race3D.resize();
  // v7.0: resolução escolhida nas configurações (144p…Full HD+) manda na
  // escala interna; a qualidade adaptativa só reduz se o fps cair.
  const resH = (save.settings && save.settings.resolution) || 1080;
  // v8.0: resolução DE VERDADE — altura interna do canvas é exatamente a
  // escolhida (144p…Full HD+); a qualidade adaptativa não reduz mais o tamanho.
  const ch = Math.max(1, canvas.clientHeight || innerHeight);
  const h = resH, w = Math.max(2, Math.round((canvas.clientWidth || innerWidth) * resH / ch));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  if (!racing && !countdownOn) draw();
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 60));
document.addEventListener('fullscreenchange', () => setTimeout(resize, 60));

async function enterRaceMode() {
  document.body.classList.add('racing');
  resize();
  const wrap = $('gameWrap');
  try {
    if (!document.fullscreenElement && wrap.requestFullscreen) await wrap.requestFullscreen({ navigationUI: 'hide' }).catch(() => wrap.requestFullscreen());
  } catch (e) { /* iPhone/Safari: fica no modo fixo 100dvh via CSS */ }
  try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch (e) { /* sem suporte: aviso de girar cobre */ }
  setTimeout(resize, 80);
}
function exitRaceMode() {
  document.body.classList.remove('racing');
  document.body.classList.remove('racing3d');
  if (!matchMedia('(pointer:coarse)').matches) { // desktop: sai da tela cheia; celular: menu continua horizontal em tela cheia
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  }
  setTimeout(resize, 80);
  startMenuLoop(podiumMode);
}
$('fsBtn').onclick = () => enterRaceMode();
// câmera: chase -> cockpit -> capô (botão 📷 ou tecla C), preferência salva
const CAM_MODES = ['chase', 'cockpit', 'hood'];
const CAM_LABELS = { chase: '📷 Câmera atrás', cockpit: '📷 Cockpit', hood: '📷 Capô' };
function cycleCamera() {
  save.camera = CAM_MODES[(CAM_MODES.indexOf(save.camera) + 1) % CAM_MODES.length];
  persist(); sfxClick();
  spawnPopup(CAM_LABELS[save.camera], '#ffffff');
}
$('camBtn').onclick = cycleCamera;
addEventListener('keydown', e => { if (e.key.toLowerCase() === 'c' && (racing || countdownOn)) cycleCamera(); });

// ---------- controles ----------
const keys = {};
addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; if (['arrowup','arrowdown',' '].includes(e.key.toLowerCase())) e.preventDefault(); });
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
const touch = { left: false, right: false, brake: false, nitro: false };
for (const [id, k] of [['btnLeft','left'],['btnRight','right'],['btnBrake','brake'],['btnNitro','nitro']]) {
  const el = $(id);
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture && e.pointerId !== undefined && el.setPointerCapture(e.pointerId); touch[k] = true; el.classList.add('on'); });
  const off = () => { touch[k] = false; el.classList.remove('on'); };
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('contextmenu', e => e.preventDefault());
}

let racing = false, countdownOn = false, brakingNow = false, soloMode = false, offlineMode = false;
let finishing = false; // v7: desaceleração pós-chegada (sem frame congelado até o pódio)
let bots = [], obstacles = [], nitroPickups = [], jumpT = 0, crashCooldownUntil = 0;
let sparkBurst3d = null; // impacto recente pro renderizador 3D soltar faíscas no ponto certo
const LANE_MAX = 2.2;    // pista larga (v4.0): 5 faixas, lane vai de -2.2 a 2.2
const me = { progress: 0, speed: 0, lane: 0, nitro: 50, tilt: 0, steerVel: 0, latVel: 0, yaw: 0, yawVel: 0, gear: 1, rpm: 0.24, pitch: 0, roll: 0, jumpH: 0, jumpVy: 0, slip: 0, throttle: 0 };
let traffic = [], lastT = 0, sendTimer = 0, finishedSent = false;
// ---------- v11.0 gameplay arcade: score, manobras, derrubadas, slow-motion ----------
// Estilo recriado com identidade própria (sem copiar marca/HUD de nenhum jogo).
const arcade = { score: 0, takedowns: 0, mult: 1, boostChain: 0, slowmo: 0, slowmoKind: '',
  damage: 0, invulnUntil: 0, driftTime: 0, airTime: 0, oncomingTime: 0, slipTime: 0,
  lastTrickAt: {}, bannerUntil: 0 };
function resetArcade() {
  arcade.score = 0; arcade.takedowns = 0; arcade.mult = 1; arcade.boostChain = 0;
  arcade.slowmo = 0; arcade.slowmoKind = ''; arcade.damage = 0; arcade.invulnUntil = 0;
  arcade.driftTime = 0; arcade.airTime = 0; arcade.oncomingTime = 0; arcade.slipTime = 0;
  arcade.lastTrickAt = {}; arcade.bannerUntil = 0;
  const b = $('arcadeBanner'); if (b) b.classList.add('hidden');
  const dv = $('damageVignette'); if (dv) dv.classList.add('hidden');
}
function arcadeBanner(txt, color) {
  const b = $('arcadeBanner'); if (!b) return;
  b.textContent = txt; b.style.color = color || '#fff';
  b.classList.remove('hidden', 'pop'); void b.offsetWidth; b.classList.add('pop');
  arcade.bannerUntil = performance.now() + 1500;
}
function awardTrick(key, label, pts, boost, cooldownMs) {
  const now = performance.now();
  if (cooldownMs && now - (arcade.lastTrickAt[key] || 0) < cooldownMs) return false;
  arcade.lastTrickAt[key] = now;
  const gained = Math.round(pts * arcade.mult);
  arcade.score += gained;
  me.nitro = Math.min(100, me.nitro + boost);
  spawnPopup(`${label} +${gained}`, '#f0ead8');
  return true;
}
function startSlowmo(sec, kind) { arcade.slowmo = Math.max(arcade.slowmo, sec); arcade.slowmoKind = kind; }
// derrubada: rival capota (visual + respawn atrás); online é só visual local
function takedownRival(r, type, byPlayer) {
  if (!r || r.wreckedUntil && performance.now() < r.wreckedUntil) return false;
  r.wreckedUntil = performance.now() + 2400;
  r.wreckSpin = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 3);
  r.speed = Math.min(r.speed || 0, 60);
  r.yawVel = (r.yawVel || 0) + r.wreckSpin * 0.35;
  r._yawVel = (r._yawVel || 0) + r.wreckSpin * 0.35;
  sparkBurst3d = { lane: clamp((r.lane - me.lane) * 0.6, -1, 1), strength: 1 };
  if (byPlayer) {
    arcade.takedowns++;
    const base = type === 'parede' ? 600 : type === 'transito' ? 700 : 500;
    const gained = Math.round(base * arcade.mult);
    arcade.score += gained;
    me.nitro = Math.min(100, me.nitro + 34);
    startSlowmo(0.85, 'takedown');
    arcadeBanner(`DERRUBADA! +${gained}`, '#f2f3f4');
    spawnPopup(type === 'parede' ? 'NA PAREDE!' : type === 'transito' ? 'NO TRÂNSITO!' : 'IMPACTO DIRETO!', '#e8e2d4');
    sfxCrash(1); setTimeout(sfxCoin, 180);
    shake = Math.min(1, shake + 0.55);
  } else if (Math.abs(r.progress - me.progress) < 160) {
    spawnPopup(`💥 ${r.name || 'Rival'} foi derrubado!`, '#ffb74d');
  }
  return true;
}
// batida forte do jogador: câmera lenta + respawn rápido (sem game over)
function playerImpact(strength) {
  const now = performance.now();
  if (now < arcade.invulnUntil || finishing || !racing) return false;
  arcade.invulnUntil = now + 2600;
  arcade.damage++;
  arcade.mult = 1; arcade.boostChain = 0;
  startSlowmo(1.0, 'impact');
  arcadeBanner('TEMPO DE IMPACTO', '#e8d8d4');
  const dv = $('damageVignette'); if (dv) dv.classList.remove('hidden');
  setTimeout(() => { const d2 = $('damageVignette'); if (d2) d2.classList.add('hidden'); }, 1600);
  shake = 1;
  sparkBurst3d = { lane: 0, strength: 1 };
  sfxCrash(1);
  me.speed = Math.min(me.speed, 48);
  me.progress = Math.max(0, me.progress - 16);
  me.lane = clamp(me.lane * 0.3, -0.6, 0.6); me.latVel = 0; me.yawVel = 0; me.yaw = 0;
  me.nitro = Math.max(18, me.nitro * 0.5);
  return true;
}
window.AsfaltoArcade = { arcade, awardTrick, takedownRival, playerImpact, resetArcade };
let raceStartAt = 0, raceElapsed = 0, shake = 0, fovKick = 0;
let countdownStartAt = 0, countdownTotal = 3, lastPlace = 1, lastLap = 1, lastPopupAt = 0, lastFireworkAt = 0, coolShown = false, wasDrifting = false;
const particles = [], popups = [];

const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// ---------- utilidades de cor ----------
function shade(hex, amt) { // amt -1..1
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round(r + (t - r) * p); g = Math.round(g + (t - g) * p); b = Math.round(b + (t - b) * p);
  return `rgb(${r},${g},${b})`;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- traçado da pista: retas longas + curvas espaçadas ----------
// Mesmo traçado nos 2 mapas. Curvas bem definidas (entrada/saída suaves),
// resto é reta pra acelerar. A geometria (heading/x/y) é pré-computada e
// alimenta o desenho da pista, a força centrífuga, as setas e o minimapa.
const TRACK_LEN = LAP_LEN; // metros de UMA volta; a corrida repete o traçado (2 voltas)
const TRACK_CURVES = [ // [início, fim, direção (+1 direita / -1 esquerda), curvatura rad/m] — v9: mais fechadas e variadas
  [520, 840, 1, 0.0042],
  [1080, 1380, -1, 0.0046],
  [1620, 1980, 1, 0.0052],
  [2240, 2540, -1, 0.0044],
  [2820, 3140, 1, 0.0048],
  [3440, 3760, -1, 0.0042],
];
const lapPos = s => ((s % LAP_LEN) + LAP_LEN) % LAP_LEN; // posição dentro da volta
const lapOf = s => clamp(Math.floor(Math.max(0, s) / LAP_LEN) + 1, 1, RACE_LAPS);
const smooth01 = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
function curvatureAt(s) { // s em metros da corrida (repete a cada volta)
  const m = lapPos(s);
  let k = 0;
  for (const [a, b, dir, peak] of TRACK_CURVES)
    if (m > a - 90 && m < b + 90) k += dir * peak * smooth01((m - a) / 90) * smooth01((b - m) / 90);
  return k;
}
const trackPts = []; // {x, y, h} a cada 10 m do traçado desenhado
{
  let x = 0, y = 0, h = 0;
  for (let m = 0; m <= TRACK_LEN; m += 10) {
    trackPts.push({ x, y, h });
    const k = curvatureAt(m);
    h += k * 10; x += Math.sin(h) * 10; y += Math.cos(h) * 10;
  }
}
function trackPoint(s, out) { // s em metros da corrida → ponto do traçado (volta atual)
  const m = lapPos(s);
  const i = Math.min(trackPts.length - 2, Math.floor(m / 10)), f = m / 10 - i;
  const a = trackPts[i], b = trackPts[i + 1];
  out.x = a.x + (b.x - a.x) * f; out.y = a.y + (b.y - a.y) * f; out.h = a.h + (b.h - a.h) * f;
  return out;
}
const _tp0 = {}, _tp1 = {};
function lateralAhead(s, dist) { // desvio lateral (m) do traçado a `dist` metros à frente
  // integra a curvatura (funciona atravessando a linha de largada entre voltas)
  let h = 0, x = 0, y = 0; const step = 10;
  for (let d = 0; d < dist; d += step) { h += curvatureAt(s + d) * step; x += Math.sin(h) * step; y += Math.cos(h) * step; }
  return x;
}

// ---------- obstáculos + nitro na pista (determinísticos por mapa) ----------
// Mesma seed em todo cliente: no multiplayer todos veem os mesmos itens nas
// mesmas posições, sem tráfego extra no protocolo. Coleta/choque são locais.
function seededRng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const OBSTACLE_TYPES = ['cone', 'barrel', 'crate', 'barrier', 'cone', 'ramp'];
function buildTrackItems() {
  const seedBase = { costa: 1337, neon: 7331, mossoro: 2024, barcelona: 8080, monaco: 1616, canberra: 5555 }[currentMap] || 4242;
  const rnd = seededRng(seedBase + raceLength);
  obstacles = []; nitroPickups = [];
  for (let at = 380; at < raceLength - 260; at += 165 + rnd() * 115) {
    if (lapPos(at) < 200 || lapPos(at) > LAP_LEN - 220) continue; // nada colado na linha de largada/chegada
    obstacles.push({ at: Math.round(at), lane: (rnd() * 2 - 1) * 1.75, type: OBSTACLE_TYPES[Math.floor(rnd() * OBSTACLE_TYPES.length)], hit: false, seed: Math.floor(rnd() * 997) });
  }
  for (let at = 300; at < raceLength - 180; at += 230 + rnd() * 150) {
    if (lapPos(at) < 160 || lapPos(at) > LAP_LEN - 180) continue;
    nitroPickups.push({ at: Math.round(at), lane: (rnd() * 2 - 1) * 1.85, taken: false, seed: Math.floor(rnd() * 997) });
  }
}

// ---------- sprites de supercarro (pré-renderizados, arte original) ----------
// Vista traseira 3/4 levemente de cima, como nos arcades: aerofólio, vidro,
// lanternas com glow, difusor, escapamentos, rodas largas e reflexos.
const carSpriteCache = new Map();
// v7.0: silhueta própria por modelo (mesma ordem de CARS) — hatch alto e curto,
// sedã longo e baixo, SUV coupé alto, elétrico de LED total, V8 de lanternas
// redondas, hipercarro largo e rente ao chão etc. Nada de "mesmo carro rosa".
const CAR_SPRITE_SHAPES = [
  { bw: 0.92, bh: 1.10, wingH: 0.20, wing: 'lip',    stripe: 0, led: 0, exhaust: 1, wheel: 0.92, extra: 'hatch', accent: '#00e5ff' }, // Vetor Hatch
  { bw: 0.88, bh: 1.04, wingH: 0.14, wing: 'lip',    stripe: 0, led: 0, exhaust: 1, wheel: 0.88, extra: 'hatch', accent: '#69f0ae' }, // Pico City
  { bw: 0.96, bh: 0.96, wingH: 0.16, wing: 'lip',    stripe: 0, led: 1, exhaust: 2, wheel: 0.95, extra: 'sedan', accent: '#ffd54a' }, // Impulso Sedan
  { bw: 1.00, bh: 0.94, wingH: 0.36, wing: 'wing',   stripe: 1, led: 0, exhaust: 2, wheel: 1.00, extra: 'coupe', accent: '#ff5722' }, // Falcão GT
  { bw: 1.02, bh: 0.92, wingH: 0.44, wing: 'wing',   stripe: 0, led: 1, exhaust: 4, wheel: 1.03, extra: 'coupe', accent: '#b388ff' }, // Tempestade R
  { bw: 1.04, bh: 0.90, wingH: 0.40, wing: 'wing',   stripe: 1, led: 1, exhaust: 2, wheel: 1.05, extra: 'super', accent: '#00e5ff' }, // Cometa S
  { bw: 1.06, bh: 0.88, wingH: 0.48, wing: 'big',    stripe: 0, led: 0, exhaust: 4, wheel: 1.08, extra: 'super', accent: '#ffd54a' }, // Vórtex V10
  { bw: 1.00, bh: 0.94, wingH: 0.10, wing: 'none',   stripe: 0, led: 2, exhaust: 0, wheel: 1.00, extra: 'ev',    accent: '#40c4ff' }, // Onda Elétrica
  { bw: 1.02, bh: 1.22, wingH: 0.22, wing: 'lip',    stripe: 0, led: 2, exhaust: 2, wheel: 1.10, extra: 'suv',   accent: '#ffab40' }, // Duna Coupé
  { bw: 1.08, bh: 0.86, wingH: 0.46, wing: 'big',    stripe: 2, led: 1, exhaust: 4, wheel: 1.10, extra: 'hyper', accent: '#e040fb' }, // Aurora Hyper GT
  { bw: 1.10, bh: 0.84, wingH: 0.54, wing: 'big',    stripe: 2, led: 2, exhaust: 2, wheel: 1.12, extra: 'hyper', accent: '#7c4dff' }, // Eclipse Neon X
  { bw: 1.05, bh: 0.89, wingH: 0.26, wing: 'duck',   stripe: 0, led: 3, exhaust: 3, wheel: 1.07, extra: 'v8',    accent: '#ffffff' }, // Rubi V8
  { bw: 1.13, bh: 0.82, wingH: 0.58, wing: 'big',    stripe: 2, led: 2, exhaust: 4, wheel: 1.15, extra: 'hyper', accent: '#b388ff' }, // Zênite Absoluto
  // v12.1 coleção miniatura: rodas traseiras exageradas e detalhes próprios
  { bw: 1.02, bh: 1.06, wingH: 0.10, wing: 'none',   stripe: 0, led: 0, exhaust: 2, wheel: 1.34, extra: 'skullrod', accent: '#ffd54a' }, // Crânio Turbo
  { bw: 1.08, bh: 0.94, wingH: 0.30, wing: 'duck',   stripe: 1, led: 1, exhaust: 4, wheel: 1.26, extra: 'twinengine', accent: '#ff9100' }, // Motor Duplo X
  { bw: 1.00, bh: 1.12, wingH: 0.08, wing: 'none',   stripe: 1, led: 1, exhaust: 2, wheel: 1.08, extra: 'bubblepickup', accent: '#ffd54a' }, // Bolha Surf
  { bw: 1.12, bh: 0.84, wingH: 0.62, wing: 'big',    stripe: 0, led: 1, exhaust: 2, wheel: 1.18, extra: 'batcar', accent: '#90caf9' }, // Morcego Noturno
  { bw: 1.06, bh: 0.98, wingH: 0.16, wing: 'lip',    stripe: 2, led: 3, exhaust: 2, wheel: 1.22, extra: 'muscleflame', accent: '#ff6d00' }, // Muscle Flamejante
];
const carIconCache = new Map();
function carSprite(color, variant) {
  const key = color + '|' + variant;
  if (carSpriteCache.has(key)) return carSpriteCache.get(key);
  const W = 440, H = 270, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const cx = W / 2, base = H * 0.88; // linha do chão
  const dark = shade(color, -0.45), darker = shade(color, -0.68), light = shade(color, 0.35), lighter = shade(color, 0.62);
  const shape = CAR_SPRITE_SHAPES[((variant % CAR_SPRITE_SHAPES.length) + CAR_SPRITE_SHAPES.length) % CAR_SPRITE_SHAPES.length]; // v12.1: 18 modelos (cliente antigo cai em modelo padrão sem quebrar)
  const wingH = shape.wingH;
  const stripe = shape.stripe === 1;
  const twinStripe = shape.stripe === 2;
  const ledBar = shape.led >= 1;
  const accent = shape.accent;
  // proporção própria do modelo (largura/altura da carroceria)
  g.translate(cx, base); g.scale(shape.bw, shape.bh); g.translate(-cx, -base);

  // sombra projetada
  let grad = g.createRadialGradient(cx, base, 10, cx, base, W * 0.46);
  grad.addColorStop(0, 'rgba(0,0,0,.55)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.beginPath(); g.ellipse(cx, base, W * 0.46, H * 0.10, 0, 0, 7); g.fill();

  // rodas traseiras largas (atrás da carroceria, pontas aparecendo)
  for (const s of [-1, 1]) {
    const wx = cx + s * W * 0.385, wy = base - H * 0.16, ww = W * 0.105 * shape.wheel, wh = H * 0.34 * shape.wheel;
    g.fillStyle = '#0a0a0c';
    g.beginPath(); g.roundRect(wx - ww / 2, wy - wh / 2, ww, wh, ww * 0.32); g.fill();
    g.fillStyle = '#1c1c22';
    g.beginPath(); g.roundRect(wx - ww / 2 + 3, wy - wh / 2 + 4, ww - 6, wh - 8, ww * 0.3); g.fill();
    // sulcos do pneu
    g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = 2;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(wx - ww / 2 + 4, wy - wh / 2 + 10 + i * wh / 4); g.lineTo(wx + ww / 2 - 4, wy - wh / 2 + 16 + i * wh / 4); g.stroke(); }
    // aro
    g.fillStyle = '#3a3f4a';
    g.beginPath(); g.ellipse(wx, wy + wh * 0.16, ww * 0.30, wh * 0.20, 0, 0, 7); g.fill();
    g.fillStyle = accent;
    g.beginPath(); g.ellipse(wx, wy + wh * 0.16, ww * 0.13, wh * 0.09, 0, 0, 7); g.fill();
  }

  // carroceria principal (curvas de supercarro)
  const body = new Path2D();
  body.moveTo(cx - W * 0.43, base - H * 0.10);
  body.bezierCurveTo(cx - W * 0.455, base - H * 0.30, cx - W * 0.44, base - H * 0.42, cx - W * 0.36, base - H * 0.48); // para-lama esq
  body.bezierCurveTo(cx - W * 0.30, base - H * 0.52, cx - W * 0.24, base - H * 0.54, cx - W * 0.17, base - H * 0.55); // ombro
  body.lineTo(cx + W * 0.17, base - H * 0.55);
  body.bezierCurveTo(cx + W * 0.24, base - H * 0.54, cx + W * 0.30, base - H * 0.52, cx + W * 0.36, base - H * 0.48);
  body.bezierCurveTo(cx + W * 0.44, base - H * 0.42, cx + W * 0.455, base - H * 0.30, cx + W * 0.43, base - H * 0.10);
  body.bezierCurveTo(cx + W * 0.30, base - H * 0.045, cx - W * 0.30, base - H * 0.045, cx - W * 0.43, base - H * 0.10);
  body.closePath();
  grad = g.createLinearGradient(cx - W * 0.45, 0, cx + W * 0.45, 0);
  grad.addColorStop(0, darker); grad.addColorStop(0.18, color); grad.addColorStop(0.42, light);
  grad.addColorStop(0.55, lighter); grad.addColorStop(0.72, color); grad.addColorStop(1, darker);
  g.fillStyle = grad; g.fill(body);
  // brilho superior (céu refletindo na pintura)
  grad = g.createLinearGradient(0, base - H * 0.56, 0, base - H * 0.18);
  grad.addColorStop(0, 'rgba(255,255,255,.50)'); grad.addColorStop(0.45, 'rgba(255,255,255,.06)'); grad.addColorStop(1, 'rgba(0,0,0,.28)');
  g.fillStyle = grad; g.fill(body);
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.stroke(body);

  // faixa central de corrida
  if (stripe) {
    g.save(); g.clip(body);
    g.fillStyle = 'rgba(10,10,16,.85)';
    g.beginPath();
    g.moveTo(cx - W * 0.055, base - H * 0.56); g.lineTo(cx + W * 0.055, base - H * 0.56);
    g.lineTo(cx + W * 0.075, base); g.lineTo(cx - W * 0.075, base); g.closePath(); g.fill();
    g.fillStyle = accent;
    g.fillRect(cx - W * 0.075, base - H * 0.56, W * 0.012, H * 0.56);
    g.fillRect(cx + W * 0.063, base - H * 0.56, W * 0.012, H * 0.56);
    g.restore();
  }

  if (twinStripe) { // faixa dupla esportiva
    g.save(); g.clip(body);
    g.fillStyle = 'rgba(10,10,16,.88)';
    for (const sd of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx + sd * W * 0.045, base - H * 0.56); g.lineTo(cx + sd * W * 0.105, base - H * 0.56);
      g.lineTo(cx + sd * W * 0.13, base); g.lineTo(cx + sd * W * 0.055, base); g.closePath(); g.fill();
    }
    g.fillStyle = accent; g.fillRect(cx - W * 0.006, base - H * 0.56, W * 0.012, H * 0.56);
    g.restore();
  }
  // entradas de ar laterais
  for (const s of [-1, 1]) {
    g.fillStyle = 'rgba(5,5,10,.88)';
    g.beginPath();
    g.moveTo(cx + s * W * 0.415, base - H * 0.40);
    g.bezierCurveTo(cx + s * W * 0.33, base - H * 0.44, cx + s * W * 0.30, base - H * 0.38, cx + s * W * 0.315, base - H * 0.27);
    g.bezierCurveTo(cx + s * W * 0.36, base - H * 0.22, cx + s * W * 0.42, base - H * 0.26, cx + s * W * 0.425, base - H * 0.32);
    g.closePath(); g.fill();
    g.strokeStyle = accent; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(cx + s * W * 0.415, base - H * 0.40);
    g.bezierCurveTo(cx + s * W * 0.35, base - H * 0.435, cx + s * W * 0.31, base - H * 0.39, cx + s * W * 0.315, base - H * 0.28); g.stroke();
  }

  // cabine / vidro traseiro
  const glass = new Path2D();
  glass.moveTo(cx - W * 0.235, base - H * 0.52);
  glass.bezierCurveTo(cx - W * 0.21, base - H * 0.72, cx - W * 0.13, base - H * 0.80, cx, base - H * 0.815);
  glass.bezierCurveTo(cx + W * 0.13, base - H * 0.80, cx + W * 0.21, base - H * 0.72, cx + W * 0.235, base - H * 0.52);
  glass.bezierCurveTo(cx + W * 0.12, base - H * 0.485, cx - W * 0.12, base - H * 0.485, cx - W * 0.235, base - H * 0.52);
  glass.closePath();
  grad = g.createLinearGradient(cx - W * 0.2, base - H * 0.82, cx + W * 0.2, base - H * 0.48);
  grad.addColorStop(0, '#bfe9ff'); grad.addColorStop(0.35, '#2b4a66'); grad.addColorStop(0.7, '#0a1626'); grad.addColorStop(1, '#16283e');
  g.fillStyle = grad; g.fill(glass);
  // reflexo diagonal no vidro
  g.save(); g.clip(glass);
  g.fillStyle = 'rgba(255,255,255,.35)';
  g.beginPath();
  g.moveTo(cx - W * 0.16, base - H * 0.82); g.lineTo(cx - W * 0.05, base - H * 0.82);
  g.lineTo(cx - W * 0.17, base - H * 0.46); g.lineTo(cx - W * 0.26, base - H * 0.46); g.closePath(); g.fill();
  g.restore();
  // teto pintado + barbatana
  g.fillStyle = dark;
  g.beginPath(); g.ellipse(cx, base - H * 0.795, W * 0.115, H * 0.045, 0, 0, 7); g.fill();
  g.fillStyle = darker;
  g.beginPath();
  g.moveTo(cx - W * 0.012, base - H * 0.86); g.lineTo(cx + W * 0.012, base - H * 0.86);
  g.lineTo(cx + W * 0.03, base - H * 0.76); g.lineTo(cx - W * 0.03, base - H * 0.76); g.closePath(); g.fill();
  if (variant >= 4 && variant <= 12) { // tomada de ar no teto (modelos da v7)
    g.fillStyle = darker;
    g.beginPath(); g.roundRect(cx - W * 0.045, base - H * 0.885, W * 0.09, H * 0.055, 7); g.fill();
    g.fillStyle = 'rgba(5,8,16,.9)';
    g.beginPath(); g.roundRect(cx - W * 0.032, base - H * 0.878, W * 0.064, H * 0.032, 5); g.fill();
    g.fillStyle = accent; g.fillRect(cx - W * 0.045, base - H * 0.838, W * 0.09, 3);
  }
  // espelhos
  for (const s of [-1, 1]) {
    g.fillStyle = dark;
    g.beginPath(); g.ellipse(cx + s * W * 0.265, base - H * 0.60, W * 0.035, H * 0.035, s * 0.4, 0, 7); g.fill();
    g.fillStyle = 'rgba(190,230,255,.8)';
    g.beginPath(); g.ellipse(cx + s * W * 0.272, base - H * 0.605, W * 0.02, H * 0.02, s * 0.4, 0, 7); g.fill();
  }

  // aerofólio (elétrico não tem; hatch/SUV têm só spoiler de teto/lip)
  const wy = base - H * (0.52 + wingH * 0.55);
  if (shape.wing === 'lip' || shape.wing === 'duck') {
    g.fillStyle = '#101016';
    g.beginPath();
    g.moveTo(cx - W * 0.40, base - H * 0.50);
    g.quadraticCurveTo(cx, base - H * (0.56 + wingH * 0.35), cx + W * 0.40, base - H * 0.50);
    g.lineTo(cx + W * 0.40, base - H * 0.455);
    g.quadraticCurveTo(cx, base - H * (0.515 + wingH * 0.35), cx - W * 0.40, base - H * 0.455);
    g.closePath(); g.fill();
    g.fillStyle = accent; g.fillRect(cx - W * 0.40, base - H * 0.462, W * 0.80, 3);
  } else if (shape.wing !== 'none') {
  g.fillStyle = '#101016';
  for (const s of [-1, 1]) { // suportes
    g.beginPath();
    g.moveTo(cx + s * W * 0.16 - 5, base - H * 0.52); g.lineTo(cx + s * W * 0.16 + 5, base - H * 0.52);
    g.lineTo(cx + s * W * 0.19 + 4, wy + 8); g.lineTo(cx + s * W * 0.19 - 4, wy + 8); g.closePath(); g.fill();
  }
  grad = g.createLinearGradient(0, wy - 14, 0, wy + 16);
  grad.addColorStop(0, '#3c414d'); grad.addColorStop(0.4, '#14161d'); grad.addColorStop(1, '#05060a');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(cx - W * 0.47, wy + 10);
  g.bezierCurveTo(cx - W * 0.30, wy - 12, cx + W * 0.30, wy - 12, cx + W * 0.47, wy + 10);
  g.lineTo(cx + W * 0.47, wy + 24);
  g.bezierCurveTo(cx + W * 0.30, wy + 4, cx - W * 0.30, wy + 4, cx - W * 0.47, wy + 24);
  g.closePath(); g.fill();
  g.fillStyle = accent; // filete colorido no aerofólio
  g.beginPath();
  g.moveTo(cx - W * 0.47, wy + 10);
  g.bezierCurveTo(cx - W * 0.30, wy - 12, cx + W * 0.30, wy - 12, cx + W * 0.47, wy + 10);
  g.lineTo(cx + W * 0.47, wy + 15);
  g.bezierCurveTo(cx + W * 0.30, wy - 7, cx - W * 0.30, wy - 7, cx - W * 0.47, wy + 15);
  g.closePath(); g.fill();
  for (const s of [-1, 1]) { // placas laterais
    g.fillStyle = '#0b0c12';
    g.beginPath(); g.roundRect(cx + s * W * 0.47 - (s > 0 ? 4 : 8), wy - 16, 12, 52, 5); g.fill();
  }

  }
  // lanternas (barra de LED com glow)
  g.save();
  g.shadowColor = '#ff1e3c'; g.shadowBlur = 22;
  grad = g.createLinearGradient(cx - W * 0.42, 0, cx + W * 0.42, 0);
  grad.addColorStop(0, '#ff5a3c'); grad.addColorStop(0.5, '#ff1030'); grad.addColorStop(1, '#ff5a3c');
  g.fillStyle = grad;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(cx + s * W * 0.10, base - H * 0.375);
    g.lineTo(cx + s * W * 0.40, base - H * 0.40);
    g.lineTo(cx + s * W * 0.425, base - H * 0.335);
    g.lineTo(cx + s * W * 0.12, base - H * 0.325);
    g.closePath(); g.fill();
  }
  g.restore();
  if (ledBar) { // barra de LED ligando as lanternas
    g.save(); g.shadowColor = '#ff1e3c'; g.shadowBlur = 18;
    g.fillStyle = '#ff2445'; g.fillRect(cx - W * 0.13, base - H * 0.378, W * 0.26, H * 0.028);
    g.restore();
  }
  g.fillStyle = 'rgba(255,255,255,.75)'; // núcleo brilhante
  for (const s of [-1, 1]) g.fillRect(Math.min(cx + s * W * 0.13, cx + s * W * 0.39), base - H * 0.365, W * 0.26, 3.5);

  // difusor + escapamentos
  g.fillStyle = '#0a0a10';
  g.beginPath();
  g.moveTo(cx - W * 0.36, base - H * 0.16); g.lineTo(cx + W * 0.36, base - H * 0.16);
  g.lineTo(cx + W * 0.40, base - H * 0.035); g.lineTo(cx - W * 0.40, base - H * 0.035);
  g.closePath(); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 3;
  for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(cx + i * W * 0.085, base - H * 0.155); g.lineTo(cx + i * W * 0.095, base - H * 0.045); g.stroke(); }
  const exhaustXs = shape.exhaust === 0 ? [] : shape.exhaust === 1 ? [0.24] : shape.exhaust === 2 ? [0.22] : shape.exhaust === 3 ? [0] : [0.20, 0.275];
  for (const s of (shape.exhaust === 3 ? [0] : [-1, 1])) for (const o of exhaustXs) {
    const ex = cx + s * W * o, ey = base - H * 0.115;
    grad = g.createRadialGradient(ex, ey, 1, ex, ey, 13);
    grad.addColorStop(0, '#050505'); grad.addColorStop(0.65, '#222'); grad.addColorStop(0.85, '#9aa3b2'); grad.addColorStop(1, '#4a505c');
    g.fillStyle = grad;
    g.beginPath(); g.ellipse(ex, ey, 13, 10, 0, 0, 7); g.fill();
  }
  // placa genérica
  g.fillStyle = '#e8ecf2';
  g.beginPath(); g.roundRect(cx - W * 0.075, base - H * 0.285, W * 0.15, H * 0.075, 4); g.fill();
  g.fillStyle = '#22304a'; g.font = `bold ${H * 0.05}px system-ui`; g.textAlign = 'center';
  g.fillText('NEON·8', cx, base - H * 0.232);
  // detalhes que diferenciam cada carroceria
  if (shape.extra === 'suv') { // rack de teto + vidro traseiro alto
    g.strokeStyle = 'rgba(10,10,16,.85)'; g.lineWidth = 5;
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(cx + sd * W * 0.16, base - H * 0.83); g.lineTo(cx + sd * W * 0.20, base - H * 0.66); g.stroke(); }
    g.fillStyle = 'rgba(190,230,255,.25)'; g.fillRect(cx - W * 0.20, base - H * 0.70, W * 0.40, H * 0.10);
  } else if (shape.extra === 'hatch') { // tampa traseira quase vertical + limpador
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(cx - W * 0.22, base - H * 0.52); g.lineTo(cx + W * 0.22, base - H * 0.52); g.stroke();
    g.strokeStyle = 'rgba(10,10,16,.8)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(cx + W * 0.02, base - H * 0.54); g.lineTo(cx - W * 0.10, base - H * 0.68); g.stroke();
  } else if (shape.extra === 'sedan') { // tampa do porta-malas marcada
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(cx - W * 0.34, base - H * 0.47); g.quadraticCurveTo(cx, base - H * 0.43, cx + W * 0.34, base - H * 0.47); g.stroke();
  } else if (shape.extra === 'ev') { // traseira limpa, LED total, sem escapamento
    g.save(); g.shadowColor = '#ff1e3c'; g.shadowBlur = 20; g.fillStyle = '#ff2445';
    g.fillRect(cx - W * 0.42, base - H * 0.415, W * 0.84, H * 0.045); g.restore();
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(cx - W * 0.42, base - H * 0.398, W * 0.84, 3);
  } else if (shape.extra === 'v8') { // lanternas redondas duplas
    for (const sd of [-1, 1]) for (const o of [0.20, 0.32]) {
      g.save(); g.shadowColor = '#ff1e3c'; g.shadowBlur = 16;
      g.fillStyle = '#ff1638'; g.beginPath(); g.arc(cx + sd * W * o, base - H * 0.36, H * 0.045, 0, 7); g.fill(); g.restore();
      g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(cx + sd * W * o, base - H * 0.36, H * 0.018, 0, 7); g.fill();
    }
  } else if (shape.extra === 'hyper' || shape.extra === 'super') { // barbatana central + difusor agressivo
    g.fillStyle = 'rgba(8,8,14,.92)';
    g.beginPath(); g.moveTo(cx - 4, base - H * 0.52); g.lineTo(cx + 4, base - H * 0.52);
    g.lineTo(cx + 2, base - H * 0.86); g.lineTo(cx - 2, base - H * 0.86); g.closePath(); g.fill();
    g.fillStyle = accent; g.fillRect(cx - 2, base - H * 0.86, 4, H * 0.34);
  } else if (shape.extra === 'skullrod') { // v12.1 hot rod: caveira cromada + escapamentos laterais
    g.fillStyle = '#e8e2d2'; g.beginPath(); g.ellipse(cx, base - H * 0.42, W * 0.085, H * 0.105, 0, 0, 7); g.fill();
    g.fillRect(cx - W * 0.05, base - H * 0.345, W * 0.10, H * 0.055);
    g.fillStyle = '#101016';
    for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(cx + sd * W * 0.038, base - H * 0.44, W * 0.026, H * 0.038, 0, 0, 7); g.fill(); }
    g.beginPath(); g.moveTo(cx, base - H * 0.405); g.lineTo(cx - W * 0.016, base - H * 0.36); g.lineTo(cx + W * 0.016, base - H * 0.36); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(16,16,22,.8)'; g.lineWidth = 2.5;
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(cx + i * W * 0.02, base - H * 0.345); g.lineTo(cx + i * W * 0.02, base - H * 0.30); g.stroke(); }
    g.strokeStyle = '#c7ccd6'; g.lineWidth = 7; g.lineCap = 'round';
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) {
      g.beginPath(); g.moveTo(cx + sd * W * 0.30, base - H * (0.30 + i * 0.055));
      g.quadraticCurveTo(cx + sd * W * 0.44, base - H * (0.28 + i * 0.055), cx + sd * W * 0.47, base - H * (0.20 + i * 0.04)); g.stroke();
    }
  } else if (shape.extra === 'twinengine') { // v12.1 dois compressores cromados sobre o capô
    for (const sd of [-1, 1]) {
      const ex = cx + sd * W * 0.17, ey = base - H * 0.62;
      const eg = g.createLinearGradient(ex - W * 0.09, 0, ex + W * 0.09, 0);
      eg.addColorStop(0, '#6d7482'); eg.addColorStop(0.5, '#eef2f8'); eg.addColorStop(1, '#565d6a');
      g.fillStyle = eg; g.beginPath(); g.roundRect(ex - W * 0.09, ey - H * 0.10, W * 0.18, H * 0.16, 8); g.fill();
      g.fillStyle = '#14161c'; g.beginPath(); g.ellipse(ex, ey - H * 0.10, W * 0.085, H * 0.045, 0, 0, 7); g.fill();
      g.fillStyle = accent; g.fillRect(ex - W * 0.09, ey + H * 0.035, W * 0.18, 4);
    }
  } else if (shape.extra === 'bubblepickup') { // v12.1 cabine bolha de vidro + caçamba
    const bg = g.createRadialGradient(cx - W * 0.08, base - H * 0.86, 8, cx, base - H * 0.66, W * 0.30);
    bg.addColorStop(0, 'rgba(220,245,255,.95)'); bg.addColorStop(0.55, 'rgba(120,190,225,.55)'); bg.addColorStop(1, 'rgba(30,70,105,.75)');
    g.fillStyle = bg; g.beginPath(); g.ellipse(cx, base - H * 0.64, W * 0.255, H * 0.24, 0, Math.PI, 0); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4;
    g.beginPath(); g.ellipse(cx, base - H * 0.64, W * 0.255, H * 0.24, 0, Math.PI * 1.08, Math.PI * 1.55); g.stroke();
    g.fillStyle = 'rgba(8,10,16,.9)'; g.fillRect(cx - W * 0.34, base - H * 0.50, W * 0.68, H * 0.07); // borda da caçamba
    g.fillStyle = accent; g.fillRect(cx - W * 0.34, base - H * 0.50, W * 0.68, 4);
  } else if (shape.extra === 'batcar') { // v12.1 barbatanas noturnas (sem símbolo de ninguém)
    for (const sd of [-1, 1]) {
      g.fillStyle = '#0b0d12'; g.beginPath();
      g.moveTo(cx + sd * W * 0.30, base - H * 0.46);
      g.lineTo(cx + sd * W * 0.50, base - H * 0.88);
      g.lineTo(cx + sd * W * 0.47, base - H * 0.40);
      g.quadraticCurveTo(cx + sd * W * 0.38, base - H * 0.50, cx + sd * W * 0.30, base - H * 0.46);
      g.closePath(); g.fill();
      g.strokeStyle = accent; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx + sd * W * 0.50, base - H * 0.88); g.lineTo(cx + sd * W * 0.47, base - H * 0.40); g.stroke();
    }
    g.save(); g.shadowColor = '#7fc4ff'; g.shadowBlur = 16; g.fillStyle = '#bfe3ff';
    g.fillRect(cx - W * 0.30, base - H * 0.385, W * 0.60, H * 0.022); g.restore();
  } else if (shape.extra === 'muscleflame') { // v12.1 chamas pintadas nas laterais
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) {
      g.fillStyle = ['#ff6d00', '#ff9100', '#ffc400'][i];
      const fy = base - H * (0.30 + i * 0.055);
      g.beginPath();
      g.moveTo(cx + sd * W * 0.44, fy);
      g.quadraticCurveTo(cx + sd * W * (0.30 - i * 0.03), fy - H * 0.075, cx + sd * W * (0.16 - i * 0.02), fy - H * 0.01);
      g.quadraticCurveTo(cx + sd * W * 0.30, fy + H * 0.015, cx + sd * W * 0.44, fy + H * 0.035);
      g.closePath(); g.fill();
    }
    g.fillStyle = '#101016'; g.beginPath(); g.roundRect(cx - W * 0.10, base - H * 0.60, W * 0.20, H * 0.07, 6); g.fill(); // scoop do capô
    g.fillStyle = accent; g.fillRect(cx - W * 0.10, base - H * 0.545, W * 0.20, 4);
  }
  // pintura metálica: flocos de metal + banda de reflexo do horizonte (verniz)
  g.save(); g.clip(body);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = i % 3 ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.18)';
    g.fillRect(cx - W * 0.44 + hash(i * 7 + variant) * W * 0.88, base - H * 0.55 + hash(i * 13 + variant) * H * 0.48, 1.6, 1.6);
  }
  grad = g.createLinearGradient(0, base - H * 0.52, 0, base - H * 0.20);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.42, 'rgba(190,230,255,.34)'); // céu refletido
  grad.addColorStop(0.58, 'rgba(255,190,140,.20)'); // horizonte quente
  grad.addColorStop(1, 'rgba(0,0,0,.30)');
  g.fillStyle = grad; g.fillRect(cx - W * 0.46, base - H * 0.52, W * 0.92, H * 0.34);
  // arcos das rodas (sombra profunda)
  g.fillStyle = 'rgba(0,0,0,.55)';
  for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(cx + sd * W * 0.385, base - H * 0.17, W * 0.075, H * 0.20, 0, 0, 7); g.fill(); }
  g.restore();
  // reflexo final na pintura (faixa de luz)
  g.save(); g.clip(body);
  grad = g.createLinearGradient(cx - W * 0.1, 0, cx + W * 0.28, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.5, 'rgba(255,255,255,.20)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(cx - W * 0.1, base - H * 0.6, W * 0.38, H * 0.6);
  g.restore();

  carSpriteCache.set(key, c);
  return c;
}
function carIconURL(carId, color) {
  const idx = Math.max(0, CARS.findIndex(c => c.id === carId));
  const col = /^#[0-9a-f]{6}$/i.test(color || '') ? color : COLORS[0];
  const key = carId + '|' + col;
  if (!carIconCache.has(key)) carIconCache.set(key, carSprite(col, idx).toDataURL());
  return carIconCache.get(key);
}
function fillCarIcons() {
  if (!spritesReady) return; // sprites ainda não definidos no 1º render; re-render abaixo preenche
  document.querySelectorAll('img[data-icon-car]').forEach(img => {
    img.src = carIconURL(img.dataset.iconCar, img.dataset.iconColor || save.color);
  });
  const hero = $('heroCar'); if (hero) hero.src = carIconURL(save.car, save.color);
  const tb = $('tbCarImg'); if (tb) tb.src = carIconURL(save.car, save.color);
  updateTopbar();
  const meta = $('heroMeta');
  if (meta) { const c = CARS.find(x => x.id === save.car), m = MAPS.find(x => x.id === currentMap);
    meta.textContent = `${c ? c.name : ''} · ${m ? m.name : ''}`; }
}
const scaledSpriteCache = new Map();
function scaledSprite(img, key, targetW) { // versão do sprite já no tamanho de uso (bucket)
  const bucket = Math.max(64, Math.round(targetW / 64) * 64);
  if (bucket >= img.width) return img;
  const k = key + '|' + bucket;
  let c = scaledSpriteCache.get(k);
  if (!c) {
    if (scaledSpriteCache.size > 90) scaledSpriteCache.clear();
    c = document.createElement('canvas');
    c.width = bucket; c.height = Math.max(8, Math.round(bucket * img.height / img.width));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    scaledSpriteCache.set(k, c);
  }
  return c;
}
function drawCarSprite(x, yGround, w, color, variant, tilt, label, labelColor, steer) {
  const img = scaledSprite(carSprite(color, variant), color + '|' + variant, w);
  const h = w * img.height / img.width;
  // sombra projetada no chão (volume/ancoragem 3D, uma elipse barata)
  ctx.fillStyle = 'rgba(5,5,18,.38)';
  ctx.beginPath(); ctx.ellipse(x + w * 0.03, yGround + h * 0.015, w * 0.47, h * 0.085, 0, 0, 7); ctx.fill();
  ctx.globalAlpha = currentMap === 'neon' ? 0.55 : 0.22;
  ctx.drawImage(tailGlowSprite, x - w * 0.52, yGround - h * 0.62, w * 1.04, h * 0.72);
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(x, yGround);
  if (tilt) ctx.rotate(tilt); // rolagem da carroceria nas curvas/trocas de faixa
  ctx.drawImage(img, -w / 2, -h * 0.94, w, h);
  if (steer) { // rodas virando visualmente (só o carro do jogador)
    ctx.fillStyle = '#0a0a0e';
    for (const sd of [-1, 1]) {
      ctx.save();
      ctx.translate(sd * w * 0.40, -h * 0.10); ctx.rotate(steer * 0.55);
      ctx.beginPath(); ctx.roundRect(-w * 0.045, -h * 0.13, w * 0.09, h * 0.26, w * 0.035); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.20)'; ctx.fillRect(-w * 0.045, -h * 0.13, w * 0.02, h * 0.26);
      ctx.fillStyle = '#0a0a0e';
      ctx.restore();
    }
  }
  ctx.restore();
  if (label) {
    ctx.font = `800 ${clamp(w * 0.13, 11, 26)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.55)';
    const ly = yGround - h * 1.02;
    ctx.strokeText(label, x, ly);
    ctx.fillStyle = labelColor || '#fff';
    ctx.fillText(label, x, ly);
  }
}

spritesReady = true;
renderGarage(); // agora com os ícones dos carros

// nuvem pré-renderizada
const cloudSprite = (() => {
  const c = document.createElement('canvas'); c.width = 320; c.height = 130;
  const g = c.getContext('2d');
  for (const [x, y, r] of [[90, 82, 42], [140, 62, 54], [200, 58, 48], [245, 80, 38], [165, 88, 46]]) {
    const grad = g.createRadialGradient(x, y - r * 0.35, r * 0.2, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,.98)'); grad.addColorStop(0.75, 'rgba(245,250,255,.85)'); grad.addColorStop(1, 'rgba(230,240,255,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(190,210,235,.35)';
  g.beginPath(); g.ellipse(165, 102, 105, 16, 0, 0, 7); g.fill();
  return c;
})();
function tintedCloud(top, bottom) { // nuvem tingida 1x (pôr do sol / noite)
  const c = document.createElement('canvas'); c.width = 320; c.height = 130;
  const g = c.getContext('2d');
  g.drawImage(cloudSprite, 0, 0);
  g.globalCompositeOperation = 'source-in';
  const grad = g.createLinearGradient(0, 0, 0, 130);
  grad.addColorStop(0, top); grad.addColorStop(1, bottom);
  g.fillStyle = grad; g.fillRect(0, 0, 320, 130);
  return c;
}
const cloudSunset = tintedCloud('#ffd9c4', '#c97ba8');
const cloudNight = tintedCloud('#4a5488', '#232a4d');
const tailGlowSprite = (() => { // brilho das lanternas (pré-renderizado)
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(48, 48, 2, 48, 48, 48);
  grad.addColorStop(0, 'rgba(255,60,80,.80)'); grad.addColorStop(1, 'rgba(255,30,60,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 96, 96);
  return c;
})();
const underglowSprite = (() => { // neon sob o carro do jogador
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 48, 4, 128, 48, 126);
  grad.addColorStop(0, 'rgba(0,229,255,.55)'); grad.addColorStop(0.55, 'rgba(255,46,136,.28)'); grad.addColorStop(1, 'rgba(255,46,136,0)');
  g.fillStyle = grad; g.beginPath(); g.ellipse(128, 48, 126, 46, 0, 0, 7); g.fill();
  return c;
})();
// sprites de obstáculos e garrafa de nitro (pré-renderizados, arte original)
function makeSprite(w, h, drawFn) { const c = document.createElement('canvas'); c.width = w; c.height = h; drawFn(c.getContext('2d'), w, h); return c; }
const obstacleSprites = {
  cone: makeSprite(120, 150, (g, w, h) => {
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(w/2, h*0.94, w*0.42, h*0.06, 0, 0, 7); g.fill();
    let gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0,'#c2410c'); gr.addColorStop(.45,'#ff7a1a'); gr.addColorStop(1,'#9a3412');
    g.fillStyle = gr; g.beginPath(); g.moveTo(w*0.5, h*0.04); g.lineTo(w*0.82, h*0.88); g.lineTo(w*0.18, h*0.88); g.closePath(); g.fill();
    g.fillStyle = '#fff7ed'; g.beginPath(); g.moveTo(w*0.385, h*0.42); g.lineTo(w*0.615, h*0.42); g.lineTo(w*0.675, h*0.60); g.lineTo(w*0.325, h*0.60); g.closePath(); g.fill();
    g.fillStyle = '#7c2d12'; g.beginPath(); g.roundRect(w*0.08, h*0.86, w*0.84, h*0.09, 6); g.fill();
  }),
  barrel: makeSprite(130, 170, (g, w, h) => {
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(w/2, h*0.95, w*0.44, h*0.055, 0, 0, 7); g.fill();
    let gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0,'#7f1d1d'); gr.addColorStop(.35,'#ef4444'); gr.addColorStop(.55,'#fca5a5'); gr.addColorStop(1,'#7f1d1d');
    g.fillStyle = gr; g.beginPath(); g.roundRect(w*0.14, h*0.08, w*0.72, h*0.86, 14); g.fill();
    g.fillStyle = '#fff'; g.fillRect(w*0.14, h*0.34, w*0.72, h*0.13); g.fillRect(w*0.14, h*0.62, w*0.72, h*0.13);
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(w*0.14, h*0.08, w*0.72, 7); g.fillRect(w*0.14, h*0.90, w*0.72, 7);
    g.fillStyle = '#111827'; g.font = `900 ${h*0.16}px system-ui`; g.textAlign='center'; g.fillText('!', w/2, h*0.60);
  }),
  crate: makeSprite(150, 150, (g, w, h) => {
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(w/2, h*0.94, w*0.46, h*0.06, 0, 0, 7); g.fill();
    let gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0,'#b45309'); gr.addColorStop(1,'#78350f');
    g.fillStyle = gr; g.fillRect(w*0.08, h*0.12, w*0.84, h*0.80);
    g.strokeStyle = '#451a03'; g.lineWidth = 9; g.strokeRect(w*0.08, h*0.12, w*0.84, h*0.80);
    g.lineWidth = 7; g.beginPath(); g.moveTo(w*0.08,h*0.12); g.lineTo(w*0.92,h*0.92); g.moveTo(w*0.92,h*0.12); g.lineTo(w*0.08,h*0.92); g.stroke();
    g.fillStyle = 'rgba(255,220,170,.25)'; g.fillRect(w*0.08, h*0.12, w*0.84, h*0.12);
  }),
  barrier: makeSprite(220, 130, (g, w, h) => {
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(w/2, h*0.93, w*0.47, h*0.07, 0, 0, 7); g.fill();
    let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0,'#f8fafc'); gr.addColorStop(1,'#94a3b8');
    g.fillStyle = gr; g.beginPath(); g.roundRect(w*0.04, h*0.16, w*0.92, h*0.72, 12); g.fill();
    g.save(); g.beginPath(); g.roundRect(w*0.04, h*0.16, w*0.92, h*0.72, 12); g.clip();
    g.fillStyle = '#e11d48';
    for (let i=-1;i<6;i++){ g.beginPath(); g.moveTo(w*(i*0.22),h*0.88); g.lineTo(w*(i*0.22+0.13),h*0.88); g.lineTo(w*(i*0.22+0.30),h*0.16); g.lineTo(w*(i*0.22+0.17),h*0.16); g.closePath(); g.fill(); }
    g.restore();
    g.strokeStyle = 'rgba(15,23,42,.5)'; g.lineWidth=5; g.beginPath(); g.roundRect(w*0.04, h*0.16, w*0.92, h*0.72, 12); g.stroke();
  }),
  ramp: makeSprite(220, 130, (g, w, h) => {
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(w/2, h*0.94, w*0.47, h*0.06, 0, 0, 7); g.fill();
    let gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0,'#1e293b'); gr.addColorStop(1,'#64748b');
    g.fillStyle = gr; g.beginPath(); g.moveTo(w*0.04,h*0.90); g.lineTo(w*0.96,h*0.90); g.lineTo(w*0.96,h*0.18); g.closePath(); g.fill();
    g.fillStyle = '#ffd54a';
    for (let i=0;i<3;i++){ const x=w*(0.34+i*0.20), y=h*(0.78-i*0.20); g.beginPath(); g.moveTo(x,y); g.lineTo(x+w*0.13,y-h*0.10); g.lineTo(x+w*0.13,y+h*0.02); g.closePath(); g.fill(); }
    g.fillStyle = '#ff2e88'; g.fillRect(w*0.93, h*0.14, w*0.045, h*0.76);
  }),
};
const nitroSprite = makeSprite(110, 190, (g, w, h) => {
  g.save(); g.shadowColor = '#00e5ff'; g.shadowBlur = 22;
  let gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0,'#0369a1'); gr.addColorStop(.4,'#00e5ff'); gr.addColorStop(.62,'#e0fbff'); gr.addColorStop(1,'#075985');
  g.fillStyle = gr; g.beginPath(); g.roundRect(w*0.24, h*0.22, w*0.52, h*0.72, 22); g.fill();
  g.restore();
  g.fillStyle = '#164e63'; g.beginPath(); g.roundRect(w*0.38, h*0.08, w*0.24, h*0.16, 7); g.fill();
  g.fillStyle = '#ff2e88'; g.fillRect(w*0.24, h*0.52, w*0.52, h*0.16);
  g.fillStyle = '#fff'; g.font = `900 ${h*0.24}px system-ui`; g.textAlign='center'; g.fillText('N', w/2, h*0.47);
  g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(w*0.34, h*0.27, w*0.09, h*0.60);
});
// textura de asfalto (ruído) pré-renderizada
const roadTex = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#33363d'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 38 + Math.random() * 55;
    g.fillStyle = `rgba(${v},${v + 3},${v + 9},${0.25 + Math.random() * 0.5})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2.4, 1 + Math.random() * 2);
  }
  for (let i = 0; i < 130; i++) { g.fillStyle = 'rgba(210,220,235,.20)'; g.fillRect(Math.random() * 256, Math.random() * 256, 1.4, 1.4); }
  return c;
})();
const roadPattern = ctx.createPattern(roadTex, 'repeat');
const gradCache = new Map();
function cachedGrad(key, make) { if (!gradCache.has(key)) { if (gradCache.size > 24) gradCache.clear(); gradCache.set(key, make()); } return gradCache.get(key); }
const glowSprite = (() => { // brilho de poste/lanterna pré-renderizado
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(48, 48, 2, 48, 48, 48);
  grad.addColorStop(0, 'rgba(255,230,170,.85)'); grad.addColorStop(1, 'rgba(255,230,170,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 96, 96);
  return c;
})();
const flameSprite = (() => { // chama de nitro pré-renderizada (sem gradiente por partícula)
  const c = document.createElement('canvas'); c.width = 96; c.height = 160;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(48, 52, 2, 48, 72, 76);
  grad.addColorStop(0, 'rgba(255,255,255,.95)');
  grad.addColorStop(0.35, 'rgba(0,229,255,.85)');
  grad.addColorStop(0.75, 'rgba(255,46,136,.55)');
  grad.addColorStop(1, 'rgba(255,46,136,0)');
  g.fillStyle = grad;
  g.beginPath(); g.ellipse(48, 80, 42, 78, 0, 0, 7); g.fill();
  return c;
})();
// textura de paralelepípedo (cobblestone) pré-renderizada
const cobbleTex = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#241f22'; g.fillRect(0, 0, 256, 256);
  const rows = 8, cols = 6;
  for (let r = 0; r < rows; r++) for (let col = -1; col < cols; col++) {
    const w = 256 / cols, h = 256 / rows;
    const x = col * w + (r % 2 ? w / 2 : 0), y = r * h;
    const v = 62 + hash(r * 31 + col * 7) * 38;
    g.fillStyle = `rgb(${v + 14},${v + 4},${v - 2})`;
    g.beginPath(); g.roundRect(x + 2.5, y + 2.5, w - 5, h - 5, 9); g.fill();
    g.fillStyle = 'rgba(255,214,170,.16)';
    g.beginPath(); g.ellipse(x + w / 2, y + h * 0.34, w * 0.30, h * 0.16, 0, 0, 7); g.fill();
  }
  return c;
})();
const cobblePattern = ctx.createPattern(cobbleTex, 'repeat');


// ---------- áudio v5.0: motor sintetizado por marcha + efeitos em arquivo ----------
// O motor/freio/drift/nitro são sintetizados via WebAudio (tom contínuo por
// RPM e marcha, como nos jogos de verdade), desbloqueados no primeiro gesto.
// Se o WebAudio não estiver disponível, cai pro loop de motor em arquivo.
// Música e efeitos pontuais (batidas, contagem, chegada, clique) são arquivos
// MP3 originais gerados por código em /audio/ tocados como mídia (<audio>),
// pré-carregados no menu: nada decodifica durante a corrida.
const AudioSys = {
  mode: 'menu', unlocked: false, wantEngine: false, lastCrashAt: 0, wasNitro: false,
  els: {}, pools: {},
  // cache do último estado aplicado (evita mexer no <audio> a cada frame)
  lastAudioAt: 0, lastRate: -1, lastEngVol: -1, lastDriftAt: 0,
  lastNitroAt: 0, lastWhooshAt: 0,
};
function makeAudio(src, { loop = false, volume = 1 } = {}) {
  const a = new Audio(src);
  a.loop = loop; a.preload = 'auto'; a.volume = volume;
  // preservesPitch=false: mudar o playbackRate vira só "tocar mais rápido"
  // (sem o DSP de time-stretch, que no iPhone pesa muito e trava o jogo)
  a.preservesPitch = false; a.webkitPreservesPitch = false; a.mozPreservesPitch = false;
  a.muted = !save.sound;
  if (a.setAttribute) { a.setAttribute('playsinline', ''); a.setAttribute('webkit-playsinline', ''); }
  return a;
}
function audioInit() {
  if (AudioSys.els.menu) return;
  AudioSys.els.menu = makeAudio('audio/menu.mp3', { loop: true, volume: 0.55 });
  AudioSys.els.engine = makeAudio('audio/engine.mp3', { loop: true, volume: 0 });
  // v6: motor em loops de arquivo por faixa de RPM (toca como mídia no iPhone,
  // sem depender do WebAudio que a chavinha de silencioso abafa)
  AudioSys.els.engIdle = makeAudio('audio/engine-idle.mp3', { loop: true, volume: 0 });
  AudioSys.els.engLow = makeAudio('audio/engine-low.mp3', { loop: true, volume: 0 });
  AudioSys.els.engMid = makeAudio('audio/engine-mid.mp3', { loop: true, volume: 0 });
  AudioSys.els.engHigh = makeAudio('audio/engine-high.mp3', { loop: true, volume: 0 });
  AudioSys.els.wind = makeAudio('audio/wind.mp3', { loop: true, volume: 0 });
  AudioSys.els.drift = makeAudio('audio/drift.mp3', { loop: true, volume: 0 });
  AudioSys.els.brake = makeAudio('audio/brake.mp3', { loop: true, volume: 0 });
  // SEM loop de drift: um único loop (o motor) durante a corrida. O chiado de
  // pneu virou efeito curto com cooldown grande (pool de 1 elemento, abaixo).
  // pool de elementos por efeito: permite sons sobrepostos sem cortar o anterior
  // sem nitro/whoosh/drift: na corrida só motor + batida
  for (const name of ['click', 'coin', 'beep', 'beep-final', 'crash', 'crash-soft', 'crash-hard', 'nitro', 'shift', 'downshift', 'fanfare']) { // v7: sem pools brake/drift duplicados (loops já existem)
    AudioSys.pools[name] = [makeAudio(`audio/${name}.mp3`, { volume: 0.9 })]; // 1 elemento por efeito: mínimo de decodificadores
    AudioSys.pools[name].idx = 0;
  }
}
audioInit();
let audioPreloaded = false;
function preloadAllAudio() { // carrega/decodifica TUDO no menu: nada disso durante a corrida
  if (audioPreloaded) return; audioPreloaded = true;
  for (const el of allAudioEls()) { try { el.load(); } catch (e) {} }
}
function allAudioEls() {
  return [...Object.values(AudioSys.els), ...Object.values(AudioSys.pools).flat()];
}
function audioRunning() { return AudioSys.unlocked; }
function refreshSoundHint() {
  const hint = $('soundHint'); if (!hint) return;
  hint.classList.toggle('hidden', !save.sound || AudioSys.unlocked);
}
// Tenta tocar; se o navegador rejeitar (sem gesto ainda), fica pendente pro próximo gesto.
function tryPlay(el) {
  if (!el || !save.sound) return Promise.resolve(false);
  el.muted = false;
  let p;
  try { p = el.play(); } catch (e) { return Promise.resolve(false); }
  if (p && p.then) return p.then(() => { onAudioUnlocked(); return true; }).catch(() => { refreshSoundHint(); return false; });
  onAudioUnlocked(); return Promise.resolve(true);
}
function onAudioUnlocked() {
  preloadAllAudio();
  synthInit();
  const first = !AudioSys.unlocked;
  AudioSys.unlocked = true;
  refreshSoundHint();
  if (first) {
    if (AudioSys.mode === 'menu') tryPlay(AudioSys.els.menu);
    if (AudioSys.wantEngine && (racing || countdownOn)) engineStart();
  }
}
// Chamado em TODO gesto até o primeiro play() resolver (iOS exige gesto do usuário).
function unlockAudio() {
  if (!save.sound) { refreshSoundHint(); return; }
  synthResume();
  audioInit(); preloadAllAudio(); // decodifica tudo ainda no menu
  if (AudioSys.unlocked) {
    // já liberado: garante que o que deveria estar tocando, está
    if (AudioSys.mode === 'menu' && AudioSys.els.menu.paused && !document.hidden) tryPlay(AudioSys.els.menu);
    if (AudioSys.wantEngine && (racing || countdownOn) && AudioSys.els.engLow && AudioSys.els.engLow.paused) engineStart();
    return;
  }
  // primeiro play dentro do gesto: música do menu (ou motor, se já estiver em corrida)
  tryPlay(AudioSys.mode === 'race' && AudioSys.wantEngine ? AudioSys.els.engLow : AudioSys.els.menu);
  refreshSoundHint();
}
function playSfx(name, volume = 0.9) {
  if (!save.sound) return;
  audioInit();
  const pool = AudioSys.pools[name]; if (!pool) return;
  const el = pool[0];
  if (!el.paused) return; // já tocando: não rebobina nem empilha (play/pause frequente trava no iOS)
  if (Math.abs(el.volume - volume) > 0.01) el.volume = volume;
  try { el.currentTime = 0; } catch (e) {}
  tryPlay(el);
}
function sfxClick() { playSfx('click', 0.6); }
function sfxCoin() { playSfx('coin', 0.8); }
function sfxCrash(strength) {
  const now = performance.now();
  if (now - AudioSys.lastCrashAt < 650) return;
  AudioSys.lastCrashAt = now;
  const k = strength === undefined ? 0.6 : strength;
  if (k > 0.62) playSfx('crash-hard', 1);
  else if (k > 0.28) playSfx('crash', 0.95);
  else playSfx('crash-soft', 0.8);
}
function sfxNitro() {
  const now = performance.now();
  if (now - (AudioSys.lastNitroSfxAt || 0) < 1600) return;
  AudioSys.lastNitroSfxAt = now;
  playSfx('nitro', 0.75);
}
function sfxShift() { playSfx('shift', 0.45); }
function sfxBeep(final) { playSfx(final ? 'beep-final' : 'beep', 0.9); }
function sfxFanfare() { playSfx('fanfare', 0.95); }
// --- música do menu: arquivo em loop; some na corrida (motor assume) ---
let musicFade = null;
function fadeMusic(to, ms = 350) {
  const el = AudioSys.els.menu; if (!el) return;
  clearInterval(musicFade); musicFade = null;
  if (to === 0 && el.paused) { el.volume = 0; return; } // já pausada: nada a fazer
  const from = el.volume, t0 = performance.now();
  musicFade = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    el.volume = from + (to - from) * k;
    if (k >= 1) { clearInterval(musicFade); musicFade = null; if (to === 0) el.pause(); } // timer morre aqui: nada roda durante a corrida
  }, 50);
}
function setMusicMode(mode) {
  AudioSys.mode = mode;
  audioInit();
  if (!save.sound) { refreshSoundHint(); return; }
  if (mode === 'race') { clearInterval(musicFade); musicFade = null; AudioSys.els.menu.pause(); } // pausa já: zero decodificação da música durante a corrida
  else if (AudioSys.unlocked && !document.hidden) { tryPlay(AudioSys.els.menu); fadeMusic(0.55); }
  refreshSoundHint();
}
// --- marchas/RPM: modelo compartilhado pelo HUD e pelo som do motor ---
const GEAR_FRACS = [0.17, 0.31, 0.47, 0.65, 0.85, 1.18]; // fim de cada marcha (fração do top)
function gearInfo(speed, top) {
  const t = Math.max(120, top || 280);
  let gear = 1;
  while (gear < 6 && speed > GEAR_FRACS[gear - 1] * t) gear++;
  const lo = gear === 1 ? 0 : GEAR_FRACS[gear - 2] * t;
  const hi = GEAR_FRACS[gear - 1] * t;
  const rpm = clamp(0.24 + 0.76 * (speed - lo) / Math.max(1, hi - lo), 0.24, 1);
  return { gear, rpm };
}
// --- motor sintetizado (WebAudio): 2 osciladores + sub + ruído de admissão ---
const Synth = { ctx: null, master: null, osc1: null, osc2: null, sub: null, noiseGain: null, filter: null, gain: null, driftGain: null, brakeGain: null, ok: false, lastGear: 1 };
function synthInit() {
  if (Synth.ctx || !save.sound) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    const ctx = new AC();
    Synth.ctx = ctx;
    Synth.master = ctx.createGain(); Synth.master.gain.value = 0.9;
    Synth.master.connect(ctx.destination);
    Synth.filter = ctx.createBiquadFilter(); Synth.filter.type = 'lowpass'; Synth.filter.frequency.value = 900; Synth.filter.Q.value = 2.2;
    Synth.gain = ctx.createGain(); Synth.gain.gain.value = 0;
    Synth.filter.connect(Synth.gain); Synth.gain.connect(Synth.master);
    const mk = (type, freq, g) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
      const gn = ctx.createGain(); gn.gain.value = g;
      o.connect(gn); gn.connect(Synth.filter); o.start();
      return o;
    };
    Synth.osc1 = mk('sawtooth', 55, 0.50);
    Synth.osc2 = mk('square', 110, 0.20);
    Synth.sub = mk('sine', 27.5, 0.65);
    // ruído (admissão/escape + drift/freio filtrados)
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const mkNoise = (type, freq, q) => {
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const gn = ctx.createGain(); gn.gain.value = 0;
      src.connect(f); f.connect(gn); gn.connect(Synth.master); src.start();
      return gn;
    };
    Synth.noiseGain = mkNoise('bandpass', 1400, 0.7);
    Synth.driftGain = mkNoise('bandpass', 950, 1.6);
    Synth.brakeGain = mkNoise('highpass', 3200, 0.8);
    Synth.ok = true;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch (e) { Synth.ok = false; }
}
function synthResume() {
  synthInit();
  if (Synth.ctx && Synth.ctx.state === 'suspended') Synth.ctx.resume().catch(() => {});
}
const ENGINE_RATES = [0.8, 1.0, 1.22, 1.45]; // fallback em arquivo: degraus suaves
function engineStart() {
  AudioSys.wantEngine = true;
  audioInit(); synthResume();
  if (!save.sound || !AudioSys.unlocked) return;
  // loops de arquivo assumem (mídia); síntese fica como camada baixa se rodar
  // v7 anti-travamento: só 1 loop de motor começa; os outros entram sob
  // demanda no crossfade (máx. 2 decodificadores de motor por vez).
  const el0 = AudioSys.els.engLow;
  if (el0 && el0.paused) tryPlay(el0);
  if (Synth.ok && Synth.ctx && Synth.ctx.state === 'running') {
    Synth.gain.gain.setTargetAtTime(0.035, Synth.ctx.currentTime, 0.15); // camada de presença, bem baixa
  }
}
// Chamado ~10x/s pela corrida (throttle interno): RPM/marcha contínuos.
function engineUpdate(speed, opts) {
  if (!save.sound || !AudioSys.unlocked) return;
  const now = performance.now();
  if (now - AudioSys.lastAudioAt < 140) return; // ~7x/s: áudio não disputa frame com o render
  AudioSys.lastAudioAt = now;
  const car = CARS.find(c => c.id === save.car) || CARS[0];
  const o = opts || {};
  const gi = (me && me.gear) ? { gear: me.gear, rpm: me.rpm || 0.3 } : gearInfo(speed, car.top);
  const gear = gi.gear, rpm = clamp(gi.rpm, 0.18, 1.05);
  if (gear !== Synth.lastGear) {
    if (racing && speed > 40) { if (gear < Synth.lastGear) playSfx('downshift', 0.55); else sfxShift(); }
    Synth.lastGear = gear;
  }
  const load = (countdownOn ? 0.65 + 0.35 * Math.abs(Math.sin(now / 150))
    : clamp(0.42 + (o.throttle || 0) * 0.55 + speed / Math.max(1, car.top) * 0.35 + (o.nitro ? 0.22 : 0), 0.35, 1.25)) * (o.slowmo ? 0.42 : 1); // v11: som abafado na câmera lenta
  // crossfade entre loops idle/low/mid/high conforme RPM (volumes só quando mudam)
  const layers = [['engIdle', 0.30], ['engLow', 0.52], ['engMid', 0.74], ['engHigh', 0.97]];
  const master = AudioSys.wantEngine ? 0.62 * load : 0;
  // só as 2 camadas mais próximas do RPM tocam; as outras PAUSAM (antes os
  // 4 loops + vento + drift + freio decodificavam juntos e travavam o iPhone)
  const ranked = layers.map(([k, center]) => ({ k, center, w: Math.max(0, 1 - Math.abs(rpm - center) / 0.30) }))
    .sort((a, b) => b.w - a.w);
  ranked.forEach(({ k, center, w }, idx) => {
    const el = AudioSys.els[k]; if (!el) return;
    const vol = idx < 2 ? Math.round(master * w * w * 20) / 20 : 0; // volume quantizado
    if (Math.abs(el.volume - vol) > 0.04) el.volume = clamp(vol, 0, 1);
    if (vol > 0.01) {
      const rate = clamp((0.82 + (rpm - center) * 0.85) * (o.slowmo ? 0.55 : 1), 0.4, 1.32);
      if (Math.abs(el.playbackRate - rate) > 0.05) el.playbackRate = rate;
      if (el.paused) tryPlay(el);
    } else if (!el.paused) el.pause();
  });
  const wind = AudioSys.els.wind;
  if (wind) {
    const wv = AudioSys.wantEngine ? clamp((speed - 90) / 260, 0, 1) * 0.30 : 0;
    if (Math.abs(wind.volume - wv) > 0.04) wind.volume = Math.round(wv * 20) / 20;
    if (wv > 0.02) {
      const wr = clamp(0.75 + speed / 420, 0.75, 1.6);
      if (Math.abs(wind.playbackRate - wr) > 0.06) wind.playbackRate = wr;
      if (wind.paused) tryPlay(wind);
    } else if (!wind.paused) wind.pause();
  }
  // drift/freio em arquivo (loops pré-carregados)
  const setLoopVol = (el, v) => { if (el && Math.abs(el.volume - v) > 0.04) { el.volume = v; if (v > 0 && el.paused) tryPlay(el); if (v === 0 && !el.paused) el.pause(); } };
  setLoopVol(AudioSys.els.drift, o.drifting ? 0.5 : 0);
  setLoopVol(AudioSys.els.brake, o.braking && speed > 70 && !o.drifting ? 0.32 : 0);
  // camada sintetizada opcional, atualizada 1x a cada 2 chamadas (v7: menos
  // automação de parâmetros por segundo; drift/freio ficam só nos arquivos)
  AudioSys.synthTick = (AudioSys.synthTick || 0) + 1;
  if (Synth.ok && Synth.ctx && Synth.ctx.state === 'running' && AudioSys.synthTick % 2 === 0) {
    const t = Synth.ctx.currentTime;
    const base = 40 + rpm * 175 + (o.nitro ? 12 : 0);
    Synth.osc1.frequency.setTargetAtTime(base, t, 0.04);
    Synth.osc2.frequency.setTargetAtTime(base * 2.02, t, 0.04);
    Synth.sub.frequency.setTargetAtTime(base * 0.5, t, 0.04);
    Synth.filter.frequency.setTargetAtTime(480 + rpm * 2800 + (o.nitro ? 700 : 0), t, 0.06);
    Synth.gain.gain.setTargetAtTime(AudioSys.wantEngine ? 0.030 * load : 0, t, 0.08);
    Synth.noiseGain.gain.setTargetAtTime(AudioSys.wantEngine ? 0.006 + rpm * 0.022 : 0, t, 0.09);
    if (Synth.driftGain.gain.value) Synth.driftGain.gain.setTargetAtTime(0, t, 0.05);
    if (Synth.brakeGain.gain.value) Synth.brakeGain.gain.setTargetAtTime(0, t, 0.05);
  }
}
function engineStop() {
  AudioSys.wantEngine = false;
  AudioSys.wasNitro = false;
  AudioSys.engineStep = -1;
  if (Synth.ok && Synth.ctx) {
    const t = Synth.ctx.currentTime;
    Synth.gain.gain.setTargetAtTime(0, t, 0.09);
    Synth.noiseGain.gain.setTargetAtTime(0, t, 0.09);
    Synth.driftGain.gain.setTargetAtTime(0, t, 0.05);
    Synth.brakeGain.gain.setTargetAtTime(0, t, 0.05);
  }
  for (const k of ['engine', 'engIdle', 'engLow', 'engMid', 'engHigh', 'wind', 'drift', 'brake']) {
    const el = AudioSys.els[k];
    if (el && !el.paused) el.pause();
  }
}
// botão de som (menu + HUD): controla TODOS os elementos de áudio
function refreshSoundBtns() { document.querySelectorAll('.soundBtn').forEach(b => b.textContent = save.sound ? '🔊' : '🔇'); refreshSoundHint(); }
document.querySelectorAll('.soundBtn').forEach(b => b.addEventListener('click', () => {
  save.sound = !save.sound; persist(); refreshSoundBtns();
  audioInit();
  for (const el of allAudioEls()) el.muted = !save.sound;
  if (Synth.master) Synth.master.gain.value = save.sound ? 0.9 : 0;
  if (save.sound) synthResume();
  if (save.sound) { unlockAudio(); if (AudioSys.mode === 'menu') { tryPlay(AudioSys.els.menu); fadeMusic(0.55); } }
  else { clearInterval(musicFade); musicFade = null; AudioSys.els.menu.pause(); engineStop(); if (AudioSys.mode === 'race') AudioSys.wantEngine = true; }
}));
refreshSoundBtns(); refreshSoundHint();
function onUserGesture() {
  unlockAudio();
  if (matchMedia('(pointer:coarse)').matches && innerHeight > innerWidth) tryLandscape();
}
for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(ev, onUserGesture, { passive: true });
document.addEventListener('visibilitychange', () => {
  audioInit();
  if (document.hidden) { AudioSys.els.menu.pause(); } // pausa a música ao sair da aba
  else if (save.sound && AudioSys.unlocked && AudioSys.mode === 'menu') { tryPlay(AudioSys.els.menu); fadeMusic(0.55); }
});
addEventListener('pageshow', () => { if (save.sound && AudioSys.unlocked && AudioSys.mode === 'menu' && !document.hidden) tryPlay(AudioSys.els.menu); });
document.addEventListener('click', e => { if (e.target.closest('button') && !e.target.closest('.soundBtn')) sfxClick(); });
const _po = $('portraitOk'); if (_po) _po.onclick = () => document.body.classList.add('portrait-ok');
// v6: horizontal desde o início sem aviso bloqueante — fullscreen+lock no gesto;
// em pé, o layout se adapta (CSS) e o jogo continua usável.
function tryLandscape() {
  if (!matchMedia('(pointer:coarse)').matches) return;
  const el = document.documentElement;
  const go = () => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); };
  if (!document.fullscreenElement && el.requestFullscreen) {
    const p = el.requestFullscreen({ navigationUI: 'hide' });
    if (p && p.then) p.then(go).catch(() => { try { el.requestFullscreen().then(go).catch(() => {}); } catch (e) {} });
    else go();
  } else go();
}

// ---------- showroom do menu / pódio (v5.0) ----------
let menuLoopId = null, podiumMode = false;
function menuFrame() {
  menuLoopId = null;
  if (racing || countdownOn) return;
  const variant = Math.max(0, CARS.findIndex(c => c.id === save.car));
  let ok = false;
  if (window.Race3D && Race3D.supported && Race3D.renderShowroom) {
    try { ok = Race3D.renderShowroom({ variant, color: save.color, custom: save.custom, podium: podiumMode }); } catch (e) { ok = false; }
  }
  document.body.classList.toggle('showroom3d', !!ok);
  if (ok) { // limpa o overlay 2D (popups/confete do pódio continuam)
    const W = canvas.width, H = canvas.height;
    if (W && H) {
      ctx.clearRect(0, 0, W, H);
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i]; pt.t += 1 / 60;
        if (pt.t >= pt.life) { particles.splice(i, 1); continue; }
        pt.x += pt.vx / 60; pt.y += pt.vy / 60;
        if (pt.type === 'confetti') { pt.rot += 0.12; ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot); ctx.globalAlpha = clamp(1 - pt.t / pt.life, 0, 1); ctx.fillStyle = pt.color; ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2); ctx.restore(); }
        if (pt.type === 'firework') { pt.vy += 3.5; ctx.strokeStyle = pt.color; ctx.globalAlpha = clamp(1 - pt.t / pt.life, 0, 1); ctx.lineWidth = pt.size; ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x - pt.vx * 0.045, pt.y - pt.vy * 0.045); ctx.stroke(); }
      }
      ctx.globalAlpha = 1;
    }
  } else { // fallback animado: carro em destaque com parallax, nunca tela vazia
    drawMenuFallback();
  }
  menuLoopId = requestAnimationFrame(menuFrame);
}
function drawMenuFallback() {
  const W = canvas.width, H = canvas.height; if (!W || !H) return;
  const t = performance.now() / 1000;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1a2028'); g.addColorStop(0.55, '#141a20'); g.addColorStop(1, '#0c0f13'); // estúdio neutro v12
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 5; i++) { // faixas de luz do estúdio deslizando
    const x = ((i / 5 + t * 0.015) % 1) * W;
    ctx.fillStyle = i % 2 ? 'rgba(200,214,224,.07)' : 'rgba(224,216,200,.05)';
    ctx.fillRect(x, 0, W * 0.035, H);
  }
  ctx.fillStyle = 'rgba(16,19,23,.92)'; ctx.fillRect(0, H * 0.78, W, H * 0.22);
  ctx.strokeStyle = 'rgba(216,221,224,.55)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(W * 0.68, H * 0.80, W * 0.20, H * 0.045, 0, 0, 7); ctx.stroke();
  const bob = Math.sin(t * 2.1) * H * 0.006;
  const sway = Math.sin(t * 0.55) * W * 0.012;
  drawCarSprite(W * 0.68 + sway, H * 0.815 + bob, W * 0.34, save.color,
    Math.max(0, CARS.findIndex(c => c.id === save.car)), Math.sin(t * 0.55) * 0.012, null);
}
function startMenuLoop(podium) {
  podiumMode = !!podium;
  if (menuLoopId === null && !racing && !countdownOn) menuLoopId = requestAnimationFrame(menuFrame);
}
function stopMenuLoop() {
  if (menuLoopId !== null) cancelAnimationFrame(menuLoopId);
  menuLoopId = null; podiumMode = false;
  document.body.classList.remove('showroom3d');
}
function hideResults() { $('results').classList.add('hidden'); startMenuLoop(false); }
// v9.0: voltar pra tela inicial de verdade (antes o MENU só escondia o pódio
// e o jogador ficava preso na aba/estado da corrida). Limpa todo o estado.
function goHome() {
  racing = false; countdownOn = false; finishing = false; soloMode = false; offlineMode = false;
  $('results').classList.add('hidden');
  $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
  const fb = $('finishBanner'); if (fb) fb.classList.add('hidden');
  const cd = $('countdown'); if (cd) cd.classList.add('hidden');
  const lights = $('startLights'); if (lights) lights.classList.add('hidden');
  particles.length = 0; popups.length = 0;
  ctx.clearRect(0, 0, canvas.width, canvas.height); // nenhum resíduo 2D sobre o showroom
  engineStop(); setMusicMode('menu');
  exitRaceMode();
  showTab('inicio');
  startMenuLoop(false);
}

// ---------- corrida ----------
function startCountdown(sec) {
  stopMenuLoop();
  $('results').classList.add('hidden'); $('hud').classList.remove('hidden'); $('touch').classList.remove('hidden');
  me.progress = 0; me.speed = 0; me.lane = 0; me.nitro = 50; me.tilt = 0; me.steerVel = 0; me.latVel = 0; me.yaw = 0; me.yawVel = 0; me.gear = 1; me.rpm = 0.24; me.pitch = 0; me.roll = 0; me.jumpH = 0; me.jumpVy = 0; me.slip = 0; sparkBurst3d = null;
  finishedSent = false; finishing = false; xpAwardedThisRace = false; resetArcade(); lastXpHtml = ''; rivals.clear();
  if (offlineMode) for (const b of bots) rivals.set(b.id, b);
  buildTrackItems(); jumpT = 0;
  particles.length = 0; raceElapsed = 0; shake = 0;
  traffic = Array.from({ length: offlineMode ? 18 : 30 }, (_, i) => {
    const oncoming = i % 3 === 2; // v11: trânsito vivo nos dois sentidos
    return {
      at: 250 + i * 145 + Math.random() * 80,
      lane: oncoming ? -(0.75 + Math.random() * 1.15) : (Math.random() * 2 - 1) * 1.8,
      latVel: 0, yaw: oncoming ? Math.PI : 0, yawVel: 0,
      color: COLORS[(i * 3 + 1) % COLORS.length],
      variant: i % CARS.length,
      speed: oncoming ? -(62 + Math.random() * 42) : 70 + Math.random() * 55,
      dir: oncoming ? -1 : 1,
      passed: false,
    };
  });
  popups.length = 0; lastPlace = 1; lastLap = 1; coolShown = false; lastFireworkAt = 0;
  perfScale = isCoarse() ? 0.85 : 1; frameEmaMs = 16; frameCount = 0; goodFrames = 0;
  enterRaceMode();
  setMusicMode('race'); engineStart();
  countdownOn = true; countdownStartAt = performance.now(); countdownTotal = sec;
  minimapBg = null; drawMinimap();
  const cd = $('countdown'); cd.classList.remove('hidden');
  const fb = $('finishBanner'); if (fb) fb.classList.add('hidden');
  const lights = $('startLights');
  const setLights = nRed => { if (!lights) return; lights.classList.remove('hidden'); [...lights.children].forEach((el, i) => { el.className = nRed === 'green' ? 'green' : (i < nRed ? 'red' : ''); }); };
  let n = sec;
  const showNum = v => { sfxBeep(v === 'VAI!'); cd.textContent = v; cd.classList.remove('pop'); void cd.offsetWidth; cd.classList.add('pop'); };
  showNum(n); setLights(sec + 2);
  const iv = setInterval(() => { n--; if (n <= 0) { clearInterval(iv); showNum('VAI!'); setLights('green'); setTimeout(() => { cd.classList.add('hidden'); if (lights) lights.classList.add('hidden'); }, 650); } else { showNum(n); setLights(n + 2); } }, 1000);
  lastT = performance.now();
  requestAnimationFrame(loop);
}
function beginRace() { countdownOn = false; racing = true; lastT = performance.now(); raceStartAt = performance.now(); }
function startSolo() { // treino solo contra o relógio (sem sala, não mexe no multiplayer)
  if (roomCode || racing || countdownOn) return;
  save.name = save.name || 'Piloto'; persist();
  soloMode = true; currentMap = save.map; raceLength = LAP_LEN * RACE_LAPS; renderMaps();
  startCountdown(3);
  setTimeout(() => { if (soloMode) beginRace(); }, 3000);
}
function resultsPanel(title, sub, rowsHtml, prize, bestHtml, buttonsHtml) {
  return `<div class="resPanel"><div class="ccKicker">🏁 Resultado oficial</div><h2>${title}</h2><div class="resSub">${sub}</div>${rowsHtml}` +
    (prize ? `<div class="resPrize">🪙 +${prize.toLocaleString('pt-BR')} moedas</div>` : '') +
    (bestHtml || '') +
    `<div class="resBtns">${buttonsHtml}</div></div>`;
}
function showSoloResults() {
  finishing = false;
  const timeMs = raceElapsed;
  const prevBest = save.bestSolo2 || null; // v9: recorde das 2 voltas
  const isRecord = !prevBest || timeMs < prevBest;
  if (isRecord) save.bestSolo2 = Math.round(timeMs);
  const prize = 200 + (isRecord && prevBest ? 300 : 0);
  save.coins += prize; const xpHtml = awardRaceXP(1, 1, 'solo'); persist();
  engineStop(); setMusicMode('menu'); sfxFanfare(); setTimeout(sfxCoin, 650);
  const soloMap = MAPS.find(m => m.id === currentMap);
  $('results').innerHTML = resultsPanel('⏱️ Contra o relógio', soloMap ? esc(soloMap.circuit) : '',
    `<div class="resRow me"><span class="rk">⭐</span>${esc(save.name || 'Você')}<span class="tm">${fmtTime(timeMs)}${isRecord ? ' 🏆' : ''}</span></div>`,
    prize,
    (prevBest && !isRecord ? `<div class="resBest">Seu recorde: ${fmtTime(prevBest)}</div>` : (isRecord ? '<div class="resBest">🏆 Novo recorde pessoal!</div>' : '')) + xpHtml,
    `<button class="primary" id="againBtn">CORRER DE NOVO</button><button class="ghost" id="menuBtn" style="margin-top:0">🏠 INÍCIO</button>`);
  const _fb = $('finishBanner'); if (_fb) _fb.classList.add('hidden');
  $('results').classList.remove('hidden');
  $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
  soloMode = false; exitRaceMode(); startMenuLoop(true);
  $('againBtn').onclick = () => { $('results').classList.add('hidden'); startSolo(); };
  $('menuBtn').onclick = goHome;
}

// ---------- modo OFFLINE contra bots (sem servidor) ----------
const BOT_NAMES = ['Rafa Turbo', 'Luna Veloz', 'Caio Drift', 'Bia Nitro', 'Enzo Apex', 'Malu Curva', 'Theo Foguete'];
const DIFFICULTY = {
  facil:   { top: 0.80, accel: 0.78, mistake: 0.55, nitro: 0.35, label: 'Fácil' },
  normal:  { top: 0.90, accel: 0.92, mistake: 0.30, nitro: 0.65, label: 'Normal' },
  dificil: { top: 0.99, accel: 1.04, mistake: 0.14, nitro: 1.0,  label: 'Difícil' },
};
function startOffline() {
  if (racing || countdownOn) return;
  if (roomCode) return alert('Você está numa sala multiplayer. Saia da sala pra jogar offline contra bots.');
  save.name = save.name || 'Piloto'; persist();
  soloMode = false; offlineMode = true; currentMap = save.map; raceLength = LAP_LEN * RACE_LAPS; renderMaps();
  const diff = DIFFICULTY[save.difficulty] || DIFFICULTY.normal;
  const myIdx = Math.max(0, CARS.findIndex(c => c.id === save.car));
  bots = BOT_NAMES.map((name, i) => {
    const carIdx = clamp(myIdx + (i % 3) - 1, 0, CARS.length - 1);
    const car = CARS[carIdx];
    return {
      id: 'bot' + i, name, car: car.id, variant: carIdx,
      color: COLORS[(i * 2 + 1) % COLORS.length],
      progress: 12 + i * 10, speed: 0, lane: (i % 2 ? 1 : -1) * (0.85 + (Math.floor(i / 2) % 2) * 0.85),
      targetLane: (i % 2 ? 0.85 : -0.85), laneTimer: 1 + i * 0.7, latVel: 0, yaw: 0, yawVel: 0,
      skill: (0.94 + hash(i * 31 + 7) * 0.10) * diff.top,
      accelK: (0.92 + hash(i * 17 + 3) * 0.16) * diff.accel,
      topSpeed: car.top, accel: car.accel, nitro: 40 + hash(i * 13) * 50,
      nitroOn: false, mistakeT: 0, finished: false, place: null, finishMs: null,
      brakeK: 0.85 + hash(i * 41 + 5) * 0.35, pace: 0.97 + hash(i * 53 + 9) * 0.06,
      wreckedUntil: 0, wreckSpin: 0, aggression: 0.35 + hash(i * 71 + 2) * 0.6, lastHitAt: 0, lastHitByPlayerAt: 0,
      _tilt: 0, _lastLane: 0, pitch: 0, roll: 0,
    };
  });
  startCountdown(3);
  setTimeout(() => { if (offlineMode) beginRace(); }, 3000);
}
function updateBots(dt) {
  const diff = DIFFICULTY[save.difficulty] || DIFFICULTY.normal;
  for (const b of bots) {
    if (b.wreckedUntil && performance.now() < b.wreckedUntil) { // capotando: gira, perde velocidade
      b.speed = Math.max(18, b.speed - 190 * dt);
      b.yaw = (b.yaw || 0) + (b.wreckSpin || 6) * dt;
      b.progress += b.speed / 3.6 * dt;
      if (Math.random() < 0.5) sparkBurst3d = { lane: clamp((b.lane - me.lane) * 0.6, -1, 1), strength: 0.7 };
      continue;
    }
    if (b.wreckedUntil && performance.now() >= b.wreckedUntil) { // respawn atrás do jogador
      b.wreckedUntil = 0; b.yaw = 0; b.yawVel = 0;
      b.progress = Math.max(0, Math.min(b.progress, me.progress - 150 - Math.random() * 90));
      b.lane = (Math.random() * 2 - 1) * 1.5; b.targetLane = b.lane;
      b.speed = Math.max(120, me.speed * 0.82); b.nitro = 60;
    }
    if (b.finished) { b.speed = Math.max(90, b.speed - 60 * dt); b.progress += b.speed / 3.6 * dt; continue; }
    const curv = Math.abs(curvatureAt(b.progress + 95 + b.brakeK * 70)); // ponto de freada próprio
    let targetTop = b.topSpeed * b.skill;
    if (curv > 0.0016) targetTop *= clamp(1 - (curv - 0.0016) * 95 * b.brakeK, 0.60, 1); // freia pra curva
    // ritmo humano: leve elástico em relação ao jogador (sem teleporte)
    const gap = b.progress - me.progress;
    targetTop *= clamp(1 - gap / 5200, 0.94, 1.06) * b.pace;
    // nitro em reta, quando tem carga
    b.nitroOn = curv < 0.0008 && b.nitro > 18 && hash(Math.floor(raceElapsed / 900) + b.id.length * 7 + b.progress / 300) < diff.nitro;
    if (b.nitroOn) { targetTop += 48; b.nitro = Math.max(0, b.nitro - 30 * dt); }
    else b.nitro = Math.min(100, b.nitro + 5 * dt);
    if (b.mistakeT > 0) { b.mistakeT -= dt; targetTop *= 0.72; } // errou: alivia o pé
    else if (Math.random() < diff.mistake * dt * 0.16) b.mistakeT = 0.7 + Math.random() * 0.9;
    if (b.speed < targetTop) { const bGi = gearInfo(b.speed, b.topSpeed); const bTorque = 0.6 + 0.55 * Math.sin(Math.min(1, bGi.rpm) * Math.PI * 0.82); b.speed = Math.min(targetTop, b.speed + b.accel * b.accelK * bTorque * dt * (1 - b.speed / (targetTop * 1.3))); b.pitch = lerp(b.pitch || 0, -0.03, 0.08); }
    else b.speed = Math.max(targetTop, b.speed - 115 * dt);
    // escolha de faixa: troca de tempos em tempos, desvia de obstáculos/trânsito/jogador
    b.laneTimer -= dt;
    if (b.laneTimer <= 0) { b.laneTimer = 1.6 + Math.random() * 2.6; b.targetLane = (Math.random() * 2 - 1) * 1.85; }
    for (const o of obstacles) {
      const d = o.at - b.progress;
      if (d > 0 && d < 85 && Math.abs(o.lane - b.lane) < 0.55 && o.type !== 'ramp') b.targetLane = clamp(o.lane + (b.lane >= o.lane ? 0.9 : -0.9), -2.0, 2.0);
    }
    for (const tr of traffic) {
      const d = tr.at - b.progress;
      if (d > 0 && d < 60 && Math.abs(tr.lane - b.lane) < 0.5) b.targetLane = clamp(tr.lane + (b.lane >= tr.lane ? 0.9 : -0.9), -2.0, 2.0);
    }
    const dp = me.progress - b.progress;
    // v11: bots agressivos — colado atrás e mais rápido, mira no jogador pra derrubar
    if (dp > 2 && dp < 34 && b.speed > me.speed + 14 && Math.random() < b.aggression) b.targetLane = clamp(me.lane, -2.0, 2.0);
    else if (dp > 0 && dp < 45 && Math.abs(me.lane - b.lane) < 0.5) b.targetLane = clamp(me.lane + (b.lane >= me.lane ? 0.9 : -0.9), -2.0, 2.0);
    for (const o of bots) {
      if (o === b) continue;
      const d = o.progress - b.progress;
      if (d > 0 && d < 26 && Math.abs(o.lane - b.lane) < 0.48) { b.targetLane = clamp(o.lane + (b.lane >= o.lane ? 0.9 : -0.9), -2.0, 2.0); b.speed = Math.min(b.speed, o.speed + 18); }
    }
    const prevLane = b.lane;
    b.lane += clamp(b.targetLane - b.lane, -dt * (1.25 + b.speed / 260), dt * (1.25 + b.speed / 260)); // troca de faixa progressiva
    b.lane = clamp(b.lane - curvatureAt(b.progress) * Math.pow(b.speed / 3.6, 2) * 0.011 * dt, -2.05, 2.05);
    // impulso lateral de batidas + giro da carroceria (mola amortecida)
    b.lane = clamp(b.lane + (b.latVel || 0) * dt, -2.1, 2.1);
    b.latVel = (b.latVel || 0) * Math.pow(0.015, dt);
    b.yawVel = (b.yawVel || 0) + ((0 - (b.yaw || 0)) * 22 - (b.yawVel || 0) * 6.5) * dt;
    b.yaw = clamp((b.yaw || 0) + b.yawVel * dt, -0.6, 0.6);
    b._tilt = lerp(b._tilt || 0, clamp((b.lane - prevLane) * 2.4, -0.08, 0.08), 0.18);
    b.progress += b.speed / 3.6 * dt;
    // bot coleta nitro da pista
    for (const pk of nitroPickups) if (!pk.taken && Math.abs(pk.at - b.progress) < 7 && Math.abs(pk.lane - b.lane) < 0.55) { pk.taken = true; b.nitro = Math.min(100, b.nitro + 40); }
    if (b.progress >= raceLength && !b.finished) {
      b.finished = true; b.finishMs = raceElapsed;
      b.place = 1 + bots.filter(x => x.finished && x !== b).length + (me.progress >= raceLength ? 1 : 0);
      spawnPopup(`${b.name} chegou!`, '#ffb74d');
    }
  }
  // impactos entre bots (e com trânsito/obstáculos): separação posicional,
  // troca de momento e giro — ninguém atravessa ninguém.
  const botHit = (a, b, bMovable) => {
    const dLong = b.progress - a.progress, dLane = b.lane - a.lane;
    if (Math.abs(dLong) >= 4.6 || Math.abs(dLane) >= 0.5) return;
    const side = dLane >= 0 ? 1 : -1;
    const penLane = 0.5 - Math.abs(dLane), penLong = 4.6 - Math.abs(dLong);
    if (penLane < penLong) {
      a.lane -= side * penLane * 0.55;
      if (bMovable) b.lane += side * penLane * 0.45;
    } else if (dLong > 0) a.progress -= penLong * 0.5;
    const rel = clamp((a.speed - Math.abs(b.speed)) / 3.6, -18, 18); // contramão não zera o bot
    if (dLong > -1 && rel > 0.5) {
      a.speed -= rel * 3.6 * 0.6;
      if (bMovable) b.speed += rel * 3.6 * 0.36;
    }
    // v11: impacto forte bot×bot/trânsito derruba o da frente
    if (bMovable && dLong > -1 && rel > 8.5) {
      const byPlayer = performance.now() - (b.lastHitByPlayerAt || 0) < 2600;
      takedownRival(b, byPlayer ? 'transito' : 'direto', byPlayer);
    }
    const imp = side * clamp(0.5 + Math.abs(rel) * 0.14, 0.5, 2.1);
    a.latVel = (a.latVel || 0) - imp;
    a.yawVel = (a.yawVel || 0) - side * clamp(0.2 + Math.abs(rel) * 0.05, 0.2, 0.9);
    if (bMovable) {
      b.latVel = (b.latVel || 0) + imp * 0.8;
      b.yawVel = (b.yawVel || 0) + side * clamp(0.2 + Math.abs(rel) * 0.05, 0.2, 0.9);
      b.targetLane = clamp(b.lane + side * 0.5, -2.0, 2.0);
    }
    a.targetLane = clamp(a.lane - side * 0.5, -2.0, 2.0);
  };
  for (let i = 0; i < bots.length; i++) {
    const a = bots[i];
    if (a.finished) continue;
    for (let j = i + 1; j < bots.length; j++) if (!bots[j].finished) botHit(a, bots[j], true);
    for (const tr of traffic) botHit(a, { progress: tr.at, lane: tr.lane, speed: tr.speed }, false);
    for (const o of obstacles) {
      if (o.hit || o.type === 'ramp') continue;
      if (Math.abs(o.at - a.progress) < 3.4 && Math.abs(o.lane - a.lane) < 0.5) {
        o.hit = true;
        a.speed *= o.type === 'cone' ? 0.86 : 0.62;
        a.latVel = (a.latVel || 0) + (a.lane >= o.lane ? 1 : -1) * 1.1;
        a.yawVel = (a.yawVel || 0) + (a.lane >= o.lane ? 1 : -1) * 0.5;
      }
    }
  }
}
function showOfflineResults() {
  finishing = false;
  const rows = [{ name: save.name || 'Você', me: true, progress: raceLength, finishMs: raceElapsed },
    ...bots.map(b => ({ name: b.name, progress: Math.min(b.progress, raceLength), finishMs: b.finishMs }))]
    .sort((a, b) => (b.progress - a.progress) || ((a.finishMs ?? 1e12) - (b.finishMs ?? 1e12)));
  const place = rows.findIndex(r => r.me) + 1;
  const prize = PRIZES[Math.min(place, 8) - 1] || 80;
  save.coins += prize; const xpHtml = awardRaceXP(place, rows.length, 'offline'); persist();
  engineStop(); setMusicMode('menu'); sfxFanfare(); setTimeout(sfxCoin, 650);
  const diff = DIFFICULTY[save.difficulty] || DIFFICULTY.normal;
  const offMap = MAPS.find(m => m.id === currentMap);
  $('results').innerHTML = resultsPanel(
    place === 1 ? '🏆 Vitória!' : `🏁 ${place}º lugar`,
    `${offMap ? esc(offMap.circuit) + ' · ' : ''}Offline · ${diff.label}`,
    rows.map((r, i) => `<div class="resRow ${r.me ? 'me' : ''}"><span class="rk">${i + 1}º</span>${esc(r.name)}${r.me ? ' ⭐' : ''}<span class="tm">${r.finishMs ? fmtTime(r.finishMs) : Math.floor(r.progress) + ' m'}</span></div>`).join(''),
    prize,
    `<div class="resBest">Seu tempo: ${fmtTime(raceElapsed)} · Nível ${levelInfo(save.xp).level}</div><div class="resBest">🔥 Score ${arcade.score.toLocaleString('pt-BR')} · 💥 ${arcade.takedowns} derrubadas</div>` + xpHtml,
    `<button class="primary" id="againBtn">CORRER DE NOVO</button><button class="ghost" id="menuBtn" style="margin-top:0">🏠 INÍCIO</button>`);
  const _fb = $('finishBanner'); if (_fb) _fb.classList.add('hidden');
  $('results').classList.remove('hidden');
  $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
  offlineMode = false; exitRaceMode(); startMenuLoop(true);
  spawnConfetti(canvas.width, canvas.height);
  $('againBtn').onclick = () => { $('results').classList.add('hidden'); startOffline(); };
  $('menuBtn').onclick = goHome;
}

function myPlace() {
  let place = 1;
  for (const r of rivals.values()) if (r.progress > me.progress) place++;
  return place;
}
function fmtTime(ms) {
  const s = ms / 1000, m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${(s - m * 60).toFixed(2).padStart(5, '0')}`;
}

// ---------- minimapa (trajeto pré-renderizado; só os pontos se movem) ----------
const minimapEl = $('minimap'), minimapCtx = minimapEl ? minimapEl.getContext('2d') : null;
let minimapBg = null, minimapBgFor = -1;
function minimapPoint(s, w, h) {
  const pt = trackPoint(s, _tp1);
  const b = minimapBg.bounds;
  return [b.pad + (pt.x - b.minX) * b.k, h - b.pad - (pt.y - b.minY) * b.k];
}
function buildMinimapBg(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const pt of trackPts) { minX = Math.min(minX, pt.x); maxX = Math.max(maxX, pt.x); minY = Math.min(minY, pt.y); maxY = Math.max(maxY, pt.y); }
  const pad = 14, k = Math.min((w - pad * 2) / (maxX - minX || 1), (h - pad * 2) / (maxY - minY || 1));
  minimapBg = { canvas: c, bounds: { minX, minY, k, pad } };
  minimapBgFor = raceLength;
  const xy = s => minimapPoint(s, w, h);
  g.lineJoin = g.lineCap = 'round';
  for (const [lw, col] of [[9, 'rgba(255,255,255,.85)'], [5, '#26304a']]) {
    g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
    for (let s = 0; s <= LAP_LEN; s += 20) { const [x, y] = xy(s); s === 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.stroke();
  }
  const [sx, sy] = xy(0), [fx, fy] = xy(LAP_LEN - 1); // largada/chegada na mesma linha (2 voltas)
  g.fillStyle = '#00e676'; g.beginPath(); g.arc(sx, sy, 5, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(fx, fy, 5.5, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#111'; g.beginPath(); g.arc(fx, fy, 2.2, 0, 7); g.fill();
}
function drawMinimap() {
  if (!minimapCtx) return;
  const w = minimapEl.width, h = minimapEl.height;
  if (!minimapBg || minimapBgFor !== raceLength) buildMinimapBg(w, h);
  minimapCtx.clearRect(0, 0, w, h);
  minimapCtx.drawImage(minimapBg.canvas, 0, 0);
  for (const r of rivals.values()) {
    const [x, y] = minimapPoint(r.progress, w, h);
    minimapCtx.fillStyle = /^#[0-9a-f]{6}$/i.test(r.color || '') ? r.color : '#fff';
    minimapCtx.strokeStyle = 'rgba(0,0,0,.6)'; minimapCtx.lineWidth = 1.2;
    minimapCtx.beginPath(); minimapCtx.arc(x, y, 4.5, 0, 7); minimapCtx.fill(); minimapCtx.stroke();
  }
  const [mx, my] = minimapPoint(me.progress, w, h);
  minimapCtx.fillStyle = '#ffd54a'; minimapCtx.strokeStyle = '#fff'; minimapCtx.lineWidth = 2.2;
  minimapCtx.beginPath(); minimapCtx.arc(mx, my, 6.5, 0, 7); minimapCtx.fill(); minimapCtx.stroke();
}
const hudEls = { lap: $('hudLapTxt'), pos: $('hudPos'), dist: $('hudDist'), speed: $('hudSpeed'), gear: $('hudGear'), rpmFill: $('rpmFill'), pct: $('hudPct'), time: $('hudTime'), nitroFill: $('nitroFill'), nitroBar: $('nitroBar'), ranking: $('ranking') };
const hudCache = {}; let lastHudAt = 0;
function spawnParticle(p) { if (particles.length < 170) particles.push(p); }
function burstSparks(x, y, n) {
  for (let i = 0; i < n; i++) spawnParticle({
    type: 'spark', x, y,
    vx: (Math.random() * 2 - 1) * 420, vy: -Math.random() * 260 - 40,
    life: 0.35 + Math.random() * 0.4, t: 0, size: 1.5 + Math.random() * 2.5,
  });
}

function loop(t) {
  // v12.1 segurança da largada: agenda o próximo frame ANTES de tudo — uma
  // falha de gráfico nunca mata o loop nem congela a partida (lição da 13.0)
  if (racing || countdownOn || finishing) requestAnimationFrame(loop);
  const rawMs = t - lastT;
  const rawDt = Math.min(0.05, rawMs / 1000 || 0.016); lastT = t; // dt com teto: não espirala
  if (arcade.slowmo > 0) arcade.slowmo = Math.max(0, arcade.slowmo - rawDt);
  const timeScale = arcade.slowmo > 0 ? 0.30 : 1; // v11: câmera lenta de derrubada/impacto
  const dt = rawDt * timeScale;
  frameCount++;
  if (rawMs > 0 && rawMs < 250) frameEmaMs = frameEmaMs * 0.95 + rawMs * 0.05;
  if ((racing || countdownOn) && frameCount % 30 === 0) {
    if (frameEmaMs > 21 && perfScale > 0.5) { perfScale = Math.max(0.5, perfScale - 0.14); goodFrames = 0; resize(); }
    else if (frameEmaMs < 15.5 && perfScale < 1) { if (++goodFrames >= 4) { perfScale = Math.min(1, perfScale + 0.07); goodFrames = 0; resize(); } }
    else goodFrames = 0;
  }
  if (arcade.bannerUntil && performance.now() > arcade.bannerUntil) { const _bb = $('arcadeBanner'); if (_bb) _bb.classList.add('hidden'); arcade.bannerUntil = 0; }
  const car = CARS.find(c => c.id === save.car);
  const W = canvas.width, H = canvas.height;
  const usingNitro = racing && (keys[' '] || keys['shift'] || touch.nitro) && me.nitro > 0;
  if (racing) {
    raceElapsed = performance.now() - raceStartAt;
    const top = car.top + (usingNitro ? 62 + arcade.mult * 7 : 0); // v11: boost arcade + multiplicador empurra o topo
    if (usingNitro) {
      me.nitro = Math.max(0, me.nitro - 27 * dt);
      arcade.boostChain += dt;
      if (arcade.boostChain > 2.3 && arcade.mult < 4) { // queimou boost sem bater: multiplicador sobe
        arcade.boostChain = 0; arcade.mult++;
        me.nitro = Math.min(100, me.nitro + 26);
        arcadeBanner('BOOST x' + arcade.mult, '#dfe9ee');
        awardTrick('mult' + arcade.mult, 'BOOST x' + arcade.mult, 150, 0, 0);
        sfxNitro();
      }
    } else { me.nitro = Math.min(100, me.nitro + 3.2 * dt); arcade.boostChain = Math.max(0, arcade.boostChain - dt * 1.6); }
    const braking = keys['arrowdown'] || keys['s'] || touch.brake;
    brakingNow = !!braking;
    const steer = (keys['arrowleft'] || keys['a'] || touch.left ? -1 : 0) + (keys['arrowright'] || keys['d'] || touch.right ? 1 : 0);
    me.throttle = braking ? 0 : 1;
    // ----- física longitudinal v6: torque por marcha/RPM, arrasto, freio por aderência -----
    const gi0 = gearInfo(me.speed, car.top);
    me.gear = gi0.gear; me.rpm = gi0.rpm;
    const torqueCurve = 0.55 + 0.62 * Math.sin(Math.min(1, me.rpm) * Math.PI * 0.82); // pico no meio-alto do giro
    const gearMul = [1.55, 1.28, 1.08, 0.92, 0.80, 0.70][me.gear - 1];
    const powerK = (car.power / car.weight) / 0.30; // cv/kg normalizado
    const drive = Math.min(150, car.accel * 1.05 * torqueCurve * gearMul * clamp(powerK, 0.8, 1.25));
    const drag = 0.00042 * me.speed * me.speed + 1.6; // arrasto aerodinâmico + rolamento (km/h/s)
    const airborne = me.jumpH > 0.05;
    let accelNow = 0;
    if (braking) {
      const brakeDecel = (me.speed > 180 ? 185 : 155) * car.brake * car.grip;
      accelNow = -brakeDecel;
      me.speed = Math.max(0, me.speed - brakeDecel * dt);
    } else if (!airborne) {
      accelNow = drive * (1 - me.speed / (top * 1.22)) + (usingNitro ? 34 : 0) - drag * clamp(me.speed / top, 0, 1.15);
      me.speed = clamp(me.speed + accelNow * dt, 0, top + 18);
    } else {
      me.speed = Math.max(0, me.speed - drag * 0.35 * dt);
    }
    // transferência de peso visual: pitch ao acelerar/frear, roll ao esterçar
    me.pitch = lerp(me.pitch, clamp(-accelNow / 900, -0.055, 0.075), 1 - Math.pow(0.001, dt));
    // ----- direção: aderência lateral, sub/sobreesterço, drift controlado -----
    const speedMs = me.speed / 3.6;
    const gripLat = car.grip * (airborne ? 0.12 : 1);
    const steerAuthority = clamp(me.speed / 55, 0, 1) * (1.85 - clamp(me.speed / 360, 0, 1) * 0.55) * gripLat;
    const handbrakeDrift = braking && steer !== 0 && me.speed > 105 && !airborne;
    const understeer = clamp(1 - Math.max(0, me.speed - 210) / 520, 0.72, 1); // frente empurra em alta
    const targetLat = steer * steerAuthority * understeer * (handbrakeDrift ? 1.5 : 1);
    const latResponse = handbrakeDrift ? 0.00035 : 0.0022;
    me.latVel = lerp(me.latVel, targetLat, 1 - Math.pow(latResponse, dt));
    me.slip = lerp(me.slip, handbrakeDrift ? steer : clamp(me.latVel * 0.22, -0.6, 0.6), 1 - Math.pow(0.004, dt));
    if (handbrakeDrift) { me.nitro = Math.min(100, me.nitro + 9 * dt); me.yawVel += steer * 1.7 * dt; me.speed = Math.max(0, me.speed - 14 * dt); }
    const curvNow = curvatureAt(me.progress);
    if (curvNow && !airborne) {
      const latG = curvNow * speedMs * speedMs; // aceleração lateral exigida pela curva
      me.latVel -= latG * 0.016 * dt * 8 / Math.max(0.6, gripLat);
      if (Math.abs(latG) > 9.5 * gripLat) me.speed = Math.max(0, me.speed - (Math.abs(latG) - 9.5 * gripLat) * 2.2 * dt); // passou do limite: perde velocidade
    }
    me.roll = lerp(me.roll, clamp(me.latVel * 0.028 + curvNow * speedMs * speedMs * 0.0016, -0.075, 0.075), 1 - Math.pow(0.002, dt));
    me.lane += me.latVel * dt;
    if (Math.abs(me.lane) > LANE_MAX) { // muro lateral: raspa, faísca e volta
      const side = Math.sign(me.lane);
      me.lane = side * LANE_MAX;
      if (Math.sign(me.latVel) === side) {
        if (me.speed > 70 && Math.abs(me.latVel) > 0.7) {
          shake = Math.min(1, shake + 0.35);
          sparkBurst3d = { lane: side * 0.55, strength: 0.45 };
          burstSparks(W / 2 + side * W * 0.13, H * 0.86, 12);
          me.speed *= 0.94;
          if (performance.now() > crashCooldownUntil) { crashCooldownUntil = performance.now() + 700; sfxCrash(0.35); }
        }
        me.latVel *= -0.38;
        me.yawVel -= side * 0.55;
      }
    }
    me.steerVel = lerp(me.steerVel, me.latVel, 0.4);
    const targetYaw = clamp(me.latVel * 0.05 + steer * 0.03 + me.slip * 0.10, -0.24, 0.24);
    me.yawVel += ((targetYaw - me.yaw) * 26 - me.yawVel * 7) * dt;
    me.yaw = clamp(me.yaw + me.yawVel * dt, -0.6, 0.6);
    // salto da rampa com gravidade de verdade
    if (me.jumpH > 0 || me.jumpVy > 0) {
      me.jumpVy -= 21 * dt;
      me.jumpH = Math.max(0, me.jumpH + me.jumpVy * dt);
      if (me.jumpH === 0 && me.jumpVy < 0) { me.jumpVy = 0; shake = Math.min(1, shake + 0.22);
        if (arcade.airTime > 0.55) awardTrick('air', 'SALTO', 220, 16, 1200);
        arcade.airTime = 0; }
    }
    jumpT = me.jumpH > 0.05 ? 0.5 : 0;
    if (me.jumpH > 0.25) arcade.airTime += dt;
    me.progress += me.speed / 3.6 * dt;
    if (offlineMode) updateBots(dt);

    // ----- física de impacto carro-carro (v4.0) -----
    // Caixas de 4,6 m x 0,5 lane: separação posicional (não atravessa),
    // transferência de momento proporcional à velocidade relativa e ao
    // ângulo, impulso lateral e giro nos dois carros, faíscas no ponto.
    const resolveHit = (other, movable, mass) => {
      const dLong = other.progress - me.progress, dLane = other.lane - me.lane;
      if (Math.abs(dLong) >= 4.6 || Math.abs(dLane) >= 0.5) return false;
      const side = dLane >= 0 ? 1 : -1;
      const penLane = 0.5 - Math.abs(dLane), penLong = 4.6 - Math.abs(dLong);
      if (penLane < penLong) {
        me.lane = clamp(me.lane - side * penLane * (movable ? 0.55 : 1), -LANE_MAX, LANE_MAX);
        if (movable) other.lane = clamp(other.lane + side * penLane * 0.45, -2.1, 2.1);
      } else if (dLong > 0) me.progress -= penLong * 0.55;
      else if (movable) other.progress += penLong * 0.4;
      let rel = (me.speed - (other.speed || 0)) / 3.6; // m/s de aproximação
      if (other.dir < 0 && penLane < penLong) rel = Math.min(rel, 3); // raspão lateral na contramão não é impacto frontal
      let impact = 0;
      if (dLong > -1 && rel > 0.4) { // bati na traseira/lateral dele
        impact = rel;
        me.speed = Math.max(0, me.speed - rel * 3.6 * (movable ? 0.62 : 0.86));
        if (movable) other.speed += rel * 3.6 * 0.38 / (mass || 1);
      } else if (dLong <= -1 && rel < -0.4) { // ele bateu em mim por trás
        impact = -rel;
        me.speed += impact * 3.6 * 0.26;
        if (movable) other.speed = Math.max(0, other.speed - impact * 3.6 * 0.52);
      }
      const latImp = side * clamp(0.55 + Math.abs(rel) * 0.15, 0.55, 2.4);
      me.latVel -= latImp;
      me.yawVel -= side * clamp(0.25 + Math.abs(rel) * 0.055, 0.25, 1.15);
      if (movable) {
        other.latVel = (other.latVel || 0) + latImp * 0.85 / (mass || 1);
        other.yawVel = (other.yawVel || 0) + side * clamp(0.25 + Math.abs(rel) * 0.055, 0.25, 1.0);
        if (other.targetLane !== undefined) other.targetLane = clamp(other.lane + side * 0.5, -2.0, 2.0);
      } else if (other._yawVel !== undefined || offlineMode === false) {
        other._yawVel = (other._yawVel || 0) + side * 0.6; // rival online: giro só visual local
      }
      // v11: derrubada — impacto forte, ou rival empurrado pra parede/trânsito
      if (movable && other && other.id && dLong > -2 && impact > 7.5) {
        other.lastHitByPlayerAt = performance.now();
        takedownRival(other, Math.abs(other.lane) > 1.82 ? 'parede' : 'direto', true);
      } else if (movable && other && other.id && impact > 3.2) {
        other.lastHitByPlayerAt = performance.now(); // se ele bater no trânsito logo depois, conta pra você
      }
      if (!movable && impact > 12.5) playerImpact(impact); // rival online/trânsito pesado de frente
      if (impact > 1.2 || penLong > 1.2) {
        shake = Math.min(1, shake + clamp(impact / 16, 0.25, 0.9));
        sparkBurst3d = { lane: dLane * 0.6, strength: clamp(impact / 20, 0.2, 1) };
        burstSparks(W / 2 + dLane * W * 0.13, H * 0.84, 18);
        if (performance.now() > crashCooldownUntil) {
          crashCooldownUntil = performance.now() + 700; sfxCrash(clamp(impact / 14, 0.2, 1));
          if (impact > 4) spawnPopup('BATIDA! 💥', '#ff5252');
        }
      }
      return true;
    };
    if (jumpT <= 0) for (const r of rivals.values()) {
      // giro visual do rival online decai com mola
      r._yawVel = (r._yawVel || 0) + ((0 - (r._yaw || 0)) * 22 - (r._yawVel || 0) * 6.5) * dt;
      r._yaw = clamp((r._yaw || 0) + r._yawVel * dt, -0.6, 0.6);
      resolveHit(r, offlineMode, 1); // offline: bots são objetos físicos; online: rival é parede local
    }
    // obstáculos e nitro na pista
    const OBS_HALF = { cone: 0.20, barrel: 0.26, crate: 0.34, barrier: 0.58, ramp: 0.58 };
    for (const o of obstacles) {
      const d = o.at - me.progress;
      if (o.hit || d < -10 || d > 12) continue;
      if (Math.abs(d) < 3.6 && Math.abs(o.lane - me.lane) < (OBS_HALF[o.type] || 0.3) + 0.25) {
        o.hit = true;
        if (o.type === 'ramp') {
          if (me.speed > 90) { me.jumpVy = clamp(me.speed / 3.6 * 0.16, 4.5, 9.5); me.jumpH = Math.max(me.jumpH, 0.05); me.nitro = Math.min(100, me.nitro + 12); spawnPopup('VOOU! 🛫 +NITRO', '#00e5ff'); }
        } else if (jumpT <= 0) {
          const side = me.lane >= o.lane ? 1 : -1;
          const hard = o.type === 'cone' ? 0.84 : o.type === 'crate' ? 0.55 : 0.62;
          me.speed *= hard;
          me.latVel += side * (o.type === 'cone' ? 0.7 : 1.6);
          me.yawVel += side * (o.type === 'cone' ? 0.3 : 0.8);
          shake = Math.min(1, shake + (o.type === 'cone' ? 0.25 : 0.65));
          sparkBurst3d = { lane: (o.lane - me.lane) * 0.6, strength: o.type === 'cone' ? 0.3 : 0.8 };
          burstSparks(W / 2 + (o.lane - me.lane) * W * 0.12, H * 0.86, o.type === 'cone' ? 6 : 18);
          if (performance.now() > crashCooldownUntil) { crashCooldownUntil = performance.now() + 700; sfxCrash(o.type === 'cone' ? 0.22 : 0.8); }
          spawnPopup(o.type === 'cone' ? 'CONE! 🟠' : 'OBSTÁCULO! 💥', '#ffb74d');
          if (o.type === 'barrier' && me.speed > 205) playerImpact(14);
        }
      }
    }
    for (const pk of nitroPickups) {
      if (pk.taken) continue;
      const d = pk.at - me.progress;
      if (Math.abs(d) < 8 && Math.abs(pk.lane - me.lane) < 0.55) {
        pk.taken = true; me.nitro = Math.min(100, me.nitro + 38);
        spawnParticle({ type: 'ring', x: W / 2, y: H * 0.80, vx: 0, vy: -50, life: 0.45, t: 0, size: W * 0.055 });
        spawnPopup('+NITRO 🔵', '#00e5ff'); sfxCoin();
      }
    }
    // colisão / quase-batida com trânsito
    for (const tr of traffic) {
      tr.at += tr.speed / 3.6 * dt; // v11: trânsito vivo (speed negativa = contramão)
      tr.lane = clamp(tr.lane + (tr.latVel || 0) * dt, -2.05, 2.05);
      tr.latVel = (tr.latVel || 0) * Math.pow(0.015, dt);
      tr.yawVel = (tr.yawVel || 0) + ((0 - (tr.yaw || 0)) * 22 - (tr.yawVel || 0) * 6.5) * dt;
      tr.yaw = clamp((tr.yaw || 0) + tr.yawVel * dt, -0.6, 0.6);
      const d = tr.at - me.progress;
      if (jumpT <= 0) resolveHit({ get progress() { return tr.at; }, set progress(v) { tr.at = v; },
        get lane() { return tr.lane; }, set lane(v) { tr.lane = v; },
        get speed() { return tr.speed; }, set speed(v) { tr.speed = v; },
        get latVel() { return tr.latVel; }, set latVel(v) { tr.latVel = v; },
        get yawVel() { return tr.yawVel; }, set yawVel(v) { tr.yawVel = v; }, dir: tr.dir }, true, 1.45);
      if (!tr.passed && d < 0 && d > -14) {
        tr.passed = true;
        if (Math.abs(tr.lane - me.lane) < 0.95 && me.speed > 130) { // raspou: manobra arcade
          awardTrick('nearmiss', tr.dir < 0 ? 'QUASE NA CONTRAMÃO' : 'QUASE-BATIDA', tr.dir < 0 ? 260 : 180, 13, 650);
          burstSparks(W / 2 + Math.sign(tr.lane - me.lane || 1) * W * 0.10, H * 0.86, 10);
          spawnParticle({ type: 'ring', x: W / 2, y: H * 0.80, vx: 0, vy: -40, life: 0.45, t: 0, size: W * 0.06 });
          
        }
      }
      if (tr.dir < 0 && d < -60) { tr.at = me.progress + 950 + Math.random() * 650; tr.lane = -(0.75 + Math.random() * 1.15); tr.passed = false; }
      else if (tr.dir > 0 && d < -30) { tr.at = me.progress + 900 + Math.random() * 600; tr.lane = (Math.random() * 2 - 1) * 1.8; tr.passed = false; }
    }
    // partículas do meu carro: fumaça (drift/freio), poeira, chamas de nitro
    const carW = W * 0.245, carY = H * 0.985;
    const drifting = Math.abs(me.steerVel) > 1.15 && me.speed > 120;
    if (drifting && !wasDrifting) spawnPopup('DRIFT!', '#e8e2d4');
    wasDrifting = drifting;
    // v11 manobras que enchem o boost
    if (drifting) { arcade.driftTime += dt; if (arcade.driftTime > 1.5) { arcade.driftTime = 0; awardTrick('drift', 'DRIFT LONGO', 200, 15, 900); } }
    else arcade.driftTime = Math.max(0, arcade.driftTime - dt * 2);
    if (me.lane < -0.55 && me.speed > 150) { arcade.oncomingTime += dt;
      if (arcade.oncomingTime > 1.4) { arcade.oncomingTime = 0; awardTrick('oncoming', 'CONTRAMÃO', 240, 14, 900); } }
    else arcade.oncomingTime = Math.max(0, arcade.oncomingTime - dt * 2);
    let inSlip = false;
    for (const r of rivals.values()) { const rd = r.progress - me.progress;
      if (rd > 7 && rd < 30 && Math.abs(r.lane - me.lane) < 0.45 && me.speed > 140) { inSlip = true; break; } }
    if (inSlip) { arcade.slipTime += dt;
      if (arcade.slipTime > 1.1) { arcade.slipTime = 0; awardTrick('slip', 'NO VÁCUO', 170, 12, 1000); } }
    else arcade.slipTime = Math.max(0, arcade.slipTime - dt * 2);
    if ((drifting || (braking && me.speed > 90)) && Math.random() < 0.34) {
      for (const s of [-1, 1]) {
        spawnParticle({
          type: 'smoke', x: W / 2 + s * carW * 0.40, y: carY - H * 0.015,
          vx: -me.steerVel * 70 + (Math.random() * 2 - 1) * 34, vy: -14 - Math.random() * 34,
          life: 0.65 + Math.random() * 0.55, t: 0, size: 12 + Math.random() * 18,
        });
        if (drifting) spawnParticle({ // marca de pneu no asfalto
          type: 'mark', x: W / 2 + s * carW * 0.38, y: carY + 2,
          vx: s, vy: 300 + me.speed * 1.5, life: 0.75, t: 0, size: carW * 0.055,
        });
      }
    }
    if (!coolShown && me.speed > 285) { coolShown = true; awardTrick('cool', 'VELOCIDADE MÁXIMA', 300, 10, 0); }
    const lapNow = lapOf(me.progress);
    if (lapNow > lastLap && me.progress < raceLength) { lastLap = lapNow; spawnPopup('VOLTA ' + lapNow + ' 🏁', '#ffd54a'); sfxBeep(true); }
    const placeNow = myPlace();
    if (placeNow < lastPlace && raceElapsed > 2500) spawnPopup(placeNow === 1 ? 'LÍDER! 👑' : 'ULTRAPASSOU!', '#76ff03');
    lastPlace = placeNow;
    if (Math.abs(me.lane) > 2.02 && me.speed > 80 && Math.random() < 0.22) { // acostamento: poeira
      spawnParticle({ type: 'dust', x: W / 2 + (Math.random() * 2 - 1) * carW * 0.42, y: carY,
        vx: (Math.random() * 2 - 1) * 60, vy: -30 - Math.random() * 60,
        life: 0.5 + Math.random() * 0.4, t: 0, size: 8 + Math.random() * 14 });
    }
    engineUpdate(me.speed, { nitro: usingNitro, braking: brakingNow, drifting: wasDrifting, throttle: me.throttle, slowmo: arcade.slowmo > 0 });
    if (usingNitro && !AudioSys.wasNitro) sfxNitro();
    AudioSys.wasNitro = !!usingNitro;
    if (usingNitro && (frameCount % 3) === 0) { // chamas a cada 3 frames: bem menos partículas
      for (const s of [-1, 1]) for (const o of [0.20, 0.275]) spawnParticle({
        type: 'flame', x: W / 2 + s * carW * o, y: carY - H * 0.055,
        vx: (Math.random() * 2 - 1) * 22, vy: 320 + Math.random() * 260,
        life: 0.20 + Math.random() * 0.16, t: 0, size: 15 + Math.random() * 17,
      });
    }
    sendTimer += dt;
    if (sendTimer > 0.1) { sendTimer = 0; if (!offlineMode && !soloMode) send({ type: 'state', progress: me.progress, speed: me.speed, lane: me.lane }); }
    if (me.progress >= raceLength && !finishedSent) {
      finishedSent = true; racing = false; finishing = true;
      spawnPopup('CHEGADA! 🏁', '#ffd54a');
      const fb = $('finishBanner'); // CHEGADA + posição grande antes do pódio (estilo GT)
      if (fb) { $('finishPlace').textContent = myPlace() + 'º'; fb.classList.remove('hidden'); }
      spawnFirework(W, H); spawnFirework(W, H); spawnFirework(W, H);
      spawnConfetti(W, H);
      if (offlineMode) setTimeout(showOfflineResults, 1100);
      else if (soloMode) setTimeout(showSoloResults, 900);
      else send({ type: 'finish' }); // pódio chega no race_results; até lá, coast
    }
  }
  if (finishing && !racing) { // cruzei a linha: carro desacelera e a câmera segue (nada de frame parado)
    me.speed = Math.max(55, me.speed - 95 * dt);
    me.progress += me.speed / 3.6 * dt;
    me.lane = lerp(me.lane, 0, 1 - Math.pow(0.01, dt));
    if (offlineMode) updateBots(dt);
    engineUpdate(me.speed, { throttle: 0.25 });
  }
  if (countdownOn) { me.gear = 1; me.rpm = 0.35 + 0.55 * Math.abs(Math.sin(performance.now() / 240)); engineUpdate(30, { throttle: 1 }); } // acelerando na largada
  // inclinação suave + vibração em alta velocidade
  const targetTilt = clamp(me.steerVel * 0.045, -0.085, 0.085);
  me.tilt = lerp(me.tilt, targetTilt, 0.16);
  fovKick = lerp(fovKick, usingNitro ? 1 : 0, 0.07);
  shake = Math.max(0, shake - dt * 2.6);
  for (let i = popups.length - 1; i >= 0; i--) { popups[i].t += dt; if (popups[i].t >= popups[i].life) popups.splice(i, 1); }
  // fogos só na chegada (durante a corrida custavam fps à toa)
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]; p.t += dt;
    if (p.t >= p.life) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.type === 'spark') p.vy += 900 * dt;
    if (p.type === 'firework') { p.vy += 210 * dt; p.vx *= (1 - 0.9 * dt); p.vy *= (1 - 0.55 * dt); }
    if (p.type === 'confetti') { p.rot += dt * 7; p.vx += Math.sin(p.t * 9 + p.size) * 60 * dt; }
    if (p.type === 'mark') { p.size += 130 * dt; p.x += Math.sign(p.vx) * 90 * dt; }
    if (p.type === 'smoke' || p.type === 'dust') { p.size += 46 * dt; p.vy -= 26 * dt; }
  }
  try { draw(usingNitro); } catch (e) { /* v12.1: gráfico degrada, corrida continua */
    try { document.body.classList.remove('racing3d'); ctx.clearRect(0, 0, W, H); } catch (e2) {}
  }
  // HUD estilo GT: velocímetro/marcha/RPM a ~12x/s, lista de pilotos 2x/s
  if (t - lastHudAt >= 80) {
    lastHudAt = t;
    const place = myPlace();
    const posHtml = `${place}<small>/${rivals.size + 1}</small>`;
    if (hudCache.pos !== posHtml) { hudEls.pos.innerHTML = posHtml; hudCache.pos = posHtml; }
    const lapTxt = lapOf(me.progress) + '/' + RACE_LAPS;
    if (hudEls.lap && hudCache.lap !== lapTxt) { hudEls.lap.textContent = lapTxt; hudCache.lap = lapTxt; }
    const pct = clamp(lapPos(me.progress) / LAP_LEN * 100, 0, 100);
    const pctTxt = pct.toFixed(0) + '%';
    if (hudEls.pct && hudCache.pct !== pctTxt) { hudEls.pct.textContent = pctTxt; hudCache.pct = pctTxt; }
    const spdTxt = save.settings.hud === 'arcade' ? String(Math.round(me.speed * 0.621371)) : String(Math.round(me.speed));
    const unitEl = $('hudSpeedUnit');
    if (unitEl) { const u = save.settings.hud === 'arcade' ? 'mph · ' + Math.round(me.speed) + ' km/h' : 'km/h'; if (hudCache.unit !== u) { unitEl.textContent = u; hudCache.unit = u; } }
    const scEl = $('arcadeScore');
    if (scEl) {
      scEl.classList.toggle('hidden', save.settings.hud !== 'arcade');
      const sv = arcade.score.toLocaleString('pt-BR');
      if (hudCache.score !== sv) { $('arcadeScoreVal').textContent = sv; hudCache.score = sv; }
      const mv = 'x' + arcade.mult;
      if (hudCache.mult !== mv) { $('arcadeMult').textContent = mv; hudCache.mult = mv; }
      const tv = '💥 ' + arcade.takedowns + (arcade.takedowns === 1 ? ' derrubada' : ' derrubadas');
      if (hudCache.td !== tv) { $('arcadeTakedowns').textContent = tv; hudCache.td = tv; }
    }
    hudEls.nitroBar.classList.toggle('boosting', !!usingNitro);
    if (hudCache.spd !== spdTxt) { hudEls.speed.textContent = spdTxt; hudCache.spd = spdTxt; }
    const gi = gearInfo(me.speed, car.top);
    if (hudEls.gear && hudCache.gear !== gi.gear) { hudEls.gear.textContent = gi.gear; hudCache.gear = gi.gear; }
    if (hudEls.rpmFill) hudEls.rpmFill.style.width = (gi.rpm * 100).toFixed(0) + '%';
    const timeTxt = fmtTime(raceElapsed);
    if (hudCache.time !== timeTxt) { hudEls.time.textContent = timeTxt; hudCache.time = timeTxt; }
    hudEls.nitroFill.style.width = me.nitro + '%';
    hudEls.nitroBar.classList.toggle('full', me.nitro > 92);
    if (t - (hudCache.mapAt || 0) >= 200) { hudCache.mapAt = t; drawMinimap(); }
    if (t - (hudCache.rowsAt || 0) >= 500) {
      hudCache.rowsAt = t;
      const rows = [{ name: save.name || 'Você', progress: me.progress, me: true }, ...[...rivals.values()].map(r => ({ name: r.name, progress: r.progress }))]
        .sort((a, b) => b.progress - a.progress)
        .map((r, i) => {
          const gapM = r.progress - me.progress;
          const gap = r.me ? '' : (gapM >= 0 ? '+' : '−') + Math.abs(gapM / Math.max(14, me.speed / 3.6)).toFixed(1).replace('.', ',') + 's';
          return `<div class="${r.me ? 'meRow' : ''}">${i + 1}&nbsp; ${esc(r.name)}<span class="rkGap">${gap}</span></div>`;
        }).join('');
      if (hudCache.rows !== rows) { hudEls.ranking.innerHTML = rows; hudCache.rows = rows; }
    }
  }
}

// ---------- cenário ----------
function drawCastle(x, y, s, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y - 34 * s, 74 * s, 34 * s);                    // muralha
  ctx.fillRect(x + 6 * s, y - 62 * s, 18 * s, 62 * s);            // torre esq
  ctx.fillRect(x + 50 * s, y - 74 * s, 20 * s, 74 * s);           // torre dir
  ctx.fillRect(x + 28 * s, y - 50 * s, 16 * s, 50 * s);           // torre central
  for (const [tx, tw, ty] of [[6, 18, 62], [50, 20, 74], [28, 16, 50]]) // ameias
    for (let i = 0; i < 3; i++) ctx.fillRect(x + (tx + i * tw / 3) * s, y - (ty + 6) * s, tw / 4.5 * s, 7 * s);
  ctx.beginPath(); // telhado cônico
  ctx.moveTo(x + 46 * s, y - 74 * s); ctx.lineTo(x + 60 * s, y - 96 * s); ctx.lineTo(x + 74 * s, y - 74 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,214,120,.35)'; ctx.beginPath(); ctx.ellipse(x + 37 * s, y - 40 * s, 62 * s, 46 * s, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,220,130,.95)'; // janelinhas acesas
  for (const [wx, wy] of [[13, 50], [58, 60], [35, 40], [20, 24], [62, 30]])
    ctx.fillRect(x + wx * s, y - wy * s, 4 * s, 6 * s);
}


// ---------- prédios clássicos europeus (sprites pré-renderizados, arte original) ----------
const NEON_SIGNS = [['HOTEL', '#ff2e88'], ['PIZZA', '#00e5ff'], ['BAR', '#ffd54a'], ['CAFÉ', '#76ff03'], ['TEATRO', '#e040fb'], ['MUSEU', '#40c4ff']];
const buildingSprites = (() => {
  const facades = ['#c98a5a', '#d9a066', '#b76e57', '#e0b184', '#c47f6d', '#d6c09a', '#a9715f', '#cf9a6b'];
  const out = [];
  for (let v = 0; v < 8; v++) {
    const W = 320, H = 460, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const base = facades[v];
    // corpo com luz de entardecer (quente de um lado, sombra do outro)
    let grad = g.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, shade(base, -0.34)); grad.addColorStop(0.35, base);
    grad.addColorStop(0.72, shade(base, 0.16)); grad.addColorStop(1, shade(base, -0.22));
    g.fillStyle = grad; g.fillRect(18, 46, W - 36, H - 46);
    // telhado + cornija
    g.fillStyle = '#5d3a34';
    g.beginPath(); g.moveTo(6, 52); g.lineTo(W / 2, 8 + (v % 3) * 8); g.lineTo(W - 6, 52); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,190,140,.35)';
    g.beginPath(); g.moveTo(W / 2, 8 + (v % 3) * 8); g.lineTo(W - 6, 52); g.lineTo(W / 2, 52); g.closePath(); g.fill();
    g.fillStyle = shade(base, 0.30); g.fillRect(12, 50, W - 24, 12);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(12, 62, W - 24, 4);
    // faixas horizontais entre andares
    g.fillStyle = 'rgba(255,240,220,.28)';
    for (let f = 1; f < 5; f++) g.fillRect(18, 46 + f * 76, W - 36, 4);
    // janelas com sacadas (muitas acesas)
    for (let f = 0; f < 4; f++) for (let col = 0; col < 4; col++) {
      const x = 38 + col * 66, y = 82 + f * 76, lit = hash(v * 97 + f * 13 + col * 7) > 0.42;
      g.fillStyle = 'rgba(255,246,230,.85)'; g.fillRect(x - 3, y - 4, 40, 56); // moldura
      grad = g.createLinearGradient(x, y, x, y + 50);
      if (lit) { grad.addColorStop(0, '#ffe9a8'); grad.addColorStop(1, '#ff9d45'); }
      else { grad.addColorStop(0, '#3d4a6b'); grad.addColorStop(1, '#1d2742'); }
      g.fillStyle = grad; g.fillRect(x, y, 34, 48);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 15, y, 3, 48); g.fillRect(x, y + 22, 34, 3);
      if (lit) { g.fillStyle = 'rgba(255,190,90,.20)'; g.fillRect(x - 8, y - 6, 50, 62); }
      // sacada com grade
      g.fillStyle = '#2c2c34'; g.fillRect(x - 6, y + 50, 46, 5);
      g.strokeStyle = 'rgba(20,20,28,.85)'; g.lineWidth = 2;
      for (let b = 0; b < 6; b++) { g.beginPath(); g.moveTo(x - 4 + b * 8.4, y + 38); g.lineTo(x - 4 + b * 8.4, y + 51); g.stroke(); }
      g.beginPath(); g.moveTo(x - 6, y + 38); g.lineTo(x + 40, y + 38); g.stroke();
      if (hash(v * 31 + f * 7 + col) > 0.72) { // vasinho de flores
        g.fillStyle = '#7a3b2e'; g.fillRect(x + 6, y + 42, 22, 8);
        g.fillStyle = '#e5457a';
        for (let fl = 0; fl < 5; fl++) { g.beginPath(); g.arc(x + 9 + fl * 5, y + 41, 3.4, 0, 7); g.fill(); }
      }
    }
    // térreo: porta em arco + vitrines
    g.fillStyle = shade(base, -0.28); g.fillRect(18, H - 74, W - 36, 74);
    g.fillStyle = '#2a1d18';
    g.beginPath(); g.moveTo(W / 2 - 24, H); g.lineTo(W / 2 - 24, H - 52);
    g.arc(W / 2, H - 52, 24, Math.PI, 0); g.lineTo(W / 2 + 24, H); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,214,140,.85)';
    g.beginPath(); g.arc(W / 2, H - 52, 17, Math.PI, 0); g.fillRect(W / 2 - 17, H - 52, 34, 10); g.fill();
    for (const sx of [44, W - 96]) {
      grad = g.createLinearGradient(sx, H - 62, sx, H - 8);
      grad.addColorStop(0, '#ffe9a8'); grad.addColorStop(1, '#e07f35');
      g.fillStyle = grad; g.fillRect(sx, H - 62, 52, 54);
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(sx + 24, H - 62, 4, 54);
    }
    // toldo vermelho listrado sobre as vitrines
    for (const sx of [36, W - 104]) {
      for (let i = 0; i < 6; i++) {
        g.fillStyle = i % 2 ? '#f3e9dc' : '#c62f3b';
        g.beginPath();
        g.moveTo(sx + i * 11.4, H - 84); g.lineTo(sx + (i + 1) * 11.4, H - 84);
        g.lineTo(sx + (i + 1) * 11.4 + 5, H - 64); g.lineTo(sx + i * 11.4 + 5, H - 64);
        g.closePath(); g.fill();
      }
    }
    if (v % 3 === 0) { // antena com luzinha no topo
      g.strokeStyle = '#3a2c30'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(W * 0.72, 30); g.lineTo(W * 0.72, -2); g.stroke();
      g.fillStyle = '#ff3355'; g.beginPath(); g.arc(W * 0.72, 0, 4, 0, 7); g.fill();
    } else if (v % 3 === 1) { // caixa d'água no telhado
      g.fillStyle = '#6d4c41'; g.fillRect(W * 0.16, 2, 34, 30);
      g.fillStyle = '#4e342e'; g.beginPath(); g.moveTo(W * 0.16 - 3, 4); g.lineTo(W * 0.16 + 17, -8); g.lineTo(W * 0.16 + 37, 4); g.closePath(); g.fill();
    }
    // letreiro neon vertical genérico
    const [word, neon] = NEON_SIGNS[v % NEON_SIGNS.length];
    const signX = v % 2 ? W - 34 : 8;
    g.fillStyle = 'rgba(12,12,24,.92)';
    g.beginPath(); g.roundRect(signX, 96, 26, word.length * 27 + 18, 7); g.fill();
    g.strokeStyle = neon; g.lineWidth = 2; g.stroke();
    g.save();
    g.shadowColor = neon; g.shadowBlur = 13;
    g.fillStyle = '#fff'; g.font = '900 19px system-ui'; g.textAlign = 'center';
    [...word].forEach((ch, i) => g.fillText(ch, signX + 13, 126 + i * 27));
    g.restore();
    out.push(c);
  }
  return out;
})();

function drawSkyline(W, horizon, curve, neon) {
  // skyline europeu: cúpulas, torres e telhados em silhueta contra o pôr do sol
  const off = (me.progress * 0.35 - curve * 0.3) % 190;
  ctx.fillStyle = neon ? 'rgba(16,18,44,.96)' : 'rgba(52,42,78,.88)';
  for (let i = -1; i < Math.ceil(W / 190) + 1; i++) {
    const seg = Math.floor(me.progress * 0.35 / 190) + i;
    const x = i * 190 - off, hgt = horizon * (0.30 + hash(seg * 3) * 0.34), bw = 120 + hash(seg * 7) * 60;
    ctx.fillRect(x, horizon - hgt, bw, hgt);
    const kind = Math.floor(hash(seg * 11) * 3);
    if (kind === 0) { // cúpula
      ctx.beginPath(); ctx.arc(x + bw / 2, horizon - hgt, bw * 0.34, Math.PI, 0); ctx.fill();
      ctx.fillRect(x + bw / 2 - 2.5, horizon - hgt - bw * 0.46, 5, bw * 0.16);
      ctx.beginPath(); ctx.arc(x + bw / 2, horizon - hgt - bw * 0.48, 4.5, 0, 7); ctx.fill();
    } else if (kind === 1) { // torre sineira
      ctx.fillRect(x + bw * 0.36, horizon - hgt - horizon * 0.30, bw * 0.28, horizon * 0.30);
      ctx.beginPath();
      ctx.moveTo(x + bw * 0.32, horizon - hgt - horizon * 0.30);
      ctx.lineTo(x + bw * 0.50, horizon - hgt - horizon * 0.52);
      ctx.lineTo(x + bw * 0.68, horizon - hgt - horizon * 0.30);
      ctx.closePath(); ctx.fill();
    } else { // telhado inclinado
      ctx.beginPath();
      ctx.moveTo(x - 6, horizon - hgt); ctx.lineTo(x + bw / 2, horizon - hgt - horizon * 0.16);
      ctx.lineTo(x + bw + 6, horizon - hgt); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = neon ? 'rgba(255,224,150,1)' : 'rgba(255,205,120,.9)'; // janelinhas acesas
    for (let wn = 0; wn < 9; wn++)
      if (hash(seg * 41 + wn) > (neon ? 0.25 : 0.45))
        ctx.fillRect(x + 10 + hash(seg * 13 + wn * 3) * (bw - 22), horizon - hgt + 12 + hash(seg * 17 + wn) * (hgt - 26), 3.4, 5);
    ctx.fillStyle = neon ? 'rgba(16,18,44,.96)' : 'rgba(52,42,78,.88)';
  }
  // rio com ponte de arcos ao fundo (trecho em parallax)
  const cyc = W * 1.6;
  let bx = W * 0.55 - ((me.progress * 0.8) % cyc);
  if (bx < -W * 0.7) bx += cyc;
  const bw2 = W * 0.62, by = horizon + 3;
  ctx.fillStyle = cachedGrad(`river|${Math.round(horizon)}`, () => { const g2 = ctx.createLinearGradient(0, by - 4, 0, by + horizon * 0.16);
    g2.addColorStop(0, 'rgba(255,170,110,.75)'); g2.addColorStop(1, 'rgba(70,70,140,.55)'); return g2; }); ctx.fillRect(bx - bw2 * 0.1, by, bw2 * 1.2, horizon * 0.14);
  ctx.fillStyle = 'rgba(44,36,68,.95)';
  ctx.fillRect(bx, by - horizon * 0.075, bw2, horizon * 0.045); // tabuleiro
  for (let a = 0; a < 3; a++) { // arcos
    const ax = bx + bw2 * (0.18 + a * 0.32);
    ctx.beginPath(); ctx.arc(ax, by + horizon * 0.02, bw2 * 0.115, Math.PI, 0);
    ctx.lineTo(ax + bw2 * 0.115, by + horizon * 0.10); ctx.lineTo(ax - bw2 * 0.115, by + horizon * 0.10);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,220,150,.95)'; // lampiões da ponte
  for (let l = 0; l <= 6; l++) { ctx.beginPath(); ctx.arc(bx + bw2 * l / 6, by - horizon * 0.095, 2.6, 0, 7); ctx.fill(); }
  // feixes de holofote varrendo o céu
  const now = performance.now() / 1000;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const sx = W * (0.18 + i * 0.32) - curve * 0.2;
    const ang = -Math.PI / 2 + Math.sin(now * (0.35 + i * 0.13) + i * 2.1) * 0.55;
    const len = horizon * 1.25, spread = 0.055;
    ctx.fillStyle = 'rgba(190,225,255,.10)'; // feixe translúcido, sem gradiente por frame
    ctx.beginPath(); ctx.moveTo(sx, horizon);
    ctx.lineTo(sx + Math.cos(ang - spread) * len, horizon + Math.sin(ang - spread) * len);
    ctx.lineTo(sx + Math.cos(ang + spread) * len, horizon + Math.sin(ang + spread) * len);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ---------- fogos de artifício + textos arcade ----------
const FIREWORK_COLORS = ['#ffd54a', '#ff2e88', '#00e5ff', '#76ff03', '#e040fb', '#ffffff'];
function spawnFirework(W, H) {
  const x = W * (0.14 + Math.random() * 0.72), y = H * (0.07 + Math.random() * 0.20);
  const color = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
  for (let i = 0; i < 18; i++) {
    const ang = i / 18 * Math.PI * 2 + Math.random() * 0.12;
    const sp = (0.55 + Math.random() * 0.5) * H * 0.30;
    spawnParticle({ type: 'firework', x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
      life: 0.9 + Math.random() * 0.7, t: 0, size: 2 + Math.random() * 2.4, color });
  }
}
function spawnConfetti(W, H) {
  for (let i = 0; i < 46; i++) spawnParticle({
    type: 'confetti', x: Math.random() * W, y: -20 - Math.random() * H * 0.25,
    vx: (Math.random() * 2 - 1) * 90, vy: 130 + Math.random() * 190,
    life: 1.6 + Math.random() * 1.2, t: 0, size: 5 + Math.random() * 7,
    color: FIREWORK_COLORS[i % FIREWORK_COLORS.length], rot: Math.random() * 6.3,
  });
}
function spawnPopup(text, color) {
  const now = performance.now();
  if (now - lastPopupAt < 650) return;
  lastPopupAt = now;
  popups.push({ text, color: color || '#ffd54a', t: 0, life: 1.15, rot: (Math.random() * 2 - 1) * 0.06 });
  if (popups.length > 3) popups.shift();
}

function drawSideObject(type, x, y, s, seed) {
  if (s < 0.02) return;
  if (type === 0) { // árvore
    ctx.fillStyle = '#5a3d22';
    ctx.fillRect(x - 2.2 * s, y - 34 * s, 4.4 * s, 34 * s);
    const greens = ['#2e7d32', '#388e3c', '#43a047', '#1b5e20'];
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = greens[(seed + i) % 4];
      ctx.beginPath();
      ctx.arc(x + (hash(seed * 9 + i) - 0.5) * 30 * s, y - (44 + hash(seed + i * 3) * 26) * s, (15 + hash(seed + i) * 11) * s, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ctx.beginPath(); ctx.arc(x - 8 * s, y - 58 * s, 13 * s, 0, 7); ctx.fill();
  } else if (type === 1) { // poste de luz
    ctx.strokeStyle = '#39404d'; ctx.lineWidth = Math.max(1, 3 * s);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 74 * s); ctx.stroke();
    const dir = x < canvas.width / 2 ? 1 : -1;
    ctx.beginPath(); ctx.moveTo(x, y - 74 * s); ctx.quadraticCurveTo(x + dir * 16 * s, y - 80 * s, x + dir * 24 * s, y - 74 * s); ctx.stroke();
    ctx.drawImage(glowSprite, x + dir * 25 * s - 30 * s, y - 102 * s, 60 * s, 60 * s); // brilho pré-renderizado
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.ellipse(x + dir * 25 * s, y - 72 * s, 6 * s, 3.4 * s, 0, 0, 7); ctx.fill();
  } else if (type === 2) { // placa
    ctx.fillStyle = '#4a505c'; ctx.fillRect(x - 1.6 * s, y - 40 * s, 3.2 * s, 40 * s);
    ctx.fillStyle = seed % 2 ? '#1565c0' : '#00897b';
    ctx.beginPath(); ctx.roundRect(x - 21 * s, y - 66 * s, 42 * s, 27 * s, 4 * s); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, 2 * s); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `800 ${15 * s}px system-ui`; ctx.textAlign = 'center';
    ctx.fillText(seed % 2 ? '➜' : '★', x, y - 46 * s);
  } else if (type === 3) { // pedra
    ctx.fillStyle = '#7d8590';
    ctx.beginPath();
    ctx.moveTo(x - 20 * s, y); ctx.lineTo(x - 12 * s, y - 17 * s); ctx.lineTo(x + 3 * s, y - 24 * s);
    ctx.lineTo(x + 18 * s, y - 12 * s); ctx.lineTo(x + 21 * s, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.beginPath(); ctx.moveTo(x - 12 * s, y - 17 * s); ctx.lineTo(x + 3 * s, y - 24 * s); ctx.lineTo(x + 8 * s, y - 10 * s); ctx.lineTo(x - 4 * s, y - 8 * s); ctx.closePath(); ctx.fill();
  } else if (type === 5) { // palmeira (Costa Ensolarada)
    ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = Math.max(1.5, 5 * s); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 8 * s, y - 46 * s, x + 18 * s, y - 78 * s); ctx.stroke();
    ctx.strokeStyle = '#2e9e4f'; ctx.lineWidth = Math.max(1.2, 4 * s);
    for (let i = 0; i < 7; i++) {
      const ang = Math.PI * (0.08 + i * 0.14);
      ctx.beginPath(); ctx.moveTo(x + 18 * s, y - 78 * s);
      ctx.quadraticCurveTo(x + 18 * s + Math.cos(ang) * 30 * s, y - 78 * s - Math.sin(ang) * 22 * s,
                           x + 18 * s + Math.cos(ang) * 44 * s, y - 66 * s - Math.sin(ang) * 10 * s);
      ctx.stroke();
    }
    ctx.fillStyle = '#6d4c41';
    ctx.beginPath(); ctx.arc(x + 15 * s, y - 75 * s, 4 * s, 0, 7); ctx.arc(x + 22 * s, y - 74 * s, 4 * s, 0, 7); ctx.fill();
  } else { // pinheiro
    ctx.fillStyle = '#4e342e'; ctx.fillRect(x - 2 * s, y - 16 * s, 4 * s, 16 * s);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = ['#1b5e20', '#2e7d32', '#388e3c'][i];
      const wdt = (30 - i * 7) * s, top = y - (78 - i * 20) * s, bot = y - (34 - i * 6) * s;
      ctx.beginPath(); ctx.moveTo(x - wdt / 2, bot); ctx.lineTo(x, top); ctx.lineTo(x + wdt / 2, bot); ctx.closePath(); ctx.fill();
    }
  }
}

function drawBridge(cx, y, half, s) {
  // ponte de treliça laranja sobre a pista (estrutura original)
  const span = half * 2.9, top = y - 150 * s;
  ctx.save();
  ctx.lineCap = 'round';
  // torres
  for (const side of [-1, 1]) {
    const tx = cx + side * span / 2;
    ctx.strokeStyle = '#8a6a58'; ctx.lineWidth = Math.max(2, 13 * s);
    ctx.beginPath(); ctx.moveTo(tx, y); ctx.lineTo(tx, top); ctx.stroke();
    ctx.strokeStyle = '#a37f66'; ctx.lineWidth = Math.max(1.5, 8 * s);
    ctx.beginPath(); ctx.moveTo(tx - side * 26 * s, y); ctx.lineTo(tx, top + 18 * s); ctx.stroke();
  }
  // arco principal
  ctx.strokeStyle = '#96755e'; ctx.lineWidth = Math.max(2, 12 * s);
  ctx.beginPath();
  ctx.moveTo(cx - span / 2, top + 26 * s);
  ctx.quadraticCurveTo(cx, top - 58 * s, cx + span / 2, top + 26 * s);
  ctx.stroke();
  ctx.strokeStyle = '#b28a6c'; ctx.lineWidth = Math.max(1.5, 6 * s);
  ctx.beginPath();
  ctx.moveTo(cx - span / 2, top + 52 * s);
  ctx.quadraticCurveTo(cx, top - 26 * s, cx + span / 2, top + 52 * s);
  ctx.stroke();
  // treliças verticais/diagonais
  ctx.strokeStyle = 'rgba(150,117,94,.9)'; ctx.lineWidth = Math.max(1, 4.5 * s);
  const N = 12;
  for (let i = 0; i <= N; i++) {
    const t = i / N, x = cx - span / 2 + span * t;
    const archY = top + 26 * s - Math.sin(t * Math.PI) * 62 * s;
    ctx.beginPath(); ctx.moveTo(x, archY); ctx.lineTo(x, top + 58 * s); ctx.stroke();
    if (i < N) {
      const x2 = cx - span / 2 + span * (t + 1 / N);
      ctx.beginPath(); ctx.moveTo(x, top + 58 * s); ctx.lineTo(x2, archY); ctx.stroke();
    }
  }
  // tabuleiro
  ctx.fillStyle = '#6f5340';
  ctx.fillRect(cx - span / 2, top + 56 * s, span, Math.max(2, 9 * s));
  ctx.restore();
}

const _ga = {}, _gb = {}, _pr = {}, _pa = {}, _pb = {}, _top = {}, _bot = {};
const drawables = [], drawablePool = [];
function pushDrawable(kind, dist, extra) {
  let d = drawablePool[drawables.length];
  if (!d) { d = {}; drawablePool.push(d); }
  d.kind = kind; d.dist = dist; d.side = 0; d.seg = 0; d.lane = 0;
  d.color = null; d.variant = 0; d.label = null; d.rival = null;
  if (extra) Object.assign(d, extra);
  drawables.push(d);
}

// Overlay 2D sobre a cena 3D: só efeitos de tela (o mundo é do race3d.js).
function drawOverlayFx(usingNitro) {
  const W = canvas.width, H = canvas.height;
  if (!W || !H) return;
  ctx.clearRect(0, 0, W, H);
  for (const p of particles) {
    const k = 1 - p.t / p.life;
    if (p.type === 'spark') {
      ctx.strokeStyle = `rgba(255,${170 + Math.floor(70 * k)},40,${k})`;
      ctx.lineWidth = p.size;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
    } else if (p.type === 'ring') {
      const kk = p.t / p.life;
      ctx.strokeStyle = `rgba(220,232,238,${0.45 * (1 - kk)})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size * (1 + kk * 2.6), p.size * (0.5 + kk * 1.2), 0, 0, 7); ctx.stroke();
    }
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const p of particles) {
    if (p.type !== 'firework') continue;
    const k = 1 - p.t / p.life;
    ctx.strokeStyle = p.color; ctx.globalAlpha = k; ctx.lineWidth = p.size;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.55, 0, 7); ctx.fill();
  }
  for (const p of particles) {
    if (p.type !== 'confetti') continue;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }
  ctx.restore(); ctx.globalAlpha = 1;
  // v12 motion blur discreto e natural: só nas bordas, em altíssima
  // velocidade — sem linhas de velocidade exageradas nem franjas neon.
  const rush = clamp((me.speed - 262) / 90, 0, 1) * 0.5 + fovKick * 0.22;
  if (rush > 0.04) {
    ctx.strokeStyle = `rgba(238,242,244,${0.10 * rush})`;
    ctx.lineWidth = Math.max(1, H * 0.002);
    for (let i = 0; i < 12; i++) {
      const ang = hash(i * 31 + Math.floor(performance.now() / 90)) * Math.PI * 2;
      const r0 = H * (0.55 + hash(i * 7) * 0.30), len = H * (0.035 + hash(i * 13) * 0.06) * rush;
      const x0 = W / 2 + Math.cos(ang) * r0 * 1.7, y0 = H * 0.52 + Math.sin(ang) * r0;
      ctx.beginPath(); ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + Math.cos(ang) * len * 1.7, y0 + Math.sin(ang) * len); ctx.stroke();
    }
  }
  ctx.fillStyle = cachedGrad(`vig12|${W}|${H}|${Math.round(fovKick * 5)}`, () => {
    const g2 = ctx.createRadialGradient(W / 2, H * 0.52, H * 0.48, W / 2, H * 0.52, H * 1.0);
    g2.addColorStop(0, 'rgba(0,0,0,0)');
    g2.addColorStop(1, `rgba(10,12,14,${0.10 + Math.round(fovKick * 5) / 5 * 0.05})`); // vinheta de lente, sutil
    return g2;
  });
  ctx.fillRect(0, 0, W, H);
  for (const pop of popups) {
    const k = pop.t / pop.life;
    const scale = k < 0.18 ? 0.72 + (k / 0.18) * 0.28 : 1.0 - (k - 0.18) * 0.10; // entrada suave, sem salto arcade
    ctx.save();
    ctx.translate(W * 0.70, H * (0.30 - k * 0.05));
    ctx.rotate(pop.rot); ctx.scale(scale, scale);
    ctx.globalAlpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
    ctx.font = `600 ${H * 0.052}px system-ui`;
    ctx.textAlign = 'center';
    ctx.lineWidth = H * 0.007; ctx.strokeStyle = 'rgba(12,14,16,.75)';
    ctx.strokeText(pop.text, 0, 0);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, 0, 0);
    ctx.restore();
  }
  if (countdownOn) {
    const k = clamp((performance.now() - countdownStartAt) / (countdownTotal * 1000), 0, 1);
    const label = k < 0.45 ? 'BEM-VINDO' : offlineMode ? 'OFFLINE · 7 BOTS' : (roomCode ? `SALA ${roomCode}` : 'ASFALTO NEON');
    const fade = k < 0.45 ? clamp(k / 0.12, 0, 1) * clamp((0.45 - k) / 0.08, 0, 1)
                          : clamp((k - 0.45) / 0.10, 0, 1) * clamp((1 - k) / 0.12, 0, 1);
    ctx.save();
    ctx.globalAlpha = 0.88 * fade;
    ctx.translate(W / 2, H * 0.80);
    ctx.transform(1, 0, 0, 0.34, 0, 0);
    ctx.font = `300 ${H * 0.15}px system-ui`;
    ctx.textAlign = 'center';
    ctx.lineWidth = H * 0.012; ctx.strokeStyle = 'rgba(20,16,40,.6)';
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = 'rgba(255,250,238,.95)';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }

  // cockpit (v5.0): painel, volante que gira e retrovisor sobre a cena 3D
  if (save.camera === 'cockpit' && (racing || countdownOn)) {
    const dashY = H * 0.80;
    ctx.save();
    // pilares A + teto
    ctx.fillStyle = 'rgba(12,14,20,.92)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.16, 0); ctx.lineTo(W * 0.045, dashY); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W * 0.84, 0); ctx.lineTo(W * 0.955, dashY); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.fillRect(0, 0, W, H * 0.045);
    // retrovisor central
    const mw = W * 0.17, mh = H * 0.085;
    ctx.fillStyle = '#10131c';
    ctx.beginPath(); ctx.roundRect(W / 2 - mw / 2, H * 0.055, mw, mh, 10); ctx.fill();
    const mg = ctx.createLinearGradient(0, H * 0.055, 0, H * 0.055 + mh);
    mg.addColorStop(0, currentMap === 'neon' ? '#1c2450' : '#9fd0ee'); mg.addColorStop(1, currentMap === 'neon' ? '#0a0e28' : '#5d86a8');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.roundRect(W / 2 - mw / 2 + 5, H * 0.055 + 5, mw - 10, mh - 10, 7); ctx.fill();
    // painel
    const dg = ctx.createLinearGradient(0, dashY, 0, H);
    dg.addColorStop(0, '#232936'); dg.addColorStop(0.25, '#141922'); dg.addColorStop(1, '#07090f');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.moveTo(0, H); ctx.lineTo(0, dashY + H * 0.05);
    ctx.quadraticCurveTo(W * 0.5, dashY - H * 0.055, W, dashY + H * 0.05);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, dashY + H * 0.05);
    ctx.quadraticCurveTo(W * 0.5, dashY - H * 0.055, W, dashY + H * 0.05); ctx.stroke();
    // tela central do painel
    ctx.fillStyle = '#0a1626';
    ctx.beginPath(); ctx.roundRect(W * 0.545, dashY + H * 0.015, W * 0.13, H * 0.115, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(90,200,255,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#7fdcff'; ctx.font = `600 ${H * 0.030}px system-ui`; ctx.textAlign = 'center';
    ctx.fillText(Math.round(me.speed) + ' km/h', W * 0.61, dashY + H * 0.068);
    ctx.fillStyle = '#ffb74d'; ctx.font = `600 ${H * 0.024}px system-ui`;
    ctx.fillText('NITRO ' + Math.round(me.nitro) + '%', W * 0.61, dashY + H * 0.105);
    // volante (gira com a direção)
    const wx = W * 0.335, wy = H * 1.005, wr = H * 0.335;
    ctx.save(); ctx.translate(wx, wy); ctx.rotate(clamp(me.steerVel * 0.55, -1.15, 1.15));
    ctx.strokeStyle = '#0b0d13'; ctx.lineWidth = H * 0.052;
    ctx.beginPath(); ctx.arc(0, 0, wr, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.20)'; ctx.lineWidth = H * 0.008;
    ctx.beginPath(); ctx.arc(0, 0, wr + H * 0.024, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.fillStyle = '#151a24';
    for (const a of [Math.PI, 0, Math.PI / 2]) {
      ctx.save(); ctx.rotate(a); ctx.fillRect(0, -H * 0.030, wr * 0.92, H * 0.060); ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, H * 0.105, 0, 7); ctx.fill();
    ctx.fillStyle = save.color;
    ctx.beginPath(); ctx.arc(0, 0, H * 0.045, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `800 ${H * 0.032}px system-ui`; ctx.textAlign = 'center';
    ctx.fillText('N', 0, H * 0.012);
    ctx.restore();
    ctx.restore();
  }
}

function draw(usingNitro) {
  const costa = ['costa', 'barcelona', 'canberra'].includes(currentMap); // mar/lago à direita no fallback 2D
  const neon = currentMap === 'neon';
  const W = canvas.width, H = canvas.height;
  if (!W || !H) return;
  if ((racing || countdownOn || finishing) && window.Race3D && Race3D.supported) { // v9: finishing também é 3D (antes caía no cenário 2D após a chegada)
    let ok = false;
    try { ok = Race3D.render({
      map: currentMap, me, rivals: [...rivals.values()], traffic, obstacles, nitroPickups,
      raceLength, lapLength: LAP_LEN, laps: RACE_LAPS, trackPoint, curvatureAt, cars: CARS, saveCar: save.car, saveColor: save.color, custom: save.custom, jumpLift: me.jumpH || 0,
      usingNitro: !!usingNitro, braking: brakingNow, jumpT, shake, racing, arcade: { slowmo: arcade.slowmo > 0, damage: arcade.damage, mult: arcade.mult, score: arcade.score },
      countdown: countdownOn, cameraMode: save.camera,
      countdownK: countdownOn ? clamp((performance.now() - countdownStartAt) / (countdownTotal * 1000), 0, 1) : 1,
      sparkBurst: sparkBurst3d,
    }); } catch (e) { ok = false; } // v12.1: 3D falhou -> fallback 2D assume, largada intacta
    sparkBurst3d = null;
    if (ok) { document.body.classList.add('racing3d'); drawOverlayFx(usingNitro); return; }
  }
  if (!racing && !countdownOn && !finishing) { // menu/pódio: nada de cenário 2D residual
    document.body.classList.remove('racing3d');
    if (!document.body.classList.contains('showroom3d')) ctx.clearRect(0, 0, W, H);
    return;
  }
  document.body.classList.remove('racing3d');
  const speedK = clamp(me.speed / 320, 0, 1);
  // relevo: o horizonte sobe/desce com as colinas da pista
  const hill = Math.sin(me.progress * 6.2832 * 2 / LAP_LEN) * H * 0.052 + Math.sin(me.progress * 6.2832 * 5 / LAP_LEN + 1.7) * H * 0.020; // sobe e desce (v9)
  const horizon = H * 0.365 + hill; // câmera mais baixa e perto do carro = mais 3D
  const curve = lateralAhead(me.progress, 300) * W * 0.0016; // reta = 0; curva = desvio real do traçado
  const shX = shake ? (Math.random() * 2 - 1) * shake * 9 : 0;
  const shY = shake ? (Math.random() * 2 - 1) * shake * 6 : 0;
  ctx.save();
  // balanço lateral da câmera + inclinação da pista (banking) nas curvas
  const bank = clamp(me.tilt * 0.38 - curvatureAt(me.progress + 40) * 5.5 * speedK, -0.04, 0.04);
  const swayX = shX - me.steerVel * W * 0.010 - me.lane * W * 0.005;
  const bobY = shY + Math.sin(me.progress * 2.1) * speedK * H * 0.0022;
  ctx.translate(W / 2 + swayX, H * 0.92 + bobY);
  ctx.rotate(bank);
  ctx.translate(-W / 2, -H * 0.92);
  // intro cinematográfica: câmera baixa sobre o asfalto → zoom no carro (sincronizada com a contagem)
  let introK = 1;
  if (countdownOn) {
    introK = clamp((performance.now() - countdownStartAt) / (countdownTotal * 1000), 0, 1);
    const zoom = lerp(1.38, 1.0, Math.pow(introK, 0.7));
    ctx.translate(W / 2, H * lerp(0.86, 0.55, introK));
    ctx.scale(zoom, zoom);
    ctx.translate(-W / 2, -H * lerp(0.86, 0.55, introK));
  }

  // ----- céu de pôr do sol -----
  let grad = cachedGrad(`sky|${currentMap}|${H}`, () => {
    const g2 = ctx.createLinearGradient(0, 0, 0, horizon * 1.25);
    if (neon) { g2.addColorStop(0, '#0c1018'); g2.addColorStop(0.4, '#1c2432'); g2.addColorStop(0.75, '#2e3642'); g2.addColorStop(1, '#3c4148'); }
    else if (costa) { g2.addColorStop(0, '#4d8ab4'); g2.addColorStop(0.4, '#8ab4cc'); g2.addColorStop(0.75, '#c4d8e0'); g2.addColorStop(1, '#e6ecea'); }
    else { // v12 dia natural (antes: pôr do sol saturado)
      g2.addColorStop(0, '#4a7cae'); g2.addColorStop(0.4, '#84a8c2'); g2.addColorStop(0.75, '#bccfd8'); g2.addColorStop(1, '#dfe7ea');
    }
    return g2;
  });
  ctx.fillStyle = grad; ctx.fillRect(-48, -48, W + 96, horizon + 14);
  if (neon) { // estrelas fixas (posições por hash, sem alocação)
    ctx.fillStyle = '#dfe9ff';
    for (let i = 0; i < 52; i++) {
      const sx = hash(i * 17 + 3) * W, sy = hash(i * 29 + 7) * horizon * 0.72;
      ctx.globalAlpha = 0.35 + hash(i * 7) * 0.6;
      const sz = hash(i * 11) > 0.85 ? 2.4 : 1.4;
      ctx.fillRect(sx, sy, sz, sz);
    }
    ctx.globalAlpha = 1;
  }
  // sol (ou lua, na Noite Neon) com glow
  const sunX = W * 0.72 - curve * 0.25, sunY = neon ? horizon * 0.34 : horizon * 0.30; // sol alto de dia
  ctx.globalAlpha = neon ? 0.42 : 0.55;
  ctx.drawImage(glowSprite, sunX - H * 0.30, sunY - H * 0.30, H * 0.60, H * 0.60); // glow pré-renderizado
  ctx.globalAlpha = neon ? 0.20 : 0.26; // halo largo (atmosfera)
  ctx.drawImage(glowSprite, sunX - H * 0.62, sunY - H * 0.62, H * 1.24, H * 1.24);
  ctx.globalAlpha = 1;
  ctx.fillStyle = neon ? '#f4f1de' : '#fffbe8';
  ctx.beginPath(); ctx.arc(sunX, sunY, H * (neon ? 0.045 : 0.038), 0, 7); ctx.fill();
  if (neon) { // crateras da lua
    ctx.fillStyle = 'rgba(190,190,205,.5)';
    for (const [ox, oy, r] of [[-0.012, -0.008, 0.010], [0.014, 0.012, 0.008], [0.004, -0.02, 0.006]]) {
      ctx.beginPath(); ctx.arc(sunX + ox * H, sunY + oy * H, r * H, 0, 7); ctx.fill();
    }
  }
  if (!neon) { // passarinhos ao longe (2 arcos por ave, baratíssimo)
    ctx.strokeStyle = costa ? 'rgba(20,60,90,.55)' : 'rgba(40,26,60,.6)';
    ctx.lineWidth = Math.max(1.2, H * 0.0028); ctx.lineCap = 'round';
    const flap = Math.sin(performance.now() / 180) * H * 0.006;
    for (let i = 0; i < 5; i++) {
      const bx = ((hash(i * 23) * 1.3 - me.progress * 0.00002 * (1 + i % 3)) % 1.3 + 1.3) % 1.3 * W - W * 0.15;
      const by = horizon * (0.16 + hash(i * 7) * 0.3), bs = H * (0.014 + hash(i * 3) * 0.01);
      ctx.beginPath();
      ctx.moveTo(bx - bs, by + flap); ctx.quadraticCurveTo(bx - bs * 0.4, by - bs * 0.5, bx, by);
      ctx.quadraticCurveTo(bx + bs * 0.4, by - bs * 0.5, bx + bs, by + flap);
      ctx.stroke();
    }
  }
  // nuvens em parallax
  for (let i = 0; i < 6; i++) {
    const speed = 0.000012 * (1 + (i % 3));
    let fx = (hash(i * 13 + 2) * 1.35 - me.progress * speed) % 1.35;
    if (fx < 0) fx += 1.35;
    const cw = W * (0.16 + hash(i * 7) * 0.17), ch = cw * 0.40;
    ctx.globalAlpha = (neon ? 0.22 : 0.34) + hash(i * 3) * 0.24;
    ctx.drawImage(neon ? cloudNight : cloudSprite, fx * W - cw * 0.6 - curve * 0.12 * (i % 3), horizon * (0.05 + hash(i * 11) * 0.42), cw, ch);
  }
  for (let i = 0; i < 4; i++) { // camada distante de nuvens (profundidade)
    let fx = (hash(i * 41 + 5) * 1.3 - me.progress * 0.000006) % 1.3;
    if (fx < 0) fx += 1.3;
    const cw = W * (0.10 + hash(i * 7) * 0.08);
    ctx.globalAlpha = neon ? 0.16 : 0.30;
    ctx.drawImage(neon ? cloudNight : cloudSprite, fx * W - cw * 0.5, horizon * (0.02 + hash(i * 19) * 0.20), cw, cw * 0.4);
  }
  ctx.globalAlpha = 1;
  // montanhas em 2 camadas de parallax (profundidade atrás da cidade/praia)
  for (const layer of [{ f: 0.10, amp: 0.30, a: 0.35 }, { f: 0.22, amp: 0.20, a: 0.55 }]) {
    ctx.fillStyle = costa ? `rgba(84,110,88,${layer.a})` : neon ? `rgba(30,36,46,${layer.a + 0.15})` : `rgba(104,124,140,${layer.a})`; // perspectiva aérea
    ctx.beginPath(); ctx.moveTo(-48, horizon);
    const step = W / 7, offM = (me.progress * layer.f) % step, seg0 = Math.floor(me.progress * layer.f / step);
    for (let i = 0; i <= 8; i++) {
      const px = -48 + i * step - offM;
      const py = horizon - horizon * layer.amp * (0.45 + hash(seg0 + i * 3 + layer.f * 100) * 0.75);
      ctx.lineTo(px, py); ctx.lineTo(px + step / 2, horizon - horizon * layer.amp * 0.28);
    }
    ctx.lineTo(W + 48, horizon); ctx.closePath(); ctx.fill();
  }
  if (costa) {
    // mar azul com brilho + montanhas verdes ao fundo
    grad = cachedGrad(`sea|${H}`, () => { const g2 = ctx.createLinearGradient(0, horizon * 0.86, 0, horizon);
      g2.addColorStop(0, '#6d9cb8'); g2.addColorStop(1, '#3d6d8c'); return g2; });
    ctx.fillStyle = grad; ctx.fillRect(-48, horizon * 0.86, W + 96, horizon * 0.14 + 2);
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    for (let i = 0; i < 8; i++) ctx.fillRect(hash(i * 7 + Math.floor(me.progress / 60)) * W, horizon * (0.88 + hash(i * 3) * 0.10), W * 0.03, 2);
    for (let i = 0; i < 3; i++) { // veleiros no mar (parallax lento)
      const bx = ((hash(i * 19 + 1) * 1.25 - me.progress * 0.000015) % 1.25 + 1.25) % 1.25 * W - W * 0.12;
      const by = horizon * (0.905 + i * 0.028), bs = H * (0.020 + i * 0.006);
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      ctx.beginPath(); ctx.moveTo(bx, by - bs * 1.5); ctx.lineTo(bx, by); ctx.lineTo(bx + bs * 0.85, by); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(230,240,250,.85)';
      ctx.beginPath(); ctx.moveTo(bx - bs * 0.12, by - bs * 1.25); ctx.lineTo(bx - bs * 0.12, by); ctx.lineTo(bx - bs * 0.7, by); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#37474f'; ctx.fillRect(bx - bs * 0.75, by, bs * 1.7, bs * 0.22);
    }
    for (const [fx, fh, col] of [[0.08, 0.34, '#6d8a72'], [0.30, 0.46, '#5d7d64'], [0.82, 0.40, '#647f5e'], [0.98, 0.30, '#6d8a72']]) {
      ctx.fillStyle = col; ctx.beginPath();
      const mx = W * fx - curve * 0.3;
      ctx.moveTo(mx - W * 0.16, horizon); ctx.lineTo(mx, horizon - horizon * fh); ctx.lineTo(mx + W * 0.16, horizon);
      ctx.closePath(); ctx.fill();
    }
  } else drawSkyline(W, horizon, curve, neon);
  // chão: praça ao entardecer (cidade) ou areia/grama (costa)
  grad = cachedGrad(`ground|${currentMap}|${H}`, () => {
    const g2 = ctx.createLinearGradient(0, horizon, 0, H);
    if (neon) { g2.addColorStop(0, '#2a2e36'); g2.addColorStop(0.4, '#1e222a'); g2.addColorStop(1, '#14161c'); }
    else if (costa) { g2.addColorStop(0, '#dcc9a4'); g2.addColorStop(0.35, '#93a87e'); g2.addColorStop(1, '#5d7d4e'); }
    else { g2.addColorStop(0, '#8f8a80'); g2.addColorStop(0.35, '#74706a'); g2.addColorStop(1, '#4c4a46'); }
    return g2;
  });
  ctx.fillStyle = grad; ctx.fillRect(-48, horizon, W + 96, H - horizon + 12);
  // faixas do campo em movimento (sensação de velocidade)
  for (let i = 0; i < 8; i++) {
    const p = Math.pow(((i + (me.progress % 30) / 30) / 8), 2.1);
    const y = horizon + p * (H - horizon);
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(20,22,24,.07)';
    ctx.fillRect(-48, y, W + 96, Math.max(1, p * H * 0.028));
  }

  // neblina de profundidade no horizonte (gradiente em cache)
  ctx.fillStyle = cachedGrad(`fog|${currentMap}|${Math.round(H)}|${Math.round(horizon)}`, () => {
    const g2 = ctx.createLinearGradient(0, horizon - H * 0.07, 0, horizon + H * 0.10);
    const rgb = neon ? '70,80,94' : '216,226,230'; // névoa atmosférica natural
    g2.addColorStop(0, `rgba(${rgb},0)`); g2.addColorStop(0.45, `rgba(${rgb},.34)`); g2.addColorStop(1, `rgba(${rgb},0)`);
    return g2;
  });
  ctx.fillRect(-48, horizon - H * 0.07, W + 96, H * 0.17);

  // ----- projeção -----
  const VIEW = 320;
  // objetos reutilizados: zero alocação nos loops quentes do desenho
  // desvio lateral do traçado por distância (tabela 0..320m, 1x por frame)
  const latTab = draw._latTab || (draw._latTab = new Float32Array(33));
  for (let i = 0; i <= 32; i++) latTab[i] = lateralAhead(me.progress, i * 10);
  const latAt = dist => {
    const f = clamp(dist, 0, 320) / 10, i = Math.min(31, Math.floor(f));
    return latTab[i] + (latTab[i + 1] - latTab[i]) * (f - i);
  };
  const geom = (p, out) => { // p: 0 horizonte → 1 embaixo da tela
    out.t = Math.pow(p, 1 / 2.35);
    // FOV abre com velocidade e nitro: a pista "alarga" embaixo da câmera
    out.half = lerp(W * 0.014, W * (0.50 + fovKick * 0.045 + speedK * 0.035), p);
    const dist = VIEW * (1 - out.t);
    out.cx = W / 2 + latAt(dist) * W * 0.0016 - me.lane * out.half / 2.55;
    // relevo: cristas/vales deslocam o meio da pista (subidas e descidas)
    out.y = horizon + p * (H - horizon) + Math.sin(me.progress / 430 + (1 - p) * 2.6) * H * 0.10 * p * (1 - p);
    return out;
  };
  const project = (dist, lane, out) => {
    const t = clamp(1 - dist / VIEW, 0, 1);
    const p = Math.pow(t, 2.35);
    geom(p, out);
    out.x = out.cx + lane * out.half / 2.55; out.p = p; out.s = p;
    return out;
  };

  // ----- pista em faixas (textura, zebras, faixas) -----
  const SEG = perfScale < 0.68 ? 26 : perfScale < 0.9 ? 34 : 44;
  const patOff = Math.round((me.progress * 6) % 256);
  if (patOff !== draw._patOff) { // pattern só quando o deslocamento muda
    draw._patOff = patOff;
    try { roadPattern.setTransform(new DOMMatrix().translate(0, patOff)); } catch (e) {}
    try { cobblePattern.setTransform(new DOMMatrix().translate(0, patOff)); } catch (e) {}
  }
  let segA = _ga, segB = _gb;
  const trap = (x0a, x1a, x0b, x1b, fill) => {
    ctx.fillStyle = fill; ctx.beginPath();
    ctx.moveTo(x0a, segA.y); ctx.lineTo(x1a, segA.y); ctx.lineTo(x1b, segB.y); ctx.lineTo(x0b, segB.y);
    ctx.closePath(); ctx.fill();
  };
  for (let i = SEG - 1; i >= 0; i--) {
    const p0 = i / SEG, p1 = (i + 1) / SEG;
    const a = geom(p0, _ga), b = geom(p1, _gb); segA = a; segB = b;
    const distMid = VIEW * (1 - Math.pow((p0 + p1) / 2, 1 / 2.35));
    const segIdx = Math.floor((me.progress + distMid) / 14);
    // calçadas de pedra dos dois lados
    trap(a.cx - a.half * 1.30, a.cx + a.half * 1.30, b.cx - b.half * 1.30, b.cx + b.half * 1.30, costa ? (segIdx % 2 ? '#d8c8a8' : '#cbb894') : neon ? (segIdx % 2 ? '#3c4048' : '#34383f') : (segIdx % 2 ? '#a09c94' : '#948f88')); // calçada de concreto
    // zebra vermelha/branca
    const zebra = segIdx % 2 ? '#a63a34' : '#e2e2de'; // zebra gasta de rua real
    trap(a.cx - a.half * 1.08, a.cx - a.half, b.cx - b.half * 1.08, b.cx - b.half, zebra);
    trap(a.cx + a.half, a.cx + a.half * 1.08, b.cx + b.half, b.cx + b.half * 1.08, zebra);
    // trechos de paralelepípedo alternando com asfalto molhado
    const cobble = currentMap === 'cidade' && Math.floor((me.progress + distMid) / 380) % 2 === 1;
    trap(a.cx - a.half, a.cx + a.half, b.cx - b.half, b.cx + b.half, cobble ? '#4c4844' : neon ? (segIdx % 2 ? '#26292f' : '#212429') : (segIdx % 2 ? '#383b3e' : '#333639')); // asfalto cinza natural
    ctx.save(); ctx.globalAlpha = cobble ? 0.85 : 0.45;
    trap(a.cx - a.half, a.cx + a.half, b.cx - b.half, b.cx + b.half, cobble ? cobblePattern : roadPattern);
    ctx.restore();
    // linhas de borda
    trap(a.cx - a.half * 0.985, a.cx - a.half * 0.945, b.cx - b.half * 0.985, b.cx - b.half * 0.945, 'rgba(255,255,255,.92)');
    trap(a.cx + a.half * 0.945, a.cx + a.half * 0.985, b.cx + b.half * 0.945, b.cx + b.half * 0.985, 'rgba(255,255,255,.92)');
    // divisórias de faixa (tracejadas)
    if (segIdx % 2 === 0) for (const ln of [-0.6, -0.2, 0.2, 0.6])
      trap(a.cx + (ln - 0.018) * a.half, a.cx + (ln + 0.018) * a.half,
           b.cx + (ln - 0.018) * b.half, b.cx + (ln + 0.018) * b.half, 'rgba(255,255,255,.88)');
  }
  // brilho/reflexo sobre o asfalto
  {
    const top = geom(0, _top), bot = geom(1, _bot);
    grad = cachedGrad(`shine|${currentMap}|${H}`, () => {
      const g2 = ctx.createLinearGradient(0, horizon, 0, H);
      if (neon) { g2.addColorStop(0, 'rgba(190,205,215,.16)'); g2.addColorStop(1, 'rgba(8,10,14,.20)'); }
      else { g2.addColorStop(0, 'rgba(255,255,255,.14)'); g2.addColorStop(1, 'rgba(24,28,32,.08)'); } // brilho especular sutil
      return g2;
    });
    ctx.fillStyle = grad; ctx.beginPath();
    ctx.moveTo(top.cx - top.half, horizon); ctx.lineTo(top.cx + top.half, horizon);
    ctx.lineTo(bot.cx + bot.half, H); ctx.lineTo(bot.cx - bot.half, H);
    ctx.closePath(); ctx.fill();
    // brilho central do asfalto + filetes luminosos nas bordas (clima arcade)
    ctx.fillStyle = 'rgba(255,255,255,.06)';
    ctx.beginPath();
    ctx.moveTo(top.cx - top.half * 0.30, horizon); ctx.lineTo(top.cx + top.half * 0.30, horizon);
    ctx.lineTo(bot.cx + bot.half * 0.42, H); ctx.lineTo(bot.cx - bot.half * 0.42, H);
    ctx.closePath(); ctx.fill();
    for (const sd of [-1, 1]) {
      ctx.fillStyle = 'rgba(232,235,238,.22)';
      ctx.beginPath();
      ctx.moveTo(top.cx + sd * top.half * 1.005, horizon); ctx.lineTo(top.cx + sd * top.half * 1.035, horizon);
      ctx.lineTo(bot.cx + sd * bot.half * 1.035, H); ctx.lineTo(bot.cx + sd * bot.half * 1.005, H);
      ctx.closePath(); ctx.fill();
    }
    // faixas escuras de desgaste onde os pneus passam (2 polígonos, custo mínimo)
    ctx.fillStyle = 'rgba(6,6,14,.20)';
    for (const ln of [-0.52, 0.52]) {
      ctx.beginPath();
      ctx.moveTo(top.cx + (ln - 0.16) * top.half, horizon); ctx.lineTo(top.cx + (ln + 0.16) * top.half, horizon);
      ctx.lineTo(bot.cx + (ln + 0.16) * bot.half, H); ctx.lineTo(bot.cx + (ln - 0.16) * bot.half, H);
      ctx.closePath(); ctx.fill();
    }
  }

  // v6: sem reflexos desenhados no meio do asfalto (parecia detalhe bugado)
  // ----- barreiras de concreto -----
  for (const side of [-1, 1]) {
    for (let d = 312; d > 0; d -= 24) {
      const d0 = d - (me.progress % 24), d1 = d0 - 24;
      if (d1 < -24) continue;
      const pA = project(Math.max(0, d0), side * 2.95, _pa), pB = project(Math.max(0, d1), side * 2.95, _pb);
      const hA = pA.p * H * 0.085, hB = pB.p * H * 0.085;
      const seg = Math.floor((me.progress + d0) / 24);
      ctx.fillStyle = costa ? (seg % 2 ? '#eceff1' : '#cfd8dc') : neon ? (seg % 2 ? '#2c2a52' : '#242244') : (seg % 2 ? '#b9b4ac' : '#a49e96');
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y); ctx.lineTo(pA.x, pA.y - hA);
      ctx.lineTo(pB.x, pB.y - hB); ctx.lineTo(pB.x, pB.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = seg % 2 ? '#a63a34' : '#e2e2de'; // faixa superior gasta
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y - hA); ctx.lineTo(pA.x, pA.y - hA * 0.78);
      ctx.lineTo(pB.x, pB.y - hB * 0.78); ctx.lineTo(pB.x, pB.y - hB);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,252,244,.20)'; // luz do dia no topo
      ctx.fillRect(Math.min(pA.x, pB.x), Math.min(pA.y - hA, pB.y - hB), Math.abs(pB.x - pA.x) + 1, Math.max(1, hB * 0.10));
      // guard-rail contínuo sobre a barreira (profundidade)
      ctx.strokeStyle = 'rgba(230,238,248,.75)'; ctx.lineWidth = Math.max(1, hB * 0.10);
      ctx.beginPath(); ctx.moveTo(pA.x, pA.y - hA * 1.06); ctx.lineTo(pB.x, pB.y - hB * 1.06); ctx.stroke();
    }
  }

  // ----- objetos laterais + ponte + chegada (longe → perto) -----
  drawables.length = 0; // pool reutilizado: nada de alocar objetos por frame
  const baseSeg = Math.floor(me.progress / 30);
  const sideCount = perfScale < 0.68 ? 8 : perfScale < 0.9 ? 9 : 11;
  for (let j = 0; j < sideCount; j++) {
    const seg = baseSeg + j;
    const dist = seg * 30 - me.progress;
    if (dist < -8 || dist > VIEW) continue;
    for (const side of [-1, 1]) pushDrawable('side', dist, { side, seg });
  }
  const fortressDist = 1700 - (me.progress % 1700);
  if (fortressDist < VIEW && me.progress + fortressDist < raceLength + 300)
    pushDrawable('fortress', fortressDist, { side: -1 });
  const bridgeDist = 1050 - (me.progress % 1050);
  if (bridgeDist < VIEW && me.progress + bridgeDist < raceLength + 200) pushDrawable('bridge', bridgeDist);
  const finishDist = LAP_LEN - lapPos(me.progress); // pórtico a cada volta; chegada só na 2ª
  if (finishDist > -6 && finishDist < VIEW) pushDrawable('finish', finishDist);
  for (const o of obstacles) { const d = o.at - me.progress; if (!o.hit && d > -10 && d < VIEW) pushDrawable('obstacle', d, { lane: o.lane, obstacleType: o.type, seed: o.seed }); }
  for (const pk of nitroPickups) { const d = pk.at - me.progress; if (!pk.taken && d > -8 && d < VIEW) pushDrawable('pickup', d, { lane: pk.lane, seed: pk.seed }); }
  for (const tr of traffic) { const d = tr.at - me.progress; if (d > -12 && d < VIEW) pushDrawable('car', d, { lane: tr.lane, color: tr.color, variant: tr.variant }); }
  for (const r of rivals.values()) { const d = r.progress - me.progress; if (d > -26 && d < VIEW) pushDrawable('car', d, { lane: r.lane, color: r.color, variant: Math.max(0, CARS.findIndex(c => c.id === r.car)), label: r.name, rival: r }); }
  drawables.sort((a, b) => b.dist - a.dist);

  for (const d of drawables) {
    if (d.kind === 'side') {
      const roll = hash(d.seg * 17 + (d.side > 0 ? 3 : 0));
      if (costa) { // palmeiras, árvores e placas da orla
        const pr = project(Math.max(0, d.dist), d.side * 3.45, _pr);
        drawSideObject(roll < 0.55 ? 5 : roll < 0.8 ? 0 : 2, pr.x, pr.y, pr.p * H / 262, d.seg);
      } else if (roll < (neon ? 0.56 : 0.68)) { // prédio clássico colado na calçada
        const pr = project(Math.max(0, d.dist), d.side * 4.45, _pr);
        const bh = pr.p * H * 1.14, bw = bh * 320 / 460 * 1.05;
        if (bh > 3) {
          const bi = Math.floor(hash(d.seg * 23 + (d.side > 0 ? 5 : 0)) * 8);
          const img = scaledSprite(buildingSprites[bi], 'bld' + bi, bw);
          // face lateral (caixa 3D simples): parede escura fugindo pro ponto de fuga
          const innerX = pr.x - d.side * bw * 0.5, dx = -d.side * bw * 0.10, dy = -bh * 0.055;
          ctx.fillStyle = 'rgba(46,32,44,.92)';
          ctx.beginPath();
          ctx.moveTo(innerX, pr.y); ctx.lineTo(innerX + dx, pr.y + dy);
          ctx.lineTo(innerX + dx, pr.y - bh + dy); ctx.lineTo(innerX, pr.y - bh);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,205,120,.55)'; // janelinhas da face lateral
          for (let wn = 0; wn < 4; wn++)
            ctx.fillRect(innerX + dx * 0.42, pr.y - bh * (0.22 + wn * 0.19), Math.max(1, bw * 0.035), Math.max(1, bh * 0.045));
          ctx.save();
          if (d.side > 0) { ctx.translate(pr.x, 0); ctx.scale(-1, 1); ctx.translate(-pr.x, 0); }
          ctx.drawImage(img, pr.x - bw / 2, pr.y - bh, bw, bh);
          ctx.restore();
        }
      } else if (roll < (neon ? 0.92 : 0.86)) { // poste de luz aceso
        const pr = project(Math.max(0, d.dist), d.side * 3.15, _pr);
        drawSideObject(1, pr.x, pr.y, pr.p * H / 252, d.seg);
      } else { // árvore da calçada
        const pr = project(Math.max(0, d.dist), d.side * 3.45, _pr);
        drawSideObject(0, pr.x, pr.y, pr.p * H / 272, d.seg);
      }
    } else if (d.kind === 'fortress') {
      const pr = project(Math.max(0, d.dist), d.side * 5.1, _pr);
      drawCastle(pr.x - pr.p * W * 0.10, pr.y, Math.max(0.03, pr.p * H / 165), costa ? 'rgba(120,144,156,.97)' : 'rgba(96,72,66,.97)');
    } else if (d.kind === 'bridge') {
      const pr = project(d.dist, 0, _pr);
      drawBridge(pr.cx, pr.y, pr.half, Math.max(0.02, pr.p * H / 620));
    } else if (d.kind === 'finish') {
      const pr = project(Math.max(0, d.dist), 0, _pr);
      const s = Math.max(0.02, pr.p * H / 520), topY = pr.y - 168 * s;
      // torres do pórtico com luzes piscando
      for (const side of [-1, 1]) {
        const tx = pr.cx + side * pr.half * 1.22;
        ctx.fillStyle = '#1b2030'; ctx.fillRect(tx - 11 * s, topY - 14 * s, 22 * s, pr.y - topY + 14 * s);
        ctx.fillStyle = '#3a4048'; ctx.fillRect(tx - 11 * s, topY - 14 * s, 22 * s, 7 * s);
        const blink = Math.floor(performance.now() / 240 + (side > 0 ? 1 : 0)) % 2 === 0;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = blink ? 0.95 : 0.25;
        ctx.drawImage(glowSprite, tx - 30 * s, topY - 46 * s, 60 * s, 60 * s);
        ctx.restore(); ctx.globalAlpha = 1;
        ctx.fillStyle = blink ? '#ffd54a' : '#8a6d1f';
        ctx.beginPath(); ctx.arc(tx, topY - 20 * s, 7 * s, 0, 7); ctx.fill();
        // bandeira quadriculada ondulando no topo
        const wave = Math.sin(performance.now() / 170 + side) * 5 * s;
        for (let fx = 0; fx < 4; fx++) for (let fy = 0; fy < 3; fy++) {
          ctx.fillStyle = (fx + fy) % 2 ? '#111' : '#fff';
          ctx.fillRect(tx + side * fx * 11 * s - (side < 0 ? 11 * s : 0), topY - 58 * s + fy * 10 * s + wave * fx / 4, 11 * s, 10 * s);
        }
      }
      ctx.fillStyle = '#141824';
      ctx.fillRect(pr.cx - pr.half * 1.22, topY, pr.half * 2.44, 52 * s);
      const cell = Math.max(2, 13 * s);
      for (let i = 0; i * cell < pr.half * 2.44; i++) for (let r2 = 0; r2 < 2; r2++) {
        ctx.fillStyle = (i + r2) % 2 ? '#111' : '#fff';
        ctx.fillRect(pr.cx - pr.half * 1.22 + i * cell, topY + r2 * cell, cell, cell);
        ctx.fillRect(pr.cx - pr.half * 1.22 + i * cell, topY + 52 * s - (r2 + 1) * cell, cell, cell);
      }
      if (pr.p > 0.06) {
        ctx.font = `600 ${clamp(34 * s, 8, H * 0.075)}px system-ui`;
        ctx.textAlign = 'center';
        ctx.lineWidth = Math.max(2, 5 * s); ctx.strokeStyle = 'rgba(0,0,0,.7)';
        ctx.strokeText('CHEGADA', pr.cx, topY + 40 * s);
        ctx.fillStyle = '#f2f3f4';
        ctx.fillText('CHEGADA', pr.cx, topY + 40 * s);
      }
      // linha de chegada no chão
      const a = geom(pr.p, _ga), b = geom(Math.min(1, pr.p + 0.02), _gb);
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i % 2 ? '#111' : '#fff';
        ctx.beginPath();
        const x0a = a.cx - a.half + i * a.half * 0.2, x0b = b.cx - b.half + i * b.half * 0.2;
        ctx.moveTo(x0a, a.y); ctx.lineTo(x0a + a.half * 0.2, a.y);
        ctx.lineTo(x0b + b.half * 0.2, b.y); ctx.lineTo(x0b, b.y);
        ctx.closePath(); ctx.fill();
      }
    } else if (d.kind === 'obstacle') {
      const pr = project(Math.max(0, d.dist), d.lane, _pr);
      const img = obstacleSprites[d.obstacleType];
      const w = clamp(W * (d.obstacleType === 'barrier' || d.obstacleType === 'ramp' ? 0.20 : 0.105) * Math.pow(pr.p, 0.84), 4, W * 0.24);
      const h = w * img.height / img.width;
      ctx.fillStyle = 'rgba(5,5,18,.35)';
      ctx.beginPath(); ctx.ellipse(pr.x, pr.y + h * 0.02, w * 0.46, h * 0.07, 0, 0, 7); ctx.fill();
      ctx.drawImage(scaledSprite(img, 'obs' + d.obstacleType, w), pr.x - w / 2, pr.y - h * 0.96, w, h);
    } else if (d.kind === 'pickup') {
      const pr = project(Math.max(0, d.dist), d.lane, _pr);
      const bob = Math.sin(performance.now() / 260 + d.seed) * pr.p * H * 0.018;
      const w = clamp(W * 0.075 * Math.pow(pr.p, 0.84), 4, W * 0.10);
      const h = w * nitroSprite.height / nitroSprite.width;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55 + 0.3 * Math.sin(performance.now() / 200 + d.seed);
      ctx.drawImage(glowSprite, pr.x - w * 1.15, pr.y - h * 1.25 + bob, w * 2.3, w * 2.3);
      ctx.restore(); ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(0,229,255,.35)';
      ctx.beginPath(); ctx.ellipse(pr.x, pr.y, w * 0.55, w * 0.16, 0, 0, 7); ctx.fill();
      ctx.drawImage(scaledSprite(nitroSprite, 'nitroPickup', w), pr.x - w / 2, pr.y - h + bob, w, h);
    } else if (d.kind === 'car') {
      const pr = project(Math.max(0, d.dist), d.lane, _pr);
      const w = clamp(W * 0.24 * Math.pow(pr.p, 0.84), 5, W * 0.275);
      let tilt = 0;
      if (d.rival) {
        const dl = d.rival.lane - (d.rival._lastLane ?? d.rival.lane);
        d.rival._tilt = lerp(d.rival._tilt || 0, clamp(dl * 2.2, -0.07, 0.07), 0.2);
        d.rival._lastLane = d.rival.lane;
        tilt = d.rival._tilt;
      }
      drawCarSprite(pr.x, pr.y + w * 0.02, w, d.color, d.variant, tilt, pr.p > 0.10 ? d.label : null);
      if (d.rival && d.rival.nitroOn && pr.p > 0.05) { // chama de nitro do bot
        ctx.globalAlpha = 0.85;
        for (const sd of [-1, 1]) ctx.drawImage(flameSprite, pr.x + sd * w * 0.24 - w * 0.07, pr.y - w * 0.05, w * 0.14, w * 0.34);
        ctx.globalAlpha = 1;
      }
    }
  }

  // setas verdes luminosas indicando a curva à frente
  {
    const curvAhead = curvatureAt(me.progress + 170);
    if (Math.abs(curvAhead) > 0.0012) { // setas só nas curvas de verdade
      const dir = Math.sign(curvAhead);
      for (let i = 0; i < 3; i++) {
        const pr = project(105 + i * 55, -dir * 3.15, _pr);
        const s2 = Math.max(4, pr.p * H * 0.085);
        const pulse = 0.65 + 0.35 * Math.sin(performance.now() / 160 - i * 1.2);
        ctx.save(); // brilho sem shadowBlur (caríssimo no canvas do iPhone): halo translúcido atrás
        ctx.fillStyle = `rgba(216,169,30,${0.20 * pulse})`;
        ctx.beginPath(); ctx.ellipse(pr.x, pr.y - pr.p * H * 0.10, s2 * 1.5, s2 * 0.85, 0, 0, 7); ctx.fill();
        ctx.fillStyle = `rgba(216,169,30,${0.88 * pulse})`; // placa amarela de curva
        for (let cix = 0; cix < 3; cix++) {
          const cxp = pr.x + dir * (cix - 1) * s2 * 0.62, cyp = pr.y - pr.p * H * 0.10;
          ctx.beginPath();
          ctx.moveTo(cxp - dir * s2 * 0.34, cyp - s2 * 0.55);
          ctx.lineTo(cxp + dir * s2 * 0.34, cyp);
          ctx.lineTo(cxp - dir * s2 * 0.34, cyp + s2 * 0.55);
          ctx.lineTo(cxp - dir * s2 * 0.08, cyp);
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  // ----- partículas atrás do meu carro -----
  for (const p of particles) {
    if (p.type === 'spark' || p.type === 'firework' || p.type === 'confetti') continue;
    if (p.type === 'mark') {
      const k = 1 - p.t / p.life;
      ctx.fillStyle = `rgba(8,8,12,${0.55 * k})`;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size * 0.5, p.size * 1.5, 0, 0, 7); ctx.fill();
      continue;
    }
    if (p.type === 'ring') {
      const k = p.t / p.life;
      ctx.strokeStyle = `rgba(0,229,255,${0.8 * (1 - k)})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size * (1 + k * 2.6), p.size * (0.5 + k * 1.2), 0, 0, 7); ctx.stroke();
      continue;
    }
    const k = 1 - p.t / p.life;
    if (p.type === 'flame') {
      ctx.globalAlpha = k;
      ctx.drawImage(flameSprite, p.x - p.size * 0.55, p.y - p.size * 0.8, p.size * 1.1, p.size * 3);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = p.type === 'smoke' ? `rgba(235,238,242,${0.34 * k})` : `rgba(196,164,110,${0.36 * k})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
    }
  }

  // reflexo do meu carro no asfalto molhado + brilho dos faróis à frente
  {
    const rw = W * 0.245 * (1 + fovKick * 0.05 + speedK * 0.02);
    if (!isCoarse() && perfScale > 0.9) { // reflexo espelhado só no desktop/qualidade alta
      ctx.save(); ctx.globalAlpha = 0.20; ctx.globalCompositeOperation = 'lighter';
      ctx.translate(W / 2, H * 1.005); ctx.scale(1, -0.42); ctx.translate(-W / 2, -H * 1.005);
      drawCarSprite(W / 2, H * 0.985, rw, save.color, Math.max(0, CARS.findIndex(c => c.id === save.car)), me.tilt, null);
      ctx.restore();
    }
    ctx.fillStyle = cachedGrad(`head|${currentMap}|${W}|${H}`, () => { const g2 = ctx.createRadialGradient(W / 2, H * 0.86, 4, W / 2, H * 0.86, W * 0.20);
      g2.addColorStop(0, neon ? 'rgba(255,240,200,.48)' : 'rgba(255,240,200,.30)'); g2.addColorStop(1, 'rgba(255,240,200,0)'); return g2; });
    ctx.beginPath(); ctx.ellipse(W / 2, H * 0.86, W * 0.20, H * 0.085, 0, 0, 7); ctx.fill();
    // rastros das lanternas no chão molhado
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const s2 of [-1, 1]) {
      ctx.fillStyle = cachedGrad(`tail|${H}`, () => { const g2 = ctx.createLinearGradient(0, H * 0.94, 0, H * 1.02);
        g2.addColorStop(0, 'rgba(255,30,60,.45)'); g2.addColorStop(1, 'rgba(255,30,60,0)'); return g2; });
      ctx.fillRect(W / 2 + s2 * rw * 0.26 - rw * 0.035, H * 0.94, rw * 0.07, H * 0.08);
    }
    ctx.restore();
  }

  // neon sob o carro (pulsa com o nitro) — 1 drawImage pré-renderizado
  {
    const ugW = W * 0.245 * (1 + fovKick * 0.05 + speedK * 0.02);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (neon ? 0.85 : 0.45) + fovKick * 0.3;
    ctx.drawImage(underglowSprite, W / 2 - ugW * 0.62, H * 0.955, ugW * 1.24, H * 0.075);
    ctx.restore(); ctx.globalAlpha = 1;
    if (brakingNow && me.speed > 20) { // luz de freio acesa
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9;
      for (const sd of [-1, 1])
        ctx.drawImage(tailGlowSprite, W / 2 + sd * ugW * 0.27 - ugW * 0.17, H * 0.855, ugW * 0.34, H * 0.11);
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }
  // ----- meu carro -----
  const myVariant = Math.max(0, CARS.findIndex(c => c.id === save.car));
  const speedVibe = me.speed > 200 ? (Math.random() * 2 - 1) * (me.speed - 200) / 160 * 2.2 : 0;
  const carW = W * 0.245 * (1 + fovKick * 0.05 + speedK * 0.02); // câmera perto: carro grande
  const jumpLift = clamp(me.jumpH || 0, 0, 3.2) * H * 0.038;
  drawCarSprite(W / 2, H * 0.985 + speedVibe - jumpLift, carW * (1 + jumpLift / H * 0.35), save.color, myVariant,
    clamp(me.tilt * 1.5, -0.13, 0.13), null, null, clamp(me.steerVel * 0.35, -0.5, 0.5));

  // faíscas por cima
  for (const p of particles) {
    if (p.type !== 'spark') continue;
    const k = 1 - p.t / p.life;
    ctx.strokeStyle = `rgba(255,${170 + Math.floor(70 * k)},40,${k})`;
    ctx.lineWidth = p.size;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
  }

  // linhas de velocidade + vinheta (nitro/alta velocidade)
  const rush = clamp((me.speed - 215) / 140, 0, 1) * 0.7 + fovKick * 0.55;
  if (rush > 0.03) {
    ctx.strokeStyle = `rgba(255,255,255,${0.20 * rush})`;
    ctx.lineWidth = Math.max(1.5, H * 0.003);
    for (let i = 0; i < (perfScale < 0.68 ? 8 : 16); i++) {
      const ang = hash(i * 31 + Math.floor(performance.now() / 70)) * Math.PI * 2;
      const r0 = H * (0.42 + hash(i * 7) * 0.35), len = H * (0.06 + hash(i * 13) * 0.13) * rush;
      const x0 = W / 2 + Math.cos(ang) * r0 * 1.7, y0 = H * 0.52 + Math.sin(ang) * r0;
      ctx.beginPath(); ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + Math.cos(ang) * len * 1.7, y0 + Math.sin(ang) * len); ctx.stroke();
    }
  }
  grad = cachedGrad(`vig|${W}|${H}|${Math.round(fovKick * 5)}`, () => {
    const g2 = ctx.createRadialGradient(W / 2, H * 0.52, H * 0.42, W / 2, H * 0.52, H * 0.95);
    g2.addColorStop(0, 'rgba(0,0,0,0)');
    g2.addColorStop(1, `rgba(8,10,26,${0.22 + Math.round(fovKick * 5) / 5 * 0.16})`);
    return g2;
  });
  ctx.fillStyle = grad; ctx.fillRect(-48, -48, W + 96, H + 24);
  if (usingNitro) { // franjas neon nas bordas
    grad = cachedGrad(`fringe|${W}`, () => { const g2 = ctx.createLinearGradient(0, 0, W, 0);
      g2.addColorStop(0, 'rgba(0,229,255,.20)'); g2.addColorStop(0.12, 'rgba(0,229,255,0)');
      g2.addColorStop(0.88, 'rgba(255,46,136,0)'); g2.addColorStop(1, 'rgba(255,46,136,.20)'); return g2; });
    ctx.fillStyle = grad; ctx.fillRect(-48, -48, W + 96, H + 24);
  }
  // fogos de artifício
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const p of particles) {
    if (p.type !== 'firework') continue;
    const k = 1 - p.t / p.life;
    ctx.strokeStyle = p.color; ctx.globalAlpha = k; ctx.lineWidth = p.size;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.55, 0, 7); ctx.fill();
  }
  for (const p of particles) {
    if (p.type !== 'confetti') continue;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }
  ctx.restore(); ctx.globalAlpha = 1;

  // textos de incentivo estilo arcade
  for (const pop of popups) {
    const k = pop.t / pop.life;
    const scale = k < 0.18 ? 0.72 + (k / 0.18) * 0.28 : 1.0 - (k - 0.18) * 0.10; // entrada suave, sem salto arcade
    ctx.save();
    ctx.translate(W * 0.70, H * (0.30 - k * 0.05));
    ctx.rotate(pop.rot); ctx.scale(scale, scale);
    ctx.globalAlpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
    ctx.font = `600 ${H * 0.052}px system-ui`;
    ctx.textAlign = 'center';
    ctx.lineWidth = H * 0.007; ctx.strokeStyle = 'rgba(12,14,16,.75)';
    ctx.strokeText(pop.text, 0, 0);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, 0, 0);
    ctx.restore();
  }

  // intro: texto pintado no asfalto durante a contagem
  if (countdownOn) {
    const k = introK;
    ctx.save();
    const label = k < 0.45 ? 'BEM-VINDO' : offlineMode ? 'OFFLINE · 7 BOTS' : (roomCode ? `SALA ${roomCode}` : 'ASFALTO NEON');
    const fade = k < 0.45 ? clamp(k / 0.12, 0, 1) * clamp((0.45 - k) / 0.08, 0, 1)
                          : clamp((k - 0.45) / 0.10, 0, 1) * clamp((1 - k) / 0.12, 0, 1);
    ctx.globalAlpha = 0.88 * fade;
    ctx.translate(W / 2, H * 0.80);
    ctx.transform(1, 0, 0, 0.34, 0, 0); // deitado no asfalto
    ctx.font = `300 ${H * 0.15}px system-ui`;
    ctx.textAlign = 'center';
    ctx.lineWidth = H * 0.012; ctx.strokeStyle = 'rgba(20,16,40,.6)';
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = 'rgba(255,250,238,.95)';
    ctx.fillText(label, 0, 0);
    ctx.restore();
    // vinheta cinematográfica da intro
    const kq = Math.round(k * 10) / 10;
    ctx.fillStyle = cachedGrad(`introVg|${H}|${kq}`, () => {
      const vg = ctx.createLinearGradient(0, 0, 0, H);
      vg.addColorStop(0, `rgba(5,4,18,${0.55 * (1 - kq)})`); vg.addColorStop(0.18, 'rgba(5,4,18,0)');
      vg.addColorStop(0.84, 'rgba(5,4,18,0)'); vg.addColorStop(1, `rgba(5,4,18,${0.55 * (1 - kq)})`);
      return vg;
    });
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

function showResults(results) {
  finishing = false;
  racing = false; countdownOn = false; soloMode = false; offlineMode = false;
  engineStop(); setMusicMode('menu'); sfxFanfare(); setTimeout(sfxCoin, 650);
  const mine = results.find(r => r.id === myId);
  let prize = 0;
  let xpHtml = '';
  if (mine) { prize = PRIZES[Math.min(mine.place, 8) - 1] || 80; save.coins += prize; xpHtml = awardRaceXP(mine.place, results.length, 'online'); persist(); }
  const mpMap = MAPS.find(m => m.id === currentMap);
  $('results').innerHTML = resultsPanel(
    mine && mine.place === 1 ? '🏆 Vitória!' : '🏁 Resultado',
    `${mpMap ? esc(mpMap.circuit) + ' · ' : ''}Multiplayer`,
    results.map(r => `<div class="resRow ${r.id === myId ? 'me' : ''}"><span class="rk">${r.place}º</span>${esc(r.name)}${r.id === myId ? ' ⭐' : ''}<span class="tm">${r.timeMs ? fmtTime(r.timeMs) : ''}</span></div>`).join(''),
    prize,
    (mine ? `<div class="resBest">Você chegou em ${mine.place}º${mine.timeMs ? ' · ' + fmtTime(mine.timeMs) : ''} · Nível ${levelInfo(save.xp).level}</div><div class="resBest">🔥 Score ${arcade.score.toLocaleString('pt-BR')} · 💥 ${arcade.takedowns} derrubadas</div>` : '') + xpHtml,
    `<button class="primary" id="againBtn">🏠 INÍCIO</button><button class="ghost" id="menuBtn" style="margin-top:0">VOLTAR AO LOBBY</button>`);
  const _fb = $('finishBanner'); if (_fb) _fb.classList.add('hidden');
  $('results').classList.remove('hidden');
  $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
  exitRaceMode(); startMenuLoop(true);
  spawnConfetti(canvas.width, canvas.height);
  $('menuBtn').onclick = () => { hideResults(); showTab('jogar'); };
  $('againBtn').onclick = goHome;
}

// ---------- v7.0 configurações, conta/progresso, amigos por código ----------
const RESOLUTIONS = [
  { h: 144, label: '144p' }, { h: 240, label: '240p' }, { h: 360, label: '360p' },
  { h: 480, label: '480p' }, { h: 720, label: '720p HD' }, { h: 1080, label: '1080p Full HD' },
  { h: 1440, label: 'Full HD+' },
];
const PRESET_LABELS = { basico: 'Básico', medio: 'Médio', alto: 'Alto', ultra: 'Ultra' };
function applyDisplaySettings() {
  document.body.dataset.hud = save.settings.hud;
  if (window.Race3D && Race3D.setDisplay) Race3D.setDisplay({ resH: save.settings.resolution, preset: save.settings.preset });
  resize();
  const el = $('displayApplied');
  if (el) {
    const d = (window.Race3D && Race3D.getDisplay) ? Race3D.getDisplay() : null;
    const w = d && d.width ? d.width : canvas.width, h = d && d.height ? d.height : canvas.height;
    el.textContent = `✅ Aplicado agora: ${w}×${h} (${RESOLUTIONS.find(r => r.h === save.settings.resolution)?.label || save.settings.resolution + 'p'}) · Gráficos ${PRESET_LABELS[save.settings.preset]}` +
      (d ? ` · sombras ${d.shadow || 'desligadas'} · partículas ×${d.particle}` +
        (d.cube ? ` · reflexo dinâmico ${d.cube}px${d.cubeRace ? ' na corrida' : ' no menu'}` : ' · sem reflexo dinâmico') +
        (d.clearcoat ? ` · pintura clearcoat` : '') +
        (d.weather ? ` · clima dinâmico` : ' · clima fixo') : '');
  }
}
let pendingResolution = null;
function renderSettings() {
  const li = levelInfo(save.xp);
  $('setLevel').textContent = 'Nível ' + li.level;
  $('setXpTxt').textContent = save.xp.toLocaleString('pt-BR') + ' XP · ' + save.races + ' corridas';
  $('setXpFill').style.width = li.pct + '%';
  $('setXpNext').textContent = `Faltam ${(li.span - li.into).toLocaleString('pt-BR')} XP pro nível ${li.level + 1} (bônus de ${250 * (li.level + 1)} moedas ao subir)`;
  $('setName').value = save.name || '';
  $('setPlayerCode').value = save.playerCode;
  const mc = $('myPlayerCode'); if (mc) mc.textContent = save.playerCode;
  document.querySelectorAll('#hudSeg button').forEach(b => b.classList.toggle('sel', b.dataset.hud === save.settings.hud));
  document.querySelectorAll('#presetSeg button').forEach(b => b.classList.toggle('sel', b.dataset.preset === save.settings.preset));
  $('resSeg').innerHTML = RESOLUTIONS.map(r =>
    `<button data-res="${r.h}" class="${save.settings.resolution === r.h ? 'sel' : ''}">${r.label}</button>`).join('');
  $('resSeg').querySelectorAll('button').forEach(b => b.onclick = () => {
    const h = +b.dataset.res;
    if (h === save.settings.resolution) return;
    pendingResolution = h;
    const label = RESOLUTIONS.find(r => r.h === h).label;
    $('resConfirmTxt').innerHTML = `Aplicar resolução <b>${label}</b> agora? ${h >= 1080 ? 'Fica mais bonito, mas pode pesar no aparelho.' : 'Fica mais leve e rápido.'}`;
    $('resConfirm').classList.remove('hidden');
  });
  $('setSoundBtn').textContent = save.sound ? '🔊 Som ligado' : '🔇 Som desligado';
  renderFriends();
}
function openSettings() { renderSettings(); $('settingsOverlay').classList.remove('hidden'); }
function closeSettings() { $('settingsOverlay').classList.add('hidden'); pendingResolution = null; $('resConfirm').classList.add('hidden'); }
$('settingsBtn').onclick = openSettings;
$('settingsClose').onclick = closeSettings;
$('settingsOverlay').addEventListener('click', e => { if (e.target === $('settingsOverlay')) closeSettings(); });
document.querySelectorAll('#hudSeg button').forEach(b => b.onclick = () => {
  save.settings.hud = b.dataset.hud; persist(); applyDisplaySettings(); renderSettings();
});
document.querySelectorAll('#presetSeg button').forEach(b => b.onclick = () => {
  save.settings.preset = b.dataset.preset; persist(); applyDisplaySettings(); renderSettings();
  spawnPopup('Gráficos: ' + PRESET_LABELS[save.settings.preset], '#ffffff');
});
$('resConfirmYes').onclick = () => {
  if (!pendingResolution) return;
  save.settings.resolution = pendingResolution; pendingResolution = null;
  $('resConfirm').classList.add('hidden');
  persist(); applyDisplaySettings(); renderSettings(); // aplica na hora
  spawnPopup('Resolução: ' + (RESOLUTIONS.find(r => r.h === save.settings.resolution)?.label || ''), '#ffffff');
};
$('resConfirmNo').onclick = () => { pendingResolution = null; $('resConfirm').classList.add('hidden'); renderSettings(); };
$('setNameSave').onclick = () => {
  save.name = $('setName').value.trim().slice(0, 20) || 'Piloto';
  persist(); sendHello(); renderSettings();
  $('loginMsg').textContent = '✅ Nome salvo: ' + save.name;
};
$('setSoundBtn').onclick = () => { document.querySelector('.soundBtn').click(); renderSettings(); };
function copyText(txt, msgEl) {
  const done = () => { if (msgEl) msgEl.textContent = '📋 Copiado: ' + txt.slice(0, 40) + (txt.length > 40 ? '…' : ''); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done).catch(done);
  else done();
}
$('copyCodeBtn').onclick = () => copyText(save.playerCode, $('loginMsg'));
const _cc2 = $('copyCodeBtn2'); if (_cc2) _cc2.onclick = () => copyText(save.playerCode, $('friendMsg'));
// Login Google/Facebook: interface e arquitetura prontas, SEM fingir login.
// Pra ativar de verdade faltam os aplicativos de desenvolvedor do Halano
// (Google Cloud + Meta for Developers) e um banco de dados no servidor —
// passo a passo no README. Até lá, progresso local + código de backup.
for (const [id, prov] of [['loginGoogle', 'Google'], ['loginFacebook', 'Facebook']]) {
  $(id).onclick = () => {
    $('loginMsg').innerHTML = `🔐 Login com <b>${prov}</b> ainda não está ativo: falta conectar a conta de desenvolvedor ${prov === 'Google' ? 'do Google' : 'da Meta/Facebook'} do Halano e o banco de dados do jogo. Seu progresso continua salvo neste aparelho — use o <b>código de backup</b> abaixo pra não perder nada.`;
  };
}
function exportProgress() {
  const payload = { v: 7, at: Date.now(), save };
  const json = JSON.stringify(payload);
  let sum = 0; for (let i = 0; i < json.length; i++) sum = (sum * 31 + json.charCodeAt(i)) >>> 0;
  return 'ANB1.' + btoa(unescape(encodeURIComponent(json))) + '.' + sum.toString(36);
}
function importProgress(code) {
  const parts = String(code || '').trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'ANB1') throw new Error('formato');
  const json = decodeURIComponent(escape(atob(parts[1])));
  let sum = 0; for (let i = 0; i < json.length; i++) sum = (sum * 31 + json.charCodeAt(i)) >>> 0;
  if (sum.toString(36) !== parts[2]) throw new Error('checksum');
  const payload = JSON.parse(json);
  if (!payload.save || typeof payload.save !== 'object') throw new Error('payload');
  for (const k of Object.keys(save)) delete save[k];
  Object.assign(save, payload.save);
  persist(); renderGarage(); renderMaps(); renderShop(); applyDisplaySettings(); renderSettings(); sendHello();
}
$('exportBtn').onclick = () => {
  $('backupCode').value = exportProgress();
  copyText($('backupCode').value, $('backupMsg'));
  $('backupMsg').textContent = '✅ Código de backup gerado e copiado. Guarde num lugar seguro — ele restaura moedas, carros, nível e amigos.';
};
$('importBtn').onclick = () => {
  try { importProgress($('backupCode').value); $('backupMsg').textContent = '✅ Progresso importado com sucesso!'; }
  catch (e) { $('backupMsg').textContent = '❌ Código inválido ou incompleto. Confira e tente de novo.'; }
};

// ----- amigos por código: presença, pedido, convite, DM privada -----
const presence = new Map(); // code -> {online,name,level,inRoom}
let pendingInviteCode = null, dmWith = null;
const dmLogs = new Map(); // code -> [{mine,text,fromName}]
function sendHello() {
  send({ type: 'hello', playerCode: save.playerCode, name: save.name || 'Piloto',
    level: levelInfo(save.xp).level, watch: save.friends.map(f => f.code) });
}
function renderFriends() {
  const mc = $('myPlayerCode'); if (mc) mc.textContent = save.playerCode;
  const ul = $('friendsList'); if (!ul) return;
  if (!save.friends.length) {
    ul.innerHTML = '<li><span class="fInfo">Nenhum amigo ainda.<small>Peça o código AN-XXXXXX do seu amigo e adicione acima.</small></span></li>';
    return;
  }
  ul.innerHTML = save.friends.map(f => {
    const pr = presence.get(f.code);
    const on = !!(pr && pr.online);
    return `<li><span class="dot ${on ? 'on' : ''}"></span>
      <span class="fInfo"><b>${esc((pr && pr.name) || f.name || 'Piloto')}</b>${pr && pr.level ? ' · Nível ' + pr.level : ''}
      <small>${esc(f.code)} · ${on ? (pr.inRoom ? 'online (numa sala)' : 'online agora') : 'offline'}</small></span>
      <button data-invite="${esc(f.code)}" ${on ? '' : 'disabled'}>🏁 Convidar</button>
      <button data-dm="${esc(f.code)}" ${on ? '' : 'disabled'}>💬 Chat</button>
      <button data-unfriend="${esc(f.code)}" title="Remover amigo">✕</button></li>`;
  }).join('');
  ul.querySelectorAll('[data-invite]').forEach(b => b.onclick = () => inviteFriend(b.dataset.invite));
  ul.querySelectorAll('[data-dm]').forEach(b => b.onclick = () => openFriendDm(b.dataset.dm));
  ul.querySelectorAll('[data-unfriend]').forEach(b => b.onclick = () => {
    save.friends = save.friends.filter(f => f.code !== b.dataset.unfriend);
    persist(); sendHello(); renderFriends();
  });
}
function inviteFriend(code) {
  if (roomCode) { send({ type: 'race_invite', toCode: code, roomCode }); $('friendMsg').textContent = '📨 Convite enviado!'; }
  else { pendingInviteCode = code; $('friendMsg').textContent = 'Criando sala e enviando o convite…'; createRoom(); }
}
function showRaceInvite(m) {
  let toast = $('inviteToast');
  if (toast) toast.remove();
  toast = document.createElement('div'); toast.id = 'inviteToast';
  toast.innerHTML = `<span>🏁 <b>${esc(m.fromName)}</b> te convidou pra corrida!</span>
    <button id="inviteAccept" class="primary" style="width:auto">Entrar</button>
    <button id="inviteDecline">Agora não</button>`;
  document.body.appendChild(toast);
  const kill = () => toast.remove();
  setTimeout(kill, 30000);
  toast.querySelector('#inviteDecline').onclick = kill;
  toast.querySelector('#inviteAccept').onclick = () => {
    kill();
    if (roomCode && roomCode !== m.roomCode) { send({ type: 'leave_room' }); setTimeout(() => joinRoom(m.roomCode), 350); }
    else if (!roomCode) joinRoom(m.roomCode);
    showTab('jogar');
  };
  sfxBeep(true);
}
function showFriendRequest(m) {
  const box = $('friendRequests'); if (!box) return;
  const div = document.createElement('div'); div.className = 'friendReq';
  div.innerHTML = `<span style="flex:1">👋 <b>${esc(m.fromName)}</b> (${esc(m.fromCode)}) quer ser seu amigo</span>
    <button class="primary" style="width:auto">Aceitar</button><button>Recusar</button>`;
  box.appendChild(div);
  const [acc, dec] = div.querySelectorAll('button');
  acc.onclick = () => { send({ type: 'friend_accept', toCode: m.fromCode }); div.remove(); };
  dec.onclick = () => div.remove();
  showTab('amigos');
}
$('addFriendBtn').onclick = () => {
  const code = $('friendCodeInput').value.trim().toUpperCase();
  if (!/^AN-[A-Z0-9]{6}$/.test(code)) { $('friendMsg').textContent = '❌ Código inválido — o formato é AN-XXXXXX.'; return; }
  if (code === save.playerCode) { $('friendMsg').textContent = '😄 Esse é o seu próprio código.'; return; }
  if (save.friends.some(f => f.code === code)) { $('friendMsg').textContent = 'Vocês já são amigos.'; return; }
  send({ type: 'presence_query', codes: [code] });
  send({ type: 'friend_request', toCode: code });
  $('friendMsg').textContent = '📨 Pedido de amizade enviado pra ' + code + ' (ele precisa estar com o jogo aberto).';
  $('friendCodeInput').value = '';
};
function openFriendDm(code) {
  dmWith = code;
  const f = save.friends.find(x => x.code === code);
  const pr = presence.get(code);
  $('friendDm').classList.remove('hidden');
  $('friendDmTitle').textContent = '💬 ' + ((pr && pr.name) || (f && f.name) || code);
  renderFriendDm();
  $('friendDmInput').focus();
}
function renderFriendDm() {
  const log = $('friendDmLog'); if (!log || !dmWith) return;
  log.innerHTML = (dmLogs.get(dmWith) || []).map(m =>
    `<div class="${m.mine ? 'mine' : ''}"><b>${m.mine ? 'Você' : esc(m.fromName)}:</b> ${esc(m.text)}</div>`).join('');
  log.scrollTop = 1e9;
}
function receiveFriendDm(m) {
  const code = m.mine ? m.toCode : m.fromCode;
  if (!dmLogs.has(code)) dmLogs.set(code, []);
  dmLogs.get(code).push(m);
  if (dmWith === code) renderFriendDm();
  else if (!m.mine) { $('friendMsg').textContent = `💬 Nova mensagem de ${m.fromName} — toque em Chat na lista de amigos.`; sfxBeep(false); }
}
function sendFriendDm() {
  const text = $('friendDmInput').value.trim();
  if (!text || !dmWith) return;
  send({ type: 'dm_code', toCode: dmWith, text });
  $('friendDmInput').value = '';
}
$('friendDmSend').onclick = sendFriendDm;
$('friendDmInput').addEventListener('keydown', e => { if (e.key === 'Enter') sendFriendDm(); });
renderFriends();
applyDisplaySettings();

if (window.Race3D) Race3D.init();
resize();
renderMaps(); // agora com o traçado pronto pro cartão do circuito
updateTopbar();
startMenuLoop(false);
// splash de abertura: toque desbloqueia áudio + tenta horizontal, depois some
(function () {
  const sp = $('splash'); if (!sp) return;
  let done = false;
  const dismiss = () => {
    if (done) return; done = true;
    unlockAudio(); tryLandscape(); sfxClick();
    sp.classList.add('gone');
    setTimeout(() => sp.remove(), 520);
  };
  sp.addEventListener('pointerup', dismiss);
  sp.addEventListener('click', dismiss);
  setTimeout(() => { if (!done) { /* continua visível até o toque: é o gesto que libera o som */ } }, 100);
})();
