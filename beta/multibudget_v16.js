/* ============================================================================
 * PatriFlow v16.1.0 — Multi-Budgets par Compte Courant
 * ============================================================================
 * Architecture « Slot-Swap Sécurisé » (100 % rétrocompatible JSON & Drive) :
 * - Chaque compte courant éligible dispose de son propre budget complet dans
 *   state.budgetsByAccount[accountId] : catégories, plafonds, attendus,
 *   sous-charges, soldes début de mois et opérations.
 * - Source de vérité unique : l'onglet Budget, la fenêtre Historique / + Op
 *   dans Actifs et l'Import Gemini ciblé lisent et écrivent tous dans le même
 *   slot state.budgetsByAccount[accountId].
 * - Restauration synchrone du compte principal dès la normalisation du profil
 *   et dès qu'on quitte l'onglet Budget (Accueil, Briefing Audio, Coach IA, 3D).
 * - Migration complète sans perte des opérations existantes (opérations
 *   neutres, masquées, notes additionnelles, tags, budgetMonth, linkedSavings).
 * ============================================================================ */

(function () {
  'use strict';

  function escMb(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getCheckingAccountsRaw() {
    if (typeof state === 'undefined' || !state || !state.patrimoine || !state.patrimoine.compte_courant) return [];
    const actifs = state.patrimoine.compte_courant.actifs;
    return Array.isArray(actifs) ? actifs.filter(Boolean) : [];
  }

  function getOpMonthStr(tx) {
    if (typeof getTxBudgetMonth === 'function') return getTxBudgetMonth(tx);
    if (tx && typeof tx.budgetMonth === 'string' && /^\d{4}-\d{2}$/.test(tx.budgetMonth)) return tx.budgetMonth;
    return (tx && typeof tx.date === 'string') ? tx.date.slice(0, 7) : '';
  }

  function computeMonthNetFlow(budgetObj, monthStr) {
    const txs = (budgetObj && Array.isArray(budgetObj.transactions)) ? budgetObj.transactions : [];
    let net = 0;
    txs.forEach(t => {
      if (!t || t.isNeutral) return;
      if (getOpMonthStr(t) !== monthStr) return;
      const amt = Math.abs(Number(t.montant) || 0);
      net += (t.type === 'revenu') ? amt : -amt;
    });
    return Number(net.toFixed(2));
  }

  window.pfMultiBudgetGetPrimaryAccount = function () {
    const actifs = getCheckingAccountsRaw();
    if (!actifs.length) return null;
    return actifs.find(a => a.syncWithBudget === true) || actifs[0];
  };

  window.pfMultiBudgetGetEligibleAccounts = function () {
    const actifs = getCheckingAccountsRaw();
    const primary = window.pfMultiBudgetGetPrimaryAccount();
    const primaryId = primary ? String(primary.id) : '';
    const eligible = actifs.filter(a => {
      if (String(a.id) === primaryId) return true;
      return a.budgetEnabled !== false;
    });

    const savedOrder = (typeof state !== 'undefined' && state && state.meta && Array.isArray(state.meta.budgetAccountsOrder))
      ? state.meta.budgetAccountsOrder.map(String)
      : null;

    if (savedOrder && savedOrder.length > 0) {
      return eligible.slice().sort((a, b) => {
        const ia = savedOrder.indexOf(String(a.id));
        const ib = savedOrder.indexOf(String(b.id));
        const ra = ia === -1 ? 9999 : ia;
        const rb = ib === -1 ? 9999 : ib;
        if (ra !== rb) return ra - rb;
        if (String(a.id) === primaryId) return -1;
        if (String(b.id) === primaryId) return 1;
        return 0;
      });
    }

    // Par défaut : le compte synchronisé (⭐) est toujours en première position
    return eligible.slice().sort((a, b) => {
      if (String(a.id) === primaryId) return -1;
      if (String(b.id) === primaryId) return 1;
      return 0;
    });
  };

  function createEmptyBudgetForAccount(acc) {
    const base = (typeof DEFAULT_DATA !== 'undefined' && DEFAULT_DATA && DEFAULT_DATA.budget)
      ? structuredClone(DEFAULT_DATA.budget)
      : {
          categoriesRevenus: ['Salaire', 'Virements / Autres'],
          passiveCategories: [],
          categoriesDepenses: ['Loyer & Charges', 'Courses', 'Shopping', 'Abonnements', 'Transport', 'Loisirs & Sorties', 'Santé', 'Autres'],
          soldesDebutMois: {},
          attendusMensuels: {},
          sousChargesMensuelles: {},
          plafondsDepenses: { 'Épargne': 0 },
          transactions: []
        };

    const curMonth = typeof getCurrentMonthStr === 'function' ? getCurrentMonthStr() : new Date().toISOString().slice(0, 7);
    const ops = (acc && Array.isArray(acc.operations)) ? acc.operations : [];
    const migratedTxs = [];

    ops.forEach(op => {
      if (!op) return;
      const amt = Math.abs(Number(op.montant) || 0);
      const isEp = op.type === 'epargne' || (typeof isSavingsTx === 'function' && isSavingsTx(op));
      const isRev = !isEp && (op.type === 'revenu' || op.type === 'entree' || (Number(op.montant) > 0 && op.type !== 'depense' && op.type !== 'sortie'));
      const txType = isEp ? 'epargne' : (isRev ? 'revenu' : 'depense');
      const cat = isEp
        ? 'Épargne'
        : (String(op.categorie || (isRev ? 'Virements / Autres' : 'Autres')).trim() || 'Autres');
      const txDate = String(op.date || (typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10)));

      if (txType === 'revenu' && !base.categoriesRevenus.includes(cat)) {
        base.categoriesRevenus.push(cat);
      } else if (txType === 'depense' && !base.categoriesDepenses.includes(cat)) {
        base.categoriesDepenses.push(cat);
        if (base.plafondsDepenses[cat] === undefined) base.plafondsDepenses[cat] = 0;
      }

      const noteStr = op.note !== undefined ? String(op.note) : String(op.libelle || '');
      const libStr = op.libelle !== undefined ? String(op.libelle) : (noteStr || cat);
      const txObj = {
        id: op.id || ('mb_tx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
        date: txDate,
        type: txType,
        categorie: cat,
        montant: Number(amt.toFixed(2)),
        note: noteStr,
        libelle: libStr
      };
      if (op.extraNote) txObj.extraNote = String(op.extraNote);
      if (op.commentaire) txObj.commentaire = String(op.commentaire);
      if (op.depenseTag) txObj.depenseTag = String(op.depenseTag);
      else if (txType === 'depense') txObj.depenseTag = 'variable';
      if (op.isPassive) txObj.isPassive = true;
      if (op.isHidden) txObj.isHidden = true;
      if (op.isNeutral) txObj.isNeutral = true;
      if (typeof op.budgetMonth === 'string' && /^\d{4}-\d{2}$/.test(op.budgetMonth)) {
        txObj.budgetMonth = op.budgetMonth;
      }
      if (op.linkedSavings && typeof op.linkedSavings === 'object') {
        txObj.linkedSavings = structuredClone(op.linkedSavings);
      }

      migratedTxs.push(txObj);
    });

    base.transactions = migratedTxs;
    // Aligner exactement sur getBudgetStats() : exclut isNeutral, inclut isHidden non-neutre
    const curMonthNetFlow = computeMonthNetFlow(base, curMonth);
    const realBal = Number(acc && acc.actuel) || 0;
    base.soldesDebutMois[curMonth] = Number((realBal - curMonthNetFlow).toFixed(2));
    return base;
  }

  function normalizeBudgetObject(b) {
    if (!b || typeof b !== 'object') return createEmptyBudgetForAccount(null);
    if (!Array.isArray(b.categoriesRevenus)) b.categoriesRevenus = ['Salaire', 'Virements / Autres'];
    if (!Array.isArray(b.passiveCategories)) b.passiveCategories = [];
    if (!Array.isArray(b.categoriesDepenses)) b.categoriesDepenses = ['Loyer & Charges', 'Courses', 'Shopping', 'Autres'];
    if (!b.soldesDebutMois || typeof b.soldesDebutMois !== 'object') b.soldesDebutMois = {};
    if (!b.attendusMensuels || typeof b.attendusMensuels !== 'object') b.attendusMensuels = {};
    if (!b.sousChargesMensuelles || typeof b.sousChargesMensuelles !== 'object') b.sousChargesMensuelles = {};
    if (!b.plafondsDepenses || typeof b.plafondsDepenses !== 'object') b.plafondsDepenses = { 'Épargne': 0 };
    if (!Array.isArray(b.transactions)) b.transactions = [];
    if (!Array.isArray(b.recurrences)) b.recurrences = [];
    return b;
  }

  window.pfMultiBudgetEnsure = function () {
    if (typeof state === 'undefined' || !state || (state.meta && state.meta.isFoyerView)) return;
    const primary = window.pfMultiBudgetGetPrimaryAccount();
    if (!primary) return;

    const primaryId = String(primary.id);
    if (!state.budgetsByAccount || typeof state.budgetsByAccount !== 'object') {
      state.budgetsByAccount = {};
    }
    state.primaryBudgetAccountId = primaryId;

    if (!state.activeBudgetAccountId) {
      state.activeBudgetAccountId = primaryId;
    }

    const activeId = String(state.activeBudgetAccountId);
    if (state.budget && typeof state.budget === 'object') {
      state.budgetsByAccount[activeId] = normalizeBudgetObject(state.budget);
    }
    if (!state.budgetsByAccount[primaryId]) {
      state.budgetsByAccount[primaryId] = normalizeBudgetObject(state.budget);
    }
  };

  window.pfMultiBudgetSyncBeforeSave = function () {
    if (typeof state === 'undefined' || !state || (state.meta && state.meta.isFoyerView)) return;
    window.pfMultiBudgetEnsure();
    if (state.activeBudgetAccountId && state.budgetsByAccount && state.budget) {
      state.budgetsByAccount[String(state.activeBudgetAccountId)] = state.budget;
    }
  };

  window.pfMultiBudgetGetActiveAccount = function () {
    const actifs = getCheckingAccountsRaw();
    if (!actifs.length) return null;
    const activeId = (typeof state !== 'undefined' && state && state.activeBudgetAccountId)
      ? String(state.activeBudgetAccountId)
      : '';
    return actifs.find(a => String(a.id) === activeId) || window.pfMultiBudgetGetPrimaryAccount();
  };

  // Source de vérité unique pour Actifs (Historique / + Op / Suppr) et Import Gemini
  window.pfMultiBudgetGetSlotForAccount = function (pocheKey, asset) {
    if (pocheKey !== 'compte_courant' || !asset) return null;
    if (typeof state === 'undefined' || !state || (state.meta && state.meta.isFoyerView)) return null;
    window.pfMultiBudgetEnsure();

    const id = String(asset.id);
    const primary = window.pfMultiBudgetGetPrimaryAccount();
    const primaryId = primary ? String(primary.id) : '';
    const isEligible = Boolean(
      asset.syncWithBudget === true
      || id === primaryId
      || asset.budgetEnabled !== false
      || (state.budgetsByAccount && state.budgetsByAccount[id])
    );
    if (!isEligible) return null;

    if (String(state.activeBudgetAccountId || '') === id && state.budget) {
      state.budgetsByAccount[id] = normalizeBudgetObject(state.budget);
      return state.budget;
    }
    if (!state.budgetsByAccount[id]) {
      state.budgetsByAccount[id] = createEmptyBudgetForAccount(asset);
    } else {
      state.budgetsByAccount[id] = normalizeBudgetObject(state.budgetsByAccount[id]);
    }
    return state.budgetsByAccount[id];
  };

  window.pfMultiBudgetRecalcAccountBalance = function (asset, budgetObj, opts = {}) {
    if (!asset || !budgetObj) return;
    const curMonth = typeof getCurrentMonthStr === 'function' ? getCurrentMonthStr() : new Date().toISOString().slice(0, 7);
    if (!budgetObj.soldesDebutMois || typeof budgetObj.soldesDebutMois !== 'object') {
      budgetObj.soldesDebutMois = {};
    }
    if (opts.targetBalance !== undefined && opts.targetBalance !== null && !isNaN(Number(opts.targetBalance))) {
      const targetBal = Number(Number(opts.targetBalance).toFixed(2));
      const netCur = computeMonthNetFlow(budgetObj, curMonth);
      budgetObj.soldesDebutMois[curMonth] = Number((targetBal - netCur).toFixed(2));
      asset.actuel = targetBal;
      asset.prixActuel = targetBal;
      asset.investi = targetBal;
      if (!asset.positions || Number(asset.positions) <= 0) asset.positions = 1;
      return;
    }
    if (opts.pastMonthDelta) {
      const prevStart = Number(budgetObj.soldesDebutMois[curMonth] || 0);
      budgetObj.soldesDebutMois[curMonth] = Number((prevStart + Number(opts.pastMonthDelta)).toFixed(2));
    }
    const soldeDebut = Number(budgetObj.soldesDebutMois[curMonth] || 0);
    const netCur = computeMonthNetFlow(budgetObj, curMonth);
    const newSolde = Number((soldeDebut + netCur).toFixed(2));
    asset.actuel = newSolde;
    asset.prixActuel = newSolde;
    if (!asset.positions || Number(asset.positions) <= 0) asset.positions = 1;
    if (asset.investi === undefined || asset.investi === null || asset.investi === '') {
      asset.investi = newSolde;
    }
  };

  window.pfMultiBudgetOnAccountDeleted = function (accountId) {
    if (typeof state === 'undefined' || !state) return;
    const id = String(accountId);
    if (state.budgetsByAccount && state.budgetsByAccount[id]) {
      delete state.budgetsByAccount[id];
    }
    if (state.meta && Array.isArray(state.meta.budgetAccountsOrder)) {
      state.meta.budgetAccountsOrder = state.meta.budgetAccountsOrder.filter(x => String(x) !== id);
    }
    const newPrimary = window.pfMultiBudgetGetPrimaryAccount();
    if (newPrimary) {
      const newPrimId = String(newPrimary.id);
      state.primaryBudgetAccountId = newPrimId;
      if (String(state.activeBudgetAccountId || '') === id) {
        if (state.budgetsByAccount && state.budgetsByAccount[newPrimId]) {
          state.budget = normalizeBudgetObject(state.budgetsByAccount[newPrimId]);
        }
        state.activeBudgetAccountId = newPrimId;
      }
    } else {
      delete state.activeBudgetAccountId;
      delete state.primaryBudgetAccountId;
    }
  };

  window.pfMultiBudgetRestorePrimary = function (silent) {
    if (typeof state === 'undefined' || !state || (state.meta && state.meta.isFoyerView)) return false;
    window.pfMultiBudgetEnsure();
    const primary = window.pfMultiBudgetGetPrimaryAccount();
    if (!primary) return false;
    const primaryId = String(primary.id);
    const curId = String(state.activeBudgetAccountId || primaryId);
    if (curId !== primaryId) {
      state.budgetsByAccount[curId] = state.budget;
      state.budget = normalizeBudgetObject(state.budgetsByAccount[primaryId]);
      state.activeBudgetAccountId = primaryId;
      if (!silent && typeof saveState === 'function') {
        try { saveState(); } catch (e) {}
      }
      return true;
    }
    return false;
  };

  window.pfMultiBudgetSelectAccount = function (accountId) {
    if (typeof state === 'undefined' || !state || (state.meta && state.meta.isFoyerView)) return;
    window.pfMultiBudgetEnsure();
    const actifs = getCheckingAccountsRaw();
    const target = actifs.find(a => String(a.id) === String(accountId));
    if (!target) return;

    const targetId = String(target.id);
    const curId = String(state.activeBudgetAccountId || state.primaryBudgetAccountId || targetId);

    if (state.budget) {
      state.budgetsByAccount[curId] = state.budget;
    }

    if (!state.budgetsByAccount[targetId]) {
      state.budgetsByAccount[targetId] = createEmptyBudgetForAccount(target);
    } else {
      state.budgetsByAccount[targetId] = normalizeBudgetObject(state.budgetsByAccount[targetId]);
    }

    state.budget = state.budgetsByAccount[targetId];
    state.activeBudgetAccountId = targetId;

    if (typeof playFX === 'function') playFX('tab');
    if (typeof saveState === 'function') saveState();
    if (typeof renderBudget === 'function') renderBudget();
    if (typeof renderMinimalBudget === 'function') renderMinimalBudget();
    if (typeof lucide !== 'undefined' && lucide.createIcons) lucide.createIcons();
  };

  window.pfBuildMultiBudgetSelectorHtml = function (isMobile) {
    if (typeof state === 'undefined' || !state || (state.meta && state.meta.isFoyerView)) return '';
    window.pfMultiBudgetEnsure();
    const eligible = window.pfMultiBudgetGetEligibleAccounts();
    if (eligible.length <= 1) return '';

    const primary = window.pfMultiBudgetGetPrimaryAccount();
    const primaryId = primary ? String(primary.id) : '';
    const activeId = String(state.activeBudgetAccountId || primaryId);

    const pills = eligible.map(acc => {
      const id = String(acc.id);
      const isAct = id === activeId;
      const isPrim = id === primaryId;
      const shortName = String(acc.nom || 'Compte').length > 22
        ? String(acc.nom).slice(0, 20) + '…'
        : String(acc.nom || 'Compte');
      const bal = (Number(acc.actuel) || 0).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' €';
      return `
        <button type="button" onclick="window.pfMultiBudgetSelectAccount('${escMb(id)}')"
          class="pf-mb-pill shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition active:scale-95 ${
            isAct
              ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white border-transparent shadow-sm'
              : 'bg-white/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:border-sky-400/60'
          }">
          ${isPrim ? '<span title="Compte principal (affiché sur l\'Accueil)">⭐</span>' : '<span>🏦</span>'}
          <span>${escMb(shortName)}</span>
          <span class="pf-secret text-[10px] ${isAct ? 'text-white/85' : 'opacity-65'}">${bal}</span>
        </button>
      `;
    }).join('');

    return `
      <div class="pf-mb-bar flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 ${isMobile ? '' : 'mb-2'}" role="tablist" aria-label="Sélection du budget par compte">
        ${pills}
        <button type="button" onclick="window.pfMultiBudgetOpenOrderModal()" title="Réorganiser l'ordre des comptes"
          class="shrink-0 w-7 h-7 rounded-full inline-flex items-center justify-center text-xs font-extrabold bg-white/80 dark:bg-slate-800/80 text-slate-500 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 hover:border-sky-400/60 active:scale-95 transition">
          ⇅
        </button>
      </div>
    `;
  };

  window.pfRenderPcMultiBudgetBar = function () {
    const slot = document.getElementById('pc-multibudget-bar-slot');
    if (!slot) return;
    slot.innerHTML = window.pfBuildMultiBudgetSelectorHtml(false);
  };

  // ==========================================================================
  // RÉORGANISATION DE L'ORDRE DES COMPTES MULTI-BUDGETS (↑ / ↓)
  // ==========================================================================
  function ensureOrderModal() {
    let m = document.getElementById('pf-mb-order-modal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'pf-mb-order-modal';
    m.className = 'fixed inset-0 z-[10075] bg-slate-950/70 backdrop-blur-sm hidden items-center justify-center p-4';
    m.innerHTML = `
      <div class="pf-card w-full max-w-sm p-5 space-y-4 shadow-2xl border border-sky-400/35">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-display font-extrabold">⇅ Ordre des comptes Budget</h3>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">Intervertissez l'ordre d'affichage des onglets</p>
          </div>
          <button type="button" onclick="window.pfMultiBudgetCloseOrderModal()" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">✕</button>
        </div>
        <div id="pf-mb-order-list" class="space-y-2"></div>
        <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
          <button type="button" onclick="window.pfMultiBudgetResetOrder()" class="text-[11px] font-bold text-slate-500 hover:text-sky-500 transition">↺ Par défaut (⭐ en 1er)</button>
          <button type="button" onclick="window.pfMultiBudgetCloseOrderModal()" class="px-4 py-1.5 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-sky-500 to-indigo-600 shadow-xs active:scale-95 transition">Terminer</button>
        </div>
      </div>
    `;
    document.body.appendChild(m);
    return m;
  }

  function renderOrderModalList() {
    const box = document.getElementById('pf-mb-order-list');
    if (!box) return;
    const eligible = window.pfMultiBudgetGetEligibleAccounts();
    const primary = window.pfMultiBudgetGetPrimaryAccount();
    const primaryId = primary ? String(primary.id) : '';

    box.innerHTML = eligible.map((acc, idx) => {
      const id = String(acc.id);
      const isPrim = id === primaryId;
      const isFirst = idx === 0;
      const isLast = idx === eligible.length - 1;
      return `
        <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-xs">${isPrim ? '⭐' : '🏦'}</span>
            <span class="text-xs font-bold truncate">${escMb(acc.nom || 'Compte')}</span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" ${isFirst ? 'disabled' : ''} onclick="window.pfMultiBudgetMoveAccount('${escMb(id)}', -1)"
              class="w-7 h-7 rounded-lg text-xs font-extrabold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 ${isFirst ? 'opacity-30 cursor-not-allowed' : 'hover:border-sky-400 active:scale-95'} transition">↑</button>
            <button type="button" ${isLast ? 'disabled' : ''} onclick="window.pfMultiBudgetMoveAccount('${escMb(id)}', 1)"
              class="w-7 h-7 rounded-lg text-xs font-extrabold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 ${isLast ? 'opacity-30 cursor-not-allowed' : 'hover:border-sky-400 active:scale-95'} transition">↓</button>
          </div>
        </div>
      `;
    }).join('');
  }

  window.pfMultiBudgetOpenOrderModal = function () {
    const m = ensureOrderModal();
    renderOrderModalList();
    m.classList.remove('hidden');
    m.classList.add('flex');
  };

  window.pfMultiBudgetCloseOrderModal = function () {
    const m = document.getElementById('pf-mb-order-modal');
    if (m) {
      m.classList.add('hidden');
      m.classList.remove('flex');
    }
  };

  window.pfMultiBudgetMoveAccount = function (accountId, delta) {
    if (typeof state === 'undefined' || !state || !state.meta) return;
    const eligible = window.pfMultiBudgetGetEligibleAccounts();
    const ids = eligible.map(a => String(a.id));
    const idx = ids.indexOf(String(accountId));
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= ids.length) return;
    const tmp = ids[idx];
    ids[idx] = ids[targetIdx];
    ids[targetIdx] = tmp;
    state.meta.budgetAccountsOrder = ids;
    if (typeof playFX === 'function') playFX('tab');
    if (typeof saveState === 'function') saveState();
    renderOrderModalList();
    if (typeof renderBudget === 'function') renderBudget();
    if (typeof renderMinimalBudget === 'function') renderMinimalBudget();
    if (typeof lucide !== 'undefined' && lucide.createIcons) lucide.createIcons();
  };

  window.pfMultiBudgetResetOrder = function () {
    if (typeof state === 'undefined' || !state || !state.meta) return;
    delete state.meta.budgetAccountsOrder;
    if (typeof playFX === 'function') playFX('tab');
    if (typeof saveState === 'function') saveState();
    renderOrderModalList();
    if (typeof renderBudget === 'function') renderBudget();
    if (typeof renderMinimalBudget === 'function') renderMinimalBudget();
    if (typeof lucide !== 'undefined' && lucide.createIcons) lucide.createIcons();
  };

  // Initialisation synchrone immédiate (filet de sécurité si pas encore restauré)
  document.addEventListener('DOMContentLoaded', () => {
    window.pfMultiBudgetEnsure();
    if (typeof currentView === 'undefined' || currentView !== 'budget') {
      const restored = window.pfMultiBudgetRestorePrimary(true);
      if (restored && typeof renderCurrentView === 'function') {
        renderCurrentView();
      }
    }
  });
})();
