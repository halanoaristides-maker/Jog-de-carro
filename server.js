// Asfalto Neon Multiplayer — servidor Node.js + WebSocket (única dependência: ws)
// Serve o cliente web (pasta public/) e sincroniza salas, corrida e chat.
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
// Versão do build Godot Web em public/godot-web (cache-busting v0.8.0):
// o Safari do iPhone já rodou build velho por cache; tudo em /godot-web/
// sai com no-store e o index.html é reescrito com ?v=<versão> nos assets.
const GODOT_WEB_VERSION = '0.8.0';
const NO_STORE = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
};
const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.wasm': 'application/wasm', '.pck': 'application/octet-stream' };

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  // Asfalto Neon Godot Web (teste no iPhone/Safari): /godot-web/ serve a
  // exportacao HTML5 de public/godot-web sem tocar na web 12.1 nem no relay.
  if (urlPath === '/godot-web') { res.writeHead(302, { Location: '/godot-web/' }); return res.end(); }
  if (urlPath === '/godot-web/') urlPath = '/godot-web/index.html';
  const file = path.join(PUBLIC, urlPath);
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end('Forbidden'); }
  // O index.wasm puro (35 MB) passa do limite de upload web do GitHub
  // (25 MB), entao no repositorio vai so o index.wasm.gz (~8 MB). Quando o
  // navegador aceita gzip, servimos o .gz direto como se fosse o .wasm;
  // sem gzip, caimos para o arquivo puro se existir (ou descompactamos).
  if (urlPath.endsWith('.wasm')) {
    const acceptsGzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
    return fs.readFile(file + '.gz', (gzErr, gz) => {
      if (!gzErr && acceptsGzip) {
        res.writeHead(200, {
          'Content-Type': 'application/wasm',
          'Content-Encoding': 'gzip',
          'Content-Length': gz.length,
          ...NO_STORE,
          Vary: 'Accept-Encoding',
        });
        return res.end(gz);
      }
      fs.readFile(file, (err, data) => {
        if (!err) {
          res.writeHead(200, {
            'Content-Type': 'application/wasm',
            'Content-Length': data.length,
            ...NO_STORE,
            Vary: 'Accept-Encoding',
          });
          return res.end(data);
        }
        if (!gzErr) {
          const raw = zlib.gunzipSync(gz);
          res.writeHead(200, {
            'Content-Type': 'application/wasm',
            'Content-Length': raw.length,
            ...NO_STORE,
            Vary: 'Accept-Encoding',
          });
          return res.end(raw);
        }
        res.writeHead(404); return res.end('Não encontrado');
      });
    });
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Não encontrado'); }
    const headers = { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes' };
    if (urlPath.startsWith('/godot-web/')) {
      Object.assign(headers, NO_STORE);
      headers['X-Asfalto-Godot-Web'] = GODOT_WEB_VERSION;
      if (urlPath.endsWith('/index.html')) {
        // cache-busting por versão: js/ícones/splash e o .pck (mainPack)
        // levam ?v=<versão>; o .wasm vai com no-store (URL fixa do Engine).
        let html = data.toString('utf8');
        html = html.replace(/(src|href)="index\.(js|png|icon\.png|apple-touch-icon\.png)"/g,
          `$1="index.$2?v=${GODOT_WEB_VERSION}"`);
        html = html.replace('"executable":"index"',
          `"executable":"index","mainPack":"index.pck?v=${GODOT_WEB_VERSION}"`);
        data = Buffer.from(html, 'utf8');
      }
    }
    // PWA: service worker e manifest sempre frescos, pra atualização chegar rápido.
    if (urlPath === '/sw.js' || urlPath === '/manifest.webmanifest') headers['Cache-Control'] = 'no-cache';
    if (urlPath === '/sw.js') headers['Service-Worker-Allowed'] = '/';
    // Range: o Safari/iPhone pede trechos do MP3 (loop/seek de <audio>).
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range && (range[1] || range[2])) {
      let start = range[1] ? parseInt(range[1], 10) : 0;
      let end = range[2] ? parseInt(range[2], 10) : data.length - 1;
      if (!range[1]) { start = Math.max(0, data.length - parseInt(range[2], 10)); end = data.length - 1; }
      end = Math.min(end, data.length - 1);
      if (start > end || start >= data.length) {
        res.writeHead(416, { 'Content-Range': `bytes */${data.length}` });
        return res.end();
      }
      headers['Content-Range'] = `bytes ${start}-${end}/${data.length}`;
      headers['Content-Length'] = end - start + 1;
      res.writeHead(206, headers);
      return res.end(data.subarray(start, end + 1));
    }
    // gzip p/ arquivos grandes da exportacao Godot Web (wasm ~35 MB -> ~8 MB)
    if (urlPath.startsWith('/godot-web/') && /\.(wasm|js|pck|html)$/.test(urlPath)
        && String(req.headers['accept-encoding'] || '').includes('gzip')) {
      const gz = zlib.gzipSync(data, { level: 6 });
      headers['Content-Encoding'] = 'gzip'; // Cache-Control no-store já aplicado acima
      headers['Content-Length'] = gz.length;
      res.writeHead(200, headers);
      return res.end(gz);
    }
    headers['Content-Length'] = data.length;
    res.writeHead(200, headers);
    res.end(data);
  });
});

// Asfalto Neon Godot: relay multiplayer do aplicativo em /godot (salas separadas da web).
const { attach: attachGodotRelay } = require('./relay-godot');
const wss = new WebSocketServer({ noServer: true });
const wssGodot = new WebSocketServer({ noServer: true, maxPayload: 4096 });
attachGodotRelay(wssGodot);
server.on('upgrade', (req, socket, head) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const target = pathname === '/godot' ? wssGodot : wss;
  target.handleUpgrade(req, socket, head, (ws) => target.emit('connection', ws, req));
});
const rooms = new Map(); // code -> { code, players: Map(id->player), racing, startedAt, finished: [] }
const clientsByCode = new Map(); // playerCode (AN-XXXXXX) -> conexão (presença/amigos/convites/DM)
// v7.0: presença, amigos por código, convite e DM privada. Tudo em memória:
// se o servidor reiniciar, presença e pedidos pendentes zeram (a lista de
// amigos fica salva no aparelho de cada jogador). Banco de dados entra junto
// com o login Google/Facebook de verdade (ver README).
let nextId = 1;

const LAP_LENGTH = 4200, RACE_LAPS = 2; // v9.0: +1 volta
const RACE_LENGTH = LAP_LENGTH * RACE_LAPS; // metros (2 voltas)
const MAPS = ['cidade', 'costa', 'neon', 'mossoro', 'barcelona', 'monaco', 'canberra']; // mapas jogáveis (cliente antigo cai pra cidade)
const MAP_NAMES = { cidade: 'Cidade Ensolarada', costa: 'Costa Ensolarada', neon: 'Noite Neon', mossoro: 'Mossoró', barcelona: 'Barcelona · Eixample', monaco: 'Mônaco · Riviera', canberra: 'Canberra · Lago' };
const cleanMap = m => MAPS.includes(m) ? m : 'cidade';

function makeCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join(''); }
  while (rooms.has(code));
  return code;
}
function send(ws, obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function broadcast(room, obj, exceptId) {
  for (const p of room.players.values()) if (p.id !== exceptId) send(p.ws, obj);
}
function lobbyState(room) {
  return {
    type: 'lobby', code: room.code, racing: room.racing, map: room.map || 'cidade',
    players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, host: p.host, car: p.car, color: p.color, ready: p.ready })),
  };
}
function raceState(room) {
  return {
    type: 'race_state',
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, progress: Math.round(p.progress), lap: Math.min(RACE_LAPS, Math.floor(Math.max(0, p.progress) / LAP_LENGTH) + 1), speed: Math.round(p.speed),
      lane: +p.lane.toFixed(2), car: p.car, color: p.color, finished: p.finished, place: p.place || null,
    })),
  };
}

wss.on('connection', (ws) => {
  const me = { id: nextId++, ws, name: 'Piloto', room: null, host: false, car: 'vetor', color: '#ff2e88', ready: false, progress: 0, speed: 0, lane: 0, finished: false, place: null, playerCode: null, level: 1, watch: new Set() };
  send(ws, { type: 'welcome', id: me.id });

  ws.on('message', (raw) => {
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    const clean = (s, n) => String(s || '').slice(0, n).trim();

    if (msg.type === 'create_room' || msg.type === 'join_room') {
      me.name = clean(msg.name, 20) || 'Piloto';
      me.car = clean(msg.car, 30) || 'vetor';
      me.color = clean(msg.color, 20) || '#ff2e88';
      let room;
      if (msg.type === 'create_room') {
        room = { code: makeCode(), players: new Map(), racing: false, startedAt: 0, finished: [], map: cleanMap(msg.map) };
        rooms.set(room.code, room);
        me.host = true;
      } else {
        room = rooms.get(clean(msg.code, 10).toUpperCase());
        if (!room) return send(ws, { type: 'error', message: 'Sala não encontrada. Confira o código.' });
        if (room.players.size >= 8) return send(ws, { type: 'error', message: 'Sala cheia (máx. 8 pilotos).' });
        me.host = false;
      }
      if (me.room) leaveRoom(me);
      me.room = room; me.ready = false;
      room.players.set(me.id, me);
      send(ws, { type: 'joined', code: room.code, id: me.id, host: me.host, raceLength: RACE_LENGTH, lapLength: LAP_LENGTH, laps: RACE_LAPS, map: room.map || 'cidade' });
      broadcast(room, lobbyState(room));
      broadcast(room, { type: 'system', text: `${me.name} entrou na sala.` }, me.id);
      return;
    }

    // ----- v7.0 social: presença / amigos por código / convite / DM -----
    const CODE_RE = /^AN-[A-Z0-9]{6}$/;
    const presenceOf = code => {
      const c = clientsByCode.get(code);
      return { code, online: !!c, name: c ? c.name : null, level: c ? c.level : null, inRoom: !!(c && c.room) };
    };
    const notifyWatchers = () => {
      if (!me.playerCode) return;
      for (const c of clientsByCode.values())
        if (c !== me && c.watch.has(me.playerCode)) send(c.ws, { type: 'presence_update', player: presenceOf(me.playerCode) });
    };
    if (msg.type === 'hello') {
      const code = clean(msg.playerCode, 12).toUpperCase();
      if (CODE_RE.test(code)) {
        me.playerCode = code;
        me.name = clean(msg.name, 20) || me.name;
        me.level = Math.max(1, Math.min(999, +msg.level || 1));
        clientsByCode.set(code, me);
      }
      me.watch = new Set((Array.isArray(msg.watch) ? msg.watch : []).map(c => clean(c, 12).toUpperCase()).filter(c => CODE_RE.test(c)));
      send(ws, { type: 'presence', players: [...me.watch].map(presenceOf) });
      notifyWatchers();
      return;
    }
    if (msg.type === 'presence_query') {
      const codes = (Array.isArray(msg.codes) ? msg.codes : []).map(c => clean(c, 12).toUpperCase()).filter(c => CODE_RE.test(c));
      for (const c of codes) me.watch.add(c);
      send(ws, { type: 'presence', players: codes.map(presenceOf) });
      return;
    }
    if (msg.type === 'friend_request' || msg.type === 'friend_accept' || msg.type === 'race_invite' || msg.type === 'dm_code') {
      const toCode = clean(msg.toCode, 12).toUpperCase();
      if (!me.playerCode) return send(ws, { type: 'error', message: 'Entre no jogo de novo pra usar amigos por código.' });
      if (toCode === me.playerCode) return send(ws, { type: 'error', message: 'Esse é o seu próprio código. 😄' });
      const target = clientsByCode.get(toCode);
      if (!target) return send(ws, { type: 'error', message: 'Jogador offline ou código não encontrado. Peça pra ele abrir o jogo e conferir o código.' });
      if (msg.type === 'friend_request') send(target.ws, { type: 'friend_request', fromCode: me.playerCode, fromName: me.name, level: me.level });
      else if (msg.type === 'friend_accept') {
        send(target.ws, { type: 'friend_accepted', fromCode: me.playerCode, fromName: me.name, level: me.level });
        send(ws, { type: 'friend_accepted', fromCode: target.playerCode, fromName: target.name, level: target.level });
      } else if (msg.type === 'race_invite') {
        const roomCode = clean(msg.roomCode, 10).toUpperCase();
        if (!rooms.has(roomCode)) return send(ws, { type: 'error', message: 'Crie uma sala antes de convidar.' });
        send(target.ws, { type: 'race_invite', fromCode: me.playerCode, fromName: me.name, roomCode });
        send(ws, { type: 'system', text: `📨 Convite enviado para ${target.name}.` });
      } else {
        const text = clean(msg.text, 300); if (!text) return;
        send(target.ws, { type: 'dm_code', fromCode: me.playerCode, fromName: me.name, text, at: Date.now() });
        send(ws, { type: 'dm_code', fromCode: me.playerCode, fromName: me.name, toCode, text, at: Date.now(), mine: true });
      }
      return;
    }

    const room = me.room;
    if (!room) return;

    if (msg.type === 'set_car') {
      me.car = clean(msg.car, 30) || me.car;
      me.color = clean(msg.color, 20) || me.color;
      broadcast(room, lobbyState(room));
    } else if (msg.type === 'set_map') {
      if (!me.host) return send(ws, { type: 'error', message: 'Só o dono da sala pode trocar o mapa.' });
      if (room.racing) return;
      room.map = cleanMap(msg.map);
      broadcast(room, lobbyState(room));
      broadcast(room, { type: 'system', text: `🗺️ Mapa da partida: ${MAP_NAMES[room.map] || MAP_NAMES.cidade}.` });
    } else if (msg.type === 'ready') {
      me.ready = !!msg.ready;
      broadcast(room, lobbyState(room));
    } else if (msg.type === 'chat_group') {
      const text = clean(msg.text, 300); if (!text) return;
      broadcast(room, { type: 'chat_group', fromId: me.id, from: me.name, text, at: Date.now() });
    } else if (msg.type === 'chat_dm') {
      const text = clean(msg.text, 300); if (!text) return;
      const target = room.players.get(msg.toId);
      if (!target) return send(ws, { type: 'error', message: 'Piloto não está mais na sala.' });
      send(target.ws, { type: 'chat_dm', fromId: me.id, from: me.name, text, at: Date.now() });
      send(ws, { type: 'chat_dm', fromId: me.id, from: me.name, toId: target.id, to: target.name, text, at: Date.now(), mine: true });
    } else if (msg.type === 'start_race') {
      if (!me.host) return send(ws, { type: 'error', message: 'Só o dono da sala pode iniciar a corrida.' });
      if (room.racing) return;
      room.racing = true; room.finished = []; room.startedAt = Date.now();
      for (const p of room.players.values()) { p.progress = 0; p.speed = 0; p.lane = 0; p.finished = false; p.place = null; }
      broadcast(room, { type: 'race_countdown', seconds: 3, raceLength: RACE_LENGTH, lapLength: LAP_LENGTH, laps: RACE_LAPS, map: room.map || 'cidade' });
      setTimeout(() => { if (rooms.has(room.code)) broadcast(room, { type: 'race_start', at: Date.now(), map: room.map || 'cidade' }); }, 3000);
    } else if (msg.type === 'state') {
      if (!room.racing || me.finished) return;
      me.progress = Math.max(me.progress, Math.min(RACE_LENGTH, +msg.progress || 0));
      me.speed = Math.max(0, Math.min(400, +msg.speed || 0));
      me.lane = Math.max(-2.4, Math.min(2.4, +msg.lane || 0)); // pista larga v4.0 (cliente antigo manda menos, compatível)
      broadcast(room, raceState(room), me.id);
    } else if (msg.type === 'finish') {
      if (!room.racing || me.finished) return;
      me.finished = true; me.progress = RACE_LENGTH;
      me.place = room.finished.length + 1;
      room.finished.push({ id: me.id, name: me.name, place: me.place, timeMs: Date.now() - room.startedAt });
      broadcast(room, { type: 'player_finished', id: me.id, name: me.name, place: me.place });
      broadcast(room, raceState(room));
      if (room.finished.length >= room.players.size) endRace(room);
    } else if (msg.type === 'leave_room') {
      leaveRoom(me);
      send(ws, { type: 'left' });
    }
  });

  ws.on('close', () => {
    leaveRoom(me);
    if (me.playerCode && clientsByCode.get(me.playerCode) === me) {
      clientsByCode.delete(me.playerCode);
      for (const c of clientsByCode.values())
        if (c.watch.has(me.playerCode)) send(c.ws, { type: 'presence_update', player: { code: me.playerCode, online: false, name: me.name, level: me.level, inRoom: false } });
    }
  });

  function leaveRoom(p) {
    const room = p.room; if (!room) return;
    room.players.delete(p.id); p.room = null;
    if (room.players.size === 0) { rooms.delete(room.code); return; }
    if (p.host) { const next = room.players.values().next().value; next.host = true; }
    broadcast(room, { type: 'system', text: `${p.name} saiu da sala.` });
    broadcast(room, lobbyState(room));
    if (room.racing && room.finished.length >= room.players.size) endRace(room);
  }
  function endRace(room) {
    room.racing = false;
    // Quem não terminou entra no resultado pela distância percorrida.
    const rest = [...room.players.values()].filter(p => !p.finished).sort((a, b) => b.progress - a.progress);
    const results = [...room.finished];
    for (const p of rest) results.push({ id: p.id, name: p.name, place: results.length + 1, timeMs: null, progress: Math.round(p.progress) });
    broadcast(room, { type: 'race_results', results });
    broadcast(room, lobbyState(room));
  }
});

server.listen(PORT, () => console.log(`Asfalto Neon Multiplayer rodando na porta ${PORT}`));
