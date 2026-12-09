/* ============================================================================
 * PatriFlow v14.2.0 — Productivité & Décision
 *   1. Moteur d'opérations récurrentes (validation en 1 tap + détection auto)
 *   2. Comparateur multi-scénarios (Intérêts composés & Simulateur de crédit)
 * ============================================================================ */
(function () {
  'use strict';

  function escP(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtEur(n) {
    if (typeof formatEuro === 'function') return formatEuro(Number(n) || 0);
    return (Number(n) || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  }

  function fmtEurR(n) {
    if (typeof formatEuroRound === 'function') return formatEuroRound(Number(n) || 0);
    return Math.round(Number(n) || 0).toLocaleString('fr-FR') + ' €';
  }

  function isFoyerReadOnly() {
    return typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive();
  }

  // ==========================================================================
  // PARTIE 1 : MOTEUR D'OPÉRATIONS RÉCURRENTES
  // ==========================================================================
  let recBannerCollapsed = false;

  function ensureRecurringRules() {
    if (!state || !state.budget) return [];
    if (!Array.isArray(state.budget.recurringRules)) {
      state.budget.recurringRules = [];
    }
    return state.budget.recurringRules;
  }

  function clampDayForMonth(monthStr, dayNum) {
    const parts = String(monthStr || '').split('-').map(Number);
    const y = parts[0] || new Date().getFullYear();
    const m = parts[1] || (new Date().getMonth() + 1);
    const maxDay = new Date(y, m, 0).getDate();
    const d = Math.max(1, Math.min(maxDay, parseInt(dayNum, 10) || 1));
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function isRuleAlreadyInMonth(rule, monthStr) {
    if (!rule || !monthStr) return true;
    if (rule.validatedMonths && rule.validatedMonths[monthStr]) return true;
    if (rule.skippedMonths && rule.skippedMonths[monthStr]) return true;
    const txs = (state && state.budget && Array.isArray(state.budget.transactions)) ? state.budget.transactions : [];
    const found = txs.find(t => t && t.recurringRuleId === rule.id && (typeof getTxBudgetMonth === 'function' ? getTxBudgetMonth(t) : String(t.date || '').slice(0, 7)) === monthStr);
    return Boolean(found);
  }

  function getPendingRecurringForMonth(monthStr) {
    if (isFoyerReadOnly()) return [];
    const rules = ensureRecurringRules();
    return rules
      .filter(r => r && r.active !== false && !isRuleAlreadyInMonth(r, monthStr))
      .sort((a, b) => (Number(a.dayOfMonth) || 1) - (Number(b.dayOfMonth) || 1));
  }

  window.pfRegisterRecurringFromTx = function (txObj, optLinkedTarget) {
    if (isFoyerReadOnly() || !txObj) return null;
    const rules = ensureRecurringRules();
    const dayOfMonth = parseInt(String(txObj.date || '').slice(8, 10), 10) || 1;
    const ym = typeof getTxBudgetMonth === 'function' ? getTxBudgetMonth(txObj) : String(txObj.date || '').slice(0, 7);
    const normNote = String(txObj.note || '').trim().toLowerCase();

    let existing = rules.find(r =>
      r &&
      r.type === txObj.type &&
      r.categorie === txObj.categorie &&
      Math.abs(Number(r.montant) - Number(txObj.montant)) < 0.01 &&
      String(r.note || '').trim().toLowerCase() === normNote
    );

    if (!existing) {
      existing = {
        id: 'rec_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        type: txObj.type,
        categorie: txObj.categorie,
        montant: Number(txObj.montant) || 0,
        note: String(txObj.note || '').trim(),
        dayOfMonth,
        depenseTag: txObj.type === 'depense' ? (txObj.depenseTag || 'fixe') : undefined,
        isPassive: txObj.type === 'revenu' ? Boolean(txObj.isPassive) : false,
        linkedSavingsTarget: optLinkedTarget || (txObj.linkedSavings ? `${txObj.linkedSavings.pocheKey}::${txObj.linkedSavings.assetId}` : ''),
        active: true,
        validatedMonths: {},
        skippedMonths: {}
      };
      rules.push(existing);
    }

    if (!existing.validatedMonths) existing.validatedMonths = {};
    if (ym) existing.validatedMonths[ym] = txObj.id;
    txObj.recurringRuleId = existing.id;
    return existing;
  };

  window.pfValidateRecurringRule = function (ruleId, monthStr, silent) {
    if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return false;
    const ym = monthStr || selectedMonth;
    const rules = ensureRecurringRules();
    const rule = rules.find(r => r && r.id === ruleId);
    if (!rule || isRuleAlreadyInMonth(rule, ym)) return false;

    const dateStr = clampDayForMonth(ym, rule.dayOfMonth);
    const txObj = {
      id: Date.now() + Math.floor(Math.random() * 999),
      date: dateStr,
      type: rule.type,
      categorie: rule.type === 'epargne' ? 'Épargne' : rule.categorie,
      montant: Number(rule.montant) || 0,
      note: rule.note || rule.categorie || 'Opération récurrente',
      isPassive: rule.type === 'revenu' ? Boolean(rule.isPassive) : false,
      isNeutral: false,
      recurringRuleId: rule.id
    };
    if (rule.type === 'depense') {
      txObj.depenseTag = rule.depenseTag || 'fixe';
    }

    if (rule.type === 'epargne' && rule.linkedSavingsTarget && typeof syncSavingsLinkOnTxSave === 'function') {
      syncSavingsLinkOnTxSave(null, txObj, true, rule.linkedSavingsTarget);
    }

    if (!Array.isArray(state.budget.transactions)) state.budget.transactions = [];
    state.budget.transactions.push(txObj);
    if (!rule.validatedMonths) rule.validatedMonths = {};
    rule.validatedMonths[ym] = txObj.id;

    if (!silent) {
      if (typeof saveState === 'function') saveState();
      if (typeof playFX === 'function') playFX(rule.type || 'success');
      if (typeof renderCurrentView === 'function') renderCurrentView();
      if (typeof showToast === 'function') {
        showToast(`🔁 Validée : ${txObj.note} (${fmtEur(txObj.montant)})`, 'success');
      }
    }
    return true;
  };

  window.pfValidateAllRecurringForMonth = function (monthStr) {
    if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
    const ym = monthStr || selectedMonth;
    const pending = getPendingRecurringForMonth(ym);
    if (pending.length === 0) return;

    let count = 0;
    pending.forEach(r => {
      if (window.pfValidateRecurringRule(r.id, ym, true)) count++;
    });

    if (count > 0) {
      if (typeof saveState === 'function') saveState();
      if (typeof playFX === 'function') playFX('success');
      if (typeof renderCurrentView === 'function') renderCurrentView();
      if (typeof showToast === 'function') {
        showToast(`🔁 ${count} opération${count > 1 ? 's' : ''} récurrente${count > 1 ? 's' : ''} validée${count > 1 ? 's' : ''} !`, 'success');
      }
    }
  };

  window.pfSkipRecurringRuleForMonth = function (ruleId, monthStr) {
    if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
    const ym = monthStr || selectedMonth;
    const rules = ensureRecurringRules();
    const rule = rules.find(r => r && r.id === ruleId);
    if (!rule) return;
    if (!rule.skippedMonths) rule.skippedMonths = {};
    rule.skippedMonths[ym] = true;
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('tab');
    if (typeof renderCurrentView === 'function') renderCurrentView();
    if (typeof showToast === 'function') showToast('Échéance ignorée pour ce mois.', 'info');
  };

  window.pfToggleRecBannerCollapse = function () {
    recBannerCollapsed = !recBannerCollapsed;
    if (typeof renderCurrentView === 'function') renderCurrentView();
  };

  window.pfBuildRecurringPendingBannerHtml = function (monthStr) {
    if (isFoyerReadOnly()) return '';
    const ym = monthStr || selectedMonth;
    const pending = getPendingRecurringForMonth(ym);
    if (pending.length === 0) return '';

    const monthLbl = typeof formatMonthLabel === 'function' ? formatMonthLabel(ym) : ym;
    const cardsHtml = recBannerCollapsed ? '' : `
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2.5">
        ${pending.map(r => {
          const isRev = r.type === 'revenu';
          const isEp = r.type === 'epargne';
          const amtCls = isRev ? 'text-emerald-500' : (isEp ? 'text-violet-500' : 'text-rose-500');
          const sign = isRev ? '+' : '-';
          const dayTxt = `Le ${String(r.dayOfMonth || 1).padStart(2, '0')}`;
          return `
            <div class="pf-rec-item-card flex items-center justify-between gap-2 p-2.5 rounded-xl">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-extrabold min-text-main truncate">${escP(r.note || r.categorie)}</div>
                <div class="text-[10.5px] min-text-muted truncate">${dayTxt} · ${escP(r.categorie)} · <strong class="${amtCls} pf-secret">${sign}${fmtEur(r.montant)}</strong></div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" onclick="window.pfValidateRecurringRule('${escP(r.id)}', '${escP(ym)}')" title="Valider cette opération" class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-extrabold active:scale-95 transition">✓</button>
                <button type="button" onclick="window.pfSkipRecurringRuleForMonth('${escP(r.id)}', '${escP(ym)}')" title="Ignorer pour ce mois" class="px-2 py-1 rounded-lg min-soft-box min-text-muted hover:text-rose-500 text-[11px] font-bold transition">✕</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    return `
      <div class="pf-rec-banner p-3.5 rounded-2xl">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onclick="window.pfToggleRecBannerCollapse()" class="flex items-center gap-2 text-left min-w-0">
            <span class="w-7 h-7 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center text-sm shrink-0">🔁</span>
            <div class="min-w-0">
              <div class="text-xs font-display font-extrabold min-text-main truncate">${pending.length} opération${pending.length > 1 ? 's' : ''} récurrente${pending.length > 1 ? 's' : ''} à valider</div>
              <div class="text-[10.5px] min-text-muted truncate">${escP(monthLbl)} · Validez en 1 tap</div>
            </div>
          </button>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" onclick="window.openRecurringModal()" class="px-2.5 py-1.5 rounded-xl min-soft-box min-text-main text-[11px] font-bold transition">⚙️ Gérer</button>
            <button type="button" onclick="window.pfValidateAllRecurringForMonth('${escP(ym)}')" class="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-[11px] font-extrabold shadow-xs active:scale-95 transition">✓ Tout valider (${pending.length})</button>
          </div>
        </div>
        ${cardsHtml}
      </div>
    `;
  };

  window.pfRenderPcRecurringBanner = function () {
    const slot = document.getElementById('pc-budget-recurring-slot');
    if (!slot) return;
    slot.innerHTML = window.pfBuildRecurringPendingBannerHtml(selectedMonth);
  };

  function ensureRecurringModalDom() {
    let modal = document.getElementById('pf-recurring-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'pf-recurring-modal';
    modal.className = 'pf-gi-overlay hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <div class="pf-gi-dialog" style="max-width: 620px;" onclick="event.stopPropagation()">
        <div class="pf-gi-header">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="pf-gi-logo-badge">🔁</span>
            <div class="min-w-0">
              <h3 class="font-display font-extrabold text-sm sm:text-base leading-tight truncate">Opérations récurrentes</h3>
              <p class="text-[11px] opacity-75 truncate">Loyer, salaires, abonnements & DCA à valider en 1 tap</p>
            </div>
          </div>
          <button type="button" onclick="window.closeRecurringModal()" class="pf-gi-close-btn" aria-label="Fermer">✕</button>
        </div>
        <div id="pf-recurring-modal-body" class="pf-gi-body"></div>
      </div>
    `;
    modal.addEventListener('click', (e) => { if (e.target === modal) window.closeRecurringModal(); });
    document.body.appendChild(modal);
    return modal;
  }

  function buildRecCategoryOptionsHtml(type, selectedCat) {
    let cats = [];
    if (type === 'revenu') cats = (state && state.budget && state.budget.categoriesRevenus) || ['Salaire'];
    else if (type === 'epargne') cats = ['Épargne'];
    else cats = ((state && state.budget && state.budget.categoriesDepenses) || ['Loyer & Charges']).filter(c => c !== 'Épargne');
    return cats.map(c => `<option value="${escP(c)}" ${c === selectedCat ? 'selected' : ''}>${escP(c)}</option>`).join('');
  }

  window._pfRecFormTypeChanged = function () {
    const typeEl = document.getElementById('pf-rec-type');
    const catEl = document.getElementById('pf-rec-cat');
    if (!typeEl || !catEl) return;
    catEl.innerHTML = buildRecCategoryOptionsHtml(typeEl.value, '');
  };

  function renderRecurringModalBody() {
    const body = document.getElementById('pf-recurring-modal-body');
    if (!body) return;
    const rules = ensureRecurringRules();
    const ym = selectedMonth;

    const listHtml = rules.length > 0
      ? rules.map(r => {
          const isRev = r.type === 'revenu';
          const isEp = r.type === 'epargne';
          const amtCls = isRev ? 'text-emerald-300' : (isEp ? 'text-violet-300' : 'text-rose-300');
          const sign = isRev ? '+' : '-';
          const isValidatedThisMonth = Boolean(r.validatedMonths && r.validatedMonths[ym]);
          return `
            <div class="p-3 rounded-xl bg-white/6 border border-white/12 flex items-center justify-between gap-2 ${r.active === false ? 'opacity-50' : ''}">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-xs font-extrabold text-white truncate">${escP(r.note || r.categorie)}</span>
                  <span class="px-1.5 py-0.5 rounded-md bg-white/10 text-[9.5px] font-bold text-slate-200">Le ${String(r.dayOfMonth || 1).padStart(2, '0')}</span>
                  ${isValidatedThisMonth ? '<span class="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[9.5px] font-bold">✓ Validée ce mois</span>' : ''}
                </div>
                <div class="text-[10.5px] text-slate-300 mt-0.5">
                  ${escP(r.categorie)} · <strong class="${amtCls} pf-secret">${sign}${fmtEur(r.montant)}</strong>
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" onclick="window._pfRecToggleActive('${escP(r.id)}')" class="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10.5px] font-bold text-white" title="${r.active === false ? 'Réactiver' : 'Mettre en pause'}">${r.active === false ? '▶' : '⏸'}</button>
                <button type="button" onclick="window._pfRecDelete('${escP(r.id)}')" class="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-[10.5px] font-bold text-rose-200" title="Supprimer">🗑️</button>
              </div>
            </div>
          `;
        }).join('')
      : `<div class="p-4 rounded-xl bg-white/5 border border-white/10 text-center text-xs text-slate-300">
           Aucune opération récurrente enregistrée.<br/>
           Cliquez sur <strong>« ✨ Détecter mes fixes »</strong> ci-dessous ou ajoutez-en une manuellement.
         </div>`;

    body.innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">Mes règles mensuelles (${rules.length})</span>
          <button type="button" onclick="window._pfRecAutoDetect()" class="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white text-[11px] font-extrabold shadow-xs active:scale-95 transition">
            ✨ Détecter mes fixes du mois
          </button>
        </div>

        <div class="space-y-2 max-h-60 overflow-y-auto pr-0.5">${listHtml}</div>

        <div class="pf-immo-ai-section space-y-2.5">
          <div class="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-300">+ Nouvelle règle récurrente</div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select id="pf-rec-type" onchange="window._pfRecFormTypeChanged()" class="pf-immo-ai-input text-xs font-bold">
              <option value="depense">Dépense</option>
              <option value="revenu">Revenu</option>
              <option value="epargne">Épargne / DCA</option>
            </select>
            <select id="pf-rec-cat" class="pf-immo-ai-input text-xs font-bold">${buildRecCategoryOptionsHtml('depense', '')}</select>
            <input type="number" id="pf-rec-amount" step="0.01" min="0.01" placeholder="Montant €" class="pf-immo-ai-input text-xs font-bold" />
            <input type="number" id="pf-rec-day" min="1" max="31" value="1" placeholder="Jour (1-31)" class="pf-immo-ai-input text-xs font-bold" />
          </div>
          <div class="flex items-center gap-2">
            <input type="text" id="pf-rec-note" placeholder="Intitulé (ex: Loyer, Salaire, Netflix, DCA PEA…)" class="pf-immo-ai-input flex-1 text-xs" />
            <button type="button" onclick="window._pfRecAddFromForm()" class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold shrink-0 active:scale-95 transition">Ajouter</button>
          </div>
        </div>

        <div class="flex justify-end">
          <button type="button" onclick="window.closeRecurringModal()" class="pf-gi-btn-soft px-4 py-2 text-xs font-bold">Fermer</button>
        </div>
      </div>
    `;
  }

  window.openRecurringModal = function () {
    if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
    const modal = ensureRecurringModalDom();
    renderRecurringModalBody();
    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
    if (typeof playFX === 'function') playFX('tab');
  };

  window.closeRecurringModal = function () {
    const modal = document.getElementById('pf-recurring-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    setTimeout(() => modal.classList.add('hidden'), 180);
  };

  window._pfRecAddFromForm = function () {
    const type = document.getElementById('pf-rec-type')?.value || 'depense';
    const categorie = type === 'epargne' ? 'Épargne' : (document.getElementById('pf-rec-cat')?.value || 'Autres');
    const montant = parseFloat(String(document.getElementById('pf-rec-amount')?.value || '').replace(',', '.'));
    const dayOfMonth = Math.max(1, Math.min(31, parseInt(document.getElementById('pf-rec-day')?.value || '1', 10) || 1));
    const note = (document.getElementById('pf-rec-note')?.value || '').trim();

    if (!montant || montant <= 0) {
      if (typeof showToast === 'function') showToast('Renseignez un montant valide.', 'error');
      return;
    }

    const rules = ensureRecurringRules();
    rules.push({
      id: 'rec_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      type,
      categorie,
      montant,
      note: note || categorie,
      dayOfMonth,
      depenseTag: type === 'depense' ? 'fixe' : undefined,
      isPassive: type === 'revenu' ? ((state.budget.passiveCategories || []).includes(categorie)) : false,
      linkedSavingsTarget: '',
      active: true,
      validatedMonths: {},
      skippedMonths: {}
    });

    if (typeof saveState === 'function') saveState();
    renderRecurringModalBody();
    if (typeof renderCurrentView === 'function') renderCurrentView();
    if (typeof playFX === 'function') playFX('success');
    if (typeof showToast === 'function') showToast('🔁 Règle récurrente ajoutée !', 'success');
  };

  window._pfRecToggleActive = function (ruleId) {
    const rules = ensureRecurringRules();
    const r = rules.find(x => x && x.id === ruleId);
    if (!r) return;
    r.active = (r.active === false);
    if (typeof saveState === 'function') saveState();
    renderRecurringModalBody();
    if (typeof renderCurrentView === 'function') renderCurrentView();
  };

  window._pfRecDelete = function (ruleId) {
    if (!state || !state.budget) return;
    state.budget.recurringRules = ensureRecurringRules().filter(x => x && x.id !== ruleId);
    if (typeof saveState === 'function') saveState();
    renderRecurringModalBody();
    if (typeof renderCurrentView === 'function') renderCurrentView();
    if (typeof showToast === 'function') showToast('Règle récurrente supprimée.', 'info');
  };

  window._pfRecAutoDetect = function () {
    const txs = (state && state.budget && Array.isArray(state.budget.transactions)) ? state.budget.transactions : [];
    const curMonthTxs = txs.filter(t =>
      t && !t.isNeutral && !t.isHidden &&
      (typeof getTxBudgetMonth === 'function' ? getTxBudgetMonth(t) : String(t.date || '').slice(0, 7)) === selectedMonth &&
      (t.type === 'revenu' || t.type === 'epargne' || (t.type === 'depense' && t.depenseTag === 'fixe'))
    );
    if (curMonthTxs.length === 0) {
      if (typeof showToast === 'function') showToast('Aucun revenu, épargne ou dépense « Fixe » trouvé sur ce mois.', 'info');
      return;
    }

    const beforeCount = ensureRecurringRules().length;
    curMonthTxs.forEach(tx => window.pfRegisterRecurringFromTx(tx));
    const added = ensureRecurringRules().length - beforeCount;

    if (typeof saveState === 'function') saveState();
    renderRecurringModalBody();
    if (typeof renderCurrentView === 'function') renderCurrentView();
    if (typeof showToast === 'function') {
      showToast(added > 0 ? `✨ ${added} règle${added > 1 ? 's' : ''} récurrente${added > 1 ? 's' : ''} détectée${added > 1 ? 's' : ''} !` : 'Toutes les opérations fixes de ce mois sont déjà suivies.', added > 0 ? 'success' : 'info');
    }
  };

  // ==========================================================================
  // PARTIE 2 : COMPARATEUR MULTI-SCÉNARIOS (INTÉRÊTS COMPOSÉS & CRÉDIT)
  // ==========================================================================
  const SCENARIO_COLORS = ['#3B82F6', '#10B981', '#F59E0B'];

  function ensureSimScenarios() {
    if (!state || !state.meta) return { compound: [], credit: [] };
    if (!state.meta.simScenarios || typeof state.meta.simScenarios !== 'object') {
      state.meta.simScenarios = { compound: [], credit: [] };
    }
    if (!Array.isArray(state.meta.simScenarios.compound)) state.meta.simScenarios.compound = [];
    if (!Array.isArray(state.meta.simScenarios.credit)) state.meta.simScenarios.credit = [];
    return state.meta.simScenarios;
  }

  function simulateCompoundMetrics(sc) {
    const initial = Math.max(0, Number(sc.initial) || 0);
    const contrib = Math.max(0, Number(sc.contrib) || 0);
    const contribFreq = Number(sc.contribFreq) || 12;
    const years = Math.max(1, Math.min(50, Number(sc.years) || 20));
    const annualRate = Math.max(0, Number(sc.rate) || 0) / 100;
    const compFreq = Number(sc.compFreq) || 12;

    const contribStepMonths = 12 / contribFreq;
    const compStepMonths = 12 / compFreq;
    const periodRate = annualRate / compFreq;

    let capital = initial;
    let totalContrib = 0;
    const series = [Math.round(initial)];

    for (let y = 1; y <= years; y++) {
      for (let m = 1; m <= 12; m++) {
        if (m % contribStepMonths === 0) {
          capital += contrib;
          totalContrib += contrib;
        }
        if (m % compStepMonths === 0) {
          capital *= (1 + periodRate);
        }
      }
      series.push(Math.round(capital));
    }

    const totalInvested = initial + totalContrib;
    const totalInterest = Math.max(0, capital - totalInvested);
    const mult = totalInvested > 0 ? (capital / totalInvested) : 1;
    return {
      finalCapital: Math.round(capital),
      totalInvested: Math.round(totalInvested),
      totalInterest: Math.round(totalInterest),
      multiplier: mult,
      series
    };
  }

  function simulateCreditMetrics(sc) {
    const amount = Math.max(1000, Number(sc.amount) || 200000);
    const years = Math.max(1, Math.min(35, Number(sc.years) || 20));
    const annualRate = Math.max(0, Number(sc.rate) || 0) / 100;
    const insRate = Math.max(0, Number(sc.insRate) || 0) / 100;
    const downPayment = Math.max(0, Number(sc.downPayment) || 0);

    const totalMonths = years * 12;
    const monthlyRate = annualRate / 12;
    const monthlyCredit = monthlyRate === 0
      ? (amount / totalMonths)
      : amount * (monthlyRate / (1 - Math.pow(1 + monthlyRate, -totalMonths)));
    const monthlyIns = (amount * insRate) / 12;
    const monthlyTotal = monthlyCredit + monthlyIns;

    let remaining = amount;
    let totalInterest = 0;
    const remSeries = [Math.round(amount)];
    for (let y = 1; y <= years; y++) {
      for (let m = 1; m <= 12; m++) {
        const interest = remaining * monthlyRate;
        const principal = Math.min(remaining, monthlyCredit - interest);
        remaining = Math.max(0, remaining - principal);
        totalInterest += interest;
      }
      remSeries.push(Math.round(remaining));
    }
    const totalIns = monthlyIns * totalMonths;
    const totalCost = totalInterest + totalIns;
    const totalRepaid = amount + totalCost;

    return {
      monthlyTotal,
      monthlyCredit,
      monthlyIns,
      totalCost: Math.round(totalCost),
      totalInterest: Math.round(totalInterest),
      totalIns: Math.round(totalIns),
      totalRepaid: Math.round(totalRepaid),
      downPayment,
      remSeries
    };
  }

  window.pfSaveCompoundScenario = function () {
    const store = ensureSimScenarios();
    if (store.compound.length >= 3) {
      if (typeof showToast === 'function') showToast('Maximum 3 scénarios comparables. Supprimez-en un pour en ajouter un nouveau.', 'warning');
      return;
    }
    const nameInp = document.getElementById('ci-scenario-name-input');
    const initial = Math.max(0, parseFloat(document.getElementById('ci-initial-num')?.value) || 0);
    const contrib = Math.max(0, parseFloat(document.getElementById('ci-contrib-num')?.value) || 0);
    const contribFreq = parseInt(document.getElementById('ci-contrib-freq')?.value, 10) || 12;
    const years = Math.max(1, Math.min(50, parseInt(document.getElementById('ci-years-num')?.value, 10) || 20));
    const rate = Math.max(0, parseFloat(document.getElementById('ci-rate-num')?.value) || 0);
    const compFreq = parseInt(document.getElementById('ci-compounding')?.value, 10) || 12;

    const autoName = `${years} ans · ${rate.toFixed(1).replace('.0', '')} % · ${Math.round(contrib)} €`;
    const name = (nameInp && nameInp.value.trim()) ? nameInp.value.trim() : autoName;

    store.compound.push({
      id: 'sci_' + Date.now(),
      name,
      initial,
      contrib,
      contribFreq,
      years,
      rate,
      compFreq
    });
    if (nameInp) nameInp.value = '';
    if (!isFoyerReadOnly() && typeof saveState === 'function') saveState();
    window.pfRenderCompoundScenarios();
    if (typeof playFX === 'function') playFX('success');
    if (typeof showToast === 'function') showToast(`📊 Scénario « ${name} » ajouté au comparateur !`, 'success');
  };

  window.pfLoadCompoundScenario = function (id) {
    const store = ensureSimScenarios();
    const sc = store.compound.find(x => x && x.id === id);
    if (!sc) return;
    const setPair = (numId, rngId, val) => {
      const n = document.getElementById(numId);
      const r = document.getElementById(rngId);
      if (n) n.value = val;
      if (r) r.value = Math.min(Number(r.max || val), val);
    };
    setPair('ci-initial-num', 'ci-initial-range', sc.initial);
    setPair('ci-contrib-num', 'ci-contrib-range', sc.contrib);
    setPair('ci-years-num', 'ci-years-range', sc.years);
    setPair('ci-rate-num', 'ci-rate-range', sc.rate);
    const cf = document.getElementById('ci-contrib-freq');
    if (cf) cf.value = String(sc.contribFreq || 12);
    const cpf = document.getElementById('ci-compounding');
    if (cpf) cpf.value = String(sc.compFreq || 12);
    if (typeof renderCompoundSimulator === 'function') renderCompoundSimulator();
    if (typeof showToast === 'function') showToast(`Scénario « ${sc.name} » chargé dans les curseurs.`, 'info');
  };

  window.pfDeleteCompoundScenario = function (id) {
    const store = ensureSimScenarios();
    store.compound = store.compound.filter(x => x && x.id !== id);
    if (!isFoyerReadOnly() && typeof saveState === 'function') saveState();
    window.pfRenderCompoundScenarios();
  };

  window.pfRenderCompoundScenarios = function () {
    const slot = document.getElementById('ci-scenarios-slot');
    if (!slot) return;
    const store = ensureSimScenarios();
    const list = store.compound || [];
    const countEl = document.getElementById('ci-scenarios-count');
    if (countEl) countEl.textContent = `${list.length} / 3`;

    if (list.length === 0) {
      slot.innerHTML = `<p class="text-xs text-slate-400 text-center py-3">Sauvegardez 2 ou 3 scénarios (ex. <em>Prudent 5 %</em> vs <em>ETF World 8 %</em>) pour les comparer côte à côte sur un même graphique.</p>`;
      return;
    }

    const computed = list.map((sc, idx) => ({
      sc,
      color: SCENARIO_COLORS[idx % SCENARIO_COLORS.length],
      m: simulateCompoundMetrics(sc)
    }));
    const bestFinal = Math.max(...computed.map(x => x.m.finalCapital));
    const baseFinal = computed[0].m.finalCapital;

    const cardsHtml = computed.map((item, idx) => {
      const { sc, color, m } = item;
      const isWinner = list.length > 1 && m.finalCapital === bestFinal;
      const diff = idx > 0 ? m.finalCapital - baseFinal : 0;
      const freqLbl = sc.contribFreq === 12 ? '/m' : (sc.contribFreq === 4 ? '/trim.' : '/an');
      return `
        <div class="p-3.5 rounded-2xl border bg-slate-50/70 dark:bg-slate-800/60 space-y-2.5" style="border-color:${color}66;">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${color};"></span>
                <span class="text-xs font-display font-extrabold truncate">${escP(sc.name)}</span>
                ${isWinner ? '<span class="px-1.5 py-0.5 rounded-full text-[9.5px] font-extrabold bg-emerald-500/20 text-emerald-500">🏆 Meilleur</span>' : ''}
              </div>
              <div class="text-[10.5px] text-slate-400 mt-0.5">${fmtEurR(sc.initial)} + ${fmtEurR(sc.contrib)}${freqLbl} · ${sc.years} ans · ${sc.rate} %</div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" onclick="window.pfLoadCompoundScenario('${escP(sc.id)}')" title="Charger dans les curseurs" class="px-2 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-700 text-[10.5px] font-bold">↺</button>
              <button type="button" onclick="window.pfDeleteCompoundScenario('${escP(sc.id)}')" title="Supprimer" class="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-500 text-[10.5px] font-bold">✕</button>
            </div>
          </div>
          <div>
            <div class="text-lg font-display font-extrabold pf-secret" style="color:${color};">${fmtEurR(m.finalCapital)}</div>
            <div class="text-[10.5px] text-slate-400 pf-secret">
              Intérêts : <strong class="text-emerald-500">+${fmtEurR(m.totalInterest)}</strong> · ×${m.multiplier.toFixed(2).replace('.', ',')}
              ${idx > 0 ? ` · <strong class="${diff >= 0 ? 'text-emerald-500' : 'text-rose-500'}">${diff >= 0 ? '+' : ''}${fmtEurR(diff)} vs #1</strong>` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    slot.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-${Math.min(3, list.length)} gap-3">${cardsHtml}</div>
      ${list.length >= 2 ? `<div class="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-700/60"><div id="chart-ci-compare" class="w-full" style="height:240px;"></div></div>` : ''}
    `;

    if (list.length >= 2 && typeof echarts !== 'undefined') {
      requestAnimationFrame(() => {
        const el = document.getElementById('chart-ci-compare');
        if (!el) return;
        const chart = typeof getOrInitEChart === 'function' ? getOrInitEChart('ciCompare', 'chart-ci-compare') : echarts.init(el);
        if (!chart) return;
        const tok = typeof getChartThemeTokens === 'function' ? getChartThemeTokens() : { text: '#94A3B8', grid: 'rgba(148,163,184,0.18)' };
        const maxYears = Math.max(...computed.map(x => x.sc.years));
        const xLabels = Array.from({ length: maxYears + 1 }, (_, i) => `An ${i}`);
        const hidePriv = document.documentElement.classList.contains('privacy-mode');

        chart.setOption({
          backgroundColor: 'transparent',
          tooltip: {
            trigger: 'axis',
            backgroundColor: '#0F172A',
            borderWidth: 0,
            textStyle: { color: '#F8FAFC', fontSize: 12 },
            valueFormatter: v => (document.documentElement.classList.contains('privacy-mode') ? '••• €' : fmtEurR(v))
          },
          legend: { bottom: 0, textStyle: { color: tok.text, fontSize: 11 } },
          grid: { left: 10, right: 14, top: 16, bottom: 32, containLabel: true },
          xAxis: { type: 'category', data: xLabels, axisLabel: { color: tok.text, fontSize: 10 } },
          yAxis: {
            type: 'value',
            splitLine: { lineStyle: { color: tok.grid, type: 'dashed' } },
            axisLabel: { color: tok.text, fontSize: 10, formatter: v => hidePriv ? '•••' : (v >= 1000 ? `${Math.round(v / 1000)}k €` : `${v} €`) }
          },
          series: computed.map(item => ({
            name: item.sc.name,
            type: 'line',
            smooth: 0.3,
            symbol: 'none',
            data: item.m.series,
            lineStyle: { width: 3, color: item.color },
            itemStyle: { color: item.color }
          }))
        }, true);
        try { chart.resize(); } catch (_) {}
      });
    }
  };

  window.pfSaveCreditScenario = function () {
    const store = ensureSimScenarios();
    if (store.credit.length >= 3) {
      if (typeof showToast === 'function') showToast('Maximum 3 scénarios de crédit comparables.', 'warning');
      return;
    }
    const nameInp = document.getElementById('cr-scenario-name-input');
    const amount = Math.max(1000, parseFloat(document.getElementById('cr-amount-num')?.value) || 200000);
    const years = Math.max(1, Math.min(35, parseInt(document.getElementById('cr-years-num')?.value, 10) || 20));
    const rate = Math.max(0, parseFloat(document.getElementById('cr-rate-num')?.value) || 0);
    const insRate = Math.max(0, parseFloat(document.getElementById('cr-ins-num')?.value) || 0);
    const downPayment = Math.max(0, parseFloat(document.getElementById('cr-down-num')?.value) || 0);

    const autoName = `${Math.round(amount / 1000)}k € · ${years} ans · ${rate.toFixed(2).replace('.', ',')} %`;
    const name = (nameInp && nameInp.value.trim()) ? nameInp.value.trim() : autoName;

    store.credit.push({
      id: 'scr_' + Date.now(),
      name,
      amount,
      years,
      rate,
      insRate,
      downPayment
    });
    if (nameInp) nameInp.value = '';
    if (!isFoyerReadOnly() && typeof saveState === 'function') saveState();
    window.pfRenderCreditScenarios();
    if (typeof playFX === 'function') playFX('success');
    if (typeof showToast === 'function') showToast(`📊 Scénario crédit « ${name} » ajouté !`, 'success');
  };

  window.pfLoadCreditScenario = function (id) {
    const store = ensureSimScenarios();
    const sc = store.credit.find(x => x && x.id === id);
    if (!sc) return;
    const setPair = (numId, rngId, val) => {
      const n = document.getElementById(numId);
      const r = document.getElementById(rngId);
      if (n) n.value = val;
      if (r) r.value = Math.min(Number(r.max || val), val);
    };
    setPair('cr-amount-num', 'cr-amount-range', sc.amount);
    setPair('cr-years-num', 'cr-years-range', sc.years);
    setPair('cr-rate-num', 'cr-rate-range', sc.rate);
    setPair('cr-ins-num', 'cr-ins-range', sc.insRate);
    const dn = document.getElementById('cr-down-num');
    if (dn) dn.value = sc.downPayment || 0;
    if (typeof renderCreditSimulator === 'function') renderCreditSimulator();
    if (typeof showToast === 'function') showToast(`Scénario « ${sc.name} » chargé dans les curseurs.`, 'info');
  };

  window.pfDeleteCreditScenario = function (id) {
    const store = ensureSimScenarios();
    store.credit = store.credit.filter(x => x && x.id !== id);
    if (!isFoyerReadOnly() && typeof saveState === 'function') saveState();
    window.pfRenderCreditScenarios();
  };

  window.pfRenderCreditScenarios = function () {
    const slot = document.getElementById('cr-scenarios-slot');
    if (!slot) return;
    const store = ensureSimScenarios();
    const list = store.credit || [];
    const countEl = document.getElementById('cr-scenarios-count');
    if (countEl) countEl.textContent = `${list.length} / 3`;

    if (list.length === 0) {
      slot.innerHTML = `<p class="text-xs text-slate-400 text-center py-3">Sauvegardez 2 ou 3 scénarios (ex. <em>20 ans</em> vs <em>25 ans</em>, ou <em>Apport 15k</em> vs <em>30k</em>) pour comparer mensualités, coût total et amortissement.</p>`;
      return;
    }

    const computed = list.map((sc, idx) => ({
      sc,
      color: SCENARIO_COLORS[idx % SCENARIO_COLORS.length],
      m: simulateCreditMetrics(sc)
    }));
    const minCost = Math.min(...computed.map(x => x.m.totalCost));
    const baseCost = computed[0].m.totalCost;

    const cardsHtml = computed.map((item, idx) => {
      const { sc, color, m } = item;
      const isCheapest = list.length > 1 && m.totalCost === minCost;
      const diffCost = idx > 0 ? m.totalCost - baseCost : 0;
      return `
        <div class="p-3.5 rounded-2xl border bg-slate-50/70 dark:bg-slate-800/60 space-y-2.5" style="border-color:${color}66;">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${color};"></span>
                <span class="text-xs font-display font-extrabold truncate">${escP(sc.name)}</span>
                ${isCheapest ? '<span class="px-1.5 py-0.5 rounded-full text-[9.5px] font-extrabold bg-emerald-500/20 text-emerald-500">🏆 Moins cher</span>' : ''}
              </div>
              <div class="text-[10.5px] text-slate-400 mt-0.5">${fmtEurR(sc.amount)} · ${sc.years} ans · ${sc.rate} %${sc.downPayment > 0 ? ` · Apport ${fmtEurR(sc.downPayment)}` : ''}</div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" onclick="window.pfLoadCreditScenario('${escP(sc.id)}')" title="Charger dans les curseurs" class="px-2 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-700 text-[10.5px] font-bold">↺</button>
              <button type="button" onclick="window.pfDeleteCreditScenario('${escP(sc.id)}')" title="Supprimer" class="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-500 text-[10.5px] font-bold">✕</button>
            </div>
          </div>
          <div>
            <div class="text-lg font-display font-extrabold pf-secret" style="color:${color};">${fmtEur(m.monthlyTotal)}<span class="text-[11px] font-semibold opacity-75">/mois</span></div>
            <div class="text-[10.5px] text-slate-400 pf-secret">
              Coût crédit : <strong class="text-rose-500">${fmtEurR(m.totalCost)}</strong>
              ${idx > 0 ? ` · <strong class="${diffCost <= 0 ? 'text-emerald-500' : 'text-rose-500'}">${diffCost > 0 ? '+' : ''}${fmtEurR(diffCost)} vs #1</strong>` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    slot.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-${Math.min(3, list.length)} gap-3">${cardsHtml}</div>
      ${list.length >= 2 ? `<div class="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-700/60"><div id="chart-cr-compare" class="w-full" style="height:240px;"></div></div>` : ''}
    `;

    if (list.length >= 2 && typeof echarts !== 'undefined') {
      requestAnimationFrame(() => {
        const el = document.getElementById('chart-cr-compare');
        if (!el) return;
        const chart = typeof getOrInitEChart === 'function' ? getOrInitEChart('crCompare', 'chart-cr-compare') : echarts.init(el);
        if (!chart) return;
        const tok = typeof getChartThemeTokens === 'function' ? getChartThemeTokens() : { text: '#94A3B8', grid: 'rgba(148,163,184,0.18)' };
        const maxYears = Math.max(...computed.map(x => x.sc.years));
        const xLabels = Array.from({ length: maxYears + 1 }, (_, i) => `An ${i}`);
        const hidePriv = document.documentElement.classList.contains('privacy-mode');

        chart.setOption({
          backgroundColor: 'transparent',
          tooltip: {
            trigger: 'axis',
            backgroundColor: '#0F172A',
            borderWidth: 0,
            textStyle: { color: '#F8FAFC', fontSize: 12 },
            valueFormatter: v => (document.documentElement.classList.contains('privacy-mode') ? '••• €' : fmtEurR(v))
          },
          legend: { bottom: 0, textStyle: { color: tok.text, fontSize: 11 } },
          grid: { left: 10, right: 14, top: 16, bottom: 32, containLabel: true },
          xAxis: { type: 'category', data: xLabels, axisLabel: { color: tok.text, fontSize: 10 } },
          yAxis: {
            type: 'value',
            splitLine: { lineStyle: { color: tok.grid, type: 'dashed' } },
            axisLabel: { color: tok.text, fontSize: 10, formatter: v => hidePriv ? '•••' : `${Math.round(v / 1000)}k €` }
          },
          series: computed.map(item => ({
            name: item.sc.name,
            type: 'line',
            smooth: 0.25,
            symbol: 'none',
            data: item.m.remSeries,
            lineStyle: { width: 3, color: item.color },
            itemStyle: { color: item.color }
          }))
        }, true);
        try { chart.resize(); } catch (_) {}
      });
    }
  };
})();
