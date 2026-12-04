/* ============================================================================
 * PatriFlow v10.1.0 — Moteur Mobile-First (Minimaliste & Simplifié Mobile)
 * - Mode Minimaliste : 3 onglets, 3 thèmes, Solde début mois (1er-11), Consultation pure
 * - Mode Simplifié   : 5 onglets (incl. Analyses 3D ludique & Quartier), 5 thèmes,
 *                      Édition patrimoine/budget fluide, Bilan 12 mois mobile
 * - Bloc Disque local (data/) intégré en direct dans le menu tiroir ≡
 * - Enveloppes Patrimoine repliées par défaut à l'initialisation
 * - Bottom Sheet tactile + Opération / Édition / Suppression
 * ============================================================================ */

const MINIMAL_THEMES = ['dark', 'lagoon', 'girly'];
const MOBILE_VIEW_TITLES = {
  dashboard: 'Accueil',
  budget: 'Budget',
  patrimoine: 'Patrimoine',
  analyses: 'Analyses & 3D',
  quartier: 'Mon Quartier'
};

let minimalJournalFilter = 'all'; // 'all' | 'depense' | 'revenu' | 'epargne'
let minimalOpenCats = new Set();
let minimalExpandedEnvelopes = new Set(); // REPLIÉES par défaut à l'initialisation !
let minimalSheetState = {
  editId: null,
  type: 'depense',
  categorie: '',
  confirmDelete: false,
  confirmTimer: null
};
let minimalSheetTouchStartY = null;

function isMobileShellMode() {
  return document.documentElement.classList.contains('minimal-mode')
    || document.documentElement.classList.contains('simplified-mode');
}

function escMinHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

function getMinimalEffectiveTheme() {
  if (state && state.meta) {
    if (MINIMAL_THEMES.includes(state.meta.minimalTheme)) return state.meta.minimalTheme;
    if (MINIMAL_THEMES.includes(state.meta.theme)) return state.meta.theme;
  }
  return 'dark';
}

function applyMinimalVisualTheme(theme) {
  const valid = MINIMAL_THEMES.includes(theme) ? theme : 'dark';
  const htmlEl = document.documentElement;
  htmlEl.classList.remove('dark', 'lagoon', 'jungle', 'fairground', 'girly');
  htmlEl.classList.add(valid);
  if (typeof updateThemeDropdownChecks === 'function') {
    updateThemeDropdownChecks(valid);
  }
  syncMinimalDrawerUI();
}

function selectMinimalTheme(theme) {
  const isMin = (typeof isMinimalMode === 'function') && isMinimalMode();
  if (isMin) {
    const valid = MINIMAL_THEMES.includes(theme) ? theme : 'dark';
    if (state && state.meta) {
      state.meta.minimalTheme = valid;
      saveState();
    }
    applyMinimalVisualTheme(valid);
    if (typeof playFX === 'function') playFX('tab');
    renderMobileShellActiveView();
    const labels = {
      dark: 'Thème Obscur activé',
      lagoon: 'Thème Lagoon activé 🌊',
      girly: 'Thème Girly activé 🌸'
    };
    if (typeof showToast === 'function') showToast(labels[valid] || 'Thème activé', 'info');
  } else {
    // En mode Simplifié : tous les 5 thèmes sont disponibles et appliqués normalement
    if (typeof selectThemeFromMenu === 'function') {
      selectThemeFromMenu(theme);
    }
    syncMinimalDrawerUI();
  }
}

function syncMinimalTopBar() {
  const isMin = (typeof isMinimalMode === 'function') && isMinimalMode();
  const titleEl = document.getElementById('minimal-top-title');
  if (titleEl) {
    if (currentView === 'patrimoine') {
      titleEl.textContent = isMin ? 'Patrimoine' : 'Actifs';
    } else {
      titleEl.textContent = MOBILE_VIEW_TITLES[currentView] || 'PatriFlow';
    }
  }
  const badgeEl = document.getElementById('minimal-top-mode-badge');
  if (badgeEl) {
    badgeEl.textContent = isMin ? 'Minimaliste' : 'Simplifié';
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

function syncMinimalDiskSyncUI(lastSavedTime = null) {
  const badgeEl = document.getElementById('min-disk-sync-badge');
  const dotEl = document.getElementById('min-disk-sync-dot');
  const labelEl = document.getElementById('min-disk-sync-label');
  const fileEl = document.getElementById('min-disk-sync-file');
  const btnLabelEl = document.getElementById('min-btn-link-disk-label');
  const linkBtn = document.getElementById('min-btn-link-disk');

  if (fileEl && state && state.meta) {
    fileEl.textContent = state.meta.fileName || (typeof buildProfileFileName === 'function' ? buildProfileFileName(state.meta.profilNom) : 'data.json');
  }
  if (!badgeEl || !dotEl || !labelEl || !btnLabelEl) return;

  if (typeof diskDirHandle !== 'undefined' && diskDirHandle) {
    badgeEl.className = 'inline-flex items-center gap-1.5 text-emerald-500 font-bold text-[11px]';
    dotEl.className = 'w-2 h-2 rounded-full bg-emerald-500 animate-pulse';
    labelEl.textContent = lastSavedTime ? `Écrit · ${lastSavedTime}` : 'Synchronisé';
    btnLabelEl.textContent = `Dossier : ${diskDirHandle.name}/`;
    if (linkBtn) linkBtn.classList.remove('opacity-75');
  } else if (typeof rememberedDirHandle !== 'undefined' && rememberedDirHandle) {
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
}

function syncMinimalDrawerUI() {
  const isMin = (typeof isMinimalMode === 'function') && isMinimalMode();
  const nameEl = document.getElementById('minimal-drawer-profile-name');
  if (nameEl && state && state.meta) {
    const displayName = (state.meta.prenom || state.meta.nom || state.meta.profilNom)
      ? formatDisplayFullName(state.meta)
      : 'Espace vierge';
    nameEl.textContent = displayName;
  }
  const lockEl = document.getElementById('minimal-drawer-profile-lock');
  if (lockEl) {
    const hasPwd = Boolean(state && state.meta && state.meta.password);
    lockEl.setAttribute('data-lucide', hasPwd ? 'lock' : 'unlock');
  }

  const activeMode = (typeof getUiMode === 'function') ? getUiMode() : 'simplified';
  document.querySelectorAll('.min-mode-btn').forEach(btn => {
    const isAct = btn.dataset.uiMode === activeMode;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
  });

  // Thèmes : 3 en Minimaliste, 5 en Simplifié
  const themeHeading = document.getElementById('min-drawer-theme-heading');
  if (themeHeading) {
    themeHeading.textContent = isMin ? 'Thème (Minimaliste)' : 'Thème visuel';
  }
  const activeTheme = isMin
    ? getMinimalEffectiveTheme()
    : ((typeof getCurrentTheme === 'function') ? getCurrentTheme() : 'dark');

  document.querySelectorAll('.min-theme-btn').forEach(btn => {
    const t = btn.dataset.minTheme;
    const extraOnly = btn.dataset.extraTheme === 'true';
    btn.classList.toggle('hidden', isMin && extraOnly);
    const isAct = t === activeTheme;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
  });

  // Outils supplémentaires en Simplifié (Visite guidée & Nouveau profil)
  const simExtras = document.getElementById('min-drawer-sim-extras');
  if (simExtras) {
    simExtras.classList.toggle('hidden', isMin);
  }

  syncMinimalDiskSyncUI();
}

function openMinimalDrawer() {
  syncMinimalDrawerUI();
  const drawer = document.getElementById('minimal-drawer');
  if (!drawer) return;
  drawer.classList.remove('hidden');
  requestAnimationFrame(() => drawer.classList.add('open'));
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
      <div class="min-kpi-card">
        <div class="min-kpi-head">
          <span class="min-kpi-dot bg-emerald-500"></span>
          <span class="min-kpi-label">Revenus</span>
        </div>
        <div class="min-kpi-value text-emerald-500 pf-secret">${formatEuro(bStats.revenus)}</div>
        <div class="min-kpi-sub pf-secret">Prévu ${formatEuroRound(bStats.totalRevenusAttendus)}</div>
      </div>

      <div class="min-kpi-card">
        <div class="min-kpi-head">
          <span class="min-kpi-dot bg-rose-500"></span>
          <span class="min-kpi-label">Dépenses</span>
        </div>
        <div class="min-kpi-value text-rose-500 pf-secret">${formatEuro(bStats.depenses)}</div>
        <div class="min-kpi-sub pf-secret">Prévu ${formatEuroRound(bStats.totalDepensesAttendues)}</div>
        <div class="min-micro-track"><div class="min-micro-fill ${depPct > 100 ? 'bg-rose-500' : 'bg-rose-400/80'}" style="width:${depPct.toFixed(0)}%"></div></div>
      </div>

      <div class="min-kpi-card">
        <div class="min-kpi-head">
          <span class="min-kpi-dot bg-violet-500"></span>
          <span class="min-kpi-label">Épargne</span>
        </div>
        <div class="min-kpi-value text-violet-500 pf-secret">${formatEuro(bStats.epargne)}</div>
        <div class="min-kpi-sub pf-secret">Objectif ${formatEuroRound(bStats.epargneAttendue)}</div>
        <div class="min-micro-track"><div class="min-micro-fill bg-violet-500" style="width:${epPct.toFixed(0)}%"></div></div>
      </div>

      <div class="min-kpi-card">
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

function buildMinimalTxRowHtml(tx) {
  const isSav = isSavingsTx(tx);
  const isRev = tx.type === 'revenu';
  const sign = isRev ? '+' : '-';
  const amtCls = isRev ? 'text-emerald-500' : (isSav ? 'text-violet-500' : 'text-rose-500');
  const iconName = isRev ? 'arrow-down-left' : (isSav ? 'piggy-bank' : 'arrow-up-right');
  const iconWrapCls = isRev
    ? 'bg-emerald-500/12 text-emerald-500'
    : (isSav ? 'bg-violet-500/12 text-violet-500' : 'bg-rose-500/12 text-rose-500');
  const noteText = tx.note ? ` · ${escMinHtml(tx.note)}` : '';

  return `
    <button type="button" onclick="openMinimalTxSheetById('${escMinHtml(tx.id)}')" class="min-tx-row">
      <span class="min-tx-icon ${iconWrapCls}">
        <i data-lucide="${iconName}" class="w-4 h-4"></i>
      </span>
      <span class="min-w-0 flex-1 text-left">
        <span class="block text-xs font-bold truncate min-text-main">${escMinHtml(tx.categorie || 'Opération')}</span>
        <span class="block text-[11px] truncate min-text-muted">${formatShortDateFr(tx.date)}${noteText}</span>
      </span>
      <span class="text-xs font-extrabold whitespace-nowrap pf-secret ${amtCls}">${sign}${formatEuro(tx.montant)}</span>
    </button>
  `;
}

// ============================================================================
// RENDU VUE 1 : ACCUEIL MOBILE (MINIMALISTE & SIMPLIFIÉ)
// ============================================================================
function renderMinimalDashboard(pStats, bStats, immoStats, displayedTotal) {
  const shell = document.getElementById('minimal-dashboard-shell');
  if (!shell) return;

  const isMin = (typeof isMinimalMode === 'function') && isMinimalMode();
  const patTotal = (typeof displayedTotal === 'number') ? displayedTotal : (pStats ? pStats.totalActuel : 0);
  const pv = pStats ? pStats.totalPlusValue : 0;
  const pvPct = pStats ? pStats.totalPerfPct : 0;
  const isPos = pv >= 0;
  const activePochesCount = pStats ? Object.values(pStats.poches).filter(p => p.actuel > 0).length : 0;
  const totalAssetsCount = pStats ? Object.values(pStats.poches).reduce((s, p) => s + (p.actifs || []).length, 0) : 0;

  const recentTxs = [...(bStats.txs || [])]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || Number(b.id) - Number(a.id))
    .slice(0, 5);

  const alertHtml = buildMinimalNegativeAlertHtml(bStats);

  // Actions principales : 1 gros bouton en Minimaliste ; 2 boutons propres (+ Opération & + Actif) en Simplifié
  const ctaHtml = isMin
    ? `
      <button type="button" onclick="openMinimalTxSheet('depense')" class="min-primary-cta">
        <i data-lucide="plus" class="w-5 h-5"></i>
        <span>Nouvelle opération</span>
      </button>
    `
    : `
      <div class="grid grid-cols-2 gap-2.5">
        <button type="button" onclick="openMinimalTxSheet('depense')" class="min-primary-cta">
          <i data-lucide="plus" class="w-4 h-4"></i>
          <span>Opération</span>
        </button>
        <button type="button" onclick="openAssetModal()" class="min-secondary-cta">
          <i data-lucide="briefcase" class="w-4 h-4"></i>
          <span>+ Actif</span>
        </button>
      </div>
    `;

  // Carte raccourci ludique 3D uniquement en mode Simplifié (ultra compacte)
  const sim3dShortcutsHtml = !isMin
    ? `
      <div class="grid grid-cols-2 gap-2.5">
        <button type="button" onclick="switchView('analyses')" class="pf-card min-card p-3.5 flex items-center gap-2.5 text-left active:scale-[0.98] transition">
          <span class="w-9 h-9 rounded-xl bg-gradient-to-br from-fuchsia-500 to-indigo-600 text-white flex items-center justify-center text-base shrink-0 shadow-xs">✨</span>
          <span class="min-w-0">
            <span class="block text-xs font-display font-extrabold truncate min-text-main">Univers 3D</span>
            <span class="block text-[10px] truncate min-text-muted">6 vues ludiques</span>
          </span>
        </button>
        <button type="button" onclick="switchView('quartier')" class="pf-card min-card p-3.5 flex items-center gap-2.5 text-left active:scale-[0.98] transition">
          <span class="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center text-base shrink-0 shadow-xs">🏝️</span>
          <span class="min-w-0">
            <span class="block text-xs font-display font-extrabold truncate min-text-main">Mon Quartier</span>
            <span class="block text-[10px] truncate min-text-muted">Ville côtière 3D</span>
          </span>
        </button>
      </div>
    `
    : '';

  shell.innerHTML = `
    <!-- Carte Patrimoine Total compacte -->
    <div class="pf-hero-card min-hero-card p-5 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-bold uppercase tracking-wider text-white/80">Patrimoine total</span>
        <button type="button" onclick="syncMarketPrices()" title="Actualiser les cours financiers"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white transition active:scale-95">
          <i data-lucide="refresh-cw" class="w-3 h-3 sync-spin-target"></i>
          <span>Cours</span>
        </button>
      </div>
      <div class="text-3xl font-display font-extrabold tracking-tight text-white pf-secret">${formatEuro(patTotal)}</div>
      <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white pf-secret">
          ${isPos ? '+' : ''}${formatEuro(pv)} (${formatPct(pvPct)})
        </span>
        <span class="text-[11px] font-semibold text-white/75">${activePochesCount} env. · ${totalAssetsCount} actifs</span>
      </div>
    </div>

    ${alertHtml}

    <!-- Mois en cours : Grille 2x2 Attendu / Réalisé -->
    <div class="space-y-2.5">
      <div class="flex items-center justify-between px-0.5">
        <div>
          <h2 class="text-sm font-display font-extrabold min-text-main">Mois en cours</h2>
          <span class="text-[11px] font-medium min-text-muted">${escMinHtml(formatMonthLabel(selectedMonth))}</span>
        </div>
        <button type="button" onclick="switchView('budget')" class="inline-flex items-center gap-1 text-xs font-bold text-blue-500 hover:opacity-80 transition">
          <span>Budget</span>
          <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
        </button>
      </div>
      ${buildMinimalKpiGridHtml(bStats)}
    </div>

    ${ctaHtml}

    ${sim3dShortcutsHtml}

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
}

// ============================================================================
// RENDU VUE 2 : BUDGET MOBILE (MINIMALISTE & SIMPLIFIÉ)
// ============================================================================
function isMinimalStartBalanceWindowOpen() {
  const now = new Date();
  const realMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return (selectedMonth === realMonthStr) && (now.getDate() <= 11);
}

function onMinimalStartBalanceInput(valStr) {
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

function jumpToMonthFromAnnual(mStr) {
  selectedMonth = mStr;
  const mi = document.getElementById('global-month-picker');
  if (mi) mi.value = selectedMonth;
  budgetViewMode = 'month';
  if (typeof playFX === 'function') playFX('tab');
  renderBudget();
  lucide.createIcons();
}

function buildMobileAnnualBudgetHtml() {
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
    const hasActivity = st.revenus > 0 || st.depenses > 0 || st.epargne > 0;
    rows.push({ mStr, label: monthNames[m - 1], rev: st.revenus, dep: st.depenses, ep: st.epargne, flux, hasActivity });
  }
  const totFlux = totRev - totDep - totEp;
  const tauxAnnuel = totRev > 0 ? (totEp / totRev) * 100 : 0;

  return `
    <div class="grid grid-cols-2 gap-2.5">
      <div class="min-kpi-card">
        <div class="min-kpi-head"><span class="min-kpi-dot bg-emerald-500"></span><span class="min-kpi-label">Revenus ${year}</span></div>
        <div class="min-kpi-value text-emerald-500 pf-secret">${formatEuroRound(totRev)}</div>
        <div class="min-kpi-sub pf-secret">Moy. ${formatEuroRound(totRev / 12)}/m</div>
      </div>
      <div class="min-kpi-card">
        <div class="min-kpi-head"><span class="min-kpi-dot bg-rose-500"></span><span class="min-kpi-label">Dépenses ${year}</span></div>
        <div class="min-kpi-value text-rose-500 pf-secret">${formatEuroRound(totDep)}</div>
        <div class="min-kpi-sub pf-secret">Moy. ${formatEuroRound(totDep / 12)}/m</div>
      </div>
      <div class="min-kpi-card">
        <div class="min-kpi-head"><span class="min-kpi-dot bg-violet-500"></span><span class="min-kpi-label">Épargne ${year}</span></div>
        <div class="min-kpi-value text-violet-500 pf-secret">${formatEuroRound(totEp)}</div>
        <div class="min-kpi-sub">Taux ${tauxAnnuel.toFixed(1).replace('.', ',')} %</div>
      </div>
      <div class="min-kpi-card">
        <div class="min-kpi-head"><span class="min-kpi-dot ${totFlux >= 0 ? 'bg-sky-500' : 'bg-rose-500'}"></span><span class="min-kpi-label">Flux net ${year}</span></div>
        <div class="min-kpi-value ${totFlux >= 0 ? 'text-sky-500' : 'text-rose-500'} pf-secret">${totFlux >= 0 ? '+' : ''}${formatEuroRound(totFlux)}</div>
        <div class="min-kpi-sub">Bilan 12 mois</div>
      </div>
    </div>

    <div class="pf-card min-card p-4 space-y-2">
      <div class="flex items-center justify-between">
        <h3 class="text-xs font-display font-extrabold uppercase tracking-wider min-text-muted">Mois par mois (${year})</h3>
        <span class="text-[10px] font-semibold min-text-muted">Toucher pour ouvrir</span>
      </div>
      <div class="divide-y min-divide">
        ${rows.map(r => `
          <button type="button" onclick="jumpToMonthFromAnnual('${r.mStr}')" class="w-full py-2.5 flex items-center justify-between gap-2 text-left active:opacity-70 transition ${r.hasActivity ? '' : 'opacity-50'}">
            <div class="min-w-0">
              <div class="text-xs font-bold min-text-main flex items-center gap-1.5">
                <span>${r.label}</span>
                ${r.mStr === selectedMonth ? `<span class="w-1.5 h-1.5 rounded-full bg-blue-500"></span>` : ''}
              </div>
              <div class="text-[10px] min-text-muted pf-secret">+${formatEuroRound(r.rev)} · -${formatEuroRound(r.dep)} · Ép. ${formatEuroRound(r.ep)}</div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="text-xs font-extrabold pf-secret ${r.flux >= 0 ? 'text-emerald-500' : 'text-rose-500'}">${r.flux >= 0 ? '+' : ''}${formatEuroRound(r.flux)}</span>
              <i data-lucide="chevron-right" class="w-3.5 h-3.5 min-text-muted"></i>
            </div>
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

function renderMinimalBudget() {
  const shell = document.getElementById('minimal-budget-shell');
  if (!shell) return;

  const isMin = (typeof isMinimalMode === 'function') && isMinimalMode();
  const isYearMode = !isMin && (typeof budgetViewMode !== 'undefined' && budgetViewMode === 'year');

  // Barre supérieure : < Mois > + (+ Opération) [+ bouton ⚙️ en Simplifié]
  const topBarHtml = `
    <div class="flex items-center justify-between gap-2">
      <div class="min-month-pill">
        <button type="button" onclick="shiftSelectedMonth(-1)" aria-label="Mois précédent" class="min-month-nav-btn">
          <i data-lucide="chevron-left" class="w-4 h-4"></i>
        </button>
        <span class="text-xs font-display font-extrabold px-1 min-text-main whitespace-nowrap">${escMinHtml(formatMonthLabel(selectedMonth))}</span>
        <button type="button" onclick="shiftSelectedMonth(1)" aria-label="Mois suivant" class="min-month-nav-btn">
          <i data-lucide="chevron-right" class="w-4 h-4"></i>
        </button>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        ${!isMin ? `
          <button type="button" onclick="openCatModal()" title="Gérer catégories et budgets attendus" class="min-icon-btn">
            <i data-lucide="sliders-horizontal" class="w-4 h-4"></i>
          </button>
        ` : ''}
        <button type="button" onclick="openMinimalTxSheet('depense')" class="min-inline-add-btn">
          <i data-lucide="plus" class="w-4 h-4"></i>
          <span>Opération</span>
        </button>
      </div>
    </div>
  `;

  // Switch Mois / 12 mois uniquement en Simplifié
  const periodSwitchHtml = !isMin
    ? `
      <div class="grid grid-cols-2 gap-1 p-1 rounded-2xl min-soft-box">
        <button type="button" onclick="setBudgetViewMode('month')" class="min-period-btn ${!isYearMode ? 'active' : ''}">Mois en cours</button>
        <button type="button" onclick="setBudgetViewMode('year')" class="min-period-btn ${isYearMode ? 'active' : ''}">Bilan 12 mois</button>
      </div>
    `
    : '';

  if (isYearMode) {
    shell.innerHTML = `${topBarHtml}${periodSwitchHtml}${buildMobileAnnualBudgetHtml()}`;
    return;
  }

  const b = getBudgetStats(selectedMonth);
  // Minimaliste : modifiable du 1er au 11 inclus du mois en cours uniquement ; Simplifié : toujours modifiable
  const canEditStartBal = isMin ? isMinimalStartBalanceWindowOpen() : true;
  const startVal = b.soldeDebut ? b.soldeDebut : '';

  const savRealPct = Math.max(0, Math.min(100, b.tauxEpargneEnCours || 0));
  const savTargetPct = Math.max(0, b.tauxEpargneAttendu || 0);

  const allDepCats = (state.budget.categoriesDepenses || []).filter(c => c !== 'Épargne');
  Object.keys(b.parCatDepense || {}).forEach(c => {
    if (c !== 'Épargne' && !allDepCats.includes(c)) allDepCats.push(c);
  });

  const activePostes = allDepCats
    .map(cat => {
      const spent = Number((b.parCatDepense && b.parCatDepense[cat]) || 0);
      const expected = Number((b.expected && b.expected.depenses && b.expected.depenses[cat]) || 0);
      const txs = (b.txs || [])
        .filter(t => !t.isNeutral && t.type === 'depense' && !isSavingsTx(t) && t.categorie === cat)
        .sort((a, z) => String(z.date).localeCompare(String(a.date)) || Number(z.id) - Number(a.id));
      return { cat, spent, expected, txs };
    })
    .filter(p => p.spent > 0 || p.expected > 0);

  const postesHtml = activePostes.length > 0
    ? activePostes.map(p => {
        const isOpen = minimalOpenCats.has(p.cat);
        const encCat = encodeURIComponent(p.cat);
        const pct = p.expected > 0 ? Math.min(100, (p.spent / p.expected) * 100) : (p.spent > 0 ? 100 : 0);
        const isOver = p.expected > 0 && p.spent > p.expected;
        const barColor = isOver ? 'bg-rose-500' : (pct >= 85 ? 'bg-amber-400' : 'bg-blue-500');
        const rightMeta = p.expected > 0
          ? `<span class="font-extrabold pf-secret ${isOver ? 'text-rose-500' : 'min-text-main'}">${formatEuroRound(p.spent)}</span><span class="min-text-muted pf-secret"> / ${formatEuroRound(p.expected)}</span>`
          : `<span class="font-extrabold pf-secret min-text-main">${formatEuroRound(p.spent)}</span>`;

        const simStatusPill = (!isMin && isOver)
          ? `<span class="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-500">Dépassé</span>`
          : '';

        const detailHtml = isOpen
          ? `<div class="min-poste-detail">
               ${p.txs.length > 0
                 ? `<div class="divide-y min-divide">${p.txs.map(buildMinimalTxRowHtml).join('')}</div>`
                 : `<p class="py-2.5 text-center text-[11px] min-text-muted">Aucune dépense enregistrée sur ce poste.</p>`
               }
               <button type="button" onclick="openMinimalTxSheet('depense', '${encCat}')" class="min-poste-add-btn">
                 <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                 <span>Ajouter dans ${escMinHtml(p.cat)}</span>
               </button>
             </div>`
          : '';

        return `
          <div class="min-poste-item ${isOpen ? 'open' : ''}">
            <button type="button" onclick="toggleMinimalCategory('${encCat}')" class="min-poste-trigger" aria-expanded="${isOpen ? 'true' : 'false'}">
              <div class="flex items-center justify-between gap-2 w-full">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="text-xs font-bold truncate min-text-main">${escMinHtml(p.cat)}</span>
                  ${p.txs.length > 0 ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-full min-badge-soft">${p.txs.length}</span>` : ''}
                  ${simStatusPill}
                </div>
                <div class="flex items-center gap-1.5 shrink-0 text-xs">
                  <span>${rightMeta}</span>
                  <i data-lucide="chevron-down" class="w-3.5 h-3.5 min-text-muted transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}"></i>
                </div>
              </div>
              <div class="min-poste-track">
                <div class="min-poste-fill ${barColor}" style="width:${pct.toFixed(0)}%"></div>
              </div>
            </button>
            ${detailHtml}
          </div>
        `;
      }).join('')
    : `<p class="py-4 text-center text-xs min-text-muted">Aucun poste budgété ou dépensé sur ce mois.</p>`;

  const filteredTxs = (b.txs || [])
    .filter(t => {
      if (minimalJournalFilter === 'revenu') return t.type === 'revenu';
      if (minimalJournalFilter === 'epargne') return isSavingsTx(t);
      if (minimalJournalFilter === 'depense') return t.type === 'depense' && !isSavingsTx(t);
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
            <div class="text-[10px] min-text-muted leading-tight">${isMin ? "Modifiable jusqu'au 11" : 'Compte courant'}</div>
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

  shell.innerHTML = `
    ${topBarHtml}
    ${periodSwitchHtml}
    ${startBalHtml}

    <!-- Alerte unique autorisée : Rouge (actuel < 0) ou Orange (prévisionnel < 0) -->
    <div id="min-budget-alert-slot">${buildMinimalNegativeAlertHtml(b)}</div>

    <!-- Grille 2x2 Attendu / Réalisé -->
    <div id="min-budget-kpi-slot">${buildMinimalKpiGridHtml(b)}</div>

    <!-- Fine barre Taux d'épargne -->
    <div class="pf-card min-card px-4 py-3 space-y-1.5">
      <div class="flex items-center justify-between text-xs">
        <span class="font-bold min-text-main">Taux d'épargne</span>
        <span class="font-extrabold text-violet-500">
          ${(b.tauxEpargneEnCours || 0).toFixed(1).replace('.', ',')} %
          <span class="text-[11px] font-semibold min-text-muted">(obj. ${savTargetPct.toFixed(0)} %)</span>
        </span>
      </div>
      <div class="min-poste-track">
        <div class="min-poste-fill bg-gradient-to-r from-violet-500 to-fuchsia-500" style="width:${savRealPct.toFixed(0)}%"></div>
      </div>
    </div>

    <!-- Poste par poste (Repliable pour voir le détail) -->
    <div class="pf-card min-card p-4 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-xs font-display font-extrabold uppercase tracking-wider min-text-muted">Poste par poste</h3>
        <span class="text-[11px] font-bold min-text-muted pf-secret">${formatEuroRound(b.depenses)} / ${formatEuroRound(b.totalDepensesAttendues)}</span>
      </div>
      <div class="space-y-1.5">${postesHtml}</div>
    </div>

    <!-- Journal des opérations (Cliquable pour modifier/supprimer) -->
    <div class="pf-card min-card p-4 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-xs font-display font-extrabold uppercase tracking-wider min-text-muted">Journal</h3>
        <span class="text-[11px] font-semibold min-text-muted">${filteredTxs.length} op.</span>
      </div>
      <div class="min-filter-row">
        ${filterPills.map(fp => `
          <button type="button" onclick="setMinimalJournalFilter('${fp.id}')" class="min-filter-pill ${minimalJournalFilter === fp.id ? 'active' : ''}">
            ${fp.label}
          </button>
        `).join('')}
      </div>
      ${filteredTxs.length > 0
        ? `<div class="divide-y min-divide">${filteredTxs.map(buildMinimalTxRowHtml).join('')}</div>`
        : `<p class="py-5 text-center text-xs min-text-muted">Aucune opération pour ce filtre.</p>`
      }
    </div>
  `;
}

// ============================================================================
// RENDU VUE 3 : PATRIMOINE MOBILE (ENVELOPPES REPLIÉES PAR DÉFAUT)
// - Minimaliste : Consultation pure + Actualiser les cours
// - Simplifié   : + Actif + Tap sur une ligne pour éditer/supprimer l'actif
// ============================================================================
function toggleMinimalEnvelope(key) {
  if (minimalExpandedEnvelopes.has(key)) minimalExpandedEnvelopes.delete(key);
  else minimalExpandedEnvelopes.add(key);
  renderMinimalPatrimoine();
  lucide.createIcons();
}

function renderMinimalPatrimoine() {
  const shell = document.getElementById('minimal-patrimoine-shell');
  if (!shell) return;

  const isMin = (typeof isMinimalMode === 'function') && isMinimalMode();
  const pStats = getPatrimoineStats();
  const isPos = pStats.totalPlusValue >= 0;
  const lastSync = (state && state.meta && state.meta.derniereSyncMarche)
    ? `Dernière actualisation : ${state.meta.derniereSyncMarche}`
    : 'Cours non actualisés récemment';

  const orderedPoches = getOrderedPocheKeys(pStats.poches)
    .map(k => pStats.poches[k])
    .filter(p => p && ((p.actifs && p.actifs.length > 0) || p.actuel > 0));

  const envelopesHtml = orderedPoches.length > 0
    ? orderedPoches.map(p => {
        const isExpanded = minimalExpandedEnvelopes.has(p.key);
        const assets = [...(p.actifs || [])].sort((a, b) => Number(b.actuel || 0) - Number(a.actuel || 0));
        const showPochePerf = p.isInvestment && p.investi > 0;
        const pochePerfCls = p.plusValue >= 0 ? 'text-emerald-500' : 'text-rose-500';
        const safePocheKey = escMinHtml(p.key);

        const rowsHtml = isExpanded
          ? `<div class="divide-y min-divide pt-1.5 mt-2 border-t min-border">
               ${assets.map(a => {
                 const aAct = Number(a.actuel || 0);
                 const aInv = Number(a.investi || 0);
                 const aPv = aAct - aInv;
                 const aPct = aInv > 0 ? (aPv / aInv) * 100 : 0;
                 const showPerf = p.isInvestment && aInv > 0;
                 const syncDot = a.lastSyncStatus === 'ok'
                   ? `<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" title="Cours synchronisé (${escMinHtml(a.lastSyncAt || '')})"></span>`
                   : (a.lastSyncStatus === 'error'
                     ? `<span class="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" title="Échec de synchronisation"></span>`
                     : '');
                 const subParts = [];
                 if (a.ticker) subParts.push(escMinHtml(a.ticker));
                 if (Number(a.positions) > 0 && p.isInvestment) subParts.push(`Qté ${formatQty(a.positions)}`);
                 const subText = subParts.join(' · ');

                 const innerHtml = `
                   <div class="min-w-0 flex-1 text-left">
                     <div class="flex items-center gap-1.5 min-w-0">
                       ${syncDot}
                       <span class="text-xs font-bold truncate min-text-main">${escMinHtml(a.nom)}</span>
                     </div>
                     ${subText ? `<div class="text-[10px] min-text-muted truncate mt-0.5">${subText}</div>` : ''}
                   </div>
                   <div class="text-right shrink-0 flex items-center gap-1.5">
                     <div>
                       <div class="text-xs font-extrabold min-text-main pf-secret">${formatEuro(aAct)}</div>
                       ${showPerf
                         ? `<div class="text-[10px] font-bold pf-secret ${aPv >= 0 ? 'text-emerald-500' : 'text-rose-500'}">${formatPct(aPct)}</div>`
                         : ''
                       }
                     </div>
                     ${!isMin ? `<i data-lucide="chevron-right" class="w-3.5 h-3.5 min-text-muted opacity-60"></i>` : ''}
                   </div>
                 `;

                 // Minimaliste = lecture pure ; Simplifié = tap pour éditer/supprimer l'actif
                 if (isMin) {
                   return `<div class="py-2.5 flex items-center justify-between gap-3">${innerHtml}</div>`;
                 }
                 return `
                   <button type="button" onclick="editAsset('${safePocheKey}', ${JSON.stringify(a.id).replace(/"/g, '&quot;')})"
                     class="w-full py-2.5 flex items-center justify-between gap-3 active:opacity-65 transition">
                     ${innerHtml}
                   </button>
                 `;
               }).join('')}
               ${!isMin ? `
                 <button type="button" onclick="openAssetModal('${safePocheKey}')" class="min-poste-add-btn">
                   <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                   <span>Ajouter dans ${escMinHtml(p.nom)}</span>
                 </button>
               ` : ''}
             </div>`
          : '';

        return `
          <div class="pf-card min-card px-4 py-3.5">
            <button type="button" onclick="toggleMinimalEnvelope('${safePocheKey}')" class="w-full flex items-center justify-between gap-2 text-left" aria-expanded="${isExpanded ? 'true' : 'false'}">
              <div class="flex items-center gap-2 min-w-0">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${escMinHtml(p.couleur || '#3B82F6')}"></span>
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
    : `<div class="pf-card min-card p-6 text-center text-xs min-text-muted">Aucun compte ou actif enregistré.${!isMin ? ' Touchez « + Actif » pour commencer.' : ''}</div>`;

  const heroActionsHtml = isMin
    ? `
      <button type="button" onclick="syncMarketPrices()" class="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-extrabold backdrop-blur-xs transition active:scale-[0.99]">
        <i data-lucide="refresh-cw" class="w-4 h-4 sync-spin-target"></i>
        <span>Actualiser les cours</span>
      </button>
    `
    : `
      <div class="grid grid-cols-2 gap-2">
        <button type="button" onclick="syncMarketPrices()" class="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-extrabold backdrop-blur-xs transition active:scale-[0.98]">
          <i data-lucide="refresh-cw" class="w-3.5 h-3.5 sync-spin-target"></i>
          <span>Cours</span>
        </button>
        <button type="button" onclick="openAssetModal()" class="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-white text-slate-900 text-xs font-extrabold shadow-sm transition active:scale-[0.98]">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i>
          <span>+ Actif</span>
        </button>
      </div>
    `;

  const yieldBadgeHtml = !isMin && pStats.globalExpectedAnnualGain > 0
    ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15 text-white/95 pf-secret">~${pStats.globalExpectedRate.toFixed(1).replace('.', ',')} %/an</span>`
    : (isMin
      ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15 text-white/90"><i data-lucide="eye" class="w-3 h-3"></i> Consultation</span>`
      : '');

  shell.innerHTML = `
    <!-- Carte Résumé Patrimoine -->
    <div class="pf-hero-card min-hero-card p-5 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-bold uppercase tracking-wider text-white/80">Patrimoine total</span>
        ${yieldBadgeHtml}
      </div>
      <div class="text-3xl font-display font-extrabold tracking-tight text-white pf-secret">${formatEuro(pStats.totalActuel)}</div>
      <div class="flex flex-wrap items-center gap-2">
        <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white pf-secret">
          ${isPos ? '+' : ''}${formatEuro(pStats.totalPlusValue)} (${formatPct(pStats.totalPerfPct)})
        </span>
      </div>
      <div class="pt-1 space-y-1.5">
        ${heroActionsHtml}
        <div class="text-[10px] text-center text-white/75 font-medium">${escMinHtml(lastSync)}</div>
      </div>
    </div>

    <!-- Enveloppes (Repliées par défaut — toucher pour déplier) -->
    <div class="space-y-2.5">
      <div class="flex items-center justify-between px-0.5">
        <span class="text-[11px] font-extrabold uppercase tracking-wider min-text-muted">Mes enveloppes (${orderedPoches.length})</span>
        <span class="text-[10px] font-semibold min-text-muted">${isMin ? 'Toucher pour déplier' : 'Déplier · Toucher un actif'}</span>
      </div>
      ${envelopesHtml}
    </div>
  `;
}

function renderMobileShellActiveView() {
  if (!isMobileShellMode()) return;
  syncMinimalTopBar();
  if (currentView === 'dashboard') {
    const pStats = getPatrimoineStats({ includeChecking: false });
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

// Alias rétro-compatibilité
const renderMinimalActiveView = renderMobileShellActiveView;

// Suppression d'un actif directement depuis la modale #asset-modal (utile en Simplifié mobile)
function deleteAssetFromModal() {
  const editId = document.getElementById('asset-edit-id')?.value;
  const oldPoche = document.getElementById('asset-edit-old-poche')?.value || document.getElementById('asset-poche')?.value;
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

function setMinimalSheetType(type) {
  minimalSheetState.type = type;
  document.querySelectorAll('.min-sheet-type-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.sheetType === type);
  });
  if (type === 'epargne') {
    minimalSheetState.categorie = 'Épargne';
  }
  renderMinimalSheetCategories();
}

function selectMinimalSheetCategory(encodedCat) {
  minimalSheetState.categorie = decodeURIComponent(encodedCat);
  renderMinimalSheetCategories();
}

function openMinimalTxSheet(defaultType = 'depense', preselectedEncodedCat = null, tx = null) {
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
  if (dateEl) dateEl.value = tx ? tx.date : getDefaultTxDate(selectedMonth);
  if (noteEl) noteEl.value = tx ? (tx.note || '') : '';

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
  const depenseTag = type === 'depense'
    ? ((existing && existing.depenseTag) ? existing.depenseTag : 'variable')
    : undefined;
  const isNeutral = existing ? Boolean(existing.isNeutral) : false;

  const txObj = {
    id: editId ? existing.id : Date.now(),
    date,
    type,
    categorie,
    montant,
    note,
    isPassive,
    isNeutral
  };
  if (depenseTag) txObj.depenseTag = depenseTag;

  if (editId && existing) {
    const idx = state.budget.transactions.findIndex(t => String(t.id) === String(editId));
    if (idx >= 0) state.budget.transactions[idx] = txObj;
  } else {
    state.budget.transactions.push(txObj);
  }

  saveState();

  const txMonth = date.slice(0, 7);
  if (txMonth && txMonth !== selectedMonth) {
    selectedMonth = txMonth;
    const monthInput = document.getElementById('global-month-picker');
    if (monthInput) monthInput.value = selectedMonth;
  }

  if (typeof playFX === 'function') playFX(type);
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
  state.budget.transactions = state.budget.transactions.filter(t => String(t.id) !== String(delId));
  saveState();
  closeMinimalTxSheet();
  renderCurrentView();
  if (typeof showToast === 'function') showToast('Opération supprimée');
}

// ============================================================================
// DROPDOWN 3 MODES DANS L'EN-TÊTE EXPERT (Alignement sécurisé sur mobile)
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
