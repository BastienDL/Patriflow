/* ============================================================================
 * PatriFlow v7.4.0 — Gamification de l'Épargne, Arbre 3D, Salle des Badges
 *                    & Bureau du Maire Visitable (Three.js)
 * - Série « Sans dépense superflue » (No-Spend Streak) + paliers 3 / 7 / 14 j
 * - Mode « Fantôme » (défi contre ta moyenne 3 mois & ton record personnel)
 * - Album / Salle des Trophées : 20 badges d'investisseur récompensés en P€
 * - L'Arbre de l'Épargne 3D (Chêne / Cerisier Girly + pétales si épargne ≥ 15 %)
 *   affiché dans « Analyses & 3D » ET planté au centre du Quartier 3D
 * - Intérieur visitable du « Bureau du Maire » 3D avec Mur des Badges & Déco
 * - Mini-quêtes personnalisées des 8 habitants du quartier
 * ============================================================================ */

(function () {
  'use strict';

  const NO_SPEND_MILESTONES = [
    { days: 3, reward: 5000, label: '3 jours zen' },
    { days: 7, reward: 15000, label: '1 semaine zen' },
    { days: 14, reward: 40000, label: '14 jours de maître' }
  ];

  const OFFICE_FLOORS = [
    { id: 'oak', label: 'Chêne clair', hex: 0xD4A373, css: '#D4A373' },
    { id: 'walnut', label: 'Noyer', hex: 0x6F4E37, css: '#6F4E37' },
    { id: 'marble', label: 'Marbre', hex: 0xE2E8F0, css: '#E2E8F0' },
    { id: 'blush', label: 'Parquet rosé', hex: 0xF3D5DE, css: '#F3D5DE' }
  ];

  const OFFICE_WALLS = [
    { id: 'cream', label: 'Crème', hex: 0xFFFBF0, css: '#FFFBF0' },
    { id: 'navy', label: 'Bleu nuit', hex: 0x1E293B, css: '#1E293B' },
    { id: 'sage', label: 'Sauge', hex: 0xD1FAE5, css: '#D1FAE5' },
    { id: 'girly', label: 'Rosé poudré', hex: 0xFCE7F3, css: '#FCE7F3' },
    { id: 'sand', label: 'Sable doux', hex: 0xFDE68A, css: '#FDE68A' }
  ];

  const OFFICE_RUGS = [
    { id: 'indigo', label: 'Indigo', hex: 0x4F46E5, css: '#4F46E5' },
    { id: 'rose', label: 'Rose', hex: 0xEC4899, css: '#EC4899' },
    { id: 'emerald', label: 'Émeraude', hex: 0x10B981, css: '#10B981' },
    { id: 'gold', label: 'Doré', hex: 0xF59E0B, css: '#F59E0B' }
  ];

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
    if (!q.officeDecor || typeof q.officeDecor !== 'object') {
      q.officeDecor = { floor: 'oak', wall: 'cream', rug: 'indigo', plant: 'bonsai' };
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
    // Aussi comptabilisé via claimedQuests pour être automatiquement inclus dans getTotalBonusesClaimed() !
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

    // Série consécutive en remontant depuis mStr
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

    // 5 stades de croissance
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
    const isSakura = pref === 'sakura' || (pref === 'auto' && theme === 'girly');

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

    // Trouver toutes les dates de dépenses superflues non neutres <= today
    const spendDates = new Set();
    let earliestTxDate = null;
    txs.forEach(t => {
      if (!t || !t.date || t.isNeutral) return;
      if (!earliestTxDate || t.date < earliestTxDate) earliestTxDate = t.date;
      if (t.type === 'depense' && cats.includes(t.categorie) && t.date <= todayStr) {
        spendDates.add(t.date);
      }
    });

    // Compter les jours consécutifs sans dépense superflue en remontant depuis todayStr (max 60 j ou depuis 1re tx)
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

    // Calculer aussi le meilleur écart sans dépense sur les 90 derniers jours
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

    // Moyenne des 3 mois précédents (uniquement ceux avec revenus > 0)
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

    // Record personnel sur tous les autres mois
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

    // Vérif Budget Pile Poil (0 dépassement)
    const expMap = typeof getMonthExpected === 'function' ? getMonthExpected(mStr) : { depenses: {} };
    const depExp = (expMap && expMap.depenses) ? expMap.depenses : {};
    const capsDefined = Object.entries(depExp).filter(([, v]) => Number(v) > 0);
    const hasOverrun = capsDefined.some(([cat, cap]) => Number((bStats.depensesParCat || {})[cat] || 0) > Number(cap) + 0.005);
    const pilePoilOk = capsDefined.length > 0 && Number(bStats.depenses || 0) > 0 && !hasOverrun;

    // Objectifs atteints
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

  function buildSavingsTreeMesh(metrics, scale = 1.0) {
    const g = new THREE.Group();
    const st = Math.max(1, Math.min(5, metrics.stage || 1));
    const sakura = Boolean(metrics.isSakura);
    const flowering = Boolean(metrics.isFlowering);

    // Socle de terre fleurie / pelouse
    const mound = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75 * scale, 2.2 * scale, 0.42 * scale, 20),
      smoothMat(sakura ? 0x86EFAC : 0x4ADE80, { roughness: 0.85 })
    );
    mound.position.y = 0.21 * scale;
    mound.receiveShadow = true;
    g.add(mound);

    // Dimensions du tronc selon le stade (1 -> 5)
    const trunkH = (1.1 + st * 0.72) * scale;
    const trunkRBot = (0.14 + st * 0.085) * scale;
    const trunkRTop = (0.08 + st * 0.05) * scale;
    const barkMat = smoothMat(sakura ? 0x6B4423 : 0x78350F, { roughness: 0.88 });

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(trunkRTop, trunkRBot, trunkH, 14), barkMat);
    trunk.position.y = 0.35 * scale + trunkH / 2;
    trunk.castShadow = true;
    g.add(trunk);

    // Racines organiques (stade >= 3)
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

    // Branches principales (stade >= 2)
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

    // Feuillage en grappes arrondies (Vert chêne ou Rose Cerisier)
    const leafColors = sakura
      ? [0xF9A8D4, 0xF472B6, 0xFBCFE8]
      : [0x15803D, 0x22C55E, 0x4ADE80];
    branchEnds.forEach((pt, idx) => {
      const col = leafColors[idx % leafColors.length];
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(pt.r, 16, 14),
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

      // Petites fleurs / bourgeons lumineux quand taux d'épargne >= 15 %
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

    // Pétales flottants animés si taux d'épargne réel >= 15 % !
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
  // 6. SCÈNE 3D DÉDIÉE DANS « ANALYSES & 3D » : L'ARBRE DE L'ÉPARGNE
  // ==========================================================================

  const treeViewer = {
    initialized: false,
    scene: null,
    camera: null,
    renderer: null,
    treeMesh: null,
    animId: null,
    angle: 0.4,
    dragging: false,
    lastX: 0,
    clock: 0
  };

  function renderAnalysesSavingsTree() {
    const wrap = document.getElementById('analyses-savings-tree-canvas');
    const infoEl = document.getElementById('analyses-savings-tree-stats');
    if (!wrap) return;

    const m = getSavingsTreeMetrics();

    if (infoEl) {
      const styleBtns = [
        { id: 'auto', label: 'Auto' },
        { id: 'oak', label: '🌳 Chêne' },
        { id: 'sakura', label: '🌸 Cerisier' }
      ].map(b => `
        <button type="button" onclick="window.setSavingsTreeStyle('${b.id}')"
          class="px-2.5 py-1 rounded-lg text-[10px] font-bold transition ${m.treeStyle === b.id ? 'bg-pink-600 text-white shadow-xs' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">${b.label}</button>
      `).join('');

      infoEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold ${m.isFlowering ? 'bg-pink-100 dark:bg-pink-500/20 text-pink-700 dark:text-pink-300' : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'}">
            ${m.isSakura ? '🌸' : '🌳'} Stade ${m.stage}/5 · ${m.stageLabel}
          </span>
          <div class="flex items-center gap-1">${styleBtns}</div>
        </div>
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="pf-soft-panel p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/60">
            <div class="text-[10px] text-slate-500 dark:text-slate-400">Mois épargnés</div>
            <div class="text-base font-display font-extrabold">${m.monthsWithSavings}</div>
          </div>
          <div class="pf-soft-panel p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/60">
            <div class="text-[10px] text-slate-500 dark:text-slate-400">Taux réel du mois</div>
            <div class="text-base font-display font-extrabold ${m.isFlowering ? 'text-pink-500' : 'text-blue-600 dark:text-blue-400'}">${m.currentRate.toFixed(1).replace('.', ',')} %</div>
          </div>
          <div class="pf-soft-panel p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/60">
            <div class="text-[10px] text-slate-500 dark:text-slate-400">Épargne cumulée</div>
            <div class="text-sm font-display font-extrabold pf-secret">${typeof formatEuroRound === 'function' ? formatEuroRound(m.totalSavedAllTime) : Math.round(m.totalSavedAllTime) + ' €'}</div>
          </div>
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">
          ${m.isFlowering
            ? '✨ <strong>Floraison active !</strong> Votre taux d’épargne réel dépasse 15 % ce mois-ci : les pétales s’animent dans Analyses & dans votre Quartier 3D !'
            : '🎯 Passez au-dessus de <strong>15 % de taux d’épargne réel</strong> ce mois-ci pour déclencher la floraison et les pétales animés !'}
        </p>
      `;
    }

    if (typeof THREE === 'undefined') {
      wrap.innerHTML = '<div class="h-full flex items-center justify-center text-xs text-slate-400 p-4 text-center">Three.js requis pour le rendu 3D de l’Arbre.</div>';
      return;
    }

    if (!treeViewer.initialized) {
      try {
        const w = Math.max(260, wrap.clientWidth || 380);
        const h = Math.max(240, wrap.clientHeight || 280);
        treeViewer.scene = new THREE.Scene();
        treeViewer.camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 100);
        treeViewer.camera.position.set(0, 4.8, 10.5);
        treeViewer.camera.lookAt(0, 2.7, 0);

        treeViewer.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        treeViewer.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        treeViewer.renderer.setSize(w, h);
        treeViewer.renderer.shadowMap.enabled = true;
        wrap.innerHTML = '';
        wrap.appendChild(treeViewer.renderer.domElement);

        treeViewer.scene.add(new THREE.AmbientLight(0xFFFFFF, 0.55));
        const hemi = new THREE.HemisphereLight(0xFCE7F3, 0x1E293B, 0.65);
        treeViewer.scene.add(hemi);
        const dir = new THREE.DirectionalLight(0xFFFBEB, 1.15);
        dir.position.set(8, 14, 10);
        dir.castShadow = true;
        treeViewer.scene.add(dir);

        // Sol circulaire doux
        const floor = new THREE.Mesh(
          new THREE.CylinderGeometry(3.8, 4.0, 0.25, 28),
          smoothMat(0xDCFCE7, { roughness: 0.9 })
        );
        floor.position.y = -0.12;
        floor.receiveShadow = true;
        treeViewer.scene.add(floor);

        // Contrôle rotation au glisser
        const dom = treeViewer.renderer.domElement;
        dom.style.cursor = 'grab';
        dom.addEventListener('pointerdown', e => { treeViewer.dragging = true; treeViewer.lastX = e.clientX; });
        window.addEventListener('pointermove', e => {
          if (!treeViewer.dragging) return;
          treeViewer.angle += (e.clientX - treeViewer.lastX) * 0.012;
          treeViewer.lastX = e.clientX;
        });
        window.addEventListener('pointerup', () => { treeViewer.dragging = false; });

        treeViewer.initialized = true;
      } catch (err) {
        return;
      }
    }

    // Reconstruire l'arbre selon les métriques actuelles
    if (treeViewer.treeMesh) treeViewer.scene.remove(treeViewer.treeMesh);
    treeViewer.treeMesh = buildSavingsTreeMesh(m, 1.0);
    treeViewer.scene.add(treeViewer.treeMesh);

    const w = Math.max(260, wrap.clientWidth || 380);
    const h = Math.max(240, wrap.clientHeight || 280);
    treeViewer.camera.aspect = w / h;
    treeViewer.camera.updateProjectionMatrix();
    treeViewer.renderer.setSize(w, h);

    if (!treeViewer.animId) {
      const loop = () => {
        const viewEl = document.getElementById('view-analyses');
        if (!viewEl || viewEl.classList.contains('hidden')) {
          treeViewer.animId = null;
          return;
        }
        treeViewer.animId = requestAnimationFrame(loop);
        treeViewer.clock += 0.016;
        if (!treeViewer.dragging) treeViewer.angle += 0.005;
        if (treeViewer.treeMesh) {
          treeViewer.treeMesh.rotation.y = treeViewer.angle;
          animateSavingsTreePetals(treeViewer.treeMesh, 0.016, treeViewer.clock);
        }
        treeViewer.renderer.render(treeViewer.scene, treeViewer.camera);
      };
      loop();
    }
  }

  // ==========================================================================
  // 7. INTÉRIEUR VISITABLE DU « BUREAU DU MAIRE » 3D (MUR DES BADGES & DÉCO)
  // ==========================================================================

  const office3D = {
    open: false,
    initialized: false,
    scene: null,
    camera: null,
    renderer: null,
    roomGroup: null,
    animId: null,
    theta: 0.0,
    phi: 1.42,
    dragging: false,
    lastX: 0,
    lastY: 0,
    clock: 0
  };

  function buildMayorOfficeRoom() {
    if (!office3D.scene) return;
    if (office3D.roomGroup) office3D.scene.remove(office3D.roomGroup);
    const g = new THREE.Group();
    const q = ensureGamifState();
    const dec = (q && q.officeDecor) ? q.officeDecor : { floor: 'oak', wall: 'cream', rug: 'indigo', plant: 'bonsai' };

    const floorHex = (OFFICE_FLOORS.find(f => f.id === dec.floor) || OFFICE_FLOORS[0]).hex;
    const wallHex = (OFFICE_WALLS.find(w => w.id === dec.wall) || OFFICE_WALLS[0]).hex;
    const rugHex = (OFFICE_RUGS.find(r => r.id === dec.rug) || OFFICE_RUGS[0]).hex;

    const addB = (w, h, d, col, x, y, z, opts = {}) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), smoothMat(col, opts));
      m.position.set(x, y, z);
      m.castShadow = opts.castShadow !== false;
      m.receiveShadow = opts.receiveShadow !== false;
      g.add(m);
      return m;
    };

    // Sol parquet + plinthes
    addB(14, 0.2, 12, floorHex, 0, -0.1, 0, { roughness: 0.72, castShadow: false });
    // Murs (fond Z=-6, gauche X=-7, droite X=+7, plafond)
    addB(14, 6.2, 0.25, wallHex, 0, 3.0, -6.0, { roughness: 0.85, castShadow: false });
    addB(0.25, 6.2, 12, wallHex, -7.0, 3.0, 0, { roughness: 0.85, castShadow: false });
    // Mur droit avec grande baie vitrée donnant sur la baie bleue !
    addB(0.25, 1.4, 12, wallHex, 7.0, 0.7, 0, { roughness: 0.85, castShadow: false });
    addB(0.25, 1.2, 12, wallHex, 7.0, 5.5, 0, { roughness: 0.85, castShadow: false });
    addB(0.25, 3.6, 2.2, wallHex, 7.0, 3.1, -4.9, { roughness: 0.85, castShadow: false });
    addB(0.25, 3.6, 2.2, wallHex, 7.0, 3.1, 4.9, { roughness: 0.85, castShadow: false });
    // Mer & ciel visibles par la fenêtre
    addB(0.15, 2.0, 7.8, 0x38BDF8, 7.35, 3.9, 0, { emissive: 0x0EA5E9, emissiveIntensity: 0.35, castShadow: false });
    addB(0.15, 1.6, 7.8, 0x0284C7, 7.35, 2.1, 0, { emissive: 0x0369A1, emissiveIntensity: 0.25, castShadow: false });
    // Plafond lumineux
    addB(14, 0.2, 12, 0xF8FAFC, 0, 6.1, 0, { roughness: 0.9, castShadow: false });

    // Tapis coloré au centre
    const rug = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.05, 32), smoothMat(rugHex, { roughness: 0.92 }));
    rug.scale.set(1.25, 1, 0.92);
    rug.position.set(0, 0.03, 0.4);
    rug.receiveShadow = true;
    g.add(rug);

    // Grand Bureau du Maire en bois + ordinateur PatriFlow + lampe dorée
    addB(3.8, 0.16, 1.7, 0x92400E, 0, 1.45, -1.6, { roughness: 0.45 });
    addB(0.18, 1.42, 1.5, 0x78350F, -1.7, 0.72, -1.6);
    addB(0.18, 1.42, 1.5, 0x78350F, 1.7, 0.72, -1.6);
    addB(3.2, 1.15, 0.12, 0x78350F, 0, 0.82, -0.85);
    // Écran PatriFlow lumineux sur le bureau
    addB(1.15, 0.72, 0.08, 0x0F172A, -0.35, 2.05, -1.7);
    addB(1.04, 0.60, 0.09, 0x38BDF8, -0.35, 2.05, -1.69, { emissive: 0x2563EB, emissiveIntensity: 0.75 });
    addB(0.12, 0.35, 0.12, 0x334155, -0.35, 1.68, -1.7);
    // Lampe dorée
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.1, 14), smoothMat(0xFACC15, { metalness: 0.7 }));
    lampBase.position.set(1.25, 1.58, -1.65);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 8), smoothMat(0xFACC15, { metalness: 0.7 }));
    lampStem.position.set(1.25, 1.92, -1.65);
    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.36, 16), smoothMat(0xFEF08A, { emissive: 0xFACC15, emissiveIntensity: 0.85 }));
    lampShade.position.set(1.25, 2.28, -1.65);
    g.add(lampBase, lampStem, lampShade);

    // Fauteuil pivotant confortable derrière le bureau
    addB(1.1, 0.22, 1.0, 0x1E293B, 0, 1.0, -3.0);
    addB(1.1, 1.25, 0.22, 0x1E293B, 0, 1.7, -3.45);
    const chairPed = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.42, 0.9, 12), smoothMat(0x64748B, { metalness: 0.6 }));
    chairPed.position.set(0, 0.45, -3.0);
    g.add(chairPed);

    // Arbre / Plante déco dans le coin gauche (petit Arbre de l'Épargne en pot !)
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.75, 16), smoothMat(0xF8FAFC, { roughness: 0.35 }));
    pot.position.set(-5.2, 0.38, -4.4);
    g.add(pot);
    const miniTree = buildSavingsTreeMesh(getSavingsTreeMetrics(), 0.42);
    miniTree.position.set(-5.2, 0.62, -4.4);
    g.add(miniTree);
    g.userData.miniTree = miniTree;

    // Bibliothèque patrimoniale sur le mur gauche
    addB(0.75, 3.8, 3.6, 0x78350F, -6.5, 1.9, 0.5);
    const bookColors = [0x3B82F6, 0xEC4899, 0x10B981, 0xF59E0B, 0x8B5CF6];
    for (let shelf = 0; shelf < 4; shelf++) {
      for (let b = 0; b < 6; b++) {
        addB(0.45, 0.52, 0.22, bookColors[(shelf + b) % bookColors.length], -6.38, 0.75 + shelf * 0.85, -0.7 + b * 0.48);
      }
    }

    // === MUR D'HONNEUR DES 20 BADGES D'INVESTISSEUR (2 rangées de 10 cadres sur Z = -5.85) ===
    const badges = getInvestorBadges();
    const catColors = {
      'Épargne': 0xEC4899,
      'Budget': 0x3B82F6,
      'Patrimoine': 0xFACC15,
      'Immobilier': 0x06B6D4,
      'Revenus': 0x10B981,
      'Objectifs': 0x8B5CF6,
      'Quartier': 0xF97316
    };
    badges.forEach((bd, idx) => {
      const col = idx % 10;
      const row = Math.floor(idx / 10);
      const bx = -4.95 + col * 1.1;
      const by = 4.35 - row * 1.15;
      const frameCol = bd.unlocked ? 0xFACC15 : 0x334155;
      const innerCol = bd.unlocked ? (catColors[bd.cat] || 0x3B82F6) : 0x1E293B;
      // Cadre doré / sombre
      addB(0.84, 0.84, 0.08, frameCol, bx, by, -5.84, {
        metalness: bd.unlocked ? 0.72 : 0.15,
        roughness: bd.unlocked ? 0.22 : 0.8,
        emissive: bd.unlocked ? 0xD97706 : 0x000000,
        emissiveIntensity: bd.unlocked ? 0.25 : 0
      });
      // Médaillon intérieur brillant si débloqué
      const med = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.12, 16),
        smoothMat(innerCol, {
          emissive: bd.unlocked ? innerCol : 0x000000,
          emissiveIntensity: bd.unlocked ? 0.55 : 0,
          metalness: 0.35,
          roughness: 0.25
        })
      );
      med.rotation.x = Math.PI / 2;
      med.position.set(bx, by, -5.78);
      g.add(med);
    });

    office3D.scene.add(g);
    office3D.roomGroup = g;
  }

  function renderOfficeDecorBar() {
    const bar = document.getElementById('mayor-office-decor-bar');
    if (!bar) return;
    const q = ensureGamifState();
    const dec = q.officeDecor;
    const badges = getInvestorBadges();
    const unlockedCount = badges.filter(b => b.unlocked).length;

    const swatchBtn = (list, activeId, field) => list.map(it => `
      <button type="button" onclick="window.setMayorOfficeDecor('${field}', '${it.id}')" title="${it.label}"
        class="w-6 h-6 rounded-full border-2 transition ${activeId === it.id ? 'border-blue-500 scale-110 ring-2 ring-blue-400/40' : 'border-white/70 dark:border-slate-700'}"
        style="background:${it.css}"></button>
    `).join('');

    bar.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-4 text-xs">
          <div class="flex items-center gap-1.5"><span class="font-bold text-slate-500 dark:text-slate-400">Sol :</span>${swatchBtn(OFFICE_FLOORS, dec.floor, 'floor')}</div>
          <div class="flex items-center gap-1.5"><span class="font-bold text-slate-500 dark:text-slate-400">Murs :</span>${swatchBtn(OFFICE_WALLS, dec.wall, 'wall')}</div>
          <div class="flex items-center gap-1.5"><span class="font-bold text-slate-500 dark:text-slate-400">Tapis :</span>${swatchBtn(OFFICE_RUGS, dec.rug, 'rug')}</div>
        </div>
        <button type="button" onclick="window.openBadgesHallModal()" class="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs hover:opacity-95 transition">
          🏆 Mur des Badges (${unlockedCount}/${badges.length})
        </button>
      </div>
    `;
  }

  function openMayorOffice() {
    const modal = document.getElementById('modal-mayor-office');
    const wrap = document.getElementById('mayor-office-3d-wrap');
    if (!modal || !wrap) return;

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    office3D.open = true;
    renderOfficeDecorBar();

    if (typeof THREE !== 'undefined' && !office3D.initialized) {
      const w = Math.max(320, wrap.clientWidth || 760);
      const h = Math.max(300, wrap.clientHeight || 420);
      office3D.scene = new THREE.Scene();
      office3D.scene.background = new THREE.Color(0x0F172A);
      office3D.camera = new THREE.PerspectiveCamera(50, w / h, 0.2, 60);
      office3D.renderer = new THREE.WebGLRenderer({ antialias: true });
      office3D.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      office3D.renderer.setSize(w, h);
      office3D.renderer.shadowMap.enabled = true;
      wrap.innerHTML = '';
      wrap.appendChild(office3D.renderer.domElement);

      office3D.scene.add(new THREE.AmbientLight(0xFFFFFF, 0.58));
      const pt = new THREE.PointLight(0xFEF3C7, 1.0, 26);
      pt.position.set(0, 5.2, 0.5);
      pt.castShadow = true;
      office3D.scene.add(pt);
      const winLight = new THREE.DirectionalLight(0xBAE6FD, 0.72);
      winLight.position.set(8, 4, 1);
      office3D.scene.add(winLight);

      const dom = office3D.renderer.domElement;
      dom.style.cursor = 'grab';
      dom.addEventListener('pointerdown', e => { office3D.dragging = true; office3D.lastX = e.clientX; office3D.lastY = e.clientY; });
      window.addEventListener('pointermove', e => {
        if (!office3D.dragging || !office3D.open) return;
        office3D.theta = Math.max(-1.05, Math.min(1.05, office3D.theta - (e.clientX - office3D.lastX) * 0.006));
        office3D.phi = Math.max(1.15, Math.min(1.68, office3D.phi + (e.clientY - office3D.lastY) * 0.005));
        office3D.lastX = e.clientX;
        office3D.lastY = e.clientY;
      });
      window.addEventListener('pointerup', () => { office3D.dragging = false; });

      office3D.initialized = true;
    }

    if (office3D.initialized) {
      buildMayorOfficeRoom();
      setTimeout(() => {
        if (!wrap || !office3D.renderer) return;
        const w = Math.max(320, wrap.clientWidth || 760);
        const h = Math.max(300, wrap.clientHeight || 420);
        office3D.camera.aspect = w / h;
        office3D.camera.updateProjectionMatrix();
        office3D.renderer.setSize(w, h);
      }, 60);

      if (!office3D.animId) {
        const loop = () => {
          if (!office3D.open) { office3D.animId = null; return; }
          office3D.animId = requestAnimationFrame(loop);
          office3D.clock += 0.016;
          // Caméra orbitant doucement face au Bureau et au Mur des Badges
          const r = 8.4;
          const cx = Math.sin(office3D.theta) * r;
          const cz = -1.2 + Math.cos(office3D.theta) * r;
          const cy = 2.6 + (1.42 - office3D.phi) * 3.8;
          office3D.camera.position.set(cx, Math.max(1.2, cy), cz);
          office3D.camera.lookAt(0, 2.4, -3.5);
          if (office3D.roomGroup && office3D.roomGroup.userData.miniTree) {
            animateSavingsTreePetals(office3D.roomGroup.userData.miniTree, 0.016, office3D.clock);
          }
          office3D.renderer.render(office3D.scene, office3D.camera);
        };
        loop();
      }
    }

    if (typeof playFX === 'function') playFX('tab');
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  function closeMayorOffice() {
    office3D.open = false;
    const modal = document.getElementById('modal-mayor-office');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  }

  // ==========================================================================
  // 8. RENDU DES WIDGETS GAMIFICATION (BUDGET, ACCUEIL & SALLE DES BADGES)
  // ==========================================================================

  function renderBudgetGamificationStrip() {
    const host = document.getElementById('budget-gamification-strip');
    if (!host) return;

    const ns = getNoSpendStreakStatus();
    const gh = getGhostModeStatus();
    const badges = getInvestorBadges();
    const unlockedCount = badges.filter(b => b.unlocked).length;
    const claimableBadges = badges.filter(b => b.unlocked && !b.claimed).length;

    // 1. Carte Série Sans Dépense Superflue
    const allDepCats = (typeof state !== 'undefined' && state && state.budget && Array.isArray(state.budget.categoriesDepenses))
      ? state.budget.categoriesDepenses
      : [];
    const nextDays = ns.nextMilestone ? ns.nextMilestone.days : 14;
    const nsPct = Math.min(100, Math.round((ns.streakDays / Math.max(1, nextDays)) * 100));
    const nsClaimBtn = ns.claimableMilestones.length > 0
      ? `<button type="button" onclick="window.claimNoSpendMilestone(${ns.claimableMilestones[0].days})" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs hover:opacity-95 transition">🎁 Réclamer +${formatPE(ns.claimableMilestones[0].reward)}</button>`
      : `<span class="text-[10px] font-semibold text-slate-400">Palier : ${nextDays} j (+${formatPE(ns.nextMilestone.reward)})</span>`;

    // 2. Carte Mode Fantôme (Défi contre ton toi du passé)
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
        : `Taux d’épargne réel actuel : <strong>${gh.curRate.toFixed(1).replace('.', ',')} %</strong> (les mois suivants activeront le Fantôme !)`;
    }
    const maxScale = Math.max(30, gh.curRate, gh.avg3Rate, gh.bestPastRate);
    const curW = Math.min(100, Math.round((gh.curRate / maxScale) * 100));
    const avgW = Math.min(100, Math.round((gh.avg3Rate / maxScale) * 100));

    host.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <!-- 1. Série Sans Dépense Superflue -->
        <div class="pf-card p-4 space-y-2.5 border-l-4 border-l-orange-500">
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

        <!-- 2. Mode Fantôme (Défi contre ton toi du passé) -->
        <div class="pf-card p-4 space-y-2.5 border-l-4 border-l-indigo-500">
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

        <!-- 3. Salle des Trophées & Badges -->
        <div class="pf-card p-4 space-y-2.5 border-l-4 border-l-amber-500 flex flex-col justify-between">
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
    `;
  }

  function renderDashboardGamificationSummary() {
    const host = document.getElementById('dashboard-gamif-bar');
    if (!host) return;
    const ns = getNoSpendStreakStatus();
    const gh = getGhostModeStatus();
    const tree = getSavingsTreeMetrics();
    const badges = getInvestorBadges();
    const unlockedCount = badges.filter(b => b.unlocked).length;
    const claimableCount = badges.filter(b => b.unlocked && !b.claimed).length;

    host.innerHTML = `
      <div class="pf-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-3 text-xs">
          <span class="inline-flex items-center gap-1.5 font-extrabold text-orange-500">🔥 ${ns.streakDays}j sans superflu</span>
          <span class="text-slate-300 dark:text-slate-700">|</span>
          <span class="inline-flex items-center gap-1.5 font-bold ${gh.deltaAvg >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}">
            👻 Fantôme : ${gh.hasData ? `${gh.curRate.toFixed(1).replace('.', ',')} %${gh.hasHistory ? ` (${gh.deltaAvg >= 0 ? '+' : ''}${gh.deltaAvg.toFixed(1).replace('.', ',')} pts)` : ''}` : '—'}
          </span>
          <span class="text-slate-300 dark:text-slate-700">|</span>
          <button type="button" onclick="switchView('analyses')" class="inline-flex items-center gap-1 font-bold text-pink-600 dark:text-pink-300 hover:underline">
            ${tree.isSakura ? '🌸' : '🌳'} Arbre Niv. ${tree.stage}/5${tree.isFlowering ? ' (En fleurs !)' : ''}
          </button>
        </div>
        <button type="button" onclick="window.openBadgesHallModal()" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-400/35 hover:bg-amber-500/25 transition">
          <span>🏆 Badges : ${unlockedCount}/${badges.length}</span>
          ${claimableCount > 0 ? `<span class="px-1.5 py-0.2 rounded-full text-[9px] bg-emerald-500 text-white">+${claimableCount}</span>` : ''}
        </button>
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
  // 9. API GLOBALE EXPOSÉE
  // ==========================================================================

  window.getSavingsTreeMetrics = getSavingsTreeMetrics;
  window.buildSavingsTreeMesh = buildSavingsTreeMesh;
  window.animateSavingsTreePetals = animateSavingsTreePetals;
  window.getInvestorBadges = getInvestorBadges;
  window.getNpcMiniQuests = getNpcMiniQuests;
  window.renderAnalysesSavingsTree = renderAnalysesSavingsTree;
  window.renderBudgetGamificationStrip = renderBudgetGamificationStrip;
  window.renderDashboardGamificationSummary = renderDashboardGamificationSummary;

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
      if (office3D.open) { buildMayorOfficeRoom(); renderOfficeDecorBar(); }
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
    if (office3D.open) { buildMayorOfficeRoom(); renderOfficeDecorBar(); }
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
    renderAnalysesSavingsTree();
    if (typeof window._Q3D_rebuildSavingsTree === 'function') window._Q3D_rebuildSavingsTree();
  };

  window.openMayorOffice = openMayorOffice;
  window.closeMayorOffice = closeMayorOffice;
  window.setMayorOfficeDecor = function (field, val) {
    const q = ensureGamifState();
    if (!q) return;
    q.officeDecor[field] = val;
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('tab');
    buildMayorOfficeRoom();
    renderOfficeDecorBar();
  };
})();
