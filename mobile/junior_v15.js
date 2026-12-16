/* ============================================================================
 * PatriFlow v16.0.1 — Profil Junior Hybride
 * ============================================================================
 * - Mode Consultation (par défaut) : Vue ludique « Mon Arbre Magique »
 *   (Arbre SVG 6 stades, Objectifs Rêves, Tirelire & Livrets, Magie des Intérêts,
 *    Badges Junior, + Argent de poche / - Dépense synchronisés avec le Budget)
 * - Modes Gestion & Expertise : Vraie appli PatriFlow allégée à 5 onglets
 *   (Accueil, Budget, Actifs, 3D sans Vases, Quartier x10 P€)
 * - 2 thèmes exclusifs Junior : junior_boy (Bleu) & junior_girl (Rose)
 * ============================================================================ */

(function () {
  'use strict';

  const JUNIOR_THEMES = ['junior_boy', 'junior_girl'];
  const JUNIOR_FORBIDDEN_VIEWS = ['simulateurs', 'immobilier', 'fiscalite'];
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

  window.pfIsJuniorTheme = function (t) {
    return JUNIOR_THEMES.includes(String(t || ''));
  };

  window.pfIsJuniorConsultActive = function () {
    if (!window.pfIsJuniorActive()) return false;
    const mode = (typeof getUiMode === 'function') ? getUiMode() : ((state && state.meta && state.meta.uiMode) || 'minimal');
    return mode === 'minimal';
  };

  function ensureJuniorData() {
    if (typeof state === 'undefined' || !state) return;
    if (!state.junior || typeof state.junior !== 'object') {
      state.junior = {
        dreams: [{ id: 'jd_1', nom: 'Mon vélo', emoji: '🚲', cible: 180 }],
        history: []
      };
    }
    if (!Array.isArray(state.junior.dreams)) state.junior.dreams = [];
    if (!Array.isArray(state.junior.history)) state.junior.history = [];
  }

  function repairJuniorBudgetIfNeeded() {
    if (typeof state === 'undefined' || !state || !state.meta || !state.meta.isJunior) return;
    const b = state.budget;
    const needsRepair = !b || !Array.isArray(b.categoriesDepenses) || !Array.isArray(b.categoriesRevenus) || !b.plafondsDepenses;
    if (!needsRepair) return;

    const today = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
    const thisMonth = today.slice(0, 7);
    const ccAcc = state.patrimoine && state.patrimoine.compte_courant && Array.isArray(state.patrimoine.compte_courant.actifs)
      ? state.patrimoine.compte_courant.actifs[0]
      : null;
    const ccVal = ccAcc ? (Number(ccAcc.actuel) || 0) : 0;

    const oldSdm = (b && b.soldesDebutMois && typeof b.soldesDebutMois === 'object') ? b.soldesDebutMois : { [thisMonth]: ccVal };
    const oldTxs = (b && Array.isArray(b.transactions)) ? b.transactions : [];

    state.budget = {
      categoriesRevenus: ['Argent de poche', 'Cadeaux / Anniversaire', 'Petits jobs', 'Autres'],
      passiveCategories: [],
      categoriesDepenses: ['Loisirs & Sorties', 'Alimentation', 'Shopping', 'Cadeaux', 'Autres'],
      soldesDebutMois: oldSdm,
      attendusMensuels: {
        [thisMonth]: {
          revenus: { 'Argent de poche': 30 },
          depenses: { 'Loisirs & Sorties': 25, 'Alimentation': 15, 'Shopping': 20, 'Cadeaux': 10, 'Autres': 10 },
          epargne: 10
        }
      },
      sousChargesMensuelles: {},
      plafondsDepenses: {
        'Épargne': 10,
        'Loisirs & Sorties': 25,
        'Alimentation': 15,
        'Shopping': 20,
        'Cadeaux': 10,
        'Autres': 10
      },
      transactions: oldTxs
    };
    if (typeof saveState === 'function') saveState();
  }

  function ensureJuniorConsultShellDom() {
    let el = document.getElementById('pf-junior-consult-shell');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'pf-junior-consult-shell';
    el.className = 'hidden min-h-screen w-full pb-12';
    document.body.appendChild(el);
    return el;
  }

  window.pfSyncJuniorMode = function () {
    const isJr = window.pfIsJuniorActive();
    document.documentElement.classList.toggle('pf-junior-mode', isJr);
    if (isJr) {
      ensureJuniorData();
      repairJuniorBudgetIfNeeded();
    }

    // Séparation stricte des thèmes Adultes vs Juniors
    if (typeof state !== 'undefined' && state && state.meta && typeof applyTheme === 'function') {
      const curTheme = state.meta.theme || 'dark';
      if (isJr && !window.pfIsJuniorTheme(curTheme)) {
        const autoTheme = state.meta.gender === 'femme' ? 'junior_girl' : 'junior_boy';
        state.meta.theme = autoTheme;
        state.meta.minimalTheme = autoTheme;
        applyTheme(autoTheme);
        if (typeof saveState === 'function') saveState();
      } else if (!isJr && window.pfIsJuniorTheme(curTheme)) {
        state.meta.theme = 'dark';
        if (window.pfIsJuniorTheme(state.meta.minimalTheme)) state.meta.minimalTheme = 'dark';
        applyTheme('dark');
        if (typeof saveState === 'function') saveState();
      } else if (isJr && !window.pfIsJuniorTheme(state.meta.minimalTheme)) {
        state.meta.minimalTheme = curTheme;
        if (typeof saveState === 'function') saveState();
      }
    }

    // Bascule Vue Consultation Junior (Arbre Magique) vs Gestion/Expertise (5 onglets)
    const isConsult = window.pfIsJuniorConsultActive();
    document.documentElement.classList.toggle('pf-junior-consult', isConsult);
    const shell = ensureJuniorConsultShellDom();
    shell.classList.toggle('hidden', !isConsult);
    if (isConsult) {
      window.pfRenderJuniorConsultView();
    }

    // Si un profil Junior est sur un onglet masqué en Gestion/Expertise, retour Accueil
    if (isJr && !isConsult && typeof currentView !== 'undefined' && JUNIOR_FORBIDDEN_VIEWS.includes(currentView)) {
      if (typeof switchView === 'function') switchView('dashboard');
    }

    // Synchroniser le tiroir mobile (thèmes Junior visibles)
    if (typeof syncMinimalDrawerUI === 'function') {
      try { syncMinimalDrawerUI(); } catch (e) {}
    }
  };

  function getJuniorAccounts() {
    ensureJuniorData();
    const list = [];
    Object.entries((state && state.patrimoine) || {}).forEach(([pKey, poche]) => {
      if (!poche || !Array.isArray(poche.actifs)) return;
      poche.actifs.forEach(a => {
        if (!a || a.excludeFromPatrimoine) return;
        list.push({ pocheKey: pKey, pocheNom: poche.nom || pKey, asset: a });
      });
    });
    return list;
  }

  function getTreeStage(total) {
    if (total >= 2000) return { level: 6, title: 'Chêne Doré Légendaire', nextAt: null, emoji: '👑🌳' };
    if (total >= 1000) return { level: 5, title: 'Grand Arbre aux Trésors', nextAt: 2000, emoji: '🌳✨' };
    if (total >= 500)  return { level: 4, title: 'Arbre Fruitier', nextAt: 1000, emoji: '🍎🌳' };
    if (total >= 200)  return { level: 3, title: 'Jeune Arbuste Solide', nextAt: 500, emoji: '🌿' };
    if (total >= 50)   return { level: 2, title: 'Pousse Prometteuse', nextAt: 200, emoji: '🌱' };
    return { level: 1, title: 'Graine Magique', nextAt: 50, emoji: '🌰' };
  }

  function buildMagicTreeSvg(stage) {
    const lv = stage.level;
    const gold = lv >= 6;
    const canopyMain = gold ? '#F59E0B' : '#10B981';
    const canopyLight = gold ? '#FDE047' : '#34D399';
    const canopyDark = gold ? '#D97706' : '#059669';

    return `
      <svg viewBox="0 0 260 190" class="w-full max-w-[240px] h-auto mx-auto drop-shadow-md select-none" aria-hidden="true">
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
        <circle cx="130" cy="95" r="82" fill="url(#pfJrSky)" />
        <circle cx="206" cy="36" r="14" fill="#FDE047" opacity="0.95" />
        ${lv >= 5 ? '<text x="48" y="42" font-size="14">✨</text><text x="184" y="64" font-size="12">⭐</text>' : ''}
        <ellipse cx="130" cy="164" rx="92" ry="20" fill="url(#pfJrHill)" />
        <ellipse cx="130" cy="160" rx="74" ry="12" fill="#6EE7B7" opacity="0.45" />
        ${lv === 1 ? `
          <ellipse cx="130" cy="153" rx="11" ry="8" fill="#92400E" />
          <path d="M130 148 Q128 134 118 128 Q130 126 132 138" fill="#4ADE80" />
          <path d="M130 148 Q134 134 144 130 Q134 128 131 140" fill="#22C55E" />
        ` : `
          <path d="M${124 - lv} 158 Q126 ${125 - lv * 3} ${126 - lv * 0.4} ${104 - lv * 4} L${134 + lv * 0.4} ${104 - lv * 4} Q134 ${125 - lv * 3} ${136 + lv} 158 Z" fill="#92400E" />
          ${lv >= 3 ? `<path d="M128 118 L108 100" stroke="#92400E" stroke-width="${3 + lv * 0.5}" stroke-linecap="round" />` : ''}
          ${lv >= 3 ? `<path d="M132 114 L152 96" stroke="#92400E" stroke-width="${3 + lv * 0.5}" stroke-linecap="round" />` : ''}
          <circle cx="130" cy="${96 - lv * 5}" r="${22 + lv * 5.5}" fill="${canopyMain}" />
          ${lv >= 3 ? `<circle cx="${102 - lv * 2}" cy="${104 - lv * 3}" r="${16 + lv * 3.5}" fill="${canopyDark}" />` : ''}
          ${lv >= 3 ? `<circle cx="${158 + lv * 2}" cy="${104 - lv * 3}" r="${16 + lv * 3.5}" fill="${canopyLight}" />` : ''}
          ${lv >= 4 ? `<circle cx="130" cy="${72 - lv * 4}" r="${18 + lv * 3}" fill="${canopyLight}" />` : ''}
          ${lv >= 4 ? `
            <circle cx="112" cy="88" r="5" fill="#F43F5E" />
            <circle cx="148" cy="82" r="5" fill="#F43F5E" />
            <circle cx="130" cy="64" r="5" fill="#FBBF24" />
          ` : ''}
          ${lv >= 5 ? `
            <circle cx="96" cy="98" r="5" fill="#FBBF24" />
            <circle cx="164" cy="96" r="5" fill="#FBBF24" />
          ` : ''}
          ${lv >= 6 ? '<text x="120" y="50" font-size="20">👑</text>' : ''}
        `}
      </svg>
    `;
  }

  window.pfJuniorToggleThemeQuick = function () {
    const cur = (state && state.meta && state.meta.theme) || 'junior_boy';
    const next = cur === 'junior_girl' ? 'junior_boy' : 'junior_girl';
    if (state && state.meta) {
      state.meta.theme = next;
      state.meta.minimalTheme = next;
      if (typeof saveState === 'function') saveState();
    }
    if (typeof applyTheme === 'function') applyTheme(next);
    if (typeof playFX === 'function') playFX('tab');
    if (typeof syncMinimalDrawerUI === 'function') {
      try { syncMinimalDrawerUI(); } catch (e) {}
    }
    if (window.pfIsJuniorConsultActive()) window.pfRenderJuniorConsultView();
    if (typeof showToast === 'function') {
      showToast(next === 'junior_girl' ? 'Thème Junior Rose activé 🧸' : 'Thème Junior Bleu activé 🎮', 'info');
    }
  };

  window.pfJuniorSwitchToGestion = function () {
    if (typeof applyComplexityMode === 'function') {
      applyComplexityMode('simplified');
    }
  };

  window.pfJuniorQuickMove = function (isAdd) {
    ensureJuniorData();
    repairJuniorBudgetIfNeeded();
    const accounts = getJuniorAccounts();
    const ccAcc = accounts.find(x => x.pocheKey === 'compte_courant') || accounts[0];
    if (!ccAcc) return;

    const amtStr = window.prompt(isAdd ? 'Combien ajoutes-tu dans ta tirelire (€) ?' : 'Combien dépenses-tu (€) ?', isAdd ? '10' : '5');
    if (amtStr === null) return;
    const amt = Math.abs(parseFloat(String(amtStr).replace(',', '.')) || 0);
    if (amt <= 0) return;

    const reason = window.prompt(
      isAdd ? "D'où vient cet argent ? (ex : Argent de poche, Anniversaire…)" : "Qu'as-tu acheté ? (ex : Livre, Glace…)",
      isAdd ? 'Argent de poche' : 'Loisirs'
    ) || (isAdd ? 'Argent de poche' : 'Dépense');

    const delta = isAdd ? amt : -amt;
    const today = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);

    if (state.budget && Array.isArray(state.budget.transactions)) {
      state.budget.transactions.push({
        id: 'jr_tx_' + Date.now(),
        date: today,
        type: isAdd ? 'revenu' : 'depense',
        categorie: isAdd ? 'Argent de poche' : 'Loisirs & Sorties',
        montant: amt,
        libelle: reason.trim()
      });
    }
    if (ccAcc.asset.syncWithBudget && typeof syncLinkedCheckingAccount === 'function') {
      syncLinkedCheckingAccount();
    } else {
      ccAcc.asset.actuel = Math.max(0, Number(((Number(ccAcc.asset.actuel) || 0) + delta).toFixed(2)));
      ccAcc.asset.investi = ccAcc.asset.actuel;
    }

    state.junior.history.unshift({ id: 'jh_' + Date.now(), date: today, delta, label: reason.trim() });
    if (state.junior.history.length > 30) state.junior.history = state.junior.history.slice(0, 30);

    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX(isAdd ? 'revenu' : 'depense');
    if (isAdd && typeof launchConfetti === 'function') {
      try { launchConfetti(window.innerWidth * 0.5, window.innerHeight * 0.35); } catch (e) {}
    }
    window.pfRenderJuniorConsultView();
  };

  window.pfJuniorAddDream = function () {
    ensureJuniorData();
    const nom = window.prompt('Quel est ton nouveau rêve ? (ex : Vélo, Console, Guitare…)');
    if (!nom || !nom.trim()) return;
    const cibleStr = window.prompt('Combien coûte-t-il (€) ?', '100');
    const cible = Math.max(5, parseFloat(String(cibleStr || '').replace(',', '.')) || 100);
    const emoji = JUNIOR_DREAM_EMOJIS[state.junior.dreams.length % JUNIOR_DREAM_EMOJIS.length];
    state.junior.dreams.push({ id: 'jd_' + Date.now(), nom: nom.trim(), emoji, cible });
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('success');
    window.pfRenderJuniorConsultView();
  };

  window.pfJuniorDeleteDream = function (id) {
    ensureJuniorData();
    state.junior.dreams = state.junior.dreams.filter(d => String(d.id) !== String(id));
    if (typeof saveState === 'function') saveState();
    window.pfRenderJuniorConsultView();
  };

  window.pfJuniorUpdateSim = function (key, val) {
    if (key === 'monthly') simMonthly = Math.max(5, Math.min(200, Number(val) || 10));
    if (key === 'years') simYears = Math.max(1, Math.min(18, Number(val) || 5));
    window.pfRenderJuniorConsultView();
  };

  window.pfRenderJuniorConsultView = function () {
    if (!window.pfIsJuniorConsultActive()) return;
    ensureJuniorData();
    const shell = ensureJuniorConsultShellDom();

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
    const isGirl = (state.meta && state.meta.theme) === 'junior_girl';
    const accentGrad = isGirl ? 'from-pink-500 to-fuchsia-500' : 'from-sky-500 to-blue-600';
    const accentText = isGirl ? 'text-pink-600' : 'text-sky-600';

    const simRate = Math.max(getEnumRate('LivretA', 1.7), 3.0) / 100;
    let simCap = total;
    for (let y = 0; y < simYears; y++) simCap = (simCap + simMonthly * 12) * (1 + simRate);
    const simPut = total + simMonthly * 12 * simYears;
    const simMagic = Math.max(0, simCap - simPut);

    const badges = [
      { ico: '🪙', label: 'Première pièce', ok: total > 0 },
      { ico: '🐿️', label: 'Écureuil 50 €', ok: total >= 50 },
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
            <div class="p-3.5 rounded-2xl bg-white/95 border ${done ? 'border-emerald-400 shadow-sm' : 'border-slate-200/80'} space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="text-xl">${escJ(d.emoji || '🎯')}</span>
                  <div class="min-w-0">
                    <div class="text-xs font-extrabold truncate">${escJ(d.nom)}</div>
                    <div class="text-[10.5px] opacity-75">${done ? '🎉 Objectif atteint !' : `${fmtEur(total)} sur ${fmtEur(target)}`}</div>
                  </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <span class="text-xs font-extrabold ${done ? 'text-emerald-600' : accentText}">${pct} %</span>
                  <button type="button" onclick="window.pfJuniorDeleteDream('${escJ(d.id)}')" class="text-[11px] opacity-50 hover:opacity-100 px-1" title="Supprimer">✕</button>
                </div>
              </div>
              <div class="w-full h-2.5 rounded-full bg-slate-200/90 overflow-hidden">
                <div class="h-full rounded-full transition-all duration-500 bg-gradient-to-r ${done ? 'from-emerald-400 to-teal-500' : accentGrad}" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        }).join('')
      : `<div class="text-xs opacity-70 text-center py-3">Ajoute ton premier objectif rêve pour suivre ta progression !</div>`;

    const accountsHtml = accounts.map(x => {
      const rate = Number(x.asset.tauxAttendu) || 0;
      return `
        <div class="flex items-center justify-between gap-2 p-3 rounded-2xl bg-white/90 border border-slate-200/75">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-9 h-9 rounded-xl ${isGirl ? 'bg-pink-500/15' : 'bg-sky-500/15'} flex items-center justify-center text-base shrink-0">${rate > 0 ? '🏦' : '🐷'}</span>
            <div class="min-w-0">
              <div class="text-xs font-extrabold truncate">${escJ(x.asset.nom)}</div>
              <div class="text-[10.5px] opacity-70">${rate > 0 ? `Rapporte ${rate.toFixed(1).replace('.', ',')} % / an` : 'Argent de poche'}</div>
            </div>
          </div>
          <div class="text-sm font-display font-extrabold text-emerald-600 shrink-0">${fmtEur(x.asset.actuel)}</div>
        </div>
      `;
    }).join('');

    const histHtml = state.junior.history.slice(0, 5).map(h => `
      <div class="flex items-center justify-between text-xs py-1.5 border-b border-slate-200/60 last:border-0">
        <div class="min-w-0">
          <div class="font-bold truncate">${escJ(h.label)}</div>
          <div class="text-[10px] opacity-60">${escJ(h.date)}</div>
        </div>
        <span class="font-extrabold shrink-0 ${h.delta >= 0 ? 'text-emerald-600' : 'text-rose-500'}">${h.delta >= 0 ? '+' : ''}${fmtEur(h.delta)}</span>
      </div>
    `).join('');

    shell.innerHTML = `
      <div class="max-w-xl mx-auto px-4 pt-4 space-y-4">
        <header class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            ${typeof window.pfBuildAvatarHtml === 'function'
              ? window.pfBuildAvatarHtml(state.meta, { sizeCls: 'w-11 h-11', textCls: 'text-xl', active: true })
              : `<span class="w-11 h-11 rounded-full bg-gradient-to-br ${accentGrad} text-white flex items-center justify-center text-xl">🌱</span>`
            }
            <div class="min-w-0">
              <div class="text-base font-display font-extrabold truncate">Coucou ${escJ(prenom)} !</div>
              <div class="text-[11px] font-bold ${accentText}">🌱 Espace Junior · ${escJ(ageStr)}</div>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" onclick="window.pfJuniorToggleThemeQuick()" title="Changer de thème Junior (Bleu / Rose)"
              class="w-9 h-9 rounded-full bg-white/90 border border-slate-200/80 shadow-xs flex items-center justify-center text-base active:scale-95 transition">
              ${isGirl ? '🧸' : '🎮'}
            </button>
            <button type="button" onclick="window.pfJuniorSwitchToGestion()" title="Passer en mode Gestion (5 onglets)"
              class="px-2.5 py-2 rounded-full bg-white/90 border border-slate-200/80 shadow-xs text-[11px] font-extrabold ${accentText} active:scale-95 transition">
              ✨ Gestion
            </button>
            <button type="button" onclick="openProfilesModal && openProfilesModal()" title="Changer de profil (Parents)"
              class="px-2.5 py-2 rounded-full bg-white/90 border border-slate-200/80 shadow-xs text-[11px] font-extrabold active:scale-95 transition">
              🔒 Parents
            </button>
            <button type="button" onclick="openMinimalDrawer && openMinimalDrawer()" aria-label="Menu"
              class="lg:hidden w-9 h-9 rounded-full bg-white/90 border border-slate-200/80 shadow-xs flex items-center justify-center text-sm font-black active:scale-95 transition">
              ☰
            </button>
          </div>
        </header>

        <div class="pf-card p-5 text-center space-y-3 shadow-lg">
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-emerald-500/15 text-emerald-700">
            <span>${stage.emoji}</span>
            <span>Niveau ${stage.level} · ${stage.title}</span>
          </div>

          ${buildMagicTreeSvg(stage)}

          <div>
            <div class="text-[11px] font-bold uppercase tracking-wider opacity-60">Mon Trésor Total</div>
            <div class="text-4xl font-display font-extrabold text-emerald-600 tracking-tight">${fmtEur(total)}</div>
            ${annualInterest >= 0.5 ? `<div class="text-xs font-bold ${accentText} mt-0.5">✨ Ton épargne te rapporte ~+${fmtEur(annualInterest)} toute seule cette année !</div>` : ''}
          </div>

          ${stage.nextAt ? `
            <div class="max-w-xs mx-auto space-y-1">
              <div class="flex justify-between text-[10.5px] font-bold opacity-75">
                <span>${fmtEur(total)}</span>
                <span>Objectif : ${fmtEur(stage.nextAt)}</span>
              </div>
              <div class="w-full h-2.5 rounded-full bg-slate-200/90 overflow-hidden">
                <div class="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500" style="width:${nextPct}%"></div>
              </div>
            </div>
          ` : `<div class="text-xs font-extrabold text-amber-500">🏆 Niveau maximum atteint — Bravo !</div>`}

          <div class="grid grid-cols-2 gap-2.5 pt-2">
            <button type="button" onclick="window.pfJuniorQuickMove(true)" class="py-3 px-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-extrabold shadow-md active:scale-95 transition">
              + Argent de poche
            </button>
            <button type="button" onclick="window.pfJuniorQuickMove(false)" class="py-3 px-3 rounded-2xl bg-white border-2 border-rose-300 text-rose-500 text-xs font-extrabold shadow-xs active:scale-95 transition">
              - Une dépense
            </button>
          </div>
        </div>

        <div class="pf-card p-5 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-sm font-display font-extrabold">🎯 Mes Objectifs Rêves</h2>
            <button type="button" onclick="window.pfJuniorAddDream()" class="px-3 py-1.5 rounded-xl bg-gradient-to-r ${accentGrad} text-white text-xs font-extrabold shadow-xs active:scale-95 transition">+ Nouveau rêve</button>
          </div>
          <div class="space-y-2.5">${dreamsHtml}</div>
        </div>

        <div class="pf-card p-5 space-y-3">
          <h2 class="text-sm font-display font-extrabold">🐷 Ma Tirelire &amp; Mes Livrets</h2>
          <div class="space-y-2">${accountsHtml}</div>
        </div>

        <div class="pf-card p-5 space-y-3.5">
          <div>
            <h2 class="text-sm font-display font-extrabold">🪄 La Magie des Intérêts</h2>
            <p class="text-[11px] opacity-70">Découvre combien tu auras si tu épargnes un peu chaque mois</p>
          </div>
          <div class="space-y-2.5">
            <div>
              <div class="flex justify-between text-xs font-bold mb-1">
                <span>Économiser par mois</span>
                <span class="text-emerald-600">${simMonthly} € / mois</span>
              </div>
              <input type="range" min="5" max="150" step="5" value="${simMonthly}" oninput="window.pfJuniorUpdateSim('monthly', this.value)" class="w-full accent-emerald-500" />
            </div>
            <div>
              <div class="flex justify-between text-xs font-bold mb-1">
                <span>Pendant combien de temps</span>
                <span class="${accentText}">${simYears} an${simYears > 1 ? 's' : ''}</span>
              </div>
              <input type="range" min="1" max="15" step="1" value="${simYears}" oninput="window.pfJuniorUpdateSim('years', this.value)" class="w-full accent-indigo-500" />
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2 text-center pt-1">
            <div class="p-2.5 rounded-xl bg-sky-50 border border-sky-200/70">
              <div class="text-[10px] font-bold opacity-70">Mis de côté</div>
              <div class="text-xs font-extrabold text-sky-700">${fmtEur(simPut)}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-amber-50 border border-amber-200/80">
              <div class="text-[10px] font-bold text-amber-700">Pièces magiques</div>
              <div class="text-xs font-extrabold text-amber-600">+${fmtEur(simMagic)}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200/80">
              <div class="text-[10px] font-bold text-emerald-700">Total futur</div>
              <div class="text-xs font-extrabold text-emerald-600">${fmtEur(simCap)}</div>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="pf-card p-4 space-y-2.5">
            <h3 class="text-xs font-display font-extrabold">🏅 Mes Badges Junior</h3>
            <div class="flex flex-wrap gap-1.5">
              ${badges.map(b => `
                <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold ${b.ok ? 'bg-amber-400/25 text-amber-800 border border-amber-400/50' : 'bg-slate-200/70 text-slate-500 opacity-60'}">
                  <span>${b.ico}</span><span>${b.label}</span>
                </span>
              `).join('')}
            </div>
          </div>
          <div class="pf-card p-4 space-y-2">
            <h3 class="text-xs font-display font-extrabold">📜 Mes derniers mouvements</h3>
            <div>${histHtml || '<div class="text-[11px] opacity-60">Aucun mouvement encore.</div>'}</div>
          </div>
        </div>
      </div>
    `;
  };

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
            <span class="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white flex items-center justify-center text-xl shadow-sm">🌱</span>
            <div>
              <h3 class="text-base font-display font-extrabold">Créer un Profil Junior</h3>
              <p class="text-[11px] text-slate-500 dark:text-slate-400">Consultation ludique par défaut · Gestion 5 onglets</p>
            </div>
          </div>
          <button type="button" onclick="window.pfCloseJuniorCreateModal()" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">✕</button>
        </div>

        <form id="pf-junior-create-form" class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">Prénom</label>
              <input type="text" id="jr-create-prenom" required placeholder="Ex : Rose, Léo…" class="pf-input w-full px-3 py-2 text-sm rounded-xl" />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">Âge (&lt; 18 ans)</label>
              <input type="number" id="jr-create-age" min="1" max="17" value="10" required class="pf-input w-full px-3 py-2 text-sm rounded-xl" />
            </div>
          </div>

          <div>
            <span class="block text-xs font-bold text-slate-500 mb-1">Thème Junior</span>
            <div class="grid grid-cols-2 gap-2">
              <label class="flex items-center justify-center gap-1.5 p-2 rounded-xl border border-sky-300/60 bg-sky-50/70 dark:bg-sky-500/15 cursor-pointer text-xs font-extrabold text-sky-700 dark:text-sky-300">
                <input type="radio" name="jr-create-gender" value="homme" checked class="accent-sky-500" />
                <span>🎮 Garçon (Bleu)</span>
              </label>
              <label class="flex items-center justify-center gap-1.5 p-2 rounded-xl border border-pink-300/60 bg-pink-50/70 dark:bg-pink-500/15 cursor-pointer text-xs font-extrabold text-pink-700 dark:text-pink-300">
                <input type="radio" name="jr-create-gender" value="femme" class="accent-pink-500" />
                <span>🧸 Fille (Rose)</span>
              </label>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">Compte courant / Tirelire (€)</label>
              <input type="number" id="jr-create-cc" min="0" step="0.5" value="25" class="pf-input w-full px-3 py-2 text-sm rounded-xl" />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1">Livret A / Livret Jeune (€)</label>
              <input type="number" id="jr-create-livret" min="0" step="1" value="150" class="pf-input w-full px-3 py-2 text-sm rounded-xl" />
            </div>
          </div>

          <div class="p-3 rounded-xl bg-sky-500/10 border border-sky-400/25 text-[11px] text-sky-800 dark:text-sky-200 leading-snug">
            ✨ Ouvre par défaut sur <strong>Consultation (Arbre Magique)</strong> et bascule en 1 tap vers <strong>Gestion (5 onglets)</strong>.
          </div>

          <div class="flex items-center justify-end gap-2 pt-2">
            <button type="button" onclick="window.pfCloseJuniorCreateModal()" class="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Annuler</button>
            <button type="submit" class="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-sky-500 to-indigo-600 shadow-md active:scale-95 transition">🌱 Créer l'espace Junior</button>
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
    const genderEl = document.querySelector('input[name="jr-create-gender"]:checked');
    const gender = genderEl ? genderEl.value : 'homme';
    const ccVal = Math.max(0, parseFloat(document.getElementById('jr-create-cc').value) || 0);
    const livVal = Math.max(0, parseFloat(document.getElementById('jr-create-livret').value) || 0);
    if (!prenom) return;

    const uid10 = typeof generateUserId10 === 'function' ? generateUserId10() : String(Date.now()).slice(-10);
    const today = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
    const thisMonth = today.slice(0, 7);
    const livretName = age >= 12 ? 'Livret Jeune' : 'Livret A';
    const livretRate = age >= 12 ? getEnumRate('LivretJeune', 1.7) : getEnumRate('LivretA', 1.7);
    const jrTheme = gender === 'femme' ? 'junior_girl' : 'junior_boy';

    const newProf = structuredClone(DEFAULT_DATA);
    newProf.meta.uid = uid10;
    newProf.meta.prenom = prenom;
    newProf.meta.nom = '';
    newProf.meta.age = age;
    newProf.meta.gender = gender;
    newProf.meta.profilNom = prenom;
    newProf.meta.isJunior = true;
    newProf.meta.uiMode = 'minimal';
    newProf.meta.simplifiedMode = true;
    newProf.meta.theme = jrTheme;
    newProf.meta.minimalTheme = jrTheme;
    newProf.meta.derniereMiseAJour = today;
    newProf.meta.fileName = typeof buildProfileFileName === 'function' ? buildProfileFileName(uid10) : `data-${uid10}.json`;

    newProf.patrimoine = {
      compte_courant: {
        nom: 'Comptes courants',
        categorieRisque: 'Liquidités',
        couleur: '#3B82F6',
        gradient: 'from-blue-500 to-sky-500',
        typeMarche: 'manuel',
        isInvestment: false,
        actifs: [
          { id: 'jr_cc_' + Date.now(), nom: 'Compte courant', positions: 1, investi: ccVal, actuel: ccVal, tauxAttendu: 0, syncWithBudget: true, operations: [] }
        ]
      },
      livrets: {
        nom: 'Livrets Épargne',
        categorieRisque: 'Sécurisé',
        couleur: '#10B981',
        gradient: 'from-emerald-500 to-teal-600',
        typeMarche: 'manuel',
        isInvestment: false,
        actifs: [
          { id: 'jr_liv_' + (Date.now() + 1), nom: livretName, positions: 1, investi: livVal, actuel: livVal, tauxAttendu: livretRate, operations: [] }
        ]
      }
    };

    newProf.budget = {
      categoriesRevenus: ['Argent de poche', 'Cadeaux / Anniversaire', 'Petits jobs', 'Autres'],
      passiveCategories: [],
      categoriesDepenses: ['Loisirs & Sorties', 'Alimentation', 'Shopping', 'Cadeaux', 'Autres'],
      soldesDebutMois: { [thisMonth]: ccVal },
      attendusMensuels: {
        [thisMonth]: {
          revenus: { 'Argent de poche': 30 },
          depenses: { 'Loisirs & Sorties': 25, 'Alimentation': 15, 'Shopping': 20, 'Cadeaux': 10, 'Autres': 10 },
          epargne: 10
        }
      },
      sousChargesMensuelles: {},
      plafondsDepenses: {
        'Épargne': 10,
        'Loisirs & Sorties': 25,
        'Alimentation': 15,
        'Shopping': 20,
        'Cadeaux': 10,
        'Autres': 10
      },
      transactions: []
    };
    newProf.junior = {
      dreams: [{ id: 'jd_' + Date.now(), nom: 'Mon vélo', emoji: '🚲', cible: 180 }],
      history: [{ id: 'jh_' + Date.now(), date: today, delta: ccVal + livVal, label: 'Départ de mon Arbre Magique 🌱' }]
    };
    newProf.immobilier = [];
    newProf.historiquePatrimoine = [{ date: today, total: ccVal + livVal }];

    profilesStore.profiles[uid10] = newProf;
    window.pfCloseJuniorCreateModal();
    if (typeof activateProfile === 'function') {
      activateProfile(uid10);
    }
    if (typeof playFX === 'function') playFX('success');
    if (typeof showToast === 'function') showToast(`🌱 Espace Junior de ${prenom} créé !`, 'success');
  }

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => window.pfSyncJuniorMode(), 90);
  });
})();
