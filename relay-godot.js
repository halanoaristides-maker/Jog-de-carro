// Asfalto Neon — relay multiplayer do cliente Godot (WebSocket + JSON).
//
// Sem banco de dados: salas vivem em memória e somem se o processo reiniciar
// (igual ao server.js web atual). Protocolo documentado no README.md desta pasta.
//
// Uso standalone:  node server.js            (ver server.js)
// Uso acoplado ao servidor web existente (Render): ver README.md, seção
// "Acoplar ao server.js existente" — basta criar um segundo WebSocketServer
// com path '/godot' e chamar attach(wss). Nenhuma sala é compartilhada com a
// versão web (protocolos diferentes: lá progresso/lane, aqui posição 3D).
'use strict';

const MAX_PLAYERS = 8;
const COUNTDOWN_MS = 3000;
const ROOM_IDLE_MS = 30 * 60 * 1000; // sala sem atividade é descartada
const STATE_MAX_PER_SEC = 30;        // cliente manda ~20 Hz; acima disso é abuso/bug
const CHAT_MAX_PER_5S = 5;
const MAPS = ['cidade', 'costa', 'neon', 'mossoro', 'barcelona', 'monaco', 'canberra'];
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem 0/O/1/I/L (confunde ao ditar)

const clean = (s, n) => String(s == null ? '' : s).slice(0, n).trim();
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(+v) ? +v : 0));
const cleanMap = (m) => (MAPS.includes(m) ? m : 'cidade');
const cleanColor = (c) => (/^#[0-9a-fA-F]{6}$/.test(clean(c, 7)) ? clean(c, 7) : '#ff2e88');
const cleanCar = (c) => (/^[a-z0-9_-]{1,30}$/i.test(clean(c, 30)) ? clean(c, 30) : 'vetor');

function attach(wss) {
  const rooms = new Map(); // code -> room
  let nextId = 1;

  function makeCode() {
    let code;
    do {
      code = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
    } while (rooms.has(code));
    return code;
  }
  function send(ws, obj) {
    if (ws.readyState === 1) {
      try { ws.send(JSON.stringify(obj)); } catch { /* conexão morrendo; o close limpa */ }
    }
  }
  function broadcast(room, obj, exceptId) {
    for (const p of room.players.values()) if (p.id !== exceptId) send(p.ws, obj);
  }
  function fail(ws, code, message) { send(ws, { type: 'error', code, message }); }
  function publicPlayer(p) {
    return { id: p.id, name: p.name, host: p.host, car: p.car, color: p.color, ready: p.ready, finished: p.finished, place: p.place };
  }
  function lobbyState(room) {
    return {
      type: 'lobby', code: room.code, map: room.map, racing: room.racing,
      players: [...room.players.values()].map(publicPlayer),
    };
  }
  function touch(room) { room.lastActivity = Date.now(); }

  function endRace(room) {
    room.racing = false;
    room.startAt = 0;
    const results = [...room.finished];
    const rest = [...room.players.values()]
      .filter((p) => !p.finished)
      .sort((a, b) => b.progress - a.progress);
    for (const p of rest) results.push({ id: p.id, name: p.name, place: results.length + 1, timeMs: null });
    broadcast(room, { type: 'race_results', results });
    broadcast(room, lobbyState(room));
  }

  function leaveRoom(p) {
    const room = p.room;
    if (!room) return;
    room.players.delete(p.id);
    p.room = null;
    const wasHost = p.host;
    p.host = false;
    if (room.players.size === 0) { rooms.delete(room.code); return; }
    if (wasHost) room.players.values().next().value.host = true; // migra o host
    broadcast(room, { type: 'player_left', id: p.id, name: p.name });
    broadcast(room, { type: 'system', text: `${p.name} saiu da sala.` });
    broadcast(room, lobbyState(room));
    if (room.racing && room.finished.length >= room.players.size) endRace(room);
  }

  // Varredura: sala vazia já é apagada na saída; aqui caem salas esquecidas
  // (ex.: todo mundo caiu sem fechar o socket direito) e corridas travadas.
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const room of [...rooms.values()]) {
      if (room.players.size === 0 || now - room.lastActivity > ROOM_IDLE_MS) {
        for (const p of room.players.values()) { p.room = null; try { p.ws.close(4000, 'sala expirada'); } catch {} }
        rooms.delete(room.code);
      }
    }
  }, 60 * 1000);
  if (sweep.unref) sweep.unref();

  wss.on('connection', (ws) => {
    const me = {
      id: nextId++, ws, name: 'Piloto', room: null, host: false,
      car: 'vetor', color: '#ff2e88', ready: false,
      finished: false, place: null, progress: 0,
      stateTimes: [], chatTimes: [], alive: true,
    };
    send(ws, { type: 'welcome', id: me.id, serverNow: Date.now() });

    ws.on('pong', () => { me.alive = true; });
    const heartbeat = setInterval(() => {
      if (!me.alive) { try { ws.terminate(); } catch {} return; }
      me.alive = false;
      try { ws.ping(); } catch {}
    }, 30 * 1000);
    if (heartbeat.unref) heartbeat.unref();

    ws.on('message', (raw) => {
      if (raw.length > 4096) return fail(ws, 'too_big', 'Mensagem grande demais.');
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'ping') {
        return send(ws, { type: 'pong', clientAt: +msg.clientAt || 0, serverNow: Date.now() });
      }

      if (msg.type === 'create_room' || msg.type === 'join_room') {
        me.name = clean(msg.name, 20) || 'Piloto';
        me.car = cleanCar(msg.car);
        me.color = cleanColor(msg.color);
        let room;
        if (msg.type === 'create_room') {
          room = {
            code: makeCode(), players: new Map(), map: cleanMap(msg.map),
            racing: false, startAt: 0, finished: [], lastActivity: Date.now(),
          };
          rooms.set(room.code, room);
          me.host = true;
        } else {
          room = rooms.get(clean(msg.code, 10).toUpperCase());
          if (!room) return fail(ws, 'room_not_found', 'Sala não encontrada. Confira o código.');
          if (room.players.size >= MAX_PLAYERS) return fail(ws, 'room_full', 'Sala cheia (máx. 8 pilotos).');
          if (room.racing) return fail(ws, 'race_in_progress', 'A corrida dessa sala já começou. Espere terminar.');
          me.host = false;
        }
        if (me.room) leaveRoom(me);
        me.room = room;
        me.ready = false;
        me.finished = false;
        me.place = null;
        room.players.set(me.id, me);
        touch(room);
        send(ws, {
          type: 'joined', code: room.code, id: me.id, host: me.host,
          map: room.map, created: msg.type === 'create_room',
        });
        broadcast(room, { type: 'player_joined', player: publicPlayer(me) }, me.id);
        broadcast(room, lobbyState(room));
        broadcast(room, { type: 'system', text: `${me.name} entrou na sala.` }, me.id);
        return;
      }

      const room = me.room;
      if (!room) return fail(ws, 'not_in_room', 'Você não está numa sala.');
      touch(room);

      switch (msg.type) {
        case 'set_car':
          me.car = cleanCar(msg.car);
          me.color = cleanColor(msg.color);
          broadcast(room, lobbyState(room));
          break;
        case 'set_map':
          if (!me.host) return fail(ws, 'not_host', 'Só o dono da sala pode trocar o mapa.');
          if (room.racing) return;
          room.map = cleanMap(msg.map);
          broadcast(room, lobbyState(room));
          break;
        case 'ready':
          me.ready = !!msg.ready;
          broadcast(room, lobbyState(room));
          break;
        case 'chat_group': {
          const now = Date.now();
          me.chatTimes = me.chatTimes.filter((t) => now - t < 5000);
          if (me.chatTimes.length >= CHAT_MAX_PER_5S) return fail(ws, 'rate_limit', 'Calma no chat 😄');
          const text = clean(msg.text, 300);
          if (!text) return;
          me.chatTimes.push(now);
          // Inclui o remetente: o eco confirma a entrega e simplifica a UI.
          broadcast(room, { type: 'chat_group', fromId: me.id, from: me.name, text, at: now });
          break;
        }
        case 'start_race': {
          if (!me.host) return fail(ws, 'not_host', 'Só o dono da sala pode iniciar a corrida.');
          if (room.racing) return;
          room.racing = true;
          room.finished = [];
          room.startAt = Date.now() + COUNTDOWN_MS;
          for (const p of room.players.values()) { p.finished = false; p.place = null; p.progress = 0; }
          // startAt é timestamp do SERVIDOR: cada cliente converte com o
          // offset estimado no ping e larga no mesmo instante, mesmo se o
          // pacote atrasar.
          broadcast(room, {
            type: 'race_countdown', seconds: COUNTDOWN_MS / 1000,
            startAt: room.startAt, serverNow: Date.now(), map: room.map,
          });
          setTimeout(() => {
            if (rooms.get(room.code) === room && room.racing) {
              broadcast(room, { type: 'race_start', startAt: room.startAt, serverNow: Date.now(), map: room.map });
            }
          }, COUNTDOWN_MS);
          broadcast(room, lobbyState(room));
          break;
        }
        case 'state': {
          if (!room.racing) return; // estado só durante contagem/corrida
          const now = Date.now();
          me.stateTimes = me.stateTimes.filter((t) => now - t < 1000);
          if (me.stateTimes.length >= STATE_MAX_PER_SEC) return; // descarta excesso em silêncio
          me.stateTimes.push(now);
          const pos = Array.isArray(msg.pos) ? msg.pos : [];
          const quat = Array.isArray(msg.quat) ? msg.quat : [];
          const vel = Array.isArray(msg.vel) ? msg.vel : [];
          me.progress = clamp(msg.progress, 0, 1e7);
          broadcast(room, {
            type: 'remote_state', id: me.id, t: now,
            pos: [clamp(pos[0], -10000, 10000), clamp(pos[1], -1000, 1000), clamp(pos[2], -10000, 10000)],
            quat: [clamp(quat[0], -1, 1), clamp(quat[1], -1, 1), clamp(quat[2], -1, 1), clamp(quat[3], -1, 1)],
            vel: [clamp(vel[0], -150, 150), clamp(vel[1], -150, 150), clamp(vel[2], -150, 150)],
            speed: clamp(msg.speed, -60, 400), // km/h
            boost: clamp(msg.boost, 0, 1),
            boosting: !!msg.boosting,
            progress: me.progress,
          }, me.id);
          break;
        }
        case 'finish': {
          if (!room.racing || me.finished) return;
          me.finished = true;
          me.place = room.finished.length + 1;
          room.finished.push({ id: me.id, name: me.name, place: me.place, timeMs: Date.now() - room.startAt });
          broadcast(room, { type: 'player_finished', id: me.id, name: me.name, place: me.place });
          broadcast(room, lobbyState(room));
          if (room.finished.length >= room.players.size) endRace(room);
          break;
        }
        case 'leave_room':
          leaveRoom(me);
          send(ws, { type: 'left' });
          break;
        default:
          break; // tipo desconhecido: ignora (compatibilidade futura)
      }
    });

    ws.on('close', () => { clearInterval(heartbeat); leaveRoom(me); });
    ws.on('error', () => { /* o close em seguida faz a limpeza */ });
  });

  return {
    stats: () => ({
      rooms: rooms.size,
      players: [...rooms.values()].reduce((n, r) => n + r.players.size, 0),
    }),
  };
}

module.exports = { attach, MAX_PLAYERS, MAPS };
