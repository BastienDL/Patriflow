/* ============================================================================
 * PatriFlow v16.2.0 — Moteur Mobile-First (Minimaliste & Simplifié Mobile Complet)
 * - Portefeuille Global (Brut/Net unifié) + Cartes Bancaires Enveloppes + Carte Maison Immo
 * - Gestion Immobilier complète depuis l'enveloppe Maison (Ajout / Édition / Suppression / Annexes)
 * - Accueil : Mini-cartes Objectifs sans rognage + Switch Brut/Net + Accès 3D & Quartier
 * - Budget : Mois + Bilan 12 mois + Dupliquer mois préc. + Calculatrices sous-charges + Accordéons
 * - Analyses 3D : Focus 1-scène par défaut + Switch vers Graphiques classiques
 * - Mode Minimaliste conservé (3 onglets, 3 thèmes, enveloppes repliées, 1-11 solde, alerte unique)
 * ============================================================================ */

const MINIMAL_THEMES = ['dark', 'lagoon', 'girly'];
const ALL_MOBILE_THEMES = ['dark', 'lagoon', 'jungle', 'fairground', 'girly'];


function buildSyncDeltaBadgeHtml(variant) {
  const info = window._pfLastSyncDelta;
  if (!info || Date.now() >= info.expiresAt) return '';
  const d = Number(info.delta || 0);
  const abs = Math.abs(d);
  const sign = d > 0.005 ? '+' : (d < -0.005 ? '-' : '');
  const arrow = d > 0.005 ? '▲ ' : (d < -0.005 ? '▼ ' : '= ');
  const formatted = abs >= 100
    ? Math.round(abs).toLocaleString('fr-FR') + ' €'
    : abs.toLocaleString('fr-FR', { minimumFractionDigits: abs % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 }) + ' €';
  const isHero = variant === 'hero';
  const colorCls = d > 0.005
    ? (isHero ? 'bg-emerald-400/25 text-emerald-50 border-emerald-300/50' : 'bg-emerald-500 text-white border-emerald-400')
    : (d < -0.005
      ? (isHero ? 'bg-rose-500/35 text-rose-50 border-rose-300/50' : 'bg-rose-500 text-white border-rose-400')
      : (isHero ? 'bg-white/20 text-white border-white/35' : 'bg-slate-600 text-white border-slate-500'));
  return `<span class="pf-sync-delta-pill pf-secret inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border shadow-sm whitespace-nowrap ${colorCls}">${arrow}${sign}${formatted}</span>`;
}

const MOBILE_VIEW_TITLES = {
  dashboard: 'Accueil',
  budget: 'Budget',
  patrimoine: 'Patrimoine',
  analyses: 'Analyses & 3D',
  simulateurs: 'Simulateurs',
  quartier: 'Quartier 3D',
  immobilier: 'Immobilier',
  fiscalite: 'Fiscalité'
};

let mobileDashExpertOpen = { treemap: false, evo: false, passive: false };
let mobileDragCtx = null;

let minimalJournalFilter = 'all'; // 'all' | 'depense' | 'revenu' | 'epargne'
let minimalJournalSearch = '';
let minimalOpenCats = new Set();
let minimalExpandedEnvelopes = new Set(); // Vide au démarrage => toutes les enveloppes repliées par défaut
let mobileActiveWalletCard = 'all'; // 'all' | <pocheKey> | 'immo'
let mobileWalletScrollTimer = null;
let mobileWalletScrollLockUntil = 0;
let mobileWalletDisplayStyle = 'carousel'; // 'carousel' | 'stack3d'
let mobileStackTouchStartY = null;
let mobileBudgetPosteStyle = 'list'; // 'list' | 'stack3d' | 'chart'
let mobileSavingsGaugeOpen = false;
let mobileActiveBudgetCat = '';
let mobileBudgetStackTouchStartY = null;
let mobileQuartierDetailsOpen = false;

let minimalSheetState = {
  editId: null,
  type: 'depense',
  categorie: '',
  depenseTag: 'variable',
  budgetOffset: 0,
  confirmDelete: false,
  confirmTimer: null
};
let minimalSheetTouchStartY = null;

function escMinHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isMobileShellMode() {
  return (typeof isMinimalMode === 'function' && isMinimalMode())
    || (typeof getUiMode === 'function' && getUiMode() === 'simplified');
}

function isSimplifiedMobileMode() {
  return typeof getUiMode === 'function' && getUiMode() === 'simplified';
}

function formatShortDateFr(isoDate) {
  if (!isoDate || isoDate.length < 10) return '';
  const months = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const parts = isoDate.split('-');
  const d = parseInt(parts[2], 10);
  const m = parseInt(parts[1], 10) - 1;
  if (isNaN(d) || isNaN(m) || m < 0 || m > 11) return isoDate;
  return `${String(d).padStart(2, '0')} ${months[m]}`;
}


function shiftIsoMonthStr(ymStr, delta) {
  if (!ymStr || ymStr.length < 7) return getCurrentMonthStr();
  const [y, m] = ymStr.slice(0, 7).split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthShortFr(ymStr) {
  if (!ymStr || ymStr.length < 7) return '';
  const names = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
  const m = parseInt(ymStr.slice(5, 7), 10) - 1;
  return (m >= 0 && m < 12) ? names[m] : ymStr;
}

function monthDiffYm(fromYm, toYm) {
  if (!fromYm || !toYm || fromYm.length < 7 || toYm.length < 7) return 0;
  const [y1, m1] = fromYm.slice(0, 7).split('-').map(Number);
  const [y2, m2] = toYm.slice(0, 7).split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

// --- ACCUEIL SIMPLIFIÉ : 3 CARTOUCHES EXPERTS DÉPLIABLES (Repliés initialement) ---
function toggleMobileDashExpertPanel(key) {
  if (!(key in mobileDashExpertOpen)) return;
  mobileDashExpertOpen[key] = !mobileDashExpertOpen[key];
  if (typeof playFX === 'function') playFX('tab');
  renderCurrentView();
  if (mobileDashExpertOpen[key]) {
    requestAnimationFrame(() => {
      renderMobileDashOpenExpertCharts();
      setTimeout(() => { if (typeof resizeAllCharts === 'function') resizeAllCharts(); }, 90);
    });
  }
}

function setMobileEvoRange(rangeKey) {
  if (typeof setEvoRange === 'function') {
    setEvoRange(rangeKey);
  }
  document.querySelectorAll('.min-evo-range-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.evoRange === currentEvoRange);
  });
}

function toggleMobilePassivePrecaution(checked) {
  if (state && state.meta) {
    state.meta.includePrecautionInterestInPassive = Boolean(checked);
    saveState();
    renderCurrentView();
  }
}

function renderMobileDashOpenExpertCharts() {
  if (!isSimplifiedMobileMode() || currentView !== 'dashboard') return;
  if (mobileDashExpertOpen.treemap && document.getElementById('min-chart-treemap')) {
    const pStats = getPatrimoineStats({ includeChecking: typeof getActiveIncludeChecking === 'function' ? getActiveIncludeChecking() : false });
    if (typeof renderTreemapChart === 'function') {
      renderTreemapChart(pStats, 'min_treemap', 'min-chart-treemap');
    }
  }
  if (mobileDashExpertOpen.evo && document.getElementById('min-chart-evo')) {
    if (typeof renderEvolutionChart === 'function') {
      renderEvolutionChart('min_evo', 'min-chart-evo');
    }
  }
}

function buildMobileDashExpertAccordionsHtml(pStats, bStats) {
  const fullPStatsPassive = getPatrimoineStats({ includeChecking: true });
  const precautionMonthlyEst = (fullPStatsPassive.precautionExpectedAnnualGain || 0) / 12;
  const includePrec = Boolean(state && state.meta && state.meta.includePrecautionInterestInPassive);
  const passiveMonthly = (bStats.revenusPassifs || 0) + (includePrec ? precautionMonthlyEst : 0);
  const baseExp = bStats.totalDepensesAttendues || 0;
  const coverage = baseExp > 0 ? (passiveMonthly / baseExp) * 100 : 0;
  const srcList = [...(bStats.passiveSources || [])];
  if (includePrec && precautionMonthlyEst > 0) srcList.push('Intérêts livrets (est.)');

  const evoRanges = [
    { k: '1m', lbl: '1M' },
    { k: '3m', lbl: '3M' },
    { k: '6m', lbl: '6M' },
    { k: '1y', lbl: '1A' },
    { k: 'all', lbl: 'Tout' }
  ];
  const curRange = typeof currentEvoRange !== 'undefined' ? currentEvoRange : 'all';

  return `
    <div class="space-y-2.5">
      <div class="flex items-center justify-between px-0.5">
        <h3 class="text-xs font-display font-extrabold uppercase tracking-wider min-text-muted">Analyses expertes</h3>
        <span class="text-[10px] min-text-muted">Touchez pour déplier</span>
      </div>

      <!-- 1. Graphique Finary (Treemap) -->
      <div class="pf-card min-card overflow-hidden">
        <button type="button" onclick="toggleMobileDashExpertPanel('treemap')" aria-expanded="${mobileDashExpertOpen.treemap ? 'true' : 'false'}"
          class="w-full px-4 py-3 flex items-center justify-between gap-2 text-left">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
              <i data-lucide="layout-grid" class="w-4 h-4"></i>
            </span>
            <div class="min-w-0">
              <div class="text-xs font-display font-extrabold truncate min-text-main">Répartition Treemap (Finary)</div>
              <div class="text-[10px] min-text-muted truncate">Cartographie interactive par enveloppe & actif</div>
            </div>
          </div>
          <i data-lucide="chevron-down" class="w-4 h-4 min-text-muted shrink-0 transition-transform duration-200 ${mobileDashExpertOpen.treemap ? 'rotate-180' : ''}"></i>
        </button>
        ${mobileDashExpertOpen.treemap
          ? `<div class="px-3 pb-3 pt-1 border-t min-border">
               <div id="min-chart-treemap" class="w-full" style="height:260px;"></div>
             </div>`
          : ''
        }
      </div>

      <!-- 3. Analyse des revenus passifs -->
      <div class="pf-card min-card overflow-hidden">
        <button type="button" onclick="toggleMobileDashExpertPanel('passive')" aria-expanded="${mobileDashExpertOpen.passive ? 'true' : 'false'}"
          class="w-full px-4 py-3 flex items-center justify-between gap-2 text-left">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <i data-lucide="sprout" class="w-4 h-4"></i>
            </span>
            <div class="min-w-0">
              <div class="text-xs font-display font-extrabold truncate min-text-main">Analyse des revenus passifs</div>
              <div class="text-[10px] min-text-muted truncate pf-secret">${formatEuro(passiveMonthly)}/mois · ${coverage.toFixed(1).replace('.', ',')} % des dépenses</div>
            </div>
          </div>
          <i data-lucide="chevron-down" class="w-4 h-4 min-text-muted shrink-0 transition-transform duration-200 ${mobileDashExpertOpen.passive ? 'rotate-180' : ''}"></i>
        </button>
        ${mobileDashExpertOpen.passive
          ? `<div class="px-4 pb-4 pt-3 border-t min-border space-y-3">
               <div class="flex items-baseline justify-between gap-2">
                 <div>
                   <div class="text-xl font-display font-extrabold text-emerald-500 pf-secret">${formatEuro(passiveMonthly)} / mois</div>
                   <div class="text-[11px] min-text-muted pf-secret">Soit ${formatEuroRound(passiveMonthly * 12)} / an</div>
                 </div>
                 <div class="text-right">
                   <div class="text-xs font-extrabold text-emerald-500">${coverage.toFixed(1).replace('.', ',')} %</div>
                   <div class="text-[10px] min-text-muted">Couverture dépenses</div>
                 </div>
               </div>
               <div class="min-poste-track">
                 <div class="min-poste-fill bg-gradient-to-r from-emerald-400 to-teal-500" style="width:${Math.min(100, coverage).toFixed(1)}%"></div>
               </div>
               <label class="flex items-center justify-between gap-2 p-2.5 rounded-xl min-soft-box cursor-pointer">
                 <span class="text-[11px] font-bold min-text-main">Inclure intérêts livrets (<span class="text-emerald-500 pf-secret">+${formatEuro(precautionMonthlyEst)}/m</span>)</span>
                 <input type="checkbox" ${includePrec ? 'checked' : ''} onchange="toggleMobilePassivePrecaution(this.checked)" class="accent-emerald-500 w-4 h-4 rounded cursor-pointer" />
               </label>
               <div class="text-[10.5px] min-text-muted leading-relaxed">
                 ${srcList.length ? `Sources incluses : <strong class="min-text-main">${escMinHtml(srcList.join(', '))}</strong>` : 'Taguez vos revenus passifs (Immo, Crowdlending, Dividendes) dans Budget.'}
               </div>
             </div>`
          : ''
        }
      </div>
    </div>
  `;
}

// --- DRAG & DROP VERTICAL UNIFIÉ (Tactile Mobile + Souris PC) ---
function initMobileVerticalDrag(e, kind, itemKey, pocheKey = '') {
  if (e.cancelable) e.preventDefault();
  e.stopPropagation();

  const row = e.currentTarget ? e.currentTarget.closest('[data-drag-row]') : null;
  if (!row) return;
  const container = row.parentElement;
  if (!container) return;

  const isTouch = e.type === 'touchstart';
  const startY = isTouch ? e.touches[0].clientY : e.clientY;
  const rows = Array.from(container.querySelectorAll(`[data-drag-row="${kind}"]`));
  const fromIdx = rows.indexOf(row);
  if (fromIdx < 0) return;

  row.classList.add('min-dragging');
  document.body.style.userSelect = 'none';

  let currentOverIdx = fromIdx;

  const updateTarget = clientY => {
    const dy = clientY - startY;
    row.style.transform = `translateY(${dy}px) scale(1.01)`;
    rows.forEach(r => r.classList.remove('min-drop-above', 'min-drop-below'));
    let bestIdx = fromIdx;
    for (let i = 0; i < rows.length; i++) {
      const rect = rows[i].getBoundingClientRect();
      const mid = rect.top + rect.height / 2;
      if (clientY >= rect.top && clientY <= rect.bottom) {
        bestIdx = i;
        if (i !== fromIdx) {
          rows[i].classList.add(i < fromIdx ? 'min-drop-above' : 'min-drop-below');
        }
        break;
      } else if (i === 0 && clientY < mid) {
        bestIdx = 0;
        if (fromIdx !== 0) rows[0].classList.add('min-drop-above');
        break;
      } else if (i === rows.length - 1 && clientY > mid) {
        bestIdx = rows.length - 1;
        if (fromIdx !== bestIdx) rows[bestIdx].classList.add('min-drop-below');
      }
    }
    currentOverIdx = bestIdx;
  };

  const onMove = ev => {
    if (ev.cancelable) ev.preventDefault();
    const y = ev.type === 'touchmove' ? ev.touches[0].clientY : ev.clientY;
    updateTarget(y);
  };

  const onEnd = () => {
    window.removeEventListener(isTouch ? 'touchmove' : 'mousemove', onMove);
    window.removeEventListener(isTouch ? 'touchend' : 'mouseup', onEnd);
    if (isTouch) window.removeEventListener('touchcancel', onEnd);
    row.classList.remove('min-dragging');
    row.style.transform = '';
    rows.forEach(r => r.classList.remove('min-drop-above', 'min-drop-below'));
    document.body.style.userSelect = '';

    if (currentOverIdx !== fromIdx) {
      const toKey = rows[currentOverIdx] ? rows[currentOverIdx].dataset.dragKey : null;
      if (toKey && toKey !== itemKey) {
        commitMobileVerticalReorder(kind, itemKey, toKey, pocheKey);
      }
    }
  };

  window.addEventListener(isTouch ? 'touchmove' : 'mousemove', onMove, { passive: false });
  window.addEventListener(isTouch ? 'touchend' : 'mouseup', onEnd);
  if (isTouch) window.addEventListener('touchcancel', onEnd);
}

function commitMobileVerticalReorder(kind, fromKey, toKey, pocheKey = '') {
  if (kind === 'budget_cat') {
    const fromCat = decodeURIComponent(fromKey);
    const toCat = decodeURIComponent(toKey);
    const list = state.budget.categoriesDepenses || [];
    const fi = list.indexOf(fromCat);
    const ti = list.indexOf(toCat);
    if (fi < 0 || ti < 0 || fi === ti) return;
    const [moved] = list.splice(fi, 1);
    list.splice(ti, 0, moved);
    saveState();
    if (typeof playFX === 'function') playFX('tab');
    renderMinimalBudget();
    lucide.createIcons();
    return;
  }

  if (kind === 'poche') {
    const ordered = getOrderedPocheKeys(state.patrimoine);
    const fi = ordered.indexOf(fromKey);
    const ti = ordered.indexOf(toKey);
    if (fi < 0 || ti < 0 || fi === ti) return;
    const [moved] = ordered.splice(fi, 1);
    ordered.splice(ti, 0, moved);
    state.meta.patrimoineOrder = ordered;
    saveState();
    if (typeof playFX === 'function') playFX('tab');
    renderMinimalPatrimoine();
    lucide.createIcons();
    return;
  }

  if (kind === 'asset' && pocheKey && state.patrimoine[pocheKey]) {
    const p = state.patrimoine[pocheKey];
    const list = p.actifs || [];
    const fi = list.findIndex(a => String(a.id) === String(fromKey));
    const ti = list.findIndex(a => String(a.id) === String(toKey));
    if (fi < 0 || ti < 0 || fi === ti) return;
    const [moved] = list.splice(fi, 1);
    list.splice(ti, 0, moved);
    p.customAssetOrder = true;
    saveState();
    if (typeof playFX === 'function') playFX('tab');
    renderWalletFilteredBody();
    lucide.createIcons();
  }
}

// --- ÉDITION 1-CLIC INLINE DANS "POSTE PAR POSTE" (Intitulé + Montant attendu) ---
function startMobilePosteRename(ev, spanEl, encodedCat) {
  ev.stopPropagation();
  if (!isSimplifiedMobileMode() || !spanEl || spanEl.dataset.editing === '1') return;
  const oldName = decodeURIComponent(encodedCat);
  if (oldName === 'Épargne') return;
  spanEl.dataset.editing = '1';

  const input = document.createElement('input');
  input.type = 'text';
  input.value = oldName;
  input.className = 'pf-input px-2 py-0.5 text-xs font-bold rounded-lg w-36';
  input.onclick = e => e.stopPropagation();

  spanEl.innerHTML = '';
  spanEl.appendChild(input);
  input.focus();
  input.select();

  let done = false;
  const commit = () => {
    if (done) return;
    done = true;
    const newName = input.value.trim();
    if (newName && newName !== oldName && typeof renameBudgetCategory === 'function') {
      if (minimalOpenCats.has(oldName)) {
        minimalOpenCats.delete(oldName);
        minimalOpenCats.add(newName);
      }
      renameBudgetCategory('depense', oldName, newName);
    } else {
      renderMinimalBudget();
      lucide.createIcons();
    }
  };
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { done = true; renderMinimalBudget(); lucide.createIcons(); }
  });
}

function startMobilePosteExpectedEdit(ev, btnEl, encodedCat, currentExpected) {
  ev.stopPropagation();
  if (!isSimplifiedMobileMode() || !btnEl || btnEl.dataset.editing === '1') return;
  btnEl.dataset.editing = '1';

  const input = document.createElement('input');
  input.type = 'number';
  input.inputMode = 'decimal';
  input.step = '5';
  input.min = '0';
  input.value = currentExpected > 0 ? currentExpected : '';
  input.placeholder = '0';
  input.className = 'pf-input w-20 px-2 py-0.5 text-xs font-extrabold text-right rounded-lg';
  input.onclick = e => e.stopPropagation();

  btnEl.innerHTML = '';
  btnEl.appendChild(input);
  input.focus();
  input.select();

  let done = false;
  const commit = () => {
    if (done) return;
    done = true;
    const val = parseFloat(input.value);
    if (!isNaN(val) && val >= 0 && typeof updateCategoryExpected === 'function') {
      const targetType = decodeURIComponent(encodedCat) === 'Épargne' ? 'epargne' : 'depense';
      updateCategoryExpected(targetType, encodedCat, val);
    }
    renderMinimalBudget();
    lucide.createIcons();
  };
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { done = true; renderMinimalBudget(); lucide.createIcons(); }
  });
}

function shadeHexColor(hex, factor) {
  const clean = String(hex || '#3B82F6').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#1E3A8A';
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function toggleMobilePatrimoineMode() {
  const next = (typeof dashboardPatrimoineMode !== 'undefined' && dashboardPatrimoineMode === 'net') ? 'brut' : 'net';
  if (typeof setDashboardPatrimoineMode === 'function') {
    setDashboardPatrimoineMode(next);
  }
  if (currentView === 'patrimoine') {
    renderMinimalPatrimoine();
    lucide.createIcons();
  }
  if (typeof playFX === 'function') playFX('tab');
}

function toggleMobileImmoScope(ev) {
  if (ev) {
    ev.stopPropagation();
    ev.preventDefault();
  }
  mobileActiveWalletCard = 'immo';
  mobileWalletScrollLockUntil = Date.now() + 650;
  if (typeof immoScope !== 'undefined') {
    immoScope = immoScope === 'total' ? 'part' : 'total';
  }
  if (typeof playFX === 'function') playFX('tab');
  renderMinimalPatrimoine();
  lucide.createIcons();
}

function toggleMobileImmoSimMode(forceState = null) {
  const next = typeof forceState === 'boolean' ? forceState : !immoSimMode;
  immoSimMode = next;
  if (immoSimMode && (!Array.isArray(immoSimList) || immoSimList.length === 0)) {
    immoSimList = structuredClone(Array.isArray(state.immobilier) ? state.immobilier : []);
  }
  if (typeof playFX === 'function') playFX('tab');
  renderMinimalPatrimoine();
  lucide.createIcons();
  if (typeof showToast === 'function') {
    showToast(immoSimMode ? 'Mode Simulation Immo actif (non enregistré)' : 'Retour sur vos biens immobiliers réels', 'info');
  }
}

function openMobileImmoModal(propId = null, forceSim = null) {
  if (typeof forceSim === 'boolean') {
    immoSimMode = forceSim;
    if (immoSimMode && (!Array.isArray(immoSimList) || immoSimList.length === 0)) {
      immoSimList = structuredClone(Array.isArray(state.immobilier) ? state.immobilier : []);
    }
  }
  const src = immoSimMode ? (Array.isArray(immoSimList) ? immoSimList : []) : (Array.isArray(state.immobilier) ? state.immobilier : []);
  if (propId) {
    const prop = src.find(p => String(p.id) === String(propId));
    if (prop && typeof openImmoModal === 'function') openImmoModal(prop);
  } else if (typeof openImmoModal === 'function') {
    openImmoModal(null);
  }
}

function deleteImmoFromModal() {
  const editId = document.getElementById('immo-edit-id')?.value;
  if (!editId) return;
  if (typeof closeImmoModal === 'function') closeImmoModal();
  if (typeof deleteImmoProperty === 'function') deleteImmoProperty(editId);
}

function toggleMobileQuartierStats() {
  mobileQuartierDetailsOpen = !mobileQuartierDetailsOpen;
  const wrap = document.getElementById('q-mobile-extra-kpis');
  const btn = document.getElementById('q-mobile-toggle-kpis-btn');
  if (wrap) wrap.classList.toggle('q-mob-expanded', mobileQuartierDetailsOpen);
  if (btn) {
    btn.innerHTML = mobileQuartierDetailsOpen
      ? `<span>Masquer détails P€</span><i data-lucide="chevron-up" class="w-3.5 h-3.5"></i>`
      : `<span>Détails P€ & Coffres</span><i data-lucide="chevron-down" class="w-3.5 h-3.5"></i>`;
  }
  if (typeof playFX === 'function') playFX('tab');
  lucide.createIcons();
}

function getMinimalEffectiveTheme() {
  if (typeof window.pfIsJuniorActive === 'function' && window.pfIsJuniorActive()) {
    const jrT = (state && state.meta && (state.meta.theme || state.meta.minimalTheme)) || '';
    if (jrT === 'junior_boy' || jrT === 'junior_girl') return jrT;
    return (state && state.meta && state.meta.gender === 'femme') ? 'junior_girl' : 'junior_boy';
  }
  if (state && state.meta) {
    if (MINIMAL_THEMES.includes(state.meta.minimalTheme)) return state.meta.minimalTheme;
    if (MINIMAL_THEMES.includes(state.meta.theme)) return state.meta.theme;
  }
  return 'dark';
}

function applyMinimalVisualTheme(theme) {
  const isJr = typeof window.pfIsJuniorActive === 'function' && window.pfIsJuniorActive();
  const valid = isJr
    ? ((theme === 'junior_boy' || theme === 'junior_girl') ? theme : getMinimalEffectiveTheme())
    : (MINIMAL_THEMES.includes(theme) ? theme : 'dark');
  const htmlEl = document.documentElement;
  htmlEl.classList.remove('dark', 'lagoon', 'jungle', 'fairground', 'girly', 'junior_boy', 'junior_girl');
  htmlEl.classList.add(valid);
  if (typeof updateThemeDropdownChecks === 'function') {
    updateThemeDropdownChecks(valid);
  }
  syncMinimalDrawerUI();
}

function selectMinimalTheme(theme) {
  const isJr = typeof window.pfIsJuniorActive === 'function' && window.pfIsJuniorActive();
  if (isJr) {
    const validJr = (theme === 'junior_girl') ? 'junior_girl' : 'junior_boy';
    if (state && state.meta) {
      state.meta.theme = validJr;
      state.meta.minimalTheme = validJr;
      saveState();
    }
    if (typeof applyTheme === 'function') applyTheme(validJr);
    if (typeof playFX === 'function') playFX('tab');
    syncMinimalDrawerUI();
    if (typeof window.pfIsJuniorConsultActive === 'function' && window.pfIsJuniorConsultActive()) {
      if (typeof window.pfRenderJuniorConsultView === 'function') window.pfRenderJuniorConsultView();
    } else if (typeof renderCurrentView === 'function') {
      renderCurrentView();
    }
    if (typeof showToast === 'function') {
      showToast(validJr === 'junior_girl' ? 'Thème Junior Rose activé 🧸' : 'Thème Junior Bleu activé 🎮', 'info');
    }
    return;
  }
  if (isSimplifiedMobileMode()) {
    if (typeof selectThemeFromMenu === 'function') {
      selectThemeFromMenu(theme);
    }
    syncMinimalDrawerUI();
    return;
  }
  const valid = MINIMAL_THEMES.includes(theme) ? theme : 'dark';
  if (state && state.meta) {
    state.meta.minimalTheme = valid;
    saveState();
  }
  applyMinimalVisualTheme(valid);
  if (typeof playFX === 'function') playFX('tab');
  renderMinimalActiveView();
  const labels = {
    dark: 'Thème Obscur activé',
    lagoon: 'Thème Lagoon activé 🌊',
    girly: 'Thème Girly activé 🌸'
  };
  if (typeof showToast === 'function') showToast(labels[valid] || 'Thème activé', 'info');
}

function syncMinimalTopBar() {
  const titleEl = document.getElementById('minimal-top-title');
  const isMin = typeof isMinimalMode === 'function' && isMinimalMode();
  if (titleEl) {
    if (currentView === 'dashboard') {
      titleEl.classList.add('hidden');
    } else {
      titleEl.classList.remove('hidden');
      if (currentView === 'patrimoine') {
        titleEl.textContent = isMin ? 'Patrimoine' : 'Actifs';
      } else {
        titleEl.textContent = MOBILE_VIEW_TITLES[currentView] || 'PatriFlow';
      }
    }
  }
  const modePill = document.getElementById('minimal-top-mode-pill');
  if (modePill) {
    modePill.textContent = isMin ? 'Consultation' : 'Gestion';
  }
  const pdfBtn = document.getElementById('minimal-pdf-btn');
  if (pdfBtn) {
    pdfBtn.classList.toggle('hidden', currentView !== 'dashboard');
  }
  const privIcon = document.getElementById('minimal-privacy-icon');
  if (privIcon) {
    const priv = Boolean(state && state.meta && state.meta.privacyMode);
    privIcon.setAttribute('data-lucide', priv ? 'eye-off' : 'eye');
  }
  const patNavLabel = document.querySelector('#mobile-bottom-nav [data-view="patrimoine"] .mobile-nav-label');
  if (patNavLabel) {
    patNavLabel.textContent = isMin ? 'Patrimoine' : 'Actifs';
  }
}

function syncMinimalDiskUI(lastSavedTime = null) {
  const badgeEl = document.getElementById('min-disk-sync-badge');
  const dotEl = document.getElementById('min-disk-sync-dot');
  const labelEl = document.getElementById('min-disk-sync-label');
  const fileEl = document.getElementById('min-disk-sync-file');
  const btnLabelEl = document.getElementById('min-btn-link-disk-label');
  const linkBtn = document.getElementById('min-btn-link-disk');

  if (fileEl && state && state.meta) {
    fileEl.textContent = state.meta.fileName || (typeof buildProfileFileName === 'function' ? buildProfileFileName(state.meta.uid || state.meta.profilNom) : 'data.json');
  }
  if (!badgeEl || !dotEl || !labelEl || !btnLabelEl) return;

  const hasHandle = (typeof diskDirHandle !== 'undefined' && diskDirHandle);
  const hasRem = (typeof rememberedDirHandle !== 'undefined' && rememberedDirHandle);

  if (hasHandle) {
    badgeEl.className = 'inline-flex items-center gap-1.5 text-emerald-500 font-bold text-[11px]';
    dotEl.className = 'w-2 h-2 rounded-full bg-emerald-500 animate-pulse';
    labelEl.textContent = lastSavedTime ? `Écrit · ${lastSavedTime}` : 'Synchronisé';
    btnLabelEl.textContent = `Dossier : ${diskDirHandle.name}/`;
    if (linkBtn) linkBtn.classList.remove('opacity-75');
  } else if (hasRem) {
    badgeEl.className = 'inline-flex items-center gap-1.5 text-blue-500 font-bold text-[11px]';
    dotEl.className = 'w-2 h-2 rounded-full bg-blue-500';
    labelEl.textContent = 'À reconnecter';
    btnLabelEl.textContent = `Reconnecter ${rememberedDirHandle.name}/`;
    if (linkBtn) linkBtn.classList.remove('opacity-75');
  } else if (!window.showDirectoryPicker) {
    badgeEl.className = 'inline-flex items-center gap-1.5 text-sky-500 font-bold text-[11px]';
    dotEl.className = 'w-2 h-2 rounded-full bg-sky-500';
    labelEl.textContent = 'Appareil (PWA)';
    btnLabelEl.textContent = 'Stockage interne actif';
    if (linkBtn) linkBtn.classList.add('opacity-75');
  } else {
    badgeEl.className = 'inline-flex items-center gap-1.5 text-amber-500 font-bold text-[11px]';
    dotEl.className = 'w-2 h-2 rounded-full bg-amber-500';
    labelEl.textContent = 'Non lié';
    btnLabelEl.textContent = 'Lier le dossier data/';
    if (linkBtn) linkBtn.classList.remove('opacity-75');
  }

  // Mettre à jour aussi le bandeau de reconnexion rapide sur l'écran d'accueil onboarding
  const obRecWrap = document.getElementById('ob-reconnect-disk-banner');
  const obRecLbl = document.getElementById('ob-reconnect-disk-label');
  if (obRecWrap) {
    const showObRec = !hasHandle && hasRem && Boolean(window.showDirectoryPicker);
    obRecWrap.classList.toggle('hidden', !showObRec);
    if (showObRec && obRecLbl) {
      obRecLbl.textContent = `Reconnecter le dossier « ${rememberedDirHandle.name}/ »`;
    }
  }
}

function syncMinimalDrawerUI() {
  const nameEl = document.getElementById('minimal-drawer-profile-name');
  if (nameEl && state && state.meta) {
    const displayName = (state.meta.prenom || state.meta.nom || state.meta.profilNom)
      ? formatDisplayFullName(state.meta)
      : 'Espace vierge';
    nameEl.textContent = displayName;
  }
  const drawerAv = document.getElementById('minimal-drawer-profile-avatar');
  if (drawerAv && state && state.meta && typeof window.pfGetProfileIcon === 'function') {
    if (state.meta.isFoyerView) {
      const fPhoto = state.meta.foyerAvatarPhoto || state.meta.avatarPhoto || '';
      drawerAv.innerHTML = fPhoto && fPhoto.startsWith('data:image/')
        ? `<img src="${fPhoto}" alt="Foyer" class="w-full h-full object-cover" />`
        : '<span class="text-base leading-none">🏡</span>';
    } else if (state.meta.avatarPhoto && state.meta.avatarPhoto.startsWith('data:image/')) {
      drawerAv.innerHTML = `<img src="${state.meta.avatarPhoto}" alt="" class="w-full h-full object-cover" />`;
    } else {
      drawerAv.innerHTML = `<span class="text-base leading-none">${window.pfGetProfileIcon(state.meta)}</span>`;
    }
  }
  const lockEl = document.getElementById('minimal-drawer-profile-lock');
  if (lockEl) {
    const hasPwd = Boolean(state && state.meta && state.meta.password);
    lockEl.setAttribute('data-lucide', hasPwd ? 'lock' : 'unlock');
  }

  const activeMode = (typeof getUiMode === 'function') ? getUiMode() : 'simplified';
  const isMin = activeMode === 'minimal';
  document.querySelectorAll('.min-mode-btn').forEach(btn => {
    const isAct = btn.dataset.uiMode === activeMode;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
  });

  const isJrDrawer = typeof window.pfIsJuniorActive === 'function' && window.pfIsJuniorActive();
  const themeHeading = document.getElementById('minimal-drawer-theme-heading');
  if (themeHeading) {
    themeHeading.textContent = isJrDrawer
      ? 'Thème Junior (2 choix)'
      : (isMin ? 'Thème visuel (3 choix)' : 'Thème visuel (glisser →)');
  }
  const activeTheme = isJrDrawer
    ? getMinimalEffectiveTheme()
    : (isMin ? getMinimalEffectiveTheme() : ((state && state.meta && state.meta.theme) || 'dark'));

  document.querySelectorAll('.min-theme-btn').forEach(btn => {
    const t = btn.dataset.minTheme;
    const allowed = isJrDrawer
      ? (t === 'junior_boy' || t === 'junior_girl')
      : (isMin ? MINIMAL_THEMES.includes(t) : ALL_MOBILE_THEMES.includes(t));
    btn.classList.toggle('hidden', !allowed);
    const isAct = t === activeTheme;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
  });

  document.querySelectorAll('.pf-sim-drawer-only').forEach(el => {
    el.classList.toggle('hidden', isMin);
  });

  syncMinimalDiskUI();
  if (typeof window.pfGDriveUpdateUI === 'function') window.pfGDriveUpdateUI();
}

function openMinimalDrawer() {
  syncMinimalDrawerUI();
  const drawer = document.getElementById('minimal-drawer');
  if (!drawer) return;
  drawer.classList.remove('hidden');
  requestAnimationFrame(() => {
    drawer.classList.add('open');
    const actThemeBtn = drawer.querySelector('.min-theme-btn.active:not(.hidden)');
    if (actThemeBtn && actThemeBtn.scrollIntoView) {
      try { actThemeBtn.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' }); } catch (e) {}
    }
  });
  lucide.createIcons();
}

function closeMinimalDrawer() {
  const drawer = document.getElementById('minimal-drawer');
  if (!drawer) return;
  drawer.classList.remove('open');
  setTimeout(() => {
    if (!drawer.classList.contains('open')) drawer.classList.add('hidden');
  }, 220);
}

function buildMinimalReconnectDiskBannerHtml() {
  if (typeof window.pfGDriveIsConfigured === 'function' && window.pfGDriveIsConfigured()) return '';
  const hasHandle = (typeof diskDirHandle !== 'undefined' && diskDirHandle);
  const hasRem = (typeof rememberedDirHandle !== 'undefined' && rememberedDirHandle);
  if (hasHandle || !hasRem || !window.showDirectoryPicker) return '';
  const folderName = escMinHtml(rememberedDirHandle.name || 'data');
  return `
    <div class="pf-card min-card px-3.5 py-2.5 flex items-center justify-between gap-2.5 border border-emerald-500/35">
      <div class="flex items-center gap-2.5 min-w-0">
        <span class="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
          <i data-lucide="hard-drive" class="w-4 h-4"></i>
        </span>
        <div class="min-w-0">
          <div class="text-xs font-extrabold min-text-main truncate">Dossier ${folderName}/ à reconnecter</div>
          <div class="text-[10px] min-text-muted truncate">Synchronisation directe en 1 tap</div>
        </div>
      </div>
      <button type="button" onclick="linkDiskFolder()" class="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-[11px] font-extrabold shrink-0 shadow-xs active:scale-95 transition">
        Reconnecter
      </button>
    </div>
  `;
}

function buildMinimalNegativeAlertHtml(bStats) {
  if (!bStats) return '';
  if (bStats.soldeActuel < 0) {
    return `
      <div class="min-alert min-alert-red" role="alert">
        <span class="min-alert-icon"><i data-lucide="alert-octagon" class="w-4 h-4"></i></span>
        <div class="min-w-0 flex-1">
          <div class="min-alert-title">Compte courant en négatif !</div>
          <div class="min-alert-sub">Solde actuel : <strong class="pf-secret">${formatEuro(bStats.soldeActuel)}</strong></div>
        </div>
      </div>
    `;
  }
  if (bStats.soldePrevisionnelFinMois < 0) {
    return `
      <div class="min-alert min-alert-orange" role="status">
        <span class="min-alert-icon"><i data-lucide="alert-triangle" class="w-4 h-4"></i></span>
        <div class="min-w-0 flex-1">
          <div class="min-alert-title">Prévisionnel fin de mois en négatif !</div>
          <div class="min-alert-sub">Fin de mois estimée : <strong class="pf-secret">${formatEuro(bStats.soldePrevisionnelFinMois)}</strong></div>
        </div>
      </div>
    `;
  }
  return '';
}


function toggleMobileSavingsGauge() {
  mobileSavingsGaugeOpen = !mobileSavingsGaugeOpen;
  if (typeof playFX === 'function') playFX('tab');
  renderMinimalBudget();
  lucide.createIcons();
}

function openKpiDetailModal(kind) {
  const modal = document.getElementById('kpi-detail-modal');
  const titleEl = document.getElementById('kpi-detail-title');
  const subEl = document.getElementById('kpi-detail-subtitle');
  const listEl = document.getElementById('kpi-detail-list');
  const totalEl = document.getElementById('kpi-detail-total');
  const addBtn = document.getElementById('kpi-detail-add-btn');
  if (!modal || !listEl) return;

  const b = getBudgetStats(selectedMonth);
  const allTxs = (b.txs || []).filter(t => !t.isNeutral && !t.isHidden);
  let filtered = [];
  let label = '';
  let total = 0;
  let colorCls = 'text-blue-500';
  let addType = 'depense';

  if (kind === 'revenu') {
    filtered = allTxs.filter(t => t.type === 'revenu');
    label = 'Revenus du mois';
    total = b.revenus;
    colorCls = 'text-emerald-500';
    addType = 'revenu';
  } else if (kind === 'epargne') {
    filtered = allTxs.filter(t => isSavingsTx(t));
    label = 'Épargne du mois';
    total = b.epargne;
    colorCls = 'text-violet-500';
    addType = 'epargne';
  } else {
    filtered = allTxs.filter(t => t.type === 'depense' && !isSavingsTx(t));
    label = 'Dépenses du mois';
    total = b.depenses;
    colorCls = 'text-rose-500';
    addType = 'depense';
  }

  filtered.sort((a, z) => String(z.date).localeCompare(String(a.date)) || Number(z.id) - Number(a.id));

  if (titleEl) titleEl.textContent = label;
  if (subEl) subEl.textContent = `${formatMonthLabel(selectedMonth)} · ${filtered.length} opération${filtered.length > 1 ? 's' : ''}`;
  if (totalEl) {
    totalEl.className = `text-base font-display font-extrabold pf-secret ${colorCls}`;
    totalEl.textContent = formatEuro(total);
  }
  if (addBtn) {
    addBtn.onclick = () => {
      closeKpiDetailModal();
      openMinimalTxSheet(addType);
    };
  }

  listEl.innerHTML = filtered.length > 0
    ? filtered.map(tx => buildMinimalTxRowHtml(tx)).join('')
    : `<p class="py-8 text-center text-xs min-text-muted">Aucune opération enregistrée pour ce poste sur ${escMinHtml(formatMonthLabel(selectedMonth))}.</p>`;

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  lucide.createIcons();
}

function closeKpiDetailModal() {
  const modal = document.getElementById('kpi-detail-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function buildMinimalKpiGridHtml(bStats) {
  const depPct = bStats.totalDepensesAttendues > 0
    ? Math.min(100, Math.max(0, (bStats.depenses / bStats.totalDepensesAttendues) * 100))
    : 0;
  const epPct = bStats.epargneAttendue > 0
    ? Math.min(100, Math.max(0, (bStats.epargne / bStats.epargneAttendue) * 100))
    : 0;
  const soldeCls = bStats.soldeActuel < 0
    ? 'text-rose-500'
    : (bStats.soldePrevisionnelFinMois < 0 ? 'text-amber-500' : 'text-sky-500');

  return `
    <div class="grid grid-cols-2 gap-2.5">
      <div role="button" tabindex="0" data-kpi-kind="revenu" onclick="openKpiDetailModal('revenu')" class="min-kpi-card cursor-pointer active:scale-[0.98] transition">
        <div class="min-kpi-head">
          <span class="min-kpi-dot bg-emerald-500"></span>
          <span class="min-kpi-label">Revenus</span>
        </div>
        <div class="min-kpi-value text-emerald-500 pf-secret">${formatEuro(bStats.revenus)}</div>
        <div class="min-kpi-sub pf-secret">${bStats.totalRevenusAttendus > 0 ? `Prévu ${formatEuroRound(bStats.totalRevenusAttendus)}` : (bStats.revenus > 0 ? 'Base reçus (0 € prévu)' : 'Prévu 0 €')}</div>
      </div>

      <div role="button" tabindex="0" data-kpi-kind="depense" onclick="openKpiDetailModal('depense')" class="min-kpi-card cursor-pointer active:scale-[0.98] transition">
        <div class="min-kpi-head">
          <span class="min-kpi-dot bg-rose-500"></span>
          <span class="min-kpi-label">Dépenses</span>
        </div>
        <div class="min-kpi-value text-rose-500 pf-secret">${formatEuro(bStats.depenses)}</div>
        <div class="min-kpi-sub pf-secret">Prévu ${formatEuroRound(bStats.totalDepensesAttendues)}${bStats.totalDepensesAttendues > 0 ? ` <span class="text-[10px] opacity-80">/ encore : ${formatEuroRound(Math.max(0, (bStats.totalDepensesAttendues || 0) - (bStats.depenses || 0)))}</span>` : ''}</div>
        <div class="min-micro-track"><div class="min-micro-fill ${depPct > 100 ? 'bg-rose-500' : 'bg-rose-400/80'}" style="width:${depPct.toFixed(0)}%"></div></div>
      </div>

      <div role="button" tabindex="0" data-kpi-kind="epargne" onclick="openKpiDetailModal('epargne')" class="min-kpi-card cursor-pointer active:scale-[0.98] transition">
        <div class="min-kpi-head">
          <span class="min-kpi-dot bg-violet-500"></span>
          <span class="min-kpi-label">Épargne</span>
        </div>
        <div class="min-kpi-value text-violet-500 pf-secret">${formatEuro(bStats.epargne)}</div>
        <div class="min-kpi-sub pf-secret">Objectif ${formatEuroRound(bStats.epargneAttendue)}</div>
        <div class="min-micro-track"><div class="min-micro-fill bg-violet-500" style="width:${epPct.toFixed(0)}%"></div></div>
      </div>

      <div data-kpi-kind="solde" class="min-kpi-card">
        <div class="min-kpi-head">
          <span class="min-kpi-dot ${bStats.soldeActuel < 0 ? 'bg-rose-500' : (bStats.soldePrevisionnelFinMois < 0 ? 'bg-amber-500' : 'bg-sky-500')}"></span>
          <span class="min-kpi-label">Solde fin mois</span>
        </div>
        <div class="min-kpi-value ${soldeCls} pf-secret">${formatEuro(bStats.soldePrevisionnelFinMois)}</div>
        <div class="min-kpi-sub pf-secret">Actuel ${formatEuro(bStats.soldeActuel)}</div>
      </div>
    </div>
  `;
}

function buildMinimalTxRowHtml(tx, opts = null) {
  const insideCat = Boolean(opts && opts.insideCategory);
  const isSav = isSavingsTx(tx);
  const isRev = tx.type === 'revenu';
  const sign = isRev ? '+' : '-';
  const amtCls = isRev ? 'text-emerald-500' : (isSav ? 'text-violet-500' : 'text-rose-500');
  const iconName = isRev ? 'arrow-down-left' : (isSav ? 'piggy-bank' : 'arrow-up-right');
  const iconWrapCls = isRev
    ? 'bg-emerald-500/12 text-emerald-500'
    : (isSav ? 'bg-violet-500/12 text-violet-500' : 'bg-rose-500/12 text-rose-500');
  const isShiftedMonth = tx.budgetMonth && tx.date && tx.budgetMonth !== tx.date.slice(0, 7);
  const shiftedBadge = isShiftedMonth ? ` · 📅 décalé` : '';
  const linkedSavLbl = (tx.linkedSavings && typeof getLinkedSavingsBadgeLabel === 'function') ? getLinkedSavingsBadgeLabel(tx) : '';
  const linkedSavBadge = linkedSavLbl ? ` · → ${escMinHtml(linkedSavLbl)}` : '';
  const depTagBadge = (tx.type === 'depense' && tx.depenseTag === 'fixe')
    ? ` · Fixe`
    : (tx.type === 'depense' && tx.depenseTag === 'exceptionnelle' ? ` · Except.` : '');
  const cleanTitle = tx.note ? String(tx.note).trim() : '';
  const cleanNoteAdd = tx.noteAdditionnelle ? String(tx.noteAdditionnelle).trim() : '';
  const isHidden = Boolean(tx.isHidden);
  const hiddenBadge = isHidden ? ` · 👁️ Masquée` : '';
  const foyerBadge = tx._foyerOwnerName ? ` · ${typeof window.pfBuildInlineOwnerHtml === 'function' ? window.pfBuildInlineOwnerHtml(tx._foyerOwnerMeta, tx._foyerOwnerName, false) : ('👤 ' + escMinHtml(tx._foyerOwnerName))}` : '';

  const primaryTitle = cleanTitle
    ? escMinHtml(cleanTitle)
    : escMinHtml(tx.categorie || 'Opération');
  const catPart = (!insideCat && cleanTitle && tx.categorie) ? ` · ${escMinHtml(tx.categorie)}` : '';
  const secondaryLine = `${formatShortDateFr(tx.date)}${catPart}${depTagBadge}${linkedSavBadge}${shiftedBadge}${hiddenBadge}${foyerBadge}`;
  const extraNoteHtml = cleanNoteAdd
    ? `<span class="block text-[10.5px] italic truncate min-text-muted opacity-80 mt-0.5">📝 ${escMinHtml(cleanNoteAdd)}</span>`
    : '';

  return `
    <button type="button" data-tx-id="${escMinHtml(tx.id)}" onclick="openMinimalTxSheetById('${escMinHtml(tx.id)}')" class="min-tx-row ${isHidden ? 'is-hidden-tx' : ''}">
      <span class="min-tx-icon ${iconWrapCls}">
        <i data-lucide="${isHidden ? 'eye-off' : iconName}" class="w-4 h-4"></i>
      </span>
      <span class="min-w-0 flex-1 text-left">
        <span class="min-tx-title block text-xs font-bold truncate min-text-main">${primaryTitle}</span>
        <span class="block text-[11px] truncate min-text-muted">${secondaryLine}</span>
        ${extraNoteHtml}
      </span>
      <span class="min-tx-amt text-xs font-extrabold whitespace-nowrap pf-secret ${amtCls}">${sign}${formatEuro(tx.montant)}</span>
    </button>
  `;
}

function buildMobileGoalsStripHtml(pStats, bStats, immoStats) {
  const goals = (state && Array.isArray(state.objectifs)) ? state.objectifs : [];
  const cardsHtml = goals.map(g => {
    const pr = (typeof computeGoalProgress === 'function')
      ? computeGoalProgress(g, pStats, bStats, immoStats)
      : { pct: 0, reached: false, curLabel: '0 €', tgtLabel: '0 €', unitType: 'eur', currentVal: 0, targetVal: 1 };

    let etaLabel = '';
    if (!pr.reached && pr.unitType === 'eur') {
      const remaining = Math.max(0, pr.targetVal - pr.currentVal);
      if (g.targetDate) {
        const parts = g.targetDate.split('-').map(Number);
        const targetDt = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
        const monthsLeft = Math.max(1, Math.round((targetDt.getTime() - Date.now()) / (86400000 * 30.4375)));
        etaLabel = `~${formatEuroRound(remaining / monthsLeft)}/m`;
      } else {
        const monthlySav = bStats.epargneAttendue > 0 ? bStats.epargneAttendue : bStats.epargne;
        if (monthlySav > 0) {
          const estMonths = Math.ceil(remaining / monthlySav);
          etaLabel = estMonths > 18
            ? `~${(estMonths / 12).toFixed(1).replace('.', ',')} ans`
            : `~${estMonths} mois`;
        }
      }
    }

    const pctVal = Math.max(0, Math.min(100, pr.pct || 0));
    const barCls = pr.reached
      ? 'bg-emerald-500'
      : 'bg-gradient-to-r from-blue-500 to-violet-500';

    // Badge "✓ Atteint" en haut à droite pour éviter tout rognage des montants en bas !
    const topRightBadge = pr.reached
      ? `<span class="text-[10px] font-extrabold shrink-0 px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500">✓ Atteint</span>`
      : `<span class="text-[10px] font-extrabold shrink-0 text-blue-500">${pctVal.toFixed(0)} %</span>`;

    return `
      <button type="button" onclick="editGoal('${escMinHtml(g.id)}')" class="min-goal-card">
        <div class="flex items-center justify-between gap-2 w-full">
          <span class="text-xs font-extrabold truncate min-text-main">${escMinHtml(g.nom)}</span>
          ${topRightBadge}
        </div>
        <div class="min-poste-track w-full">
          <div class="min-poste-fill ${barCls}" style="width:${pctVal.toFixed(0)}%"></div>
        </div>
        <div class="flex items-center justify-between gap-2 w-full text-[10px] min-text-muted">
          <span class="truncate pf-secret">${escMinHtml(pr.curLabel)} / ${escMinHtml(pr.tgtLabel)}</span>
          ${etaLabel ? `<span class="shrink-0 font-bold min-text-muted">${escMinHtml(etaLabel)}</span>` : ''}
        </div>
      </button>
    `;
  }).join('');

  return `
    <div class="space-y-2">
      <div class="flex items-center justify-between px-0.5">
        <h3 class="text-xs font-display font-extrabold uppercase tracking-wider min-text-muted">Objectifs (${goals.length})</h3>
        <button type="button" onclick="openGoalModal()" class="inline-flex items-center gap-1 text-[11px] font-bold text-blue-500 hover:opacity-80 transition">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i>
          <span>Objectif</span>
        </button>
      </div>
      ${goals.length > 0
        ? `<div class="min-h-scroll">${cardsHtml}</div>`
        : `<button type="button" onclick="openGoalModal()" class="w-full py-3 px-4 rounded-2xl border-2 border-dashed min-border text-xs font-bold min-text-muted hover:opacity-85 transition flex items-center justify-center gap-1.5">
             <i data-lucide="target" class="w-4 h-4 text-blue-500"></i>
             <span>Fixer mon 1er objectif patrimonial</span>
           </button>`
      }
    </div>
  `;
}

// ============================================================================
// RENDU VUE 1 : ACCUEIL MOBILE-FIRST (Minimaliste & Simplifié Mobile Complet)
// ============================================================================
function renderMinimalDashboard(pStats, bStats, immoStats, displayedTotal) {
  const shell = document.getElementById('minimal-dashboard-shell');
  if (!shell) return;

  const isSim = isSimplifiedMobileMode();
  const incImmo = typeof isMobileImmoIncluded === 'function' ? isMobileImmoIncluded() : false;
  const incCheck = typeof isMobileCheckingIncluded === 'function' ? isMobileCheckingIncluded() : false;
  const effPStats = getPatrimoineStats({ includeChecking: incCheck });
  const isNet = typeof dashboardPatrimoineMode !== 'undefined' && dashboardPatrimoineMode === 'net';
  const hasImmo = incImmo && immoStats && immoStats.count > 0 && immoStats.valeur > 0;
  const immoPartVal = hasImmo ? (isNet ? (immoStats.net || 0) : (immoStats.valeur || 0)) : 0;
  const patTotal = (effPStats ? effPStats.totalActuel : 0) + immoPartVal;
  const pv = effPStats ? effPStats.totalPlusValue : 0;
  const pvPct = effPStats ? effPStats.totalPerfPct : 0;
  const isPos = pv >= 0;
  const finEnvCount = effPStats ? Object.values(effPStats.poches).length : 0;
  const finAssetsCount = effPStats ? Object.values(effPStats.poches).reduce((s, p) => s + (Array.isArray(p.includedActifs) ? p.includedActifs.length : (p.actifs || []).filter(a => !a.excludeFromPatrimoine).length), 0) : 0;
  const activePochesCount = finEnvCount + (hasImmo ? 1 : 0);
  const totalAssetsCount = finAssetsCount + (hasImmo ? (immoStats.count || 0) : 0);

  const recentTxs = [...(bStats.txs || [])]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || Number(b.id) - Number(a.id))
    .slice(0, 5);

  const alertHtml = buildMinimalNegativeAlertHtml(bStats);
  const goalsStripHtml = isSim ? buildMobileGoalsStripHtml(pStats, bStats, immoStats) : '';

  const modeBadgeHtml = isSim && hasImmo
    ? `<button type="button" onclick="toggleMobilePatrimoineMode()" title="Basculer Brut / Net"
         class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-white/18 hover:bg-white/28 text-white transition active:scale-95">
         <span>${isNet ? 'Net' : 'Brut'}</span>
         <i data-lucide="repeat" class="w-3 h-3"></i>
       </button>`
    : '';

  const subMetaRight = hasImmo
    ? `<div class="text-right leading-tight">
         <span class="block text-[10.5px] font-bold text-white/85">${activePochesCount} env. · ${totalAssetsCount} actifs</span>
         <span class="block text-[9.5px] font-semibold text-white/75 pf-secret">${formatEuroRound(effPStats.totalActuel)} fin. · ${formatEuroRound(immoPartVal)} immo</span>
       </div>`
    : `<span class="text-[11px] font-semibold text-white/80">${activePochesCount} env. · ${totalAssetsCount} actifs</span>`;

  const dashFilterSwitchesHtml = `
    <div class="flex items-center gap-1.5 pt-2 mt-1 border-t border-white/15">
      <button type="button" onclick="toggleMobileIncludeImmo()" class="min-hero-switch ${incImmo ? 'active' : ''}">
        <span>🏠 Immo</span>
        <span class="min-switch-dot"></span>
      </button>
      <button type="button" onclick="toggleMobileIncludeChecking()" class="min-hero-switch ${incCheck ? 'active' : ''}">
        <span>💳 C. Courant</span>
        <span class="min-switch-dot"></span>
      </button>
    </div>
  `;

  const actionsHtml = isSim
    ? `
      <div class="grid grid-cols-2 gap-2.5">
        <button type="button" data-pf-op-radial="1" onclick="openMinimalTxSheet('depense')" class="min-primary-cta py-3 text-xs">
          <i data-lucide="plus" class="w-4 h-4"></i>
          <span>Opération</span>
        </button>
        <button type="button" onclick="openAssetModal()" class="min-secondary-cta py-3 text-xs">
          <i data-lucide="plus" class="w-4 h-4 text-sky-500"></i>
          <span>Actif</span>
        </button>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <button type="button" onclick="switchView('analyses')" class="min-ludic-tile min-ludic-tile-3d">
          <span class="min-ludic-emoji">✨</span>
          <span class="min-w-0 text-left">
            <span class="block text-xs font-display font-extrabold text-white leading-tight">Univers 3D</span>
            <span class="block text-[10px] text-white/80 font-medium">6 scènes & Graphiques</span>
          </span>
        </button>
        <button type="button" onclick="switchView('quartier')" class="min-ludic-tile min-ludic-tile-city">
          <span class="min-ludic-emoji">🏘️</span>
          <span class="min-w-0 text-left">
            <span class="block text-xs font-display font-extrabold text-white leading-tight">Mon Quartier</span>
            <span class="block text-[10px] text-white/80 font-medium">Ville côtière 3D</span>
          </span>
        </button>
      </div>
    `
    : `
      <button type="button" data-pf-op-radial="1" onclick="openMinimalTxSheet('depense')" class="min-primary-cta">
        <i data-lucide="plus" class="w-5 h-5"></i>
        <span>Nouvelle opération</span>
      </button>
    `;

  const mobCapAnnivHtml = typeof window.pfBuildCapsuleAnniversaryBannerHtml === 'function'
    ? window.pfBuildCapsuleAnniversaryBannerHtml()
    : '';
  const mobCapCount = typeof window.pfGetCapsulesCount === 'function' ? window.pfGetCapsulesCount() : 0;
  shell.innerHTML = `
    ${mobCapAnnivHtml}
    <!-- Portefeuille Global 3D ouvrable (glisser droite -> gauche ou clic fermoir) -->
    <div id="pf-home-wallet-stage" class="pf-wallet-3d-stage">
      <div class="pf-wallet-interior" aria-hidden="true">
        <div class="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-widest text-slate-300/90">
          <span>✨ Intérieur du portefeuille</span>
          <span>Actifs →</span>
        </div>
        <div class="pf-wallet-slot-stack">
          ${Object.values(effPStats.poches || {}).slice(0, 4).map(sp => `
            <div class="pf-wallet-slot-strip" style="background: linear-gradient(90deg, ${sp.couleur || '#3B82F6'}E6, ${sp.couleur || '#3B82F6'}99);">
              <span class="truncate">${escMinHtml(sp.nom || 'Enveloppe')}</span>
              <span class="pf-secret shrink-0">${formatEuroRound(sp.actuel || 0)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    <div id="min-home-portfolio-card" class="pf-hero-card min-hero-card min-wallet-card-portfolio pf-home-holo-wallet p-5 pr-8 space-y-2.5">
      <div class="pf-wallet-edge-3d" aria-hidden="true"></div>
      <div class="pf-wallet-inner-lining" aria-hidden="true"></div>
      <div class="min-wallet-stitch" aria-hidden="true"></div>
      <button type="button" onclick="window.pfOpenHomeWallet3D && window.pfOpenHomeWallet3D()" title="Ouvrir le portefeuille vers vos Actifs" class="min-wallet-clasp pf-wallet-clasp-btn"><span></span></button>
      <span class="pf-wallet-swipe-hint" aria-hidden="true">‹</span>
      <div class="pf-holo-foil" aria-hidden="true"></div>
      <div class="pf-holo-glare" aria-hidden="true"></div>
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-7 h-7 rounded-xl bg-white/18 border border-white/25 flex items-center justify-center shrink-0">
            <i data-lucide="wallet" class="w-3.5 h-3.5 text-white"></i>
          </span>
          <div class="min-w-0">
            <span class="block text-[9.5px] font-extrabold uppercase tracking-widest text-white/75 leading-tight">Portefeuille Global</span>
            <span class="block text-[11px] font-bold text-white/95 leading-tight truncate">
              ${hasImmo && isSim ? (isNet ? 'Patrimoine Net' : 'Patrimoine Brut') : 'Patrimoine total'}
            </span>
          </div>
        </div>
        <div class="flex flex-col items-end gap-0.5 shrink-0">
          <span class="text-[9px] font-semibold text-white/75 leading-none">${escMinHtml((state && state.meta && state.meta.derniereSyncMarche) ? ('Màj ' + state.meta.derniereSyncMarche) : 'Non actualisé')}</span>
          <div class="flex items-center gap-1.5">
            ${modeBadgeHtml}
            <button type="button" onclick="syncMarketPrices()" title="Actualiser les cours financiers"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white transition active:scale-95">
              <i data-lucide="refresh-cw" class="w-3 h-3 sync-spin-target"></i>
              <span>Cours</span>
            </button>
          </div>
        </div>
      </div>
      <div class="flex items-center justify-between gap-2">
        <div id="min-home-patrimoine-val" class="text-3xl font-display font-extrabold tracking-tight text-white pf-secret">${formatEuro(patTotal)}</div>
        <div id="min-dash-sync-delta-slot" class="shrink-0">${buildSyncDeltaBadgeHtml('hero')}</div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white pf-secret">
          ${isPos ? '+' : ''}${formatEuro(pv)} (${formatPct(pvPct)})
        </span>
        ${subMetaRight}
      </div>
      ${dashFilterSwitchesHtml}
    </div>
    </div>

    ${buildMinimalReconnectDiskBannerHtml()}
    <div id="min-gdrive-banner-slot">${typeof window.buildMinimalGDriveBannerHtml === 'function' ? window.buildMinimalGDriveBannerHtml() : ''}</div>
    <div class="pf-foyer-hide-budget">${alertHtml}</div>

    <!-- Mois en cours : Grille 2x2 Attendu / Réalisé (masqué en Vue Foyer) -->
    <div class="pf-foyer-hide-budget space-y-2.5">
      <div class="flex items-center justify-between px-0.5">
        <div>
          <h2 class="text-sm font-display font-extrabold min-text-main">Mois en cours</h2>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="jumpMinimalToMonth(getCurrentMonthStr())" title="Revenir au mois actuel" class="text-[11px] font-medium min-text-muted hover:text-blue-400 transition">
              ${escMinHtml(formatMonthLabel(selectedMonth))}
            </button>
            ${selectedMonth !== getCurrentMonthStr() ? `<button type="button" onclick="jumpMinimalToMonth(getCurrentMonthStr())" class="px-1.5 py-0.5 rounded-md bg-blue-500/20 text-blue-400 text-[9.5px] font-extrabold active:scale-95 transition">Aujourd’hui</button>` : ''}
          </div>
        </div>
        <button id="minimal-briefing-btn" type="button" onclick="window.pfAudioBriefingToggle && window.pfAudioBriefingToggle()" title="Briefing audio 60s" aria-label="Briefing audio 60 secondes" aria-pressed="false" class="pf-briefing-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full min-soft-box text-[11px] font-extrabold text-sky-600 dark:text-sky-400 active:scale-95 transition">
          <i data-lucide="headphones" class="w-3.5 h-3.5"></i>
          <span>Briefing</span>
        </button>
        <button type="button" onclick="switchView('budget')" class="inline-flex items-center gap-1 text-xs font-bold text-blue-500 hover:opacity-80 transition">
          <span>Budget</span>
          <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
        </button>
      </div>
      ${buildMinimalKpiGridHtml(bStats)}
    </div>

    ${actionsHtml}
    <!-- Outils rapides v16.2.0 : Coach IA + Calendrier Revenus Passifs 12m -->
    <div class="grid grid-cols-2 gap-2">
      <button type="button" onclick="window.openGeminiCoachModal && window.openGeminiCoachModal()" class="pf-gi-mobile-pill inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl text-[11.5px] font-extrabold active:scale-[0.98] transition">
        <span>🧠</span>
        <span>Ton Coach IA</span>
      </button>
      <button type="button" onclick="window.openPassiveCalendarModal && window.openPassiveCalendarModal()" class="min-soft-box min-text-main inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl text-[11.5px] font-extrabold active:scale-[0.98] transition">
        <span>📅</span>
        <span>Revenus passifs 12m</span>
      </button>
    </div>
    ${(typeof window.pfIsWrappedSeasonActive === 'function' && window.pfIsWrappedSeasonActive()) ? `<button type="button" onclick="window.openPatriFlowWrapped && window.openPatriFlowWrapped()" class="w-full pf-wrapped-cta-btn inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl text-xs font-extrabold active:scale-[0.98] transition">
      <span>✨</span>
      <span>PatriFlow Wrapped ${typeof window.pfGetWrappedDefaultYear === 'function' ? window.pfGetWrappedDefaultYear() : new Date().getFullYear()} · Ma rétrospective Holo</span>
    </button>` : ''}

    <!-- Courbe d'évolution multi-enveloppes (Consultation & Gestion · v16.2.0) -->
    <div class="pf-card min-card p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-xs font-display font-extrabold min-text-main">Évolution du patrimoine</h3>
          <p class="text-[10.5px] min-text-muted">Trajectoire historique</p>
        </div>
        <div class="flex items-center gap-1.5">
          <div class="inline-flex items-center gap-1 p-0.5 rounded-xl min-soft-box text-[10.5px] font-extrabold">
            <button type="button" onclick="window.setMobileHomeEvoMode('total')" class="min-seg-btn !py-1 !px-2 ${typeof currentEvoMode !== 'undefined' && currentEvoMode === 'stacked' ? '' : 'active'}">Total</button>
            <button type="button" onclick="window.setMobileHomeEvoMode('stacked')" class="min-seg-btn !py-1 !px-2 ${typeof currentEvoMode !== 'undefined' && currentEvoMode === 'stacked' ? 'active' : ''}">Par enveloppe</button>
          </div>
          <button type="button" onclick="window.pfOpenCapsulesModal && window.pfOpenCapsulesModal(false)" title="Capsules temporelles" aria-label="Capsules temporelles" class="pf-evo-zoom-btn relative">
            <span class="text-xs leading-none">⏳</span>
            ${mobCapCount > 0 ? `<span class="absolute -top-1 -right-1 min-w-[14px] h-3.5 px-0.5 rounded-full bg-amber-500 text-white text-[8.5px] font-extrabold flex items-center justify-center">${mobCapCount}</span>` : ''}
          </button>
          <button type="button" onclick="window.openEvoZoomModal && window.openEvoZoomModal()" title="Agrandir le graphique en plein écran" aria-label="Agrandir le graphique" class="pf-evo-zoom-btn">
            <i data-lucide="zoom-in" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>
      <div class="flex items-center gap-1 text-[10px] font-extrabold">
        ${['1m','3m','6m','1y','all'].map(rk => {
          const lbl = rk === 'all' ? 'Tout' : rk.toUpperCase().replace('Y','A');
          const act = (typeof currentEvoRange !== 'undefined' ? currentEvoRange : 'all') === rk;
          return `<button type="button" onclick="window.setMobileHomeEvoRange('${rk}')" class="px-2 py-1 rounded-lg transition ${act ? 'bg-blue-600 text-white' : 'min-soft-box min-text-muted'}">${lbl}</button>`;
        }).join('')}
      </div>
      <div id="min-home-chart-evolution" class="w-full ${typeof currentEvoMode !== 'undefined' && currentEvoMode === 'stacked' ? 'h-64' : 'h-56'}"></div>
    </div>

    ${goalsStripHtml}
    ${isSim ? buildMobileDashExpertAccordionsHtml(pStats, bStats) : ''}

    <!-- Dernières opérations -->
    <div class="pf-card min-card p-4 space-y-2.5">
      <div class="flex items-center justify-between">
        <h3 class="text-xs font-display font-extrabold uppercase tracking-wider min-text-muted">Dernières opérations</h3>
        <button type="button" onclick="switchView('budget')" class="text-[11px] font-bold text-blue-500">Tout voir</button>
      </div>
      ${recentTxs.length > 0
        ? `<div class="divide-y min-divide">${recentTxs.map(buildMinimalTxRowHtml).join('')}</div>`
        : `<p class="py-5 text-center text-xs min-text-muted">Aucune opération enregistrée sur ${escMinHtml(formatMonthLabel(selectedMonth))}.</p>`
      }
    </div>
  `;
  if (typeof window.pfBindHomeWallet3D === 'function') window.pfBindHomeWallet3D();
  if (typeof renderEvolutionChart === 'function') {
    requestAnimationFrame(() => renderEvolutionChart('mobile_home_evo', 'min-home-chart-evolution'));
  }
  if (typeof window.pfAnimateOdometer === 'function') window.pfAnimateOdometer('min-home-patrimoine-val', patTotal);
  if (isSim && (mobileDashExpertOpen.treemap || mobileDashExpertOpen.evo)) {
    requestAnimationFrame(() => renderMobileDashOpenExpertCharts());
  }
}

// ============================================================================
// RENDU VUE 2 : BUDGET MOBILE-FIRST (Mois + Bilan 12 mois + Dupliquer + Accordéon)
// ============================================================================
function isMinimalStartBalanceWindowOpen() {
  if (typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive()) return false;
  if (isSimplifiedMobileMode()) return true;
  const now = new Date();
  const realMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const maxDay = typeof window.pfGetEnum === 'function' ? Number(window.pfGetEnum('Budget', 'FenetreSoldeDebutMoisJours', 11)) : 11;
  return (selectedMonth === realMonthStr) && (now.getDate() <= maxDay);
}

function onMinimalStartBalanceInput(valStr) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  if (!state.budget.soldesDebutMois) state.budget.soldesDebutMois = {};
  const val = parseFloat(valStr);
  state.budget.soldesDebutMois[selectedMonth] = isNaN(val) ? 0 : val;
  saveState();
  const stdInput = document.getElementById('budget-start-balance');
  if (stdInput) stdInput.value = isNaN(val) ? '' : val;
  renderMinimalBudgetDynamicBlocks();
}

function renderMinimalBudgetDynamicBlocks() {
  const b = getBudgetStats(selectedMonth);
  const alertBox = document.getElementById('min-budget-alert-slot');
  if (alertBox) alertBox.innerHTML = buildMinimalNegativeAlertHtml(b);
  const kpiBox = document.getElementById('min-budget-kpi-slot');
  if (kpiBox) kpiBox.innerHTML = buildMinimalKpiGridHtml(b);
  lucide.createIcons();
}

function toggleMinimalCategory(encodedCat) {
  const cat = decodeURIComponent(encodedCat);
  if (minimalOpenCats.has(cat)) minimalOpenCats.delete(cat);
  else minimalOpenCats.add(cat);
  renderMinimalBudget();
  lucide.createIcons();
}

function setMinimalJournalFilter(filter) {
  minimalJournalFilter = filter;
  renderMinimalBudget();
  lucide.createIcons();
}

function onMinimalJournalSearch(val) {
  minimalJournalSearch = val || '';
  renderMinimalBudgetJournalOnly();
}

function renderMinimalBudgetJournalOnly() {
  const slot = document.getElementById('min-journal-list-slot');
  const countSlot = document.getElementById('min-journal-count-slot');
  if (!slot) return;
  const b = getBudgetStats(selectedMonth);
  const q = minimalJournalSearch.trim().toLowerCase();
  const filteredTxs = (b.txs || [])
    .filter(t => {
      if (minimalJournalFilter === 'revenu' && t.type !== 'revenu') return false;
      if (minimalJournalFilter === 'epargne' && !isSavingsTx(t)) return false;
      if (minimalJournalFilter === 'depense' && !(t.type === 'depense' && !isSavingsTx(t))) return false;
      if (q) {
        const hay = `${t.categorie || ''} ${t.note || ''} ${t.noteAdditionnelle || ''} ${t.montant || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, z) => String(z.date).localeCompare(String(a.date)) || Number(z.id) - Number(a.id));

  if (countSlot) countSlot.textContent = `${filteredTxs.length} op.`;
  slot.innerHTML = filteredTxs.length > 0
    ? `<div class="divide-y min-divide">${filteredTxs.map(buildMinimalTxRowHtml).join('')}</div>`
    : `<p class="py-5 text-center text-xs min-text-muted">Aucune opération pour ce filtre.</p>`;
  pfBindMobileJournalSwipes();
  lucide.createIcons();
}

function jumpMinimalToMonth(mStr) {
  selectedMonth = mStr;
  const mp = document.getElementById('global-month-picker');
  if (mp) mp.value = mStr;
  if (typeof setBudgetViewMode === 'function') setBudgetViewMode('month');
  else renderCurrentView();
}

function buildMinimalAnnualBudgetHtml() {
  const year = (selectedMonth || getCurrentMonthStr()).slice(0, 4);
  const monthNames = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

  let totRev = 0, totDep = 0, totEp = 0;
  const rows = [];
  for (let m = 1; m <= 12; m++) {
    const mStr = `${year}-${String(m).padStart(2, '0')}`;
    const st = getBudgetStats(mStr);
    totRev += st.revenus;
    totDep += st.depenses;
    totEp += st.epargne;
    const flux = st.revenus - st.depenses - st.epargne;
    const isCur = mStr === selectedMonth;
    rows.push(`
      <button type="button" onclick="jumpMinimalToMonth('${mStr}')" class="w-full py-2.5 px-2 flex items-center justify-between gap-2 text-left rounded-xl transition ${isCur ? 'bg-blue-500/10' : 'hover:opacity-85'}">
        <div class="min-w-0">
          <div class="text-xs font-bold min-text-main">${monthNames[m - 1]} ${year}</div>
          <div class="text-[10px] min-text-muted pf-secret">
            <span class="text-emerald-500">+${formatEuroRound(st.revenus)}</span> ·
            <span class="text-rose-500">-${formatEuroRound(st.depenses)}</span> ·
            <span class="text-violet-500">Ép. ${formatEuroRound(st.epargne)}</span>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <span class="text-xs font-extrabold pf-secret ${flux >= 0 ? 'text-sky-500' : 'text-rose-500'}">${flux >= 0 ? '+' : ''}${formatEuroRound(flux)}</span>
          <i data-lucide="chevron-right" class="w-3.5 h-3.5 min-text-muted"></i>
        </div>
      </button>
    `);
  }
  const totFlux = totRev - totDep - totEp;
  const savRate = totRev > 0 ? (totEp / totRev) * 100 : 0;

  return `
    <div class="grid grid-cols-2 gap-2.5">
      <div class="min-kpi-card">
        <div class="min-kpi-head"><span class="min-kpi-dot bg-emerald-500"></span><span class="min-kpi-label">Revenus ${year}</span></div>
        <div class="min-kpi-value text-emerald-500 pf-secret">${formatEuroRound(totRev)}</div>
      </div>
      <div class="min-kpi-card">
        <div class="min-kpi-head"><span class="min-kpi-dot bg-rose-500"></span><span class="min-kpi-label">Dépenses ${year}</span></div>
        <div class="min-kpi-value text-rose-500 pf-secret">${formatEuroRound(totDep)}</div>
      </div>
      <div class="min-kpi-card">
        <div class="min-kpi-head"><span class="min-kpi-dot bg-violet-500"></span><span class="min-kpi-label">Épargne ${year}</span></div>
        <div class="min-kpi-value text-violet-500 pf-secret">${formatEuroRound(totEp)}</div>
        <div class="min-kpi-sub">Taux ${savRate.toFixed(1).replace('.', ',')} %</div>
      </div>
      <div class="min-kpi-card">
        <div class="min-kpi-head"><span class="min-kpi-dot ${totFlux >= 0 ? 'bg-sky-500' : 'bg-rose-500'}"></span><span class="min-kpi-label">Flux net ${year}</span></div>
        <div class="min-kpi-value ${totFlux >= 0 ? 'text-sky-500' : 'text-rose-500'} pf-secret">${totFlux >= 0 ? '+' : ''}${formatEuroRound(totFlux)}</div>
      </div>
    </div>

    <div class="pf-card min-card p-3.5 space-y-1.5">
      <div class="flex items-center justify-between px-1 pb-1">
        <h3 class="text-xs font-display font-extrabold uppercase tracking-wider min-text-muted">Bilan mois par mois</h3>
        <span class="text-[10px] min-text-muted">Touchez un mois</span>
      </div>
      <div class="divide-y min-divide">${rows.join('')}</div>
    </div>
  `;
}


const BUDGET_ENV_PALETTE = [
  { bg1: '#1E3A8A', bg2: '#3B82F6', accent: '#93C5FD' },
  { bg1: '#065F46', bg2: '#10B981', accent: '#6EE7B7' },
  { bg1: '#5B21B6', bg2: '#8B5CF6', accent: '#C4B5FD' },
  { bg1: '#9A3412', bg2: '#F97316', accent: '#FDBA74' },
  { bg1: '#9D174D', bg2: '#EC4899', accent: '#F9A8D4' },
  { bg1: '#155E75', bg2: '#06B6D4', accent: '#67E8F9' },
  { bg1: '#3730A3', bg2: '#6366F1', accent: '#A5B4FC' },
  { bg1: '#854D0E', bg2: '#EAB308', accent: '#FDE047' }
];

function setMobileBudgetPosteStyle(style) {
  const valid = (style === 'stack3d' || style === 'chart') ? style : 'list';
  mobileBudgetPosteStyle = valid;
  if (state && state.meta) {
    state.meta.budgetPosteStyle = valid;
    saveState();
  }
  if (typeof playFX === 'function') playFX('tab');
  renderMinimalBudget();
  lucide.createIcons();
}

function getMobileBudgetActiveCatsOrdered() {
  const b = getBudgetStats(selectedMonth);
  const allDepCats = (state.budget.categoriesDepenses || []).filter(c => c !== 'Épargne');
  Object.keys(b.parCatDepense || {}).forEach(c => {
    if (c !== 'Épargne' && !allDepCats.includes(c)) allDepCats.push(c);
  });
  return allDepCats.filter(cat => {
    const spent = Number((b.parCatDepense && b.parCatDepense[cat]) || 0);
    const expected = Number((b.expected && b.expected.depenses && b.expected.depenses[cat]) || 0);
    return isSimplifiedMobileMode() || spent > 0 || expected > 0;
  });
}


function findTappedBehindStackCard(stage, selector, activeCheckFn, clientX, clientY) {
  if (!stage) return null;
  const visibleCards = Array.from(stage.querySelectorAll(selector))
    .filter(c => c.style.opacity !== '0' && c.style.pointerEvents !== 'none')
    .sort((a, b) => (parseInt(b.style.zIndex, 10) || 0) - (parseInt(a.style.zIndex, 10) || 0));

  for (const card of visibleCards) {
    const r = card.getBoundingClientRect();
    if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
      // Highest z-index card under the finger/cursor:
      // If it's the active front card, return null so normal buttons work.
      if (activeCheckFn(card)) return null;
      return card;
    }
  }
  return null;
}

function applyMobileBudgetStack3DTransforms() {
  const stage = document.getElementById('min-budget-stack-stage');
  if (!stage) return;
  const cats = getMobileBudgetActiveCatsOrdered();
  if (!cats.length) return;
  let activeIdx = cats.indexOf(mobileActiveBudgetCat);
  if (activeIdx < 0) {
    activeIdx = 0;
    mobileActiveBudgetCat = cats[0];
  }
  // Même éventail (hauteur / largeur / inclinaison) que la Pile 3D Actifs
  const peekPx = 36;
  const maxBehind = 4;
  const visibleBehind = Math.min(maxBehind, Math.max(0, cats.length - 1 - activeIdx));
  const frontTopY = visibleBehind * peekPx;
  stage.style.height = `${170 + frontTopY}px`;

  const cards = Array.from(stage.querySelectorAll('.min-benv-card[data-bcat]'));
  cards.forEach((card, idx) => {
    const rel = idx - activeIdx;
    card.classList.toggle('pf-benv-front-holo', rel === 0);
    if (rel < 0) {
      card.style.zIndex = String(50 + idx);
      card.style.opacity = '0';
      card.style.pointerEvents = 'none';
      card.style.transform = `translate3d(-16px, ${frontTopY + 54}px, 24px) scale(1.03) rotateX(-6deg) rotateZ(-1.5deg)`;
    } else if (rel === 0) {
      card.style.zIndex = '40';
      card.style.opacity = '1';
      card.style.pointerEvents = 'auto';
      card.style.transform = `translate3d(-6px, ${frontTopY}px, 40px) scale(0.98) rotateX(0deg) rotateZ(0deg)`;
    } else if (rel <= maxBehind) {
      const yOff = (visibleBehind - rel) * peekPx;
      const xOff = -6 + rel * 11;
      const rotZ = (rel * 1.35).toFixed(2);
      const scaleVal = Math.max(0.84, 0.98 - rel * 0.036);
      const zOff = Math.max(2, (maxBehind - rel) * 8);
      card.style.zIndex = String(39 - rel);
      card.style.opacity = String(Math.max(0.74, 1 - rel * 0.055));
      card.style.pointerEvents = 'auto';
      card.style.transform = `translate3d(${xOff}px, ${yOff}px, ${zOff}px) scale(${scaleVal.toFixed(3)}) rotateX(1.5deg) rotateZ(${rotZ}deg)`;
    } else {
      card.style.zIndex = '5';
      card.style.opacity = '0';
      card.style.pointerEvents = 'none';
      card.style.transform = 'translate3d(0, 0px, -110px) scale(0.86)';
    }
  });

  const counterEl = document.getElementById('min-bstack-counter');
  if (counterEl) {
    counterEl.textContent = `${activeIdx + 1}/${cats.length}`;
  }
}

function selectMobileBudgetStackCat(encodedCat) {
  const cat = decodeURIComponent(encodedCat);
  if (!cat || mobileActiveBudgetCat === cat) return;
  mobileActiveBudgetCat = cat;
  if (typeof window.pfHaptic === 'function') window.pfHaptic(10);
  if (typeof playFX === 'function') playFX('tab');
  renderMinimalBudget();
  lucide.createIcons();
}

function stepMobileBudgetStackCat(delta) {
  const cats = getMobileBudgetActiveCatsOrdered();
  if (!cats.length) return;
  const curIdx = Math.max(0, cats.indexOf(mobileActiveBudgetCat));
  const nextIdx = (curIdx + delta + cats.length) % cats.length;
  mobileActiveBudgetCat = cats[nextIdx];
  if (typeof window.pfHaptic === 'function') window.pfHaptic(10);
  if (typeof playFX === 'function') playFX('tab');
  renderMinimalBudget();
  lucide.createIcons();
}

function bindMobileBudgetStack3DTouch() {
  const stage = document.getElementById('min-budget-stack-stage');
  if (!stage) return;
  stage.addEventListener('touchstart', e => {
    if (e.touches && e.touches.length === 1) {
      mobileBudgetStackTouchStartY = e.touches[0].clientY;
    } else {
      mobileBudgetStackTouchStartY = null;
    }
  }, { passive: true });
  stage.addEventListener('touchmove', e => {
    if (mobileBudgetStackTouchStartY === null || !e.touches || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - mobileBudgetStackTouchStartY;
    if (Math.abs(dy) > 10 && e.cancelable) e.preventDefault();
  }, { passive: false });
  stage.addEventListener('touchend', e => {
    if (mobileBudgetStackTouchStartY === null) return;
    if (window._pfInspectingCard || (window._pfInspectJustEndedUntil && Date.now() < window._pfInspectJustEndedUntil)) {
      mobileBudgetStackTouchStartY = null;
      return;
    }
    const endY = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientY : mobileBudgetStackTouchStartY;
    const dy = endY - mobileBudgetStackTouchStartY;
    mobileBudgetStackTouchStartY = null;
    if (dy > 32) {
      stepMobileBudgetStackCat(1);
    } else if (dy < -32) {
      stepMobileBudgetStackCat(-1);
    } else if (Math.abs(dy) < 12 && e.changedTouches && e.changedTouches[0]) {
      const t = e.changedTouches[0];
      const hitCard = findTappedBehindStackCard(
        stage,
        '.min-benv-card[data-bcat-enc]',
        c => c.dataset.bcat === mobileActiveBudgetCat,
        t.clientX,
        t.clientY
      );
      if (hitCard && hitCard.dataset.bcatEnc) {
        window._pfStackTapHandledUntil = Date.now() + 450;
        selectMobileBudgetStackCat(hitCard.dataset.bcatEnc);
      }
    }
  }, { passive: true });
}


let mobileBudgetGraphKind = 'bar'; // 'bar' | 'donut'
let mobileBudgetDonutSubMode = 'actual'; // 'actual' | 'expected'

function setMobileBudgetGraphKind(kind) {
  const valid = kind === 'donut' ? 'donut' : 'bar';
  if (mobileBudgetGraphKind === valid) return;
  mobileBudgetGraphKind = valid;
  if (typeof window.pfHaptic === 'function') window.pfHaptic(10);
  if (typeof playFX === 'function') playFX('tab');
  renderMinimalBudget();
  lucide.createIcons();
}

function setMobileBudgetDonutSubMode(mode) {
  mobileBudgetDonutSubMode = mode === 'expected' ? 'expected' : 'actual';
  if (typeof playFX === 'function') playFX('tab');
  renderMinimalBudget();
  lucide.createIcons();
}

function renderMobileBudgetDonut3D(b) {
  const el = document.getElementById('min-chart-budget-donut3d');
  if (!el) return;
  const dark = document.documentElement.classList.contains('dark') || document.documentElement.classList.contains('fairground');
  const isExp = mobileBudgetDonutSubMode === 'expected';
  const expDepMap = (b && b.expected && b.expected.depenses) ? b.expected.depenses : {};
  const actualDepMap = (b && b.parCatDepense) ? b.parCatDepense : {};
  const cats = (state && state.budget && Array.isArray(state.budget.categoriesDepenses)) ? state.budget.categoriesDepenses : [];
  const fallbackPalette = typeof getBudgetDepPalette === 'function'
    ? getBudgetDepPalette()
    : ['#10B981', '#F43F5E', '#F59E0B', '#0EA5E9', '#EC4899', '#14B8A6', '#6366F1', '#84CC16'];

  const rawMap = isExp ? expDepMap : actualDepMap;
  const allCatKeys = [...new Set([...cats, ...Object.keys(rawMap)])].filter(c => c && c !== 'Épargne');

  const entries = [];
  allCatKeys.forEach((cat) => {
    const val = Number(rawMap[cat]) || 0;
    if (val > 0) {
      const catIdx = Math.max(0, cats.indexOf(cat));
      const st = typeof getCategoryStyle === 'function' ? getCategoryStyle(cat, catIdx) : null;
      const col = (st && st.color) ? st.color : fallbackPalette[catIdx % fallbackPalette.length];
      entries.push({ name: cat, y: Number(val.toFixed(2)), color: col });
    }
  });
  entries.sort((a, c) => c.y - a.y);
  const savVal = isExp ? Number(b.epargneAttendue || 0) : Number(b.epargne || 0);
  if (savVal > 0) {
    entries.unshift({ name: 'Épargne', y: Number(savVal.toFixed(2)), color: '#8B5CF6' });
  }

  const emptyLbl = isExp ? 'Aucun attendu défini' : 'Aucune dépense';
  const textCol = dark ? '#CBD5E1' : '#334155';
  const data3d = entries.length ? entries : [{ name: emptyLbl, y: 1, color: dark ? '#1E293B' : '#E2E8F0' }];

  try {
    if (typeof Highcharts !== 'undefined') {
      Highcharts.chart('min-chart-budget-donut3d', {
        chart: {
          type: 'pie',
          backgroundColor: 'transparent',
          options3d: { enabled: true, alpha: 46, beta: 0 }
        },
        credits: { enabled: false },
        title: { text: null },
        tooltip: {
          backgroundColor: '#0F172A',
          borderWidth: 0,
          style: { color: '#F8FAFC', fontSize: '12px' },
          pointFormatter: function () {
            if (this.name === emptyLbl) return emptyLbl;
            return `<b>${formatEuro(this.y)}</b> (${this.percentage.toFixed(1)} %)`;
          }
        },
        plotOptions: {
          pie: {
            innerSize: '46%',
            depth: 34,
            cursor: 'pointer',
            dataLabels: {
              enabled: entries.length > 0,
              format: '<b>{point.name}</b><br>{point.percentage:.0f} %',
              distance: 14,
              style: { color: textCol, textOutline: 'none', fontSize: '10px', fontWeight: '600' }
            }
          }
        },
        series: [{ name: isExp ? 'Attendues' : 'En cours', data: data3d }]
      });
      return;
    }
  } catch (_) {}

  if (typeof getOrInitEChart === 'function') {
    const chart = getOrInitEChart('minBudgetDonutFallback', 'min-chart-budget-donut3d');
    if (chart) {
      chart.setOption({
        backgroundColor: 'transparent',
        tooltip: { trigger: 'item', formatter: p => `${p.name} : ${formatEuro(p.value)} (${p.percent}%)` },
        series: [{
          type: 'pie',
          radius: ['44%', '72%'],
          label: { color: textCol, fontSize: 10 },
          data: data3d.map(d => ({ name: d.name, value: d.y, itemStyle: { color: d.color } }))
        }]
      }, true);
    }
  }
}

function bindMobileBudgetGraphSwipe() {
  const wrap = document.getElementById('min-budget-graph-swipe-box');
  if (!wrap || wrap.dataset.pfSwipeBound === '1') return;
  wrap.dataset.pfSwipeBound = '1';
  let sx = 0, sy = 0, active = false;
  wrap.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 1) {
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      active = true;
    }
  }, { passive: true });
  wrap.addEventListener('touchend', (e) => {
    if (!active) return;
    active = false;
    const t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - sx;
    const dy = Math.abs(t.clientY - sy);
    if (Math.abs(dx) > 48 && Math.abs(dx) > dy * 1.3) {
      setMobileBudgetGraphKind(dx < 0 ? 'donut' : 'bar');
    }
  }, { passive: true });
}

function renderMinimalBudget() {
  const shell = document.getElementById('minimal-budget-shell');
  if (!shell) return;
  if (typeof window.pfMultiBudgetEnsure === 'function') window.pfMultiBudgetEnsure();
  const multiBudgetBarHtml = (typeof window.pfBuildMultiBudgetSelectorHtml === 'function')
    ? window.pfBuildMultiBudgetSelectorHtml(true)
    : '';

  const isSim = isSimplifiedMobileMode();
  const isYearMode = isSim && (typeof budgetViewMode !== 'undefined' && budgetViewMode === 'year');

  const simToolsHtml = isSim
    ? `
      <div class="grid grid-cols-2 gap-1 p-1 rounded-2xl min-soft-box text-xs font-extrabold">
        <button type="button" onclick="setBudgetViewMode('month')" class="min-seg-btn ${!isYearMode ? 'active' : ''}">Mois en cours</button>
        <button type="button" onclick="setBudgetViewMode('year')" class="min-seg-btn ${isYearMode ? 'active' : ''}">Bilan 12 mois</button>
      </div>
    `
    : '';

  if (isYearMode) {
    shell.innerHTML = `
      ${multiBudgetBarHtml}
      <div class="flex items-center justify-between gap-2">
        <div class="min-month-pill">
          <button type="button" onclick="shiftSelectedMonth(-12)" aria-label="Année précédente" class="min-month-nav-btn">
            <i data-lucide="chevron-left" class="w-4 h-4"></i>
          </button>
          <span class="text-xs font-display font-extrabold px-2 min-text-main whitespace-nowrap">Année ${escMinHtml((selectedMonth || '').slice(0, 4))}</span>
          <button type="button" onclick="shiftSelectedMonth(12)" aria-label="Année suivante" class="min-month-nav-btn">
            <i data-lucide="chevron-right" class="w-4 h-4"></i>
          </button>
        </div>
        <div class="flex items-center gap-1.5 pf-foyer-budget-tools">
          <button type="button" onclick="openCatModal()" title="Catégories, Attendus & Sous-charges" class="min-icon-btn">
            <i data-lucide="sliders-horizontal" class="w-4 h-4"></i>
          </button>
          <button type="button" data-pf-op-radial="1" onclick="openMinimalTxSheet('depense')" class="min-inline-add-btn">
            <i data-lucide="plus" class="w-4 h-4"></i>
            <span>Opération</span>
          </button>
        </div>
      </div>
      ${simToolsHtml}
      ${buildMinimalAnnualBudgetHtml()}
    `;
    return;
  }

  const b = getBudgetStats(selectedMonth);
  const canEditStartBal = isMinimalStartBalanceWindowOpen();
  const startVal = b.soldeDebut ? b.soldeDebut : '';

  const savTargetPct = Math.max(0, b.tauxEpargneAttendu || 0);
  const savProgressRatio = b.epargneAttendue > 0
    ? (b.epargne / b.epargneAttendue) * 100
    : (savTargetPct > 0 ? ((b.tauxEpargneEnCours || 0) / savTargetPct) * 100 : (b.epargne > 0 ? 100 : 0));
  const savRealPct = Math.max(0, Math.min(100, savProgressRatio));
  const savReached = (b.epargneAttendue > 0 && b.epargne >= b.epargneAttendue) || (savTargetPct > 0 && (b.tauxEpargneEnCours || 0) >= savTargetPct);
  const savSurplus = b.epargneAttendue > 0 ? (b.epargne - b.epargneAttendue) : 0;

  const allDepCats = (state.budget.categoriesDepenses || []).filter(c => c !== 'Épargne');
  Object.keys(b.parCatDepense || {}).forEach(c => {
    if (c !== 'Épargne' && !allDepCats.includes(c)) allDepCats.push(c);
  });

  const activePostes = allDepCats
    .map(cat => {
      const spent = Number((b.parCatDepense && b.parCatDepense[cat]) || 0);
      const expected = Number((b.expected && b.expected.depenses && b.expected.depenses[cat]) || 0);
      const txs = (b.txs || [])
        .filter(t => !t.isNeutral && !t.isHidden && t.type === 'depense' && !isSavingsTx(t) && t.categorie === cat)
        .sort((a, z) => String(z.date).localeCompare(String(a.date)) || Number(z.id) - Number(a.id));
      return { cat, spent, expected, txs };
    })
    .filter(p => isSim || p.spent > 0 || p.expected > 0);

  // Carte premium « Épargne » dans Poste par poste (Consultation & Gestion · v16.2.0)
  const savTxs = (b.txs || [])
    .filter(t => !t.isNeutral && !t.isHidden && isSavingsTx(t))
    .sort((a, z) => String(z.date).localeCompare(String(a.date)) || Number(z.id) - Number(a.id));
  const savSpent = Number(b.epargne || 0);
  const savExp = Number(b.epargneAttendue || 0);
  const savIsOpen = minimalOpenCats.has('Épargne');
  const savEnc = encodeURIComponent('Épargne');
  const savPctBar = savExp > 0 ? Math.min(100, (savSpent / savExp) * 100) : (savSpent > 0 ? 100 : 0);
  const savDone = savExp > 0 && savSpent >= savExp;
  const savBarCls = savDone ? 'bg-gradient-to-r from-emerald-400 to-teal-500' : 'bg-gradient-to-r from-violet-500 to-fuchsia-500';
  const savExpEditBtn = isSim
    ? `<button type="button" onclick="startMobilePosteExpectedEdit(event, this, '${savEnc}', ${savExp})" title="Cliquer pour modifier l'objectif d'épargne"
         class="min-inline-exp-btn pf-secret">/ ${formatEuroRound(savExp)}</button>`
    : (savExp > 0 ? `<span class="text-[11px] font-semibold min-text-muted pf-secret">/ ${formatEuroRound(savExp)}</span>` : '');

  const savingsPosteHtml = (isSim || savSpent > 0 || savExp > 0)
    ? `
      <div id="pf-savings-vault-stage" class="pf-vault-stage">
        ${!savIsOpen
          ? `<div onclick="window.pfToggleSavingsVault('${savEnc}', true)" role="button" tabindex="0" class="pf-vault-door space-y-2.5">
               <div class="pf-vault-bolts" aria-hidden="true"><span></span><span></span><span></span></div>
               <div class="flex items-center justify-between gap-2 pr-2">
                 <div class="flex items-center gap-2 min-w-0">
                   <span class="text-sm font-display font-extrabold text-white truncate">Coffre Épargne</span>
                   <span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-violet-500/35 text-violet-100 shrink-0">${savTxs.length}</span>
                   ${savDone ? `<span class="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 shrink-0">✓ Atteint</span>` : ''}
                 </div>
                 <div class="flex items-center gap-1 shrink-0" onclick="event.stopPropagation()">
                   <span class="text-xs font-extrabold pf-secret ${savDone ? 'text-emerald-300' : 'text-violet-200'}">${formatEuroRound(savSpent)}</span>
                   ${savExpEditBtn}
                 </div>
               </div>
               <div class="pf-vault-track pr-2">
                 <div class="pf-vault-fill ${savDone ? 'is-done' : ''}" style="width:${savPctBar.toFixed(0)}%"></div>
               </div>
               <div class="flex items-center justify-between gap-3 pt-0.5 pr-2">
                 <div class="flex items-center gap-2.5 min-w-0">
                   <div class="pf-vault-dial" aria-hidden="true">
                     <span class="pf-vault-dial-notch"></span>
                   </div>
                   <span class="text-[10.5px] font-semibold text-slate-300/80 truncate">Coffre verrouillé</span>
                 </div>
                 <span class="pf-vault-pill-btn shrink-0">
                   <span>🔓</span>
                   <span>Déverrouiller</span>
                 </span>
               </div>
             </div>`
          : `<div class="pf-vault-interior space-y-2.5">
               <div class="flex items-center justify-between gap-2">
                 <div class="flex items-center gap-2 min-w-0">
                   <span class="text-sm font-display font-extrabold text-white truncate">Épargne</span>
                   <span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-violet-500/35 text-violet-100 shrink-0">${savTxs.length}</span>
                   ${savDone ? `<span class="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 shrink-0">✓ Atteint</span>` : ''}
                 </div>
                 <div class="flex items-center gap-2 shrink-0">
                   <div class="flex items-center gap-1">
                     <span class="text-xs font-extrabold pf-secret ${savDone ? 'text-emerald-300' : 'text-violet-200'}">${formatEuroRound(savSpent)}</span>
                     ${savExpEditBtn}
                   </div>
                   <button type="button" onclick="window.pfToggleSavingsVault('${savEnc}', false)" class="pf-vault-pill-btn">
                     <span>Refermer</span>
                     <span>🔒</span>
                   </button>
                 </div>
               </div>
               <div class="pf-vault-track">
                 <div class="pf-vault-fill ${savDone ? 'is-done' : ''}" style="width:${savPctBar.toFixed(0)}%"></div>
               </div>
               <div class="pt-1 space-y-2">
                 ${savTxs.length > 0
                   ? `<div class="divide-y min-divide">${savTxs.map(t => buildMinimalTxRowHtml(t, { insideCategory: true })).join('')}</div>`
                   : `<p class="py-2 text-center text-[11px] text-slate-300/80">Aucun virement d'épargne ce mois-ci.</p>`
                 }
                 ${isSim
                   ? `<div class="flex items-center gap-2 pt-1">
                        <button type="button" onclick="openMinimalTxSheet('epargne')" class="min-poste-add-btn flex-1">
                          <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                          <span>Ajouter une épargne</span>
                        </button>
                        <button type="button" onclick="openSubchargesModal('epargne', '${savEnc}')" title="Calculer / détailler l'objectif d'épargne" class="min-poste-add-btn !w-auto px-3">
                          <span>🧮</span>
                        </button>
                      </div>`
                   : ''
                 }
               </div>
             </div>`
        }
      </div>
    `
    : '';

  const postesHtml = activePostes.length > 0
    ? activePostes.map(p => {
        const isOpen = minimalOpenCats.has(p.cat);
        const encCat = encodeURIComponent(p.cat);
        const pct = p.expected > 0 ? Math.min(100, (p.spent / p.expected) * 100) : (p.spent > 0 ? 100 : 0);
        const isOver = p.expected > 0 && p.spent > p.expected;
        const barColor = isOver ? 'bg-rose-500' : (pct >= 85 ? 'bg-amber-400' : 'bg-emerald-500');
        const hasSub = isSim && typeof hasSubchargesFor === 'function' && hasSubchargesFor(selectedMonth, 'depense', p.cat);

        const dragHandle = isSim
          ? `<span class="min-drag-handle" title="Glisser verticalement pour réordonner"
               ontouchstart="initMobileVerticalDrag(event, 'budget_cat', '${encCat}')"
               onmousedown="initMobileVerticalDrag(event, 'budget_cat', '${encCat}')">⠿</span>`
          : '';

        const catTitleHtml = isSim
          ? `<span role="button" tabindex="0" onclick="startMobilePosteRename(event, this, '${encCat}')" title="Cliquer pour renommer"
               class="text-xs font-extrabold truncate min-text-main hover:text-blue-500 border-b border-dashed border-transparent hover:border-blue-400 cursor-text">${escMinHtml(p.cat)}</span>`
          : `<span class="text-xs font-bold truncate min-text-main">${escMinHtml(p.cat)}</span>`;

        const expectedEditBtn = isSim
          ? `<button type="button" onclick="startMobilePosteExpectedEdit(event, this, '${encCat}', ${p.expected})" title="Cliquer pour modifier l'attendu"
               class="min-inline-exp-btn pf-secret">/ ${formatEuroRound(p.expected)}</button>`
          : (p.expected > 0 ? `<span class="min-text-muted pf-secret">/ ${formatEuroRound(p.expected)}</span>` : '');

        const detailHtml = isOpen
          ? `<div class="min-poste-detail">
               ${p.txs.length > 0
                 ? `<div class="divide-y min-divide">${p.txs.map(t => buildMinimalTxRowHtml(t, { insideCategory: true })).join('')}</div>`
                 : `<p class="py-2.5 text-center text-[11px] min-text-muted">Aucune dépense enregistrée sur ce poste.</p>`
               }
               <div class="flex items-center gap-2 mt-1.5">
                 <button type="button" onclick="openMinimalTxSheet('depense', '${encCat}')" class="min-poste-add-btn !mt-0 flex-1">
                   <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                   <span>Ajouter dans ${escMinHtml(p.cat)}</span>
                 </button>
                 ${isSim
                   ? `<button type="button" onclick="openSubchargesModal('depense', '${encCat}')" title="Calculatrice sous-charges + marge"
                        class="min-poste-add-btn !mt-0 !w-auto px-2.5 ${hasSub ? 'ring-1 ring-indigo-400' : ''}">
                        <i data-lucide="calculator" class="w-3.5 h-3.5"></i>
                      </button>`
                   : ''
                 }
               </div>
             </div>`
          : '';

        const catStyle = typeof getCategoryStyle === 'function' ? getCategoryStyle(p.cat, activePostes.indexOf(p)) : { color: '#3B82F6', icon: '' };
        const styleBtnHtml = isSim
          ? `<button type="button" onclick="openCategoryStyleModal(event, '${encCat}')" title="Couleur & icône" class="w-5 h-5 rounded-md flex items-center justify-center text-[11px] hover:bg-black/5 dark:hover:bg-white/10 shrink-0">${catStyle.icon || '🎨'}</button>`
          : '';
        const watermarkHtml = catStyle.icon ? `<span class="min-cat-watermark" aria-hidden="true">${catStyle.icon}</span>` : '';

        return `
          <div data-drag-row="budget_cat" data-drag-key="${encCat}" class="min-poste-card relative ${isOpen ? 'open' : ''}" style="border-left: 3.5px solid ${catStyle.color};">
            ${watermarkHtml}
            <div onclick="toggleMinimalCategory('${encCat}')" class="min-poste-header relative z-10" role="button" aria-expanded="${isOpen ? 'true' : 'false'}">
              <div class="flex items-center justify-between gap-2 w-full">
                <div class="flex items-center gap-1.5 min-w-0 flex-1">
                  ${dragHandle}
                  ${styleBtnHtml}
                  ${catTitleHtml}
                  ${p.txs.length > 0 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full min-badge-soft shrink-0">${p.txs.length}</span>` : ''}
                  ${hasSub ? `<i data-lucide="calculator" class="w-3 h-3 text-indigo-400 shrink-0" title="Sous-charges détaillées"></i>` : ''}
                </div>
                <div class="flex items-center gap-1 shrink-0 text-xs">
                  <span class="font-extrabold pf-secret ${isOver ? 'text-rose-500' : 'min-text-main'}">${formatEuroRound(p.spent)}</span>
                  ${expectedEditBtn}
                  <i data-lucide="chevron-down" class="w-3.5 h-3.5 min-text-muted ml-0.5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}"></i>
                </div>
              </div>
              <div class="min-poste-track-thin">
                <div class="min-poste-fill ${barColor}" style="width:${pct.toFixed(0)}%"></div>
              </div>
            </div>
            ${detailHtml}
          </div>
        `;
      }).join('')
    : `<p class="py-4 text-center text-xs min-text-muted">Aucun poste budgété ou dépensé sur ce mois.</p>`;

  const q = isSim ? minimalJournalSearch.trim().toLowerCase() : '';
  const filteredTxs = (b.txs || [])
    .filter(t => {
      if (minimalJournalFilter === 'revenu' && t.type !== 'revenu') return false;
      if (minimalJournalFilter === 'epargne' && !isSavingsTx(t)) return false;
      if (minimalJournalFilter === 'depense' && !(t.type === 'depense' && !isSavingsTx(t))) return false;
      if (q) {
        const hay = `${t.categorie || ''} ${t.note || ''} ${t.noteAdditionnelle || ''} ${t.montant || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, z) => String(z.date).localeCompare(String(a.date)) || Number(z.id) - Number(a.id));

  const filterPills = [
    { id: 'all', label: 'Tout' },
    { id: 'depense', label: 'Dépenses' },
    { id: 'revenu', label: 'Revenus' },
    { id: 'epargne', label: 'Épargne' }
  ];

  const startBalHtml = canEditStartBal
    ? `
      <div class="pf-card min-card px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <i data-lucide="landmark" class="w-4 h-4 text-blue-500 shrink-0"></i>
          <div class="min-w-0">
            <div class="text-[11px] font-bold min-text-main leading-tight">Solde début de mois</div>
            <div class="text-[10px] min-text-muted leading-tight">${isSim ? 'Compte courant au 1er' : "Modifiable jusqu'au 11"}</div>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <input type="number" inputmode="decimal" step="0.01" id="min-start-balance-input"
            value="${startVal}" placeholder="0"
            oninput="onMinimalStartBalanceInput(this.value)"
            class="pf-input w-24 px-2.5 py-1.5 text-xs font-extrabold text-right rounded-xl" />
          <span class="text-xs font-bold min-text-muted">€</span>
          <button type="button" onclick="carryOverPreviousBalance()" title="Reporter le mois précédent"
            class="p-1.5 rounded-xl bg-blue-500/12 text-blue-500 hover:bg-blue-500/20 transition">
            <i data-lucide="corner-down-right" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>
    `
    : '';

  const simSearchHtml = isSim
    ? `<input type="search" id="min-journal-search" value="${escMinHtml(minimalJournalSearch)}" oninput="onMinimalJournalSearch(this.value)" placeholder="Rechercher une opération..." class="pf-input w-full px-3 py-1.5 text-xs rounded-xl" />`
    : '';

  const isFoyerView = typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive();
  const secondRowToolsHtml = (isSim && !isFoyerView)
    ? `
      <div class="pf-foyer-budget-tools grid grid-cols-3 gap-1.5">
        <button type="button" onclick="openGeminiImportModal('budget')" title="Import Gemini (Scan bancaire & Pont IA)" class="pf-gi-mobile-pill inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[11px] font-extrabold active:scale-[0.98] transition">
          <i data-lucide="sparkles" class="w-3.5 h-3.5 shrink-0"></i>
          <span class="truncate">Import IA</span>
        </button>
        <button type="button" onclick="openDuplicateMonthModal()" title="Dupliquer les attendus / fixes du mois précédent" class="min-soft-box min-text-main inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[11px] font-bold active:scale-[0.98] transition">
          <i data-lucide="copy" class="w-3.5 h-3.5 shrink-0 opacity-80"></i>
          <span class="truncate">Dupliquer</span>
        </button>
        <button type="button" onclick="openCatModal()" title="Catégories, Attendus & Sous-charges" class="min-soft-box min-text-main inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[11px] font-bold active:scale-[0.98] transition">
          <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 shrink-0 opacity-80"></i>
          <span class="truncate">Catégories</span>
        </button>
      </div>
    `
    : `
      <button type="button" onclick="openGeminiImportModal('budget')" title="Import Gemini (Scan bancaire & Pont IA)" class="pf-gi-mobile-pill w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-[11.5px] font-extrabold active:scale-[0.98] transition">
        <i data-lucide="sparkles" class="w-3.5 h-3.5 shrink-0"></i>
        <span>Import Gemini (Captures bancaires)</span>
      </button>
    `;

  shell.innerHTML = `
    ${multiBudgetBarHtml}
    <!-- Ligne 1 : Sélecteur de mois + Bouton + Opération (sans débordement) -->
    <div class="flex items-center justify-between gap-2">
      <div class="min-month-pill">
        <button type="button" onclick="shiftSelectedMonth(-1)" aria-label="Mois précédent" class="min-month-nav-btn">
          <i data-lucide="chevron-left" class="w-4 h-4"></i>
        </button>
        <span class="text-xs font-display font-extrabold px-1.5 min-text-main whitespace-nowrap">${escMinHtml(formatMonthLabel(selectedMonth))}</span>
        <button type="button" onclick="shiftSelectedMonth(1)" aria-label="Mois suivant" class="min-month-nav-btn">
          <i data-lucide="chevron-right" class="w-4 h-4"></i>
        </button>
      </div>
      <button type="button" data-pf-op-radial="1" onclick="openMinimalTxSheet('depense')" class="min-inline-add-btn shrink-0">
        <i data-lucide="plus" class="w-4 h-4"></i>
        <span>Opération</span>
      </button>
    </div>

    <!-- Ligne 2 : Outils rapides (Import IA · Dupliquer · Catégories) -->
    ${secondRowToolsHtml}

    ${simToolsHtml}
    ${startBalHtml}

    <!-- Alerte unique autorisée : Rouge (actuel < 0) ou Orange (prévisionnel < 0) -->
    <div id="min-budget-alert-slot">${buildMinimalNegativeAlertHtml(b)}</div>

    <!-- Grille 2x2 Attendu / Réalisé -->
    <div id="min-budget-kpi-slot">${buildMinimalKpiGridHtml(b)}</div>

    <!-- Taux d'épargne pliable / dépliable (Compteur de voiture au dépli · v16.2.0) -->
    <div class="pf-card min-card overflow-hidden">
      <button type="button" onclick="toggleMobileSavingsGauge()" aria-expanded="${mobileSavingsGaugeOpen ? 'true' : 'false'}" class="w-full px-4 py-3 space-y-1.5 text-left">
        <div class="flex items-center justify-between gap-2 text-xs">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="font-bold min-text-main">Taux d'épargne</span>
            ${savReached
              ? `<span class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-500 whitespace-nowrap">✓ ${savSurplus > 0 ? `+${formatEuroRound(savSurplus)}` : 'Atteint'}</span>`
              : ''
            }
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <span class="font-extrabold ${savReached ? 'text-emerald-500' : 'text-violet-500'}">
              ${(b.tauxEpargneEnCours || 0).toFixed(1).replace('.', ',')} %
              <span class="text-[11px] font-semibold min-text-muted">(obj. ${savTargetPct.toFixed(0)} %)</span>
            </span>
            <i data-lucide="chevron-down" class="w-3.5 h-3.5 min-text-muted transition-transform duration-200 ${mobileSavingsGaugeOpen ? 'rotate-180' : ''}"></i>
          </div>
        </div>
        <div class="min-poste-track">
          <div class="min-poste-fill ${savReached ? 'bg-gradient-to-r from-emerald-400 to-teal-500' : 'bg-gradient-to-r from-violet-500 to-fuchsia-500'}" style="width:${savRealPct.toFixed(0)}%"></div>
        </div>
      </button>
      ${mobileSavingsGaugeOpen
        ? `<div class="px-3 pb-3 pt-1 border-t min-border">
             <div id="min-chart-savings-gauge" class="w-full" style="height:210px;"></div>
           </div>`
        : ''
      }
    </div>

    <!-- Poste par poste : Vue Liste épurée OU Vue Pile 3D Enveloppes Budgétaires -->
    ${(() => {
      if (state && state.meta && ['stack3d', 'list', 'chart'].includes(state.meta.budgetPosteStyle)) {
        mobileBudgetPosteStyle = state.meta.budgetPosteStyle;
      } else if (!isSim) {
        mobileBudgetPosteStyle = 'stack3d';
      }
      const isBStack = mobileBudgetPosteStyle === 'stack3d' && activePostes.length > 0;
      const isBChart = mobileBudgetPosteStyle === 'chart' && activePostes.length > 0;
      const modeSwitchHtml = activePostes.length > 0
        ? `<div class="inline-flex items-center gap-0.5 p-0.5 rounded-xl min-soft-box text-[10.5px] font-extrabold shrink-0">
             <button type="button" onclick="setMobileBudgetPosteStyle('list')" class="min-seg-btn !py-1 !px-2 flex items-center gap-1 ${!isBStack && !isBChart ? 'active' : ''}">
               <i data-lucide="list" class="w-3 h-3"></i>
               <span>Liste</span>
             </button>
             <button type="button" onclick="setMobileBudgetPosteStyle('stack3d')" class="min-seg-btn !py-1 !px-2 flex items-center gap-1 ${isBStack ? 'active' : ''}">
               <i data-lucide="layers" class="w-3 h-3"></i>
               <span>Pile</span>
             </button>
             <button type="button" onclick="setMobileBudgetPosteStyle('chart')" class="min-seg-btn !py-1 !px-2 flex items-center gap-1 ${isBChart ? 'active' : ''}">
               <i data-lucide="bar-chart-3" class="w-3 h-3"></i>
               <span>Graph.</span>
             </button>
           </div>`
        : '';

      if (isBChart) {
        const isDonut = mobileBudgetGraphKind === 'donut';
        const isExpSub = mobileBudgetDonutSubMode === 'expected';
        return `
          <div id="min-budget-graph-swipe-box" class="pf-card min-card p-4 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <h3 class="text-xs font-display font-extrabold uppercase tracking-wider min-text-muted">${isDonut ? 'Répartition 3D' : 'Attendu / Réalisé'}</h3>
                <span class="text-[10.5px] font-bold min-text-muted pf-secret">${formatEuroRound(b.depenses)} / ${formatEuroRound(b.totalDepensesAttendues)}</span>
              </div>
              ${modeSwitchHtml}
            </div>
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="inline-flex items-center gap-1 p-0.5 rounded-full min-soft-box">
                <button type="button" onclick="setMobileBudgetGraphKind('bar')" class="pf-bgraph-pill ${!isDonut ? 'active' : ''}">📊 Bâtons</button>
                <button type="button" onclick="setMobileBudgetGraphKind('donut')" class="pf-bgraph-pill ${isDonut ? 'active' : ''}">🍩 Camembert 3D</button>
              </div>
              ${isDonut ? `
                <div class="inline-flex items-center gap-1 p-0.5 rounded-full min-soft-box">
                  <button type="button" onclick="setMobileBudgetDonutSubMode('actual')" class="pf-bgraph-pill ${!isExpSub ? 'active' : ''}">En cours</button>
                  <button type="button" onclick="setMobileBudgetDonutSubMode('expected')" class="pf-bgraph-pill ${isExpSub ? 'active' : ''}">Attendues</button>
                </div>
              ` : `<span class="text-[10px] min-text-muted">← Glisser pour Camembert 3D</span>`}
            </div>
            ${isDonut
              ? `<div id="min-chart-budget-donut3d" class="w-full" style="height:275px;"></div>`
              : `<div id="min-chart-budget-exp-real" class="w-full" style="height:270px;"></div>`
            }
          </div>
        `;
      }

      if (!isBStack) {
        return `
          <div class="pf-card min-card p-4 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <h3 class="text-xs font-display font-extrabold uppercase tracking-wider min-text-muted">Poste par poste</h3>
                <span class="text-[10.5px] font-bold min-text-muted pf-secret">${formatEuroRound(b.depenses)} / ${formatEuroRound(b.totalDepensesAttendues)}</span>
              </div>
              ${modeSwitchHtml}
            </div>
            ${isSim ? `<div class="text-[10px] min-text-muted -mt-1">1 clic pour renommer ou modifier · ⠿ pour réordonner</div>` : ''}
            <div class="space-y-2">${savingsPosteHtml}${postesHtml}</div>
          </div>
        `;
      }

      // Mode Pile 3D d'Enveloppes Budgétaires
      const stackHeaderSavHtml = savingsPosteHtml ? `<div class="mb-2">${savingsPosteHtml}</div>` : '';
      const catNames = activePostes.map(p => p.cat);
      if (!catNames.includes(mobileActiveBudgetCat)) mobileActiveBudgetCat = catNames[0];
      const activePosteObj = activePostes.find(p => p.cat === mobileActiveBudgetCat) || activePostes[0];
      const activePosteIdx = Math.max(0, activePostes.findIndex(p => p.cat === activePosteObj.cat));
      const activeCatStyle = typeof getCategoryStyle === 'function'
        ? getCategoryStyle(activePosteObj.cat, activePosteIdx)
        : { color: BUDGET_ENV_PALETTE[activePosteIdx % BUDGET_ENV_PALETTE.length].bg2 };
      const activeEnvBase = activeCatStyle.color || '#3B82F6';
      const activeEnvMid = shadeHexColor(activeEnvBase, 0.78);
      const activeEnvDark = shadeHexColor(activeEnvBase, 0.52);
      const activeEncCat = encodeURIComponent(activePosteObj.cat);
      const activeHasSub = typeof hasSubchargesFor === 'function' && hasSubchargesFor(selectedMonth, 'depense', activePosteObj.cat);

      const envCardsHtml = activePostes.map((p, idx) => {
        const encCat = encodeURIComponent(p.cat);
        const catStyle = typeof getCategoryStyle === 'function' ? getCategoryStyle(p.cat, idx) : { color: BUDGET_ENV_PALETTE[idx % BUDGET_ENV_PALETTE.length].bg2, icon: '' };
        const baseColor = catStyle.color;
        const darkColor = shadeHexColor(baseColor, 0.54);
        const envWatermark = catStyle.icon ? `<span class="min-benv-watermark" aria-hidden="true">${catStyle.icon}</span>` : '';
        const pct = p.expected > 0 ? Math.min(100, (p.spent / p.expected) * 100) : (p.spent > 0 ? 100 : 0);
        const isOver = p.expected > 0 && p.spent > p.expected;
        const statusDot = isOver ? '#FB7185' : (pct >= 85 ? '#FBBF24' : '#34D399');
        const rem = p.expected - p.spent;
        const remLabel = p.expected > 0
          ? (rem >= 0 ? `Reste ${formatEuroRound(rem)}` : `Dépassé de ${formatEuroRound(Math.abs(rem))}`)
          : 'Sans plafond défini';

        return `
          <div data-bcat="${escMinHtml(p.cat)}" data-bcat-enc="${encCat}" class="min-benv-card"
            style="background: linear-gradient(145deg, ${darkColor} 0%, ${baseColor} 100%); box-shadow: 0 14px 28px -8px ${baseColor}66;">
            <!-- Rabat d'enveloppe budgétaire + Reflet Holographique (1re carte) + Icône filigrane -->
            <div class="min-benv-flap" aria-hidden="true"></div>
            <div class="pf-holo-foil" aria-hidden="true"></div>
            <div class="pf-holo-glare" aria-hidden="true"></div>
            ${envWatermark}

            <!-- Onglet supérieur (toujours visible quand empilé par-dessus !) -->
            <div class="relative z-10 flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="w-2 h-2 rounded-full shrink-0" style="background:${statusDot}; box-shadow: 0 0 8px ${statusDot};"></span>
                ${isSim ? `<button type="button" onclick="openCategoryStyleModal(event, '${encCat}')" title="Modifier couleur & icône" class="w-5 h-5 rounded-md bg-white/15 hover:bg-white/30 flex items-center justify-center text-[11px] shrink-0 transition">${catStyle.icon || '🎨'}</button>` : ''}
                <span role="button" tabindex="0" onclick="startMobilePosteRename(event, this, '${encCat}')" title="1 clic pour renommer"
                  class="text-xs font-display font-extrabold text-white truncate border-b border-dashed border-transparent hover:border-white/60">${escMinHtml(p.cat)}</span>
                <span class="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-white/18 text-white shrink-0">${p.txs.length}</span>
              </div>
              <div class="flex items-center gap-1 shrink-0 text-xs">
                <span class="font-extrabold text-white pf-secret">${formatEuroRound(p.spent)}</span>
                <button type="button" onclick="startMobilePosteExpectedEdit(event, this, '${encCat}', ${p.expected})" title="1 clic pour modifier l'attendu"
                  class="px-1.5 py-0.5 rounded-md text-[10.5px] font-extrabold bg-black/25 hover:bg-black/35 text-white border border-white/25 pf-secret">/ ${formatEuroRound(p.expected)}</button>
              </div>
            </div>

            <!-- Corps de l'enveloppe active -->
            <div class="relative z-10 pt-2 space-y-2">
              <div class="flex items-baseline justify-between gap-2">
                <div class="text-xl font-display font-extrabold text-white pf-secret">${formatEuro(p.spent)}</div>
                <div class="text-[11px] font-bold text-white/85 pf-secret">${remLabel}</div>
              </div>
              <div class="w-full h-2 rounded-full bg-black/25 overflow-hidden">
                <div class="h-full rounded-full transition-all duration-300" style="width:${pct.toFixed(0)}%; background:${statusDot};"></div>
              </div>
              <div class="flex items-center justify-between gap-2 pt-0.5">
                <button type="button" onclick="openMinimalTxSheet('depense', '${encCat}')" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white text-slate-900 text-[11px] font-extrabold shadow-xs active:scale-95 transition">
                  <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                  <span>Dépense</span>
                </button>
                <button type="button" onclick="openSubchargesModal('depense', '${encCat}')" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-[11px] font-extrabold backdrop-blur-xs active:scale-95 transition">
                  <i data-lucide="calculator" class="w-3.5 h-3.5"></i>
                  <span>Sous-charges</span>
                </button>
              </div>
            </div>
          </div>
        `;
      }).join('');

      return `
        <div class="pf-card min-card p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <h3 class="text-xs font-display font-extrabold uppercase tracking-wider min-text-muted">Enveloppes Budget</h3>
              <span class="text-[10.5px] font-bold min-text-muted pf-secret">${formatEuroRound(b.depenses)} / ${formatEuroRound(b.totalDepensesAttendues)}</span>
            </div>
            ${modeSwitchHtml}
          </div>

          ${stackHeaderSavHtml}
            <div id="min-budget-stack-stage" class="min-budget-stack-stage">
            ${envCardsHtml}
          </div>

          <div class="flex items-center justify-between gap-2 px-0.5">
            <span class="text-[10px] min-text-muted">Touchez une enveloppe au-dessus ou glissez ↓</span>
            <div class="inline-flex items-center gap-1">
              <button type="button" onclick="stepMobileBudgetStackCat(-1)" class="w-6 h-6 rounded-lg min-soft-box min-text-main flex items-center justify-center active:scale-90 transition">
                <i data-lucide="chevron-up" class="w-3.5 h-3.5"></i>
              </button>
              <span id="min-bstack-counter" class="text-[10px] font-extrabold min-text-muted px-1">1/${activePostes.length}</span>
              <button type="button" onclick="stepMobileBudgetStackCat(1)" class="w-6 h-6 rounded-lg min-soft-box min-text-main flex items-center justify-center active:scale-90 transition">
                <i data-lucide="chevron-down" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>

          <!-- Opérations de l'enveloppe budgétaire active (fond assorti à la couleur de l'enveloppe) -->
          <div class="pf-colored-detail-panel p-3 mt-1 space-y-1.5" style="background: linear-gradient(155deg, ${activeEnvDark} 0%, ${activeEnvMid} 55%, ${activeEnvBase} 100%);">
            <div class="flex items-center justify-between text-[10.5px] font-bold">
              <span>Opérations · ${escMinHtml(activePosteObj.cat)} (${activePosteObj.txs.length})</span>
              ${activeHasSub ? `<span class="px-1.5 py-0.5 rounded-full bg-white/20 text-white text-[9.5px]">🧮 Sous-charges</span>` : ''}
            </div>
            ${activePosteObj.txs.length > 0
              ? `<div class="divide-y min-divide">${activePosteObj.txs.map(t => buildMinimalTxRowHtml(t, { insideCategory: true })).join('')}</div>`
              : `<p class="py-3 text-center text-[11px] min-text-muted">Aucune dépense enregistrée dans ${escMinHtml(activePosteObj.cat)}.</p>`
            }
          </div>
        </div>
      `;
    })()}

    <!-- Journal des opérations (Cliquable pour modifier/supprimer) -->
    <div class="pf-card min-card p-4 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-xs font-display font-extrabold uppercase tracking-wider min-text-muted">Journal</h3>
        <span id="min-journal-count-slot" class="text-[11px] font-semibold min-text-muted">${filteredTxs.length} op.</span>
      </div>
      <div class="min-filter-row">
        ${filterPills.map(fp => `
          <button type="button" onclick="setMinimalJournalFilter('${fp.id}')" class="min-filter-pill ${minimalJournalFilter === fp.id ? 'active' : ''}">
            ${fp.label}
          </button>
        `).join('')}
      </div>
      ${simSearchHtml}
      ${(isSim && !isFoyerView && filteredTxs.length > 0) ? '<div class="text-[10px] min-text-muted opacity-70 px-0.5 -mt-1">Astuce : glissez → Dupliquer · ← Supprimer · appui long pour plus d\'actions</div>' : ''}
      <div id="min-journal-list-slot">
        ${filteredTxs.length > 0
          ? `<div class="divide-y min-divide">${filteredTxs.map(buildMinimalTxRowHtml).join('')}</div>`
          : `<p class="py-5 text-center text-xs min-text-muted">Aucune opération pour ce filtre.</p>`
        }
      </div>
    </div>
  `;

  if (document.getElementById('min-budget-graph-swipe-box')) {
    bindMobileBudgetGraphSwipe();
    if (mobileBudgetGraphKind === 'donut') {
      requestAnimationFrame(() => renderMobileBudgetDonut3D(b));
    }
  }
  const bStage = document.getElementById('min-budget-stack-stage');
  if (bStage) {
    bStage.addEventListener('click', ev => {
      if (window._pfStackTapHandledUntil && Date.now() < window._pfStackTapHandledUntil) return;
      const hitCard = findTappedBehindStackCard(
        bStage,
        '.min-benv-card[data-bcat-enc]',
        c => c.dataset.bcat === mobileActiveBudgetCat,
        ev.clientX,
        ev.clientY
      );
      if (hitCard && hitCard.dataset.bcatEnc) {
        ev.preventDefault();
        ev.stopPropagation();
        selectMobileBudgetStackCat(hitCard.dataset.bcatEnc);
      }
    }, true);
    applyMobileBudgetStack3DTransforms();
    bindMobileBudgetStack3DTouch();
  }
  if (mobileSavingsGaugeOpen && typeof renderMobileSavingsGauge === 'function') {
    requestAnimationFrame(() => renderMobileSavingsGauge(b));
  }
  if (mobileBudgetPosteStyle === 'chart' && typeof renderMobileBudgetBreakdownChart === 'function') {
    requestAnimationFrame(() => renderMobileBudgetBreakdownChart(b));
  }
  pfBindMobileJournalSwipes();
}

// ============================================================================
// RENDU VUE 3 : PATRIMOINE / ACTIFS MOBILE-FIRST
// - Minimaliste : Consultation pure + enveloppes repliées par défaut
// - Simplifié   : Portefeuille Global (Brut/Net) · Cartes Bancaires Enveloppes · Carte Maison Immo · + Enveloppe
// ============================================================================
function toggleMinimalEnvelope(key) {
  if (minimalExpandedEnvelopes.has(key)) minimalExpandedEnvelopes.delete(key);
  else minimalExpandedEnvelopes.add(key);
  if (isSimplifiedMobileMode()) {
    renderWalletFilteredBody();
    lucide.createIcons();
  } else {
    renderMinimalPatrimoine();
    lucide.createIcons();
  }
}

function buildMobileAssetRowHtml(p, a, editable) {
  const isLiq = typeof isLiquidityPoche === 'function' && isLiquidityPoche(p.key, p);
  const isExcluded = Boolean(a.excludeFromPatrimoine);
  const isCoOwned = Boolean(a.coOwned && isLiq);
  const aAct = Number(a.actuel || 0);
  const aInv = Number(a.investi || 0);
  const effAct = isExcluded ? 0 : (isCoOwned ? Number((aAct * 0.5).toFixed(2)) : aAct);
  const aPv = aAct - aInv;
  const aPct = aInv > 0 ? (aPv / aInv) * 100 : 0;
  const showPerf = !isExcluded && p.isInvestment && aInv > 0;
  const safePKey = escMinHtml(p.key);
  const safeAId = escMinHtml(a.id);

  const syncDot = a.lastSyncStatus === 'ok'
    ? `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" title="Cours synchronisé (${escMinHtml(a.lastSyncAt || '')})"></span>`
    : (a.lastSyncStatus === 'error'
      ? `<span class="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" title="Échec de synchronisation"></span>`
      : '');
  const subParts = [];
  if (a.ticker) subParts.push(escMinHtml(a.ticker));
  if (Number(a.positions) > 0 && p.isInvestment) subParts.push(`Qté ${formatQty(a.positions)}`);
  if (a.syncWithBudget) subParts.push('⚡ Synchro Budget');
  if (isExcluded) subParts.push('🚫 Hors patrimoine');
  if (a._foyerOwnerName) subParts.push(typeof window.pfBuildInlineOwnerHtml === 'function' ? window.pfBuildInlineOwnerHtml(a._foyerOwnerMeta, a._foyerOwnerName, a._foyerShared) : `${a._foyerShared ? '🏡' : '👤'} ${escMinHtml(a._foyerOwnerName)}`);
  if (isCoOwned) subParts.push(`👥 50 %${a.coOwnerName ? ' · ' + escMinHtml(a.coOwnerName) : ''} (solde ${formatEuro(aAct)})`);
  if (a._foyerPrivateChecking) subParts.push('🔒 Privé · hors total');
  if (isLiq && !isExcluded && !a._foyerPrivateChecking && typeof window.pfMatchCeiling === 'function') {
    const ceilMatch = window.pfMatchCeiling(a.nom);
    if (ceilMatch && ceilMatch.ceiling > 0) {
      const fillPct = Math.min(999, Math.round((aAct / ceilMatch.ceiling) * 100));
      subParts.push(fillPct >= 100 ? `✓ Plafond ${formatEuroRound(ceilMatch.ceiling)}` : `${fillPct} % du plaf. ${formatEuroRound(ceilMatch.ceiling)}`);
    }
  }
  const subText = subParts.join(' · ');

  const isPrivateOtherChecking = Boolean(a._foyerPrivateChecking);
  const liqBtnsHtml = isLiq
    ? (isPrivateOtherChecking
        ? `<div class="pf-acc-inline-actions" onclick="event.stopPropagation()">
             <span class="pf-acc-ico-btn opacity-55 pointer-events-none select-none text-[11px]" title="Compte courant individuel privé — historique indisponible" aria-label="Historique privé">🔒</span>
           </div>`
        : `<div class="pf-acc-inline-actions" onclick="event.stopPropagation()">
             ${(editable && !a.syncWithBudget)
               ? `<button type="button" onclick="event.stopPropagation(); window.openAccountOpModal && window.openAccountOpModal('${safePKey}', '${safeAId}')" class="pf-acc-ico-btn" title="Ajouter une opération" aria-label="Ajouter une opération">
                    <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                  </button>`
               : ''
             }
             <button type="button" onclick="event.stopPropagation(); window.openAccountHistoryModal && window.openAccountHistoryModal('${safePKey}', '${safeAId}')" class="pf-acc-ico-btn" title="Historique des opérations" aria-label="Historique des opérations">
               <i data-lucide="history" class="w-3.5 h-3.5"></i>
             </button>
           </div>`)
    : '';

  const privBlurCls = isPrivateOtherChecking ? ' pf-foyer-private-blur' : '';
  const amountHtml = isExcluded
    ? `<div class="text-xs font-extrabold min-text-main pf-secret line-through opacity-75${privBlurCls}">${formatEuro(aAct)}</div>`
    : `<div class="text-xs font-extrabold min-text-main pf-secret${privBlurCls}" ${isPrivateOtherChecking ? 'title="Compte courant individuel privé"' : ''}>${formatEuro(effAct)}</div>`;

  const rowDimCls = isExcluded ? ' pf-asset-excluded-row' : '';

  const inner = `
    <div class="min-w-0 flex-1 text-left">
      <div class="flex items-center gap-1.5 min-w-0">
        ${syncDot}
        <span class="text-xs font-bold truncate min-text-main">${escMinHtml(a.nom)}</span>
      </div>
      ${subText ? `<div class="text-[10px] min-text-muted truncate mt-0.5">${subText}</div>` : ''}
    </div>
    ${liqBtnsHtml}
    <div class="flex items-center gap-1.5 shrink-0">
      <div class="text-right">
        ${amountHtml}
        ${showPerf
          ? `<div class="text-[10px] font-bold pf-secret ${aPv >= 0 ? 'text-emerald-500' : 'text-rose-500'}">${formatPct(aPct)}</div>`
          : ''
        }
      </div>
      ${editable ? `<i data-lucide="chevron-right" class="w-3.5 h-3.5 min-text-muted opacity-70"></i>` : ''}
    </div>
  `;

  if (editable) {
    return `
      <div data-drag-row="asset" data-drag-key="${safeAId}" data-asset-poche="${safePKey}" data-asset-id="${safeAId}" class="flex items-center gap-1.5 py-2.5${rowDimCls}">
        <span class="min-drag-handle shrink-0" title="Glisser verticalement pour réordonner"
          ontouchstart="initMobileVerticalDrag(event, 'asset', '${safeAId}', '${safePKey}')"
          onmousedown="initMobileVerticalDrag(event, 'asset', '${safeAId}', '${safePKey}')">⠿</span>
        <div role="button" tabindex="0" onclick="editAsset('${safePKey}', '${safeAId}')" class="flex-1 min-w-0 flex items-center justify-between gap-2 cursor-pointer hover:opacity-85 active:opacity-70 transition">${inner}</div>
      </div>
    `;
  }
  return `<div class="py-2.5 flex items-center justify-between gap-2${rowDimCls}">${inner}</div>`;
}

function renderWalletFilteredBody() {
  const bodyEl = document.getElementById('min-wallet-list-slot');
  if (!bodyEl) return;

  const pStats = getPatrimoineStats();
  const isReadOnly = (typeof isMinimalMode === 'function' && isMinimalMode()) || (typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive());
  const orderedAllPoches = getOrderedPocheKeys(pStats.poches).map(k => pStats.poches[k]).filter(Boolean);
  const scope = (typeof immoScope !== 'undefined' && immoScope === 'total') ? 'total' : 'part';

  document.querySelectorAll('.min-wallet-dot').forEach(dot => {
    dot.classList.toggle('active', dot.dataset.walletKey === mobileActiveWalletCard);
  });

  // --- VUE CARTE MAISON (IMMOBILIER COMPLET + MODE SIMULATION EN SIMPLIFIÉ) ---
  if (mobileActiveWalletCard === 'immo') {
    const isSimImmo = Boolean(typeof immoSimMode !== 'undefined' && immoSimMode);
    const props = isSimImmo
      ? (Array.isArray(immoSimList) ? immoSimList : [])
      : (Array.isArray(state.immobilier) ? state.immobilier : []);
    const propCards = props.map(prop => {
      const m = getImmoPropertyMetrics(prop, selectedMonth);
      const val = scope === 'part' ? m.myValeur : m.valeur100;
      const dette = scope === 'part' ? m.myDette : m.dette100;
      const net = scope === 'part' ? m.myNet : m.net100;
      const amorti = scope === 'part' ? m.myAmorti : m.amorti100;
      const loyer = scope === 'part' ? m.myLoyer : m.loyerMensuel100;
      const credit = scope === 'part' ? (m.myCreditM + m.myAssurM) : (m.creditM + m.assurM);
      const charges = scope === 'part' ? m.myChargesHorsCredit : m.chargesHorsCredit100;
      const cf = scope === 'part' ? m.myCashflow : m.cashflow100;
      const cfCls = cf >= 0 ? 'text-emerald-500' : 'text-rose-500';
      const amortPct = (dette + amorti) > 0 ? Math.min(100, Math.max(0, (amorti / (dette + amorti)) * 100)) : 100;
      const safeId = escMinHtml(prop.id);

      return `
        <div onclick="openMobileImmoModal('${safeId}')" role="button" tabindex="0" class="w-full text-left pf-card min-card p-4 space-y-3 hover:opacity-95 active:scale-[0.99] transition cursor-pointer">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <i data-lucide="home" class="w-3.5 h-3.5 text-orange-500 shrink-0"></i>
                <span class="text-xs font-display font-extrabold truncate min-text-main">${escMinHtml(prop.nom || 'Bien immobilier')}</span>
              </div>
              <div class="text-[10px] min-text-muted mt-0.5">
                ${prop.surface ? `${prop.surface} m² · ` : ''}${m.isCoprop ? `Ma part ${Math.round(m.ratio * 100)} %` : 'Pleine propriété (100 %)'}
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <button type="button" onclick="event.stopPropagation(); window.openImmoAnalysesModal && window.openImmoAnalysesModal('${safeId}')" class="pf-immo-analyses-pill" title="Afficher les graphiques détaillés du bien">
                <span>📊</span>
                <span>Analyses</span>
              </button>
              <div class="text-right">
                <div class="text-xs font-extrabold min-text-main pf-secret">${formatEuroRound(val)}</div>
                <div class="text-[10px] font-bold pf-secret ${cfCls}">${cf >= 0 ? '+' : ''}${formatEuroRound(cf)}/mois</div>
              </div>
              <i data-lucide="chevron-right" class="w-3.5 h-3.5 min-text-muted opacity-70"></i>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-1.5 text-center">
            <div class="p-2 rounded-xl min-soft-box">
              <div class="text-[9.5px] font-bold min-text-muted">Loyers</div>
              <div class="text-[11px] font-extrabold text-emerald-500 pf-secret">+${formatEuroRound(loyer)}</div>
            </div>
            <div class="p-2 rounded-xl min-soft-box">
              <div class="text-[9.5px] font-bold min-text-muted">Crédit+Ass.</div>
              <div class="text-[11px] font-extrabold text-rose-500 pf-secret">-${formatEuroRound(credit)}</div>
            </div>
            <div class="p-2 rounded-xl min-soft-box">
              <div class="text-[9.5px] font-bold min-text-muted">Charges</div>
              <div class="text-[11px] font-extrabold text-amber-500 pf-secret">-${formatEuroRound(charges)}</div>
            </div>
          </div>

          <div class="space-y-1">
            <div class="flex items-center justify-between text-[10px] min-text-muted pf-secret">
              <span>Net : <strong class="min-text-main">${formatEuroRound(net)}</strong> · Rdt net : <strong class="text-orange-500">${(m.rendementNet || 0).toFixed(1).replace('.', ',')} %</strong></span>
              <span>Dette : -${formatEuroRound(dette)}</span>
            </div>
            <div class="min-poste-track">
              <div class="min-poste-fill bg-gradient-to-r from-orange-500 to-amber-400" style="width:${amortPct.toFixed(0)}%"></div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    const simBannerHtml = isSimImmo
      ? `<div class="pf-card min-card px-3.5 py-2.5 flex items-center justify-between gap-2 border border-violet-500/40 bg-violet-500/10">
           <div class="min-w-0">
             <div class="text-[11px] font-extrabold text-violet-600 dark:text-violet-300">🧪 Mode Simulation — non enregistré</div>
             <div class="text-[10px] min-text-muted">Testez librement un achat, un loyer ou un crédit.</div>
           </div>
           <button type="button" onclick="toggleMobileImmoSimMode(false)" class="px-2.5 py-1 rounded-lg bg-violet-600 text-white text-[10px] font-extrabold shrink-0 active:scale-95 transition">
             Quitter
           </button>
         </div>`
      : '';

    bodyEl.innerHTML = `
      ${simBannerHtml}
      <div class="flex items-center justify-between px-1">
        <span class="text-[11px] font-bold uppercase tracking-wider min-text-muted">
          ${isSimImmo ? 'Simulation immo' : 'Biens immobiliers'} (${props.length}) · ${scope === 'part' ? 'Ma part' : '100 %'}
        </span>
        <button type="button" onclick="openMobileImmoModal(null, ${isSimImmo ? 'true' : 'false'})" class="inline-flex items-center gap-1 text-[11px] font-bold ${isSimImmo ? 'text-violet-500' : 'text-orange-500'}">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i>
          <span>${isSimImmo ? 'Simuler un bien' : 'Ajouter un bien'}</span>
        </button>
      </div>
      ${props.length > 0
        ? `<div class="space-y-2.5">${propCards}</div>`
        : `<div class="pf-card min-card p-6 text-center space-y-3">
             <div class="w-12 h-12 mx-auto rounded-2xl bg-orange-500/15 text-orange-500 flex items-center justify-center">
               <i data-lucide="home" class="w-6 h-6"></i>
             </div>
             <div class="space-y-1">
               <div class="text-xs font-display font-extrabold min-text-main">Aucun bien immobilier enregistré</div>
               <p class="text-[11px] min-text-muted">Ajoutez votre résidence ou un investissement locatif (loyers, crédit, charges annexes et quote-part).</p>
             </div>
             <button type="button" onclick="openMobileImmoModal()" class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white text-xs font-extrabold shadow-md active:scale-95 transition">
               <i data-lucide="plus" class="w-4 h-4"></i>
               <span>Ajouter mon 1er bien</span>
             </button>
           </div>`
      }
    `;
    return;
  }

  // --- VUE CARTE ENVELOPPE SPÉCIFIQUE ---
  if (mobileActiveWalletCard !== 'all' && pStats.poches[mobileActiveWalletCard]) {
    const p = pStats.poches[mobileActiveWalletCard];
    const assets = p.customAssetOrder ? [...(p.actifs || [])] : [...(p.actifs || [])].sort((a, b) => Number(b.actuel || 0) - Number(a.actuel || 0));
    const safeKey = escMinHtml(p.key);
    const pBaseHex = p.couleur || '#3B82F6';
    const pDarkHex = shadeHexColor(pBaseHex, 0.56);
    const pMidHex = shadeHexColor(pBaseHex, 0.80);
    bodyEl.innerHTML = `
      <div class="flex items-center justify-between px-1">
        <span class="text-[11px] font-bold uppercase tracking-wider min-text-muted">${escMinHtml(p.nom)} · ${assets.length} actif${assets.length > 1 ? 's' : ''}</span>
        ${!isReadOnly ? `<button type="button" onclick="openPocheModal('${safeKey}')" class="inline-flex items-center gap-1 text-[11px] font-bold text-blue-500">
          <i data-lucide="settings-2" class="w-3.5 h-3.5"></i>
          <span>Gérer</span>
        </button>` : ''}
      </div>
      <div class="pf-card min-card pf-colored-detail-panel px-4 py-2.5" style="background: linear-gradient(155deg, ${pDarkHex} 0%, ${pMidHex} 55%, ${pBaseHex} 100%);">
        ${assets.length > 0
          ? `<div class="divide-y min-divide">${assets.map(a => buildMobileAssetRowHtml(p, a, !isReadOnly)).join('')}</div>`
          : `<p class="py-5 text-center text-xs min-text-muted">Aucun actif dans cette enveloppe pour l'instant.</p>`
        }
        ${!isReadOnly ? `<div class="py-2">
          <button type="button" onclick="openAssetModal('${safeKey}')" class="min-poste-add-btn">
            <i data-lucide="plus" class="w-3.5 h-3.5"></i>
            <span>Ajouter dans ${escMinHtml(p.nom)}</span>
          </button>
        </div>` : ''}
      </div>
    `;
    pfBindMobileAssetSwipes();
    return;
  }

  // --- VUE CARTE 1 (PORTEFEUILLE GLOBAL) => TOUTES LES ENVELOPPES REPLIÉES + RACCOURCI IMMO ---
  const envelopesHtml = orderedAllPoches.length > 0
    ? orderedAllPoches.map(p => {
        const isExpanded = minimalExpandedEnvelopes.has(p.key);
        const assets = p.customAssetOrder ? [...(p.actifs || [])] : [...(p.actifs || [])].sort((a, b) => Number(b.actuel || 0) - Number(a.actuel || 0));
        const showPochePerf = p.isInvestment && p.investi > 0;
        const pochePerfCls = p.plusValue >= 0 ? 'text-emerald-500' : 'text-rose-500';
        const safeKey = escMinHtml(p.key);

        const rowsHtml = isExpanded
          ? `<div class="divide-y min-divide pt-1.5 mt-1.5 border-t min-border">
               ${assets.length > 0
                 ? assets.map(a => buildMobileAssetRowHtml(p, a, !isReadOnly)).join('')
                 : `<p class="py-2.5 text-center text-[11px] min-text-muted">Aucun actif enregistré.</p>`
               }
               ${!isReadOnly ? `<div class="pt-2 flex items-center gap-2">
                 <button type="button" onclick="openGeminiImportModal('patrimoine', '${safeKey}')" title="Scanner des captures pour cette enveloppe via Gemini" class="pf-gi-mobile-pill inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-extrabold !mt-1.5 shrink-0">
                   <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>
                   <span>IA</span>
                 </button>
                 <button type="button" onclick="openAssetModal('${safeKey}')" class="min-poste-add-btn flex-1">
                   <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                   <span>Ajouter un actif</span>
                 </button>
                 <button type="button" onclick="openPocheModal('${safeKey}')" title="Modifier ou supprimer l'enveloppe" class="min-poste-add-btn !w-auto px-3 !mt-1.5">
                   <i data-lucide="settings-2" class="w-3.5 h-3.5"></i>
                 </button>
               </div>` : ''}
             </div>`
          : '';

        return `
          <div data-drag-row="poche" data-drag-key="${safeKey}" class="pf-card min-card px-3.5 py-3">
            <div class="w-full flex items-center gap-1.5">
              ${!isReadOnly ? `<span class="min-drag-handle shrink-0" title="Glisser verticalement pour réordonner l'enveloppe et sa carte"
                ontouchstart="initMobileVerticalDrag(event, 'poche', '${safeKey}')"
                onmousedown="initMobileVerticalDrag(event, 'poche', '${safeKey}')">⠿</span>` : ''}
              <button type="button" onclick="toggleMinimalEnvelope('${safeKey}')" class="flex-1 min-w-0 flex items-center justify-between gap-2 text-left" aria-expanded="${isExpanded ? 'true' : 'false'}">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${escMinHtml(p.couleur || '#3B82F6')}"></span>
                  <span class="text-xs shrink-0">${typeof getPocheIcon === 'function' ? getPocheIcon(p) : '📊'}</span>
                  <span class="text-xs font-display font-extrabold truncate min-text-main">${escMinHtml(p.nom)}</span>
                  <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full min-badge-soft">${assets.length}</span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <div class="text-right">
                    <div class="text-xs font-extrabold min-text-main pf-secret">${formatEuro(p.actuel)}</div>
                    ${showPochePerf ? `<div class="text-[10px] font-bold pf-secret ${pochePerfCls}">${formatPct(p.perfPct)}</div>` : ''}
                  </div>
                  <i data-lucide="chevron-down" class="w-3.5 h-3.5 min-text-muted transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}"></i>
                </div>
              </button>
            </div>
            ${rowsHtml}
          </div>
        `;
      }).join('')
    : `<div class="pf-card min-card p-6 text-center text-xs min-text-muted">Aucune enveloppe disponible.</div>`;

  const immoSummary = (typeof getImmoTotals === 'function') ? getImmoTotals(selectedMonth, 'part') : { count: 0, valeur: 0, net: 0 };
  const immoShortcutRow = `
    <button type="button" onclick="selectMobileWalletCard('immo')" class="w-full pf-card min-card px-4 py-3 flex items-center justify-between gap-2 text-left hover:opacity-95 transition">
      <div class="flex items-center gap-2 min-w-0">
        <span class="w-6 h-6 rounded-lg bg-orange-500/15 text-orange-500 flex items-center justify-center shrink-0">
          <i data-lucide="home" class="w-3.5 h-3.5"></i>
        </span>
        <span class="text-xs font-display font-extrabold truncate min-text-main">Immobilier</span>
        <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full min-badge-soft">${immoSummary.count}</span>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <div class="text-right">
          <div class="text-xs font-extrabold min-text-main pf-secret">${immoSummary.count > 0 ? formatEuroRound(immoSummary.valeur) : 'Ajouter'}</div>
          ${immoSummary.count > 0 ? `<div class="text-[10px] font-bold text-orange-500 pf-secret">Net ${formatEuroRound(immoSummary.net)}</div>` : ''}
        </div>
        <i data-lucide="chevron-right" class="w-3.5 h-3.5 min-text-muted"></i>
      </div>
    </button>
  `;

  bodyEl.innerHTML = `
    <div class="flex items-center justify-between px-1">
      <span class="text-[11px] font-bold uppercase tracking-wider min-text-muted">Mes enveloppes (${orderedAllPoches.length + (immoSummary.count > 0 ? 1 : 0)})</span>
      ${!isReadOnly ? `<button type="button" onclick="openPocheModal()" class="inline-flex items-center gap-1 text-[11px] font-bold text-blue-500">
        <i data-lucide="folder-plus" class="w-3.5 h-3.5"></i>
        <span>Enveloppe</span>
      </button>` : ''}
    </div>
    <div class="space-y-2.5">
      ${envelopesHtml}
      ${immoShortcutRow}
    </div>
  `;
  pfBindMobileAssetSwipes();
}

function selectMobileWalletCard(key, smooth = true) {
  mobileActiveWalletCard = key;
  const track = document.getElementById('min-wallet-carousel');
  if (track) {
    const targetCard = track.querySelector(`[data-wallet-key="${key}"]`);
    if (targetCard && targetCard.scrollIntoView) {
      try { targetCard.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', inline: 'center', block: 'nearest' }); } catch (e) {}
    }
  }
  renderWalletFilteredBody();
  lucide.createIcons();
}

function syncMobileWalletActiveFromViewport(track) {
  if (Date.now() < mobileWalletScrollLockUntil) return;
  if (!track) return;
  const cards = Array.from(track.querySelectorAll('.min-wallet-card[data-wallet-key]'));
  if (!cards.length) return;
  const trackRect = track.getBoundingClientRect();
  const trackCenter = trackRect.left + trackRect.width / 2;
  let bestKey = mobileActiveWalletCard;
  let bestDist = Infinity;
  cards.forEach(c => {
    const key = c.dataset.walletKey;
    if (!key || key === '__add__') return;
    const rect = c.getBoundingClientRect();
    const cCenter = rect.left + rect.width / 2;
    const dist = Math.abs(cCenter - trackCenter);
    if (dist < bestDist) {
      bestDist = dist;
      bestKey = key;
    }
  });
  if (bestKey && bestKey !== mobileActiveWalletCard) {
    mobileActiveWalletCard = bestKey;
    renderWalletFilteredBody();
    lucide.createIcons();
  }
}

function onMobileWalletScroll(track) {
  if (!track) return;
  clearTimeout(mobileWalletScrollTimer);
  mobileWalletScrollTimer = setTimeout(() => {
    syncMobileWalletActiveFromViewport(track);
  }, 60);
}


let mobilePatrimoineWalletOpen = false;

function getWalletStackKeysOrdered() {
  const pStats = getPatrimoineStats();
  const orderedAllPoches = getOrderedPocheKeys(pStats.poches).map(k => pStats.poches[k]).filter(Boolean);
  return [...orderedAllPoches.map(p => p.key), 'immo'];
}

window.pfPrepareOpenPatrimoineFirstCB = function () {
  mobilePatrimoineWalletOpen = true;
  const cbKeys = getWalletStackKeysOrdered();
  mobileActiveWalletCard = cbKeys.length ? cbKeys[0] : 'immo';
};

window.pfSetPatrimoineWalletOpen = function (isOpen) {
  mobilePatrimoineWalletOpen = Boolean(isOpen);
  if (mobilePatrimoineWalletOpen) {
    const cbKeys = getWalletStackKeysOrdered();
    if (!cbKeys.includes(mobileActiveWalletCard)) {
      mobileActiveWalletCard = cbKeys.length ? cbKeys[0] : 'immo';
    }
  } else {
    mobileActiveWalletCard = 'all';
  }
  renderMinimalPatrimoine();
  lucide.createIcons();
};

function setMobileWalletDisplayStyle(style) {
  const valid = style === 'stack3d' ? 'stack3d' : 'carousel';
  mobileWalletDisplayStyle = valid;
  if (state && state.meta) {
    state.meta.walletDisplayStyle = valid;
    saveState();
  }
  if (typeof playFX === 'function') playFX('tab');
  renderMinimalPatrimoine();
  lucide.createIcons();
}

function applyMobileStack3DTransforms() {
  const stage = document.getElementById('min-wallet-stack-stage');
  if (!stage) return;
  const keys = getWalletStackKeysOrdered();
  let activeIdx = keys.indexOf(mobileActiveWalletCard);
  if (activeIdx < 0) {
    activeIdx = 0;
    mobileActiveWalletCard = keys[0] || 'immo';
  }
  // Effet « Trousseau de cartes » : décalage vertical + latéral + légère inclinaison éventail
  const peekPx = 36;
  const maxBehind = 4;
  const visibleBehind = Math.min(maxBehind, Math.max(0, keys.length - 1 - activeIdx));
  const frontTopY = visibleBehind * peekPx;
  stage.style.height = `${210 + frontTopY}px`;

  const cards = Array.from(stage.querySelectorAll('.min-stack-card[data-wallet-key]'));
  cards.forEach((card, idx) => {
    const rel = idx - activeIdx;
    if (rel < 0) {
      card.style.zIndex = String(50 + idx);
      card.style.opacity = '0';
      card.style.pointerEvents = 'none';
      card.style.transform = `translate3d(-16px, ${frontTopY + 54}px, 24px) scale(1.03) rotateX(-6deg) rotateZ(-1.5deg)`;
    } else if (rel === 0) {
      card.style.zIndex = '40';
      card.style.opacity = '1';
      card.style.pointerEvents = 'auto';
      const t0 = `translate3d(-6px, ${frontTopY}px, 40px) scale(0.98) rotateX(0deg) rotateZ(0deg)`;
      card.dataset.baseStackTransform = t0;
      card.style.transform = t0;
    } else if (rel <= maxBehind) {
      const yOff = (visibleBehind - rel) * peekPx;
      const xOff = -6 + rel * 11;
      const rotZ = (rel * 1.35).toFixed(2);
      const scaleVal = Math.max(0.84, 0.98 - rel * 0.036);
      const zOff = Math.max(2, (maxBehind - rel) * 8);
      card.style.zIndex = String(39 - rel);
      card.style.opacity = String(Math.max(0.74, 1 - rel * 0.055));
      card.style.pointerEvents = 'auto';
      const tb = `translate3d(${xOff}px, ${yOff}px, ${zOff}px) scale(${scaleVal.toFixed(3)}) rotateX(1.5deg) rotateZ(${rotZ}deg)`;
      card.dataset.baseStackTransform = tb;
      card.style.transform = tb;
    } else {
      card.style.zIndex = '5';
      card.style.opacity = '0';
      card.style.pointerEvents = 'none';
      card.style.transform = 'translate3d(24px, 0px, -130px) scale(0.84) rotateZ(4deg)';
    }
  });

  const counterEl = document.getElementById('min-stack-counter-label');
  if (counterEl) {
    counterEl.textContent = `${activeIdx + 1} / ${keys.length}`;
  }
  document.querySelectorAll('.min-wallet-dot').forEach(dot => {
    dot.classList.toggle('active', dot.dataset.walletKey === mobileActiveWalletCard);
  });
}

function selectMobileStackCard(key) {
  if (!key || key === '__add__') return;
  if (mobileActiveWalletCard === key) return;
  mobileActiveWalletCard = key;
  if (typeof window.pfHaptic === 'function') window.pfHaptic(10);
  if (typeof playFX === 'function') playFX('tab');
  applyMobileStack3DTransforms();
  renderWalletFilteredBody();
  lucide.createIcons();
}

function stepMobileStackCard(delta) {
  const keys = getWalletStackKeysOrdered();
  if (!keys.length) return;
  const curIdx = Math.max(0, keys.indexOf(mobileActiveWalletCard));
  const nextIdx = (curIdx + delta + keys.length) % keys.length;
  selectMobileStackCard(keys[nextIdx]);
}

function bindMobileStack3DTouch() {
  const stage = document.getElementById('min-wallet-stack-stage');
  if (!stage) return;
  stage.addEventListener('touchstart', e => {
    if (e.touches && e.touches.length === 1) {
      mobileStackTouchStartY = e.touches[0].clientY;
    } else {
      mobileStackTouchStartY = null;
    }
  }, { passive: true });

  stage.addEventListener('touchmove', e => {
    if (mobileStackTouchStartY === null || !e.touches || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - mobileStackTouchStartY;
    if (Math.abs(dy) > 10 && e.cancelable) {
      e.preventDefault();
    }
  }, { passive: false });

  stage.addEventListener('touchend', e => {
    if (mobileStackTouchStartY === null) return;
    if (window._pfInspectingCard || (window._pfInspectJustEndedUntil && Date.now() < window._pfInspectJustEndedUntil)) {
      mobileStackTouchStartY = null;
      return;
    }
    const endY = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientY : mobileStackTouchStartY;
    const dy = endY - mobileStackTouchStartY;
    mobileStackTouchStartY = null;
    if (dy > 34) {
      stepMobileStackCard(1);
    } else if (dy < -34) {
      stepMobileStackCard(-1);
    } else if (Math.abs(dy) < 12 && e.changedTouches && e.changedTouches[0]) {
      const t = e.changedTouches[0];
      const hitCard = findTappedBehindStackCard(
        stage,
        '.min-stack-card[data-wallet-key]',
        c => c.dataset.walletKey === mobileActiveWalletCard,
        t.clientX,
        t.clientY
      );
      if (hitCard && hitCard.dataset.walletKey) {
        window._pfStackTapHandledUntil = Date.now() + 450;
        selectMobileStackCard(hitCard.dataset.walletKey);
      }
    }
  }, { passive: true });
}

function renderMinimalPatrimoine() {
  const shell = document.getElementById('minimal-patrimoine-shell');
  if (!shell) return;

  const isSim = isSimplifiedMobileMode();
  const pStats = getPatrimoineStats();
  const isPos = pStats.totalPlusValue >= 0;
  const lastSync = (state && state.meta && state.meta.derniereSyncMarche)
    ? `Actualisé : ${state.meta.derniereSyncMarche}`
    : 'Cours non actualisés récemment';

  // --- MODE CONSULTATION : Pile 3D par défaut (v16.2.0) ---
  if (!isSim) {
    if (state && state.meta && (state.meta.walletDisplayStyle === 'stack3d' || state.meta.walletDisplayStyle === 'carousel')) {
      mobileWalletDisplayStyle = state.meta.walletDisplayStyle;
    } else {
      mobileWalletDisplayStyle = 'stack3d';
    }
  }
  if (false && !isSim) {
    const orderedPoches = getOrderedPocheKeys(pStats.poches)
      .map(k => pStats.poches[k])
      .filter(p => p && ((p.actifs && p.actifs.length > 0) || p.actuel > 0));

    const envelopesHtml = orderedPoches.length > 0
      ? orderedPoches.map(p => {
          const isExpanded = minimalExpandedEnvelopes.has(p.key);
          const assets = p.customAssetOrder ? [...(p.actifs || [])] : [...(p.actifs || [])].sort((a, b) => Number(b.actuel || 0) - Number(a.actuel || 0));
          const showPochePerf = p.isInvestment && p.investi > 0;
          const pochePerfCls = p.plusValue >= 0 ? 'text-emerald-500' : 'text-rose-500';
          const safeKey = escMinHtml(p.key);

          const rowsHtml = isExpanded
            ? `<div class="divide-y min-divide pt-1.5 mt-1.5 border-t min-border">
                 ${assets.map(a => buildMobileAssetRowHtml(p, a, false)).join('')}
               </div>`
            : '';

          return `
            <div class="pf-card min-card px-4 py-3">
              <button type="button" onclick="toggleMinimalEnvelope('${safeKey}')" class="w-full flex items-center justify-between gap-2 text-left" aria-expanded="${isExpanded ? 'true' : 'false'}">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${escMinHtml(p.couleur || '#3B82F6')}"></span>
                  <span class="text-xs shrink-0">${typeof getPocheIcon === 'function' ? getPocheIcon(p) : '📊'}</span>
                  <span class="text-xs font-display font-extrabold truncate min-text-main">${escMinHtml(p.nom)}</span>
                  <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full min-badge-soft">${assets.length}</span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <div class="text-right">
                    <div class="text-xs font-extrabold min-text-main pf-secret">${formatEuro(p.actuel)}</div>
                    ${showPochePerf ? `<div class="text-[10px] font-bold pf-secret ${pochePerfCls}">${formatPct(p.perfPct)}</div>` : ''}
                  </div>
                  <i data-lucide="chevron-down" class="w-3.5 h-3.5 min-text-muted transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}"></i>
                </div>
              </button>
              ${rowsHtml}
            </div>
          `;
        }).join('')
      : `<div class="pf-card min-card p-6 text-center text-xs min-text-muted">Aucun compte ou actif enregistré.</div>`;

    shell.innerHTML = `
      <div class="pf-hero-card min-hero-card p-5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-bold uppercase tracking-wider text-white/80">Patrimoine total</span>
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15 text-white/90">
            <i data-lucide="eye" class="w-3 h-3"></i> Consultation
          </span>
        </div>
        <div class="text-3xl font-display font-extrabold tracking-tight text-white pf-secret">${formatEuro(pStats.totalActuel)}</div>
        <div class="flex flex-wrap items-center gap-2">
          <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white pf-secret">
            ${isPos ? '+' : ''}${formatEuro(pStats.totalPlusValue)} (${formatPct(pStats.totalPerfPct)})
          </span>
        </div>
        <div class="pt-1 space-y-1.5">
          <button type="button" onclick="syncMarketPrices()" class="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-extrabold backdrop-blur-xs transition active:scale-[0.99]">
            <i data-lucide="refresh-cw" class="w-4 h-4 sync-spin-target"></i>
            <span>Actualiser les cours</span>
          </button>
          <div class="text-[10px] text-center text-white/75 font-medium">${escMinHtml(lastSync)}</div>
        </div>
      </div>

      <div class="space-y-2.5">
        <div class="flex items-center justify-between px-1">
          <span class="text-[11px] font-bold uppercase tracking-wider min-text-muted">${orderedPoches.length} enveloppe${orderedPoches.length > 1 ? 's' : ''}</span>
          <span class="text-[10px] min-text-muted">Touchez pour déplier</span>
        </div>
        ${envelopesHtml}
      </div>
    `;
    return;
  }

  // --- MODE SIMPLIFIÉ MOBILE : Portefeuille Global + Cartes Bancaires + Petite Maison Immo + Nouvelle enveloppe ---
  const orderedAllPoches = getOrderedPocheKeys(pStats.poches).map(k => pStats.poches[k]).filter(Boolean);
  const scope = (typeof immoScope !== 'undefined' && immoScope === 'total') ? 'total' : 'part';
  const isSimImmo = Boolean(typeof immoSimMode !== 'undefined' && immoSimMode);
  const immoPartStats = (typeof getImmoTotals === 'function') ? getImmoTotals(selectedMonth, 'part') : { count: 0, valeur: 0, dette: 0, net: 0, loyers: 0, cashflow: 0 };
  const immoCardStats = (typeof getImmoTotals === 'function')
    ? getImmoTotals(selectedMonth, scope, isSimImmo ? (Array.isArray(immoSimList) ? immoSimList : []) : null)
    : immoPartStats;

  const incImmo = typeof getActiveIncludeImmo === 'function' ? getActiveIncludeImmo() : false;
  const incCheck = typeof getActiveIncludeChecking === 'function' ? getActiveIncludeChecking() : false;
  const effPStats = getPatrimoineStats({ includeChecking: incCheck });
  const isNet = typeof dashboardPatrimoineMode !== 'undefined' && dashboardPatrimoineMode === 'net';
  const hasImmo = incImmo && immoPartStats.count > 0 && immoPartStats.valeur > 0;
  const globalBrut = effPStats.totalActuel + (hasImmo ? (immoPartStats.valeur || 0) : 0);
  const globalNet = globalBrut - (hasImmo ? (immoPartStats.dette || 0) : 0);
  const displayedGlobal = isNet ? globalNet : globalBrut;

  const cbKeys = [...orderedAllPoches.map(p => p.key), 'immo'];
  const validKeys = cbKeys;
  if (!mobilePatrimoineWalletOpen) {
    mobileActiveWalletCard = 'all';
  } else if (!cbKeys.includes(mobileActiveWalletCard)) {
    mobileActiveWalletCard = cbKeys[0] || 'immo';
  }

  // 1. CARTE PORTEFEUILLE GLOBAL (Look portefeuille cousu + fermoir, pas carte bancaire)
  const portfolioCardHtml = `
    <div data-wallet-key="all" class="min-wallet-card min-wallet-card-portfolio pf-hero-card">
      <div class="min-wallet-stitch" aria-hidden="true"></div>
      <div class="min-wallet-clasp" aria-hidden="true"><span></span></div>

      <div class="relative z-10 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="w-8 h-8 rounded-xl bg-white/18 border border-white/25 text-white flex items-center justify-center shrink-0">
            <i data-lucide="wallet" class="w-4 h-4"></i>
          </span>
          <div>
            <div class="text-[10px] font-extrabold uppercase tracking-wider text-white/80 leading-none">Portefeuille global</div>
            <div class="text-[11px] font-bold text-white leading-tight mt-0.5">${hasImmo ? (isNet ? 'Patrimoine Net' : 'Patrimoine Brut') : 'Patrimoine Total'}</div>
          </div>
        </div>
        ${hasImmo
          ? `<button type="button" onclick="toggleMobilePatrimoineMode()" title="Basculer Brut / Net"
               class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-black/25 hover:bg-black/35 text-white border border-white/25 transition active:scale-95">
               <span>${isNet ? 'Net' : 'Brut'}</span>
               <i data-lucide="repeat" class="w-3 h-3"></i>
             </button>`
          : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/18 text-white pf-secret">~${(pStats.globalExpectedRate || 0).toFixed(1).replace('.', ',')} %/an</span>`
        }
      </div>

      <div class="relative z-10 py-1">
        <div class="text-[1.8rem] font-display font-extrabold tracking-tight text-white leading-tight pf-secret">${formatEuro(displayedGlobal)}</div>
        <div class="mt-1 flex flex-wrap items-center gap-1.5">
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-white/20 text-white pf-secret">
            ${effPStats.totalPlusValue >= 0 ? '+' : ''}${formatEuro(effPStats.totalPlusValue)} (${formatPct(effPStats.totalPerfPct)})
          </span>
          ${hasImmo
            ? `<span class="text-[10px] font-semibold text-white/85 pf-secret">${formatEuroRound(effPStats.totalActuel)} fin. · ${formatEuroRound(isNet ? immoPartStats.net : immoPartStats.valeur)} immo</span>`
            : ''
          }
        </div>
      </div>

      <div class="relative z-10 grid grid-cols-2 gap-2 pt-0.5">
        <button type="button" onclick="syncMarketPrices()" class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-extrabold backdrop-blur-xs transition active:scale-95">
          <i data-lucide="refresh-cw" class="w-3.5 h-3.5 sync-spin-target"></i>
          <span>Cours</span>
        </button>
        <button type="button" onclick="openAssetModal()" class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white text-slate-900 hover:opacity-95 text-xs font-extrabold shadow-xs transition active:scale-95">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i>
          <span>Actif</span>
        </button>
      </div>

      <div class="relative z-10 flex items-center justify-between text-[10px] text-white/75 font-medium">
        <span>${escMinHtml(lastSync)}</span>
        <span>Glisser →</span>
      </div>
    </div>
  `;

  // 2. CARTES BANCAIRES PAR ENVELOPPE FINANCIÈRE
  const pocheCardsHtml = orderedAllPoches.map(p => {
    const baseHex = p.couleur || '#3B82F6';
    const darkHex = shadeHexColor(baseHex, 0.56);
    const midHex = shadeHexColor(baseHex, 0.82);
    const safeKey = escMinHtml(p.key);
    const weight = pStats.totalActuel > 0 ? (p.actuel / pStats.totalActuel) * 100 : 0;
    const showPerf = p.isInvestment && p.investi > 0;
    const perfLine = showPerf
      ? `${p.plusValue >= 0 ? '+' : ''}${formatEuro(p.plusValue)} (${formatPct(p.perfPct)})`
      : `${(p.actifs || []).length} ligne${(p.actifs || []).length > 1 ? 's' : ''} · ${weight.toFixed(1).replace('.', ',')} % du fin.`;

    const pIcon = typeof getPocheIcon === 'function' ? getPocheIcon(p) : '📊';
    const pWatermark = pIcon ? `<span class="min-poche-watermark" aria-hidden="true">${pIcon}</span>` : '';
    const openDateStr = p.dateOuverture ? p.dateOuverture : 'Non renseignée';
    let fiscalHint = 'Renseignez une date d’ouverture';
    if (p.dateOuverture && /^\d{4}-\d{2}/.test(p.dateOuverture)) {
      const [oy, om] = p.dateOuverture.split('-').map(Number);
      const nowD = new Date();
      const monthsAge = Math.max(0, (nowD.getFullYear() - oy) * 12 + (nowD.getMonth() + 1 - om));
      const yrs = Math.floor(monthsAge / 12);
      const remM = monthsAge % 12;
      fiscalHint = `Ancienneté : ${yrs} an${yrs > 1 ? 's' : ''}${remM > 0 ? ' ' + remM + ' m' : ''}`;
      const peaY = typeof window.pfGetEnum === 'function' ? Number(window.pfGetEnum('Fiscalite_Jalons', 'PEA_Exoneration_IR_Ans', 5)) : 5;
      const avY = typeof window.pfGetEnum === 'function' ? Number(window.pfGetEnum('Fiscalite_Jalons', 'AV_Maturite_Ans', 8)) : 8;
      if (safeKey.toLowerCase().includes('pea')) {
        fiscalHint += monthsAge >= peaY * 12 ? ` · Cap ${peaY} ans atteint ✓` : ` · Cap ${peaY} ans dans ${peaY * 12 - monthsAge} m`;
      } else if (safeKey.toLowerCase().includes('assurance')) {
        fiscalHint += monthsAge >= avY * 12 ? ` · Maturité ${avY} ans ✓` : ` · Cap ${avY} ans dans ${avY * 12 - monthsAge} m`;
      }
    }
    return `
      <div data-wallet-key="${safeKey}" data-card-anim="${escMinHtml(p.cardAnim || 'auto')}" data-flippable="1" class="min-wallet-card relative overflow-hidden" style="background: linear-gradient(135deg, ${darkHex} 0%, ${midHex} 52%, ${baseHex} 100%); box-shadow: 0 14px 30px -8px ${baseHex}66;">
        ${pWatermark}
        <div class="pf-card-flip-inner">
          <div class="pf-card-face-front">
            <div class="relative z-10 flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="min-wallet-chip"></span>
                <span class="text-xs font-display font-extrabold text-white truncate">${escMinHtml(p.nom)}</span>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                ${!(typeof window.pfIsCheckingEnvelope === 'function' ? window.pfIsCheckingEnvelope(p.key, p) : (p.key === 'compte_courant')) ? `<button type="button" onclick="event.stopPropagation(); window.openPocheEvoModal && window.openPocheEvoModal('${safeKey}', event)" title="Graphique d'évolution · ${escMinHtml(p.nom)}" aria-label="Graphique d'évolution ${escMinHtml(p.nom)}"
                  class="w-7 h-7 rounded-xl bg-white/18 hover:bg-white/30 text-white flex items-center justify-center transition active:scale-95 text-[12px] leading-none">📊</button>` : ''}
                <button type="button" onclick="window.pfToggleCardFlip(this, event)" title="Retourner la carte (Verso détails)"
                  class="w-7 h-7 rounded-xl bg-white/18 hover:bg-white/30 text-white flex items-center justify-center transition active:scale-95 text-xs font-bold">↻</button>
                <button type="button" onclick="openPocheModal('${safeKey}')" title="Modifier ou supprimer l'enveloppe"
                  class="w-7 h-7 rounded-xl bg-white/18 hover:bg-white/30 text-white flex items-center justify-center transition active:scale-95">
                  <i data-lucide="settings-2" class="w-3.5 h-3.5"></i>
                </button>
              </div>
            </div>
            <div class="py-1">
              <div class="text-[1.75rem] font-display font-extrabold tracking-tight text-white leading-tight pf-secret">${formatEuro(p.actuel)}</div>
              <div class="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white pf-secret">
                ${perfLine}
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2 pt-1">
              <button type="button" onclick="openAssetModal('${safeKey}')" class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white text-slate-900 hover:opacity-95 text-xs font-extrabold shadow-xs transition active:scale-95">
                <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                <span>Actif</span>
              </button>
              <button type="button" onclick="openPocheModal('${safeKey}')" class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-extrabold backdrop-blur-xs transition active:scale-95">
                <i data-lucide="sliders" class="w-3.5 h-3.5"></i>
                <span>Enveloppe</span>
              </button>
            </div>
            <div class="flex items-center justify-between text-[10px] text-white/80 font-semibold pt-0.5">
              <span>${escMinHtml(p.categorieRisque || 'Enveloppe')} · ${weight.toFixed(0)} %</span>
              <span>${p.isWeightedAvgRate ? 'Moy.' : 'Visé'} ${(p.effectiveExpectedRate || 0).toFixed(1).replace('.', ',')} %/an</span>
            </div>
          </div>

          <!-- VERSO 3D DE LA CARTE -->
          <div class="pf-card-face-back">
            <div>
              <div class="pf-card-magstripe" aria-hidden="true"></div>
              <div class="flex items-center justify-between gap-2">
                <span class="text-[10px] font-extrabold uppercase tracking-widest text-white/80">Verso · ${escMinHtml(p.nom)}</span>
                <button type="button" onclick="window.pfToggleCardFlip(this, event)"
                  class="px-2 py-0.5 rounded-lg bg-white/20 hover:bg-white/30 text-[10px] font-extrabold text-white transition">↻ Recto</button>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2 text-[10.5px] py-1">
              <div class="p-2 rounded-xl bg-black/20 border border-white/15">
                <div class="text-white/65 font-semibold">Ouverture</div>
                <div class="font-extrabold text-white truncate">${escMinHtml(openDateStr)}</div>
              </div>
              <div class="p-2 rounded-xl bg-black/20 border border-white/15">
                <div class="text-white/65 font-semibold">Rendement visé</div>
                <div class="font-extrabold text-white">${(p.effectiveExpectedRate || 0).toFixed(1).replace('.', ',')} % / an</div>
              </div>
              <div class="p-2 rounded-xl bg-black/20 border border-white/15">
                <div class="text-white/65 font-semibold">Poids financier</div>
                <div class="font-extrabold text-white">${weight.toFixed(1).replace('.', ',')} % · ${(p.actifs || []).length} ligne${(p.actifs || []).length > 1 ? 's' : ''}</div>
              </div>
              <div class="p-2 rounded-xl bg-black/20 border border-white/15">
                <div class="text-white/65 font-semibold">Plus-value</div>
                <div class="font-extrabold text-white pf-secret">${p.plusValue >= 0 ? '+' : ''}${formatEuroRound(p.plusValue || 0)}</div>
              </div>
            </div>
            ${(() => {
              const tax = typeof window.pfEstimateEnvelopeTax === 'function' ? window.pfEstimateEnvelopeTax(p) : null;
              if (tax) {
                return `<div class="text-[9.5px] font-semibold text-white/90 truncate" title="${escMinHtml(tax.regimeLabel)} : IR ${tax.irPct} % + PS ${tax.psPct} %">${escMinHtml(tax.regimeLabel)} · IR ${String(tax.irPct).replace('.', ',')} % + PS ${String(tax.psPct).replace('.', ',')} % → Net <strong class="pf-secret">+${formatEuroRound(tax.netPv)}</strong></div>`;
              }
              return `<div class="text-[10px] font-semibold text-white/85 truncate">${escMinHtml(fiscalHint)}</div>`;
            })()}
          </div>
        </div>
      </div>
    `;
  }).join('');

  // 3. CARTE PETITE MAISON IMMOBILIER (Toujours visible · Violette en Mode Simulation !)
  const houseCardHtml = `
    <div data-wallet-key="immo" class="min-wallet-card min-wallet-card-house ${isSimImmo ? 'min-wallet-card-house-sim' : ''}">
      <!-- Toiture & Cheminée illustrées en haut de la carte Maison -->
      <div class="min-house-roof" aria-hidden="true">
        <svg viewBox="0 0 320 44" preserveAspectRatio="none" class="w-full h-full">
          <rect x="242" y="8" width="20" height="24" rx="3" fill="rgba(255,255,255,0.22)"/>
          <path d="M0 44 L160 4 L320 44 Z" fill="rgba(255,255,255,0.16)"/>
          <path d="M6 42 L160 6 L314 42" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
      <!-- Petite fenêtre lumineuse décorative -->
      <div class="min-house-window" aria-hidden="true">
        <span></span><span></span><span></span><span></span>
      </div>

      <div class="relative z-10 flex items-center justify-between gap-2 pt-3">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-8 h-8 rounded-xl bg-white/22 border border-white/30 text-white flex items-center justify-center shrink-0">
            <i data-lucide="home" class="w-4 h-4"></i>
          </span>
          <div class="min-w-0">
            <div class="text-xs font-display font-extrabold text-white truncate">${isSimImmo ? '🧪 Simulation Immo' : 'Immobilier'}</div>
            <div class="text-[10px] font-semibold text-white/80">${immoCardStats.count} bien${immoCardStats.count > 1 ? 's' : ''}${isSimImmo ? ' · non enregistré' : ''}</div>
          </div>
        </div>
        ${immoCardStats.count > 0
          ? `<button type="button" onclick="toggleMobileImmoScope(event)" title="Basculer Ma part / 100 %"
               class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-black/20 hover:bg-black/30 text-white border border-white/25 transition active:scale-95">
               <span>${scope === 'part' ? 'Ma part' : '100 %'}</span>
               <i data-lucide="repeat" class="w-3 h-3"></i>
             </button>`
          : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white">Pierre</span>`
        }
      </div>

      <div class="relative z-10 py-0.5">
        <div class="text-[1.7rem] font-display font-extrabold tracking-tight text-white leading-tight pf-secret">
          ${immoCardStats.count > 0 ? formatEuroRound(immoCardStats.valeur) : '0 €'}
        </div>
        <div class="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-white/20 text-white pf-secret">
          ${immoCardStats.count > 0
            ? `Net ${formatEuroRound(immoCardStats.net)} · Cash-flow ${immoCardStats.cashflow >= 0 ? '+' : ''}${formatEuroRound(immoCardStats.cashflow)}/m`
            : 'Ajoutez votre 1er bien locatif ou résidence'
          }
        </div>
      </div>

      <div class="relative z-10 flex items-center justify-between gap-2 pt-1">
        <div class="text-[10px] text-white/85 font-semibold pf-secret leading-tight">
          ${immoCardStats.count > 0
            ? `<div>Loyers : +${formatEuroRound(immoCardStats.loyers)}/m</div><div>Dette : -${formatEuroRound(immoCardStats.dette)}</div>`
            : `<div>Suivi crédit, loyers</div><div>& charges annexes</div>`
          }
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="toggleMobileImmoSimMode()" title="${isSimImmo ? 'Quitter le mode Simulation' : 'Simuler un projet immobilier sans enregistrer'}"
            class="inline-flex items-center gap-1 py-2 px-2.5 rounded-xl ${isSimImmo ? 'bg-black/30 text-white border border-white/35' : 'bg-white/20 text-white hover:bg-white/30'} text-[11px] font-extrabold backdrop-blur-xs transition active:scale-95">
            <span>${isSimImmo ? 'Quitter' : '🧪 Simuler'}</span>
          </button>
          <button type="button" onclick="openMobileImmoModal(null, ${isSimImmo ? 'true' : 'false'})" class="inline-flex items-center gap-1 py-2 px-3 rounded-xl bg-white ${isSimImmo ? 'text-violet-700' : 'text-orange-700'} hover:opacity-95 text-xs font-extrabold shadow-xs transition active:scale-95">
            <i data-lucide="plus" class="w-3.5 h-3.5"></i>
            <span>Bien</span>
          </button>
        </div>
      </div>
    </div>
  `;

  // 4. CARTE + NOUVELLE ENVELOPPE
  const addEnvelopeCardHtml = `
    <button type="button" data-wallet-key="__add__" onclick="openPocheModal()" class="min-wallet-card min-wallet-card-add">
      <span class="w-12 h-12 rounded-2xl bg-blue-500/15 text-blue-500 flex items-center justify-center">
        <i data-lucide="folder-plus" class="w-6 h-6"></i>
      </span>
      <div class="text-center space-y-0.5">
        <div class="text-sm font-display font-extrabold min-text-main">Nouvelle enveloppe</div>
        <div class="text-[11px] min-text-muted">PER, Assurance-Vie, PEE, Or…</div>
      </div>
    </button>
  `;

  if (state && state.meta && (state.meta.walletDisplayStyle === 'stack3d' || state.meta.walletDisplayStyle === 'carousel')) {
    mobileWalletDisplayStyle = state.meta.walletDisplayStyle;
  }
  const isStack3D = mobileWalletDisplayStyle === 'stack3d';

  const dotsHtml = validKeys.map(k => {
    const lbl = k === 'all' ? 'Portefeuille' : (k === 'immo' ? 'Immobilier' : (pStats.poches[k]?.nom || k));
    const clickHandler = isStack3D ? `selectMobileStackCard('${escMinHtml(k)}')` : `selectMobileWalletCard('${escMinHtml(k)}')`;
    return `<button type="button" data-wallet-key="${escMinHtml(k)}" onclick="${clickHandler}" title="${escMinHtml(lbl)}" class="min-wallet-dot ${mobileActiveWalletCard === k ? 'active' : ''}"></button>`;
  }).join('');

  const topSwitchBarHtml = `
    <div class="flex items-center justify-between gap-2 px-0.5">
      <div class="inline-flex items-center gap-1 p-1 rounded-xl min-soft-box text-[11px] font-extrabold">
        <button type="button" onclick="setMobileWalletDisplayStyle('carousel')" class="min-seg-btn !py-1 !px-2.5 flex items-center gap-1 ${!isStack3D ? 'active' : ''}">
          <i data-lucide="gallery-horizontal" class="w-3.5 h-3.5"></i>
          <span>Carrousel</span>
        </button>
        <button type="button" onclick="setMobileWalletDisplayStyle('stack3d')" class="min-seg-btn !py-1 !px-2.5 flex items-center gap-1 ${isStack3D ? 'active' : ''}">
          <i data-lucide="layers" class="w-3.5 h-3.5"></i>
          <span>Pile 3D</span>
        </button>
      </div>
      ${isStack3D
        ? `<div class="inline-flex items-center gap-1">
             <button type="button" onclick="stepMobileStackCard(-1)" title="Carte précédente" class="w-7 h-7 rounded-lg min-soft-box min-text-main flex items-center justify-center active:scale-90 transition">
               <i data-lucide="chevron-up" class="w-3.5 h-3.5"></i>
             </button>
             <span id="min-stack-counter-label" class="text-[10.5px] font-extrabold min-text-muted px-1">1 / ${validKeys.length}</span>
             <button type="button" onclick="stepMobileStackCard(1)" title="Carte suivante" class="w-7 h-7 rounded-lg min-soft-box min-text-main flex items-center justify-center active:scale-90 transition">
               <i data-lucide="chevron-down" class="w-3.5 h-3.5"></i>
             </button>
           </div>`
        : `<button type="button" onclick="openPocheModal()" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl min-soft-box text-[11px] font-extrabold text-blue-500 active:scale-95 transition">
             <i data-lucide="folder-plus" class="w-3.5 h-3.5"></i>
             <span>+ Enveloppe</span>
           </button>`
      }
    </div>
  `;

  const closeWalletBarHtml = mobilePatrimoineWalletOpen ? `
    <div class="flex items-center justify-between gap-2 px-0.5">
      <button type="button" onclick="window.pfClosePatrimoineWallet3D && window.pfClosePatrimoineWallet3D()" class="pf-pat-close-pill">
        <span>🔒 Refermer le portefeuille</span>
      </button>
      <button type="button" id="pf-crazy-cards-btn" onclick="window.pfToggleCrazyCards && window.pfToggleCrazyCards()" title="Mode Cartes Folles (Ultra-Holo animées)" class="pf-crazy-cards-btn">
        <span>🃏</span>
        <span>Cartes folles</span>
      </button>
    </div>
  ` : '';

  let cardsAreaHtml = '';
  if (!mobilePatrimoineWalletOpen) {
    // Portefeuille Global en couverture large qui recouvre l'entièreté des CB
    cardsAreaHtml = `
      <div id="pf-pat-wallet-stage" class="pf-pat-wallet-stage">
        <div class="pf-pat-wallet-underneath" aria-hidden="true">
          <div class="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-widest text-slate-300/90">
            <span>✨ Vos cartes bancaires (${cbKeys.length})</span>
            <span>Ouvrir →</span>
          </div>
          <div class="pf-wallet-slot-stack">
            ${orderedAllPoches.slice(0, 5).map(sp => `
              <div class="pf-wallet-slot-strip" style="background: linear-gradient(90deg, ${sp.couleur || '#3B82F6'}E6, ${sp.couleur || '#3B82F6'}99);">
                <span class="truncate">${escMinHtml(sp.nom || 'Enveloppe')}</span>
                <span class="pf-secret shrink-0">${formatEuroRound(sp.actuel || 0)}</span>
              </div>
            `).join('')}
          </div>
        </div>
        <div id="pf-pat-wallet-cover" class="pf-pat-wallet-cover min-wallet-card-portfolio pf-hero-card pf-home-holo-wallet p-5 pr-9">
          <div class="pf-wallet-edge-3d" aria-hidden="true"></div>
          <div class="pf-wallet-inner-lining" aria-hidden="true"></div>
          <div class="min-wallet-stitch" aria-hidden="true"></div>
          <button type="button" onclick="window.pfOpenPatrimoineWallet3D && window.pfOpenPatrimoineWallet3D()" title="Ouvrir le portefeuille pour parcourir vos CB" class="min-wallet-clasp pf-wallet-clasp-btn"><span></span></button>
          <span class="pf-wallet-swipe-hint" aria-hidden="true">‹</span>
          <div class="pf-holo-foil" aria-hidden="true"></div>
          <div class="pf-holo-glare" aria-hidden="true"></div>

          <div class="relative z-10 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="w-8 h-8 rounded-xl bg-white/18 border border-white/25 text-white flex items-center justify-center shrink-0">
                <i data-lucide="wallet" class="w-4 h-4"></i>
              </span>
              <div>
                <div class="text-[10px] font-extrabold uppercase tracking-wider text-white/80 leading-none">Portefeuille global</div>
                <div class="text-[11px] font-bold text-white leading-tight mt-0.5">${hasImmo ? (isNet ? 'Patrimoine Net' : 'Patrimoine Brut') : 'Patrimoine Total'}</div>
              </div>
            </div>
            ${hasImmo
              ? `<button type="button" onclick="toggleMobilePatrimoineMode()" title="Basculer Brut / Net"
                   class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-black/25 hover:bg-black/35 text-white border border-white/25 transition active:scale-95">
                   <span>${isNet ? 'Net' : 'Brut'}</span>
                   <i data-lucide="repeat" class="w-3 h-3"></i>
                 </button>`
              : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/18 text-white pf-secret">~${(pStats.globalExpectedRate || 0).toFixed(1).replace('.', ',')} %/an</span>`
            }
          </div>

          <div class="relative z-10 py-2">
            <div class="text-[2rem] font-display font-extrabold tracking-tight text-white leading-tight pf-secret">${formatEuro(hasImmo ? displayedGlobal : pStats.totalActuel)}</div>
            <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-white/20 text-white pf-secret">
                ${isPos ? '+' : ''}${formatEuro(pStats.totalPlusValue)} (${formatPct(pStats.totalPerfPct)})
              </span>
              ${hasImmo
                ? `<span class="text-[10px] font-semibold text-white/85 pf-secret">${formatEuroRound(pStats.totalActuel)} fin. · ${formatEuroRound(isNet ? immoPartStats.net : immoPartStats.valeur)} immo</span>`
                : ''
              }
            </div>
          </div>

          <div class="relative z-10 grid grid-cols-2 gap-2 pt-1">
            <button type="button" onclick="syncMarketPrices()" class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-extrabold backdrop-blur-xs transition active:scale-95">
              <i data-lucide="refresh-cw" class="w-3.5 h-3.5 sync-spin-target"></i>
              <span>Cours</span>
            </button>
            <button type="button" onclick="window.pfOpenPatrimoineWallet3D && window.pfOpenPatrimoineWallet3D()" class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white text-slate-900 hover:opacity-95 text-xs font-extrabold shadow-xs transition active:scale-95">
              <span>Ouvrir les CB</span>
              <span>→</span>
            </button>
          </div>

          <div class="relative z-10 flex items-center justify-between text-[10px] text-white/80 font-semibold pt-1">
            <span>${escMinHtml(lastSync)}</span>
            <span>← Glisser pour ouvrir</span>
          </div>
        </div>
      </div>
    `;
  } else if (isStack3D) {
    const stackRaw = `${pocheCardsHtml}${houseCardHtml}`
      .replace(/class="min-wallet-card/g, 'class="min-wallet-card min-stack-card');
    cardsAreaHtml = `
      <div class="space-y-2">
        <div id="min-wallet-stack-stage" class="min-wallet-stack-stage">
          ${stackRaw}
        </div>
        <div class="flex items-center justify-between gap-2 px-1 pt-0.5">
          <span class="text-[10px] min-text-muted">Glissez ↓ pour défiler · → pour refermer</span>
          <div class="flex items-center gap-1.5">${dotsHtml}</div>
        </div>
      </div>
    `;
  } else {
    cardsAreaHtml = `
      <div class="space-y-2">
        <div id="min-wallet-carousel" class="min-wallet-carousel" onscroll="onMobileWalletScroll(this)">
          ${pocheCardsHtml}
          ${houseCardHtml}
          ${addEnvelopeCardHtml}
        </div>
        <div class="flex items-center justify-center gap-1.5 pt-0.5">
          ${dotsHtml}
        </div>
      </div>
    `;
  }

  const tickerAlertCnt = typeof window.getTickerAiAlertCount === 'function' ? window.getTickerAiAlertCount() : 0;
  const patGeminiBarHtml = `
    <div class="flex items-center justify-between gap-1.5 px-0.5">
      <button type="button" onclick="openGeminiImportModal('patrimoine')" title="Scanner vos captures Trade Republic, Maclear, Crypto, Livrets via Gemini" class="pf-gi-mobile-pill flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[11px] font-extrabold active:scale-[0.98] transition">
        <i data-lucide="sparkles" class="w-3.5 h-3.5 shrink-0"></i>
        <span class="truncate">Import IA</span>
      </button>
      <button type="button" onclick="window.openTickerAiModal && window.openTickerAiModal()" title="Vérifier & compléter les Tickers, ISIN et IDs CoinGecko via IA (avec ou sans clé API)" class="pf-ticker-ai-pill py-2 px-2.5 rounded-xl text-[11px] font-extrabold active:scale-[0.98] transition shrink-0">
        <span>🔎</span>
        <span>Tickers</span>
        <span id="mob-ticker-ai-badge" class="pf-ticker-ai-count-badge ${tickerAlertCnt > 0 ? '' : 'hidden'}">${tickerAlertCnt > 99 ? '99+' : tickerAlertCnt}</span>
      </button>
      <div class="relative shrink-0">
        <div id="min-pat-sync-delta-slot" class="absolute -top-6 right-0 z-20 pointer-events-none">${buildSyncDeltaBadgeHtml('float')}</div>
        <button type="button" onclick="syncMarketPrices()" title="Actualiser les cours bourse & crypto" class="min-soft-box min-text-main inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[11px] font-bold active:scale-[0.98] transition">
          <i data-lucide="refresh-cw" class="w-3.5 h-3.5 sync-spin-target"></i>
          <span>Cours</span>
        </button>
      </div>
    </div>
  `;

  shell.innerHTML = `
    ${patGeminiBarHtml}
    ${mobilePatrimoineWalletOpen ? topSwitchBarHtml : ''}
    ${closeWalletBarHtml}
    ${cardsAreaHtml}

    <!-- Contenu filtré selon la carte active -->
    <div id="min-wallet-list-slot" class="space-y-2.5"></div>
  `;

  renderWalletFilteredBody();

  if (typeof window.pfBindPatrimoineWallet3D === 'function') {
    window.pfBindPatrimoineWallet3D();
  }
  if (typeof window.pfSyncCrazyCardsButton === 'function') {
    window.pfSyncCrazyCardsButton();
  }

  if (mobilePatrimoineWalletOpen) {
    if (isStack3D) {
      const stageEl = document.getElementById('min-wallet-stack-stage');
      if (stageEl) {
        stageEl.addEventListener('click', ev => {
          if (window._pfStackTapHandledUntil && Date.now() < window._pfStackTapHandledUntil) return;
          const hitCard = findTappedBehindStackCard(
            stageEl,
            '.min-stack-card[data-wallet-key]',
            c => c.dataset.walletKey === mobileActiveWalletCard,
            ev.clientX,
            ev.clientY
          );
          if (hitCard && hitCard.dataset.walletKey) {
            ev.preventDefault();
            ev.stopPropagation();
            selectMobileStackCard(hitCard.dataset.walletKey);
          }
        }, true);
      }
      applyMobileStack3DTransforms();
      bindMobileStack3DTouch();
    } else {
      const carouselEl = document.getElementById('min-wallet-carousel');
      if (carouselEl) {
        carouselEl.addEventListener('scrollend', () => syncMobileWalletActiveFromViewport(carouselEl), { passive: true });
        carouselEl.addEventListener('touchend', () => {
          setTimeout(() => syncMobileWalletActiveFromViewport(carouselEl), 180);
          setTimeout(() => syncMobileWalletActiveFromViewport(carouselEl), 420);
        }, { passive: true });
      }
      if (mobileActiveWalletCard !== 'all') {
        requestAnimationFrame(() => {
          const track = document.getElementById('min-wallet-carousel');
          const card = track ? track.querySelector(`[data-wallet-key="${mobileActiveWalletCard}"]`) : null;
          if (card && card.scrollIntoView) {
            try { card.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' }); } catch (e) {}
          }
        });
      }
    }
  }
}

function renderMinimalActiveView() {
  if (!isMobileShellMode()) return;
  syncMinimalTopBar();
  if (currentView === 'dashboard') {
    const pStats = getPatrimoineStats({ includeChecking: typeof getActiveIncludeChecking === 'function' ? getActiveIncludeChecking() : false });
    const bStats = getBudgetStats(selectedMonth);
    const immoStats = getImmoTotals(selectedMonth, 'part');
    const immoVal = dashboardIncludeImmo ? immoStats.valeur : 0;
    const immoDette = dashboardIncludeImmo ? immoStats.dette : 0;
    const brut = pStats.totalActuel + immoVal;
    const displayed = dashboardPatrimoineMode === 'net' ? (brut - immoDette) : brut;
    renderMinimalDashboard(pStats, bStats, immoStats, displayed);
  } else if (currentView === 'budget') {
    renderMinimalBudget();
  } else if (currentView === 'patrimoine') {
    renderMinimalPatrimoine();
  }
  lucide.createIcons();
}

// ============================================================================
// BOTTOM SHEET TACTILE : + OPÉRATION / ÉDITION / SUPPRESSION
// ============================================================================
function getMinimalCategoriesForType(type) {
  if (type === 'epargne') return ['Épargne'];
  if (type === 'revenu') {
    return (state && state.budget && Array.isArray(state.budget.categoriesRevenus) && state.budget.categoriesRevenus.length > 0)
      ? state.budget.categoriesRevenus
      : ['Salaire', 'Autres'];
  }
  const deps = (state && state.budget && Array.isArray(state.budget.categoriesDepenses))
    ? state.budget.categoriesDepenses.filter(c => c !== 'Épargne')
    : ['Courses', 'Autres'];
  return deps.length > 0 ? deps : ['Autres'];
}

function resetMinimalDeleteConfirm() {
  if (minimalSheetState.confirmTimer) {
    clearTimeout(minimalSheetState.confirmTimer);
    minimalSheetState.confirmTimer = null;
  }
  minimalSheetState.confirmDelete = false;
  const delBtn = document.getElementById('min-sheet-delete-btn');
  if (delBtn) {
    delBtn.classList.remove('confirming');
    delBtn.innerHTML = `<i data-lucide="trash-2" class="w-4 h-4"></i><span>Supprimer</span>`;
  }
}

function renderMinimalSheetCategories() {
  const wrap = document.getElementById('min-sheet-cat-chips');
  if (!wrap) return;
  const cats = getMinimalCategoriesForType(minimalSheetState.type);
  if (!cats.includes(minimalSheetState.categorie)) {
    minimalSheetState.categorie = cats[0] || '';
  }
  wrap.innerHTML = cats.map(c => {
    const active = c === minimalSheetState.categorie;
    return `
      <button type="button" onclick="selectMinimalSheetCategory('${encodeURIComponent(c)}')" class="min-cat-chip ${active ? 'active' : ''}">
        ${escMinHtml(c)}
      </button>
    `;
  }).join('');
}

function setMinimalSheetDepTag(tag) {
  const valid = ['variable', 'fixe', 'exceptionnelle'].includes(tag) ? tag : 'variable';
  minimalSheetState.depenseTag = valid;
  document.querySelectorAll('.min-deptag-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.deptag === valid);
  });
}

function setMinimalSheetType(type) {
  minimalSheetState.type = type;
  document.querySelectorAll('.min-sheet-type-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.sheetType === type);
  });
  if (type === 'epargne') {
    minimalSheetState.categorie = 'Épargne';
  }
  const depTagWrap = document.getElementById('min-sheet-dep-tag-wrap');
  if (depTagWrap) depTagWrap.classList.toggle('hidden', minimalSheetState.type !== 'depense');
  const savTargetWrap = document.getElementById('min-sheet-sav-target-wrap');
  if (savTargetWrap) savTargetWrap.classList.toggle('hidden', minimalSheetState.type !== 'epargne');
  renderMinimalSheetCategories();
}

function selectMinimalSheetCategory(encodedCat) {
  minimalSheetState.categorie = decodeURIComponent(encodedCat);
  renderMinimalSheetCategories();
}

function refreshMinimalSheetBudgetPills() {
  const dateEl = document.getElementById('min-sheet-date');
  const baseYm = (dateEl && dateEl.value && dateEl.value.length >= 7)
    ? dateEl.value.slice(0, 7)
    : selectedMonth;
  const prevYm = shiftIsoMonthStr(baseYm, -1);
  const nextYm = shiftIsoMonthStr(baseYm, 1);

  const bPrev = document.getElementById('min-sheet-bm-prev');
  const bCurr = document.getElementById('min-sheet-bm-curr');
  const bNext = document.getElementById('min-sheet-bm-next');
  const hint = document.getElementById('min-sheet-bmonth-hint');

  if (bPrev) bPrev.textContent = `‹ ${formatMonthShortFr(prevYm)}`;
  if (bCurr) bCurr.textContent = formatMonthShortFr(baseYm);
  if (bNext) bNext.textContent = `${formatMonthShortFr(nextYm)} ›`;

  document.querySelectorAll('.min-bmonth-btn').forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.bmonthOffset) === Number(minimalSheetState.budgetOffset));
  });
  if (hint) {
    const off = Number(minimalSheetState.budgetOffset) || 0;
    hint.classList.toggle('hidden', off === 0);
    if (off !== 0) {
      const targetYm = shiftIsoMonthStr(baseYm, off);
      hint.textContent = `Compté en ${formatMonthShortFr(targetYm)}`;
    }
  }
}

function setMinimalSheetBudgetOffset(offset) {
  minimalSheetState.budgetOffset = Math.max(-1, Math.min(1, Number(offset) || 0));
  refreshMinimalSheetBudgetPills();
}

function onMinimalSheetDateChange() {
  refreshMinimalSheetBudgetPills();
}

function openMinimalTxSheet(defaultType = 'depense', preselectedEncodedCat = null, tx = null) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  const backdrop = document.getElementById('minimal-tx-sheet');
  if (!backdrop) return;

  resetMinimalDeleteConfirm();

  const isEdit = Boolean(tx);
  const resolvedType = tx ? (isSavingsTx(tx) ? 'epargne' : tx.type) : defaultType;
  minimalSheetState.editId = tx ? tx.id : null;
  minimalSheetState.type = resolvedType;
  minimalSheetState.categorie = tx
    ? tx.categorie
    : (preselectedEncodedCat ? decodeURIComponent(preselectedEncodedCat) : '');

  const titleEl = document.getElementById('min-sheet-title');
  if (titleEl) titleEl.textContent = isEdit ? "Modifier l'opération" : 'Nouvelle opération';

  const amtEl = document.getElementById('min-sheet-amount');
  const dateEl = document.getElementById('min-sheet-date');
  const noteEl = document.getElementById('min-sheet-note');
  if (amtEl) amtEl.value = tx ? tx.montant : '';
  const resolvedDate = tx ? tx.date : getDefaultTxDate(selectedMonth);
  if (dateEl) dateEl.value = resolvedDate;
  if (noteEl) noteEl.value = tx ? (tx.note || '') : '';
  const noteAddEl = document.getElementById('min-sheet-note-add');
  if (noteAddEl) noteAddEl.value = tx ? (tx.noteAdditionnelle || '') : '';
  const hidChk = document.getElementById('min-sheet-hidden-chk');
  if (hidChk) hidChk.checked = Boolean(tx && tx.isHidden);

  let initOffset = 0;
  if (tx && tx.budgetMonth && tx.date) {
    const diff = monthDiffYm(tx.date.slice(0, 7), tx.budgetMonth);
    if (diff === -1 || diff === 1) initOffset = diff;
  }
  minimalSheetState.budgetOffset = initOffset;
  setMinimalSheetDepTag((tx && tx.depenseTag) ? tx.depenseTag : 'variable');
  const mSavChk = document.getElementById('min-sheet-sav-link-chk');
  const mSavSel = document.getElementById('min-sheet-sav-target-select');
  if (mSavChk && mSavSel && typeof populateSavingsTargetSelect === 'function') {
    const linked = tx && tx.linkedSavings ? `${tx.linkedSavings.pocheKey}::${tx.linkedSavings.assetId}` : '';
    mSavChk.checked = Boolean(linked);
    populateSavingsTargetSelect('min-sheet-sav-target-select', linked);
    mSavSel.classList.toggle('hidden', !mSavChk.checked);
  }
  refreshMinimalSheetBudgetPills();

  setMinimalSheetType(resolvedType);

  const nextBtn = document.getElementById('min-sheet-save-next-btn');
  const delBtn = document.getElementById('min-sheet-delete-btn');
  if (nextBtn) nextBtn.classList.toggle('hidden', isEdit);
  if (delBtn) delBtn.classList.toggle('hidden', !isEdit);

  backdrop.classList.remove('hidden');
  requestAnimationFrame(() => backdrop.classList.add('open'));
  lucide.createIcons();

  if (!isEdit && amtEl) {
    setTimeout(() => amtEl.focus(), 180);
  }
}

function openMinimalTxSheetById(id) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  const tx = (state && state.budget && Array.isArray(state.budget.transactions))
    ? state.budget.transactions.find(t => String(t.id) === String(id))
    : null;
  if (!tx) return;
  openMinimalTxSheet(tx.type, null, tx);
}

function closeMinimalTxSheet() {
  const backdrop = document.getElementById('minimal-tx-sheet');
  if (!backdrop) return;
  resetMinimalDeleteConfirm();
  backdrop.classList.remove('open');
  setTimeout(() => {
    if (!backdrop.classList.contains('open')) backdrop.classList.add('hidden');
  }, 220);
}

function saveMinimalTxFromSheet(keepOpen = false) {
  const amtEl = document.getElementById('min-sheet-amount');
  const dateEl = document.getElementById('min-sheet-date');
  const noteEl = document.getElementById('min-sheet-note');

  const rawAmt = String(amtEl ? amtEl.value : '').replace(',', '.').trim();
  const montant = parseFloat(rawAmt);
  const date = dateEl ? dateEl.value : getDefaultTxDate(selectedMonth);
  const note = noteEl ? noteEl.value.trim() : '';
  const noteAddEl = document.getElementById('min-sheet-note-add');
  const noteAdditionnelle = noteAddEl ? noteAddEl.value.trim() : '';
  const hidChk = document.getElementById('min-sheet-hidden-chk');
  const isHidden = Boolean(hidChk && hidChk.checked);
  const type = minimalSheetState.type;
  const categorie = type === 'epargne' ? 'Épargne' : (minimalSheetState.categorie || getMinimalCategoriesForType(type)[0]);

  if (!montant || montant <= 0 || !date) {
    if (typeof showToast === 'function') showToast('Renseignez un montant valide.', 'error');
    if (amtEl) amtEl.focus();
    return;
  }

  const editId = minimalSheetState.editId;
  const existing = editId
    ? state.budget.transactions.find(t => String(t.id) === String(editId))
    : null;

  const isPassive = type === 'revenu'
    ? (existing && typeof existing.isPassive === 'boolean'
        ? existing.isPassive
        : (state.budget.passiveCategories || []).includes(categorie))
    : false;
  const depenseTag = type === 'depense' ? (minimalSheetState.depenseTag || 'variable') : undefined;
  const isNeutral = existing ? Boolean(existing.isNeutral) : false;

  const baseDateYm = date.slice(0, 7);
  const off = Number(minimalSheetState.budgetOffset) || 0;
  const effectiveBudgetMonth = off !== 0 ? shiftIsoMonthStr(baseDateYm, off) : baseDateYm;

  const txObj = {
    id: editId ? existing.id : Date.now(),
    date,
    type,
    categorie,
    montant,
    note,
    isPassive,
    isNeutral,
    isHidden
  };
  if (noteAdditionnelle) txObj.noteAdditionnelle = noteAdditionnelle;
  if (depenseTag) txObj.depenseTag = depenseTag;
  if (off !== 0) txObj.budgetMonth = effectiveBudgetMonth;

  const mSavChk = document.getElementById('min-sheet-sav-link-chk');
  const mSavSel = document.getElementById('min-sheet-sav-target-select');
  const mSavEnabled = type === 'epargne' && Boolean(mSavChk && mSavChk.checked);
  const mSavTargetVal = mSavSel ? mSavSel.value : '';

  if (editId && existing) {
    const idx = state.budget.transactions.findIndex(t => String(t.id) === String(editId));
    if (idx >= 0) {
      if (typeof syncSavingsLinkOnTxSave === 'function') syncSavingsLinkOnTxSave(existing, txObj, mSavEnabled, mSavTargetVal);
      state.budget.transactions[idx] = txObj;
    }
  } else {
    if (typeof syncSavingsLinkOnTxSave === 'function') syncSavingsLinkOnTxSave(null, txObj, mSavEnabled, mSavTargetVal);
    state.budget.transactions.push(txObj);
  }

  saveState();

  if (effectiveBudgetMonth && effectiveBudgetMonth !== selectedMonth) {
    selectedMonth = effectiveBudgetMonth;
    const monthInput = document.getElementById('global-month-picker');
    if (monthInput) monthInput.value = selectedMonth;
  }

  if (typeof playFX === 'function') playFX(type);
  if (typeof window.pfLaunchTxFlyAnimation === 'function') window.pfLaunchTxFlyAnimation(type);
  renderCurrentView();

  if (keepOpen && !editId) {
    if (amtEl) amtEl.value = '';
    if (noteEl) noteEl.value = '';
    if (amtEl) amtEl.focus();
    if (typeof showToast === 'function') showToast('Opération enregistrée — suivante !', 'success');
  } else {
    closeMinimalTxSheet();
    if (typeof showToast === 'function') showToast(editId ? 'Opération modifiée' : 'Opération ajoutée', 'success');
  }
}

function handleMinimalSheetDelete() {
  if (!minimalSheetState.editId) return;
  const delBtn = document.getElementById('min-sheet-delete-btn');
  if (!minimalSheetState.confirmDelete) {
    minimalSheetState.confirmDelete = true;
    if (delBtn) {
      delBtn.classList.add('confirming');
      delBtn.innerHTML = `<i data-lucide="alert-triangle" class="w-4 h-4"></i><span>Confirmer ?</span>`;
      lucide.createIcons();
    }
    minimalSheetState.confirmTimer = setTimeout(() => {
      resetMinimalDeleteConfirm();
      lucide.createIcons();
    }, 4000);
    return;
  }

  const delId = minimalSheetState.editId;
  const delTx = state.budget.transactions.find(t => String(t.id) === String(minimalSheetState.editId));
  if (delTx && delTx.linkedSavings && typeof adjustAssetBalanceForSavings === 'function') {
    adjustAssetBalanceForSavings(delTx.linkedSavings.pocheKey, delTx.linkedSavings.assetId, -Number(delTx.linkedSavings.amount || 0));
  }
  state.budget.transactions = state.budget.transactions.filter(t => String(t.id) !== String(delId));
  saveState();
  closeMinimalTxSheet();
  renderCurrentView();
  if (typeof showToast === 'function') showToast('Opération supprimée');
}

function deleteAssetFromModal() {
  const editId = document.getElementById('asset-edit-id')?.value;
  const oldPoche = document.getElementById('asset-edit-old-poche')?.value;
  if (!editId || !oldPoche) return;
  if (!confirm('Supprimer définitivement cet actif ?')) return;
  if (state.patrimoine[oldPoche] && Array.isArray(state.patrimoine[oldPoche].actifs)) {
    state.patrimoine[oldPoche].actifs = state.patrimoine[oldPoche].actifs.filter(a => String(a.id) !== String(editId));
  }
  saveState();
  if (typeof closeAssetModal === 'function') closeAssetModal();
  renderCurrentView();
  if (typeof showToast === 'function') showToast('Actif supprimé');
}

function deletePocheFromModal() {
  const editKey = document.getElementById('poche-edit-key')?.value;
  if (!editKey) return;
  if (typeof closePocheModal === 'function') closePocheModal();
  if (typeof deletePoche === 'function') {
    deletePoche(editKey);
    if (mobileActiveWalletCard === editKey) mobileActiveWalletCard = 'all';
    renderCurrentView();
  }
}

function deleteGoalFromModal() {
  const editId = document.getElementById('goal-edit-id')?.value;
  if (!editId) return;
  if (typeof closeGoalModal === 'function') closeGoalModal();
  if (typeof deleteGoal === 'function') deleteGoal(editId);
}

// ============================================================================
// DROPDOWN 3 MODES DANS L'EN-TÊTE CLASSIQUE (Mode Expert)
// ============================================================================
function toggleComplexityDropdown() {
  const menu = document.getElementById('complexity-dropdown-menu');
  const btn = document.getElementById('btn-complexity-toggle');
  if (!menu) return;
  const opening = menu.classList.contains('hidden');
  if (typeof closeThemeDropdown === 'function') closeThemeDropdown();
  menu.classList.toggle('hidden', !opening);
  if (btn) btn.setAttribute('aria-expanded', opening ? 'true' : 'false');
  updateComplexityDropdownChecks();
  lucide.createIcons();
}

function closeComplexityDropdown() {
  const menu = document.getElementById('complexity-dropdown-menu');
  const btn = document.getElementById('btn-complexity-toggle');
  if (menu) menu.classList.add('hidden');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function updateComplexityDropdownChecks() {
  const mode = (typeof getUiMode === 'function') ? getUiMode() : 'simplified';
  document.querySelectorAll('.complexity-option-btn').forEach(btn => {
    const isAct = btn.dataset.modeOption === mode;
    const chk = btn.querySelector('.complexity-check-icon');
    if (chk) chk.classList.toggle('hidden', !isAct);
    btn.classList.toggle('bg-slate-100', isAct);
    btn.classList.toggle('dark:bg-slate-800', isAct);
  });
}

function selectUiModeFromMenu(mode) {
  closeComplexityDropdown();
  closeMinimalDrawer();
  if (typeof setUiMode === 'function') {
    setUiMode(mode, true);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const sheetBackdrop = document.getElementById('minimal-tx-sheet');
  const sheetPanel = document.getElementById('minimal-tx-sheet-panel');
  if (sheetBackdrop) {
    sheetBackdrop.addEventListener('click', e => {
      if (e.target === sheetBackdrop) closeMinimalTxSheet();
    });
  }
  if (sheetPanel) {
    sheetPanel.addEventListener('touchstart', e => {
      if (e.touches && e.touches.length === 1 && sheetPanel.scrollTop <= 0) {
        minimalSheetTouchStartY = e.touches[0].clientY;
      } else {
        minimalSheetTouchStartY = null;
      }
    }, { passive: true });
    sheetPanel.addEventListener('touchmove', e => {
      if (minimalSheetTouchStartY === null || !e.touches || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - minimalSheetTouchStartY;
      if (dy > 0) {
        sheetPanel.style.transform = `translateY(${Math.min(dy, 260)}px)`;
      }
    }, { passive: true });
    sheetPanel.addEventListener('touchend', e => {
      if (minimalSheetTouchStartY === null) return;
      const endY = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientY : minimalSheetTouchStartY;
      const dy = endY - minimalSheetTouchStartY;
      minimalSheetTouchStartY = null;
      sheetPanel.style.transform = '';
      if (dy > 85) closeMinimalTxSheet();
    });
  }

  const drawer = document.getElementById('minimal-drawer');
  if (drawer) {
    drawer.addEventListener('click', e => {
      if (e.target === drawer) closeMinimalDrawer();
    });
  }

  document.addEventListener('click', e => {
    const wrap = document.getElementById('complexity-dropdown-wrap');
    if (wrap && !wrap.contains(e.target)) {
      closeComplexityDropdown();
    }
  });
});


// === v16.2.0 : Switch Total / Par enveloppe & Périodes sur l'Accueil Mobile ===
window.setMobileHomeEvoMode = function (mode) {
  if (typeof currentEvoMode !== 'undefined') currentEvoMode = (mode === 'stacked') ? 'stacked' : 'total';
  if (typeof renderCurrentView === 'function') renderCurrentView();
};
window.setMobileHomeEvoRange = function (range) {
  if (typeof currentEvoRange !== 'undefined') currentEvoRange = range || 'all';
  if (typeof renderCurrentView === 'function') renderCurrentView();
};


// ============================================================================
// PatriFlow v16.2.0 — Animation 3 temps du Coffre-Fort Épargne
// ============================================================================
let pfVaultBusy = false;
window.pfToggleSavingsVault = function (savEnc, opening) {
  if (pfVaultBusy) return;
  const fxOn = document.documentElement.classList.contains('pf-ambient-active');
  const stage = document.getElementById('pf-savings-vault-stage');

  if (!opening || !fxOn || !stage) {
    if (typeof window.pfHaptic === 'function') window.pfHaptic([12]);
    if (typeof toggleMinimalCategory === 'function') toggleMinimalCategory(savEnc);
    return;
  }

  pfVaultBusy = true;
  // Étape 1 : Rotation de la molette + rétractation des 3 verrous
  stage.classList.add('pf-vault-unlocking');
  if (typeof window.pfHaptic === 'function') window.pfHaptic([8, 28, 8, 28, 16]);
  if (typeof playFX === 'function') playFX('tab');

  // Étape 2 : Ouverture en 3D de la porte blindée
  setTimeout(() => {
    stage.classList.add('pf-vault-swinging');
  }, 260);

  // Étape 3 : Révélation de l'intérieur lumineux
  setTimeout(() => {
    pfVaultBusy = false;
    if (typeof toggleMinimalCategory === 'function') toggleMinimalCategory(savEnc);
  }, 560);
};


// ============================================================================
// V16.2.0 : ONGLET IMMOBILIER DÉDIÉ EN MODE GESTION MOBILE (Carte Brique + Biens)
// ============================================================================
window.renderMinimalImmobilier = function () {
  const shell = document.getElementById('minimal-immo-shell');
  if (!shell) return;

  const isSimImmo = Boolean(typeof immoSimMode !== 'undefined' && immoSimMode);
  const scope = (typeof immoScope !== 'undefined' && immoScope) ? immoScope : 'part';
  const activeList = isSimImmo
    ? (Array.isArray(immoSimList) ? immoSimList : [])
    : (Array.isArray(state && state.immobilier) ? state.immobilier : []);
  const immoCardStats = typeof getImmoTotals === 'function'
    ? getImmoTotals(selectedMonth, scope, activeList)
    : { count: 0, valeur: 0, net: 0, dette: 0, loyers: 0, cashflow: 0 };

  const houseCardHtml = `
    <div data-wallet-key="immo" class="min-wallet-card min-wallet-card-house ${isSimImmo ? 'min-wallet-card-house-sim' : ''}" style="flex:none;width:100%;max-width:none;">
      <div class="min-house-roof" aria-hidden="true">
        <svg viewBox="0 0 320 44" preserveAspectRatio="none" class="w-full h-full">
          <rect x="242" y="8" width="20" height="24" rx="3" fill="rgba(255,255,255,0.22)"/>
          <path d="M0 44 L160 4 L320 44 Z" fill="rgba(255,255,255,0.16)"/>
          <path d="M6 42 L160 6 L314 42" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
      <div class="min-house-window" aria-hidden="true">
        <span></span><span></span><span></span><span></span>
      </div>

      <div class="relative z-10 flex items-center justify-between gap-2 pt-3">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-8 h-8 rounded-xl bg-white/22 border border-white/30 text-white flex items-center justify-center shrink-0">
            <i data-lucide="home" class="w-4 h-4"></i>
          </span>
          <div class="min-w-0">
            <div class="text-xs font-display font-extrabold text-white truncate">${isSimImmo ? '🧪 Simulation Immo' : 'Immobilier'}</div>
            <div class="text-[10px] font-semibold text-white/80">${immoCardStats.count} bien${immoCardStats.count > 1 ? 's' : ''}${isSimImmo ? ' · non enregistré' : ''}</div>
          </div>
        </div>
        ${immoCardStats.count > 0
          ? `<button type="button" onclick="toggleMobileImmoScope()" title="Basculer Ma part / 100 %"
               class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-black/20 hover:bg-black/30 text-white border border-white/25 transition active:scale-95">
               <span>${scope === 'part' ? 'Ma part' : '100 %'}</span>
               <i data-lucide="repeat" class="w-3 h-3"></i>
             </button>`
          : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white">Pierre</span>`
        }
      </div>

      <div class="relative z-10 py-0.5">
        <div class="text-[1.7rem] font-display font-extrabold tracking-tight text-white leading-tight pf-secret">
          ${immoCardStats.count > 0 ? formatEuroRound(immoCardStats.valeur) : '0 €'}
        </div>
        <div class="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-white/20 text-white pf-secret">
          ${immoCardStats.count > 0
            ? `Net ${formatEuroRound(immoCardStats.net)} · Cash-flow ${immoCardStats.cashflow >= 0 ? '+' : ''}${formatEuroRound(immoCardStats.cashflow)}/m`
            : 'Ajoutez votre 1er bien locatif ou résidence'
          }
        </div>
      </div>

      <div class="relative z-10 flex items-center justify-between gap-2 pt-1">
        <div class="text-[10px] text-white/85 font-semibold pf-secret leading-tight">
          ${immoCardStats.count > 0
            ? `<div>Loyers : +${formatEuroRound(immoCardStats.loyers)}/m</div><div>Dette : -${formatEuroRound(immoCardStats.dette)}</div>`
            : `<div>Suivi crédit, loyers</div><div>& charges annexes</div>`
          }
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="toggleMobileImmoSimMode()" title="${isSimImmo ? 'Quitter le mode Simulation' : 'Simuler un projet immobilier sans enregistrer'}"
            class="inline-flex items-center gap-1 py-2 px-2.5 rounded-xl ${isSimImmo ? 'bg-black/30 text-white border border-white/35' : 'bg-white/20 text-white hover:bg-white/30'} text-[11px] font-extrabold backdrop-blur-xs transition active:scale-95">
            <span>${isSimImmo ? 'Quitter' : '🧪 Simuler'}</span>
          </button>
          <button type="button" onclick="openMobileImmoModal(null, ${isSimImmo ? 'true' : 'false'})" class="inline-flex items-center gap-1 py-2 px-3 rounded-xl bg-white ${isSimImmo ? 'text-violet-700' : 'text-orange-700'} hover:opacity-95 text-xs font-extrabold shadow-xs transition active:scale-95">
            <i data-lucide="plus" class="w-3.5 h-3.5"></i>
            <span>Bien</span>
          </button>
        </div>
      </div>
    </div>
  `;

  shell.innerHTML = `
    ${houseCardHtml}
    <div id="minimal-immo-dedicated-body" class="space-y-3"></div>
  `;

  // Réutiliser le moteur exact de rendu des fiches biens immobiliers
  const prevCard = typeof mobileActiveWalletCard !== 'undefined' ? mobileActiveWalletCard : 'global';
  const targetBody = document.getElementById('minimal-immo-dedicated-body');
  const origBody = document.getElementById('min-wallet-list-slot');
  if (targetBody && typeof renderWalletFilteredBody === 'function') {
    if (origBody) origBody.id = 'min-wallet-list-slot-bak';
    targetBody.id = 'min-wallet-list-slot';
    mobileActiveWalletCard = 'immo';
    try { renderWalletFilteredBody(); } catch (e) { console.warn('[PatriFlow] renderMinimalImmobilier:', e); }
    targetBody.id = 'minimal-immo-dedicated-body';
    if (origBody) origBody.id = 'min-wallet-list-slot';
    mobileActiveWalletCard = prevCard;
  }
  if (typeof lucide !== 'undefined') lucide.createIcons();
};


// ============================================================================
// PATRIFLOW v16.2.0 — SWIPE JOURNAL MOBILE :
//   - Glisser vers la droite (→) : Duplication instantanée
//   - Glisser vers la gauche (←) : Suppression instantanée + Toast Annuler (7 s)
// ============================================================================
function pfDuplicateMobileJournalTx(txId) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  if (typeof isMinimalMode === 'function' && isMinimalMode()) return;
  if (!state || !state.budget || !Array.isArray(state.budget.transactions)) return;

  const src = state.budget.transactions.find(t => String(t.id) === String(txId));
  if (!src) return;

  const copy = JSON.parse(JSON.stringify(src));
  copy.id = Date.now() + Math.floor(Math.random() * 1000);
  delete copy.linkedSavings; // Évite un double mouvement épargne accidentel

  state.budget.transactions.push(copy);
  if (typeof window.pfHaptic === 'function') window.pfHaptic([12, 18]);
  if (typeof saveState === 'function') saveState();
  if (typeof playFX === 'function') playFX(copy.type || 'success');
  if (typeof renderCurrentView === 'function') renderCurrentView();
  if (typeof showToast === 'function') {
    const lbl = (src.note && String(src.note).trim()) ? String(src.note).trim() : (src.categorie || 'Opération');
    const amt = typeof formatEuro === 'function'
      ? formatEuro(src.montant)
      : `${(Number(src.montant) || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
    showToast(`📋 « ${lbl} » dupliquée (${amt})`, 'success');
  }
}

function pfShowUndoDeleteToast(deletedTx, originalIndex, accountId) {
  const container = document.getElementById('toast-container');
  if (!container) {
    if (typeof showToast === 'function') showToast('🗑️ Opération supprimée', 'info');
    return;
  }

  const lbl = (deletedTx.note && String(deletedTx.note).trim())
    ? String(deletedTx.note).trim()
    : (deletedTx.categorie || 'Opération');
  const shortLbl = lbl.length > 26 ? lbl.slice(0, 24) + '…' : lbl;

  const el = document.createElement('div');
  el.className = 'toast-msg pf-undo-toast bg-slate-900 dark:bg-slate-800 text-white px-3.5 py-2.5 rounded-xl text-xs font-semibold shadow-2xl border border-rose-500/35 flex flex-col gap-1.5 max-w-[92vw]';
  el.innerHTML = `
    <div class="flex items-center justify-between gap-3">
      <span class="truncate">🗑️ « ${escMinHtml(shortLbl)} » supprimée</span>
      <button type="button" class="pf-undo-btn shrink-0 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold active:scale-95 transition">
        ↩️ Annuler
      </button>
    </div>
    <div class="w-full h-1 rounded-full bg-white/15 overflow-hidden">
      <div class="pf-undo-bar h-full bg-amber-400"></div>
    </div>
  `;

  let undone = false;
  const timer = setTimeout(() => {
    if (el.parentNode) el.remove();
  }, 7000);

  const undoBtn = el.querySelector('.pf-undo-btn');
  if (undoBtn) {
    undoBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (undone) return;
      undone = true;
      clearTimeout(timer);
      if (el.parentNode) el.remove();

      if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
      if (!state) return;

      const targetBudget = (accountId && state.budgetsByAccount && state.budgetsByAccount[String(accountId)])
        ? state.budgetsByAccount[String(accountId)]
        : state.budget;
      if (!targetBudget || !Array.isArray(targetBudget.transactions)) return;

      const restored = JSON.parse(JSON.stringify(deletedTx));
      const safeIdx = Math.max(0, Math.min(originalIndex, targetBudget.transactions.length));
      targetBudget.transactions.splice(safeIdx, 0, restored);

      // Restaurer l'impact sur le compte épargne lié si présent
      if (restored.linkedSavings && typeof adjustAssetBalanceForSavings === 'function') {
        adjustAssetBalanceForSavings(
          restored.linkedSavings.pocheKey,
          restored.linkedSavings.assetId,
          Number(restored.linkedSavings.amount || 0)
        );
      }

      // Si l'utilisateur a changé de compte Multi-Budget entre-temps, recalculer le solde du compte d'origine
      if (accountId && String(state.activeBudgetAccountId || '') !== String(accountId)
          && typeof findAssetByKeys === 'function'
          && typeof window.pfMultiBudgetRecalcAccountBalance === 'function') {
        const found = findAssetByKeys('compte_courant', accountId);
        if (found && found.asset) {
          window.pfMultiBudgetRecalcAccountBalance(found.asset, targetBudget);
        }
      }

      if (typeof window.pfHaptic === 'function') window.pfHaptic(12);
      if (typeof saveState === 'function') saveState();
      if (typeof playFX === 'function') playFX('success');
      if (typeof renderCurrentView === 'function') renderCurrentView();
      if (typeof showToast === 'function') showToast('↩️ Opération restaurée !', 'success');
    });
  }

  container.appendChild(el);
}

function pfDeleteMobileJournalTx(txId) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  if (typeof isMinimalMode === 'function' && isMinimalMode()) return;
  if (!state || !state.budget || !Array.isArray(state.budget.transactions)) return;

  const idx = state.budget.transactions.findIndex(t => String(t.id) === String(txId));
  if (idx < 0) return;

  const targetTx = state.budget.transactions[idx];
  const snapshotTx = JSON.parse(JSON.stringify(targetTx));
  const accountId = (state && (state.activeBudgetAccountId || state.primaryBudgetAccountId))
    ? String(state.activeBudgetAccountId || state.primaryBudgetAccountId)
    : null;

  // Rollback propre du compte épargne lié si présent
  if (targetTx.linkedSavings && typeof adjustAssetBalanceForSavings === 'function') {
    adjustAssetBalanceForSavings(
      targetTx.linkedSavings.pocheKey,
      targetTx.linkedSavings.assetId,
      -Number(targetTx.linkedSavings.amount || 0)
    );
  }

  state.budget.transactions.splice(idx, 1);
  if (typeof window.pfHaptic === 'function') window.pfHaptic([14, 22]);
  if (typeof saveState === 'function') saveState();
  if (typeof playFX === 'function') playFX('depense');
  if (typeof renderCurrentView === 'function') renderCurrentView();
  pfShowUndoDeleteToast(snapshotTx, idx, accountId);
}

function pfBindMobileJournalSwipes() {
  const slot = document.getElementById('min-journal-list-slot');
  if (!slot) return;
  const isFoyer = (typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive())
    || Boolean(state && state.meta && state.meta.isFoyerView);
  if (isFoyer || (typeof isMinimalMode === 'function' && isMinimalMode())) return;

  const rows = slot.querySelectorAll('button.min-tx-row[data-tx-id]');
  if (!rows.length) return;

  const RIGHT_THRESHOLD = 74;
  const LEFT_THRESHOLD = -95;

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
    bgRight.innerHTML = '<span>🗑️ Supprimer</span>';

    const content = document.createElement('div');
    content.className = 'pf-swipe-content';

    btn.parentNode.insertBefore(wrap, btn);
    content.appendChild(btn);
    wrap.appendChild(bgLeft);
    wrap.appendChild(bgRight);
    wrap.appendChild(content);

    let startX = 0, startY = 0, dx = 0;
    let tracking = false, lockedDir = null, moved = false;
    let armedRightHaptic = false, armedLeftHaptic = false;

    content.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      dx = 0;
      tracking = true;
      lockedDir = null;
      moved = false;
      armedRightHaptic = false;
      armedLeftHaptic = false;
      wrap.classList.remove('is-armed-right', 'is-armed-left', 'is-swiping-right', 'is-swiping-left');
      content.style.transition = 'none';
    }, { passive: true });

    content.addEventListener('touchmove', (e) => {
      if (!tracking || e.touches.length !== 1) return;
      const curX = e.touches[0].clientX;
      const curY = e.touches[0].clientY;
      const rawDx = curX - startX;
      const rawDy = curY - startY;

      if (!lockedDir) {
        if (Math.abs(rawDy) > 12 && Math.abs(rawDy) >= Math.abs(rawDx)) {
          tracking = false;
          content.style.transition = '';
          return;
        }
        if (Math.abs(rawDx) > 14 && Math.abs(rawDx) > Math.abs(rawDy) * 1.35) {
          lockedDir = rawDx > 0 ? 'right' : 'left';
          moved = true;
        } else {
          return;
        }
      }

      e.preventDefault();
      dx = Math.max(-132, Math.min(112, rawDx));
      content.style.transform = `translateX(${dx}px)`;

      wrap.classList.toggle('is-swiping-right', dx > 4);
      wrap.classList.toggle('is-swiping-left', dx < -4);

      const armedRight = dx >= RIGHT_THRESHOLD;
      const armedLeft = dx <= LEFT_THRESHOLD;
      wrap.classList.toggle('is-armed-right', armedRight);
      wrap.classList.toggle('is-armed-left', armedLeft);

      if (armedRight && !armedRightHaptic) {
        armedRightHaptic = true;
        if (typeof window.pfHaptic === 'function') window.pfHaptic(10);
      } else if (!armedRight) {
        armedRightHaptic = false;
      }

      if (armedLeft && !armedLeftHaptic) {
        armedLeftHaptic = true;
        if (typeof window.pfHaptic === 'function') window.pfHaptic([12, 18]);
      } else if (!armedLeft) {
        armedLeftHaptic = false;
      }
    }, { passive: false });

    content.addEventListener('touchend', () => {
      if (!tracking) return;
      tracking = false;
      content.style.transition = 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)';
      wrap.classList.remove('is-armed-right', 'is-armed-left');

      if (lockedDir && dx >= RIGHT_THRESHOLD) {
        content.style.transform = 'translateX(0px)';
        wrap.classList.remove('is-swiping-right', 'is-swiping-left');
        setTimeout(() => pfDuplicateMobileJournalTx(txId), 90);
      } else if (lockedDir && dx <= LEFT_THRESHOLD) {
        content.style.transform = 'translateX(-100%)';
        setTimeout(() => pfDeleteMobileJournalTx(txId), 140);
      } else {
        content.style.transform = 'translateX(0px)';
        wrap.classList.remove('is-swiping-right', 'is-swiping-left');
      }
    }, { passive: true });

    content.addEventListener('touchcancel', () => {
      tracking = false;
      lockedDir = null;
      content.style.transition = 'transform 0.2s ease';
      content.style.transform = 'translateX(0px)';
      wrap.classList.remove('is-armed-right', 'is-armed-left', 'is-swiping-right', 'is-swiping-left');
    }, { passive: true });

    btn.addEventListener('click', (e) => {
      if (moved) {
        e.preventDefault();
        e.stopImmediatePropagation();
        moved = false;
      }
    }, true);
  });
}


// ============================================================================
// PATRIFLOW v16.2.0 — SWIPE CONTEXTUEL SUR LES LIGNES D'ACTIFS (MOBILE)
//   - Comptes courants (budget dédié) : → 📊 Ouvrir Budget | ← 🕒 Historique
//   - Comptes courants (sans budget)  : → ➕ Opération     | ← 🕒 Historique
//   - Livrets Épargne & Précaution    : → ➕ Vers./Retrait | ← 🕒 Historique
//   - Investissements (PEA/CTO/Crypto/AV/Crowd…) :
//       → 📈 DCA / Renforcer express  | ← 🌐 Expo & TER
// ============================================================================
let pfQuickDcaCtx = null;

function pfEnsureQuickDcaModal() {
  let modal = document.getElementById('pf-quick-dca-modal');
  if (modal) return modal;
  modal = document.createElement('div');
  modal.id = 'pf-quick-dca-modal';
  modal.className = 'fixed inset-0 z-[10075] bg-slate-950/75 backdrop-blur-xs hidden items-center justify-center p-4';
  modal.addEventListener('click', (e) => {
    if (e.target === modal) window.pfCloseQuickDcaModal();
  });
  modal.innerHTML = `
    <div class="pf-card w-full max-w-md p-5 space-y-4 shadow-2xl border border-emerald-400/35">
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <h3 class="text-base font-display font-extrabold truncate">📈 Renforcer / DCA express</h3>
          <p id="pf-dca-subtitle" class="text-[11px] text-slate-500 dark:text-slate-400 truncate"></p>
        </div>
        <button type="button" onclick="window.pfCloseQuickDcaModal()" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">✕</button>
      </div>

      <form id="pf-quick-dca-form" class="space-y-3">
        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <label for="pf-dca-amount" class="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Montant investi (€)</label>
            <input type="number" id="pf-dca-amount" step="0.01" min="0.01" required placeholder="Ex : 150"
              oninput="window.pfSyncQuickDcaPreview('amount')"
              class="pf-input w-full px-3 py-2 text-sm font-bold rounded-xl" />
          </div>
          <div id="pf-dca-qty-wrap">
            <label for="pf-dca-qty" class="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">Parts ajoutées (+Qté)</label>
            <input type="number" id="pf-dca-qty" step="any" min="0" placeholder="Auto"
              oninput="window.pfSyncQuickDcaPreview('qty')"
              class="pf-input w-full px-3 py-2 text-sm font-bold rounded-xl" />
          </div>
        </div>

        <div id="pf-dca-unit-row" class="text-[11px] text-slate-500 dark:text-slate-400 px-1"></div>

        <div id="pf-dca-preview" class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25 grid grid-cols-2 gap-2 text-[11px]"></div>

        <div class="flex items-center justify-end gap-2 pt-1">
          <button type="button" onclick="window.pfCloseQuickDcaModal()" class="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Annuler</button>
          <button type="submit" class="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-emerald-500 to-blue-600 shadow-md active:scale-95 transition">
            📈 Valider le renforcement
          </button>
        </div>
      </form>
    </div>
  `;
  document.body.appendChild(modal);
  modal.querySelector('#pf-quick-dca-form').addEventListener('submit', (e) => {
    e.preventDefault();
    pfCommitQuickDca();
  });
  return modal;
}

window.pfCloseQuickDcaModal = function () {
  const modal = document.getElementById('pf-quick-dca-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
  pfQuickDcaCtx = null;
};

window.pfOpenQuickDcaModal = function (pocheKey, assetId) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  if (typeof isMinimalMode === 'function' && isMinimalMode()) return;
  if (!state || !state.patrimoine || !state.patrimoine[pocheKey]) return;
  const poche = state.patrimoine[pocheKey];
  const asset = (poche.actifs || []).find(a => String(a.id) === String(assetId));
  if (!asset) return;

  const modal = pfEnsureQuickDcaModal();
  const curPos = Number(asset.positions || 0);
  const curAct = Number(asset.actuel || 0);
  const curInv = Number(asset.investi || 0);
  const unitPrice = Number(asset.prixActuel || 0) > 0
    ? Number(asset.prixActuel)
    : (curPos > 0 && curAct > 0 ? curAct / curPos : 0);
  const hasMarketQty = Boolean(poche.typeMarche !== 'manuel' || curPos > 1 || (curPos > 0 && curPos !== 1));

  pfQuickDcaCtx = {
    pocheKey,
    assetId: String(asset.id),
    assetName: asset.nom || 'Actif',
    pocheName: poche.nom || pocheKey,
    curPos,
    curAct,
    curInv,
    unitPrice,
    hasMarketQty
  };

  const sub = document.getElementById('pf-dca-subtitle');
  if (sub) sub.textContent = `${asset.nom} · ${poche.nom}`;
  const amtEl = document.getElementById('pf-dca-amount');
  const qtyEl = document.getElementById('pf-dca-qty');
  const qtyWrap = document.getElementById('pf-dca-qty-wrap');
  const unitRow = document.getElementById('pf-dca-unit-row');

  if (amtEl) amtEl.value = '';
  if (qtyEl) qtyEl.value = '';
  if (qtyWrap) qtyWrap.classList.toggle('hidden', !hasMarketQty && unitPrice <= 0);
  if (unitRow) {
    const curPru = curPos > 0 && curInv > 0 ? curInv / curPos : 0;
    unitRow.textContent = unitPrice > 0
      ? `Cours actuel : ${formatEuro(unitPrice)}${curPru > 0 ? ` · PRU actuel : ${formatEuro(curPru)}` : ''}`
      : `Capital investi actuel : ${formatEuro(curInv)} · Valeur : ${formatEuro(curAct)}`;
  }

  window.pfSyncQuickDcaPreview('init');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  if (amtEl) setTimeout(() => amtEl.focus(), 120);
};

window.pfSyncQuickDcaPreview = function (sourceField) {
  if (!pfQuickDcaCtx) return;
  const amtEl = document.getElementById('pf-dca-amount');
  const qtyEl = document.getElementById('pf-dca-qty');
  const prevEl = document.getElementById('pf-dca-preview');
  if (!prevEl) return;

  let addAmt = Math.max(0, parseFloat(String(amtEl ? amtEl.value : '').replace(',', '.')) || 0);
  let addQty = Math.max(0, parseFloat(String(qtyEl ? qtyEl.value : '').replace(',', '.')) || 0);
  const up = pfQuickDcaCtx.unitPrice;

  if (sourceField === 'amount' && up > 0 && qtyEl) {
    addQty = addAmt > 0 ? Number((addAmt / up).toFixed(6)) : 0;
    qtyEl.value = addQty > 0 ? String(addQty) : '';
  } else if (sourceField === 'qty' && up > 0 && amtEl) {
    addAmt = addQty > 0 ? Number((addQty * up).toFixed(2)) : 0;
    amtEl.value = addAmt > 0 ? String(addAmt) : '';
  }

  const nextInv = Number((pfQuickDcaCtx.curInv + addAmt).toFixed(2));
  const nextPos = Number((pfQuickDcaCtx.curPos + addQty).toFixed(6));
  const nextAct = (up > 0 && addQty > 0 && pfQuickDcaCtx.curPos > 0)
    ? Number((nextPos * up).toFixed(2))
    : Number((pfQuickDcaCtx.curAct + addAmt).toFixed(2));
  const nextPru = nextPos > 0 ? nextInv / nextPos : 0;

  prevEl.innerHTML = `
    <div>
      <div class="opacity-70">Nouveau total investi</div>
      <div class="font-extrabold text-emerald-700 dark:text-emerald-300 pf-secret">${formatEuro(nextInv)}</div>
    </div>
    <div>
      <div class="opacity-70">Nouvelle valeur</div>
      <div class="font-extrabold pf-secret">${formatEuro(nextAct)}</div>
    </div>
    ${nextPos > 0 ? `
      <div>
        <div class="opacity-70">Nouvelle quantité</div>
        <div class="font-extrabold">${typeof formatQty === 'function' ? formatQty(nextPos) : nextPos}</div>
      </div>
      <div>
        <div class="opacity-70">Nouveau PRU</div>
        <div class="font-extrabold text-indigo-600 dark:text-indigo-300 pf-secret">${formatEuro(nextPru)}</div>
      </div>
    ` : ''}
  `;
};

function pfCommitQuickDca() {
  if (!pfQuickDcaCtx) return;
  const { pocheKey, assetId, unitPrice } = pfQuickDcaCtx;
  if (!state || !state.patrimoine || !state.patrimoine[pocheKey]) return;
  const asset = (state.patrimoine[pocheKey].actifs || []).find(a => String(a.id) === String(assetId));
  if (!asset) return;

  const amtEl = document.getElementById('pf-dca-amount');
  const qtyEl = document.getElementById('pf-dca-qty');
  const addAmt = Math.max(0, parseFloat(String(amtEl ? amtEl.value : '').replace(',', '.')) || 0);
  let addQty = Math.max(0, parseFloat(String(qtyEl ? qtyEl.value : '').replace(',', '.')) || 0);
  if (addAmt <= 0) {
    if (typeof showToast === 'function') showToast('Veuillez saisir un montant supérieur à 0 €.', 'warning');
    return;
  }
  if (addQty <= 0 && unitPrice > 0 && Number(asset.positions || 0) > 0) {
    addQty = Number((addAmt / unitPrice).toFixed(6));
  }

  asset.investi = Number(((Number(asset.investi) || 0) + addAmt).toFixed(2));
  if (addQty > 0) {
    asset.positions = Number(((Number(asset.positions) || 0) + addQty).toFixed(6));
    if (unitPrice > 0) {
      asset.actuel = Number((asset.positions * unitPrice).toFixed(2));
      asset.prixActuel = Number(unitPrice.toFixed(4));
    } else {
      asset.actuel = Number(((Number(asset.actuel) || 0) + addAmt).toFixed(2));
    }
  } else {
    asset.actuel = Number(((Number(asset.actuel) || 0) + addAmt).toFixed(2));
  }

  const assetName = asset.nom || 'Actif';
  window.pfCloseQuickDcaModal();
  if (typeof window.pfHaptic === 'function') window.pfHaptic([12, 20]);
  if (typeof saveState === 'function') saveState();
  if (typeof playFX === 'function') playFX('success');
  if (typeof renderCurrentView === 'function') renderCurrentView();
  if (typeof showToast === 'function') {
    showToast(`📈 +${formatEuro(addAmt)} ajoutés sur « ${assetName} » !`, 'success');
  }
}

function pfResolveAssetSwipeSpec(pocheKey, assetId) {
  if (!state || !state.patrimoine || !state.patrimoine[pocheKey]) return null;
  const poche = state.patrimoine[pocheKey];
  const asset = (poche.actifs || []).find(a => String(a.id) === String(assetId));
  if (!asset || asset._foyerPrivateChecking) return null;

  const isLiq = typeof isLiquidityPoche === 'function' && isLiquidityPoche(pocheKey, poche);

  if (pocheKey === 'compte_courant') {
    const primary = typeof window.pfMultiBudgetGetPrimaryAccount === 'function' ? window.pfMultiBudgetGetPrimaryAccount() : null;
    const isPrim = Boolean(asset.syncWithBudget === true || (primary && String(primary.id) === String(asset.id)));
    const hasDedicatedBudget = isPrim || asset.budgetEnabled !== false;

    if (hasDedicatedBudget) {
      return {
        rightLabel: '📊 Budget',
        rightTheme: 'budget',
        onRight: () => {
          if (typeof switchView === 'function') switchView('budget');
          if (typeof window.pfMultiBudgetSelectAccount === 'function') {
            window.pfMultiBudgetSelectAccount(asset.id);
          }
        },
        leftLabel: '🕒 Historique',
        leftTheme: 'history',
        onLeft: () => {
          if (typeof window.openAccountHistoryModal === 'function') {
            window.openAccountHistoryModal(pocheKey, asset.id);
          }
        }
      };
    }
    return {
      rightLabel: '➕ Opération',
      rightTheme: 'op',
      onRight: () => {
        if (typeof window.openAccountOpModal === 'function') {
          window.openAccountOpModal(pocheKey, asset.id);
        }
      },
      leftLabel: '🕒 Historique',
      leftTheme: 'history',
      onLeft: () => {
        if (typeof window.openAccountHistoryModal === 'function') {
          window.openAccountHistoryModal(pocheKey, asset.id);
        }
      }
    };
  }

  if (isLiq) {
    return {
      rightLabel: '➕ Vers./Retr.',
      rightTheme: 'op',
      onRight: () => {
        if (typeof window.openAccountOpModal === 'function') {
          window.openAccountOpModal(pocheKey, asset.id);
        }
      },
      leftLabel: '🕒 Historique',
      leftTheme: 'history',
      onLeft: () => {
        if (typeof window.openAccountHistoryModal === 'function') {
          window.openAccountHistoryModal(pocheKey, asset.id);
        }
      }
    };
  }

  // Enveloppes d'investissement (PEA, CTO, Crypto, AV, Crowdlending, Obligations…)
  return {
    rightLabel: '📈 DCA +',
    rightTheme: 'dca',
    onRight: () => {
      window.pfOpenQuickDcaModal(pocheKey, asset.id);
    },
    leftLabel: '🌐 Expo & TER',
    leftTheme: 'radar',
    onLeft: () => {
      if (typeof window.pfOpenDirectAssetExtraModal === 'function') {
        window.pfOpenDirectAssetExtraModal(pocheKey, asset.id);
      } else if (typeof editAsset === 'function') {
        editAsset(pocheKey, asset.id);
      }
    }
  };
}

function pfBindMobileAssetSwipes() {
  const slot = document.getElementById('min-wallet-list-slot');
  if (!slot) return;
  const isFoyer = (typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive())
    || Boolean(state && state.meta && state.meta.isFoyerView);
  if (isFoyer || (typeof isMinimalMode === 'function' && isMinimalMode())) return;

  const rows = slot.querySelectorAll('[data-drag-row="asset"][data-asset-poche][data-asset-id]');
  if (!rows.length) return;

  const THRESHOLD = 72;

  rows.forEach(row => {
    if (row.closest('.pf-asset-swipe-wrap')) return;
    const pocheKey = row.getAttribute('data-asset-poche');
    const assetId = row.getAttribute('data-asset-id');
    const spec = pfResolveAssetSwipeSpec(pocheKey, assetId);
    if (!spec) return;

    const wrap = document.createElement('div');
    wrap.className = 'pf-asset-swipe-wrap';

    const bgLeft = document.createElement('div');
    bgLeft.className = `pf-asset-swipe-bg-left is-theme-${spec.rightTheme}`;
    bgLeft.innerHTML = `<span class="truncate">${escMinHtml(spec.rightLabel)}</span>`;

    const bgRight = document.createElement('div');
    bgRight.className = `pf-asset-swipe-bg-right is-theme-${spec.leftTheme}`;
    bgRight.innerHTML = `<span class="truncate">${escMinHtml(spec.leftLabel)}</span>`;

    const content = document.createElement('div');
    content.className = 'pf-asset-swipe-content';

    row.parentNode.insertBefore(wrap, row);
    content.appendChild(row);
    wrap.appendChild(bgLeft);
    wrap.appendChild(bgRight);
    wrap.appendChild(content);

    let startX = 0, startY = 0, dx = 0;
    let tracking = false, lockedDir = null, moved = false;
    let armedRightHaptic = false, armedLeftHaptic = false;

    const resetSwipeVisuals = (animated) => {
      const tr = animated ? 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
      const wTr = animated ? 'width 0.2s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.16s ease' : 'none';
      content.style.transition = tr;
      content.style.transform = 'translateX(0px)';
      bgLeft.style.transition = wTr;
      bgLeft.style.width = '0px';
      bgRight.style.transition = wTr;
      bgRight.style.width = '0px';
      wrap.classList.remove('is-armed-right', 'is-armed-left', 'is-swiping-right', 'is-swiping-left');
    };

    content.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      // Ne jamais interférer avec la poignée de réorganisation verticale ni les boutons ronds + / 🕒
      if (e.target && e.target.closest && (e.target.closest('.min-drag-handle') || e.target.closest('.pf-acc-inline-actions'))) {
        tracking = false;
        return;
      }
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      dx = 0;
      tracking = true;
      lockedDir = null;
      moved = false;
      armedRightHaptic = false;
      armedLeftHaptic = false;
      resetSwipeVisuals(false);
    }, { passive: true });

    content.addEventListener('touchmove', (e) => {
      if (!tracking || e.touches.length !== 1) return;
      const curX = e.touches[0].clientX;
      const curY = e.touches[0].clientY;
      const rawDx = curX - startX;
      const rawDy = curY - startY;

      if (!lockedDir) {
        if (Math.abs(rawDy) > 12 && Math.abs(rawDy) >= Math.abs(rawDx)) {
          tracking = false;
          content.style.transition = '';
          return;
        }
        if (Math.abs(rawDx) > 15 && Math.abs(rawDx) > Math.abs(rawDy) * 1.35) {
          lockedDir = rawDx > 0 ? 'right' : 'left';
          moved = true;
        } else {
          return;
        }
      }

      e.preventDefault();
      dx = Math.max(-118, Math.min(118, rawDx));
      content.style.transform = `translateX(${dx}px)`;

      if (dx > 0) {
        bgLeft.style.width = `${Math.round(dx)}px`;
        bgRight.style.width = '0px';
      } else {
        bgRight.style.width = `${Math.round(-dx)}px`;
        bgLeft.style.width = '0px';
      }

      wrap.classList.toggle('is-swiping-right', dx > 4);
      wrap.classList.toggle('is-swiping-left', dx < -4);

      const armedRight = dx >= THRESHOLD;
      const armedLeft = dx <= -THRESHOLD;
      wrap.classList.toggle('is-armed-right', armedRight);
      wrap.classList.toggle('is-armed-left', armedLeft);

      if (armedRight && !armedRightHaptic) {
        armedRightHaptic = true;
        if (typeof window.pfHaptic === 'function') window.pfHaptic(10);
      } else if (!armedRight) {
        armedRightHaptic = false;
      }

      if (armedLeft && !armedLeftHaptic) {
        armedLeftHaptic = true;
        if (typeof window.pfHaptic === 'function') window.pfHaptic(10);
      } else if (!armedLeft) {
        armedLeftHaptic = false;
      }
    }, { passive: false });

    content.addEventListener('touchend', () => {
      if (!tracking) return;
      tracking = false;
      const finalDx = dx;
      const dir = lockedDir;
      resetSwipeVisuals(true);

      if (dir && finalDx >= THRESHOLD) {
        setTimeout(() => {
          if (typeof playFX === 'function') playFX('tab');
          spec.onRight();
        }, 90);
      } else if (dir && finalDx <= -THRESHOLD) {
        setTimeout(() => {
          if (typeof playFX === 'function') playFX('tab');
          spec.onLeft();
        }, 90);
      }
    }, { passive: true });

    content.addEventListener('touchcancel', () => {
      tracking = false;
      lockedDir = null;
      resetSwipeVisuals(true);
    }, { passive: true });

    // Empêcher l'ouverture accidentelle de editAsset juste après un swipe
    row.addEventListener('click', (e) => {
      if (moved) {
        e.preventDefault();
        e.stopImmediatePropagation();
        moved = false;
      }
    }, true);
  });
}
