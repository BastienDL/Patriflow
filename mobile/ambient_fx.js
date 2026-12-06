/* ============================================================================
   PatriFlow v10.10.6 — Moteur d'Animations Ambiantes & Gamification (ambient_fx.js)
   - Bouton ON/OFF dans le header (OFF par défaut, sauvegardé en localStorage)
   - Canvas d'arrière-plan adaptatif selon les 5 thèmes (Obscur, Lagoon, Jungle, Fête Foraine, Girly)
   - Canvas intérieur subtil sur la carte d'enveloppe active (Crypto ₿, Bourse, Immo, Livrets, AV, Obligations, Courant)
   - Reflet holographique au changement de carte + météo de performance + burst de récompense
   - Pause automatique sur les onglets WebGL (3D / Quartier) et en arrière-plan
   ============================================================================ */
(function () {
  'use strict';

  const STORAGE_KEY = 'patriflow_ambient_fx_v1';
  let isEnabled = false;
  try {
    isEnabled = localStorage.getItem(STORAGE_KEY) === 'on';
  } catch (_) {
    isEnabled = false;
  }

  let bgCanvas = null;
  let bgCtx = null;
  let rafId = null;
  let lastTime = 0;
  let currentTheme = 'dark';
  let bgParticles = [];
  let burstParticles = [];
  let wavePhase = 0;

  // Active card canvas state
  let activeCardEl = null;
  let cardCanvas = null;
  let cardCtx = null;
  let cardKind = 'global';
  let cardNegative = false;
  let cardParticles = [];
  let cardPhase = 0;
  let lastCardKey = '';

  function detectTheme() {
    const cl = document.documentElement.classList;
    if (cl.contains('jungle')) return 'jungle';
    if (cl.contains('girly')) return 'girly';
    if (cl.contains('lagoon')) return 'lagoon';
    if (cl.contains('fairground')) return 'fairground';
    return 'dark';
  }

  function isWebGLTabActive() {
    const v3d = document.getElementById('view-analyses');
    const vq = document.getElementById('view-quartier');
    const isVisible = (el) => el && !el.classList.contains('hidden') && el.offsetParent !== null;
    return isVisible(v3d) || isVisible(vq);
  }

  function updateToggleButtonsUI() {
    const mobBtn = document.getElementById('minimal-anim-btn');
    const pcBtn = document.getElementById('btn-anim-toggle');
    [mobBtn, pcBtn].forEach((btn) => {
      if (!btn) return;
      btn.classList.toggle('pf-anim-on', isEnabled);
      btn.setAttribute('aria-pressed', isEnabled ? 'true' : 'false');
      btn.title = isEnabled
        ? 'Animations d\'ambiance : ACTIVÉES (cliquer pour couper)'
        : 'Animations d\'ambiance : DÉSACTIVÉES (cliquer pour activer)';
      const lbl = btn.querySelector('.pf-anim-state-lbl');
      if (lbl) lbl.textContent = isEnabled ? 'ON' : 'OFF';
    });
    document.documentElement.classList.toggle('pf-ambient-active', isEnabled);
  }

  function ensureBgCanvas() {
    if (bgCanvas) return;
    bgCanvas = document.createElement('canvas');
    bgCanvas.id = 'pf-ambient-bg-canvas';
    bgCanvas.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(bgCanvas, document.body.firstChild);
    bgCtx = bgCanvas.getContext('2d');
    resizeBgCanvas();
    window.addEventListener('resize', resizeBgCanvas, { passive: true });
  }

  function resizeBgCanvas() {
    if (!bgCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = window.innerWidth;
    const h = window.innerHeight;
    bgCanvas.width = Math.floor(w * dpr);
    bgCanvas.height = Math.floor(h * dpr);
    bgCanvas.style.width = w + 'px';
    bgCanvas.style.height = h + 'px';
    if (bgCtx) bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initBgParticles(theme) {
    currentTheme = theme;
    bgParticles = [];
    const w = window.innerWidth;
    const h = window.innerHeight;
    const isMobile = w < 768;

    if (theme === 'jungle') {
      const count = isMobile ? 16 : 26;
      const colors = ['#10B981', '#059669', '#34D399', '#16A34A', '#65A30D'];
      for (let i = 0; i < count; i++) {
        bgParticles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          size: 10 + Math.random() * 14,
          vy: 14 + Math.random() * 20,
          vx: -6 + Math.random() * 12,
          swayAmp: 12 + Math.random() * 20,
          swayFreq: 0.6 + Math.random() * 1.1,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.9,
          color: colors[i % colors.length],
          alpha: 0.16 + Math.random() * 0.18
        });
      }
    } else if (theme === 'girly') {
      const count = isMobile ? 22 : 34;
      const colors = ['#F472B6', '#FB7185', '#F9A8D4', '#FBCFE8', '#34D399'];
      for (let i = 0; i < count; i++) {
        const isLeaf = i % 6 === 0;
        bgParticles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          size: isLeaf ? (7 + Math.random() * 6) : (8 + Math.random() * 10),
          vy: 16 + Math.random() * 22,
          vx: 10 + Math.random() * 16,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 1.4,
          isLeaf,
          color: isLeaf ? '#34D399' : colors[i % 4],
          alpha: 0.22 + Math.random() * 0.22
        });
      }
    } else if (theme === 'lagoon') {
      const count = isMobile ? 18 : 28;
      for (let i = 0; i < count; i++) {
        bgParticles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 2.5 + Math.random() * 6,
          vy: -(12 + Math.random() * 22),
          phase: Math.random() * Math.PI * 2,
          alpha: 0.14 + Math.random() * 0.2
        });
      }
    } else if (theme === 'fairground') {
      const count = isMobile ? 24 : 38;
      const colors = ['#F43F5E', '#F59E0B', '#06B6D4', '#A855F7', '#FACC15'];
      for (let i = 0; i < count; i++) {
        bgParticles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          size: 3 + Math.random() * 7,
          vy: 8 + Math.random() * 16,
          vx: (Math.random() - 0.5) * 12,
          phase: Math.random() * Math.PI * 2,
          kind: i % 3, // 0: bokeh, 1: star, 2: confetti
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 1.5,
          color: colors[i % colors.length],
          alpha: 0.16 + Math.random() * 0.24
        });
      }
    } else {
      // dark (Obscur) — subtle starlight & drifting cosmic dust
      const count = isMobile ? 26 : 42;
      for (let i = 0; i < count; i++) {
        bgParticles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1 + Math.random() * 2.2,
          vy: -(4 + Math.random() * 9),
          vx: (Math.random() - 0.5) * 4,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.15 + Math.random() * 0.35,
          color: i % 4 === 0 ? '#38BDF8' : (i % 5 === 0 ? '#A78BFA' : '#E2E8F0')
        });
      }
    }
  }

  function drawLeaf(ctx, size, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.bezierCurveTo(size * 0.8, -size * 0.5, size * 0.7, size * 0.5, 0, size);
    ctx.bezierCurveTo(-size * 0.7, size * 0.5, -size * 0.8, -size * 0.5, 0, -size);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.8);
    ctx.lineTo(0, size * 0.8);
    ctx.stroke();
  }

  function drawSakuraPetal(ctx, size, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.8);
    ctx.bezierCurveTo(size * 0.9, size * 0.2, size * 0.7, -size * 0.8, 0, -size * 0.5);
    ctx.bezierCurveTo(-size * 0.7, -size * 0.8, -size * 0.9, size * 0.2, 0, size * 0.8);
    ctx.fill();
  }

  function drawStar(ctx, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  function renderBgFrame(dt) {
    if (!bgCtx || !bgCanvas) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    bgCtx.clearRect(0, 0, w, h);

    const theme = detectTheme();
    if (theme !== currentTheme) {
      initBgParticles(theme);
    }

    wavePhase += dt * 0.9;

    if (theme === 'lagoon') {
      // 2 translucent layered ocean waves at bottom
      const waveConfigs = [
        { amp: 14, freq: 0.008, speed: 1.0, yBase: h - 75, color: 'rgba(14, 165, 233, 0.10)' },
        { amp: 18, freq: 0.006, speed: -0.7, yBase: h - 45, color: 'rgba(20, 184, 166, 0.12)' }
      ];
      waveConfigs.forEach((wc) => {
        bgCtx.beginPath();
        bgCtx.moveTo(0, h);
        for (let x = 0; x <= w; x += 24) {
          const y = wc.yBase + Math.sin(x * wc.freq + wavePhase * wc.speed) * wc.amp;
          bgCtx.lineTo(x, y);
        }
        bgCtx.lineTo(w, h);
        bgCtx.closePath();
        bgCtx.fillStyle = wc.color;
        bgCtx.fill();
      });

      // Rising bubbles
      for (const p of bgParticles) {
        p.y += p.vy * dt;
        p.phase += dt * 1.4;
        const bx = p.x + Math.sin(p.phase) * 10;
        if (p.y < -20) {
          p.y = h + 20;
          p.x = Math.random() * w;
        }
        bgCtx.save();
        bgCtx.globalAlpha = p.alpha;
        bgCtx.strokeStyle = '#38BDF8';
        bgCtx.fillStyle = 'rgba(186, 230, 253, 0.25)';
        bgCtx.lineWidth = 1.2;
        bgCtx.beginPath();
        bgCtx.arc(bx, p.y, p.r, 0, Math.PI * 2);
        bgCtx.fill();
        bgCtx.stroke();
        bgCtx.restore();
      }
    } else if (theme === 'jungle') {
      for (const p of bgParticles) {
        p.y += p.vy * dt;
        p.phase += dt * p.swayFreq;
        p.x += (p.vx + Math.sin(p.phase) * p.swayAmp * 0.4) * dt;
        p.rot += p.vrot * dt;
        if (p.y > h + 30) {
          p.y = -30;
          p.x = Math.random() * w;
        }
        if (p.x < -30) p.x = w + 30;
        if (p.x > w + 30) p.x = -30;
        bgCtx.save();
        bgCtx.translate(p.x, p.y);
        bgCtx.rotate(p.rot);
        bgCtx.globalAlpha = p.alpha;
        drawLeaf(bgCtx, p.size, p.color);
        bgCtx.restore();
      }
    } else if (theme === 'girly') {
      for (const p of bgParticles) {
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(p.phase) * 8) * dt;
        p.phase += dt * 1.2;
        p.rot += p.vrot * dt;
        if (p.y > h + 25) {
          p.y = -25;
          p.x = Math.random() * w * 0.85;
        }
        if (p.x > w + 25) p.x = -25;
        bgCtx.save();
        bgCtx.translate(p.x, p.y);
        bgCtx.rotate(p.rot);
        bgCtx.globalAlpha = p.alpha;
        if (p.isLeaf) drawLeaf(bgCtx, p.size, p.color);
        else drawSakuraPetal(bgCtx, p.size, p.color);
        bgCtx.restore();
      }
    } else if (theme === 'fairground') {
      for (const p of bgParticles) {
        p.y += p.vy * dt;
        p.x += p.vx * dt;
        p.phase += dt * 2.1;
        p.rot += p.vrot * dt;
        if (p.y > h + 25) {
          p.y = -20;
          p.x = Math.random() * w;
        }
        if (p.x < -20) p.x = w + 20;
        if (p.x > w + 20) p.x = -20;
        const twinkle = 0.6 + 0.4 * Math.sin(p.phase);
        bgCtx.save();
        bgCtx.translate(p.x, p.y);
        bgCtx.rotate(p.rot);
        bgCtx.globalAlpha = p.alpha * twinkle;
        if (p.kind === 0) {
          bgCtx.fillStyle = p.color;
          bgCtx.beginPath();
          bgCtx.arc(0, 0, p.size * 1.4, 0, Math.PI * 2);
          bgCtx.fill();
        } else if (p.kind === 1) {
          drawStar(bgCtx, p.size * 1.2, p.color);
        } else {
          bgCtx.fillStyle = p.color;
          bgCtx.fillRect(-p.size * 0.8, -p.size * 0.35, p.size * 1.6, p.size * 0.7);
        }
        bgCtx.restore();
      }
    } else {
      // dark (Obscur)
      for (const p of bgParticles) {
        p.y += p.vy * dt;
        p.x += p.vx * dt;
        p.phase += dt * 1.7;
        if (p.y < -10) {
          p.y = h + 10;
          p.x = Math.random() * w;
        }
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        const twinkle = 0.45 + 0.55 * Math.sin(p.phase);
        bgCtx.save();
        bgCtx.globalAlpha = p.alpha * twinkle;
        bgCtx.fillStyle = p.color;
        bgCtx.beginPath();
        bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        bgCtx.fill();
        bgCtx.restore();
      }
    }

    // Reward confetti burst overlay
    if (burstParticles.length > 0) {
      for (let i = burstParticles.length - 1; i >= 0; i--) {
        const b = burstParticles[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vy += 260 * dt;
        b.rot += b.vrot * dt;
        b.life -= dt;
        if (b.life <= 0) {
          burstParticles.splice(i, 1);
          continue;
        }
        bgCtx.save();
        bgCtx.translate(b.x, b.y);
        bgCtx.rotate(b.rot);
        bgCtx.globalAlpha = Math.max(0, Math.min(1, b.life / b.maxLife));
        bgCtx.fillStyle = b.color;
        if (b.isCoin) {
          bgCtx.beginPath();
          bgCtx.arc(0, 0, b.size, 0, Math.PI * 2);
          bgCtx.fill();
          bgCtx.fillStyle = '#FFF';
          bgCtx.font = 'bold ' + Math.round(b.size * 1.2) + 'px sans-serif';
          bgCtx.textAlign = 'center';
          bgCtx.textBaseline = 'middle';
          bgCtx.fillText('€', 0, 1);
        } else {
          bgCtx.fillRect(-b.size, -b.size * 0.45, b.size * 2, b.size * 0.9);
        }
        bgCtx.restore();
      }
    }
  }

  // ==========================================================================
  // ACTIVE ENVELOPE CARD INTERIOR CANVAS (Pile 3D & Carrousel)
  // ==========================================================================
  function classifyCardKind(el) {
    const key = String(el.dataset.walletKey || '').toLowerCase();
    const txt = (el.textContent || '').toLowerCase();
    if (key.includes('crypto') || txt.includes('crypto') || txt.includes('bitcoin')) return 'crypto';
    if (key.includes('immo') || txt.includes('immobilier') || txt.includes('maison')) return 'immo';
    if (key.includes('pea') || key.includes('cto') || txt.includes('bourse') || txt.includes('actions')) return 'bourse';
    if (key.includes('livret') || txt.includes('livret') || txt.includes('épargne') || txt.includes('epargne')) return 'livret';
    if (key.includes('assurance') || txt.includes('assurance-vie') || txt.includes('assurance vie')) return 'assurance';
    if (key.includes('oblig') || key.includes('crowd') || txt.includes('obligation') || txt.includes('crowdlending')) return 'obligations';
    if (key.includes('courant') || txt.includes('compte courant')) return 'courant';
    return 'global';
  }

  function findActiveWalletCard() {
    const cards = Array.from(document.querySelectorAll('.min-wallet-card[data-wallet-key]'));
    if (!cards.length) return null;
    // Prefer explicitly active card in Pile 3D or active key
    const activeByClass = cards.find((c) => c.classList.contains('is-front') || c.classList.contains('active'));
    if (activeByClass && activeByClass.offsetParent !== null) return activeByClass;

    // Fallback: match global mobileActiveWalletCard if available
    if (typeof window.mobileActiveWalletCard === 'string') {
      const byKey = cards.find((c) => c.dataset.walletKey === window.mobileActiveWalletCard && c.offsetParent !== null);
      if (byKey) return byKey;
    }

    // Fallback: highest z-index visible card
    let best = null;
    let bestZ = -999;
    cards.forEach((c) => {
      if (c.offsetParent === null || c.dataset.walletKey === '__add__') return;
      const z = parseInt(window.getComputedStyle(c).zIndex, 10) || 0;
      if (z >= bestZ) {
        bestZ = z;
        best = c;
      }
    });
    return best;
  }

  function detachCardCanvas() {
    if (cardCanvas && cardCanvas.parentNode) {
      cardCanvas.parentNode.removeChild(cardCanvas);
    }
    cardCanvas = null;
    cardCtx = null;
    activeCardEl = null;
  }

  function initCardParticles(kind, w, h) {
    cardParticles = [];
    cardPhase = 0;
    if (kind === 'crypto') {
      const symbols = ['₿', '₿', '₿', 'Ξ', '◎'];
      for (let i = 0; i < 12; i++) {
        cardParticles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 10 + Math.random() * 8,
          vy: 18 + Math.random() * 24,
          vx: (Math.random() - 0.5) * 10,
          rot: (Math.random() - 0.5) * 0.5,
          sym: symbols[i % symbols.length],
          alpha: 0.16 + Math.random() * 0.18
        });
      }
    } else if (kind === 'immo') {
      // Twinkling windows on subtle skyline
      for (let i = 0; i < 16; i++) {
        cardParticles.push({
          x: 16 + (i % 8) * ((w - 32) / 8) + Math.random() * 10,
          y: h - 18 - Math.floor(i / 8) * 14 - Math.random() * 16,
          phase: Math.random() * Math.PI * 2,
          speed: 0.8 + Math.random() * 1.4
        });
      }
    } else if (kind === 'livret') {
      for (let i = 0; i < 9; i++) {
        cardParticles.push({
          x: 20 + Math.random() * (w - 40),
          y: Math.random() * h,
          vy: 26 + Math.random() * 22,
          ripple: 0,
          alpha: 0.18 + Math.random() * 0.18
        });
      }
    } else if (kind === 'courant') {
      for (let i = 0; i < 14; i++) {
        cardParticles.push({
          x: Math.random() * w,
          y: 20 + Math.random() * (h - 40),
          vx: 28 + Math.random() * 34,
          r: 2 + Math.random() * 2.5,
          alpha: 0.16 + Math.random() * 0.2
        });
      }
    } else {
      // global / bourse / assurance / obligations
      for (let i = 0; i < 12; i++) {
        cardParticles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 2 + Math.random() * 3.5,
          vy: (cardNegative ? 1 : -1) * (10 + Math.random() * 16),
          phase: Math.random() * Math.PI * 2,
          alpha: 0.16 + Math.random() * 0.22
        });
      }
    }
  }

  function syncActiveCardCanvas() {
    const target = findActiveWalletCard();
    if (!target) {
      detachCardCanvas();
      return;
    }
    const key = String(target.dataset.walletKey || '');
    if (target !== activeCardEl || !cardCanvas || !target.contains(cardCanvas)) {
      detachCardCanvas();
      activeCardEl = target;
      cardKind = classifyCardKind(target);
      cardNegative = /-\d+[,.]\d+\s*%/.test(target.textContent || '');

      cardCanvas = document.createElement('canvas');
      cardCanvas.className = 'pf-card-fx-canvas';
      cardCanvas.setAttribute('aria-hidden', 'true');
      target.insertBefore(cardCanvas, target.firstChild);
      cardCtx = cardCanvas.getContext('2d');

      const rect = target.getBoundingClientRect();
      const w = Math.max(240, rect.width || 320);
      const h = Math.max(150, rect.height || 190);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      cardCanvas.width = Math.floor(w * dpr);
      cardCanvas.height = Math.floor(h * dpr);
      cardCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initCardParticles(cardKind, w, h);

      // Holographic sheen sweep on card switch
      if (key && key !== lastCardKey) {
        lastCardKey = key;
        target.classList.remove('pf-holo-sweep');
        void target.offsetWidth;
        target.classList.add('pf-holo-sweep');
      }
    }
  }

  function renderCardFrame(dt) {
    syncActiveCardCanvas();
    if (!cardCtx || !cardCanvas || !activeCardEl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = cardCanvas.width / dpr;
    const h = cardCanvas.height / dpr;
    cardCtx.clearRect(0, 0, w, h);
    cardPhase += dt;

    if (cardKind === 'crypto') {
      for (const p of cardParticles) {
        p.y += p.vy * dt;
        p.x += p.vx * dt;
        if (p.y > h + 16) {
          p.y = -16;
          p.x = Math.random() * w;
        }
        if (p.x < -16) p.x = w + 16;
        if (p.x > w + 16) p.x = -16;
        cardCtx.save();
        cardCtx.translate(p.x, p.y);
        cardCtx.rotate(p.rot);
        cardCtx.globalAlpha = p.alpha;
        cardCtx.strokeStyle = 'rgba(255,255,255,0.75)';
        cardCtx.fillStyle = 'rgba(255,255,255,0.12)';
        cardCtx.lineWidth = 1.2;
        cardCtx.beginPath();
        cardCtx.arc(0, 0, p.r, 0, Math.PI * 2);
        cardCtx.fill();
        cardCtx.stroke();
        cardCtx.fillStyle = '#FFFFFF';
        cardCtx.font = 'bold ' + Math.round(p.r * 1.1) + 'px sans-serif';
        cardCtx.textAlign = 'center';
        cardCtx.textBaseline = 'middle';
        cardCtx.fillText(p.sym, 0, 1);
        cardCtx.restore();
      }
    } else if (cardKind === 'bourse') {
      // Animated glowing market curve
      cardCtx.save();
      cardCtx.strokeStyle = 'rgba(255,255,255,0.22)';
      cardCtx.lineWidth = 2;
      cardCtx.beginPath();
      for (let x = 0; x <= w; x += 12) {
        const y = h * 0.62 - Math.sin(x * 0.03 + cardPhase * 1.6) * 14 - Math.cos(x * 0.015 - cardPhase) * 10 - (x / w) * 24;
        if (x === 0) cardCtx.moveTo(x, y);
        else cardCtx.lineTo(x, y);
      }
      cardCtx.stroke();
      cardCtx.restore();
    } else if (cardKind === 'immo') {
      // Subtle twinkling windows
      for (const p of cardParticles) {
        p.phase += dt * p.speed;
        const a = 0.08 + 0.22 * (0.5 + 0.5 * Math.sin(p.phase));
        cardCtx.fillStyle = 'rgba(255, 250, 220, ' + a.toFixed(2) + ')';
        cardCtx.fillRect(p.x, p.y, 7, 9);
      }
    } else if (cardKind === 'livret') {
      for (const p of cardParticles) {
        p.y += p.vy * dt;
        if (p.y > h - 18) {
          p.y = -10;
          p.x = 20 + Math.random() * (w - 40);
          p.ripple = 1;
        }
        cardCtx.save();
        cardCtx.globalAlpha = p.alpha;
        cardCtx.fillStyle = '#FFFFFF';
        cardCtx.beginPath();
        cardCtx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        cardCtx.fill();
        if (p.ripple > 0) {
          p.ripple = Math.max(0, p.ripple - dt * 1.5);
          const rr = (1 - p.ripple) * 18;
          cardCtx.strokeStyle = 'rgba(255,255,255,' + (p.ripple * 0.35).toFixed(2) + ')';
          cardCtx.lineWidth = 1.2;
          cardCtx.beginPath();
          cardCtx.ellipse(p.x, h - 16, rr, rr * 0.35, 0, 0, Math.PI * 2);
          cardCtx.stroke();
        }
        cardCtx.restore();
      }
    } else if (cardKind === 'assurance') {
      // Serene aurora wave
      cardCtx.save();
      const grad = cardCtx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, 'rgba(255,255,255,0.02)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.16)');
      grad.addColorStop(1, 'rgba(255,255,255,0.02)');
      cardCtx.fillStyle = grad;
      cardCtx.beginPath();
      cardCtx.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) {
        const y = h * 0.55 + Math.sin(x * 0.02 + cardPhase * 1.1) * 16;
        cardCtx.lineTo(x, y);
      }
      cardCtx.lineTo(w, h);
      cardCtx.closePath();
      cardCtx.fill();
      cardCtx.restore();
    } else if (cardKind === 'obligations') {
      // Rotating geometric rings
      cardCtx.save();
      cardCtx.translate(w - 52, h - 42);
      cardCtx.rotate(cardPhase * 0.5);
      cardCtx.strokeStyle = 'rgba(255,255,255,0.18)';
      cardCtx.lineWidth = 2;
      cardCtx.setLineDash([8, 6]);
      cardCtx.beginPath();
      cardCtx.arc(0, 0, 34, 0, Math.PI * 2);
      cardCtx.stroke();
      cardCtx.rotate(-cardPhase * 1.1);
      cardCtx.beginPath();
      cardCtx.arc(0, 0, 20, 0, Math.PI * 2);
      cardCtx.stroke();
      cardCtx.restore();
    } else if (cardKind === 'courant') {
      for (const p of cardParticles) {
        p.x += p.vx * dt;
        if (p.x > w + 10) {
          p.x = -10;
          p.y = 20 + Math.random() * (h - 40);
        }
        cardCtx.save();
        cardCtx.globalAlpha = p.alpha;
        cardCtx.fillStyle = '#FFFFFF';
        cardCtx.beginPath();
        cardCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        cardCtx.fill();
        cardCtx.restore();
      }
    } else {
      // Global / default sparkles with performance weather
      for (const p of cardParticles) {
        p.y += p.vy * dt;
        p.phase += dt * 1.8;
        if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
        if (p.y > h + 10) { p.y = -10; p.x = Math.random() * w; }
        cardCtx.save();
        cardCtx.globalAlpha = p.alpha * (0.5 + 0.5 * Math.sin(p.phase));
        cardCtx.fillStyle = '#FFFFFF';
        cardCtx.beginPath();
        cardCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        cardCtx.fill();
        cardCtx.restore();
      }
    }
  }

  function tick(ts) {
    if (!isEnabled) {
      rafId = null;
      return;
    }
    rafId = window.requestAnimationFrame(tick);

    if (document.hidden || isWebGLTabActive()) {
      lastTime = ts;
      if (bgCanvas) bgCanvas.style.opacity = '0';
      return;
    }
    if (bgCanvas) bgCanvas.style.opacity = '1';

    const dt = lastTime ? Math.min(0.05, (ts - lastTime) / 1000) : 0.016;
    lastTime = ts;
    renderBgFrame(dt);
    renderCardFrame(dt);
  }

  function startEngine() {
    ensureBgCanvas();
    initBgParticles(detectTheme());
    bgCanvas.style.display = 'block';
    lastTime = 0;
    if (!rafId) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function stopEngine() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (bgCanvas) {
      bgCanvas.style.display = 'none';
      if (bgCtx) bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
    }
    detachCardCanvas();
    burstParticles = [];
  }

  window.pfTriggerRewardBurst = function (originX, originY) {
    if (!isEnabled) return;
    ensureBgCanvas();
    const cx = typeof originX === 'number' ? originX : window.innerWidth / 2;
    const cy = typeof originY === 'number' ? originY : window.innerHeight * 0.22;
    const colors = ['#10B981', '#F59E0B', '#38BDF8', '#EC4899', '#A855F7', '#FACC15'];
    for (let i = 0; i < 24; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 190;
      const life = 0.8 + Math.random() * 0.7;
      burstParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        size: 4 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 6,
        color: colors[i % colors.length],
        isCoin: i % 4 === 0,
        life,
        maxLife: life
      });
    }
  };

  window.toggleAmbientAnimations = function () {
    isEnabled = !isEnabled;
    try {
      localStorage.setItem(STORAGE_KEY, isEnabled ? 'on' : 'off');
    } catch (_) {}
    updateToggleButtonsUI();
    if (isEnabled) {
      startEngine();
      window.pfTriggerRewardBurst();
      if (typeof showToast === 'function') {
        showToast('✨ Animations d\'ambiance activées !');
      }
    } else {
      stopEngine();
      if (typeof showToast === 'function') {
        showToast('Animations d\'ambiance désactivées');
      }
    }
  };

  // Watch theme changes on <html>
  const themeObserver = new MutationObserver(() => {
    if (isEnabled) {
      const t = detectTheme();
      if (t !== currentTheme) initBgParticles(t);
    }
  });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  document.addEventListener('DOMContentLoaded', () => {
    updateToggleButtonsUI();
    if (isEnabled) {
      startEngine();
    }
  });
})();
