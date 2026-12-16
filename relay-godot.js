// Asfalto Neon — relay multiplayer do cliente Godot (WebSocket + JSON).
//
// Sem banco de dados: salas vivem em memória e somem se o processo reiniciar
// (igual ao server.js web atual). Protocolo documentado no README.md desta pasta.
//
// v1.0: fila ranqueada sem código de sala (ranked_queue_join/leave) —
// extensão RETROCOMPATÍVEL: mensagens antigas e salas casuais por código
// funcionam exatamente como antes; cliente antigo ignora os campos novos
// (ranked/botsToFill/rankTier) e nunca manda as mensagens novas.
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
const cleanParty = (c) => (/^[A-Za-z0-9-]{1,24}$/.test(clean(c, 24)) ? clean(c, 24) : '');
// Ranqueada (v1.0): espera curta e largada automática. Tempos ajustáveis por
// attach(wss, opts) ou env no server.js standalone (teste usa valores curtos).
const RANKED_DEFAULTS = {
  rankedWaitMs: 12000,      // espera máxima na fila (sozinho => bots completam)
  rankedEarlyMs: 4000,      // com 2+ humanos, forma a partida após isto
  rankedCountdownMs: 8000,  // contagem maior: tempo de carregar o mapa
  partyGraceMs: 20000,      // grupo incompleto: segura a fila até isto
};

function attach(wss, opts) {
  const cfg = { ...RANKED_DEFAULTS };
  for (const [k, v] of Object.entries(opts || {})) if (Number.isFinite(v)) cfg[k] = v;
  const rooms = new Map(); // code -> room
  const rankedQueue = [];  // [{p, joinedAt}] em ordem de chegada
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
    // rankTier/rankPoints são aditivos (v1.0): cliente antigo ignora.
    return { id: p.id, name: p.name, host: p.host, car: p.car, color: p.color, ready: p.ready, finished: p.finished, place: p.place, rankTier: p.rankTier || 0, rankPoints: p.rankPoints || 0 };
  }
  function lobbyState(room) {
    return {
      type: 'lobby', code: room.code, map: room.map, racing: room.racing,
      ranked: !!room.ranked, botsToFill: room.botsToFill || 0,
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

  // Largada (casual pelo host ou automática da ranqueada): fixa startAt no
  // relógio do servidor e avisa todo mundo; cada cliente converte com o
  // offset do ping e larga no mesmo instante.
  function startRace(room, countdownMs) {
    if (room.racing) return false;
    room.racing = true;
    room.finished = [];
    room.startAt = Date.now() + countdownMs;
    for (const p of room.players.values()) { p.finished = false; p.place = null; p.progress = 0; }
    broadcast(room, {
      type: 'race_countdown', seconds: countdownMs / 1000,
      startAt: room.startAt, serverNow: Date.now(), map: room.map,
      ranked: !!room.ranked, botsToFill: room.botsToFill || 0,
      humans: room.players.size,
    });
    setTimeout(() => {
      if (rooms.get(room.code) === room && room.racing) {
        broadcast(room, { type: 'race_start', startAt: room.startAt, serverNow: Date.now(), map: room.map });
      }
    }, countdownMs);
    broadcast(room, lobbyState(room));
    return true;
  }

  // ---------------------------------------------------------- fila ranqueada
  function queueRemove(p) {
    const i = rankedQueue.findIndex((e) => e.p === p);
    if (i >= 0) rankedQueue.splice(i, 1);
    p.inRankedQueue = false;
  }
  function partyPresent(partyId) {
    return rankedQueue.filter((e) => e.p.partyId === partyId).length;
  }
  function partyComplete(entry) {
    if (!entry.p.partyId) return true;
    return partyPresent(entry.p.partyId) >= entry.p.partySize;
  }
  function queueStatus(entry) {
    const now = Date.now();
    return {
      type: 'ranked_queue_status', state: 'waiting',
      queueSize: rankedQueue.length,
      tier: entry.p.rankTier,
      waitLeftMs: Math.max(0, cfg.rankedWaitMs - (now - entry.joinedAt)),
      partyPresent: entry.p.partyId ? partyPresent(entry.p.partyId) : 1,
      partySize: entry.p.partyId ? entry.p.partySize : 1,
      serverNow: now,
    };
  }
  function broadcastQueueStatus() {
    for (const e of rankedQueue) send(e.p.ws, queueStatus(e));
  }
  // Forma a partida a partir da fila: grupos (partyId) entram inteiros ou
  // não entram; preferência por nível próximo (±1) do primeiro da fila;
  // na espera máxima entra quem estiver (fila pequena não pode travar).
  function formRankedMatch(forceAnyone) {
    if (rankedQueue.length === 0) return false;
    const anchor = rankedQueue[0];
    const groups = new Map(); // partyId|id -> [entries]
    for (const e of rankedQueue) {
      const key = e.p.partyId || ('solo-' + e.p.id);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    }
    const ordered = [...groups.values()].sort((a, b) => {
      const nearA = Math.abs(a[0].p.rankTier - anchor.p.rankTier) <= 1 ? 0 : 1;
      const nearB = Math.abs(b[0].p.rankTier - anchor.p.rankTier) <= 1 ? 0 : 1;
      return nearA - nearB || a[0].joinedAt - b[0].joinedAt;
    });
    const picked = [];
    for (const g of ordered) {
      const isAnchorGroup = g.includes(anchor);
      if (!forceAnyone && !isAnchorGroup
          && Math.abs(g[0].p.rankTier - anchor.p.rankTier) > 1) continue;
      if (!partyComplete(g[0]) && !isAnchorGroup) continue; // grupo incompleto espera junto
      if (picked.length + g.length > MAX_PLAYERS && !isAnchorGroup) continue;
      picked.push(...g.slice(0, MAX_PLAYERS - picked.length));
      if (picked.length >= MAX_PLAYERS) break;
    }
    if (picked.length === 0 || !picked.includes(anchor)) return false;
    for (const e of picked) queueRemove(e.p);
    const room = {
      code: makeCode(), players: new Map(), map: anchor.p.map || 'cidade',
      racing: false, startAt: 0, finished: [], lastActivity: Date.now(),
      ranked: true, botsToFill: MAX_PLAYERS - picked.length,
    };
    rooms.set(room.code, room);
    picked.forEach((e, i) => {
      const p = e.p;
      if (p.room) leaveRoom(p);
      p.room = room;
      p.host = i === 0; // compat: primeiro da fila é o "host" (largada é automática)
      p.ready = true; p.finished = false; p.place = null;
      room.players.set(p.id, p);
    });
    touch(room);
    for (const e of picked) {
      send(e.p.ws, {
        type: 'ranked_match_found', code: room.code, map: room.map,
        humans: picked.length, botsToFill: room.botsToFill,
        countdownMs: cfg.rankedCountdownMs, serverNow: Date.now(),
      });
      send(e.p.ws, {
        type: 'joined', code: room.code, id: e.p.id, host: e.p.host,
        map: room.map, created: false, ranked: true,
      });
    }
    broadcast(room, { type: 'system', text: `Partida ranqueada encontrada: ${picked.length} piloto(s)${room.botsToFill ? ` + ${room.botsToFill} bot(s) do seu nível` : ''}.` });
    broadcast(room, lobbyState(room));
    startRace(room, cfg.rankedCountdownMs);
    broadcastQueueStatus();
    return true;
  }
  function checkRankedQueue() {
    if (rankedQueue.length === 0) return;
    const anchor = rankedQueue[0];
    const waited = Date.now() - anchor.joinedAt;
    const anchorReady = partyComplete(anchor) || waited >= cfg.partyGraceMs;
    if (!anchorReady) return;
    if (rankedQueue.length >= MAX_PLAYERS) return void formRankedMatch(true);
    if (rankedQueue.length >= 2 && waited >= cfg.rankedEarlyMs) return void formRankedMatch(false);
    if (waited >= cfg.rankedWaitMs) return void formRankedMatch(true);
  }
  const queueTimer = setInterval(() => { checkRankedQueue(); broadcastQueueStatus(); }, 1000);
  if (queueTimer.unref) queueTimer.unref();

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
      rankTier: 0, rankPoints: 0, partyId: '', partySize: 1, map: 'cidade',
      inRankedQueue: false,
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

      if (msg.type === 'ranked_queue_join') {
        me.name = clean(msg.name, 20) || 'Piloto';
        me.car = cleanCar(msg.car);
        me.color = cleanColor(msg.color);
        me.map = cleanMap(msg.map);
        me.rankTier = Math.round(clamp(msg.rankTier, 0, 4));
        me.rankPoints = Math.round(clamp(msg.rankPoints, 0, 100000));
        me.partyId = cleanParty(msg.partyId);
        me.partySize = me.partyId ? Math.round(clamp(msg.partySize, 1, MAX_PLAYERS)) : 1;
        if (me.room) leaveRoom(me);
        if (!me.inRankedQueue) {
          me.inRankedQueue = true;
          rankedQueue.push({ p: me, joinedAt: Date.now() });
        }
        broadcastQueueStatus(); // inclui quem acabou de entrar
        checkRankedQueue();
        return;
      }
      if (msg.type === 'ranked_queue_leave') {
        queueRemove(me);
        send(ws, { type: 'ranked_queue_left' });
        broadcastQueueStatus();
        return;
      }

      if (msg.type === 'create_room' || msg.type === 'join_room') {
        queueRemove(me);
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
          startRace(room, COUNTDOWN_MS);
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

    ws.on('close', () => { clearInterval(heartbeat); queueRemove(me); leaveRoom(me); broadcastQueueStatus(); });
    ws.on('error', () => { /* o close em seguida faz a limpeza */ });
  });

  return {
    stats: () => ({
      rooms: rooms.size, rankedQueue: rankedQueue.length,
      players: [...rooms.values()].reduce((n, r) => n + r.players.size, 0),
    }),
  };
}

module.exports = { attach, MAX_PLAYERS, MAPS };
