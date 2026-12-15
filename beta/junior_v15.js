/* ============================================================================
 * PatriFlow v15.4.0 — Profil Junior (Espace Enfant Isolé & Ludique)
 * ============================================================================
 * - Création rapide d'un Profil Junior (Prénom, Âge < 18, Tirelire, Livret A, Objectif rêve)
 * - Isolation totale (html.pf-junior-mode) : zéro accès aux comptes/montants parents
 * - Arbre Magique SVG évolutif (6 stades selon l'épargne totale)
 * - Enveloppes Junior (Tirelire, Livret A / Livret Jeune avec taux data/enums.txt)
 * - Objectifs Rêves (progress bars + bouton + Argent de poche / - Dépense + confettis)
 * - Mini-simulateur « La Magie des Intérêts » + Badges Junior
 * - Sortie sécurisée vers les profils parents (avec mot de passe parent si défini)
 * ============================================================================ */

(function () {
  'use strict';

  const JUNIOR_DREAM_EMOJIS = ['🚲', '🎮', '🎸', '✈️', '🛹', '📱', '🎧', '⚽', '🎨', '🐶', '💻', '🎁'];
  let simMonthly = 20;
  let simYears = 5;

  function escJ(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtEur(v) {
    const n = Number(v) || 0;
    return n.toLocaleString('fr-FR', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 }) + ' €';
  }

  function getEnumRate(key, fb) {
    if (typeof window.pfGetEnum === 'function') {
      const v = Number(window.pfGetEnum('TauxReglementes', key, fb));
      if (!isNaN(v) && v >= 0) return v;
    }
    return fb;
  }

  window.pfIsJuniorActive = function () {
    return Boolean(typeof state !== 'undefined' && state && state.meta && state.meta.isJunior === true && !state.meta.isFoyerView);
  };

  function ensureJuniorData() {
    if (!state) return;
    if (!state.junior || typeof state.junior !== 'object') {
      state.junior = {
        dreams: [
          { id: 'jd_1', nom: 'Mon premier grand rêve', emoji: '🚲', cible: 200 }
        ],
        history: []
      };
    }
    if (!Array.isArray(state.junior.dreams)) state.junior.dreams = [];
    if (!Array.isArray(state.junior.history)) state.junior.history = [];
    if (!state.patrimoine) state.patrimoine = {};
    if (!state.patrimoine.livrets) {
      state.patrimoine.livrets = {
        nom: 'Épargne Junior',
        categorieRisque: 'Sécurisé',
        couleur: '#10B981',
        gradient: 'from-emerald-500 to-teal-600',
        typeMarche: 'manuel',
        isInvestment: false,
        actifs: []
      };
    }
    if (!Array.isArray(state.patrimoine.livrets.actifs)) state.patrimoine.livrets.actifs = [];
  }

  function getJuniorAccounts() {
    ensureJuniorData();
    const list = [];
    Object.entries(state.patrimoine || {}).forEach(([pKey, poche]) => {
      if (!poche || !Array.isArray(poche.actifs)) return;
      poche.actifs.forEach(a => {
        if (!a || a.excludeFromPatrimoine) return;
        list.push({ pocheKey: pKey, pocheNom: poche.nom || pKey, asset: a });
      });
    });
    return list;
  }

  function getTreeStage(total) {
    if (total >= 2000) return { level: 6, title: 'Chêne Doré Légendaire', nextAt: null, emoji: '👑🌳', color: '#F59E0B', scale: 1.08 };
    if (total >= 1000) return { level: 5, title: 'Grand Arbre aux Trésors', nextAt: 2000, emoji: '🌳✨', color: '#10B981', scale: 1.0 };
    if (total >= 500)  return { level: 4, title: 'Arbre Fruitier', nextAt: 1000, emoji: '🍎🌳', color: '#22C55E', scale: 0.92 };
    if (total >= 200)  return { level: 3, title: 'Jeune Arbuste Solide', nextAt: 500, emoji: '🌿', color: '#34D399', scale: 0.82 };
    if (total >= 50)   return { level: 2, title: 'Pousse Prometteuse', nextAt: 200, emoji: '🌱', color: '#4ADE80', scale: 0.72 };
    return { level: 1, title: 'Graine Magique', nextAt: 50, emoji: '🌰', color: '#84CC16', scale: 0.62 };
  }

  function buildMagicTreeSvg(stage, total) {
    const lv = stage.level;
    const gold = lv >= 6;
    const canopyMain = gold ? '#F59E0B' : '#10B981';
    const canopyLight = gold ? '#FDE047' : '#34D399';
    const canopyDark = gold ? '#D97706' : '#059669';

    return `
      <svg viewBox="0 0 260 190" class="w-full max-w-[260px] h-auto mx-auto drop-shadow-md select-none" aria-hidden="true">
        <defs>
          <linearGradient id="pfJrSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#10B981" stop-opacity="0.06" />
          </linearGradient>
          <linearGradient id="pfJrHill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#34D399" />
            <stop offset="100%" stop-color="#059669" />
          </linearGradient>
        </defs>

        <!-- Halo céleste -->
        <circle cx="130" cy="95" r="82" fill="url(#pfJrSky)" />
        <!-- Soleil / étoiles -->
        <circle cx="208" cy="36" r="14" fill="#FDE047" opacity="0.92" />
        ${lv >= 5 ? '<text x="48" y="42" font-size="14">✨</text><text x="184" y="64" font-size="12">⭐</text>' : ''}

        <!-- Îlot herbeux -->
        <ellipse cx="130" cy="164" rx="92" ry="20" fill="url(#pfJrHill)" />
        <ellipse cx="130" cy="160" rx="74" ry="12" fill="#6EE7B7" opacity="0.45" />

        ${lv === 1 ? `
          <!-- Graine & petite pousse -->
          <ellipse cx="130" cy="153" rx="11" ry="8" fill="#92400E" />
          <path d="M130 148 Q128 134 118 128 Q130 126 132 138" fill="#4ADE80" />
          <path d="M130 148 Q134 134 144 130 Q134 128 131 140" fill="#22C55E" />
        ` : `
          <!-- Tronc évolutif -->
          <path d="M${124 - lv} 158 Q126 ${125 - lv * 3} ${126 - lv * 0.4} ${104 - lv * 4} L${134 + lv * 0.4} ${104 - lv * 4} Q134 ${125 - lv * 3} ${136 + lv} 158 Z" fill="#92400E" />
          ${lv >= 3 ? `<path d="M128 118 L108 100" stroke="#92400E" stroke-width="${3 + lv * 0.5}" stroke-linecap="round" />` : ''}
          ${lv >= 3 ? `<path d="M132 114 L152 96" stroke="#92400E" stroke-width="${3 + lv * 0.5}" stroke-linecap="round" />` : ''}

          <!-- Feuillage -->
          <circle cx="130" cy="${96 - lv * 5}" r="${22 + lv * 5.5}" fill="${canopyMain}" />
          ${lv >= 3 ? `<circle cx="${102 - lv * 2}" cy="${104 - lv * 3}" r="${16 + lv * 3.5}" fill="${canopyDark}" />` : ''}
          ${lv >= 3 ? `<circle cx="${158 + lv * 2}" cy="${104 - lv * 3}" r="${16 + lv * 3.5}" fill="${canopyLight}" />` : ''}
          ${lv >= 4 ? `<circle cx="130" cy="${72 - lv * 4}" r="${18 + lv * 3}" fill="${canopyLight}" />` : ''}

          <!-- Fruits / Pièces magiques -->
          ${lv >= 4 ? `
            <circle cx="112" cy="88" r="5" fill="#F43F5E" />
            <circle cx="148" cy="82" r="5" fill="#F43F5E" />
            <circle cx="130" cy="64" r="5" fill="#FBBF24" />
          ` : ''}
          ${lv >= 5 ? `
            <circle cx="96" cy="98" r="5" fill="#FBBF24" />
            <circle cx="164" cy="96" r="5" fill="#FBBF24" />
          ` : ''}
          ${lv >= 6 ? `
            <text x="120" y="50" font-size="20">👑</text>
          ` : ''}
        `}
      </svg>
    `;
  }

  // ==========================================================================
  // 1. MODALE CRÉATION RAPIDE D'UN PROFIL JUNIOR (depuis #profiles-modal)
  // ==========================================================================
  function ensureJuniorCreateModal() {
    let m = document.getElementById('pf-junior-create-modal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'pf-junior-create-modal';
    m.className = 'fixed inset-0 z-[10075] bg-slate-950/75 backdrop-blur-sm hidden items-center justify-center p-4';
    m.innerHTML = `
      <div class="pf-card w-full max-w-md p-5 space-y-4 shadow-2xl border border-emerald-400/40">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <span class="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center text-xl shadow-sm">🌱</span>
            <div>
              <h3 class="text-base font-display font-extrabold">Créer un Profil Junior</h3>
              <p class="text-[11px] text-slate-500 dark:text-slate-400">Espace enfant 100 % isolé et ludique</p>
            </div>
          </div>
          <button type="button" onclick="window.pfCloseJuniorCreateModal()" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">✕</button>
        </div>

        <form id="pf-junior-create-form" class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">Prénom de l'enfant</label>
              <input type="text" id="jr-create-prenom" required placeholder="Ex : Léo, Emma..." class="pf-input w-full px-3 py-2 text-sm rounded-xl" />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">Âge</label>
              <input type="number" id="jr-create-age" min="1" max="17" value="10" required class="pf-input w-full px-3 py-2 text-sm rounded-xl" />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">Tirelire actuelle (€)</label>
              <input type="number" id="jr-create-tirelire" min="0" step="0.5" value="25" class="pf-input w-full px-3 py-2 text-sm rounded-xl" />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">Livret A / Épargne (€)</label>
              <input type="number" id="jr-create-livret" min="0" step="1" value="150" class="pf-input w-full px-3 py-2 text-sm rounded-xl" />
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2">
            <div class="col-span-2">
              <label class="block text-xs font-bold text-slate-500 mb-1">Premier objectif rêve</label>
              <input type="text" id="jr-create-dream-name" placeholder="Ex : Vélo, Console..." value="Mon vélo" class="pf-input w-full px-3 py-2 text-sm rounded-xl" />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">Cible (€)</label>
              <input type="number" id="jr-create-dream-target" min="5" step="5" value="250" class="pf-input w-full px-3 py-2 text-sm rounded-xl" />
            </div>
          </div>

          <div class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-700 dark:text-emerald-300">
            🔒 <strong>Sécurité parents :</strong> cet espace n'a aucun accès aux comptes, montants ni budgets des autres profils.
          </div>

          <div class="flex items-center justify-end gap-2 pt-2">
            <button type="button" onclick="window.pfCloseJuniorCreateModal()" class="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Annuler</button>
            <button type="submit" class="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-emerald-500 to-teal-600 shadow-md active:scale-95 transition">🌱 Lancer l'espace Junior</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(m);
    m.querySelector('#pf-junior-create-form').addEventListener('submit', function (e) {
      e.preventDefault();
      createJuniorProfileFromModal();
    });
    return m;
  }

  window.pfOpenJuniorCreateModal = function () {
    const m = ensureJuniorCreateModal();
    if (typeof closeProfilesModal === 'function') closeProfilesModal();
    m.classList.remove('hidden');
    m.classList.add('flex');
  };

  window.pfCloseJuniorCreateModal = function () {
    const m = document.getElementById('pf-junior-create-modal');
    if (m) {
      m.classList.add('hidden');
      m.classList.remove('flex');
    }
  };

  function createJuniorProfileFromModal() {
    const prenom = (document.getElementById('jr-create-prenom').value || '').trim();
    const age = Math.min(17, Math.max(1, parseInt(document.getElementById('jr-create-age').value, 10) || 10));
    const tirelire = Math.max(0, parseFloat(document.getElementById('jr-create-tirelire').value) || 0);
    const livret = Math.max(0, parseFloat(document.getElementById('jr-create-livret').value) || 0);
    const dreamName = (document.getElementById('jr-create-dream-name').value || 'Mon grand rêve').trim();
    const dreamTarget = Math.max(5, parseFloat(document.getElementById('jr-create-dream-target').value) || 200);
    if (!prenom) return;

    const uid10 = typeof generateUserId10 === 'function' ? generateUserId10() : String(Date.now()).slice(-10);
    const today = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
    const livretRate = age >= 12 ? getEnumRate('LivretJeune', 1.7) : getEnumRate('LivretA', 1.7);

    const newProf = structuredClone(DEFAULT_DATA);
    newProf.meta.uid = uid10;
    newProf.meta.prenom = prenom;
    newProf.meta.nom = '';
    newProf.meta.age = age;
    newProf.meta.profilNom = prenom;
    newProf.meta.isJunior = true;
    newProf.meta.theme = 'jungle';
    newProf.meta.derniereMiseAJour = today;
    newProf.meta.fileName = typeof buildProfileFileName === 'function' ? buildProfileFileName(uid10) : `data-${uid10}.json`;

    const actifs = [];
    if (tirelire > 0 || livret === 0) {
      actifs.push({ id: 'jr_tir_' + Date.now(), nom: 'Ma Tirelire', positions: 1, investi: tirelire, actuel: tirelire, tauxAttendu: 0, operations: [] });
    }
    if (livret > 0) {
      actifs.push({ id: 'jr_liv_' + (Date.now() + 1), nom: age >= 12 ? 'Livret Jeune' : 'Livret A', positions: 1, investi: livret, actuel: livret, tauxAttendu: livretRate, operations: [] });
    }
    newProf.patrimoine = {
      livrets: {
        nom: 'Épargne Junior',
        categorieRisque: 'Sécurisé',
        couleur: '#10B981',
        gradient: 'from-emerald-500 to-teal-600',
        typeMarche: 'manuel',
        isInvestment: false,
        actifs
      }
    };
    newProf.junior = {
      dreams: [{ id: 'jd_' + Date.now(), nom: dreamName, emoji: '🚲', cible: dreamTarget }],
      history: [{ id: 'jh_' + Date.now(), date: today, delta: tirelire + livret, label: 'Départ de mon Arbre Magique 🌱' }]
    };

    profilesStore.profiles[uid10] = newProf;
    window.pfCloseJuniorCreateModal();
    if (typeof activateProfile === 'function') {
      activateProfile(uid10);
    }
    if (typeof playFX === 'function') playFX('success');
    if (typeof showToast === 'function') showToast(`🌱 Bienvenue dans l'espace Junior de ${prenom} !`, 'success');
  }

  // ==========================================================================
  // 2. ACTIONS ENFANT : + ARGENT DE POCHE, - DÉPENSE, OBJECTIFS RÊVES
  // ==========================================================================
  window.pfJuniorQuickMove = function (isAdd) {
    ensureJuniorData();
    const accounts = getJuniorAccounts();
    if (!accounts.length) {
      state.patrimoine.livrets.actifs.push({ id: 'jr_tir_' + Date.now(), nom: 'Ma Tirelire', positions: 1, investi: 0, actuel: 0, tauxAttendu: 0, operations: [] });
    }
    const targetAcc = getJuniorAccounts()[0];
    const amtStr = window.prompt(isAdd ? 'Combien ajoutes-tu dans ta tirelire (€) ?' : 'Combien dépenses-tu (€) ?', isAdd ? '10' : '5');
    if (amtStr === null) return;
    const amt = Math.abs(parseFloat(String(amtStr).replace(',', '.')) || 0);
    if (amt <= 0) return;

    const reason = window.prompt(isAdd ? 'D\'où vient cet argent ? (ex : Argent de poche, Anniversaire…)' : 'Qu\'as-tu acheté ? (ex : Livre, Glace…)', isAdd ? 'Argent de poche' : 'Plaisir') || (isAdd ? 'Argent de poche' : 'Dépense');
    const delta = isAdd ? amt : -amt;
    targetAcc.asset.actuel = Math.max(0, Number(((Number(targetAcc.asset.actuel) || 0) + delta).toFixed(2)));
    targetAcc.asset.investi = targetAcc.asset.actuel;

    const today = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
    state.junior.history.unshift({ id: 'jh_' + Date.now(), date: today, delta, label: reason.trim() });
    if (state.junior.history.length > 30) state.junior.history = state.junior.history.slice(0, 30);

    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX(isAdd ? 'revenu' : 'depense');
    if (isAdd && typeof launchConfetti === 'function') {
      try { launchConfetti(window.innerWidth * 0.5, window.innerHeight * 0.35); } catch (e) {}
    }
    window.pfRenderJuniorShell();
  };

  window.pfJuniorAddDream = function () {
    ensureJuniorData();
    const nom = window.prompt('Quel est ton nouveau rêve ? (ex : Console, Guitare, Skate…)');
    if (!nom || !nom.trim()) return;
    const cibleStr = window.prompt('Combien coûte-t-il (€) ?', '100');
    const cible = Math.max(5, parseFloat(String(cibleStr || '').replace(',', '.')) || 100);
    const emoji = JUNIOR_DREAM_EMOJIS[state.junior.dreams.length % JUNIOR_DREAM_EMOJIS.length];
    state.junior.dreams.push({ id: 'jd_' + Date.now(), nom: nom.trim(), emoji, cible });
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('success');
    window.pfRenderJuniorShell();
  };

  window.pfJuniorDeleteDream = function (id) {
    ensureJuniorData();
    state.junior.dreams = state.junior.dreams.filter(d => String(d.id) !== String(id));
    if (typeof saveState === 'function') saveState();
    window.pfRenderJuniorShell();
  };

  window.pfJuniorUpdateSim = function (key, val) {
    if (key === 'monthly') simMonthly = Math.max(1, Math.min(200, Number(val) || 10));
    if (key === 'years') simYears = Math.max(1, Math.min(18, Number(val) || 5));
    window.pfRenderJuniorShell();
  };

  window.pfJuniorExitToParents = function () {
    if (typeof openProfilesModal === 'function') {
      openProfilesModal();
    }
  };

  // ==========================================================================
  // 3. RENDU DU COCKPIT PLEIN ÉCRAN #pf-junior-shell
  // ==========================================================================
  function ensureJuniorShellDom() {
    let el = document.getElementById('pf-junior-shell');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'pf-junior-shell';
    el.className = 'hidden min-h-screen w-full pb-12';
    document.body.appendChild(el);
    return el;
  }

  window.pfSyncJuniorMode = function () {
    const isJr = window.pfIsJuniorActive();
    document.documentElement.classList.toggle('pf-junior-mode', isJr);
    const shell = ensureJuniorShellDom();
    shell.classList.toggle('hidden', !isJr);
    if (isJr) {
      window.pfRenderJuniorShell();
    }
  };

  window.pfRenderJuniorShell = function () {
    if (!window.pfIsJuniorActive()) return;
    ensureJuniorData();
    const shell = ensureJuniorShellDom();

    const accounts = getJuniorAccounts();
    const total = accounts.reduce((s, x) => s + (Number(x.asset.actuel) || 0), 0);
    const annualInterest = accounts.reduce((s, x) => {
      const rate = Number(x.asset.tauxAttendu) || 0;
      return s + (Number(x.asset.actuel) || 0) * (rate / 100);
    }, 0);

    const stage = getTreeStage(total);
    const nextPct = stage.nextAt ? Math.min(100, Math.round((total / stage.nextAt) * 100)) : 100;
    const prenom = (state.meta && (state.meta.prenom || state.meta.profilNom)) || 'Junior';
    const ageStr = state.meta && state.meta.age ? `${state.meta.age} ans` : 'Espace Junior';

    // Simulation « La Magie des Intérêts » (taux moyen 3 % éducatif ou taux livret)
    const simRate = Math.max(getEnumRate('LivretA', 1.7), 3.0) / 100;
    let simCap = total;
    for (let y = 0; y < simYears; y++) {
      simCap = (simCap + simMonthly * 12) * (1 + simRate);
    }
    const simPut = total + simMonthly * 12 * simYears;
    const simMagic = Math.max(0, simCap - simPut);

    // Badges Junior
    const badges = [
      { ico: '🪙', label: 'Première pièce', ok: total > 0 },
      { ico: '🐿️', label: 'Écureuil (50 €)', ok: total >= 50 },
      { ico: '🌟', label: 'Cap 100 €', ok: total >= 100 },
      { ico: '🚀', label: 'Cap 500 €', ok: total >= 500 },
      { ico: '👑', label: 'Cap 1 000 €', ok: total >= 1000 },
      { ico: '🎯', label: 'Rêve atteint', ok: state.junior.dreams.some(d => total >= (Number(d.cible) || 1)) }
    ];

    const dreamsHtml = state.junior.dreams.length > 0
      ? state.junior.dreams.map(d => {
          const target = Math.max(1, Number(d.cible) || 100);
          const pct = Math.min(100, Math.round((total / target) * 100));
          const done = total >= target;
          return `
            <div class="p-3.5 rounded-2xl bg-white/90 dark:bg-slate-800/90 border ${done ? 'border-emerald-400 shadow-sm' : 'border-slate-200/70 dark:border-slate-700/70'} space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="text-xl">${escJ(d.emoji || '🎯')}</span>
                  <div class="min-w-0">
                    <div class="text-xs font-extrabold truncate">${escJ(d.nom)}</div>
                    <div class="text-[10.5px] text-slate-500 dark:text-slate-400">${done ? '🎉 Objectif atteint !' : `Encore ${fmtEur(Math.max(0, target - total))}`}</div>
                  </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <span class="text-xs font-extrabold ${done ? 'text-emerald-500' : 'text-indigo-600 dark:text-indigo-400'}">${pct} %</span>
                  <button type="button" onclick="window.pfJuniorDeleteDream('${escJ(d.id)}')" class="text-[11px] text-slate-400 hover:text-rose-500 px-1" title="Supprimer">✕</button>
                </div>
              </div>
              <div class="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div class="h-full rounded-full transition-all duration-500 ${done ? 'bg-gradient-to-r from-emerald-400 to-teal-500' : 'bg-gradient-to-r from-sky-400 to-indigo-500'}" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        }).join('')
      : `<div class="text-xs text-slate-500 text-center py-3">Ajoute ton premier objectif rêve pour suivre ta progression !</div>`;

    const accountsHtml = accounts.map(x => {
      const rate = Number(x.asset.tauxAttendu) || 0;
      return `
        <div class="flex items-center justify-between gap-2 p-3 rounded-2xl bg-white/85 dark:bg-slate-800/85 border border-slate-200/70 dark:border-slate-700/70">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center text-base shrink-0">${rate > 0 ? '🏦' : '🐷'}</span>
            <div class="min-w-0">
              <div class="text-xs font-extrabold truncate">${escJ(x.asset.nom)}</div>
              <div class="text-[10.5px] text-slate-500 dark:text-slate-400">${rate > 0 ? `Rapporte ${rate.toFixed(1).replace('.', ',')} % / an` : 'Tirelire disponible'}</div>
            </div>
          </div>
          <div class="text-sm font-display font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0">${fmtEur(x.asset.actuel)}</div>
        </div>
      `;
    }).join('');

    const histHtml = state.junior.history.slice(0, 6).map(h => `
      <div class="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
        <div class="min-w-0">
          <div class="font-bold truncate">${escJ(h.label)}</div>
          <div class="text-[10px] text-slate-400">${escJ(h.date)}</div>
        </div>
        <span class="font-extrabold shrink-0 ${h.delta >= 0 ? 'text-emerald-500' : 'text-rose-500'}">${h.delta >= 0 ? '+' : ''}${fmtEur(h.delta)}</span>
      </div>
    `).join('');

    shell.innerHTML = `
      <div class="max-w-2xl mx-auto px-4 pt-4 space-y-5">
        <!-- En-tête Junior sécurisé -->
        <header class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            ${typeof window.pfBuildAvatarHtml === 'function'
              ? window.pfBuildAvatarHtml(state.meta, { sizeCls: 'w-11 h-11', textCls: 'text-xl', active: true })
              : `<span class="w-11 h-11 rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center text-xl">🌱</span>`
            }
            <div class="min-w-0">
              <div class="text-base font-display font-extrabold truncate">Coucou ${escJ(prenom)} !</div>
              <div class="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">🌱 Espace Junior · ${escJ(ageStr)}</div>
            </div>
          </div>
          <button type="button" onclick="window.pfJuniorExitToParents()" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700 text-xs font-extrabold text-slate-600 dark:text-slate-200 shadow-xs active:scale-95 transition">
            <span>🔒</span>
            <span>Parents</span>
          </button>
        </header>

        <!-- Carte Hero : Mon Arbre Magique -->
        <div class="pf-card p-5 text-center space-y-3 bg-gradient-to-b from-emerald-50/90 via-white to-sky-50/80 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/40 border border-emerald-300/60 dark:border-emerald-500/30 shadow-lg">
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <span>${stage.emoji}</span>
            <span>Niveau ${stage.level} · ${stage.title}</span>
          </div>

          ${buildMagicTreeSvg(stage, total)}

          <div>
            <div class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Mon Trésor Total</div>
            <div class="text-4xl font-display font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight">${fmtEur(total)}</div>
            ${annualInterest >= 0.5 ? `<div class="text-xs font-bold text-sky-600 dark:text-sky-400 mt-0.5">✨ Ton épargne te rapporte ~+${fmtEur(annualInterest)} toute seule cette année !</div>` : ''}
          </div>

          ${stage.nextAt ? `
            <div class="max-w-xs mx-auto space-y-1">
              <div class="flex justify-between text-[10.5px] font-bold text-slate-500">
                <span>Prochain stade de l'arbre</span>
                <span>${fmtEur(stage.nextAt)}</span>
              </div>
              <div class="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div class="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-400" style="width:${nextPct}%"></div>
              </div>
            </div>
          ` : `<div class="text-xs font-extrabold text-amber-500">🏆 Niveau maximum atteint — Bravo !</div>`}

          <div class="grid grid-cols-2 gap-2.5 pt-2">
            <button type="button" onclick="window.pfJuniorQuickMove(true)" class="py-3 px-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-extrabold shadow-md active:scale-95 transition">
              + Argent de poche
            </button>
            <button type="button" onclick="window.pfJuniorQuickMove(false)" class="py-3 px-3 rounded-2xl bg-white dark:bg-slate-800 border border-rose-300/70 dark:border-rose-500/40 text-rose-500 text-xs font-extrabold shadow-xs active:scale-95 transition">
              - Une dépense
            </button>
          </div>
        </div>

        <!-- Mes Objectifs Rêves -->
        <div class="pf-card p-5 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-sm font-display font-extrabold">🎯 Mes Objectifs Rêves</h2>
            <button type="button" onclick="window.pfJuniorAddDream()" class="px-3 py-1.5 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-xs font-extrabold active:scale-95 transition">+ Nouveau rêve</button>
          </div>
          <div class="space-y-2.5">${dreamsHtml}</div>
        </div>

        <!-- Mes Enveloppes Junior -->
        <div class="pf-card p-5 space-y-3">
          <h2 class="text-sm font-display font-extrabold">🏦 Ma Tirelire &amp; Mes Livrets</h2>
          <div class="space-y-2">${accountsHtml}</div>
        </div>

        <!-- Mini-Simulateur : La Magie des Intérêts -->
        <div class="pf-card p-5 space-y-3.5 border border-sky-400/30">
          <div>
            <h2 class="text-sm font-display font-extrabold">🪄 La Magie des Intérêts</h2>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">Découvre combien tu auras si tu épargnes un peu chaque mois</p>
          </div>
          <div class="space-y-2.5">
            <div>
              <div class="flex justify-between text-xs font-bold mb-1">
                <span>Si j'ajoute chaque mois</span>
                <span class="text-emerald-600 dark:text-emerald-400">${simMonthly} € / mois</span>
              </div>
              <input type="range" min="5" max="150" step="5" value="${simMonthly}" oninput="window.pfJuniorUpdateSim('monthly', this.value)" class="w-full accent-emerald-500" />
            </div>
            <div>
              <div class="flex justify-between text-xs font-bold mb-1">
                <span>Pendant</span>
                <span class="text-indigo-600 dark:text-indigo-400">${simYears} an${simYears > 1 ? 's' : ''}</span>
              </div>
              <input type="range" min="1" max="15" step="1" value="${simYears}" oninput="window.pfJuniorUpdateSim('years', this.value)" class="w-full accent-indigo-500" />
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2 text-center pt-1">
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80">
              <div class="text-[10px] font-bold text-slate-400">Mis de côté</div>
              <div class="text-xs font-extrabold">${fmtEur(simPut)}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-amber-500/10">
              <div class="text-[10px] font-bold text-amber-600 dark:text-amber-400">Pièces magiques</div>
              <div class="text-xs font-extrabold text-amber-600 dark:text-amber-400">+${fmtEur(simMagic)}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-emerald-500/15">
              <div class="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">Total futur</div>
              <div class="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">${fmtEur(simCap)}</div>
            </div>
          </div>
        </div>

        <!-- Badges & Derniers mouvements -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="pf-card p-4 space-y-2.5">
            <h3 class="text-xs font-display font-extrabold">🏅 Mes Badges Junior</h3>
            <div class="flex flex-wrap gap-1.5">
              ${badges.map(b => `
                <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold ${b.ok ? 'bg-amber-400/20 text-amber-700 dark:text-amber-300 border border-amber-400/40' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 opacity-60'}">
                  <span>${b.ico}</span><span>${b.label}</span>
                </span>
              `).join('')}
            </div>
          </div>

          <div class="pf-card p-4 space-y-2">
            <h3 class="text-xs font-display font-extrabold">📜 Mes derniers mouvements</h3>
            <div>${histHtml || '<div class="text-[11px] text-slate-400">Aucun mouvement encore.</div>'}</div>
          </div>
        </div>
      </div>
    `;
  };

  // Initialisation au chargement
  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => window.pfSyncJuniorMode(), 80);
  });
})();
