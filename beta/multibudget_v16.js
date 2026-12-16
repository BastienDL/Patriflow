/* ============================================================================
 * PatriFlow v16.0.0 — Multi-Budgets par Compte Courant
 * ============================================================================
 * Architecture « Slot-Swap Sécurisé » (100 % rétrocompatible JSON & Drive) :
 * - Chaque compte courant (dont budgetEnabled !== false) dispose de son propre
 *   budget complet dans state.budgetsByAccount[accountId] : catégories,
 *   plafonds, attendus mensuels, sous-charges, soldes début de mois, opérations.
 * - Le compte principal (syncWithBudget === true, ou 1er compte courant) est
 *   toujours la référence pour Accueil, Briefing Audio, Coach IA et 3D.
 * - Dans l'onglet Budget (Mobile & PC), un sélecteur de pilules permet de
 *   basculer instantanément d'un compte à l'autre : state.budget pointe alors
 *   vers le budget du compte sélectionné (Bilan 12 mois, Import IA, Dictée
 *   vocale, Catégories et Solde temps réel suivent automatiquement).
 * - Dès qu'on quitte l'onglet Budget (Accueil, Actifs, 3D, etc.) ou qu'on
 *   recharge la page, state.budget est automatiquement restauré sur le compte
 *   principal (aucune pollution du reste à vivre personnel).
 * - Migration transparente : les opérations existantes (asset.operations) d'un
 *   compte secondaire sont importées automatiquement dans son budget dédié
 *   avec recalage du solde début de mois sur son solde réel (0 € écrasé).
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

  window.pfMultiBudgetGetPrimaryAccount = function () {
    const actifs = getCheckingAccountsRaw();
    if (!actifs.length) return null;
    return actifs.find(a => a.syncWithBudget === true) || actifs[0];
  };

  window.pfMultiBudgetGetEligibleAccounts = function () {
    const actifs = getCheckingAccountsRaw();
    const primary = window.pfMultiBudgetGetPrimaryAccount();
    const primaryId = primary ? String(primary.id) : '';
    return actifs.filter(a => {
      if (String(a.id) === primaryId) return true;
      return a.budgetEnabled !== false;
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
    let curMonthNetFlow = 0;

    ops.forEach(op => {
      if (!op) return;
      const amt = Math.abs(Number(op.montant) || 0);
      const isRev = op.type === 'revenu' || op.type === 'entree' || (Number(op.montant) > 0 && op.type !== 'depense' && op.type !== 'sortie');
      const txType = isRev ? 'revenu' : (op.type === 'epargne' ? 'epargne' : 'depense');
      const cat = String(op.categorie || (isRev ? 'Virements / Autres' : 'Autres')).trim() || 'Autres';
      const txDate = String(op.date || (typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10)));

      if (txType === 'revenu' && !base.categoriesRevenus.includes(cat)) {
        base.categoriesRevenus.push(cat);
      } else if (txType === 'depense' && !base.categoriesDepenses.includes(cat)) {
        base.categoriesDepenses.push(cat);
        if (base.plafondsDepenses[cat] === undefined) base.plafondsDepenses[cat] = 0;
      }

      const txObj = {
        id: op.id || ('mb_tx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
        date: txDate,
        type: txType,
        categorie: cat,
        montant: amt,
        libelle: String(op.libelle || op.note || cat),
        note: String(op.note || op.libelle || '')
      };
      if (op.isHidden) txObj.isHidden = true;
      if (op.isNeutral) txObj.isNeutral = true;
      if (op.commentaire) txObj.commentaire = op.commentaire;

      migratedTxs.push(txObj);
      if (txDate.slice(0, 7) === curMonth) {
        curMonthNetFlow += (txType === 'revenu' ? amt : -amt);
      }
    });

    base.transactions = migratedTxs;
    // Calibrer le solde de début du mois en cours pour préserver EXACTEMENT acc.actuel (0 € écrasé)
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

  window.pfMultiBudgetRestorePrimary = function (silent) {
    if (typeof state === 'undefined' || !state || (state.meta && state.meta.isFoyerView)) return;
    window.pfMultiBudgetEnsure();
    const primary = window.pfMultiBudgetGetPrimaryAccount();
    if (!primary) return;
    const primaryId = String(primary.id);
    const curId = String(state.activeBudgetAccountId || primaryId);
    if (curId !== primaryId) {
      state.budgetsByAccount[curId] = state.budget;
      state.budget = normalizeBudgetObject(state.budgetsByAccount[primaryId]);
      state.activeBudgetAccountId = primaryId;
      if (!silent && typeof saveState === 'function') {
        try { saveState(); } catch (e) {}
      }
    }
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
      </div>
    `;
  };

  window.pfRenderPcMultiBudgetBar = function () {
    const slot = document.getElementById('pc-multibudget-bar-slot');
    if (!slot) return;
    slot.innerHTML = window.pfBuildMultiBudgetSelectorHtml(false);
  };

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      window.pfMultiBudgetEnsure();
      if (typeof currentView === 'undefined' || currentView !== 'budget') {
        window.pfMultiBudgetRestorePrimary(true);
      }
    }, 60);
  });
})();
