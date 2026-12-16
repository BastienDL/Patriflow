/* ============================================================================
   PatriFlow v14.2.3 — Moteur d'Animations Ambiantes & Gamification (ambient_fx.js)
   - Bouton ON/OFF dans le header (OFF par défaut, sauvegardé en localStorage)
   - Canvas d'arrière-plan adaptatif sur les 5 thèmes (Obscur, Lagoon, Jungle, Fête Foraine, Girly)
   - 10 animations thématiques pour les cartes d'actifs (auto, aucune, ou choix libre par enveloppe) :
       1. crypto      : Pluie de Crypto (₿ / Ξ / ◎)
       2. bourse      : Courbe Boursière Saccadée (flèche 📈 en paliers/dents de scie)
       3. cadenas     : Cadenas Sécurisés (🔓 qui se referme en 🔐 avec éclat)
       4. immo        : Briques & Clés Immo (maisons/briques + 🔑 & +€ loyers)
       5. billets     : Pluie de Billets & Pièces (💶 en planant + pièces €)
       6. dividendes  : Fontaine de Dividendes (pièces d'or jaillissantes)
       7. boule_neige : Intérêts Composés / Boule de Neige (croissance continue)
       8. radar       : Radar & Boucliers (onde radar + 🛡️ lumineux)
       9. fusee       : Fusée / To The Moon (🚀 en diagonale + traînée d'étoiles)
      10. lingots     : Lingots & Diamants (💎 scintillants + reflets or)
   - Portefeuille Accueil Ultra-Holographique réactif (gyroscope / pointer / balayage auto)
   - Pause automatique sur les onglets WebGL (3D / Quartier) et en arrière-plan
   ============================================================================ */
(function () {
  'use strict';

  const STORAGE_KEY = 'patriflow_ambient_fx_v1';
  let isEnabled = true;
  try {
    const savedFx = localStorage.getItem(STORAGE_KEY);
    isEnabled = savedFx === null ? true : savedFx === 'on';
  } catch (_) {
    isEnabled = true;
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
  let cardKind = 'none';
  let cardParticles = [];
  let cardPhase = 0;
  let cardExtra = {};

  // Holo tilt state for home portfolio card
  let holoTargetX = 50;
  let holoTargetY = 50;
  let holoCurX = 50;
  let holoCurY = 50;
  let holoAutoPhase = 0;
  let holoUserActiveUntil = 0;

  function detectTheme() {
    const cl = document.documentElement.classList;
    if (cl.contains('jungle')) return 'jungle';
    if (cl.contains('girly')) return 'girly';
    if (cl.contains('lagoon')) return 'lagoon';
    if (cl.contains('fairground')) return 'fairground';
    if (cl.contains('junior_boy')) return 'junior_boy';
    if (cl.contains('junior_girl')) return 'junior_girl';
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

    if (theme === 'junior_boy' || theme === 'junior_girl') {
      const count = isMobile ? 14 : 22;
      const icons = theme === 'junior_boy'
        ? ['🎮', '⚽', '🏀', '🚀', '🧩', '⭐', '🕹️']
        : ['🧸', '🎮', '🦄', '🎈', '🎀', '✨', '⭐'];
      for (let i = 0; i < count; i++) {
        bgParticles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          size: 16 + Math.random() * 12,
          vy: -10 - Math.random() * 14,
          vx: -6 + Math.random() * 12,
          swayAmp: 10 + Math.random() * 16,
          swayFreq: 0.7 + Math.random() * 0.9,
          phase: Math.random() * Math.PI * 2,
          rot: -0.25 + Math.random() * 0.5,
          vrot: -0.3 + Math.random() * 0.6,
          alpha: 0.22 + Math.random() * 0.20,
          emoji: icons[i % icons.length]
        });
      }
      return;
    }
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
          alpha: 0.20 + Math.random() * 0.18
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
          alpha: 0.24 + Math.random() * 0.22
        });
      }
    } else if (theme === 'lagoon') {
      const count = isMobile ? 20 : 30;
      for (let i = 0; i < count; i++) {
        bgParticles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 2.5 + Math.random() * 6,
          vy: -(16 + Math.random() * 26),
          phase: Math.random() * Math.PI * 2,
          alpha: 0.18 + Math.random() * 0.22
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
          kind: i % 3,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 1.5,
          color: colors[i % colors.length],
          alpha: 0.18 + Math.random() * 0.24
        });
      }
    } else {
      const count = isMobile ? 26 : 42;
      for (let i = 0; i < count; i++) {
        bgParticles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1 + Math.random() * 2.2,
          vy: -(4 + Math.random() * 9),
          vx: (Math.random() - 0.5) * 4,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.18 + Math.random() * 0.35,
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

    wavePhase += dt * 1.15;

    if (theme === 'lagoon') {
      const rows = 9;
      for (let r = 0; r < rows; r++) {
        const yBase = (h / (rows + 1)) * (r + 1);
        const dir = r % 2 === 0 ? 1 : -1;
        const speed = (0.75 + (r % 3) * 0.25) * dir;
        const amp = 10 + (r % 3) * 4;
        const freq = 0.012 + (r % 2) * 0.004;

        bgCtx.beginPath();
        for (let x = 0; x <= w; x += 16) {
          const y = yBase + Math.sin(x * freq + wavePhase * speed + r * 1.1) * amp;
          if (x === 0) bgCtx.moveTo(x, y);
          else bgCtx.lineTo(x, y);
        }
        bgCtx.strokeStyle = r % 2 === 0 ? 'rgba(2, 132, 199, 0.16)' : 'rgba(14, 165, 233, 0.14)';
        bgCtx.lineWidth = 2.4;
        bgCtx.lineCap = 'round';
        bgCtx.stroke();
      }

      [
        { amp: 14, freq: 0.009, speed: 1.1, yBase: h * 0.78, color: 'rgba(14, 165, 233, 0.08)' },
        { amp: 18, freq: 0.007, speed: -0.85, yBase: h * 0.86, color: 'rgba(20, 184, 166, 0.09)' }
      ].forEach((wc) => {
        bgCtx.beginPath();
        bgCtx.moveTo(0, h);
        for (let x = 0; x <= w; x += 20) {
          const y = wc.yBase + Math.sin(x * wc.freq + wavePhase * wc.speed) * wc.amp;
          bgCtx.lineTo(x, y);
        }
        bgCtx.lineTo(w, h);
        bgCtx.closePath();
        bgCtx.fillStyle = wc.color;
        bgCtx.fill();
      });

      for (const p of bgParticles) {
        p.y += p.vy * dt;
        p.phase += dt * 1.6;
        const bx = p.x + Math.sin(p.phase) * 10;
        if (p.y < -20) {
          p.y = h + 20;
          p.x = Math.random() * w;
        }
        bgCtx.save();
        bgCtx.globalAlpha = p.alpha;
        bgCtx.strokeStyle = '#0284C7';
        bgCtx.fillStyle = 'rgba(186, 230, 253, 0.30)';
        bgCtx.lineWidth = 1.2;
        bgCtx.beginPath();
        bgCtx.arc(bx, p.y, p.r, 0, Math.PI * 2);
        bgCtx.fill();
        bgCtx.stroke();
        bgCtx.restore();
      }
    } else if (theme === 'junior_boy' || theme === 'junior_girl') {
      for (const p of bgParticles) {
        p.y += p.vy * dt;
        p.phase += dt * p.swayFreq;
        p.x += (p.vx + Math.sin(p.phase) * p.swayAmp * 0.35) * dt;
        p.rot += p.vrot * dt;
        if (p.y < -36) { p.y = h + 36; p.x = Math.random() * w; }
        if (p.x < -36) p.x = w + 36;
        if (p.x > w + 36) p.x = -36;
        bgCtx.save();
        bgCtx.globalAlpha = p.alpha;
        bgCtx.translate(p.x, p.y);
        bgCtx.rotate(p.rot);
        bgCtx.font = `${Math.round(p.size)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        bgCtx.textAlign = 'center';
        bgCtx.textBaseline = 'middle';
        bgCtx.fillText(p.emoji || '⭐', 0, 0);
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
  // 10 THEMATIC ANIMATIONS FOR ACTIVE ASSET CARD (Pile 3D & Carrousel)
  // ==========================================================================
  const VALID_CARD_ANIMS = new Set([
    'crypto', 'bourse', 'cadenas', 'immo', 'billets',
    'dividendes', 'boule_neige', 'radar', 'fusee', 'lingots', 'none'
  ]);

  function classifyCardKind(el) {
    const explicit = String(el.dataset.cardAnim || '').trim().toLowerCase();
    if (explicit && explicit !== 'auto' && VALID_CARD_ANIMS.has(explicit)) {
      return explicit;
    }
    const key = String(el.dataset.walletKey || '').toLowerCase();
    const txt = (el.textContent || '').toLowerCase();
    if (key === 'all') return 'lingots';
    if (key.includes('crypto') || txt.includes('crypto') || txt.includes('bitcoin')) return 'crypto';
    if (key.includes('immo') || txt.includes('immobilier') || txt.includes('loyers')) return 'immo';
    if (key.includes('pea') || key.includes('cto') || txt.includes('bourse') || txt.includes('actions')) return 'bourse';
    if (key.includes('livret') || txt.includes('livret') || txt.includes('épargne') || txt.includes('epargne')) return 'cadenas';
    if (key.includes('assurance') || key.includes('per') || txt.includes('assurance-vie') || txt.includes('assurance vie')) return 'boule_neige';
    if (key.includes('crowd') || key.includes('oblig') || txt.includes('crowdlending') || txt.includes('obligation')) return 'dividendes';
    if (key.includes('courant') || txt.includes('compte courant')) return 'billets';
    if (txt.includes('or') || txt.includes('gold')) return 'lingots';
    return 'bourse';
  }

  function findActiveWalletCard() {
    const stackStage = document.getElementById('min-wallet-stack-stage');
    if (stackStage && stackStage.offsetParent !== null) {
      const stackCards = Array.from(stackStage.querySelectorAll('.min-stack-card[data-wallet-key]'));
      const front = stackCards.find((c) => c.style.zIndex === '40' && c.style.opacity !== '0');
      if (front) return front;
    }

    const carCards = Array.from(document.querySelectorAll('.min-wallet-card[data-wallet-key]')).filter(
      (c) => c.offsetParent !== null && c.dataset.walletKey !== '__add__'
    );
    if (carCards.length) {
      const cx = window.innerWidth / 2;
      let best = null;
      let bestDist = Infinity;
      carCards.forEach((c) => {
        const r = c.getBoundingClientRect();
        if (r.width < 100 || r.height < 80) return;
        const dist = Math.abs((r.left + r.width / 2) - cx);
        if (dist < bestDist) {
          bestDist = dist;
          best = c;
        }
      });
      if (best) return best;
    }
    return null;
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
    cardExtra = {};

    if (kind === 'crypto') {
      const symbols = ['₿', '₿', '₿', 'Ξ', '◎'];
      for (let i = 0; i < 12; i++) {
        cardParticles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 10 + Math.random() * 7,
          vy: 20 + Math.random() * 24,
          vx: (Math.random() - 0.5) * 10,
          rot: (Math.random() - 0.5) * 0.45,
          sym: symbols[i % symbols.length],
          alpha: 0.24 + Math.random() * 0.20
        });
      }
    } else if (kind === 'bourse') {
      // Jagged climbing stock arrow path (saccadé)
      const pts = [];
      const steps = 11;
      let y = h * 0.84;
      for (let i = 0; i <= steps; i++) {
        const x = 18 + (i / steps) * (w - 38);
        if (i > 0) {
          const dip = (i % 3 === 2) ? 14 : -(12 + (i % 2) * 10);
          y = Math.max(24, Math.min(h - 24, y + dip));
        }
        pts.push({ x, y });
      }
      cardExtra = { pts, progress: 0, pauseTimer: 0 };
    } else if (kind === 'cadenas') {
      // 5 padlocks cycling: open -> snap shut -> sparkle -> fade -> relocate
      for (let i = 0; i < 5; i++) {
        cardParticles.push({
          x: 34 + (i * (w - 68) / 4) + (Math.random() - 0.5) * 18,
          y: 34 + Math.random() * (h - 72),
          cycle: (i / 5) * 3.8,
          dur: 3.8,
          size: 13 + Math.random() * 5
        });
      }
    } else if (kind === 'immo') {
      // Rising keys + "+€" rent tags + subtle stacking bricks at bottom
      for (let i = 0; i < 9; i++) {
        cardParticles.push({
          x: 24 + Math.random() * (w - 48),
          y: Math.random() * h,
          vy: -(16 + Math.random() * 18),
          isKey: i % 2 === 0,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.26 + Math.random() * 0.22
        });
      }
      cardExtra = { brickCount: 0, brickTimer: 0 };
    } else if (kind === 'billets') {
      for (let i = 0; i < 10; i++) {
        const isCoin = i % 3 === 0;
        cardParticles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vy: isCoin ? (26 + Math.random() * 18) : (14 + Math.random() * 14),
          phase: Math.random() * Math.PI * 2,
          rot: (Math.random() - 0.5) * 0.6,
          isCoin,
          size: isCoin ? (8 + Math.random() * 4) : (16 + Math.random() * 6),
          alpha: 0.24 + Math.random() * 0.22
        });
      }
    } else if (kind === 'dividendes') {
      // Golden coin fountain erupting gently from bottom center/sides
      for (let i = 0; i < 12; i++) {
        cardParticles.push({
          x: w * (0.25 + Math.random() * 0.5),
          y: h + Math.random() * 40,
          vx: (Math.random() - 0.5) * 58,
          vy: -(105 + Math.random() * 65),
          r: 7 + Math.random() * 4,
          delay: i * 0.25,
          alpha: 0.30 + Math.random() * 0.22
        });
      }
    } else if (kind === 'boule_neige') {
      // Snowballs rolling left-to-right growing in radius (compound interest)
      for (let i = 0; i < 4; i++) {
        cardParticles.push({
          t: i * 0.25,
          yBase: h * (0.30 + i * 0.18),
          speed: 0.16 + (i % 2) * 0.05
        });
      }
    } else if (kind === 'radar') {
      // Radar sweep + 5 shields that light up when beam passes
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + 0.4;
        const dist = 36 + (i % 2) * 28;
        cardParticles.push({
          ang,
          x: w * 0.72 + Math.cos(ang) * dist,
          y: h * 0.52 + Math.sin(ang) * dist * 0.72,
          glow: 0
        });
      }
      cardExtra = { angle: 0 };
    } else if (kind === 'fusee') {
      for (let i = 0; i < 3; i++) {
        cardParticles.push({
          t: i / 3,
          speed: 0.22 + i * 0.05,
          offsetY: (i - 1) * 38
        });
      }
    } else if (kind === 'lingots') {
      // Sparkling diamonds + golden bars
      for (let i = 0; i < 10; i++) {
        cardParticles.push({
          x: 22 + Math.random() * (w - 44),
          y: 22 + Math.random() * (h - 44),
          size: 7 + Math.random() * 7,
          phase: Math.random() * Math.PI * 2,
          speed: 1.6 + Math.random() * 1.4,
          isBar: i % 3 === 0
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
    const desiredKind = classifyCardKind(target);
    if (desiredKind === 'none') {
      detachCardCanvas();
      activeCardEl = target;
      cardKind = 'none';
      return;
    }
    if (target !== activeCardEl || desiredKind !== cardKind || !cardCanvas || !target.contains(cardCanvas)) {
      detachCardCanvas();
      activeCardEl = target;
      cardKind = desiredKind;

      cardCanvas = document.createElement('canvas');
      cardCanvas.className = 'pf-card-fx-canvas';
      cardCanvas.setAttribute('aria-hidden', 'true');
      target.appendChild(cardCanvas);
      cardCtx = cardCanvas.getContext('2d');

      const rect = target.getBoundingClientRect();
      const w = Math.max(240, rect.width || 320);
      const h = Math.max(150, rect.height || 195);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      cardCanvas.width = Math.floor(w * dpr);
      cardCanvas.height = Math.floor(h * dpr);
      cardCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initCardParticles(cardKind, w, h);
    }
  }

  function drawPadlock(ctx, x, y, size, locked, flashAlpha) {
    ctx.save();
    ctx.translate(x, y);
    const bw = size * 1.25;
    const bh = size * 0.95;

    // Shackle
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    if (locked) {
      ctx.arc(0, -bh * 0.45, bw * 0.32, Math.PI, 0, false);
      ctx.lineTo(bw * 0.32, -bh * 0.25);
    } else {
      ctx.arc(-bw * 0.14, -bh * 0.68, bw * 0.32, Math.PI, -0.25, false);
    }
    ctx.stroke();

    // Body
    ctx.fillStyle = locked ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.14)';
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh * 0.3, bw, bh, 4);
    ctx.fill();
    ctx.stroke();

    // Keyhole
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, bh * 0.12, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Lock-in sparkle burst
    if (flashAlpha > 0.02) {
      ctx.strokeStyle = 'rgba(254, 240, 138, ' + flashAlpha.toFixed(2) + ')';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (bw * 0.72), Math.sin(a) * (bw * 0.72));
        ctx.lineTo(Math.cos(a) * (bw * 1.08), Math.sin(a) * (bw * 1.08));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawKeyIcon(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.45);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-s * 0.45, 0, s * 0.32, 0, Math.PI * 2);
    ctx.moveTo(-s * 0.12, 0);
    ctx.lineTo(s * 0.75, 0);
    ctx.moveTo(s * 0.42, 0);
    ctx.lineTo(s * 0.42, s * 0.28);
    ctx.moveTo(s * 0.68, 0);
    ctx.lineTo(s * 0.68, s * 0.25);
    ctx.stroke();
    ctx.restore();
  }

  function drawShieldIcon(ctx, x, y, s, glow) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(255,255,255,' + (0.14 + glow * 0.45).toFixed(2) + ')';
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 + glow * 0.65).toFixed(2) + ')';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.8, -s * 0.55);
    ctx.lineTo(s * 0.65, s * 0.35);
    ctx.lineTo(0, s);
    ctx.lineTo(-s * 0.65, s * 0.35);
    ctx.lineTo(-s * 0.8, -s * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function renderCardFrame(dt) {
    syncActiveCardCanvas();
    if (!cardCtx || !cardCanvas || !activeCardEl || cardKind === 'none') return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = cardCanvas.width / dpr;
    const h = cardCanvas.height / dpr;
    cardCtx.clearRect(0, 0, w, h);
    cardPhase += dt;

    if (cardKind === 'crypto') {
      for (const p of cardParticles) {
        p.y += p.vy * dt;
        p.x += p.vx * dt;
        if (p.y > h + 16) { p.y = -16; p.x = Math.random() * w; }
        if (p.x < -16) p.x = w + 16;
        if (p.x > w + 16) p.x = -16;
        cardCtx.save();
        cardCtx.translate(p.x, p.y);
        cardCtx.rotate(p.rot);
        cardCtx.globalAlpha = p.alpha;
        cardCtx.strokeStyle = 'rgba(255,255,255,0.88)';
        cardCtx.fillStyle = 'rgba(255,255,255,0.14)';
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
      // Stepped / jerky climbing arrow (saccadé)
      const pts = cardExtra.pts || [];
      if (pts.length > 1) {
        if (cardExtra.pauseTimer > 0) {
          cardExtra.pauseTimer -= dt;
          if (cardExtra.pauseTimer <= 0) cardExtra.progress = 0;
        } else {
          // Jerky tick progression (stepped speed burst)
          const pulse = (Math.sin(cardPhase * 11) > 0.1) ? 2.4 : 0.45;
          cardExtra.progress += dt * pulse;
          if (cardExtra.progress >= pts.length - 1) {
            cardExtra.progress = pts.length - 1;
            cardExtra.pauseTimer = 1.0;
          }
        }
        const maxSeg = Math.floor(cardExtra.progress);
        const frac = cardExtra.progress - maxSeg;
        const fadeOut = cardExtra.pauseTimer > 0 ? Math.min(1, cardExtra.pauseTimer * 1.6) : 1;

        cardCtx.save();
        cardCtx.globalAlpha = 0.42 * fadeOut;
        cardCtx.strokeStyle = '#FFFFFF';
        cardCtx.lineWidth = 2.6;
        cardCtx.lineJoin = 'round';
        cardCtx.lineCap = 'round';
        cardCtx.beginPath();
        cardCtx.moveTo(pts[0].x, pts[0].y);
        let headX = pts[0].x;
        let headY = pts[0].y;
        let prevX = pts[0].x;
        let prevY = pts[0].y;
        for (let i = 1; i <= maxSeg && i < pts.length; i++) {
          cardCtx.lineTo(pts[i].x, pts[i].y);
          prevX = headX; prevY = headY;
          headX = pts[i].x; headY = pts[i].y;
        }
        if (maxSeg < pts.length - 1) {
          const pA = pts[maxSeg];
          const pB = pts[maxSeg + 1];
          prevX = pA.x; prevY = pA.y;
          headX = pA.x + (pB.x - pA.x) * frac;
          headY = pA.y + (pB.y - pA.y) * frac;
          cardCtx.lineTo(headX, headY);
        }
        cardCtx.stroke();

        // Arrowhead + glow at tip
        const ang = Math.atan2(headY - prevY, headX - prevX);
        cardCtx.fillStyle = '#FFFFFF';
        cardCtx.beginPath();
        cardCtx.moveTo(headX + Math.cos(ang) * 7, headY + Math.sin(ang) * 7);
        cardCtx.lineTo(headX + Math.cos(ang + 2.4) * 7, headY + Math.sin(ang + 2.4) * 7);
        cardCtx.lineTo(headX + Math.cos(ang - 2.4) * 7, headY + Math.sin(ang - 2.4) * 7);
        cardCtx.closePath();
        cardCtx.fill();

        cardCtx.beginPath();
        cardCtx.arc(headX, headY, 6, 0, Math.PI * 2);
        cardCtx.fillStyle = 'rgba(255,255,255,0.35)';
        cardCtx.fill();
        cardCtx.restore();
      }
    } else if (cardKind === 'cadenas') {
      for (const p of cardParticles) {
        p.cycle += dt;
        if (p.cycle >= p.dur) {
          p.cycle = 0;
          p.x = 30 + Math.random() * (w - 60);
          p.y = 30 + Math.random() * (h - 60);
        }
        const t = p.cycle / p.dur;
        const locked = t >= 0.42;
        const alpha = t < 0.15 ? (t / 0.15) : (t > 0.82 ? ((1 - t) / 0.18) : 1);
        const flash = (t >= 0.42 && t < 0.62) ? (1 - (t - 0.42) / 0.20) : 0;
        cardCtx.save();
        cardCtx.globalAlpha = 0.42 * Math.max(0, alpha);
        drawPadlock(cardCtx, p.x, p.y, p.size, locked, flash);
        cardCtx.restore();
      }
    } else if (cardKind === 'immo') {
      // Subtle stacking bricks along bottom edge
      cardExtra.brickTimer = (cardExtra.brickTimer || 0) + dt;
      if (cardExtra.brickTimer > 0.55) {
        cardExtra.brickTimer = 0;
        cardExtra.brickCount = ((cardExtra.brickCount || 0) + 1) % 15;
      }
      const cols = 7;
      const bw = (w - 40) / cols;
      cardCtx.save();
      for (let b = 0; b < (cardExtra.brickCount || 0); b++) {
        const row = Math.floor(b / cols);
        const col = b % cols;
        const bx = 20 + col * bw + (row % 2) * (bw * 0.35);
        const by = h - 14 - row * 10;
        cardCtx.fillStyle = 'rgba(255,255,255,0.16)';
        cardCtx.strokeStyle = 'rgba(255,255,255,0.30)';
        cardCtx.lineWidth = 1;
        cardCtx.fillRect(bx, by, bw - 5, 8);
        cardCtx.strokeRect(bx, by, bw - 5, 8);
      }
      cardCtx.restore();

      // Rising keys & "+€" rent tags
      for (const p of cardParticles) {
        p.y += p.vy * dt;
        p.phase += dt * 1.8;
        if (p.y < -18) {
          p.y = h + 14;
          p.x = 26 + Math.random() * (w - 52);
        }
        const rx = p.x + Math.sin(p.phase) * 6;
        cardCtx.save();
        cardCtx.globalAlpha = p.alpha;
        if (p.isKey) {
          drawKeyIcon(cardCtx, rx, p.y, 12);
        } else {
          cardCtx.fillStyle = '#FFFFFF';
          cardCtx.font = 'bold 12px sans-serif';
          cardCtx.textAlign = 'center';
          cardCtx.fillText('+€', rx, p.y);
        }
        cardCtx.restore();
      }
    } else if (cardKind === 'billets') {
      for (const p of cardParticles) {
        p.y += p.vy * dt;
        p.phase += dt * 2.1;
        const bx = p.x + (p.isCoin ? 0 : Math.sin(p.phase) * 14);
        if (p.y > h + 20) { p.y = -20; p.x = Math.random() * w; }
        cardCtx.save();
        cardCtx.translate(bx, p.y);
        cardCtx.rotate(p.isCoin ? 0 : Math.sin(p.phase) * 0.35);
        cardCtx.globalAlpha = p.alpha;
        if (p.isCoin) {
          cardCtx.strokeStyle = 'rgba(255,255,255,0.9)';
          cardCtx.fillStyle = 'rgba(255,255,255,0.16)';
          cardCtx.lineWidth = 1.2;
          cardCtx.beginPath();
          cardCtx.arc(0, 0, p.size, 0, Math.PI * 2);
          cardCtx.fill();
          cardCtx.stroke();
          cardCtx.fillStyle = '#FFFFFF';
          cardCtx.font = 'bold 10px sans-serif';
          cardCtx.textAlign = 'center';
          cardCtx.textBaseline = 'middle';
          cardCtx.fillText('€', 0, 1);
        } else {
          cardCtx.fillStyle = 'rgba(255,255,255,0.16)';
          cardCtx.strokeStyle = 'rgba(255,255,255,0.82)';
          cardCtx.lineWidth = 1.2;
          cardCtx.beginPath();
          cardCtx.roundRect(-p.size, -p.size * 0.52, p.size * 2, p.size * 1.04, 3);
          cardCtx.fill();
          cardCtx.stroke();
          cardCtx.fillStyle = '#FFFFFF';
          cardCtx.font = 'bold 10px sans-serif';
          cardCtx.textAlign = 'center';
          cardCtx.textBaseline = 'middle';
          cardCtx.fillText('€', 0, 0.5);
        }
        cardCtx.restore();
      }
    } else if (cardKind === 'dividendes') {
      for (const p of cardParticles) {
        if (p.delay > 0) { p.delay -= dt; continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 170 * dt;
        if (p.y > h + 20) {
          p.x = w * (0.28 + Math.random() * 0.44);
          p.y = h + 6;
          p.vx = (Math.random() - 0.5) * 68;
          p.vy = -(115 + Math.random() * 65);
        }
        cardCtx.save();
        cardCtx.globalAlpha = p.alpha;
        cardCtx.fillStyle = 'rgba(254, 240, 138, 0.25)';
        cardCtx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        cardCtx.lineWidth = 1.3;
        cardCtx.beginPath();
        cardCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        cardCtx.fill();
        cardCtx.stroke();
        cardCtx.fillStyle = '#FFFFFF';
        cardCtx.font = 'bold ' + Math.round(p.r * 1.1) + 'px sans-serif';
        cardCtx.textAlign = 'center';
        cardCtx.textBaseline = 'middle';
        cardCtx.fillText('€', p.x, p.y + 0.5);
        cardCtx.restore();
      }
    } else if (cardKind === 'boule_neige') {
      for (const p of cardParticles) {
        p.t = (p.t + dt * p.speed) % 1;
        const x = 16 + p.t * (w - 32);
        const y = p.yBase - Math.sin(p.t * Math.PI) * 14;
        const r = 4 + p.t * 16;
        const alpha = p.t > 0.85 ? ((1 - p.t) / 0.15) * 0.34 : 0.34;
        cardCtx.save();
        cardCtx.globalAlpha = Math.max(0, alpha);
        cardCtx.strokeStyle = 'rgba(255,255,255,0.85)';
        cardCtx.fillStyle = 'rgba(255,255,255,0.16)';
        cardCtx.lineWidth = 1.4;
        cardCtx.beginPath();
        cardCtx.arc(x, y, r, 0, Math.PI * 2);
        cardCtx.fill();
        cardCtx.stroke();
        // Inner growth ring
        cardCtx.beginPath();
        cardCtx.arc(x, y, r * 0.52, 0, Math.PI * 2);
        cardCtx.stroke();
        cardCtx.restore();
      }
    } else if (cardKind === 'radar') {
      const cx = w * 0.72;
      const cy = h * 0.52;
      cardExtra.angle = ((cardExtra.angle || 0) + dt * 1.45) % (Math.PI * 2);
      cardCtx.save();
      cardCtx.strokeStyle = 'rgba(255,255,255,0.16)';
      cardCtx.lineWidth = 1.2;
      [26, 52, 78].forEach((rad) => {
        cardCtx.beginPath();
        cardCtx.arc(cx, cy, rad, 0, Math.PI * 2);
        cardCtx.stroke();
      });
      // Sweep wedge
      cardCtx.fillStyle = 'rgba(255,255,255,0.14)';
      cardCtx.beginPath();
      cardCtx.moveTo(cx, cy);
      cardCtx.arc(cx, cy, 80, cardExtra.angle - 0.45, cardExtra.angle);
      cardCtx.closePath();
      cardCtx.fill();
      cardCtx.restore();

      for (const p of cardParticles) {
        let diff = Math.abs(p.ang - cardExtra.angle);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff < 0.25) p.glow = 1;
        else p.glow = Math.max(0, p.glow - dt * 0.9);
        drawShieldIcon(cardCtx, p.x, p.y, 9, p.glow);
      }
    } else if (cardKind === 'fusee') {
      for (const p of cardParticles) {
        p.t = (p.t + dt * p.speed) % 1;
        const x = -20 + p.t * (w + 50);
        const y = h + 15 + p.offsetY - p.t * (h + 45);
        // Dotted star trail
        cardCtx.save();
        for (let s = 1; s <= 5; s++) {
          const st = p.t - s * 0.035;
          if (st < 0) continue;
          const sx = -20 + st * (w + 50);
          const sy = h + 15 + p.offsetY - st * (h + 45);
          cardCtx.globalAlpha = Math.max(0, 0.38 - s * 0.06);
          cardCtx.fillStyle = '#FFFFFF';
          cardCtx.beginPath();
          cardCtx.arc(sx, sy, 3.2 - s * 0.4, 0, Math.PI * 2);
          cardCtx.fill();
        }
        // Rocket body
        cardCtx.translate(x, y);
        cardCtx.rotate(-0.62);
        cardCtx.globalAlpha = 0.46;
        cardCtx.fillStyle = '#FFFFFF';
        cardCtx.beginPath();
        cardCtx.moveTo(11, 0);
        cardCtx.quadraticCurveTo(2, -5.5, -8, -4.5);
        cardCtx.lineTo(-5, 0);
        cardCtx.lineTo(-8, 4.5);
        cardCtx.quadraticCurveTo(2, 5.5, 11, 0);
        cardCtx.fill();
        cardCtx.restore();
      }
    } else if (cardKind === 'lingots') {
      for (const p of cardParticles) {
        p.phase += dt * p.speed;
        const pulse = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(p.phase));
        cardCtx.save();
        cardCtx.translate(p.x, p.y);
        cardCtx.globalAlpha = 0.38 * pulse;
        cardCtx.strokeStyle = '#FFFFFF';
        cardCtx.fillStyle = 'rgba(255,255,255,0.22)';
        cardCtx.lineWidth = 1.4;
        if (p.isBar) {
          // Gold ingot trapezoid
          cardCtx.beginPath();
          cardCtx.moveTo(-p.size, p.size * 0.45);
          cardCtx.lineTo(-p.size * 0.65, -p.size * 0.45);
          cardCtx.lineTo(p.size * 0.65, -p.size * 0.45);
          cardCtx.lineTo(p.size, p.size * 0.45);
          cardCtx.closePath();
          cardCtx.fill();
          cardCtx.stroke();
        } else {
          // Diamond sparkle
          cardCtx.beginPath();
          cardCtx.moveTo(0, -p.size);
          cardCtx.lineTo(p.size * 0.75, 0);
          cardCtx.lineTo(0, p.size);
          cardCtx.lineTo(-p.size * 0.75, 0);
          cardCtx.closePath();
          cardCtx.fill();
          cardCtx.stroke();
        }
        cardCtx.restore();
      }
    }
  }

  // ==========================================================================
  // ULTRA-HOLOGRAPHIC HOME PORTFOLIO CARD CONTROLLER
  // ==========================================================================
  function updateHomeHoloWallet(dt) {
    const targets = [];
    const homeCard = document.getElementById('min-home-portfolio-card');
    if (homeCard && homeCard.offsetParent !== null) targets.push(homeCard);
    const patCover = document.getElementById('pf-pat-wallet-cover');
    if (patCover && patCover.offsetParent !== null) targets.push(patCover);
    const budFront = document.querySelector('.min-benv-card.pf-benv-front-holo');
    if (budFront && budFront.offsetParent !== null) targets.push(budFront);
    if (!targets.length) return;

    const now = performance.now();
    if (now > holoUserActiveUntil) {
      holoAutoPhase += dt * 0.95;
      holoTargetX = 50 + Math.sin(holoAutoPhase) * 34;
      holoTargetY = 50 + Math.cos(holoAutoPhase * 0.7) * 24;
    }
    holoCurX += (holoTargetX - holoCurX) * Math.min(1, dt * 6);
    holoCurY += (holoTargetY - holoCurY) * Math.min(1, dt * 6);
    const angle = 115 + (holoCurX - 50) * 0.85;
    const xStr = holoCurX.toFixed(1) + '%';
    const yStr = holoCurY.toFixed(1) + '%';
    const aStr = angle.toFixed(1) + 'deg';

    for (let i = 0; i < targets.length; i++) {
      targets[i].style.setProperty('--holo-x', xStr);
      targets[i].style.setProperty('--holo-y', yStr);
      targets[i].style.setProperty('--holo-angle', aStr);
    }
  }

  window.addEventListener('deviceorientation', (e) => {
    if (!isEnabled) return;
    if (typeof e.gamma === 'number' && typeof e.beta === 'number') {
      holoTargetX = Math.max(8, Math.min(92, 50 + e.gamma * 1.4));
      holoTargetY = Math.max(12, Math.min(88, 50 + (e.beta - 42) * 1.1));
      holoUserActiveUntil = performance.now() + 2500;
    }
  }, { passive: true });

  document.addEventListener('pointermove', (e) => {
    if (!isEnabled) return;
    const holoCard = document.getElementById('min-home-portfolio-card');
    if (!holoCard || holoCard.offsetParent === null) return;
    const r = holoCard.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      holoTargetX = Math.max(5, Math.min(95, ((e.clientX - r.left) / r.width) * 100));
      holoTargetY = Math.max(5, Math.min(95, ((e.clientY - r.top) / r.height) * 100));
      holoUserActiveUntil = performance.now() + 2500;
    }
  }, { passive: true });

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
    updateHomeHoloWallet(dt);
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
        showToast('✨ Animations & Hologramme activés !');
      }
    } else {
      stopEngine();
      if (typeof showToast === 'function') {
        showToast('Animations d\'ambiance désactivées');
      }
    }
  };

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


/* ============================================================================
   PatriFlow v14.2.3 — Pack Tactile & Ultra-Immersif
   1. Retour haptique (micro-vibrations mobile)
   2. Ouverture 3D du Portefeuille Global (glisser droite -> gauche ou clic fermoir)
   3. Retournement 3D 180° des cartes d'actifs (Recto / Verso)
   4. Compteur Odomètre mécanique sur le montant principal Accueil
   5. Billet / Pièce qui s'envole à la validation d'une opération
   6. Effet Coffre-Fort sur le Mode Confidentialité
   7. Secousse téléphone (Shake) pour basculer la Confidentialité
   ============================================================================ */
(function () {
  'use strict';

  // 1. Retour haptique doux
  window.pfHaptic = function (pattern) {
    try {
      if (navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern || 12);
      }
    } catch (_) {}
  };

  // 2. Ouverture 3D du Portefeuille Global (Accueil -> Actifs)
  let walletOpenInProgress = false;

  window.pfOpenHomeWallet3D = function () {
    if (walletOpenInProgress) return;
    const stage = document.getElementById('pf-home-wallet-stage');
    const cover = document.getElementById('min-home-portfolio-card');
    if (!stage || !cover) {
      if (typeof switchView === 'function') switchView('patrimoine');
      return;
    }
    walletOpenInProgress = true;
    window.pfHaptic([14, 24, 22]);
    if (typeof playFX === 'function') playFX('tab');

    // Étape 1 : Déverrouillage du bouton-pression (déclic réaliste)
    stage.classList.add('pf-wallet-unclasping');
    if (typeof window.pfHaptic === 'function') window.pfHaptic([10]);

    // Étape 2 : Ouverture du rabat cuir épais en 3D
    setTimeout(() => {
      stage.classList.add('pf-wallet-opening');
      cover.style.transition = 'transform 0.56s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.48s ease';
      cover.style.transform = 'rotateY(-124deg) translateZ(10px) scale(0.97)';
      cover.style.opacity = '0.18';
    }, 150);

    setTimeout(() => {
      if (typeof switchView === 'function') {
        switchView('patrimoine');
      }
      setTimeout(() => {
        walletOpenInProgress = false;
        if (stage) {
          stage.classList.remove('pf-wallet-unclasping');
          stage.classList.remove('pf-wallet-opening');
        }
        if (cover) {
          cover.style.transition = '';
          cover.style.transform = '';
          cover.style.opacity = '';
        }
      }, 260);
    }, 580);
  };

  window.pfBindHomeWallet3D = function () {
    const stage = document.getElementById('pf-home-wallet-stage');
    const cover = document.getElementById('min-home-portfolio-card');
    if (!stage || !cover || cover.dataset.pfWallet3dBound === '1') return;
    cover.dataset.pfWallet3dBound = '1';

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let lockedHorizontal = false;
    let lastRatio = 0;

    function isInteractiveTarget(el) {
      return Boolean(el && el.closest && el.closest('button, a, input, select'));
    }

    function onStart(clientX, clientY, target) {
      if (walletOpenInProgress || isInteractiveTarget(target)) return;
      dragging = true;
      lockedHorizontal = false;
      startX = clientX;
      startY = clientY;
      lastRatio = 0;
    }

    function onMove(clientX, clientY, ev) {
      if (!dragging || walletOpenInProgress) return;
      const dx = clientX - startX;
      const dy = clientY - startY;

      if (!lockedHorizontal) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
          dragging = false;
          return;
        }
        if (dx < -12 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          lockedHorizontal = true;
          cover.style.transition = 'none';
          stage.classList.add('pf-wallet-peeking');
          window.pfHaptic(8);
        } else {
          return;
        }
      }

      if (ev && ev.cancelable) ev.preventDefault();
      const width = Math.max(220, cover.getBoundingClientRect().width || 320);
      const ratio = Math.max(0, Math.min(1, (-dx) / (width * 0.72)));
      lastRatio = ratio;
      const deg = -(ratio * 108);
      cover.style.transform = `rotateY(${deg.toFixed(1)}deg)`;
      const interior = stage.querySelector('.pf-wallet-interior');
      if (interior) {
        interior.style.transform = `scale(${(0.95 + ratio * 0.05).toFixed(3)})`;
      }
    }

    function onEnd() {
      if (!dragging) return;
      dragging = false;
      if (!lockedHorizontal) return;
      lockedHorizontal = false;

      if (lastRatio >= 0.32) {
        window.pfOpenHomeWallet3D();
      } else {
        cover.style.transition = 'transform 0.36s cubic-bezier(0.34, 1.56, 0.64, 1)';
        cover.style.transform = 'rotateY(0deg)';
        stage.classList.remove('pf-wallet-peeking');
        window.pfHaptic(6);
        setTimeout(() => {
          cover.style.transition = '';
          cover.style.transform = '';
        }, 380);
      }
    }

    cover.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 1) {
        onStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
      }
    }, { passive: true });
    cover.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length === 1) {
        onMove(e.touches[0].clientX, e.touches[0].clientY, e);
      }
    }, { passive: false });
    cover.addEventListener('touchend', onEnd, { passive: true });
    cover.addEventListener('touchcancel', onEnd, { passive: true });

    // Mouse drag support on PC
    cover.addEventListener('mousedown', (e) => {
      if (e.button === 0) onStart(e.clientX, e.clientY, e.target);
    });
    window.addEventListener('mousemove', (e) => {
      if (dragging) onMove(e.clientX, e.clientY, e);
    });
    window.addEventListener('mouseup', () => {
      if (dragging) onEnd();
    });
  };

  // 3. Retournement 3D 180° des cartes d'actifs (Recto / Verso)
  window.pfToggleCardFlip = function (btnOrCard, ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    const card = btnOrCard && btnOrCard.classList && btnOrCard.classList.contains('min-wallet-card')
      ? btnOrCard
      : (btnOrCard && btnOrCard.closest ? btnOrCard.closest('.min-wallet-card') : null);
    if (!card) return;
    card.classList.toggle('pf-card-flipped');
    window.pfHaptic(14);
    if (typeof playFX === 'function') playFX('tab');
  };

  // Double-tap on asset cards to flip
  let lastCardTapTime = 0;
  let lastCardTapEl = null;
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('button, a, input, select')) return;
    const card = e.target && e.target.closest ? e.target.closest('.min-wallet-card[data-flippable="1"]') : null;
    if (!card) return;
    const now = Date.now();
    if (lastCardTapEl === card && (now - lastCardTapTime) < 340) {
      lastCardTapTime = 0;
      lastCardTapEl = null;
      window.pfToggleCardFlip(card);
    } else {
      lastCardTapTime = now;
      lastCardTapEl = card;
    }
  });

  // 4. Compteur Odomètre mécanique sur les gros montants
  window._pfOdometerValues = window._pfOdometerValues || {};
  window.pfAnimateOdometer = function (elId, targetVal) {
    const el = document.getElementById(elId);
    if (!el || typeof targetVal !== 'number' || !isFinite(targetVal)) return;
    const prev = window._pfOdometerValues[elId];
    window._pfOdometerValues[elId] = targetVal;
    if (typeof prev !== 'number' || Math.abs(prev - targetVal) < 0.01) return;

    const fmt = typeof formatEuro === 'function'
      ? formatEuro
      : (v) => v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

    const dur = 520;
    const t0 = performance.now();
    el.classList.remove('pf-odo-tick');
    void el.offsetWidth;
    el.classList.add('pf-odo-tick');

    function step(now) {
      const p = Math.min(1, (now - t0) / dur);
      const ease = 1 - Math.pow(1 - p, 3);
      const cur = prev + (targetVal - prev) * ease;
      el.textContent = fmt(cur);
      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        el.textContent = fmt(targetVal);
      }
    }
    requestAnimationFrame(step);
  };

  // 5. Billet / Pièce qui s'envole à la validation d'une opération
  window.pfLaunchTxFlyAnimation = function (type) {
    window.pfHaptic(type === 'depense' ? 14 : [12, 28, 18]);

    if (type === 'epargne' || type === 'revenu') {
      const count = 5;
      const glyph = type === 'epargne' ? '🪙' : '💶';
      for (let i = 0; i < count; i++) {
        const el = document.createElement('div');
        el.className = 'pf-flying-token';
        el.textContent = glyph;
        const startX = window.innerWidth * (0.35 + Math.random() * 0.30);
        const startY = window.innerHeight * 0.78;
        const driftX = (Math.random() - 0.5) * 120;
        el.style.left = startX + 'px';
        el.style.top = startY + 'px';
        el.style.setProperty('--fly-dx', driftX.toFixed(0) + 'px');
        el.style.animationDelay = (i * 65) + 'ms';
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 1100);
      }
      if (typeof window.pfTriggerRewardBurst === 'function') {
        window.pfTriggerRewardBurst(window.innerWidth / 2, window.innerHeight * 0.32);
      }
    } else if (type === 'depense') {
      const wave = document.createElement('div');
      wave.className = 'pf-expense-wave';
      document.body.appendChild(wave);
      setTimeout(() => wave.remove(), 620);
    }
  };

  // 6. Effet Coffre-Fort sur le Mode Confidentialité
  window.pfTriggerVaultScan = function (isLocked) {
    window.pfHaptic(isLocked ? [18, 30, 18] : 12);
    if (typeof playFX === 'function') playFX('tab');

    const old = document.getElementById('pf-vault-overlay');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.id = 'pf-vault-overlay';
    overlay.className = 'pf-vault-overlay ' + (isLocked ? 'is-locked' : 'is-unlocked');
    overlay.innerHTML = `
      <div class="pf-vault-beam"></div>
      <div class="pf-vault-badge">${isLocked ? '🔒 Coffre-fort verrouillé' : '🔓 Montants visibles'}</div>
    `;
    document.body.appendChild(overlay);
    setTimeout(() => overlay.remove(), 680);
  };

  // 7. Secousse téléphone (Shake) pour basculer le Mode Confidentialité
  let lastShakeTime = 0;
  let lastAcc = { x: null, y: null, z: null };
  window.addEventListener('devicemotion', (e) => {
    const acc = e.accelerationIncludingGravity || e.acceleration;
    if (!acc || acc.x === null) return;
    if (lastAcc.x !== null) {
      const delta = Math.abs(acc.x - lastAcc.x) + Math.abs(acc.y - lastAcc.y) + Math.abs(acc.z - lastAcc.z);
      const now = Date.now();
      if (delta > 30 && (now - lastShakeTime) > 2400) {
        lastShakeTime = now;
        if (typeof togglePrivacyMode === 'function') {
          togglePrivacyMode();
        }
      }
    }
    lastAcc = { x: acc.x, y: acc.y, z: acc.z };
  }, { passive: true });
})();


/* ============================================================================
   PatriFlow v14.2.3 — Aménagements Portefeuille 3D & Inspection Holographique
   1. Ouverture depuis l'Accueil -> directement sur la 1re CB (portefeuille ouvert)
   2. Portefeuille Global en couverture large sur l'onglet Actifs (ouvrir / refermer 3D)
   3. Appui long (~340 ms) au centre d'une CB -> Inspection 3D Ultra-Holographique
   ============================================================================ */
(function () {
  'use strict';

  // --- 1. Override pfOpenHomeWallet3D so it opens directly onto the 1st CB ---
  let homeOpenBusy = false;
  window.pfOpenHomeWallet3D = function () {
    if (homeOpenBusy) return;
    const stage = document.getElementById('pf-home-wallet-stage');
    const cover = document.getElementById('min-home-portfolio-card');

    const jumpToFirstCB = () => {
      if (typeof window.pfPrepareOpenPatrimoineFirstCB === 'function') {
        window.pfPrepareOpenPatrimoineFirstCB();
      }
      if (typeof switchView === 'function') {
        switchView('patrimoine');
      }
    };

    if (!stage || !cover) {
      jumpToFirstCB();
      return;
    }

    homeOpenBusy = true;
    if (typeof window.pfHaptic === 'function') window.pfHaptic([14, 24, 22]);
    if (typeof playFX === 'function') playFX('tab');

    stage.classList.add('pf-wallet-opening');
    cover.style.transition = 'transform 0.46s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.40s ease';
    cover.style.transform = 'rotateY(-116deg) scale(0.98)';
    cover.style.opacity = '0.22';

    setTimeout(() => {
      jumpToFirstCB();
      setTimeout(() => {
        homeOpenBusy = false;
        if (stage) stage.classList.remove('pf-wallet-opening');
        if (cover) {
          cover.style.transition = '';
          cover.style.transform = '';
          cover.style.opacity = '';
        }
      }, 260);
    }, 400);
  };

  // --- 2. Patrimoine Tab Wide Holographic Wallet Cover (Open / Close 3D) ---
  let patWalletBusy = false;

  window.pfOpenPatrimoineWallet3D = function () {
    if (patWalletBusy) return;
    const cover = document.getElementById('pf-pat-wallet-cover');
    const stage = document.getElementById('pf-pat-wallet-stage');
    if (!cover || !stage) {
      if (typeof window.pfSetPatrimoineWalletOpen === 'function') window.pfSetPatrimoineWalletOpen(true);
      return;
    }
    patWalletBusy = true;
    if (typeof window.pfHaptic === 'function') window.pfHaptic([14, 22, 20]);
    if (typeof playFX === 'function') playFX('tab');

    // Étape 1 : Déverrouillage du bouton-pression
    stage.classList.add('pf-wallet-unclasping');
    if (typeof window.pfHaptic === 'function') window.pfHaptic([10]);

    // Étape 2 : Dépliement du rabat cuir épais en 3D
    setTimeout(() => {
      stage.classList.add('pf-pat-opening');
      cover.style.transition = 'transform 0.54s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.44s ease';
      cover.style.transform = 'rotateY(-124deg) translateZ(10px) scale(0.97)';
      cover.style.opacity = '0';
    }, 150);

    setTimeout(() => {
      patWalletBusy = false;
      stage.classList.remove('pf-wallet-unclasping');
      if (typeof window.pfSetPatrimoineWalletOpen === 'function') {
        window.pfSetPatrimoineWalletOpen(true);
      }
    }, 560);
  };

  window.pfClosePatrimoineWallet3D = function () {
    if (patWalletBusy) return;
    patWalletBusy = true;
    if (typeof window.pfHaptic === 'function') window.pfHaptic([10, 18]);
    if (typeof playFX === 'function') playFX('tab');

    if (typeof window.pfSetPatrimoineWalletOpen === 'function') {
      window.pfSetPatrimoineWalletOpen(false);
    }
    requestAnimationFrame(() => {
      const cover = document.getElementById('pf-pat-wallet-cover');
      if (cover) {
        cover.style.transition = 'none';
        cover.style.transform = 'rotateY(-104deg) scale(0.98)';
        cover.style.opacity = '0.25';
        void cover.offsetWidth;
        cover.style.transition = 'transform 0.46s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.36s ease';
        cover.style.transform = 'rotateY(0deg) scale(1)';
        cover.style.opacity = '1';
        setTimeout(() => {
          cover.style.transition = '';
          cover.style.transform = '';
          cover.style.opacity = '';
          patWalletBusy = false;
        }, 480);
      } else {
        patWalletBusy = false;
      }
    });
  };

  window.pfBindPatrimoineWallet3D = function () {
    const cover = document.getElementById('pf-pat-wallet-cover');
    const stage = document.getElementById('pf-pat-wallet-stage');
    if (cover && stage && cover.dataset.pfPatBound !== '1') {
      cover.dataset.pfPatBound = '1';
      let dragging = false;
      let lockedH = false;
      let startX = 0;
      let startY = 0;
      let lastRatio = 0;

      const isBtn = (el) => Boolean(el && el.closest && el.closest('button, a, input, select'));

      const onStart = (cx, cy, target) => {
        if (patWalletBusy || isBtn(target)) return;
        dragging = true;
        lockedH = false;
        startX = cx;
        startY = cy;
        lastRatio = 0;
      };
      const onMove = (cx, cy, ev) => {
        if (!dragging || patWalletBusy) return;
        const dx = cx - startX;
        const dy = cy - startY;
        if (!lockedH) {
          if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
            dragging = false;
            return;
          }
          if (dx < -12 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            lockedH = true;
            cover.style.transition = 'none';
            stage.classList.add('pf-pat-peeking');
            if (typeof window.pfHaptic === 'function') window.pfHaptic(8);
          } else {
            return;
          }
        }
        if (ev && ev.cancelable) ev.preventDefault();
        const w = Math.max(240, cover.getBoundingClientRect().width || 320);
        const ratio = Math.max(0, Math.min(1, (-dx) / (w * 0.68)));
        lastRatio = ratio;
        cover.style.transform = `rotateY(${(-ratio * 108).toFixed(1)}deg)`;
      };
      const onEnd = () => {
        if (!dragging) return;
        dragging = false;
        if (!lockedH) return;
        lockedH = false;
        if (lastRatio >= 0.30) {
          window.pfOpenPatrimoineWallet3D();
        } else {
          cover.style.transition = 'transform 0.36s cubic-bezier(0.34, 1.56, 0.64, 1)';
          cover.style.transform = 'rotateY(0deg)';
          stage.classList.remove('pf-pat-peeking');
          setTimeout(() => {
            cover.style.transition = '';
            cover.style.transform = '';
          }, 380);
        }
      };

      cover.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches.length === 1) onStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
      }, { passive: true });
      cover.addEventListener('touchmove', (e) => {
        if (e.touches && e.touches.length === 1) onMove(e.touches[0].clientX, e.touches[0].clientY, e);
      }, { passive: false });
      cover.addEventListener('touchend', onEnd, { passive: true });
      cover.addEventListener('touchcancel', onEnd, { passive: true });
      cover.addEventListener('mousedown', (e) => {
        if (e.button === 0) onStart(e.clientX, e.clientY, e.target);
      });
      window.addEventListener('mousemove', (e) => { if (dragging) onMove(e.clientX, e.clientY, e); });
      window.addEventListener('mouseup', () => { if (dragging) onEnd(); });
    }

    // Swipe Left -> Right on Pile 3D stage to close wallet back to Portefeuille Global
    const deckStage = document.getElementById('min-wallet-stack-stage');
    if (deckStage && deckStage.dataset.pfCloseSwipeBound !== '1') {
      deckStage.dataset.pfCloseSwipeBound = '1';
      let sx = 0, sy = 0, active = false;
      deckStage.addEventListener('touchstart', (e) => {
        if (window._pfInspectingCard) return;
        if (e.touches && e.touches.length === 1) {
          sx = e.touches[0].clientX;
          sy = e.touches[0].clientY;
          active = true;
        }
      }, { passive: true });
      deckStage.addEventListener('touchend', (e) => {
        if (!active || window._pfInspectingCard) return;
        active = false;
        const t = e.changedTouches && e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - sx;
        const dy = Math.abs(t.clientY - sy);
        if (dx > 88 && dx > dy * 1.6) {
          window.pfClosePatrimoineWallet3D();
        }
      }, { passive: true });
    }
  };

  // --- 3. Long-Press (~340ms) on Center of a CB or Budget Envelope -> 3D Ultra-Holographic Inspection ---
  window._pfInspectingCard = false;
  window._pfInspectJustEndedUntil = 0;
  let holdTimer = null;
  let holdStartX = 0;
  let holdStartY = 0;
  let holdOriginCard = null;
  let holdOriginRect = null;
  let inspectOverlay = null;
  let inspectWrap = null;
  let inspectCardClone = null;
  let inspectCenterX = 180;
  let inspectCenterY = 300;

  function clearHoldTimer() {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
  }

  function updateInspectTilt(clientX, clientY) {
    if (!inspectCardClone) return;
    const vw = window.innerWidth || 360;
    const vh = window.innerHeight || 720;
    const nx = Math.max(-1, Math.min(1, (clientX - inspectCenterX) / (vw * 0.36)));
    const ny = Math.max(-1, Math.min(1, (clientY - inspectCenterY) / (vh * 0.26)));
    const rotY = nx * 26;
    const rotX = -ny * 22;
    const holoX = 50 + nx * 42;
    const holoY = 50 + ny * 38;
    const holoAngle = 120 + nx * 65 - ny * 25;

    inspectCardClone.style.transform = `perspective(950px) rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg) scale(1.06)`;
    inspectCardClone.style.setProperty('--holo-x', holoX.toFixed(1) + '%');
    inspectCardClone.style.setProperty('--holo-y', holoY.toFixed(1) + '%');
    inspectCardClone.style.setProperty('--holo-angle', holoAngle.toFixed(1) + 'deg');
  }

  function startInspectCard(card, startX, startY) {
    if (!card || window._pfInspectingCard) return;
    window._pfInspectingCard = true;
    holdOriginCard = card;
    if (typeof window.pfHaptic === 'function') window.pfHaptic([16, 20]);
    if (typeof playFX === 'function') playFX('tab');

    const rect = card.getBoundingClientRect();
    holdOriginRect = rect;
    card.style.opacity = '0.16';

    const vw = window.innerWidth || 360;
    const vh = window.innerHeight || 720;
    const cardW = Math.min(vw - 24, Math.max(260, rect.width));
    const cardH = Math.max(150, rect.height);

    // Keep initial position and nudge only slightly toward screen center
    const origCx = rect.left + rect.width / 2;
    const origCy = rect.top + rect.height / 2;
    const targetCx = origCx + (vw / 2 - origCx) * 0.55;
    const targetCy = origCy + (vh / 2 - origCy) * 0.22;

    const targetLeft = Math.max(12, Math.min(vw - cardW - 12, targetCx - cardW / 2));
    const targetTop = Math.max(66, Math.min(vh - cardH - 64, targetCy - cardH / 2));
    inspectCenterX = targetLeft + cardW / 2;
    inspectCenterY = targetTop + cardH / 2;

    inspectOverlay = document.createElement('div');
    inspectOverlay.id = 'pf-card-inspect-overlay';
    inspectOverlay.className = 'pf-card-inspect-overlay';

    inspectWrap = document.createElement('div');
    inspectWrap.className = 'pf-card-inspect-wrap';
    inspectWrap.style.left = rect.left.toFixed(1) + 'px';
    inspectWrap.style.top = rect.top.toFixed(1) + 'px';
    inspectWrap.style.width = cardW.toFixed(1) + 'px';

    inspectCardClone = card.cloneNode(true);
    inspectCardClone.removeAttribute('id');
    inspectCardClone.style.position = 'relative';
    inspectCardClone.style.inset = 'auto';
    inspectCardClone.style.top = 'auto';
    inspectCardClone.style.left = 'auto';
    inspectCardClone.style.right = 'auto';
    inspectCardClone.style.width = '100%';
    inspectCardClone.style.minHeight = cardH.toFixed(1) + 'px';
    inspectCardClone.style.opacity = '1';
    inspectCardClone.style.zIndex = '5';
    inspectCardClone.style.margin = '0';
    inspectCardClone.style.transform = 'perspective(950px) scale(1)';
    inspectCardClone.classList.add('pf-card-inspect-holo');
    inspectCardClone.querySelectorAll('.pf-card-fx-canvas').forEach((c) => c.remove());

    const foil = document.createElement('div');
    foil.className = 'pf-inspect-holo-foil';
    const glare = document.createElement('div');
    glare.className = 'pf-inspect-holo-glare';
    inspectCardClone.appendChild(foil);
    inspectCardClone.appendChild(glare);

    const hint = document.createElement('div');
    hint.className = 'pf-inspect-hint';
    hint.textContent = '✨ Glissez pour incliner · Relâchez pour reposer';

    inspectWrap.appendChild(inspectCardClone);
    inspectWrap.appendChild(hint);
    inspectOverlay.appendChild(inspectWrap);
    document.body.appendChild(inspectOverlay);

    requestAnimationFrame(() => {
      if (inspectOverlay) inspectOverlay.classList.add('is-active');
      if (inspectWrap) {
        inspectWrap.style.left = targetLeft.toFixed(1) + 'px';
        inspectWrap.style.top = targetTop.toFixed(1) + 'px';
      }
      updateInspectTilt(startX, startY);
    });
  }

  function stopInspectCard() {
    clearHoldTimer();
    if (!window._pfInspectingCard) return;
    window._pfInspectingCard = false;
    window._pfInspectJustEndedUntil = Date.now() + 320;
    if (typeof window.pfHaptic === 'function') window.pfHaptic(8);

    const ov = inspectOverlay;
    const wr = inspectWrap;
    const cl = inspectCardClone;
    const orig = holdOriginCard;
    const oRect = holdOriginRect;
    inspectOverlay = null;
    inspectWrap = null;
    inspectCardClone = null;
    holdOriginCard = null;
    holdOriginRect = null;

    if (wr && oRect) {
      wr.style.left = oRect.left.toFixed(1) + 'px';
      wr.style.top = oRect.top.toFixed(1) + 'px';
    }
    if (cl) {
      cl.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease';
      cl.style.transform = 'perspective(950px) rotateX(0deg) rotateY(0deg) scale(1)';
    }
    if (ov) {
      ov.classList.remove('is-active');
      setTimeout(() => ov.remove(), 250);
    }
    if (orig) {
      setTimeout(() => { orig.style.opacity = ''; }, 160);
    }
  }

  function findInspectableCard(target) {
    if (!target || !target.closest) return null;
    if (target.closest('button, a, input, select')) return null;

    // 1. Actifs CB card (Carrousel or front card of Pile 3D)
    const walletCard = target.closest('.min-wallet-card[data-wallet-key]');
    if (walletCard && walletCard.dataset.walletKey !== '__add__' && walletCard.dataset.walletKey !== 'all') {
      if (!walletCard.classList.contains('min-stack-card') || walletCard.style.zIndex === '40') {
        return walletCard;
      }
    }

    // 2. Budget envelope card (front card of Budget Pile 3D)
    const budgetCard = target.closest('.min-benv-card[data-bcat]');
    if (budgetCard && budgetCard.style.zIndex === '40') {
      return budgetCard;
    }

    return null;
  }

  function onInspectPressStart(clientX, clientY, target) {
    const card = findInspectableCard(target);
    if (!card) return;
    clearHoldTimer();
    holdStartX = clientX;
    holdStartY = clientY;
    holdTimer = setTimeout(() => {
      holdTimer = null;
      startInspectCard(card, holdStartX, holdStartY);
    }, 340);
  }

  function onInspectMove(clientX, clientY, ev) {
    if (window._pfInspectingCard) {
      if (ev && ev.cancelable) ev.preventDefault();
      updateInspectTilt(clientX, clientY);
      return;
    }
    if (holdTimer) {
      const dist = Math.hypot(clientX - holdStartX, clientY - holdStartY);
      if (dist > 12) clearHoldTimer();
    }
  }

  document.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 1) {
      onInspectPressStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
    }
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (e.touches && e.touches.length === 1) {
      onInspectMove(e.touches[0].clientX, e.touches[0].clientY, e);
    }
  }, { passive: false });
  document.addEventListener('touchend', stopInspectCard, { passive: true });
  document.addEventListener('touchcancel', stopInspectCard, { passive: true });

  document.addEventListener('mousedown', (e) => {
    if (e.button === 0) onInspectPressStart(e.clientX, e.clientY, e.target);
  });
  window.addEventListener('mousemove', (e) => onInspectMove(e.clientX, e.clientY, e));
  window.addEventListener('mouseup', stopInspectCard);
})();


/* ============================================================================
   PatriFlow v14.2.3 — Pack « Hold & Peek » (Appui Prolongé Tactile)
   - #3 Appui long sur les 4 blocs « Mois en cours » -> Effet Miroir M-1 (+ projections Épargne)
   - #4 Appui long sur la carte Petite Maison Immobilier -> Rayons X du patrimoine net
   - #5 Appui long sur une opération du Journal -> Ligne magnétique (Dupliquer / Mois +1 / Supprimer)
   - #6 Appui long sur le bouton ✨ ON/OFF -> Roue flottante des 5 thèmes
   ============================================================================ */
(function () {
  'use strict';

  const fmtEuro = (v) => (typeof formatEuro === 'function'
    ? formatEuro(v)
    : (Number(v) || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €');
  const fmtRound = (v) => (typeof formatEuroRound === 'function'
    ? formatEuroRound(v)
    : Math.round(Number(v) || 0).toLocaleString('fr-FR') + ' €');

  // Guard to cancel accidental click right after any long-press action
  window._pfLongPressBlockClickUntil = 0;
  document.addEventListener('click', (e) => {
    if (window._pfLongPressBlockClickUntil && Date.now() < window._pfLongPressBlockClickUntil) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  // ==========================================================================
  // #4 RAYONS X PATRIMOINE NET SUR LA CARTE IMMOBILIER (hook dans l'inspection 3D)
  // ==========================================================================
  const inspectObserver = new MutationObserver((muts) => {
    for (const m of muts) {
      for (const node of m.addedNodes) {
        if (node && node.id === 'pf-card-inspect-overlay') {
          const clone = node.querySelector('.min-wallet-card[data-wallet-key="immo"]');
          if (!clone) continue;
          const scope = (typeof immoScope !== 'undefined' && immoScope === 'total') ? 'total' : 'part';
          const ym = typeof selectedMonth === 'string' ? selectedMonth : new Date().toISOString().slice(0, 7);
          const totals = (typeof getImmoTotals === 'function') ? getImmoTotals(ym, scope) : null;
          if (!totals || !(totals.valeur > 0)) continue;

          const netVal = Math.max(0, totals.net || 0);
          const debtVal = Math.max(0, totals.dette || 0);
          const totalVal = Math.max(1, totals.valeur || (netVal + debtVal));
          const paidPct = Math.max(0, Math.min(100, (netVal / totalVal) * 100));
          const debtPct = Math.max(0, 100 - paidPct);

          const xray = document.createElement('div');
          xray.className = 'pf-immo-xray-hud';
          xray.innerHTML = `
            <div class="pf-immo-xray-beam"></div>
            <div class="pf-immo-xray-head">
              <span>🩻 RAYONS X · PATRIMOINE NET</span>
              <span>${paidPct.toFixed(1).replace('.', ',')} % remboursé</span>
            </div>
            <div class="pf-immo-xray-gauge">
              <div class="pf-immo-xray-net" style="width:${paidPct.toFixed(1)}%"></div>
              <div class="pf-immo-xray-debt" style="width:${debtPct.toFixed(1)}%"></div>
            </div>
            <div class="pf-immo-xray-metrics">
              <div class="pf-immo-xray-box is-net">
                <span>Capital net</span>
                <strong>${fmtRound(netVal)}</strong>
              </div>
              <div class="pf-immo-xray-box is-debt">
                <span>Dette restante</span>
                <strong>${fmtRound(debtVal)}</strong>
              </div>
            </div>
          `;
          clone.appendChild(xray);
          const hint = node.querySelector('.pf-inspect-hint');
          if (hint) hint.textContent = '🩻 Rayons X actifs · Glissez pour incliner · Relâchez';
        }
      }
    }
  });
  inspectObserver.observe(document.body, { childList: true });

  // ==========================================================================
  // #3 EFFET MIROIR M-1 SUR LES 4 BLOCS « MOIS EN COURS »
  // ==========================================================================
  let kpiTimer = null;
  let kpiStartX = 0;
  let kpiStartY = 0;
  let kpiOverlay = null;

  function closeKpiMirror() {
    if (kpiTimer) { clearTimeout(kpiTimer); kpiTimer = null; }
    if (!kpiOverlay) return;
    const ov = kpiOverlay;
    kpiOverlay = null;
    window._pfLongPressBlockClickUntil = Date.now() + 340;
    ov.classList.remove('is-active');
    setTimeout(() => ov.remove(), 220);
  }

  function openKpiMirror(cardEl) {
    if (!cardEl || kpiOverlay) return;
    const kind = cardEl.dataset.kpiKind;
    if (!kind || typeof getBudgetStats !== 'function') return;

    if (typeof window.pfHaptic === 'function') window.pfHaptic([14, 20]);
    if (typeof playFX === 'function') playFX('tab');

    const curYm = typeof selectedMonth === 'string' ? selectedMonth : new Date().toISOString().slice(0, 7);
    const prevYm = typeof shiftIsoMonthStr === 'function' ? shiftIsoMonthStr(curYm, -1) : curYm;
    const curS = getBudgetStats(curYm);
    const prevS = getBudgetStats(prevYm);
    const prevLbl = typeof formatMonthLabel === 'function' ? formatMonthLabel(prevYm) : prevYm;

    let title = 'Miroir M-1';
    let curVal = 0;
    let prevVal = 0;
    let invertGood = false;
    let extraHtml = '';

    if (kind === 'revenu') {
      title = '💚 Revenus · Miroir M-1';
      curVal = curS.revenus || 0;
      prevVal = prevS.revenus || 0;
    } else if (kind === 'depense') {
      title = '❤️ Dépenses · Miroir M-1';
      curVal = curS.depenses || 0;
      prevVal = prevS.depenses || 0;
      invertGood = true;
    } else if (kind === 'epargne') {
      title = '💜 Épargne · Miroir & Cap';
      curVal = curS.epargne || 0;
      prevVal = prevS.epargne || 0;
      const mSav = Math.max(0, curVal);
      const r = 0.05 / 12;
      const proj = (yrs) => mSav <= 0 ? 0 : mSav * ((Math.pow(1 + r, yrs * 12) - 1) / r);
      extraHtml = `
        <div class="pf-kpi-mirror-proj">
          <div class="pf-kpi-mirror-proj-title">À ce rythme (${fmtRound(mSav)}/mois · ~5 %/an)</div>
          <div class="pf-kpi-mirror-proj-grid">
            <div><span>1 an</span><strong>${fmtRound(mSav * 12)}</strong></div>
            <div><span>5 ans</span><strong>${fmtRound(proj(5))}</strong></div>
            <div><span>10 ans</span><strong>${fmtRound(proj(10))}</strong></div>
          </div>
        </div>
      `;
    } else {
      title = '💙 Solde fin mois · Miroir M-1';
      curVal = curS.soldePrevisionnelFinMois || 0;
      prevVal = prevS.soldePrevisionnelFinMois || 0;
    }

    const diff = curVal - prevVal;
    const pct = Math.abs(prevVal) > 0.01 ? (diff / Math.abs(prevVal)) * 100 : 0;
    const isGood = invertGood ? diff <= 0 : diff >= 0;
    const badgeCls = isGood ? 'is-good' : 'is-warn';
    const sign = diff >= 0 ? '+' : '';
    const pctStr = Math.abs(prevVal) > 0.01 ? ` (${sign}${pct.toFixed(1).replace('.', ',')} %)` : '';

    const rect = cardEl.getBoundingClientRect();
    const vw = window.innerWidth || 360;
    const vh = window.innerHeight || 720;
    const popW = Math.min(vw - 28, 310);
    const popLeft = Math.max(14, Math.min(vw - popW - 14, rect.left + rect.width / 2 - popW / 2));
    const popTop = Math.max(66, Math.min(vh - 230, rect.top - 16));

    kpiOverlay = document.createElement('div');
    kpiOverlay.className = 'pf-hold-overlay';
    kpiOverlay.innerHTML = `
      <div class="pf-kpi-mirror-card" style="left:${popLeft.toFixed(0)}px;top:${popTop.toFixed(0)}px;width:${popW.toFixed(0)}px;">
        <div class="pf-kpi-mirror-head">${title}</div>
        <div class="pf-kpi-mirror-main">${fmtEuro(curVal)}</div>
        <div class="pf-kpi-mirror-delta ${badgeCls}">
          ${sign}${fmtRound(diff)} vs ${prevLbl}${pctStr}
        </div>
        <div class="pf-kpi-mirror-prev">Mois précédent (${prevLbl}) : <strong>${fmtEuro(prevVal)}</strong></div>
        ${extraHtml}
        <div class="pf-kpi-mirror-foot">Relâchez pour refermer</div>
      </div>
    `;
    document.body.appendChild(kpiOverlay);
    requestAnimationFrame(() => kpiOverlay && kpiOverlay.classList.add('is-active'));
  }

  function onKpiStart(cx, cy, target) {
    const card = target && target.closest ? target.closest('.min-kpi-card[data-kpi-kind]') : null;
    if (!card) return;
    if (kpiTimer) clearTimeout(kpiTimer);
    kpiStartX = cx;
    kpiStartY = cy;
    kpiTimer = setTimeout(() => {
      kpiTimer = null;
      openKpiMirror(card);
    }, 340);
  }
  function onKpiMove(cx, cy) {
    if (kpiTimer && Math.hypot(cx - kpiStartX, cy - kpiStartY) > 12) {
      clearTimeout(kpiTimer);
      kpiTimer = null;
    }
  }

  document.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 1) onKpiStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (e.touches && e.touches.length === 1) onKpiMove(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  document.addEventListener('touchend', closeKpiMirror, { passive: true });
  document.addEventListener('touchcancel', closeKpiMirror, { passive: true });
  document.addEventListener('mousedown', (e) => { if (e.button === 0) onKpiStart(e.clientX, e.clientY, e.target); });
  window.addEventListener('mousemove', (e) => onKpiMove(e.clientX, e.clientY));
  window.addEventListener('mouseup', closeKpiMirror);

  // ==========================================================================
  // #5 LIGNE MAGNÉTIQUE SUR LES OPÉRATIONS DU JOURNAL
  // ==========================================================================
  let txTimer = null;
  let txStartX = 0;
  let txStartY = 0;
  let txMenuOverlay = null;

  function closeTxMagneticMenu() {
    if (!txMenuOverlay) return;
    const ov = txMenuOverlay;
    txMenuOverlay = null;
    ov.classList.remove('is-active');
    setTimeout(() => ov.remove(), 200);
  }

  function performTxMagneticAction(txId, action) {
    closeTxMagneticMenu();
    if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
    if (!state || !state.budget || !Array.isArray(state.budget.transactions)) return;
    const idx = state.budget.transactions.findIndex((t) => String(t.id) === String(txId));
    if (idx < 0) return;
    const tx = state.budget.transactions[idx];

    if (typeof window.pfHaptic === 'function') window.pfHaptic([12, 20]);

    if (action === 'duplicate') {
      const copy = JSON.parse(JSON.stringify(tx));
      copy.id = Date.now();
      delete copy.linkedSavings;
      state.budget.transactions.push(copy);
      saveState();
      if (typeof playFX === 'function') playFX(copy.type || 'tab');
      if (typeof renderCurrentView === 'function') renderCurrentView();
      if (typeof showToast === 'function') showToast('📋 Opération dupliquée !', 'success');
    } else if (action === 'shift' || action === 'shift_prev') {
      const delta = action === 'shift_prev' ? -1 : 1;
      const baseYm = tx.budgetMonth || (tx.date ? tx.date.slice(0, 7) : selectedMonth);
      const nextYm = typeof shiftIsoMonthStr === 'function' ? shiftIsoMonthStr(baseYm, delta) : baseYm;
      const origYm = tx.date ? tx.date.slice(0, 7) : '';
      if (origYm && nextYm === origYm) delete tx.budgetMonth;
      else tx.budgetMonth = nextYm;
      saveState();
      if (typeof playFX === 'function') playFX('tab');
      if (typeof renderCurrentView === 'function') renderCurrentView();
      const lbl = typeof formatMonthLabel === 'function' ? formatMonthLabel(nextYm) : nextYm;
      if (typeof showToast === 'function') showToast(`📅 Décalée sur ${lbl}`, 'info');
    } else if (action === 'toggle_hide') {
      tx.isHidden = !tx.isHidden;
      saveState();
      if (typeof playFX === 'function') playFX('tab');
      if (typeof renderCurrentView === 'function') renderCurrentView();
      if (typeof showToast === 'function') {
        showToast(tx.isHidden ? '👁️ Opération masquée du budget (solde compte inchangé)' : '👁️ Opération réaffichée dans le budget (solde compte inchangé)', 'info');
      }
    } else if (action === 'delete') {
      if (typeof syncSavingsLinkOnTxSave === 'function') {
        try { syncSavingsLinkOnTxSave(tx, null, false, ''); } catch (_) {}
      }
      state.budget.transactions.splice(idx, 1);
      saveState();
      if (typeof playFX === 'function') playFX('tab');
      if (typeof renderCurrentView === 'function') renderCurrentView();
      if (typeof showToast === 'function') showToast('🗑️ Opération supprimée', 'info');
    }
  }

  function openTxMagneticMenu(rowEl) {
    if (typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive()) {
      window._pfLongPressBlockClickUntil = Date.now() + 450;
      if (typeof window.pfFoyerGuardWrite === 'function') window.pfFoyerGuardWrite();
      return;
    }
    const txId = rowEl && rowEl.dataset ? rowEl.dataset.txId : '';
    if (!txId || txMenuOverlay) return;
    window._pfLongPressBlockClickUntil = Date.now() + 450;
    if (typeof window.pfHaptic === 'function') window.pfHaptic([16, 22]);
    if (typeof playFX === 'function') playFX('tab');

    const rect = rowEl.getBoundingClientRect();
    const vw = window.innerWidth || 360;
    const vh = window.innerHeight || 720;
    const rowW = Math.min(vw - 24, Math.max(260, rect.width));
    const rowLeft = Math.max(12, Math.min(vw - rowW - 12, rect.left));
    const showAbove = rect.bottom + 84 > vh;
    const rowTop = Math.max(70, Math.min(vh - 130, rect.top));

    txMenuOverlay = document.createElement('div');
    txMenuOverlay.className = 'pf-tx-mag-overlay';
    txMenuOverlay.addEventListener('click', (e) => {
      if (e.target === txMenuOverlay) closeTxMagneticMenu();
    });

    const wrap = document.createElement('div');
    wrap.className = 'pf-tx-mag-wrap';
    wrap.style.left = rowLeft.toFixed(0) + 'px';
    wrap.style.top = (showAbove ? Math.max(64, rowTop - 54) : rowTop).toFixed(0) + 'px';
    wrap.style.width = rowW.toFixed(0) + 'px';

    const clonedRow = rowEl.cloneNode(true);
    clonedRow.removeAttribute('onclick');
    clonedRow.classList.add('pf-tx-mag-lifted');
    clonedRow.addEventListener('click', closeTxMagneticMenu);

    const curTxObj = (typeof state !== 'undefined' && state && state.budget && Array.isArray(state.budget.transactions))
      ? state.budget.transactions.find((t) => String(t.id) === String(txId))
      : null;
    const isCurrentlyHidden = Boolean(curTxObj && curTxObj.isHidden);

    const actions = document.createElement('div');
    actions.className = 'pf-tx-mag-actions';
    actions.innerHTML = `
      <button type="button" data-act="shift_prev" class="pf-tx-mag-pill is-shift-prev">📅 Mois -1</button>
      <button type="button" data-act="shift" class="pf-tx-mag-pill is-shift">📅 Mois +1</button>
      <button type="button" data-act="toggle_hide" class="pf-tx-mag-pill is-hide">${isCurrentlyHidden ? '👁️ Afficher' : '👁️ Masquer'}</button>
      <button type="button" data-act="duplicate" class="pf-tx-mag-pill is-dup">📋 Dupliquer</button>
      <button type="button" data-act="delete" class="pf-tx-mag-pill is-del">🗑️ Supprimer</button>
    `;
    actions.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        performTxMagneticAction(txId, btn.dataset.act);
      });
    });

    if (showAbove) {
      wrap.appendChild(actions);
      wrap.appendChild(clonedRow);
    } else {
      wrap.appendChild(clonedRow);
      wrap.appendChild(actions);
    }

    txMenuOverlay.appendChild(wrap);
    document.body.appendChild(txMenuOverlay);
    requestAnimationFrame(() => txMenuOverlay && txMenuOverlay.classList.add('is-active'));
  }

  function onTxStart(cx, cy, target) {
    const row = target && target.closest ? target.closest('.min-tx-row[data-tx-id]') : null;
    if (!row) return;
    if (txTimer) clearTimeout(txTimer);
    txStartX = cx;
    txStartY = cy;
    txTimer = setTimeout(() => {
      txTimer = null;
      openTxMagneticMenu(row);
    }, 360);
  }
  function onTxMove(cx, cy) {
    if (txTimer && Math.hypot(cx - txStartX, cy - txStartY) > 12) {
      clearTimeout(txTimer);
      txTimer = null;
    }
  }
  function onTxCancelTimer() {
    if (txTimer) { clearTimeout(txTimer); txTimer = null; }
  }

  document.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 1) onTxStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (e.touches && e.touches.length === 1) onTxMove(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  document.addEventListener('touchend', onTxCancelTimer, { passive: true });
  document.addEventListener('touchcancel', onTxCancelTimer, { passive: true });
  document.addEventListener('mousedown', (e) => { if (e.button === 0) onTxStart(e.clientX, e.clientY, e.target); });
  window.addEventListener('mousemove', (e) => onTxMove(e.clientX, e.clientY));
  window.addEventListener('mouseup', onTxCancelTimer);

  // ==========================================================================
  // #6 APPUI LONG SUR ✨ ON/OFF -> ROUE FLOTTANTE DES 5 THÈMES
  // ==========================================================================
  let themeHoldTimer = null;
  let themeDockEl = null;

  const THEME_WHEEL_ITEMS = [
    { id: 'dark', label: 'Obscur', dot: 'linear-gradient(135deg,#0F172A,#3B82F6)', emoji: '🌙' },
    { id: 'lagoon', label: 'Lagoon', dot: 'linear-gradient(135deg,#0284C7,#22D3EE)', emoji: '🌊' },
    { id: 'jungle', label: 'Jungle', dot: 'linear-gradient(135deg,#059669,#84CC16)', emoji: '🌿' },
    { id: 'fairground', label: 'Foraine', dot: 'linear-gradient(135deg,#F43F5E,#F59E0B)', emoji: '🎡' },
    { id: 'girly', label: 'Girly', dot: 'linear-gradient(135deg,#EC4899,#F9A8D4)', emoji: '🌸' }
  ];

  function closeThemeWheel() {
    if (!themeDockEl) return;
    const el = themeDockEl;
    themeDockEl = null;
    el.classList.remove('is-active');
    setTimeout(() => el.remove(), 180);
  }

  function applyThemeFromWheel(themeId) {
    closeThemeWheel();
    if (typeof window.pfHaptic === 'function') window.pfHaptic(14);
    if (typeof selectThemeFromMenu === 'function') {
      selectThemeFromMenu(themeId);
    } else if (typeof applyTheme === 'function') {
      applyTheme(themeId);
      if (typeof renderCurrentView === 'function') renderCurrentView();
    }
    if (typeof syncMinimalDrawerUI === 'function') syncMinimalDrawerUI();
  }

  function openThemeWheel(anchorBtn) {
    if (!anchorBtn || themeDockEl) return;
    window._pfLongPressBlockClickUntil = Date.now() + 480;
    if (typeof window.pfHaptic === 'function') window.pfHaptic([14, 22]);
    if (typeof playFX === 'function') playFX('tab');

    const rect = anchorBtn.getBoundingClientRect();
    const vw = window.innerWidth || 360;
    const dockW = Math.min(vw - 20, 316);
    const left = Math.max(10, Math.min(vw - dockW - 10, rect.left + rect.width / 2 - dockW / 2));
    const top = Math.min(window.innerHeight - 90, rect.bottom + 10);

    const cl = document.documentElement.classList;
    const activeId = cl.contains('jungle') ? 'jungle'
      : cl.contains('girly') ? 'girly'
      : cl.contains('lagoon') ? 'lagoon'
      : cl.contains('fairground') ? 'fairground' : 'dark';

    themeDockEl = document.createElement('div');
    themeDockEl.className = 'pf-theme-wheel-overlay';
    themeDockEl.addEventListener('click', (e) => {
      if (e.target === themeDockEl) closeThemeWheel();
    });

    const bar = document.createElement('div');
    bar.className = 'pf-theme-wheel-bar';
    bar.style.left = left.toFixed(0) + 'px';
    bar.style.top = top.toFixed(0) + 'px';
    bar.style.width = dockW.toFixed(0) + 'px';

    bar.innerHTML = THEME_WHEEL_ITEMS.map((t) => `
      <button type="button" data-theme-id="${t.id}" class="pf-theme-wheel-item ${t.id === activeId ? 'is-current' : ''}">
        <span class="pf-theme-wheel-dot" style="background:${t.dot};">${t.emoji}</span>
        <span>${t.label}</span>
      </button>
    `).join('');

    bar.querySelectorAll('button[data-theme-id]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        applyThemeFromWheel(b.dataset.themeId);
      });
    });

    themeDockEl.appendChild(bar);
    document.body.appendChild(themeDockEl);
    requestAnimationFrame(() => themeDockEl && themeDockEl.classList.add('is-active'));
  }

  function bindAnimBtnLongPress(btn) {
    if (!btn || btn.dataset.pfThemeWheelBound === '1') return;
    btn.dataset.pfThemeWheelBound = '1';

    const startHold = () => {
      if (themeHoldTimer) clearTimeout(themeHoldTimer);
      themeHoldTimer = setTimeout(() => {
        themeHoldTimer = null;
        openThemeWheel(btn);
      }, 360);
    };
    const cancelHold = () => {
      if (themeHoldTimer) { clearTimeout(themeHoldTimer); themeHoldTimer = null; }
    };

    btn.addEventListener('touchstart', startHold, { passive: true });
    btn.addEventListener('touchend', cancelHold, { passive: true });
    btn.addEventListener('touchcancel', cancelHold, { passive: true });
    btn.addEventListener('mousedown', (e) => { if (e.button === 0) startHold(); });
    btn.addEventListener('mouseup', cancelHold);
    btn.addEventListener('mouseleave', cancelHold);
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindAnimBtnLongPress(document.getElementById('minimal-anim-btn'));
    bindAnimBtnLongPress(document.getElementById('btn-anim-toggle'));
  });
})();


/* ============================================================================
   PatriFlow v14.2.3 — Coup d'oeil furtif, Roue radiale + Opération & Cartes Folles
   ============================================================================ */
(function () {
  'use strict';

  // ==========================================================================
  // #1 APPUI LONG SUR L'OEIL CONFIDENTIALITÉ -> « COUP D'OEIL FURTIF »
  // ==========================================================================
  let peekTimer = null;
  let isPeekingPrivacy = false;
  let peekBadgeEl = null;

  function startPrivacyPeek() {
    if (!state || !state.meta || !state.meta.privacyMode || isPeekingPrivacy) return;
    isPeekingPrivacy = true;
    window._pfLongPressBlockClickUntil = Date.now() + 500;
    document.documentElement.classList.remove('privacy-mode');
    document.documentElement.classList.add('pf-privacy-peeking');
    if (typeof window.pfHaptic === 'function') window.pfHaptic(12);
    if (typeof playFX === 'function') playFX('tab');

    if (!peekBadgeEl) {
      peekBadgeEl = document.createElement('div');
      peekBadgeEl.className = 'pf-peek-banner';
      peekBadgeEl.textContent = '👁️ Coup d’œil furtif · Relâchez pour reverrouiller';
      document.body.appendChild(peekBadgeEl);
    }
    requestAnimationFrame(() => peekBadgeEl && peekBadgeEl.classList.add('is-active'));
  }

  function stopPrivacyPeek() {
    if (peekTimer) { clearTimeout(peekTimer); peekTimer = null; }
    if (!isPeekingPrivacy) return;
    isPeekingPrivacy = false;
    window._pfLongPressBlockClickUntil = Date.now() + 360;
    if (state && state.meta && state.meta.privacyMode) {
      document.documentElement.classList.add('privacy-mode');
    }
    document.documentElement.classList.remove('pf-privacy-peeking');
    if (typeof window.pfHaptic === 'function') window.pfHaptic(8);
    if (peekBadgeEl) {
      const el = peekBadgeEl;
      peekBadgeEl = null;
      el.classList.remove('is-active');
      setTimeout(() => el.remove(), 180);
    }
  }

  function bindPrivacyPeekBtn(btn) {
    if (!btn || btn.dataset.pfPeekBound === '1') return;
    btn.dataset.pfPeekBound = '1';
    const onDown = () => {
      if (!state || !state.meta || !state.meta.privacyMode) return;
      if (peekTimer) clearTimeout(peekTimer);
      peekTimer = setTimeout(() => {
        peekTimer = null;
        startPrivacyPeek();
      }, 280);
    };
    btn.addEventListener('touchstart', onDown, { passive: true });
    btn.addEventListener('touchend', stopPrivacyPeek, { passive: true });
    btn.addEventListener('touchcancel', stopPrivacyPeek, { passive: true });
    btn.addEventListener('mousedown', (e) => { if (e.button === 0) onDown(); });
  }
  window.addEventListener('mouseup', stopPrivacyPeek);

  // ==========================================================================
  // #2 APPUI LONG SUR « + OPÉRATION » -> « ROUE RADIALE EXPRESS »
  // ==========================================================================
  let radialTimer = null;
  let radialStartX = 0;
  let radialStartY = 0;
  let radialOverlay = null;
  let radialHoveredIdx = -1;
  let radialItems = [];

  function getTopRadialCategories() {
    const freq = {};
    const txs = (state && state.budget && Array.isArray(state.budget.transactions)) ? state.budget.transactions : [];
    txs.forEach((t) => {
      if (t && t.type === 'depense' && t.categorie) {
        freq[t.categorie] = (freq[t.categorie] || 0) + 1;
      }
    });
    const allDep = (state && state.budget && Array.isArray(state.budget.categoriesDepenses))
      ? state.budget.categoriesDepenses
      : ['Courses', 'Transport', 'Loisirs & Sorties'];
    const sorted = [...new Set([...Object.keys(freq).sort((a, b) => freq[b] - freq[a]), ...allDep])];
    const top3 = sorted.slice(0, 3).map((cat, idx) => {
      const st = typeof getCategoryStyle === 'function' ? getCategoryStyle(cat, idx) : { color: '#3B82F6', icon: '💸' };
      return {
        type: 'depense',
        categorie: cat,
        icon: st.icon || '💸',
        color: st.color || '#3B82F6'
      };
    });
    top3.push({
      type: 'epargne',
      categorie: 'Épargne',
      icon: '🪙',
      color: '#8B5CF6'
    });
    return top3;
  }

  function closeRadialWheel(triggerSelection) {
    if (radialTimer) { clearTimeout(radialTimer); radialTimer = null; }
    if (!radialOverlay) return;
    const ov = radialOverlay;
    const chosen = (triggerSelection && radialHoveredIdx >= 0) ? radialItems[radialHoveredIdx] : null;
    radialOverlay = null;
    radialHoveredIdx = -1;
    window._pfLongPressBlockClickUntil = Date.now() + 380;

    ov.classList.remove('is-active');
    setTimeout(() => ov.remove(), 180);

    if (chosen && typeof openMinimalTxSheet === 'function') {
      if (typeof window.pfHaptic === 'function') window.pfHaptic([12, 18]);
      if (typeof playFX === 'function') playFX('tab');
      const enc = chosen.type === 'depense' ? encodeURIComponent(chosen.categorie) : null;
      openMinimalTxSheet(chosen.type, enc);
      setTimeout(() => {
        const amt = document.getElementById('min-sheet-amount');
        if (amt) amt.focus();
      }, 120);
    }
  }

  function updateRadialHover(cx, cy) {
    if (!radialOverlay) return;
    const bubbles = Array.from(radialOverlay.querySelectorAll('.pf-radial-bubble'));
    let bestIdx = -1;
    let bestDist = 76;
    bubbles.forEach((b, idx) => {
      const r = b.getBoundingClientRect();
      const dist = Math.hypot(cx - (r.left + r.width / 2), cy - (r.top + r.height / 2));
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    if (bestIdx !== radialHoveredIdx) {
      radialHoveredIdx = bestIdx;
      if (bestIdx >= 0 && typeof window.pfHaptic === 'function') window.pfHaptic(8);
    }
    bubbles.forEach((b, idx) => b.classList.toggle('is-hover', idx === radialHoveredIdx));
  }

  function openRadialWheel(cx, cy) {
    if (radialOverlay) return;
    window._pfLongPressBlockClickUntil = Date.now() + 500;
    if (typeof window.pfHaptic === 'function') window.pfHaptic([16, 22]);
    if (typeof playFX === 'function') playFX('tab');

    radialItems = getTopRadialCategories();
    radialHoveredIdx = -1;

    const vw = window.innerWidth || 360;
    const vh = window.innerHeight || 720;
    const anchorX = Math.max(96, Math.min(vw - 96, cx));
    const anchorY = Math.max(124, Math.min(vh - 96, cy));
    const openDown = anchorY < 165;
    const angles = openDown
      ? [Math.PI * 0.16, Math.PI * 0.39, Math.PI * 0.61, Math.PI * 0.84]
      : [-Math.PI * 0.84, -Math.PI * 0.61, -Math.PI * 0.39, -Math.PI * 0.16];
    const radius = 92;

    radialOverlay = document.createElement('div');
    radialOverlay.className = 'pf-radial-overlay';
    radialOverlay.addEventListener('click', (e) => {
      if (e.target === radialOverlay) closeRadialWheel(false);
    });

    const centerDot = document.createElement('div');
    centerDot.className = 'pf-radial-center';
    centerDot.style.left = anchorX.toFixed(0) + 'px';
    centerDot.style.top = anchorY.toFixed(0) + 'px';
    centerDot.innerHTML = '<span>⚡</span>';
    radialOverlay.appendChild(centerDot);

    radialItems.forEach((item, idx) => {
      const ang = angles[idx];
      const bx = anchorX + Math.cos(ang) * radius;
      const by = anchorY + Math.sin(ang) * radius;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pf-radial-bubble';
      btn.style.left = bx.toFixed(0) + 'px';
      btn.style.top = by.toFixed(0) + 'px';
      btn.style.setProperty('--rad-col', item.color || '#3B82F6');
      btn.innerHTML = `<span class="pf-radial-ico">${item.icon}</span><span class="pf-radial-lbl">${item.categorie}</span>`;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        radialHoveredIdx = idx;
        closeRadialWheel(true);
      });
      radialOverlay.appendChild(btn);
    });

    document.body.appendChild(radialOverlay);
    requestAnimationFrame(() => radialOverlay && radialOverlay.classList.add('is-active'));
  }

  function isOperationBtn(target) {
    if (!target || !target.closest) return null;
    return target.closest('[data-pf-op-radial="1"]');
  }

  function onOpStart(cx, cy, target) {
    if (!isOperationBtn(target)) return;
    if (radialTimer) clearTimeout(radialTimer);
    radialStartX = cx;
    radialStartY = cy;
    radialTimer = setTimeout(() => {
      radialTimer = null;
      openRadialWheel(radialStartX, radialStartY);
    }, 320);
  }
  function onOpMove(cx, cy, ev) {
    if (radialOverlay) {
      if (ev && ev.cancelable) ev.preventDefault();
      updateRadialHover(cx, cy);
      return;
    }
    if (radialTimer && Math.hypot(cx - radialStartX, cy - radialStartY) > 12) {
      clearTimeout(radialTimer);
      radialTimer = null;
    }
  }
  function onOpEnd() {
    if (radialOverlay) {
      closeRadialWheel(true);
    } else if (radialTimer) {
      clearTimeout(radialTimer);
      radialTimer = null;
    }
  }

  document.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 1) onOpStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (e.touches && e.touches.length === 1) onOpMove(e.touches[0].clientX, e.touches[0].clientY, e);
  }, { passive: false });
  document.addEventListener('touchend', onOpEnd, { passive: true });
  document.addEventListener('touchcancel', () => closeRadialWheel(false), { passive: true });
  document.addEventListener('mousedown', (e) => { if (e.button === 0) onOpStart(e.clientX, e.clientY, e.target); });
  window.addEventListener('mousemove', (e) => onOpMove(e.clientX, e.clientY, e));
  window.addEventListener('mouseup', onOpEnd);

  // ==========================================================================
  // #3 BOUTON CACHÉ « 🃏 CARTES FOLLES » (si ✨ ON)
  // ==========================================================================
  const CRAZY_STORAGE_KEY = 'patriflow_crazy_cards_v1';
  let crazyCardsOn = true;
  try {
    const savedCrazy = localStorage.getItem(CRAZY_STORAGE_KEY);
    crazyCardsOn = savedCrazy === null ? true : savedCrazy === 'on';
  } catch (_) {
    crazyCardsOn = true;
  }
  let crazyRaf = null;
  let crazyPhase = 0;

  function clearCrazyTransforms() {
    document.querySelectorAll('.pf-crazy-target').forEach((el) => {
      el.classList.remove('pf-crazy-target');
      el.style.transition = '';
      if (el.classList.contains('min-stack-card') && el.dataset.baseStackTransform) {
        el.style.transform = el.dataset.baseStackTransform;
      } else {
        el.style.transform = '';
      }
      el.style.removeProperty('--holo-x');
      el.style.removeProperty('--holo-y');
      el.style.removeProperty('--holo-angle');
    });
  }

  function stepCrazyCards() {
    if (!crazyCardsOn || !document.documentElement.classList.contains('pf-ambient-active')) {
      crazyRaf = null;
      clearCrazyTransforms();
      return;
    }
    crazyRaf = requestAnimationFrame(stepCrazyCards);
    if (document.hidden || window._pfInspectingCard) return;

    crazyPhase += 0.048;
    const cards = document.querySelectorAll('.min-wallet-card[data-wallet-key]');
    cards.forEach((card, idx) => {
      if (card.dataset.walletKey === '__add__' || card.offsetParent === null) return;

      if (card.classList.contains('min-stack-card')) {
        // En Pile 3D : UNIQUEMENT la 1re carte au premier plan (zIndex 40) en mode ULTRA FOLLE
        // Avancée en Z (+64px) pour zéro chevauchement avec les cartes derrière
        if (card.style.zIndex !== '40' || card.style.opacity === '0') {
          if (card.classList.contains('pf-crazy-target')) {
            card.classList.remove('pf-crazy-target');
            card.style.transition = '';
            if (card.dataset.baseStackTransform) card.style.transform = card.dataset.baseStackTransform;
          }
          return;
        }
        const p = crazyPhase;
        const rx = Math.sin(p * 1.35) * 16 + Math.cos(p * 2.1) * 4;
        const ry = Math.cos(p * 1.05) * 21 + Math.sin(p * 1.8) * 5;
        const rz = Math.sin(p * 0.85) * 3.2;
        const liftY = Math.sin(p * 1.7) * 4;
        const sc = 1.02 + Math.sin(p * 1.4) * 0.025;
        const hx = 50 + Math.cos(p * 1.15) * 44;
        const hy = 50 + Math.sin(p * 1.45) * 40;
        const hang = 115 + Math.cos(p * 1.1) * 75;

        card.style.setProperty('--holo-x', hx.toFixed(1) + '%');
        card.style.setProperty('--holo-y', hy.toFixed(1) + '%');
        card.style.setProperty('--holo-angle', hang.toFixed(1) + 'deg');

        const baseT = card.dataset.baseStackTransform || '';
        card.classList.add('pf-crazy-target');
        card.style.transition = 'none';
        card.style.transform = `${baseT} translate3d(0, ${liftY.toFixed(1)}px, 68px) scale(${sc.toFixed(3)}) rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg) rotateZ(${rz.toFixed(1)}deg)`;
      } else {
        // En Carrousel : mouvement 3D ultra-fluide
        const p = crazyPhase + idx * 0.9;
        const rx = Math.sin(p * 1.25) * 14;
        const ry = Math.cos(p * 0.98) * 18;
        const hx = 50 + Math.cos(p * 0.98) * 42;
        const hy = 50 + Math.sin(p * 1.25) * 38;
        const hang = 120 + Math.cos(p * 0.98) * 68;

        card.style.setProperty('--holo-x', hx.toFixed(1) + '%');
        card.style.setProperty('--holo-y', hy.toFixed(1) + '%');
        card.style.setProperty('--holo-angle', hang.toFixed(1) + 'deg');
        card.classList.add('pf-crazy-target');
        card.style.transform = `perspective(900px) rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)`;
      }
    });
  }

  function syncCrazyCardsUI() {
    const active = crazyCardsOn && document.documentElement.classList.contains('pf-ambient-active');
    document.documentElement.classList.toggle('pf-crazy-cards-active', active);
    const btn = document.getElementById('pf-crazy-cards-btn');
    if (btn) btn.classList.toggle('is-on', active);
    if (active) {
      if (!crazyRaf) crazyRaf = requestAnimationFrame(stepCrazyCards);
    } else {
      if (crazyRaf) { cancelAnimationFrame(crazyRaf); crazyRaf = null; }
      clearCrazyTransforms();
    }
  }

  window.pfToggleCrazyCards = function () {
    crazyCardsOn = !crazyCardsOn;
    try { localStorage.setItem(CRAZY_STORAGE_KEY, crazyCardsOn ? 'on' : 'off'); } catch (_) {}
    if (typeof window.pfHaptic === 'function') window.pfHaptic(crazyCardsOn ? [14, 24, 18] : 10);
    if (typeof playFX === 'function') playFX('tab');
    syncCrazyCardsUI();
    if (typeof showToast === 'function') {
      showToast(crazyCardsOn ? '🃏 Mode Cartes Folles activé !' : 'Mode Cartes Folles désactivé', 'info');
    }
  };

  window.pfSyncCrazyCardsButton = syncCrazyCardsUI;

  const ambObs = new MutationObserver(syncCrazyCardsUI);
  ambObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(syncCrazyCardsUI, 120);
    bindPrivacyPeekBtn(document.getElementById('minimal-privacy-btn'));
    bindPrivacyPeekBtn(document.getElementById('btn-privacy-toggle'));
  });
})();


/* ============================================================================
   PatriFlow v14.2.3 — Switch de mode express + Zoom Performance Portefeuille
   ============================================================================ */
(function () {
  'use strict';

  // --- 1. Appui long sur la pilule Gestion/Consultation -> Switch 3 modes ---
  let modeHoldTimer = null;
  let modeWheelEl = null;

  function closeModeWheel() {
    if (!modeWheelEl) return;
    const el = modeWheelEl;
    modeWheelEl = null;
    el.classList.remove('is-active');
    setTimeout(() => el.remove(), 180);
  }

  function applyModeFromWheel(modeKey) {
    closeModeWheel();
    if (typeof window.pfHaptic === 'function') window.pfHaptic(14);
    if (typeof setUiMode === 'function') {
      setUiMode(modeKey);
    } else if (typeof applyComplexityMode === 'function') {
      if (modeKey === 'minimal') applyComplexityMode('minimal');
      else if (modeKey === 'simplified') applyComplexityMode('simplified');
      else applyComplexityMode('expert');
      if (typeof saveState === 'function') saveState();
      if (typeof renderCurrentView === 'function') renderCurrentView();
    }
    if (typeof syncMinimalDrawerUI === 'function') syncMinimalDrawerUI();
  }

  function openModeWheel(anchorBtn) {
    if (!anchorBtn || modeWheelEl) return;
    window._pfLongPressBlockClickUntil = Date.now() + 480;
    if (typeof window.pfHaptic === 'function') window.pfHaptic([14, 22]);
    if (typeof playFX === 'function') playFX('tab');

    const rect = anchorBtn.getBoundingClientRect();
    const vw = window.innerWidth || 360;
    const barW = Math.min(vw - 20, 296);
    const left = Math.max(10, Math.min(vw - barW - 10, rect.left + rect.width / 2 - barW / 2));
    const top = Math.min(window.innerHeight - 96, rect.bottom + 10);

    const cl = document.documentElement.classList;
    const curMode = cl.contains('minimal-mode') ? 'minimal' : (cl.contains('simplified-mode') ? 'simplified' : 'expert');

    const items = [
      { id: 'minimal', label: 'Consultation', emoji: '👁️', sub: 'Zen' },
      { id: 'simplified', label: 'Gestion', emoji: '⚡', sub: 'Quotidien' },
      { id: 'expert', label: 'Expertise', emoji: '🧭', sub: 'Complet' }
    ];

    modeWheelEl = document.createElement('div');
    modeWheelEl.className = 'pf-theme-wheel-overlay';
    modeWheelEl.addEventListener('click', (e) => {
      if (e.target === modeWheelEl) closeModeWheel();
    });

    const bar = document.createElement('div');
    bar.className = 'pf-mode-wheel-bar';
    bar.style.left = left.toFixed(0) + 'px';
    bar.style.top = top.toFixed(0) + 'px';
    bar.style.width = barW.toFixed(0) + 'px';

    bar.innerHTML = items.map(it => `
      <button type="button" data-mode-id="${it.id}" class="pf-mode-wheel-item ${it.id === curMode ? 'is-current' : ''}">
        <span class="text-lg leading-none">${it.emoji}</span>
        <span class="text-[11px] font-extrabold">${it.label}</span>
        <span class="text-[9px] opacity-70">${it.sub}</span>
      </button>
    `).join('');

    bar.querySelectorAll('button[data-mode-id]').forEach(btn => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        applyModeFromWheel(btn.dataset.modeId);
      });
    });

    modeWheelEl.appendChild(bar);
    document.body.appendChild(modeWheelEl);
    requestAnimationFrame(() => modeWheelEl && modeWheelEl.classList.add('is-active'));
  }

  function bindModePillLongPress() {
    const btn = document.querySelector('.min-top-mode-pill');
    if (!btn || btn.dataset.pfModeWheelBound === '1') return;
    btn.dataset.pfModeWheelBound = '1';

    const startHold = () => {
      if (modeHoldTimer) clearTimeout(modeHoldTimer);
      modeHoldTimer = setTimeout(() => {
        modeHoldTimer = null;
        openModeWheel(btn);
      }, 340);
    };
    const cancelHold = () => {
      if (modeHoldTimer) { clearTimeout(modeHoldTimer); modeHoldTimer = null; }
    };

    btn.addEventListener('touchstart', startHold, { passive: true });
    btn.addEventListener('touchend', cancelHold, { passive: true });
    btn.addEventListener('touchcancel', cancelHold, { passive: true });
    btn.addEventListener('mousedown', (e) => { if (e.button === 0) startHold(); });
    btn.addEventListener('mouseup', cancelHold);
    btn.addEventListener('mouseleave', cancelHold);
  }

  // --- 2. Appui long sur la carte Portefeuille Global -> Zoom Performance ---
  let pfZoomTimer = null;
  let pfZoomStartX = 0;
  let pfZoomStartY = 0;
  let pfZoomOverlay = null;

  function closePortfolioZoom() {
    if (pfZoomTimer) { clearTimeout(pfZoomTimer); pfZoomTimer = null; }
    if (!pfZoomOverlay) return;
    const ov = pfZoomOverlay;
    pfZoomOverlay = null;
    window._pfLongPressBlockClickUntil = Date.now() + 340;
    ov.classList.remove('is-active');
    setTimeout(() => ov.remove(), 200);
  }

  function openPortfolioZoom() {
    if (pfZoomOverlay || typeof getPatrimoineStats !== 'function') return;
    if (typeof window.pfHaptic === 'function') window.pfHaptic([14, 22]);
    if (typeof playFX === 'function') playFX('tab');

    const incCheck = typeof isMobileCheckingIncluded === 'function' ? isMobileCheckingIncluded() : false;
    const stats = getPatrimoineStats({ includeChecking: incCheck });
    const poches = Object.values(stats.poches || {})
      .filter(p => p && Number(p.actuel || 0) > 0)
      .sort((a, b) => Number(b.actuel || 0) - Number(a.actuel || 0));
    const total = Math.max(1, Number(stats.totalActuel || 0));

    let weightedYieldSum = 0;
    poches.forEach(p => {
      const rate = Number(p.tauxAttendu || 0);
      weightedYieldSum += Number(p.actuel || 0) * (rate / 100);
    });
    const avgYieldPct = (weightedYieldSum / total) * 100;
    const fmtR = (v) => (typeof formatEuroRound === 'function'
      ? formatEuroRound(v)
      : Math.round(Number(v) || 0).toLocaleString('fr-FR') + ' €');

    const barsHtml = poches.slice(0, 6).map(p => {
      const pct = (Number(p.actuel || 0) / total) * 100;
      const col = p.couleur || '#3B82F6';
      return `
        <div class="space-y-1">
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-bold truncate pr-2">${p.nom}</span>
            <span class="font-extrabold shrink-0">${pct.toFixed(1).replace('.', ',')} % · ${fmtR(p.actuel)}</span>
          </div>
          <div class="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div class="h-full rounded-full" style="width:${Math.min(100, pct).toFixed(1)}%;background:${col}"></div>
          </div>
        </div>
      `;
    }).join('');

    pfZoomOverlay = document.createElement('div');
    pfZoomOverlay.className = 'pf-hold-overlay';
    pfZoomOverlay.innerHTML = `
      <div class="pf-kpi-mirror-card" style="left:50%;top:50%;transform:translate(-50%,-50%) scale(0.96);width:min(calc(100vw - 28px), 340px);">
        <div class="pf-kpi-mirror-head">✨ ZOOM PERFORMANCE · PORTEFEUILLE</div>
        <div class="flex items-baseline justify-between gap-2">
          <div class="text-xl font-black text-emerald-300">+${avgYieldPct.toFixed(2).replace('.', ',')} % / an</div>
          <div class="text-xs font-extrabold text-sky-300">+${fmtR(weightedYieldSum)} / an</div>
        </div>
        <div class="text-[10.5px] opacity-75 mb-1">Rendement annuel visé pondéré par enveloppe</div>
        <div class="space-y-2 pt-1 border-t border-white/15">
          ${barsHtml || '<div class="text-xs opacity-70">Aucun actif valorisé.</div>'}
        </div>
        <div class="pf-kpi-mirror-foot pt-1">Relâchez pour refermer</div>
      </div>
    `;
    document.body.appendChild(pfZoomOverlay);
    requestAnimationFrame(() => {
      if (pfZoomOverlay) {
        pfZoomOverlay.classList.add('is-active');
        const c = pfZoomOverlay.querySelector('.pf-kpi-mirror-card');
        if (c) c.style.transform = 'translate(-50%,-50%) scale(1)';
      }
    });
  }

  function onPfZoomStart(cx, cy, target) {
    if (!target || !target.closest) return;
    if (target.closest('button')) return;
    const card = target.closest('#min-home-portfolio-card');
    if (!card) return;
    if (pfZoomTimer) clearTimeout(pfZoomTimer);
    pfZoomStartX = cx;
    pfZoomStartY = cy;
    pfZoomTimer = setTimeout(() => {
      pfZoomTimer = null;
      openPortfolioZoom();
    }, 380);
  }
  function onPfZoomMove(cx, cy) {
    if (pfZoomTimer && Math.hypot(cx - pfZoomStartX, cy - pfZoomStartY) > 12) {
      clearTimeout(pfZoomTimer);
      pfZoomTimer = null;
    }
  }

  document.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 1) onPfZoomStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (e.touches && e.touches.length === 1) onPfZoomMove(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  document.addEventListener('touchend', closePortfolioZoom, { passive: true });
  document.addEventListener('touchcancel', closePortfolioZoom, { passive: true });
  document.addEventListener('mousedown', (e) => { if (e.button === 0) onPfZoomStart(e.clientX, e.clientY, e.target); });
  window.addEventListener('mousemove', (e) => onPfZoomMove(e.clientX, e.clientY));
  window.addEventListener('mouseup', closePortfolioZoom);

  document.addEventListener('DOMContentLoaded', bindModePillLongPress);
})();
