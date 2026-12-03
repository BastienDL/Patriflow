/* ============================================================================
 * PatriFlow v7.6.2 — Gamification de l'Épargne, Arbre 3D & Salle des Trophées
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

    let stage = 1;
    let stageLabel = 'Jeune pousse';
    if (monthsWithSavings >= 8 || totalSavedAllTime >= 10000) {
      stage = 5; stageLabel = 'Arbre Patrimonial Majestueux';
    } else if (monthsWithSavings >= 5 || totalSavedAllTime >= 5000) {
      stage = 4; stageLabel = 'Grand Arbre en Fleurs';
    } else if (monthsWithSavings >= 3 || totalSavedAllTime >= 2000) {
      stage = 3; stageLabel = 'Bel Arbre Vigoureux';
    } else if (monthsWithSavings >= 1) {
      stage = 2; stageLabel = 'Arbrisseau prometteur';
    }

    const q = ensureGamifState();
    const theme = typeof getCurrentTheme === 'function' ? getCurrentTheme() : 'dark';
    const pref = (q && q.treeStyle) ? q.treeStyle : 'auto';
    const isSakura = pref === 'sakura' || (pref === 'auto' && (theme === 'girly' || isFlowering));

    return {
      monthStr: mStr,
      stage,
      stageLabel,
      monthsWithSavings,
      monthsAbove15,
      streakMonths,
      totalSavedAllTime,
      currentRate,
      currentSaved: Number(curB.epargne || 0),
      isFlowering,
      isSakura,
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

  let _gamBarkTex = null;
  function getBarkTexture() {
    if (_gamBarkTex || typeof document === 'undefined') return _gamBarkTex;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#78350F';
    ctx.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 6) {
      ctx.fillStyle = (x % 12 === 0) ? 'rgba(30, 15, 5, 0.32)' : 'rgba(217, 155, 102, 0.16)';
      ctx.fillRect(x, 0, 3, 128);
    }
    for (let y = 0; y < 128; y += 18) {
      ctx.fillStyle = 'rgba(20, 10, 4, 0.18)';
      ctx.fillRect((y * 3) % 110, y, 14, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 3);
    _gamBarkTex = tex;
    return tex;
  }

  function buildSavingsTreeMesh(metrics, scale = 1.0) {
    const g = new THREE.Group();
    const st = Math.max(1, Math.min(5, metrics.stage || 1));
    const sakura = Boolean(metrics.isSakura);
    const flowering = Boolean(metrics.isFlowering);

    const mound = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75 * scale, 2.2 * scale, 0.42 * scale, 16),
      smoothMat(sakura ? 0x34D399 : 0x22C55E, { roughness: 0.88 })
    );
    mound.position.y = 0.21 * scale;
    mound.receiveShadow = true;
    g.add(mound);

    // Petits galets & touffes d'herbe stylisés sur le tertre
    const pebbleM = smoothMat(0x94A3B8, { roughness: 0.78 });
    const tuftM = smoothMat(sakura ? 0x10B981 : 0x15803D, { roughness: 0.82 });
    [[-1.1, 0.40, 0.75, 0.16], [1.25, 0.40, 0.55, 0.13], [-0.55, 0.40, -1.15, 0.14]].forEach(([px, py, pz, pr]) => {
      const peb = new THREE.Mesh(new THREE.DodecahedronGeometry(pr * scale, 0), pebbleM);
      peb.scale.set(1.3, 0.65, 1.0);
      peb.position.set(px * scale, py * scale, pz * scale);
      g.add(peb);
    });
    [[0.85, 0.46, 1.05], [-1.25, 0.46, -0.45], [0.35, 0.46, -1.25]].forEach(([tx, ty, tz]) => {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.16 * scale, 0.34 * scale, 6), tuftM);
      tuft.position.set(tx * scale, ty * scale, tz * scale);
      g.add(tuft);
    });

    const trunkH = (1.1 + st * 0.72) * scale;
    const trunkRBot = (0.14 + st * 0.085) * scale;
    const trunkRTop = (0.08 + st * 0.05) * scale;
    const barkMat = new THREE.MeshStandardMaterial({
      color: sakura ? 0x8D5B4C : 0x9A5B25,
      map: getBarkTexture(),
      roughness: 0.84,
      metalness: 0.04
    });

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(trunkRTop, trunkRBot, trunkH, 14), barkMat);
    trunk.position.y = 0.35 * scale + trunkH / 2;
    trunk.castShadow = true;
    g.add(trunk);

    if (st >= 3) {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.3;
        const root = new THREE.Mesh(new THREE.CylinderGeometry(trunkRBot * 0.28, trunkRBot * 0.45, 0.85 * scale, 8), barkMat);
        root.position.set(Math.cos(a) * trunkRBot * 0.9, 0.52 * scale, Math.sin(a) * trunkRBot * 0.9);
        root.rotation.z = -Math.cos(a) * 0.65;
        root.rotation.x = Math.sin(a) * 0.65;
        g.add(root);
      }
    }

    const topY = 0.35 * scale + trunkH;
    const branchCount = st >= 4 ? 5 : (st >= 2 ? 3 : 0);
    const branchEnds = [{ x: 0, y: topY + 0.35 * scale, z: 0, r: (0.65 + st * 0.22) * scale }];
    for (let i = 0; i < branchCount; i++) {
      const a = (i / branchCount) * Math.PI * 2;
      const bLen = (0.7 + st * 0.24) * scale;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(trunkRTop * 0.45, trunkRTop * 0.72, bLen, 10), barkMat);
      const bx = Math.cos(a) * bLen * 0.42;
      const bz = Math.sin(a) * bLen * 0.42;
      const by = topY - 0.15 * scale + bLen * 0.28;
      br.position.set(bx, by, bz);
      br.rotation.z = -Math.cos(a) * 0.68;
      br.rotation.x = Math.sin(a) * 0.68;
      br.castShadow = true;
      g.add(br);
      branchEnds.push({
        x: Math.cos(a) * bLen * 0.85,
        y: topY + bLen * 0.52,
        z: Math.sin(a) * bLen * 0.85,
        r: (0.48 + st * 0.16) * scale
      });
    }

    const leafColors = sakura
      ? [0xF9A8D4, 0xF472B6, 0xFBCFE8]
      : [0x15803D, 0x22C55E, 0x4ADE80];
    branchEnds.forEach((pt, idx) => {
      const col = leafColors[idx % leafColors.length];
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(pt.r, 12, 10),
        smoothMat(col, {
          roughness: 0.58,
          emissive: sakura && flowering ? 0xEC4899 : (flowering ? 0x16A34A : 0x000000),
          emissiveIntensity: flowering ? 0.12 : 0
        })
      );
      puff.scale.set(1.12, 0.86, 1.08);
      puff.position.set(pt.x, pt.y, pt.z);
      puff.castShadow = true;
      g.add(puff);

      if (flowering && st >= 2) {
        const flCol = sakura ? 0xFFF1F2 : 0xFDE047;
        const flMat = smoothMat(flCol, { emissive: flCol, emissiveIntensity: 0.45 });
        for (let f = 0; f < 4; f++) {
          const fa = (f / 4) * Math.PI * 2 + idx;
          const bl = new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 8, 8), flMat);
          bl.position.set(
            pt.x + Math.cos(fa) * pt.r * 0.92,
            pt.y + (Math.sin(fa * 2) * 0.35) * pt.r,
            pt.z + Math.sin(fa) * pt.r * 0.92
          );
          g.add(bl);
        }
      }
    });

    const petals = [];
    if (flowering) {
      const pCol = sakura ? 0xFBCFE8 : 0xFEF08A;
      const pMat = smoothMat(pCol, { emissive: sakura ? 0xF472B6 : 0xFACC15, emissiveIntensity: 0.55, transparent: true, opacity: 0.88 });
      for (let i = 0; i < 18; i++) {
        const pet = new THREE.Mesh(new THREE.SphereGeometry(0.085 * scale, 6, 6), pMat);
        pet.scale.set(1.4, 0.35, 1.0);
        const ang = (i / 18) * Math.PI * 2;
        const rad = (0.7 + (i % 5) * 0.42) * scale;
        const baseY = (1.1 + (i % 6) * 0.65) * scale;
        pet.position.set(Math.cos(ang) * rad, baseY, Math.sin(ang) * rad);
        pet.userData = {
          ang,
          rad,
          maxY: topY + 1.4 * scale,
          minY: 0.42 * scale,
          speed: (0.45 + (i % 4) * 0.16) * scale,
          phase: i * 0.7
        };
        g.add(pet);
        petals.push(pet);
      }
    }
    g.userData.petals = petals;
    return g;
  }

  function animateSavingsTreePetals(treeGroup, dt, t) {
    if (!treeGroup || !treeGroup.userData || !Array.isArray(treeGroup.userData.petals)) return;
    treeGroup.userData.petals.forEach(p => {
      const u = p.userData;
      p.position.y -= u.speed * dt;
      if (p.position.y < u.minY) p.position.y = u.maxY;
      p.position.x = Math.cos(u.ang + t * 0.55 + u.phase) * u.rad;
      p.position.z = Math.sin(u.ang + t * 0.55 + u.phase) * u.rad;
      p.rotation.x += dt * 1.8;
      p.rotation.z += dt * 1.4;
    });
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
    q.treeStyle = ['auto', 'oak', 'sakura'].includes(styleId) ? styleId : 'auto';
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('tab');
    if (typeof window.renderAnalysesLudic3D === 'function') window.renderAnalysesLudic3D();
    if (typeof window._Q3D_rebuildSavingsTree === 'function') window._Q3D_rebuildSavingsTree();
  };
})();
