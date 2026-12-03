/* ============================================================================
 * PatriFlow v8.1.0 — Gamification de l'Épargne, Arbre 3D & Salle des Trophées
 * - Mode Simplifié : 100 % absent des onglets sérieux (Vue d'ensemble & Budget)
 * - Mode Expert : replié par défaut dans l'accordéon discret
 *   « Lien avec mon quartier patrimonial 3D »
 * - Série « Sans dépense superflue » (No-Spend Streak) + paliers 3 / 7 / 14 j
 * - Mode « Fantôme » (défi contre ta moyenne 3 mois & ton record personnel)
 * - Salle des Trophées & Badges d'Investisseur (20 badges récompensés en P€)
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
    { s: 1, label: 'La Petite Tige', months: 0, euros: 0, req: 'Départ (0 mois)' },
    { s: 2, label: 'Jeune Pousse', months: 1, euros: 250, req: '1 mois ou 250 €' },
    { s: 3, label: 'Arbrisseau Vigoureux', months: 3, euros: 1000, req: '3 mois ou 1 000 €' },
    { s: 4, label: 'Jeune Arbre', months: 6, euros: 2500, req: '6 mois ou 2 500 €' },
    { s: 5, label: 'Grand Arbre Florissant', months: 9, euros: 7500, req: '9 mois ou 7 500 €' },
    { s: 6, label: 'Vénérable Ancêtre', months: 12, euros: 20000, req: '12 mois ou 20 000 €' },
    { s: 7, label: 'Arbre Centenaire Légendaire', months: 18, euros: 50000, req: '18 mois ou 50 000 €' }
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
      if (monthsWithSavings >= stDef.months || totalSavedAllTime >= stDef.euros) {
        stageObj = stDef;
        break;
      }
    }

    const q = ensureGamifState();
    const theme = typeof getCurrentTheme === 'function' ? getCurrentTheme() : 'dark';
    const pref = (q && ['auto', 'oak', 'sakura', 'sequoia'].includes(q.treeStyle)) ? q.treeStyle : 'auto';
    const species = pref === 'auto' ? ((theme === 'girly' || isFlowering) ? 'sakura' : 'oak') : pref;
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
  // 3. SALLE DES TROPHÉES & BADGES D'INVESTISSEUR (20 BADGES RÉELS)
  // ==========================================================================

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
      { id: 'b_first_save', cat: 'Épargne', icon: '🌱', title: 'Première graine', desc: 'Enregistrer au moins 1 mois d’épargne positive.', reward: 5000, unlocked: tree.monthsWithSavings >= 1 },
      { id: 'b_rate_15', cat: 'Épargne', icon: '🌸', title: 'Arbre en fleurs (15 %)', desc: 'Dépasser 15 % de taux d’épargne réel sur le mois.', reward: 10000, unlocked: tree.currentRate >= 15 || tree.monthsAbove15 >= 1 },
      { id: 'b_rate_30', cat: 'Épargne', icon: '🚀', title: 'Super Épargnant (30 %)', desc: 'Atteindre 30 % de taux d’épargne réel sur un mois.', reward: 20000, unlocked: tree.currentRate >= 30 },
      { id: 'b_streak_3m', cat: 'Épargne', icon: '🔥', title: 'Régularité d’acier', desc: 'Enchaîner 3 mois consécutifs d’épargne.', reward: 15000, unlocked: tree.streakMonths >= 3 },
      { id: 'b_pile_poil', cat: 'Budget', icon: '🎯', title: 'Budget Pile poil', desc: 'Zéro catégorie en dépassement rouge sur le mois.', reward: 12000, unlocked: pilePoilOk },
      { id: 'b_nospend_7', cat: 'Budget', icon: '🧘', title: 'Semaine Zen', desc: '7 jours consécutifs sans dépense superflue.', reward: 15000, unlocked: noSpend.bestStreak >= 7 },
      { id: 'b_precaution_10k', cat: 'Patrimoine', icon: '🛡️', title: 'Matelas Blindé', desc: 'Atteindre 10 000 € sur vos Livrets d’épargne.', reward: 15000, unlocked: livretsVal >= 10000 },
      { id: 'b_bourse_1k', cat: 'Patrimoine', icon: '📈', title: 'Premiers pas en Bourse', desc: 'Détenir au moins 1 000 € sur PEA ou CTO.', reward: 10000, unlocked: bourseVal >= 1000 },
      { id: 'b_bourse_25k', cat: 'Patrimoine', icon: '🏛️', title: 'Pilier Boursier', desc: 'Dépasser 25 000 € investis en Actions / ETF.', reward: 25000, unlocked: bourseVal >= 25000 },
      { id: 'b_crypto_500', cat: 'Patrimoine', icon: '🪙', title: 'Explorateur Crypto', desc: 'Détenir au moins 500 € en CryptoMonnaies.', reward: 10000, unlocked: cryptoVal >= 500 },
      { id: 'b_divers_4', cat: 'Patrimoine', icon: '⚖️', title: 'Portefeuille Équilibré', desc: 'Avoir au moins 4 enveloppes actives.', reward: 15000, unlocked: activePoches >= 4 },
      { id: 'b_cap_10k', cat: 'Patrimoine', icon: '💎', title: 'Cap des 10 000 €', desc: 'Atteindre 10 000 € de patrimoine financier hors CC.', reward: 15000, unlocked: pFin.totalActuel >= 10000 },
      { id: 'b_cap_50k', cat: 'Patrimoine', icon: '👑', title: 'Cap des 50 000 €', desc: 'Atteindre 50 000 € de patrimoine financier hors CC.', reward: 30000, unlocked: pFin.totalActuel >= 50000 },
      { id: 'b_cap_100k', cat: 'Patrimoine', icon: '🏆', title: 'Club des 100K', desc: 'Atteindre 100 000 € de patrimoine net global.', reward: 50000, unlocked: (pAll.totalActuel + immoStats.valeur - immoStats.dette) >= 100000 },
      { id: 'b_immo_owner', cat: 'Immobilier', icon: '🏠', title: 'Propriétaire', desc: 'Détenir au moins 1 bien immobilier dans PatriFlow.', reward: 15000, unlocked: immoList.length >= 1 },
      { id: 'b_passive_100', cat: 'Revenus', icon: '💸', title: 'Rente naissante', desc: 'Générer au moins 100 € de revenus passifs sur le mois.', reward: 20000, unlocked: Number(bStats.revenusPassifs || 0) >= 100 },
      { id: 'b_goal_1', cat: 'Objectifs', icon: '⭐', title: 'Objectif Accompli', desc: 'Atteindre au moins 1 objectif patrimonial à 100 %.', reward: 15000, unlocked: goalsReached >= 1 },
      { id: 'b_mayor_5', cat: 'Quartier', icon: '🏗️', title: 'Maire Bâtisseur', desc: 'Installer au moins 5 biens dans votre quartier 3D.', reward: 10000, unlocked: placements.length >= 5 },
      { id: 'b_mayor_ext', cat: 'Quartier', icon: '🗺️', title: 'Grand Urbaniste', desc: 'Débloquer au moins 1 extension de terrain 3D.', reward: 20000, unlocked: extCount >= 1 },
      { id: 'b_happy_90', cat: 'Quartier', icon: '🐬', title: 'Paradis des Dauphins', desc: 'Atteindre 90 % de bonheur dans votre ville côtière.', reward: 25000, unlocked: city.happiness >= 90 }
    ];

    const claimed = (q && q.claimedBadges) ? q.claimedBadges : {};
    return defs.map(d => ({ ...d, claimed: Boolean(claimed[d.id]) }));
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

  const _gamBarkCache = {};
  let _gamLeafGeo = null;
  let _gamHaloTex = null;

  function treeRand(seed) {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function getBarkPBR(species) {
    const key = species || 'oak';
    if (_gamBarkCache[key] || typeof document === 'undefined' || typeof THREE === 'undefined') {
      return _gamBarkCache[key] || { map: null, normalMap: null };
    }
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const hBuf = new Float32Array(size * size);

    const pal = key === 'sequoia'
      ? { r: 146, g: 64, b: 36, vr: 32, vg: 18, vb: 12 }
      : (key === 'sakura'
        ? { r: 92, g: 60, b: 56, vr: 22, vg: 16, vb: 16 }
        : { r: 112, g: 72, b: 40, vr: 28, vg: 20, vb: 14 });

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const ridge = Math.sin(u * Math.PI * 22 + Math.sin(v * Math.PI * 6) * 1.4) * 0.5 + 0.5;
        const fine = Math.sin(u * Math.PI * 56 + v * 10) * 0.5 + 0.5;
        const grain = treeRand(x * 0.7 + y * 13.3);
        const lenticel = (key === 'sakura' && (y % 22 < 2) && ((x + y * 5) % 44 < 16)) ? -0.35 : 0;
        const h = Math.max(0, Math.min(1, ridge * 0.58 + fine * 0.24 + grain * 0.18 + lenticel));
        hBuf[y * size + x] = h;
        const f = (h - 0.5) * 2.0;
        const idx = (y * size + x) * 4;
        d[idx]     = Math.max(15, Math.min(240, Math.round(pal.r + f * pal.vr)));
        d[idx + 1] = Math.max(12, Math.min(220, Math.round(pal.g + f * pal.vg)));
        d[idx + 2] = Math.max(10, Math.min(200, Math.round(pal.b + f * pal.vb)));
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const nc = document.createElement('canvas');
    nc.width = size; nc.height = size;
    const nctx = nc.getContext('2d');
    const nimg = nctx.createImageData(size, size);
    const nd = nimg.data;
    const str = 3.2;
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
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 3);
    if (THREE.sRGBEncoding) map.encoding = THREE.sRGBEncoding;

    const normalMap = new THREE.CanvasTexture(nc);
    normalMap.wrapS = THREE.RepeatWrapping;
    normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.repeat.set(2, 3);

    const pack = { map, normalMap };
    _gamBarkCache[key] = pack;
    return pack;
  }

  function getTreeHaloTexture() {
    if (_gamHaloTex || typeof document === 'undefined' || typeof THREE === 'undefined') return _gamHaloTex;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(254, 249, 195, 0.96)');
    g.addColorStop(0.32, 'rgba(250, 204, 21, 0.48)');
    g.addColorStop(0.68, 'rgba(245, 158, 11, 0.14)');
    g.addColorStop(1.0, 'rgba(245, 158, 11, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    _gamHaloTex = tex;
    return tex;
  }

  function getSculptedLeafGeo() {
    if (_gamLeafGeo) return _gamLeafGeo;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(0.24, 0.14, 0.28, 0.56, 0, 0.92);
    shape.bezierCurveTo(-0.28, 0.56, -0.24, 0.14, 0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 10
    });
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const arch = Math.sin(vy * Math.PI * 0.95) * 0.085 - vy * vy * 0.11;
      const vFold = Math.abs(vx) * 0.16;
      pos.setZ(i, vz + arch + vFold);
    }
    geo.computeVertexNormals();
    _gamLeafGeo = geo;
    return geo;
  }

  function buildTaperedBranchMesh(points, rStart, rEnd, tSegs, rSegs, material, fluteAmp = 0) {
    const curve = new THREE.CatmullRomCurve3(points);
    const frames = curve.computeFrenetFrames(tSegs, false);
    const ringVerts = rSegs + 1;
    const positions = [];
    const uvs = [];
    const indices = [];
    const p = new THREE.Vector3();
    const normal = new THREE.Vector3();

    for (let i = 0; i <= tSegs; i++) {
      const t = i / tSegs;
      curve.getPointAt(t, p);
      const flare = t < 0.22 ? Math.pow(1 - t / 0.22, 2) * rStart * 0.34 : 0;
      const baseR = rStart * (1 - t) + rEnd * t + flare;
      const N = frames.normals[i];
      const B = frames.binormals[i];
      for (let j = 0; j <= rSegs; j++) {
        const u = j / rSegs;
        const theta = u * Math.PI * 2;
        const flute = fluteAmp > 0 ? Math.sin(theta * 5 + t * 2.5) * fluteAmp * (1 - t) * baseR : 0;
        const rad = Math.max(0.006, baseR + flute);
        const sinT = Math.sin(theta);
        const cosT = -Math.cos(theta);
        normal.set(
          cosT * N.x + sinT * B.x,
          cosT * N.y + sinT * B.y,
          cosT * N.z + sinT * B.z
        ).normalize();
        positions.push(p.x + rad * normal.x, p.y + rad * normal.y, p.z + rad * normal.z);
        uvs.push(u, t * 2.5);
      }
    }
    for (let i = 0; i < tSegs; i++) {
      for (let j = 0; j < rSegs; j++) {
        const a = i * ringVerts + j;
        const b = (i + 1) * ringVerts + j;
        const c = (i + 1) * ringVerts + (j + 1);
        const d = i * ringVerts + (j + 1);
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

  function makeOrganicFoliageCloud(rx, ry, rz, material, seed) {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n = Math.sin(vx * 3.4 + seed) * Math.cos(vy * 3.8 - seed * 0.7) * Math.sin(vz * 3.2 + seed * 1.3);
      const disp = 1.0 + n * 0.16;
      pos.setXYZ(i, vx * rx * disp, vy * ry * disp, vz * rz * disp);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, material);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  function createHangingLantern(scale) {
    const lg = new THREE.Group();
    const ironM = smoothMat(0x1E293B, { metalness: 0.75, roughness: 0.32 });
    const goldM = smoothMat(0xF59E0B, { metalness: 0.82, roughness: 0.22 });
    const glowM = smoothMat(0xFEF08A, { emissive: 0xFBBF24, emissiveIntensity: 1.35, roughness: 0.18 });

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * scale, 0.012 * scale, 0.34 * scale, 6), ironM);
    cord.position.y = -0.17 * scale;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14 * scale, 0.10 * scale, 6), goldM);
    cap.position.y = -0.35 * scale;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * scale, 0.08 * scale, 0.19 * scale, 6), glowM);
    core.position.y = -0.47 * scale;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * scale, 0.05 * scale, 0.05 * scale, 6), goldM);
    base.position.y = -0.58 * scale;
    lg.add(cord, cap, core, base);

    const hTex = getTreeHaloTexture();
    if (hTex) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: hTex, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.position.y = -0.47 * scale;
      sp.scale.set(0.85 * scale, 0.85 * scale, 1);
      lg.add(sp);
    }
    return lg;
  }

  function createButterflyMesh(colorHex, scale) {
    const bg = new THREE.Group();
    const wMat = smoothMat(colorHex, { emissive: colorHex, emissiveIntensity: 0.35, side: THREE.DoubleSide, roughness: 0.4 });
    const wingGeo = new THREE.CircleGeometry(0.11 * scale, 8);
    const leftW = new THREE.Group();
    const lwM = new THREE.Mesh(wingGeo, wMat);
    lwM.position.set(-0.08 * scale, 0, 0);
    lwM.scale.set(1.25, 0.85, 1);
    leftW.add(lwM);
    const rightW = new THREE.Group();
    const rwM = new THREE.Mesh(wingGeo, wMat);
    rwM.position.set(0.08 * scale, 0, 0);
    rwM.scale.set(1.25, 0.85, 1);
    rightW.add(rwM);
    bg.add(leftW, rightW);
    bg.userData.leftWing = leftW;
    bg.userData.rightWing = rightW;
    return bg;
  }

  function createSoaringBirdMesh(scale) {
    const bg = new THREE.Group();
    const birdM = smoothMat(0xF8FAFC, { emissive: 0xBAE6FD, emissiveIntensity: 0.25, roughness: 0.45 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.065 * scale, 8, 6), birdM);
    body.scale.set(0.75, 0.65, 2.0);
    bg.add(body);
    const lw = new THREE.Group();
    const lwm = new THREE.Mesh(new THREE.BoxGeometry(0.28 * scale, 0.02 * scale, 0.11 * scale), birdM);
    lwm.position.set(-0.14 * scale, 0, 0);
    lw.add(lwm);
    const rw = new THREE.Group();
    const rwm = new THREE.Mesh(new THREE.BoxGeometry(0.28 * scale, 0.02 * scale, 0.11 * scale), birdM);
    rwm.position.set(0.14 * scale, 0, 0);
    rw.add(rwm);
    bg.add(lw, rw);
    bg.userData.leftWing = lw;
    bg.userData.rightWing = rw;
    return bg;
  }

  function buildSavingsTreeMesh(metrics, scale = 1.0) {
    const g = new THREE.Group();
    const st = Math.max(1, Math.min(7, Number(metrics && metrics.stage) || 1));
    const species = (metrics && metrics.species) || (metrics && metrics.isSakura ? 'sakura' : 'oak');
    const sakura = species === 'sakura';
    const sequoia = species === 'sequoia';
    const flowering = Boolean(metrics && metrics.isFlowering);

    const swayPivot = new THREE.Group();
    g.add(swayPivot);

    const moundRTop = (0.72 + st * 0.24) * scale;
    const moundRBot = (0.98 + st * 0.29) * scale;
    const moundH = (0.24 + st * 0.045) * scale;
    const moundCol = st <= 2 ? 0x6B4F35 : (sakura ? 0x22C55E : (sequoia ? 0x166534 : 0x16A34A));
    const mound = new THREE.Mesh(
      new THREE.CylinderGeometry(moundRTop, moundRBot, moundH, 24),
      smoothMat(moundCol, { roughness: 0.90 })
    );
    mound.position.y = moundH * 0.5;
    mound.receiveShadow = true;
    g.add(mound);

    if (st <= 2) {
      const soilCap = new THREE.Mesh(
        new THREE.SphereGeometry(moundRTop * 0.62, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
        smoothMat(0x5C4033, { roughness: 0.95 })
      );
      soilCap.scale.set(1, 0.35, 1);
      soilCap.position.y = moundH * 0.94;
      g.add(soilCap);
    }

    const baseY = moundH * 0.96;

    const rockCount = st <= 2 ? 3 : (st >= 6 ? 8 : 5);
    const rockM = smoothMat(st >= 6 ? 0x64748B : 0x94A3B8, { roughness: 0.85, flatShading: true });
    for (let i = 0; i < rockCount; i++) {
      const a = (i / rockCount) * Math.PI * 2 + 0.35;
      const dist = moundRTop * (0.62 + treeRand(i + st * 7) * 0.30);
      const rSz = (0.07 + st * 0.025 + treeRand(i * 3) * 0.06) * scale;
      const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(rSz, 0), rockM);
      rk.scale.set(1.35, 0.62, 1.05);
      rk.position.set(Math.cos(a) * dist, baseY + rSz * 0.2, Math.sin(a) * dist);
      rk.rotation.y = a;
      g.add(rk);
    }

    if (st >= 2) {
      const tuftCount = Math.min(14, st * 2);
      const tuftM = smoothMat(sakura ? 0x10B981 : 0x15803D, { roughness: 0.82 });
      for (let i = 0; i < tuftCount; i++) {
        const a = (i / tuftCount) * Math.PI * 2 + 0.15;
        const dist = moundRTop * (0.48 + treeRand(i * 5 + 2) * 0.44);
        const h = (0.14 + treeRand(i * 11) * 0.16) * scale;
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.065 * scale, h, 5), tuftM);
        tuft.position.set(Math.cos(a) * dist, baseY + h * 0.45, Math.sin(a) * dist);
        tuft.rotation.z = (treeRand(i) - 0.5) * 0.35;
        g.add(tuft);
      }
    }

    if (st >= 5) {
      const wfCols = sakura ? [0xF9A8D4, 0xFFF1F2, 0xFDE047] : [0xFDE047, 0xF472B6, 0xE0F2FE];
      for (let i = 0; i < (st >= 7 ? 14 : 9); i++) {
        const a = treeRand(i * 19 + 4) * Math.PI * 2;
        const dist = moundRTop * (0.42 + treeRand(i * 23) * 0.48);
        const fc = wfCols[i % wfCols.length];
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.055 * scale, 6, 6), smoothMat(fc, { emissive: fc, emissiveIntensity: 0.35 }));
        fl.position.set(Math.cos(a) * dist, baseY + 0.06 * scale, Math.sin(a) * dist);
        g.add(fl);
      }
    }
    if (st >= 6) {
      const capM = smoothMat(0xEF4444, { roughness: 0.55 });
      const stemM = smoothMat(0xFEF3C7, { roughness: 0.78 });
      for (let i = 0; i < 4; i++) {
        const a = i * 1.65 + 0.8;
        const dist = moundRTop * 0.52;
        const ms = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * scale, 0.032 * scale, 0.11 * scale, 6), stemM);
        ms.position.set(Math.cos(a) * dist, baseY + 0.055 * scale, Math.sin(a) * dist);
        const mc = new THREE.Mesh(new THREE.SphereGeometry(0.072 * scale, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), capM);
        mc.position.set(Math.cos(a) * dist, baseY + 0.105 * scale, Math.sin(a) * dist);
        g.add(ms, mc);
      }
    }

    const barkPack = getBarkPBR(species);
    const barkMat = new THREE.MeshStandardMaterial({
      color: 0xFFFFFF,
      map: barkPack.map,
      normalMap: barkPack.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.86,
      metalness: 0.03
    });

    const leafPalette = sakura
      ? [0xDB2777, 0xF472B6, 0xF9A8D4, 0xFFF1F2]
      : (sequoia
        ? [0x064E3B, 0x065F46, 0x15803D, 0x22C55E]
        : [0x14532D, 0x15803D, 0x22C55E, 0x4ADE80]);
    const leafMats = leafPalette.map((col, idx) => smoothMat(col, {
      roughness: idx === 3 ? 0.48 : 0.62,
      emissive: sakura && flowering ? 0xEC4899 : (flowering && idx >= 2 ? 0x15803D : 0x000000),
      emissiveIntensity: flowering ? (sakura ? 0.16 : 0.08) : 0
    }));

    const petals = [];
    const lanterns = [];
    const butterflies = [];
    const birds = [];
    let canopyTopY = baseY + 1.0 * scale;

    if (st === 1) {
      const stemMat = smoothMat(0x22C55E, { roughness: 0.52 });
      const stemPts = [
        new THREE.Vector3(0, baseY - 0.02 * scale, 0),
        new THREE.Vector3(0.03 * scale, baseY + 0.24 * scale, 0.01 * scale),
        new THREE.Vector3(0.07 * scale, baseY + 0.48 * scale, 0.02 * scale),
        new THREE.Vector3(0.04 * scale, baseY + 0.66 * scale, 0.01 * scale)
      ];
      swayPivot.add(buildTaperedBranchMesh(stemPts, 0.036 * scale, 0.016 * scale, 10, 8, stemMat));

      const leafGeo = getSculptedLeafGeo();
      const leafCol = sakura ? 0xF472B6 : (sequoia ? 0x15803D : 0x4ADE80);
      const mainLeaf = new THREE.Mesh(leafGeo, smoothMat(leafCol, { roughness: 0.42, emissive: leafCol, emissiveIntensity: 0.12 }));
      mainLeaf.scale.setScalar(0.56 * scale);
      mainLeaf.position.set(0.04 * scale, baseY + 0.62 * scale, 0.01 * scale);
      mainLeaf.rotation.set(0.45, 0.25, -0.78);
      mainLeaf.castShadow = true;
      swayPivot.add(mainLeaf);

      const babyLeaf = new THREE.Mesh(leafGeo, smoothMat(0x86EFAC, { roughness: 0.45 }));
      babyLeaf.scale.setScalar(0.24 * scale);
      babyLeaf.position.set(0.05 * scale, baseY + 0.45 * scale, 0.01 * scale);
      babyLeaf.rotation.set(-0.25, -0.4, 0.85);
      swayPivot.add(babyLeaf);

      const dew = new THREE.Mesh(new THREE.SphereGeometry(0.026 * scale, 8, 8), smoothMat(0xE0F2FE, { emissive: 0x38BDF8, emissiveIntensity: 0.6, roughness: 0.08, metalness: 0.3 }));
      dew.position.set(0.22 * scale, baseY + 0.74 * scale, 0.07 * scale);
      swayPivot.add(dew);
      canopyTopY = baseY + 0.95 * scale;
    } else if (st === 2) {
      const youngBark = smoothMat(0x65A30D, { roughness: 0.68 });
      const stemPts = [
        new THREE.Vector3(0, baseY - 0.02 * scale, 0),
        new THREE.Vector3(0.05 * scale, baseY + 0.42 * scale, 0.03 * scale),
        new THREE.Vector3(-0.04 * scale, baseY + 0.86 * scale, -0.02 * scale),
        new THREE.Vector3(0.02 * scale, baseY + 1.24 * scale, 0.01 * scale)
      ];
      swayPivot.add(buildTaperedBranchMesh(stemPts, 0.068 * scale, 0.024 * scale, 12, 8, youngBark));

      const leafGeo = getSculptedLeafGeo();
      const twigs = [
        { p: [0.02, 0.56, 0.02], end: [0.36, 0.86, 0.14] },
        { p: [-0.02, 0.78, -0.01], end: [-0.34, 1.08, -0.14] },
        { p: [0.01, 0.98, 0.0], end: [0.16, 1.24, -0.26] }
      ];
      twigs.forEach((tw, idx) => {
        swayPivot.add(buildTaperedBranchMesh([
          new THREE.Vector3(tw.p[0] * scale, baseY + tw.p[1] * scale, tw.p[2] * scale),
          new THREE.Vector3(tw.end[0] * scale, baseY + tw.end[1] * scale, tw.end[2] * scale)
        ], 0.026 * scale, 0.012 * scale, 6, 6, youngBark));

        for (let k = 0; k < 2; k++) {
          const lf = new THREE.Mesh(leafGeo, leafMats[(idx + k + 1) % leafMats.length]);
          lf.scale.setScalar((0.36 + k * 0.08) * scale);
          lf.position.set(tw.end[0] * scale, baseY + tw.end[1] * scale, tw.end[2] * scale);
          lf.rotation.set(0.35 + k * 0.3, idx * 2.1 + k * 1.4, (k === 0 ? -0.65 : 0.55));
          swayPivot.add(lf);
        }
      });
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        const lf = new THREE.Mesh(leafGeo, leafMats[2 + (k % 2)]);
        lf.scale.setScalar(0.42 * scale);
        lf.position.set(0.02 * scale, baseY + 1.22 * scale, 0.01 * scale);
        lf.rotation.set(0.48, a, -0.42);
        swayPivot.add(lf);
      }
      canopyTopY = baseY + 1.65 * scale;
    } else {
      const trunkHeights = { 3: 1.65, 4: 2.25, 5: 2.85, 6: 3.45, 7: 4.15 };
      const trunkRads = { 3: 0.14, 4: 0.22, 5: 0.31, 6: 0.44, 7: 0.58 };
      const tH = (trunkHeights[st] || 2.5) * (sequoia ? 1.18 : 1.0) * scale;
      const rBot = (trunkRads[st] || 0.25) * (sequoia ? 1.08 : 1.0) * scale;
      const rTop = rBot * (sequoia ? 0.18 : 0.42);

      const twist = sakura ? 0.34 : (sequoia ? 0.07 : 0.16);
      const trunkPts = [
        new THREE.Vector3(0, baseY - 0.05 * scale, 0),
        new THREE.Vector3(twist * 0.45 * scale, baseY + tH * 0.33, twist * 0.28 * scale),
        new THREE.Vector3(-twist * 0.38 * scale, baseY + tH * 0.68, twist * 0.36 * scale),
        new THREE.Vector3(twist * 0.15 * scale, baseY + tH, -twist * 0.12 * scale)
      ];
      swayPivot.add(buildTaperedBranchMesh(trunkPts, rBot, rTop, 16, 12, barkMat, st >= 6 ? 0.16 : 0.06));

      if (st >= 4) {
        const rootCount = st === 4 ? 4 : (st === 5 ? 5 : (st === 6 ? 6 : 7));
        for (let i = 0; i < rootCount; i++) {
          const a = (i / rootCount) * Math.PI * 2 + treeRand(i + 11) * 0.3;
          const rLen = (0.55 + (st - 3) * 0.32) * scale;
          const rPts = [
            new THREE.Vector3(Math.cos(a) * rBot * 0.45, baseY + (0.28 + (st - 4) * 0.16) * scale, Math.sin(a) * rBot * 0.45),
            new THREE.Vector3(Math.cos(a) * (rBot * 0.85 + rLen * 0.48), baseY + 0.18 * scale, Math.sin(a) * (rBot * 0.85 + rLen * 0.48)),
            new THREE.Vector3(Math.cos(a) * (rBot * 0.85 + rLen), baseY - 0.03 * scale, Math.sin(a) * (rBot * 0.85 + rLen))
          ];
          swayPivot.add(buildTaperedBranchMesh(rPts, rBot * 0.46, rBot * 0.10, 8, 7, barkMat));
        }
      }

      const crownCenterX = trunkPts[3].x;
      const crownCenterZ = trunkPts[3].z;
      const topY = baseY + tH;

      if (sequoia) {
        const tiers = st === 3 ? 3 : (st === 4 ? 4 : (st === 5 ? 5 : (st === 6 ? 6 : 8)));
        const startY = baseY + tH * 0.32;
        const spireH = tH * 0.92;
        canopyTopY = startY + spireH + 0.75 * scale;

        swayPivot.add(buildTaperedBranchMesh([
          trunkPts[3].clone(),
          new THREE.Vector3(0, startY + spireH * 0.92, 0)
        ], rTop, 0.03 * scale, 6, 7, barkMat));

        for (let ti = 0; ti < tiers; ti++) {
          const frac = ti / Math.max(1, tiers - 1);
          const ty = startY + frac * spireH;
          const tierR = (1.15 + (st - 2) * 0.34) * (1 - frac * 0.72) * scale;
          const bCount = Math.max(4, Math.round(7 - frac * 3));
          for (let bi = 0; bi < bCount; bi++) {
            const a = (bi / bCount) * Math.PI * 2 + ti * 0.65;
            const bx = Math.cos(a) * tierR;
            const bz = Math.sin(a) * tierR;
            const droop = (1 - frac) * 0.24 * scale;
            swayPivot.add(buildTaperedBranchMesh([
              new THREE.Vector3(0, ty + 0.12 * scale, 0),
              new THREE.Vector3(bx * 0.55, ty - droop * 0.4, bz * 0.55),
              new THREE.Vector3(bx * 0.92, ty - droop, bz * 0.92)
            ], rTop * (0.95 - frac * 0.55), 0.025 * scale, 6, 6, barkMat));

            const cMat = leafMats[Math.min(3, Math.floor(frac * 2.5) + (bi % 2))];
            const cl = makeOrganicFoliageCloud(tierR * 0.52, (0.28 + (1 - frac) * 0.16) * scale, tierR * 0.46, cMat, ti * 13 + bi * 5);
            cl.position.set(bx * 0.74, ty - droop * 0.35 + 0.10 * scale, bz * 0.74);
            swayPivot.add(cl);

            if (ti === 0 && ((st === 6 && bi === 0) || (st === 7 && bi % 2 === 0 && lanterns.length < 3))) {
              const lan = createHangingLantern(scale);
              lan.position.set(bx * 0.72, ty - droop * 0.65, bz * 0.72);
              swayPivot.add(lan);
              lanterns.push({ mesh: lan, phase: bi * 1.9 });
            }
          }
          const midCl = makeOrganicFoliageCloud(tierR * 0.62, 0.34 * scale, tierR * 0.62, leafMats[Math.min(3, Math.floor(frac * 3))], ti * 29);
          midCl.position.set(0, ty + 0.16 * scale, 0);
          swayPivot.add(midCl);
        }
        const apex = makeOrganicFoliageCloud(0.42 * scale, 0.75 * scale, 0.42 * scale, leafMats[3], 99);
        apex.position.set(0, startY + spireH + 0.25 * scale, 0);
        swayPivot.add(apex);
      } else {
        const mainBranches = st === 3 ? 3 : (st === 4 ? 5 : (st === 5 ? 6 : (st === 6 ? 7 : 8)));
        const bSpan = (0.85 + (st - 2) * 0.44) * (sakura ? 1.12 : 1.0) * scale;
        const bRise = (0.55 + (st - 2) * 0.24) * scale;
        const cloudAnchors = [];

        for (let i = 0; i < mainBranches; i++) {
          const a = (i / mainBranches) * Math.PI * 2 + treeRand(i + st * 3) * 0.32;
          const lenF = 0.84 + treeRand(i * 7 + 5) * 0.32;
          const rStart = rTop * (0.72 + treeRand(i * 11) * 0.16);
          const originY = topY - (0.28 + (i % 3) * 0.18) * scale;
          const midR = bSpan * 0.52 * lenF;
          const endR = bSpan * lenF;
          const midY = originY + bRise * 0.58;
          const endY = originY + bRise * (0.85 + (i % 2) * 0.28);

          const p0 = new THREE.Vector3(crownCenterX * 0.6, originY, crownCenterZ * 0.6);
          const p1 = new THREE.Vector3(crownCenterX + Math.cos(a) * midR, midY, crownCenterZ + Math.sin(a) * midR);
          const p2 = new THREE.Vector3(crownCenterX + Math.cos(a) * endR, endY, crownCenterZ + Math.sin(a) * endR);
          swayPivot.add(buildTaperedBranchMesh([p0, p1, p2], rStart, rStart * 0.28, 10, 8, barkMat));

          cloudAnchors.push({ x: p2.x, y: p2.y + 0.16 * scale, z: p2.z, r: (0.48 + (st - 2) * 0.17) * scale, tier: 1, seed: i * 17 });

          if (st >= 4) {
            const subCount = st >= 6 ? 2 : 1;
            for (let s = 0; s < subCount; s++) {
              const sa = a + (s === 0 ? 0.52 : -0.52);
              const subEnd = new THREE.Vector3(
                p1.x + Math.cos(sa) * bSpan * 0.48,
                p1.y + bRise * (0.55 + s * 0.25),
                p1.z + Math.sin(sa) * bSpan * 0.48
              );
              swayPivot.add(buildTaperedBranchMesh([p1.clone(), subEnd], rStart * 0.48, rStart * 0.14, 6, 6, barkMat));
              cloudAnchors.push({ x: subEnd.x, y: subEnd.y + 0.12 * scale, z: subEnd.z, r: (0.38 + (st - 3) * 0.13) * scale, tier: 2, seed: i * 31 + s * 13 });
            }
          }

          if ((st === 6 && i === 0) || (st === 7 && i % 3 === 0 && lanterns.length < 3)) {
            const lan = createHangingLantern(scale);
            lan.position.set(p1.x * 0.95, p1.y - 0.04 * scale, p1.z * 0.95);
            swayPivot.add(lan);
            lanterns.push({ mesh: lan, phase: i * 1.7 });
          }
        }

        cloudAnchors.push({ x: crownCenterX, y: topY + bRise * 1.15, z: crownCenterZ, r: (0.62 + (st - 2) * 0.22) * scale, tier: 3, seed: 77 });
        if (st >= 6) {
          cloudAnchors.push(
            { x: crownCenterX + 0.45 * scale, y: topY + bRise * 1.48, z: crownCenterZ - 0.35 * scale, r: (0.58 + (st - 5) * 0.18) * scale, tier: 3, seed: 88 },
            { x: crownCenterX - 0.45 * scale, y: topY + bRise * 1.44, z: crownCenterZ + 0.35 * scale, r: (0.56 + (st - 5) * 0.18) * scale, tier: 3, seed: 95 }
          );
        }

        cloudAnchors.forEach((anc, idx) => {
          const matIdx = anc.tier >= 3 ? 3 : (anc.tier === 2 ? 2 : (idx % 2 === 0 ? 1 : 0));
          const squashY = sakura ? 0.58 : 0.72;
          const cl = makeOrganicFoliageCloud(anc.r * 1.18, anc.r * squashY, anc.r * 1.12, leafMats[matIdx], anc.seed);
          cl.position.set(anc.x, anc.y, anc.z);
          swayPivot.add(cl);
          if (anc.y + anc.r * squashY > canopyTopY) canopyTopY = anc.y + anc.r * squashY;

          if (st >= 4 && idx % 2 === 0) {
            const hi = makeOrganicFoliageCloud(anc.r * 0.74, anc.r * squashY * 0.68, anc.r * 0.70, leafMats[3], anc.seed + 5);
            hi.position.set(anc.x, anc.y + anc.r * squashY * 0.48, anc.z);
            swayPivot.add(hi);
          }

          if ((flowering || st >= 5) && idx < 12) {
            const blCol = sakura ? 0xFFF1F2 : 0xFEF08A;
            const blMat = smoothMat(blCol, { emissive: blCol, emissiveIntensity: 0.65 });
            const cnt = st >= 7 ? 3 : 2;
            for (let f = 0; f < cnt; f++) {
              const fa = (f / cnt) * Math.PI * 2 + idx * 0.9;
              const bl = new THREE.Mesh(new THREE.SphereGeometry(0.085 * scale, 7, 6), blMat);
              bl.position.set(
                anc.x + Math.cos(fa) * anc.r * 0.98,
                anc.y + (treeRand(idx * 5 + f) - 0.3) * anc.r * 0.42,
                anc.z + Math.sin(fa) * anc.r * 0.98
              );
              swayPivot.add(bl);
            }
          }

          if (st === 7 && idx % 2 === 1 && idx < 11) {
            const goldFruit = new THREE.Mesh(
              new THREE.SphereGeometry(0.115 * scale, 10, 8),
              smoothMat(0xFACC15, { emissive: 0xF59E0B, emissiveIntensity: 0.55, metalness: 0.85, roughness: 0.16 })
            );
            goldFruit.position.set(anc.x, anc.y - anc.r * squashY * 0.78, anc.z);
            swayPivot.add(goldFruit);
          }
        });
      }

      if (st === 7) {
        const hTex = getTreeHaloTexture();
        if (hTex) {
          const crownHalo = new THREE.Sprite(new THREE.SpriteMaterial({
            map: hTex,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          }));
          crownHalo.position.set(0, canopyTopY * 0.78, 0);
          crownHalo.scale.set(6.2 * scale, 6.2 * scale, 1);
          g.add(crownHalo);
          g.userData.crownHalo = crownHalo;
        }
      }
    }

    if (flowering || st === 7) {
      const pCount = st >= 6 ? 24 : (st >= 4 ? 16 : 10);
      const pCol = sakura ? 0xFBCFE8 : 0xFEF08A;
      const pMat = smoothMat(pCol, { emissive: sakura ? 0xF472B6 : 0xFACC15, emissiveIntensity: 0.6, transparent: true, opacity: 0.9 });
      for (let i = 0; i < pCount; i++) {
        const pet = new THREE.Mesh(new THREE.SphereGeometry(0.068 * scale, 6, 5), pMat);
        pet.scale.set(1.45, 0.32, 0.95);
        const ang = (i / pCount) * Math.PI * 2;
        const rad = (0.65 + (i % 5) * (0.28 + st * 0.055)) * scale;
        const py = baseY + (0.4 + treeRand(i * 17) * (canopyTopY - baseY));
        pet.position.set(Math.cos(ang) * rad, py, Math.sin(ang) * rad);
        pet.userData = {
          ang,
          rad,
          maxY: canopyTopY + 0.35 * scale,
          minY: baseY + 0.05 * scale,
          speed: (0.35 + (i % 4) * 0.14) * scale,
          phase: i * 0.85
        };
        g.add(pet);
        petals.push(pet);
      }
    }

    if (st >= 5) {
      const bfCols = sakura ? [0xF472B6, 0xFDE047, 0x38BDF8, 0xC084FC] : [0xFACC15, 0x38BDF8, 0xFB7185, 0xA855F7];
      const bfCount = st === 7 ? 4 : (st === 6 ? 3 : 2);
      for (let i = 0; i < bfCount; i++) {
        const bf = createButterflyMesh(bfCols[i % bfCols.length], scale);
        const rad = (1.35 + st * 0.22 + i * 0.28) * scale;
        const by = baseY + (0.9 + i * 0.55) * scale;
        bf.userData.orbit = { ang: i * 1.9, rad, baseY: by, speed: 0.65 + (i % 3) * 0.22 };
        g.add(bf);
        butterflies.push(bf);
      }
    }

    if (st === 7) {
      for (let i = 0; i < 3; i++) {
        const bird = createSoaringBirdMesh(scale);
        bird.userData.orbit = {
          ang: (i / 3) * Math.PI * 2,
          rad: (3.2 + i * 0.45) * scale,
          baseY: canopyTopY + (0.35 + i * 0.28) * scale,
          speed: 0.48 + i * 0.09
        };
        g.add(bird);
        birds.push(bird);
      }
    }

    g.userData.swayPivot = swayPivot;
    g.userData.stage = st;
    g.userData.canopyTopY = canopyTopY;
    g.userData.petals = petals;
    g.userData.lanterns = lanterns;
    g.userData.butterflies = butterflies;
    g.userData.birds = birds;
    return g;
  }

  function animateSavingsTreePetals(treeGroup, dt, t) {
    if (!treeGroup || !treeGroup.userData) return;
    const u0 = treeGroup.userData;

    if (u0.swayPivot) {
      const amp = (u0.stage && u0.stage <= 2) ? 0.065 : 0.018;
      u0.swayPivot.rotation.z = Math.sin(t * 1.45) * amp;
      u0.swayPivot.rotation.x = Math.cos(t * 1.05) * (amp * 0.6);
    }

    if (Array.isArray(u0.petals)) {
      u0.petals.forEach(p => {
        const u = p.userData;
        p.position.y -= u.speed * dt;
        if (p.position.y < u.minY) p.position.y = u.maxY;
        p.position.x = Math.cos(u.ang + t * 0.52 + u.phase) * u.rad;
        p.position.z = Math.sin(u.ang + t * 0.52 + u.phase) * u.rad;
        p.rotation.x += dt * 1.8;
        p.rotation.z += dt * 1.4;
      });
    }

    if (Array.isArray(u0.lanterns)) {
      u0.lanterns.forEach(l => {
        l.mesh.rotation.z = Math.sin(t * 1.7 + l.phase) * 0.09;
        l.mesh.rotation.x = Math.cos(t * 1.3 + l.phase) * 0.06;
      });
    }

    if (Array.isArray(u0.butterflies)) {
      u0.butterflies.forEach((bf, idx) => {
        const o = bf.userData.orbit;
        if (!o) return;
        o.ang += o.speed * dt;
        bf.position.set(
          Math.cos(o.ang) * o.rad,
          o.baseY + Math.sin(t * 3.1 + idx * 1.7) * 0.32,
          Math.sin(o.ang) * o.rad
        );
        bf.rotation.y = -o.ang;
        const flap = Math.sin(t * 18 + idx * 2.1) * 0.72;
        if (bf.userData.leftWing) bf.userData.leftWing.rotation.y = flap;
        if (bf.userData.rightWing) bf.userData.rightWing.rotation.y = -flap;
      });
    }

    if (Array.isArray(u0.birds)) {
      u0.birds.forEach((b, idx) => {
        const o = b.userData.orbit;
        if (!o) return;
        o.ang += o.speed * dt;
        b.position.set(
          Math.cos(o.ang) * o.rad,
          o.baseY + Math.sin(t * 1.6 + idx * 2.2) * 0.28,
          Math.sin(o.ang) * o.rad
        );
        b.rotation.y = -o.ang;
        const flap = Math.sin(t * 6.5 + idx * 1.8) * 0.42;
        if (b.userData.leftWing) b.userData.leftWing.rotation.z = flap;
        if (b.userData.rightWing) b.userData.rightWing.rotation.z = -flap;
      });
    }

    if (u0.crownHalo && u0.crownHalo.material) {
      u0.crownHalo.material.opacity = 0.34 + Math.sin(t * 1.8) * 0.10;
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
              ${tree.isSequoia ? '🌲' : (tree.isSakura ? '🌸' : '🌳')} Arbre Niv. ${tree.stage}/7${tree.isFlowering ? ' (En fleurs !)' : ''}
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
