/* ============================================================================
 * PatriFlow v10.5.0 — Analyses Ludiques 3D (Arbre Centenaire 7 Stades, Fresnel, Heightmap, Lingots PBR)
 * Architecture Ultra-Fluide : 1 SEUL contexte WebGL partagé + ACESFilmic + EnvMap
 *   1. L'Arbre de l'Épargne 3D (Écorce striée, cerisier rose auto & paliers cliquables)
 *   2. Le Système Solaire du Patrimoine 3D (Planètes texturées, Soleil solaire & fiche actif)
 *   3. Les Vases Communicants 3D (Verre physique réfléchissant, graduations & étiquettes 3D)
 *   4. L'Ascension du Sommet 3D (Relief stratifié, brume d'altitude, balise & camps ETA)
 *   5. La Balance 3D d'Équilibre (Marbre veiné, laiton brossé & piles de lingots 3D)
 *   6. La Boule de Neige 3D (Cœur cristallin facetté & enveloppe givrée, repliée par défaut)
 * ============================================================================ */

(function () {
  'use strict';

  const SOLAR_DISTINCT_COLORS = {
    compte_courant: '#38BDF8',
    livrets: '#10B981',
    crowdlending: '#A855F7',
    obligations: '#14B8A6',
    immobilier: '#F97316',
    assurance_vie: '#EC4899',
    pea: '#3B82F6',
    cto: '#6366F1',
    crypto: '#F59E0B'
  };

  const a3d = {
    mode: 'classic',
    userPickedMode: false,
    summitMode: 'patrimoine',
    balanceMode: 'debt',
    snowball: { monthly: null, rate: 7.5, years: 20 },
    snowballExpanded: true,
    spotlightActive: true,
    spotlightCardId: 'an3d-card-tree',
    selectedSolarKey: null,
    selectedVesselKey: null,
    selectedSummitIdx: null,
    selectedBalanceSide: null,
    treeStagesOpen: false,
    previewTreeStage: null,
    pausedViews: {},
    visibleCanvases: new Set(),
    observer: null,
    renderer: null,
    envMap: null,
    texCache: {},
    webglReady: false,
    animId: null,
    clock: 0,
    raycaster: null,
    pointerVec: null,
    views: {}
  };

  function getStudioEnvMap() {
    if (a3d.envMap || typeof THREE === 'undefined' || typeof document === 'undefined') return a3d.envMap;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, '#1E3A8A');
    grad.addColorStop(0.32, '#7DD3FC');
    grad.addColorStop(0.49, '#FEF3C7');
    grad.addColorStop(0.54, '#334155');
    grad.addColorStop(1.0, '#0F172A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);

    // Points lumineux studio pour reflets spéculaires doux
    const spot1 = ctx.createRadialGradient(64, 34, 2, 64, 34, 26);
    spot1.addColorStop(0, 'rgba(255,255,255,0.85)');
    spot1.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spot1;
    ctx.fillRect(36, 6, 56, 56);

    const spot2 = ctx.createRadialGradient(196, 40, 2, 196, 40, 22);
    spot2.addColorStop(0, 'rgba(254,240,138,0.65)');
    spot2.addColorStop(1, 'rgba(254,240,138,0)');
    ctx.fillStyle = spot2;
    ctx.fillRect(172, 16, 48, 48);

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    a3d.envMap = tex;
    return tex;
  }

  function getProcTex(kind) {
    if (a3d.texCache[kind] || typeof THREE === 'undefined' || typeof document === 'undefined') return a3d.texCache[kind] || null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');

    if (kind === 'sun_surface') {
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 42; i++) {
        const x = (i * 59) % 256;
        const y = (i * 97) % 256;
        const r = 10 + (i % 4) * 7;
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(254,249,195,0.85)' : 'rgba(234,88,12,0.55)');
        g.addColorStop(1, 'rgba(245,158,11,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'planet_gas') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 256; y += 8) {
        const wave = Math.sin(y * 0.08) * 0.14;
        ctx.fillStyle = wave > 0 ? `rgba(255,255,255,${0.22 + wave})` : `rgba(15,23,42,${0.18 - wave})`;
        ctx.fillRect(0, y, 256, 7);
      }
    } else if (kind === 'planet_ocean') {
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      [[55, 70, 38, 22], [160, 120, 48, 26], [110, 195, 42, 18], [210, 55, 28, 20]].forEach(([x, y, rx, ry]) => {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0.3, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (kind === 'planet_rock') {
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 26; i++) {
        const x = (i * 73) % 256;
        const y = (i * 113) % 256;
        const r = 6 + (i % 5) * 4;
        ctx.strokeStyle = 'rgba(15,23,42,0.28)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (kind === 'planet_gold') {
      const gr = ctx.createLinearGradient(0, 0, 256, 256);
      gr.addColorStop(0, '#FEF08A');
      gr.addColorStop(0.5, '#F59E0B');
      gr.addColorStop(1, '#B45309');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 3;
      for (let k = -256; k < 512; k += 28) {
        ctx.beginPath();
        ctx.moveTo(k, 0);
        ctx.lineTo(k + 256, 256);
        ctx.stroke();
      }
    } else if (kind === 'rock_strata') {
      ctx.fillStyle = '#64748B';
      ctx.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 256; y += 14) {
        ctx.fillStyle = (y % 28 === 0) ? 'rgba(30,41,59,0.34)' : 'rgba(203,213,225,0.18)';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(128, y + 6);
        ctx.lineTo(256, y - 3);
        ctx.lineTo(256, y + 11);
        ctx.lineTo(0, y + 14);
        ctx.closePath();
        ctx.fill();
      }
    } else if (kind === 'marble_vein') {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(148,163,184,0.24)';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * 30);
        ctx.bezierCurveTo(85, i * 30 + 18, 170, i * 30 - 16, 256, i * 30 + 10);
        ctx.stroke();
      }
    } else if (kind === 'snow_frost') {
      ctx.fillStyle = '#BAE6FD';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 65; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(56,189,248,0.22)';
        ctx.beginPath();
        ctx.arc((i * 47) % 256, (i * 89) % 256, 4 + (i % 4) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    a3d.texCache[kind] = tex;
    return tex;
  }

  function getA3DQuality() {
    if (window.PatriFlowAssetsV8 && typeof window.PatriFlowAssetsV8.getQuality === 'function') {
      return window.PatriFlowAssetsV8.getQuality();
    }
    return window.innerWidth < 768 ? 'standard' : 'ultra';
  }

  function buildSobelNormalTex(sourceTex, strength = 2.0) {
    if (!sourceTex || !sourceTex.image || typeof document === 'undefined' || getA3DQuality() === 'eco') return null;
    const key = '_nm_' + (sourceTex.uuid || '') + '_' + strength;
    if (a3d.texCache[key]) return a3d.texCache[key];
    const srcCanvas = sourceTex.image;
    const w = srcCanvas.width || 256;
    const h = srcCanvas.height || 256;
    const sCtx = srcCanvas.getContext ? srcCanvas.getContext('2d') : null;
    if (!sCtx) return null;
    const srcData = sCtx.getImageData(0, 0, w, h).data;
    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      lum[i] = (srcData[i * 4] * 0.299 + srcData[i * 4 + 1] * 0.587 + srcData[i * 4 + 2] * 0.114) / 255;
    }
    const outC = document.createElement('canvas');
    outC.width = w;
    outC.height = h;
    const oCtx = outC.getContext('2d');
    const oImg = oCtx.createImageData(w, h);
    const od = oImg.data;
    for (let y = 0; y < h; y++) {
      const ym = (y - 1 + h) % h;
      const yp = (y + 1) % h;
      for (let x = 0; x < w; x++) {
        const xm = (x - 1 + w) % w;
        const xp = (x + 1) % w;
        const dx = (lum[ym * w + xp] + 2 * lum[y * w + xp] + lum[yp * w + xp] - lum[ym * w + xm] - 2 * lum[y * w + xm] - lum[yp * w + xm]) * strength;
        const dy = (lum[yp * w + xm] + 2 * lum[yp * w + x] + lum[yp * w + xp] - lum[ym * w + xm] - 2 * lum[ym * w + x] - lum[ym * w + xp]) * strength;
        const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        const idx = (y * w + x) * 4;
        od[idx]     = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
        od[idx + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
        od[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        od[idx + 3] = 255;
      }
    }
    oCtx.putImageData(oImg, 0, 0);
    const nt = new THREE.CanvasTexture(outC);
    nt.wrapS = THREE.RepeatWrapping;
    nt.wrapT = THREE.RepeatWrapping;
    nt.needsUpdate = true;
    a3d.texCache[key] = nt;
    return nt;
  }

  const FRESNEL_VERT = [
    'varying vec3 vNormW;',
    'varying vec3 vViewW;',
    'void main() {',
    '  vec4 wp = modelMatrix * vec4(position, 1.0);',
    '  vNormW = normalize(mat3(modelMatrix) * normal);',
    '  vViewW = normalize(cameraPosition - wp.xyz);',
    '  gl_Position = projectionMatrix * viewMatrix * wp;',
    '}'
  ].join('\n');

  const FRESNEL_FRAG = [
    'uniform vec3 uColor;',
    'uniform float uPower;',
    'uniform float uOpacity;',
    'varying vec3 vNormW;',
    'varying vec3 vViewW;',
    'void main() {',
    '  float ndv = clamp(abs(dot(normalize(vNormW), normalize(vViewW))), 0.0, 1.0);',
    '  float rim = pow(1.0 - ndv, uPower);',
    '  gl_FragColor = vec4(uColor, rim * uOpacity);',
    '}'
  ].join('\n');

  function createFresnelMat(colorHex, power = 2.4, opacity = 0.78, additive = true) {
    return new THREE.ShaderMaterial({
      vertexShader: FRESNEL_VERT,
      fragmentShader: FRESNEL_FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      side: THREE.FrontSide,
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uPower: { value: power },
        uOpacity: { value: opacity }
      }
    });
  }

  let _ingotGeoCache = null;
  function getBeveledIngotGeo() {
    if (_ingotGeoCache) return _ingotGeoCache;
    const shape = new THREE.Shape();
    shape.moveTo(-0.22, -0.09);
    shape.lineTo(0.22, -0.09);
    shape.lineTo(0.16, 0.09);
    shape.lineTo(-0.16, 0.09);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.78,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.032,
      bevelSegments: 3
    });
    geo.translate(0, 0, -0.39);
    geo.computeVertexNormals();
    _ingotGeoCache = geo;
    return geo;
  }

  function sMat(color, opts = {}) {
    const cfg = {
      color,
      map: opts.map || null,
      normalMap: opts.normalMap || null,
      roughnessMap: opts.roughnessMap || null,
      roughness: opts.roughness !== undefined ? opts.roughness : 0.42,
      metalness: opts.metalness !== undefined ? opts.metalness : 0.14,
      envMapIntensity: opts.envMapIntensity !== undefined ? opts.envMapIntensity : 0.85,
      flatShading: Boolean(opts.flatShading),
      vertexColors: Boolean(opts.vertexColors),
      emissive: opts.emissive !== undefined ? opts.emissive : 0x000000,
      emissiveIntensity: opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0,
      transparent: Boolean(opts.transparent),
      opacity: opts.opacity !== undefined ? opts.opacity : 1
    };
    if (opts.normalScale) cfg.normalScale = opts.normalScale;
    return new THREE.MeshStandardMaterial(cfg);
  }

  function glassPhysMat(color, opacity = 0.26) {
    if (typeof THREE.MeshPhysicalMaterial === 'function') {
      return new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.08,
        metalness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.15,
        transparent: true,
        opacity,
        depthWrite: false
      });
    }
    return sMat(color, { roughness: 0.08, metalness: 0.25, transparent: true, opacity });
  }

  function hexStrToNum(hexStr, fallback = 0x3B82F6) {
    if (!hexStr || typeof hexStr !== 'string') return fallback;
    const n = parseInt(hexStr.replace('#', ''), 16);
    return isNaN(n) ? fallback : n;
  }

  function eurR(val) {
    return typeof formatEuroRound === 'function' ? formatEuroRound(val) : `${Math.round(Number(val) || 0).toLocaleString('fr-FR')} €`;
  }

  function escHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function makeLabelSprite(title, subtitle, accentHex = '#38BDF8', scaleW = 2.85) {
    const c = document.createElement('canvas');
    c.width = 380;
    c.height = subtitle ? 138 : 86;
    const ctx = c.getContext('2d');
    const r = 24;
    const w = c.width - 12;
    const h = c.height - 12;
    ctx.clearRect(0, 0, c.width, c.height);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(6 + r, 6);
    ctx.lineTo(6 + w - r, 6);
    ctx.quadraticCurveTo(6 + w, 6, 6 + w, 6 + r);
    ctx.lineTo(6 + w, 6 + h - r);
    ctx.quadraticCurveTo(6 + w, 6 + h, 6 + w - r, 6 + h);
    ctx.lineTo(6 + r, 6 + h);
    ctx.quadraticCurveTo(6, 6 + h, 6, 6 + h - r);
    ctx.lineTo(6, 6 + r);
    ctx.quadraticCurveTo(6, 6, 6 + r, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 38px system-ui, -apple-system, sans-serif';
    ctx.fillText(title, c.width / 2, subtitle ? 46 : c.height / 2 + 1);

    if (subtitle) {
      ctx.fillStyle = accentHex;
      ctx.font = '800 30px system-ui, -apple-system, sans-serif';
      ctx.fillText(subtitle, c.width / 2, 94);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    const spMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(spMat);
    const aspect = c.height / c.width;
    sp.scale.set(scaleW, scaleW * aspect, 1);
    sp.renderOrder = 10;
    return sp;
  }

  function ensureObserver() {
    if (a3d.observer || typeof IntersectionObserver === 'undefined') return;
    a3d.observer = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.target && en.target.id) {
          if (en.isIntersecting) a3d.visibleCanvases.add(en.target.id);
          else a3d.visibleCanvases.delete(en.target.id);
        }
      });
    }, { rootMargin: '80px 0px' });
  }

  function observeCanvas(canvasId) {
    ensureObserver();
    const cv = document.getElementById(canvasId);
    if (cv && a3d.observer && !cv.dataset.a3dObserved) {
      cv.dataset.a3dObserved = '1';
      a3d.observer.observe(cv);
    }
  }

  function ensureSharedRenderer() {
    if (a3d.renderer) return true;
    if (typeof THREE === 'undefined') return false;
    try {
      a3d.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
      const qp = (window.PatriFlowAssetsV8 && window.PatriFlowAssetsV8.getQualityProfile)
        ? window.PatriFlowAssetsV8.getQualityProfile()
        : { maxPixelRatio: 1.5, shadows: window.innerWidth >= 768, exposure: 1.06 };
      a3d.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qp.maxPixelRatio));
      a3d.renderer.shadowMap.enabled = Boolean(qp.shadows);
      a3d.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (THREE.sRGBEncoding) a3d.renderer.outputEncoding = THREE.sRGBEncoding;
      if (THREE.ACESFilmicToneMapping) {
        a3d.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        a3d.renderer.toneMappingExposure = 1.06;
      }
      getStudioEnvMap();
      a3d.raycaster = new THREE.Raycaster();
      a3d.pointerVec = new THREE.Vector2();
      a3d.webglReady = true;
      ensureObserver();
      return true;
    } catch (e) {
      a3d.webglReady = false;
      return false;
    }
  }

  function createBaseScene(camPos, lookAt, bgHex = null) {
    const sc = new THREE.Scene();
    if (bgHex !== null) sc.background = new THREE.Color(bgHex);
    const env = getStudioEnvMap();
    if (env) sc.environment = env;

    const cam = new THREE.PerspectiveCamera(42, 1.6, 0.2, 140);
    cam.position.set(camPos[0], camPos[1], camPos[2]);
    cam.lookAt(lookAt[0], lookAt[1], lookAt[2]);

    sc.add(new THREE.AmbientLight(0xFFFFFF, 0.56));
    sc.add(new THREE.HemisphereLight(0xE0F2FE, 0x0F172A, 0.58));
    const dir = new THREE.DirectionalLight(0xFFFBEB, 1.12);
    dir.position.set(10, 16, 12);
    dir.castShadow = window.innerWidth >= 768;
    sc.add(dir);

    const rim = new THREE.DirectionalLight(0x38BDF8, 0.35);
    rim.position.set(-10, 8, -10);
    sc.add(rim);

    const root = new THREE.Group();
    sc.add(root);
    return { scene: sc, camera: cam, root, lookAt };
  }

  function registerCanvasInteraction(key, canvasId) {
    observeCanvas(canvasId);
    const cv = document.getElementById(canvasId);
    if (!cv || cv.dataset.a3dBound) return;
    cv.dataset.a3dBound = '1';
    cv.style.cursor = 'grab';
    cv.style.touchAction = 'pan-y';

    cv.addEventListener('pointerdown', e => {
      const v = a3d.views[key];
      if (!v) return;
      v.dragging = true;
      v.startX = e.clientX;
      v.startY = e.clientY;
      v.lastX = e.clientX;
      cv.style.cursor = 'grabbing';
    });

    window.addEventListener('pointermove', e => {
      const v = a3d.views[key];
      if (!v || !v.dragging) return;
      v.yaw += (e.clientX - v.lastX) * 0.013;
      v.lastX = e.clientX;
    });

    window.addEventListener('pointercancel', () => {
      const v = a3d.views[key];
      if (v) v.dragging = false;
      cv.style.cursor = 'grab';
    });

    window.addEventListener('pointerup', e => {
      const v = a3d.views[key];
      if (!v || !v.dragging) return;
      v.dragging = false;
      cv.style.cursor = 'grab';
      const dist = Math.hypot(e.clientX - (v.startX || 0), e.clientY - (v.startY || 0));
      if (dist < 18 && typeof v.onPick === 'function' && a3d.raycaster && a3d.pointerVec) {
        const rect = cv.getBoundingClientRect();
        if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
          a3d.pointerVec.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          a3d.pointerVec.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          v.camera.aspect = rect.width / Math.max(1, rect.height);
          v.camera.updateProjectionMatrix();
          v.scene.updateMatrixWorld(true);
          a3d.raycaster.setFromCamera(a3d.pointerVec, v.camera);
          const targets = v.pickables && v.pickables.length ? v.pickables : [v.root];
          const hits = a3d.raycaster.intersectObjects(targets, true);
          if (hits.length > 0) {
            let cur = hits[0].object;
            while (cur && cur.userData.pickKey === undefined && cur.parent) cur = cur.parent;
            if (cur && cur.userData.pickKey !== undefined) {
              v.onPick(cur.userData.pickKey);
            }
          }
        }
      }
    });
  }

  function syncPauseBtn(key) {
    const btn = document.getElementById(`an3d-pause-${key}`);
    if (!btn) return;
    const paused = Boolean(a3d.pausedViews[key]);
    btn.textContent = paused ? '▶' : '⏸';
    btn.title = paused ? 'Reprendre la rotation' : 'Mettre en pause la rotation';
  }

  // ==========================================================================
  // 1. SCÈNE 1 : L'ARBRE DE L'ÉPARGNE 3D
  // ==========================================================================

  function buildTreeView() {
    const m = typeof window.getSavingsTreeMetrics === 'function'
      ? window.getSavingsTreeMetrics()
      : { stage: 1, maxStage: 7, stageLabel: 'La Petite Tige', monthsWithSavings: 0, currentRate: 0, totalSavedAllTime: 0, isFlowering: false, isSakura: false, isSequoia: false, species: 'oak', treeStyle: 'auto' };

    const stagesDef = (Array.isArray(m.stagesDef) && m.stagesDef.length === 7) ? m.stagesDef : [
      { s: 1, label: 'La Petite Tige', minMonths: 0, minSaved: 0, req: 'Départ (0 mois)' },
      { s: 2, label: 'Jeune Pousse', minMonths: 1, minSaved: 250, req: '1 mois ou 250 €' },
      { s: 3, label: 'Arbrisseau Vigoureux', minMonths: 3, minSaved: 1000, req: '3 mois ou 1 000 €' },
      { s: 4, label: 'Jeune Arbre', minMonths: 6, minSaved: 2500, req: '6 mois ou 2 500 €' },
      { s: 5, label: 'Grand Arbre Florissant', minMonths: 9, minSaved: 7500, req: '9 mois ou 7 500 €' },
      { s: 6, label: 'Vénérable Ancêtre', minMonths: 12, minSaved: 20000, req: '12 mois ou 20 000 €' },
      { s: 7, label: 'Arbre Centenaire Légendaire', minMonths: 18, minSaved: 50000, req: '18 mois ou 50 000 €' }
    ];
    if (typeof window.pfIsJuniorActive === 'function' && window.pfIsJuniorActive()) {
      stagesDef.forEach(st => {
        if (st.minSaved > 0) {
          st.minSaved = Math.round(st.minSaved / 10);
          st.req = `${st.minMonths} mois ou ${st.minSaved.toLocaleString('fr-FR')} €`;
        }
      });
    }

    const previewSt = (a3d.previewTreeStage >= 1 && a3d.previewTreeStage <= 7) ? a3d.previewTreeStage : null;
    const displayStage = previewSt || m.stage;
    const isPreviewing = Boolean(previewSt && previewSt !== m.stage);
    const displayStageObj = stagesDef.find(x => x.s === displayStage) || stagesDef[0];
    const displayMetrics = Object.assign({}, m, { stage: displayStage, stageLabel: displayStageObj.label });

    const nextDef = stagesDef.find(x => x.s === m.stage + 1) || null;
    const nextStageReq = nextDef
      ? `Prochain cap (Stade ${nextDef.s}/7 · ${nextDef.label}) : encore ${Math.max(0, nextDef.minMonths - m.monthsWithSavings)} mois épargné(s) ou ${eurR(Math.max(0, nextDef.minSaved - m.totalSavedAllTime))} cumulés.`
      : '👑 Stade maximal 7/7 atteint ! Votre Arbre Centenaire Légendaire règne sur votre patrimoine.';

    const spIcon = m.species === 'sequoia' ? '🌲' : (m.isSakura ? '🌸' : '🌳');

    const infoEl = document.getElementById('an3d-tree-stats');
    if (infoEl) {
      const styleBtns = [
        { id: 'auto', label: 'Auto' },
        { id: 'oak', label: '🌳 Chêne' },
        { id: 'sakura', label: '🌸 Cerisier' },
        { id: 'sequoia', label: '🌲 Séquoia' }
      ].map(b => `
        <button type="button" onclick="window.setSavingsTreeStyle('${b.id}')"
          class="px-2 py-0.5 rounded-lg text-[10px] font-bold transition ${m.treeStyle === b.id ? 'bg-pink-600 text-white shadow-xs' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'}">${b.label}</button>
      `).join('');

      const stagePills = stagesDef.map(st => {
        const unlocked = m.stage >= st.s;
        const isDisp = displayStage === st.s;
        const isReal = m.stage === st.s;
        return `<button type="button" onclick="window.previewAnalysesTreeStage(${st.s})" title="Aperçu Stade ${st.s}/7 · ${st.label} (${st.req})"
          class="flex-1 min-w-[30px] py-1 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${isDisp ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-xs ring-1 ring-white/40' : (unlocked ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/35 hover:bg-emerald-500/25' : 'bg-slate-100 dark:bg-slate-800/90 text-slate-400 hover:text-slate-200 border border-slate-200/60 dark:border-slate-700/60')}">
          ${st.s}${isReal ? '★' : ''}
        </button>`;
      }).join('');

      const previewBanner = isPreviewing ? `
        <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-[10px] text-amber-700 dark:text-amber-200 font-bold">
          <span>👀 Aperçu : <strong>Stade ${displayStage}/7 · ${displayStageObj.label}</strong> (${displayStageObj.req})</span>
          <button type="button" onclick="window.previewAnalysesTreeStage(null)" class="px-2 py-0.5 rounded-lg bg-amber-500 text-white font-extrabold hover:opacity-90 shrink-0">↩ Mon stade (${m.stage}/7)</button>
        </div>
      ` : '';

      const stageDetailHtml = a3d.treeStagesOpen ? `
        <div class="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/80 border border-emerald-300/50 dark:border-emerald-500/30 space-y-2 text-[11px]">
          <div class="flex items-center justify-between">
            <span class="font-extrabold text-emerald-600 dark:text-emerald-300">🌱 Les 7 stades de l’Arbre Centenaire (cliquez pour prévisualiser)</span>
            <button type="button" onclick="window.toggleAnalysesTreeStages()" class="text-slate-400 hover:text-slate-200 font-bold">✕</button>
          </div>
          <div class="space-y-1">
            ${stagesDef.map(st => {
              const ok = m.stage >= st.s;
              const cur = m.stage === st.s;
              const disp = displayStage === st.s;
              return `<button type="button" onclick="window.previewAnalysesTreeStage(${st.s})" class="w-full text-left flex items-center justify-between gap-2 px-2 py-1 rounded-lg transition cursor-pointer ${disp ? 'bg-emerald-500/20 border border-emerald-400/50 font-bold' : (cur ? 'bg-pink-500/15 border border-pink-400/40 font-bold' : 'hover:bg-slate-200/50 dark:hover:bg-slate-700/50')}">
                <span class="${ok ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-slate-400'}">${ok ? '✓' : '○'} Stade ${st.s} · ${st.label}${cur ? ' (Vous)' : ''}</span>
                <span class="text-[10px] text-slate-400 shrink-0">${st.req}</span>
              </button>`;
            }).join('')}
          </div>
          <p class="text-[10px] font-semibold text-indigo-600 dark:text-indigo-300 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">${nextStageReq}</p>
        </div>
      ` : '';

      infoEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onclick="window.toggleAnalysesTreeStages()" title="Voir et prévisualiser les 7 paliers de croissance"
            class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold transition hover:opacity-90 cursor-pointer ${m.isFlowering ? 'bg-pink-100 dark:bg-pink-500/20 text-pink-700 dark:text-pink-300 ring-1 ring-pink-400/40' : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-400/40'}">
            ${spIcon} Stade ${displayStage}/7 · ${displayStageObj.label} <span class="opacity-70 ml-0.5">${a3d.treeStagesOpen ? '▴' : '▾'}</span>
          </button>
          <div class="flex flex-wrap items-center gap-1">${styleBtns}</div>
        </div>
        <div class="space-y-1">
          <div class="flex items-center justify-between text-[10px] text-slate-400 font-semibold">
            <span>Aperçu rapide des 7 étapes (★ = votre stade réel)</span>
            <span>${m.stage}/7 débloqués</span>
          </div>
          <div class="flex items-center gap-1">${stagePills}</div>
        </div>
        ${previewBanner}
        ${stageDetailHtml}
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="pf-soft-panel p-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/60"><div class="text-[10px] text-slate-500 dark:text-slate-400">Mois épargnés</div><div class="text-sm font-display font-extrabold">${m.monthsWithSavings}</div></div>
          <div class="pf-soft-panel p-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/60"><div class="text-[10px] text-slate-500 dark:text-slate-400">Taux réel</div><div class="text-sm font-display font-extrabold ${m.isFlowering ? 'text-pink-500' : 'text-blue-600 dark:text-blue-400'}">${m.currentRate.toFixed(1).replace('.', ',')} %</div></div>
          <div class="pf-soft-panel p-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/60"><div class="text-[10px] text-slate-500 dark:text-slate-400">Épargné cumulé</div><div class="text-xs font-display font-extrabold pf-secret">${eurR(m.totalSavedAllTime)}</div></div>
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">
          ${m.isFlowering ? '✨ <strong>Floraison active !</strong> Taux ≥ 15 % ce mois-ci : fleurs lumineuses & pluie de pétales animés.' : `🎯 ${nextStageReq}`}
        </p>
      `;
    }

    if (!a3d.webglReady) return;

    const isSeq = displayMetrics.species === 'sequoia';
    const camTable = {
      1: { pos: [0, 1.45, 3.55], look: [0, 0.72, 0] },
      2: { pos: [0, 2.20, 5.15], look: [0, 1.25, 0] },
      3: { pos: [0, 3.25, 7.55], look: [0, 1.95, 0] },
      4: { pos: [0, 4.25, 10.0], look: [0, 2.65, 0] },
      5: { pos: [0, 5.20, 12.2], look: [0, 3.25, 0] },
      6: { pos: [0, 6.20, 14.5], look: [0, 3.85, 0] },
      7: { pos: [0, isSeq ? 7.6 : 7.0, isSeq ? 17.8 : 16.4], look: [0, isSeq ? 4.6 : 4.25, 0] }
    };
    const camCfg = camTable[displayStage] || camTable[4];
    const base = createBaseScene(camCfg.pos, camCfg.look);

    const V8 = window.PatriFlowVisualsV8 || null;
    const grassPBR = V8 && V8.getPBRSet ? V8.getPBRSet('grass_rich', a3d.renderer, 2, 2) : null;
    const stonePBR = V8 && V8.getPBRSet ? V8.getPBRSet('stone_cliff', a3d.renderer, 3, 1) : null;

    const pedRad = displayStage <= 2 ? 2.2 : (displayStage <= 4 ? 3.4 : (displayStage <= 6 ? 4.2 : 4.8));
    const stoneRim = new THREE.Mesh(
      new THREE.CylinderGeometry(pedRad, pedRad + 0.34, 0.34, 32),
      sMat(0x475569, stonePBR ? { map: stonePBR.map, normalMap: stonePBR.normalMap, normalScale: stonePBR.normalScale, roughness: 0.76, metalness: 0.18 } : { roughness: 0.72, metalness: 0.25 })
    );
    stoneRim.position.y = -0.18;
    const goldTrim = new THREE.Mesh(
      new THREE.TorusGeometry(pedRad, displayStage === 7 ? 0.065 : 0.045, 8, 40),
      sMat(0xF59E0B, { emissive: displayStage === 7 ? 0xD97706 : 0x000000, emissiveIntensity: displayStage === 7 ? 0.45 : 0, metalness: 0.85, roughness: 0.18, envMapIntensity: 1.25 })
    );
    goldTrim.rotation.x = Math.PI / 2;
    goldTrim.position.y = -0.01;
    const grassTop = new THREE.Mesh(
      new THREE.CylinderGeometry(pedRad - 0.14, pedRad - 0.08, 0.16, 32),
      sMat(displayMetrics.isSequoia ? 0x15803D : 0x22C55E, grassPBR ? { map: grassPBR.map, normalMap: grassPBR.normalMap, normalScale: grassPBR.normalScale, roughness: 0.86 } : { roughness: 0.88 })
    );
    grassTop.position.y = -0.02;
    grassTop.receiveShadow = true;
    base.root.add(stoneRim, goldTrim, grassTop);

    let treeMesh = null;
    if (typeof window.buildSavingsTreeMesh === 'function') {
      treeMesh = window.buildSavingsTreeMesh(displayMetrics, 1.0);
      treeMesh.userData.pickKey = 'tree';
      treeMesh.traverse(ch => { if (ch.isMesh) ch.userData.pickKey = 'tree'; });
      if (V8 && V8.attachContactShadow) {
        const shR = displayStage <= 2 ? 1.4 : (displayStage * 0.65 + 1.2);
        V8.attachContactShadow(treeMesh, shR, shR, 0.07, 0.45);
      }
      base.root.add(treeMesh);
    }

    const fireflies = [];
    const ffCount = getA3DQuality() === 'eco' ? Math.min(6, displayStage + 2) : (4 + displayStage * 2);
    const ffCol = displayMetrics.isSakura ? 0xF472B6 : 0xFDE047;
    const ffMat = sMat(ffCol, { emissive: ffCol, emissiveIntensity: 1.0, transparent: true, opacity: 0.88 });
    const ffMaxR = pedRad * 0.82;
    const ffMaxH = (treeMesh && treeMesh.userData.crownTopY) ? treeMesh.userData.crownTopY : (1.5 + displayStage * 0.7);
    for (let i = 0; i < ffCount; i++) {
      const ff = new THREE.Mesh(new THREE.SphereGeometry(0.058, 6, 6), ffMat);
      const ang = (i / ffCount) * Math.PI * 2;
      const rad = Math.max(0.55, ffMaxR * (0.45 + (i % 3) * 0.25));
      const baseY = Math.max(0.5, ffMaxH * (0.28 + (i % 4) * 0.2));
      ff.position.set(Math.cos(ang) * rad, baseY, Math.sin(ang) * rad);
      base.root.add(ff);
      fireflies.push({ mesh: ff, ang, rad, baseY, spd: 0.42 + (i % 3) * 0.16 });
    }

    const prevYaw = a3d.views.tree ? a3d.views.tree.yaw : 0.4;
    a3d.views.tree = {
      canvasId: 'an3d-tree-canvas',
      ...base,
      defaultYaw: 0.4,
      yaw: prevYaw,
      dragging: false,
      lastX: 0,
      pickables: treeMesh ? [treeMesh] : [],
      onPick() { window.toggleAnalysesTreeStages(); },
      update(dt, t) {
        if (!this.dragging && !a3d.pausedViews.tree) this.yaw += dt * 0.22;
        this.root.rotation.y = this.yaw;
        fireflies.forEach((f, idx) => {
          f.ang += dt * f.spd;
          f.mesh.position.set(Math.cos(f.ang) * f.rad, f.baseY + Math.sin(t * 2.2 + idx) * 0.24, Math.sin(f.ang) * f.rad);
        });
        if (treeMesh && typeof window.animateSavingsTreePetals === 'function') {
          window.animateSavingsTreePetals(treeMesh, dt, t);
        }
      }
    };
    syncPauseBtn('tree');
    registerCanvasInteraction('tree', 'an3d-tree-canvas');
  }

    // ==========================================================================
  // 2. SCÈNE 2 : LE SYSTÈME SOLAIRE DU PATRIMOINE 3D (PLANÈTES TEXTURÉES)
  // ==========================================================================

  function buildSolarView() {
    const pStats = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: typeof getActiveIncludeChecking === 'function' ? getActiveIncludeChecking() : true }) : { totalActuel: 0, poches: {} };
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : '2026-12';
    const immo = getAnalysesImmoTotals(mStr);
    const immoNet = Math.max(0, (immo.valeur || 0) - (immo.dette || 0));
    const totalBrut = Number(pStats.totalActuel || 0) + Number(immo.valeur || 0);
    const totalDette = Number(immo.dette || 0);

    const riskTier = p => {
      const k = (p.key || '').toLowerCase();
      const r = (p.categorieRisque || '').toLowerCase();
      if (k === 'compte_courant' || k === 'livrets' || r.includes('sécur') || r.includes('liquid')) return 1;
      if (k === 'assurance_vie' || r.includes('équilibr') || r.includes('mixte')) return 1.8;
      if (k === 'obligations' || k === 'crowdlending' || r.includes('fixe') || r.includes('p2p')) return 2;
      if (k === 'immobilier') return 2.5;
      if (k === 'pea' || k === 'cto' || r.includes('action')) return 3;
      if (k === 'crypto' || r.includes('crypto')) return 4;
      return 3;
    };

    const rawPoches = (typeof state !== 'undefined' && state && state.patrimoine) ? state.patrimoine : {};
    const fallbackPalette = ['#38BDF8', '#10B981', '#A855F7', '#14B8A6', '#F97316', '#3B82F6', '#EC4899', '#F59E0B'];

    const bodies = Object.values(pStats.poches || {})
      .filter(p => Number(p.actuel || 0) > 0)
      .map((p, idx) => {
        const rawP = rawPoches[p.key] || {};
        const assets = Array.isArray(rawP.actifs) ? rawP.actifs.filter(a => !a.excludeFromPatrimoine).map(a => {
          const factor = typeof getAssetPatrimoineFactor === 'function' ? getAssetPatrimoineFactor(p.key, a, rawP) : 1;
          const rawVal = Number(a.actuel || 0) || ((Number(a.positions) || 0) * (Number(a.prixActuel) || 0)) || Number(a.valeurActuelle || a.solde || 0);
          return { nom: a.nom || 'Actif', val: rawVal * factor };
        }).filter(a => a.val > 0).sort((a, b) => b.val - a.val) : [];
        return {
          key: p.key,
          name: p.nom.replace('Livrets Épargne', 'Livrets').replace('CryptoMonnaies', 'Crypto'),
          fullName: p.nom,
          value: Number(p.actuel || 0),
          investi: Number(p.investi || 0),
          pv: Number(p.pv || (Number(p.actuel || 0) - Number(p.investi || 0))),
          perfPct: Number(p.perfPct || 0),
          expectedYield: Number(rawP.rendementAttendu || 0),
          color: SOLAR_DISTINCT_COLORS[p.key] || p.couleur || fallbackPalette[idx % fallbackPalette.length],
          tier: riskTier(p),
          isImmo: false,
          topAssets: assets.slice(0, 3)
        };
      });

    if (immoNet > 0) {
      const immoList = (typeof state !== 'undefined' && state && Array.isArray(state.immobilier))
        ? state.immobilier.map(bi => ({ nom: bi.nom || 'Bien immobilier', val: Number(bi.valeurEstimee || 0) * ((Number(bi.quotePartPct || 100)) / 100) }))
        : [];
      bodies.push({
        key: 'immobilier',
        name: 'Immo Net',
        fullName: 'Immobilier Net (Ma part)',
        value: immoNet,
        investi: Number(immo.apport || 0),
        pv: immoNet - Number(immo.apport || 0),
        perfPct: 0,
        expectedYield: 0,
        color: SOLAR_DISTINCT_COLORS.immobilier,
        tier: 2.5,
        isImmo: true,
        topAssets: immoList.slice(0, 3)
      });
    }
    bodies.sort((a, b) => a.tier - b.tier);

    const totalNet = bodies.reduce((s, b) => s + b.value, 0);
    const maxVal = Math.max(1, ...bodies.map(b => b.value));
    const selKey = a3d.selectedSolarKey;

    const infoEl = document.getElementById('an3d-solar-stats');
    if (infoEl) {
      const pills = bodies.length ? bodies.map(b => {
        const wPct = totalNet > 0 ? (b.value / totalNet) * 100 : 0;
        const pCol = b.perfPct > 0.01 ? 'text-emerald-600 dark:text-emerald-400' : (b.perfPct < -0.01 ? 'text-rose-500' : 'text-slate-400');
        const active = selKey === b.key;
        return `
          <button type="button" onclick="window.selectAnalysesSolarBody('${b.key}')"
            class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] transition cursor-pointer ${
              active
                ? 'bg-indigo-600/20 dark:bg-indigo-500/30 border-2 border-indigo-400 ring-2 ring-indigo-400/30 scale-[1.03]'
                : 'bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60 hover:border-indigo-400/60'
            }">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${b.color}"></span>
            <span class="font-bold">${escHtml(b.name)}</span>
            <span class="text-slate-400">${wPct.toFixed(0)}%</span>
            ${Math.abs(b.perfPct) > 0.01 ? `<span class="font-extrabold ${pCol}">${b.perfPct > 0 ? '+' : ''}${b.perfPct.toFixed(1)}%</span>` : ''}
          </button>`;
      }).join('') : '<span class="text-xs text-slate-400">Ajoutez des actifs pour peupler votre galaxie patrimoniale.</span>';

      let detailCard = '';
      if (selKey === 'sun') {
        detailCard = `
          <div class="p-3 rounded-xl bg-amber-500/10 border border-amber-400/40 space-y-2 text-xs">
            <div class="flex items-center justify-between">
              <span class="font-extrabold text-amber-600 dark:text-amber-300">☀️ Soleil Central · Patrimoine Net Global</span>
              <button type="button" onclick="window.selectAnalysesSolarBody(null)" class="text-slate-400 hover:text-slate-200 font-bold">✕</button>
            </div>
            <div class="grid grid-cols-3 gap-2 text-center">
              <div class="p-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60"><div class="text-[10px] text-slate-400">Brut total</div><div class="font-extrabold pf-secret">${eurR(totalBrut)}</div></div>
              <div class="p-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60"><div class="text-[10px] text-rose-400">Dettes</div><div class="font-extrabold text-rose-500 pf-secret">-${eurR(totalDette)}</div></div>
              <div class="p-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60"><div class="text-[10px] text-amber-500">Net</div><div class="font-extrabold text-amber-500 pf-secret">${eurR(totalNet)}</div></div>
            </div>
          </div>`;
      } else if (selKey) {
        const b = bodies.find(x => x.key === selKey);
        if (b) {
          const wPct = totalNet > 0 ? (b.value / totalNet) * 100 : 0;
          const pvPos = b.pv >= 0;
          const jumpAction = b.isImmo
            ? `switchView('immobilier')`
            : `if(typeof currentPatrimoineFilter!=='undefined'){currentPatrimoineFilter='${b.key}';} switchView('patrimoine')`;
          detailCard = `
            <div class="p-3 rounded-xl bg-slate-50/95 dark:bg-slate-800/85 border space-y-2 text-xs" style="border-color:${b.color}88">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="w-3 h-3 rounded-full shrink-0" style="background:${b.color}"></span>
                  <span class="font-extrabold truncate">${escHtml(b.fullName)}</span>
                  <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300">${wPct.toFixed(1)} %</span>
                </div>
                <button type="button" onclick="window.selectAnalysesSolarBody(null)" class="text-slate-400 hover:text-slate-200 font-bold">✕</button>
              </div>
              <div class="grid grid-cols-3 gap-2 text-center">
                <div class="p-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60"><div class="text-[10px] text-slate-400">Montant</div><div class="font-extrabold pf-secret">${eurR(b.value)}</div></div>
                <div class="p-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60"><div class="text-[10px] text-slate-400">Plus-value</div><div class="font-extrabold ${pvPos ? 'text-emerald-500' : 'text-rose-500'} pf-secret">${b.isImmo ? 'Net immo' : `${pvPos ? '+' : ''}${eurR(b.pv)}`}</div></div>
                <div class="p-1.5 rounded-lg bg-white/70 dark:bg-slate-900/60"><div class="text-[10px] text-slate-400">${b.expectedYield > 0 ? 'Rend. visé' : 'Perf.'}</div><div class="font-extrabold text-indigo-500 dark:text-indigo-300">${b.expectedYield > 0 ? `${b.expectedYield.toFixed(1)} %/an` : `${b.perfPct > 0 ? '+' : ''}${b.perfPct.toFixed(1)} %`}</div></div>
              </div>
              ${b.topAssets.length ? `
              <div class="pt-1 border-t border-slate-200/60 dark:border-slate-700/60 space-y-1">
                <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Principales lignes</div>
                ${b.topAssets.map(a => `<div class="flex items-center justify-between text-[11px]"><span class="truncate pr-2">${escHtml(a.nom)}</span><span class="font-bold pf-secret shrink-0">${eurR(a.val)}</span></div>`).join('')}
              </div>` : ''}
              <div class="flex justify-end pt-0.5">
                <button type="button" onclick="${jumpAction}" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-indigo-600 hover:bg-indigo-500 text-white transition">
                  ${b.isImmo ? 'Voir dans Immobilier →' : 'Voir dans Actifs →'}
                </button>
              </div>
            </div>`;
        }
      }

      infoEl.innerHTML = `
        <button type="button" onclick="window.selectAnalysesSolarBody('sun')" class="w-full flex items-center justify-between text-xs px-2 py-1 rounded-lg hover:bg-amber-500/10 transition cursor-pointer">
          <span class="font-bold text-slate-500 dark:text-slate-400">☀️ Soleil central (Patrimoine Net)</span>
          <span class="font-display font-extrabold text-amber-500 pf-secret">${eurR(totalNet)}</span>
        </button>
        ${detailCard}
        <div class="flex flex-wrap gap-1.5">${pills}</div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400"><strong>Taille</strong> = poids en € · <strong>Distance</strong> = risque · <strong>Halo</strong> = perf +/- · Touchez une planète pour inspecter.</p>
      `;
    }

    if (!a3d.webglReady) return;
    const maxOrbit = 2.4 + Math.max(0, bodies.length - 1) * 0.92;
    const camScale = Math.max(1.0, (maxOrbit + 1.4) / 7.2);
    const base = createBaseScene([0, 10.2 * camScale, 15.8 * camScale], [0, 0, 0], 0x050914);

    const qMode = getA3DQuality();
    const starCount = qMode === 'eco' ? 140 : 280;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const starPal = [new THREE.Color(0xF8FAFC), new THREE.Color(0xBAE6FD), new THREE.Color(0xFEF08A), new THREE.Color(0xC4B5FD)];
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 56;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 32;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 56;
      const sc = starPal[i % starPal.length];
      starCol[i * 3] = sc.r; starCol[i * 3 + 1] = sc.g; starCol[i * 3 + 2] = sc.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    base.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ vertexColors: true, size: 0.16, transparent: true, opacity: 0.9 })));

    const sunTex = getProcTex('sun_surface');
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(1.30, 28, 22),
      sMat(0xFDE047, { map: sunTex, normalMap: buildSobelNormalTex(sunTex, 1.4), emissive: 0xF59E0B, emissiveIntensity: selKey === 'sun' ? 1.25 : 0.88, roughness: 0.28 })
    );
    sun.userData.pickKey = 'sun';
    const corona = new THREE.Mesh(
      new THREE.SphereGeometry(1.74, 24, 18),
      createFresnelMat(0xFBBF24, 1.85, selKey === 'sun' ? 0.95 : 0.72, true)
    );
    corona.userData.pickKey = 'sun';
    const sunPtLight = new THREE.PointLight(0xFDE68A, 1.25, 32, 1.4);
    base.root.add(sun, corona, sunPtLight);

    const beltCount = qMode === 'eco' ? 45 : (qMode === 'ultra' ? 110 : 75);
    const beltRadius = Math.max(4.6, maxOrbit + 0.95);
    const astGeo = new THREE.DodecahedronGeometry(0.085, 0);
    const astMat = sMat(0x94A3B8, { roughness: 0.85, metalness: 0.22, flatShading: true });
    const astBelt = new THREE.InstancedMesh(astGeo, astMat, beltCount);
    const astDummy = new THREE.Object3D();
    for (let i = 0; i < beltCount; i++) {
      const a = (i / beltCount) * Math.PI * 2 + (Math.sin(i * 17.3) * 0.25);
      const rOff = beltRadius + ((i * 37) % 100) / 100 * 1.15 - 0.55;
      const yOff = (((i * 53) % 100) / 100 - 0.5) * 0.55;
      astDummy.position.set(Math.cos(a) * rOff, yOff, Math.sin(a) * rOff);
      astDummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      const sc = 0.55 + ((i * 29) % 100) / 100 * 1.15;
      astDummy.scale.set(sc * 1.2, sc * 0.75, sc);
      astDummy.updateMatrix();
      astBelt.setMatrixAt(i, astDummy.matrix);
    }
    astBelt.instanceMatrix.needsUpdate = true;
    base.root.add(astBelt);

    const pickables = [sun, corona];
    const prevAngles = (a3d.views.solar && a3d.views.solar.angles) ? a3d.views.solar.angles : {};
    const planetObjs = [];

    bodies.forEach((b, idx) => {
      const orbitR = 2.4 + idx * 0.92;
      const isSelected = selKey === b.key;
      const pCol = hexStrToNum(b.color, 0x3B82F6);

      const orbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(orbitR, isSelected ? 0.055 : 0.022, 6, 40),
        sMat(isSelected ? pCol : 0x475569, {
          emissive: isSelected ? pCol : 0x000000,
          emissiveIntensity: isSelected ? 0.85 : 0,
          transparent: true,
          opacity: isSelected ? 0.92 : 0.42
        })
      );
      orbitRing.rotation.x = Math.PI / 2;
      base.root.add(orbitRing);

      const pRad = 0.29 + Math.sqrt(b.value / maxVal) * 0.46;
      const pGrp = new THREE.Group();
      pGrp.userData.pickKey = b.key;

      // Texture dédiée selon la classe d'actif !
      let pTex = getProcTex('planet_gas');
      let pMetal = 0.16;
      let pRough = 0.36;
      if (b.key === 'livrets' || b.key === 'compte_courant') {
        pTex = getProcTex('planet_ocean'); pRough = 0.24; pMetal = 0.22;
      } else if (b.key === 'immobilier') {
        pTex = getProcTex('planet_rock'); pRough = 0.72; pMetal = 0.08;
      } else if (b.key === 'crypto') {
        pTex = getProcTex('planet_gold'); pRough = 0.22; pMetal = 0.65;
      }

      const pNorm = buildSobelNormalTex(pTex, b.key === 'immobilier' ? 2.6 : 1.6);
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(pRad, 24, 20),
        sMat(pCol, { map: pTex, normalMap: pNorm, normalScale: new THREE.Vector2(0.75, 0.75), roughness: pRough, metalness: pMetal, emissive: isSelected ? pCol : 0x000000, emissiveIntensity: isSelected ? 0.42 : 0.06 })
      );
      sphere.userData.pickKey = b.key;
      pGrp.add(sphere);
      const atmoShell = new THREE.Mesh(
        new THREE.SphereGeometry(pRad * 1.16, 20, 16),
        createFresnelMat(pCol, 2.6, isSelected ? 0.95 : 0.62, true)
      );
      atmoShell.userData.pickKey = b.key;
      pGrp.add(atmoShell);

      const hitSphere = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(0.68, pRad * 1.45), 8, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hitSphere.userData.pickKey = b.key;
      pGrp.add(hitSphere);

      if (Math.abs(b.perfPct) > 0.05) {
        const hCol = b.perfPct > 0 ? 0x10B981 : 0xF43F5E;
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(pRad * 1.38, 0.04, 6, 20),
          sMat(hCol, { emissive: hCol, emissiveIntensity: 0.85, transparent: true, opacity: 0.78 })
        );
        halo.rotation.x = Math.PI / 2.4;
        halo.userData.pickKey = b.key;
        pGrp.add(halo);
      }

      if (b.value >= maxVal * 0.95) {
        const satRing = new THREE.Mesh(
          new THREE.TorusGeometry(pRad * 1.68, 0.06, 6, 28),
          sMat(0xFEF08A, { emissive: 0xFACC15, emissiveIntensity: 0.35, transparent: true, opacity: 0.72 })
        );
        satRing.rotation.x = Math.PI / 2.2;
        satRing.userData.pickKey = b.key;
        pGrp.add(satRing);
      }

      if (isSelected) {
        const wPct = totalNet > 0 ? `${((b.value / totalNet) * 100).toFixed(0)} %` : '';
        const lbl = makeLabelSprite(b.name, wPct, b.color, 2.7);
        lbl.position.set(0, pRad + 1.05, 0);
        pGrp.add(lbl);
      }

      const speed = 0.22 + b.tier * 0.14;
      const startAng = prevAngles[b.key] !== undefined ? prevAngles[b.key] : (idx * 1.35);
      pGrp.position.set(Math.cos(startAng) * orbitR, 0, Math.sin(startAng) * orbitR);
      base.root.add(pGrp);
      pickables.push(pGrp);
      planetObjs.push({ key: b.key, grp: pGrp, orbitR, speed, ang: startAng, isSelected });
    });

    const prevYaw = a3d.views.solar ? a3d.views.solar.yaw : 0.2;
    const anglesMap = {};
    planetObjs.forEach(p => { anglesMap[p.key] = p.ang; });

    a3d.views.solar = {
      canvasId: 'an3d-solar-canvas',
      ...base,
      defaultYaw: 0.2,
      yaw: prevYaw,
      angles: anglesMap,
      dragging: false,
      lastX: 0,
      pickables,
      onPick(pickedKey) { window.selectAnalysesSolarBody(pickedKey); },
      update(dt, t) {
        const freeze = Boolean(a3d.pausedViews.solar) || Boolean(a3d.selectedSolarKey);
        if (!this.dragging && !freeze) this.yaw += dt * 0.10;
        this.root.rotation.y = this.yaw;
        sun.rotation.y += dt * 0.35;
        if (astBelt && !a3d.pausedViews.solar) astBelt.rotation.y += dt * 0.055;
        corona.scale.setScalar(1 + Math.sin(t * 2.2) * 0.05);
        const speedFactor = a3d.pausedViews.solar ? 0 : (a3d.selectedSolarKey ? 0.08 : 1);
        planetObjs.forEach(p => {
          p.ang += p.speed * dt * speedFactor;
          anglesMap[p.key] = p.ang;
          p.grp.position.x = Math.cos(p.ang) * p.orbitR;
          p.grp.position.z = Math.sin(p.ang) * p.orbitR;
          p.grp.rotation.y += dt * 0.85;
          if (p.isSelected) p.grp.scale.setScalar(1.12 + Math.sin(t * 4.0) * 0.05);
        });
      }
    };
    syncPauseBtn('solar');
    registerCanvasInteraction('solar', 'an3d-solar-canvas');
  }

  // ==========================================================================
  // 3. SCÈNE 3 : LES VASES COMMUNICANTS 3D (VERRE PHYSIQUE RÉFLÉCHISSANT)
  // ==========================================================================

  function buildVesselsView() {
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : '2026-12';
    const b = typeof getBudgetStats === 'function'
      ? getBudgetStats(mStr)
      : { revenus: 0, depenses: 0, epargne: 0, depensesCourantes: 0, depensesParCat: {}, revenusParCat: {} };
    const pStats = typeof getPatrimoineStats === 'function'
      ? getPatrimoineStats({ includeChecking: typeof getActiveIncludeChecking === 'function' ? getActiveIncludeChecking() : false })
      : { totalActuel: 0, liquiditesActuel: 0, investedOnlyActuel: 0, poches: {} };
    const avgExp = (typeof getAverageMonthlyRegularExpenses === 'function' ? getAverageMonthlyRegularExpenses() : 0) || b.depensesCourantes || b.depenses || 1500;

    const rev = Math.max(0, Number(b.revenus || 0));
    const dep = Math.max(0, Number(b.depenses || 0));
    const ep = Math.max(0, Number(b.epargne || 0));
    const cushionTarget = Math.max(1000, avgExp * 6);
    const cushionVal = Math.max(0, Number(pStats.liquiditesActuel || 0));
    const cushionMonths = avgExp > 0 ? cushionVal / avgExp : 0;
    const cushionPct = Math.min(100, (cushionVal / cushionTarget) * 100);
    const overflowActive = cushionVal >= cushionTarget;
    const investedVal = Math.max(0, Number(pStats.investedOnlyActuel || 0));
    const resteAVivre = rev - dep - ep;
    const selV = a3d.selectedVesselKey;

    const topDeps = Object.entries(b.depensesParCat || {}).map(([cat, val]) => ({ cat, val: Number(val || 0) })).filter(x => x.val > 0).sort((x, y) => y.val - x.val).slice(0, 3);
    const topRevs = Object.entries(b.revenusParCat || {}).map(([cat, val]) => ({ cat, val: Number(val || 0) })).filter(x => x.val > 0).sort((x, y) => y.val - x.val).slice(0, 3);
    const invPoches = Object.values(pStats.poches || {}).filter(p => p.isInvestment && Number(p.actuel || 0) > 0).sort((x, y) => Number(y.actuel) - Number(x.actuel)).slice(0, 3);

    const infoEl = document.getElementById('an3d-vessels-stats');
    if (infoEl) {
      let detailHtml = '';
      if (selV === 'rev') {
        detailHtml = `
          <div class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/40 space-y-1.5 text-xs">
            <div class="flex items-center justify-between"><span class="font-extrabold text-emerald-600 dark:text-emerald-300">💧 Cuve Revenus du mois</span><button type="button" onclick="window.selectAnalysesVessel(null)" class="text-slate-400 font-bold">✕</button></div>
            <div class="text-[11px]">Total encaissé : <strong class="pf-secret">${eurR(rev)}</strong> · Taux d'épargne : <strong>${rev > 0 ? ((ep / rev) * 100).toFixed(1) : '0,0'} %</strong></div>
            ${topRevs.length ? topRevs.map(r => `<div class="flex justify-between text-[11px]"><span>${escHtml(r.cat)}</span><strong class="pf-secret">${eurR(r.val)}</strong></div>`).join('') : '<div class="text-[11px] text-slate-400">Aucun revenu saisi ce mois-ci.</div>'}
          </div>`;
      } else if (selV === 'dep') {
        detailHtml = `
          <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-400/40 space-y-1.5 text-xs">
            <div class="flex items-center justify-between"><span class="font-extrabold text-rose-600 dark:text-rose-300">💧 Cuve Dépenses du mois</span><button type="button" onclick="window.selectAnalysesVessel(null)" class="text-slate-400 font-bold">✕</button></div>
            <div class="text-[11px]">Reste après dépenses & épargne : <strong class="pf-secret ${resteAVivre >= 0 ? 'text-emerald-500' : 'text-rose-500'}">${eurR(resteAVivre)}</strong></div>
            ${topDeps.length ? `<div class="text-[10px] font-bold uppercase text-slate-400 pt-0.5">Top 3 postes</div>` + topDeps.map(d => `<div class="flex justify-between text-[11px]"><span>${escHtml(d.cat)}</span><strong class="pf-secret">${eurR(d.val)}</strong></div>`).join('') : '<div class="text-[11px] text-slate-400">Aucune dépense enregistrée ce mois-ci.</div>'}
          </div>`;
      } else if (selV === 'mat') {
        detailHtml = `
          <div class="p-3 rounded-xl bg-cyan-500/10 border border-cyan-400/40 space-y-1.5 text-xs">
            <div class="flex items-center justify-between"><span class="font-extrabold text-cyan-600 dark:text-cyan-300">🛡️ Cuve Matelas de sécurité</span><button type="button" onclick="window.selectAnalysesVessel(null)" class="text-slate-400 font-bold">✕</button></div>
            <div class="flex justify-between text-[11px]"><span>Couverture actuelle</span><strong>${cushionMonths.toFixed(1).replace('.', ',')} mois de dépenses</strong></div>
            <div class="flex justify-between text-[11px]"><span>Livrets actuels / Cible 6M</span><strong class="pf-secret">${eurR(cushionVal)} / ${eurR(cushionTarget)}</strong></div>
            <div class="text-[11px] text-slate-400">${overflowActive ? '✅ Cible 6 mois atteinte : tout surplus peut partir en investissement !' : `Manque <strong class="pf-secret">${eurR(Math.max(0, cushionTarget - cushionVal))}</strong> pour sécuriser 6 mois complets.`}</div>
          </div>`;
      } else if (selV === 'inv') {
        detailHtml = `
          <div class="p-3 rounded-xl bg-violet-500/10 border border-violet-400/40 space-y-1.5 text-xs">
            <div class="flex items-center justify-between"><span class="font-extrabold text-violet-600 dark:text-violet-300">🚀 Cuve Investissements</span><button type="button" onclick="window.selectAnalysesVessel(null)" class="text-slate-400 font-bold">✕</button></div>
            <div class="flex justify-between text-[11px]"><span>Épargne mensuelle qui alimente la cuve</span><strong class="pf-secret text-violet-500">+${eurR(ep)}/mois</strong></div>
            ${invPoches.length ? `<div class="text-[10px] font-bold uppercase text-slate-400 pt-0.5">Principales poches investies</div>` + invPoches.map(p => `<div class="flex justify-between text-[11px]"><span>${escHtml(p.nom)}</span><strong class="pf-secret">${eurR(p.actuel)}</strong></div>`).join('') : ''}
          </div>`;
      }

      const cardCls = (id, baseCls, ringCls) => `pf-soft-panel p-2 rounded-xl transition cursor-pointer ${baseCls} ${selV === id ? `ring-2 ${ringCls} scale-[1.02]` : 'hover:opacity-90'}`;
      infoEl.innerHTML = `
        ${detailHtml}
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <button type="button" onclick="window.selectAnalysesVessel('rev')" class="${cardCls('rev', 'bg-emerald-50/70 dark:bg-emerald-500/10', 'ring-emerald-400')}"><div class="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold">Revenus</div><div class="text-xs font-display font-extrabold pf-secret">${eurR(rev)}</div></button>
          <button type="button" onclick="window.selectAnalysesVessel('dep')" class="${cardCls('dep', 'bg-rose-50/70 dark:bg-rose-500/10', 'ring-rose-400')}"><div class="text-[10px] text-rose-600 dark:text-rose-300 font-bold">Dépenses</div><div class="text-xs font-display font-extrabold pf-secret">${eurR(dep)}</div></button>
          <button type="button" onclick="window.selectAnalysesVessel('mat')" class="${cardCls('mat', 'bg-cyan-50/70 dark:bg-cyan-500/10', 'ring-cyan-400')}"><div class="text-[10px] text-cyan-700 dark:text-cyan-300 font-bold">Matelas (6M)</div><div class="text-xs font-display font-extrabold">${cushionPct.toFixed(0)} %</div></button>
          <button type="button" onclick="window.selectAnalysesVessel('inv')" class="${cardCls('inv', 'bg-violet-50/70 dark:bg-violet-500/10', 'ring-violet-400')}"><div class="text-[10px] text-violet-700 dark:text-violet-300 font-bold">Investis</div><div class="text-xs font-display font-extrabold pf-secret">${eurR(investedVal)}</div></button>
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">
          ${overflowActive ? '💧 <strong>Matelas de sécurité plein (≥ 6 mois) !</strong> Votre épargne déborde directement vers votre cuve Investissements. Touchez une cuve pour le détail.' : `🛡️ Matelas rempli à <strong>${cushionPct.toFixed(0)} %</strong> (${eurR(cushionVal)} / ${eurR(cushionTarget)}) · Touchez une cuve pour explorer le flux.`}
        </p>
      `;
    }

    if (!a3d.webglReady) return;
    const base = createBaseScene([0, 4.9, 13.6], [0, 2.35, 0]);
    const glassM = glassPhysMat(0xE0F2FE, 0.25);
    const ringM = sMat(0xCBD5E1, { metalness: 0.85, roughness: 0.16, envMapIntensity: 1.1 });
    const gradRingM = sMat(0xF8FAFC, { transparent: true, opacity: 0.35, roughness: 0.15 });

    const marbleTexV = getProcTex('marble_vein');
    const deckBase = new THREE.Mesh(
      new THREE.CylinderGeometry(5.55, 5.85, 0.30, 32),
      sMat(0x0F172A, { map: marbleTexV, normalMap: buildSobelNormalTex(marbleTexV, 1.8), normalScale: new THREE.Vector2(0.55, 0.55), metalness: 0.48, roughness: 0.24, envMapIntensity: 1.15 })
    );
    deckBase.scale.set(1.06, 1, 0.56);
    deckBase.position.set(0, -0.18, 0);
    const deckRim = new THREE.Mesh(new THREE.TorusGeometry(5.52, 0.06, 8, 36), sMat(0x38BDF8, { emissive: 0x0EA5E9, emissiveIntensity: 0.48, transparent: true, opacity: 0.72 }));
    deckRim.rotation.x = Math.PI / 2;
    deckRim.scale.set(1.06, 0.56, 1);
    deckRim.position.y = -0.02;
    const supportPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 3.05, 14), ringM);
    supportPillar.position.set(-0.4, 1.5, -1.05);
    base.root.add(deckBase, deckRim, supportPillar);

    const pickables = [];
    const bubbles = [];

    const makeTank = (key, label, sub, x, y, h, r, fillRatio, liquidCol, accentCss) => {
      const isSel = selV === key;
      const tg = new THREE.Group();
      tg.position.set(x, y, 0);
      tg.userData.pickKey = key;

      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28, 1, true), glassM);
      cyl.position.y = h / 2;
      const fresnelCyl = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.015, r * 1.015, h, 28, 1, true),
        createFresnelMat(isSel ? liquidCol : 0xBAE6FD, 2.1, isSel ? 0.85 : 0.48, true)
      );
      fresnelCyl.position.y = h / 2;
      tg.add(fresnelCyl);
      if (window.PatriFlowVisualsV8 && window.PatriFlowVisualsV8.attachContactShadow && y <= 0.05) {
        window.PatriFlowVisualsV8.attachContactShadow(tg, r * 2.55, r * 2.55, 0.02, 0.46);
      }
      const topRim = new THREE.Mesh(
        new THREE.TorusGeometry(r, isSel ? 0.08 : 0.055, 8, 24),
        isSel ? sMat(liquidCol, { emissive: liquidCol, emissiveIntensity: 0.9 }) : ringM
      );
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = h;
      const botRim = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.07, r * 1.12, 0.16, 22), ringM);
      botRim.position.y = 0.06;
      tg.add(cyl, topRim, botRim);

      [0.25, 0.5, 0.75].forEach(frac => {
        const gr = new THREE.Mesh(new THREE.TorusGeometry(r * 1.01, 0.015, 4, 22), gradRingM);
        gr.rotation.x = Math.PI / 2;
        gr.position.y = 0.12 + frac * (h - 0.24);
        tg.add(gr);
      });

      const fh = Math.max(0.16, Math.min(0.94, fillRatio) * (h - 0.22));
      const liq = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.87, r * 0.87, fh, 20),
        sMat(liquidCol, { emissive: liquidCol, emissiveIntensity: isSel ? 0.45 : 0.24, roughness: 0.14, metalness: 0.1, transparent: true, opacity: 0.88 })
      );
      liq.position.y = 0.13 + fh / 2;
      const surf = new THREE.Mesh(new THREE.CircleGeometry(r * 0.86, 20), sMat(0xFFFFFF, { emissive: liquidCol, emissiveIntensity: 0.65, transparent: true, opacity: 0.58 }));
      surf.rotation.x = -Math.PI / 2;
      surf.position.y = 0.14 + fh;
      tg.add(liq, surf);

      const bMat = sMat(0xFFFFFF, { emissive: liquidCol, emissiveIntensity: 0.7, transparent: true, opacity: 0.78 });
      for (let i = 0; i < 4; i++) {
        const bub = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), bMat);
        const ba = (i / 4) * Math.PI * 2;
        const br = r * 0.45;
        bub.position.set(Math.cos(ba) * br, 0.2 + (i / 4) * fh, Math.sin(ba) * br);
        tg.add(bub);
        bubbles.push({ mesh: bub, minY: 0.18, maxY: Math.max(0.28, 0.12 + fh), speed: 0.35 + (i % 3) * 0.14 });
      }

      const sp = makeLabelSprite(label, sub, accentCss, 2.85);
      sp.position.set(0, h + 0.72, 0.18);
      tg.add(sp);

      tg.traverse(ch => { if (ch.isMesh) ch.userData.pickKey = key; });
      base.root.add(tg);
      pickables.push(tg);
      return { liq, surf, baseTop: 0.14 + fh };
    };

    const depRatio = rev > 0 ? Math.min(1, dep / rev) : 0.35;
    const invRatio = Math.min(0.95, Math.max(0.18, investedVal / Math.max(10000, investedVal + cushionVal)));

    const tRev = makeTank('rev', 'Revenus', rev > 0 ? `${Math.round(rev)} €` : '0 €', -0.4, 3.0, 2.1, 1.04, rev > 0 ? 0.88 : 0.22, 0x10B981, '#10B981');
    const tDep = makeTank('dep', 'Dépenses', `${Math.round(dep)} €`, -3.5, 0.0, 2.45, 0.92, depRatio, 0xF43F5E, '#FB7185');
    const tMat = makeTank('mat', 'Matelas 6M', `${cushionPct.toFixed(0)} %`, 0.15, 0.0, 2.45, 0.96, cushionPct / 100, 0x06B6D4, '#22D3EE');
    const tInv = makeTank('inv', 'Investis', investedVal >= 1000 ? `${(investedVal / 1000).toFixed(1)}k €` : `${Math.round(investedVal)} €`, 3.55, 0.0, 2.75, 1.02, invRatio, 0x8B5CF6, '#A78BFA');

    const addPipe = (pts, col) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2] || 0)));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.095, 10, false), glassPhysMat(0xE2E8F0, 0.40));
      base.root.add(tube);
      [pts[0], pts[pts.length - 1]].forEach(ep => {
        const flange = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), ringM);
        flange.position.set(ep[0], ep[1], ep[2] || 0);
        base.root.add(flange);
      });
      const drops = [];
      for (let i = 0; i < 4; i++) {
        const dr = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), sMat(col, { emissive: col, emissiveIntensity: 0.95 }));
        base.root.add(dr);
        drops.push({ mesh: dr, curve, offset: i / 4 });
      }
      return drops;
    };

    const allDrops = [
      ...addPipe([[-1.35, 3.55, 0], [-2.85, 3.55, 0], [-3.5, 3.05, 0], [-3.5, 2.35, 0]], 0xFB7185),
      ...addPipe([[0.15, 3.05, 0], [0.15, 2.65, 0], [0.15, 2.35, 0]], 0x22D3EE),
      ...addPipe([[1.08, 2.05, 0], [2.4, 2.25, 0], [3.55, 2.75, 0]], overflowActive ? 0xA855F7 : 0x6366F1)
    ];

    const prevYaw = a3d.views.vessels ? a3d.views.vessels.yaw : -0.14;
    a3d.views.vessels = {
      canvasId: 'an3d-vessels-canvas',
      ...base,
      defaultYaw: -0.14,
      yaw: prevYaw,
      dragging: false,
      lastX: 0,
      pickables,
      onPick(k) { window.selectAnalysesVessel(k); },
      update(dt, t) {
        if (!this.dragging && !a3d.pausedViews.vessels) this.yaw = -0.14 + Math.sin(t * 0.38) * 0.22;
        this.root.rotation.y = this.yaw;
        [tRev, tDep, tMat, tInv].forEach((tk, idx) => {
          const wave = Math.sin(t * 2.2 + idx) * 0.022;
          tk.liq.scale.y = 1 + wave;
          tk.surf.position.y = tk.baseTop + wave * 0.4;
        });
        bubbles.forEach(bb => {
          bb.mesh.position.y += bb.speed * dt;
          if (bb.mesh.position.y > bb.maxY) bb.mesh.position.y = bb.minY;
        });
        if (!a3d.pausedViews.vessels) {
          allDrops.forEach(d => {
            const u = (t * 0.42 + d.offset) % 1;
            d.mesh.position.copy(d.curve.getPointAt(u));
          });
        }
      }
    };
    syncPauseBtn('vessels');
    registerCanvasInteraction('vessels', 'an3d-vessels-canvas');
  }

  // ==========================================================================
  // 4. SCÈNE 4 : L'ASCENSION DU SOMMET 3D (MONTAGNE STRATIFIÉE & BRUME)
  // ==========================================================================

  function buildSummitView() {
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : '2026-12';
    const pAll = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: typeof getActiveIncludeChecking === 'function' ? getActiveIncludeChecking() : true }) : { totalActuel: 0 };
    const immo = typeof getImmoTotals === 'function' ? getImmoTotals(mStr, 'part') : { valeur: 0, dette: 0 };
    const b = typeof getBudgetStats === 'function' ? getBudgetStats(mStr) : { revenusPassifs: 0, depenses: 1500, totalDepensesAttendues: 1500, epargne: 0, epargneAttendue: 0 };

    const patNet = Math.max(0, (pAll.totalActuel || 0) + (immo.valeur || 0) - (immo.dette || 0));
    const baseExp = Number(b.totalDepensesAttendues || b.depenses || 1500) || 1500;
    const passivePct = Math.min(100, (Number(b.revenusPassifs || 0) / baseExp) * 100);
    const monthlySave = Math.max(Number(b.epargneAttendue || 0), Number(b.epargne || 0));

    const isPassive = a3d.summitMode === 'passive';
    const caps = isPassive
      ? [{ v: 10, l: '10 %' }, { v: 25, l: '25 %' }, { v: 50, l: '50 %' }, { v: 75, l: '75 %' }, { v: 100, l: '100 % FIRE' }]
      : ((typeof window.pfIsJuniorActive === 'function' && window.pfIsJuniorActive())
        ? [{ v: 100, l: '100 €' }, { v: 500, l: '500 €' }, { v: 1000, l: '1 000 €' }, { v: 2500, l: '2 500 €' }, { v: 5000, l: '5 000 €' }, { v: 10000, l: '10 k€' }]
        : [{ v: 10000, l: '10 k€' }, { v: 50000, l: '50 k€' }, { v: 100000, l: '100 k€' }, { v: 250000, l: '250 k€' }, { v: 500000, l: '500 k€' }, { v: 1000000, l: '1 M€' }]);
    const currentVal = isPassive ? passivePct : patNet;

    let normAlt = 0, nextCap = caps[0], passedCount = 0;
    for (let i = 0; i < caps.length; i++) {
      if (currentVal >= caps[i].v) {
        passedCount = i + 1;
        normAlt = (i + 1) / caps.length;
        nextCap = caps[i + 1] || null;
      } else {
        const prevV = i === 0 ? 0 : caps[i - 1].v;
        const seg = (currentVal - prevV) / Math.max(1, caps[i].v - prevV);
        normAlt = (i + Math.max(0, Math.min(1, seg))) / caps.length;
        nextCap = caps[i];
        break;
      }
    }

    function estimateEtaText(targetVal) {
      if (currentVal >= targetVal) return '✅ Camp de base déjà conquis !';
      if (isPassive) {
        const missingEurMo = Math.max(0, (targetVal / 100) * baseExp - Number(b.revenusPassifs || 0));
        return `Manque <strong>+${eurR(missingEurMo)}/mois</strong> de revenus passifs pour atteindre ${targetVal} %.`;
      }
      const missing = Math.max(0, targetVal - patNet);
      if (monthlySave <= 0) {
        return `Il manque <strong class="pf-secret">${eurR(missing)}</strong> · Renseignez votre épargne mensuelle dans Budget pour estimer la date.`;
      }
      const r = 0.05 / 12;
      let sim = patNet, months = 0;
      while (sim < targetVal && months < 600) {
        sim = (sim + monthlySave) * (1 + r);
        months++;
      }
      const d = new Date();
      d.setMonth(d.getMonth() + months);
      const dateStr = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
      const durStr = months >= 12 ? `${Math.floor(months / 12)} an${Math.floor(months / 12) > 1 ? 's' : ''}${months % 12 ? ` ${months % 12} mois` : ''}` : `${months} mois`;
      return `Manque <strong class="pf-secret">${eurR(missing)}</strong> · Estimation au rythme actuel (<span class="pf-secret">${eurR(monthlySave)}/m</span> à 5 %) : <strong>${dateStr}</strong> (~${durStr}).`;
    }

    const selIdx = (a3d.selectedSummitIdx !== null && caps[a3d.selectedSummitIdx]) ? a3d.selectedSummitIdx : null;
    const infoEl = document.getElementById('an3d-summit-stats');
    if (infoEl) {
      const capDetail = selIdx !== null ? `
        <div class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/40 space-y-1 text-xs">
          <div class="flex items-center justify-between">
            <span class="font-extrabold text-emerald-600 dark:text-emerald-300">⛰️ Camp ${selIdx + 1} · ${caps[selIdx].l}</span>
            <button type="button" onclick="window.selectAnalysesSummitCap(null)" class="text-slate-400 font-bold">✕</button>
          </div>
          <p class="text-[11px] text-slate-600 dark:text-slate-300">${estimateEtaText(caps[selIdx].v)}</p>
        </div>` : '';

      infoEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs font-extrabold">Altitude : <span class="${isPassive ? 'text-emerald-500' : 'text-blue-600 dark:text-blue-400 pf-secret'}">${isPassive ? `${passivePct.toFixed(1).replace('.', ',')} %` : eurR(patNet)}</span></div>
          <div class="inline-flex gap-1">
            <button type="button" onclick="window.setAnalysesSummitMode('patrimoine')" class="px-2 py-0.5 rounded-lg text-[10px] font-bold ${!isPassive ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">Paliers €</button>
            <button type="button" onclick="window.setAnalysesSummitMode('passive')" class="px-2 py-0.5 rounded-lg text-[10px] font-bold ${isPassive ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">% Passifs</button>
          </div>
        </div>
        ${capDetail}
        <div class="flex flex-wrap gap-1.5">
          ${caps.map((c, idx) => {
            const ok = currentVal >= c.v;
            const active = selIdx === idx;
            return `<button type="button" onclick="window.selectAnalysesSummitCap(${idx})"
              class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer ${active ? 'ring-2 ring-amber-400 scale-[1.04] ' : ''}${ok ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-400/50' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200/60 dark:border-slate-700/60'}">
              <span class="w-2 h-2 rounded-full ${ok ? 'bg-emerald-400' : 'bg-slate-400'}"></span>
              <span>${c.l}</span>
            </button>`;
          }).join('')}
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">
          ${nextCap ? `Prochain camp : <strong>${nextCap.l}</strong> (${passedCount}/${caps.length} fanions émeraude plantés) · Touchez un palier pour l’estimation.` : '🏔️ <strong>Sommet conquis !</strong> Tous les camps de base sont franchis !'}
        </p>
      `;
    }

    if (!a3d.webglReady) return;
    const base = createBaseScene([0, 5.2, 11.6], [0, 2.5, 0]);
    const rockTex = getProcTex('rock_strata');
    const rockNorm = buildSobelNormalTex(rockTex, 2.8);
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(4.75, 5.15, 0.34, 28), sMat(0x1E293B, { roughness: 0.82, metalness: 0.18 }));
    baseDisc.position.y = -0.18;
    const goldBaseRim = new THREE.Mesh(new THREE.TorusGeometry(4.74, 0.045, 6, 36), sMat(0xF59E0B, { metalness: 0.8, roughness: 0.22 }));
    goldBaseRim.rotation.x = Math.PI / 2;
    goldBaseRim.position.y = -0.01;
    base.root.add(baseDisc, goldBaseRim);

    const sampleMountainH = (x, z) => {
      const r = Math.hypot(x, z);
      const tR = Math.max(0, 1 - r / 4.65);
      if (tR <= 0) return 0;
      const ang = Math.atan2(z, x);
      const mainCone = Math.pow(tR, 1.12) * 5.45;
      const ridges = (Math.sin(ang * 4 + r * 0.9) * 0.28 + Math.cos(ang * 7 - r * 1.35) * 0.15) * tR * (1 - tR * 0.55);
      const subW = Math.exp(-((x + 2.15) * (x + 2.15) + (z + 1.05) * (z + 1.05)) / 1.8) * 1.95;
      const subE = Math.exp(-((x - 2.1) * (x - 2.1) + (z + 1.35) * (z + 1.35)) / 1.55) * 1.55;
      const crag = (Math.sin(x * 2.7 + z * 1.9) * Math.cos(z * 2.4 - x * 1.4)) * 0.16 * tR;
      return Math.max(0, mainCone + ridges + subW + subE + crag);
    };

    const segs = getA3DQuality() === 'eco' ? 32 : 48;
    const mtnGeo = new THREE.PlaneGeometry(9.3, 9.3, segs, segs);
    mtnGeo.rotateX(-Math.PI / 2);
    const posA = mtnGeo.attributes.position;
    for (let i = 0; i < posA.count; i++) {
      const vx = posA.getX(i), vz = posA.getZ(i);
      const r = Math.hypot(vx, vz);
      if (r > 4.65) {
        const s = 4.65 / r;
        posA.setX(i, vx * s); posA.setZ(i, vz * s); posA.setY(i, 0);
      } else {
        posA.setY(i, sampleMountainH(vx, vz));
      }
    }
    mtnGeo.computeVertexNormals();
    const normA = mtnGeo.attributes.normal;
    const colorsA = new Float32Array(posA.count * 3);
    const colGrass = new THREE.Color(0x16A34A), colScree = new THREE.Color(0x64748B);
    const colCliff = new THREE.Color(0x334155), colSnow = new THREE.Color(0xF8FAFC);
    const tmpC = new THREE.Color();
    for (let i = 0; i < posA.count; i++) {
      const y = posA.getY(i), ny = normA.getY(i);
      if (y < 0.72) tmpC.copy(colGrass).lerp(colScree, Math.max(0, (y - 0.25) / 0.55));
      else if (y > 3.15 && ny > 0.52) tmpC.copy(colScree).lerp(colSnow, Math.min(1, (y - 3.15) / 0.95) * Math.min(1, (ny - 0.45) / 0.28));
      else tmpC.copy(colCliff).lerp(colScree, Math.max(0, Math.min(1, (ny - 0.35) / 0.45)));
      colorsA[i * 3] = tmpC.r; colorsA[i * 3 + 1] = tmpC.g; colorsA[i * 3 + 2] = tmpC.b;
    }
    mtnGeo.setAttribute('color', new THREE.BufferAttribute(colorsA, 3));
    const mtn = new THREE.Mesh(mtnGeo, sMat(0xFFFFFF, { map: rockTex, normalMap: rockNorm, normalScale: new THREE.Vector2(0.85, 0.85), vertexColors: true, roughness: 0.78, metalness: 0.06, flatShading: false }));
    mtn.receiveShadow = true; mtn.castShadow = true;
    base.root.add(mtn);

    const pineLeafM = sMat(0x15803D, { roughness: 0.75 });
    const pineTrunkM = sMat(0x78350F, { roughness: 0.88 });
    [[-3.6, 1.5], [-3.2, 2.3], [3.5, 1.6], [3.1, -2.5], [-1.8, 3.6], [1.4, 3.7], [-3.8, -1.1]].forEach(([tx, tz], k) => {
      const ty = sampleMountainH(tx, tz);
      const tg = new THREE.Group(); tg.position.set(tx, ty, tz);
      const s = 0.75 + (k % 3) * 0.16;
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.06 * s, 0.22 * s, 6), pineTrunkM); tr.position.y = 0.11 * s;
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.24 * s, 0.52 * s, 7), pineLeafM); c1.position.y = 0.42 * s;
      tg.add(tr, c1); base.root.add(tg);
    });

    const mistRing = new THREE.Mesh(new THREE.TorusGeometry(2.95, 0.22, 8, 36), sMat(0xE0F2FE, { transparent: true, opacity: 0.24, roughness: 0.9 }));
    mistRing.rotation.x = Math.PI / 2; mistRing.position.y = 2.55;
    base.root.add(mistRing);

    const pathPts = [];
    for (let i = 0; i <= 40; i++) {
      const f = i / 40, ang = f * Math.PI * 3.1, rad = (1 - f * 0.90) * 3.95;
      const px = Math.cos(ang) * rad, pz = Math.sin(ang) * rad;
      pathPts.push(new THREE.Vector3(px, Math.max(0.14 + f * 5.2, sampleMountainH(px, pz) + 0.14), pz));
    }
    const trailCurve = new THREE.CatmullRomCurve3(pathPts);
    const trail = new THREE.Mesh(new THREE.TubeGeometry(trailCurve, 42, 0.08, 6, false), sMat(0xFACC15, { emissive: 0xD97706, emissiveIntensity: 0.38 }));
    base.root.add(trail);

    const pickables = [];
    caps.forEach((c, idx) => {
      const f = (idx + 1) / caps.length;
      const pt = trailCurve.getPointAt(Math.min(0.98, f));
      const ok = currentVal >= c.v;
      const isSel = selIdx === idx;
      const fGrp = new THREE.Group();
      fGrp.position.set(pt.x, pt.y, pt.z);
      fGrp.userData.pickKey = idx;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.78, 6), sMat(0xE2E8F0, { metalness: 0.6 }));
      pole.position.y = 0.39;
      const flagCol = isSel ? 0xFACC15 : (ok ? 0x10B981 : 0x94A3B8);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.26, 0.06), sMat(flagCol, { emissive: flagCol, emissiveIntensity: (ok || isSel) ? 0.65 : 0.05 }));
      flag.position.set(0.24, 0.62, 0);
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      hit.position.y = 0.45;
      fGrp.add(pole, flag, hit);

      if (isSel) {
        const sp = makeLabelSprite(c.l, ok ? 'Atteint ✓' : 'Objectif', ok ? '#10B981' : '#FACC15', 2.0);
        sp.position.set(0, 1.35, 0);
        fGrp.add(sp);
      }

      fGrp.traverse(ch => { if (ch.isMesh) ch.userData.pickKey = idx; });
      base.root.add(fGrp);
      pickables.push(fGrp);
    });

    const myPt = trailCurve.getPointAt(Math.max(0.03, Math.min(0.99, normAlt)));
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), sMat(0x38BDF8, { emissive: 0x0EA5E9, emissiveIntensity: 1.0 }));
    beacon.position.set(myPt.x, myPt.y + 0.55, myPt.z);
    const pulseRing = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.045, 6, 18), sMat(0x38BDF8, { emissive: 0x38BDF8, emissiveIntensity: 0.9, transparent: true, opacity: 0.78 }));
    pulseRing.rotation.x = Math.PI / 2;
    pulseRing.position.set(myPt.x, myPt.y + 0.08, myPt.z);
    const hereLbl = makeLabelSprite('Vous êtes ici', isPassive ? `${passivePct.toFixed(0)} %` : eurR(patNet), '#38BDF8', 2.3);
    hereLbl.position.set(myPt.x, myPt.y + 1.38, myPt.z);
    base.root.add(beacon, pulseRing, hereLbl);

    const prevYaw = a3d.views.summit ? a3d.views.summit.yaw : 0.4;
    a3d.views.summit = {
      canvasId: 'an3d-summit-canvas',
      ...base,
      defaultYaw: 0.4,
      yaw: prevYaw,
      dragging: false,
      lastX: 0,
      pickables,
      onPick(idx) { window.selectAnalysesSummitCap(idx); },
      update(dt, t) {
        if (!this.dragging && !a3d.pausedViews.summit) this.yaw += dt * 0.22;
        this.root.rotation.y = this.yaw;
        mistRing.rotation.z += dt * 0.25;
        beacon.rotation.y += dt * 2.5;
        beacon.position.y = myPt.y + 0.55 + Math.sin(t * 3.0) * 0.14;
        pulseRing.scale.setScalar(0.95 + Math.sin(t * 3.2) * 0.18);
      }
    };
    syncPauseBtn('summit');
    registerCanvasInteraction('summit', 'an3d-summit-canvas');
  }

  // ==========================================================================
  // 5. SCÈNE 5 : LA BALANCE 3D (MARBRE VEINÉ, LAITON & PILES DE LINGOTS 3D)
  // ==========================================================================

  function buildBalanceView() {
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : '2026-12';
    const pAll = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: typeof getActiveIncludeChecking === 'function' ? getActiveIncludeChecking() : true }) : { totalActuel: 0, liquiditesActuel: 0, investedOnlyActuel: 0, poches: {} };
    const immo = typeof getImmoTotals === 'function' ? getImmoTotals(mStr, 'part') : { valeur: 0, dette: 0 };

    const isDebt = a3d.balanceMode === 'debt';
    let leftLbl, rightLbl, leftShort, rightShort, leftVal, rightVal, leftCol, rightCol, leftCss, rightCss, statusMsg;
    let leftItems = [], rightItems = [];

    if (isDebt) {
      leftLbl = 'Actifs Bruts'; rightLbl = 'Dettes (Ma part)'; leftShort = 'Actifs'; rightShort = 'Dettes';
      leftVal = (pAll.totalActuel || 0) + (immo.valeur || 0);
      rightVal = immo.dette || 0;
      leftCol = 0x10B981; rightCol = 0xF43F5E; leftCss = '#10B981'; rightCss = '#FB7185';
      leftItems = [{ name: 'Patrimoine financier', val: Number(pAll.totalActuel || 0) }, ...(immo.valeur > 0 ? [{ name: 'Immobilier (ma part)', val: Number(immo.valeur || 0) }] : [])];
      const immoList = (typeof state !== 'undefined' && state && Array.isArray(state.immobilier)) ? state.immobilier : [];
      rightItems = immoList.map(bi => {
        const crd = typeof computeRemainingCapital === 'function' ? computeRemainingCapital(bi, mStr) : Number(bi.capitalInitial || 0);
        const part = (Number(bi.quotePartPct || 100)) / 100;
        return { name: `Crédit · ${bi.nom || 'Bien immo'}`, val: crd * part };
      }).filter(x => x.val > 0);
      if (!rightItems.length && rightVal > 0) rightItems.push({ name: 'Crédits immobiliers', val: rightVal });

      const ratio = leftVal > 0 ? (rightVal / leftVal) * 100 : 0;
      statusMsg = ratio <= 35
        ? `✅ <strong>Endettement très sain (${ratio.toFixed(1).replace('.', ',')} %)</strong> — Vos actifs dominent largement.`
        : `⚖️ Taux d'endettement patrimonial : <strong>${ratio.toFixed(1).replace('.', ',')} %</strong> (Net : <strong class="pf-secret">${eurR(leftVal - rightVal)}</strong>).`;
    } else {
      leftLbl = 'Sécurité (Livrets/Fonds €/Oblig.)'; rightLbl = 'Dynamique (Bourse/UC/Crypto/Immo)'; leftShort = 'Sécurité'; rightShort = 'Dynamique';
      leftVal = 0;
      rightVal = Math.max(0, (immo.valeur || 0) - (immo.dette || 0));
      leftCol = 0x0EA5E9; rightCol = 0x8B5CF6; leftCss = '#38BDF8'; rightCss = '#A78BFA';
      Object.values(pAll.poches || {}).forEach(p => {
        const v = Number(p.actuel || 0);
        if (v <= 0) return;
        const isAv = p.key === 'assurance_vie' || /assurance[\s_-]*vie/i.test(p.nom || '');
        if (isAv && Array.isArray(p.actifs) && p.actifs.length > 0) {
          let feSum = 0, ucSum = 0;
          p.actifs.forEach(a => {
            if (a.excludeFromPatrimoine) return;
            const av = Number(a.actuel || 0);
            if (av <= 0) return;
            if (a.supportType === 'fonds_euros' || a.nature === 'precaution') feSum += av;
            else ucSum += av;
          });
          if (feSum > 0) { leftVal += feSum; leftItems.push({ name: `${p.nom} (Fonds Euros)`, val: feSum }); }
          if (ucSum > 0) { rightVal += ucSum; rightItems.push({ name: `${p.nom} (Unités de Compte)`, val: ucSum }); }
        } else if (!p.isInvestment || p.key === 'obligations') {
          leftVal += v;
          leftItems.push({ name: p.nom, val: v });
        } else {
          rightVal += v;
          rightItems.push({ name: p.nom, val: v });
        }
      });
      if (immo.valeur - immo.dette > 0) rightItems.push({ name: 'Immobilier Net', val: immo.valeur - immo.dette });

      const dynPct = (leftVal + rightVal) > 0 ? (rightVal / (leftVal + rightVal)) * 100 : 0;
      statusMsg = dynPct >= 40 && dynPct <= 85
        ? `✨ <strong>Équilibre optimal</strong> : ${dynPct.toFixed(0)} % Dynamique / ${(100 - dynPct).toFixed(0)} % Sécurité.`
        : `⚖️ Répartition : <strong>${(100 - dynPct).toFixed(0)} % Sécurité</strong> vs <strong>${dynPct.toFixed(0)} % Dynamique</strong>.`;
    }

    const total = Math.max(1, leftVal + rightVal);
    const targetTilt = ((leftVal - rightVal) / total) * 0.36;
    const selSide = a3d.selectedBalanceSide;

    const infoEl = document.getElementById('an3d-balance-stats');
    if (infoEl) {
      let detailHtml = '';
      if (selSide === 'left' || selSide === 'right') {
        const list = selSide === 'left' ? leftItems : rightItems;
        const lbl = selSide === 'left' ? leftLbl : rightLbl;
        const cssC = selSide === 'left' ? leftCss : rightCss;
        detailHtml = `
          <div class="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/80 border space-y-1.5 text-xs" style="border-color:${cssC}80">
            <div class="flex items-center justify-between"><span class="font-extrabold" style="color:${cssC}">⚖️ Détail : ${lbl}</span><button type="button" onclick="window.selectAnalysesBalanceSide(null)" class="text-slate-400 font-bold">✕</button></div>
            ${list.length ? list.map(it => `<div class="flex justify-between text-[11px]"><span>${escHtml(it.name)}</span><strong class="pf-secret">${eurR(it.val)}</strong></div>`).join('') : '<div class="text-[11px] text-slate-400">Aucun élément dans ce plateau.</div>'}
          </div>`;
      }

      infoEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-extrabold">${isDebt ? 'Actifs vs Dettes' : 'Sécurité vs Dynamisme'}</span>
          <div class="inline-flex gap-1">
            <button type="button" onclick="window.setAnalysesBalanceMode('debt')" class="px-2 py-0.5 rounded-lg text-[10px] font-bold ${isDebt ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">Actifs / Dettes</button>
            <button type="button" onclick="window.setAnalysesBalanceMode('risk')" class="px-2 py-0.5 rounded-lg text-[10px] font-bold ${!isDebt ? 'bg-violet-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">Sécurité / Risque</button>
          </div>
        </div>
        ${detailHtml}
        <div class="grid grid-cols-2 gap-2 text-center">
          <button type="button" onclick="window.selectAnalysesBalanceSide('left')" class="pf-soft-panel p-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 transition cursor-pointer ${selSide === 'left' ? 'ring-2 ring-emerald-400' : 'hover:opacity-90'}"><div class="text-[10px] font-bold text-slate-500 dark:text-slate-400">${leftLbl}</div><div class="text-xs font-display font-extrabold pf-secret">${eurR(leftVal)}</div></button>
          <button type="button" onclick="window.selectAnalysesBalanceSide('right')" class="pf-soft-panel p-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 transition cursor-pointer ${selSide === 'right' ? 'ring-2 ring-rose-400' : 'hover:opacity-90'}"><div class="text-[10px] font-bold text-slate-500 dark:text-slate-400">${rightLbl}</div><div class="text-xs font-display font-extrabold pf-secret">${eurR(rightVal)}</div></button>
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">${statusMsg}</p>
      `;
    }

    if (!a3d.webglReady) return;
    const base = createBaseScene([0, 4.3, 11.4], [0, 2.55, 0]);
    const goldM = sMat(0xF59E0B, { metalness: 0.86, roughness: 0.18, envMapIntensity: 1.15 });
    const marbleTexB = getProcTex('marble_vein');
    const marbleM = sMat(0x0F172A, { map: marbleTexB, normalMap: buildSobelNormalTex(marbleTexB, 2.0), normalScale: new THREE.Vector2(0.6, 0.6), metalness: 0.42, roughness: 0.24, envMapIntensity: 1.15 });

    const socle = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.85, 0.45, 22), marbleM);
    socle.position.y = 0.22;
    const socleRing = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.04, 6, 24), goldM);
    socleRing.rotation.x = Math.PI / 2;
    socleRing.position.y = 0.45;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, 4.2, 14), goldM);
    pillar.position.y = 2.4;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), goldM);
    finial.position.y = 4.55;
    base.root.add(socle, socleRing, pillar, finial);

    const beamGrp = new THREE.Group();
    beamGrp.position.y = 4.35;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6.2, 12), goldM);
    bar.rotation.z = Math.PI / 2;
    beamGrp.add(bar);

    const pickables = [];
    const makePan = (sideKey, shortLabel, xOff, ratio, weightCol, cssCol) => {
      const isSel = selSide === sideKey;
      const panGrp = new THREE.Group();
      panGrp.position.set(xOff, 0, 0);
      panGrp.userData.pickKey = sideKey;

      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.85, 6), goldM);
        ch.position.set(Math.cos(a) * 0.42, -0.92, Math.sin(a) * 0.42);
        panGrp.add(ch);
      }
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 0.92, 0.14, 20), goldM);
      plate.position.y = -1.85;
      panGrp.add(plate);

      const layers = Math.max(1, Math.min(7, Math.round(ratio * 8)));
      const ingotGeo = getBeveledIngotGeo();
      const ingotMat = sMat(weightCol, { emissive: weightCol, emissiveIntensity: isSel ? 0.52 : 0.18, roughness: 0.18, metalness: 0.78, envMapIntensity: 1.25 });
      const coinMat = sMat(0xFACC15, { metalness: 0.88, roughness: 0.16, envMapIntensity: 1.3 });
      const layerH = 0.22;
      for (let lv = 0; lv < layers; lv++) {
        const yPos = -1.76 + lv * layerH + layerH / 2;
        const twist = (lv % 2) * (Math.PI / 2);
        [-0.27, 0.27].forEach(off => {
          const barM = new THREE.Mesh(ingotGeo, ingotMat);
          barM.position.set(Math.cos(twist) * off, yPos, Math.sin(twist) * off);
          barM.rotation.y = twist;
          panGrp.add(barM);
        });
      }
      const coinCount = Math.max(2, Math.min(6, layers + 1));
      [-0.64, 0.64].forEach((cx, ci) => {
        const cnt = Math.max(2, coinCount - ci);
        for (let k = 0; k < cnt; k++) {
          const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.055, 16), coinMat);
          coin.position.set(cx, -1.75 + k * 0.06, 0.34);
          panGrp.add(coin);
        }
      });
      const topY = -1.76 + layers * layerH;

      const sp = makeLabelSprite(shortLabel, `${Math.round(ratio * 100)} %`, cssCol, 2.85);
      sp.position.set(0, topY + 0.74, 0.18);
      panGrp.add(sp);

      panGrp.traverse(ch => { if (ch.isMesh) ch.userData.pickKey = sideKey; });
      beamGrp.add(panGrp);
      pickables.push(panGrp);
      return panGrp;
    };

    const leftPan = makePan('left', leftShort, -2.85, leftVal / total, leftCol, leftCss);
    const rightPan = makePan('right', rightShort, 2.85, rightVal / total, rightCol, rightCss);
    base.root.add(beamGrp);

    const prevYaw = a3d.views.balance ? a3d.views.balance.yaw : 0.15;
    a3d.views.balance = {
      canvasId: 'an3d-balance-canvas',
      ...base,
      defaultYaw: 0.15,
      yaw: prevYaw,
      curTilt: 0,
      dragging: false,
      lastX: 0,
      pickables,
      onPick(side) { window.selectAnalysesBalanceSide(side); },
      update(dt, t) {
        if (!this.dragging && !a3d.pausedViews.balance) this.yaw = 0.15 + Math.sin(t * 0.35) * 0.22;
        this.root.rotation.y = this.yaw;
        const desired = targetTilt + Math.sin(t * 1.4) * 0.022;
        this.curTilt += (desired - this.curTilt) * Math.min(1, dt * 4.0);
        beamGrp.rotation.z = this.curTilt;
        leftPan.rotation.z = -this.curTilt;
        rightPan.rotation.z = -this.curTilt;
      }
    };
    syncPauseBtn('balance');
    registerCanvasInteraction('balance', 'an3d-balance-canvas');
  }

  // ==========================================================================
  // 6. SCÈNE 6 : LA BOULE DE NEIGE 3D CRISTALLINE (REPLIÉE PAR DÉFAUT)
  // ==========================================================================

  function computeSnowballMetrics() {
    const pStats = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: typeof getActiveIncludeChecking === 'function' ? getActiveIncludeChecking() : false }) : { totalActuel: 0 };
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : '2026-12';
    const b = typeof getBudgetStats === 'function' ? getBudgetStats(mStr) : { epargne: 0 };
    if (a3d.snowball.monthly === null) {
      a3d.snowball.monthly = Math.max(100, Math.round((Number(b.epargne || 500)) / 50) * 50);
    }
    const startCap = Math.max(0, Number(pStats.totalActuel || 0));
    const monthly = Number(a3d.snowball.monthly || 0);
    const rate = Number(a3d.snowball.rate || 7.5) / 100;
    const years = Math.max(1, Math.min(40, Number(a3d.snowball.years || 20)));

    let bal = startCap, contrib = startCap, tippingYear = null;
    for (let y = 1; y <= years; y++) {
      for (let m = 0; m < 12; m++) {
        bal = (bal + monthly) * (1 + rate / 12);
        contrib += monthly;
      }
      if (tippingYear === null && (bal - contrib) >= contrib) tippingYear = y;
    }
    const interest = Math.max(0, bal - contrib);
    const intPct = bal > 0 ? (interest / bal) * 100 : 0;
    return { monthly, rate, years, bal, contrib, interest, intPct, tippingYear };
  }

  function updateSnowballSummaryBadge() {
    const badge = document.getElementById('an3d-snowball-summary-badge');
    if (!badge) return;
    const m = computeSnowballMetrics();
    badge.innerHTML = `${m.years} ans · <span class="pf-secret">${eurR(m.bal)}</span>`;
  }

  function buildSnowballView() {
    updateSnowballSummaryBadge();
    if (!a3d.snowballExpanded) {
      delete a3d.views.snowball;
      return;
    }

    const { monthly, rate, years, bal, contrib, interest, intPct, tippingYear } = computeSnowballMetrics();
    const infoEl = document.getElementById('an3d-snowball-stats');
    if (infoEl) {
      infoEl.innerHTML = `
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="pf-soft-panel p-2 rounded-xl bg-blue-50/70 dark:bg-blue-500/10"><div class="text-[10px] font-bold text-blue-600 dark:text-blue-300">Versé (Cœur)</div><div class="text-xs font-display font-extrabold pf-secret">${eurR(contrib)}</div></div>
          <div class="pf-soft-panel p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10"><div class="text-[10px] font-bold text-emerald-600 dark:text-emerald-300">Intérêts (${intPct.toFixed(0)} %)</div><div class="text-xs font-display font-extrabold text-emerald-600 dark:text-emerald-400 pf-secret">+${eurR(interest)}</div></div>
          <div class="pf-soft-panel p-2 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10"><div class="text-[10px] font-bold text-indigo-600 dark:text-indigo-300">Total (${years} ans)</div><div class="text-xs font-display font-extrabold pf-secret">${eurR(bal)}</div></div>
        </div>
        <div class="grid grid-cols-3 gap-2 text-[10px] font-bold">
          <label class="block">Épargne : <span class="text-blue-600 dark:text-blue-400">${monthly} €/m</span><input type="range" min="0" max="3000" step="50" value="${monthly}" oninput="window.updateSnowballParam('monthly', this.value)" class="w-full accent-blue-600 mt-0.5" /></label>
          <label class="block">Rend. : <span class="text-emerald-600 dark:text-emerald-400">${(rate * 100).toFixed(1)} %</span><input type="range" min="2" max="14" step="0.5" value="${(rate * 100).toFixed(1)}" oninput="window.updateSnowballParam('rate', this.value)" class="w-full accent-emerald-500 mt-0.5" /></label>
          <label class="block">Horizon : <span class="text-violet-600 dark:text-violet-400">${years} ans</span><input type="range" min="3" max="35" step="1" value="${years}" oninput="window.updateSnowballParam('years', this.value)" class="w-full accent-violet-500 mt-0.5" /></label>
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">
          ${tippingYear ? `❄️ <strong>Point de bascule atteint en Année ${tippingYear} :</strong> vos intérêts composés dépassent votre propre effort d’épargne !` : `❄️ Augmentez l’horizon ou le rendement pour voir la couche d’intérêts (verte) engloutir le cœur (bleu) !`}
        </p>
      `;
    }

    if (!a3d.webglReady) return;
    const base = createBaseScene([0, 4.4, 10.6], [0, 2.0, 0]);
    const frostTex = getProcTex('snow_frost');
    const frostNorm = buildSobelNormalTex(frostTex, 2.0);
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(8.5, 0.32, 3.8),
      sMat(0xBAE6FD, { map: frostTex, normalMap: frostNorm, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.28, metalness: 0.18, transparent: true, opacity: 0.78 })
    );
    ramp.rotation.z = -0.22; ramp.position.set(0, 0.5, 0);
    const rampRim = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.12, 3.9), sMat(0x0F172A, { roughness: 0.45, metalness: 0.35 }));
    rampRim.rotation.z = -0.22; rampRim.position.set(0, 0.32, 0);
    const trailMark = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.04, 1.35), sMat(0xE0F2FE, { emissive: 0x7DD3FC, emissiveIntensity: 0.28, transparent: true, opacity: 0.58 }));
    trailMark.rotation.z = -0.22; trailMark.position.set(-1.6, 1.02, 0);
    base.root.add(ramp, rampRim, trailMark);

    const outerR = Math.min(2.2, Math.max(0.85, 0.72 + Math.log10(Math.max(1000, bal) / 1000) * 0.54));
    const coreRatio = bal > 0 ? Math.cbrt(Math.max(0.05, contrib / bal)) : 0.9;
    const coreR = Math.max(0.32, outerR * coreRatio);

    const ballGrp = new THREE.Group();
    ballGrp.position.set(0.6, 0.68 + outerR, 0);
    ballGrp.add(
      new THREE.Mesh(new THREE.IcosahedronGeometry(coreR, 1), sMat(0x2563EB, { emissive: 0x1D4ED8, emissiveIntensity: 0.55, roughness: 0.18, metalness: 0.48, flatShading: true })),
      new THREE.Mesh(new THREE.SphereGeometry(outerR, 26, 22), glassPhysMat(0x34D399, 0.34)),
      new THREE.Mesh(new THREE.SphereGeometry(outerR * 1.04, 24, 20), createFresnelMat(0x6EE7B7, 2.2, 0.82, true)),
      new THREE.Mesh(new THREE.TorusGeometry(outerR * 0.99, 0.045, 8, 28), sMat(0xFFFFFF, { emissive: 0xE0F2FE, emissiveIntensity: 0.55, transparent: true, opacity: 0.82 }))
    );
    base.root.add(ballGrp);

    const flakes = [];
    const flMat = sMat(0xFFFFFF, { emissive: 0xBAE6FD, emissiveIntensity: 0.5 });
    for (let i = 0; i < 14; i++) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.065, 5, 5), flMat);
      fl.position.set((Math.random() - 0.5) * 8, 1 + Math.random() * 5, (Math.random() - 0.5) * 3.5);
      base.root.add(fl);
      flakes.push(fl);
    }

    const prevYaw = a3d.views.snowball ? a3d.views.snowball.yaw : -0.25;
    a3d.views.snowball = {
      canvasId: 'an3d-snowball-canvas',
      ...base,
      defaultYaw: -0.25,
      yaw: prevYaw,
      dragging: false,
      lastX: 0,
      update(dt, t) {
        if (!this.dragging && !a3d.pausedViews.snowball) this.yaw = -0.25 + Math.sin(t * 0.3) * 0.18;
        this.root.rotation.y = this.yaw;
        if (!a3d.pausedViews.snowball) {
          ballGrp.rotation.z -= dt * 1.1;
          ballGrp.rotation.x += dt * 0.26;
          flakes.forEach((fl, i) => {
            fl.position.y -= dt * (0.7 + (i % 3) * 0.25);
            fl.position.x -= dt * 0.35;
            if (fl.position.y < 0.2) { fl.position.y = 5.4; fl.position.x = (Math.random() - 0.5) * 8; }
          });
        }
      }
    };
    syncPauseBtn('snowball');
    registerCanvasInteraction('snowball', 'an3d-snowball-canvas');
  }

  // ==========================================================================
  // 7. BOUCLE PARTAGÉE AVEC INTERSECTIONOBSERVER
  // ==========================================================================

  function startLudicLoop() {
    if (a3d.animId || !a3d.webglReady || !a3d.renderer) return;
    const loop = () => {
      const viewEl = document.getElementById('view-analyses');
      if (a3d.mode !== 'ludic' || !viewEl || viewEl.classList.contains('hidden')) {
        a3d.animId = null;
        return;
      }
      a3d.animId = requestAnimationFrame(loop);
      a3d.clock += 0.016;

      const isMobile = window.innerWidth < 1024;
      let renderedOnMobile = 0;
      const entries = Object.values(a3d.views);
      if (isMobile && entries.length > 1) {
        const activeCanvasId = a3d.spotlightCardId ? a3d.spotlightCardId.replace('an3d-card-', 'an3d-') + '-canvas' : '';
        const vhCenter = window.innerHeight * 0.5;
        entries.sort((a, b) => {
          if (a3d.spotlightActive && activeCanvasId) {
            if (a.canvasId === activeCanvasId) return -1;
            if (b.canvasId === activeCanvasId) return 1;
          }
          const ca = document.getElementById(a.canvasId);
          const cb = document.getElementById(b.canvasId);
          const da = ca ? Math.abs((ca.getBoundingClientRect().top + ca.getBoundingClientRect().bottom) / 2 - vhCenter) : 9999;
          const db = cb ? Math.abs((cb.getBoundingClientRect().top + cb.getBoundingClientRect().bottom) / 2 - vhCenter) : 9999;
          return da - db;
        });
      }

      entries.forEach(v => {
        const cv = document.getElementById(v.canvasId);
        if (!cv) return;
        if (a3d.observer && a3d.visibleCanvases.size > 0 && !a3d.visibleCanvases.has(v.canvasId)) return;
        const rect = cv.getBoundingClientRect();
        if (rect.width < 40 || rect.height < 40) return;
        if (rect.bottom < -60 || rect.top > window.innerHeight + 60) return;
        if (isMobile && renderedOnMobile >= 1 && cv.dataset.a3dFirstFrame === '1') return;
        renderedOnMobile++;

        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }

        v.update(0.016, a3d.clock);
        v.camera.aspect = w / h;
        v.camera.updateProjectionMatrix();
        a3d.renderer.setSize(w, h, false);
        a3d.renderer.render(v.scene, v.camera);

        const ctx2d = cv.getContext('2d');
        if (ctx2d) {
          ctx2d.clearRect(0, 0, w, h);
          ctx2d.drawImage(a3d.renderer.domElement, 0, 0, w, h);
          cv.dataset.a3dFirstFrame = '1';
        }
      });
    };
    loop();
  }

  function stopLudicLoop() {
    if (a3d.animId) { cancelAnimationFrame(a3d.animId); a3d.animId = null; }
  }

  function bindAnalyses3DDeckGestures() {
    const grid = document.getElementById('an3d-cards-grid');
    if (!grid || grid.dataset.deckBound === '1') return;
    grid.dataset.deckBound = '1';
    let sx = null;
    let sy = null;

    grid.addEventListener('touchstart', e => {
      if (!isSimplifiedLudicSpotlightEnabled()) return;
      if (e.target && e.target.closest('canvas, input, button')) { sx = null; return; }
      if (e.touches && e.touches.length === 1) {
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
      }
    }, { passive: true });

    grid.addEventListener('touchend', e => {
      if (sx === null || !isSimplifiedLudicSpotlightEnabled()) return;
      const ex = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientX : sx;
      const ey = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientY : sy;
      const dx = ex - sx;
      const dy = ey - sy;
      sx = null;
      sy = null;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        window.stepAnalyses3DSpotlight(dx < 0 ? 1 : -1);
      }
    }, { passive: true });

    SPOTLIGHT_CARD_ORDER.forEach(cid => {
      const card = document.getElementById(cid);
      if (!card) return;
      card.addEventListener('click', ev => {
        if (!isSimplifiedLudicSpotlightEnabled()) return;
        if (cid !== a3d.spotlightCardId) {
          ev.preventDefault();
          ev.stopPropagation();
          window.scrollToAnalyses3DCard(cid);
        }
      }, true);
    });
  }

  function renderAnalysesLudic3D() {
    syncAnalysesModeUI();
    if (a3d.mode !== 'ludic') { stopLudicLoop(); return; }
    ensureSharedRenderer();
    buildTreeView();
    buildSolarView();
    buildVesselsView();
    buildSummitView();
    buildBalanceView();
    buildSnowballView();
    bindAnalyses3DDeckGestures();
    applyAnalysesSpotlightUI();
    startLudicLoop();
  }

  const SPOTLIGHT_CARD_ORDER = [
    'an3d-card-tree',
    'an3d-card-solar',
    'an3d-card-vessels',
    'an3d-card-summit',
    'an3d-card-balance',
    'an3d-card-snowball'
  ];

  function getActiveSpotlightOrder() {
    if (typeof window.pfIsJuniorActive === 'function' && window.pfIsJuniorActive()) {
      return SPOTLIGHT_CARD_ORDER.filter(id => id !== 'an3d-card-vessels');
    }
    return SPOTLIGHT_CARD_ORDER;
  }

  function getAnalysesImmoTotals(mStr) {
    const isSim = typeof getUiMode === 'function' && getUiMode() === 'simplified';
    if (isSim && typeof isMobileImmoIncluded === 'function' && !isMobileImmoIncluded()) {
      return { count: 0, valeur: 0, dette: 0, net: 0, loyers: 0, cashflow: 0 };
    }
    return typeof getImmoTotals === 'function' ? getImmoTotals(mStr, 'part') : { count: 0, valeur: 0, dette: 0, net: 0 };
  }

  function isSimplifiedLudicSpotlightEnabled() {
    return typeof getUiMode === 'function' && getUiMode() === 'simplified' && a3d.spotlightActive;
  }

  function syncAnalyses3DDeckHeight() {
    const grid = document.getElementById('an3d-cards-grid');
    if (!grid) return;
    const isSim = typeof getUiMode === 'function' && getUiMode() === 'simplified';
    const deckOn = isSim && a3d.spotlightActive;
    if (!deckOn) {
      grid.style.height = '';
      return;
    }
    const activeCard = document.getElementById(a3d.spotlightCardId);
    if (activeCard) {
      const h = activeCard.offsetHeight;
      if (h > 120) grid.style.height = `${h + 14}px`;
    }
  }

  function applyAnalysesSpotlightUI() {
    const isSim = typeof getUiMode === 'function' && getUiMode() === 'simplified';
    const spotOn = isSim && a3d.spotlightActive;
    const bar = document.getElementById('an3d-spotlight-bar');
    if (bar) {
      bar.classList.toggle('hidden', !isSim);
      bar.classList.toggle('flex', isSim);
    }

    const activeOrder = getActiveSpotlightOrder();
    if (!activeOrder.includes(a3d.spotlightCardId)) a3d.spotlightCardId = activeOrder[0];
    const activeIdx = Math.max(0, activeOrder.indexOf(a3d.spotlightCardId));
    const toggleBtn = document.getElementById('an3d-spotlight-toggle-btn');
    if (toggleBtn) {
      toggleBtn.textContent = spotOn ? `${activeIdx + 1}/${activeOrder.length} · Grille` : 'Cartes 3D (1 vue)';
    }

    const grid = document.getElementById('an3d-cards-grid');
    if (grid) {
      grid.classList.toggle('an3d-deck-stage', spotOn);
    }

    activeOrder.forEach((cid, idx) => {
      const card = document.getElementById(cid);
      if (!card) return;
      card.classList.remove('hidden');
      if (!spotOn) {
        card.classList.remove('an3d-deck-card', 'is-active', 'is-side');
        card.style.transform = '';
        card.style.opacity = '';
        card.style.zIndex = '';
        card.style.pointerEvents = '';
        return;
      }

      card.classList.add('an3d-deck-card');
      const total = activeOrder.length;
      let diff = idx - activeIdx;
      if (diff > total / 2) diff -= total;
      if (diff < -total / 2) diff += total;

      if (diff === 0) {
        card.classList.add('is-active');
        card.classList.remove('is-side');
        card.style.zIndex = '30';
        card.style.opacity = '1';
        card.style.pointerEvents = 'auto';
        card.style.transform = 'translate3d(0%, 0px, 0px) rotateY(0deg) scale(1)';
      } else if (diff === -1 || diff === 1) {
        card.classList.remove('is-active');
        card.classList.add('is-side');
        card.style.zIndex = '20';
        card.style.opacity = '0.62';
        card.style.pointerEvents = 'auto';
        const tx = diff * 78;
        const rotY = -diff * 24;
        card.style.transform = `translate3d(${tx}%, 12px, -90px) rotateY(${rotY}deg) scale(0.86)`;
      } else {
        card.classList.remove('is-active', 'is-side');
        card.style.zIndex = '10';
        card.style.opacity = '0';
        card.style.pointerEvents = 'none';
        const tx = diff < 0 ? -120 : 120;
        card.style.transform = `translate3d(${tx}%, 24px, -160px) rotateY(${diff < 0 ? 35 : -35}deg) scale(0.76)`;
      }
    });

    document.querySelectorAll('#an3d-quick-nav .an3d-nav-pill').forEach(btn => {
      const active = isSim && spotOn && btn.dataset.an3dCard === a3d.spotlightCardId;
      btn.classList.toggle('an3d-nav-pill-active', active);
    });

    if (spotOn && a3d.spotlightCardId === 'an3d-card-snowball' && !a3d.snowballExpanded) {
      a3d.snowballExpanded = true;
      const body = document.getElementById('an3d-snowball-body');
      const foldBtn = document.getElementById('an3d-snowball-fold-btn');
      if (body) body.classList.remove('hidden');
      if (foldBtn) foldBtn.innerHTML = '<span>Replier</span><span>▴</span>';
      buildSnowballView();
    }

    if (spotOn) {
      requestAnimationFrame(() => syncAnalyses3DDeckHeight());
      setTimeout(() => syncAnalyses3DDeckHeight(), 120);
    }
  }

  function ensureAnalysesDefaultMode() {
    if (!a3d.userPickedMode) {
      const isSim = typeof getUiMode === 'function' && getUiMode() === 'simplified';
      a3d.mode = isSim ? 'ludic' : 'classic';
    }
  }

  function syncAnalysesModeUI() {
    ensureAnalysesDefaultMode();
    const isLudic = a3d.mode === 'ludic';
    const isRadar = a3d.mode === 'radar';
    const isClassic = !isLudic && !isRadar;
    const classicEl = document.getElementById('analyses-classic-panel');
    const ludicEl = document.getElementById('analyses-ludic-panel');
    const radarEl = document.getElementById('analyses-radar-panel');
    const btnClassic = document.getElementById('btn-analyses-mode-classic');
    const btnLudic = document.getElementById('btn-analyses-mode-ludic');
    const btnRadar = document.getElementById('btn-analyses-mode-radar');
    const mobLudic = document.getElementById('btn-mob-analyses-ludic');
    const mobClassic = document.getElementById('btn-mob-analyses-classic');
    const mobRadar = document.getElementById('btn-mob-analyses-radar');

    if (classicEl) classicEl.classList.toggle('hidden', !isClassic);
    if (ludicEl) ludicEl.classList.toggle('hidden', !isLudic);
    if (radarEl) radarEl.classList.toggle('hidden', !isRadar);
    if (btnClassic) {
      btnClassic.className = `inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${isClassic ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-md' : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/70'}`;
    }
    if (btnRadar) {
      btnRadar.className = `inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${isRadar ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-md' : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/70'}`;
    }
    if (btnLudic) {
      btnLudic.className = `an3d-ludic-switch-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${isLudic ? 'bg-gradient-to-r from-fuchsia-600 via-violet-600 to-indigo-600 text-white shadow-lg ring-2 ring-fuchsia-400/50' : 'bg-gradient-to-r from-fuchsia-500/15 via-violet-500/15 to-cyan-500/15 text-fuchsia-700 dark:text-fuchsia-200 border border-fuchsia-400/45 hover:from-fuchsia-500/25 hover:to-cyan-500/25'}`;
    }
    if (mobLudic) mobLudic.classList.toggle('active', isLudic);
    if (mobClassic) mobClassic.classList.toggle('active', isClassic);
    if (mobRadar) mobRadar.classList.toggle('active', isRadar);
    if (isLudic) applyAnalysesSpotlightUI();
  }

  // ==========================================================================
  // 8. API PUBLIQUE V7.6.2
  // ==========================================================================

  window.ensureAnalysesDefaultMode = ensureAnalysesDefaultMode;
  window.syncAnalysesModeUI = syncAnalysesModeUI;

  window.setAnalysesViewMode = function (mode, shouldRender = true) {
    a3d.userPickedMode = true;
    a3d.mode = (mode === 'ludic' || mode === 'radar') ? mode : 'classic';
    syncAnalysesModeUI();
    if (typeof playFX === 'function') playFX('tab');
    if (!shouldRender) return;
    if (a3d.mode === 'ludic') {
      renderAnalysesLudic3D();
    } else if (a3d.mode === 'radar') {
      stopLudicLoop();
      if (typeof window.renderRadarExposureView === 'function') window.renderRadarExposureView();
      setTimeout(() => { if (typeof resizeAllCharts === 'function') resizeAllCharts(); }, 60);
    } else {
      stopLudicLoop();
      if (typeof renderAnalyses === 'function') renderAnalyses();
      setTimeout(() => { if (typeof resizeAllCharts === 'function') resizeAllCharts(); }, 60);
    }
  };
  window.getAnalysesViewMode = () => a3d.mode;
  window.renderAnalysesLudic3D = renderAnalysesLudic3D;
  window.stopAnalysesLudic3D = stopLudicLoop;

  window.scrollToAnalyses3DCard = function (cardId) {
    if (isSimplifiedLudicSpotlightEnabled()) {
      a3d.spotlightCardId = cardId;
      applyAnalysesSpotlightUI();
      if (cardId === 'an3d-card-snowball' && !a3d.snowballExpanded) window.toggleAnalysesSnowballFold(true);
      startLudicLoop();
      if (typeof playFX === 'function') playFX('tab');
      return;
    }
    const el = document.getElementById(cardId);
    if (!el) return;
    if (cardId === 'an3d-card-snowball' && !a3d.snowballExpanded) window.toggleAnalysesSnowballFold(true);
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (typeof playFX === 'function') playFX('tab');
  };

  window.stepAnalyses3DSpotlight = function (delta) {
    a3d.spotlightActive = true;
    const activeOrder = getActiveSpotlightOrder();
    const curIdx = Math.max(0, activeOrder.indexOf(a3d.spotlightCardId));
    const nextIdx = (curIdx + delta + activeOrder.length) % activeOrder.length;
    a3d.spotlightCardId = activeOrder[nextIdx];
    applyAnalysesSpotlightUI();
    startLudicLoop();
    if (typeof playFX === 'function') playFX('tab');
  };

  window.toggleAnalyses3DSpotlightMode = function () {
    a3d.spotlightActive = !a3d.spotlightActive;
    applyAnalysesSpotlightUI();
    startLudicLoop();
    if (typeof playFX === 'function') playFX('tab');
  };
  window.toggleAnalyses3DPause = function (key) {
    a3d.pausedViews[key] = !a3d.pausedViews[key];
    syncPauseBtn(key);
    if (typeof playFX === 'function') playFX('tab');
  };
  window.resetAnalyses3DView = function (key) {
    const v = a3d.views[key];
    if (!v) return;
    v.yaw = v.defaultYaw !== undefined ? v.defaultYaw : 0.2;
    a3d.pausedViews[key] = false;
    syncPauseBtn(key);
    if (typeof playFX === 'function') playFX('tab');
  };
  window.toggleAnalysesTreeStages = function () {
    a3d.treeStagesOpen = !a3d.treeStagesOpen;
    if (typeof playFX === 'function') playFX('tab');
    buildTreeView();
    syncAnalyses3DDeckHeight();
  };
  window.previewAnalysesTreeStage = function (stageNum) {
    const n = Number(stageNum);
    a3d.previewTreeStage = (stageNum !== null && n >= 1 && n <= 7) ? n : null;
    if (typeof playFX === 'function') playFX('tab');
    buildTreeView();
    syncAnalyses3DDeckHeight();
  };
  window.selectAnalysesSolarBody = function (key) {
    a3d.selectedSolarKey = (key && a3d.selectedSolarKey !== key) ? key : null;
    if (typeof playFX === 'function') playFX('tab');
    buildSolarView();
    syncAnalyses3DDeckHeight();
  };
  window.selectAnalysesVessel = function (key) {
    a3d.selectedVesselKey = (key && a3d.selectedVesselKey !== key) ? key : null;
    if (typeof playFX === 'function') playFX('tab');
    buildVesselsView();
    syncAnalyses3DDeckHeight();
  };
  window.selectAnalysesSummitCap = function (idx) {
    a3d.selectedSummitIdx = (idx !== null && idx !== undefined && a3d.selectedSummitIdx !== idx) ? idx : null;
    if (typeof playFX === 'function') playFX('tab');
    buildSummitView();
    syncAnalyses3DDeckHeight();
  };
  window.selectAnalysesBalanceSide = function (side) {
    a3d.selectedBalanceSide = (side && a3d.selectedBalanceSide !== side) ? side : null;
    if (typeof playFX === 'function') playFX('tab');
    buildBalanceView();
    syncAnalyses3DDeckHeight();
  };
  window.toggleAnalysesSnowballFold = function (forceOpen) {
    a3d.snowballExpanded = typeof forceOpen === 'boolean' ? forceOpen : !a3d.snowballExpanded;
    const body = document.getElementById('an3d-snowball-body');
    const foldBtn = document.getElementById('an3d-snowball-fold-btn');
    if (body) body.classList.toggle('hidden', !a3d.snowballExpanded);
    if (foldBtn) foldBtn.innerHTML = a3d.snowballExpanded ? '<span>Replier</span><span>▴</span>' : '<span>Déplier</span><span>▾</span>';
    if (typeof playFX === 'function') playFX('tab');
    buildSnowballView();
    if (a3d.snowballExpanded) startLudicLoop();
  };
  window.setAnalysesSummitMode = function (m) {
    a3d.summitMode = m === 'passive' ? 'passive' : 'patrimoine';
    a3d.selectedSummitIdx = null;
    if (typeof playFX === 'function') playFX('tab');
    buildSummitView();
    syncAnalyses3DDeckHeight();
  };
  window.setAnalysesBalanceMode = function (m) {
    a3d.balanceMode = m === 'risk' ? 'risk' : 'debt';
    a3d.selectedBalanceSide = null;
    if (typeof playFX === 'function') playFX('tab');
    buildBalanceView();
    syncAnalyses3DDeckHeight();
  };
  window.updateSnowballParam = function (field, val) {
    a3d.snowball[field] = Number(val);
    buildSnowballView();
    syncAnalyses3DDeckHeight();
  };
  window.refreshAnalyses3DQuality = function () {
    if (!a3d.renderer) return;
    const qp = (window.PatriFlowAssetsV8 && window.PatriFlowAssetsV8.getQualityProfile)
      ? window.PatriFlowAssetsV8.getQualityProfile()
      : { maxPixelRatio: 1.5, shadows: window.innerWidth >= 768 };
    a3d.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qp.maxPixelRatio));
    a3d.renderer.shadowMap.enabled = Boolean(qp.shadows);
    if (a3d.mode === 'ludic') renderAnalysesLudic3D();
  };
})();
