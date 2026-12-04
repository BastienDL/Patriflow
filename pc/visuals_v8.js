/* ============================================================================
 * PatriFlow v9.1.0 — Moteur Visuel PBR, Eau Physique & Ciel Atmosphérique
 * ============================================================================
 * - Eau physique GLSL réfléchissante (ondes multi-directions, Fresnel, reflet
 *   solaire/lunaire temps réel, écume côtière dynamique, brouillard intégré)
 * - Dôme céleste atmosphérique GLSL (diffusion Rayleigh/Mie, disque solaire,
 *   étoiles nocturnes, cirrus doux) + carte d'environnement dynamique synchronisée
 * - Textures PBR haute définition (512×512) avec Normal Maps (filtre Sobel) et
 *   Roughness Maps pour bitume, pavés, sable, pelouse, falaises, bois & verre
 * - Ombres de contact (Ambient Occlusion au sol) sous bâtiments, voitures,
 *   arbres et personnages + halos lumineux nocturnes sur les lampadaires
 * - 100 % autonome (WebGL1 & WebGL2, zéro dépendance CDN supplémentaire,
 *   adaptatif Éco / Standard / Ultra)
 * ============================================================================ */

(function () {
  'use strict';

  const _pbrCache = {};
  let _contactShadowTex = null;
  let _lampHaloTex = null;
  let _dynEnvTex = null;
  let _seaMeshRef = null;
  let _skyDomeRef = null;
  const _lampHalos = [];

  function getQualityId() {
    if (window.PatriFlowAssetsV8 && typeof window.PatriFlowAssetsV8.getQuality === 'function') {
      return window.PatriFlowAssetsV8.getQuality();
    }
    return 'standard';
  }

  // --------------------------------------------------------------------------
  // 1. GÉNÉRATEUR PBR HAUTE DÉFINITION (ALBEDO + NORMAL MAP SOBEL + ROUGHNESS)
  // --------------------------------------------------------------------------
  function hash2D(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function valueNoise2D(x, y, period) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const p = period || 256;
    const x0 = ((xi % p) + p) % p;
    const y0 = ((yi % p) + p) % p;
    const x1 = (x0 + 1) % p;
    const y1 = (y0 + 1) % p;
    const a = hash2D(x0, y0);
    const b = hash2D(x1, y0);
    const c = hash2D(x0, y1);
    const d = hash2D(x1, y1);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }

  function fbmTileable(u, v, freq, octaves) {
    let val = 0;
    let amp = 0.5;
    let f = freq;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      val += valueNoise2D(u * f, v * f, f) * amp;
      norm += amp;
      f *= 2;
      amp *= 0.5;
    }
    return val / (norm || 1);
  }

  function buildNormalFromHeight(heightBuf, size, strength) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const str = strength || 2.2;

    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;

        const tl = heightBuf[ym * size + xm];
        const t  = heightBuf[ym * size + x];
        const tr = heightBuf[ym * size + xp];
        const l  = heightBuf[y  * size + xm];
        const r  = heightBuf[y  * size + xp];
        const bl = heightBuf[yp * size + xm];
        const b  = heightBuf[yp * size + x];
        const br = heightBuf[yp * size + xp];

        const dx = (tr + 2 * r + br - tl - 2 * l - bl) * str;
        const dy = (bl + 2 * b + br - tl - 2 * t - tr) * str;
        const dz = 1.0;
        const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

        const idx = (y * size + x) * 4;
        d[idx]     = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
        d[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
        d[idx + 2] = Math.round((( dz * invLen) * 0.5 + 0.5) * 255);
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  function buildRoughnessCanvas(roughBuf, size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let i = 0; i < size * size; i++) {
      const v = Math.max(0, Math.min(255, Math.round(roughBuf[i] * 255)));
      const idx = i * 4;
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  function configureTexture(canvas, repeatX, repeatY, isColor, maxAniso) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX || 1, repeatY || 1);
    if (isColor && THREE.sRGBEncoding) {
      tex.encoding = THREE.sRGBEncoding;
    }
    if (maxAniso && maxAniso > 1) {
      tex.anisotropy = maxAniso;
    }
    tex.needsUpdate = true;
    return tex;
  }

  function getPBRSet(kind, renderer, repX, repY) {
    if (typeof THREE === 'undefined' || typeof document === 'undefined') return null;
    const qId = getQualityId();
    const rx = repX || 1;
    const ry = repY || 1;
    const cacheKey = kind + '_' + qId + '_' + rx + 'x' + ry;
    if (_pbrCache[cacheKey]) return _pbrCache[cacheKey];

    const size = qId === 'eco' ? 256 : 512;
    const maxCapAniso = (renderer && renderer.capabilities && renderer.capabilities.getMaxAnisotropy)
      ? renderer.capabilities.getMaxAnisotropy()
      : 4;
    const aniso = qId === 'ultra' ? Math.min(8, maxCapAniso) : (qId === 'standard' ? Math.min(4, maxCapAniso) : 1);

    const albedoCanvas = document.createElement('canvas');
    albedoCanvas.width = size;
    albedoCanvas.height = size;
    const ctx = albedoCanvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const ad = img.data;

    const heightBuf = new Float32Array(size * size);
    const roughBuf = new Float32Array(size * size);
    let normalStrength = 2.0;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const pIdx = y * size + x;
        const oIdx = pIdx * 4;
        let r = 128, g = 128, b = 128, h = 0.5, rg = 0.78;

        if (kind === 'asphalt') {
          const macro = fbmTileable(u, v, 8, 3);
          const grain = hash2D(x * 0.9, y * 0.9);
          const speckle = grain > 0.88 ? 22 : (grain < 0.12 ? -18 : 0);
          const base = 52 + macro * 22 + speckle * 0.55;
          r = base * 0.94;
          g = base * 1.00;
          b = base * 1.12;
          h = 0.35 + macro * 0.3 + grain * 0.35;
          rg = 0.72 + (1.0 - macro) * 0.22;
          normalStrength = 2.1;
        } else if (kind === 'paving') {
          const tilesX = 8;
          const tilesY = 8;
          const row = Math.floor(v * tilesY);
          const shiftedU = (u * tilesX + (row % 2 === 0 ? 0 : 0.5)) % tilesX;
          const fu = shiftedU - Math.floor(shiftedU);
          const fv = (v * tilesY) - Math.floor(v * tilesY);
          const cellId = hash2D(Math.floor(shiftedU), row);
          const edge = Math.min(Math.min(fu, 1 - fu), Math.min(fv, 1 - fv));
          const isGrout = edge < 0.055;
          const bevel = Math.min(1, edge / 0.12);
          const stoneN = fbmTileable(u, v, 12, 3);
          if (isGrout) {
            r = 128; g = 138; b = 152;
            h = 0.12;
            rg = 0.95;
          } else {
            const shade = 205 + (cellId - 0.5) * 26 + (stoneN - 0.5) * 18;
            r = shade;
            g = shade * 1.01;
            b = shade * 1.03;
            h = 0.55 + bevel * 0.35 + (stoneN - 0.5) * 0.12;
            rg = 0.68 + (1 - stoneN) * 0.18;
          }
          normalStrength = 3.0;
        } else if (kind === 'sand_grain') {
          const ripple = Math.sin(v * Math.PI * 16 + fbmTileable(u, v, 4, 2) * 4.5) * 0.5 + 0.5;
          const micro = hash2D(x * 1.3, y * 1.3);
          const warm = fbmTileable(u, v, 6, 3);
          r = 248 - warm * 14 + (micro - 0.5) * 12;
          g = 224 - warm * 18 + (micro - 0.5) * 12;
          b = 148 - warm * 16 + (micro - 0.5) * 10;
          h = 0.35 + ripple * 0.48 + micro * 0.14;
          rg = 0.80 + (1 - ripple) * 0.16;
          normalStrength = 1.8;
        } else if (kind === 'grass_rich') {
          const macro = fbmTileable(u, v, 6, 3);
          const blades = fbmTileable(u, v, 24, 2);
          const micro = hash2D(x, y);
          // Neutral bright tint multiplied by Three.js material color (0x4ADE80 / 0x22C55E / 0x34D399)
          const tint = 212 + (macro - 0.5) * 34 + (blades - 0.5) * 24;
          r = tint * 0.92;
          g = Math.min(255, tint * 1.06);
          b = tint * 0.90;
          h = 0.30 + macro * 0.30 + blades * 0.30 + micro * 0.10;
          rg = 0.78 + (1 - blades) * 0.18;
          normalStrength = 1.9;
        } else if (kind === 'stone_cliff') {
          const strata = Math.sin(v * Math.PI * 10 + fbmTileable(u, v, 6, 3) * 3.8) * 0.5 + 0.5;
          const rock = fbmTileable(u, v, 10, 4);
          const crack = Math.abs(fbmTileable(u, v, 14, 2) - 0.5);
          const cDark = crack < 0.045 ? -28 : 0;
          const base = 115 + rock * 48 + strata * 18 + cDark;
          r = base * 0.96;
          g = base * 1.00;
          b = base * 1.06;
          h = 0.25 + rock * 0.45 + strata * 0.25 + (crack < 0.045 ? -0.22 : 0);
          rg = 0.82 + (1 - rock) * 0.16;
          normalStrength = 3.4;
        } else if (kind === 'wood_planks') {
          const planks = 8;
          const pv = v * planks;
          const pRow = Math.floor(pv);
          const fV = pv - pRow;
          const joint = fV < 0.06 || fV > 0.94;
          const grain = fbmTileable(u * 0.5 + pRow * 0.17, v * 4.0, 10, 3);
          const rowVar = (hash2D(pRow, 7) - 0.5) * 24;
          if (joint) {
            r = 72; g = 34; b = 12;
            h = 0.08;
            rg = 0.96;
          } else {
            r = 178 + rowVar + (grain - 0.5) * 28;
            g = 96 + rowVar * 0.55 + (grain - 0.5) * 18;
            b = 34 + rowVar * 0.25 + (grain - 0.5) * 10;
            h = 0.55 + grain * 0.35;
            rg = 0.62 + (1 - grain) * 0.24;
          }
          normalStrength = 2.8;
        } else if (kind === 'skyscraper_glass') {
          const cols = 10;
          const rows = 10;
          const fu = (u * cols) % 1;
          const fv = (v * rows) % 1;
          const frame = fu < 0.11 || fu > 0.89 || fv < 0.12 || fv > 0.88;
          const cellRnd = hash2D(Math.floor(u * cols), Math.floor(v * rows));
          if (frame) {
            r = 24; g = 36; b = 54;
            h = 0.85;
            rg = 0.58;
          } else {
            const lit = cellRnd > 0.24;
            r = lit ? 56 : 26;
            g = lit ? 182 : 58;
            b = lit ? 242 : 96;
            h = 0.30;
            rg = 0.10;
          }
          normalStrength = 2.4;
        } else {
          const n = fbmTileable(u, v, 8, 3);
          r = g = b = 180 + (n - 0.5) * 40;
          h = n;
          rg = 0.75;
        }

        ad[oIdx]     = Math.max(0, Math.min(255, Math.round(r)));
        ad[oIdx + 1] = Math.max(0, Math.min(255, Math.round(g)));
        ad[oIdx + 2] = Math.max(0, Math.min(255, Math.round(b)));
        ad[oIdx + 3] = 255;
        heightBuf[pIdx] = Math.max(0, Math.min(1, h));
        roughBuf[pIdx] = Math.max(0.05, Math.min(1, rg));
      }
    }
    ctx.putImageData(img, 0, 0);

    const normalCanvas = buildNormalFromHeight(heightBuf, size, normalStrength);
    const roughCanvas = buildRoughnessCanvas(roughBuf, size);

    const map = configureTexture(albedoCanvas, rx, ry, true, aniso);
    const normalMap = qId === 'eco' ? null : configureTexture(normalCanvas, rx, ry, false, aniso);
    const roughnessMap = qId === 'eco' ? null : configureTexture(roughCanvas, rx, ry, false, aniso);

    const pack = {
      map,
      normalMap,
      roughnessMap,
      normalScale: new THREE.Vector2(qId === 'ultra' ? 0.95 : 0.65, qId === 'ultra' ? 0.95 : 0.65)
    };
    _pbrCache[cacheKey] = pack;
    return pack;
  }

  // --------------------------------------------------------------------------
  // 2. EAU PHYSIQUE GLSL RÉFLÉCHISSANTE (FRESNEL + SOLEIL + ÉCUME CÔTIÈRE)
  // --------------------------------------------------------------------------
  const WATER_VERT = [
    'uniform float uTime;',
    'uniform float uWaveAmp;',
    'varying vec3 vWorldPos;',
    'varying vec3 vBaseNormal;',
    'void main() {',
    '  vec4 worldPos = modelMatrix * vec4(position, 1.0);',
    '  float x = worldPos.x;',
    '  float z = worldPos.z;',
    '  float t = uTime;',
    '  float w1 = sin(x * 0.14 + z * 0.08 + t * 1.45) * 0.11 * uWaveAmp;',
    '  float w2 = cos(z * 0.19 - x * 0.06 + t * 1.15) * 0.085 * uWaveAmp;',
    '  float w3 = sin((x - z) * 0.24 + t * 1.85) * 0.045 * uWaveAmp;',
    '  worldPos.y += w1 + w2 + w3;',
    '  float dx = (cos(x * 0.14 + z * 0.08 + t * 1.45) * 0.14 * 0.11',
    '            + sin(z * 0.19 - x * 0.06 + t * 1.15) * 0.06 * 0.085',
    '            + cos((x - z) * 0.24 + t * 1.85) * 0.24 * 0.045) * uWaveAmp;',
    '  float dz = (cos(x * 0.14 + z * 0.08 + t * 1.45) * 0.08 * 0.11',
    '            - sin(z * 0.19 - x * 0.06 + t * 1.15) * 0.19 * 0.085',
    '            - cos((x - z) * 0.24 + t * 1.85) * 0.24 * 0.045) * uWaveAmp;',
    '  vBaseNormal = normalize(vec3(-dx, 1.0, -dz));',
    '  vWorldPos = worldPos.xyz;',
    '  gl_Position = projectionMatrix * viewMatrix * worldPos;',
    '}'
  ].join('\n');

  const WATER_FRAG = [
    'uniform float uTime;',
    'uniform float uDetail;',
    'uniform vec3 uDeepColor;',
    'uniform vec3 uShallowColor;',
    'uniform vec3 uSkyZenith;',
    'uniform vec3 uSkyHorizon;',
    'uniform vec3 uSunColor;',
    'uniform vec3 uSunDir;',
    'uniform vec3 uFogColor;',
    'uniform float uFogNear;',
    'uniform float uFogFar;',
    'uniform float uNightFactor;',
    'varying vec3 vWorldPos;',
    'varying vec3 vBaseNormal;',
    '',
    'float shoreBoxDist(vec2 p, vec2 c, vec2 b) {',
    '  vec2 q = abs(p - c) - b;',
    '  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);',
    '}',
    '',
    'void main() {',
    '  vec2 p = vWorldPos.xz;',
    '  float t = uTime;',
    '  // Micro-vagues analytiques haute fréquence pour des reflets fluides',
    '  float nx = (cos(p.x * 0.72 + t * 1.65) * 0.055',
    '            + sin(p.x * 1.35 - p.y * 0.95 + t * 2.2) * 0.032',
    '            + cos((p.x + p.y) * 2.1 - t * 2.6) * 0.018) * uDetail;',
    '  float nz = (sin(p.y * 0.84 - t * 1.4) * 0.055',
    '            + cos(p.y * 1.45 + p.x * 0.85 + t * 2.05) * 0.032',
    '            - sin((p.x - p.y) * 2.3 + t * 2.4) * 0.018) * uDetail;',
    '  vec3 N = normalize(vBaseNormal + vec3(nx, 0.0, nz));',
    '  vec3 V = normalize(cameraPosition - vWorldPos);',
    '  vec3 L = normalize(uSunDir);',
    '',
    '  // Distance aux côtes (plage Sud, Cap Privé, Pointe Phare, Île Privée)',
    '  float dBeach = shoreBoxDist(p, vec2(0.0, 13.8), vec2(31.5, 5.8));',
    '  float dCape  = shoreBoxDist(p, vec2(36.0, 1.5), vec2(12.2, 11.6));',
    '  float dWest  = length(p - vec2(-31.0, 16.0)) - 6.8;',
    '  float dIsle  = shoreBoxDist(p, vec2(45.0, 30.0), vec2(12.5, 9.5));',
    '  float dNorth = shoreBoxDist(p, vec2(0.0, -35.8), vec2(29.0, 7.2));',
    '  float dCirc  = shoreBoxDist(p, vec2(-64.0, -35.0), vec2(28.0, 21.0));',
    '  float dGolf  = shoreBoxDist(p, vec2(30.0, -78.0), vec2(28.0, 18.0));',
    '  float dBankW = shoreBoxDist(p, vec2(-126.0, -32.0), vec2(10.2, 48.0));',
    '  float dBankN = shoreBoxDist(p, vec2(-70.0, -91.0), vec2(66.0, 11.2));',
    '  float dBankE = shoreBoxDist(p, vec2(94.0, -30.0), vec2(8.0, 46.0));',
    '  float dC1 = min(min(dBeach, dCape), min(min(dWest, dIsle), dNorth));',
    '  float dC2 = min(min(dCirc, dGolf), min(dBankW, min(dBankN, dBankE)));',
    '  float dCoast = min(dC1, dC2);',
    '',
    '  // Mélange profondeur -> turquoise côtier',
    '  float shallowMask = 1.0 - smoothstep(-0.5, 11.5, dCoast);',
    '  vec3 waterBase = mix(uDeepColor, uShallowColor, shallowMask);',
    '',
    '  // Fresnel + reflet du ciel atmosphérique',
    '  float ndotv = clamp(dot(N, V), 0.0, 1.0);',
    '  float fresnel = mix(0.08, 0.92, pow(1.0 - ndotv, 3.6));',
    '  vec3 R = reflect(-V, N);',
    '  float skyGrad = clamp(R.y * 1.4 + 0.15, 0.0, 1.0);',
    '  vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, skyGrad);',
    '  vec3 col = mix(waterBase, skyRefl, fresnel * 0.72);',
    '',
    '  // Reflet spéculaire solaire / lunaire scintillant',
    '  vec3 H = normalize(L + V);',
    '  float specSharp = pow(max(dot(N, H), 0.0), 110.0);',
    '  float specBroad = pow(max(dot(N, H), 0.0), 16.0);',
    '  float sunVis = smoothstep(-0.08, 0.18, L.y);',
    '  col += uSunColor * (specSharp * 1.25 + specBroad * 0.18) * sunVis;',
    '',
    '  // Écume côtière dynamique (ressac animé)',
    '  float waveLine = sin(dCoast * 2.4 - t * 2.8 + sin(p.x * 0.45 + p.y * 0.35) * 1.6);',
    '  float foamBand = (1.0 - smoothstep(-0.2, 2.6, dCoast)) * smoothstep(0.18, 0.78, waveLine);',
    '  float innerFoam = 1.0 - smoothstep(-0.3, 0.85, dCoast);',
    '  float foam = clamp(max(foamBand * 0.68, innerFoam * 0.52), 0.0, 0.88);',
    '  vec3 foamColor = mix(vec3(0.95, 0.98, 1.0), uSkyHorizon * 1.15, 0.25 + uNightFactor * 0.35);',
    '  col = mix(col, foamColor, foam);',
    '',
    '  // Opacité plus transparente sur les tout premiers mètres de plage',
    '  float alpha = mix(0.76, 0.96, smoothstep(0.0, 6.5, dCoast));',
    '  alpha = max(alpha, foam * 0.92);',
    '',
    '  // Brouillard linéaire synchronisé à scene.fog',
    '  float camDist = length(cameraPosition - vWorldPos);',
    '  float fogFactor = smoothstep(uFogNear, uFogFar, camDist);',
    '  col = mix(col, uFogColor, fogFactor);',
    '',
    '  gl_FragColor = vec4(col, alpha);',
    '}'
  ].join('\n');

  function createPhysicalSeaMesh() {
    const qId = getQualityId();
    const segW = qId === 'eco' ? 32 : (qId === 'ultra' ? 76 : 56);
    const segH = qId === 'eco' ? 24 : (qId === 'ultra' ? 60 : 44);
    const geo = new THREE.PlaneGeometry(440, 380, segW, segH);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: true,
      depthWrite: true,
      uniforms: {
        uTime: { value: 0 },
        uWaveAmp: { value: 1.0 },
        uDetail: { value: qId === 'eco' ? 0.45 : (qId === 'ultra' ? 1.0 : 0.78) },
        uDeepColor: { value: new THREE.Color(0x0369A1) },
        uShallowColor: { value: new THREE.Color(0x22D3EE) },
        uSkyZenith: { value: new THREE.Color(0x1D4ED8) },
        uSkyHorizon: { value: new THREE.Color(0xBAE6FD) },
        uSunColor: { value: new THREE.Color(0xFFFBEB) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.68, 0.35).normalize() },
        uFogColor: { value: new THREE.Color(0xBAE6FD) },
        uFogNear: { value: 155.0 },
        uFogFar: { value: 365.0 },
        uNightFactor: { value: 0.0 }
      }
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(-12, -0.52, -16);
    mesh.userData.isPhysicalWater = true;
    mesh.renderOrder = 1;
    _seaMeshRef = mesh;
    return mesh;
  }

  function updateSea(t, sunLight) {
    if (!_seaMeshRef || !_seaMeshRef.material || !_seaMeshRef.material.uniforms) return;
    const u = _seaMeshRef.material.uniforms;
    u.uTime.value = t;
    if (sunLight && sunLight.position) {
      u.uSunDir.value.copy(sunLight.position).normalize();
    }
    if (_skyDomeRef && _skyDomeRef.material && _skyDomeRef.material.uniforms) {
      _skyDomeRef.material.uniforms.uTime.value = t;
    }
  }

  // --------------------------------------------------------------------------
  // 3. DÔME CÉLESTE ATMOSPHÉRIQUE GLSL (RAYLEIGH / MIE + SOLEIL + CIRRUS)
  // --------------------------------------------------------------------------
  const SKY_VERT = [
    'varying vec3 vWorldDir;',
    'void main() {',
    '  vec4 wp = modelMatrix * vec4(position, 1.0);',
    '  vWorldDir = normalize(position);',
    '  gl_Position = projectionMatrix * viewMatrix * wp;',
    '}'
  ].join('\n');

  const SKY_FRAG = [
    'uniform float uTime;',
    'uniform vec3 uZenithColor;',
    'uniform vec3 uHorizonColor;',
    'uniform vec3 uBottomColor;',
    'uniform vec3 uSunColor;',
    'uniform vec3 uSunDir;',
    'uniform float uSunGlow;',
    'uniform float uNightFactor;',
    'uniform float uCloudAlpha;',
    'varying vec3 vWorldDir;',
    '',
    'float h21(vec2 p) {',
    '  p = fract(p * vec2(123.34, 456.21));',
    '  p += dot(p, p + 45.32);',
    '  return fract(p.x * p.y);',
    '}',
    '',
    'float noise2(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  float a = h21(i);',
    '  float b = h21(i + vec2(1.0, 0.0));',
    '  float c = h21(i + vec2(0.0, 1.0));',
    '  float d = h21(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
    '}',
    '',
    'void main() {',
    '  vec3 dir = normalize(vWorldDir);',
    '  float h = dir.y;',
    '',
    '  // Dégradé atmosphérique physique zénith <-> horizon <-> nadir',
    '  vec3 col = h >= 0.0',
    '    ? mix(uHorizonColor, uZenithColor, pow(clamp(h, 0.0, 1.0), 0.58))',
    '    : mix(uHorizonColor, uBottomColor, clamp(-h * 4.0, 0.0, 1.0));',
    '',
    '  // Diffusion de Mie & disque solaire / lunaire',
    '  vec3 sunD = normalize(uSunDir);',
    '  float sunCos = max(dot(dir, sunD), 0.0);',
    '  float mieHalo = pow(sunCos, 7.0) * 0.36 * uSunGlow;',
    '  float sunCorona = pow(sunCos, 64.0) * 0.58 * uSunGlow;',
    '  float sunDisc = smoothstep(0.9965, 0.9988, sunCos) * 1.15 * uSunGlow;',
    '  col += uSunColor * (mieHalo + sunCorona + sunDisc);',
    '',
    '  // Voile de cirrus doux en altitude',
    '  if (h > 0.05 && uCloudAlpha > 0.01) {',
    '    vec2 skyUV = dir.xz / (h + 0.22) * 1.45 + vec2(uTime * 0.012, uTime * 0.004);',
    '    float c1 = noise2(skyUV * 1.6);',
    '    float c2 = noise2(skyUV * 3.5 + 4.1);',
    '    float cirrus = smoothstep(0.56, 0.88, c1 * 0.65 + c2 * 0.35) * smoothstep(0.05, 0.28, h);',
    '    vec3 cTint = mix(vec3(1.0), uSunColor, 0.25);',
    '    col = mix(col, cTint, cirrus * uCloudAlpha);',
    '  }',
    '',
    '  // Étoiles subtiles sur la voûte nocturne',
    '  if (uNightFactor > 0.1 && h > 0.12) {',
    '    vec2 starUV = floor(dir.xz / (h + 0.1) * 95.0);',
    '    float sRnd = h21(starUV);',
    '    if (sRnd > 0.988) {',
    '      float tw = 0.6 + 0.4 * sin(uTime * 2.6 + sRnd * 90.0);',
    '      col += vec3(0.85, 0.92, 1.0) * tw * uNightFactor * smoothstep(0.12, 0.4, h);',
    '    }',
    '  }',
    '',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function createAtmosphericSkyDome() {
    const geo = new THREE.SphereGeometry(395, 32, 20);
    const mat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uZenithColor: { value: new THREE.Color(0x1D4ED8) },
        uHorizonColor: { value: new THREE.Color(0xBAE6FD) },
        uBottomColor: { value: new THREE.Color(0x0F172A) },
        uSunColor: { value: new THREE.Color(0xFFFBEB) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.68, 0.35).normalize() },
        uSunGlow: { value: 1.0 },
        uNightFactor: { value: 0.0 },
        uCloudAlpha: { value: 0.28 }
      }
    });
    const dome = new THREE.Mesh(geo, mat);
    dome.name = 'atmospheric_sky_dome_v8';
    dome.frustumCulled = false;
    _skyDomeRef = dome;
    return dome;
  }

  // --------------------------------------------------------------------------
  // 4. CARTE D'ENVIRONNEMENT DYNAMIQUE + SYNC ATMOSPHÈRE COMPLÈTE
  // --------------------------------------------------------------------------
  function updateDynamicEnvMap(scene, zenithHex, horizonHex, sunHex, bottomHex) {
    if (!scene || typeof document === 'undefined' || typeof THREE === 'undefined') return;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');

    const cZen = '#' + new THREE.Color(zenithHex).getHexString();
    const cHor = '#' + new THREE.Color(horizonHex).getHexString();
    const cSun = '#' + new THREE.Color(sunHex).getHexString();
    const cBot = '#' + new THREE.Color(bottomHex).getHexString();

    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, cZen);
    g.addColorStop(0.44, cHor);
    g.addColorStop(0.51, cSun);
    g.addColorStop(0.58, cBot);
    g.addColorStop(1.0, '#09101E');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);

    const sunSpot = ctx.createRadialGradient(78, 36, 2, 78, 36, 30);
    sunSpot.addColorStop(0, 'rgba(255,255,255,0.92)');
    sunSpot.addColorStop(0.45, 'rgba(255,250,230,0.35)');
    sunSpot.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sunSpot;
    ctx.fillRect(46, 4, 64, 64);

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;

    if (_dynEnvTex && _dynEnvTex.dispose) {
      _dynEnvTex.dispose();
    }
    _dynEnvTex = tex;
    scene.environment = tex;
  }

  function syncAtmosphere(scene, sunLight, cfg, overdraft, theme, lightMode) {
    if (!scene || !cfg) return;
    const qId = getQualityId();
    const isSunset = lightMode === 'sunset';
    const isNight = !overdraft && (cfg.stars || lightMode === 'night');

    // Palette zénith / horizon / eau profonde / eau peu profonde
    let zenithHex = cfg.sky;
    let horizonHex = cfg.fog;
    let deepHex = cfg.sea;
    let shallowHex = 0x22D3EE;
    let sunHex = cfg.sunCol;
    let sunGlow = 1.0;
    let cloudAlpha = qId === 'eco' ? 0.0 : 0.28;

    if (overdraft) {
      zenithHex = 0x334155;
      horizonHex = 0x64748B;
      deepHex = 0x1E293B;
      shallowHex = 0x475569;
      sunHex = 0x94A3B8;
      sunGlow = 0.25;
      cloudAlpha = 0.45;
    } else if (isSunset) {
      zenithHex = 0x312E81;
      horizonHex = 0xFB923C;
      deepHex = 0x1E3A8A;
      shallowHex = 0x0EA5E9;
      sunHex = 0xFDE047;
      sunGlow = 1.45;
      cloudAlpha = 0.36;
    } else if (isNight) {
      zenithHex = theme === 'fairground' ? 0x1E1B4B : 0x020617;
      horizonHex = cfg.fog;
      deepHex = theme === 'fairground' ? 0x1E3A8A : 0x082F49;
      shallowHex = theme === 'fairground' ? 0x4338CA : 0x0369A1;
      sunHex = 0xBFDBFE;
      sunGlow = 0.65;
      cloudAlpha = 0.14;
    } else if (theme === 'lagoon' || lightMode === 'day') {
      zenithHex = 0x1D4ED8;
      horizonHex = 0xBAE6FD;
      deepHex = 0x0284C7;
      shallowHex = 0x2DD4BF;
      sunGlow = 1.15;
    } else if (theme === 'jungle') {
      zenithHex = 0x047857;
      horizonHex = 0xD1FAE5;
      deepHex = 0x0F766E;
      shallowHex = 0x2DD4BF;
      sunGlow = 1.05;
    } else if (theme === 'girly') {
      zenithHex = 0xEC4899;
      horizonHex = 0xFCE7F3;
      deepHex = 0x0284C7;
      shallowHex = 0x67E8F9;
      sunGlow = 1.1;
    }

    const sunDir = sunLight
      ? sunLight.position.clone().normalize()
      : new THREE.Vector3(0.45, 0.68, 0.35).normalize();

    if (_skyDomeRef && _skyDomeRef.material && _skyDomeRef.material.uniforms) {
      const su = _skyDomeRef.material.uniforms;
      su.uZenithColor.value.setHex(zenithHex);
      su.uHorizonColor.value.setHex(horizonHex);
      su.uBottomColor.value.setHex(deepHex);
      su.uSunColor.value.setHex(sunHex);
      su.uSunDir.value.copy(sunDir);
      su.uSunGlow.value = sunGlow;
      su.uNightFactor.value = isNight ? 1.0 : 0.0;
      su.uCloudAlpha.value = qId === 'eco' ? 0.0 : cloudAlpha;
    }

    if (_seaMeshRef && _seaMeshRef.material && _seaMeshRef.material.uniforms) {
      const wu = _seaMeshRef.material.uniforms;
      wu.uDeepColor.value.setHex(deepHex);
      wu.uShallowColor.value.setHex(shallowHex);
      wu.uSkyZenith.value.setHex(zenithHex);
      wu.uSkyHorizon.value.setHex(horizonHex);
      wu.uSunColor.value.setHex(sunHex);
      wu.uSunDir.value.copy(sunDir);
      wu.uFogColor.value.setHex(horizonHex);
      wu.uNightFactor.value = isNight ? 1.0 : 0.0;
      wu.uWaveAmp.value = overdraft ? 1.55 : 1.0;
      wu.uDetail.value = qId === 'eco' ? 0.42 : (qId === 'ultra' ? 1.0 : 0.78);
    }

    // Mettre à jour les halos lumineux de lampadaires
    const showHalos = qId !== 'eco' && (overdraft || cfg.lamps > 0.5);
    _lampHalos.forEach(function (sp) {
      if (!sp) return;
      sp.visible = showHalos;
      if (sp.material) {
        sp.material.opacity = isSunset ? 0.48 : (qId === 'ultra' ? 0.72 : 0.56);
      }
    });

    updateDynamicEnvMap(scene, zenithHex, horizonHex, sunHex, deepHex);
  }

  // --------------------------------------------------------------------------
  // 5. OMBRES DE CONTACT (AMBIENT OCCLUSION AU SOL) & HALOS LAMPADAIRES
  // --------------------------------------------------------------------------
  function getContactShadowTexture() {
    if (_contactShadowTex || typeof document === 'undefined' || typeof THREE === 'undefined') {
      return _contactShadowTex;
    }
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(6, 12, 26, 0.58)');
    g.addColorStop(0.45, 'rgba(6, 12, 26, 0.34)');
    g.addColorStop(0.78, 'rgba(6, 12, 26, 0.10)');
    g.addColorStop(1.0, 'rgba(6, 12, 26, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    _contactShadowTex = tex;
    return tex;
  }

  function attachContactShadow(group, width, depth, yOffset, opacity) {
    if (!group || typeof THREE === 'undefined') return null;
    // Éviter de dupliquer une ombre de contact déjà attachée
    if (group.userData && group.userData._hasContactShadow) return null;
    const tex = getContactShadowTexture();
    if (!tex) return null;

    let w = width;
    let d = depth;
    if (!w || !d) {
      group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(group);
      const sz = new THREE.Vector3();
      box.getSize(sz);
      w = Math.max(0.8, sz.x * 1.18);
      d = Math.max(0.8, sz.z * 1.18);
    }

    const qId = getQualityId();
    const baseOp = opacity !== undefined ? opacity : (qId === 'eco' ? 0.72 : 0.52);

    const shMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: baseOp,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), shMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = yOffset !== undefined ? yOffset : 0.025;
    sh.renderOrder = 2;
    sh.userData.isContactShadow = true;
    group.add(sh);
    if (!group.userData) group.userData = {};
    group.userData._hasContactShadow = true;
    return sh;
  }

  function getLampHaloTexture() {
    if (_lampHaloTex || typeof document === 'undefined' || typeof THREE === 'undefined') {
      return _lampHaloTex;
    }
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(254, 240, 138, 0.95)');
    g.addColorStop(0.28, 'rgba(250, 204, 21, 0.52)');
    g.addColorStop(0.62, 'rgba(245, 158, 11, 0.16)');
    g.addColorStop(1.0, 'rgba(245, 158, 11, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    _lampHaloTex = tex;
    return tex;
  }

  function attachLampHalo(parentGroup, x, y, z, scale) {
    if (!parentGroup || typeof THREE === 'undefined') return null;
    const tex = getLampHaloTexture();
    if (!tex) return null;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x || 0, y || 2.75, z || 0);
    const s = scale || 2.3;
    sp.scale.set(s, s, 1);
    sp.visible = false;
    parentGroup.add(sp);
    _lampHalos.push(sp);
    return sp;
  }

  function resetLampHalos() {
    _lampHalos.length = 0;
  }

  function onQualityChanged(scene, sunLight, cfg, overdraft, theme, lightMode) {
    if (_seaMeshRef && _seaMeshRef.material && _seaMeshRef.material.uniforms) {
      const qId = getQualityId();
      _seaMeshRef.material.uniforms.uDetail.value = qId === 'eco' ? 0.42 : (qId === 'ultra' ? 1.0 : 0.78);
    }
    if (scene && cfg) {
      syncAtmosphere(scene, sunLight, cfg, overdraft, theme, lightMode);
    }
  }

  window.PatriFlowVisualsV8 = {
    getPBRSet,
    createPhysicalSeaMesh,
    updateSea,
    createAtmosphericSkyDome,
    syncAtmosphere,
    attachContactShadow,
    attachLampHalo,
    resetLampHalos,
    onQualityChanged
  };
})();
