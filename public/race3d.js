// Asfalto Neon 13.1 — renderizador 3D + showroom/pódio do menu (WebGL/Three.js).
// v13.1 CORREÇÃO URGENTE (partida não começava): pré-aquecimento fatiado no
// menu (texturas PBR + mundo + shaders antes do clique), nada pesado síncrono
// no caminho da largada; se algo falhar/não estiver pronto, a corrida começa
// no visual simples (fallback 2D) e o 3D entra depois, sem travar nem morrer.
// v13.0 FASE 1 "gráficos de verdade": texturas PBR procedurais em alta
// resolução (cor + normal + rugosidade gerados por código, cacheados),
// carros com carroceria curva e muito mais detalhe, trânsito variado
// (hatch/sedã/SUV/picape/ônibus/caminhão), pós-processamento de cinema com
// shader próprio (bloom seletivo, vinheta, grão, aberração cromática,
// FXAA/MSAA, profundidade de campo leve no showroom), cenário mais denso
// (fios, pontos de ônibus, copas em camadas) e mar com normal animado e
// brilho do sol. Mantém a grade natural da v12, reflexos dinâmicos via
// CubeCamera, pintura clearcoat, pupila adaptativa, clima dinâmico e a
// gameplay arcade (que vive no game.js). Sem nenhum asset de terceiros.
// Arte e modelos 100% originais e procedurais (texturas e geometria geradas
// por código). Se o Three.js (CDN) ou o WebGL falharem, `supported` fica
// false e o game.js mantém o renderizador canvas 2D — menu, multiplayer,
// garagem e loja não dependem deste arquivo.
(function () {
  'use strict';
  const LANE_M = 3.9;                 // metros por unidade de "lane" do jogo
  const ROAD_HALF = 2.55 * LANE_M;    // meia-largura do asfalto (~20 m, 5 faixas)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  // v9.0: pista que sobe e desce de verdade (ladeiras visíveis à frente),
  // periódica na volta (4200 m) pra 2ª volta casar com o cenário construído.
  const elevAt = s => Math.sin(s * 6.2831853 * 2 / 4200) * 4.4
    + Math.sin(s * 6.2831853 * 5 / 4200 + 1.7) * 1.7
    + Math.sin(s * 6.2831853 * 11 / 4200 + 0.6) * 0.5;
  const CAMERA_BACK = 7.9; // v12.0: câmera estável estilo foto/vídeo real (um pouco mais recuada que a v11)

  let renderer = null, scene = null, camera = null, canvasEl = null;
  let supported = false, builtMap = null, quality = 1, frameEma = 16, qualTimer = 0;
  // v7.0: resolução (144p…Full HD+) e preset gráfico escolhidos nas configurações
  let displayResH = 1080, presetName = 'alto';
  const PRESETS = {
    // cube: resolução do reflexo dinâmico (CubeCamera); cubeRace: também na
    // corrida (só Ultra, como o PS5 Pro); clearcoat: verniz da pintura;
    // weather: clima dinâmico/chuva/nuvens em camadas.
    // v13.0: tex = resolução das texturas PBR geradas; post = força do
    // pós-processamento de cinema (0 desliga no Básico); msaa = amostras
    // do alvo de renderização (WebGL2) nos presets altos.
    basico: { shadow: 0,    particle: 0.30, detail: 0.45, fogFar: 0.55, env: 0.45, clouds: 8,  cube: 0,   cubeRace: false, clearcoat: 0,    weather: 0,    tex: 512,  post: 0,    msaa: 0 },
    medio:  { shadow: 1024, particle: 0.60, detail: 0.70, fogFar: 0.78, env: 0.80, clouds: 18, cube: 64,  cubeRace: false, clearcoat: 0.65, weather: 0.55, tex: 1024, post: 0.45, msaa: 0 },
    alto:   { shadow: 2048, particle: 1.00, detail: 1.00, fogFar: 1.00, env: 1.15, clouds: 30, cube: 128, cubeRace: false, clearcoat: 0.9,  weather: 0.85, tex: 1024, post: 0.75, msaa: 2 },
    ultra:  { shadow: 4096, particle: 1.45, detail: 1.30, fogFar: 1.18, env: 1.45, clouds: 44, cube: 128, cubeRace: true,  clearcoat: 1,    weather: 1,    tex: 2048, post: 1,    msaa: 4 },
  };
  const preset = () => PRESETS[presetName] || PRESETS.alto;
  // v12.0 grade natural de câmera: cores fiéis, contraste suave, brancos
  // neutros — nada da saturação quente/arcade da v11.
  const GRADE = { name: 'natural-photo', saturation: 1.0, warmth: 0, contrast: 'soft', exposureBase: 1.0 };
  let sunLight = null, hemiLight = null, neonFill1 = null, neonFill2 = null, skyMat = null, sunSprite = null, cloudGroup = null;
  let mountainGroup = null, stars = null, lampGlows = [], streaks = [], chevrons = [];
  let cloudLayer2 = null, rainPts = null, roadMatRef = null, seaMatRef = null;
  // v10.0: reflexo dinâmico (CubeCamera) + clima/exposição adaptativa
  let cubeCam = null, cubeRT = null, cubeRes = 0, cubeTimer = 0, cubeUpdates = 0, cubeInRace = false;
  let weather = null, exposureCur = 1.0, exposureTarget = 1.0, tunnelExitAt = -99, raceClock = 0;
  // v13.0 pós-processamento de cinema (shader próprio)
  let postRT = null, postScene = null, postCam = null, postMat = null, postActive = false, postFrames = 0;
  // v13.1 robustez: nenhuma falha de efeito pode impedir a largada
  let postBroken = false, pbrBroken = false, cubeBroken = false, worldBrokenKey = '';
  let lastError = '', degraded = [];
  let prewarmQueue = [], prewarmState = { map: null, total: 0, done: 0, ready: false, queued: false };
  let prewarmStateRef = null, buildingScheduled = false, lastRaceState = null;
  function noteDegraded(what, err) {
    lastError = what + (err && err.message ? ': ' + err.message : '');
    if (!degraded.includes(what)) degraded.push(what);
    try { console.warn('[AsfaltoNeon] degradado:', lastError); } catch (e) {}
  }
  const isCoarsePtr = () => { try { return matchMedia('(pointer:coarse)').matches; } catch (e) { return false; } };
  // teto de textura no celular: 2048 x13 conjuntos estourava a memória do iPhone
  const texSize = () => Math.min(preset().tex || 1024, isCoarsePtr() ? 1024 : 2048);
  let viaducts = [], trafficLights = [], finishGantry = null, startGantry = null;
  let playerCar = null, playerKey = '';
  const rivalCars = new Map();        // id -> {group, key, label, labelName, wheels[]}
  let trafficPool = [], obstaclePool = {}, pickupPool = [];
  let envMap = null, glowTex = null, streakTex = null;
  let sparkPts = null, smokePts = null;
  const camPos = { x: 0, y: 4, z: 12, init: false };
  let lastRenderAt = 0;

  // ---------- texturas procedurais ----------
  function makeTex(w, h, draw, opts) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = maxAniso(); // v13: anisotropia máxima do aparelho (textura nítida em ângulo rasante)
    if (opts && opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    return t;
  }
  function noiseOver(g, w, h, n, alpha, light) {
    for (let i = 0; i < n; i++) {
      const v = Math.random();
      g.fillStyle = light && v > 0.5 ? `rgba(255,255,255,${alpha * Math.random()})` : `rgba(0,0,0,${alpha * Math.random()})`;
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.4, 1 + Math.random() * 2.4);
    }
  }
  function maxAniso() {
    try {
      if (renderer && renderer.capabilities && renderer.capabilities.getMaxAnisotropy)
        return Math.min(16, renderer.capabilities.getMaxAnisotropy());
    } catch (e) { /* sem WebGL ainda */ }
    return 8;
  }
  // ---------- v13.0 texturas PBR procedurais em alta resolução ----------
  // Cada material ganha cor + normal + rugosidade gerados por código em
  // canvas (1024 no Médio/Alto, 2048 no Ultra, 512 no Básico leve), uma vez
  // só e cacheados entre corridas/trocas de mapa. O normal nasce de um mapa
  // de altura derivado do desenho (agregado, trincas, juntas, janelas
  // recuadas) via Sobel; a rugosidade varia com o material (óleo/vidro lisos,
  // concreto/terra ásperos). Nenhum asset de terceiros.
  const pbrCache = new Map();
  function seededRng(seed) {
    let a = (seed * 2654435761) >>> 0 || 1;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function heightToNormal(srcCanvas, strength) {
    const maxSide = 512; // v13.1 normal em até 512: 4x mais rápido de gerar, detalhe de sobra
    const scale = Math.min(1, maxSide / Math.max(srcCanvas.width, srcCanvas.height));
    const w = Math.max(2, Math.round(srcCanvas.width * scale)), h = Math.max(2, Math.round(srcCanvas.height * scale));
    const hc = document.createElement('canvas'); hc.width = w; hc.height = h;
    const hg = hc.getContext('2d'); hg.drawImage(srcCanvas, 0, 0, w, h);
    const src = hg.getImageData(0, 0, w, h).data;
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const og = out.getContext('2d'); const img = og.createImageData(w, h); const dst = img.data;
    const lumArr = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++)
      lumArr[i] = (src[i * 4] * 0.299 + src[i * 4 + 1] * 0.587 + src[i * 4 + 2] * 0.114) / 255;
    for (let y = 0; y < h; y++) {
      const yUp = ((y + 1) % h) * w, yDn = ((y + h - 1) % h) * w, yRow = y * w;
      for (let x = 0; x < w; x++) {
      const dx = (lumArr[yRow + ((x + 1) % w)] - lumArr[yRow + ((x + w - 1) % w)]) * strength;
      const dy = (lumArr[yUp + x] - lumArr[yDn + x]) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * w + x) * 4;
      dst[i] = (-dx * inv * 0.5 + 0.5) * 255;
      dst[i + 1] = (dy * inv * 0.5 + 0.5) * 255;
      dst[i + 2] = inv * 255;
      dst[i + 3] = 255;
      }
    }
    og.putImageData(img, 0, 0);
    return out;
  }
  function roughnessCanvas(srcCanvas, base, spread, glassSmooth) {
    const maxSide = 256; // v13.1
    const scale = Math.min(1, maxSide / Math.max(srcCanvas.width, srcCanvas.height));
    const w = Math.max(2, Math.round(srcCanvas.width * scale)), h = Math.max(2, Math.round(srcCanvas.height * scale));
    const sc = document.createElement('canvas'); sc.width = w; sc.height = h;
    const sg = sc.getContext('2d'); sg.drawImage(srcCanvas, 0, 0, w, h);
    const src = sg.getImageData(0, 0, w, h).data;
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const og = out.getContext('2d'); const img = og.createImageData(w, h); const dst = img.data;
    for (let i = 0; i < w * h; i++) {
      const r = src[i * 4], g = src[i * 4 + 1], b = src[i * 4 + 2];
      const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      let rough = base + (0.5 - lum) * spread;               // mancha escura/óleo = mais liso
      if (glassSmooth && b > r + 18 && lum > 0.32) rough *= 0.35; // vidro da fachada reflete
      const v = clamp(rough, 0.05, 1) * 255;
      dst[i * 4] = dst[i * 4 + 1] = dst[i * 4 + 2] = v; dst[i * 4 + 3] = 255;
    }
    og.putImageData(img, 0, 0);
    // granulação fina por cima pra não ficar chapado
    og.globalAlpha = 0.16;
    for (let i = 0; i < w * h / 90; i++) {
      const v = 90 + Math.floor(Math.random() * 140);
      og.fillStyle = `rgb(${v},${v},${v})`;
      og.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6);
    }
    og.globalAlpha = 1;
    return out;
  }
  function canvasTexture(canvas, srgb, repeat) {
    const t = new THREE.CanvasTexture(canvas);
    t.encoding = srgb ? THREE.sRGBEncoding : THREE.LinearEncoding;
    t.anisotropy = maxAniso();
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.userData.cached = true; // cache PBR não é descartado na troca de mapa
    return t;
  }
  // kind: asphalt|sidewalk|ground|facade|roof|rock — devolve o conjunto PBR
  function pbrFallbackSet(kind, map) { // textura simples e barata: nunca trava a largada
    const key = 'fallback|' + kind + '|' + map;
    if (pbrCache.has(key)) return pbrCache.get(key);
    const cols = { asphalt: '#35383b', sidewalk: '#a3a09a', ground: '#6a6a60', facade: '#b8b0a2', roof: '#5d5a55', rock: '#6d7d84' };
    const mk = (fill, srgb) => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'); g.fillStyle = fill; g.fillRect(0, 0, 128, 128);
      noiseOver(g, 128, 128, 500, 0.10, true);
      return canvasTexture(c, srgb, kind !== 'facade');
    };
    const set = { map: mk(cols[kind] || '#888888', true), normalMap: mk('#8080ff', false),
      roughnessMap: mk('#e6e6e6', false), size: 128, kind, fallback: true };
    pbrCache.set(key, set);
    return set;
  }
  function pbrSet(kind, map, variant) {
    if (pbrBroken) return pbrFallbackSet(kind, map);
    try { return pbrSetReal(kind, map, variant); }
    catch (e) { pbrBroken = true; noteDegraded('texturas PBR', e); return pbrFallbackSet(kind, map); }
  }
  function pbrSetReal(kind, map, variant) {
    const size = texSize();
    const key = kind + '|' + map + '|' + (variant || 0) + '|' + size;
    if (pbrCache.has(key)) return pbrCache.get(key);
    let colorTex;
    if (kind === 'asphalt') colorTex = asphaltTex(map, size, variant || 0);
    else if (kind === 'sidewalk') colorTex = sidewalkTex(map, size);
    else if (kind === 'ground') colorTex = groundTex(map, size);
    else if (kind === 'facade') colorTex = buildingTex(map, variant || 0, size);
    else if (kind === 'roof') colorTex = roofTex(map, Math.min(size, 1024));
    else colorTex = rockTex(map, Math.min(size, 1024));
    const src = colorTex.image;
    const conf = {
      asphalt: { strength: 2.6, rough: 0.88, spread: 0.34 },
      sidewalk: { strength: 2.0, rough: 0.94, spread: 0.18 },
      ground: { strength: 3.0, rough: 0.98, spread: 0.10 },
      facade: { strength: 1.7, rough: 0.90, spread: 0.22, glass: true },
      roof: { strength: 2.4, rough: 0.95, spread: 0.16 },
      rock: { strength: 3.6, rough: 0.96, spread: 0.14 },
    }[kind] || { strength: 2, rough: 0.9, spread: 0.2 };
    const repeat = kind !== 'facade';
    const set = {
      map: colorTex,
      normalMap: canvasTexture(heightToNormal(src, conf.strength), false, repeat),
      roughnessMap: canvasTexture(roughnessCanvas(src, conf.rough, conf.spread, conf.glass), false, repeat),
      size, kind,
    };
    set.map.userData.cached = true;
    if (repeat) set.map.wrapS = set.map.wrapT = THREE.RepeatWrapping;
    pbrCache.set(key, set);
    while (pbrCache.size > 30) { // v13.1 teto de memória apertado: sai o conjunto mais antigo
      const oldKey = pbrCache.keys().next().value;
      if (oldKey === key) break;
      const old = pbrCache.get(oldKey); pbrCache.delete(oldKey);
      for (const t of [old.map, old.normalMap, old.roughnessMap]) if (t && t.dispose) t.dispose();
    }
    return set;
  }
  function roofTex(map, size) {
    return makeTex(size, size, (g, w, h) => {
      const S = w / 256;
      g.fillStyle = map === 'neon' ? '#24262e' : '#5d5a55'; g.fillRect(0, 0, w, h);
      noiseOver(g, w, h, Math.round(4200 * S), 0.13, true);
      g.strokeStyle = 'rgba(0,0,0,.42)'; g.lineWidth = 2.4 * S; // mantas/juntas do telhado
      const step = w / 6;
      for (let i = 0; i <= 6; i++) {
        g.beginPath(); g.moveTo(i * step, 0); g.lineTo(i * step, h); g.stroke();
        g.beginPath(); g.moveTo(0, i * step); g.lineTo(w, i * step); g.stroke();
      }
      for (let i = 0; i < 9; i++) { // poças secas/sujeira
        const ox = Math.random() * w, oy = Math.random() * h, orad = (16 + Math.random() * 44) * S;
        const og = g.createRadialGradient(ox, oy, 2, ox, oy, orad);
        og.addColorStop(0, 'rgba(30,30,28,.30)'); og.addColorStop(1, 'rgba(30,30,28,0)');
        g.fillStyle = og; g.beginPath(); g.arc(ox, oy, orad, 0, 7); g.fill();
      }
    }, { repeat: true });
  }
  function rockTex(map, size) {
    return makeTex(size, size, (g, w, h) => {
      const S = w / 256;
      g.fillStyle = map === 'mossoro' ? '#8a7a5e' : map === 'neon' ? '#2c3038' : '#6d7d84'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 130; i++) { // facetas de rocha
        const x = Math.random() * w, y = Math.random() * h, r = (14 + Math.random() * 52) * S;
        const v = Math.random();
        g.fillStyle = v > 0.5 ? `rgba(255,255,255,${0.05 + Math.random() * 0.13})` : `rgba(0,0,0,${0.08 + Math.random() * 0.20})`;
        g.beginPath();
        g.moveTo(x, y - r); g.lineTo(x + r * (0.5 + Math.random() * 0.6), y + r * 0.4);
        g.lineTo(x - r * (0.4 + Math.random() * 0.6), y + r * 0.7); g.closePath(); g.fill();
      }
      noiseOver(g, w, h, Math.round(5200 * S), 0.14, true);
      g.strokeStyle = 'rgba(0,0,0,.30)'; g.lineWidth = 1.4 * S; // estratos
      for (let i = 0; i < 16; i++) {
        const y = Math.random() * h;
        g.beginPath(); g.moveTo(0, y);
        for (let x = 0; x <= w; x += w / 8) g.lineTo(x, y + (Math.random() - 0.5) * 14 * S);
        g.stroke();
      }
    }, { repeat: true });
  }
  function waterNormalTex() { // normal de ondulação da água (animado por offset)
    const size = 256;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
    for (let i = 0; i < 340; i++) {
      const x = Math.random() * size, y = Math.random() * size, len = 12 + Math.random() * 44;
      g.strokeStyle = Math.random() > 0.5 ? 'rgba(235,235,235,.55)' : 'rgba(30,30,30,.55)';
      g.lineWidth = 1 + Math.random() * 2.2;
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + len / 2, y - 3, x + len, y); g.stroke();
    }
    const t = canvasTexture(heightToNormal(c, 2.2), false, true);
    t.userData.cached = false;
    t.repeat.set(9, 9);
    return t;
  }
  function asphaltTex(map, size, variant) {
    const sz = size || 512, S = sz / 512, rnd = seededRng(101 + (variant || 0) * 977 + map.length * 131);
    return makeTex(sz, sz, (g, w, h) => {
      const base = ({ neon: '#23242c', costa: '#3a3d40', mossoro: '#3b3835', barcelona: '#36393c', monaco: '#313336', canberra: '#383b3a' })[map] || '#35383b'; // cinza natural de asfalto
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      // variação larga por trecho/variante: quebra a repetição do padrão
      for (let i = 0; i < 7; i++) {
        const ox = rnd() * w, oy = rnd() * h, orad = (90 + rnd() * 200) * S;
        const og = g.createRadialGradient(ox, oy, 2, ox, oy, orad);
        og.addColorStop(0, rnd() > 0.5 ? 'rgba(255,255,255,.055)' : 'rgba(0,0,0,.10)');
        og.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = og; g.beginPath(); g.arc(ox, oy, orad, 0, 7); g.fill();
      }
      // faixas de desgaste onde os pneus passam (5 faixas)
      for (let lane = 0; lane < 5; lane++) {
        const cx = (lane + 0.5) * w / 5;
        const grad = g.createLinearGradient(cx - w / 10, 0, cx + w / 10, 0);
        grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(0.32, 'rgba(0,0,0,.30)');
        grad.addColorStop(0.5, 'rgba(255,255,255,.045)'); grad.addColorStop(0.68, 'rgba(0,0,0,.30)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad; g.fillRect(cx - w / 10, 0, w / 5, h);
      }
      noiseOver(g, w, h, Math.round(9000 * S), 0.13, true); // granulação fina do agregado
      for (let i = 0; i < Math.round(1500 * S); i++) { // pedrinhas claras/escuras do asfalto
        g.fillStyle = rnd() > 0.5 ? 'rgba(210,214,218,.22)' : 'rgba(12,13,15,.30)';
        g.beginPath(); g.arc(rnd() * w, rnd() * h, (0.7 + rnd() * 1.7) * S, 0, 7); g.fill();
      }
      for (let i = 0; i < 6; i++) { // manchas de óleo/água secas (lisos no mapa de rugosidade)
        const ox = rnd() * w, oy = rnd() * h, orad = (22 + rnd() * 55) * S;
        const og = g.createRadialGradient(ox, oy, 2, ox, oy, orad);
        og.addColorStop(0, 'rgba(10,11,13,.32)'); og.addColorStop(1, 'rgba(10,11,13,0)');
        g.fillStyle = og; g.beginPath(); g.arc(ox, oy, orad, 0, 7); g.fill();
      }
      // remendos retangulares com borda de piche + rachaduras ramificadas
      for (let i = 0; i < 5; i++) {
        const rx = rnd() * w * 0.8, ry = rnd() * h * 0.8, rw = (46 + rnd() * 110) * S, rh = (30 + rnd() * 80) * S;
        g.fillStyle = 'rgba(0,0,0,.24)'; g.fillRect(rx, ry, rw, rh);
        g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3 * S; g.strokeRect(rx, ry, rw, rh);
        noiseOver(g, rw, rh, 0, 0, true);
      }
      g.strokeStyle = 'rgba(0,0,0,.45)';
      for (let i = 0; i < 11; i++) {
        g.lineWidth = (0.9 + rnd() * 1.1) * S;
        g.beginPath(); let x = rnd() * w, y = rnd() * h; g.moveTo(x, y);
        for (let j = 0; j < 7; j++) { x += (rnd() - 0.5) * 52 * S; y += rnd() * 38 * S; g.lineTo(x, y); }
        g.stroke();
        if (rnd() > 0.5) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 70 * S, y + rnd() * 30 * S); g.stroke(); }
      }
      // linhas de borda contínuas gastas
      g.fillStyle = 'rgba(232,235,238,.82)';
      g.fillRect(w * 0.012, 0, 6 * S, h); g.fillRect(w * 0.988 - 6 * S, 0, 6 * S, h);
      noiseOver(g, w, h, Math.round(700 * S), 0.20, false); // desgaste sobre a pintura das faixas
      // divisórias tracejadas das 5 faixas (tracejado ao longo do comprimento)
      for (let lane = 1; lane < 5; lane++) {
        const x = lane * w / 5;
        g.fillStyle = lane === 2 && map === 'cidade' ? 'rgba(214,178,84,.85)' : 'rgba(232,235,238,.80)';
        g.fillRect(x - 3.5 * S, h * 0.06, 7 * S, h * 0.42);
      }
    }, { repeat: true });
  }
  function sidewalkTex(map, size) {
    const sz = size || 256, S = sz / 256;
    return makeTex(sz, sz, (g, w, h) => {
      g.fillStyle = ({ neon: '#3a3c44', costa: '#cfc4ae', mossoro: '#b3a58e', barcelona: '#a99f92', monaco: '#9aa0a6', canberra: '#a8b09e' })[map] || '#a3a09a'; g.fillRect(0, 0, w, h); // concreto natural
      noiseOver(g, w, h, Math.round(5200 * S), 0.11, true);
      for (let i = 0; i < Math.round(900 * S); i++) { // pedrinhas do concreto
        g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,.14)' : 'rgba(40,40,38,.16)';
        g.beginPath(); g.arc(Math.random() * w, Math.random() * h, (0.7 + Math.random() * 1.5) * S, 0, 7); g.fill();
      }
      for (let i = 0; i < 9; i++) { // sujeira/umidade no concreto
        const ox = Math.random() * w, oy = Math.random() * h, orad = (18 + Math.random() * 46) * S;
        const og = g.createRadialGradient(ox, oy, 2, ox, oy, orad);
        og.addColorStop(0, 'rgba(52,50,44,.24)'); og.addColorStop(1, 'rgba(52,50,44,0)');
        g.fillStyle = og; g.beginPath(); g.arc(ox, oy, orad, 0, 7); g.fill();
      }
      // placas de concreto com leve variação de tom por placa
      for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
        if (hash(r * 7 + c * 13 + map.length) > 0.5) {
          g.fillStyle = hash(r + c) > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.06)';
          g.fillRect(c * w / 2, r * h / 4, w / 2, h / 4);
        }
      }
      g.strokeStyle = 'rgba(40,40,38,.50)'; g.lineWidth = 3 * S; // juntas do concreto (sulco no normal)
      for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); }
      g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1.2 * S; // chanfro claro da junta
      for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * h / 4 + 2.4 * S); g.lineTo(w, i * h / 4 + 2.4 * S); g.stroke(); }
    }, { repeat: true });
  }
  function groundTex(map, size) {
    const sz = size || 256, S = sz / 256;
    return makeTex(sz, sz, (g, w, h) => {
      g.fillStyle = ({ neon: '#1d2026', costa: '#7d9a5c', mossoro: '#97865e', barcelona: '#77806a', monaco: '#5d6b5e', canberra: '#6d9160' })[map] || '#6a6a60'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 12; i++) { // manchas largas de terra/grama seca
        const ox = Math.random() * w, oy = Math.random() * h, orad = (26 + Math.random() * 70) * S;
        const og = g.createRadialGradient(ox, oy, 2, ox, oy, orad);
        og.addColorStop(0, map === 'mossoro' ? 'rgba(140,110,70,.34)' : 'rgba(70,96,52,.30)');
        og.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = og; g.beginPath(); g.arc(ox, oy, orad, 0, 7); g.fill();
      }
      noiseOver(g, w, h, Math.round(5200 * S), 0.14, true);
      const grassy = ['costa', 'canberra', 'barcelona', 'cidade', 'monaco'].includes(map);
      if (grassy) for (let i = 0; i < Math.round(2600 * S); i++) { // fios de grama
        g.strokeStyle = `rgba(${40 + Math.random() * 60},${115 + Math.random() * 75},40,.55)`;
        g.lineWidth = 1.1 * S;
        const x = Math.random() * w, y = Math.random() * h;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 4 * S, y - (4 + Math.random() * 6) * S); g.stroke();
      }
      if (map === 'mossoro') for (let i = 0; i < Math.round(1400 * S); i++) { // pedrinhas e galhos secos da caatinga
        g.fillStyle = Math.random() > 0.5 ? 'rgba(210,190,150,.30)' : 'rgba(90,70,44,.35)';
        g.beginPath(); g.arc(Math.random() * w, Math.random() * h, (0.8 + Math.random() * 2) * S, 0, 7); g.fill();
      }
    }, { repeat: true });
  }
  const FACADES = { // v12 tons naturais de fachada (sem saturação de desenho)
    cidade: ['#c4b8a8', '#b4bcc0', '#cdc2b2', '#adb6ba', '#c0b2a2', '#b8c0c4'],
    costa: ['#e6ddca', '#d8e2e2', '#e8d8c6', '#dde4da', '#e6e0d2', '#d4dee0'],
    neon: ['#2c2f3a', '#332f42', '#2a3242', '#3a3044', '#2e3344', '#333644'],
    mossoro: ['#ddd2ba', '#cdbda0', '#e4d8c0', '#c2b294', '#d8caae', '#cabca0'],
    barcelona: ['#cdbba6', '#bda992', '#d6c6ae', '#b8a488', '#c9b69c', '#bfae94'],
    monaco: ['#ded6c8', '#d0c6b4', '#e6dfd0', '#c8bda6', '#d8ceb8', '#cfc2aa'],
    canberra: ['#d8dcd4', '#c6cec2', '#e2e6de', '#bcc6b8', '#d2d8ce', '#c6d0c4'],
  };
  function buildingTex(map, variant, size) {
    const sz = size || 512, S = sz / 512;
    return makeTex(Math.round(sz / 2), sz, (g, w, h) => {
      const base = (FACADES[map] || FACADES.cidade)[variant % 6];
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(0,0,0,.28)'); grad.addColorStop(0.18, 'rgba(255,255,255,.10)');
      grad.addColorStop(0.8, 'rgba(0,0,0,.05)'); grad.addColorStop(1, 'rgba(0,0,0,.34)');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      noiseOver(g, w, h, Math.round(2600 * S), 0.08, true);
      for (let i = 0; i < 10; i++) { // escorrimento de chuva/sujeira na fachada
        const x = Math.random() * w; g.fillStyle = 'rgba(60,58,52,.10)';
        g.fillRect(x, Math.random() * h * 0.4, 3 + Math.random() * 7, h * (0.3 + Math.random() * 0.6));
      }
      const baseGrad = g.createLinearGradient(0, h * 0.78, 0, h); // base mais suja
      baseGrad.addColorStop(0, 'rgba(40,38,34,0)'); baseGrad.addColorStop(1, 'rgba(40,38,34,.34)');
      g.fillStyle = baseGrad; g.fillRect(0, h * 0.78, w, h * 0.22);
      const cols = 5 + (variant % 3), rows = 11 + (variant % 4);
      const litK = map === 'neon' ? 0.72 : map === 'cidade' ? 0.30 : 0.16;
      for (let r = 0; r < rows; r++) for (let cix = 0; cix < cols; cix++) {
        const x = 14 + cix * (w - 28) / cols, y = 16 + r * (h - 70) / rows;
        const ww = (w - 28) / cols - 11, hh = (h - 70) / rows - 13;
        const lit = hash(variant * 131 + r * 17 + cix * 7) < litK;
        const sky = hash(variant * 57 + r * 29 + cix * 11);
        g.fillStyle = lit ? (sky > 0.5 ? '#e8d9ae' : '#f2ead2')
          : map === 'neon' ? '#161a24' : sky > 0.55 ? '#a8bfca' : '#5f6d74'; // vidro refletindo céu natural
        g.fillRect(x, y, ww, hh);
        g.fillStyle = 'rgba(255,255,255,.20)'; // reflexo diagonal suave do vidro
        g.beginPath(); g.moveTo(x, y + hh); g.lineTo(x + ww * 0.55, y); g.lineTo(x + ww, y); g.lineTo(x + ww * 0.45, y + hh); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.38)'; g.lineWidth = 2.2 * S; g.strokeRect(x, y, ww, hh);
        g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1.1 * S; g.strokeRect(x + 2 * S, y + 2 * S, ww - 4 * S, hh - 4 * S); // moldura/esquadria
        g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + ww / 2 - S, y, 2 * S, hh); // montante central da janela
        if (variant % 2 === 0 && r % 3 === 1) { // sacada
          g.fillStyle = 'rgba(0,0,0,.30)'; g.fillRect(x - 3, y + hh, ww + 6, 5);
          g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x - 3, y + hh, ww + 6, 1.5);
        }
        if (hash(variant * 91 + r * 13 + cix * 5) < 0.16) { // ar-condicionado/cortina
          g.fillStyle = 'rgba(226,228,230,.85)'; g.fillRect(x + ww * 0.55, y + hh * 0.62, ww * 0.36, hh * 0.30);
          g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + ww * 0.55, y + hh * 0.62, ww * 0.36, 2);
        }
      }
      // térreo: vitrines/portas
      g.fillStyle = map === 'neon' ? '#120f2e' : 'rgba(30,34,44,.85)';
      g.fillRect(0, h - 46, w, 46);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = map === 'neon' ? ['#a34a68', '#4a7d8a', '#b39a54', '#5d7d4a'][(variant + i) % 4] : 'rgba(158,182,192,.8)';
        g.globalAlpha = map === 'neon' ? 0.85 : 0.75;
        g.fillRect(12 + i * (w - 24) / 4, h - 40, (w - 24) / 4 - 10, 32);
      }
      g.globalAlpha = 1;
    });
  }
  function checkerTex() {
    return makeTex(256, 64, (g, w, h) => {
      for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) {
        g.fillStyle = (x + y) % 2 ? '#111' : '#fff';
        g.fillRect(x * w / 16, y * h / 4, w / 16, h / 4);
      }
    }, { repeat: true });
  }
  function bannerTex(text) {
    return makeTex(1024, 128, (g, w, h) => {
      g.fillStyle = '#1c1f24'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < 32; x++) for (let y = 0; y < 2; y++) {
        g.fillStyle = (x + y) % 2 ? '#111' : '#fff';
        g.fillRect(x * w / 32, y * 16, w / 32, 16);
        g.fillRect(x * w / 32, h - (y + 1) * 16, w / 32, 16);
      }
      g.font = '600 58px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(text, w / 2, h / 2 + 2);
      g.fillStyle = '#f2f3f4'; g.fillText(text, w / 2, h / 2 + 2);
    });
  }
  function signTex(text, color) { // v12 letreiro discreto de loja real (sem neon berrante)
    return makeTex(512, 160, (g, w, h) => {
      g.fillStyle = 'rgba(24,26,30,.94)'; g.fillRect(0, 0, w, h);
      noiseOver(g, w, h, 220, 0.06, true);
      g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2; g.strokeRect(7, 7, w - 14, h - 14);
      g.fillStyle = color; g.fillRect(0, h - 12, w, 12); // faixa fina da marca
      g.font = '600 72px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#eceff1'; g.fillText(text, w / 2, h / 2 - 2);
    });
  }
  function radialTex(inner, outer) {
    return makeTex(128, 128, (g, w, h) => {
      const grad = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      grad.addColorStop(0, inner); grad.addColorStop(1, outer);
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    });
  }
  function cloudTex() {
    return makeTex(256, 128, (g, w, h) => {
      for (let i = 0; i < 26; i++) {
        const x = w * (0.16 + Math.random() * 0.68), y = h * (0.38 + Math.random() * 0.3);
        const r = 16 + Math.random() * 34;
        const grad = g.createRadialGradient(x, y, 1, x, y, r);
        grad.addColorStop(0, 'rgba(255,255,255,.42)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    });
  }
  let flakeTexCache = null;
  function flakeTex() { // partículas metálicas/perolizadas da pintura (micro-ruído)
    if (flakeTexCache) return flakeTexCache;
    flakeTexCache = makeTex(256, 256, (g, w, h) => {
      g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) {
        const v = 90 + Math.floor(Math.random() * 165);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(Math.random() * w, Math.random() * h, 1.3, 1.3);
      }
    }, { repeat: true });
    flakeTexCache.repeat.set(6, 6); flakeTexCache.userData.cached = true;
    return flakeTexCache;
  }
  // Pintura automotiva multicamada (v10.0): tinta base + flocos metálicos/
  // perolizados (roughness/bump microscópico) + verniz clearcoat físico por
  // cima (MeshPhysicalMaterial). No Básico, material simples e leve.
  function paintMaterial(colorHex, accentHex) {
    const pr = preset();
    if (!pr.clearcoat || typeof THREE.MeshPhysicalMaterial !== 'function') {
      const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(colorHex), metalness: 0.45, roughness: 0.36, envMap, envMapIntensity: 1.0 });
      m.userData.reflective = true; return m;
    }
    const m = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(colorHex),
      metalness: 0.38, roughness: 0.40,
      roughnessMap: flakeTex(), bumpMap: flakeTex(), bumpScale: 0.008,
      clearcoat: pr.clearcoat, clearcoatRoughness: 0.055,
      envMap, envMapIntensity: 1.30 * pr.env,
      emissive: new THREE.Color('#000000'), emissiveIntensity: 0, // v12 sem brilho artificial na pintura
    });
    m.userData.reflective = true; m.userData.clearcoat = pr.clearcoat;
    return m;
  }
  function glassMaterial() {
    const pr = preset();
    const opts = { color: 0x18222c, metalness: 0.90, roughness: 0.045, envMap, envMapIntensity: 1.55 }; // vidro refletindo o céu
    const m = (pr.clearcoat && typeof THREE.MeshPhysicalMaterial === 'function')
      ? new THREE.MeshPhysicalMaterial({ ...opts, clearcoat: 1, clearcoatRoughness: 0.04 })
      : new THREE.MeshStandardMaterial(opts);
    m.userData.reflective = true; return m;
  }
  function chromeMaterial() {
    const m = new THREE.MeshStandardMaterial({ color: 0xc9ced4, metalness: 1, roughness: 0.10, envMap, envMapIntensity: 1.35 });
    m.userData.reflective = true; return m;
  }
  // Aponta os materiais refletivos de um carro pra textura do CubeCamera
  // (reflexo dinâmico real do entorno) ou de volta pro envMap estático.
  function applyReflection(group, tex) {
    if (!group) return;
    group.traverse(o => {
      if (o.material && o.material.userData && o.material.userData.reflective) {
        o.material.envMap = tex || envMap;
        o.material.needsUpdate = true;
      }
    });
  }
  function ensureCubeCamera() {
    if (cubeBroken) return null;
    const res = preset().cube;
    if (!res || typeof THREE.CubeCamera !== 'function' || typeof THREE.WebGLCubeRenderTarget !== 'function') return null;
    if (cubeCam && cubeRes === res) return cubeCam;
    try {
      if (cubeRT && cubeRT.dispose) cubeRT.dispose();
      cubeRT = new THREE.WebGLCubeRenderTarget(res, {
        generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
      });
      cubeCam = new THREE.CubeCamera(0.25, 900, cubeRT);
    } catch (e) { cubeBroken = true; noteDegraded('reflexo dinâmico', e); return null; }
    cubeRes = res; cubeTimer = 0;
    return cubeCam;
  }
  // Renderiza o entorno nas 6 faces do cubo a partir do carro: a lataria
  // passa a refletir pista, prédios, céu e carros próximos de verdade.
  function updateCubeReflection(sceneRef, x, y, z) {
    const cam = ensureCubeCamera();
    if (!cam || !renderer || !sceneRef) return false;
    cam.position.set(x, y, z);
    try { cam.update(renderer, sceneRef); }
    catch (e) { cubeBroken = true; noteDegraded('reflexo dinâmico', e); return false; }
    cubeUpdates++;
    return true;
  }
  function stripeTex(c1, c2, diagonal) {
    return makeTex(128, 128, (g, w, h) => {
      g.fillStyle = c1; g.fillRect(0, 0, w, h);
      g.fillStyle = c2;
      if (diagonal) for (let i = -2; i < 6; i++) {
        g.beginPath(); g.moveTo(i * 36, h); g.lineTo(i * 36 + 18, h); g.lineTo(i * 36 + 18 + h, 0); g.lineTo(i * 36 + h, 0); g.closePath(); g.fill();
      } else { g.fillRect(0, h * 0.34, w, h * 0.30); }
      noiseOver(g, w, h, 300, 0.10, true);
    }, { repeat: true });
  }
  function crateTex() {
    return makeTex(128, 128, (g, w, h) => {
      g.fillStyle = '#9a6b3f'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.06)'; g.fillRect(0, i * h / 4, w, h / 4); }
      g.strokeStyle = '#5d3f22'; g.lineWidth = 9; g.strokeRect(4, 4, w - 8, h - 8);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
      noiseOver(g, w, h, 260, 0.10, true);
    });
  }
  function makeEnvMap(map) {
    const top = map === 'neon' ? '#10141e' : map === 'costa' ? '#5d94bc' : '#5d84ac';
    const mid = map === 'neon' ? '#2c3038' : map === 'costa' ? '#c4dbe6' : '#c9d6de';
    const bot = map === 'neon' ? '#14161c' : '#55534c';
    const faces = [];
    for (let i = 0; i < 6; i++) {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 0, 64);
      if (i === 2) { grad.addColorStop(0, top); grad.addColorStop(1, mid); }
      else if (i === 3) { grad.addColorStop(0, bot); grad.addColorStop(1, '#222'); }
      else { grad.addColorStop(0, top); grad.addColorStop(0.52, mid); grad.addColorStop(0.56, bot); grad.addColorStop(1, bot); }
      g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
      if (i !== 2 && i !== 3 && map !== 'neon') { // sol refletindo na pintura/vidro (v9: maior e mais forte)
        const sg = g.createRadialGradient(44, 18, 1, 44, 18, 20);
        sg.addColorStop(0, 'rgba(255,255,250,.95)'); sg.addColorStop(0.30, 'rgba(255,246,224,.55)'); sg.addColorStop(1, 'rgba(255,246,224,0)');
        g.fillStyle = sg; g.fillRect(0, 0, 64, 64);
        g.fillStyle = 'rgba(255,255,255,.34)'; g.fillRect(0, 31, 64, 2); // faixa do horizonte no verniz
      }
      if (map === 'neon' && i !== 2 && i !== 3) { // luzes da cidade refletindo, discretas
        g.fillStyle = i % 2 ? 'rgba(214,170,120,.55)' : 'rgba(150,180,200,.55)';
        g.fillRect(8 + i * 6, 30, 16, 4);
      }
      faces.push(c);
    }
    const tex = new THREE.CubeTexture(faces);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  // ---------- geometria utilitária ----------
  function mergeParts(parts) { // parts: [{geo, x,y,z, rx,ry,rz, sx,sy,sz}]
    let total = 0;
    const prepared = parts.map(p => {
      let geo = p.geo.index ? p.geo.toNonIndexed() : p.geo;
      const m = new THREE.Matrix4();
      const e = new THREE.Euler(p.rx || 0, p.ry || 0, p.rz || 0);
      m.compose(new THREE.Vector3(p.x || 0, p.y || 0, p.z || 0),
        new THREE.Quaternion().setFromEuler(e),
        new THREE.Vector3(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1));
      geo = geo.clone(); geo.applyMatrix4(m);
      total += geo.attributes.position.count;
      return geo;
    });
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
    let off = 0;
    for (const geo of prepared) {
      const n = geo.attributes.position.count;
      pos.set(geo.attributes.position.array, off * 3);
      nor.set(geo.attributes.normal.array, off * 3);
      if (geo.attributes.uv) uv.set(geo.attributes.uv.array, off * 2);
      off += n;
      geo.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return out;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (r1, r2, h, seg) => new THREE.CylinderGeometry(r1, r2, h, seg || 14);

  // ---------- carro 3D original (silhueta extrudada) ----------
  const CAR_SHAPES = [ // MESMA ordem de CARS no game.js; silhueta própria por modelo
    { len: 4.15, cab: 1.06, wing: 0.40, stripe: 0, suv: 0.16, kind: 'hatch', width: 1.78, wheelR: 0.34, light: 'split', exhaust: 1 }, // Vetor Hatch
    { len: 3.95, cab: 1.02, wing: 0.36, stripe: 0, suv: 0.12, kind: 'hatch', width: 1.70, wheelR: 0.32, light: 'split', exhaust: 1 }, // Pico City
    { len: 4.72, cab: 0.88, wing: 0.42, stripe: 0, suv: 0,    kind: 'sedan', width: 1.84, wheelR: 0.35, light: 'bar',   exhaust: 2 }, // Impulso Sedan
    { len: 4.55, cab: 0.80, wing: 0.72, stripe: 1, suv: 0,    kind: 'coupe', width: 1.88, wheelR: 0.37, light: 'split', exhaust: 2 }, // Falcão GT
    { len: 4.60, cab: 0.78, wing: 0.84, stripe: 0, suv: 0,    kind: 'coupe', width: 1.92, wheelR: 0.38, light: 'bar',   exhaust: 4 }, // Tempestade R
    { len: 4.50, cab: 0.76, wing: 0.78, stripe: 1, suv: 0,    kind: 'super', width: 1.94, wheelR: 0.39, light: 'bar',   exhaust: 2 }, // Cometa S
    { len: 4.70, cab: 0.74, wing: 0.92, stripe: 0, suv: 0,    kind: 'super', width: 1.98, wheelR: 0.40, light: 'split', exhaust: 4 }, // Vórtex V10
    { len: 4.96, cab: 0.82, wing: 0.38, stripe: 0, suv: 0,    kind: 'ev',    width: 1.90, wheelR: 0.38, light: 'full',  exhaust: 0 }, // Onda Elétrica
    { len: 4.86, cab: 1.02, wing: 0.52, stripe: 0, suv: 0.34, kind: 'suv',   width: 1.96, wheelR: 0.42, light: 'full',  exhaust: 2 }, // Duna Coupé
    { len: 4.75, cab: 0.72, wing: 0.86, stripe: 2, suv: 0,    kind: 'hyper', width: 2.00, wheelR: 0.40, light: 'bar',   exhaust: 4 }, // Aurora Hyper GT
    { len: 4.80, cab: 0.70, wing: 1.02, stripe: 2, suv: 0,    kind: 'hyper', width: 2.04, wheelR: 0.41, light: 'full',  exhaust: 2 }, // Eclipse Neon X
    { len: 4.54, cab: 0.72, wing: 0.54, stripe: 0, suv: 0,    kind: 'v8',    width: 1.96, wheelR: 0.39, light: 'round', exhaust: 3 }, // Rubi V8
    { len: 4.84, cab: 0.68, wing: 1.10, stripe: 2, suv: 0,    kind: 'hyper', width: 2.08, wheelR: 0.42, light: 'full',  exhaust: 4 }, // Zênite Absoluto
  ];
  const ACCENTS = ['#00e5ff', '#69f0ae', '#ffd54a', '#ff5722', '#b388ff', '#00e5ff', '#ffd54a', '#40c4ff', '#ffab40', '#e040fb', '#7c4dff', '#ffffff', '#b388ff'];
  function bodyGeometry(shape, width, cabOnly) {
    const L = shape.len / 2, kind = shape.kind || 'coupe';
    const s = new THREE.Shape();
    if (cabOnly) {
      // teto/colunas: hatch/SUV com traseira mais vertical, hyper com gota baixa
      const rearDrop = kind === 'hatch' || kind === 'suv' ? 0.30 : kind === 'hyper' || kind === 'super' ? 0.62 : 0.48;
      s.moveTo(-L * (0.40 + rearDrop * 0.28), 0.62);
      s.quadraticCurveTo(-L * 0.44, shape.cab + 0.30, -L * 0.10, shape.cab + 0.38);
      s.quadraticCurveTo(L * 0.22, shape.cab + 0.40, L * 0.42, shape.cab + 0.16);
      s.quadraticCurveTo(L * 0.58, shape.cab - 0.10, L * 0.60, 0.66);
      s.lineTo(L * 0.60, 0.56); s.lineTo(-L * (0.40 + rearDrop * 0.28), 0.56); s.closePath();
    } else {
      // perfil lateral curvo por tipo: nariz, capô com vinco, cintura, rabeta
      const noseY = kind === 'hyper' || kind === 'super' ? 0.34 : kind === 'suv' || kind === 'hatch' ? 0.52 : 0.42;
      const hoodY = kind === 'v8' ? 0.78 : kind === 'hyper' ? 0.62 : 0.72;
      const tailY = kind === 'hatch' || kind === 'suv' ? 0.86 : kind === 'hyper' ? 0.70 : 0.78;
      s.moveTo(-L, 0.34);
      s.quadraticCurveTo(-L - 0.05, tailY - 0.10, -L * 0.90, tailY);        // rabeta
      s.quadraticCurveTo(-L * 0.62, tailY + 0.05, -L * 0.34, tailY + 0.02); // tampa/cintura
      s.quadraticCurveTo(L * 0.05, hoodY + 0.08, L * 0.52, hoodY);          // capô
      s.quadraticCurveTo(L * 0.86, hoodY - 0.10, L * 0.99, noseY + 0.10);   // nariz curvo
      s.quadraticCurveTo(L + 0.03, noseY - 0.08, L * 0.92, 0.22);           // para-choque
      s.quadraticCurveTo(L * 0.60, 0.15, 0, 0.15);
      s.lineTo(-L * 0.88, 0.17);
      s.quadraticCurveTo(-L, 0.19, -L, 0.34);
    }
    const detailSeg = preset().detail > 0.9 ? 5 : preset().detail > 0.55 ? 4 : 2;
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: width, bevelEnabled: true, bevelThickness: 0.11, bevelSize: 0.10,
      bevelSegments: detailSeg, steps: 1, curveSegments: detailSeg * 3,
    });
    geo.translate(0, 0, -width / 2);
    geo.rotateY(Math.PI / 2); // frente (+x do perfil) vira -z
    return geo;
  }
  function buildCar(variant, colorHex, custom) {
    const shape = CAR_SHAPES[((variant % CAR_SHAPES.length) + CAR_SHAPES.length) % CAR_SHAPES.length];
    const cust = custom || {};
    const group = new THREE.Group();
    const paint = paintMaterial(colorHex, ACCENTS[((variant % ACCENTS.length) + ACCENTS.length) % ACCENTS.length]);
    const glass = glassMaterial();
    const dark = new THREE.MeshStandardMaterial({ color: 0x14161c, metalness: 0.4, roughness: 0.72 });
    const chrome = chromeMaterial();
    const accent = new THREE.MeshStandardMaterial({ color: new THREE.Color(ACCENTS[((variant % ACCENTS.length) + ACCENTS.length) % ACCENTS.length]), metalness: 0.6, roughness: 0.35, envMap, envMapIntensity: 1 });
    const ledRed = new THREE.MeshStandardMaterial({ color: 0x3a0d12, emissive: 0xc81e2e, emissiveIntensity: 1.7 });
    const ledWhite = new THREE.MeshStandardMaterial({ color: 0x2a2e33, emissive: 0xf4ecd8, emissiveIntensity: 1.9 });

    const L = shape.len / 2, W = shape.width || 1.86;
    const paintParts = [{ geo: bodyGeometry(shape, W - 0.2, false), y: shape.suv }];
    // para-lamas largos
    for (const sd of [-1, 1]) for (const zz of [-1.42, 1.42])
      paintParts.push({ geo: box(0.16, 0.34, 1.02), x: sd * (W / 2 - 0.02), y: 0.48 + shape.suv, z: zz });
    // aerofólio
    const wingK = cust.wing === 0 ? 0.12 : cust.wing === 1 ? 0.55 : cust.wing === 3 ? 1.55 : 1; // Sem/Baixo/Normal/GT alto
    paintParts.push({ geo: box(W * 0.94, 0.07, 0.42), y: 0.62 + (shape.wing - 0.34) * wingK, z: L - 0.16, rx: -0.10 });
    const paintMesh = new THREE.Mesh(mergeParts(paintParts), paint);
    paintMesh.castShadow = true;
    group.add(paintMesh);

    const cabMesh = new THREE.Mesh(bodyGeometry(shape, W - 0.52, true), glass);
    cabMesh.position.y = shape.suv; cabMesh.castShadow = true;
    group.add(cabMesh);

    const darkParts = [
      { geo: box(W * 0.96, 0.30, 0.30), y: 0.30, z: L - 0.05 },                 // difusor traseiro
      { geo: box(W * 0.94, 0.22, 0.34), y: 0.28, z: -L + 0.08 },                // entrada de ar frontal
      { geo: box(0.10, shape.wing - 0.34, 0.30), x: -0.62, y: (shape.wing + 0.62) / 2, z: L - 0.18 },
      { geo: box(0.10, shape.wing - 0.34, 0.30), x: 0.62, y: (shape.wing + 0.62) / 2, z: L - 0.18 },
      { geo: box(0.30, 0.12, 0.10), x: -(W / 2 + 0.10), y: 0.86 + shape.suv, z: -0.55 }, // espelhos
      { geo: box(0.30, 0.12, 0.10), x: (W / 2 + 0.10), y: 0.86 + shape.suv, z: -0.55 },
      { geo: box(W * 0.80, 0.10, shape.len * 0.8), y: 0.13, z: 0 },             // assoalho
    ];
    group.add(new THREE.Mesh(mergeParts(darkParts), dark));

    const stripeMode = cust.stripe === undefined ? shape.stripe : cust.stripe;
    if (stripeMode) {
      const parts = [];
      const offs = stripeMode === 2 ? [-0.17, 0.17] : [0];
      for (const ox of offs) parts.push({ geo: box(0.20, 0.035, shape.len * 0.72), x: ox, y: 0.845 + shape.suv, z: -0.25 });
      group.add(new THREE.Mesh(mergeParts(parts), accent));
    }
    // lanternas conforme o modelo: barra, dividida, total (EV/SUV) ou redondas (V8)
    if (shape.light === 'round') {
      const parts = [];
      for (const sd of [-1, 1]) for (const o of [0.38, 0.62])
        parts.push({ geo: cyl(0.11, 0.11, 0.07, 16), x: sd * o, y: 0.66 + shape.suv, z: L + 0.04, rx: Math.PI / 2 });
      group.add(new THREE.Mesh(mergeParts(parts), ledRed));
    } else if (shape.light === 'split') {
      const parts = [-1, 1].map(sd => ({ geo: box(W * 0.30, 0.11, 0.06), x: sd * W * 0.27, y: 0.66 + shape.suv, z: L + 0.045, ry: sd * -0.10 }));
      group.add(new THREE.Mesh(mergeParts(parts), ledRed));
    } else {
      const wFrac = shape.light === 'full' ? 0.90 : 0.82;
      const ledParts = [{ geo: box(W * wFrac, shape.light === 'full' ? 0.13 : 0.09, 0.06), y: 0.66 + shape.suv, z: L + 0.045 }];
      group.add(new THREE.Mesh(mergeParts(ledParts), ledRed));
    }
    const headParts = [
      { geo: box(0.52, 0.10, 0.06), x: -0.58, y: 0.56, z: -L - 0.01, ry: 0.18 },
      { geo: box(0.52, 0.10, 0.06), x: 0.58, y: 0.56, z: -L - 0.01, ry: -0.18 },
    ];
    group.add(new THREE.Mesh(mergeParts(headParts), ledWhite));
    // v12 detalhes realistas: grade, faróis com carcaça/lente, placa, maçanetas, saias
    const detailParts = [
      { geo: box(W * 0.62, 0.20, 0.07), y: 0.40, z: -L - 0.02 },                    // grade frontal
      { geo: box(W * 0.30, 0.16, 0.04), y: 0.44, z: L + 0.07 },                     // placa traseira
      { geo: box(0.06, 0.20, shape.len * 0.62), x: -(W / 2 + 0.01), y: 0.24, z: 0 }, // saia lateral
      { geo: box(0.06, 0.20, shape.len * 0.62), x: (W / 2 + 0.01), y: 0.24, z: 0 },
    ];
    for (const sd of [-1, 1]) for (const hz of [-0.55, 0.45]) // maçanetas
      detailParts.push({ geo: box(0.05, 0.045, 0.24), x: sd * (W / 2 + 0.035), y: 0.74 + shape.suv, z: hz });
    group.add(new THREE.Mesh(mergeParts(detailParts), dark));
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xe8eaec, roughness: 0.5 });
    group.add(new THREE.Mesh(mergeParts([{ geo: box(W * 0.26, 0.13, 0.02), y: 0.44, z: L + 0.095 }]), plateMat));
    const lensParts = [ // lente interna dos faróis (projetor)
      { geo: cyl(0.085, 0.085, 0.06, 14), x: -0.62, y: 0.56, z: -L - 0.045, rx: Math.PI / 2 },
      { geo: cyl(0.085, 0.085, 0.06, 14), x: 0.62, y: 0.56, z: -L - 0.045, rx: Math.PI / 2 },
      { geo: cyl(0.055, 0.055, 0.06, 12), x: -0.42, y: 0.56, z: -L - 0.045, rx: Math.PI / 2 },
      { geo: cyl(0.055, 0.055, 0.06, 12), x: 0.42, y: 0.56, z: -L - 0.045, rx: Math.PI / 2 },
    ];
    group.add(new THREE.Mesh(mergeParts(lensParts), chrome));
    // escapamentos
    const exParts = [];
    const exXs = shape.exhaust === 0 ? [] : shape.exhaust === 1 ? [0.48] : shape.exhaust === 2 ? [-0.48, 0.48]
      : shape.exhaust === 3 ? [-0.22, 0, 0.22] : [-0.56, -0.38, 0.38, 0.56];
    for (const ox of exXs)
      exParts.push({ geo: cyl(0.055, 0.065, 0.22, 10), x: ox, y: 0.30, z: L + 0.10, rx: Math.PI / 2 });
    if (exParts.length) group.add(new THREE.Mesh(mergeParts(exParts), chrome));

    // detalhes por tipo de carroceria (referências: EV/SUV coupé/V8/hatch)
    if (shape.kind === 'ev' || shape.kind === 'suv') { // barra de LED larga + traseira limpa
      group.add(new THREE.Mesh(mergeParts([{ geo: box(W * 0.88, 0.07, 0.05), y: 0.78 + shape.suv, z: L + 0.03 }]), ledRed));
    }
    if (shape.kind === 'v8' || shape.kind === 'super' || shape.kind === 'hyper') { // tomadas de ar laterais
      const intakes = [];
      for (const sd of [-1, 1]) intakes.push({ geo: box(0.08, 0.30, 0.85), x: sd * (W / 2 + 0.01), y: 0.58, z: 0.72 });
      group.add(new THREE.Mesh(mergeParts(intakes), dark));
    }
    if (shape.kind === 'hatch' || shape.kind === 'suv') { // spoiler de teto
      group.add(new THREE.Mesh(mergeParts([{ geo: box(W * 0.82, 0.06, 0.34), y: shape.cab + 0.42 + shape.suv, z: L * 0.62, rx: 0.12 }]), paint));
    }
    // ---- v13.0 detalhe fino da carroceria ----
    {
      const trimParts = [], paintDetail = [], glassTrim = [];
      for (const sd of [-1, 1]) {
        // para-lamas com arco (torus parcial) sobre cada roda
        for (const zz of [-1.42, 1.42]) {
          const arch = new THREE.TorusGeometry((shape.wheelR || 0.37) + 0.10, 0.055, 8, 18, Math.PI);
          paintDetail.push({ geo: arch, x: sd * (W / 2 + 0.015), y: (shape.wheelR || 0.37) + 0.02, z: zz, ry: Math.PI / 2 });
        }
        // linha de cintura cromada + vinco da porta + maçaneta já existente
        trimParts.push({ geo: box(0.035, 0.035, shape.len * 0.66), x: sd * (W / 2 + 0.045), y: 0.70 + shape.suv, z: 0.02 });
        trimParts.push({ geo: box(0.03, 0.42, 0.035), x: sd * (W / 2 + 0.04), y: 0.50 + shape.suv, z: -0.18 }); // vão da porta
        trimParts.push({ geo: box(0.03, 0.42, 0.035), x: sd * (W / 2 + 0.04), y: 0.50 + shape.suv, z: 0.78 });
        // coluna A/C e moldura do vidro
        glassTrim.push({ geo: box(0.05, 0.62, 0.09), x: sd * (W / 2 - 0.24), y: shape.cab + 0.02 + shape.suv, z: -L * 0.42, rx: 0.52 });
        glassTrim.push({ geo: box(0.05, 0.58, 0.10), x: sd * (W / 2 - 0.24), y: shape.cab + 0.02 + shape.suv, z: L * 0.40, rx: -0.46 });
        // espelho: haste + carcaça pintada + face de vidro
        trimParts.push({ geo: box(0.16, 0.045, 0.045), x: sd * (W / 2 + 0.06), y: 0.90 + shape.suv, z: -0.58 });
        paintDetail.push({ geo: box(0.10, 0.17, 0.30), x: sd * (W / 2 + 0.17), y: 0.93 + shape.suv, z: -0.58 });
        glassTrim.push({ geo: box(0.03, 0.13, 0.24), x: sd * (W / 2 + 0.225), y: 0.93 + shape.suv, z: -0.58 });
        // vincos do capô
        trimParts.push({ geo: box(0.035, 0.02, L * 0.78), x: sd * W * 0.24, y: 0.80 + shape.suv, z: -L * 0.52, rx: 0.055 });
      }
      // teto pintado sobre a cabine de vidro + antena barbatana
      paintDetail.push({ geo: box(W - 0.62, 0.055, L * 0.86), y: shape.cab + 0.40 + shape.suv, z: -L * 0.02 });
      paintDetail.push({ geo: box(0.05, 0.16, 0.34), y: shape.cab + 0.50 + shape.suv, z: L * 0.34, rx: -0.25 });
      // para-choque dianteiro curvo + splitter + grade com filetes
      paintDetail.push({ geo: cyl(0.30, 0.34, W * 0.92, 18), y: 0.34, z: -L + 0.02, rz: Math.PI / 2, sx: 1, sy: 1, sz: 0.62 });
      trimParts.push({ geo: box(W * 0.98, 0.07, 0.42), y: 0.15, z: -L + 0.02 }); // splitter
      for (let i = 0; i < 4; i++) trimParts.push({ geo: box(W * 0.58, 0.028, 0.03), y: 0.33 + i * 0.055, z: -L - 0.055 }); // filetes da grade
      // carcaça dos faróis + DRL em LED + carcaça das lanternas segmentada
      for (const sd of [-1, 1]) {
        trimParts.push({ geo: box(0.60, 0.17, 0.10), x: sd * 0.58, y: 0.56, z: -L + 0.01, ry: sd * -0.18 });
        trimParts.push({ geo: box(0.46, 0.20, 0.09), x: sd * W * 0.27, y: 0.66 + shape.suv, z: L + 0.01 });
      }
      // difusor traseiro com aletas verticais + ponteiras com miolo escuro
      for (let i = -3; i <= 3; i++) trimParts.push({ geo: box(0.045, 0.24, 0.34), x: i * 0.24, y: 0.24, z: L + 0.02 });
      // endplates do aerofólio
      if (wingK > 0.3) for (const sd of [-1, 1])
        paintDetail.push({ geo: box(0.045, 0.34, 0.52), x: sd * W * 0.47, y: 0.62 + (shape.wing - 0.34) * wingK, z: L - 0.16 });
      group.add(new THREE.Mesh(mergeParts(paintDetail), paint));
      group.add(new THREE.Mesh(mergeParts(trimParts), dark));
      group.add(new THREE.Mesh(mergeParts(glassTrim), glass));
      // DRL + segmentos de LED traseiro (emissivos, brilham no bloom)
      const drl = [];
      for (const sd of [-1, 1]) drl.push({ geo: box(0.50, 0.035, 0.03), x: sd * 0.58, y: 0.625, z: -L - 0.045, ry: sd * -0.18 });
      group.add(new THREE.Mesh(mergeParts(drl), ledWhite));
      const seg = [];
      for (const sd of [-1, 1]) for (let i = 0; i < 3; i++)
        seg.push({ geo: box(0.11, 0.05, 0.03), x: sd * W * 0.27 + (i - 1) * 0.15, y: 0.66 + shape.suv, z: L + 0.075 });
      group.add(new THREE.Mesh(mergeParts(seg), ledRed));
    }
    // rodas (girando + esterçando na frente)
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.92, metalness: 0.05 });
    const wheels = [];
    const wheelR = shape.wheelR || 0.37;
    const treadParts = [{ geo: new THREE.TorusGeometry(wheelR * 0.80, wheelR * 0.235, 12, 30), ry: Math.PI / 2 }];
    const treadN = preset().detail > 0.55 ? 18 : 10;
    for (let i = 0; i < treadN; i++) { // sulcos/blocos da banda de rodagem
      const a = i / treadN * Math.PI * 2;
      treadParts.push({ geo: box(0.30, wheelR * 0.16, wheelR * 0.30),
        y: Math.cos(a) * wheelR * 0.985, z: Math.sin(a) * wheelR * 0.985, rx: -a, ry: (i % 2 ? 0.16 : -0.16) });
    }
    treadParts.push({ geo: cyl(wheelR * 0.86, wheelR * 0.86, 0.24, 24), rz: Math.PI / 2 }); // flanco
    const wheelGeo = mergeParts(treadParts);
    const spokeParts = [
      { geo: cyl(wheelR * 0.20, wheelR * 0.20, 0.36, 14), rz: Math.PI / 2 },               // cubo
      { geo: new THREE.TorusGeometry(wheelR * 0.66, 0.035, 8, 28), ry: Math.PI / 2, x: 0.13 }, // lábio do aro
      { geo: new THREE.TorusGeometry(wheelR * 0.66, 0.035, 8, 28), ry: Math.PI / 2, x: -0.13 },
    ];
    for (let i = 0; i < 5; i++) { // raios duplos (split-spoke)
      const a = i / 5 * Math.PI * 2;
      for (const da of [-0.16, 0.16])
        spokeParts.push({ geo: box(0.30, wheelR * 1.22, 0.075), rx: a + da });
    }
    const hubGeo = mergeParts(spokeParts);
    const discGeo = mergeParts([{ geo: cyl(wheelR * 0.52, wheelR * 0.52, 0.30, 20), rz: Math.PI / 2 }]); // disco de freio
    const discMat = new THREE.MeshStandardMaterial({ color: 0x8f959c, metalness: 0.9, roughness: 0.38 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0x9e2b25, roughness: 0.5 });
    for (const [wx, wz, front] of [[-0.84, -1.42, 1], [0.84, -1.42, 1], [-0.84, 1.42, 0], [0.84, 1.42, 0]]) {
      const steerG = new THREE.Group(); steerG.position.set(wx * (W / 1.86), wheelR, wz);
      const spinG = new THREE.Group();
      const tire = new THREE.Mesh(wheelGeo, tireMat); tire.castShadow = true;
      const disc = new THREE.Mesh(discGeo, discMat); spinG.add(disc);
      const caliper = new THREE.Mesh(box(0.32, wheelR * 0.42, wheelR * 0.30), caliperMat);
      caliper.position.set(0, wheelR * 0.30, wheelR * 0.34); steerG.add(caliper); // pinça fixa (não gira)
      const gold = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 1, roughness: 0.28, envMap, envMapIntensity: 1.3 }); gold.userData.reflective = true;
      const hub = new THREE.Mesh(hubGeo, cust.wheels === 1 ? dark : cust.wheels === 2 ? accent : cust.wheels === 3 ? gold : chrome);
      spinG.add(tire); spinG.add(hub); steerG.add(spinG);
      group.add(steerG);
      wheels.push({ steerG, spinG, front: !!front });
    }
    // chamas de nitro (cones aditivos, escondidas sem nitro)
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x9ac4d8, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false });
    const flames = [];
    for (const ox of [-0.43, 0.43]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.15, 10), flameMat);
      f.rotation.x = Math.PI / 2; f.position.set(ox, 0.30, L + 0.72); f.visible = false;
      group.add(f); flames.push(f);
    }
    // sombra de contato (reforça o shadow map)
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.6, shape.len + 0.9),
      new THREE.MeshBasicMaterial({ map: radialTex('rgba(0,0,0,.42)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false })); // oclusão de contato suave
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03;
    group.add(blob);
    let partCount = 0, vertexCount = 0;
    group.traverse(o => { if (o.isMesh) { partCount++; if (o.geometry && o.geometry.attributes.position) vertexCount += o.geometry.attributes.position.count; } });
    group.userData = { wheels, flames, paint, glass, ledRed, len: shape.len, clearcoat: paint.userData.clearcoat || 0, partCount, vertexCount, kind: shape.kind };
    return group;
  }
  // ---------- v13.0 trânsito variado (modelos próprios, cores reais) ----------
  const TRAFFIC_KINDS = ['hatch', 'sedan', 'suv', 'pickup', 'hatch', 'sedan', 'suv', 'truck', 'sedan', 'bus'];
  function buildTrafficCar(kind, colorHex) {
    const group = new THREE.Group();
    const paint = paintMaterial(colorHex, '#888888');
    const glass = glassMaterial();
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.35, roughness: 0.75 });
    const chrome = chromeMaterial();
    const ledRed = new THREE.MeshStandardMaterial({ color: 0x3a0d12, emissive: 0xc81e2e, emissiveIntensity: 1.5 });
    const ledWhite = new THREE.MeshStandardMaterial({ color: 0x2a2e33, emissive: 0xf4ecd8, emissiveIntensity: 1.6 });
    const dims = {
      hatch: { len: 4.05, w: 1.76, bodyH: 0.72, cabH: 0.62, cabZ: 0.18, wheelR: 0.32 },
      sedan: { len: 4.70, w: 1.82, bodyH: 0.70, cabH: 0.56, cabZ: 0.05, wheelR: 0.34 },
      suv: { len: 4.65, w: 1.92, bodyH: 0.92, cabH: 0.72, cabZ: 0.12, wheelR: 0.40 },
      pickup: { len: 5.05, w: 1.90, bodyH: 0.88, cabH: 0.66, cabZ: -0.85, wheelR: 0.40 },
      truck: { len: 6.60, w: 2.30, bodyH: 1.05, cabH: 1.25, cabZ: -2.05, wheelR: 0.48 },
      bus: { len: 8.60, w: 2.45, bodyH: 2.55, cabH: 0, cabZ: 0, wheelR: 0.50 },
    }[kind] || { len: 4.4, w: 1.8, bodyH: 0.72, cabH: 0.58, cabZ: 0.1, wheelR: 0.34 };
    const L = dims.len / 2, W = dims.w;
    const paintParts = [], darkParts = [], glassParts = [];
    if (kind === 'bus') {
      paintParts.push({ geo: box(W, dims.bodyH, dims.len), y: 0.55 + dims.bodyH / 2 });
      paintParts.push({ geo: box(W * 0.96, 0.34, dims.len * 0.98), y: 0.55 + dims.bodyH + 0.12 }); // teto arredondado aprox.
      glassParts.push({ geo: box(W * 1.01, 0.85, dims.len * 0.88), y: 2.45 });                    // faixa de janelas
      glassParts.push({ geo: box(W * 0.92, 1.05, 0.08), y: 2.30, z: -L - 0.01 });                  // para-brisa
      darkParts.push({ geo: box(W * 0.98, 0.42, 0.18), y: 0.52, z: -L });                         // para-choque
      darkParts.push({ geo: box(W * 0.98, 0.42, 0.18), y: 0.52, z: L });
      for (let i = 0; i < 6; i++) darkParts.push({ geo: box(0.06, 0.9, 0.08), x: W / 2 + 0.01, y: 2.45, z: -L + 0.9 + i * (dims.len - 1.8) / 5 });
    } else if (kind === 'truck') {
      paintParts.push({ geo: box(W * 0.94, 1.55, 1.75), y: 1.55, z: -L + 0.95 });                  // cabine
      glassParts.push({ geo: box(W * 0.88, 0.72, 0.08), y: 1.95, z: -L + 0.06 });
      glassParts.push({ geo: box(0.06, 0.62, 1.1), x: W * 0.475, y: 1.95, z: -L + 0.95 });
      glassParts.push({ geo: box(0.06, 0.62, 1.1), x: -W * 0.475, y: 1.95, z: -L + 0.95 });
      darkParts.push({ geo: box(W * 0.96, 0.5, 0.22), y: 0.62, z: -L + 0.02 });
      const cargo = new THREE.Mesh(box(W, 2.25, dims.len - 2.15),
        new THREE.MeshStandardMaterial({ color: 0xdfe3e6, roughness: 0.72, metalness: 0.12 }));
      cargo.position.set(0, 1.85, L - (dims.len - 2.15) / 2 + 0.12); cargo.castShadow = true; group.add(cargo);
      for (let i = 0; i < 7; i++) darkParts.push({ geo: box(W * 1.005, 2.0, 0.05), y: 1.85, z: -L + 2.3 + i * 0.62 }); // nervuras do baú
    } else {
      const shape = { len: dims.len, cab: dims.bodyH + dims.cabH - 0.38, suv: kind === 'suv' || kind === 'pickup' ? 0.22 : 0.05, kind };
      paintParts.push({ geo: bodyGeometry(shape, W - 0.18, false), y: shape.suv });
      glassParts.push({ geo: bodyGeometry(shape, W - 0.46, true), y: shape.suv, z: dims.cabZ });
      paintParts.push({ geo: box(W - 0.58, 0.06, L * 0.8), y: shape.cab + 0.40 + shape.suv, z: dims.cabZ - L * 0.02 });
      if (kind === 'pickup') { // caçamba aberta com paredes e tampa
        darkParts.push({ geo: box(W * 0.86, 0.10, 1.85), y: 0.98, z: L - 1.05 });
        paintParts.push({ geo: box(0.09, 0.52, 1.95), x: W / 2 - 0.05, y: 1.12, z: L - 1.05 });
        paintParts.push({ geo: box(0.09, 0.52, 1.95), x: -W / 2 + 0.05, y: 1.12, z: L - 1.05 });
        paintParts.push({ geo: box(W * 0.94, 0.52, 0.09), y: 1.12, z: L - 0.06 });
      }
      darkParts.push({ geo: box(W * 0.62, 0.20, 0.07), y: 0.42 + shape.suv, z: -L - 0.02 }); // grade
    }
    for (const sd of [-1, 1]) { // espelhos + maçanetas
      darkParts.push({ geo: box(0.09, 0.16, 0.26), x: sd * (W / 2 + 0.13), y: kind === 'bus' || kind === 'truck' ? 2.15 : dims.bodyH + 0.42, z: kind === 'bus' ? -L + 0.3 : dims.cabZ - L * 0.42 });
      if (kind !== 'bus' && kind !== 'truck') darkParts.push({ geo: box(0.04, 0.04, 0.22), x: sd * (W / 2 + 0.03), y: dims.bodyH + 0.06, z: dims.cabZ + 0.35 });
    }
    const paintMesh = new THREE.Mesh(mergeParts(paintParts), paint); paintMesh.castShadow = true; group.add(paintMesh);
    if (glassParts.length) group.add(new THREE.Mesh(mergeParts(glassParts), glass));
    if (darkParts.length) group.add(new THREE.Mesh(mergeParts(darkParts), dark));
    const headY = kind === 'bus' ? 1.05 : kind === 'truck' ? 0.95 : 0.56;
    group.add(new THREE.Mesh(mergeParts([-1, 1].map(sd => ({ geo: box(0.44, 0.14, 0.06), x: sd * W * 0.32, y: headY, z: -L - 0.02 }))), ledWhite));
    group.add(new THREE.Mesh(mergeParts([-1, 1].map(sd => ({ geo: box(0.40, 0.16, 0.06), x: sd * W * 0.33, y: headY + 0.08, z: L + 0.02 }))), ledRed));
    group.add(new THREE.Mesh(mergeParts([{ geo: box(W * 0.24, 0.13, 0.03), y: headY - 0.12, z: L + 0.03 }]),
      new THREE.MeshStandardMaterial({ color: 0xe8eaec, roughness: 0.5 }))); // placa
    // rodas com pneu/aro simples mas completos
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.92 });
    const wheelR = dims.wheelR;
    const tireGeo = mergeParts([
      { geo: new THREE.TorusGeometry(wheelR * 0.80, wheelR * 0.235, 10, 24), ry: Math.PI / 2 },
      { geo: cyl(wheelR * 0.84, wheelR * 0.84, 0.22, 20), rz: Math.PI / 2 },
    ]);
    const hubGeo = mergeParts([
      { geo: cyl(wheelR * 0.52, wheelR * 0.52, 0.26, 18), rz: Math.PI / 2 },
      { geo: box(0.28, wheelR * 1.05, 0.07) }, { geo: box(0.28, wheelR * 1.05, 0.07), rx: Math.PI / 3 },
      { geo: box(0.28, wheelR * 1.05, 0.07), rx: -Math.PI / 3 },
    ]);
    const wheels = [];
    const wz = kind === 'bus' ? L - 1.55 : kind === 'truck' ? L - 1.25 : 1.42 * (dims.len / 4.6);
    const wzF = kind === 'bus' ? -L + 1.55 : kind === 'truck' ? -L + 0.95 : -1.42 * (dims.len / 4.6);
    for (const [wx, wzz, front] of [[-W / 2 + 0.12, wzF, 1], [W / 2 - 0.12, wzF, 1], [-W / 2 + 0.12, wz, 0], [W / 2 - 0.12, wz, 0]]) {
      const steerG = new THREE.Group(); steerG.position.set(wx, wheelR, wzz);
      const spinG = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, tireMat); tire.castShadow = true;
      spinG.add(tire); spinG.add(new THREE.Mesh(hubGeo, chrome));
      steerG.add(spinG); group.add(steerG);
      wheels.push({ steerG, spinG, front: !!front });
    }
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.7, dims.len + 0.8),
      new THREE.MeshBasicMaterial({ map: radialTex('rgba(0,0,0,.40)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; group.add(blob);
    let partCount = 0, vertexCount = 0;
    group.traverse(o => { if (o.isMesh) { partCount++; if (o.geometry && o.geometry.attributes.position) vertexCount += o.geometry.attributes.position.count; } });
    group.userData = { wheels, flames: [], paint, glass, ledRed, len: dims.len, clearcoat: paint.userData.clearcoat || 0, partCount, vertexCount, kind };
    return group;
  }

  function disposeGroup(group) {
    group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (o.material.map && o.material.map.isCanvasTexture && !(o.material.map.userData && o.material.map.userData.cached)) o.material.map.dispose(); o.material.dispose(); }
    });
  }

  // ---------- clima e atmosfera dinâmicos (v10.0) ----------
  // Hora do dia evolui devagar durante a corrida; umidade/temperatura/chuva
  // alteram névoa, brilho do asfalto molhado, nuvens e iluminação global.
  const CLIMATE = {
    cidade:    { hour: 10.4, temp: 27, humidity: 0.52, rain: 0.16, label: 'Ensolarado' },
    costa:     { hour: 11.2, temp: 29, humidity: 0.68, rain: 0.10, label: 'Brisa do mar' },
    neon:      { hour: 21.6, temp: 23, humidity: 0.78, rain: 0.30, label: 'Noite úmida' },
    mossoro:   { hour: 15.2, temp: 36, humidity: 0.34, rain: 0.03, label: 'Sol forte do sertão' },
    barcelona: { hour: 12.6, temp: 26, humidity: 0.60, rain: 0.12, label: 'Mediterrâneo' },
    monaco:    { hour: 14.1, temp: 25, humidity: 0.64, rain: 0.18, label: 'Riviera' },
    canberra:  { hour: 10.8, temp: 22, humidity: 0.48, rain: 0.14, label: 'Céu amplo' },
  };
  function initWeather(map) {
    const c = CLIMATE[map] || CLIMATE.cidade;
    weather = {
      map, hour: c.hour, temp: c.temp, humidity: c.humidity, label: c.label,
      rainBase: c.rain, rain: 0, cloudCover: 0.35 + c.humidity * 0.4,
      wet: 0, daylight: 1, phase: hash(map.length * 37 + c.hour) * 20,
    };
    raceClock = 0; tunnelExitAt = -99;
    const theme = THEMES[map] || THEMES.cidade;
    exposureCur = theme.exposure; exposureTarget = theme.exposure;
    return weather;
  }
  // Avança o clima; devolve fatores pra iluminação/névoa/asfalto.
  function stepWeather(dt, map, theme) {
    if (!weather || weather.map !== map) initWeather(map);
    const w = weather, k = preset().weather;
    raceClock += dt;
    if (k > 0) {
      w.hour = (w.hour + dt * 0.008 * k) % 24; // ~1h de relógio a cada 2min de corrida
      const cycle = 0.5 + 0.5 * Math.sin(raceClock * 0.045 + w.phase);
      const rainTarget = k * clamp((cycle - 0.62) * 2.6, 0, 1) * (w.rainBase * 3.2);
      w.rain = lerp(w.rain, clamp(rainTarget, 0, 0.85), Math.min(1, dt * 0.25));
      w.humidity = clamp(w.humidity + (w.rain * 0.35 - 0.012) * dt * 0.12, 0.22, 0.96);
      w.temp = lerp(w.temp, (CLIMATE[map] || CLIMATE.cidade).temp - w.rain * 4.5 + Math.sin((w.hour - 9) / 24 * 6.283) * 2.2, Math.min(1, dt * 0.05));
      w.cloudCover = clamp(0.25 + w.humidity * 0.55 + w.rain * 0.45 + Math.sin(raceClock * 0.03 + w.phase) * 0.12, 0.12, 1);
    } else { w.rain = 0; }
    // luz do dia pela hora (neon fica noite; os demais variam sem escurecer demais)
    const sunCurve = Math.sin((w.hour - 6) / 12 * Math.PI);
    w.daylight = map === 'neon' ? 0.18 : clamp(0.55 + sunCurve * 0.55, 0.45, 1.08);
    w.wet = clamp(theme.wet + w.rain * 0.75 + Math.max(0, w.humidity - 0.72) * 0.5, 0, 1);
    return w;
  }
  function sunDirFor(map, theme) {
    const base = new THREE.Vector3(...theme.sunDir).normalize();
    if (!weather || preset().weather === 0 || map === 'neon') return base;
    const ang = (weather.hour - 12) * 0.055; // sol anda devagar pelo céu
    const cos = Math.cos(ang), sin = Math.sin(ang);
    return new THREE.Vector3(base.x * cos - base.z * sin, Math.max(0.28, base.y - Math.abs(weather.hour - 12.5) * 0.018), base.x * sin + base.z * cos).normalize();
  }
  // Exposição adaptativa (pupila): clareia dentro do túnel, fecha rápido ao
  // sair pra luz e reabre devagar; chuva/nuvem escurecem, sol forte fecha.
  function stepExposure(dt, map, theme, lapPos) {
    const w = weather || initWeather(map);
    const inTunnel = map === 'monaco' && lapPos >= 1752 && lapPos <= 2072;
    if (inTunnel) tunnelExitAt = raceClock;
    const justExited = map === 'monaco' && !inTunnel && raceClock - tunnelExitAt < 1.6 && tunnelExitAt > 0;
    let target = theme.exposure * (0.92 + w.daylight * 0.10) * (1 - w.rain * 0.10) * (1 - w.cloudCover * 0.05);
    if (inTunnel) target = theme.exposure * 1.34;          // pupila abre no escuro
    else if (justExited) target = theme.exposure * 0.68;   // ofuscamento na saída
    exposureTarget = target;
    const rate = target < exposureCur ? 3.2 : 1.15;        // fecha rápido, abre devagar
    exposureCur = lerp(exposureCur, target, Math.min(1, dt * rate));
    if (renderer) renderer.toneMappingExposure = exposureCur;
    return { inTunnel, justExited };
  }

  // ---------- mundo ----------
  const THEMES = { // v12 céu/luz naturais de foto (azul real, brancos neutros)
    cidade: { skyTop: '#4a7cae', skyMid: '#9dbfd6', horizon: '#dfe7ea', fog: 0xd8e2e6, fogNear: 150, fogFar: 760,
      sun: 0xfff6e8, sunI: 1.45, hemiSky: 0xc4d8e6, hemiGround: 0x8a8074, hemiI: 0.68, exposure: 1.00,
      sunDir: [0.55, 0.85, -0.35], wet: 0.38, buildingH: [15, 46], setback: 4.5 },
    costa: { skyTop: '#4d8ab4', skyMid: '#a8cadd', horizon: '#e6ecea', fog: 0xdce8ea, fogNear: 170, fogFar: 840,
      sun: 0xfff8ec, sunI: 1.52, hemiSky: 0xcfe0ea, hemiGround: 0x9a9078, hemiI: 0.76, exposure: 1.01,
      sunDir: [0.65, 1.0, -0.25], wet: 0.06, buildingH: [8, 24], setback: 9 },
    neon: { skyTop: '#0c1018', skyMid: '#1c2432', horizon: '#3c4148', fog: 0x232830, fogNear: 95, fogFar: 580,
      sun: 0xd8e2ee, sunI: 0.42, hemiSky: 0x46536a, hemiGround: 0x22201e, hemiI: 0.52, exposure: 1.08,
      sunDir: [-0.5, 0.8, -0.3], wet: 0.92, buildingH: [18, 56], setback: 4.5 },
    mossoro: { skyTop: '#4a86b8', skyMid: '#a4c6da', horizon: '#e8e2d2', fog: 0xe2dbc8, fogNear: 180, fogFar: 860,
      sun: 0xfff4e0, sunI: 1.62, hemiSky: 0xcfe0ea, hemiGround: 0xa89474, hemiI: 0.80, exposure: 1.02,
      sunDir: [0.7, 1.05, -0.2], wet: 0.02, buildingH: [6, 20], setback: 6.5 },
    barcelona: { skyTop: '#4d84b0', skyMid: '#a6c4d6', horizon: '#e4e8e2', fog: 0xdde6e4, fogNear: 160, fogFar: 800,
      sun: 0xfff6e4, sunI: 1.48, hemiSky: 0xc6d8e4, hemiGround: 0x8a7e6c, hemiI: 0.72, exposure: 1.00,
      sunDir: [0.6, 0.9, -0.3], wet: 0.08, buildingH: [16, 34], setback: 4.0 },
    monaco: { skyTop: '#4d88b2', skyMid: '#a8c8da', horizon: '#e4eaea', fog: 0xdce6e8, fogNear: 130, fogFar: 680,
      sun: 0xfff8ea, sunI: 1.52, hemiSky: 0xcfe0ea, hemiGround: 0x7e786c, hemiI: 0.74, exposure: 1.01,
      sunDir: [0.55, 0.95, -0.28], wet: 0.12, buildingH: [24, 62], setback: 1.6 },
    canberra: { skyTop: '#4d8cb6', skyMid: '#aecddd', horizon: '#e8ede4', fog: 0xe0e8e0, fogNear: 190, fogFar: 920,
      sun: 0xfff9ec, sunI: 1.56, hemiSky: 0xd2e2ec, hemiGround: 0x74866a, hemiI: 0.78, exposure: 1.02,
      sunDir: [-0.6, 1.0, -0.25], wet: 0.04, buildingH: [7, 22], setback: 11 },
  };
  const SEA_MAPS = ['costa', 'barcelona', 'monaco', 'canberra']; // mar/lago à direita
  function trackFrame(state, s, laneUnits) {
    const pt = state.trackPoint(s, {});
    const rightX = Math.cos(pt.h), rightZ = Math.sin(pt.h);
    const off = (laneUnits || 0) * LANE_M;
    return {
      x: pt.x + rightX * off, z: -pt.y + rightZ * off, y: elevAt(s),
      h: pt.h, rightX, rightZ, fwdX: Math.sin(pt.h), fwdZ: -Math.cos(pt.h),
    };
  }
  function ribbon(state, offA, offB, yOff, mat, vRepeat, colorFn, opts) {
    const step = 6;
    const s0 = opts && opts.s0 !== undefined ? opts.s0 : -120;
    const s1 = opts && opts.s1 !== undefined ? opts.s1 : state.raceLength + 120;
    const uvOff = (opts && opts.uvOff) || 0, uvScale = (opts && opts.uvScale) || 1;
    const n = Math.max(1, Math.ceil((s1 - s0) / step));
    const pos = [], nor = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const s = s0 + i * step;
      const pt = state.trackPoint(clamp(s, 0, state.raceLength), {});
      // fora do traçado (antes da largada/depois da chegada): extrapola reto
      let cx = pt.x, cz = -pt.y;
      if (s < 0) { cx += Math.sin(pt.h) * s; cz += -Math.cos(pt.h) * s; }
      if (s > state.raceLength) { const d = s - state.raceLength; cx += Math.sin(pt.h) * d; cz += -Math.cos(pt.h) * d; }
      const rx = Math.cos(pt.h), rz = Math.sin(pt.h), y = elevAt(clamp(s, 0, state.raceLength)) + yOff;
      pos.push(cx + rx * offA, y, cz + rz * offA, cx + rx * offB, y, cz + rz * offB);
      nor.push(0, 1, 0, 0, 1, 0);
      uv.push(0, s / vRepeat * uvScale + uvOff, 1, s / vRepeat * uvScale + uvOff);
      if (colorFn) { const c = colorFn(i); col.push(c[0], c[1], c[2], c[0], c[1], c[2]); }
      if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    if (colorFn) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }
  function buildWorld(stateIn) {
    // v9.0: cenário de UMA volta (4200 m); a 2ª volta reusa o mesmo mundo —
    // posições da corrida são mapeadas pelo traçado repetido (trackPoint).
    const state = Object.assign({}, stateIn, { raceLength: stateIn.lapLength || stateIn.raceLength });
    const map = state.map, theme = THEMES[map] || THEMES.cidade;
    if (scene) { scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { for (const k of ['map','normalMap','roughnessMap','emissiveMap']) if (m[k] && !(m[k].userData && m[k].userData.cached)) m[k].dispose(); m.dispose(); }); } }); }
    scene = new THREE.Scene();
    initWeather(map);
    scene.fog = new THREE.Fog(theme.fog, theme.fogNear, theme.fogFar * preset().fogFar);
    envMap = makeEnvMap(map);
    glowTex = radialTex('rgba(255,240,200,1)', 'rgba(255,240,200,0)');
    streakTex = makeTex(64, 256, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(255,255,255,.85)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      const side = g.createLinearGradient(0, 0, w, 0);
      side.addColorStop(0, 'rgba(0,0,0,1)'); side.addColorStop(0.5, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = side; g.fillRect(0, 0, w, h);
    });

    // céu em cúpula com gradiente + brilho do sol/lua
    skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color(theme.skyTop) }, mid: { value: new THREE.Color(theme.skyMid) },
        hor: { value: new THREE.Color(theme.horizon) },
        sunDir: { value: new THREE.Vector3(...theme.sunDir).normalize() },
        sunCol: { value: new THREE.Color(map === 'neon' ? '#d8e2ee' : '#fff6e2') },
      },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vDir; uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol;
        void main(){ float y = clamp(vDir.y, -0.08, 1.0);
          vec3 c = y < 0.18 ? mix(hor, mid, smoothstep(0.0, 0.18, y)) : mix(mid, top, smoothstep(0.18, 0.75, y));
          float d = max(dot(normalize(vDir), sunDir), 0.0);
          c += sunCol * (pow(d, 900.0) * 1.9 + pow(d, 90.0) * 0.34 + pow(d, 10.0) * 0.10); // v12 halo físico do sol, sem estourar
          gl_FragColor = vec4(c, 1.0); }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 14), skyMat);
    sky.frustumCulled = false;
    scene.add(sky);
    scene.userData.sky = sky;

    hemiLight = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.hemiI);
    scene.add(hemiLight);
    sunLight = new THREE.DirectionalLight(theme.sun, theme.sunI);
    sunLight.castShadow = preset().shadow > 0;
    const coarse = matchMedia('(pointer:coarse)').matches;
    const shadowSize = Math.min(preset().shadow || 1024, coarse ? 2048 : 4096);
    sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    sunLight.shadow.camera.left = -70; sunLight.shadow.camera.right = 70;
    sunLight.shadow.camera.top = 70; sunLight.shadow.camera.bottom = -70;
    sunLight.shadow.camera.near = 10; sunLight.shadow.camera.far = 320;
    sunLight.shadow.bias = -0.0004; sunLight.shadow.normalBias = 0.6; sunLight.shadow.radius = 4; // v12 sombra suave e longa
    scene.add(sunLight); scene.add(sunLight.target);
    neonFill1 = neonFill2 = null;
    if (map === 'neon') { // preenchimento rosa/ciano da cidade
      neonFill1 = new THREE.PointLight(0xd8b088, 0.45, 90); scene.add(neonFill1);
      neonFill2 = new THREE.PointLight(0x9ab8cc, 0.45, 90); scene.add(neonFill2);
    }
    renderer.toneMappingExposure = theme.exposure;

    // pista larga + calçadas + zebras + chão — v13 materiais PBR (cor +
    // normal + rugosidade) em trechos com variante/offset/escala próprios,
    // pra repetição da textura não ficar óbvia ao longo dos 4,2 km.
    const roadMats = [0, 1, 2].map(v => {
      const set = pbrSet('asphalt', map, v);
      const m = new THREE.MeshStandardMaterial({
        map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: lerp(0.92, 0.34, theme.wet), metalness: 0.0,
        envMap, envMapIntensity: lerp(0.32, 1.05, theme.wet) * preset().env,
      });
      m.userData.pbr = set;
      return m;
    });
    roadMatRef = roadMats[0];
    scene.userData.roadMats = roadMats;
    const segLen = 348;
    for (let s0 = -120, seg = 0; s0 < state.raceLength + 120; s0 += segLen, seg++) {
      scene.add(ribbon(state, -ROAD_HALF, ROAD_HALF, 0, roadMats[seg % 3], 24, null,
        { s0, s1: Math.min(s0 + segLen, state.raceLength + 120), uvOff: hash(seg * 17 + 3) * 7, uvScale: 0.92 + hash(seg * 29) * 0.16 }));
    }
    const walkSet = pbrSet('sidewalk', map, 0);
    const walkMat = new THREE.MeshStandardMaterial({
      map: walkSet.map, normalMap: walkSet.normalMap, roughnessMap: walkSet.roughnessMap,
      normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.96, metalness: 0.0,
      envMap, envMapIntensity: 0.28 * preset().env,
    });
    scene.add(ribbon(state, -ROAD_HALF - 3.4, -ROAD_HALF, 0.14, walkMat, 8, null, { uvOff: 0.37 }));
    scene.add(ribbon(state, ROAD_HALF, ROAD_HALF + 3.4, 0.14, walkMat, 8, null, { uvOff: 2.11 }));
    const curbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    const curbCol = i => {
      if (map === 'neon') return i % 2 ? [0.62, 0.16, 0.16] : [0.88, 0.88, 0.86];
      return i % 2 ? [0.66, 0.18, 0.16] : [0.90, 0.90, 0.88]; // zebra gasta, cores de rua real
    };
    scene.add(ribbon(state, -ROAD_HALF - 0.55, -ROAD_HALF, 0.05, curbMat, 6, curbCol));
    scene.add(ribbon(state, ROAD_HALF, ROAD_HALF + 0.55, 0.05, curbMat, 6, curbCol));
    const groundSet = pbrSet('ground', map, 0);
    groundSet.map.repeat.set(30, 1); groundSet.normalMap.repeat.set(30, 1); groundSet.roughnessMap.repeat.set(30, 1);
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundSet.map, normalMap: groundSet.normalMap, roughnessMap: groundSet.roughnessMap,
      normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1,
    });
    scene.add(ribbon(state, -190, -ROAD_HALF - 3.4, -0.06, groundMat, 26));
    if (SEA_MAPS.includes(map)) {
      const sandMat = new THREE.MeshStandardMaterial({ color: map === 'costa' ? 0xdcc9a4 : map === 'canberra' ? 0x7d9a5c : 0x9aa0a4, roughness: 1 });
      scene.add(ribbon(state, ROAD_HALF + 3.4, ROAD_HALF + 26, -0.04, sandMat, 26));
      const seaTex = makeTex(256, 256, (g, w, h) => { // ondulação natural da água
        g.fillStyle = map === 'canberra' ? '#3d6d8c' : '#2e6d94'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 240; i++) {
          g.strokeStyle = `rgba(220,236,244,${0.05 + Math.random() * 0.16})`; g.lineWidth = 1 + Math.random() * 1.6;
          const x = Math.random() * w, y = Math.random() * h, len = 14 + Math.random() * 46;
          g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + len / 2, y - 2.5, x + len, y); g.stroke();
        }
        noiseOver(g, w, h, 900, 0.05, true);
      }, { repeat: true });
      const seaMat = new THREE.MeshStandardMaterial({
        map: seaTex, normalMap: waterNormalTex(), normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.08, metalness: 0.0, envMap, envMapIntensity: 1.45, // glitter path: sol cintilando na água
      });
      seaMatRef = seaMat;
      const sea = ribbon(state, ROAD_HALF + 26, ROAD_HALF + 320, -0.55, seaMat, 60);
      sea.receiveShadow = false;
      scene.add(sea);
    } else {
      seaMatRef = null;
      scene.add(ribbon(state, ROAD_HALF + 3.4, 190, -0.06, groundMat, 26));
    }
    // linha de largada/chegada quadriculada no chão
    const chkMat = new THREE.MeshBasicMaterial({ map: checkerTex() });
    chkMat.map.repeat.set(6, 1);
    for (const sAt of [0, state.raceLength]) {
      const f = trackFrame(state, sAt, 0);
      const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 2.6), chkMat);
      line.rotation.x = -Math.PI / 2; line.rotation.z = f.h;
      line.position.set(f.x, f.y + 0.03, f.z);
      scene.add(line);
    }

    buildScenery(state, map, theme);
    buildGantries(state, map);
    buildPools(state, map);

    // nuvens + montanhas + estrelas (seguem o jogador)
    cloudGroup = new THREE.Group();
    cloudLayer2 = new THREE.Group();
    const cTex = cloudTex();
    const cloudLayers = preset().weather > 0 ? 2 : 1; // Básico: 1 camada leve
    for (let layer = 0; layer < cloudLayers; layer++) {
      const group = layer === 0 ? cloudGroup : cloudLayer2;
      const count = Math.round(preset().clouds * (layer === 0 ? 0.62 : 0.38));
      for (let i = 0; i < count; i++) {
        // cada nuvem = aglomerado de sprites (volume aproximado, v10.0)
        const ang = hash(i * 13 + layer * 71) * Math.PI * 2, rad = 340 + hash(i * 29 + layer) * 340;
        const cx = Math.cos(ang) * rad, cy = (layer === 0 ? 95 : 150) + hash(i * 17) * 110, cz = Math.sin(ang) * rad;
        const puffs = preset().weather > 0 ? 3 : 1;
        for (let j = 0; j < puffs; j++) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({
            map: cTex, transparent: true, depthWrite: false, fog: false,
            opacity: map === 'neon' ? 0.10 : (0.26 + hash(i * 7 + j) * 0.26) * (layer === 0 ? 1 : 0.7),
            color: map === 'neon' ? 0x565e6a : layer === 0 ? 0xf4f6f7 : 0xdde4e8,
          }));
          sp.position.set(cx + (hash(i * 31 + j * 7) - 0.5) * 90, cy + (hash(i * 19 + j) - 0.5) * 26, cz + (hash(i * 23 + j * 3) - 0.5) * 90);
          const sc = (120 + hash(i * 3 + j) * 170) * (layer === 0 ? 1 : 1.35);
          sp.scale.set(sc, sc * 0.42, 1);
          sp.userData.baseOpacity = sp.material.opacity;
          group.add(sp);
        }
      }
      scene.add(group);
    }
    mountainGroup = new THREE.Group();
    const rockSet = pbrSet('rock', map, 0);
    rockSet.map.repeat.set(4, 2); rockSet.normalMap.repeat.set(4, 2); rockSet.roughnessMap.repeat.set(4, 2);
    const mMat = new THREE.MeshStandardMaterial({
      map: rockSet.map, normalMap: rockSet.normalMap, roughnessMap: rockSet.roughnessMap,
      color: ({ costa: 0x9db8a2, canberra: 0x9db8a2, mossoro: 0xc4b08c, barcelona: 0xaebfcc, monaco: 0xaebfcc, neon: 0x4a505c })[map] || 0xaebfcc,
      roughness: 1, flatShading: true, fog: true,
    }); // rocha com textura + perspectiva aérea (névoa clareia com a distância)
    for (let i = 0; i < 16; i++) {
      const ang = i / 16 * Math.PI * 2 + hash(i * 7) * 0.3;
      const mH = 90 + hash(i * 5) * 110, mR = 150 + hash(i * 11) * 130;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(mR, mH, preset().detail > 0.6 ? 11 : 7, 3), mMat);
      cone.position.set(Math.cos(ang) * 560, 18, Math.sin(ang) * 560);
      mountainGroup.add(cone);
      if (map !== 'neon' && map !== 'mossoro') { // pico nevado brilhando no sol (v9)
        const cap = new THREE.Mesh(new THREE.ConeGeometry(mR * 0.34, mH * 0.34, 7),
          new THREE.MeshBasicMaterial({ color: 0xe8ecee, fog: true }));
        cap.position.set(cone.position.x, 18 + mH * 0.33, cone.position.z);
        mountainGroup.add(cap);
      }
    }
    scene.add(mountainGroup);
    if (map === 'neon') {
      const n = 700, posArr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const ang = hash(i * 3) * Math.PI * 2, y = 0.12 + hash(i * 7) * 0.85;
        const r = 820 * Math.sqrt(Math.max(0, 1 - y * y));
        posArr.set([Math.cos(ang) * r, y * 820, Math.sin(ang) * r], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xdfe9ff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9 }));
      stars.frustumCulled = false;
      scene.add(stars);
    } else stars = null;
    sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, transparent: true, depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending, opacity: map === 'neon' ? 0.38 : 0.62,
      color: map === 'neon' ? 0xd8e2ee : 0xfff4dc,
    }));
    sunSprite.userData.baseOpacity = sunSprite.material.opacity;
    sunSprite.scale.set(280, 280, 1);
    scene.add(sunSprite);

    buildParticles();
    for (const slot of rivalCars.values()) disposeGroup(slot.group);
    rivalCars.clear();
    if (playerCar) { disposeGroup(playerCar); playerCar = null; }
    camPos.init = false;
    builtMap = map;
    playerKey = ''; // força reconstruir carros com o novo envMap
    for (const rc of rivalCars.values()) rc.key = '';
    trafficPool.forEach(t => t.key = '');
  }

  function buildScenery(state, map, theme) {
    const dummy = new THREE.Object3D();
    // prédios instanciados por variante de fachada — sempre FORA da pista:
    // centro recuado pela metade da profundidade + calçada + folga.
    const perVariant = [[], [], [], [], [], []];
    const signSpots = [];
    for (let s = -60; s < state.raceLength + 160; s += 27) {
      for (const side of [-1, 1]) {
        const seed = Math.floor(s / 27) * 31 + (side > 0 ? 7 : 0) + (map === 'costa' ? 500 : map === 'neon' ? 900 : 0);
        const roll = hash(seed);
        if (SEA_MAPS.includes(map) && side > 0) continue;      // mar/lago à direita
        if (roll < 0.16 / preset().detail) continue;           // esquina/respiro (densidade do preset)
        const depth = 13 + hash(seed + 1) * 8;
        const width = 17 + hash(seed + 2) * 9;
        const height = lerp(theme.buildingH[0], theme.buildingH[1], Math.pow(hash(seed + 3), 1.4));
        const off = ROAD_HALF + 3.4 + theme.setback + depth / 2;
        const f = trackFrame(state, clamp(s, 0, state.raceLength), side * off / LANE_M);
        perVariant[Math.floor(hash(seed + 4) * 6)].push({ x: f.x, z: f.z, y: f.y, h: f.h, width, depth, height, side });
        if ((map !== 'costa') && hash(seed + 5) < 0.30)
          signSpots.push({ s, side, off: ROAD_HALF + 4.6, y: 7 + hash(seed + 6) * 7, seed });
      }
    }
    const roofSet = pbrSet('roof', map, 0);
    const roofMat = new THREE.MeshStandardMaterial({
      map: roofSet.map, normalMap: roofSet.normalMap, roughnessMap: roofSet.roughnessMap, roughness: 0.97,
    });
    perVariant.forEach((list, variant) => {
      if (!list.length) return;
      const fSet = pbrSet('facade', map, variant);
      const facade = new THREE.MeshStandardMaterial({
        map: fSet.map, normalMap: fSet.normalMap, roughnessMap: fSet.roughnessMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.94, metalness: 0.0, envMap, envMapIntensity: 0.34 * preset().env,
        emissive: map === 'neon' ? 0xffffff : 0x000000, emissiveIntensity: map === 'neon' ? 0.30 : 0,
        emissiveMap: map === 'neon' ? fSet.map : null,
      });
      const mesh = new THREE.InstancedMesh(box(1, 1, 1), facade, list.length);
      const roofs = new THREE.InstancedMesh(box(1.04, 0.5, 1.04), roofMat, list.length);
      list.forEach((b, i) => {
        dummy.position.set(b.x, b.y + b.height / 2 - 0.2, b.z);
        dummy.rotation.set(0, -b.h, 0);
        dummy.scale.set(b.depth, b.height, b.width); // profundidade lateral, largura ao longo da pista
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        dummy.position.y = b.y + b.height - 0.05;
        dummy.scale.set(b.depth, 1, b.width);
        dummy.updateMatrix();
        roofs.setMatrixAt(i, dummy.matrix);
      });
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      roofs.frustumCulled = false;
      scene.add(mesh); scene.add(roofs);
    });
    // letreiros neon / placas (sempre na calçada, fora da pista)
    const SIGNS = ({
      neon: [['HOTEL', '#a34a68'], ['BAR', '#4a7d8a'], ['PIZZA', '#b3742e'], ['TEATRO', '#7d5a8a'], ['CAFÉ', '#5d7d4a'], ['MUSEU', '#4a6d8a']],
      mossoro: [['PADARIA', '#b3742e'], ['MERCADO', '#4a7d5e'], ['FARMÁCIA', '#4a7d8a'], ['OFICINA', '#6d5a8a'], ['LANCHONETE', '#a34a68'], ['HOTEL', '#4a6d9e']],
      barcelona: [['CAFÉ', '#b3541e'], ['MERCAT', '#00a676'], ['HOTEL', '#2979ff'], ['TEATRE', '#7c4dff'], ['PIZZA', '#ff7a00'], ['MUSEU', '#00b8d9']],
      monaco: [['CASINO', '#c9a227'], ['HOTEL', '#2979ff'], ['MARINA', '#00b8d9'], ['CAFÉ', '#b3541e'], ['BOUTIQUE', '#ff2e88'], ['PORT', '#00a676']],
      canberra: [['CAFÉ', '#00a676'], ['MUSEUM', '#2979ff'], ['HOTEL', '#ff7a00'], ['LAKE VIEW', '#00b8d9'], ['MARKET', '#7c4dff'], ['GALLERY', '#ff2e88']],
    })[map] || [['HOTEL', '#a34a68'], ['CAFÉ', '#4a7d8a'], ['PIZZA', '#b3742e'], ['MERCADO', '#4a7d5e'], ['CINEMA', '#6d5a8a'], ['FAROL', '#4a6d9e']];
    const signMats = SIGNS.map(([t, c]) => new THREE.MeshBasicMaterial({ map: signTex(t, c), transparent: false }));
    signSpots.slice(0, 90).forEach((spot, i) => {
      const f = trackFrame(state, clamp(spot.s, 0, state.raceLength), spot.side * spot.off / LANE_M);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.0), signMats[i % signMats.length]);
      sign.position.set(f.x, f.y + spot.y, f.z);
      sign.rotation.y = -f.h + (spot.side > 0 ? -Math.PI / 2 : Math.PI / 2);
      scene.add(sign);
    });

    // árvores / palmeiras instanciadas (tronco na calçada, nunca na pista)
    const trunkSpots = [], canopySpots = [], palmSpots = [];
    for (let s = -40; s < state.raceLength + 120; s += 21) {
      for (const side of [-1, 1]) {
        const seed = Math.floor(s / 21) * 41 + (side > 0 ? 13 : 0);
        const roll = hash(seed);
        if (SEA_MAPS.includes(map) && side > 0 && roll < 0.55) { // palmeiras na orla
          palmSpots.push({ s, off: ROAD_HALF + 8 + hash(seed + 1) * 9, seed });
          continue;
        }
        if (roll > Math.min(0.92, ((SEA_MAPS.includes(map) || map === 'mossoro') ? 0.62 : 0.5) * preset().detail)) continue;
        const off = ROAD_HALF + 4.4 + hash(seed + 1) * 1.4; // copa/frondes fora do asfalto
        if (['costa', 'mossoro', 'barcelona', 'monaco'].includes(map)) palmSpots.push({ s, off, seed });
        else { trunkSpots.push({ s, off, side, seed }); canopySpots.push({ s, off, side, seed }); }
      }
    }
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: map === 'neon' ? 0x24382c : map === 'mossoro' ? 0x6d7a44 : map === 'canberra' ? 0x4d7054 : 0x3d6b42, roughness: 1 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: map === 'neon' ? 0x2e4a38 : 0x4d7d4a, roughness: 1 });
    if (trunkSpots.length) {
      const trunks = new THREE.InstancedMesh(cyl(0.14, 0.22, 2.6, 7), trunkMat, trunkSpots.length);
      const canopies = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.9, 1), leafMat, canopySpots.length);
      const canopies2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.35, 1), leafMat2, canopySpots.length);
      const canopies3 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.95, 1), leafMat, canopySpots.length);
      trunkSpots.forEach((t, i) => {
        const f = trackFrame(state, clamp(t.s, 0, state.raceLength), t.side * t.off / LANE_M);
        dummy.rotation.set(0, hash(t.seed) * 3, 0); dummy.scale.set(1, 1, 1);
        dummy.position.set(f.x, f.y + 1.3, f.z); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
        const sc = 0.85 + hash(t.seed + 2) * 0.7;
        dummy.position.set(f.x, f.y + 3.6 * sc, f.z); dummy.scale.set(sc, sc * 1.12, sc); dummy.updateMatrix();
        canopies.setMatrixAt(i, dummy.matrix);
        dummy.position.set(f.x + f.rightX * t.side * 0.8, f.y + 4.5 * sc, f.z + f.rightZ * t.side * 0.8); dummy.scale.set(sc, sc, sc); dummy.updateMatrix();
        canopies2.setMatrixAt(i, dummy.matrix);
        dummy.position.set(f.x - f.rightX * t.side * 0.9, f.y + 3.1 * sc, f.z - f.rightZ * t.side * 0.9); dummy.updateMatrix();
        canopies3.setMatrixAt(i, dummy.matrix); // v13 copa em 3 camadas
      });
      trunks.castShadow = canopies.castShadow = true;
      trunks.frustumCulled = canopies.frustumCulled = canopies2.frustumCulled = false;
      canopies3.frustumCulled = false; canopies3.castShadow = true;
      scene.add(trunks); scene.add(canopies); scene.add(canopies2); scene.add(canopies3);
    }
    if (palmSpots.length) {
      const palmTrunks = new THREE.InstancedMesh(cyl(0.13, 0.24, 5.6, 7), trunkMat, palmSpots.length);
      const fronds = new THREE.InstancedMesh(new THREE.ConeGeometry(2.3, 1.15, 8), leafMat2, palmSpots.length);
      palmSpots.forEach((t, i) => {
        const side = t.off > 0 && SEA_MAPS.includes(map) && hash(t.seed + 9) < 0.5 ? 1 : (hash(t.seed + 8) > 0.5 ? 1 : -1);
        const f = trackFrame(state, clamp(t.s, 0, state.raceLength), side * Math.abs(t.off) / LANE_M);
        const tilt = 0.10 + hash(t.seed + 3) * 0.16;
        dummy.position.set(f.x, f.y + 2.7, f.z);
        dummy.rotation.set(tilt * side, hash(t.seed) * 3, tilt);
        dummy.scale.set(1, 1, 1); dummy.updateMatrix(); palmTrunks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(f.x + tilt * 4.4 * side, f.y + 5.65, f.z);
        dummy.rotation.set(Math.PI, hash(t.seed) * 3, 0);
        dummy.scale.set(1.25, 1, 1.25); dummy.updateMatrix(); fronds.setMatrixAt(i, dummy.matrix);
      });
      palmTrunks.castShadow = fronds.castShadow = true;
      palmTrunks.frustumCulled = fronds.frustumCulled = false;
      scene.add(palmTrunks); scene.add(fronds);
    }

    // postes de luz instanciados + brilhos (pool perto do jogador)
    const lampSpots = [];
    for (let s = 10; s < state.raceLength + 80; s += 42) {
      const side = Math.floor(s / 42) % 2 ? 1 : -1;
      lampSpots.push({ s, side });
      lampSpots.push({ s: s + 21, side: -side });
    }
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x39404e, metalness: 0.7, roughness: 0.45 });
    const poles = new THREE.InstancedMesh(mergeParts([
      { geo: cyl(0.07, 0.10, 6.4, 8), y: 3.2 },
      { geo: box(2.1, 0.09, 0.09), x: -1.0, y: 6.35 },
      { geo: box(0.62, 0.12, 0.26), x: -2.0, y: 6.28 },
    ]), poleMat, lampSpots.length);
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, emissive: map === 'neon' ? 0xf0dcae : 0x8a7d5e, emissiveIntensity: map === 'neon' ? 2.2 : 0.35 }); // poste apagado de dia, aceso à noite
    const bulbs = new THREE.InstancedMesh(box(0.5, 0.07, 0.2), bulbMat, lampSpots.length);
    lampSpots.forEach((t, i) => {
      const f = trackFrame(state, clamp(t.s, 0, state.raceLength), t.side * (ROAD_HALF + 2.35) / LANE_M);
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, -f.h + (t.side > 0 ? 0 : Math.PI), 0);
      dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      const bx = f.x - f.rightX * t.side * 1.55, bz = f.z - f.rightZ * t.side * 1.55;
      dummy.position.set(bx, f.y + 6.22, bz); dummy.updateMatrix();
      bulbs.setMatrixAt(i, dummy.matrix);
      t.x = bx; t.z = bz; t.y = f.y + 6.22;
    });
    poles.frustumCulled = bulbs.frustumCulled = false;
    scene.add(poles); scene.add(bulbs);
    scene.userData.lampSpots = lampSpots;
    lampGlows = [];
    for (let i = 0; i < 22; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        opacity: map === 'costa' ? 0.05 : map === 'neon' ? 0.55 : 0.22, color: 0xf0dcae,
      }));
      sp.scale.set(7, 7, 1); sp.visible = false;
      scene.add(sp); lampGlows.push(sp);
    }
    // reflexos molhados sob os postes (faixas aditivas no asfalto)
    streaks = [];
    for (let i = 0; i < 22; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 13),
        new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.30 * theme.wet, color: 0xffc98a }));
      m.rotation.x = -Math.PI / 2; m.visible = false; // v6: sem faixas de reflexo desenhadas no asfalto (parecia detalhe bugado)
      scene.add(m); streaks.push(m);
    }
    // semáforos ocasionais (pool reposicionado) + viadutos
    trafficLights = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const parts = [
        { geo: cyl(0.09, 0.12, 5.6, 8), y: 2.8 },
        { geo: box(0.42, 1.15, 0.34), y: 5.1 },
      ];
      g.add(new THREE.Mesh(mergeParts(parts), poleMat));
      const cols = [0xff2a2a, 0xffc400, 0x2aff5a];
      cols.forEach((c, j) => {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: j === 2 ? 3 : 0.25 }));
        bulb.position.set(0, 5.48 - j * 0.38, -0.20);
        g.add(bulb);
      });
      scene.add(g); trafficLights.push(g);
    }
    viaducts = [];
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const conc = new THREE.MeshStandardMaterial({ color: map === 'neon' ? 0x3a3f5e : 0xa8adb4, roughness: 0.9 });
      const deck = new THREE.Mesh(box(ROAD_HALF * 2 + 16, 1.1, 9), conc);
      deck.position.y = 7.4; deck.castShadow = true; g.add(deck);
      const rail = new THREE.Mesh(box(ROAD_HALF * 2 + 16, 0.85, 0.35), conc);
      rail.position.set(0, 8.35, -4.3); g.add(rail);
      const rail2 = rail.clone(); rail2.position.z = 4.3; g.add(rail2);
      for (const sd of [-1, 1]) {
        const pillar = new THREE.Mesh(cyl(0.85, 1.05, 7.2, 12), conc);
        pillar.position.set(sd * (ROAD_HALF + 3.6), 3.6, 0); pillar.castShadow = true; g.add(pillar);
        const cap = new THREE.Mesh(box(3.4, 0.7, 3.2), conc);
        cap.position.set(sd * (ROAD_HALF + 3.6), 6.9, 0); g.add(cap);
      }
      scene.add(g); viaducts.push(g);
    }
    // arquibancadas com público + outdoors genéricos (v5.0, sempre fora da pista)
    const crowdTex = makeTex(256, 128, (g, w, h) => {
      g.fillStyle = map === 'neon' ? '#23264a' : '#8fa3b8'; g.fillRect(0, 0, w, h);
      const cols = ['#b85a52','#c8b06a','#6d94ac','#e8e6e0','#6d5a8a','#5d8a6d','#c08a5e','#3a4250'];
      for (let r = 0; r < 9; r++) for (let i = 0; i < 46; i++) {
        g.fillStyle = cols[Math.floor(hash(r * 91 + i * 7) * cols.length)];
        const x = 4 + i * (w - 8) / 46, y = 8 + r * (h - 14) / 9;
        g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill();
        g.fillRect(x - 2.6, y + 2.4, 5.2, 5);
      }
    });
    const standMat = new THREE.MeshStandardMaterial({ map: crowdTex, roughness: 0.95 });
    const standFrame = new THREE.MeshStandardMaterial({ color: map === 'neon' ? 0x2a2f52 : 0xd7dde6, roughness: 0.7, metalness: 0.25 });
    const roofMat2 = new THREE.MeshStandardMaterial({ color: map === 'neon' ? 0x333a44 : 0x5d7484, roughness: 0.7, metalness: 0.15 });
    for (let sAt = 130; sAt < state.raceLength; sAt += 880) {
      for (const side of [-1, 1]) {
        if (SEA_MAPS.includes(map) && side > 0) continue;
        if (hash(sAt * 3 + side) < 0.35) continue;
        const off = ROAD_HALF + 11.5;
        const f = trackFrame(state, clamp(sAt, 0, state.raceLength), side * off / LANE_M);
        const gStand = new THREE.Group();
        const tiers = new THREE.Mesh(box(10, 9.5, 46), standMat);
        tiers.position.y = 5.2; tiers.rotation.z = side > 0 ? -0.32 : 0.32; tiers.castShadow = true; gStand.add(tiers);
        const base = new THREE.Mesh(box(11, 2.2, 47), standFrame); base.position.y = 1.1; gStand.add(base);
        const roof = new THREE.Mesh(box(12.5, 0.5, 48), roofMat2);
        roof.position.y = 11.4; roof.rotation.z = side > 0 ? -0.16 : 0.16; roof.castShadow = true; gStand.add(roof);
        for (const pz of [-21, 0, 21]) {
          const post = new THREE.Mesh(cyl(0.22, 0.22, 11, 8), standFrame);
          post.position.set(side > 0 ? 4.6 : -4.6, 5.5, pz); gStand.add(post);
        }
        gStand.position.set(f.x, f.y, f.z);
        gStand.rotation.y = -f.h + (side > 0 ? Math.PI : 0);
        scene.add(gStand);
      }
    }
    const BOARD_TEXTS = [['ASFALTO NEON', '#2c3844'], ['VELOCIDADE', '#5e2c30'], ['CURVA FORTE', '#2c4a3e'], ['NITRO+', '#2c425e'], ['PISTA LARGA', '#423a52']];
    const boardMats = BOARD_TEXTS.map(([t, c]) => new THREE.MeshBasicMaterial({ map: bannerTex(t) }));
    for (let sAt = 260, bi = 0; sAt < state.raceLength - 120; sAt += 430, bi++) {
      const side = bi % 2 ? 1 : -1;
      if (SEA_MAPS.includes(map) && side > 0) continue;
      const f = trackFrame(state, sAt, side * (ROAD_HALF + 7.4) / LANE_M);
      const gBoard = new THREE.Group();
      for (const px of [-4.4, 4.4]) {
        const post = new THREE.Mesh(cyl(0.16, 0.2, 5.4, 8), standFrame);
        post.position.set(px, 2.7, 0); gBoard.add(post);
      }
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 3.1), boardMats[bi % boardMats.length]);
      panel.position.y = 6.4; gBoard.add(panel);
      const back = new THREE.Mesh(box(13.7, 3.3, 0.18), standFrame);
      back.position.set(0, 6.4, side > 0 ? 0.14 : -0.14); gBoard.add(back);
      gBoard.position.set(f.x, f.y, f.z);
      gBoard.rotation.y = -f.h + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      scene.add(gBoard);
    }


    // v7.0: entorno bem mais detalhado por mapa — TUDO fora do asfalto
    // (calçada ou além; auditoria decorClearance continua valendo).
    {
      const hedgeMat = new THREE.MeshStandardMaterial({ color: map === 'neon' ? 0x24382c : 0x40663e, roughness: 1 });
      const benchMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.9 });
      const awningCols = [0xa85a42, 0x4d7d72, 0x4d5d7d, 0xb3944d, 0x6d5470]; // toldos desbotados de rua real
      const hedgeSpots = [], benchSpots = [], awningSpots = [];
      for (let sAt = 30; sAt < state.raceLength + 60; sAt += 34) {
        for (const side of [-1, 1]) {
          if (SEA_MAPS.includes(map) && side > 0) continue; // mar/lago
          const seed = Math.floor(sAt / 34) * 57 + (side > 0 ? 19 : 0);
          if (hash(seed) < 0.62 * preset().detail) hedgeSpots.push({ s: sAt, side, seed });
          if (hash(seed + 3) < 0.30 * preset().detail) benchSpots.push({ s: sAt + 12, side, seed });
          if (map !== 'costa' && hash(seed + 6) < 0.42 * preset().detail)
            awningSpots.push({ s: sAt + 6, side, seed }); // toldos de lojas na calçada
        }
      }
      const place = (mesh, spots, off, y, scaleFn) => {
        spots.forEach((t, i) => {
          const f = trackFrame(state, clamp(t.s, 0, state.raceLength), t.side * off / LANE_M);
          dummy.position.set(f.x, f.y + y, f.z);
          dummy.rotation.set(0, -f.h, 0);
          const sc = scaleFn ? scaleFn(t) : [1, 1, 1];
          dummy.scale.set(sc[0], sc[1], sc[2]); dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        });
        mesh.frustumCulled = false; mesh.castShadow = preset().shadow > 0;
        scene.add(mesh);
      };
      if (hedgeSpots.length) place(new THREE.InstancedMesh(box(1.15, 0.95, 7.5), hedgeMat, hedgeSpots.length),
        hedgeSpots, ROAD_HALF + 4.15, 0.55, t => [1, 0.85 + hash(t.seed) * 0.5, 0.8 + hash(t.seed + 1) * 0.7]);
      if (benchSpots.length) place(new THREE.InstancedMesh(mergeParts([
        { geo: box(0.55, 0.09, 2.1), y: 0.48 }, { geo: box(0.09, 0.55, 2.1), x: 0.26, y: 0.78 },
        { geo: box(0.5, 0.45, 0.12), z: -0.9, y: 0.23 }, { geo: box(0.5, 0.45, 0.12), z: 0.9, y: 0.23 },
      ]), benchMat, benchSpots.length), benchSpots, ROAD_HALF + 3.05, 0.14, null);
      if (awningSpots.length) {
        const awn = new THREE.InstancedMesh(box(2.6, 0.12, 9), new THREE.MeshStandardMaterial({ roughness: 0.8 }), awningSpots.length);
        awningSpots.forEach((t, i) => {
          const f = trackFrame(state, clamp(t.s, 0, state.raceLength), t.side * (ROAD_HALF + 5.6) / LANE_M);
          dummy.position.set(f.x, f.y + 3.6, f.z);
          dummy.rotation.set(0, -f.h, t.side * 0.38);
          dummy.scale.set(1, 1, 1); dummy.updateMatrix();
          awn.setMatrixAt(i, dummy.matrix);
          awn.setColorAt(i, new THREE.Color(awningCols[Math.floor(hash(t.seed) * awningCols.length)]));
        });
        awn.frustumCulled = false; scene.add(awn);
      }
      // segunda fileira de prédios ao fundo (profundidade de cidade) + farol na costa
      if (map !== 'costa') {
        const farSpots = [];
        for (let sAt = -80; sAt < state.raceLength + 200; sAt += 58) {
          for (const side of [-1, 1]) {
            if (SEA_MAPS.includes(map) && side > 0) continue; // fundo é o mar/lago
            const seed = Math.floor(sAt / 58) * 71 + (side > 0 ? 23 : 0);
            if (hash(seed) < 0.25) continue;
            farSpots.push({ s: sAt, side, seed });
          }
        }
        const farSet = pbrSet('facade', map, 3);
        const farMat = new THREE.MeshStandardMaterial({
          map: farSet.map, normalMap: farSet.normalMap, roughnessMap: farSet.roughnessMap,
          color: map === 'neon' ? 0x8a8f9c : 0xb9c4cc, roughness: 0.95, // véu atmosférico na fileira do fundo
        });
        const far = new THREE.InstancedMesh(box(1, 1, 1), farMat, farSpots.length);
        farSpots.forEach((t, i) => {
          const off = ROAD_HALF + 46 + hash(t.seed + 1) * 42;
          const f = trackFrame(state, clamp(t.s, 0, state.raceLength), t.side * off / LANE_M);
          const hgt = 26 + hash(t.seed + 2) * 52;
          dummy.position.set(f.x, f.y + hgt / 2 - 1, f.z);
          dummy.rotation.set(0, -f.h, 0);
          dummy.scale.set(20 + hash(t.seed + 3) * 14, hgt, 22 + hash(t.seed + 4) * 16);
          dummy.updateMatrix(); far.setMatrixAt(i, dummy.matrix);
        });
        far.frustumCulled = false; scene.add(far);
      } else {
        for (let sAt = 700; sAt < state.raceLength; sAt += 1500) { // faróis na areia
          const f = trackFrame(state, sAt, (ROAD_HALF + 20) / LANE_M);
          const g = new THREE.Group();
          const tower = new THREE.Mesh(cyl(1.7, 2.5, 17, 14),
            new THREE.MeshStandardMaterial({ map: stripeTex('#f5f5f5', '#d32f2f', false), roughness: 0.8 }));
          tower.position.y = 8.5; tower.castShadow = true; g.add(tower);
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 10),
            new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffe9a8, emissiveIntensity: 2.6 }));
          lamp.position.y = 18.1; g.add(lamp);
          const cap = new THREE.Mesh(new THREE.ConeGeometry(2.0, 1.9, 14),
            new THREE.MeshStandardMaterial({ color: 0x26304a, roughness: 0.7 }));
          cap.position.y = 19.8; g.add(cap);
          g.position.set(f.x, f.y, f.z);
          scene.add(g);
        }
        // guarda-sóis na praia
        const umbSpots = [];
        for (let sAt = 90; sAt < state.raceLength; sAt += 95) {
          const seed = Math.floor(sAt / 95) * 43;
          if (hash(seed) < 0.75 * preset().detail) umbSpots.push({ s: sAt, seed });
        }
        if (umbSpots.length) {
          const umb = new THREE.InstancedMesh(new THREE.ConeGeometry(1.9, 0.75, 10),
            new THREE.MeshStandardMaterial({ roughness: 0.85 }), umbSpots.length);
          umbSpots.forEach((t, i) => {
            const off = ROAD_HALF + 11 + hash(t.seed + 1) * 9;
            const f = trackFrame(state, clamp(t.s, 0, state.raceLength), off / LANE_M);
            dummy.position.set(f.x, f.y + 2.1, f.z);
            dummy.rotation.set(0.14, hash(t.seed) * 3, 0.1);
            dummy.scale.set(1, 1, 1); dummy.updateMatrix();
            umb.setMatrixAt(i, dummy.matrix);
            umb.setColorAt(i, new THREE.Color(awningCols[Math.floor(hash(t.seed + 2) * awningCols.length)]));
          });
          umb.frustumCulled = false; scene.add(umb);
        }
      }
    }

    // ---- v13.0 cenário mais denso (tudo fora do asfalto) ----
    {
      // fios entre postes (catenária simples por trecho, linhas instanciadas num draw só)
      if (preset().detail > 0.5 && lampSpots.length > 4) {
        const pts = [];
        const bySide = { '-1': [], '1': [] };
        for (const t of lampSpots) bySide[String(t.side)].push(t);
        for (const side of [-1, 1]) {
          const list = bySide[String(side)].sort((a, b) => a.s - b.s);
          for (let i = 0; i + 1 < list.length; i++) {
            const a = list[i], b = list[i + 1];
            if (b.s - a.s > 60) continue;
            // ponto do poste (recua do braço da luminária pra calçada)
            const fa = trackFrame(state, clamp(a.s, 0, state.raceLength), side * (ROAD_HALF + 2.35) / LANE_M);
            const fb = trackFrame(state, clamp(b.s, 0, state.raceLength), side * (ROAD_HALF + 2.35) / LANE_M);
            for (const hOff of [0, -0.55]) {
              let prev = null;
              for (let j = 0; j <= 6; j++) {
                const k = j / 6, sag = Math.sin(k * Math.PI) * 0.85;
                const x = lerp(fa.x, fb.x, k), y = lerp(fa.y, fb.y, k) + 6.35 + hOff - sag, z = lerp(fa.z, fb.z, k);
                if (prev) pts.push(prev[0], prev[1], prev[2], x, y, z);
                prev = [x, y, z];
              }
            }
          }
        }
        if (pts.length) {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
          const wires = new THREE.LineSegments(geo,
            new THREE.LineBasicMaterial({ color: map === 'neon' ? 0x11141c : 0x2c2f33, transparent: true, opacity: 0.75 }));
          wires.frustumCulled = false;
          scene.add(wires);
        }
      }
      // pontos de ônibus com abrigo de vidro, banco e placa (calçada)
      const shelterFrame = new THREE.MeshStandardMaterial({ color: 0x39404e, metalness: 0.65, roughness: 0.45 });
      const shelterGlass = new THREE.MeshStandardMaterial({ color: 0x9fc0cc, transparent: true, opacity: 0.38, roughness: 0.12, metalness: 0.3, envMap, envMapIntensity: 0.9 });
      const busSignMat = new THREE.MeshBasicMaterial({ map: signTex('ÔNIBUS', '#2c6d8a') });
      for (let sAt = 380, bi = 0; sAt < state.raceLength - 160; sAt += 560, bi++) {
        const side = SEA_MAPS.includes(map) ? -1 : (bi % 2 ? 1 : -1);
        if (hash(sAt * 3) < 0.25) continue;
        const f = trackFrame(state, sAt, side * (ROAD_HALF + 3.15) / LANE_M);
        const g = new THREE.Group();
        for (const pz of [-2.6, 2.6]) {
          const post = new THREE.Mesh(cyl(0.07, 0.07, 2.7, 8), shelterFrame);
          post.position.set(side * 0.85, 1.35, pz); g.add(post);
        }
        const roof = new THREE.Mesh(box(2.1, 0.12, 6.0), shelterFrame);
        roof.position.y = 2.78; roof.rotation.z = side * 0.10; roof.castShadow = true; g.add(roof);
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.9), shelterGlass);
        glass.position.set(side * 0.85, 1.45, 0); glass.rotation.y = Math.PI / 2; g.add(glass);
        const bench = new THREE.Mesh(box(0.5, 0.09, 4.6), new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.9 }));
        bench.position.set(side * 0.55, 0.62, 0); g.add(bench);
        const signPost = new THREE.Mesh(cyl(0.05, 0.05, 3.1, 6), shelterFrame);
        signPost.position.set(-side * 0.6, 1.55, 3.4); g.add(signPost);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.55), busSignMat);
        sign.position.set(-side * 0.6, 3.05, 3.4); sign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(sign);
        g.position.set(f.x, f.y + 0.14, f.z);
        g.rotation.y = -f.h;
        scene.add(g);
      }
      // arbustos e tufos de grama ao longo da calçada (instanciados, densidade do preset)
      const shrubSpots = [], tuftSpots = [];
      for (let sAt = 14; sAt < state.raceLength + 80; sAt += 13) {
        for (const side of [-1, 1]) {
          if (SEA_MAPS.includes(map) && side > 0) continue;
          const seed = Math.floor(sAt / 13) * 61 + (side > 0 ? 17 : 0);
          if (hash(seed) < 0.40 * preset().detail) shrubSpots.push({ s: sAt, side, seed });
          if (hash(seed + 4) < 0.55 * preset().detail) tuftSpots.push({ s: sAt + 6, side, seed });
        }
      }
      if (shrubSpots.length) {
        const shrubs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.62, 1),
          new THREE.MeshStandardMaterial({ color: map === 'mossoro' ? 0x7d8a44 : map === 'neon' ? 0x24382c : 0x40663e, roughness: 1 }), shrubSpots.length);
        shrubSpots.forEach((t, i) => {
          const f = trackFrame(state, clamp(t.s, 0, state.raceLength), t.side * (ROAD_HALF + 4.35 + hash(t.seed) * 1.6) / LANE_M);
          dummy.position.set(f.x, f.y + 0.42, f.z); dummy.rotation.set(0, hash(t.seed) * 3, 0);
          const sc = 0.7 + hash(t.seed + 1) * 0.9; dummy.scale.set(sc, sc * 0.78, sc); dummy.updateMatrix();
          shrubs.setMatrixAt(i, dummy.matrix);
        });
        shrubs.frustumCulled = false; shrubs.castShadow = preset().shadow > 0; scene.add(shrubs);
      }
      if (tuftSpots.length && map !== 'neon') {
        const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 0.62, 6),
          new THREE.MeshStandardMaterial({ color: map === 'mossoro' ? 0x9a8a4e : 0x4d7d42, roughness: 1 }), tuftSpots.length);
        tuftSpots.forEach((t, i) => {
          const f = trackFrame(state, clamp(t.s, 0, state.raceLength), t.side * (ROAD_HALF + 3.75 + hash(t.seed) * 1.1) / LANE_M);
          dummy.position.set(f.x, f.y + 0.30, f.z); dummy.rotation.set((hash(t.seed) - 0.5) * 0.3, hash(t.seed) * 3, 0);
          const sc = 0.8 + hash(t.seed + 2) * 1.1; dummy.scale.set(sc, sc, sc); dummy.updateMatrix();
          tufts.setMatrixAt(i, dummy.matrix);
        });
        tufts.frustumCulled = false; scene.add(tufts);
      }
    }
    buildCityDetails(state, map);
    // setas de curva (chevrons luminosos fora da pista)
    chevrons = [];
    const chevTex = makeTex(128, 128, (g, w, h) => { // v12 placa de curva real: amarela com seta preta
      g.fillStyle = '#d8a91e'; g.fillRect(4, 4, w - 8, h - 8);
      g.strokeStyle = '#1c1c1c'; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#1c1c1c';
      g.beginPath();
      g.moveTo(w * 0.28, h * 0.16); g.lineTo(w * 0.74, h * 0.5); g.lineTo(w * 0.28, h * 0.84);
      g.lineTo(w * 0.28, h * 0.64); g.lineTo(w * 0.50, h * 0.5); g.lineTo(w * 0.28, h * 0.36);
      g.closePath(); g.fill();
      noiseOver(g, w, h, 160, 0.10, false);
    });
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const post = new THREE.Mesh(cyl(0.06, 0.06, 1.7, 6), poleMat);
      post.position.y = 0.85; g.add(post);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9),
        new THREE.MeshBasicMaterial({ map: chevTex, side: THREE.DoubleSide }));
      board.position.y = 2.5; g.add(board);
      g.visible = false;
      scene.add(g); chevrons.push(g);
    }
  }


  // v8.0: detalhes característicos de cada cidade nova + placas de distância
  // (estilo GT) — tudo fora do asfalto, auditoria decorClearance valendo.
  function buildCityDetails(state, map) {
    const dummy = new THREE.Object3D();
    const conc = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.9 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.8 });
    const placeAt = (g, sAt, off) => {
      const f = trackFrame(state, clamp(sAt, 0, state.raceLength), off / LANE_M);
      g.position.set(f.x, f.y, f.z); g.rotation.y = -f.h; scene.add(g); return g;
    };
    // placas de distância 150/100/50 antes das curvas (todos os mapas)
    const distMats = ['150', '100', '50'].map(t => new THREE.MeshBasicMaterial({ map: bannerTex(t) }));
    for (let base = 620; base < state.raceLength - 200; base += 940) {
      [0, 55, 105].forEach((ds, i) => {
        const side = SEA_MAPS.includes(map) ? -1 : (Math.floor(base / 940) % 2 ? 1 : -1);
        const g = new THREE.Group();
        const post = new THREE.Mesh(cyl(0.06, 0.06, 2.2, 6), conc); post.position.y = 1.1; g.add(post);
        const board = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.5), distMats[i]);
        board.position.y = 2.9; board.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(board);
        placeAt(g, base + ds, side * (ROAD_HALF + 4.2));
      });
    }
    if (map === 'mossoro') {
      // arbustos de caatinga (secos, baixos) dos dois lados, fora da pista
      const spots = [];
      for (let sAt = 20; sAt < state.raceLength + 60; sAt += 17) for (const side of [-1, 1]) {
        const seed = Math.floor(sAt / 17) * 37 + (side > 0 ? 11 : 0);
        if (hash(seed) < 0.72 * preset().detail) spots.push({ s: sAt, side, seed });
      }
      if (spots.length) {
        const shrubs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.85, 0),
          new THREE.MeshStandardMaterial({ color: 0x7d8a3e, roughness: 1 }), spots.length);
        spots.forEach((t, i) => {
          const f = trackFrame(state, clamp(t.s, 0, state.raceLength), t.side * (ROAD_HALF + 4.7 + hash(t.seed) * 2.4) / LANE_M);
          dummy.position.set(f.x, f.y + 0.45, f.z); dummy.rotation.set(0, hash(t.seed) * 3, 0);
          const sc = 0.7 + hash(t.seed + 1) * 0.9; dummy.scale.set(sc, sc * 0.72, sc); dummy.updateMatrix();
          shrubs.setMatrixAt(i, dummy.matrix);
        });
        shrubs.frustumCulled = false; scene.add(shrubs);
      }
      // caixa d'água e torre de igreja genéricas ao fundo (esquerda)
      for (const sAt of [850, 2650]) {
        const g = new THREE.Group();
        for (const [px, pz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) {
          const leg = new THREE.Mesh(cyl(0.28, 0.36, 17, 8), conc); leg.position.set(px, 8.5, pz); g.add(leg);
        }
        const tank = new THREE.Mesh(cyl(4.4, 4.4, 5.2, 18), new THREE.MeshStandardMaterial({ color: 0x3a8ac2, roughness: 0.6 }));
        tank.position.y = 19.6; tank.castShadow = true; g.add(tank);
        const lid = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.0, 18), conc); lid.position.y = 23.2; g.add(lid);
        placeAt(g, sAt, -(ROAD_HALF + 44));
      }
      const church = new THREE.Group();
      const nave = new THREE.Mesh(box(11, 9, 22), white); nave.position.y = 4.5; church.add(nave);
      const tower = new THREE.Mesh(box(4.6, 21, 4.6), white); tower.position.set(0, 10.5, -12); tower.castShadow = true; church.add(tower);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(3.4, 6.5, 4), new THREE.MeshStandardMaterial({ color: 0xb3541e, roughness: 0.8 }));
      spire.position.set(0, 24.2, -12); spire.rotation.y = Math.PI / 4; church.add(spire);
      placeAt(church, 1750, -(ROAD_HALF + 40));
    }
    if (map === 'barcelona') {
      // torres modernas genéricas ao fundo + praças octogonais do Eixample (calçada)
      for (let i = 0; i < 4; i++) {
        const g = new THREE.Group();
        const hgt = 52 + i * 9;
        const tower = new THREE.Mesh(cyl(3.2, 5.2, hgt, 10), new THREE.MeshStandardMaterial({ color: 0xcbb894, roughness: 0.85 }));
        tower.position.y = hgt / 2; tower.castShadow = true; g.add(tower);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(3.0, 11, 10), new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.8 }));
        tip.position.y = hgt + 5.5; g.add(tip);
        placeAt(g, 1050 + i * 26, -(ROAD_HALF + 58 + (i % 2) * 14));
      }
      const plazaMat = new THREE.MeshStandardMaterial({ color: 0xb8a888, roughness: 0.95 });
      for (let sAt = 210; sAt < state.raceLength; sAt += 420) {
        const g = new THREE.Group();
        const plaza = new THREE.Mesh(cyl(6.4, 6.4, 0.32, 8), plazaMat); plaza.position.y = 0.16; g.add(plaza);
        const fountain = new THREE.Mesh(cyl(1.7, 2.0, 1.0, 12), conc); fountain.position.y = 0.8; g.add(fountain);
        placeAt(g, sAt, -(ROAD_HALF + 10.5));
      }
    }
    if (map === 'monaco') {
      // barreiras vermelho/branco coladas nas bordas (fora do asfalto)
      const spots = [];
      for (let sAt = -30; sAt < state.raceLength + 60; sAt += 7) for (const side of [-1, 1]) spots.push({ s: sAt, side });
      const barriers = new THREE.InstancedMesh(box(0.7, 0.95, 6.8), new THREE.MeshStandardMaterial({ roughness: 0.65 }), spots.length);
      spots.forEach((t, i) => {
        const f = trackFrame(state, clamp(t.s, 0, state.raceLength), t.side * (ROAD_HALF + 1.25) / LANE_M);
        dummy.position.set(f.x, f.y + 0.48, f.z); dummy.rotation.set(0, -f.h, 0); dummy.scale.set(1, 1, 1);
        dummy.updateMatrix(); barriers.setMatrixAt(i, dummy.matrix);
        barriers.setColorAt(i, new THREE.Color(Math.floor(t.s / 7) % 2 ? 0xd32f2f : 0xf5f5f5));
      });
      barriers.frustumCulled = false; barriers.castShadow = preset().shadow > 0; scene.add(barriers);
      // iates no porto (direita, sobre a água)
      const hullMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.35, metalness: 0.2 });
      for (let sAt = 240; sAt < state.raceLength; sAt += 310) {
        const g = new THREE.Group();
        const hull = new THREE.Mesh(box(4.2, 1.7, 15), hullMat); hull.position.y = 0.6; hull.castShadow = true; g.add(hull);
        const cabin = new THREE.Mesh(box(3.4, 1.6, 7), white); cabin.position.set(0, 2.1, -1.5); g.add(cabin);
        const mast = new THREE.Mesh(cyl(0.09, 0.13, 13, 6), conc); mast.position.set(0, 7.5, 2.6); g.add(mast);
        const sail = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 10.5),
          new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
        sail.position.set(0, 7.6, 5.4); sail.rotation.y = Math.PI / 2; g.add(sail);
        placeAt(g, sAt, ROAD_HALF + 42 + hash(sAt) * 26);
      }
      // túnel curto: paredes fora da pista + teto sobre ela, luzes internas
      const tunnelMat = new THREE.MeshStandardMaterial({ color: 0x3c414c, roughness: 0.95, side: THREE.DoubleSide });
      const lightMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffd9a0, emissiveIntensity: 2.6 });
      for (let sAt = 1760; sAt <= 2060; sAt += 12) {
        const g = new THREE.Group();
        const roof = new THREE.Mesh(box(ROAD_HALF * 2 + 5.2, 0.8, 12.4), tunnelMat); roof.position.y = 7.6; g.add(roof);
        for (const sd of [-1, 1]) {
          const wall = new THREE.Mesh(box(0.7, 7.6, 12.4), tunnelMat);
          wall.position.set(sd * (ROAD_HALF + 2.2), 3.8, 0); g.add(wall);
          const strip = new THREE.Mesh(box(0.18, 0.22, 11.5), lightMat);
          strip.position.set(sd * (ROAD_HALF + 1.8), 6.7, 0); g.add(strip);
        }
        placeAt(g, sAt, 0);
      }
      const portal = new THREE.Group();
      const pBeam = new THREE.Mesh(box(ROAD_HALF * 2 + 6.4, 2.6, 1.2), conc); pBeam.position.y = 8.6; portal.add(pBeam);
      const pSign = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.2), new THREE.MeshBasicMaterial({ map: bannerTex('TÚNEL') }));
      pSign.position.set(0, 8.6, 0.65); portal.add(pSign);
      placeAt(portal, 1752, 0);
    }
    if (map === 'canberra') {
      // torre-monumento genérica + prédio baixo branco ao fundo (esquerda)
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(cyl(1.1, 3.4, 54, 10), white); shaft.position.y = 27; shaft.castShadow = true; g.add(shaft);
      const pod = new THREE.Mesh(cyl(4.6, 3.6, 5.5, 14), new THREE.MeshStandardMaterial({ color: 0x9fc6dd, roughness: 0.3, metalness: 0.4 }));
      pod.position.y = 56; g.add(pod);
      const needle = new THREE.Mesh(cyl(0.06, 0.3, 15, 6), conc); needle.position.y = 66; g.add(needle);
      placeAt(g, 1450, -(ROAD_HALF + 52));
      const parl = new THREE.Group();
      const base = new THREE.Mesh(box(30, 7, 64), white); base.position.y = 3.5; base.castShadow = true; parl.add(base);
      const roofLawn = new THREE.Mesh(box(31, 1.1, 65), new THREE.MeshStandardMaterial({ color: 0x5e9a4a, roughness: 1 }));
      roofLawn.position.y = 7.5; parl.add(roofLawn);
      const flagPole = new THREE.Mesh(cyl(0.14, 0.2, 26, 6), conc); flagPole.position.y = 20; parl.add(flagPole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 3.8),
        new THREE.MeshBasicMaterial({ color: 0x1a3a8a, side: THREE.DoubleSide }));
      flag.position.set(3.8, 30.5, 0); parl.add(flag);
      placeAt(parl, 2550, -(ROAD_HALF + 58));
    }
  }

  function buildGantries(state, map) {
    const make = (sAt, text, towerColor) => {
      const g = new THREE.Group();
      const f = trackFrame(state, sAt, 0);
      const dark = new THREE.MeshStandardMaterial({ color: 0x1b2030, metalness: 0.6, roughness: 0.5 });
      for (const sd of [-1, 1]) {
        const tower = new THREE.Mesh(box(0.85, 8.6, 0.85), dark);
        tower.position.set(sd * (ROAD_HALF + 1.7), 4.3, 0); tower.castShadow = true; g.add(tower);
        const cap = new THREE.Mesh(box(1.0, 0.5, 1.0),
          new THREE.MeshStandardMaterial({ color: 0x111111, emissive: towerColor, emissiveIntensity: 0.5 }));
        cap.position.set(sd * (ROAD_HALF + 1.7), 8.85, 0); g.add(cap);
        // bandeira quadriculada
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3),
          new THREE.MeshBasicMaterial({ map: checkerTex(), side: THREE.DoubleSide }));
        flag.material.map.repeat.set(2, 1);
        flag.position.set(sd * (ROAD_HALF + 2.9), 8.1, 0);
        flag.name = 'flag' + sd;
        g.add(flag);
      }
      const beam = new THREE.Mesh(box(ROAD_HALF * 2 + 4.4, 1.9, 0.55), dark);
      beam.position.y = 7.6; beam.castShadow = true; g.add(beam);
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 1.7, 1.75),
        new THREE.MeshBasicMaterial({ map: bannerTex(text) }));
      banner.position.set(0, 7.6, 0.30);
      g.add(banner);
      const banner2 = banner.clone(); banner2.rotation.y = Math.PI; banner2.position.z = -0.30; g.add(banner2);
      g.position.set(f.x, f.y, f.z);
      g.rotation.y = -f.h;
      scene.add(g);
      return g;
    };
    startGantry = make(6, 'LARGADA', 0x8a94a0);
    finishGantry = make(state.raceLength, 'CHEGADA', 0x8a94a0);
  }

  function buildPools(state, map) {
    trafficPool = [];
    for (let i = 0; i < 10; i++) { const g = new THREE.Group(); g.visible = false; scene.add(g); trafficPool.push({ group: g, key: '', car: null }); }
    const coneMat = new THREE.MeshStandardMaterial({ map: stripeTex('#ff6a00', '#ffffff', false), roughness: 0.7 });
    const barrelMat = new THREE.MeshStandardMaterial({ map: stripeTex('#c62828', '#f5f5f5', false), roughness: 0.6, metalness: 0.25 });
    const crateMat = new THREE.MeshStandardMaterial({ map: crateTex(), roughness: 0.9 });
    const barrierMat = new THREE.MeshStandardMaterial({ map: stripeTex('#f5f5f5', '#d32f2f', true), roughness: 0.65 });
    const rampMat = new THREE.MeshStandardMaterial({ map: stripeTex('#37474f', '#ffd54a', true), roughness: 0.6, metalness: 0.3 });
    const mk = (geo, mat, y) => {
      const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.position.y = y;
      const g = new THREE.Group(); g.add(m); g.visible = false; scene.add(g); return g;
    };
    obstaclePool = {
      cone: Array.from({ length: 8 }, () => mk(new THREE.ConeGeometry(0.42, 1.05, 14), coneMat, 0.53)),
      barrel: Array.from({ length: 6 }, () => mk(cyl(0.42, 0.42, 1.05, 16), barrelMat, 0.53)),
      crate: Array.from({ length: 6 }, () => mk(box(1.15, 1.15, 1.15), crateMat, 0.58)),
      barrier: Array.from({ length: 6 }, () => mk(box(2.5, 0.95, 0.5), barrierMat, 0.48)),
      ramp: Array.from({ length: 4 }, () => {
        const g = mk(box(2.6, 0.28, 3.4), rampMat, 0.62);
        g.children[0].rotation.x = 0.34;
        const leg = new THREE.Mesh(box(2.6, 1.05, 0.3), rampMat);
        leg.position.set(0, 0.5, -1.45); g.add(leg);
        return g;
      }),
    };
    pickupPool = [];
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      const bottle = new THREE.Mesh(cyl(0.30, 0.34, 1.05, 14),
        new THREE.MeshStandardMaterial({ color: 0x2c4a5a, emissive: 0x2c6d8a, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.4 }));
      bottle.castShadow = true; g.add(bottle);
      const cap = new THREE.Mesh(cyl(0.16, 0.16, 0.28, 10),
        new THREE.MeshStandardMaterial({ color: 0x22262c, emissive: 0x4a8aaa, emissiveIntensity: 0.8 }));
      cap.position.y = 0.66; g.add(cap);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.32, color: 0x9ac4d8,
      }));
      glow.scale.set(3.4, 3.4, 1); g.add(glow);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.98, 26),
        new THREE.MeshBasicMaterial({ color: 0xd8dde0, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = -0.72; g.add(ring);
      g.visible = false;
      scene.add(g); pickupPool.push(g);
    }
  }

  // partículas 3D: faíscas/spray/chama (aditivo) + fumaça (normal)
  function makePoints(n, size, blending, opacity) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({
      size, vertexColors: true, transparent: true, opacity, depthWrite: false,
      blending, map: glowTex, sizeAttenuation: true,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.userData = { vel: new Float32Array(n * 3), life: new Float32Array(n), t: new Float32Array(n), head: 0, n };
    scene.add(pts);
    return pts;
  }
  function buildParticles() {
    sparkPts = makePoints(700, 0.20, THREE.AdditiveBlending, 0.85);
    smokePts = makePoints(420, 0.95, THREE.NormalBlending, 0.26);
    // chuva dinâmica (v10.0): gotas caindo ao redor do jogador
    rainPts = makePoints(650, 0.16, THREE.NormalBlending, 0.55);
    rainPts.visible = false;
  }
  function updateRain(dt, pf, speedMs) {
    if (!rainPts) return;
    const w = weather;
    const on = !!(w && w.rain > 0.04 && preset().weather > 0);
    rainPts.visible = on;
    if (!on) return;
    const u = rainPts.userData, pos = rainPts.geometry.attributes.position.array, col = rainPts.geometry.attributes.color.array;
    const active = Math.floor(u.n * clamp(w.rain, 0, 1) * preset().particle);
    for (let i = 0; i < u.n; i++) {
      if (i >= active) { pos[i * 3 + 1] = -999; continue; }
      if (u.life[i] <= 0 || pos[i * 3 + 1] < pf.y - 1) {
        pos[i * 3] = pf.x + (Math.random() - 0.5) * 90;
        pos[i * 3 + 1] = pf.y + 16 + Math.random() * 22;
        pos[i * 3 + 2] = pf.z + (Math.random() - 0.5) * 90;
        col.set([0.75, 0.85, 1], i * 3);
        u.life[i] = 1;
      }
      pos[i * 3 + 1] -= dt * (26 + w.rain * 14);
      pos[i * 3] -= pf.fwdX * speedMs * dt * 0.55;
      pos[i * 3 + 2] -= pf.fwdZ * speedMs * dt * 0.55;
    }
    rainPts.geometry.attributes.position.needsUpdate = true;
    rainPts.geometry.attributes.color.needsUpdate = true;
  }
  function emit(pts, x, y, z, vx, vy, vz, life, r, g, b) {
    if (preset().particle < 1 && hash(x * 3.1 + z * 1.7 + performance.now() * 0.001) > preset().particle) return;
    const u = pts.userData, i = u.head; u.head = (u.head + 1) % u.n;
    const pos = pts.geometry.attributes.position.array, col = pts.geometry.attributes.color.array;
    pos.set([x, y, z], i * 3); col.set([r, g, b], i * 3);
    u.vel.set([vx, vy, vz], i * 3); u.life[i] = life; u.t[i] = 0;
  }
  function updatePoints(pts, dt, gravity, drag) {
    const u = pts.userData;
    const pos = pts.geometry.attributes.position.array;
    for (let i = 0; i < u.n; i++) {
      if (u.t[i] >= u.life[i]) { pos[i * 3 + 1] = -999; continue; }
      u.t[i] += dt;
      u.vel[i * 3 + 1] -= gravity * dt;
      const d = Math.max(0, 1 - drag * dt);
      u.vel[i * 3] *= d; u.vel[i * 3 + 2] *= d;
      pos[i * 3] += u.vel[i * 3] * dt;
      pos[i * 3 + 1] += u.vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += u.vel[i * 3 + 2] * dt;
      if (pos[i * 3 + 1] < 0.05) pos[i * 3 + 1] = 0.05;
    }
    pts.geometry.attributes.position.needsUpdate = true;
    pts.geometry.attributes.color.needsUpdate = true;
  }

  // ---------- sincronização de carros ----------
  function placeCar(group, state, progress, lane, yaw, steer, speedKmh, dt, jumpLift, pitch, roll) {
    const f = trackFrame(state, progress, lane);
    group.position.set(f.x, f.y + (jumpLift || 0), f.z);
    const slope = (elevAt(progress + 6) - elevAt(progress - 6)) / 12;
    group.rotation.set(-Math.atan(slope) * 0.85 + (pitch || 0), -f.h - (yaw || 0), clamp(-(steer || 0) * 0.05, -0.09, 0.09) + (roll || 0));
    const spin = speedKmh / 3.6 / 0.37 * dt;
    for (const w of group.userData.wheels) {
      w.spinG.rotation.x -= spin;
      if (w.front) w.steerG.rotation.y = clamp(-(steer || 0) * 0.32, -0.5, 0.5);
    }
    return f;
  }
  function ensureCar(slot, variant, color) {
    const key = variant + '|' + color;
    if (slot.key === key && slot.car) return slot.car;
    if (slot.car) { slot.group.remove(slot.car); disposeGroup(slot.car); }
    slot.car = buildCar(variant, color);
    slot.group.add(slot.car);
    slot.group.userData = slot.car.userData; // placeCar gira as rodas pelo grupo
    slot.key = key;
    return slot.car;
  }
  function labelSprite(name) {
    const tex = makeTex(384, 84, (g, w, h) => {
      g.font = '600 40px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 7; g.strokeStyle = 'rgba(10,12,16,.80)';
      g.strokeText(name, w / 2, h / 2);
      g.fillStyle = '#fff'; g.fillText(name, w / 2, h / 2);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(4.6, 1.0, 1);
    return sp;
  }

  // ---------- v13.1 pré-aquecimento no menu (largada instantânea) ----------
  // Gera as texturas PBR uma a uma em tempo ocioso, monta o mundo do circuito
  // e compila os shaders ANTES do clique de correr. No caminho do botão não
  // há nada pesado síncrono: se ainda não estiver pronto, render() devolve
  // false e o game.js larga no visual simples (2D) até o 3D ficar pronto.
  function buildWorldSafe(state) {
    try { buildWorld(state); return true; }
    catch (e) {
      noteDegraded('cenário 3D', e);
      pbrBroken = true; builtMap = null; // tenta de novo com texturas simples
      try { buildWorld(state); return true; }
      catch (e2) {
        worldBrokenKey = state.map + '|' + presetName;
        noteDegraded('cenário 3D (fallback 2D)', e2);
        return false;
      }
    }
  }
  function isWorldReady(map) { return !!scene && builtMap === map; }
  function scheduleIdle(fn) {
    try {
      if (typeof requestIdleCallback === 'function') { requestIdleCallback(fn, { timeout: 600 }); return; }
    } catch (e) {}
    setTimeout(() => fn({ timeRemaining: () => 8, didTimeout: true }), 30);
  }
  function processPrewarm() {
    if (!prewarmQueue.length) return;
    const task = prewarmQueue.shift();
    try { task(); } catch (e) { noteDegraded('pré-aquecimento', e); }
    prewarmState.done++;
    if (prewarmQueue.length) scheduleIdle(processPrewarm);
    else { prewarmState.ready = true; prewarmState.queued = false; }
  }
  function prewarm(opts) {
    const o = opts || {};
    const map = o.map || (prewarmStateRef && prewarmStateRef.map) || 'cidade';
    if (o.state) prewarmStateRef = o.state;
    if (!supported) return false;
    if (isWorldReady(map) && prewarmState.map === map && prewarmState.ready) return true;
    if (prewarmState.queued && prewarmState.map === map) return true; // já na fila
    const tasks = [];
    const sets = [['asphalt', 0], ['asphalt', 1], ['asphalt', 2], ['sidewalk', 0], ['ground', 0],
      ['roof', 0], ['rock', 0], ['facade', 0], ['facade', 1], ['facade', 2], ['facade', 3], ['facade', 4], ['facade', 5]];
    for (const [kind, variant] of sets) tasks.push(() => pbrSet(kind, map, variant));
    tasks.push(() => { // monta o mundo fora do caminho do clique
      if (prewarmStateRef && prewarmStateRef.map === map && !isWorldReady(map)) buildWorldSafe(prewarmStateRef);
    });
    tasks.push(() => { // compila shaders (cena + pós) ainda no menu
      try { if (renderer && renderer.compile && scene && camera) renderer.compile(scene, camera); } catch (e) { noteDegraded('compilação de shaders', e); }
      try { if (ensurePost() && renderer && renderer.compile) renderer.compile(postScene, postCam); } catch (e) { postBroken = true; noteDegraded('pós-processamento', e); }
      try { if (renderer && renderer.compile && showScene && camera) renderer.compile(showScene, camera); } catch (e) {}
    });
    prewarmQueue = tasks;
    prewarmState = { map, total: tasks.length, done: 0, ready: false, queued: true };
    scheduleIdle(processPrewarm);
    return true;
  }

  function render(state) {
    if (!supported) return false;
    lastRaceState = state;
    if (!isWorldReady(state.map)) {
      // v13.1: NADA pesado síncrono na largada. Mundo ainda não pronto (ou
      // quebrado): devolve false, o 2D assume na hora e o pré-aquecimento
      // continua em segundo plano até o 3D poder entrar sem engasgo.
      if (worldBrokenKey !== state.map + '|' + presetName) prewarm({ map: state.map, state });
      return false;
    }
    const now = performance.now();
    const dt = clamp((now - lastRenderAt) / 1000 || 0.016, 0.001, 0.05);
    lastRenderAt = now;
    const theme = THEMES[state.map] || THEMES.cidade;
    const me = state.me;

    // qualidade adaptativa (teto alto: ele autorizou ficar pesado)
    frameEma = frameEma * 0.95 + dt * 1000 * 0.05;
    qualTimer += dt;
    if (qualTimer > 1.2) {
      qualTimer = 0;
      // rede de segurança: só sombras cedem — a resolução escolhida fica
      if (frameEma > 24 && quality > 0.45) quality = Math.max(0.45, quality - 0.18);
      else if (frameEma < 15 && quality < 1) quality = Math.min(1, quality + 0.12);
      if (sunLight) sunLight.castShadow = preset().shadow > 0 && quality > 0.5;
    }

    // v10.0: clima dinâmico + exposição adaptativa (pupila/túnel)
    const wNow = stepWeather(dt, state.map, theme);
    const lapPos = ((me.progress % 4200) + 4200) % 4200;
    stepExposure(dt, state.map, theme, lapPos);
    if (scene.fog) {
      const fogK = preset().fogFar * (1 - wNow.humidity * 0.22 - wNow.rain * 0.30);
      scene.fog.near = theme.fogNear * (1 - wNow.rain * 0.35);
      scene.fog.far = theme.fogFar * Math.max(0.32, fogK);
    }
    if (sunLight) sunLight.intensity = theme.sunI * wNow.daylight * (1 - wNow.cloudCover * 0.28) * (1 - wNow.rain * 0.25);
    if (hemiLight) hemiLight.intensity = theme.hemiI * (0.82 + wNow.daylight * 0.28) * (1 - wNow.rain * 0.12);
    for (const rm of (scene.userData.roadMats || [roadMatRef])) { if (!rm) continue;
      // asfalto molhado reflete mais conforme umidade/chuva (todos os trechos)
      rm.roughness = lerp(0.92, 0.28, wNow.wet);
      rm.envMapIntensity = lerp(0.32, 1.20, wNow.wet) * preset().env;
    }
    if (seaMatRef) { seaMatRef.roughness = lerp(0.14, 0.05, wNow.wet);
      if (seaMatRef.map) { seaMatRef.map.offset.x = (now / 24000) % 1; seaMatRef.map.offset.y = (now / 36000) % 1; }
      if (seaMatRef.normalMap) { seaMatRef.normalMap.offset.x = (now / 17000) % 1; seaMatRef.normalMap.offset.y = (now / 23000) % 1; } } // ondulação + normal andando

    // jogador
    const myVariant = Math.max(0, state.cars.findIndex(c => c.id === state.saveCar));
    const custKey = JSON.stringify(state.custom || {});
    if (!playerCar || playerKey !== myVariant + '|' + state.saveColor + '|' + custKey) {
      if (playerCar) { scene.remove(playerCar); disposeGroup(playerCar); }
      playerCar = buildCar(myVariant, state.saveColor, state.custom);
      // neon sob o carro + farol (noite/entardecer)
      const ug = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 5.6),
        new THREE.MeshBasicMaterial({ map: radialTex('rgba(190,205,215,.55)', 'rgba(190,205,215,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: state.map === 'neon' ? 0.16 : 0 })); // v12 sem neon sob o carro (só um respiro de luz à noite)
      ug.rotation.x = -Math.PI / 2; ug.position.y = 0.05;
      playerCar.add(ug);
      if (state.map !== 'costa') {
        const beam = new THREE.SpotLight(0xf4ecd8, state.map === 'neon' ? 2.0 : 0.55, 85, 0.46, 0.55, 1.2);
        beam.position.set(0, 0.8, -2.1);
        beam.target.position.set(0, 0, -38);
        playerCar.add(beam); playerCar.add(beam.target);
        // v13 feixe volumétrico leve (cone aditivo) — acende à noite/no túnel
        const coneMat = new THREE.MeshBasicMaterial({
          color: 0xf4ecd8, transparent: true, opacity: 0, depthWrite: false,
          blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        });
        const cones = [];
        for (const sd of [-1, 1]) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 17, 18, 1, true), coneMat);
          cone.rotation.x = -Math.PI / 2 - 0.045;
          cone.position.set(sd * 0.58, 0.62, -10.2);
          cone.visible = false;
          playerCar.add(cone); cones.push(cone);
        }
        playerCar.userData.beamCones = cones;
        playerCar.userData.beamMat = coneMat;
      }
      scene.add(playerCar);
      playerKey = myVariant + '|' + state.saveColor + '|' + custKey;
    }
    if (playerCar.userData.beamMat) { // feixe só quando escurece (noite, túnel, chuva forte)
      const darkK = state.map === 'neon' ? 1 : (wNow && wNow.rain > 0.45) ? 0.5 : 0;
      const inTun = state.map === 'monaco' && lapPos >= 1752 && lapPos <= 2072;
      const beamK = Math.max(darkK, inTun ? 0.85 : 0) * (preset().detail > 0.5 ? 1 : 0);
      playerCar.userData.beamMat.opacity = 0.055 * beamK;
      for (const c of playerCar.userData.beamCones || []) c.visible = beamK > 0;
    }
    const jumpLift = state.jumpLift !== undefined ? state.jumpLift : (state.jumpT > 0 ? Math.sin((0.85 - state.jumpT) / 0.85 * Math.PI) * 2.6 : 0);
    const pf = placeCar(playerCar, state, me.progress, me.lane, me.yaw || 0, me.steerVel || 0, me.speed, dt, jumpLift, me.pitch || 0, me.roll || 0);
    playerCar.userData.ledRed.emissiveIntensity = state.braking && me.speed > 20 ? 3.6 : 1.7;
    for (const fl of playerCar.userData.flames) {
      fl.visible = !!state.usingNitro;
      if (fl.visible) {
        const m = (state.arcade && state.arcade.mult) || 1;
        fl.scale.set(0.95 + m * 0.14, 0.95 + Math.random() * 0.45 + m * 0.20, 0.95 + m * 0.14); // v12 chama contida, de escapamento real
        if (fl.material) fl.material.color.setHex(m >= 3 ? 0x7db8d8 : 0xd88a4a); // azul pálido no multiplicador alto
      }
    }

    // rivais/bots
    const seen = new Set();
    for (const r of state.rivals) {
      seen.add(r.id);
      let slot = rivalCars.get(r.id);
      if (!slot) {
        slot = { group: new THREE.Group(), key: '', car: null, label: null, labelName: '' };
        scene.add(slot.group);
        rivalCars.set(r.id, slot);
      }
      const variant = Math.max(0, state.cars.findIndex(c => c.id === r.car));
      const car = ensureCar(slot, variant, r.color || '#ffffff');
      const dLane = (r.lane - (slot.lastLane ?? r.lane)) / Math.max(dt, 0.008);
      slot.lastLane = r.lane;
      const wrecked = r.wreckedUntil && performance.now() < r.wreckedUntil;
      placeCar(slot.group, state, r.progress, r.lane, wrecked ? (r.yaw || r._yaw || 0) : (r._yaw || 0), clamp(dLane, -2, 2), r.speed || 0, dt, wrecked ? Math.abs(Math.sin(performance.now() / 130)) * 0.55 : 0);
      slot.group.rotation.z += wrecked ? Math.sin(performance.now() / 110) * 0.55 : 0; // capotando
      slot.group.visible = Math.abs(r.progress - me.progress) < 420;
      for (const fl of car.userData.flames) {
        fl.visible = !!r.nitroOn;
        if (fl.visible) fl.scale.set(1, 0.8 + Math.random() * 0.5, 1);
      }
      if (slot.labelName !== r.name) {
        if (slot.label) { slot.group.remove(slot.label); slot.label.material.map.dispose(); slot.label.material.dispose(); }
        slot.label = labelSprite(r.name || 'Piloto');
        slot.label.position.y = 2.35;
        slot.group.add(slot.label);
        slot.labelName = r.name;
      }
      if (slot.label) slot.label.visible = Math.abs(r.progress - me.progress) < 130;
    }
    for (const [id, slot] of rivalCars) if (!seen.has(id)) {
      scene.remove(slot.group); disposeGroup(slot.group); rivalCars.delete(id);
    }

    // trânsito (pool dos mais próximos)
    const nearTraffic = state.traffic
      .filter(t => t.at - me.progress > -25 && t.at - me.progress < 300)
      .sort((a, b) => Math.abs(a.at - me.progress) - Math.abs(b.at - me.progress))
      .slice(0, trafficPool.length);
    trafficPool.forEach((slot, i) => {
      const t = nearTraffic[i];
      if (!t) { slot.group.visible = false; return; }
      const tKind = t.kind || TRAFFIC_KINDS[(t.variant || 0) % TRAFFIC_KINDS.length];
      const tKey = 'traffic|' + tKind + '|' + t.color;
      if (slot.key !== tKey || !slot.car) {
        if (slot.car) { slot.group.remove(slot.car); disposeGroup(slot.car); }
        slot.car = buildTrafficCar(tKind, t.color);
        slot.group.add(slot.car);
        slot.group.userData = slot.car.userData;
        slot.key = tKey;
      }
      placeCar(slot.group, state, t.at, t.lane, t.dir < 0 ? Math.PI : (t.yaw || 0), 0, Math.abs(t.speed), dt, 0); // contramão vem de frente
      slot.group.visible = true;
    });

    // obstáculos + nitro (pools por tipo, só os próximos)
    const usedObs = { cone: 0, barrel: 0, crate: 0, barrier: 0, ramp: 0 };
    for (const o of state.obstacles) {
      const d = o.at - me.progress;
      if (o.hit || d < -15 || d > 300) continue;
      const pool = obstaclePool[o.type];
      if (!pool || usedObs[o.type] >= pool.length) continue;
      const g = pool[usedObs[o.type]++];
      const f = trackFrame(state, o.at, o.lane);
      g.position.set(f.x, f.y, f.z);
      g.rotation.y = -f.h + (o.type === 'crate' ? hash(o.seed) * 0.7 : 0);
      g.visible = true;
    }
    for (const type in obstaclePool) obstaclePool[type].forEach((g, i) => { if (i >= usedObs[type]) g.visible = false; });
    let usedPk = 0;
    for (const pk of state.nitroPickups) {
      const d = pk.at - me.progress;
      if (pk.taken || d < -12 || d > 300 || usedPk >= pickupPool.length) continue;
      const g = pickupPool[usedPk++];
      const f = trackFrame(state, pk.at, pk.lane);
      g.position.set(f.x, f.y + 1.05 + Math.sin(now / 260 + pk.seed) * 0.22, f.z);
      g.rotation.y = now / 420 + pk.seed;
      g.visible = true;
    }
    pickupPool.forEach((g, i) => { if (i >= usedPk) g.visible = false; });

    // postes: brilho + reflexo molhado perto do jogador
    const lampSpots = scene.userData.lampSpots || [];
    let li = 0;
    for (const t of lampSpots) {
      const d = t.s - me.progress;
      if (d < -30 || d > 240 || li >= lampGlows.length) continue;
      const sp = lampGlows[li], st = streaks[li]; li++;
      sp.position.set(t.x, t.y, t.z); sp.visible = true;
      if (false) {
        const f = trackFrame(state, t.s + 4, t.side * (ROAD_HALF - 1.6) / LANE_M);
        st.position.set(f.x, f.y + 0.045, f.z);
        st.rotation.z = f.h;
        st.material.opacity = 0.30 * theme.wet * clamp(1 - Math.abs(d) / 240, 0.15, 1);
        st.visible = true;
      }
    }
    for (; li < lampGlows.length; li++) { lampGlows[li].visible = false; streaks[li].visible = false; }

    // semáforos e viadutos reposicionados à frente
    trafficLights.forEach((g, i) => {
      const spacing = 640;
      let sAt = Math.floor((me.progress - 60) / spacing) * spacing + i * spacing + 320;
      const side = i % 2 ? 1 : -1;
      const f = trackFrame(state, clamp(sAt, 0, state.raceLength), side * (ROAD_HALF + 2.6) / LANE_M);
      g.position.set(f.x, f.y, f.z);
      g.rotation.y = -f.h + Math.PI;
      g.visible = sAt > 80 && sAt < state.raceLength - 60;
    });
    viaducts.forEach((g, i) => {
      const spacing = 1050;
      let sAt = Math.floor((me.progress - 80) / spacing) * spacing + i * spacing + 700;
      const f = trackFrame(state, clamp(sAt, 0, state.raceLength), 0);
      g.position.set(f.x, f.y, f.z);
      g.rotation.y = -f.h;
      g.visible = sAt > 120 && sAt < state.raceLength - 40;
    });
    // chevrons na curva à frente
    const curvAhead = state.curvatureAt(me.progress + 170);
    chevrons.forEach((g, i) => {
      if (Math.abs(curvAhead) < 0.0012) { g.visible = false; return; }
      const dir = Math.sign(curvAhead);
      const sAt = me.progress + 95 + i * 42;
      const f = trackFrame(state, clamp(sAt, 0, state.raceLength), -dir * (ROAD_HALF + 3.1) / LANE_M);
      g.position.set(f.x, f.y, f.z);
      g.rotation.y = -f.h;
      g.children[1].scale.x = dir > 0 ? 1 : -1;
      g.visible = sAt < state.raceLength;
      g.scale.set(1, 1, 1); // placa fixa, sem pulsar
    });
    // bandeiras do pórtico ondulando
    for (const gantry of [startGantry, finishGantry]) {
      if (!gantry) continue;
      gantry.children.forEach(c => {
        if (c.name && c.name.startsWith('flag')) c.rotation.y = Math.sin(now / 190 + c.position.x) * 0.35;
      });
    }

    // partículas: spray molhado, fumaça de drift/freio, faíscas de impacto
    const speedMs = me.speed / 3.6;
    const rearX = pf.x - pf.fwdX * 2.1, rearZ = pf.z - pf.fwdZ * 2.1;
    if ((weather ? weather.wet : theme.wet) > 0.2 && me.speed > 130 && state.racing) {
      for (let i = 0; i < 3; i++) {
        const sd = i % 2 ? 1 : -1;
        emit(smokePts,
          rearX + pf.rightX * sd * 0.85, pf.y + 0.25, rearZ + pf.rightZ * sd * 0.85,
          -pf.fwdX * speedMs * 0.35 + (Math.random() - 0.5) * 2, 1.6 + Math.random() * 2.2,
          -pf.fwdZ * speedMs * 0.35 + (Math.random() - 0.5) * 2,
          0.55 + Math.random() * 0.4, 0.82, 0.88, 0.95);
      }
    }
    if (state.racing && ((Math.abs(me.steerVel || 0) > 1.15 && me.speed > 120) || (state.braking && me.speed > 90))) {
      for (const sd of [-1, 1]) emit(smokePts,
        rearX + pf.rightX * sd * 0.85, pf.y + 0.22, rearZ + pf.rightZ * sd * 0.85,
        (Math.random() - 0.5) * 2.4, 0.8 + Math.random(), (Math.random() - 0.5) * 2.4,
        0.8 + Math.random() * 0.5, 0.88, 0.89, 0.92);
    }
    if (state.sparkBurst) { // game.js avisa impacto: {lane, strength}
      const sb = state.sparkBurst;
      const sx = pf.x + pf.rightX * sb.lane * LANE_M, sz = pf.z + pf.rightZ * sb.lane * LANE_M;
      for (let i = 0; i < Math.round(14 + sb.strength * 26); i++) {
        emit(sparkPts, sx, pf.y + 0.55, sz,
          (Math.random() - 0.5) * 11, Math.random() * 5.5, (Math.random() - 0.5) * 11,
          0.3 + Math.random() * 0.45, 1, 0.62 + Math.random() * 0.3, 0.16);
      }
      state.sparkBurst = null;
    }
    updateRain(dt, pf, speedMs);
    updatePoints(sparkPts, dt, 9.5, 0.4);
    updatePoints(smokePts, dt, -0.7, 1.6);

    // céu/nuvens/montanhas/estrelas/sol acompanham o jogador
    const sky = scene.userData.sky;
    if (sky) sky.position.set(pf.x, pf.y, pf.z);
    if (cloudGroup) { cloudGroup.position.set(pf.x, pf.y, pf.z); cloudGroup.rotation.y += dt * 0.0022; }
    if (cloudLayer2) { cloudLayer2.position.set(pf.x, pf.y, pf.z); cloudLayer2.rotation.y -= dt * 0.0013; }
    for (const cg of [cloudGroup, cloudLayer2]) if (cg) for (const sp of cg.children)
      if (sp.material && sp.userData.baseOpacity !== undefined)
        sp.material.opacity = sp.userData.baseOpacity * (0.45 + (weather ? weather.cloudCover : 0.5) * 0.95);
    if (stars && stars.material) stars.material.opacity = 0.9 * (1 - (weather ? weather.cloudCover : 0) * 0.75);
    if (mountainGroup) mountainGroup.position.set(pf.x, pf.y - 4, pf.z);
    if (stars) stars.position.set(pf.x, pf.y, pf.z);
    const sunDir = sunDirFor(state.map, theme);
    if (skyMat) skyMat.uniforms.sunDir.value.copy(sunDir);
    if (sunSprite) {
      sunSprite.position.set(pf.x + sunDir.x * 780, pf.y + sunDir.y * 780, pf.z + sunDir.z * 780);
      sunSprite.material.opacity = (sunSprite.userData.baseOpacity || 0.98) * (weather ? clamp(weather.daylight, 0.25, 1) * (1 - weather.cloudCover * 0.55) : 1);
    }
    if (sunLight) {
      sunLight.position.set(pf.x + sunDir.x * 150, pf.y + sunDir.y * 150, pf.z + sunDir.z * 150);
      sunLight.target.position.set(pf.x, pf.y, pf.z);
    }
    if (neonFill1) neonFill1.position.set(pf.x - pf.rightX * 16, pf.y + 9, pf.z - pf.rightZ * 16);
    if (neonFill2) neonFill2.position.set(pf.x + pf.rightX * 16, pf.y + 9, pf.z + pf.rightZ * 16);

    // câmera chase (baixa e perto, estilo referências) + intro da contagem
    const speedK = clamp(me.speed / 330, 0, 1);
    const camMode = state.cameraMode || 'chase';
    playerCar.visible = camMode !== 'cockpit'; // cockpit: painel é overlay 2D do game.js
    const backDist = CAMERA_BACK - speedK * 0.8 + (state.usingNitro ? 0.7 : 0); // v9: mais perto
    let tx = pf.x - pf.fwdX * backDist + pf.rightX * clamp(-(me.steerVel || 0) * 0.55, -1.6, 1.6);
    let ty = pf.y + 2.62 + speedK * 0.14; // v12: altura de câmera real, estável
    let tz = pf.z - pf.fwdZ * backDist + pf.rightZ * clamp(-(me.steerVel || 0) * 0.55, -1.6, 1.6);
    let lookX = pf.x + pf.fwdX * 15, lookY = elevAt(me.progress + 15) + 1.25, lookZ = pf.z + pf.fwdZ * 15; // olhar acompanha a ladeira
    if (!state.countdown && camMode === 'cockpit') {
      tx = pf.x + pf.fwdX * 0.15 - pf.rightX * 0.38;
      ty = pf.y + 1.22 + jumpLift;
      tz = pf.z + pf.fwdZ * 0.15 - pf.rightZ * 0.38;
      lookX = pf.x + pf.fwdX * 34 + pf.rightX * clamp((me.steerVel || 0) * 2.2, -3, 3);
      lookY = pf.y + 1.05; lookZ = pf.z + pf.fwdZ * 34 + pf.rightZ * clamp((me.steerVel || 0) * 2.2, -3, 3);
      camPos.init = false;
    } else if (!state.countdown && camMode === 'hood') {
      tx = pf.x + pf.fwdX * 1.55; ty = pf.y + 1.08 + jumpLift; tz = pf.z + pf.fwdZ * 1.55;
      lookX = pf.x + pf.fwdX * 36; lookY = pf.y + 0.9; lookZ = pf.z + pf.fwdZ * 36;
      camPos.init = false;
    }
    if (state.countdown) {
      const k = clamp(state.countdownK || 0, 0, 1);
      const e = k * k * (3 - 2 * k);
      const ix = pf.x + pf.fwdX * 13.5 + pf.rightX * 6.5;
      const iy = pf.y + 1.5;
      const iz = pf.z + pf.fwdZ * 13.5 + pf.rightZ * 6.5;
      tx = lerp(ix, tx, e); ty = lerp(iy, ty, e); tz = lerp(iz, tz, e);
      lookX = pf.x; lookY = pf.y + 0.8; lookZ = pf.z;
      camPos.init = false;
    }
    if (!camPos.init) { camPos.x = tx; camPos.y = ty; camPos.z = tz; camPos.init = true; }
    const smooth = state.countdown ? 1 : 1 - Math.pow(0.0001, dt); // ~responsivo sem tremer
    camPos.x = lerp(camPos.x, tx, smooth);
    camPos.y = lerp(camPos.y, ty, smooth);
    camPos.z = lerp(camPos.z, tz, smooth);
    const shakeAmp = (state.shake || 0) * 0.16 + (me.speed > 290 ? (me.speed - 290) / 2200 : 0); // vibração mínima, como vídeo real
    camera.position.set(
      camPos.x + (Math.random() - 0.5) * shakeAmp,
      camPos.y + (Math.random() - 0.5) * shakeAmp * 0.7,
      camPos.z + (Math.random() - 0.5) * shakeAmp);
    camera.lookAt(lookX, lookY, lookZ);
    const targetFov = 62 + speedK * 7 + (state.usingNitro ? 5 : 0); // v12 FOV de lente real, abre pouco
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = lerp(camera.fov, targetFov, 0.05);
      camera.updateProjectionMatrix();
    }
    // v10.0: reflexo dinâmico na corrida só no Ultra (como o PS5 Pro);
    // ritmo/resolução adaptativos pra não derrubar o fps.
    cubeInRace = !!(preset().cubeRace && quality > 0.5);
    if (cubeInRace) {
      cubeTimer -= dt;
      const interval = quality > 0.85 ? 0.16 : 0.34;
      if (cubeTimer <= 0) {
        cubeTimer = interval;
        if (updateCubeReflection(scene, pf.x, pf.y + 1.05, pf.z)) {
          applyReflection(playerCar, cubeRT.texture);
          for (const rm of (scene.userData.roadMats || [])) rm.envMap = cubeRT.texture; // reflexo no asfalto molhado
          if (seaMatRef) seaMatRef.envMap = cubeRT.texture;
        }
      }
    } else if (playerCar && playerCar.userData._dynRefl) {
      applyReflection(playerCar, null);
      for (const rm of (scene.userData.roadMats || [])) rm.envMap = envMap;
      if (seaMatRef) seaMatRef.envMap = envMap;
    }
    if (playerCar) playerCar.userData._dynRefl = cubeInRace;
    renderWithPost(scene, { speedK: clamp((me.speed - 170) / 170, 0, 1) });
    return true;
  }

  // ---------- v13.0 pós-processamento de cinema (shader próprio) ----------
  // Um passe em tela cheia sobre a cena renderizada num alvo (com MSAA no
  // WebGL2 nos presets altos): bloom seletivo por luminância (sol, faróis,
  // letreiros), vinheta de lente, grão de filme sutil, aberração cromática
  // mínima nas bordas em alta velocidade, FXAA e profundidade de campo leve
  // (tilt-shift) no showroom/pódio. Básico desliga tudo e renderiza direto.
  function effectiveMsaa() {
    // MSAA em render target só com WebGL2 de verdade e fora do celular:
    // no Safari/iPhone isso pode gerar framebuffer incompleto/tela preta.
    if (!preset().msaa || isCoarsePtr()) return 0;
    if (!renderer || !renderer.capabilities || !renderer.capabilities.isWebGL2) return 0;
    return preset().msaa;
  }
  function ensurePost() {
    if (postBroken || !preset().post || typeof THREE.WebGLRenderTarget !== 'function' || typeof THREE.ShaderMaterial !== 'function') return false;
    if (postRT && postMat) return true;
    try {
      const size = new THREE.Vector2();
      if (renderer.getDrawingBufferSize) renderer.getDrawingBufferSize(size);
      // teto do alvo do pós: Full HD+ inteiro pesava demais no celular
      const capW = isCoarsePtr() ? 1600 : 2560;
      const scale = Math.min(1, capW / Math.max(2, size.x || canvasEl.width || 1280));
      const w = Math.max(2, Math.round((size.x || canvasEl.width || 1280) * scale));
      const h = Math.max(2, Math.round((size.y || canvasEl.height || 720) * scale));
      postRT = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat, depthBuffer: true,
      });
      if (effectiveMsaa() && 'samples' in postRT) postRT.samples = effectiveMsaa();
      postRT.texture.encoding = THREE.sRGBEncoding; // cena sai codificada como no canvas
      postMat = new THREE.ShaderMaterial({
        depthTest: false, depthWrite: false,
        uniforms: {
          tDiffuse: { value: postRT.texture },
          uRes: { value: new THREE.Vector2(w, h) },
          uTime: { value: 0 }, uStrength: { value: preset().post },
          uSpeed: { value: 0 }, uDof: { value: 0 }, uFxaa: { value: 1 },
        },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `
          varying vec2 vUv;
          uniform sampler2D tDiffuse; uniform vec2 uRes;
          uniform float uTime, uStrength, uSpeed, uDof, uFxaa;
          float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
          float hash21(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
          vec3 fetch(vec2 uv){ return texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb; }
          void main(){
            vec2 uv = vUv;
            vec2 d = uv - 0.5;
            float r2 = dot(d, d);
            vec2 px = 1.0 / uRes;
            // aberração cromática mínima nas bordas, só em alta velocidade
            float ca = (0.0016 * uSpeed + 0.00035) * uStrength;
            vec3 col;
            col.r = fetch(uv + d * ca).r;
            col.g = fetch(uv).g;
            col.b = fetch(uv - d * ca).b;
            // FXAA leve: mistura com a média dos vizinhos onde há borda dura
            if (uFxaa > 0.5) {
              vec3 n = fetch(uv + vec2(0.0, px.y)), s2 = fetch(uv - vec2(0.0, px.y));
              vec3 e = fetch(uv + vec2(px.x, 0.0)), w2 = fetch(uv - vec2(px.x, 0.0));
              float lC = lum(col);
              float lMin = min(lC, min(min(lum(n), lum(s2)), min(lum(e), lum(w2))));
              float lMax = max(lC, max(max(lum(n), lum(s2)), max(lum(e), lum(w2))));
              float edge = clamp((lMax - lMin) * 6.0, 0.0, 0.65);
              col = mix(col, (n + s2 + e + w2) * 0.25, edge * 0.55);
            }
            // profundidade de campo leve (tilt-shift) no showroom/pódio
            if (uDof > 0.01) {
              float blurK = smoothstep(0.16, 0.52, abs(uv.y - 0.46)) * uDof;
              vec3 acc = col; float wsum = 1.0;
              for (int i = 0; i < 8; i++) {
                float a = float(i) * 0.7853981;
                vec2 off = vec2(cos(a), sin(a)) * px * (2.0 + blurK * 7.0);
                acc += fetch(uv + off); wsum += 1.0;
              }
              col = mix(col, acc / wsum, blurK * 0.85);
            }
            // bloom seletivo: só o que passa do limiar de luminância floresce
            vec3 bloom = vec3(0.0); float bw = 0.0;
            for (int i = 0; i < 12; i++) {
              float a = float(i) * 2.39996; // espiral de Vogel
              float rad = (float(i) + 1.0) / 12.0;
              vec2 off = vec2(cos(a), sin(a)) * rad * px * 26.0;
              vec3 smp = fetch(uv + off);
              float b = smoothstep(0.72, 1.0, lum(smp));
              bloom += smp * b; bw += 1.0;
            }
            col += (bloom / bw) * 0.85 * uStrength;
            // vinheta de lente + grão de filme sutil
            col *= 1.0 - r2 * 0.62 * uStrength;
            col += (hash21(uv * uRes + fract(uTime) * 371.0) - 0.5) * 0.028 * uStrength;
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      postScene = new THREE.Scene();
      postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
      quad.frustumCulled = false;
      postScene.add(quad);
      return true;
    } catch (e) { postBroken = true; noteDegraded('pós-processamento', e); postRT = null; postMat = null; return false; }
  }
  function renderWithPost(sceneRef, opts) {
    const o = opts || {};
    // rede de segurança: se o fps cair, o pós cede antes da resolução
    let wantPost = false;
    try { wantPost = preset().post > 0 && quality > 0.55 && ensurePost(); } catch (e) { wantPost = false; }
    postActive = !!wantPost;
    if (!wantPost) { renderer.render(sceneRef, camera); return false; }
    try {
      const size = new THREE.Vector2();
      if (renderer.getDrawingBufferSize) renderer.getDrawingBufferSize(size);
      const capW = isCoarsePtr() ? 1600 : 2560;
      const scale = Math.min(1, capW / Math.max(2, size.x || 1280));
      const tw = Math.max(2, Math.round((size.x || 1280) * scale));
      const th = Math.max(2, Math.round((size.y || 720) * scale));
      if (tw > 1 && (postRT.width !== tw || postRT.height !== th)) {
        postRT.setSize(tw, th);
        if (effectiveMsaa() && 'samples' in postRT) postRT.samples = effectiveMsaa();
        postMat.uniforms.uRes.value.set(tw, th);
      }
      postMat.uniforms.uTime.value = performance.now() / 1000;
      postMat.uniforms.uStrength.value = preset().post;
      postMat.uniforms.uSpeed.value = clamp(o.speedK || 0, 0, 1);
      postMat.uniforms.uDof.value = o.dof ? preset().post : 0;
      renderer.setRenderTarget(postRT);
      renderer.render(sceneRef, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
      // erro de GL (shader/framebuffer) não lança exceção: detecta e desliga o pós
      try {
        const gl = renderer.getContext && renderer.getContext();
        if (gl && gl.getError && gl.getError() !== 0) throw new Error('erro de GL no pós-processamento');
      } catch (e) { throw e; }
      postFrames++;
      return true;
    } catch (e) {
      postBroken = true; postActive = false; noteDegraded('pós-processamento', e);
      try { renderer.setRenderTarget(null); } catch (e2) {}
      renderer.render(sceneRef, camera); // direto, sem pós: a corrida continua
      return false;
    }
  }

  // ---------- showroom do menu + pódio do fim de corrida (v5.0) ----------
  let showScene = null, showCar = null, showKey = '', showPlatform = null, showT0 = 0;
  function buildShowroom() {
    showScene = new THREE.Scene();
    showScene.fog = new THREE.Fog(0x11151c, 26, 70);
    const env = makeEnvMap('cidade');
    // fundo em cúpula escura com faixa de luz no horizonte
    const bg = new THREE.Mesh(new THREE.SphereGeometry(60, 24, 14), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vDir;
        void main(){ float y = clamp(vDir.y, -0.2, 1.0);
          vec3 c = mix(vec3(0.13,0.16,0.20), vec3(0.03,0.04,0.06), smoothstep(-0.05, 0.75, y));
          c += vec3(0.10,0.13,0.16) * pow(max(1.0 - abs(vDir.y - 0.02) * 5.0, 0.0), 3.0); // estúdio neutro v12
          gl_FragColor = vec4(c, 1.0); }`,
    }));
    showScene.add(bg);
    showScene.add(new THREE.HemisphereLight(0xdfe6ec, 0x23262c, 0.78));
    const key = new THREE.DirectionalLight(0xfff8ee, 1.55);
    key.position.set(7, 11, 5); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -9; key.shadow.camera.right = 9;
    key.shadow.camera.top = 9; key.shadow.camera.bottom = -9;
    showScene.add(key);
    const rim = new THREE.PointLight(0xc4d4e2, 0.85, 42); rim.position.set(-10, 4.5, -8); showScene.add(rim);
    const rim2 = new THREE.PointLight(0xe2d4c4, 0.55, 42); rim2.position.set(11, 3.2, -9); showScene.add(rim2);
    // chão refletivo (material brilhante + reflexo espelhado falso do carro)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(34, 48),
      new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.32, metalness: 0.35, envMap: env, envMapIntensity: 0.85 })); // piso de estúdio
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    showScene.add(floor);
    // anel de luz da plataforma giratória
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.55, 4.78, 64),
      new THREE.MeshBasicMaterial({ color: 0xd8dde0, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
    showScene.add(ring);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(4.55, 4.75, 0.16, 64),
      new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.42, metalness: 0.35, envMap: env, envMapIntensity: 0.65 }));
    disc.position.y = 0.08; disc.receiveShadow = true;
    showScene.add(disc);
    // faixas de luz verticais ao fundo (estúdio)
    for (let i = 0; i < 7; i++) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 15),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0x3d4a56 : 0x4d5d6a, transparent: true, opacity: 0.42, fog: false }));
      const ang = -0.95 + i * 0.32;
      strip.position.set(Math.sin(ang) * 30, 6.5, -Math.cos(ang) * 30);
      strip.lookAt(0, 6.5, 0);
      showScene.add(strip);
    }
    showPlatform = new THREE.Group();
    showScene.add(showPlatform);
    showScene.userData.env = env;
  }
  let showBroken = false;
  function renderShowroom(state) {
    if (!supported || showBroken) return false;
    try { return renderShowroomReal(state); }
    catch (e) { showBroken = true; noteDegraded('showroom 3D', e); return false; }
  }
  function renderShowroomReal(state) {
    if (!showScene) buildShowroom();
    const now = performance.now();
    if (!showT0) showT0 = now;
    const t = (now - showT0) / 1000;
    const key = state.variant + '|' + state.color + '|' + JSON.stringify(state.custom || {}) + '|' + (state.podium ? 'podium' : 'menu');
    if (!showCar || showKey !== key) {
      if (showCar) { showPlatform.remove(showCar); disposeGroup(showCar); }
      showCar = new THREE.Group();
      const car = buildCar(state.variant, state.color, state.custom);
      showCar.add(car);
      // reflexo no chão: cópia espelhada translúcida
      const refl = buildCar(state.variant, state.color, state.custom);
      refl.scale.y = -0.92; refl.position.y = 0.04;
      refl.traverse(o => {
        if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.20; o.material.depthWrite = false; }
        o.castShadow = false;
      });
      showCar.add(refl);
      if (state.podium) {
        const stepMat = new THREE.MeshStandardMaterial({ color: 0x1b2637, roughness: 0.35, metalness: 0.5, envMap: showScene.userData.env, envMapIntensity: 0.8 });
        const gold = new THREE.MeshStandardMaterial({ color: 0x8a7434, emissive: 0x6d5a24, emissiveIntensity: 0.22, roughness: 0.35, metalness: 0.8 });
        const podium = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.35, 0.85, 48), stepMat);
        podium.position.y = -0.42; podium.receiveShadow = true;
        showCar.add(podium);
        const trim = new THREE.Mesh(new THREE.TorusGeometry(3.12, 0.045, 8, 64), gold);
        trim.rotation.x = Math.PI / 2; trim.position.y = 0.02;
        showCar.add(trim);
        car.position.y = 0.86; refl.visible = false;
      }
      showPlatform.add(showCar);
      showKey = key;
    }
    showPlatform.rotation.y = state.podium ? Math.sin(t * 0.22) * 0.5 + 0.65 : t * 0.30;
    // v10.0: reflexo dinâmico no menu/showroom/pódio (CubeCamera em tempo real)
    cubeInRace = false;
    if (preset().cube && showCar) {
      cubeTimer -= 1 / 60;
      if (cubeTimer <= 0) {
        cubeTimer = presetName === 'ultra' ? 0.05 : presetName === 'alto' ? 0.10 : 0.20;
        if (updateCubeReflection(showScene, 0, 1.15, 0)) applyReflection(showCar.children[0], cubeRT.texture);
      }
    }
    if (showCar) { showCar.position.y = state.podium ? 0.02 : 0.18; const carMesh = showCar.children[0]; if (carMesh && carMesh.userData.wheels) for (const w of carMesh.userData.wheels) w.spinG.rotation.x -= 0.012; }
    const camAng = state.podium ? 0.62 : 0.78 + Math.sin(t * 0.11) * 0.16;
    const camDist = state.podium ? 11.2 : 9.8;
    camera.position.set(Math.sin(camAng) * camDist, state.podium ? 3.1 : 2.55 + Math.sin(t * 0.17) * 0.35, Math.cos(camAng) * camDist);
    camera.lookAt(0, 0.78, 0);
    if (Math.abs(camera.fov - 42) > 0.05) { camera.fov = 42; camera.updateProjectionMatrix(); }
    exposureCur = lerp(exposureCur, 1.0, 0.08); renderer.toneMappingExposure = exposureCur;
    renderWithPost(showScene, { dof: true }); // profundidade de campo leve no estúdio
    return true;
  }

  function applySize() {
    if (!renderer || !canvasEl) return;
    const w = canvasEl.clientWidth || innerWidth, h = canvasEl.clientHeight || innerHeight;
    // v8.0: resolução DE VERDADE — altura interna exatamente a escolhida
    // (144p…Full HD+), sem teto de DPR e sem redução adaptativa de tamanho.
    const dpr = displayResH / Math.max(1, h);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    if (camera) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
  }

  function init() {
    canvasEl = document.getElementById('game3d');
    if (!canvasEl || typeof THREE === 'undefined') { supported = false; return false; }
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
    } catch (e) { supported = false; return false; }
    if (!renderer || !renderer.getContext()) { supported = false; return false; }
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0; // v12 grade natural de câmera (ACES, sem estourar)
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    camera = new THREE.PerspectiveCamera(63, 16 / 9, 0.3, 1600);
    canvasEl.addEventListener('webglcontextlost', e => {
      e.preventDefault(); supported = false; builtMap = null; showScene = null; showKey = ''; showCar = null;
      postRT = null; postMat = null; postScene = null; noteDegraded('contexto WebGL perdido');
    });
    canvasEl.addEventListener('webglcontextrestored', () => {
      supported = true; builtMap = null; showScene = null; showKey = ''; showCar = null; showBroken = false;
      postBroken = false; cubeBroken = false; worldBrokenKey = '';
      prewarmState = { map: null, total: 0, done: 0, ready: false, queued: false };
      if (lastRaceState) prewarm({ map: lastRaceState.map, state: lastRaceState });
    });
    supported = true;
    applySize();
    addEventListener('resize', applySize);
    addEventListener('orientationchange', () => setTimeout(applySize, 80));
    return true;
  }

  function setDisplay(opts) {
    const o = opts || {};
    let rebuild = false;
    if (o.resH && o.resH !== displayResH) displayResH = o.resH;
    if (o.preset && PRESETS[o.preset] && o.preset !== presetName) { presetName = o.preset; rebuild = true; }
    if (renderer) {
      renderer.shadowMap.enabled = preset().shadow > 0;
      applySize();
    }
    if (rebuild) { builtMap = null; showScene = null; showKey = ''; showCar = null; cubeTimer = 0; showBroken = false;
      postBroken = false; cubeBroken = false; worldBrokenKey = ''; prewarmQueue = [];
      prewarmState = { map: null, total: 0, done: 0, ready: false, queued: false };
      if (postRT && postRT.dispose) postRT.dispose(); postRT = null; postMat = null; postScene = null; } // cenário/sombras/reflexo/pós do novo preset
    if (!preset().cube && cubeRT) { if (cubeRT.dispose) cubeRT.dispose(); cubeRT = null; cubeCam = null; cubeRes = 0; }
  }
  function getDisplay() {
    return { resH: displayResH, preset: presetName, shadow: preset().shadow, particle: preset().particle,
      detail: preset().detail, fogFar: preset().fogFar,
      cube: preset().cube, cubeRace: preset().cubeRace, clearcoat: preset().clearcoat, weather: preset().weather,
      tex: texSize(), post: postBroken ? 0 : preset().post, msaa: effectiveMsaa(),
      width: canvasEl ? canvasEl.width : 0, height: canvasEl ? canvasEl.height : 0 };
  }
  // Estado v10.0 pra testes/diagnóstico (reflexo, clima, exposição)
  function getFxState() {
    return {
      version: '13.1', preset: presetName, grade: GRADE.name, saturation: GRADE.saturation, warmth: GRADE.warmth, cubeRes, cubeUpdates, cubeInRace,
      post: { strength: preset().post, active: postActive, frames: postFrames, msaa: effectiveMsaa(), broken: postBroken },
      textures: { size: texSize(), cached: pbrCache.size, anisotropy: maxAniso(), broken: pbrBroken },
      prewarm: { ...prewarmState }, worldReady: isWorldReady(prewarmState.map || builtMap),
      degraded: [...degraded], lastError,
      playerParts: playerCar ? playerCar.userData.partCount : null,
      playerVertices: playerCar ? playerCar.userData.vertexCount : null,
      clearcoat: preset().clearcoat,
      playerClearcoat: playerCar ? (playerCar.userData.clearcoat || 0) : null,
      exposure: exposureCur, exposureTarget,
      weather: weather ? { ...weather } : null,
    };
  }
  window.Race3D = {
    init, setDisplay, getDisplay, getFxState, paintMaterial, stepWeather, stepExposure, initWeather, CLIMATE, GRADE, THEMES,
    buildCar, buildTrafficCar, pbrSet, TRAFFIC_KINDS, PRESETS,
    prewarm, isWorldReady,
    render,
    renderShowroom,
    resize: applySize,
    get supported() { return supported; },
    LANE_M, ROAD_HALF, elevAt, CAR_SHAPES, cameraBackDist: CAMERA_BACK,
    decorClearance: { busStop: 2.1, shrub: 3.4, grassTuft: 3.2, wires: 2.35, building: 3.4, sign: 4.6, tree: 4.4, lamp: 2.35, trafficLight: 2.6, chevron: 3.1, grandstand: 11.5, billboard: 7.4, viaductPillar: 3.6, hedge: 3.57, bench: 2.77, awning: 4.3, farBuilding: 36, lighthouse: 17.5, umbrella: 9.1, barrier: 0.9, yacht: 39.9, tunnelWall: 1.85, shrub: 3.85, plaza: 4.1, spire: 52, monument: 48, distBoard: 4.2, waterTower: 39.6, church: 34.5 },
  };
})();
