// Asfalto Neon Multiplayer — cliente (canvas pseudo-3D, sem build)
const $ = id => document.getElementById(id);
const CARS = [
  { id: 'vetor',   name: 'Vetor Hatch',    price: 0,     top: 235, accel: 62 },
  { id: 'impulso', name: 'Impulso Sedan',  price: 900,   top: 252, accel: 68 },
  { id: 'falcao',  name: 'Falcão GT',      price: 2200,  top: 272, accel: 74 },
  { id: 'tempest', name: 'Tempestade R',   price: 4500,  top: 292, accel: 80 },
  { id: 'vortex',  name: 'Vórtex V10',     price: 8000,  top: 312, accel: 87 },
  { id: 'aurora',  name: 'Aurora Hyper GT',price: 14000, top: 335, accel: 95 },
];
const COLORS = ['#ff2e88','#00e5ff','#ffd54a','#7c4dff','#00e676','#ff5722','#ffffff','#111111','#2979ff','#e040fb','#76ff03'];
const PRIZES = [800, 600, 450, 350, 250, 180, 120, 80];

// ---------- estado salvo ----------
const save = JSON.parse(localStorage.getItem('asfaltoNeon') || '{}');
save.coins = save.coins ?? 250;
save.owned = save.owned || ['vetor'];
save.car = save.car || 'vetor';
save.color = save.color || COLORS[0];
save.name = save.name || '';
function persist() { localStorage.setItem('asfaltoNeon', JSON.stringify(save)); $('coins').textContent = save.coins.toLocaleString('pt-BR'); }
$('name').value = save.name;

// ---------- garagem ----------
function renderGarage() {
  $('cars').innerHTML = CARS.map(c => {
    const owned = save.owned.includes(c.id);
    return `<div class="car ${save.car === c.id ? 'sel' : ''}" data-car="${c.id}">
      <div class="swatch" style="background:linear-gradient(90deg,${save.color},#222)"></div>
      <b>${c.name}</b><small>Top ${c.top} km/h</small><br>
      <span class="price">${owned ? (save.car === c.id ? '✅ Em uso' : 'Usar') : '🪙 ' + c.price.toLocaleString('pt-BR')}</span></div>`;
  }).join('');
  document.querySelectorAll('.car').forEach(el => el.onclick = () => {
    const car = CARS.find(c => c.id === el.dataset.car);
    if (!save.owned.includes(car.id)) {
      if (save.coins < car.price) return alert(`Faltam ${(car.price - save.coins).toLocaleString('pt-BR')} moedas para o ${car.name}.`);
      save.coins -= car.price; save.owned.push(car.id);
    }
    save.car = car.id; persist(); renderGarage(); sendCar();
  });
  $('colors').innerHTML = COLORS.map(c => `<div class="colorDot ${save.color === c ? 'sel' : ''}" data-color="${c}" style="background:${c}"></div>`).join('');
  document.querySelectorAll('.colorDot').forEach(el => el.onclick = () => { save.color = el.dataset.color; persist(); renderGarage(); sendCar(); });
}
persist(); renderGarage();

// ---------- conexão ----------
let ws, myId = null, roomCode = null, isHost = false, lobbyPlayers = [], raceLength = 4200;
const rivals = new Map(); // id -> {name, progress, speed, lane, color, finished, place}
function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}`);
  ws.onopen = () => $('connStatus').textContent = '✅ Conectado ao servidor.';
  ws.onclose = () => { $('connStatus').textContent = '❌ Desconectado. Recarregue a página.'; };
  ws.onmessage = ev => handle(JSON.parse(ev.data));
}
connect();
function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function sendCar() { if (roomCode) send({ type: 'set_car', car: save.car, color: save.color }); }

$('createBtn').onclick = () => { save.name = $('name').value.trim() || 'Piloto'; persist(); send({ type: 'create_room', name: save.name, car: save.car, color: save.color }); };
$('joinBtn').onclick = () => { save.name = $('name').value.trim() || 'Piloto'; persist(); send({ type: 'join_room', code: $('code').value.trim(), name: save.name, car: save.car, color: save.color }); };
$('startBtn').onclick = () => send({ type: 'start_race' });
$('leaveBtn').onclick = () => send({ type: 'leave_room' });

function chatLine(html, cls) { const d = document.createElement('div'); if (cls) d.className = cls; d.innerHTML = html; $('chatLog').appendChild(d); $('chatLog').scrollTop = 1e9; }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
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
    roomCode = m.code; isHost = m.host; raceLength = m.raceLength;
    $('menuCard').classList.add('hidden'); $('lobbyCard').classList.remove('hidden'); $('chatCard').classList.remove('hidden');
    $('roomCode').textContent = m.code;
    chatLine(`Você entrou na sala <b>${m.code}</b>.`, 'sys');
  } else if (m.type === 'left') {
    roomCode = null; $('lobbyCard').classList.add('hidden'); $('chatCard').classList.add('hidden'); $('menuCard').classList.remove('hidden');
  } else if (m.type === 'lobby') {
    lobbyPlayers = m.players;
    $('players').innerHTML = m.players.map(p => `<li><span><span style="color:${esc(p.color)}">●</span> ${esc(p.name)}${p.id === myId ? ' (você)' : ''}</span><span>${p.host ? '👑 dono' : ''}</span></li>`).join('');
    $('startBtn').classList.toggle('hidden', !isHost || m.racing);
    $('waitHost').classList.toggle('hidden', isHost || m.racing);
    const sel = $('chatTarget'); const cur = sel.value;
    sel.innerHTML = '<option value="group">Grupo da sala</option>' + m.players.filter(p => p.id !== myId).map(p => `<option value="${p.id}">DM: ${esc(p.name)}</option>`).join('');
    sel.value = [...sel.options].some(o => o.value === cur) ? cur : 'group';
  } else if (m.type === 'system') chatLine(esc(m.text), 'sys');
  else if (m.type === 'chat_group') chatLine(`<b>${esc(m.from)}:</b> ${esc(m.text)}`);
  else if (m.type === 'chat_dm') chatLine(m.mine ? `<b>Você → ${esc(m.to)}:</b> ${esc(m.text)}` : `<b>DM de ${esc(m.from)}:</b> ${esc(m.text)}`, 'dm');
  else if (m.type === 'race_countdown') startCountdown(m.seconds);
  else if (m.type === 'race_start') beginRace();
  else if (m.type === 'race_state') { for (const p of m.players) if (p.id !== myId) rivals.set(p.id, p); }
  else if (m.type === 'player_finished') chatLine(`🏁 ${esc(m.name)} terminou em ${m.place}º!`, 'sys');
  else if (m.type === 'race_results') showResults(m.results);
}

// ---------- jogo ----------
const canvas = $('game'), ctx = canvas.getContext('2d');
function resize() { canvas.width = canvas.clientWidth * devicePixelRatio; canvas.height = canvas.clientHeight * devicePixelRatio; }
addEventListener('resize', resize); resize();

const keys = {};
addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; if (['arrowup','arrowdown',' '].includes(e.key.toLowerCase())) e.preventDefault(); });
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
const touch = { left: false, right: false, brake: false, nitro: false };
for (const [id, k] of [['btnLeft','left'],['btnRight','right'],['btnBrake','brake'],['btnNitro','nitro']]) {
  const el = $(id);
  el.addEventListener('pointerdown', e => { e.preventDefault(); touch[k] = true; });
  el.addEventListener('pointerup', () => touch[k] = false);
  el.addEventListener('pointerleave', () => touch[k] = false);
}

let racing = false, countdownOn = false;
const me = { progress: 0, speed: 0, lane: 0, nitro: 50 };
let traffic = [], lastT = 0, sendTimer = 0, finishedSent = false;

function startCountdown(sec) {
  $('results').classList.add('hidden'); $('hud').classList.remove('hidden'); $('touch').classList.remove('hidden');
  me.progress = 0; me.speed = 0; me.lane = 0; me.nitro = 50; finishedSent = false; rivals.clear();
  traffic = Array.from({ length: 26 }, (_, i) => ({ at: 250 + i * 155 + Math.random() * 80, lane: (Math.random() * 2 - 1) * 1.1, color: COLORS[i % COLORS.length], speed: 70 + Math.random() * 50 }));
  countdownOn = true;
  const cd = $('countdown'); cd.classList.remove('hidden');
  let n = sec; cd.textContent = n;
  const iv = setInterval(() => { n--; if (n <= 0) { clearInterval(iv); cd.textContent = 'VAI!'; setTimeout(() => cd.classList.add('hidden'), 600); } else cd.textContent = n; }, 1000);
  requestAnimationFrame(loop);
}
function beginRace() { countdownOn = false; racing = true; lastT = performance.now(); }

function myPlace() {
  let place = 1;
  for (const r of rivals.values()) if (r.progress > me.progress) place++;
  return place;
}

function loop(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016); lastT = t;
  const car = CARS.find(c => c.id === save.car);
  if (racing) {
    const usingNitro = (keys[' '] || keys['shift'] || touch.nitro) && me.nitro > 0;
    const top = car.top + (usingNitro ? 55 : 0);
    if (usingNitro) me.nitro = Math.max(0, me.nitro - 32 * dt); else me.nitro = Math.min(100, me.nitro + 4 * dt);
    if (keys['arrowdown'] || keys['s'] || touch.brake) me.speed = Math.max(0, me.speed - 150 * dt);
    else me.speed = Math.min(top, me.speed + car.accel * dt * (1 - me.speed / (top * 1.25)));
    const steer = (keys['arrowleft'] || keys['a'] || touch.left ? -1 : 0) + (keys['arrowright'] || keys['d'] || touch.right ? 1 : 0);
    me.lane = Math.max(-1.45, Math.min(1.45, me.lane + steer * dt * (1.6 + me.speed / 160)));
    me.progress += me.speed / 3.6 * dt;
    // colisão simples com trânsito
    for (const tr of traffic) {
      const d = tr.at - me.progress;
      if (d > 0 && d < 9 && Math.abs(tr.lane - me.lane) < 0.42) { me.speed = Math.min(me.speed, tr.speed); me.nitro = Math.min(100, me.nitro + 6); }
      if (d < -30) { tr.at = me.progress + 900 + Math.random() * 600; tr.lane = (Math.random() * 2 - 1) * 1.1; }
    }
    sendTimer += dt;
    if (sendTimer > 0.1) { sendTimer = 0; send({ type: 'state', progress: me.progress, speed: me.speed, lane: me.lane }); }
    if (me.progress >= raceLength && !finishedSent) { finishedSent = true; racing = false; send({ type: 'finish' }); }
  }
  draw();
  $('hudPos').textContent = `${myPlace()}º/${rivals.size + 1}`;
  $('hudDist').textContent = `${Math.min(raceLength, Math.floor(me.progress))} / ${raceLength} m`;
  $('hudSpeed').textContent = `${Math.round(me.speed)} km/h`;
  $('nitroFill').style.width = me.nitro + '%';
  const rows = [{ name: save.name || 'Você', progress: me.progress, me: true }, ...[...rivals.values()].map(r => ({ name: r.name, progress: r.progress }))]
    .sort((a, b) => b.progress - a.progress)
    .map((r, i) => `${i + 1}º ${esc(r.name)}${r.me ? ' ⭐' : ''} · ${Math.floor(r.progress)}m`).join('<br>');
  $('ranking').innerHTML = rows;
  if (racing || countdownOn) requestAnimationFrame(loop);
}

function drawCar(x, y, w, color, label) {
  const h = w * 0.52;
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(x, y + h * 0.55, w * 0.55, h * 0.22, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#111';
  for (const s of [-1, 1]) { ctx.fillRect(x + s * w * 0.52 - w * 0.07, y - h * 0.1, w * 0.14, h * 0.55); }
  const g = ctx.createLinearGradient(x - w / 2, y, x + w / 2, y);
  g.addColorStop(0, color); g.addColorStop(0.5, '#ffffff88'); g.addColorStop(0.55, color); g.addColorStop(1, '#00000066');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h * 0.55, w, h, w * 0.14); ctx.fill();
  ctx.fillStyle = '#0a1626';
  ctx.beginPath(); ctx.roundRect(x - w * 0.34, y - h * 0.95, w * 0.68, h * 0.55, w * 0.12); ctx.fill();
  ctx.fillStyle = '#ff2244';
  ctx.fillRect(x - w * 0.46, y + h * 0.18, w * 0.2, h * 0.13);
  ctx.fillRect(x + w * 0.26, y + h * 0.18, w * 0.2, h * 0.13);
  if (label) { ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.max(11, w * 0.16)}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(label, x, y - h * 1.15); }
}

function draw() {
  const W = canvas.width, H = canvas.height, horizon = H * 0.42;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#1a0b35'); sky.addColorStop(0.7, '#5b1a5e'); sky.addColorStop(1, '#ff7a3c');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, horizon);
  ctx.fillStyle = '#ffd54a'; ctx.beginPath(); ctx.arc(W * 0.78, horizon * 0.62, H * 0.07, 0, 7); ctx.fill();
  // prédios neon
  for (let i = 0; i < 26; i++) {
    const bw = W / 22, bh = horizon * (0.35 + ((i * 37) % 10) / 16), x = i * bw - ((me.progress * 2) % bw);
    ctx.fillStyle = '#12082b'; ctx.fillRect(x, horizon - bh, bw - 3, bh);
    ctx.fillStyle = i % 3 ? '#00e5ff' : '#ff2e88';
    for (let wy = 0; wy < 4; wy++) if ((i + wy) % 2) ctx.fillRect(x + 4, horizon - bh + 6 + wy * bh / 4.5, 4, 4);
  }
  ctx.fillStyle = '#0d2b1d'; ctx.fillRect(0, horizon, W, H - horizon);
  // pista pseudo-3D com curvas suaves
  const curve = Math.sin(me.progress / 420) * W * 0.16;
  const roadHalfBottom = W * 0.42, roadHalfTop = W * 0.035;
  const cxBottom = W / 2 - me.lane * W * 0.14, cxTop = W / 2 + curve;
  ctx.fillStyle = '#23232e';
  ctx.beginPath();
  ctx.moveTo(cxTop - roadHalfTop, horizon); ctx.lineTo(cxTop + roadHalfTop, horizon);
  ctx.lineTo(cxBottom + roadHalfBottom, H); ctx.lineTo(cxBottom - roadHalfBottom, H);
  ctx.closePath(); ctx.fill();
  // faixas e zebras em movimento
  for (let i = 0; i < 14; i++) {
    const z = ((i / 14) + (me.progress % 24) / 24 / 14) % 1;
    const y = horizon + Math.pow(z, 2.1) * (H - horizon);
    const half = roadHalfTop + Math.pow(z, 2.1) * (roadHalfBottom - roadHalfTop);
    const cx = cxTop + (cxBottom - cxTop) * Math.pow(z, 2.1);
    ctx.fillStyle = i % 2 ? '#ff2e88' : '#ffffff';
    ctx.fillRect(cx - half - half * 0.06, y, half * 0.06, Math.max(2, H * 0.012 * z));
    ctx.fillRect(cx + half, y, half * 0.06, Math.max(2, H * 0.012 * z));
    ctx.fillStyle = '#ffffffcc';
    for (const ln of [-0.36, 0.36]) ctx.fillRect(cx + ln * half * 2 - 2, y, 4, Math.max(2, H * 0.02 * z));
  }
  const project = (distAhead, lane) => {
    const z = 1 - Math.min(1, Math.max(0, distAhead) / 320);
    const y = horizon + Math.pow(z, 2.1) * (H - horizon);
    const half = roadHalfTop + Math.pow(z, 2.1) * (roadHalfBottom - roadHalfTop);
    const cx = cxTop + (cxBottom - cxTop) * Math.pow(z, 2.1);
    return { x: cx + (lane - me.lane) * half * 0.72, y, w: W * 0.16 * Math.pow(z, 1.6) + 4, z };
  };
  // trânsito + rivais (do mais longe pro mais perto)
  const sprites = [];
  for (const tr of traffic) { const d = tr.at - me.progress; if (d > -10 && d < 320) sprites.push({ d, lane: tr.lane, color: tr.color }); }
  for (const r of rivals.values()) { const d = r.progress - me.progress; if (d > -25 && d < 320) sprites.push({ d, lane: r.lane, color: r.color, label: r.name }); }
  sprites.sort((a, b) => b.d - a.d);
  for (const s of sprites) { const p = project(Math.max(0, s.d), s.lane); drawCar(p.x, p.y, p.w, s.color, s.label); }
  // meu carro + nitro
  const usingNitro = racing && (keys[' '] || keys['shift'] || touch.nitro) && me.nitro > 0;
  if (usingNitro) {
    ctx.fillStyle = '#00e5ff';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(W / 2 + s * W * 0.045, H * 0.93); ctx.lineTo(W / 2 + s * W * 0.02, H * 0.99 + Math.random() * 8); ctx.lineTo(W / 2 + s * W * 0.07, H * 0.93); ctx.fill(); }
  }
  drawCar(W / 2, H * 0.88, W * 0.17, save.color, null);
}

function showResults(results) {
  racing = false; countdownOn = false;
  const mine = results.find(r => r.id === myId);
  let prize = 0;
  if (mine) { prize = PRIZES[Math.min(mine.place, 8) - 1] || 80; save.coins += prize; persist(); }
  $('results').innerHTML = `<h2>🏁 Resultado</h2>` +
    results.map(r => `<div>${r.place}º ${esc(r.name)}${r.id === myId ? ' ⭐' : ''}${r.timeMs ? ` · ${(r.timeMs / 1000).toFixed(1)}s` : ''}</div>`).join('') +
    (mine ? `<div style="color:#ffd54a">Você ganhou 🪙 ${prize} moedas!</div>` : '') +
    `<button class="primary" style="width:auto" onclick="document.getElementById('results').classList.add('hidden')">Voltar ao lobby</button>`;
  $('results').classList.remove('hidden');
  $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
}
draw();
