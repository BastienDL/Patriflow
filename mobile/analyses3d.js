/* ============================================================================
 * PatriFlow v7.4.1 — Analyses Ludiques 3D (6 Expériences Interactives)
 * Architecture Ultra-Fluide : 1 SEUL contexte WebGL partagé blité sur 6 canvas
 * (0 risque de limite WebGL sur Mobile / Safari / PC)
 *   1. L'Arbre de l'Épargne 3D (Chêne / Cerisier en fleurs + pétales ≥ 15 %)
 *   2. Le Système Solaire du Patrimoine 3D (Soleil Net + Planètes en orbite)
 *   3. Les Vases Communicants 3D (Château d'Eau du Cash-Flow)
 *   4. L'Ascension du Sommet 3D (Cap Indépendance : Paliers € ou % Passifs)
 *   5. La Balance 3D d'Équilibre (Actifs vs Dettes ou Sécurité vs Dynamisme)
 *   6. La Boule de Neige 3D des Intérêts Composés (2 couches + Point de Bascule)
 * ============================================================================ */

(function () {
  'use strict';

  const a3d = {
    mode: 'classic', // 'classic' | 'ludic'
    summitMode: 'patrimoine', // 'patrimoine' | 'passive'
    balanceMode: 'debt',      // 'debt' | 'risk'
    snowball: { monthly: null, rate: 7.5, years: 20 },
    renderer: null,
    webglReady: false,
    animId: null,
    clock: 0,
    views: {} // key -> { canvasId, scene, camera, root, yaw, dragging, lastX, update(dt,t) }
  };

  function sMat(color, opts = {}) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness !== undefined ? opts.roughness : 0.45,
      metalness: opts.metalness !== undefined ? opts.metalness : 0.12,
      flatShading: Boolean(opts.flatShading),
      emissive: opts.emissive !== undefined ? opts.emissive : 0x000000,
      emissiveIntensity: opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0,
      transparent: Boolean(opts.transparent),
      opacity: opts.opacity !== undefined ? opts.opacity : 1
    });
  }

  function hexStrToNum(hexStr, fallback = 0x3B82F6) {
    if (!hexStr || typeof hexStr !== 'string') return fallback;
    const n = parseInt(hexStr.replace('#', ''), 16);
    return isNaN(n) ? fallback : n;
  }

  function eur(val) {
    return typeof formatEuro === 'function' ? formatEuro(val) : `${(Number(val) || 0).toFixed(2)} €`;
  }

  function eurR(val) {
    return typeof formatEuroRound === 'function' ? formatEuroRound(val) : `${Math.round(Number(val) || 0).toLocaleString('fr-FR')} €`;
  }

  function ensureSharedRenderer() {
    if (a3d.renderer) return true;
    if (typeof THREE === 'undefined') return false;
    try {
      a3d.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
      a3d.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      a3d.renderer.shadowMap.enabled = true;
      a3d.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      a3d.webglReady = true;
      return true;
    } catch (e) {
      a3d.webglReady = false;
      return false;
    }
  }

  function createBaseScene(camPos, lookAt, bgHex = null) {
    const sc = new THREE.Scene();
    if (bgHex !== null) sc.background = new THREE.Color(bgHex);
    const cam = new THREE.PerspectiveCamera(42, 1.6, 0.2, 120);
    cam.position.set(camPos[0], camPos[1], camPos[2]);
    cam.lookAt(lookAt[0], lookAt[1], lookAt[2]);

    sc.add(new THREE.AmbientLight(0xFFFFFF, 0.58));
    const hemi = new THREE.HemisphereLight(0xE0F2FE, 0x0F172A, 0.62);
    sc.add(hemi);
    const dir = new THREE.DirectionalLight(0xFFFBEB, 1.15);
    dir.position.set(10, 16, 12);
    dir.castShadow = true;
    sc.add(dir);

    const root = new THREE.Group();
    sc.add(root);
    return { scene: sc, camera: cam, root, lookAt };
  }

  function registerCanvasDrag(key, canvasId) {
    const cv = document.getElementById(canvasId);
    if (!cv || cv.dataset.a3dBound) return;
    cv.dataset.a3dBound = '1';
    cv.style.cursor = 'grab';
    cv.style.touchAction = 'pan-y';
    cv.addEventListener('pointerdown', e => {
      const v = a3d.views[key];
      if (!v) return;
      v.dragging = true;
      v.lastX = e.clientX;
      cv.style.cursor = 'grabbing';
    });
    window.addEventListener('pointermove', e => {
      const v = a3d.views[key];
      if (!v || !v.dragging) return;
      v.yaw += (e.clientX - v.lastX) * 0.013;
      v.lastX = e.clientX;
    });
    window.addEventListener('pointerup', () => {
      const v = a3d.views[key];
      if (v) v.dragging = false;
      cv.style.cursor = 'grab';
    });
  }

  // ==========================================================================
  // 1. SCÈNE 1 : L'ARBRE DE L'ÉPARGNE 3D
  // ==========================================================================

  function buildTreeView() {
    const m = typeof window.getSavingsTreeMetrics === 'function'
      ? window.getSavingsTreeMetrics()
      : { stage: 2, stageLabel: 'Arbrisseau', monthsWithSavings: 1, currentRate: 0, totalSavedAllTime: 0, isFlowering: false, isSakura: false, treeStyle: 'auto' };

    const infoEl = document.getElementById('an3d-tree-stats');
    if (infoEl) {
      const styleBtns = [
        { id: 'auto', label: 'Auto' },
        { id: 'oak', label: '🌳 Chêne' },
        { id: 'sakura', label: '🌸 Cerisier' }
      ].map(b => `
        <button type="button" onclick="window.setSavingsTreeStyle('${b.id}')"
          class="px-2 py-0.5 rounded-lg text-[10px] font-bold transition ${m.treeStyle === b.id ? 'bg-pink-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">${b.label}</button>
      `).join('');

      infoEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${m.isFlowering ? 'bg-pink-100 dark:bg-pink-500/20 text-pink-700 dark:text-pink-300' : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'}">
            ${m.isSakura ? '🌸' : '🌳'} Stade ${m.stage}/5 · ${m.stageLabel}
          </span>
          <div class="flex items-center gap-1">${styleBtns}</div>
        </div>
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="pf-soft-panel p-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/60">
            <div class="text-[10px] text-slate-500 dark:text-slate-400">Mois épargnés</div>
            <div class="text-sm font-display font-extrabold">${m.monthsWithSavings}</div>
          </div>
          <div class="pf-soft-panel p-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/60">
            <div class="text-[10px] text-slate-500 dark:text-slate-400">Taux réel</div>
            <div class="text-sm font-display font-extrabold ${m.isFlowering ? 'text-pink-500' : 'text-blue-600 dark:text-blue-400'}">${m.currentRate.toFixed(1).replace('.', ',')} %</div>
          </div>
          <div class="pf-soft-panel p-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/60">
            <div class="text-[10px] text-slate-500 dark:text-slate-400">Épargné cumulé</div>
            <div class="text-xs font-display font-extrabold pf-secret">${eurR(m.totalSavedAllTime)}</div>
          </div>
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">
          ${m.isFlowering ? '✨ <strong>Floraison active !</strong> Taux ≥ 15 % ce mois-ci : pétales animés.' : '🎯 Atteignez <strong>15 % d’épargne réelle</strong> ce mois pour déclencher la floraison !'}
        </p>
      `;
    }

    if (!a3d.webglReady) return;
    const base = createBaseScene([0, 4.6, 10.6], [0, 2.7, 0]);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.1, 0.24, 28), sMat(0xDCFCE7, { roughness: 0.9 }));
    floor.position.y = -0.12;
    floor.receiveShadow = true;
    base.root.add(floor);

    let treeMesh = null;
    if (typeof window.buildSavingsTreeMesh === 'function') {
      treeMesh = window.buildSavingsTreeMesh(m, 1.0);
      base.root.add(treeMesh);
    }

    const prevYaw = a3d.views.tree ? a3d.views.tree.yaw : 0.4;
    a3d.views.tree = {
      canvasId: 'an3d-tree-canvas',
      ...base,
      yaw: prevYaw,
      dragging: false,
      lastX: 0,
      update(dt, t) {
        if (!this.dragging) this.yaw += dt * 0.28;
        this.root.rotation.y = this.yaw;
        if (treeMesh && typeof window.animateSavingsTreePetals === 'function') {
          window.animateSavingsTreePetals(treeMesh, dt, t);
        }
      }
    };
    registerCanvasDrag('tree', 'an3d-tree-canvas');
  }

  // ==========================================================================
  // 2. SCÈNE 2 : LE SYSTÈME SOLAIRE DU PATRIMOINE 3D
  // ==========================================================================

  function buildSolarView() {
    const pStats = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: true }) : { totalActuel: 0, poches: {} };
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : '2026-12';
    const immo = typeof getImmoTotals === 'function' ? getImmoTotals(mStr, 'part') : { valeur: 0, dette: 0, net: 0 };
    const immoNet = Math.max(0, (immo.valeur || 0) - (immo.dette || 0));

    const riskTier = p => {
      const k = (p.key || '').toLowerCase();
      const r = (p.categorieRisque || '').toLowerCase();
      if (k === 'compte_courant' || k === 'livrets' || r.includes('sécur') || r.includes('liquid')) return 1;
      if (k === 'obligations' || k === 'crowdlending' || r.includes('fixe') || r.includes('p2p')) return 2;
      if (k === 'immobilier') return 2.5;
      if (k === 'pea' || k === 'cto' || r.includes('action')) return 3;
      if (k === 'crypto' || r.includes('crypto')) return 4;
      return 3;
    };

    const bodies = Object.values(pStats.poches || {})
      .filter(p => Number(p.actuel || 0) > 0)
      .map(p => ({
        name: p.nom.replace('Livrets Épargne', 'Livrets').replace('CryptoMonnaies', 'Crypto'),
        value: Number(p.actuel || 0),
        perfPct: Number(p.perfPct || 0),
        color: p.couleur || '#3B82F6',
        tier: riskTier(p)
      }));
    if (immoNet > 0) {
      bodies.push({ name: 'Immo Net', value: immoNet, perfPct: 0, color: '#0EA5E9', tier: 2.5 });
    }
    bodies.sort((a, b) => a.tier - b.tier);

    const totalNet = bodies.reduce((s, b) => s + b.value, 0);
    const maxVal = Math.max(1, ...bodies.map(b => b.value));

    const infoEl = document.getElementById('an3d-solar-stats');
    if (infoEl) {
      const pills = bodies.length ? bodies.map(b => {
        const wPct = totalNet > 0 ? (b.value / totalNet) * 100 : 0;
        const pCol = b.perfPct > 0.01 ? 'text-emerald-600 dark:text-emerald-400' : (b.perfPct < -0.01 ? 'text-rose-500' : 'text-slate-400');
        return `
          <div class="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60 text-[10px]">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${b.color}"></span>
            <span class="font-bold">${b.name}</span>
            <span class="text-slate-400">${wPct.toFixed(0)}%</span>
            ${Math.abs(b.perfPct) > 0.01 ? `<span class="font-extrabold ${pCol}">${b.perfPct > 0 ? '+' : ''}${b.perfPct.toFixed(1)}%</span>` : ''}
          </div>`;
      }).join('') : '<span class="text-xs text-slate-400">Ajoutez des actifs pour peupler votre galaxie patrimoniale.</span>';

      infoEl.innerHTML = `
        <div class="flex items-center justify-between text-xs">
          <span class="font-bold text-slate-500 dark:text-slate-400">Soleil central (Patrimoine Net)</span>
          <span class="font-display font-extrabold text-amber-500 pf-secret">${eurR(totalNet)}</span>
        </div>
        <div class="flex flex-wrap gap-1.5">${pills}</div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400"><strong>Taille</strong> = poids en € · <strong>Distance</strong> = niveau de risque (Livrets au centre, Crypto en périphérie) · <strong>Halo</strong> = perf +/-.</p>
      `;
    }

    if (!a3d.webglReady) return;
    const base = createBaseScene([0, 9.2, 13.8], [0, 0, 0], 0x070B19);

    // Champ d'étoiles en arrière-plan
    const starPos = new Float32Array(180 * 3);
    for (let i = 0; i < 180; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 42;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 26;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 42;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    base.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xE2E8F0, size: 0.14 })));

    // Soleil central lumineux
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(1.32, 24, 20),
      sMat(0xFACC15, { emissive: 0xF59E0B, emissiveIntensity: 0.95, roughness: 0.25 })
    );
    const corona = new THREE.Mesh(
      new THREE.SphereGeometry(1.62, 18, 16),
      sMat(0xFDE047, { emissive: 0xF59E0B, emissiveIntensity: 0.45, transparent: true, opacity: 0.22 })
    );
    base.root.add(sun, corona);

    // Planètes en orbite
    const planetObjs = [];
    bodies.forEach((b, idx) => {
      const orbitR = 2.4 + idx * 0.96;
      // Anneau d'orbite subtil
      const orbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(orbitR, 0.022, 6, 48),
        sMat(0x475569, { transparent: true, opacity: 0.42 })
      );
      orbitRing.rotation.x = Math.PI / 2;
      base.root.add(orbitRing);

      const pRad = 0.28 + Math.sqrt(b.value / maxVal) * 0.48;
      const pGrp = new THREE.Group();
      const pCol = hexStrToNum(b.color, 0x3B82F6);
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(pRad, 18, 16), sMat(pCol, { roughness: 0.35, metalness: 0.22 }));
      pGrp.add(sphere);

      // Halo lumineux de performance (vert = +, corail = -)
      if (Math.abs(b.perfPct) > 0.05) {
        const hCol = b.perfPct > 0 ? 0x10B981 : 0xF43F5E;
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(pRad * 1.38, 0.04, 8, 24),
          sMat(hCol, { emissive: hCol, emissiveIntensity: 0.85, transparent: true, opacity: 0.78 })
        );
        halo.rotation.x = Math.PI / 2.4;
        pGrp.add(halo);
      }

      // Anneau de Saturne pour la plus grosse enveloppe
      if (b.value >= maxVal * 0.95) {
        const satRing = new THREE.Mesh(
          new THREE.TorusGeometry(pRad * 1.65, 0.06, 8, 28),
          sMat(0xFEF08A, { emissive: 0xFACC15, emissiveIntensity: 0.3, transparent: true, opacity: 0.7 })
        );
        satRing.rotation.x = Math.PI / 2.2;
        pGrp.add(satRing);
      }

      const speed = 0.24 + b.tier * 0.16;
      const startAng = idx * 1.35;
      pGrp.position.set(Math.cos(startAng) * orbitR, 0, Math.sin(startAng) * orbitR);
      base.root.add(pGrp);
      planetObjs.push({ grp: pGrp, orbitR, speed, ang: startAng });
    });

    const prevYaw = a3d.views.solar ? a3d.views.solar.yaw : 0.2;
    a3d.views.solar = {
      canvasId: 'an3d-solar-canvas',
      ...base,
      yaw: prevYaw,
      dragging: false,
      lastX: 0,
      update(dt, t) {
        if (!this.dragging) this.yaw += dt * 0.12;
        this.root.rotation.y = this.yaw;
        corona.scale.setScalar(1 + Math.sin(t * 2.2) * 0.05);
        planetObjs.forEach(p => {
          p.ang += p.speed * dt;
          p.grp.position.x = Math.cos(p.ang) * p.orbitR;
          p.grp.position.z = Math.sin(p.ang) * p.orbitR;
          p.grp.rotation.y += dt * 0.9;
        });
      }
    };
    registerCanvasDrag('solar', 'an3d-solar-canvas');
  }

  // ==========================================================================
  // 3. SCÈNE 3 : LES VASES COMMUNICANTS 3D (CHÂTEAU D'EAU DU CASH-FLOW)
  // ==========================================================================

  function buildVesselsView() {
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : '2026-12';
    const b = typeof getBudgetStats === 'function' ? getBudgetStats(mStr) : { revenus: 0, depenses: 0, epargne: 0, depensesCourantes: 0 };
    const pStats = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: false }) : { totalActuel: 0, liquiditesActuel: 0, investedOnlyActuel: 0 };
    const avgExp = (typeof getAverageMonthlyRegularExpenses === 'function' ? getAverageMonthlyRegularExpenses() : 0) || b.depensesCourantes || b.depenses || 1500;

    const rev = Math.max(0, Number(b.revenus || 0));
    const dep = Math.max(0, Number(b.depenses || 0));
    const ep = Math.max(0, Number(b.epargne || 0));
    const cushionTarget = Math.max(1000, avgExp * 6);
    const cushionVal = Math.max(0, Number(pStats.liquiditesActuel || 0));
    const cushionPct = Math.min(100, (cushionVal / cushionTarget) * 100);
    const overflowActive = cushionVal >= cushionTarget;
    const investedVal = Math.max(0, Number(pStats.investedOnlyActuel || 0));

    const infoEl = document.getElementById('an3d-vessels-stats');
    if (infoEl) {
      infoEl.innerHTML = `
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div class="pf-soft-panel p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10">
            <div class="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold">Revenus</div>
            <div class="text-xs font-display font-extrabold pf-secret">${eurR(rev)}</div>
          </div>
          <div class="pf-soft-panel p-2 rounded-xl bg-rose-50/70 dark:bg-rose-500/10">
            <div class="text-[10px] text-rose-600 dark:text-rose-300 font-bold">Dépenses</div>
            <div class="text-xs font-display font-extrabold pf-secret">${eurR(dep)}</div>
          </div>
          <div class="pf-soft-panel p-2 rounded-xl bg-cyan-50/70 dark:bg-cyan-500/10">
            <div class="text-[10px] text-cyan-700 dark:text-cyan-300 font-bold">Matelas (6M)</div>
            <div class="text-xs font-display font-extrabold">${cushionPct.toFixed(0)} %</div>
          </div>
          <div class="pf-soft-panel p-2 rounded-xl bg-violet-50/70 dark:bg-violet-500/10">
            <div class="text-[10px] text-violet-700 dark:text-violet-300 font-bold">Investis</div>
            <div class="text-xs font-display font-extrabold pf-secret">${eurR(investedVal)}</div>
          </div>
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">
          ${overflowActive
            ? '💧 <strong>Matelas de sécurité plein (≥ 6 mois) !</strong> Votre épargne déborde directement vers votre cuve Investissements.'
            : `🛡️ Matelas de sécurité rempli à <strong>${cushionPct.toFixed(0)} %</strong> (${eurR(cushionVal)} / ${eurR(cushionTarget)}) · Épargne du mois : <strong class="pf-secret">${eurR(ep)}</strong>.`}
        </p>
      `;
    }

    if (!a3d.webglReady) return;
    const base = createBaseScene([0, 4.4, 12.2], [0, 2.2, 0]);
    const glassM = sMat(0xE0F2FE, { roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.28 });
    const ringM = sMat(0x94A3B8, { metalness: 0.65, roughness: 0.25 });

    const makeTank = (x, y, h, r, fillRatio, liquidCol) => {
      const tg = new THREE.Group();
      tg.position.set(x, y, 0);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24, 1, true), glassM);
      cyl.position.y = h / 2;
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.055, 8, 24), ringM);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.y = h;
      const botRim = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r * 1.08, 0.14, 24), ringM);
      botRim.position.y = 0.05;
      tg.add(cyl, topRim, botRim);

      const fh = Math.max(0.12, Math.min(0.95, fillRatio) * (h - 0.22));
      const liq = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.88, r * 0.88, fh, 22),
        sMat(liquidCol, { emissive: liquidCol, emissiveIntensity: 0.26, roughness: 0.2, transparent: true, opacity: 0.88 })
      );
      liq.position.y = 0.12 + fh / 2;
      tg.add(liq);
      base.root.add(tg);
      return liq;
    };

    // Socle plateforme
    const deck = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.24, 4.0), sMat(0x1E293B, { roughness: 0.7 }));
    deck.position.set(0, -0.12, 0);
    base.root.add(deck);

    // 4 cuves : Revenus (haut centre), Dépenses (bas gauche), Matelas (bas centre), Investissements (bas droite)
    const depRatio = rev > 0 ? Math.min(1, dep / rev) : 0.35;
    const invRatio = Math.min(0.95, Math.max(0.15, investedVal / Math.max(10000, investedVal + cushionVal)));

    const lRev = makeTank(-0.4, 3.0, 2.2, 1.05, rev > 0 ? 0.88 : 0.22, 0x10B981);
    const lDep = makeTank(-3.4, 0.0, 2.5, 0.92, depRatio, 0xF43F5E);
    const lMat = makeTank(0.2, 0.0, 2.5, 0.96, cushionPct / 100, 0x06B6D4);
    const lInv = makeTank(3.4, 0.0, 2.8, 1.02, invRatio, 0x8B5CF6);

    // Conduits translucides + gouttes lumineuses animées
    const addPipe = (p1, p2, col) => {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(p1[0], p1[1], 0),
        new THREE.Vector3((p1[0] + p2[0]) / 2, Math.max(p1[1], p2[1]) + 0.35, 0),
        new THREE.Vector3(p2[0], p2[1], 0)
      );
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.10, 8, false), sMat(0xCBD5E1, { transparent: true, opacity: 0.45 }));
      base.root.add(tube);
      const drops = [];
      for (let i = 0; i < 4; i++) {
        const dr = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), sMat(col, { emissive: col, emissiveIntensity: 0.95 }));
        base.root.add(dr);
        drops.push({ mesh: dr, curve, offset: i / 4 });
      }
      return drops;
    };

    const allDrops = [
      ...addPipe([-1.2, 3.5], [-3.4, 2.2], 0xFB7185),
      ...addPipe([0.2, 3.4], [0.2, 2.3], 0x22D3EE),
      ...addPipe([1.0, 2.0], [3.4, 2.5], overflowActive ? 0xA855F7 : 0x6366F1)
    ];

    const prevYaw = a3d.views.vessels ? a3d.views.vessels.yaw : -0.18;
    a3d.views.vessels = {
      canvasId: 'an3d-vessels-canvas',
      ...base,
      yaw: prevYaw,
      dragging: false,
      lastX: 0,
      update(dt, t) {
        if (!this.dragging) this.yaw = -0.18 + Math.sin(t * 0.4) * 0.25;
        this.root.rotation.y = this.yaw;
        [lRev, lDep, lMat, lInv].forEach((liq, idx) => {
          liq.scale.y = 1 + Math.sin(t * 2.2 + idx) * 0.025;
        });
        allDrops.forEach(d => {
          const u = (t * 0.42 + d.offset) % 1;
          d.mesh.position.copy(d.curve.getPointAt(u));
        });
      }
    };
    registerCanvasDrag('vessels', 'an3d-vessels-canvas');
  }

  // ==========================================================================
  // 4. SCÈNE 4 : L'ASCENSION DU SOMMET 3D (CAP INDÉPENDANCE)
  // ==========================================================================

  function buildSummitView() {
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : '2026-12';
    const pAll = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: true }) : { totalActuel: 0 };
    const immo = typeof getImmoTotals === 'function' ? getImmoTotals(mStr, 'part') : { valeur: 0, dette: 0 };
    const b = typeof getBudgetStats === 'function' ? getBudgetStats(mStr) : { revenusPassifs: 0, depenses: 1500, totalDepensesAttendues: 1500 };

    const patNet = Math.max(0, (pAll.totalActuel || 0) + (immo.valeur || 0) - (immo.dette || 0));
    const baseExp = Number(b.totalDepensesAttendues || b.depenses || 1500) || 1500;
    const passivePct = Math.min(100, (Number(b.revenusPassifs || 0) / baseExp) * 100);

    const isPassive = a3d.summitMode === 'passive';
    const caps = isPassive
      ? [{ v: 10, l: '10 %' }, { v: 25, l: '25 %' }, { v: 50, l: '50 %' }, { v: 75, l: '75 %' }, { v: 100, l: '100 % FIRE' }]
      : [{ v: 10000, l: '10 k€' }, { v: 50000, l: '50 k€' }, { v: 100000, l: '100 k€' }, { v: 250000, l: '250 k€' }, { v: 500000, l: '500 k€' }, { v: 1000000, l: '1 M€' }];
    const currentVal = isPassive ? passivePct : patNet;

    // Progression normalisée entre les paliers (0 -> 1)
    let normAlt = 0;
    let nextCap = caps[0];
    let passedCount = 0;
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

    const infoEl = document.getElementById('an3d-summit-stats');
    if (infoEl) {
      infoEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs font-extrabold">
            Altitude : <span class="${isPassive ? 'text-emerald-500' : 'text-blue-600 dark:text-blue-400 pf-secret'}">${isPassive ? `${passivePct.toFixed(1).replace('.', ',')} %` : eurR(patNet)}</span>
          </div>
          <div class="inline-flex gap-1">
            <button type="button" onclick="window.setAnalysesSummitMode('patrimoine')" class="px-2 py-0.5 rounded-lg text-[10px] font-bold ${!isPassive ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">Paliers €</button>
            <button type="button" onclick="window.setAnalysesSummitMode('passive')" class="px-2 py-0.5 rounded-lg text-[10px] font-bold ${isPassive ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">% Passifs</button>
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${caps.map(c => {
            const ok = currentVal >= c.v;
            return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${ok ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-400/40' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}">${ok ? '🚩' : '○'} ${c.l}</span>`;
          }).join('')}
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">
          ${nextCap ? `Prochain camp de base : <strong>${nextCap.l}</strong> (${passedCount}/${caps.length} fanions plantés).` : '🏔️ <strong>Sommet conquis !</strong> Tous les camps de base sont franchis !'}
        </p>
      `;
    }

    if (!a3d.webglReady) return;
    const base = createBaseScene([0, 5.2, 11.4], [0, 2.5, 0]);

    // Montagne principale + pic secondaire + calotte enneigée
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.0, 0.3, 24), sMat(0x22C55E, { roughness: 0.9 }));
    baseDisc.position.y = -0.15;
    base.root.add(baseDisc);

    const mtn = new THREE.Mesh(new THREE.ConeGeometry(4.2, 5.6, 9), sMat(0x64748B, { roughness: 0.82, flatShading: true }));
    mtn.position.y = 2.8;
    mtn.castShadow = true;
    const snowCap = new THREE.Mesh(new THREE.ConeGeometry(1.55, 2.1, 9), sMat(0xF8FAFC, { roughness: 0.55, flatShading: true }));
    snowCap.position.y = 4.62;
    const subPeak = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.9, 7), sMat(0x475569, { roughness: 0.85, flatShading: true }));
    subPeak.position.set(-2.5, 1.45, -1.2);
    base.root.add(mtn, snowCap, subPeak);

    // Sentier en spirale montant vers le sommet + fanions aux paliers
    const pathPts = [];
    for (let i = 0; i <= 36; i++) {
      const f = i / 36;
      const ang = f * Math.PI * 3.1;
      const rad = (1 - f * 0.88) * 3.95;
      pathPts.push(new THREE.Vector3(Math.cos(ang) * rad, 0.18 + f * 5.25, Math.sin(ang) * rad));
    }
    const trailCurve = new THREE.CatmullRomCurve3(pathPts);
    const trail = new THREE.Mesh(new THREE.TubeGeometry(trailCurve, 48, 0.08, 8, false), sMat(0xFACC15, { emissive: 0xD97706, emissiveIntensity: 0.35 }));
    base.root.add(trail);

    caps.forEach((c, idx) => {
      const f = (idx + 1) / caps.length;
      const pt = trailCurve.getPointAt(Math.min(0.98, f));
      const ok = currentVal >= c.v;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6), sMat(0xE2E8F0));
      pole.position.set(pt.x, pt.y + 0.36, pt.z);
      const flag = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.24, 0.05),
        sMat(ok ? 0x10B981 : 0x94A3B8, { emissive: ok ? 0x059669 : 0x000000, emissiveIntensity: ok ? 0.65 : 0 })
      );
      flag.position.set(pt.x + 0.22, pt.y + 0.58, pt.z);
      base.root.add(pole, flag);
    });

    // Balise lumineuse de l'utilisateur à son altitude exacte
    const myPt = trailCurve.getPointAt(Math.max(0.03, Math.min(0.99, normAlt)));
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      sMat(0x38BDF8, { emissive: 0x0EA5E9, emissiveIntensity: 1.0 })
    );
    beacon.position.set(myPt.x, myPt.y + 0.55, myPt.z);
    base.root.add(beacon);

    const prevYaw = a3d.views.summit ? a3d.views.summit.yaw : 0.4;
    a3d.views.summit = {
      canvasId: 'an3d-summit-canvas',
      ...base,
      yaw: prevYaw,
      dragging: false,
      lastX: 0,
      update(dt, t) {
        if (!this.dragging) this.yaw += dt * 0.24;
        this.root.rotation.y = this.yaw;
        beacon.rotation.y += dt * 2.5;
        beacon.position.y = myPt.y + 0.55 + Math.sin(t * 3.0) * 0.14;
      }
    };
    registerCanvasDrag('summit', 'an3d-summit-canvas');
  }

  // ==========================================================================
  // 5. SCÈNE 5 : LA BALANCE 3D D'ÉQUILIBRE PATRIMONIAL
  // ==========================================================================

  function buildBalanceView() {
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : '2026-12';
    const pAll = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: true }) : { totalActuel: 0, liquiditesActuel: 0, investedOnlyActuel: 0, poches: {} };
    const immo = typeof getImmoTotals === 'function' ? getImmoTotals(mStr, 'part') : { valeur: 0, dette: 0 };

    const isDebt = a3d.balanceMode === 'debt';
    let leftLbl, rightLbl, leftVal, rightVal, leftCol, rightCol, statusMsg;

    if (isDebt) {
      leftLbl = 'Actifs Bruts';
      rightLbl = 'Dettes (Ma part)';
      leftVal = (pAll.totalActuel || 0) + (immo.valeur || 0);
      rightVal = immo.dette || 0;
      leftCol = 0x10B981;
      rightCol = 0xF43F5E;
      const ratio = leftVal > 0 ? (rightVal / leftVal) * 100 : 0;
      statusMsg = ratio <= 35
        ? `✅ <strong>Endettement très sain (${ratio.toFixed(1).replace('.', ',')} %)</strong> — Vos actifs dominent largement.`
        : `⚖️ Taux d'endettement patrimonial : <strong>${ratio.toFixed(1).replace('.', ',')} %</strong> (Net : <strong class="pf-secret">${eurR(leftVal - rightVal)}</strong>).`;
    } else {
      leftLbl = 'Sécurité (Livrets/Oblig.)';
      rightLbl = 'Dynamique (Bourse/Crypto/Immo)';
      const oblig = (pAll.poches && pAll.poches.obligations) ? Number(pAll.poches.obligations.actuel || 0) : 0;
      leftVal = (pAll.liquiditesActuel || 0) + oblig;
      rightVal = Math.max(0, (pAll.investedOnlyActuel || 0) - oblig) + Math.max(0, (immo.valeur || 0) - (immo.dette || 0));
      leftCol = 0x0EA5E9;
      rightCol = 0x8B5CF6;
      const dynPct = (leftVal + rightVal) > 0 ? (rightVal / (leftVal + rightVal)) * 100 : 0;
      statusMsg = dynPct >= 40 && dynPct <= 85
        ? `✨ <strong>Équilibre optimal</strong> : ${dynPct.toFixed(0)} % Dynamique / ${(100 - dynPct).toFixed(0)} % Sécurité.`
        : `⚖️ Répartition : <strong>${(100 - dynPct).toFixed(0)} % Sécurité</strong> vs <strong>${dynPct.toFixed(0)} % Dynamique</strong>.`;
    }

    const total = Math.max(1, leftVal + rightVal);
    // Angle cible du fléau (en radians, max ±0.34 rad)
    const targetTilt = ((leftVal - rightVal) / total) * 0.36;

    const infoEl = document.getElementById('an3d-balance-stats');
    if (infoEl) {
      infoEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-extrabold">${isDebt ? 'Actifs vs Dettes' : 'Sécurité vs Dynamisme'}</span>
          <div class="inline-flex gap-1">
            <button type="button" onclick="window.setAnalysesBalanceMode('debt')" class="px-2 py-0.5 rounded-lg text-[10px] font-bold ${isDebt ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">Actifs / Dettes</button>
            <button type="button" onclick="window.setAnalysesBalanceMode('risk')" class="px-2 py-0.5 rounded-lg text-[10px] font-bold ${!isDebt ? 'bg-violet-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">Sécurité / Risque</button>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2 text-center">
          <div class="pf-soft-panel p-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/60">
            <div class="text-[10px] font-bold text-slate-500 dark:text-slate-400">${leftLbl}</div>
            <div class="text-xs font-display font-extrabold pf-secret">${eurR(leftVal)}</div>
          </div>
          <div class="pf-soft-panel p-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/60">
            <div class="text-[10px] font-bold text-slate-500 dark:text-slate-400">${rightLbl}</div>
            <div class="text-xs font-display font-extrabold pf-secret">${eurR(rightVal)}</div>
          </div>
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">${statusMsg}</p>
      `;
    }

    if (!a3d.webglReady) return;
    const base = createBaseScene([0, 4.2, 10.8], [0, 2.5, 0]);
    const goldM = sMat(0xF59E0B, { metalness: 0.78, roughness: 0.22 });
    const darkM = sMat(0x1E293B, { metalness: 0.35, roughness: 0.45 });

    // Socle & pilier central
    const socle = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 0.45, 24), darkM);
    socle.position.y = 0.22;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 4.2, 16), goldM);
    pillar.position.y = 2.4;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), goldM);
    finial.position.y = 4.55;
    base.root.add(socle, pillar, finial);

    // Fléau pivotant + 2 plateaux suspendus
    const beamGrp = new THREE.Group();
    beamGrp.position.y = 4.35;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6.2, 12), goldM);
    bar.rotation.z = Math.PI / 2;
    beamGrp.add(bar);

    const makePan = (xOff, ratio, weightCol) => {
      const panGrp = new THREE.Group();
      panGrp.position.set(xOff, 0, 0);
      // 3 chaînettes
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.85, 6), goldM);
        ch.position.set(Math.cos(a) * 0.42, -0.92, Math.sin(a) * 0.42);
        panGrp.add(ch);
      }
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.92, 0.14, 22), goldM);
      plate.position.y = -1.85;
      panGrp.add(plate);

      // Pile de lingots / poids proportionnelle à la valeur
      const stackH = Math.max(0.18, Math.min(1.65, ratio * 2.1));
      const weight = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.80, stackH, 20),
        sMat(weightCol, { emissive: weightCol, emissiveIntensity: 0.22, roughness: 0.3 })
      );
      weight.position.y = -1.78 + stackH / 2;
      panGrp.add(weight);
      beamGrp.add(panGrp);
      return panGrp;
    };

    const leftPan = makePan(-2.85, leftVal / total, leftCol);
    const rightPan = makePan(2.85, rightVal / total, rightCol);
    base.root.add(beamGrp);

    const prevYaw = a3d.views.balance ? a3d.views.balance.yaw : 0.15;
    a3d.views.balance = {
      canvasId: 'an3d-balance-canvas',
      ...base,
      yaw: prevYaw,
      curTilt: 0,
      dragging: false,
      lastX: 0,
      update(dt, t) {
        if (!this.dragging) this.yaw = 0.15 + Math.sin(t * 0.35) * 0.22;
        this.root.rotation.y = this.yaw;
        const desired = targetTilt + Math.sin(t * 1.4) * 0.025;
        this.curTilt += (desired - this.curTilt) * Math.min(1, dt * 4.0);
        beamGrp.rotation.z = this.curTilt;
        // Garder les plateaux parfaitement verticaux !
        leftPan.rotation.z = -this.curTilt;
        rightPan.rotation.z = -this.curTilt;
      }
    };
    registerCanvasDrag('balance', 'an3d-balance-canvas');
  }

  // ==========================================================================
  // 6. SCÈNE 6 : LA BOULE DE NEIGE 3D DES INTÉRÊTS COMPOSÉS
  // ==========================================================================

  function buildSnowballView() {
    const pStats = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: false }) : { totalActuel: 0 };
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : '2026-12';
    const b = typeof getBudgetStats === 'function' ? getBudgetStats(mStr) : { epargne: 0 };

    if (a3d.snowball.monthly === null) {
      a3d.snowball.monthly = Math.max(100, Math.round((Number(b.epargne || 500)) / 50) * 50);
    }

    const startCap = Math.max(0, Number(pStats.totalActuel || 0));
    const monthly = Number(a3d.snowball.monthly || 0);
    const rate = Number(a3d.snowball.rate || 7.5) / 100;
    const years = Math.max(1, Math.min(40, Number(a3d.snowball.years || 20)));

    let bal = startCap;
    let contrib = startCap;
    let tippingYear = null;
    for (let y = 1; y <= years; y++) {
      for (let m = 0; m < 12; m++) {
        bal = (bal + monthly) * (1 + rate / 12);
        contrib += monthly;
      }
      if (tippingYear === null && (bal - contrib) >= contrib) {
        tippingYear = y;
      }
    }
    const interest = Math.max(0, bal - contrib);
    const intPct = bal > 0 ? (interest / bal) * 100 : 0;

    const infoEl = document.getElementById('an3d-snowball-stats');
    if (infoEl) {
      infoEl.innerHTML = `
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="pf-soft-panel p-2 rounded-xl bg-blue-50/70 dark:bg-blue-500/10">
            <div class="text-[10px] font-bold text-blue-600 dark:text-blue-300">Versé (Cœur)</div>
            <div class="text-xs font-display font-extrabold pf-secret">${eurR(contrib)}</div>
          </div>
          <div class="pf-soft-panel p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10">
            <div class="text-[10px] font-bold text-emerald-600 dark:text-emerald-300">Intérêts (${intPct.toFixed(0)} %)</div>
            <div class="text-xs font-display font-extrabold text-emerald-600 dark:text-emerald-400 pf-secret">+${eurR(interest)}</div>
          </div>
          <div class="pf-soft-panel p-2 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10">
            <div class="text-[10px] font-bold text-indigo-600 dark:text-indigo-300">Total (${years} ans)</div>
            <div class="text-xs font-display font-extrabold pf-secret">${eurR(bal)}</div>
          </div>
        </div>
        <div class="grid grid-cols-3 gap-2 text-[10px] font-bold">
          <label class="block">Épargne : <span class="text-blue-600 dark:text-blue-400">${monthly} €/m</span>
            <input type="range" min="0" max="3000" step="50" value="${monthly}" oninput="window.updateSnowballParam('monthly', this.value)" class="w-full accent-blue-600 mt-0.5" />
          </label>
          <label class="block">Rend. : <span class="text-emerald-600 dark:text-emerald-400">${(rate * 100).toFixed(1)} %</span>
            <input type="range" min="2" max="14" step="0.5" value="${(rate * 100).toFixed(1)}" oninput="window.updateSnowballParam('rate', this.value)" class="w-full accent-emerald-500 mt-0.5" />
          </label>
          <label class="block">Horizon : <span class="text-violet-600 dark:text-violet-400">${years} ans</span>
            <input type="range" min="3" max="35" step="1" value="${years}" oninput="window.updateSnowballParam('years', this.value)" class="w-full accent-violet-500 mt-0.5" />
          </label>
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">
          ${tippingYear ? `❄️ <strong>Point de bascule atteint en Année ${tippingYear} :</strong> vos intérêts composés dépassent votre propre effort d’épargne !` : `❄️ Augmentez l’horizon ou le rendement pour voir la couche d’intérêts (verte) engloutir le cœur (bleu) !`}
        </p>
      `;
    }

    if (!a3d.webglReady) return;
    const base = createBaseScene([0, 4.4, 10.6], [0, 2.0, 0]);

    // Pente enneigée inclinée
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.35, 3.8), sMat(0xE0F2FE, { roughness: 0.72 }));
    ramp.rotation.z = -0.22;
    ramp.position.set(0, 0.5, 0);
    ramp.receiveShadow = true;
    base.root.add(ramp);

    // Boule de neige 2 couches (volume proportionnel au capital total, cœur = capital versé, enveloppe translucide = intérêts)
    const outerR = Math.min(2.25, Math.max(0.85, 0.72 + Math.log10(Math.max(1000, bal) / 1000) * 0.56));
    const coreRatio = bal > 0 ? Math.cbrt(Math.max(0.05, contrib / bal)) : 0.9;
    const coreR = Math.max(0.32, outerR * coreRatio);

    const ballGrp = new THREE.Group();
    ballGrp.position.set(0.6, 0.68 + outerR, 0);

    const coreMesh = new THREE.Mesh(
      new THREE.SphereGeometry(coreR, 22, 18),
      sMat(0x2563EB, { emissive: 0x1D4ED8, emissiveIntensity: 0.35, roughness: 0.35 })
    );
    const outerMesh = new THREE.Mesh(
      new THREE.SphereGeometry(outerR, 26, 22),
      sMat(0x34D399, { emissive: 0x10B981, emissiveIntensity: 0.25, roughness: 0.22, transparent: true, opacity: 0.42 })
    );
    // Bande neigeuse subtile pour voir la rotation de la sphère
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(outerR * 0.99, 0.05, 8, 28),
      sMat(0xFFFFFF, { emissive: 0xE0F2FE, emissiveIntensity: 0.4, transparent: true, opacity: 0.75 })
    );
    ballGrp.add(coreMesh, outerMesh, band);
    base.root.add(ballGrp);

    // Petits flocons qui dérivent
    const flakes = [];
    const flMat = sMat(0xFFFFFF, { emissive: 0xBAE6FD, emissiveIntensity: 0.5 });
    for (let i = 0; i < 18; i++) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), flMat);
      fl.position.set((Math.random() - 0.5) * 8, 1 + Math.random() * 5, (Math.random() - 0.5) * 3.5);
      base.root.add(fl);
      flakes.push(fl);
    }

    const prevYaw = a3d.views.snowball ? a3d.views.snowball.yaw : -0.25;
    a3d.views.snowball = {
      canvasId: 'an3d-snowball-canvas',
      ...base,
      yaw: prevYaw,
      dragging: false,
      lastX: 0,
      update(dt, t) {
        if (!this.dragging) this.yaw = -0.25 + Math.sin(t * 0.3) * 0.18;
        this.root.rotation.y = this.yaw;
        ballGrp.rotation.z -= dt * 1.15;
        ballGrp.rotation.x += dt * 0.28;
        flakes.forEach((fl, i) => {
          fl.position.y -= dt * (0.7 + (i % 3) * 0.25);
          fl.position.x -= dt * 0.35;
          if (fl.position.y < 0.2) { fl.position.y = 5.4; fl.position.x = (Math.random() - 0.5) * 8; }
        });
      }
    };
    registerCanvasDrag('snowball', 'an3d-snowball-canvas');
  }

  // ==========================================================================
  // 7. BOUCLE PARTAGÉE (1 SEUL CONTEXTE WEBGL -> 6 CANVAS 2D)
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

      Object.values(a3d.views).forEach(v => {
        const cv = document.getElementById(v.canvasId);
        if (!cv) return;
        const rect = cv.getBoundingClientRect();
        if (rect.width < 40 || rect.height < 40) return;

        // Ne rend que les canvas visibles dans le viewport pour économiser le GPU !
        if (rect.bottom < -60 || rect.top > window.innerHeight + 60) return;

        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        if (cv.width !== w || cv.height !== h) {
          cv.width = w;
          cv.height = h;
        }

        v.update(0.016, a3d.clock);

        v.camera.aspect = w / h;
        v.camera.updateProjectionMatrix();
        a3d.renderer.setSize(w, h, false);
        a3d.renderer.render(v.scene, v.camera);

        const ctx2d = cv.getContext('2d');
        if (ctx2d) {
          ctx2d.clearRect(0, 0, w, h);
          ctx2d.drawImage(a3d.renderer.domElement, 0, 0, w, h);
        }
      });
    };
    loop();
  }

  function stopLudicLoop() {
    if (a3d.animId) {
      cancelAnimationFrame(a3d.animId);
      a3d.animId = null;
    }
  }

  function renderAnalysesLudic3D() {
    syncAnalysesModeUI();
    if (a3d.mode !== 'ludic') {
      stopLudicLoop();
      return;
    }
    ensureSharedRenderer();
    buildTreeView();
    buildSolarView();
    buildVesselsView();
    buildSummitView();
    buildBalanceView();
    buildSnowballView();
    startLudicLoop();
  }

  function syncAnalysesModeUI() {
    const isLudic = a3d.mode === 'ludic';
    const classicEl = document.getElementById('analyses-classic-panel');
    const ludicEl = document.getElementById('analyses-ludic-panel');
    const btnClassic = document.getElementById('btn-analyses-mode-classic');
    const btnLudic = document.getElementById('btn-analyses-mode-ludic');

    if (classicEl) classicEl.classList.toggle('hidden', isLudic);
    if (ludicEl) ludicEl.classList.toggle('hidden', !isLudic);

    if (btnClassic) {
      btnClassic.className = `inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
        !isLudic
          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-md'
          : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/70'
      }`;
    }
    if (btnLudic) {
      btnLudic.className = `an3d-ludic-switch-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
        isLudic
          ? 'bg-gradient-to-r from-fuchsia-600 via-violet-600 to-indigo-600 text-white shadow-lg ring-2 ring-fuchsia-400/50'
          : 'bg-gradient-to-r from-fuchsia-500/15 via-violet-500/15 to-cyan-500/15 text-fuchsia-700 dark:text-fuchsia-200 border border-fuchsia-400/45 hover:from-fuchsia-500/25 hover:to-cyan-500/25'
      }`;
    }
  }

  // ==========================================================================
  // 8. API PUBLIQUE
  // ==========================================================================

  window.setAnalysesViewMode = function (mode, shouldRender = true) {
    a3d.mode = mode === 'ludic' ? 'ludic' : 'classic';
    syncAnalysesModeUI();
    if (typeof playFX === 'function') playFX('tab');
    if (!shouldRender) return;
    if (a3d.mode === 'ludic') {
      renderAnalysesLudic3D();
    } else {
      stopLudicLoop();
      if (typeof renderAnalyses === 'function') renderAnalyses();
      setTimeout(() => {
        if (typeof resizeAllCharts === 'function') resizeAllCharts();
      }, 60);
    }
  };

  window.getAnalysesViewMode = () => a3d.mode;
  window.renderAnalysesLudic3D = renderAnalysesLudic3D;
  window.stopAnalysesLudic3D = stopLudicLoop;

  window.setAnalysesSummitMode = function (m) {
    a3d.summitMode = m === 'passive' ? 'passive' : 'patrimoine';
    if (typeof playFX === 'function') playFX('tab');
    buildSummitView();
  };

  window.setAnalysesBalanceMode = function (m) {
    a3d.balanceMode = m === 'risk' ? 'risk' : 'debt';
    if (typeof playFX === 'function') playFX('tab');
    buildBalanceView();
  };

  window.updateSnowballParam = function (field, val) {
    a3d.snowball[field] = Number(val);
    buildSnowballView();
  };
})();
