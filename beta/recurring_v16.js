/* ============================================================================
 * PatriFlow v16.1.0 — Opérations Récurrentes & Gestes Rapides Journal Mobile
 * ============================================================================
 * 1. Moteur d'opérations récurrentes (100 % compatible Multi-Budgets) :
 *    - Stocké dans state.budget.recurrences[] (propre à chaque compte courant)
 *    - Création depuis la case « 🔁 Récurrente chaque mois » dans + Opération
 *      (Mobile & PC), via la modale dédiée ou par détection automatique
 *    - Bannière « 🔁 X récurrentes à valider » sur le mois sélectionné avec
 *      validation globale en 1 tap, validation individuelle ou « Ignorer ce mois »
 * 2. Gestes rapides dans le Journal mobile (Swipe tactile) :
 *    - Glisser vers la droite (→) : Dupliquer l'opération instantanément
 *    - Glisser vers la gauche (←) : Volet rapide ‹ M-1 / M+1 › (décaler d'un mois)
 *      + bouton 📋 Dupliquer
 *    - Zéro conflit avec le scroll vertical (verrouillage directionnel strict)
 * ============================================================================ */

(function () {
  'use strict';

  let bannerExpanded = false;
  let editingRecId = null;

  function escR(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtEurR(v) {
    const n = Number(v) || 0;
    return n.toLocaleString('fr-FR', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 }) + ' €';
  }

  function isReadOnlyEnv() {
    if (typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive()) return true;
    if (typeof state !== 'undefined' && state && state.meta && state.meta.isFoyerView) return true;
    if (typeof isMinimalMode === 'function' && isMinimalMode()) return true;
    return false;
  }

  function ensureRecurrencesArray() {
    if (typeof state === 'undefined' || !state || !state.budget) return [];
    if (!Array.isArray(state.budget.recurrences)) state.budget.recurrences = [];
    return state.budget.recurrences;
  }

  function getTxEffectiveMonth(t) {
    if (typeof getTxBudgetMonth === 'function') return getTxBudgetMonth(t);
    if (t && typeof t.budgetMonth === 'string' && /^\d{4}-\d{2}$/.test(t.budgetMonth)) return t.budgetMonth;
    return (t && typeof t.date === 'string') ? t.date.slice(0, 7) : '';
  }

  function shiftMonthIso(ym, delta) {
    if (!/^\d{4}-\d{2}$/.test(String(ym || ''))) {
      ym = typeof getCurrentMonthStr === 'function' ? getCurrentMonthStr() : new Date().toISOString().slice(0, 7);
    }
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function buildDateForMonth(monthStr, dayOfMonth) {
    const [y, m] = String(monthStr || '2026-01').split('-').map(Number);
    const maxDay = new Date(y, m, 0).getDate();
    const safeDay = Math.max(1, Math.min(maxDay, parseInt(dayOfMonth, 10) || 1));
    return `${y}-${String(m).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
  }

  function formatMonthShortFr(ym) {
    if (typeof formatMonthLabel === 'function') return formatMonthLabel(ym);
    return ym;
  }

  function isRuleAlreadyPresentInMonth(rule, monthStr) {
    const txs = (state && state.budget && Array.isArray(state.budget.transactions)) ? state.budget.transactions : [];
    return txs.some(t => {
      if (!t || getTxEffectiveMonth(t) !== monthStr) return false;
      if (t.recurrenceId && String(t.recurrenceId) === String(rule.id)) return true;
      const sameType = String(t.type) === String(rule.type);
      const sameCat = String(t.categorie || '') === String(rule.categorie || '');
      const sameAmt = Math.abs((Number(t.montant) || 0) - (Number(rule.montant) || 0)) < 0.01;
      const sameNote = String(t.note || '').trim().toLowerCase() === String(rule.note || '').trim().toLowerCase();
      return sameType && sameCat && sameAmt && sameNote;
    });
  }

  window.pfRecGetPendingForMonth = function (monthStr) {
    if (isReadOnlyEnv()) return [];
    const ym = monthStr || (typeof selectedMonth !== 'undefined' ? selectedMonth : new Date().toISOString().slice(0, 7));
    const list = ensureRecurrencesArray();
    return list.filter(r => {
      if (!r || r.active === false) return false;
      if (Array.isArray(r.skippedMonths) && r.skippedMonths.includes(ym)) return false;
      if (isRuleAlreadyPresentInMonth(r, ym)) return false;
      return true;
    });
  };

  window.pfRecUpsertFromTx = function (txObj, dayOverride) {
    if (!txObj || isReadOnlyEnv()) return null;
    const list = ensureRecurrencesArray();
    const day = parseInt(dayOverride, 10) || parseInt(String(txObj.date || '').slice(8, 10), 10) || 1;
    const targetYm = getTxEffectiveMonth(txObj);

    let rule = txObj.recurrenceId ? list.find(r => String(r.id) === String(txObj.recurrenceId)) : null;
    if (!rule) {
      rule = list.find(r =>
        r && String(r.type) === String(txObj.type) &&
        String(r.categorie || '') === String(txObj.categorie || '') &&
        String(r.note || '').trim().toLowerCase() === String(txObj.note || '').trim().toLowerCase()
      );
    }

    const savTarget = (txObj.linkedSavings && txObj.linkedSavings.pocheKey && txObj.linkedSavings.assetId)
      ? `${txObj.linkedSavings.pocheKey}::${txObj.linkedSavings.assetId}`
      : '';

    if (rule) {
      rule.montant = Number(txObj.montant) || 0;
      rule.dayOfMonth = Math.max(1, Math.min(31, day));
      rule.type = txObj.type;
      rule.categorie = txObj.categorie;
      rule.note = txObj.note || '';
      rule.noteAdditionnelle = txObj.noteAdditionnelle || '';
      rule.depenseTag = txObj.depenseTag || (txObj.type === 'depense' ? 'fixe' : undefined);
      rule.isPassive = Boolean(txObj.isPassive);
      rule.isNeutral = Boolean(txObj.isNeutral);
      rule.isHidden = Boolean(txObj.isHidden);
      rule.linkedSavingsTarget = savTarget;
      rule.active = true;
    } else {
      rule = {
        id: 'rec_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        type: txObj.type,
        categorie: txObj.categorie,
        montant: Number(txObj.montant) || 0,
        note: txObj.note || '',
        noteAdditionnelle: txObj.noteAdditionnelle || '',
        dayOfMonth: Math.max(1, Math.min(31, day)),
        depenseTag: txObj.depenseTag || (txObj.type === 'depense' ? 'fixe' : undefined),
        isPassive: Boolean(txObj.isPassive),
        isNeutral: Boolean(txObj.isNeutral),
        isHidden: Boolean(txObj.isHidden),
        linkedSavingsTarget: savTarget,
        active: true,
        skippedMonths: []
      };
      list.push(rule);
    }

    txObj.recurrenceId = rule.id;
    if (targetYm && Array.isArray(rule.skippedMonths)) {
      rule.skippedMonths = rule.skippedMonths.filter(m => m !== targetYm);
    }
    return rule;
  };

  function instantiateRuleForMonth(rule, monthStr) {
    if (!rule || !state || !state.budget) return null;
    if (!Array.isArray(state.budget.transactions)) state.budget.transactions = [];
    const txDate = buildDateForMonth(monthStr, rule.dayOfMonth);
    const txObj = {
      id: Date.now() + Math.floor(Math.random() * 10000),
      date: txDate,
      type: rule.type,
      categorie: rule.type === 'epargne' ? 'Épargne' : (rule.categorie || 'Autres'),
      montant: Number(Math.abs(Number(rule.montant) || 0).toFixed(2)),
      note: String(rule.note || '').trim(),
      isPassive: rule.type === 'revenu' && Boolean(rule.isPassive),
      isNeutral: Boolean(rule.isNeutral),
      isHidden: Boolean(rule.isHidden),
      recurrenceId: rule.id
    };
    if (rule.noteAdditionnelle) txObj.noteAdditionnelle = String(rule.noteAdditionnelle);
    if (rule.type === 'depense') txObj.depenseTag = rule.depenseTag || 'fixe';

    const savEnabled = rule.type === 'epargne' && Boolean(rule.linkedSavingsTarget);
    if (typeof syncSavingsLinkOnTxSave === 'function') {
      syncSavingsLinkOnTxSave(null, txObj, savEnabled, rule.linkedSavingsTarget || '');
    }
    state.budget.transactions.push(txObj);
    return txObj;
  }

  window.pfRecValidateOne = function (ruleId, monthStr) {
    if (isReadOnlyEnv()) return;
    const ym = monthStr || (typeof selectedMonth !== 'undefined' ? selectedMonth : new Date().toISOString().slice(0, 7));
    const list = ensureRecurrencesArray();
    const rule = list.find(r => String(r.id) === String(ruleId));
    if (!rule) return;
    if (isRuleAlreadyPresentInMonth(rule, ym)) return;

    instantiateRuleForMonth(rule, ym);
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX(rule.type || 'success');
    if (typeof renderCurrentView === 'function') renderCurrentView();
    if (typeof showToast === 'function') {
      showToast(`🔁 « ${rule.note || rule.categorie} » validée (${fmtEurR(rule.montant)})`, 'success');
    }
  };

  window.pfRecValidateAllForMonth = function (monthStr) {
    if (isReadOnlyEnv()) return;
    const ym = monthStr || (typeof selectedMonth !== 'undefined' ? selectedMonth : new Date().toISOString().slice(0, 7));
    const pending = window.pfRecGetPendingForMonth(ym);
    if (!pending.length) return;

    pending.forEach(rule => instantiateRuleForMonth(rule, ym));
    bannerExpanded = false;
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('success');
    if (typeof renderCurrentView === 'function') renderCurrentView();
    if (typeof showToast === 'function') {
      showToast(`✅ ${pending.length} opération(s) récurrente(s) validée(s) pour ${formatMonthShortFr(ym)} !`, 'success');
    }
  };

  window.pfRecSkipForMonth = function (ruleId, monthStr) {
    if (isReadOnlyEnv()) return;
    const ym = monthStr || (typeof selectedMonth !== 'undefined' ? selectedMonth : new Date().toISOString().slice(0, 7));
    const list = ensureRecurrencesArray();
    const rule = list.find(r => String(r.id) === String(ruleId));
    if (!rule) return;
    if (!Array.isArray(rule.skippedMonths)) rule.skippedMonths = [];
    if (!rule.skippedMonths.includes(ym)) rule.skippedMonths.push(ym);
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('tab');
    if (typeof renderCurrentView === 'function') renderCurrentView();
    if (typeof showToast === 'function') {
      showToast(`Opération ignorée pour ${formatMonthShortFr(ym)}.`, 'info');
    }
  };

  window.pfRecToggleBanner = function () {
    bannerExpanded = !bannerExpanded;
    if (typeof renderBudget === 'function') renderBudget();
    if (typeof renderMinimalBudget === 'function') renderMinimalBudget();
    if (typeof lucide !== 'undefined' && lucide.createIcons) lucide.createIcons();
  };

  window.pfRecBuildBannerHtml = function (monthStr) {
    if (isReadOnlyEnv()) return '';
    const ym = monthStr || (typeof selectedMonth !== 'undefined' ? selectedMonth : new Date().toISOString().slice(0, 7));
    const pending = window.pfRecGetPendingForMonth(ym);
    if (!pending.length) return '';

    const netSum = pending.reduce((s, r) => s + (r.type === 'revenu' ? Number(r.montant || 0) : -Number(r.montant || 0)), 0);
    const netTxt = `${netSum >= 0 ? '+' : ''}${fmtEurR(netSum)}`;

    const rowsHtml = bannerExpanded
      ? `
        <div class="mt-2.5 pt-2.5 border-t border-indigo-400/25 space-y-1.5">
          ${pending.map(r => {
            const isRev = r.type === 'revenu';
            const isEp = r.type === 'epargne';
            const amtCls = isRev ? 'text-emerald-600 dark:text-emerald-400' : (isEp ? 'text-violet-600 dark:text-violet-400' : 'text-rose-500');
            const sign = isRev ? '+' : '-';
            return `
              <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-700/60">
                <div class="min-w-0 flex-1">
                  <div class="text-xs font-bold truncate">${escR(r.note || r.categorie)}</div>
                  <div class="text-[10px] opacity-70 truncate">Le ${r.dayOfMonth || 1} · ${escR(r.categorie)}</div>
                </div>
                <span class="text-xs font-extrabold whitespace-nowrap pf-secret ${amtCls}">${sign}${fmtEurR(r.montant)}</span>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" onclick="window.pfRecValidateOne('${escR(r.id)}', '${escR(ym)}')" title="Valider cette opération"
                    class="px-2 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[10.5px] font-extrabold active:scale-95 transition">✓</button>
                  <button type="button" onclick="window.pfRecSkipForMonth('${escR(r.id)}', '${escR(ym)}')" title="Ignorer pour ce mois"
                    class="px-2 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10.5px] font-bold active:scale-95 transition">✕</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `
      : '';

    return `
      <div class="pf-rec-banner p-3 rounded-2xl bg-gradient-to-r from-indigo-500/12 via-sky-500/10 to-emerald-500/12 border border-indigo-400/35 shadow-xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onclick="window.pfRecToggleBanner()" class="flex items-center gap-2 min-w-0 flex-1 text-left">
            <span class="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 flex items-center justify-center text-sm shrink-0">🔁</span>
            <div class="min-w-0">
              <div class="text-xs font-extrabold truncate">${pending.length} récurrente${pending.length > 1 ? 's' : ''} à valider</div>
              <div class="text-[10.5px] opacity-75 truncate pf-secret">Impact net ${netTxt} · ${bannerExpanded ? 'Masquer ▲' : 'Voir le détail ▼'}</div>
            </div>
          </button>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" onclick="window.pfOpenRecurrencesModal()" title="Gérer mes opérations récurrentes"
              class="px-2.5 py-1.5 rounded-xl bg-white/85 dark:bg-slate-800/85 border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold active:scale-95 transition">⚙️</button>
            <button type="button" onclick="window.pfRecValidateAllForMonth('${escR(ym)}')"
              class="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 text-white text-[11px] font-extrabold shadow-xs active:scale-95 transition">
              ✓ Tout valider
            </button>
          </div>
        </div>
        ${rowsHtml}
      </div>
    `;
  };

  window.pfRenderPcRecurringBanner = function () {
    const slot = document.getElementById('pc-recurring-banner-slot');
    if (!slot) return;
    const ym = typeof selectedMonth !== 'undefined' ? selectedMonth : new Date().toISOString().slice(0, 7);
    slot.innerHTML = window.pfRecBuildBannerHtml(ym);
  };

  // ==========================================================================
  // MODALE GESTION DES OPÉRATIONS RÉCURRENTES
  // ==========================================================================
  function ensureRecurrencesModal() {
    let m = document.getElementById('pf-recurrences-modal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'pf-recurrences-modal';
    m.className = 'fixed inset-0 z-[10075] bg-slate-950/70 backdrop-blur-sm hidden items-center justify-center p-4';
    m.addEventListener('click', (e) => { if (e.target === m) window.pfCloseRecurrencesModal(); });
    m.innerHTML = `
      <div class="pf-card w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-indigo-400/35">
        <div class="p-4 border-b border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center text-lg shrink-0">🔁</span>
            <div class="min-w-0">
              <h3 class="text-sm font-display font-extrabold truncate">Opérations récurrentes</h3>
              <p id="pf-rec-modal-subtitle" class="text-[11px] text-slate-500 dark:text-slate-400 truncate">Compte actif</p>
            </div>
          </div>
          <button type="button" onclick="window.pfCloseRecurrencesModal()" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">✕</button>
        </div>

        <div class="p-4 overflow-y-auto space-y-4 flex-1">
          <!-- Actions rapides -->
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="window.pfRecOpenForm(null)" class="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-500 text-white text-xs font-extrabold shadow-xs active:scale-95 transition">
              + Nouvelle récurrence
            </button>
            <button type="button" onclick="window.pfRecAutoDetect()" class="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/30 text-xs font-extrabold active:scale-95 transition">
              ✨ Détecter depuis mon historique
            </button>
          </div>

          <!-- Formulaire ajout / édition (replié par défaut) -->
          <form id="pf-rec-form" class="hidden p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/70 border border-indigo-400/30 space-y-2.5">
            <div class="flex items-center justify-between">
              <span id="pf-rec-form-title" class="text-xs font-extrabold text-indigo-600 dark:text-indigo-300">Nouvelle règle mensuelle</span>
              <button type="button" onclick="window.pfRecHideForm()" class="text-[11px] font-bold text-slate-400 hover:text-slate-600">Fermer</button>
            </div>
            <div class="grid grid-cols-3 gap-2">
              <div>
                <label class="block text-[10.5px] font-bold text-slate-500 mb-0.5">Type</label>
                <select id="pf-rec-type" onchange="window.pfRecRefreshCatSelect()" class="pf-input w-full px-2.5 py-1.5 text-xs rounded-xl">
                  <option value="depense">- Dépense</option>
                  <option value="revenu">+ Revenu</option>
                  <option value="epargne">↗ Épargne</option>
                </select>
              </div>
              <div>
                <label class="block text-[10.5px] font-bold text-slate-500 mb-0.5">Montant (€)</label>
                <input type="number" id="pf-rec-amount" step="0.01" min="0.01" required placeholder="0,00" class="pf-input w-full px-2.5 py-1.5 text-xs rounded-xl" />
              </div>
              <div>
                <label class="block text-[10.5px] font-bold text-slate-500 mb-0.5">Jour (1–31)</label>
                <input type="number" id="pf-rec-day" min="1" max="31" value="5" required class="pf-input w-full px-2.5 py-1.5 text-xs rounded-xl" />
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-[10.5px] font-bold text-slate-500 mb-0.5">Catégorie</label>
                <select id="pf-rec-cat" class="pf-input w-full px-2.5 py-1.5 text-xs rounded-xl"></select>
              </div>
              <div>
                <label class="block text-[10.5px] font-bold text-slate-500 mb-0.5">Libellé</label>
                <input type="text" id="pf-rec-note" placeholder="Ex : Loyer, Salaire, Netflix…" class="pf-input w-full px-2.5 py-1.5 text-xs rounded-xl" />
              </div>
            </div>
            <div class="flex items-center justify-end gap-2 pt-1">
              <button type="button" onclick="window.pfRecHideForm()" class="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-500">Annuler</button>
              <button type="submit" class="px-4 py-1.5 rounded-xl text-xs font-extrabold text-white bg-indigo-600 shadow-xs">Enregistrer</button>
            </div>
          </form>

          <!-- Liste des récurrences -->
          <div id="pf-rec-list" class="space-y-2"></div>
        </div>

        <div class="p-3.5 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
          <span id="pf-rec-summary" class="text-[11px] font-bold text-slate-500 dark:text-slate-400"></span>
          <button type="button" onclick="window.pfCloseRecurrencesModal()" class="px-4 py-1.5 rounded-xl text-xs font-extrabold bg-slate-100 dark:bg-slate-800 hover:opacity-90 transition">Fermer</button>
        </div>
      </div>
    `;
    document.body.appendChild(m);
    m.querySelector('#pf-rec-form').addEventListener('submit', function (e) {
      e.preventDefault();
      saveRecForm();
    });
    return m;
  }

  window.pfRecRefreshCatSelect = function (selectedCat) {
    const typeEl = document.getElementById('pf-rec-type');
    const catEl = document.getElementById('pf-rec-cat');
    if (!typeEl || !catEl || !state || !state.budget) return;
    const t = typeEl.value;
    let cats = [];
    if (t === 'revenu') cats = state.budget.categoriesRevenus || ['Salaire', 'Autres'];
    else if (t === 'epargne') cats = ['Épargne'];
    else cats = (state.budget.categoriesDepenses || ['Loyer & Charges', 'Abonnements', 'Autres']).filter(c => c !== 'Épargne');
    catEl.innerHTML = cats.map(c => `<option value="${escR(c)}">${escR(c)}</option>`).join('');
    if (selectedCat && cats.includes(selectedCat)) catEl.value = selectedCat;
  };

  window.pfRecOpenForm = function (recId) {
    editingRecId = recId || null;
    const form = document.getElementById('pf-rec-form');
    if (!form) return;
    const list = ensureRecurrencesArray();
    const rec = recId ? list.find(r => String(r.id) === String(recId)) : null;

    document.getElementById('pf-rec-form-title').textContent = rec ? 'Modifier la règle récurrente' : 'Nouvelle règle mensuelle';
    document.getElementById('pf-rec-type').value = rec ? rec.type : 'depense';
    window.pfRecRefreshCatSelect(rec ? rec.categorie : null);
    document.getElementById('pf-rec-amount').value = rec ? rec.montant : '';
    document.getElementById('pf-rec-day').value = rec ? (rec.dayOfMonth || 5) : 5;
    document.getElementById('pf-rec-note').value = rec ? (rec.note || '') : '';

    form.classList.remove('hidden');
  };

  window.pfRecHideForm = function () {
    editingRecId = null;
    const form = document.getElementById('pf-rec-form');
    if (form) form.classList.add('hidden');
  };

  function saveRecForm() {
    const type = document.getElementById('pf-rec-type').value;
    const montant = Math.abs(parseFloat(document.getElementById('pf-rec-amount').value) || 0);
    const dayOfMonth = Math.max(1, Math.min(31, parseInt(document.getElementById('pf-rec-day').value, 10) || 1));
    const categorie = type === 'epargne' ? 'Épargne' : (document.getElementById('pf-rec-cat').value || 'Autres');
    const note = (document.getElementById('pf-rec-note').value || '').trim();
    if (!montant || montant <= 0) return;

    const list = ensureRecurrencesArray();
    if (editingRecId) {
      const rec = list.find(r => String(r.id) === String(editingRecId));
      if (rec) {
        rec.type = type;
        rec.montant = Number(montant.toFixed(2));
        rec.dayOfMonth = dayOfMonth;
        rec.categorie = categorie;
        rec.note = note;
        if (type === 'depense' && !rec.depenseTag) rec.depenseTag = 'fixe';
      }
    } else {
      list.push({
        id: 'rec_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        type,
        categorie,
        montant: Number(montant.toFixed(2)),
        note,
        dayOfMonth,
        depenseTag: type === 'depense' ? 'fixe' : undefined,
        isPassive: type === 'revenu' && (state.budget.passiveCategories || []).includes(categorie),
        isNeutral: false,
        isHidden: false,
        active: true,
        skippedMonths: []
      });
    }

    window.pfRecHideForm();
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('success');
    renderRecurrencesModalList();
    if (typeof renderCurrentView === 'function') renderCurrentView();
  }

  window.pfRecToggleActive = function (recId) {
    const list = ensureRecurrencesArray();
    const rec = list.find(r => String(r.id) === String(recId));
    if (!rec) return;
    rec.active = rec.active === false ? true : false;
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('tab');
    renderRecurrencesModalList();
    if (typeof renderCurrentView === 'function') renderCurrentView();
  };

  window.pfRecDeleteRule = function (recId) {
    if (!confirm('Supprimer cette règle récurrente ? (Les opérations déjà enregistrées seront conservées)')) return;
    state.budget.recurrences = ensureRecurrencesArray().filter(r => String(r.id) !== String(recId));
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('depense');
    renderRecurrencesModalList();
    if (typeof renderCurrentView === 'function') renderCurrentView();
  };

  window.pfRecAutoDetect = function () {
    const txs = (state && state.budget && Array.isArray(state.budget.transactions)) ? state.budget.transactions : [];
    const existing = ensureRecurrencesArray();
    const groups = new Map();

    txs.forEach(t => {
      if (!t || t.isNeutral) return;
      const ym = getTxEffectiveMonth(t);
      if (!ym) return;
      const key = `${t.type}::${String(t.categorie || '').toLowerCase()}::${String(t.note || '').trim().toLowerCase()}`;
      if (!groups.has(key)) groups.set(key, { months: new Set(), items: [] });
      const g = groups.get(key);
      g.months.add(ym);
      g.items.push(t);
    });

    let added = 0;
    groups.forEach(g => {
      if (g.months.size < 2) return;
      g.items.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      const latest = g.items[0];
      const prev = g.items.find(x => getTxEffectiveMonth(x) !== getTxEffectiveMonth(latest));
      if (!prev) return;
      const amt1 = Number(latest.montant) || 0;
      const amt2 = Number(prev.montant) || 0;
      if (amt1 <= 0 || Math.abs(amt1 - amt2) > Math.max(2, amt1 * 0.05)) return;

      const already = existing.some(r =>
        String(r.type) === String(latest.type) &&
        String(r.categorie || '') === String(latest.categorie || '') &&
        String(r.note || '').trim().toLowerCase() === String(latest.note || '').trim().toLowerCase()
      );
      if (already) return;

      const day = parseInt(String(latest.date || '').slice(8, 10), 10) || 5;
      existing.push({
        id: 'rec_' + Date.now() + '_' + (added++) + '_' + Math.floor(Math.random() * 1000),
        type: latest.type,
        categorie: latest.categorie,
        montant: Number(amt1.toFixed(2)),
        note: latest.note || '',
        dayOfMonth: Math.max(1, Math.min(31, day)),
        depenseTag: latest.type === 'depense' ? 'fixe' : undefined,
        isPassive: Boolean(latest.isPassive),
        isNeutral: false,
        isHidden: Boolean(latest.isHidden),
        active: true,
        skippedMonths: []
      });
    });

    if (added > 0) {
      if (typeof saveState === 'function') saveState();
      if (typeof playFX === 'function') playFX('success');
      renderRecurrencesModalList();
      if (typeof renderCurrentView === 'function') renderCurrentView();
      if (typeof showToast === 'function') showToast(`✨ ${added} récurrence(s) détectée(s) depuis votre historique !`, 'success');
    } else {
      if (typeof showToast === 'function') showToast('Aucune nouvelle opération régulière détectée sur 2+ mois.', 'info');
    }
  };

  function renderRecurrencesModalList() {
    const box = document.getElementById('pf-rec-list');
    const sub = document.getElementById('pf-rec-modal-subtitle');
    const sumEl = document.getElementById('pf-rec-summary');
    if (!box) return;

    const acc = typeof window.pfMultiBudgetGetActiveAccount === 'function' ? window.pfMultiBudgetGetActiveAccount() : null;
    if (sub) sub.textContent = acc ? `Compte : ${acc.nom}` : 'Budget actif';

    const list = ensureRecurrencesArray();
    if (!list.length) {
      box.innerHTML = `
        <div class="p-6 text-center rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 space-y-1.5">
          <div class="text-2xl">🔁</div>
          <div class="text-xs font-extrabold">Aucune opération récurrente configurée</div>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">Ajoutez vos loyers, abonnements, salaires ou DCA — ou cliquez sur « ✨ Détecter ».</p>
        </div>
      `;
      if (sumEl) sumEl.textContent = '0 règle active';
      return;
    }

    const sorted = list.slice().sort((a, b) => (a.dayOfMonth || 1) - (b.dayOfMonth || 1));
    let activeCount = 0, revSum = 0, outSum = 0;
    box.innerHTML = sorted.map(r => {
      const isAct = r.active !== false;
      if (isAct) {
        activeCount++;
        if (r.type === 'revenu') revSum += Number(r.montant || 0);
        else outSum += Number(r.montant || 0);
      }
      const isRev = r.type === 'revenu';
      const isEp = r.type === 'epargne';
      const amtCls = isRev ? 'text-emerald-600 dark:text-emerald-400' : (isEp ? 'text-violet-600 dark:text-violet-400' : 'text-rose-500');
      const sign = isRev ? '+' : '-';
      return `
        <div class="p-3 rounded-2xl border ${isAct ? 'border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-800/75' : 'border-slate-200/40 dark:border-slate-800 bg-slate-100/50 dark:bg-slate-900/40 opacity-60'} flex items-center justify-between gap-2">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span class="px-1.5 py-0.5 rounded-md bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[10px] font-extrabold shrink-0">Le ${r.dayOfMonth || 1}</span>
              <span class="text-xs font-extrabold truncate">${escR(r.note || r.categorie)}</span>
            </div>
            <div class="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">${escR(r.categorie)} · ${isAct ? 'Active' : 'En pause'}</div>
          </div>
          <span class="text-xs font-extrabold whitespace-nowrap pf-secret ${amtCls}">${sign}${fmtEurR(r.montant)}</span>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" onclick="window.pfRecToggleActive('${escR(r.id)}')" title="${isAct ? 'Mettre en pause' : 'Réactiver'}"
              class="w-7 h-7 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">${isAct ? '⏸' : '▶'}</button>
            <button type="button" onclick="window.pfRecOpenForm('${escR(r.id)}')" title="Modifier"
              class="w-7 h-7 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">✎</button>
            <button type="button" onclick="window.pfRecDeleteRule('${escR(r.id)}')" title="Supprimer"
              class="w-7 h-7 rounded-lg text-xs border border-rose-200 dark:border-rose-900/60 text-rose-500 bg-white dark:bg-slate-900">🗑</button>
          </div>
        </div>
      `;
    }).join('');

    if (sumEl) {
      sumEl.textContent = `${activeCount} active(s) · +${fmtEurR(revSum)} / -${fmtEurR(outSum)}`;
    }
  }

  window.pfOpenRecurrencesModal = function () {
    if (isReadOnlyEnv()) return;
    const m = ensureRecurrencesModal();
    window.pfRecHideForm();
    renderRecurrencesModalList();
    m.classList.remove('hidden');
    m.classList.add('flex');
  };

  window.pfCloseRecurrencesModal = function () {
    const m = document.getElementById('pf-recurrences-modal');
    if (m) {
      m.classList.add('hidden');
      m.classList.remove('flex');
    }
  };

  // ==========================================================================
  // 2. GESTES RAPIDES DANS LE JOURNAL MOBILE (DUPLIQUER / DÉCALER DE MOIS)
  // ==========================================================================
  window.pfJournalDuplicateTx = function (txId) {
    if (isReadOnlyEnv() || !state || !state.budget || !Array.isArray(state.budget.transactions)) return;
    const src = state.budget.transactions.find(t => String(t.id) === String(txId));
    if (!src) return;

    const clone = structuredClone(src);
    clone.id = Date.now() + Math.floor(Math.random() * 1000);
    delete clone.linkedSavings;
    delete clone.recurrenceId;

    state.budget.transactions.push(clone);
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('success');
    if (typeof renderCurrentView === 'function') renderCurrentView();
    if (typeof showToast === 'function') {
      showToast(`📋 « ${src.note || src.categorie} » dupliquée (${fmtEurR(src.montant)})`, 'success');
    }
  };

  window.pfJournalShiftTxMonth = function (txId, delta) {
    if (isReadOnlyEnv() || !state || !state.budget || !Array.isArray(state.budget.transactions)) return;
    const tx = state.budget.transactions.find(t => String(t.id) === String(txId));
    if (!tx) return;

    const curYm = getTxEffectiveMonth(tx);
    const nextYm = shiftMonthIso(curYm, delta);
    const dateYm = String(tx.date || '').slice(0, 7);
    if (nextYm === dateYm) {
      delete tx.budgetMonth;
    } else {
      tx.budgetMonth = nextYm;
    }

    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('tab');
    if (typeof renderCurrentView === 'function') renderCurrentView();
    if (typeof showToast === 'function') {
      showToast(`📅 Décalée sur ${formatMonthShortFr(nextYm)}`, 'info');
    }
  };

  let activeOpenSwipeWrap = null;

  function closeOpenSwipeWrap(exceptWrap) {
    if (activeOpenSwipeWrap && activeOpenSwipeWrap !== exceptWrap) {
      const inner = activeOpenSwipeWrap.querySelector('.pf-swipe-content');
      if (inner) inner.style.transform = 'translateX(0px)';
      activeOpenSwipeWrap.classList.remove('is-open-left');
      activeOpenSwipeWrap = null;
    }
  }

  window.pfBindMobileJournalSwipes = function () {
    const slot = document.getElementById('min-journal-list-slot');
    if (!slot || isReadOnlyEnv()) return;
    const rows = slot.querySelectorAll('button.min-tx-row[data-tx-id]');
    if (!rows.length) return;

    rows.forEach(btn => {
      if (btn.closest('.pf-swipe-wrap')) return;
      const txId = btn.getAttribute('data-tx-id');
      if (!txId) return;

      const wrap = document.createElement('div');
      wrap.className = 'pf-swipe-wrap';

      const bgLeft = document.createElement('div');
      bgLeft.className = 'pf-swipe-bg-left';
      bgLeft.innerHTML = '<span>📋 Dupliquer</span>';

      const bgRight = document.createElement('div');
      bgRight.className = 'pf-swipe-bg-right';
      bgRight.innerHTML = `
        <button type="button" onclick="event.stopPropagation(); window.pfJournalShiftTxMonth('${escR(txId)}', -1)" class="pf-swipe-act-btn bg-amber-500 text-white" title="Décaler au mois précédent">‹ M-1</button>
        <button type="button" onclick="event.stopPropagation(); window.pfJournalShiftTxMonth('${escR(txId)}', 1)" class="pf-swipe-act-btn bg-indigo-600 text-white" title="Décaler au mois suivant">M+1 ›</button>
        <button type="button" onclick="event.stopPropagation(); window.pfJournalDuplicateTx('${escR(txId)}')" class="pf-swipe-act-btn bg-emerald-500 text-white" title="Dupliquer">📋</button>
      `;

      const content = document.createElement('div');
      content.className = 'pf-swipe-content';

      btn.parentNode.insertBefore(wrap, btn);
      content.appendChild(btn);
      wrap.appendChild(bgLeft);
      wrap.appendChild(bgRight);
      wrap.appendChild(content);

      let startX = 0, startY = 0, dx = 0;
      let tracking = false, lockedHorizontal = false, moved = false;
      let baseOffset = 0;

      content.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        closeOpenSwipeWrap(wrap);
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        dx = 0;
        tracking = true;
        lockedHorizontal = false;
        moved = false;
        baseOffset = wrap.classList.contains('is-open-left') ? -148 : 0;
        content.style.transition = 'none';
      }, { passive: true });

      content.addEventListener('touchmove', (e) => {
        if (!tracking || e.touches.length !== 1) return;
        const curX = e.touches[0].clientX;
        const curY = e.touches[0].clientY;
        const rawDx = curX - startX;
        const rawDy = curY - startY;

        if (!lockedHorizontal) {
          if (Math.abs(rawDy) > 12 && Math.abs(rawDy) >= Math.abs(rawDx)) {
            tracking = false;
            content.style.transition = '';
            return;
          }
          if (Math.abs(rawDx) > 14 && Math.abs(rawDx) > Math.abs(rawDy) * 1.3) {
            lockedHorizontal = true;
            moved = true;
          } else {
            return;
          }
        }

        e.preventDefault();
        dx = Math.max(-165, Math.min(110, baseOffset + rawDx));
        content.style.transform = `translateX(${dx}px)`;
      }, { passive: false });

      content.addEventListener('touchend', () => {
        if (!tracking) return;
        tracking = false;
        content.style.transition = 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)';

        if (!lockedHorizontal) {
          if (baseOffset !== 0) {
            content.style.transform = 'translateX(0px)';
            wrap.classList.remove('is-open-left');
            activeOpenSwipeWrap = null;
            moved = true;
          }
          return;
        }

        if (dx >= 74) {
          content.style.transform = 'translateX(0px)';
          wrap.classList.remove('is-open-left');
          activeOpenSwipeWrap = null;
          setTimeout(() => window.pfJournalDuplicateTx(txId), 90);
        } else if (dx <= -52) {
          content.style.transform = 'translateX(-148px)';
          wrap.classList.add('is-open-left');
          activeOpenSwipeWrap = wrap;
        } else {
          content.style.transform = 'translateX(0px)';
          wrap.classList.remove('is-open-left');
          activeOpenSwipeWrap = null;
        }
      }, { passive: true });

      btn.addEventListener('click', (e) => {
        if (moved) {
          e.preventDefault();
          e.stopImmediatePropagation();
          moved = false;
        }
      }, true);
    });
  };
})();
