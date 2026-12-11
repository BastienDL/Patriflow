/* ============================================================================
 * PatriFlow v14.2.2 — Module PatriFlow Wrapped (Gold & Silver Stories)
 *                     + Passeport de Sérénité PDF (Coffre-fort d'urgence)
 * ============================================================================ */
(function () {
  'use strict';

  const MONTHS_FR = [
    'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
  ];

  function escW(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtEurR(n) {
    if (typeof formatEuroRound === 'function') return formatEuroRound(Number(n) || 0);
    return Math.round(Number(n) || 0).toLocaleString('fr-FR') + ' €';
  }

  function fmtPct(n) {
    return (Number(n) || 0).toFixed(1).replace('.', ',') + ' %';
  }

  // ==========================================================================
  // PARTIE 1 : PATRIFLOW WRAPPED (6 STORIES GOLD / SILVER / HOLO + PNG ANONYME)
  // ==========================================================================
  let wrapState = {
    open: false,
    year: String(new Date().getFullYear()),
    years: [],
    slide: 0,
    totalSlides: 6,
    paused: false,
    cardFinish: 'gold',
    stats: null,
    timerId: null,
    progressMs: 0,
    lastTick: 0,
    touchStartX: 0,
    touchStartY: 0,
    holdTimer: null,
    wasHold: false
  };

  const SLIDE_DURATION_MS = 6800;

  window.pfIsWrappedSeasonActive = function (optDate) {
    const cfg = typeof window.pfGetEnum === 'function' ? String(window.pfGetEnum('App', 'WrappedMoisActifs', '12,1')).trim() : '12,1';
    if (cfg === '*' || cfg.toLowerCase() === 'all') return true;
    const d = optDate instanceof Date ? optDate : new Date();
    const m1 = d.getMonth() + 1; // 1..12
    const allowed = cfg.split(',').map(x => parseInt(x.trim(), 10)).filter(n => !isNaN(n) && n >= 1 && n <= 12);
    return allowed.length > 0 ? allowed.includes(m1) : (m1 === 12 || m1 === 1);
  };

  window.pfGetWrappedDefaultYear = function (optDate) {
    const d = optDate instanceof Date ? optDate : new Date();
    return String(d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear());
  };

  window.pfSyncWrappedSeasonVisibility = function () {
    const active = window.pfIsWrappedSeasonActive();
    ['pf-wrapped-drawer-btn', 'pf-wrapped-sidebar-btn'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('hidden', !active);
    });
  };

  function detectAvailableYears() {
    const years = new Set();
    const curY = String(new Date().getFullYear());
    years.add(curY);
    if (state && state.budget && Array.isArray(state.budget.transactions)) {
      state.budget.transactions.forEach(t => {
        const ym = typeof getTxBudgetMonth === 'function' ? getTxBudgetMonth(t) : String(t && t.date || '').slice(0, 7);
        if (/^\d{4}-\d{2}$/.test(ym)) years.add(ym.slice(0, 4));
      });
    }
    if (state && Array.isArray(state.historiquePatrimoine)) {
      state.historiquePatrimoine.forEach(h => {
        const y = String(h && h.date || '').slice(0, 4);
        if (/^\d{4}$/.test(y)) years.add(y);
      });
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }

  function computeWrappedStats(year) {
    const yStr = String(year || new Date().getFullYear());
    const isFoyer = Boolean(state && state.meta && state.meta.isFoyerView);
    const displayName = (state && state.meta)
      ? (state.meta.profilNom || state.meta.prenom || 'Mon profil')
      : 'Mon profil';

    let totRev = 0, totDep = 0, totEp = 0, totPassive = 0;
    let trackedMonths = 0, greenMonths = 0, totalOps = 0;
    let bestSavMonth = null;
    let bestEcoMonth = null;
    const catTotals = {};

    for (let m = 1; m <= 12; m++) {
      const ym = `${yStr}-${String(m).padStart(2, '0')}`;
      const b = typeof getBudgetStats === 'function' ? getBudgetStats(ym) : null;
      if (!b) continue;
      const monthActiveOps = (b.txs || []).filter(t => !t.isNeutral && !t.isHidden);
      if (monthActiveOps.length === 0 && b.revenus === 0 && b.depenses === 0 && b.epargne === 0) continue;

      trackedMonths++;
      totalOps += monthActiveOps.length;
      totRev += Number(b.revenus || 0);
      totDep += Number(b.depenses || 0);
      totEp += Number(b.epargne || 0);
      totPassive += Number(b.revenusPassifs || 0);

      if ((b.revenus - b.depenses) >= 0) greenMonths++;

      const rate = b.revenus > 0 ? (b.epargne / b.revenus) * 100 : 0;
      if (!bestSavMonth || rate > bestSavMonth.rate || (rate === bestSavMonth.rate && b.epargne > bestSavMonth.amount)) {
        bestSavMonth = { monthIdx: m - 1, label: MONTHS_FR[m - 1], rate, amount: b.epargne };
      }
      if (b.depenses > 0 && (!bestEcoMonth || b.depenses < bestEcoMonth.dep)) {
        bestEcoMonth = { monthIdx: m - 1, label: MONTHS_FR[m - 1], dep: b.depenses };
      }

      Object.entries(b.parCatDepense || {}).forEach(([cat, val]) => {
        if (val > 0) catTotals[cat] = (catTotals[cat] || 0) + val;
      });
    }

    const avgSavRate = totRev > 0 ? (totEp / totRev) * 100 : 0;
    const avgMonthlyDep = trackedMonths > 0 ? totDep / trackedMonths : 0;
    const topCategories = Object.entries(catTotals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([cat, amount]) => ({
        cat,
        amount,
        sharePct: totDep > 0 ? (amount / totDep) * 100 : 0
      }));

    const pStats = typeof getPatrimoineStats === 'function' ? getPatrimoineStats() : { totalActuel: 0, poches: {} };
    const histAll = Array.isArray(state && state.historiquePatrimoine) ? state.historiquePatrimoine : [];
    const histYear = histAll
      .filter(h => h && String(h.date || '').startsWith(yStr))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));

    let startPat = histYear.length > 0 ? Number(histYear[0].total || 0) : Number(pStats.totalActuel || 0);
    let endPat = histYear.length > 0 ? Number(histYear[histYear.length - 1].total || 0) : Number(pStats.totalActuel || 0);
    if (yStr === String(new Date().getFullYear()) && Number(pStats.totalActuel || 0) > 0) {
      endPat = Number(pStats.totalActuel || 0);
    }
    const patDelta = endPat - startPat;
    const patGrowthPct = startPat > 0 ? (patDelta / startPat) * 100 : (endPat > 0 ? 100 : 0);

    let championPoche = null;
    const pochesArr = Object.values(pStats.poches || {}).filter(p => p && Number(p.actuel || 0) > 0);
    const activeEnvelopes = pochesArr.length;
    if (pochesArr.length > 0) {
      const sortedByPerf = [...pochesArr].sort((a, b) => (Number(b.perfPct || 0) - Number(a.perfPct || 0)) || (Number(b.actuel || 0) - Number(a.actuel || 0)));
      const topP = sortedByPerf[0];
      championPoche = {
        nom: topP.nom || 'Enveloppe',
        actuel: Number(topP.actuel || 0),
        perfPct: Number(topP.perfPct || 0),
        weightPct: pStats.totalActuel > 0 ? (Number(topP.actuel || 0) / pStats.totalActuel) * 100 : 0
      };
    }

    const immoCount = Array.isArray(state && state.immobilier) ? state.immobilier.length : 0;

    const q = (state && state.quartier) ? state.quartier : {};
    const qItemsCount = Array.isArray(q.placements) ? q.placements.length : 0;
    const qZonesCount = Array.isArray(q.unlockedZones) ? q.unlockedZones.length : 0;
    const qQuestsCount = q.claimedQuests ? Object.keys(q.claimedQuests).length : 0;
    const qTotalPE = Math.round(Number(pStats.totalActuel || 0) * 500);
    const cityRank = qItemsCount >= 20 ? 'Métropole Côtière'
      : (qItemsCount >= 10 ? 'Station Balnéaire'
      : (qItemsCount >= 4 ? 'Village Côtier' : 'Fondateur Pionnier'));

    let archetype = 'Le Stratège Équilibré';
    let archetypeSub = 'Un pilotage régulier qui allie discipline budgétaire et vision long terme.';
    if (avgSavRate >= 25) {
      archetype = "L'Architecte Discipliné";
      archetypeSub = "Un taux d'épargne remarquable qui accélère l'indépendance financière.";
    } else if (immoCount >= 2) {
      archetype = 'Le Bâtisseur Immobilier';
      archetypeSub = 'Un patrimoine ancré dans la pierre et soutenu par des revenus locatifs.';
    } else if (patGrowthPct >= 15 && activeEnvelopes >= 4) {
      archetype = 'Le Capitaine Croissance';
      archetypeSub = 'Diversification solide et belle dynamique patrimoniale sur toute l’année.';
    } else if (greenMonths >= Math.max(1, trackedMonths - 1) && trackedMonths >= 3) {
      archetype = 'Le Pilote Serein';
      archetypeSub = 'Des comptes maîtrisés mois après mois sans jamais perdre le cap.';
    } else if (qItemsCount >= 8) {
      archetype = 'Le Maire Visionnaire';
      archetypeSub = 'Un patrimoine vivant qui fait rayonner ton Quartier 3D.';
    }

    let tier = 'silver';
    let tierLabel = 'SILVER CHROME';
    if (avgSavRate >= 22 && patGrowthPct >= 10 && activeEnvelopes >= 4) {
      tier = 'holo';
      tierLabel = 'PLATINE HOLO';
    } else if (avgSavRate >= 15 || patGrowthPct >= 8 || greenMonths >= 6) {
      tier = 'gold';
      tierLabel = 'GOLD PRESTIGE';
    }

    const badges = [];
    if (avgSavRate >= 20) badges.push(`💎 Épargne ${fmtPct(avgSavRate)}`);
    else if (avgSavRate > 0) badges.push(`⚡ Épargne ${fmtPct(avgSavRate)}`);
    if (patGrowthPct > 0) badges.push(`📈 +${fmtPct(patGrowthPct)} sur ${yStr}`);
    if (activeEnvelopes >= 3) badges.push(`🧩 ${activeEnvelopes} enveloppes`);
    if (immoCount > 0) badges.push(`🏠 ${immoCount} bien${immoCount > 1 ? 's' : ''} immo`);
    if (qItemsCount > 0) badges.push(`🏙️ ${qItemsCount} bâtis 3D`);
    if (badges.length < 3) badges.push(`🗓️ ${trackedMonths} mois suivis`);

    return {
      year: yStr,
      isFoyer,
      displayName,
      memberNames: (isFoyer && state.meta && Array.isArray(state.meta.foyerMemberNames)) ? state.meta.foyerMemberNames : [],
      trackedMonths,
      greenMonths,
      totalOps,
      totRev,
      totDep,
      totEp,
      totPassive,
      avgSavRate,
      avgMonthlyDep,
      bestSavMonth,
      bestEcoMonth,
      topCategories,
      startPat,
      endPat,
      patDelta,
      patGrowthPct,
      championPoche,
      activeEnvelopes,
      immoCount,
      qItemsCount,
      qZonesCount,
      qQuestsCount,
      qTotalPE,
      cityRank,
      archetype,
      archetypeSub,
      tier,
      tierLabel,
      badges: badges.slice(0, 3)
    };
  }

  function buildSlideHtml(idx, s) {
    const foyerPhoto = (s.isFoyer && state && state.meta && (state.meta.foyerAvatarPhoto || state.meta.avatarPhoto)) ? (state.meta.foyerAvatarPhoto || state.meta.avatarPhoto) : '';
    const avatarHtml = s.isFoyer
      ? (foyerPhoto
          ? `<div class="w-20 h-20 rounded-full overflow-hidden shadow-xl ring-4 ring-amber-300/60 mx-auto"><img src="${escW(foyerPhoto)}" alt="Foyer" class="w-full h-full object-cover" /></div>`
          : `<div class="w-20 h-20 rounded-full bg-gradient-to-br from-amber-300 via-yellow-500 to-amber-700 flex items-center justify-center text-4xl shadow-xl ring-4 ring-amber-200/40 mx-auto">🏡</div>`)
      : (typeof window.pfBuildAvatarHtml === 'function'
          ? window.pfBuildAvatarHtml(state && state.meta, { sizeCls: 'w-20 h-20 mx-auto', textCls: 'text-4xl', active: true })
          : `<div class="w-20 h-20 rounded-full bg-gradient-to-br from-amber-300 to-amber-600 flex items-center justify-center text-3xl mx-auto">👤</div>`);

    if (idx === 0) {
      return `
        <div class="pf-wrap-card is-gold">
          <div class="pf-wrap-foil"></div><div class="pf-wrap-holo-prism"></div><div class="pf-wrap-glare"></div><div class="pf-wrap-sparkles"></div>
          <div class="pf-wrap-content text-center space-y-5">
            <span class="pf-wrap-kicker">PATRIFLOW WRAPPED · ÉDITION ${escW(s.year)}</span>
            ${avatarHtml}
            <div class="space-y-1.5">
              <div class="text-xs uppercase tracking-[0.22em] font-bold text-amber-200/85">${s.isFoyer ? 'Rétrospective du Foyer' : 'Rétrospective personnelle'}</div>
              <h2 class="text-2xl sm:text-3xl font-display font-extrabold pf-wrap-metal-text-gold leading-tight">${escW(s.displayName)}</h2>
              ${s.isFoyer && s.memberNames.length ? `<div class="text-xs font-semibold text-amber-100/80">${escW(s.memberNames.join(' · '))}</div>` : ''}
            </div>
            <div class="grid grid-cols-2 gap-2.5 pt-2">
              <div class="pf-wrap-stat-box">
                <div class="text-2xl font-display font-extrabold text-amber-200">${s.trackedMonths}</div>
                <div class="text-[10.5px] uppercase tracking-wider text-slate-300">Mois suivis</div>
              </div>
              <div class="pf-wrap-stat-box">
                <div class="text-2xl font-display font-extrabold text-amber-200">${s.totalOps}</div>
                <div class="text-[10.5px] uppercase tracking-wider text-slate-300">Opérations</div>
              </div>
            </div>
            <p class="text-xs text-slate-300/90 pt-2">Touche à droite pour découvrir tes temps forts ${escW(s.year)} →</p>
          </div>
        </div>
      `;
    }

    if (idx === 1) {
      const bestTxt = s.bestSavMonth
        ? `${s.bestSavMonth.label} · ${fmtPct(s.bestSavMonth.rate)} (${fmtEurR(s.bestSavMonth.amount)})`
        : 'Aucune épargne enregistrée sur cette année';
      return `
        <div class="pf-wrap-card is-silver">
          <div class="pf-wrap-foil"></div><div class="pf-wrap-holo-prism"></div><div class="pf-wrap-glare"></div><div class="pf-wrap-sparkles"></div>
          <div class="pf-wrap-content text-center space-y-5">
            <span class="pf-wrap-kicker is-silver">DISCIPLINE & ÉPARGNE · SILVER</span>
            <div class="space-y-1">
              <div class="text-xs font-bold uppercase tracking-widest text-slate-300">Taux d'épargne moyen ${escW(s.year)}</div>
              <div class="text-5xl font-display font-black pf-wrap-metal-text-silver">${fmtPct(s.avgSavRate)}</div>
            </div>
            <div class="pf-wrap-stat-box space-y-1">
              <div class="text-[10.5px] uppercase tracking-wider text-slate-300">Cumul épargné sur l'année</div>
              <div class="text-2xl font-display font-extrabold text-white pf-secret">${fmtEurR(s.totEp)}</div>
            </div>
            <div class="pf-wrap-stat-box space-y-1">
              <div class="text-[10.5px] uppercase tracking-wider text-sky-300">🏆 Ton mois record</div>
              <div class="text-sm font-extrabold text-white pf-secret">${escW(bestTxt)}</div>
            </div>
            <div class="text-xs font-semibold text-slate-200/90">
              ✅ <strong class="text-emerald-300">${s.greenMonths} / ${Math.max(1, s.trackedMonths)}</strong> mois bouclés dans le vert
            </div>
          </div>
        </div>
      `;
    }

    if (idx === 2) {
      const medals = ['🥇', '🥈', '🥉'];
      const podiumHtml = s.topCategories.length > 0
        ? s.topCategories.map((c, i) => `
            <div class="pf-wrap-stat-box flex items-center justify-between gap-2 text-left">
              <div class="flex items-center gap-2 min-w-0">
                <span class="text-lg shrink-0">${medals[i] || '•'}</span>
                <div class="min-w-0">
                  <div class="text-xs font-extrabold text-white truncate">${escW(c.cat)}</div>
                  <div class="text-[10px] text-slate-300">${fmtPct(c.sharePct)} de tes dépenses</div>
                </div>
              </div>
              <div class="text-xs font-extrabold text-slate-100 pf-secret shrink-0">${fmtEurR(c.amount)}</div>
            </div>
          `).join('')
        : `<div class="pf-wrap-stat-box text-xs text-slate-300">Aucune dépense enregistrée sur ${escW(s.year)}.</div>`;

      return `
        <div class="pf-wrap-card is-silver">
          <div class="pf-wrap-foil"></div><div class="pf-wrap-holo-prism"></div><div class="pf-wrap-glare"></div><div class="pf-wrap-sparkles"></div>
          <div class="pf-wrap-content text-center space-y-4">
            <span class="pf-wrap-kicker is-silver">TES HABITUDES BUDGET · SILVER</span>
            <div class="space-y-1">
              <div class="text-xs font-bold uppercase tracking-widest text-slate-300">Podium des postes ${escW(s.year)}</div>
              <div class="text-lg font-display font-extrabold pf-wrap-metal-text-silver">Moyenne : <span class="pf-secret">${fmtEurR(s.avgMonthlyDep)}/mois</span></div>
            </div>
            <div class="space-y-2">${podiumHtml}</div>
            ${s.bestEcoMonth ? `<div class="text-xs text-slate-200">🌿 Mois le plus sobre : <strong class="text-emerald-300">${escW(s.bestEcoMonth.label)}</strong> (<span class="pf-secret">${fmtEurR(s.bestEcoMonth.dep)}</span>)</div>` : ''}
          </div>
        </div>
      `;
    }

    if (idx === 3) {
      const sign = s.patGrowthPct >= 0 ? '+' : '';
      const dSign = s.patDelta >= 0 ? '+' : '';
      return `
        <div class="pf-wrap-card is-gold">
          <div class="pf-wrap-foil"></div><div class="pf-wrap-holo-prism"></div><div class="pf-wrap-glare"></div><div class="pf-wrap-sparkles"></div>
          <div class="pf-wrap-content text-center space-y-5">
            <span class="pf-wrap-kicker">L'ASCENSION PATRIMOINE · GOLD</span>
            <div class="space-y-1">
              <div class="text-xs font-bold uppercase tracking-widest text-amber-200/85">Progression sur ${escW(s.year)}</div>
              <div class="text-5xl font-display font-black pf-wrap-metal-text-gold">${sign}${fmtPct(s.patGrowthPct)}</div>
              <div class="text-sm font-bold text-amber-100 pf-secret">${dSign}${fmtEurR(s.patDelta)}</div>
            </div>
            ${s.championPoche ? `
              <div class="pf-wrap-stat-box space-y-1">
                <div class="text-[10.5px] uppercase tracking-wider text-amber-300">👑 Enveloppe championne</div>
                <div class="text-base font-display font-extrabold text-white">${escW(s.championPoche.nom)}</div>
                <div class="text-[11px] text-slate-200">${fmtPct(s.championPoche.weightPct)} du patrimoine · Perf. ${s.championPoche.perfPct >= 0 ? '+' : ''}${fmtPct(s.championPoche.perfPct)}</div>
              </div>
            ` : ''}
            <div class="grid grid-cols-2 gap-2.5">
              <div class="pf-wrap-stat-box">
                <div class="text-base font-display font-extrabold text-emerald-300 pf-secret">+${fmtEurR(s.totPassive)}</div>
                <div class="text-[10px] uppercase tracking-wider text-slate-300">Revenus passifs</div>
              </div>
              <div class="pf-wrap-stat-box">
                <div class="text-base font-display font-extrabold text-amber-200">${s.activeEnvelopes} env.${s.immoCount > 0 ? ` · ${s.immoCount} immo` : ''}</div>
                <div class="text-[10px] uppercase tracking-wider text-slate-300">Diversification</div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (idx === 4) {
      return `
        <div class="pf-wrap-card is-gold">
          <div class="pf-wrap-foil"></div><div class="pf-wrap-holo-prism"></div><div class="pf-wrap-glare"></div><div class="pf-wrap-sparkles"></div>
          <div class="pf-wrap-content text-center space-y-5">
            <span class="pf-wrap-kicker">MON QUARTIER 3D · ${s.isFoyer ? 'VILLE DU FOYER' : 'TA VILLE CÔTIÈRE'}</span>
            <div class="text-5xl leading-none">🏙️</div>
            <div class="space-y-1">
              <div class="text-xs font-bold uppercase tracking-widest text-amber-200/85">Rang de ta ville</div>
              <h3 class="text-2xl font-display font-extrabold pf-wrap-metal-text-gold">${escW(s.cityRank)}</h3>
            </div>
            <div class="grid grid-cols-3 gap-2">
              <div class="pf-wrap-stat-box">
                <div class="text-lg font-display font-extrabold text-amber-200">${s.qItemsCount}</div>
                <div class="text-[9.5px] uppercase text-slate-300">Éléments 3D</div>
              </div>
              <div class="pf-wrap-stat-box">
                <div class="text-lg font-display font-extrabold text-emerald-300">${s.qZonesCount}</div>
                <div class="text-[9.5px] uppercase text-slate-300">Extensions</div>
              </div>
              <div class="pf-wrap-stat-box">
                <div class="text-lg font-display font-extrabold text-sky-300">${s.qQuestsCount}</div>
                <div class="text-[9.5px] uppercase text-slate-300">Défis</div>
              </div>
            </div>
            <div class="pf-wrap-stat-box">
              <div class="text-[10px] uppercase tracking-wider text-slate-300">Force patrimoniale (Patri€uros)</div>
              <div class="text-lg font-display font-extrabold text-amber-200 pf-secret">${s.qTotalPE.toLocaleString('fr-FR')} P€</div>
            </div>
          </div>
        </div>
      `;
    }

    const fin = wrapState.cardFinish || s.tier || 'gold';
    const finCls = fin === 'silver' ? 'is-silver' : (fin === 'holo' ? 'is-holo' : 'is-gold');
    const txtCls = fin === 'silver' ? 'pf-wrap-metal-text-silver' : 'pf-wrap-metal-text-gold';
    return `
      <div class="pf-wrap-card ${finCls}">
        <div class="pf-wrap-foil"></div><div class="pf-wrap-holo-prism"></div><div class="pf-wrap-glare"></div><div class="pf-wrap-sparkles"></div>
        <div class="pf-wrap-content text-center space-y-4">
          <div class="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-widest opacity-85">
            <span>PATRIFLOW ${escW(s.year)}</span>
            <span>🔒 100 % ANONYME</span>
          </div>

          <div class="py-1 space-y-1.5">
            <span class="inline-block px-3 py-1 rounded-full text-[10px] font-black tracking-[0.2em] bg-white/15 border border-white/25 text-white">${escW(s.tierLabel)}</span>
            <h2 class="text-2xl sm:text-3xl font-display font-black ${txtCls} leading-tight pt-1">${escW(s.archetype)}</h2>
            <p class="text-[11.5px] text-slate-200/90 leading-snug px-2">${escW(s.archetypeSub)}</p>
          </div>

          <div class="grid grid-cols-3 gap-2">
            <div class="pf-wrap-stat-box">
              <div class="text-base font-display font-extrabold text-white">${fmtPct(s.avgSavRate)}</div>
              <div class="text-[9px] uppercase text-slate-300">Épargne</div>
            </div>
            <div class="pf-wrap-stat-box">
              <div class="text-base font-display font-extrabold text-emerald-300">${s.patGrowthPct >= 0 ? '+' : ''}${fmtPct(s.patGrowthPct)}</div>
              <div class="text-[9px] uppercase text-slate-300">Croissance</div>
            </div>
            <div class="pf-wrap-stat-box">
              <div class="text-base font-display font-extrabold text-amber-200">${s.greenMonths}/${Math.max(1, s.trackedMonths)}</div>
              <div class="text-[9px] uppercase text-slate-300">Mois verts</div>
            </div>
          </div>

          <div class="flex flex-wrap justify-center gap-1.5">
            ${s.badges.map(b => `<span class="px-2.5 py-1 rounded-full bg-white/12 border border-white/20 text-[10.5px] font-bold text-white">${escW(b)}</span>`).join('')}
          </div>

          <div class="pt-2 space-y-2.5" onclick="event.stopPropagation()">
            <div class="inline-flex items-center gap-1 p-1 rounded-full bg-black/35 border border-white/15">
              <button type="button" onclick="window._pfWrapSetFinish('gold')" class="px-2.5 py-1 rounded-full text-[10.5px] font-extrabold transition ${fin === 'gold' ? 'bg-amber-400 text-slate-950' : 'text-slate-200'}">🥇 Gold</button>
              <button type="button" onclick="window._pfWrapSetFinish('silver')" class="px-2.5 py-1 rounded-full text-[10.5px] font-extrabold transition ${fin === 'silver' ? 'bg-slate-200 text-slate-950' : 'text-slate-200'}">🥈 Silver</button>
              <button type="button" onclick="window._pfWrapSetFinish('holo')" class="px-2.5 py-1 rounded-full text-[10.5px] font-extrabold transition ${fin === 'holo' ? 'bg-gradient-to-r from-cyan-400 to-fuchsia-500 text-white' : 'text-slate-200'}">🌈 Holo</button>
            </div>
            <div>
              <button type="button" onclick="window._pfWrapExportPng()" class="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 text-xs font-black shadow-lg active:scale-95 transition">
                📸 Enregistrer ma Carte Trophée (PNG · 0 €)
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function ensureWrappedOverlayDom() {
    let ov = document.getElementById('pf-wrapped-overlay');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.id = 'pf-wrapped-overlay';
    ov.className = 'pf-wrapped-overlay hidden';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = `
      <div class="pf-wrapped-stage" id="pf-wrapped-stage">
        <div class="pf-wrap-progress-row" id="pf-wrap-progress-row"></div>
        <div class="pf-wrap-top-controls" onclick="event.stopPropagation()">
          <select id="pf-wrap-year-select" onchange="window._pfWrapChangeYear(this.value)" class="pf-wrap-year-select" aria-label="Année Wrapped"></select>
          <div class="flex items-center gap-1.5">
            <button type="button" id="pf-wrap-pause-btn" onclick="window._pfWrapTogglePause()" class="pf-wrap-ctrl-btn" title="Pause / Lecture">⏸</button>
            <button type="button" onclick="window.closePatriFlowWrapped()" class="pf-wrap-ctrl-btn" aria-label="Fermer">✕</button>
          </div>
        </div>
        <div id="pf-wrap-slide-slot" class="pf-wrap-slide-slot"></div>
        <div class="pf-wrap-nav-hints" onclick="event.stopPropagation()">
          <button type="button" id="pf-wrap-prev-btn" onclick="window._pfWrapStep(-1)" class="pf-wrap-nav-pill">← Préc.</button>
          <span id="pf-wrap-counter" class="text-[11px] font-bold text-slate-300/80">1 / 6</span>
          <button type="button" id="pf-wrap-next-btn" onclick="window._pfWrapStep(1)" class="pf-wrap-nav-pill">Suiv. →</button>
        </div>
      </div>
    `;
    document.body.appendChild(ov);

    const slot = document.getElementById('pf-wrap-slide-slot');
    slot.addEventListener('click', (e) => {
      if (wrapState.wasHold) { wrapState.wasHold = false; return; }
      const rect = slot.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      window._pfWrapStep(relX < 0.32 ? -1 : 1);
    });
    slot.addEventListener('touchstart', (e) => {
      if (!e.touches || !e.touches[0]) return;
      wrapState.touchStartX = e.touches[0].clientX;
      wrapState.touchStartY = e.touches[0].clientY;
      wrapState.wasHold = false;
      clearTimeout(wrapState.holdTimer);
      wrapState.holdTimer = setTimeout(() => {
        wrapState.paused = true;
        wrapState.wasHold = true;
        updatePauseBtn();
      }, 260);
    }, { passive: true });
    slot.addEventListener('touchend', (e) => {
      clearTimeout(wrapState.holdTimer);
      if (wrapState.wasHold) {
        wrapState.paused = false;
        updatePauseBtn();
        return;
      }
      if (!e.changedTouches || !e.changedTouches[0]) return;
      const dx = e.changedTouches[0].clientX - wrapState.touchStartX;
      const dy = e.changedTouches[0].clientY - wrapState.touchStartY;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0 && wrapState.slide >= wrapState.totalSlides - 1) {
          window.closePatriFlowWrapped();
        } else {
          window._pfWrapStep(dx < 0 ? 1 : -1);
        }
      }
    }, { passive: true });

    let wrapHoloManualUntil = 0;
    let wrapHoloPhase = 0;
    function applyWrappedHoloTilt(px, py) {
      const stage = document.getElementById('pf-wrapped-stage');
      const card = stage ? stage.querySelector('.pf-wrap-card') : null;
      if (!stage) return;
      const angle = 95 + (px - 50) * 1.1;
      stage.style.setProperty('--wrap-x', px.toFixed(1) + '%');
      stage.style.setProperty('--wrap-y', py.toFixed(1) + '%');
      stage.style.setProperty('--wrap-angle', angle.toFixed(1) + 'deg');
      if (card) {
        const ry = ((px - 50) / 50) * 9.5;
        const rx = -((py - 50) / 50) * 7.5;
        card.style.transform = `perspective(1000px) rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)`;
      }
    }
    ov.addEventListener('mousemove', (e) => {
      const stage = document.getElementById('pf-wrapped-stage');
      if (!stage) return;
      const r = stage.getBoundingClientRect();
      const px = Math.max(0, Math.min(100, ((e.clientX - r.left) / Math.max(1, r.width)) * 100));
      const py = Math.max(0, Math.min(100, ((e.clientY - r.top) / Math.max(1, r.height)) * 100));
      wrapHoloManualUntil = Date.now() + 2000;
      applyWrappedHoloTilt(px, py);
    });
    window.addEventListener('deviceorientation', (e) => {
      if (!wrapState.open) return;
      if (typeof e.gamma === 'number' && typeof e.beta === 'number') {
        const px = Math.max(5, Math.min(95, 50 + e.gamma * 1.6));
        const py = Math.max(5, Math.min(95, 50 + (e.beta - 45) * 1.3));
        wrapHoloManualUntil = Date.now() + 1800;
        applyWrappedHoloTilt(px, py);
      }
    }, { passive: true });
    setInterval(() => {
      if (!wrapState.open || Date.now() < wrapHoloManualUntil) return;
      wrapHoloPhase += 0.08;
      const px = 50 + Math.sin(wrapHoloPhase) * 34;
      const py = 46 + Math.cos(wrapHoloPhase * 0.72) * 26;
      applyWrappedHoloTilt(px, py);
    }, 55);

    window.addEventListener('keydown', (e) => {
      if (!wrapState.open) return;
      if (e.key === 'Escape') window.closePatriFlowWrapped();
      else if (e.key === 'ArrowRight') window._pfWrapStep(1);
      else if (e.key === 'ArrowLeft') window._pfWrapStep(-1);
      else if (e.key === ' ') { e.preventDefault(); window._pfWrapTogglePause(); }
    });

    return ov;
  }

  function updatePauseBtn() {
    const btn = document.getElementById('pf-wrap-pause-btn');
    if (btn) btn.textContent = wrapState.paused ? '▶' : '⏸';
  }

  function renderWrappedProgressBars() {
    const row = document.getElementById('pf-wrap-progress-row');
    if (!row) return;
    let html = '';
    for (let i = 0; i < wrapState.totalSlides; i++) {
      const pct = i < wrapState.slide ? 100 : (i === wrapState.slide ? Math.min(100, (wrapState.progressMs / SLIDE_DURATION_MS) * 100) : 0);
      html += `<div class="pf-wrap-prog-track"><div class="pf-wrap-prog-fill" style="width:${pct.toFixed(1)}%"></div></div>`;
    }
    row.innerHTML = html;
  }

  function renderWrappedSlide() {
    const slot = document.getElementById('pf-wrap-slide-slot');
    const ctr = document.getElementById('pf-wrap-counter');
    if (slot && wrapState.stats) {
      slot.innerHTML = buildSlideHtml(wrapState.slide, wrapState.stats);
    }
    if (ctr) ctr.textContent = `${wrapState.slide + 1} / ${wrapState.totalSlides}`;
    const prevBtn = document.getElementById('pf-wrap-prev-btn');
    const nextBtn = document.getElementById('pf-wrap-next-btn');
    if (prevBtn) prevBtn.classList.toggle('is-invisible', wrapState.slide <= 0);
    if (nextBtn) nextBtn.classList.toggle('is-invisible', wrapState.slide >= wrapState.totalSlides - 1);
    renderWrappedProgressBars();
    updatePauseBtn();
  }

  function startWrappedTicker() {
    stopWrappedTicker();
    wrapState.lastTick = performance.now();
    wrapState.timerId = setInterval(() => {
      if (!wrapState.open) return;
      const now = performance.now();
      const dt = now - wrapState.lastTick;
      wrapState.lastTick = now;
      if (wrapState.paused || wrapState.slide >= wrapState.totalSlides - 1) {
        if (wrapState.slide >= wrapState.totalSlides - 1) {
          wrapState.progressMs = SLIDE_DURATION_MS;
          renderWrappedProgressBars();
        }
        return;
      }
      wrapState.progressMs += dt;
      if (wrapState.progressMs >= SLIDE_DURATION_MS) {
        wrapState.progressMs = 0;
        wrapState.slide = Math.min(wrapState.totalSlides - 1, wrapState.slide + 1);
        renderWrappedSlide();
      } else {
        renderWrappedProgressBars();
      }
    }, 60);
  }

  function stopWrappedTicker() {
    if (wrapState.timerId) {
      clearInterval(wrapState.timerId);
      wrapState.timerId = null;
    }
  }

  window.openPatriFlowWrapped = function (optYear) {
    const ov = ensureWrappedOverlayDom();
    wrapState.years = detectAvailableYears();
    const defYear = window.pfGetWrappedDefaultYear();
    wrapState.year = (optYear && wrapState.years.includes(String(optYear)))
      ? String(optYear)
      : (wrapState.years.includes(defYear) ? defYear : wrapState.years[0]);
    wrapState.stats = computeWrappedStats(wrapState.year);
    wrapState.cardFinish = wrapState.stats.tier || 'gold';
    wrapState.slide = 0;
    wrapState.progressMs = 0;
    wrapState.paused = false;
    wrapState.open = true;

    const sel = document.getElementById('pf-wrap-year-select');
    if (sel) {
      sel.innerHTML = wrapState.years.map(y => `<option value="${escW(y)}" ${y === wrapState.year ? 'selected' : ''}>✨ Wrapped ${escW(y)}</option>`).join('');
    }

    renderWrappedSlide();
    ov.classList.remove('hidden');
    requestAnimationFrame(() => ov.classList.add('is-open'));
    startWrappedTicker();
    if (typeof playFX === 'function') playFX('success');
  };

  window.closePatriFlowWrapped = function () {
    wrapState.open = false;
    stopWrappedTicker();
    const ov = document.getElementById('pf-wrapped-overlay');
    if (!ov) return;
    ov.classList.remove('is-open');
    setTimeout(() => ov.classList.add('hidden'), 200);
  };

  window._pfWrapStep = function (delta) {
    const next = wrapState.slide + delta;
    if (next < 0) {
      wrapState.slide = 0;
      wrapState.progressMs = 0;
    } else if (next >= wrapState.totalSlides) {
      window.closePatriFlowWrapped();
      return;
    } else {
      wrapState.slide = next;
      wrapState.progressMs = 0;
    }
    renderWrappedSlide();
    if (typeof playFX === 'function') playFX('tab');
  };

  window._pfWrapTogglePause = function () {
    wrapState.paused = !wrapState.paused;
    updatePauseBtn();
  };

  window._pfWrapChangeYear = function (newYear) {
    wrapState.year = String(newYear);
    wrapState.stats = computeWrappedStats(wrapState.year);
    wrapState.cardFinish = wrapState.stats.tier || 'gold';
    wrapState.slide = 0;
    wrapState.progressMs = 0;
    renderWrappedSlide();
  };

  window._pfWrapSetFinish = function (fin) {
    wrapState.cardFinish = fin;
    renderWrappedSlide();
    if (typeof playFX === 'function') playFX('tab');
  };

  window._pfWrapExportPng = function () {
    const s = wrapState.stats;
    if (!s) return;
    const fin = wrapState.cardFinish || 'gold';
    const W = 1080, H = 1920;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, W, H);
    if (fin === 'silver') {
      bg.addColorStop(0, '#0B1120');
      bg.addColorStop(0.5, '#1E293B');
      bg.addColorStop(1, '#0F172A');
    } else if (fin === 'holo') {
      bg.addColorStop(0, '#0F172A');
      bg.addColorStop(0.45, '#312E81');
      bg.addColorStop(1, '#064E3B');
    } else {
      bg.addColorStop(0, '#0A0F1D');
      bg.addColorStop(0.5, '#2A1D0A');
      bg.addColorStop(1, '#0B1120');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.5, H * 0.28, 40, W * 0.5, H * 0.28, 560);
    if (fin === 'silver') {
      glow.addColorStop(0, 'rgba(226, 232, 240, 0.28)');
      glow.addColorStop(1, 'rgba(226, 232, 240, 0)');
    } else if (fin === 'holo') {
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
      glow.addColorStop(1, 'rgba(232, 121, 249, 0)');
    } else {
      glow.addColorStop(0, 'rgba(251, 191, 36, 0.34)');
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    }
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Bandes diagonales holographiques façon carte collector
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const holoBand = ctx.createLinearGradient(0, 260, W, H - 260);
    if (fin === 'silver') {
      holoBand.addColorStop(0.0, 'rgba(255,255,255,0)');
      holoBand.addColorStop(0.28, 'rgba(226,232,240,0.16)');
      holoBand.addColorStop(0.45, 'rgba(56,189,248,0.18)');
      holoBand.addColorStop(0.60, 'rgba(192,132,252,0.16)');
      holoBand.addColorStop(0.75, 'rgba(248,250,252,0.14)');
      holoBand.addColorStop(1.0, 'rgba(255,255,255,0)');
    } else if (fin === 'holo') {
      holoBand.addColorStop(0.0, 'rgba(34,211,238,0)');
      holoBand.addColorStop(0.22, 'rgba(34,211,238,0.28)');
      holoBand.addColorStop(0.42, 'rgba(168,85,247,0.28)');
      holoBand.addColorStop(0.60, 'rgba(236,72,153,0.26)');
      holoBand.addColorStop(0.78, 'rgba(250,204,21,0.24)');
      holoBand.addColorStop(1.0, 'rgba(52,211,153,0)');
    } else {
      holoBand.addColorStop(0.0, 'rgba(254,240,138,0)');
      holoBand.addColorStop(0.28, 'rgba(251,191,36,0.24)');
      holoBand.addColorStop(0.46, 'rgba(244,114,182,0.16)');
      holoBand.addColorStop(0.60, 'rgba(56,189,248,0.14)');
      holoBand.addColorStop(0.76, 'rgba(253,224,71,0.22)');
      holoBand.addColorStop(1.0, 'rgba(254,240,138,0)');
    }
    ctx.fillStyle = holoBand;
    ctx.fillRect(72, 110, W - 144, H - 220);
    [[190, 340, 4], [890, 390, 5], [240, 1460, 4], [860, 1380, 5], [540, 310, 3.5]].forEach(([sx, sy, sr]) => {
      const sp = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 5);
      sp.addColorStop(0, 'rgba(255,255,255,0.95)');
      sp.addColorStop(0.35, 'rgba(254,240,138,0.45)');
      sp.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sp;
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    const strokeGrad = ctx.createLinearGradient(80, 120, W - 80, H - 120);
    if (fin === 'silver') {
      strokeGrad.addColorStop(0, '#F8FAFC');
      strokeGrad.addColorStop(0.5, '#94A3B8');
      strokeGrad.addColorStop(1, '#E2E8F0');
    } else if (fin === 'holo') {
      strokeGrad.addColorStop(0, '#22D3EE');
      strokeGrad.addColorStop(0.5, '#E879F9');
      strokeGrad.addColorStop(1, '#FBBF24');
    } else {
      strokeGrad.addColorStop(0, '#FEF08A');
      strokeGrad.addColorStop(0.5, '#D97706');
      strokeGrad.addColorStop(1, '#FDE047');
    }
    ctx.strokeStyle = strokeGrad;
    ctx.lineWidth = 6;
    ctx.strokeRect(72, 110, W - 144, H - 220);

    ctx.textAlign = 'center';
    ctx.fillStyle = fin === 'silver' ? '#CBD5E1' : '#FDE68A';
    ctx.font = '800 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(`PATRIFLOW WRAPPED · ${s.year}`, W / 2, 220);

    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    ctx.fillText('CARTE TROPHÉE 100 % ANONYME · ZÉRO MONTANT', W / 2, 272);

    ctx.fillStyle = fin === 'silver' ? '#E2E8F0' : '#FBBF24';
    ctx.font = '900 36px system-ui, -apple-system, sans-serif';
    ctx.fillText(`★  ${s.tierLabel}  ★`, W / 2, 420);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 72px system-ui, -apple-system, sans-serif';
    ctx.fillText(s.archetype, W / 2, 560);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 32px system-ui, -apple-system, sans-serif';
    const words = s.archetypeSub.split(' ');
    let line1 = '', line2 = '';
    words.forEach(w => {
      if ((line1 + ' ' + w).length < 44) line1 = (line1 + ' ' + w).trim();
      else line2 = (line2 + ' ' + w).trim();
    });
    ctx.fillText(line1, W / 2, 640);
    if (line2) ctx.fillText(line2, W / 2, 690);

    const kpis = [
      { label: 'ÉPARGNE', val: fmtPct(s.avgSavRate), col: '#FFFFFF' },
      { label: 'CROISSANCE', val: `${s.patGrowthPct >= 0 ? '+' : ''}${fmtPct(s.patGrowthPct)}`, col: '#34D399' },
      { label: 'MOIS VERTS', val: `${s.greenMonths}/${Math.max(1, s.trackedMonths)}`, col: '#FDE047' }
    ];
    kpis.forEach((k, idx) => {
      const bx = 120 + idx * 290;
      const by = 820;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(bx, by, 260, 210);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, 260, 210);
      ctx.fillStyle = k.col;
      ctx.font = '900 50px system-ui, -apple-system, sans-serif';
      ctx.fillText(k.val, bx + 130, by + 105);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(k.label, bx + 130, by + 160);
    });

    let byB = 1170;
    s.badges.forEach(b => {
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(210, byB, W - 420, 86);
      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.strokeRect(210, byB, W - 420, 86);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 32px system-ui, -apple-system, sans-serif';
      ctx.fillText(b, W / 2, byB + 54);
      byB += 116;
    });

    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.font = '700 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Quartier 3D : ${s.cityRank} · ${s.qItemsCount} bâtis`, W / 2, 1620);
    ctx.fillStyle = fin === 'silver' ? '#94A3B8' : '#FBBF24';
    ctx.font = '800 28px system-ui, -apple-system, sans-serif';
    ctx.fillText('PatriFlow · Gestion de Patrimoine 100 % Privée', W / 2, 1730);

    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `PatriFlow-Wrapped-${s.year}-${fin}.png`;
    a.click();
    if (typeof playFX === 'function') playFX('success');
    if (typeof showToast === 'function') showToast('📸 Carte Trophée anonyme enregistrée en PNG !', 'success');
  };

  // ==========================================================================
  // PARTIE 2 : PASSEPORT DE SÉRÉNITÉ PDF (80 % PRÉ-REMPLI + 20 % OPTIONNEL)
  // ==========================================================================
  function getSerenityData() {
    const sp = (state && state.meta && state.meta.serenityPassport && typeof state.meta.serenityPassport === 'object')
      ? state.meta.serenityPassport
      : {};
    return {
      trustedPerson: sp.trustedPerson || '',
      notary: sp.notary || '',
      bankAdvisor: sp.bankAdvisor || '',
      employerOrAccountant: sp.employerOrAccountant || '',
      paperDocsLocation: sp.paperDocsLocation || '',
      digitalAccessNotes: sp.digitalAccessNotes || ''
    };
  }

  function ensureSerenityModalDom() {
    let modal = document.getElementById('pf-serenity-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'pf-serenity-modal';
    modal.className = 'pf-gi-overlay hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <div class="pf-gi-dialog" style="max-width: 620px;" onclick="event.stopPropagation()">
        <div class="pf-gi-header">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="pf-gi-logo-badge">🛡️</span>
            <div class="min-w-0">
              <h3 class="font-display font-extrabold text-sm sm:text-base leading-tight truncate">Passeport de Sérénité (PDF)</h3>
              <p class="text-[11px] opacity-75 truncate">Cartographie d'urgence pour vos proches · 0 montant · 0 mot de passe</p>
            </div>
          </div>
          <button type="button" onclick="window.closeSerenityPassportModal()" class="pf-gi-close-btn" aria-label="Fermer">✕</button>
        </div>
        <div id="pf-serenity-modal-body" class="pf-gi-body"></div>
      </div>
    `;
    modal.addEventListener('click', (e) => { if (e.target === modal) window.closeSerenityPassportModal(); });
    document.body.appendChild(modal);
    return modal;
  }

  window.openSerenityPassportModal = function () {
    if (typeof closePdfChoiceModal === 'function') closePdfChoiceModal();
    const modal = ensureSerenityModalDom();
    const body = document.getElementById('pf-serenity-modal-body');
    const sp = getSerenityData();
    const isFoyer = Boolean(state && state.meta && state.meta.isFoyerView);

    const pocheKeys = typeof getOrderedPocheKeys === 'function'
      ? getOrderedPocheKeys(state.patrimoine || {})
      : Object.keys(state.patrimoine || {});

    const envRowsHtml = pocheKeys.map(k => {
      const p = state.patrimoine[k];
      if (!p) return '';
      const count = Array.isArray(p.actifs) ? p.actifs.length : 0;
      return `
        <div class="grid grid-cols-12 gap-2 items-center">
          <div class="col-span-5 text-[11.5px] font-bold text-slate-100 truncate">${escW(p.nom)} <span class="text-[10px] opacity-65">(${count})</span></div>
          <div class="col-span-7">
            <input type="text" data-sp-poche="${escW(k)}" value="${escW(p.etablissement || '')}" placeholder="Ex: BoursoBank, Trade Republic, Linxea…" class="pf-immo-ai-input text-xs py-1.5" ${isFoyer ? 'readonly' : ''} />
          </div>
        </div>
      `;
    }).join('');

    body.innerHTML = `
      <div class="space-y-3.5">
        <div class="p-3 rounded-xl bg-emerald-500/12 border border-emerald-400/35 text-[11px] text-emerald-100 leading-relaxed">
          <strong>Déjà pré-rempli automatiquement :</strong> vos enveloppes, comptes (dont les comptes joints), biens immobiliers, banques prêteuses, numéros de prêts, locataires et contrats annexes — <strong>sans aucun montant en €</strong>.
          ${isFoyer ? '<br/><strong>Mode Foyer actif :</strong> le Passeport consolide automatiquement tous les membres du Foyer.' : ''}
        </div>

        <div class="pf-immo-ai-section space-y-2">
          <div class="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">1. Banques & Courtiers par enveloppe (optionnel)</div>
          <div class="space-y-1.5">${envRowsHtml}</div>
        </div>

        <div class="pf-immo-ai-section space-y-2">
          <div class="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-300">2. Contacts clés (optionnel)</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label class="block text-[10.5px] font-bold text-slate-300 mb-1">Personne de confiance / Conjoint(e)</label>
              <input type="text" id="sp-trusted" value="${escW(sp.trustedPerson)}" placeholder="Nom · Téléphone" class="pf-immo-ai-input text-xs" />
            </div>
            <div>
              <label class="block text-[10.5px] font-bold text-slate-300 mb-1">Notaire</label>
              <input type="text" id="sp-notary" value="${escW(sp.notary)}" placeholder="Étude notariale · Ville · Tél." class="pf-immo-ai-input text-xs" />
            </div>
            <div>
              <label class="block text-[10.5px] font-bold text-slate-300 mb-1">Conseiller bancaire / Assureur</label>
              <input type="text" id="sp-advisor" value="${escW(sp.bankAdvisor)}" placeholder="Prévoyance, mutuelle, conseiller" class="pf-immo-ai-input text-xs" />
            </div>
            <div>
              <label class="block text-[10.5px] font-bold text-slate-300 mb-1">Employeur / RH ou Comptable</label>
              <input type="text" id="sp-employer" value="${escW(sp.employerOrAccountant)}" placeholder="Contact RH, comptable LMNP…" class="pf-immo-ai-input text-xs" />
            </div>
          </div>
        </div>

        <div class="pf-immo-ai-section space-y-2">
          <div class="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-300">3. Où trouver les documents (optionnel)</div>
          <div>
            <label class="block text-[10.5px] font-bold text-slate-300 mb-1">Emplacement des documents papier</label>
            <input type="text" id="sp-paper" value="${escW(sp.paperDocsLocation)}" placeholder="Ex: Classeur bleu dans le bureau (actes notariés, livret de famille…)" class="pf-immo-ai-input text-xs" />
          </div>
          <div>
            <label class="block text-[10.5px] font-bold text-slate-300 mb-1">Accès numériques & note libre</label>
            <textarea id="sp-digital" rows="2" placeholder="Ex: Gestionnaire Bitwarden, contact d'urgence configuré avec…" class="pf-immo-ai-input text-xs">${escW(sp.digitalAccessNotes)}</textarea>
          </div>
          <div class="p-2 rounded-lg bg-rose-500/15 border border-rose-400/35 text-[10.5px] font-bold text-rose-200">
            ⚠️ Sécurité : n'inscrivez JAMAIS de mot de passe, code PIN, numéro de carte ni phrase de récupération crypto dans ce document.
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button type="button" onclick="window.closeSerenityPassportModal()" class="pf-gi-btn-soft px-3.5 py-2.5 text-xs font-bold">Fermer</button>
          <div class="flex items-center gap-2">
            ${!isFoyer ? `<button type="button" onclick="window._pfSaveSerenityPassport(false)" class="px-3.5 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-bold transition">💾 Enregistrer</button>` : ''}
            <button type="button" onclick="window._pfSaveSerenityPassport(true)" class="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-extrabold shadow-md active:scale-95 transition">
              🛡️ Générer le Passeport PDF
            </button>
          </div>
        </div>
      </div>
    `;

    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
    if (typeof playFX === 'function') playFX('tab');
  };

  window.closeSerenityPassportModal = function () {
    const modal = document.getElementById('pf-serenity-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    setTimeout(() => modal.classList.add('hidden'), 180);
  };

  window._pfSaveSerenityPassport = function (andPrint) {
    const isFoyer = Boolean(state && state.meta && state.meta.isFoyerView);
    const spObj = {
      trustedPerson: (document.getElementById('sp-trusted')?.value || '').trim(),
      notary: (document.getElementById('sp-notary')?.value || '').trim(),
      bankAdvisor: (document.getElementById('sp-advisor')?.value || '').trim(),
      employerOrAccountant: (document.getElementById('sp-employer')?.value || '').trim(),
      paperDocsLocation: (document.getElementById('sp-paper')?.value || '').trim(),
      digitalAccessNotes: (document.getElementById('sp-digital')?.value || '').trim()
    };

    if (!isFoyer && state && state.meta) {
      state.meta.serenityPassport = spObj;
      document.querySelectorAll('#pf-serenity-modal input[data-sp-poche]').forEach(inp => {
        const k = inp.getAttribute('data-sp-poche');
        if (k && state.patrimoine && state.patrimoine[k]) {
          state.patrimoine[k].etablissement = (inp.value || '').trim();
        }
      });
      if (typeof saveState === 'function') saveState();
      if (!andPrint && typeof showToast === 'function') {
        showToast('🛡️ Informations du Passeport de Sérénité enregistrées !', 'success');
      }
    }

    if (andPrint) {
      window.closeSerenityPassportModal();
      printSerenityPassportPdf(spObj);
    }
  };

  function printSerenityPassportPdf(sp) {
    const todayFr = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
    const ownerName = (state && state.meta && state.meta.profilNom) ? state.meta.profilNom : 'Titulaire';
    const isFoyer = Boolean(state && state.meta && state.meta.isFoyerView);
    const membersLine = (isFoyer && state.meta && Array.isArray(state.meta.foyerMemberNames))
      ? `Membres consolidés : ${state.meta.foyerMemberNames.join(' · ')}`
      : (state && state.meta && state.meta.age ? `${state.meta.age} ans` : '');

    const pocheKeys = typeof getOrderedPocheKeys === 'function'
      ? getOrderedPocheKeys(state.patrimoine || {})
      : Object.keys(state.patrimoine || {});

    const envRows = [];
    pocheKeys.forEach(k => {
      const p = state.patrimoine[k];
      if (!p) return;
      const actifs = Array.isArray(p.actifs) ? p.actifs : [];
      if (actifs.length === 0 && !p.etablissement) return;
      const listHtml = actifs.length > 0
        ? actifs.map(a => {
            const tags = [];
            if (a.isin) tags.push(`ISIN ${escW(a.isin)}`);
            else if (a.ticker) tags.push(escW(a.ticker));
            if (a.coOwned) tags.push(`Compte joint${a.coOwnerName ? ' avec ' + escW(a.coOwnerName) : ''}`);
            if (a._foyerOwnerName) tags.push(escW(a._foyerOwnerName));
            return `<li><strong>${escW(a.nom || 'Compte')}</strong>${tags.length ? ` <span class="tag">${tags.join(' · ')}</span>` : ''}</li>`;
          }).join('')
        : '<li class="muted">Aucun support listé</li>';
      envRows.push(`
        <tr>
          <td><strong>${escW(p.nom)}</strong><div class="sub">${escW(p.categorieRisque || '')}${p.dateOuverture ? ' · Ouvert ' + escW(p.dateOuverture) : ''}</div></td>
          <td>${p.etablissement ? `<strong>${escW(p.etablissement)}</strong>` : '<span class="muted">À préciser</span>'}</td>
          <td><ul class="clean-list">${listHtml}</ul></td>
        </tr>
      `);
    });

    const immoList = Array.isArray(state && state.immobilier) ? state.immobilier : [];
    const immoRows = immoList.map(prop => {
      const cr = prop.credit || {};
      const locList = Array.isArray(prop.loyers) ? prop.loyers.map(l => escW(l.locataire || 'Locataire')).join(', ') : '';
      const annList = (prop.charges && Array.isArray(prop.charges.chargesAnnexesDetail))
        ? prop.charges.chargesAnnexesDetail.map(d => escW(d.label || '')).filter(Boolean).join(', ')
        : '';
      const ownerInfo = prop._foyerOwnerName
        ? ` · ${escW(prop._foyerOwnerName)}`
        : (prop.isCoprop ? ` · Quote-part ${prop.quotePartPct || 50} %${prop.coProprietaire ? ' avec ' + escW(prop.coProprietaire) : ''}` : ' · 100 %');
      return `
        <tr>
          <td><strong>${escW(prop.nom || 'Bien immobilier')}</strong><div class="sub">${prop.surface ? prop.surface + ' m²' : ''}${ownerInfo}</div></td>
          <td>${cr.banque ? `<strong>${escW(cr.banque)}</strong>` : '<span class="muted">Aucun crédit / non renseigné</span>'}${cr.numeroPret ? `<div class="sub">Prêt n° ${escW(cr.numeroPret)}</div>` : ''}</td>
          <td>
            ${locList ? `<div><strong>Locataires :</strong> ${locList}</div>` : ''}
            ${annList ? `<div class="sub"><strong>Contrats / prestataires :</strong> ${annList}</div>` : (!locList ? '<span class="muted">—</span>' : '')}
          </td>
        </tr>
      `;
    }).join('');

    const htmlDoc = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>Passeport de Sérénité — ${escW(ownerName)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0F172A; margin: 0; padding: 28px; background: #F8FAFC; font-size: 12px; line-height: 1.45; }
    .page { max-width: 860px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; padding: 28px 32px; box-shadow: 0 8px 30px rgba(15, 23, 42, 0.08); }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0D9488; padding-bottom: 14px; margin-bottom: 18px; gap: 16px; }
    .title { font-size: 22px; font-weight: 800; color: #0F172A; margin: 0; }
    .subtitle { font-size: 12px; color: #475569; margin-top: 4px; }
    .badge { display: inline-block; padding: 5px 10px; border-radius: 999px; background: #CCFBF1; color: #0F766E; font-weight: 800; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.05em; }
    .sec-warn { background: #FEF2F2; border: 1px solid #FECACA; color: #991B1B; border-radius: 10px; padding: 10px 14px; font-size: 11px; margin-bottom: 18px; }
    h2 { font-size: 13.5px; text-transform: uppercase; letter-spacing: 0.06em; color: #0F766E; border-bottom: 1px solid #E2E8F0; padding-bottom: 5px; margin: 20px 0 10px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    th { text-align: left; font-size: 10.5px; text-transform: uppercase; color: #475569; background: #F1F5F9; padding: 8px 10px; border-bottom: 1px solid #CBD5E1; }
    td { padding: 8px 10px; border-bottom: 1px solid #E2E8F0; vertical-align: top; }
    .sub { font-size: 10.5px; color: #64748B; margin-top: 2px; }
    .muted { color: #94A3B8; font-style: italic; }
    .clean-list { margin: 0; padding-left: 16px; }
    .clean-list li { margin-bottom: 2px; }
    .tag { display: inline-block; padding: 1px 6px; border-radius: 6px; background: #EFF6FF; color: #1D4ED8; font-size: 9.5px; font-weight: 700; margin-left: 4px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .box { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 10px 12px; }
    .box-lbl { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #64748B; margin-bottom: 3px; }
    .print-bar { text-align: right; margin-bottom: 14px; }
    .btn-print { background: #0D9488; color: #fff; border: none; border-radius: 10px; padding: 9px 16px; font-weight: 700; cursor: pointer; font-size: 12px; }
    .footer { margin-top: 22px; padding-top: 10px; border-top: 1px solid #E2E8F0; font-size: 10px; color: #64748B; display: flex; justify-content: space-between; }
    @media print {
      body { background: #fff; padding: 0; }
      .page { box-shadow: none; padding: 0; max-width: 100%; }
      .print-bar { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <button class="btn-print" onclick="window.print()">🖨️ Imprimer / Enregistrer en PDF</button>
  </div>
  <div class="page">
    <div class="header">
      <div>
        <div class="badge">🛡️ Guide d'urgence familial · Confidentiel</div>
        <h1 class="title" style="margin-top:6px;">Passeport de Sérénité — ${escW(ownerName)}</h1>
        <div class="subtitle">${membersLine ? escW(membersLine) + ' · ' : ''}Établi le ${escW(todayFr)}</div>
      </div>
      <div style="text-align:right;font-size:10.5px;color:#475569;">
        <strong>PatriFlow v14.2.2</strong><br/>0 montant en €<br/>0 mot de passe
      </div>
    </div>

    <div class="sec-warn">
      <strong>Document de localisation uniquement :</strong> ce Passeport indique à une personne de confiance <em>où</em> se trouvent les comptes, contrats et biens immobiliers en cas d'imprévu. Il ne contient volontairement <strong>aucun solde financier</strong> ni <strong>aucun identifiant / mot de passe</strong>.
    </div>

    <h2>1. Cartographie des comptes & enveloppes</h2>
    <table>
      <thead>
        <tr>
          <th style="width:26%;">Enveloppe</th>
          <th style="width:24%;">Banque / Courtier</th>
          <th>Comptes & supports détenus</th>
        </tr>
      </thead>
      <tbody>
        ${envRows.length ? envRows.join('') : '<tr><td colspan="3" class="muted">Aucune enveloppe renseignée.</td></tr>'}
      </tbody>
    </table>

    ${immoList.length > 0 ? `
      <h2>2. Biens immobiliers, crédits & contrats liés</h2>
      <table>
        <thead>
          <tr>
            <th style="width:30%;">Bien immobilier</th>
            <th style="width:32%;">Banque prêteuse & n° de prêt</th>
            <th>Locataires & contrats annexes</th>
          </tr>
        </thead>
        <tbody>${immoRows}</tbody>
      </table>
    ` : ''}

    <h2>${immoList.length > 0 ? '3' : '2'}. Contacts clés</h2>
    <div class="grid-2">
      <div class="box"><div class="box-lbl">Personne de confiance / Conjoint(e)</div><div>${sp.trustedPerson ? escW(sp.trustedPerson) : '<span class="muted">Non renseigné</span>'}</div></div>
      <div class="box"><div class="box-lbl">Notaire</div><div>${sp.notary ? escW(sp.notary) : '<span class="muted">Non renseigné</span>'}</div></div>
      <div class="box"><div class="box-lbl">Conseiller bancaire / Assureur</div><div>${sp.bankAdvisor ? escW(sp.bankAdvisor) : '<span class="muted">Non renseigné</span>'}</div></div>
      <div class="box"><div class="box-lbl">Employeur / RH ou Comptable</div><div>${sp.employerOrAccountant ? escW(sp.employerOrAccountant) : '<span class="muted">Non renseigné</span>'}</div></div>
    </div>

    <h2>${immoList.length > 0 ? '4' : '3'}. Où trouver les documents importants</h2>
    <div class="grid-2">
      <div class="box"><div class="box-lbl">Documents papier (actes, livrets, contrats)</div><div>${sp.paperDocsLocation ? escW(sp.paperDocsLocation) : '<span class="muted">Non renseigné</span>'}</div></div>
      <div class="box"><div class="box-lbl">Accès numériques & note libre</div><div>${sp.digitalAccessNotes ? escW(sp.digitalAccessNotes).replace(/\n/g, '<br/>') : '<span class="muted">Non renseigné</span>'}</div></div>
    </div>

    <div class="footer">
      <span>PatriFlow — Passeport de Sérénité (100 % local & privé)</span>
      <span>À mettre à jour une fois par an</span>
    </div>
  </div>
</body>
</html>`;

    const win = window.open('', '_blank');
    if (!win) {
      if (typeof showToast === 'function') showToast('Autorisez les fenêtres pop-up pour afficher le Passeport PDF.', 'warning');
      return;
    }
    win.document.open();
    win.document.write(htmlDoc);
    win.document.close();
    if (typeof playFX === 'function') playFX('success');
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.pfSyncWrappedSeasonVisibility());
  } else {
    window.pfSyncWrappedSeasonVisibility();
  }
})();
