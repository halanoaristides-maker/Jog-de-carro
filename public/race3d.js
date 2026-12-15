// Asfalto Neon 12.1 — renderizador 3D (5 carros de coleção + vistas Mossoró/Barcelona, sobre a base estável da 12.0) + showroom/pódio do menu (WebGL/Three.js).
// v12.0: direção fotorrealista/natural — grade de cor fiel (sem saturação
// quente da v11), luz de câmera (ACES + exposição calibrada), materiais com
// textura (asfalto granulado, concreto com juntas, fachadas com sujeira),
// carros detalhados e motion blur discreto. Mantém reflexos dinâmicos via
// CubeCamera, pintura clearcoat, pupila adaptativa e clima dinâmico da v10,
// e a gameplay arcade da v11 (que vive no game.js).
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
    basico: { shadow: 0,    particle: 0.30, detail: 0.45, fogFar: 0.55, env: 0.45, clouds: 8,  cube: 0,   cubeRace: false, clearcoat: 0,    weather: 0 },
    medio:  { shadow: 1024, particle: 0.60, detail: 0.70, fogFar: 0.78, env: 0.80, clouds: 18, cube: 64,  cubeRace: false, clearcoat: 0.65, weather: 0.55 },
    alto:   { shadow: 2048, particle: 1.00, detail: 1.00, fogFar: 1.00, env: 1.15, clouds: 30, cube: 128, cubeRace: false, clearcoat: 0.9,  weather: 0.85 },
    ultra:  { shadow: 4096, particle: 1.45, detail: 1.30, fogFar: 1.18, env: 1.45, clouds: 44, cube: 128, cubeRace: true,  clearcoat: 1,    weather: 1 },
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
    t.anisotropy = 4;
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
  function asphaltTex(map) {
    return makeTex(512, 512, (g, w, h) => {
      const base = ({ neon: '#23242c', costa: '#3a3d40', mossoro: '#3b3835', barcelona: '#36393c', monaco: '#313336', canberra: '#383b3a' })[map] || '#35383b'; // v12 cinza natural de asfalto
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      // faixas de desgaste onde os pneus passam (5 faixas)
      for (let lane = 0; lane < 5; lane++) {
        const cx = (lane + 0.5) * w / 5;
        const grad = g.createLinearGradient(cx - w / 10, 0, cx + w / 10, 0);
        grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(0.32, 'rgba(0,0,0,.30)');
        grad.addColorStop(0.5, 'rgba(255,255,255,.045)'); grad.addColorStop(0.68, 'rgba(0,0,0,.30)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad; g.fillRect(cx - w / 10, 0, w / 5, h);
      }
      noiseOver(g, w, h, 9000, 0.13, true); // granulação fina do agregado
      for (let i = 0; i < 260; i++) { // pedrinhas claras/escuras do asfalto
        g.fillStyle = Math.random() > 0.5 ? 'rgba(210,214,218,.20)' : 'rgba(12,13,15,.28)';
        g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 0.8 + Math.random() * 1.8, 0, 7); g.fill();
      }
      for (let i = 0; i < 5; i++) { // manchas de óleo/água secas
        const ox = Math.random() * w, oy = Math.random() * h, orad = 22 + Math.random() * 55;
        const og = g.createRadialGradient(ox, oy, 2, ox, oy, orad);
        og.addColorStop(0, 'rgba(10,11,13,.30)'); og.addColorStop(1, 'rgba(10,11,13,0)');
        g.fillStyle = og; g.beginPath(); g.arc(ox, oy, orad, 0, 7); g.fill();
      }
      // remendos e rachaduras
      g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1.4;
      for (let i = 0; i < 7; i++) {
        g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y);
        for (let j = 0; j < 5; j++) { x += (Math.random() - 0.5) * 46; y += Math.random() * 34; g.lineTo(x, y); }
        g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,.20)';
      for (let i = 0; i < 4; i++) g.fillRect(Math.random() * w, Math.random() * h, 40 + Math.random() * 90, 26 + Math.random() * 60);
      // linhas de borda contínuas
      g.fillStyle = 'rgba(232,235,238,.82)'; // faixa de borda gasta
      g.fillRect(w * 0.012, 0, 6, h); g.fillRect(w * 0.988 - 6, 0, 6, h);
      noiseOver(g, w, h, 500, 0.20, false); // desgaste sobre a pintura das faixas
      // divisórias tracejadas das 5 faixas (tracejado ao longo do comprimento)
      for (let lane = 1; lane < 5; lane++) {
        const x = lane * w / 5;
        g.fillStyle = lane === 2 && map === 'cidade' ? 'rgba(214,178,84,.85)' : 'rgba(232,235,238,.80)';
        g.fillRect(x - 3.5, h * 0.06, 7, h * 0.42);
      }
    }, { repeat: true });
  }
  function sidewalkTex(map) {
    return makeTex(256, 256, (g, w, h) => {
      g.fillStyle = ({ neon: '#3a3c44', costa: '#cfc4ae', mossoro: '#b3a58e', barcelona: '#a99f92', monaco: '#9aa0a6', canberra: '#a8b09e' })[map] || '#a3a09a'; g.fillRect(0, 0, w, h); // concreto natural
      noiseOver(g, w, h, 3200, 0.11, true);
      for (let i = 0; i < 7; i++) { // sujeira/umidade no concreto
        const ox = Math.random() * w, oy = Math.random() * h, orad = 18 + Math.random() * 46;
        const og = g.createRadialGradient(ox, oy, 2, ox, oy, orad);
        og.addColorStop(0, 'rgba(52,50,44,.22)'); og.addColorStop(1, 'rgba(52,50,44,0)');
        g.fillStyle = og; g.beginPath(); g.arc(ox, oy, orad, 0, 7); g.fill();
      }
      g.strokeStyle = 'rgba(40,40,38,.45)'; g.lineWidth = 3; // juntas do concreto
      for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); }
      g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
    }, { repeat: true });
  }
  function groundTex(map) {
    return makeTex(256, 256, (g, w, h) => {
      g.fillStyle = ({ neon: '#1d2026', costa: '#7d9a5c', mossoro: '#97865e', barcelona: '#77806a', monaco: '#5d6b5e', canberra: '#6d9160' })[map] || '#6a6a60'; g.fillRect(0, 0, w, h);
      noiseOver(g, w, h, 2600, 0.14, true);
      if (['costa', 'canberra', 'barcelona'].includes(map)) for (let i = 0; i < 500; i++) {
        g.strokeStyle = `rgba(${40 + Math.random() * 60},${120 + Math.random() * 70},40,.5)`;
        const x = Math.random() * w, y = Math.random() * h;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 4, y - 4 - Math.random() * 5); g.stroke();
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
  function buildingTex(map, variant) {
    return makeTex(256, 512, (g, w, h) => {
      const base = (FACADES[map] || FACADES.cidade)[variant % 6];
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(0,0,0,.28)'); grad.addColorStop(0.18, 'rgba(255,255,255,.10)');
      grad.addColorStop(0.8, 'rgba(0,0,0,.05)'); grad.addColorStop(1, 'rgba(0,0,0,.34)');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      noiseOver(g, w, h, 1600, 0.08, true);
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
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.strokeRect(x, y, ww, hh);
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
    flakeTexCache.repeat.set(6, 6);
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
    const res = preset().cube;
    if (!res || typeof THREE.CubeCamera !== 'function' || typeof THREE.WebGLCubeRenderTarget !== 'function') return null;
    if (cubeCam && cubeRes === res) return cubeCam;
    if (cubeRT && cubeRT.dispose) cubeRT.dispose();
    cubeRT = new THREE.WebGLCubeRenderTarget(res, {
      generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    });
    cubeCam = new THREE.CubeCamera(0.25, 900, cubeRT);
    cubeRes = res; cubeTimer = 0;
    return cubeCam;
  }
  // Renderiza o entorno nas 6 faces do cubo a partir do carro: a lataria
  // passa a refletir pista, prédios, céu e carros próximos de verdade.
  function updateCubeReflection(sceneRef, x, y, z) {
    const cam = ensureCubeCamera();
    if (!cam || !renderer || !sceneRef) return false;
    cam.position.set(x, y, z);
    cam.update(renderer, sceneRef);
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
    // v12.1 coleção miniatura (arte original): rodas traseiras grandes, detalhes exagerados
    { len: 4.35, cab: 0.92, wing: 0.34, stripe: 0, suv: 0.10, kind: 'skullrod',     width: 1.90, wheelR: 0.38, rearWheel: 1.38, light: 'split', exhaust: 2 }, // Crânio Turbo
    { len: 4.62, cab: 0.80, wing: 0.58, stripe: 1, suv: 0,    kind: 'twinengine',   width: 1.98, wheelR: 0.39, rearWheel: 1.26, light: 'bar',   exhaust: 4 }, // Motor Duplo X
    { len: 4.55, cab: 0.98, wing: 0.34, stripe: 1, suv: 0.08, kind: 'bubblepickup', width: 1.90, wheelR: 0.37, rearWheel: 1.10, light: 'bar',   exhaust: 2 }, // Bolha Surf
    { len: 4.90, cab: 0.70, wing: 1.04, stripe: 0, suv: 0,    kind: 'batcar',       width: 2.06, wheelR: 0.41, rearWheel: 1.18, light: 'full',  exhaust: 2 }, // Morcego Noturno
    { len: 4.68, cab: 0.84, wing: 0.46, stripe: 2, suv: 0,    kind: 'muscleflame',  width: 1.96, wheelR: 0.39, rearWheel: 1.24, light: 'round', exhaust: 2 }, // Muscle Flamejante
  ];
  const ACCENTS = ['#00e5ff', '#69f0ae', '#ffd54a', '#ff5722', '#b388ff', '#00e5ff', '#ffd54a', '#40c4ff', '#ffab40', '#e040fb', '#7c4dff', '#ffffff', '#b388ff', '#ffd54a', '#ff9100', '#ffd54a', '#90caf9', '#ff6d00'];
  function bodyGeometry(shape, width, cabOnly) {
    const L = shape.len / 2;
    const s = new THREE.Shape();
    if (cabOnly) {
      s.moveTo(-L * 0.52, 0.62); s.quadraticCurveTo(-L * 0.40, shape.cab + 0.34, -L * 0.05, shape.cab + 0.38);
      s.quadraticCurveTo(L * 0.34, shape.cab + 0.34, L * 0.55, 0.66);
      s.lineTo(L * 0.55, 0.58); s.lineTo(-L * 0.52, 0.58); s.closePath();
    } else {
      s.moveTo(-L, 0.30);
      s.quadraticCurveTo(-L - 0.04, 0.62, -L * 0.86, 0.70);          // traseira
      s.quadraticCurveTo(-L * 0.55, 0.80, -L * 0.30, 0.82);          // tampa
      s.quadraticCurveTo(L * 0.25, 0.80, L * 0.62, 0.72);            // capô
      s.quadraticCurveTo(L * 0.96, 0.62, L, 0.42);                   // nariz
      s.quadraticCurveTo(L, 0.24, L * 0.88, 0.20);
      s.lineTo(-L * 0.88, 0.18);
      s.quadraticCurveTo(-L, 0.20, -L, 0.30);
    }
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: width, bevelEnabled: true, bevelThickness: 0.10, bevelSize: 0.09, bevelSegments: 3, steps: 1,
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

    // v12.1 detalhes dos carros de coleção (arte original, leve: primitivas mescladas)
    if (shape.kind === 'skullrod') { // caveira cromada na grade + motor exposto + escapamentos laterais
      const bone = new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.45, metalness: 0.25, envMap, envMapIntensity: 0.9 });
      const skullParts = [
        { geo: new THREE.SphereGeometry(0.30, 14, 12), y: 0.58, z: -L - 0.10, sx: 0.92, sy: 1.08, sz: 0.72 },
        { geo: box(0.34, 0.20, 0.22), y: 0.33, z: -L - 0.12 },
        { geo: box(0.52, 0.34, 0.85), y: 0.92, z: -L + 0.62 },
      ];
      group.add(new THREE.Mesh(mergeParts(skullParts), bone));
      const socketParts = [];
      for (const sd of [-1, 1]) socketParts.push({ geo: cyl(0.085, 0.085, 0.10, 12), x: sd * 0.13, y: 0.62, z: -L - 0.30, rx: Math.PI / 2 });
      socketParts.push({ geo: new THREE.ConeGeometry(0.06, 0.14, 4), y: 0.47, z: -L - 0.31, rx: Math.PI });
      group.add(new THREE.Mesh(mergeParts(socketParts), dark));
      const pipeParts = [];
      for (const sd of [-1, 1]) for (let i = 0; i < 3; i++)
        pipeParts.push({ geo: cyl(0.045, 0.045, 1.65, 8), x: sd * (W / 2 + 0.10), y: 0.42 + i * 0.13, z: 0.35, rx: Math.PI / 2 });
      for (const sd of [-1, 1]) pipeParts.push({ geo: cyl(0.07, 0.09, 0.42, 10), x: sd * 0.30, y: 1.16, z: -L + 0.62 });
      group.add(new THREE.Mesh(mergeParts(pipeParts), chrome));
    } else if (shape.kind === 'twinengine') { // dois compressores cromados lado a lado no capô
      const blowerParts = [], intakeParts = [];
      for (const sd of [-1, 1]) {
        blowerParts.push({ geo: box(0.46, 0.34, 0.78), x: sd * 0.40, y: 0.98, z: -L + 0.78 });
        blowerParts.push({ geo: cyl(0.13, 0.13, 0.80, 12), x: sd * 0.40, y: 1.18, z: -L + 0.78, rx: Math.PI / 2 });
        intakeParts.push({ geo: box(0.50, 0.13, 0.34), x: sd * 0.40, y: 1.30, z: -L + 0.62, rx: -0.18 });
      }
      group.add(new THREE.Mesh(mergeParts(blowerParts), chrome));
      group.add(new THREE.Mesh(mergeParts(intakeParts), dark));
    } else if (shape.kind === 'bubblepickup') { // cabine bolha de vidro + caçamba aberta
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.86, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass);
      dome.scale.set(0.92, 0.86, 1.28); dome.position.set(0, 0.78, -0.28); dome.castShadow = true;
      group.add(dome);
      const bedParts = [];
      for (const sd of [-1, 1]) bedParts.push({ geo: box(0.10, 0.34, 1.55), x: sd * (W / 2 - 0.06), y: 0.82, z: L - 0.85 });
      bedParts.push({ geo: box(W - 0.12, 0.34, 0.10), y: 0.82, z: L - 0.08 });
      bedParts.push({ geo: box(W - 0.24, 0.06, 1.50), y: 0.66, z: L - 0.85 });
      group.add(new THREE.Mesh(mergeParts(bedParts), paint));
      group.add(new THREE.Mesh(mergeParts([{ geo: box(0.9, 0.16, 0.5), y: 0.78, z: L - 0.85 }]), accent));
    } else if (shape.kind === 'batcar') { // barbatanas noturnas + nariz pontudo (sem símbolo)
      const finParts = [];
      for (const sd of [-1, 1]) {
        finParts.push({ geo: box(0.07, 0.95, 1.35), x: sd * (W / 2 - 0.10), y: 1.02, z: L - 0.62, rx: -0.38 });
        finParts.push({ geo: box(0.07, 0.55, 0.85), x: sd * (W / 2 - 0.10), y: 0.72, z: -L + 0.55, rx: 0.30 });
      }
      finParts.push({ geo: new THREE.ConeGeometry(0.34, 0.85, 4), y: 0.42, z: -L - 0.28, rx: -Math.PI / 2, ry: Math.PI / 4, sx: 1.7, sy: 1, sz: 0.62 });
      group.add(new THREE.Mesh(mergeParts(finParts), dark));
      const glowMat = new THREE.MeshStandardMaterial({ color: 0x10202e, emissive: 0x7fc4ff, emissiveIntensity: 2.0 });
      group.add(new THREE.Mesh(mergeParts([{ geo: box(W * 0.72, 0.06, 0.05), y: 0.60, z: -L - 0.04 }]), glowMat));
    } else if (shape.kind === 'muscleflame') { // chamas pintadas + scoop + para-choque cromado
      const flameMats = [0xff6d00, 0xff9100, 0xffc400].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.3, envMap, envMapIntensity: 0.8 }));
      flameMats.forEach((m, i) => {
        const parts = [];
        for (const sd of [-1, 1])
          parts.push({ geo: new THREE.ConeGeometry(0.16 - i * 0.03, 1.55 - i * 0.28, 6), x: sd * (W / 2 + 0.045), y: 0.52 + i * 0.14, z: 0.55 - i * 0.16, rx: -Math.PI / 2, sx: 0.28, sy: 1, sz: 1 });
        group.add(new THREE.Mesh(mergeParts(parts), m));
      });
      group.add(new THREE.Mesh(mergeParts([{ geo: box(0.52, 0.20, 0.62), y: 0.94, z: -L + 0.85 }]), dark));
      group.add(new THREE.Mesh(mergeParts([
        { geo: box(W * 0.96, 0.14, 0.12), y: 0.34, z: -L - 0.10 },
        { geo: box(W * 0.96, 0.14, 0.12), y: 0.34, z: L + 0.10 },
      ]), chrome));
    }
    // rodas (girando + esterçando na frente)
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.92, metalness: 0.05 });
    const wheels = [];
    const wheelR = shape.wheelR || 0.37;
    const rearR = wheelR * (shape.rearWheel || 1); // v12.1: traseira exagerada nos de coleção
    const wheelGeo = mergeParts([
      { geo: cyl(wheelR, wheelR, 0.30, 22), rz: Math.PI / 2 },
    ]);
    const rearWheelGeo = rearR === wheelR ? wheelGeo : mergeParts([
      { geo: cyl(rearR, rearR, 0.38, 24), rz: Math.PI / 2 },
    ]);
    const hubGeo = mergeParts([ // v12 raios finos + cubo
      { geo: cyl(wheelR * 0.20, wheelR * 0.20, 0.34, 12), rz: Math.PI / 2 },
      { geo: box(0.34, wheelR * 1.18, 0.055) }, { geo: box(0.34, wheelR * 1.18, 0.055), rx: Math.PI / 5 },
      { geo: box(0.34, wheelR * 1.18, 0.055), rx: -Math.PI / 5 }, { geo: box(0.34, wheelR * 1.18, 0.055), rx: Math.PI * 0.4 },
      { geo: box(0.34, wheelR * 1.18, 0.055), rx: -Math.PI * 0.4 },
    ]);
    const discGeo = mergeParts([{ geo: cyl(wheelR * 0.52, wheelR * 0.52, 0.30, 20), rz: Math.PI / 2 }]); // disco de freio
    const discMat = new THREE.MeshStandardMaterial({ color: 0x8f959c, metalness: 0.9, roughness: 0.38 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0x9e2b25, roughness: 0.5 });
    for (const [wx, wz, front] of [[-0.84, -1.42, 1], [0.84, -1.42, 1], [-0.84, 1.42, 0], [0.84, 1.42, 0]]) {
      const rNow = front ? wheelR : rearR;
      const steerG = new THREE.Group(); steerG.position.set(wx * (W / 1.86), rNow, wz);
      const spinG = new THREE.Group();
      const tire = new THREE.Mesh(front ? wheelGeo : rearWheelGeo, tireMat); tire.castShadow = true;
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
    group.userData = { wheels, flames, paint, glass, ledRed, len: shape.len, clearcoat: paint.userData.clearcoat || 0 };
    return group;
  }
  function disposeGroup(group) {
    group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (o.material.map && o.material.map.isCanvasTexture) o.material.map.dispose(); o.material.dispose(); }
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
  function ribbon(state, offA, offB, yOff, mat, vRepeat, colorFn) {
    const step = 6, n = Math.ceil((state.raceLength + 240) / step);
    const pos = [], nor = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const s = -120 + i * step;
      const pt = state.trackPoint(clamp(s, 0, state.raceLength), {});
      // fora do traçado (antes da largada/depois da chegada): extrapola reto
      let cx = pt.x, cz = -pt.y;
      if (s < 0) { cx += Math.sin(pt.h) * s; cz += -Math.cos(pt.h) * s; }
      if (s > state.raceLength) { const d = s - state.raceLength; cx += Math.sin(pt.h) * d; cz += -Math.cos(pt.h) * d; }
      const rx = Math.cos(pt.h), rz = Math.sin(pt.h), y = elevAt(clamp(s, 0, state.raceLength)) + yOff;
      pos.push(cx + rx * offA, y, cz + rz * offA, cx + rx * offB, y, cz + rz * offB);
      nor.push(0, 1, 0, 0, 1, 0);
      uv.push(0, s / vRepeat, 1, s / vRepeat);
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
    if (scene) { scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); } }); }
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

    // pista larga + calçadas + zebras + chão
    const roadMat = new THREE.MeshStandardMaterial({ // v12 asfalto seco fosco; molhado com brilho sutil
      map: asphaltTex(map), roughness: lerp(0.86, 0.30, theme.wet), metalness: 0.0,
      envMap, envMapIntensity: lerp(0.32, 1.05, theme.wet) * preset().env,
    });
    roadMatRef = roadMat;
    scene.add(ribbon(state, -ROAD_HALF, ROAD_HALF, 0, roadMat, 24));
    const walkMat = new THREE.MeshStandardMaterial({ map: sidewalkTex(map), roughness: 0.94, metalness: 0.0, envMap, envMapIntensity: 0.28 * preset().env });
    walkMat.map.repeat.set(1, 1);
    scene.add(ribbon(state, -ROAD_HALF - 3.4, -ROAD_HALF, 0.14, walkMat, 8));
    scene.add(ribbon(state, ROAD_HALF, ROAD_HALF + 3.4, 0.14, walkMat, 8));
    const curbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    const curbCol = i => {
      if (map === 'neon') return i % 2 ? [0.62, 0.16, 0.16] : [0.88, 0.88, 0.86];
      return i % 2 ? [0.66, 0.18, 0.16] : [0.90, 0.90, 0.88]; // zebra gasta, cores de rua real
    };
    scene.add(ribbon(state, -ROAD_HALF - 0.55, -ROAD_HALF, 0.05, curbMat, 6, curbCol));
    scene.add(ribbon(state, ROAD_HALF, ROAD_HALF + 0.55, 0.05, curbMat, 6, curbCol));
    const gTex = groundTex(map); gTex.repeat.set(30, 1);
    const groundMat = new THREE.MeshStandardMaterial({ map: gTex, roughness: 1 });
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
      const seaMat = new THREE.MeshStandardMaterial({ map: seaTex, roughness: 0.10, metalness: 0.0, envMap, envMapIntensity: 1.15 });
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
    const mMat = new THREE.MeshBasicMaterial({ color: ({ costa: 0x6d8a72, canberra: 0x6d8a72, mossoro: 0xa89478, barcelona: 0x8296a4, monaco: 0x7a8e9c, neon: 0x22262e })[map] || 0x8296a8, fog: true }); // perspectiva aérea: névoa clareia com a distância
    for (let i = 0; i < 16; i++) {
      const ang = i / 16 * Math.PI * 2 + hash(i * 7) * 0.3;
      const mH = 90 + hash(i * 5) * 110, mR = 150 + hash(i * 11) * 130;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(mR, mH, 7), mMat);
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
    const roofMat = new THREE.MeshStandardMaterial({ color: map === 'neon' ? 0x191938 : 0x6b6f78, roughness: 0.95 });
    perVariant.forEach((list, variant) => {
      if (!list.length) return;
      const facade = new THREE.MeshStandardMaterial({
        map: buildingTex(map, variant), roughness: 0.92, metalness: 0.0, envMap, envMapIntensity: 0.30 * preset().env,
        emissive: map === 'neon' ? 0xffffff : 0x000000, emissiveIntensity: map === 'neon' ? 0.30 : 0,
        emissiveMap: map === 'neon' ? buildingTex(map, variant) : null,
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
      trunkSpots.forEach((t, i) => {
        const f = trackFrame(state, clamp(t.s, 0, state.raceLength), t.side * t.off / LANE_M);
        dummy.rotation.set(0, hash(t.seed) * 3, 0); dummy.scale.set(1, 1, 1);
        dummy.position.set(f.x, f.y + 1.3, f.z); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
        const sc = 0.85 + hash(t.seed + 2) * 0.7;
        dummy.position.set(f.x, f.y + 3.6 * sc, f.z); dummy.scale.set(sc, sc * 1.12, sc); dummy.updateMatrix();
        canopies.setMatrixAt(i, dummy.matrix);
        dummy.position.set(f.x + f.rightX * t.side * 0.8, f.y + 4.5 * sc, f.z + f.rightZ * t.side * 0.8); dummy.scale.set(sc, sc, sc); dummy.updateMatrix();
        canopies2.setMatrixAt(i, dummy.matrix);
      });
      trunks.castShadow = canopies.castShadow = true;
      trunks.frustumCulled = canopies.frustumCulled = canopies2.frustumCulled = false;
      scene.add(trunks); scene.add(canopies); scene.add(canopies2);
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
        const farMat = new THREE.MeshStandardMaterial({ color: map === 'neon' ? 0x22262e : 0x93a5b2, roughness: 0.95 });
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
      // v12.1 vista de Mossoró (foto real): igreja branca de torre alta no centro,
      // prédios baixos de telha vermelha, palmeiras na praça e skyline ao fundo
      const terra = new THREE.MeshStandardMaterial({ color: 0xa85a38, roughness: 0.9 });
      const darkWin = new THREE.MeshStandardMaterial({ color: 0x2c3844, roughness: 0.4, metalness: 0.3 });
      const church = new THREE.Group();
      const nave = new THREE.Mesh(box(11, 9, 22), white); nave.position.y = 4.5; nave.castShadow = true; church.add(nave);
      const naveRoof = new THREE.Mesh(new THREE.ConeGeometry(8.6, 3.6, 4), terra);
      naveRoof.position.y = 10.8; naveRoof.rotation.y = Math.PI / 4; naveRoof.scale.set(0.78, 1, 1.55); church.add(naveRoof);
      const tower = new THREE.Mesh(box(4.6, 23, 4.6), white); tower.position.set(0, 11.5, -12); tower.castShadow = true; church.add(tower);
      const belfry = new THREE.Mesh(box(3.6, 4.2, 3.6), white); belfry.position.set(0, 25, -12); church.add(belfry);
      for (const sd of [-1, 1]) { // janelas em arco do campanário e da nave
        const bw = new THREE.Mesh(box(0.18, 2.6, 1.1), darkWin); bw.position.set(sd * 1.85, 25.2, -12); church.add(bw);
        for (let i = 0; i < 3; i++) {
          const nw = new THREE.Mesh(box(0.18, 3.4, 1.3), darkWin);
          nw.position.set(sd * 5.55, 5.2, -6 + i * 6); church.add(nw);
        }
      }
      const door = new THREE.Mesh(box(2.2, 4.4, 0.25), new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.85 }));
      door.position.set(0, 2.2, -14.35); church.add(door);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(3.2, 7.5, 4), terra);
      spire.position.set(0, 30.8, -12); spire.rotation.y = Math.PI / 4; spire.castShadow = true; church.add(spire);
      const crossV = new THREE.Mesh(box(0.16, 2.0, 0.16), conc); crossV.position.set(0, 35.4, -12); church.add(crossV);
      const crossH = new THREE.Mesh(box(1.1, 0.16, 0.16), conc); crossH.position.set(0, 35.7, -12); church.add(crossH);
      const plazaFloor = new THREE.Mesh(box(36, 0.25, 46), new THREE.MeshStandardMaterial({ color: 0xcdbb9c, roughness: 0.95 }));
      plazaFloor.position.y = 0.12; church.add(plazaFloor);
      placeAt(church, 1750, -(ROAD_HALF + 40));
      // casas/comércios baixos de telha vermelha dos dois lados (fora da pista)
      const roofSpots = [];
      for (let sAt = 60; sAt < state.raceLength; sAt += 46) for (const side of [-1, 1]) {
        const seed = Math.floor(sAt / 46) * 53 + (side > 0 ? 7 : 0);
        if (hash(seed) < 0.8 * preset().detail) roofSpots.push({ s: sAt, side, seed });
      }
      if (roofSpots.length) {
        const bodies = new THREE.InstancedMesh(box(9, 5.5, 11), new THREE.MeshStandardMaterial({ roughness: 0.92 }), roofSpots.length);
        const roofs = new THREE.InstancedMesh(new THREE.ConeGeometry(7.6, 2.8, 4), terra, roofSpots.length);
        const wallCols = [0xe8ddc8, 0xdfd0b4, 0xf0e6d2, 0xd8c8ae, 0xe2d4ba];
        roofSpots.forEach((t, i) => {
          const off = t.side * (ROAD_HALF + 17 + hash(t.seed) * 7);
          const f = trackFrame(state, clamp(t.s, 0, state.raceLength), off / LANE_M);
          const hgt = 0.85 + hash(t.seed + 2) * 0.5;
          dummy.position.set(f.x, f.y + 2.75 * hgt, f.z); dummy.rotation.set(0, -f.h, 0);
          dummy.scale.set(1, hgt, 1); dummy.updateMatrix(); bodies.setMatrixAt(i, dummy.matrix);
          bodies.setColorAt(i, new THREE.Color(wallCols[i % wallCols.length]));
          dummy.position.y = f.y + 5.5 * hgt + 1.35; dummy.rotation.set(0, -f.h + Math.PI / 4, 0);
          dummy.scale.set(0.82, 1, 1.02); dummy.updateMatrix(); roofs.setMatrixAt(i, dummy.matrix);
        });
        bodies.frustumCulled = roofs.frustumCulled = false;
        bodies.castShadow = preset().shadow > 0;
        scene.add(bodies); scene.add(roofs);
      }
      // skyline distante de torres claras (fundo da foto)
      const skySpots = [];
      for (let sAt = 140; sAt < state.raceLength; sAt += 190) skySpots.push(sAt);
      if (skySpots.length) {
        const towers = new THREE.InstancedMesh(box(13, 34, 13),
          new THREE.MeshStandardMaterial({ color: 0xd9d2c2, roughness: 0.9 }), skySpots.length);
        skySpots.forEach((sAt, i) => {
          const side = i % 2 ? 1 : -1;
          const f = trackFrame(state, clamp(sAt, 0, state.raceLength), side * (ROAD_HALF + 95 + hash(sAt) * 40) / LANE_M);
          const hgt = 0.7 + hash(sAt + 5) * 0.9;
          dummy.position.set(f.x, f.y + 17 * hgt, f.z); dummy.rotation.set(0, hash(sAt) * 0.8, 0);
          dummy.scale.set(1, hgt, 1); dummy.updateMatrix(); towers.setMatrixAt(i, dummy.matrix);
        });
        towers.frustumCulled = false; scene.add(towers);
      }
    }
    if (map === 'barcelona') {
      // v12.1 vista de Barcelona (foto real): basílica monumental de pedra com
      // torres em construção e guindastes, grade de quarteirões de terracota,
      // avenida arborizada e o Mediterrâneo à direita (mar já existente)
      const stone = new THREE.MeshStandardMaterial({ color: 0xc4ab84, roughness: 0.88 });
      const stoneDark = new THREE.MeshStandardMaterial({ color: 0xa8906c, roughness: 0.9 });
      const basilica = new THREE.Group();
      const naveB = new THREE.Mesh(box(30, 26, 52), stone); naveB.position.y = 13; naveB.castShadow = true; basilica.add(naveB);
      const apse = new THREE.Mesh(cyl(13, 15, 22, 12), stoneDark); apse.position.set(0, 11, 30); basilica.add(apse);
      const spireHeights = [58, 66, 62, 70, 64, 72, 60, 68];
      spireHeights.forEach((hgt, i) => {
        const col = i % 4, row = Math.floor(i / 4);
        const tx = -13.5 + col * 9, tz = row ? 18 : -18;
        const tower = new THREE.Mesh(cyl(2.6, 4.4, hgt, 10), i % 2 ? stone : stoneDark);
        tower.position.set(tx, hgt / 2, tz); tower.castShadow = true; basilica.add(tower);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(2.7, 10, 10), stoneDark);
        tip.position.set(tx, hgt + 5, tz); basilica.add(tip);
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8),
          new THREE.MeshStandardMaterial({ color: i % 3 ? 0xb3541e : 0xd4af37, roughness: 0.5, metalness: 0.4 }));
        finial.position.set(tx, hgt + 10.6, tz); basilica.add(finial);
      });
      const central = new THREE.Mesh(cyl(4.2, 7.5, 84, 12), stone);
      central.position.set(0, 42, 0); central.castShadow = true; basilica.add(central);
      const centralTip = new THREE.Mesh(new THREE.ConeGeometry(4.4, 14, 12), stoneDark);
      centralTip.position.set(0, 91, 0); basilica.add(centralTip);
      const crossB = new THREE.Mesh(box(0.35, 5.5, 0.35), conc); crossB.position.set(0, 100.5, 0); basilica.add(crossB);
      const crossBh = new THREE.Mesh(box(3.2, 0.35, 0.35), conc); crossBh.position.set(0, 101.4, 0); basilica.add(crossBh);
      // guindastes de obra (torre + lança + cabo)
      const craneMat = new THREE.MeshStandardMaterial({ color: 0xd8a028, roughness: 0.6, metalness: 0.4 });
      for (const [cx2, cz2, rot] of [[-24, -6, 0.5], [22, 14, -0.9], [6, -34, 1.9]]) {
        const crane = new THREE.Group();
        const mast = new THREE.Mesh(box(1.1, 78, 1.1), craneMat); mast.position.y = 39; crane.add(mast);
        const jib = new THREE.Mesh(box(34, 0.9, 0.9), craneMat); jib.position.set(11, 78, 0); crane.add(jib);
        const counter = new THREE.Mesh(box(5, 3.4, 2.2), conc); counter.position.set(-7.5, 76.4, 0); crane.add(counter);
        const cable = new THREE.Mesh(cyl(0.05, 0.05, 30, 4), conc); cable.position.set(24, 63, 0); crane.add(cable);
        const load = new THREE.Mesh(box(2.6, 1.8, 2.6), stoneDark); load.position.set(24, 47, 0); crane.add(load);
        crane.position.set(cx2, 0, cz2); crane.rotation.y = rot;
        basilica.add(crane);
      }
      placeAt(basilica, 1150, -(ROAD_HALF + 78));
      // quarteirões de telhado de terracota dos dois lados (grade do Eixample)
      const terraB = new THREE.MeshStandardMaterial({ color: 0xa86240, roughness: 0.92 });
      const blockSpots = [];
      for (let sAt = 40; sAt < state.raceLength; sAt += 58) for (const side of [-1, 1]) {
        if (side > 0 && hash(sAt) < 0.55) continue; // direita abre pro mar
        blockSpots.push({ s: sAt, side, seed: Math.floor(sAt / 58) * 31 + (side > 0 ? 3 : 0) });
      }
      if (blockSpots.length) {
        const blocks = new THREE.InstancedMesh(box(17, 15, 17), new THREE.MeshStandardMaterial({ roughness: 0.92 }), blockSpots.length);
        const roofsB = new THREE.InstancedMesh(new THREE.ConeGeometry(13.4, 3.4, 4), terraB, blockSpots.length);
        const wallColsB = [0xd8c4a4, 0xcbb694, 0xe0cdb0, 0xc4ac88];
        blockSpots.forEach((t, i) => {
          const off = t.side * (ROAD_HALF + 30 + hash(t.seed) * 16);
          const f = trackFrame(state, clamp(t.s, 0, state.raceLength), off / LANE_M);
          const hgt = 0.8 + hash(t.seed + 1) * 0.55;
          dummy.position.set(f.x, f.y + 7.5 * hgt, f.z); dummy.rotation.set(0, -f.h, 0);
          dummy.scale.set(1, hgt, 1); dummy.updateMatrix(); blocks.setMatrixAt(i, dummy.matrix);
          blocks.setColorAt(i, new THREE.Color(wallColsB[i % wallColsB.length]));
          dummy.position.y = f.y + 15 * hgt + 1.6; dummy.rotation.set(0, -f.h + Math.PI / 4, 0);
          dummy.scale.set(1, 1, 1); dummy.updateMatrix(); roofsB.setMatrixAt(i, dummy.matrix);
        });
        blocks.frustumCulled = roofsB.frustumCulled = false;
        blocks.castShadow = preset().shadow > 0;
        scene.add(blocks); scene.add(roofsB);
      }
      // avenida arborizada: fileira de árvores na calçada esquerda
      const treeSpots = [];
      for (let sAt = 24; sAt < state.raceLength; sAt += 26)
        if (hash(sAt) < 0.9 * preset().detail) treeSpots.push(sAt);
      if (treeSpots.length) {
        const trunks = new THREE.InstancedMesh(cyl(0.16, 0.24, 3.4, 6),
          new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }), treeSpots.length);
        const canopies = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.1, 1),
          new THREE.MeshStandardMaterial({ color: 0x4d7050, roughness: 1 }), treeSpots.length);
        treeSpots.forEach((sAt, i) => {
          const f = trackFrame(state, clamp(sAt, 0, state.raceLength), -(ROAD_HALF + 6.2) / LANE_M);
          dummy.rotation.set(0, hash(sAt) * 3, 0); dummy.scale.set(1, 1, 1);
          dummy.position.set(f.x, f.y + 1.7, f.z); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
          const sc = 0.85 + hash(sAt + 9) * 0.45;
          dummy.position.y = f.y + 4.6; dummy.scale.set(sc, sc * 0.9, sc); dummy.updateMatrix();
          canopies.setMatrixAt(i, dummy.matrix);
        });
        trunks.frustumCulled = canopies.frustumCulled = false;
        canopies.castShadow = preset().shadow > 0;
        scene.add(trunks); scene.add(canopies);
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

  function render(state) {
    if (!supported) return false;
    const now = performance.now();
    const dt = clamp((now - lastRenderAt) / 1000 || 0.016, 0.001, 0.05);
    lastRenderAt = now;
    if (builtMap !== state.map || !scene) buildWorld(state);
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
    if (roadMatRef) { // asfalto molhado reflete mais conforme umidade/chuva
      roadMatRef.roughness = lerp(0.86, 0.26, wNow.wet);
      roadMatRef.envMapIntensity = lerp(0.32, 1.15, wNow.wet) * preset().env;
    }
    if (seaMatRef) { seaMatRef.roughness = lerp(0.16, 0.07, wNow.wet); if (seaMatRef.map) { seaMatRef.map.offset.x = (now / 24000) % 1; seaMatRef.map.offset.y = (now / 36000) % 1; } } // ondulação andando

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
      }
      scene.add(playerCar);
      playerKey = myVariant + '|' + state.saveColor + '|' + custKey;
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
      ensureCar(slot, t.variant, t.color);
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
          if (roadMatRef) roadMatRef.envMap = cubeRT.texture; // reflexo no asfalto molhado
          if (seaMatRef) seaMatRef.envMap = cubeRT.texture;
        }
      }
    } else if (playerCar && playerCar.userData._dynRefl) {
      applyReflection(playerCar, null);
      if (roadMatRef) roadMatRef.envMap = envMap;
      if (seaMatRef) seaMatRef.envMap = envMap;
    }
    if (playerCar) playerCar.userData._dynRefl = cubeInRace;
    renderer.render(scene, camera);
    return true;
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
  function renderShowroom(state) {
    if (!supported) return false;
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
    renderer.render(showScene, camera);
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
    canvasEl.addEventListener('webglcontextlost', e => { e.preventDefault(); supported = false; });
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
    if (rebuild) { builtMap = null; showScene = null; showKey = ''; showCar = null; cubeTimer = 0; } // cenário/sombras/reflexo do novo preset
    if (!preset().cube && cubeRT) { if (cubeRT.dispose) cubeRT.dispose(); cubeRT = null; cubeCam = null; cubeRes = 0; }
  }
  function getDisplay() {
    return { resH: displayResH, preset: presetName, shadow: preset().shadow, particle: preset().particle,
      detail: preset().detail, fogFar: preset().fogFar,
      cube: preset().cube, cubeRace: preset().cubeRace, clearcoat: preset().clearcoat, weather: preset().weather,
      width: canvasEl ? canvasEl.width : 0, height: canvasEl ? canvasEl.height : 0 };
  }
  // Estado v10.0 pra testes/diagnóstico (reflexo, clima, exposição)
  function getFxState() {
    return {
      preset: presetName, grade: GRADE.name, saturation: GRADE.saturation, warmth: GRADE.warmth, cubeRes, cubeUpdates, cubeInRace,
      clearcoat: preset().clearcoat,
      playerClearcoat: playerCar ? (playerCar.userData.clearcoat || 0) : null,
      exposure: exposureCur, exposureTarget,
      weather: weather ? { ...weather } : null,
    };
  }
  window.Race3D = {
    init, setDisplay, getDisplay, getFxState, paintMaterial, stepWeather, stepExposure, initWeather, CLIMATE, GRADE, THEMES,
    render,
    renderShowroom,
    resize: applySize,
    get supported() { return supported; },
    LANE_M, ROAD_HALF, elevAt, CAR_SHAPES, cameraBackDist: CAMERA_BACK,
    decorClearance: { building: 3.4, sign: 4.6, tree: 4.4, lamp: 2.35, trafficLight: 2.6, chevron: 3.1, grandstand: 11.5, billboard: 7.4, viaductPillar: 3.6, hedge: 3.57, bench: 2.77, awning: 4.3, farBuilding: 36, lighthouse: 17.5, umbrella: 9.1, barrier: 0.9, yacht: 39.9, tunnelWall: 1.85, shrub: 3.85, plaza: 4.1, spire: 52, monument: 48, distBoard: 4.2, waterTower: 39.6, church: 34.5, basilica: 62, crane: 46, terracottaBlock: 21.5, avenueTree: 4.1, redRoofHouse: 11.5, skylineTower: 88 },
  };
})();
