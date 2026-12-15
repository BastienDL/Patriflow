/* ============================================================================
 * PatriFlow v15.4.2 — Profil Junior (Vraie appli 5 onglets, Thèmes & Échelle Junior)
 * ============================================================================
 * - 5 onglets uniquement : Accueil, Budget, Actifs, 3D, Quartier
 * - Initialisation cohérente : Comptes courants + Livret A / Livret Jeune
 *   (pas d'AV ni d'Immo par défaut) & catégories Budget enfant/ado
 * - 2 thèmes exclusifs Junior : junior_boy (Bleu) & junior_girl (Rose)
 * - Zéro accès à la Vue Foyer ni aux comptes des parents
 * ============================================================================ */

(function () {
  'use strict';

  const JUNIOR_THEMES = ['junior_boy', 'junior_girl'];
  const JUNIOR_FORBIDDEN_VIEWS = ['simulateurs', 'immobilier', 'fiscalite'];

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

  window.pfSyncJuniorMode = function () {
    const isJr = window.pfIsJuniorActive();
    document.documentElement.classList.toggle('pf-junior-mode', isJr);
    if (isJr) repairJuniorBudgetIfNeeded();

    // Forcer la séparation stricte des thèmes Adultes vs Juniors
    if (typeof state !== 'undefined' && state && state.meta && typeof applyTheme === 'function') {
      const curTheme = state.meta.theme || 'dark';
      if (isJr && !window.pfIsJuniorTheme(curTheme)) {
        const autoTheme = state.meta.gender === 'femme' ? 'junior_girl' : 'junior_boy';
        state.meta.theme = autoTheme;
        applyTheme(autoTheme);
        if (typeof saveState === 'function') saveState();
      } else if (!isJr && window.pfIsJuniorTheme(curTheme)) {
        state.meta.theme = 'dark';
        applyTheme('dark');
        if (typeof saveState === 'function') saveState();
      }
    }

    // Si un profil Junior se trouve sur un onglet masqué, retour à l'Accueil
    if (isJr && typeof currentView !== 'undefined' && JUNIOR_FORBIDDEN_VIEWS.includes(currentView)) {
      if (typeof switchView === 'function') switchView('dashboard');
    }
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
              <p class="text-[11px] text-slate-500 dark:text-slate-400">Espace enfant adapté (5 onglets · thèmes Junior)</p>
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
            ✨ Initialise uniquement <strong>Compte courant</strong> + <strong>Livret</strong> et un budget adapté (<em>Loisirs, Alimentation, Shopping, Argent de poche</em>).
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

    const newProf = structuredClone(DEFAULT_DATA);
    newProf.meta.uid = uid10;
    newProf.meta.prenom = prenom;
    newProf.meta.nom = '';
    newProf.meta.age = age;
    newProf.meta.gender = gender;
    newProf.meta.profilNom = prenom;
    newProf.meta.isJunior = true;
    newProf.meta.theme = gender === 'femme' ? 'junior_girl' : 'junior_boy';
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
          {
            id: 'jr_cc_' + Date.now(),
            nom: 'Compte courant',
            positions: 1,
            investi: ccVal,
            actuel: ccVal,
            tauxAttendu: 0,
            syncWithBudget: true,
            operations: []
          }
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
          {
            id: 'jr_liv_' + (Date.now() + 1),
            nom: livretName,
            positions: 1,
            investi: livVal,
            actuel: livVal,
            tauxAttendu: livretRate,
            operations: []
          }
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
