/* ============================================================================
 * PatriFlow v9.1.1 — Gamification de l'Épargne, Arbre 3D & Salle des Trophées
 * - Mode Simplifié : 100 % absent des onglets sérieux (Vue d'ensemble & Budget)
 * - Mode Expert : replié par défaut dans l'accordéon discret
 *   « Lien avec mon quartier patrimonial 3D »
 * - Série « Sans dépense superflue » (No-Spend Streak) + paliers 3 / 7 / 14 j
 * - Mode « Fantôme » (défi contre ta moyenne 3 mois & ton record personnel)
 * - Salle des Trophées & Badges d'Investisseur (27 badges récompensés en P€ — Barème v9.1.1 ×10)
 * - L'Arbre de l'Épargne 3D (Chêne / Cerisier Girly + pétales si ≥ 15 %)
 * - Mini-quêtes personnalisées des 8 habitants PNJ du Quartier 3D
 * ============================================================================ */

(function () {
  'use strict';

  const NO_SPEND_MILESTONES = [
    { days: 3, reward: 5000, label: '3 jours zen' },
    { days: 7, reward: 15000, label: '1 semaine zen' },
    { days: 14, reward: 40000, label: '14 jours de maître' }
  ];

  // Accordéons repliés par défaut en Mode Expert (Vue d'ensemble & Budget)
  const gamifFoldState = {
    dashboard: false,
    budget: false
  };

  // ==========================================================================
  // 1. ÉTAT PERSISTANT (state.quartier)
  // ==========================================================================

  function ensureGamifState() {
    if (typeof state === 'undefined' || !state) return null;
    if (!state.quartier || typeof state.quartier !== 'object') {
      state.quartier = {
        placements: [],
        claimedBonuses: {},
        claimedStreaks: [],
        claimedQuests: {},
        unlockedZones: [],
        celebratedGoalIds: [],
        difficulty: 'easy',
        totalSpent: 0,
        totalSold: 0,
        history: []
      };
    }
    const q = state.quartier;
    if (!q.claimedQuests || typeof q.claimedQuests !== 'object') q.claimedQuests = {};
    if (!q.claimedBadges || typeof q.claimedBadges !== 'object') q.claimedBadges = {};
    if (!q.claimedNoSpend || typeof q.claimedNoSpend !== 'object') q.claimedNoSpend = {};
    if (!q.claimedNpcQuests || typeof q.claimedNpcQuests !== 'object') q.claimedNpcQuests = {};
    if (!Array.isArray(q.noSpendCategories)) {
      const avail = (state.budget && Array.isArray(state.budget.categoriesDepenses)) ? state.budget.categoriesDepenses : [];
      const detected = avail.filter(c => /shop|loisir|sortie|esth|plaisir|cadeau/i.test(c));
      q.noSpendCategories = detected.length ? detected.slice(0, 3) : ['Shopping', 'Loisirs & Sorties'];
    }
    if (!q.treeStyle) q.treeStyle = 'auto'; // 'auto' | 'oak' | 'sakura'
    return q;
  }

  function formatPE(val) {
    return `${Math.round(Number(val) || 0).toLocaleString('fr-FR')} P€`;
  }

  function addBonusToQuartier(bucketKey, idKey, amount, label) {
    const q = ensureGamifState();
    if (!q || !amount) return false;
    if (q[bucketKey][idKey]) return false;
    q[bucketKey][idKey] = amount;
    q.claimedQuests[`${bucketKey}_${idKey}`] = amount;
    q.history = Array.isArray(q.history) ? q.history : [];
    q.history.unshift({
      date: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10),
      type: 'bonus',
      label,
      delta: amount
    });
    if (q.history.length > 40) q.history = q.history.slice(0, 40);
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('revenu');
    if (typeof triggerThemeEffect === 'function') triggerThemeEffect('major');
    if (typeof window.renderQuartierHUD === 'function') window.renderQuartierHUD();
    return true;
  }

  // ==========================================================================
  // 2. CALCULS : ARBRE DE L'ÉPARGNE, SÉRIE SANS DÉPENSE, MODE FANTÔME
  // ==========================================================================

  function getDistinctBudgetMonths() {
    const txs = (typeof state !== 'undefined' && state && state.budget && Array.isArray(state.budget.transactions))
      ? state.budget.transactions
      : [];
    const set = new Set();
    txs.forEach(t => {
      if (t && typeof t.date === 'string' && t.date.length >= 7) set.add(t.date.slice(0, 7));
    });
    return Array.from(set).sort();
  }

  function prevMonthStr(ym, delta) {
    const [y, m] = String(ym || '2026-12').split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  const SAVINGS_TREE_STAGES = [
    { s: 1, label: 'La Petite Tige', minMonths: 0, minSaved: 0, req: 'Départ (0 mois)' },
    { s: 2, label: 'Jeune Pousse', minMonths: 1, minSaved: 250, req: '1 mois ou 250 €' },
    { s: 3, label: 'Arbrisseau Vigoureux', minMonths: 3, minSaved: 1000, req: '3 mois ou 1 000 €' },
    { s: 4, label: 'Jeune Arbre', minMonths: 6, minSaved: 2500, req: '6 mois ou 2 500 €' },
    { s: 5, label: 'Grand Arbre Florissant', minMonths: 9, minSaved: 7500, req: '9 mois ou 7 500 €' },
    { s: 6, label: 'Vénérable Ancêtre', minMonths: 12, minSaved: 20000, req: '12 mois ou 20 000 €' },
    { s: 7, label: 'Arbre Centenaire Légendaire', minMonths: 18, minSaved: 50000, req: '18 mois ou 50 000 €' }
  ];

  function getSavingsTreeMetrics() {
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : (typeof getCurrentMonthStr === 'function' ? getCurrentMonthStr() : '2026-12');
    const months = getDistinctBudgetMonths();
    let totalSavedAllTime = 0;
    let monthsWithSavings = 0;
    let monthsAbove15 = 0;

    months.forEach(m => {
      const b = typeof getBudgetStats === 'function' ? getBudgetStats(m) : { epargne: 0, revenus: 0, tauxEpargneReel: 0 };
      if (Number(b.epargne || 0) > 0) {
        monthsWithSavings++;
        totalSavedAllTime += Number(b.epargne || 0);
      }
      if (Number(b.revenus || 0) > 0 && Number(b.tauxEpargneReel || 0) >= 15) {
        monthsAbove15++;
      }
    });

    let streakMonths = 0;
    for (let i = 0; i < 24; i++) {
      const ym = prevMonthStr(mStr, -i);
      const b = typeof getBudgetStats === 'function' ? getBudgetStats(ym) : { epargne: 0 };
      if (Number(b.epargne || 0) > 0) streakMonths++;
      else break;
    }

    const curB = typeof getBudgetStats === 'function' ? getBudgetStats(mStr) : { revenus: 0, epargne: 0, tauxEpargneReel: 0 };
    const currentRate = Number(curB.revenus || 0) > 0 ? Number(curB.tauxEpargneReel || 0) : 0;
    const isFlowering = currentRate >= 15;

    let stageObj = SAVINGS_TREE_STAGES[0];
    for (let i = SAVINGS_TREE_STAGES.length - 1; i >= 1; i--) {
      const stDef = SAVINGS_TREE_STAGES[i];
      if (monthsWithSavings >= stDef.minMonths || totalSavedAllTime >= stDef.minSaved) {
        stageObj = stDef;
        break;
      }
    }

    const q = ensureGamifState();
    const theme = typeof getCurrentTheme === 'function' ? getCurrentTheme() : 'dark';
    const pref = (q && ['auto', 'oak', 'sakura', 'sequoia'].includes(q.treeStyle)) ? q.treeStyle : 'auto';
    const species = pref === 'auto'
      ? ((theme === 'girly' || isFlowering) ? 'sakura' : 'oak')
      : pref;
    const isSakura = species === 'sakura';
    const isSequoia = species === 'sequoia';

    return {
      monthStr: mStr,
      stage: stageObj.s,
      maxStage: 7,
      stageLabel: stageObj.label,
      stagesDef: SAVINGS_TREE_STAGES,
      monthsWithSavings,
      monthsAbove15,
      streakMonths,
      totalSavedAllTime,
      currentRate,
      currentSaved: Number(curB.epargne || 0),
      isFlowering,
      isSakura,
      isSequoia,
      species,
      treeStyle: pref
    };
  }

    function getNoSpendStreakStatus() {
    const q = ensureGamifState();
    const cats = (q && Array.isArray(q.noSpendCategories)) ? q.noSpendCategories : ['Shopping', 'Loisirs & Sorties'];
    const txs = (typeof state !== 'undefined' && state && state.budget && Array.isArray(state.budget.transactions))
      ? state.budget.transactions
      : [];

    const todayStr = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
    const todayDate = new Date(todayStr + 'T12:00:00');

    const spendDates = new Set();
    let earliestTxDate = null;
    txs.forEach(t => {
      if (!t || !t.date || t.isNeutral) return;
      if (!earliestTxDate || t.date < earliestTxDate) earliestTxDate = t.date;
      if (t.type === 'depense' && cats.includes(t.categorie) && t.date <= todayStr) {
        spendDates.add(t.date);
      }
    });

    let streakDays = 0;
    if (earliestTxDate) {
      for (let d = 0; d < 60; d++) {
        const dt = new Date(todayDate.getTime() - d * 86400000);
        const ymd = dt.toISOString().slice(0, 10);
        if (ymd < earliestTxDate) break;
        if (spendDates.has(ymd)) break;
        streakDays++;
      }
    }

    let bestStreak = streakDays;
    if (earliestTxDate) {
      let curRun = 0;
      for (let d = 89; d >= 0; d--) {
        const dt = new Date(todayDate.getTime() - d * 86400000);
        const ymd = dt.toISOString().slice(0, 10);
        if (ymd < earliestTxDate) continue;
        if (spendDates.has(ymd)) curRun = 0;
        else {
          curRun++;
          if (curRun > bestStreak) bestStreak = curRun;
        }
      }
    }

    const claimed = (q && q.claimedNoSpend) ? q.claimedNoSpend : {};
    const nextMilestone = NO_SPEND_MILESTONES.find(m => !claimed[`d${m.days}`]) || NO_SPEND_MILESTONES[NO_SPEND_MILESTONES.length - 1];
    const claimableMilestones = NO_SPEND_MILESTONES.filter(m => bestStreak >= m.days && !claimed[`d${m.days}`]);

    return {
      categories: cats,
      streakDays,
      bestStreak,
      nextMilestone,
      claimableMilestones,
      claimed
    };
  }

  function getGhostModeStatus(monthStr) {
    const mStr = monthStr || (typeof selectedMonth !== 'undefined' ? selectedMonth : '2026-12');
    const cur = typeof getBudgetStats === 'function' ? getBudgetStats(mStr) : { revenus: 0, epargne: 0, tauxEpargneReel: 0 };
    const curRate = Number(cur.revenus || 0) > 0 ? Number(cur.tauxEpargneReel || 0) : 0;
    const curSaved = Number(cur.epargne || 0);

    const prevRates = [];
    const prevSaved = [];
    for (let i = 1; i <= 3; i++) {
      const pm = prevMonthStr(mStr, -i);
      const b = typeof getBudgetStats === 'function' ? getBudgetStats(pm) : { revenus: 0, epargne: 0, tauxEpargneReel: 0 };
      if (Number(b.revenus || 0) > 0) {
        prevRates.push(Number(b.tauxEpargneReel || 0));
        prevSaved.push(Number(b.epargne || 0));
      }
    }
    const avg3Rate = prevRates.length ? (prevRates.reduce((s, v) => s + v, 0) / prevRates.length) : 0;
    const avg3Saved = prevSaved.length ? (prevSaved.reduce((s, v) => s + v, 0) / prevSaved.length) : 0;

    const allMonths = getDistinctBudgetMonths();
    let bestPastRate = 0;
    let bestPastMonth = '';
    allMonths.forEach(m => {
      if (m === mStr) return;
      const b = typeof getBudgetStats === 'function' ? getBudgetStats(m) : { revenus: 0, tauxEpargneReel: 0 };
      if (Number(b.revenus || 0) > 0 && Number(b.tauxEpargneReel || 0) > bestPastRate) {
        bestPastRate = Number(b.tauxEpargneReel || 0);
        bestPastMonth = m;
      }
    });

    const deltaAvg = curRate - avg3Rate;
    const isNewRecord = curRate > 0 && curRate >= bestPastRate && bestPastRate > 0;
    const gapToRecord = Math.max(0, bestPastRate - curRate);

    return {
      monthStr: mStr,
      hasData: Number(cur.revenus || 0) > 0,
      hasHistory: prevRates.length > 0,
      curRate,
      curSaved,
      avg3Rate,
      avg3Saved,
      deltaAvg,
      bestPastRate,
      bestPastMonth,
      isNewRecord,
      gapToRecord
    };
  }

  // ==========================================================================
  // 3. SALLE DES TROPHÉES & BADGES D'INVESTISSEUR (27 BADGES RÉELS · v9.1.1)
  // ==========================================================================

  function getOpeningAgeMonths(ymStr) {
    if (!ymStr || !/^\d{4}-\d{2}/.test(String(ymStr))) return -1;
    const [y, m] = String(ymStr).slice(0, 7).split('-').map(Number);
    if (!y || !m) return -1;
    const now = new Date();
    return (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
  }

  function findAssuranceViePoche(pochesMap) {
    if (!pochesMap || typeof pochesMap !== 'object') return null;
    if (pochesMap.assurance_vie) return pochesMap.assurance_vie;
    const matchKey = Object.keys(pochesMap).find(k => /assurance[\s_-]*vie/i.test(k) || /assurance[\s_-]*vie/i.test((pochesMap[k] && pochesMap[k].nom) || ''));
    return matchKey ? pochesMap[matchKey] : null;
  }

  function getInvestorBadges() {
    const q = ensureGamifState();
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : '2026-12';
    const pAll = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: true }) : { totalActuel: 0, poches: {} };
    const pFin = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: false }) : { totalActuel: 0, poches: {} };
    const bStats = typeof getBudgetStats === 'function' ? getBudgetStats(mStr) : { revenus: 0, depenses: 0, epargne: 0, tauxEpargneReel: 0, revenusPassifs: 0, depensesParCat: {} };
    const immoStats = typeof getImmoTotals === 'function' ? getImmoTotals(mStr, 'part') : { valeur: 0, dette: 0, cashflow: 0 };
    const tree = getSavingsTreeMetrics();
    const noSpend = getNoSpendStreakStatus();
    const city = (window._Q3D && typeof window._Q3D.getCityStats === 'function') ? window._Q3D.getCityStats() : { happiness: 50, rank: { level: 1 } };

    const activePoches = Object.values(pAll.poches || {}).filter(p => Number(p.actuel || 0) > 0).length;
    const bourseVal = (pFin.poches.pea ? Number(pFin.poches.pea.actuel || 0) : 0) + (pFin.poches.cto ? Number(pFin.poches.cto.actuel || 0) : 0);
    const cryptoVal = pFin.poches.crypto ? Number(pFin.poches.crypto.actuel || 0) : 0;
    const livretsVal = pFin.poches.livrets ? Number(pFin.poches.livrets.actuel || 0) : 0;

    // Assurance-Vie : montant total + âge max parmi les contrats (ou date d'enveloppe)
    const avPoche = findAssuranceViePoche(pFin.poches || {});
    const avVal = avPoche ? Number(avPoche.actuel || 0) : 0;
    const avRawPoche = (typeof state !== 'undefined' && state && state.patrimoine) ? findAssuranceViePoche(state.patrimoine) : null;
    const avActifs = (avRawPoche && Array.isArray(avRawPoche.actifs)) ? avRawPoche.actifs.filter(a => a && !a.excludeFromPatrimoine) : [];
    const avDates = [];
    if (avRawPoche && avRawPoche.dateOuverture) avDates.push(avRawPoche.dateOuverture);
    avActifs.forEach(a => { if (a && a.dateOuverture) avDates.push(a.dateOuverture); });
    const avMaxAgeMonths = avDates.reduce((mx, dt) => Math.max(mx, getOpeningAgeMonths(dt)), -1);
    const avHasContract = avVal > 0 || avActifs.length > 0;

    // PEA : âge d'ouverture (cap fiscal 5 ans = 60 mois)
    const peaRaw = (typeof state !== 'undefined' && state && state.patrimoine && state.patrimoine.pea) ? state.patrimoine.pea : null;
    const peaAgeMonths = peaRaw && peaRaw.dateOuverture ? getOpeningAgeMonths(peaRaw.dateOuverture) : -1;

    // Biens immobiliers RÉELS uniquement (jamais les biens en Mode Simulation)
    const immoList = (typeof state !== 'undefined' && state && Array.isArray(state.immobilier)) ? state.immobilier : [];
    const placements = (q && Array.isArray(q.placements)) ? q.placements : [];
    const extCount = (q && Array.isArray(q.unlockedZones)) ? q.unlockedZones.length : 0;

    const expMap = typeof getMonthExpected === 'function' ? getMonthExpected(mStr) : { depenses: {} };
    const depExp = (expMap && expMap.depenses) ? expMap.depenses : {};
    const capsDefined = Object.entries(depExp).filter(([, v]) => Number(v) > 0);
    const hasOverrun = capsDefined.some(([cat, cap]) => Number((bStats.depensesParCat || {})[cat] || 0) > Number(cap) + 0.005);
    const pilePoilOk = capsDefined.length > 0 && Number(bStats.depenses || 0) > 0 && !hasOverrun;

    let goalsReached = 0;
    (state.objectifs || []).forEach(g => {
      if (typeof computeGoalProgress === 'function') {
        const pr = computeGoalProgress(g, pFin, bStats, immoStats);
        if (pr && pr.reached) goalsReached++;
      }
    });

    const defs = [
      { id: 'b_first_save', cat: 'Épargne', icon: '🌱', title: 'Première graine', desc: 'Enregistrer au moins 1 mois d’épargne positive.', reward: 50000, unlocked: tree.monthsWithSavings >= 1 },
      { id: 'b_rate_15', cat: 'Épargne', icon: '🌸', title: 'Arbre en fleurs (15 %)', desc: 'Dépasser 15 % de taux d’épargne réel sur le mois.', reward: 100000, unlocked: tree.currentRate >= 15 || tree.monthsAbove15 >= 1 },
      { id: 'b_rate_30', cat: 'Épargne', icon: '🚀', title: 'Super Épargnant (30 %)', desc: 'Atteindre 30 % de taux d’épargne réel sur un mois.', reward: 200000, unlocked: tree.currentRate >= 30 },
      { id: 'b_streak_3m', cat: 'Épargne', icon: '🔥', title: 'Régularité d’acier', desc: 'Enchaîner 3 mois consécutifs d’épargne.', reward: 150000, unlocked: tree.streakMonths >= 3 },
      { id: 'b_pile_poil', cat: 'Budget', icon: '🎯', title: 'Budget Pile poil', desc: 'Zéro catégorie en dépassement rouge sur le mois.', reward: 120000, unlocked: pilePoilOk },
      { id: 'b_nospend_7', cat: 'Budget', icon: '🧘', title: 'Semaine Zen', desc: '7 jours consécutifs sans dépense superflue.', reward: 150000, unlocked: noSpend.bestStreak >= 7 },
      { id: 'b_precaution_10k', cat: 'Patrimoine', icon: '🛡️', title: 'Matelas Blindé', desc: 'Atteindre 10 000 € sur vos Livrets d’épargne.', reward: 150000, unlocked: livretsVal >= 10000 },
      { id: 'b_bourse_1k', cat: 'Patrimoine', icon: '📈', title: 'Premiers pas en Bourse', desc: 'Détenir au moins 1 000 € sur PEA ou CTO.', reward: 100000, unlocked: bourseVal >= 1000 },
      { id: 'b_bourse_25k', cat: 'Patrimoine', icon: '🏛️', title: 'Pilier Boursier', desc: 'Dépasser 25 000 € investis en Actions / ETF.', reward: 250000, unlocked: bourseVal >= 25000 },
      { id: 'b_pea_5y', cat: 'Patrimoine', icon: '🗓️', title: 'Maturité Fiscale (PEA)', desc: 'Détenir un PEA ouvert depuis au moins 5 ans (exonération IR).', reward: 200000, unlocked: peaAgeMonths >= 60 },
      { id: 'b_av_open', cat: 'Assurance-Vie', icon: '🕊️', title: 'Couteau Suisse', desc: 'Ouvrir et renseigner votre première Assurance-Vie.', reward: 100000, unlocked: avHasContract },
      { id: 'b_av_10k', cat: 'Assurance-Vie', icon: '🤝', title: 'Pilier de Transmission', desc: 'Atteindre 10 000 € d’encours sur votre Assurance-Vie.', reward: 200000, unlocked: avVal >= 10000 },
      { id: 'b_av_8y', cat: 'Assurance-Vie', icon: '⏳', title: 'Maturité Fiscale (AV)', desc: 'Détenir un contrat d’Assurance-Vie de plus de 8 ans.', reward: 250000, unlocked: avMaxAgeMonths >= 96 },
      { id: 'b_av_152k', cat: 'Assurance-Vie', icon: '👑', title: 'Héritage Optimisé', desc: 'Atteindre le seuil symbolique de 152 500 € en Assurance-Vie.', reward: 500000, unlocked: avVal >= 152500 },
      { id: 'b_crypto_500', cat: 'Patrimoine', icon: '🪙', title: 'Explorateur Crypto', desc: 'Détenir au moins 500 € en CryptoMonnaies.', reward: 100000, unlocked: cryptoVal >= 500 },
      { id: 'b_divers_4', cat: 'Patrimoine', icon: '⚖️', title: 'Portefeuille Équilibré', desc: 'Avoir au moins 4 enveloppes actives.', reward: 150000, unlocked: activePoches >= 4 },
      { id: 'b_cap_10k', cat: 'Patrimoine', icon: '💎', title: 'Cap des 10 000 €', desc: 'Atteindre 10 000 € de patrimoine financier hors CC.', reward: 150000, unlocked: pFin.totalActuel >= 10000 },
      { id: 'b_cap_50k', cat: 'Patrimoine', icon: '👑', title: 'Cap des 50 000 €', desc: 'Atteindre 50 000 € de patrimoine financier hors CC.', reward: 300000, unlocked: pFin.totalActuel >= 50000 },
      { id: 'b_cap_100k', cat: 'Patrimoine', icon: '🏆', title: 'Club des 100K', desc: 'Atteindre 100 000 € de patrimoine net global.', reward: 500000, unlocked: (pAll.totalActuel + immoStats.valeur - immoStats.dette) >= 100000 },
      { id: 'b_immo_owner', cat: 'Immobilier', icon: '🏠', title: 'Premier Bien', desc: 'Détenir au moins 1 bien immobilier réel dans PatriFlow.', reward: 1000000, unlocked: immoList.length >= 1 },
      { id: 'b_immo_multi', cat: 'Immobilier', icon: '🏘️', title: 'Multi-Propriétaire', desc: 'Détenir au moins 2 biens immobiliers réels.', reward: 3000000, unlocked: immoList.length >= 2 },
      { id: 'b_immo_scpi', cat: 'Immobilier', icon: '🏙️', title: 'Véritable SCPI', desc: 'Détenir 5 biens immobiliers réels ou plus.', reward: 10000000, unlocked: immoList.length >= 5 },
      { id: 'b_passive_100', cat: 'Revenus', icon: '💸', title: 'Rente naissante', desc: 'Générer au moins 100 € de revenus passifs sur le mois.', reward: 200000, unlocked: Number(bStats.revenusPassifs || 0) >= 100 },
      { id: 'b_goal_1', cat: 'Objectifs', icon: '⭐', title: 'Objectif Accompli', desc: 'Atteindre au moins 1 objectif patrimonial à 100 %.', reward: 150000, unlocked: goalsReached >= 1 },
      { id: 'b_mayor_5', cat: 'Quartier', icon: '🏗️', title: 'Maire Bâtisseur', desc: 'Installer au moins 5 biens dans votre quartier 3D.', reward: 100000, unlocked: placements.length >= 5 },
      { id: 'b_mayor_ext', cat: 'Quartier', icon: '🗺️', title: 'Grand Urbaniste', desc: 'Débloquer au moins 1 extension de terrain 3D.', reward: 200000, unlocked: extCount >= 1 },
      { id: 'b_happy_90', cat: 'Quartier', icon: '🐬', title: 'Paradis des Dauphins', desc: 'Atteindre 90 % de bonheur dans votre ville côtière.', reward: 250000, unlocked: city.happiness >= 90 }
    ];

    const claimed = (q && q.claimedBadges) ? q.claimedBadges : {};
    return defs.map(d => ({ ...d, claimed: Boolean(claimed[d.id]) }));
  }

  function reconcileRetroactiveBadgeRewards(silent = false) {
    const q = ensureGamifState();
    if (!q || !q.claimedBadges) return 0;
    const badges = getInvestorBadges();
    let totalDiff = 0;
    let upgradedCount = 0;

    badges.forEach(b => {
      const oldAmt = Number(q.claimedBadges[b.id] || 0);
      if (oldAmt > 0 && b.reward > oldAmt) {
        const diff = b.reward - oldAmt;
        q.claimedBadges[b.id] = b.reward;
        const questKey = `claimedBadges_${b.id}`;
        const prevQuestAmt = Number(q.claimedQuests[questKey] || 0);
        q.claimedQuests[questKey] = Math.max(prevQuestAmt + diff, b.reward);
        totalDiff += diff;
        upgradedCount++;
      }
    });

    if (totalDiff > 0) {
      q.history = Array.isArray(q.history) ? q.history : [];
      q.history.unshift({
        date: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10),
        type: 'bonus',
        label: `🎉 Régularisation v9.1.1 (${upgradedCount} badge${upgradedCount > 1 ? 's' : ''} revalorisé${upgradedCount > 1 ? 's' : ''})`,
        delta: totalDiff
      });
      if (q.history.length > 40) q.history = q.history.slice(0, 40);
      if (typeof saveState === 'function') saveState();
      if (typeof window.renderQuartierHUD === 'function') window.renderQuartierHUD();
      if (!silent && typeof showToast === 'function') {
        showToast(`🏆 Barème v9.1.1 : +${formatPE(totalDiff)} crédités en rattrapage sur vos ${upgradedCount} badges déjà acquis !`, 'success');
      }
    }
    return totalDiff;
  }

  // ==========================================================================
  // 4. MINI-QUÊTES LANCÉES PAR LES HABITANTS (PNJ)
  // ==========================================================================

  function getNpcMiniQuests() {
    const q = ensureGamifState();
    const placements = (q && Array.isArray(q.placements)) ? q.placements : [];
    const hasItem = ids => placements.some(p => ids.includes(p.itemId));
    const tree = getSavingsTreeMetrics();
    const badgesUnlocked = getInvestorBadges().filter(b => b.unlocked).length;
    const city = (window._Q3D && typeof window._Q3D.getCityStats === 'function') ? window._Q3D.getCityStats() : { happiness: 50 };
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : '2026-12';
    const bStats = typeof getBudgetStats === 'function' ? getBudgetStats(mStr) : { depensesParCat: {}, depenses: 0 };
    const expMap = typeof getMonthExpected === 'function' ? getMonthExpected(mStr) : { depenses: {} };
    const caps = Object.entries((expMap && expMap.depenses) || {}).filter(([, v]) => Number(v) > 0);
    const noOverrun = caps.length > 0 && Number(bStats.depenses || 0) > 0 && !caps.some(([c, v]) => Number((bStats.depensesParCat || {})[c] || 0) > Number(v) + 0.005);

    const defs = [
      { npcId: 'lea', npcName: 'Léa', title: 'Un coin fraîcheur', desc: 'Installe une Piscine olympique ou un Parc arboré.', reward: 20000, done: hasItem(['piscine_olympique', 'parc']) },
      { npcId: 'lucas', npcName: 'Lucas', title: 'Cap vers le large', desc: 'Amarre un Bateau, un Voilier ou un Yacht à la marina.', reward: 18000, done: hasItem(['bateau_moteur', 'voilier', 'yacht']) },
      { npcId: 'chloe', npcName: 'Chloé', title: 'Mois sans rouge', desc: 'Boucle le mois sélectionné sans aucun dépassement budgétaire.', reward: 22000, done: noOverrun },
      { npcId: 'theo', npcName: 'Théo', title: 'L’arbre qui fleurit', desc: 'Atteins au moins 15 % de taux d’épargne réel ce mois-ci.', reward: 20000, done: tree.currentRate >= 15 },
      { npcId: 'emma', npcName: 'Emma', title: 'Ville radieuse', desc: 'Fais monter le bonheur des habitants à 85 % ou plus.', reward: 25000, done: city.happiness >= 85 },
      { npcId: 'nathan', npcName: 'Nathan', title: 'Esprit sportif', desc: 'Construis un terrain de Basket, Tennis ou Football.', reward: 15000, done: hasItem(['basket', 'tennis', 'football']) },
      { npcId: 'sofia', npcName: 'Sofia', title: 'Chasseuse de trophées', desc: 'Débloque au moins 5 badges dans la Salle des Trophées.', reward: 25000, done: badgesUnlocked >= 5 },
      { npcId: 'hugo', npcName: 'Hugo', title: 'La tête dans les nuages', desc: 'Achète un Hélicoptère ou un Jet Privé.', reward: 35000, done: hasItem(['helicoptere', 'jet_prive']) }
    ];

    const claimed = (q && q.claimedNpcQuests) ? q.claimedNpcQuests : {};
    return defs.map(d => ({ ...d, claimed: Boolean(claimed[d.npcId]) }));
  }

  // ==========================================================================
  // 5. CONSTRUCTION 3D PARTAGÉE DE L'ARBRE DE L'ÉPARGNE (CHÊNE / CERISIER)
  // ==========================================================================

  function smoothMat(color, opts = {}) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness !== undefined ? opts.roughness : 0.62,
      metalness: opts.metalness !== undefined ? opts.metalness : 0.05,
      flatShading: false,
      emissive: opts.emissive !== undefined ? opts.emissive : 0x000000,
      emissiveIntensity: opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0,
      transparent: Boolean(opts.transparent),
      opacity: opts.opacity !== undefined ? opts.opacity : 1
    });
  }

  let _gamBarkTex = null;
  const _gamBarkCache = {};
  let _gamLanternGlowTex = null;

  function getBarkTextureSet(species) {
    const sp = species || 'oak';
    if (_gamBarkCache[sp] || typeof document === 'undefined' || typeof THREE === 'undefined') {
      return _gamBarkCache[sp] || { map: null, normalMap: null };
    }
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const hBuf = new Float32Array(size * size);

    const baseRGB = sp === 'sakura'
      ? [78, 48, 46]
      : (sp === 'sequoia' ? [124, 48, 22] : [114, 70, 38]);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const ridge = Math.sin(u * Math.PI * (sp === 'sequoia' ? 28 : 20) + Math.sin(v * Math.PI * 6) * 1.4) * 0.5 + 0.5;
        const fine = Math.sin(u * Math.PI * 52 + v * Math.PI * 8) * 0.25 + 0.5;
        const crack = Math.sin(u * Math.PI * 10 + Math.cos(v * Math.PI * 4) * 2.1);
        const lenticel = sp === 'sakura' ? (Math.sin(v * Math.PI * 36) > 0.86 && Math.sin(u * Math.PI * 10 + y) > 0.2 ? 0.25 : 0) : 0;
        const h = Math.max(0, Math.min(1, ridge * 0.55 + fine * 0.28 + (crack > 0.72 ? -0.22 : 0.08) + lenticel));
        hBuf[y * size + x] = h;
        const shade = 0.62 + h * 0.65;
        const idx = (y * size + x) * 4;
        d[idx]     = Math.max(0, Math.min(255, Math.round(baseRGB[0] * shade + (lenticel > 0 ? 35 : 0))));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(baseRGB[1] * shade + (lenticel > 0 ? 22 : 0))));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(baseRGB[2] * shade + (lenticel > 0 ? 18 : 0))));
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const nc = document.createElement('canvas');
    nc.width = size; nc.height = size;
    const nctx = nc.getContext('2d');
    const nimg = nctx.createImageData(size, size);
    const nd = nimg.data;
    const str = 2.6;
    for (let y = 0; y < size; y++) {
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1 + size) % size;
        const xp = (x + 1) % size;
        const dx = (hBuf[ym * size + xp] + 2 * hBuf[y * size + xp] + hBuf[yp * size + xp] - hBuf[ym * size + xm] - 2 * hBuf[y * size + xm] - hBuf[yp * size + xm]) * str;
        const dy = (hBuf[yp * size + xm] + 2 * hBuf[yp * size + x] + hBuf[yp * size + xp] - hBuf[ym * size + xm] - 2 * hBuf[ym * size + x] - hBuf[ym * size + xp]) * str;
        const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        const idx = (y * size + x) * 4;
        nd[idx]     = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
        nd[idx + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
        nd[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        nd[idx + 3] = 255;
      }
    }
    nctx.putImageData(nimg, 0, 0);

    const map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 3);
    if (THREE.sRGBEncoding) map.encoding = THREE.sRGBEncoding;

    const normalMap = new THREE.CanvasTexture(nc);
    normalMap.wrapS = THREE.RepeatWrapping; normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.repeat.set(2, 3);

    _gamBarkCache[sp] = { map, normalMap };
    return _gamBarkCache[sp];
  }

  function getLanternGlowTex() {
    if (_gamLanternGlowTex || typeof document === 'undefined' || typeof THREE === 'undefined') return _gamLanternGlowTex;
    const c = document.createElement('canvas');
    c.width = 96; c.height = 96;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(48, 48, 2, 48, 48, 46);
    g.addColorStop(0.0, 'rgba(255, 248, 196, 0.95)');
    g.addColorStop(0.35, 'rgba(251, 191, 36, 0.48)');
    g.addColorStop(1.0, 'rgba(245, 158, 11, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    _gamLanternGlowTex = tex;
    return tex;
  }

  function makeTaperedCurveMesh(points, rStart, rEnd, tubularSegs, radialSegs, material, flareBase = 1.0) {
    const curve = new THREE.CatmullRomCurve3(points);
    const frames = curve.computeFrenetFrames(tubularSegs, false);
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      const pt = curve.getPointAt(t);
      const N = frames.normals[i];
      const B = frames.binormals[i];
      const flare = (flareBase > 1.0 && t < 0.25) ? (1 + (flareBase - 1) * Math.pow(1 - t / 0.25, 2)) : 1.0;
      const r = (rStart + (rEnd - rStart) * Math.pow(t, 0.88)) * flare;

      for (let j = 0; j <= radialSegs; j++) {
        const v = (j / radialSegs) * Math.PI * 2;
        const cosV = Math.cos(v);
        const sinV = Math.sin(v);
        const groove = (flareBase > 1.15 && t < 0.45) ? (1 + Math.sin(v * 5) * 0.08 * (1 - t / 0.45)) : 1.0;
        const rad = r * groove;
        const vx = pt.x + rad * (cosV * N.x + sinV * B.x);
        const vy = pt.y + rad * (cosV * N.y + sinV * B.y);
        const vz = pt.z + rad * (cosV * N.z + sinV * B.z);
        positions.push(vx, vy, vz);
        uvs.push(j / radialSegs, t * 2.5);
      }
    }

    const row = radialSegs + 1;
    for (let i = 0; i < tubularSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * row + j;
        const b = (i + 1) * row + j;
        const c = (i + 1) * row + (j + 1);
        const d = i * row + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function makeSculptedLeaf(len, wid, mat, veinMat) {
    const grp = new THREE.Group();
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.bezierCurveTo(wid * 0.72, len * 0.22, wid * 0.68, len * 0.74, 0, len);
    sh.bezierCurveTo(-wid * 0.68, len * 0.74, -wid * 0.72, len * 0.22, 0, 0);
    const geo = new THREE.ExtrudeGeometry(sh, {
      depth: len * 0.045,
      bevelEnabled: true,
      bevelThickness: len * 0.015,
      bevelSize: len * 0.015,
      bevelSegments: 2,
      curveSegments: 10
    });
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      const px = pos.getX(i);
      const f = py / Math.max(0.001, len);
      pos.setZ(i, pos.getZ(i) + Math.sin(f * Math.PI) * len * 0.14 - Math.abs(px) * 0.18);
    }
    geo.computeVertexNormals();
    const blade = new THREE.Mesh(geo, mat);
    blade.rotation.x = Math.PI * 0.34;
    blade.castShadow = true;
    grp.add(blade);
    if (veinMat) {
      const vein = new THREE.Mesh(new THREE.CylinderGeometry(len * 0.012, len * 0.022, len * 0.82, 5), veinMat);
      vein.position.set(0, len * 0.26, len * 0.36);
      vein.rotation.x = Math.PI * 0.34;
      grp.add(vein);
    }
    return grp;
  }

  function makeFoliageCluster(rad, materials, seed, scaleY = 0.72) {
    const grp = new THREE.Group();
    const mainGeo = new THREE.IcosahedronGeometry(rad, 1);
    const pAttr = mainGeo.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      const x = pAttr.getX(i), y = pAttr.getY(i), z = pAttr.getZ(i);
      const bump = 1 + (Math.sin(x * 4.2 + seed) * Math.cos(y * 3.8 - seed) * Math.sin(z * 4.5 + seed * 1.7)) * 0.19;
      pAttr.setXYZ(i, x * bump * 1.15, y * bump * scaleY, z * bump * 1.12);
    }
    mainGeo.computeVertexNormals();
    const m0 = materials[Math.abs(Math.round(seed)) % materials.length];
    const mainMesh = new THREE.Mesh(mainGeo, m0);
    mainMesh.castShadow = true;
    mainMesh.receiveShadow = true;
    grp.add(mainMesh);

    for (let k = 0; k < 2; k++) {
      const ang = seed * 1.9 + k * 2.6;
      const subR = rad * (0.64 - k * 0.1);
      const sub = new THREE.Mesh(
        new THREE.IcosahedronGeometry(subR, 1),
        materials[(Math.abs(Math.round(seed)) + k + 1) % materials.length]
      );
      sub.scale.set(1.12, scaleY * 0.95, 1.08);
      sub.position.set(Math.cos(ang) * rad * 0.55, (k === 0 ? 0.24 : -0.10) * rad, Math.sin(ang) * rad * 0.55);
      sub.castShadow = true;
      grp.add(sub);
    }
    return grp;
  }

  function makeHangingLantern(scale) {
    const pivot = new THREE.Group();
    const metalM = smoothMat(0x1E293B, { metalness: 0.75, roughness: 0.3 });
    const goldM = smoothMat(0xF59E0B, { metalness: 0.82, roughness: 0.22 });
    const glowM = smoothMat(0xFEF08A, { emissive: 0xF59E0B, emissiveIntensity: 1.25, roughness: 0.2 });

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * scale, 0.012 * scale, 0.36 * scale, 5), metalM);
    cord.position.y = -0.18 * scale;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14 * scale, 0.11 * scale, 6), goldM);
    cap.position.y = -0.38 * scale;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * scale, 0.075 * scale, 0.22 * scale, 8), glowM);
    core.position.y = -0.52 * scale;
    const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.04 * scale, 0.06 * scale, 6), goldM);
    bot.position.y = -0.65 * scale;
    pivot.add(cord, cap, core, bot);

    const gTex = getLanternGlowTex();
    if (gTex) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: gTex, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false
      }));
      sp.position.y = -0.52 * scale;
      sp.scale.set(0.85 * scale, 0.85 * scale, 1);
      pivot.add(sp);
    }
    return pivot;
  }

  function makeButterfly(colHex, scale) {
    const g = new THREE.Group();
    const wMat = smoothMat(colHex, { emissive: colHex, emissiveIntensity: 0.4, side: THREE.DoubleSide, roughness: 0.4 });
    const lw = new THREE.Mesh(new THREE.CircleGeometry(0.11 * scale, 7), wMat);
    lw.position.x = -0.06 * scale;
    lw.rotation.x = Math.PI / 2;
    const rw = new THREE.Mesh(new THREE.CircleGeometry(0.11 * scale, 7), wMat);
    rw.position.x = 0.06 * scale;
    rw.rotation.x = Math.PI / 2;
    const lwPiv = new THREE.Group(); lwPiv.add(lw);
    const rwPiv = new THREE.Group(); rwPiv.add(rw);
    g.add(lwPiv, rwPiv);
    g.userData.leftWing = lwPiv;
    g.userData.rightWing = rwPiv;
    return g;
  }

  function makeSoaringBird(scale) {
    const g = new THREE.Group();
    const bMat = smoothMat(0xF8FAFC, { emissive: 0xFEF9C3, emissiveIntensity: 0.25, roughness: 0.45 });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.055 * scale, 0.26 * scale, 6), bMat);
    body.rotation.x = Math.PI / 2;
    const lwPiv = new THREE.Group();
    const lw = new THREE.Mesh(new THREE.BoxGeometry(0.28 * scale, 0.02 * scale, 0.10 * scale), bMat);
    lw.position.x = -0.14 * scale;
    lwPiv.add(lw);
    const rwPiv = new THREE.Group();
    const rw = new THREE.Mesh(new THREE.BoxGeometry(0.28 * scale, 0.02 * scale, 0.10 * scale), bMat);
    rw.position.x = 0.14 * scale;
    rwPiv.add(rw);
    g.add(body, lwPiv, rwPiv);
    g.userData.leftWing = lwPiv;
    g.userData.rightWing = rwPiv;
    return g;
  }

  function buildSavingsTreeMesh(metrics, scale = 1.0) {
    const g = new THREE.Group();
    const st = Math.max(1, Math.min(7, Number(metrics.stage) || 1));
    const species = metrics.species || (metrics.isSequoia ? 'sequoia' : (metrics.isSakura ? 'sakura' : 'oak'));
    const sakura = species === 'sakura';
    const sequoia = species === 'sequoia';
    const flowering = Boolean(metrics.isFlowering);

    const swayRoot = new THREE.Group();
    g.add(swayRoot);

    const lanterns = [];
    const butterflies = [];
    const birds = [];
    const petals = [];
    const motes = [];

    const moundRad = (st === 1 ? 1.05 : (st === 2 ? 1.35 : (1.55 + st * 0.22))) * scale;
    const moundH = (st <= 2 ? 0.28 : (0.34 + st * 0.03)) * scale;
    const moundCol = sakura ? 0x34D399 : (sequoia ? 0x15803D : 0x22C55E);
    const moundGeo = new THREE.SphereGeometry(moundRad, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48);
    const mound = new THREE.Mesh(moundGeo, smoothMat(moundCol, { roughness: 0.88 }));
    mound.scale.set(1.0, moundH / moundRad * 1.45, 1.0);
    mound.receiveShadow = true;
    g.add(mound);

    const soilRad = (st <= 2 ? 0.55 : (0.45 + st * 0.12)) * scale;
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(soilRad * 0.85, soilRad, 0.12 * scale, 14),
      smoothMat(0x5C3A21, { roughness: 0.95 })
    );
    soil.position.y = moundH * 1.15;
    soil.receiveShadow = true;
    g.add(soil);

    const baseY = moundH * 1.24;

    const stoneM = smoothMat(0x64748B, { roughness: 0.88, flatShading: true });
    const mossStoneM = smoothMat(0x4D7C0F, { roughness: 0.85, flatShading: true });
    const grassM = smoothMat(sakura ? 0x10B981 : 0x16A34A, { roughness: 0.82 });
    const rockCount = st === 1 ? 2 : (st <= 3 ? 4 : (st <= 5 ? 6 : 10));
    for (let i = 0; i < rockCount; i++) {
      const a = i * 2.39996 + 0.5;
      const dist = moundRad * (0.48 + ((i * 37) % 100) / 100 * 0.38);
      const rSz = (0.09 + (st >= 6 ? 0.12 : 0.05) + (i % 3) * 0.04) * scale;
      const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(rSz, 0), (st >= 6 && i % 2 === 0) ? mossStoneM : stoneM);
      rk.scale.set(1.35, 0.62, 1.05);
      rk.position.set(Math.cos(a) * dist, baseY * 0.72, Math.sin(a) * dist);
      rk.rotation.y = a;
      g.add(rk);
    }

    const grassCount = st === 1 ? 3 : (st * 2 + 2);
    for (let i = 0; i < grassCount; i++) {
      const a = i * 1.9 + 0.2;
      const dist = moundRad * (0.38 + ((i * 53) % 100) / 100 * 0.44);
      const gh = (0.14 + (i % 3) * 0.06) * scale;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.055 * scale, gh, 5), grassM);
      blade.position.set(Math.cos(a) * dist, baseY * 0.82 + gh * 0.35, Math.sin(a) * dist);
      blade.rotation.z = (i % 2 === 0 ? 0.18 : -0.18);
      g.add(blade);
    }

    if (st >= 4) {
      const wfCols = sakura ? [0xF9A8D4, 0xFFF1F2, 0xF472B6] : [0xFDE047, 0xF472B6, 0xFFFFFF, 0x38BDF8];
      const wfCount = st >= 6 ? 12 : (st === 5 ? 8 : 4);
      for (let i = 0; i < wfCount; i++) {
        const a = i * 2.1 + 1.1;
        const dist = moundRad * (0.42 + ((i * 41) % 100) / 100 * 0.42);
        const col = wfCols[i % wfCols.length];
        const fl = new THREE.Mesh(
          new THREE.SphereGeometry(0.065 * scale, 7, 6),
          smoothMat(col, { emissive: col, emissiveIntensity: st >= 6 ? 0.45 : 0.2 })
        );
        fl.position.set(Math.cos(a) * dist, baseY * 0.88 + 0.06 * scale, Math.sin(a) * dist);
        g.add(fl);
      }
    }

    if (st >= 5) {
      const capM = smoothMat(st === 7 ? 0xF59E0B : 0xEF4444, { emissive: st === 7 ? 0xD97706 : 0x000000, emissiveIntensity: st === 7 ? 0.55 : 0 });
      const stemM = smoothMat(0xFEF3C7, { roughness: 0.7 });
      const mCount = st >= 7 ? 5 : 3;
      for (let i = 0; i < mCount; i++) {
        const a = i * 1.45 + 0.8;
        const dist = moundRad * (0.36 + (i % 2) * 0.18);
        const mg = new THREE.Group();
        mg.position.set(Math.cos(a) * dist, baseY * 0.88, Math.sin(a) * dist);
        const ms = (0.75 + (i % 3) * 0.25) * scale;
        const sMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * ms, 0.035 * ms, 0.12 * ms, 6), stemM);
        sMesh.position.y = 0.06 * ms;
        const cMesh = new THREE.Mesh(new THREE.SphereGeometry(0.085 * ms, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), capM);
        cMesh.position.y = 0.11 * ms;
        mg.add(sMesh, cMesh);
        g.add(mg);
      }
    }

    const barkSet = getBarkTextureSet(species);
    const barkMat = new THREE.MeshStandardMaterial({
      color: 0xFFFFFF,
      map: barkSet.map,
      normalMap: barkSet.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.86,
      metalness: 0.04
    });

    const leafHexPalette = sakura
      ? [0xF472B6, 0xF9A8D4, 0xFBCFE8, 0xFFF1F2]
      : (sequoia
          ? [0x14532D, 0x166534, 0x15803D, 0x22C55E]
          : [0x14532D, 0x15803D, 0x22C55E, 0x4ADE80]);

    const leafMats = leafHexPalette.map((hex, idx) => smoothMat(hex, {
      roughness: 0.56,
      metalness: 0.04,
      emissive: sakura ? 0xEC4899 : (flowering && idx === 3 ? 0x16A34A : 0x000000),
      emissiveIntensity: sakura ? (flowering ? 0.16 : 0.08) : (flowering ? 0.10 : 0)
    }));

    const stemGreenMat = smoothMat(0x4ADE80, { roughness: 0.52 });
    const leafVeinMat = smoothMat(0xBBF7D0, { roughness: 0.45 });

    let crownTopY = baseY + 1.0 * scale;

    if (st === 1) {
      const h1 = 0.88 * scale;
      const stemPts = [
        new THREE.Vector3(0, baseY, 0),
        new THREE.Vector3(0.05 * scale, baseY + h1 * 0.42, 0.03 * scale),
        new THREE.Vector3(-0.02 * scale, baseY + h1 * 0.82, 0.05 * scale),
        new THREE.Vector3(0.04 * scale, baseY + h1, 0.02 * scale)
      ];
      swayRoot.add(makeTaperedCurveMesh(stemPts, 0.042 * scale, 0.016 * scale, 10, 8, stemGreenMat, 1.35));

      const leafCol1 = sakura ? leafMats[1] : smoothMat(0x22C55E, { roughness: 0.48, emissive: 0x15803D, emissiveIntensity: 0.12 });
      const leaf1 = makeSculptedLeaf(0.46 * scale, 0.26 * scale, leafCol1, leafVeinMat);
      leaf1.position.set(0.03 * scale, baseY + h1 * 0.92, 0.02 * scale);
      leaf1.rotation.y = 0.55;
      leaf1.rotation.z = -0.22;
      swayRoot.add(leaf1);

      const leaf2 = makeSculptedLeaf(0.28 * scale, 0.16 * scale, smoothMat(sakura ? 0xFBCFE8 : 0x4ADE80, { roughness: 0.45 }), leafVeinMat);
      leaf2.position.set(0.01 * scale, baseY + h1 * 0.62, 0.04 * scale);
      leaf2.rotation.y = -2.45;
      leaf2.rotation.z = 0.18;
      swayRoot.add(leaf2);

      const dew = new THREE.Mesh(
        new THREE.SphereGeometry(0.038 * scale, 8, 8),
        smoothMat(0xE0F2FE, { emissive: 0x38BDF8, emissiveIntensity: 0.75, roughness: 0.08, metalness: 0.2 })
      );
      dew.position.set(0.16 * scale, baseY + h1 * 1.06, 0.18 * scale);
      swayRoot.add(dew);
      crownTopY = baseY + h1 * 1.35;

    } else if (st === 2) {
      const h2 = 1.55 * scale;
      const pts = [
        new THREE.Vector3(0, baseY, 0),
        new THREE.Vector3(0.08 * scale, baseY + h2 * 0.35, -0.04 * scale),
        new THREE.Vector3(-0.06 * scale, baseY + h2 * 0.72, 0.06 * scale),
        new THREE.Vector3(0.02 * scale, baseY + h2, 0.01 * scale)
      ];
      swayRoot.add(makeTaperedCurveMesh(pts, 0.085 * scale, 0.026 * scale, 12, 8, barkMat, 1.3));

      const twigs = [
        { y: 0.48, a: 0.5, len: 0.55 },
        { y: 0.68, a: 2.6, len: 0.52 },
        { y: 0.84, a: 4.7, len: 0.44 }
      ];
      twigs.forEach((tw, ti) => {
        const sy = baseY + h2 * tw.y;
        const ex = Math.cos(tw.a) * tw.len * scale;
        const ez = Math.sin(tw.a) * tw.len * scale;
        const ey = sy + 0.32 * scale;
        const tPts = [
          new THREE.Vector3(0, sy, 0),
          new THREE.Vector3(ex * 0.55, sy + 0.12 * scale, ez * 0.55),
          new THREE.Vector3(ex, ey, ez)
        ];
        swayRoot.add(makeTaperedCurveMesh(tPts, 0.030 * scale, 0.012 * scale, 7, 6, barkMat, 1.0));
        for (let k = 0; k < 2; k++) {
          const lf = makeSculptedLeaf((0.36 - k * 0.06) * scale, (0.20 - k * 0.03) * scale, leafMats[(ti + k + 1) % leafMats.length], leafVeinMat);
          lf.position.set(ex * (0.75 + k * 0.25), ey - (1 - k) * 0.06 * scale, ez * (0.75 + k * 0.25));
          lf.rotation.y = tw.a + (k === 0 ? 0.6 : -0.7);
          swayRoot.add(lf);
        }
      });

      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + 0.3;
        const lf = makeSculptedLeaf(0.40 * scale, 0.22 * scale, leafMats[(k + 1) % leafMats.length], leafVeinMat);
        lf.position.set(0.02 * scale, baseY + h2, 0.01 * scale);
        lf.rotation.y = a;
        swayRoot.add(lf);
      }
      crownTopY = baseY + h2 + 0.45 * scale;

    } else if (sequoia) {
      const hMap = { 3: 2.85, 4: 3.95, 5: 5.05, 6: 6.15, 7: 7.25 };
      const rBotMap = { 3: 0.16, 4: 0.26, 5: 0.38, 6: 0.52, 7: 0.68 };
      const trH = hMap[st] * scale;
      const rBot = rBotMap[st] * scale;
      const rTop = rBot * 0.18;

      const tPts = [
        new THREE.Vector3(0, baseY - 0.06 * scale, 0),
        new THREE.Vector3(0.05 * scale, baseY + trH * 0.35, -0.04 * scale),
        new THREE.Vector3(-0.04 * scale, baseY + trH * 0.72, 0.03 * scale),
        new THREE.Vector3(0, baseY + trH, 0)
      ];
      swayRoot.add(makeTaperedCurveMesh(tPts, rBot, rTop, 16, 12, barkMat, st >= 5 ? 1.55 : 1.25));

      const rootCount = st >= 6 ? 7 : (st >= 4 ? 5 : 3);
      for (let i = 0; i < rootCount; i++) {
        const a = (i / rootCount) * Math.PI * 2 + 0.25;
        const rLen = (0.55 + st * 0.22) * scale;
        const rPts = [
          new THREE.Vector3(Math.cos(a) * rBot * 0.55, baseY + (0.35 + st * 0.10) * scale, Math.sin(a) * rBot * 0.55),
          new THREE.Vector3(Math.cos(a) * rLen * 0.65, baseY + 0.12 * scale, Math.sin(a) * rLen * 0.65),
          new THREE.Vector3(Math.cos(a) * rLen, baseY - 0.18 * scale, Math.sin(a) * rLen)
        ];
        g.add(makeTaperedCurveMesh(rPts, rBot * 0.42, rBot * 0.10, 8, 7, barkMat, 1.0));
      }

      const tierCount = st + 2;
      const startFrac = st >= 6 ? 0.26 : 0.30;
      const coneBaseW = (0.92 + st * 0.24) * scale;
      for (let ti = 0; ti < tierCount; ti++) {
        const f = ti / Math.max(1, tierCount - 1);
        const y = baseY + trH * (startFrac + f * (1.02 - startFrac));
        const tierR = coneBaseW * Math.pow(1 - f * 0.84, 0.92);
        const boughCount = Math.max(4, Math.round(7 - f * 3) + (st >= 6 ? 2 : 0));

        const coreC = new THREE.Mesh(
          new THREE.ConeGeometry(tierR * 0.88, (0.65 + (1 - f) * 0.45) * scale, 9),
          leafMats[ti % leafMats.length]
        );
        coreC.position.y = y + 0.15 * scale;
        coreC.castShadow = true;
        swayRoot.add(coreC);

        for (let b = 0; b < boughCount; b++) {
          const ba = (b / boughCount) * Math.PI * 2 + ti * 0.58;
          const bx = Math.cos(ba) * tierR;
          const bz = Math.sin(ba) * tierR;
          if (st >= 4 && ti < tierCount - 2) {
            const bPts = [
              new THREE.Vector3(0, y + 0.10 * scale, 0),
              new THREE.Vector3(bx * 0.55, y - 0.04 * scale, bz * 0.55),
              new THREE.Vector3(bx * 0.95, y - 0.14 * scale, bz * 0.95)
            ];
            swayRoot.add(makeTaperedCurveMesh(bPts, rBot * 0.22 * (1 - f * 0.5), 0.025 * scale, 6, 5, barkMat, 1.0));
          }
          const tuft = makeFoliageCluster(tierR * 0.38, leafMats, ti * 7 + b * 3, 0.52);
          tuft.position.set(bx * 0.82, y - 0.06 * scale, bz * 0.82);
          swayRoot.add(tuft);

          if ((st === 6 && ti === 0 && b === 0) || (st === 7 && ti === 0 && (b === 0 || b === 3 || b === 6))) {
            const lan = makeHangingLantern(scale * 1.05);
            lan.position.set(bx * 0.92, y - 0.14 * scale, bz * 0.92);
            lan.userData.phase = b * 1.4;
            swayRoot.add(lan);
            lanterns.push(lan);
          }

          if ((st >= 5 && (flowering || st === 7)) && (b % 2 === 0) && ti < tierCount - 1) {
            const gCol = st === 7 ? 0xFACC15 : 0xFEF08A;
            const orb = new THREE.Mesh(
              new THREE.SphereGeometry(0.085 * scale, 8, 8),
              smoothMat(gCol, { emissive: 0xF59E0B, emissiveIntensity: st === 7 ? 0.85 : 0.45, metalness: 0.55, roughness: 0.2 })
            );
            orb.position.set(bx * 0.96, y - 0.18 * scale, bz * 0.96);
            swayRoot.add(orb);
          }
        }
      }

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.32 * scale, 0.95 * scale, 8), leafMats[3]);
      tip.position.y = baseY + trH + 0.42 * scale;
      tip.castShadow = true;
      swayRoot.add(tip);
      crownTopY = baseY + trH + 0.95 * scale;

    } else {
      const hMap = { 3: 2.05, 4: 2.75, 5: 3.45, 6: 4.15, 7: 4.95 };
      const rBotMap = { 3: 0.15, 4: 0.26, 5: 0.38, 6: 0.54, 7: 0.72 };
      const trH = hMap[st] * scale;
      const rBot = rBotMap[st] * scale;
      const rTop = rBot * 0.46;
      const lean = sakura ? 0.34 : 0.16;

      const trPts = [
        new THREE.Vector3(0, baseY - 0.08 * scale, 0),
        new THREE.Vector3(lean * 0.55 * scale, baseY + trH * 0.32, 0.10 * scale),
        new THREE.Vector3(-lean * 0.35 * scale, baseY + trH * 0.68, -0.08 * scale),
        new THREE.Vector3(lean * 0.20 * scale, baseY + trH, 0.04 * scale)
      ];
      swayRoot.add(makeTaperedCurveMesh(trPts, rBot, rTop, 16, 12, barkMat, st >= 5 ? 1.62 : 1.28));

      const topX = lean * 0.20 * scale;
      const topY = baseY + trH;
      const topZ = 0.04 * scale;

      const rootCount = st >= 7 ? 8 : (st >= 6 ? 7 : (st >= 4 ? 5 : 3));
      for (let i = 0; i < rootCount; i++) {
        const a = (i / rootCount) * Math.PI * 2 + 0.32;
        const rLen = (0.55 + st * 0.24) * scale;
        const twist = (i % 2 === 0 ? 0.25 : -0.25);
        const rPts = [
          new THREE.Vector3(Math.cos(a) * rBot * 0.52, baseY + (0.30 + st * 0.12) * scale, Math.sin(a) * rBot * 0.52),
          new THREE.Vector3(Math.cos(a + twist) * rLen * 0.62, baseY + 0.14 * scale, Math.sin(a + twist) * rLen * 0.62),
          new THREE.Vector3(Math.cos(a) * rLen, baseY - 0.20 * scale, Math.sin(a) * rLen)
        ];
        g.add(makeTaperedCurveMesh(rPts, rBot * 0.44, rBot * 0.10, 8, 7, barkMat, 1.0));
      }

      const mainBranches = st === 3 ? 4 : (st === 4 ? 5 : (st === 5 ? 6 : (st === 6 ? 7 : 8)));
      const canopyNodes = [];

      canopyNodes.push({
        x: topX,
        y: topY + (0.72 + st * 0.14) * scale,
        z: topZ,
        r: (0.62 + st * 0.15) * scale,
        seed: 11
      });

      for (let i = 0; i < mainBranches; i++) {
        const a = (i / mainBranches) * Math.PI * 2 + (sakura ? 0.4 : 0.18);
        const isHigh = (st >= 6 && i % 2 === 1);
        const startY = topY - (isHigh ? 0.12 : 0.35 + (i % 3) * 0.14) * scale;
        const reach = ((sakura ? 1.12 : 0.96) + st * 0.30 + (isHigh ? -0.22 : 0.22)) * scale;
        const lift = ((isHigh ? 1.15 : 0.58) + st * 0.14) * scale;

        const mx = topX + Math.cos(a) * reach * 0.52;
        const mz = topZ + Math.sin(a) * reach * 0.52;
        const my = startY + lift * 0.58;
        const ex = topX + Math.cos(a + (sakura ? 0.14 : 0.05)) * reach;
        const ez = topZ + Math.sin(a + (sakura ? 0.14 : 0.05)) * reach;
        const ey = startY + lift;

        const bPts = [
          new THREE.Vector3(topX, startY, topZ),
          new THREE.Vector3(mx, my, mz),
          new THREE.Vector3(ex, ey, ez)
        ];
        const brR0 = rTop * (isHigh ? 0.58 : 0.72);
        const brR1 = brR0 * 0.34;
        swayRoot.add(makeTaperedCurveMesh(bPts, brR0, brR1, 10, 8, barkMat, 1.0));

        canopyNodes.push({
          x: ex,
          y: ey + 0.18 * scale,
          z: ez,
          r: (0.48 + st * 0.11) * scale,
          seed: i * 5 + 3
        });

        if ((st === 6 && i === 0) || (st === 7 && (i === 0 || i === 2 || i === 5))) {
          const lan = makeHangingLantern(scale * 1.05);
          lan.position.set(mx * 0.55 + ex * 0.45, (my + ey) * 0.5 - 0.05 * scale, mz * 0.55 + ez * 0.45);
          lan.userData.phase = i * 1.7;
          swayRoot.add(lan);
          lanterns.push(lan);
        }

        if (st >= 4) {
          const subCount = st >= 6 ? 3 : 2;
          for (let sb = 0; sb < subCount; sb++) {
            const sa = a + (sb - (subCount - 1) / 2) * 0.72;
            const sLen = reach * (0.46 + (sb % 2) * 0.16);
            const sx = mx + Math.cos(sa) * sLen;
            const sz = mz + Math.sin(sa) * sLen;
            const sy = my + (0.36 + (sb % 2) * 0.34 + (st >= 6 ? 0.25 : 0)) * scale;
            const sPts = [
              new THREE.Vector3(mx, my, mz),
              new THREE.Vector3((mx + sx) * 0.5, (my + sy) * 0.5 + 0.12 * scale, (mz + sz) * 0.5),
              new THREE.Vector3(sx, sy, sz)
            ];
            swayRoot.add(makeTaperedCurveMesh(sPts, brR0 * 0.45, brR1 * 0.42, 6, 6, barkMat, 1.0));
            canopyNodes.push({
              x: sx,
              y: sy + 0.16 * scale,
              z: sz,
              r: (0.36 + st * 0.085) * scale,
              seed: i * 13 + sb * 7 + 19
            });
          }
        }
      }

      if (st >= 6) {
        const crownRing = st === 7 ? 6 : 4;
        for (let k = 0; k < crownRing; k++) {
          const a = (k / crownRing) * Math.PI * 2 + 0.5;
          const rOff = (0.75 + st * 0.14) * scale;
          canopyNodes.push({
            x: topX + Math.cos(a) * rOff,
            y: topY + (1.28 + (k % 2) * 0.32 + (st === 7 ? 0.35 : 0)) * scale,
            z: topZ + Math.sin(a) * rOff,
            r: (0.58 + st * 0.09) * scale,
            seed: 41 + k * 9
          });
        }
      }

      let maxCanopyY = topY + 1.0 * scale;
      canopyNodes.forEach((cn, idx) => {
        const cl = makeFoliageCluster(cn.r, leafMats, cn.seed, sakura ? 0.64 : 0.74);
        cl.position.set(cn.x, cn.y, cn.z);
        swayRoot.add(cl);
        if (cn.y + cn.r > maxCanopyY) maxCanopyY = cn.y + cn.r;

        if ((flowering && st >= 3) || st >= 5) {
          const blCount = st >= 6 ? 3 : 2;
          const isGoldenFruit = st === 7 && !sakura && idx % 2 === 0;
          const bCol = isGoldenFruit ? 0xFACC15 : (sakura ? 0xFFF1F2 : 0xFEF08A);
          const bMat = smoothMat(bCol, {
            emissive: isGoldenFruit ? 0xF59E0B : (sakura ? 0xF472B6 : 0xFACC15),
            emissiveIntensity: isGoldenFruit ? 0.85 : 0.48,
            metalness: isGoldenFruit ? 0.72 : 0.05,
            roughness: isGoldenFruit ? 0.2 : 0.45
          });
          for (let f = 0; f < blCount; f++) {
            const fa = cn.seed + f * 2.1;
            const bl = new THREE.Mesh(new THREE.SphereGeometry((isGoldenFruit ? 0.11 : 0.085) * scale, 7, 7), bMat);
            bl.position.set(
              cn.x + Math.cos(fa) * cn.r * 0.92,
              cn.y + (isGoldenFruit ? -0.22 : Math.sin(fa * 2) * 0.32) * cn.r,
              cn.z + Math.sin(fa) * cn.r * 0.92
            );
            swayRoot.add(bl);
          }
        }
      });
      crownTopY = maxCanopyY;
    }

    if (st >= 5) {
      const bfCols = sakura ? [0xF9A8D4, 0xFDE047, 0xE0F2FE, 0xC4B5FD] : [0xFACC15, 0x38BDF8, 0xF472B6, 0xA7F3D0];
      const bfCount = st === 7 ? 4 : (st === 6 ? 3 : 2);
      for (let i = 0; i < bfCount; i++) {
        const bf = makeButterfly(bfCols[i % bfCols.length], scale);
        const rad = (1.35 + (i % 3) * 0.55 + st * 0.12) * scale;
        const by = (1.1 + (i % 3) * 0.75) * scale;
        bf.position.set(Math.cos(i * 1.8) * rad, by, Math.sin(i * 1.8) * rad);
        bf.userData.orbitR = rad;
        bf.userData.baseY = by;
        bf.userData.ang = i * 1.9;
        bf.userData.speed = 0.65 + (i % 3) * 0.22;
        g.add(bf);
        butterflies.push(bf);
      }
    }

    if (st === 7) {
      const haloCol = sakura ? 0xF9A8D4 : 0xFACC15;
      const haloRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.55 * scale, 0.035 * scale, 8, 36),
        smoothMat(haloCol, { emissive: haloCol, emissiveIntensity: 0.95, transparent: true, opacity: 0.68 })
      );
      haloRing.rotation.x = Math.PI / 2;
      haloRing.position.y = crownTopY + 0.55 * scale;
      g.add(haloRing);
      g.userData.legendaryHalo = haloRing;

      for (let i = 0; i < 3; i++) {
        const bird = makeSoaringBird(scale * 1.08);
        const rad = (2.4 + i * 0.55) * scale;
        const by = crownTopY + (0.25 + i * 0.42) * scale;
        bird.position.set(Math.cos(i * 2.1) * rad, by, Math.sin(i * 2.1) * rad);
        bird.userData.orbitR = rad;
        bird.userData.baseY = by;
        bird.userData.ang = i * 2.1;
        bird.userData.speed = 0.42 + i * 0.09;
        g.add(bird);
        birds.push(bird);
      }

      const moteMat = smoothMat(0xFEF08A, { emissive: 0xF59E0B, emissiveIntensity: 1.0, transparent: true, opacity: 0.85 });
      for (let i = 0; i < 14; i++) {
        const mt = new THREE.Mesh(new THREE.OctahedronGeometry(0.055 * scale, 0), moteMat);
        const a = (i / 14) * Math.PI * 2;
        const rad = (0.9 + (i % 4) * 0.65) * scale;
        const y0 = (0.5 + (i % 5) * 0.95) * scale;
        mt.position.set(Math.cos(a) * rad, y0, Math.sin(a) * rad);
        mt.userData = { ang: a, rad, minY: 0.45 * scale, maxY: crownTopY + 0.65 * scale, speed: (0.45 + (i % 3) * 0.16) * scale };
        g.add(mt);
        motes.push(mt);
      }
    }

    if (flowering || (sakura && st >= 4)) {
      const pCount = st >= 6 ? 24 : (st >= 4 ? 16 : 10);
      const pCol = sakura ? 0xFBCFE8 : 0xFEF08A;
      const pMat = smoothMat(pCol, { emissive: sakura ? 0xF472B6 : 0xFACC15, emissiveIntensity: 0.55, transparent: true, opacity: 0.88 });
      for (let i = 0; i < pCount; i++) {
        const pet = new THREE.Mesh(new THREE.SphereGeometry(0.075 * scale, 6, 6), pMat);
        pet.scale.set(1.45, 0.32, 1.0);
        const ang = (i / pCount) * Math.PI * 2;
        const rad = (0.55 + (i % 6) * 0.42) * scale;
        const py = (0.7 + (i % 6) * 0.68) * scale;
        pet.position.set(Math.cos(ang) * rad, py, Math.sin(ang) * rad);
        pet.userData = {
          ang,
          rad,
          maxY: crownTopY + 0.35 * scale,
          minY: 0.35 * scale,
          speed: (0.42 + (i % 4) * 0.14) * scale,
          phase: i * 0.72
        };
        g.add(pet);
        petals.push(pet);
      }
    }

    g.userData.swayRoot = swayRoot;
    g.userData.treeStage = st;
    g.userData.crownTopY = crownTopY;
    g.userData.lanterns = lanterns;
    g.userData.butterflies = butterflies;
    g.userData.birds = birds;
    g.userData.petals = petals;
    g.userData.motes = motes;
    return g;
  }

  function animateSavingsTreePetals(treeGroup, dt, t) {
    if (!treeGroup || !treeGroup.userData) return;
    const u = treeGroup.userData;
    const d = Math.min(0.05, dt || 0.016);

    if (u.swayRoot) {
      const swayAmp = u.treeStage === 1 ? 0.055 : (u.treeStage === 2 ? 0.032 : 0.014);
      u.swayRoot.rotation.z = Math.sin(t * 1.35) * swayAmp;
      u.swayRoot.rotation.x = Math.cos(t * 1.05) * swayAmp * 0.65;
    }

    if (Array.isArray(u.petals)) {
      u.petals.forEach(p => {
        const pu = p.userData;
        p.position.y -= pu.speed * d;
        if (p.position.y < pu.minY) p.position.y = pu.maxY;
        p.position.x = Math.cos(pu.ang + t * 0.55 + pu.phase) * pu.rad;
        p.position.z = Math.sin(pu.ang + t * 0.55 + pu.phase) * pu.rad;
        p.rotation.x += d * 1.8;
        p.rotation.z += d * 1.4;
      });
    }

    if (Array.isArray(u.lanterns)) {
      u.lanterns.forEach(lan => {
        const ph = (lan.userData && lan.userData.phase) || 0;
        lan.rotation.z = Math.sin(t * 2.1 + ph) * 0.14;
        lan.rotation.x = Math.cos(t * 1.7 + ph) * 0.09;
      });
    }

    if (Array.isArray(u.butterflies)) {
      u.butterflies.forEach((bf, idx) => {
        bf.userData.ang += d * bf.userData.speed;
        const a = bf.userData.ang;
        const r = bf.userData.orbitR + Math.sin(t * 1.6 + idx) * 0.18;
        bf.position.set(Math.cos(a) * r, bf.userData.baseY + Math.sin(t * 2.8 + idx * 1.3) * 0.22, Math.sin(a) * r);
        bf.rotation.y = -a;
        const flap = Math.sin(t * 16 + idx * 2) * 0.85;
        if (bf.userData.leftWing) bf.userData.leftWing.rotation.z = flap;
        if (bf.userData.rightWing) bf.userData.rightWing.rotation.z = -flap;
      });
    }

    if (Array.isArray(u.birds)) {
      u.birds.forEach((bird, idx) => {
        bird.userData.ang += d * bird.userData.speed;
        const a = bird.userData.ang;
        const r = bird.userData.orbitR;
        bird.position.set(Math.cos(a) * r, bird.userData.baseY + Math.sin(t * 1.5 + idx * 2) * 0.25, Math.sin(a) * r);
        bird.rotation.y = -a;
        const flap = Math.sin(t * 6.5 + idx * 1.7) * 0.42;
        if (bird.userData.leftWing) bird.userData.leftWing.rotation.z = flap;
        if (bird.userData.rightWing) bird.userData.rightWing.rotation.z = -flap;
      });
    }

    if (Array.isArray(u.motes)) {
      u.motes.forEach((mt) => {
        const mu = mt.userData;
        mt.position.y += mu.speed * d;
        if (mt.position.y > mu.maxY) mt.position.y = mu.minY;
        mt.position.x = Math.cos(mu.ang + t * 0.32) * mu.rad;
        mt.position.z = Math.sin(mu.ang + t * 0.32) * mu.rad;
        mt.rotation.y += d * 2.0;
      });
    }
    if (u.legendaryHalo) {
      u.legendaryHalo.rotation.z += d * 0.35;
      u.legendaryHalo.scale.setScalar(1 + Math.sin(t * 1.8) * 0.045);
    }
  }

    // ==========================================================================
  // 6. ACCORDÉONS REPLIÉS PAR DÉFAUT (EXPERT UNIQUEMENT · ABSENT EN SIMPLIFIÉ)
  // ==========================================================================

  function renderBudgetGamificationStrip() {
    const host = document.getElementById('budget-gamification-strip');
    if (!host) return;
    if (typeof isSimplifiedMode === 'function' && isSimplifiedMode()) {
      host.innerHTML = '';
      return;
    }

    const ns = getNoSpendStreakStatus();
    const gh = getGhostModeStatus();
    const badges = getInvestorBadges();
    const unlockedCount = badges.filter(b => b.unlocked).length;
    const claimableBadges = badges.filter(b => b.unlocked && !b.claimed).length;
    const totalPending = claimableBadges + ns.claimableMilestones.length;
    const isOpen = Boolean(gamifFoldState.budget);

    const allDepCats = (typeof state !== 'undefined' && state && state.budget && Array.isArray(state.budget.categoriesDepenses))
      ? state.budget.categoriesDepenses
      : [];
    const nextDays = ns.nextMilestone ? ns.nextMilestone.days : 14;
    const nsPct = Math.min(100, Math.round((ns.streakDays / Math.max(1, nextDays)) * 100));
    const nsClaimBtn = ns.claimableMilestones.length > 0
      ? `<button type="button" onclick="window.claimNoSpendMilestone(${ns.claimableMilestones[0].days})" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs hover:opacity-95 transition">🎁 Réclamer +${formatPE(ns.claimableMilestones[0].reward)}</button>`
      : `<span class="text-[10px] font-semibold text-slate-400">Palier : ${nextDays} j (+${formatPE(ns.nextMilestone.reward)})</span>`;

    let ghostBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500">En attente de données</span>';
    let ghostSub = 'Ajoutez vos revenus et virements d’épargne pour lancer votre défi Fantôme.';
    if (gh.hasData) {
      if (gh.isNewRecord) {
        ghostBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">🏆 Record perso !</span>';
      } else if (gh.hasHistory) {
        const up = gh.deltaAvg >= 0;
        ghostBadge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${up ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'}">${up ? '+' : ''}${gh.deltaAvg.toFixed(1).replace('.', ',')} pts vs moy. 3M</span>`;
      }
      ghostSub = gh.hasHistory
        ? `Ce mois : <strong>${gh.curRate.toFixed(1).replace('.', ',')} %</strong> · Moy. 3M : <strong>${gh.avg3Rate.toFixed(1).replace('.', ',')} %</strong> · Record : <strong>${Math.max(gh.curRate, gh.bestPastRate).toFixed(1).replace('.', ',')} %</strong>`
        : `Taux d’épargne réel actuel : <strong>${gh.curRate.toFixed(1).replace('.', ',')} %</strong>`;
    }
    const maxScale = Math.max(30, gh.curRate, gh.avg3Rate, gh.bestPastRate);
    const curW = Math.min(100, Math.round((gh.curRate / maxScale) * 100));
    const avgW = Math.min(100, Math.round((gh.avg3Rate / maxScale) * 100));

    host.innerHTML = `
      <div class="pf-card overflow-hidden border border-slate-200/70 dark:border-slate-700/70">
        <button type="button" onclick="window.toggleGamifFold('budget')" class="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
          <div class="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
            <span class="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-300 font-extrabold">🔗 Lien avec mon quartier patrimonial 3D</span>
            ${totalPending > 0 ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-400/35">${totalPending} récompense${totalPending > 1 ? 's' : ''} prête${totalPending > 1 ? 's' : ''}</span>` : ''}
          </div>
          <span class="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 shrink-0">
            <span>${isOpen ? 'Replier' : 'Déplier'}</span>
            <span>${isOpen ? '▴' : '▾'}</span>
          </span>
        </button>

        <div class="${isOpen ? '' : 'hidden'} p-4 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
          <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div class="pf-soft-panel p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/50 space-y-2.5 border-l-4 border-l-orange-500">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-extrabold flex items-center gap-1.5">🔥 Série « Sans superflu »</span>
                <button type="button" onclick="window.toggleNoSpendConfig()" class="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline">Catégories (${ns.categories.length})</button>
              </div>
              <div class="flex items-baseline justify-between gap-2">
                <div class="text-2xl font-display font-extrabold text-orange-500">${ns.streakDays} <span class="text-xs font-bold text-slate-500 dark:text-slate-400">jour${ns.streakDays > 1 ? 's' : ''}</span></div>
                <div class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Record : <strong>${ns.bestStreak} j</strong></div>
              </div>
              <div class="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div class="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500" style="width:${nsPct}%"></div>
              </div>
              <div class="flex items-center justify-between gap-2">${nsClaimBtn}</div>
              <div id="nospend-cat-config" class="hidden pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap gap-1">
                ${allDepCats.map(c => {
                  const on = ns.categories.includes(c);
                  return `<button type="button" onclick="window.toggleNoSpendCategory('${c.replace(/'/g, "\\'")}')" class="px-2 py-0.5 rounded-full text-[10px] font-bold transition ${on ? 'bg-orange-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">${c}</button>`;
                }).join('')}
              </div>
            </div>

            <div class="pf-soft-panel p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/50 space-y-2.5 border-l-4 border-l-indigo-500">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-extrabold">👻 Mode Fantôme (Épargne)</span>
                ${ghostBadge}
              </div>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">${ghostSub}</p>
              <div class="space-y-1.5 pt-0.5">
                <div class="flex items-center gap-2 text-[10px] font-bold">
                  <span class="w-16 text-indigo-600 dark:text-indigo-300">Ce mois</span>
                  <div class="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div class="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style="width:${curW}%"></div>
                  </div>
                  <span class="w-10 text-right">${gh.curRate.toFixed(0)} %</span>
                </div>
                <div class="flex items-center gap-2 text-[10px] font-bold text-slate-400">
                  <span class="w-16">Fantôme</span>
                  <div class="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div class="h-full rounded-full bg-slate-400/75" style="width:${avgW}%"></div>
                  </div>
                  <span class="w-10 text-right">${gh.avg3Rate.toFixed(0)} %</span>
                </div>
              </div>
            </div>

            <div class="pf-soft-panel p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/50 space-y-2.5 border-l-4 border-l-amber-500 flex flex-col justify-between">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-extrabold">🏆 Salle des Badges</span>
                ${claimableBadges > 0 ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500 text-white">${claimableBadges} à réclamer !</span>` : ''}
              </div>
              <div class="flex items-baseline justify-between">
                <div class="text-2xl font-display font-extrabold text-amber-500">${unlockedCount} <span class="text-xs font-bold text-slate-500 dark:text-slate-400">/ ${badges.length} débloqués</span></div>
                <span class="text-[11px] font-bold text-slate-500 dark:text-slate-400">${Math.round((unlockedCount / badges.length) * 100)} %</span>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap">
                ${badges.filter(b => b.unlocked).slice(0, 6).map(b => `<span title="${b.title}" class="w-7 h-7 rounded-lg bg-amber-100/80 dark:bg-amber-500/20 flex items-center justify-center text-sm">${b.icon}</span>`).join('') || '<span class="text-[11px] text-slate-400">Commencez votre collection !</span>'}
              </div>
              <button type="button" onclick="window.openBadgesHallModal()" class="w-full py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs hover:opacity-95 transition">Ouvrir la Salle des Trophées</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderDashboardGamificationSummary() {
    const host = document.getElementById('dashboard-gamif-bar');
    if (!host) return;
    if (typeof isSimplifiedMode === 'function' && isSimplifiedMode()) {
      host.innerHTML = '';
      return;
    }

    const ns = getNoSpendStreakStatus();
    const gh = getGhostModeStatus();
    const tree = getSavingsTreeMetrics();
    const badges = getInvestorBadges();
    const unlockedCount = badges.filter(b => b.unlocked).length;
    const claimableCount = badges.filter(b => b.unlocked && !b.claimed).length;
    const isOpen = Boolean(gamifFoldState.dashboard);

    host.innerHTML = `
      <div class="pf-card overflow-hidden border border-slate-200/70 dark:border-slate-700/70">
        <button type="button" onclick="window.toggleGamifFold('dashboard')" class="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition">
          <div class="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
            <span class="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-300 font-extrabold">🔗 Lien avec mon quartier patrimonial 3D</span>
            ${claimableCount > 0 ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-400/35">${claimableCount} badge${claimableCount > 1 ? 's' : ''} à réclamer</span>` : ''}
          </div>
          <span class="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 shrink-0">
            <span>${isOpen ? 'Replier' : 'Déplier'}</span>
            <span>${isOpen ? '▴' : '▾'}</span>
          </span>
        </button>

        <div class="${isOpen ? '' : 'hidden'} px-4 py-3 border-t border-slate-200/60 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-3 text-xs">
            <span class="inline-flex items-center gap-1.5 font-extrabold text-orange-500">🔥 ${ns.streakDays}j sans superflu</span>
            <span class="text-slate-300 dark:text-slate-700">|</span>
            <span class="inline-flex items-center gap-1.5 font-bold ${gh.deltaAvg >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}">
              👻 Fantôme : ${gh.hasData ? `${gh.curRate.toFixed(1).replace('.', ',')} %${gh.hasHistory ? ` (${gh.deltaAvg >= 0 ? '+' : ''}${gh.deltaAvg.toFixed(1).replace('.', ',')} pts)` : ''}` : '—'}
            </span>
            <span class="text-slate-300 dark:text-slate-700">|</span>
            <button type="button" onclick="window.openAnalysesLudicFromLink()" class="inline-flex items-center gap-1 font-bold text-pink-600 dark:text-pink-300 hover:underline">
              ${tree.isSakura ? '🌸' : '🌳'} Arbre Niv. ${tree.stage}/5${tree.isFlowering ? ' (En fleurs !)' : ''}
            </button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="window.openBadgesHallModal()" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-400/35 hover:bg-amber-500/25 transition">
              <span>🏆 Badges : ${unlockedCount}/${badges.length}</span>
              ${claimableCount > 0 ? `<span class="px-1.5 py-0.2 rounded-full text-[9px] bg-emerald-500 text-white">+${claimableCount}</span>` : ''}
            </button>
            <button type="button" onclick="switchView('quartier')" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-indigo-600 text-white hover:opacity-95 transition">
              <span>🗺️ Ouvrir le Quartier</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function renderBadgesHallModal() {
    const body = document.getElementById('badges-hall-body');
    const prog = document.getElementById('badges-hall-progress');
    const claimAllBtn = document.getElementById('btn-claim-all-badges');
    if (!body) return;

    const badges = getInvestorBadges();
    const unlocked = badges.filter(b => b.unlocked).length;
    const claimable = badges.filter(b => b.unlocked && !b.claimed);
    const totalClaimPE = claimable.reduce((s, b) => s + b.reward, 0);

    if (prog) prog.textContent = `${unlocked} / ${badges.length} badges débloqués (${Math.round((unlocked / badges.length) * 100)} %)`;
    if (claimAllBtn) {
      claimAllBtn.classList.toggle('hidden', claimable.length === 0);
      if (claimable.length > 0) claimAllBtn.textContent = `🎁 Tout réclamer (+${formatPE(totalClaimPE)})`;
    }

    body.innerHTML = badges.map(b => `
      <div class="pf-soft-panel p-3 rounded-xl border transition space-y-1.5 ${
        b.unlocked
          ? (b.claimed ? 'bg-emerald-50/50 dark:bg-emerald-500/10 border-emerald-400/35' : 'bg-amber-50/70 dark:bg-amber-500/15 border-amber-400/60 ring-1 ring-amber-400/30')
          : 'bg-slate-100/60 dark:bg-slate-900/50 border-dashed border-slate-300/70 dark:border-slate-700/70 opacity-65'
      }">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0 ${b.unlocked ? 'bg-amber-400/20' : 'bg-slate-200 dark:bg-slate-800 grayscale'}">${b.icon}</span>
            <div class="min-w-0">
              <div class="text-xs font-extrabold truncate">${b.unlocked ? '' : '🔒 '}${b.title}</div>
              <div class="text-[10px] font-bold text-slate-400">${b.cat}</div>
            </div>
          </div>
          <span class="text-[10px] font-extrabold shrink-0 ${b.claimed ? 'text-emerald-500' : 'text-blue-600 dark:text-blue-400'}">${b.claimed ? '✓ Acquis' : `+${formatPE(b.reward)}`}</span>
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">${b.desc}</p>
        ${b.unlocked && !b.claimed
          ? `<button type="button" onclick="window.claimInvestorBadge('${b.id}')" class="w-full py-1.5 rounded-lg text-[10px] font-extrabold bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs hover:opacity-95 transition">🎁 Réclamer +${formatPE(b.reward)}</button>`
          : ''}
      </div>
    `).join('');
  }

  // ==========================================================================
  // 7. API GLOBALE EXPOSÉE
  // ==========================================================================

  window.getSavingsTreeMetrics = getSavingsTreeMetrics;
  window.buildSavingsTreeMesh = buildSavingsTreeMesh;
  window.animateSavingsTreePetals = animateSavingsTreePetals;
  window.getInvestorBadges = getInvestorBadges;
  window.reconcileRetroactiveBadgeRewards = reconcileRetroactiveBadgeRewards;
  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => { try { reconcileRetroactiveBadgeRewards(false); } catch (e) {} }, 900);
  });
  window.getNpcMiniQuests = getNpcMiniQuests;
  window.renderBudgetGamificationStrip = renderBudgetGamificationStrip;
  window.renderDashboardGamificationSummary = renderDashboardGamificationSummary;

  window.toggleGamifFold = function (area) {
    gamifFoldState[area] = !gamifFoldState[area];
    if (typeof playFX === 'function') playFX('tab');
    if (area === 'dashboard') renderDashboardGamificationSummary();
    if (area === 'budget') renderBudgetGamificationStrip();
  };

  window.openAnalysesLudicFromLink = function () {
    if (typeof window.setAnalysesViewMode === 'function') window.setAnalysesViewMode('ludic', false);
    if (typeof switchView === 'function') switchView('analyses');
  };

  window.openBadgesHallModal = function () {
    const modal = document.getElementById('modal-badges-hall');
    if (!modal) return;
    renderBadgesHallModal();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (typeof playFX === 'function') playFX('tab');
    if (typeof lucide !== 'undefined') lucide.createIcons();
  };

  window.closeBadgesHallModal = function () {
    const modal = document.getElementById('modal-badges-hall');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  };

  window.claimInvestorBadge = function (badgeId) {
    const b = getInvestorBadges().find(x => x.id === badgeId);
    if (!b || !b.unlocked || b.claimed) return;
    if (addBonusToQuartier('claimedBadges', b.id, b.reward, `🏆 Badge : ${b.title}`)) {
      if (typeof showToast === 'function') showToast(`🏆 Badge « ${b.title} » réclamé (+${formatPE(b.reward)}) !`, 'success');
      renderBadgesHallModal();
      renderBudgetGamificationStrip();
      renderDashboardGamificationSummary();
    }
  };

  window.claimAllInvestorBadges = function () {
    const claimable = getInvestorBadges().filter(b => b.unlocked && !b.claimed);
    if (!claimable.length) return;
    let total = 0;
    claimable.forEach(b => {
      if (addBonusToQuartier('claimedBadges', b.id, b.reward, `🏆 Badge : ${b.title}`)) total += b.reward;
    });
    if (typeof showToast === 'function') showToast(`🏆 ${claimable.length} badges réclamés (+${formatPE(total)}) !`, 'success');
    renderBadgesHallModal();
    renderBudgetGamificationStrip();
    renderDashboardGamificationSummary();
  };

  window.toggleNoSpendConfig = function () {
    const el = document.getElementById('nospend-cat-config');
    if (el) el.classList.toggle('hidden');
  };

  window.toggleNoSpendCategory = function (cat) {
    const q = ensureGamifState();
    if (!q) return;
    const idx = q.noSpendCategories.indexOf(cat);
    if (idx >= 0) q.noSpendCategories.splice(idx, 1);
    else q.noSpendCategories.push(cat);
    if (typeof saveState === 'function') saveState();
    renderBudgetGamificationStrip();
    const el = document.getElementById('nospend-cat-config');
    if (el) el.classList.remove('hidden');
  };

  window.claimNoSpendMilestone = function (days) {
    const m = NO_SPEND_MILESTONES.find(x => x.days === days);
    const st = getNoSpendStreakStatus();
    if (!m || st.bestStreak < m.days || st.claimed[`d${m.days}`]) return;
    if (addBonusToQuartier('claimedNoSpend', `d${m.days}`, m.reward, `🔥 Série sans superflu (${m.label})`)) {
      if (typeof showToast === 'function') showToast(`🔥 Bravo ! Palier ${m.label} réclamé (+${formatPE(m.reward)}) !`, 'success');
      renderBudgetGamificationStrip();
      renderDashboardGamificationSummary();
    }
  };

  window.claimNpcMiniQuest = function (npcId) {
    const mq = getNpcMiniQuests().find(x => x.npcId === npcId);
    if (!mq || !mq.done || mq.claimed) return;
    if (addBonusToQuartier('claimedNpcQuests', mq.npcId, mq.reward, `💬 Quête de ${mq.npcName} : ${mq.title}`)) {
      if (typeof showToast === 'function') showToast(`🎁 ${mq.npcName} vous remercie ! +${formatPE(mq.reward)} crédités !`, 'success');
      if (typeof window.renderQuartierHUD === 'function') window.renderQuartierHUD();
    }
  };

  window.setSavingsTreeStyle = function (styleId) {
    const q = ensureGamifState();
    if (!q) return;
    q.treeStyle = ['auto', 'oak', 'sakura', 'sequoia'].includes(styleId) ? styleId : 'auto';
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('tab');
    if (typeof window.renderAnalysesLudic3D === 'function') window.renderAnalysesLudic3D();
    if (typeof window._Q3D_rebuildSavingsTree === 'function') window._Q3D_rebuildSavingsTree();
  };
})();
