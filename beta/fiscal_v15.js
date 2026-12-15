/* ============================================================================
 * PatriFlow v15.3.1 — Module Fiscalité & Simulateur de Décaissement Optimal
 * ============================================================================
 * Intégré en 3e vue de l'onglet Simulateurs (Intérêts composés · Crédit · Fiscalité).
 * Branché 100 % sur data/enums.txt ([Fiscalite_PS], [Fiscalite_IR], [Fiscalite_Jalons], [Plafonds]).
 * Compatible Mode Confidentialité (.pf-secret) & Vue Foyer (abattement couple auto).
 * ============================================================================ */

(function () {
  'use strict';

  let fiscalChartInstance = null;
  let activeFiscalContainerId = 'sim-panel-fiscal';
  let fiscalParams = {
    targetMonthlyNet: 1500,
    horizonYears: 25,
    expectedRate: 5.0,
    inflationRate: 2.0,
    isCouple: false,
    tmi: 30,
    includeImmoCashflow: true,
    userTouchedCouple: false,
    userTouchedRate: false
  };

  function getEnumNum(section, key, fallback) {
    if (typeof window.pfGetEnum === 'function') {
      const v = Number(window.pfGetEnum(section, key, fallback));
      if (!isNaN(v)) return v;
    }
    return fallback;
  }

  function getFiscalConstants() {
    const psMob = getEnumNum('Fiscalite_PS', 'PS_Mobilier_CSG', 10.6)
      + getEnumNum('Fiscalite_PS', 'PS_Mobilier_CRDS', 0.5)
      + getEnumNum('Fiscalite_PS', 'PS_Mobilier_Solidarite', 7.5);
    const psPat = getEnumNum('Fiscalite_PS', 'PS_Patrimoine_CSG', 9.2)
      + getEnumNum('Fiscalite_PS', 'PS_Patrimoine_CRDS', 0.5)
      + getEnumNum('Fiscalite_PS', 'PS_Patrimoine_Solidarite', 7.5);

    return {
      psMobPct: Number(psMob.toFixed(2)),
      psPatPct: Number(psPat.toFixed(2)),
      csgDedPct: getEnumNum('Fiscalite_PS', 'PS_CSG_Deductible', 6.8),
      irPfuPct: getEnumNum('Fiscalite_IR', 'IR_PFU_Standard', 12.8),
      irPeaMaturePct: getEnumNum('Fiscalite_IR', 'IR_PEA_Apres5Ans', 0.0),
      irAvReduitPct: getEnumNum('Fiscalite_IR', 'IR_AV_Apres8Ans_Reduit', 7.5),
      irAvSupPct: getEnumNum('Fiscalite_IR', 'IR_AV_Apres8Ans_Sup150k', 12.8),
      avAbatSingle: getEnumNum('Fiscalite_IR', 'AV_Abattement_Celibataire_Eur', 4600),
      avAbatCouple: getEnumNum('Fiscalite_IR', 'AV_Abattement_Couple_Eur', 9200),
      avSeuil150k: getEnumNum('Plafonds', 'AssuranceVie_SeuilTauxReduit', 150000),
      divAbatPct: getEnumNum('Fiscalite_IR', 'Dividendes_Abattement_Bareme_Pct', 40),
      peaJalonAns: getEnumNum('Fiscalite_Jalons', 'PEA_Exoneration_IR_Ans', 5),
      avJalonAns: getEnumNum('Fiscalite_Jalons', 'AV_Maturite_Ans', 8),
      pelJalon12Ans: getEnumNum('Fiscalite_Jalons', 'PEL_Fiscalite_Ancien_Ans', 12)
    };
  }

  function escFisc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtEur(v) {
    if (typeof formatEuroRound === 'function') return formatEuroRound(v);
    return Math.round(Number(v) || 0).toLocaleString('fr-FR') + ' €';
  }

  function fmtPct(v) {
    return (Number(v) || 0).toFixed(1).replace('.', ',') + ' %';
  }

  // ==========================================================================
  // 1. CLASSIFICATION DES ENVELOPPES RÉELLES DU PATRIMOINE
  // ==========================================================================
  function classifyEnvelope(pocheKey, poche) {
    const nm = String((poche && poche.nom) || pocheKey || '').toLowerCase();
    const k = String(pocheKey || '').toLowerCase();
    const openDate = poche && poche.dateOuverture ? new Date(poche.dateOuverture) : null;
    const hasValidDate = Boolean(openDate && !isNaN(openDate.getTime()));
    const ageYears = hasValidDate ? Math.max(0, (Date.now() - openDate.getTime()) / (365.25 * 86400000)) : null;

    if (k === 'compte_courant' || nm.includes('courant')) {
      return { kind: 'checking', label: 'Compte courant', ageYears, hasValidDate };
    }
    if (k.includes('livret') || nm.includes('livret') || nm.includes('ldds') || nm.includes('lep')) {
      return { kind: 'livret_exo', label: 'Livrets exonérés', ageYears, hasValidDate };
    }
    if (k.includes('pea') || nm.includes('pea')) {
      return { kind: 'pea', label: 'PEA / PEA-PME', ageYears, hasValidDate };
    }
    if (k.includes('assurance') || nm.includes('assurance') || nm === 'av' || nm.includes(' av')) {
      return { kind: 'av', label: 'Assurance-Vie', ageYears, hasValidDate };
    }
    if (k.includes('crypto') || nm.includes('crypto')) {
      return { kind: 'crypto', label: 'Crypto-actifs', ageYears, hasValidDate };
    }
    if (k.includes('crowd') || nm.includes('crowd') || nm.includes('oblig')) {
      return { kind: 'fixed_pfu', label: 'Revenus fixes / P2P', ageYears, hasValidDate };
    }
    if (k.includes('cto') || nm.includes('cto') || nm.includes('titre')) {
      return { kind: 'cto', label: 'Compte-Titres (CTO)', ageYears, hasValidDate };
    }
    return { kind: 'other_pfu', label: poche && poche.nom ? poche.nom : 'Autres placements', ageYears, hasValidDate };
  }

  function computeEffectiveIrRate(rawIrPct, tmiPct, csgDedPct) {
    // Compare PFU forfaitaire vs Barème progressif (TMI - CSG déductible * TMI)
    const baremeNetIr = Math.max(0, tmiPct * (1 - csgDedPct / 100));
    return Math.min(rawIrPct, baremeNetIr);
  }

  function analyzeCurrentPortfolioFiscal(fc, isCouple, tmiPct) {
    if (typeof state === 'undefined' || !state || !state.patrimoine) {
      return { envelopes: [], totalValue: 0, totalInvested: 0, totalGain: 0, totalIr: 0, totalPs: 0, totalTax: 0, netAfterTax: 0, milestones: [] };
    }

    const envelopes = [];
    const milestones = [];
    let avAbatRemaining = isCouple ? fc.avAbatCouple : fc.avAbatSingle;

    Object.entries(state.patrimoine).forEach(([key, poche]) => {
      if (!poche || !Array.isArray(poche.actifs)) return;
      const cls = classifyEnvelope(key, poche);
      if (cls.kind === 'checking') return; // Compte courant exclu de la rente / fiscalité

      let val = 0;
      let inv = 0;
      poche.actifs.forEach(a => {
        if (!a || a.excludeFromPatrimoine) return;
        const share = (a.coOwned && !(typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive())) ? 0.5 : 1;
        val += (Number(a.actuel) || 0) * share;
        inv += (Number(a.investi) || Number(a.actuel) || 0) * share;
      });
      if (val <= 0.01) return;

      const gain = Math.max(0, val - inv);
      let irRate = 0;
      let psRate = 0;
      let priority = 5;
      let fiscalTag = '';
      let isMature = false;

      if (cls.kind === 'livret_exo') {
        irRate = 0;
        psRate = 0;
        priority = 1;
        fiscalTag = 'Exonéré 0 %';
        isMature = true;
      } else if (cls.kind === 'pea') {
        isMature = cls.ageYears !== null && cls.ageYears >= fc.peaJalonAns;
        irRate = isMature ? fc.irPeaMaturePct : fc.irPfuPct;
        psRate = fc.psMobPct;
        priority = isMature ? 3 : 6;
        fiscalTag = isMature
          ? `PEA > ${fc.peaJalonAns} ans · PS ${fmtPct(psRate)}`
          : `PEA < ${fc.peaJalonAns} ans · PFU ${fmtPct(irRate + psRate)}`;
        milestones.push({
          nom: poche.nom || 'PEA',
          kind: 'PEA',
          targetYears: fc.peaJalonAns,
          ageYears: cls.ageYears,
          hasValidDate: cls.hasValidDate,
          value: val,
          gain,
          benefit: `Exonération IR (${fmtPct(fc.irPfuPct)} économisés)`
        });
      } else if (cls.kind === 'av') {
        isMature = cls.ageYears !== null && cls.ageYears >= fc.avJalonAns;
        psRate = fc.psPatPct;
        if (isMature) {
          const baseIr = val > fc.avSeuil150k ? fc.irAvSupPct : fc.irAvReduitPct;
          irRate = computeEffectiveIrRate(baseIr, tmiPct, 0);
          priority = 2;
          fiscalTag = `AV > ${fc.avJalonAns} ans · Abat. ${fmtEur(isCouple ? fc.avAbatCouple : fc.avAbatSingle)} + PS ${fmtPct(psRate)}`;
        } else {
          irRate = computeEffectiveIrRate(fc.irPfuPct, tmiPct, fc.csgDedPct);
          priority = 5;
          fiscalTag = `AV < ${fc.avJalonAns} ans · ${fmtPct(irRate + psRate)}`;
        }
        milestones.push({
          nom: poche.nom || 'Assurance-Vie',
          kind: 'Assurance-Vie',
          targetYears: fc.avJalonAns,
          ageYears: cls.ageYears,
          hasValidDate: cls.hasValidDate,
          value: val,
          gain,
          benefit: `Abattement ${fmtEur(isCouple ? fc.avAbatCouple : fc.avAbatSingle)}/an + IR réduit ${fmtPct(fc.irAvReduitPct)}`
        });
      } else {
        // CTO, Crypto, Crowdlending, Obligations, Autres
        const optBareme = cls.kind !== 'crypto';
        irRate = optBareme ? computeEffectiveIrRate(fc.irPfuPct, tmiPct, fc.csgDedPct) : fc.irPfuPct;
        psRate = fc.psMobPct;
        priority = cls.kind === 'crypto' ? 7 : 4;
        const usedBareme = optBareme && irRate < fc.irPfuPct - 0.05;
        fiscalTag = usedBareme
          ? `Barème TMI ${tmiPct} % · ${fmtPct(irRate + psRate)}`
          : `PFU · ${fmtPct(irRate + psRate)}`;
      }

      // Calcul impôt latent si liquidation immédiate
      let taxableIrGain = gain;
      if (cls.kind === 'av' && isMature && gain > 0) {
        const abatUsed = Math.min(gain, avAbatRemaining);
        taxableIrGain = Math.max(0, gain - abatUsed);
        avAbatRemaining -= abatUsed;
      }
      const irEur = taxableIrGain * (irRate / 100);
      const psEur = gain * (psRate / 100);
      const taxEur = irEur + psEur;

      envelopes.push({
        key,
        nom: poche.nom || key,
        couleur: poche.couleur || '#3B82F6',
        kind: cls.kind,
        ageYears: cls.ageYears,
        isMature,
        value: val,
        invested: inv,
        gain,
        irRate,
        psRate,
        totalRate: irRate + psRate,
        irEur,
        psEur,
        taxEur,
        netValue: val - taxEur,
        priority,
        fiscalTag
      });
    });

    envelopes.sort((a, b) => a.priority - b.priority || b.value - a.value);

    const totalValue = envelopes.reduce((s, e) => s + e.value, 0);
    const totalInvested = envelopes.reduce((s, e) => s + e.invested, 0);
    const totalGain = envelopes.reduce((s, e) => s + e.gain, 0);
    const totalIr = envelopes.reduce((s, e) => s + e.irEur, 0);
    const totalPs = envelopes.reduce((s, e) => s + e.psEur, 0);
    const totalTax = totalIr + totalPs;

    return {
      envelopes,
      totalValue,
      totalInvested,
      totalGain,
      totalIr,
      totalPs,
      totalTax,
      netAfterTax: totalValue - totalTax,
      milestones
    };
  }

  // ==========================================================================
  // 2. MOTEUR DE DÉCAISSEMENT OPTIMAL ANNÉE PAR ANNÉE
  // ==========================================================================
  function runDecaissementSimulation(baseEnvelopes, params, fc, strategy) {
    // strategy: 'optimal' | 'naive'
    const buckets = baseEnvelopes.map(e => ({
      nom: e.nom,
      kind: e.kind,
      priority: e.priority,
      balance: e.value,
      costBasis: Math.min(e.value, e.invested),
      ageYears: e.ageYears,
      irRate: e.irRate,
      psRate: e.psRate,
      isMature: e.isMature
    }));

    const immoNetMonthly = params.includeImmoCashflow ? getImmoNetMonthlyCashflow() : 0;
    const annualGrowth = (Number(params.expectedRate) || 0) / 100;
    const annualInfl = (Number(params.inflationRate) || 0) / 100;
    const horizon = Math.max(1, Math.min(50, Math.round(Number(params.horizonYears) || 25)));
    const avAbatAnnual = params.isCouple ? fc.avAbatCouple : fc.avAbatSingle;

    const rows = [];
    let totalTaxPaid = 0;
    let totalNetDelivered = 0;
    let depletedYear = null;

    for (let yr = 1; yr <= horizon; yr++) {
      // 1. Croissance annuelle & vieillissement des enveloppes (ex. PEA atteint 5 ans pendant la rente !)
      buckets.forEach(b => {
        if (b.balance > 0) {
          const r = b.kind === 'livret_exo' ? Math.min(annualGrowth, getEnumNum('TauxReglementes', 'LivretA', 1.7) / 100) : annualGrowth;
          b.balance = b.balance * (1 + r);
        }
        if (b.ageYears !== null) {
          const newAge = b.ageYears + yr;
          if (b.kind === 'pea' && newAge >= fc.peaJalonAns) {
            b.isMature = true;
            b.irRate = fc.irPeaMaturePct;
            b.priority = 3;
          }
          if (b.kind === 'av' && newAge >= fc.avJalonAns) {
            b.isMature = true;
            b.irRate = computeEffectiveIrRate(b.balance > fc.avSeuil150k ? fc.irAvSupPct : fc.irAvReduitPct, params.tmi, 0);
            b.priority = 2;
          }
        }
      });

      // Besoin annuel net ajusté de l'inflation, déduction faite du cash-flow immo
      const inflFactor = Math.pow(1 + annualInfl, yr - 1);
      const targetAnnualNet = Math.max(0, (params.targetMonthlyNet - immoNetMonthly) * 12 * inflFactor);

      // Trier les poches selon la stratégie
      const ordered = buckets.slice().sort((a, b) => {
        if (strategy === 'naive') return b.priority - a.priority;
        return a.priority - b.priority;
      });

      let remainingNetNeeded = targetAnnualNet;
      let yearGross = 0;
      let yearTax = 0;
      let avAbatLeft = avAbatAnnual;
      const usedNames = [];

      for (const b of ordered) {
        if (remainingNetNeeded <= 0.5 || b.balance <= 0.5) continue;

        const gainRatio = b.balance > 0 ? Math.max(0, (b.balance - b.costBasis) / b.balance) : 0;
        let irR = strategy === 'naive' && b.kind !== 'livret_exo' ? fc.irPfuPct : b.irRate;
        let psR = b.psRate;

        // Taux effectif sur le retrait brut = gainRatio * (irR + psR)/100
        // Avec prise en compte de l'abattement AV annuel (en mode optimal)
        let effTaxOnGross = gainRatio * ((irR + psR) / 100);
        if (strategy === 'optimal' && b.kind === 'av' && b.isMature && avAbatLeft > 0 && gainRatio > 0) {
          // Part de retrait brut couverte par l'abattement IR annuel
          const maxGrossUnderAbat = avAbatLeft / gainRatio;
          const netPerGrossUnderAbat = 1 - gainRatio * (psR / 100);
          const neededGrossForAbat = remainingNetNeeded / Math.max(0.1, netPerGrossUnderAbat);
          const takeUnderAbat = Math.min(b.balance, maxGrossUnderAbat, neededGrossForAbat);

          if (takeUnderAbat > 0.5) {
            const gainPart = takeUnderAbat * gainRatio;
            const taxPart = gainPart * (psR / 100);
            const netPart = takeUnderAbat - taxPart;

            const basisRatio = b.balance > 0 ? b.costBasis / b.balance : 0;
            b.balance -= takeUnderAbat;
            b.costBasis = Math.max(0, b.costBasis - takeUnderAbat * basisRatio);

            avAbatLeft = Math.max(0, avAbatLeft - gainPart);
            yearGross += takeUnderAbat;
            yearTax += taxPart;
            remainingNetNeeded = Math.max(0, remainingNetNeeded - netPart);
            if (!usedNames.includes(b.nom)) usedNames.push(b.nom);
          }
        }

        if (remainingNetNeeded <= 0.5 || b.balance <= 0.5) continue;

        const netFactor = Math.max(0.15, 1 - effTaxOnGross);
        const grossNeeded = remainingNetNeeded / netFactor;
        const takeGross = Math.min(b.balance, grossNeeded);
        const taxPart = takeGross * effTaxOnGross;
        const netPart = takeGross - taxPart;

        const basisRatio = b.balance > 0 ? b.costBasis / b.balance : 0;
        b.balance -= takeGross;
        b.costBasis = Math.max(0, b.costBasis - takeGross * basisRatio);

        yearGross += takeGross;
        yearTax += taxPart;
        remainingNetNeeded = Math.max(0, remainingNetNeeded - netPart);
        if (!usedNames.includes(b.nom)) usedNames.push(b.nom);
      }

      const endLivrets = buckets.filter(b => b.kind === 'livret_exo').reduce((s, b) => s + b.balance, 0);
      const endPeaAv = buckets.filter(b => b.kind === 'pea' || b.kind === 'av').reduce((s, b) => s + b.balance, 0);
      const endAutres = buckets.filter(b => b.kind !== 'livret_exo' && b.kind !== 'pea' && b.kind !== 'av').reduce((s, b) => s + b.balance, 0);
      const endTotal = endLivrets + endPeaAv + endAutres;

      const netDelivered = (targetAnnualNet - remainingNetNeeded) + (immoNetMonthly * 12 * inflFactor);
      totalTaxPaid += yearTax;
      totalNetDelivered += netDelivered;

      if (depletedYear === null && remainingNetNeeded > 50) {
        depletedYear = yr;
      }

      rows.push({
        year: yr,
        calYear: new Date().getFullYear() + yr,
        gross: yearGross,
        tax: yearTax,
        netMonthly: netDelivered / 12,
        shortfall: remainingNetNeeded > 50,
        usedNames,
        endLivrets,
        endPeaAv,
        endAutres,
        endTotal
      });
    }

    return {
      rows,
      totalTaxPaid,
      totalNetDelivered,
      depletedYear,
      finalCapital: rows.length ? rows[rows.length - 1].endTotal : 0
    };
  }

  function computeSustainableMonthlyNet(baseEnvelopes, params, fc) {
    const immoNet = params.includeImmoCashflow ? getImmoNetMonthlyCashflow() : 0;
    const totalCap = baseEnvelopes.reduce((s, e) => s + e.value, 0);
    if (totalCap <= 0) return immoNet;

    let lo = immoNet;
    let hi = immoNet + Math.max(500, (totalCap / Math.max(1, params.horizonYears)) * 0.25);
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      const sim = runDecaissementSimulation(baseEnvelopes, { ...params, targetMonthlyNet: mid }, fc, 'optimal');
      if (sim.depletedYear === null) lo = mid;
      else hi = mid;
    }
    return Math.floor(lo / 10) * 10;
  }

  function getImmoNetMonthlyCashflow() {
    try {
      if (typeof getImmobilierStats === 'function') {
        const st = getImmobilierStats();
        return Math.max(0, Number(st && st.partCashFlowMensuel) || 0);
      }
    } catch (e) {}
    return 0;
  }

  // ==========================================================================
  // 3. RENDU DE L'INTERFACE #sim-panel-fiscal
  // ==========================================================================
  function renderFiscalChart(rows, chartId) {
    const el = document.getElementById(chartId || 'fiscal-decaissement-chart');
    if (!el || typeof echarts === 'undefined') return;

    if (fiscalChartInstance) {
      try { fiscalChartInstance.dispose(); } catch (e) {}
      fiscalChartInstance = null;
    }
    fiscalChartInstance = echarts.init(el);

    const isDark = document.documentElement.classList.contains('dark') || document.documentElement.classList.contains('fairground');
    const txtColor = isDark ? '#94A3B8' : '#475569';
    const gridColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';
    const isPriv = Boolean(typeof state !== 'undefined' && state && state.meta && state.meta.privacyMode);

    const years = rows.map(r => String(r.calYear));
    let cumTax = 0;
    const cumTaxArr = rows.map(r => { cumTax += r.tax; return Math.round(cumTax); });

    fiscalChartInstance.setOption({
      tooltip: {
        trigger: 'axis',
        backgroundColor: isDark ? 'rgba(15,23,42,0.94)' : 'rgba(255,255,255,0.96)',
        borderColor: isDark ? '#334155' : '#E2E8F0',
        textStyle: { color: isDark ? '#F8FAFC' : '#0F172A', fontSize: 12 },
        valueFormatter: (v) => isPriv ? '••• €' : Math.round(v).toLocaleString('fr-FR') + ' €'
      },
      legend: {
        type: 'plain',
        bottom: 2,
        left: 'center',
        itemWidth: 12,
        itemHeight: 8,
        itemGap: 10,
        textStyle: { color: txtColor, fontSize: 11, fontWeight: 600 }
      },
      grid: { top: 16, left: 8, right: 14, bottom: 72, containLabel: true },
      xAxis: {
        type: 'category',
        data: years,
        axisLabel: { color: txtColor, fontSize: 11, fontWeight: 600, margin: 10, hideOverlap: true },
        axisLine: { lineStyle: { color: gridColor } },
        axisTick: { show: false }
      },
      yAxis: {
        type: 'value',
        axisLabel: {
          color: txtColor,
          fontSize: 11,
          fontWeight: 600,
          formatter: (v) => isPriv ? '•••' : (v >= 1000 ? Math.round(v / 1000) + 'k€' : v + '€')
        },
        splitLine: { lineStyle: { color: gridColor } }
      },
      series: [
        {
          name: 'Livrets (0 %)',
          type: 'bar',
          stack: 'cap',
          itemStyle: { color: '#10B981', borderRadius: [0, 0, 0, 0] },
          data: rows.map(r => Math.round(r.endLivrets))
        },
        {
          name: 'PEA & Assurance-Vie',
          type: 'bar',
          stack: 'cap',
          itemStyle: { color: '#3B82F6' },
          data: rows.map(r => Math.round(r.endPeaAv))
        },
        {
          name: 'CTO / Crypto / Autres',
          type: 'bar',
          stack: 'cap',
          itemStyle: { color: '#8B5CF6', borderRadius: [4, 4, 0, 0] },
          data: rows.map(r => Math.round(r.endAutres))
        },
        {
          name: 'Impôts cumulés',
          type: 'line',
          smooth: true,
          symbol: 'none',
          lineStyle: { color: '#F43F5E', width: 2.5, type: 'dashed' },
          itemStyle: { color: '#F43F5E' },
          data: cumTaxArr
        }
      ]
    });

    if (typeof echartsInstances !== 'undefined') {
      echartsInstances.fiscalDecaissement = fiscalChartInstance;
    }
  }

  window.pfFiscalUpdateParam = function (key, val) {
    if (key === 'isCouple') {
      fiscalParams.isCouple = Boolean(val);
      fiscalParams.userTouchedCouple = true;
    } else if (key === 'includeImmoCashflow') {
      fiscalParams.includeImmoCashflow = Boolean(val);
    } else if (key === 'expectedRate') {
      fiscalParams.expectedRate = Number(val) || 0;
      fiscalParams.userTouchedRate = true;
    } else {
      fiscalParams[key] = Number(val) || 0;
    }
    window.renderFiscalSimulator();
  };

  window.pfFiscalApplyPortfolioRate = function () {
    try {
      const pStats = typeof getPatrimoineStats === 'function' ? getPatrimoineStats() : null;
      if (pStats && pStats.globalExpectedRate > 0) {
        fiscalParams.expectedRate = Math.min(12, Math.max(0, Number(pStats.globalExpectedRate.toFixed(1))));
        fiscalParams.userTouchedRate = true;
        window.renderFiscalSimulator();
      }
    } catch (e) {}
  };

  window.renderFiscalSimulator = function (targetId) {
    if (typeof targetId === 'string' && targetId) activeFiscalContainerId = targetId;
    const container = document.getElementById(activeFiscalContainerId) || document.getElementById('sim-panel-fiscal');
    if (!container) return;
    const chartDomId = 'fiscal-decaissement-chart-' + container.id;

    const fc = getFiscalConstants();
    const isFoyer = typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive();
    if (!fiscalParams.userTouchedCouple) {
      fiscalParams.isCouple = isFoyer;
    }
    if (!fiscalParams.userTouchedRate && typeof getPatrimoineStats === 'function') {
      const ps = getPatrimoineStats();
      if (ps && ps.globalExpectedRate > 0) {
        fiscalParams.expectedRate = Math.min(10, Math.max(2, Number(ps.globalExpectedRate.toFixed(1))));
      }
    }

    const analysis = analyzeCurrentPortfolioFiscal(fc, fiscalParams.isCouple, fiscalParams.tmi);
    const simOpt = runDecaissementSimulation(analysis.envelopes, fiscalParams, fc, 'optimal');
    const simNaive = runDecaissementSimulation(analysis.envelopes, fiscalParams, fc, 'naive');
    const taxSaved = Math.max(0, simNaive.totalTaxPaid - simOpt.totalTaxPaid);
    const sustainableNet = computeSustainableMonthlyNet(analysis.envelopes, fiscalParams, fc);
    const immoNet = getImmoNetMonthlyCashflow();

    const effTaxRate = analysis.totalGain > 0 ? (analysis.totalTax / analysis.totalGain) * 100 : 0;
    const baremeIrNet = Math.max(0, fiscalParams.tmi * (1 - fc.csgDedPct / 100));
    const pfuWins = fc.irPfuPct <= baremeIrNet;

    // 1. Cartes Jalons Fiscaux
    const milestonesHtml = analysis.milestones.length > 0
      ? analysis.milestones.map(m => {
          const pct = m.hasValidDate ? Math.min(100, Math.round((m.ageYears / m.targetYears) * 100)) : 0;
          const mature = m.hasValidDate && m.ageYears >= m.targetYears;
          const remMonths = m.hasValidDate ? Math.max(0, Math.ceil((m.targetYears - m.ageYears) * 12)) : null;
          const remTxt = !m.hasValidDate
            ? 'Date d’ouverture non renseignée'
            : (mature ? `Maturité atteinte (${m.ageYears.toFixed(1).replace('.', ',')} ans) ✓` : `Encore ${Math.floor(remMonths / 12)} an${Math.floor(remMonths / 12) > 1 ? 's' : ''} ${remMonths % 12} mois`);
          return `
            <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-extrabold truncate">${escFisc(m.nom)} <span class="text-[10px] font-semibold opacity-65">(${m.kind} · ${m.targetYears} ans)</span></span>
                <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${mature ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'}">${mature ? 'Mature ✓' : (m.hasValidDate ? pct + ' %' : 'À dater')}</span>
              </div>
              <div class="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div class="h-full rounded-full ${mature ? 'bg-emerald-500' : 'bg-gradient-to-r from-blue-500 to-indigo-500'}" style="width:${pct}%"></div>
              </div>
              <div class="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-slate-400">
                <span>${remTxt}</span>
                <span class="font-semibold text-right">${escFisc(m.benefit)}</span>
              </div>
            </div>
          `;
        }).join('')
      : `<div class="text-xs text-slate-500 dark:text-slate-400 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">Aucun PEA ou Assurance-Vie détecté dans votre patrimoine actuel.</div>`;

    // 2. Ordre de décaissement optimal
    const orderHtml = analysis.envelopes.length > 0
      ? analysis.envelopes.map((e, idx) => `
          <div class="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/65 border border-slate-200/60 dark:border-slate-700/60">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-6 h-6 rounded-full text-[11px] font-extrabold text-white flex items-center justify-center shrink-0" style="background:${escFisc(e.couleur)}">${idx + 1}</span>
              <div class="min-w-0">
                <div class="text-xs font-extrabold truncate">${escFisc(e.nom)}</div>
                <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate">${escFisc(e.fiscalTag)}</div>
              </div>
            </div>
            <div class="text-right shrink-0">
              <div class="text-xs font-extrabold pf-secret">${fmtEur(e.value)}</div>
              <div class="text-[10px] ${e.taxEur > 0 ? 'text-rose-500' : 'text-emerald-500'} font-bold pf-secret">${e.taxEur > 0 ? '-' + fmtEur(e.taxEur) + ' impôt' : '0 € impôt'}</div>
            </div>
          </div>
        `).join('')
      : `<div class="text-xs text-slate-500 dark:text-slate-400">Ajoutez des enveloppes dans Patrimoine pour calculer l'ordre optimal.</div>`;

    // 3. Tableau annuel dépliable
    const tableRowsHtml = simOpt.rows.map(r => `
      <tr class="text-xs ${r.shortfall ? 'bg-rose-500/10' : ''}">
        <td class="py-2 px-3 font-bold">${r.calYear} <span class="text-[10px] opacity-60">(A+${r.year})</span></td>
        <td class="py-2 px-3 text-right font-semibold pf-secret">${fmtEur(r.gross)}</td>
        <td class="py-2 px-3 text-right font-semibold text-rose-500 pf-secret">${r.tax > 0 ? '-' + fmtEur(r.tax) : '0 €'}</td>
        <td class="py-2 px-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400 pf-secret">${fmtEur(r.netMonthly)}/m</td>
        <td class="py-2 px-3 text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[140px]">${escFisc(r.usedNames.join(', ') || 'Cash-flow immo')}</td>
        <td class="py-2 px-3 text-right font-bold pf-secret">${fmtEur(r.endTotal)}</td>
      </tr>
    `).join('');

    container.innerHTML = `
      <!-- A. BILAN FISCAL LATENT (4 KPIs) -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div class="pf-card p-4">
          <div class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Placements évalués</div>
          <div class="mt-1 text-lg sm:text-xl font-display font-extrabold pf-secret">${fmtEur(analysis.totalValue)}</div>
          <div class="text-[10.5px] text-slate-400 mt-0.5 pf-secret">Dont +${fmtEur(analysis.totalGain)} de PV</div>
        </div>
        <div class="pf-card p-4">
          <div class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Impôt latent (IR + PS)</div>
          <div class="mt-1 text-lg sm:text-xl font-display font-extrabold text-rose-500 pf-secret">${fmtEur(analysis.totalTax)}</div>
          <div class="text-[10.5px] text-slate-400 mt-0.5 pf-secret">IR ${fmtEur(analysis.totalIr)} · PS ${fmtEur(analysis.totalPs)}</div>
        </div>
        <div class="pf-card p-4">
          <div class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Net après impôt</div>
          <div class="mt-1 text-lg sm:text-xl font-display font-extrabold text-emerald-600 dark:text-emerald-400 pf-secret">${fmtEur(analysis.netAfterTax)}</div>
          <div class="text-[10.5px] text-slate-400 mt-0.5">Taux effectif sur PV : ${fmtPct(effTaxRate)}</div>
        </div>
        <div class="pf-card p-4 border border-sky-500/30">
          <div class="text-[11px] font-bold text-sky-600 dark:text-sky-400">Rente nette tenable (${fiscalParams.horizonYears} ans)</div>
          <div class="mt-1 text-lg sm:text-xl font-display font-extrabold text-sky-600 dark:text-sky-400 pf-secret">${fmtEur(sustainableNet)}/mois</div>
          <div class="text-[10.5px] text-slate-400 mt-0.5 pf-secret">${taxSaved > 50 ? 'Économie fiscale : +' + fmtEur(taxSaved) : 'Ordre fiscal optimisé ✓'}</div>
        </div>
      </div>

      <!-- B. SIMULATEUR DE DÉCAISSEMENT OPTIMAL (PHASE RENTE / FIRE) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <!-- Paramètres (5 cols) -->
        <div class="pf-card p-5 lg:col-span-5 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-display font-bold">Simulateur de décaissement</h2>
              <p class="text-xs text-slate-500 dark:text-slate-400">Ordre de retrait optimal pour maximiser votre rente nette</p>
            </div>
            <span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">FIRE / Rente</span>
          </div>

          <!-- Objectif rente mensuelle nette -->
          <div class="space-y-1">
            <div class="flex items-center justify-between text-xs">
              <label class="font-semibold text-slate-600 dark:text-slate-300">Rente mensuelle nette visée</label>
              <span class="font-extrabold text-blue-600 dark:text-blue-400 pf-secret">${fmtEur(fiscalParams.targetMonthlyNet)} / mois</span>
            </div>
            <input type="range" min="200" max="8000" step="50" value="${fiscalParams.targetMonthlyNet}"
              oninput="window.pfFiscalUpdateParam('targetMonthlyNet', this.value)" class="w-full accent-blue-600" />
          </div>

          <!-- Horizon -->
          <div class="space-y-1">
            <div class="flex items-center justify-between text-xs">
              <label class="font-semibold text-slate-600 dark:text-slate-300">Horizon de décaissement</label>
              <span class="font-extrabold text-indigo-600 dark:text-indigo-400">${fiscalParams.horizonYears} ans</span>
            </div>
            <input type="range" min="5" max="45" step="1" value="${fiscalParams.horizonYears}"
              oninput="window.pfFiscalUpdateParam('horizonYears', this.value)" class="w-full accent-indigo-600" />
          </div>

          <!-- Rendement & Inflation -->
          <div class="grid grid-cols-2 gap-3">
            <div class="space-y-1">
              <div class="flex items-center justify-between text-[11px]">
                <span class="font-semibold text-slate-500 dark:text-slate-400">Rendement / an</span>
                <span class="font-extrabold text-emerald-500">${fmtPct(fiscalParams.expectedRate)}</span>
              </div>
              <input type="range" min="0" max="12" step="0.5" value="${fiscalParams.expectedRate}"
                oninput="window.pfFiscalUpdateParam('expectedRate', this.value)" class="w-full accent-emerald-500" />
              <button type="button" onclick="window.pfFiscalApplyPortfolioRate()" class="text-[10px] font-bold text-blue-500 hover:underline">↻ Taux de mon patrimoine</button>
            </div>
            <div class="space-y-1">
              <div class="flex items-center justify-between text-[11px]">
                <span class="font-semibold text-slate-500 dark:text-slate-400">Inflation / an</span>
                <span class="font-extrabold text-amber-500">${fmtPct(fiscalParams.inflationRate)}</span>
              </div>
              <input type="range" min="0" max="5" step="0.2" value="${fiscalParams.inflationRate}"
                oninput="window.pfFiscalUpdateParam('inflationRate', this.value)" class="w-full accent-amber-500" />
            </div>
          </div>

          <!-- Situation familiale & TMI -->
          <div class="grid grid-cols-2 gap-2.5 pt-1">
            <div>
              <label class="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1">Foyer fiscal (Abat. AV)</label>
              <div class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button type="button" onclick="window.pfFiscalUpdateParam('isCouple', false)" class="py-1.5 rounded-lg text-[11px] font-bold transition ${!fiscalParams.isCouple ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-xs' : 'text-slate-500'}">Seul</button>
                <button type="button" onclick="window.pfFiscalUpdateParam('isCouple', true)" class="py-1.5 rounded-lg text-[11px] font-bold transition ${fiscalParams.isCouple ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-xs' : 'text-slate-500'}">Couple</button>
              </div>
            </div>
            <div>
              <label class="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1">TMI estimée</label>
              <select onchange="window.pfFiscalUpdateParam('tmi', this.value)" class="pf-input w-full px-2.5 py-1.5 text-xs font-bold rounded-xl">
                ${[0, 11, 30, 41, 45].map(t => `<option value="${t}" ${fiscalParams.tmi === t ? 'selected' : ''}>TMI ${t} %</option>`).join('')}
              </select>
            </div>
          </div>

          ${immoNet > 0 ? `
            <label class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 cursor-pointer">
              <span class="text-xs font-bold">Inclure cash-flow immo net <span class="text-emerald-500 pf-secret">(+${fmtEur(immoNet)}/m)</span></span>
              <input type="checkbox" ${fiscalParams.includeImmoCashflow ? 'checked' : ''} onchange="window.pfFiscalUpdateParam('includeImmoCashflow', this.checked)" class="accent-emerald-500 w-4 h-4 rounded cursor-pointer" />
            </label>
          ` : ''}

          <!-- Comparateur PFU vs Barème -->
          <div class="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/60 dark:border-indigo-500/25 text-xs space-y-1">
            <div class="font-extrabold text-indigo-700 dark:text-indigo-300">
              ⚖️ Arbitrage PFU vs Barème (TMI ${fiscalParams.tmi} %) : ${pfuWins ? 'PFU plus avantageux' : 'Barème plus avantageux'}
            </div>
            <div class="text-[11px] text-slate-600 dark:text-slate-300">
              PFU mobilier : <strong>${fmtPct(fc.irPfuPct + fc.psMobPct)}</strong> (IR ${fmtPct(fc.irPfuPct)} + PS ${fmtPct(fc.psMobPct)}) ·
              Barème net (après CSG déd. ${fmtPct(fc.csgDedPct)}) : <strong>${fmtPct(baremeIrNet + fc.psMobPct)}</strong>.
            </div>
          </div>
        </div>

        <!-- Résultat & Graphique (7 cols) -->
        <div class="pf-card p-5 lg:col-span-7 flex flex-col gap-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-base font-display font-bold">Trajectoire du capital &amp; impôts payés</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                ${simOpt.depletedYear === null
                  ? `✅ Objectif de ${fmtEur(fiscalParams.targetMonthlyNet)}/m couvert sur ${fiscalParams.horizonYears} ans (reste ${fmtEur(simOpt.finalCapital)})`
                  : `⚠️ Capital épuisé à l'année ${simOpt.depletedYear} (${new Date().getFullYear() + simOpt.depletedYear}) — rente tenable : ${fmtEur(sustainableNet)}/m`
                }
              </p>
            </div>
            <span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold ${simOpt.depletedYear === null ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/15 text-rose-500'}">
              ${simOpt.depletedYear === null ? 'Plan viable ✓' : `Épuisé en A+${simOpt.depletedYear}`}
            </span>
          </div>

          <div id="${chartDomId}" class="w-full h-72 sm:h-80"></div>

          <div class="grid grid-cols-3 gap-2.5 text-center">
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div class="text-[10px] font-bold text-slate-500">Impôts cumulés</div>
              <div class="text-sm font-extrabold text-rose-500 pf-secret">${fmtEur(simOpt.totalTaxPaid)}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10">
              <div class="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">Économie ordre optimal</div>
              <div class="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 pf-secret">+${fmtEur(taxSaved)}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div class="text-[10px] font-bold text-slate-500">Capital final (A+${fiscalParams.horizonYears})</div>
              <div class="text-sm font-extrabold text-blue-600 dark:text-blue-400 pf-secret">${fmtEur(simOpt.finalCapital)}</div>
            </div>
          </div>
        </div>
      </div>

      <!-- C. ORDRE DE RETRAIT CONSEILLÉ & JALONS FISCAUX -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="pf-card p-5 space-y-3">
          <div>
            <h3 class="text-sm font-display font-extrabold">Ordre de décaissement recommandé</h3>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">De l'enveloppe la moins fiscalisée à la plus imposée</p>
          </div>
          <div class="space-y-2">${orderHtml}</div>
        </div>

        <div class="pf-card p-5 space-y-3">
          <div>
            <h3 class="text-sm font-display font-extrabold">Calendrier des jalons fiscaux</h3>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">Basé sur vos dates d'ouverture et data/enums.txt</p>
          </div>
          <div class="space-y-2.5">${milestonesHtml}</div>
        </div>
      </div>

      <!-- D. TABLEAU ANNUEL DÉPLIABLE -->
      <details class="pf-card overflow-hidden">
        <summary class="p-4 text-xs font-display font-extrabold cursor-pointer flex items-center justify-between select-none">
          <span>📋 Échéancier annuel détaillé (${fiscalParams.horizonYears} ans)</span>
          <span class="text-[11px] text-blue-500 font-bold">Afficher / Masquer ▾</span>
        </summary>
        <div class="overflow-x-auto border-t border-slate-200/70 dark:border-slate-800">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="text-[10.5px] uppercase tracking-wider text-slate-400 border-b border-slate-200/70 dark:border-slate-800">
                <th class="py-2.5 px-3">Année</th>
                <th class="py-2.5 px-3 text-right">Retrait brut</th>
                <th class="py-2.5 px-3 text-right">Impôt</th>
                <th class="py-2.5 px-3 text-right">Rente nette</th>
                <th class="py-2.5 px-3">Enveloppes</th>
                <th class="py-2.5 px-3 text-right">Capital restant</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">${tableRowsHtml}</tbody>
          </table>
        </div>
      </details>
    `;

    if (typeof lucide !== 'undefined') lucide.createIcons();
    requestAnimationFrame(() => renderFiscalChart(simOpt.rows, chartDomId));
  };
})();
