/* ============================================================================
 * PatriFlow v16.3.0 — Analyses Avancées :
 *   1. Audit « Frais Cachés & Érosion » (basé sur TER % + équivalent Quartier 3D)
 *   2. Capsules Temporelles épinglées sur la courbe de patrimoine + anniversaires
 * ============================================================================ */

(function () {
  'use strict';

  // --- État Audit Frais ---
  let feeHorizonYears = 20;      // 10 | 15 | 20 | 25
  let feeMonthlyDca = 250;       // 0 | 250 | 500 | 1000
  let feeChartInstance = null;
  const BENCHMARK_LOW_TER = 0.15; // Scénario ETF optimisé (0,15 %/an)
  const PE_PER_EURO = 500;        // 1 € = 500 P€ dans Mon Quartier 3D

  // Catalogue calibré sur quartier3d.js (prix en P€)
  const QUARTIER_BENCHMARKS = [
    { name: 'Scooter rétro', icon: '🛵', pricePe: 5500 },
    { name: 'Kart de compétition', icon: '🏁', pricePe: 12000 },
    { name: 'Moto Roadster', icon: '🏍️', pricePe: 16000 },
    { name: 'Citadine sobre', icon: '🚗', pricePe: 22000 },
    { name: 'Terrain de pétanque', icon: '⚪', pricePe: 28000 },
    { name: 'Parc arboré & fontaine', icon: '🌳', pricePe: 35000 },
    { name: 'Bateau à moteur', icon: '🚤', pricePe: 45000 },
    { name: 'SUV électrique', icon: '🚙', pricePe: 55000 },
    { name: 'Café de plage', icon: '☕', pricePe: 65000 },
    { name: 'Van aménagé Road-trip', icon: '🚐', pricePe: 68000 },
    { name: 'Yourte bohème + terrasse', icon: '⛺', pricePe: 75000 },
    { name: 'Terrain de tennis', icon: '🎾', pricePe: 90000 },
    { name: 'Cabanon côtier / Studio', icon: '🏠', pricePe: 120000 },
    { name: 'Sportive allemande (911)', icon: '🏎️', pricePe: 160000 },
    { name: 'Studio design + roof-top', icon: '🪟', pricePe: 185000 },
    { name: 'Voilier de croisière', icon: '⛵', pricePe: 250000 },
    { name: 'Supercar italienne', icon: '🔥', pricePe: 280000 },
    { name: 'Maison familiale + jardin', icon: '🏡', pricePe: 320000 },
    { name: 'Grande piscine olympique', icon: '🏊', pricePe: 480000 },
    { name: 'Villa Flottante / Catamaran', icon: '⛵', pricePe: 520000 },
    { name: 'Petit immeuble (4 lots)', icon: '🏢', pricePe: 650000 },
    { name: 'Villa d’Architecte & Patio', icon: '🏡', pricePe: 890000 },
    { name: 'Hypercar Grand Prix', icon: '⚡', pricePe: 950000 },
    { name: 'Villa contemporaine + piscine', icon: '🏖️', pricePe: 1250000 },
    { name: 'Grande roue panoramique', icon: '🎡', pricePe: 1800000 },
    { name: 'Yacht de luxe', icon: '🛳️', pricePe: 3000000 },
    { name: 'Hélicoptère + Hélipad', icon: '🚁', pricePe: 3500000 },
    { name: 'Manoir patrimonial', icon: '🏰', pricePe: 4500000 },
    { name: 'Méga-Yacht Impérial', icon: '🚢', pricePe: 8500000 },
    { name: 'Jet Privé + Piste', icon: '✈️', pricePe: 12000000 }
  ];

  // --- État Capsules Temporelles ---
  const CAPSULE_EMOJIS = ['🎯', '🏡', '🚀', '💍', '👶', '💼', '🎓', '📈', '✈️', '🏆', '🌟', '💡'];
  const ANNIVERSARY_YEARS = [1, 2, 3, 5, 10];
  let editingCapsuleId = null;
  let selectedCapsuleEmoji = '🎯';

  function escA(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtEurA(v) {
    const n = Number(v) || 0;
    return n.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' €';
  }

  function fmtEurExactA(v) {
    const n = Number(v) || 0;
    return n.toLocaleString('fr-FR', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 }) + ' €';
  }

  function fmtPeA(v) {
    const n = Math.round(Number(v) || 0);
    if (n >= 1000000) return (n / 1000000).toFixed(2).replace('.', ',') + ' M P€';
    if (n >= 10000) return Math.round(n / 1000).toLocaleString('fr-FR') + ' k P€';
    return n.toLocaleString('fr-FR') + ' P€';
  }

  function isReadOnlyEnv() {
    if (typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive()) return true;
    if (typeof state !== 'undefined' && state && state.meta && state.meta.isFoyerView) return true;
    if (typeof isMinimalMode === 'function' && isMinimalMode()) return true;
    return false;
  }

  // ==========================================================================
  // PARTIE 1 : AUDIT « FRAIS CACHÉS & ÉROSION » (TER %)
  // ==========================================================================
  function compoundMonthly(principal, monthlyAdd, annualRatePct, years) {
    const rMonthly = Math.max(-0.5, (Number(annualRatePct) || 0) / 100) / 12;
    const months = Math.max(1, Math.round(years * 12));
    let cap = Number(principal) || 0;
    const yearly = [Number(cap.toFixed(2))];
    for (let m = 1; m <= months; m++) {
      cap = cap * (1 + rMonthly) + (Number(monthlyAdd) || 0);
      if (m % 12 === 0) yearly.push(Number(cap.toFixed(2)));
    }
    return { finalValue: Number(cap.toFixed(2)), yearly };
  }

  function pickQuartierEquivalents(erosionEur) {
    const pe = Math.round(Math.max(0, Number(erosionEur) || 0) * PE_PER_EURO);
    if (pe < 5500) return { pe, items: [] };

    const sortedDesc = [...QUARTIER_BENCHMARKS].sort((a, b) => b.pricePe - a.pricePe);
    const affordable = sortedDesc.filter(it => it.pricePe <= pe);
    if (!affordable.length) return { pe, items: [] };

    const primary = affordable[0];
    const items = [];
    const qtyPrimary = Math.floor(pe / primary.pricePe);
    items.push({ ...primary, qty: Math.min(99, Math.max(1, qtyPrimary)) });

    // Chercher une 2e équivalence parlante d'une autre échelle (ex. 2x ou 3x un bien plus accessible)
    const remainder = pe - primary.pricePe * items[0].qty;
    const secondary = affordable.find(it => it.name !== primary.name && it.pricePe <= Math.max(remainder, pe * 0.45) && it.pricePe >= pe * 0.08);
    if (secondary) {
      items.push({ ...secondary, qty: Math.max(1, Math.floor(pe / secondary.pricePe)), isAlt: true });
    }
    return { pe, items };
  }

  window.pfComputeFeeErosionAudit = function (includeLiquidity = true) {
    const isFoyer = typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive();
    const rows = [];
    let totalPortValue = 0;
    let totalFeeBearingValue = 0;
    let totalAnnualFees = 0;
    let weightedGrossReturnSum = 0;

    if (typeof state !== 'undefined' && state && state.patrimoine) {
      Object.entries(state.patrimoine).forEach(([pKey, poche]) => {
        if (!poche || !Array.isArray(poche.actifs)) return;
        const isLiq = pKey === 'compte_courant' || pKey === 'livrets' || /livret|courant/i.test(String(poche.nom || ''));
        if (!includeLiquidity && isLiq) return;

        const pocheRate = Number(poche.tauxAttendu);
        poche.actifs.forEach(a => {
          if (!a || a.excludeFromPatrimoine || a._foyerPrivateChecking) return;
          const factor = typeof getAssetPatrimoineFactor === 'function'
            ? getAssetPatrimoineFactor(pKey, a, poche)
            : (a.coOwned && !isFoyer ? 0.5 : 1);
          const val = (Number(a.actuel) || 0) * factor;
          if (val <= 0.01) return;

          const terNum = (a.terPct !== undefined && a.terPct !== null && a.terPct !== '' && !isNaN(Number(a.terPct)))
            ? Math.max(0, Number(a.terPct))
            : 0;
          const assetRate = Number(a.tauxAttendu);
          let grossRate = 0;
          if (!isNaN(assetRate) && assetRate > 0) grossRate = assetRate;
          else if (!isNaN(pocheRate) && pocheRate > 0) grossRate = pocheRate;
          else grossRate = isLiq ? 2.0 : 7.0;

          const annualFee = val * (terNum / 100);
          totalPortValue += val;
          weightedGrossReturnSum += val * grossRate;
          if (terNum > 0) {
            totalFeeBearingValue += val;
            totalAnnualFees += annualFee;
          }

          rows.push({
            pocheKey: pKey,
            pocheNom: poche.nom || pKey,
            assetId: String(a.id),
            nom: a.nom || 'Actif',
            val,
            terPct: terNum,
            grossRate,
            annualFee,
            isLiq
          });
        });
      });
    }

    const years = feeHorizonYears;
    const dcaBase = totalFeeBearingValue > 0 ? totalFeeBearingValue : totalPortValue;

    const grossSeries = new Array(years + 1).fill(0);
    const netSeries = new Array(years + 1).fill(0);
    const optSeries = new Array(years + 1).fill(0);

    rows.forEach(r => {
      const weight = dcaBase > 0
        ? (totalFeeBearingValue > 0 ? (r.terPct > 0 ? r.val / totalFeeBearingValue : 0) : r.val / totalPortValue)
        : 0;
      const monthlyAlloc = feeMonthlyDca * weight;

      const simGross = compoundMonthly(r.val, monthlyAlloc, r.grossRate, years);
      const simNet = compoundMonthly(r.val, monthlyAlloc, r.grossRate - r.terPct, years);
      const optTer = Math.min(r.terPct, BENCHMARK_LOW_TER);
      const simOpt = compoundMonthly(r.val, monthlyAlloc, r.grossRate - optTer, years);

      r.finalGross = simGross.finalValue;
      r.finalNet = simNet.finalValue;
      r.erosionEur = Math.max(0, Number((simGross.finalValue - simNet.finalValue).toFixed(2)));
      r.optGainEur = Math.max(0, Number((simOpt.finalValue - simNet.finalValue).toFixed(2)));

      for (let y = 0; y <= years; y++) {
        grossSeries[y] += simGross.yearly[y] || 0;
        netSeries[y] += simNet.yearly[y] || 0;
        optSeries[y] += simOpt.yearly[y] || 0;
      }
    });

    const finalGross = Number((grossSeries[years] || 0).toFixed(2));
    const finalNet = Number((netSeries[years] || 0).toFixed(2));
    const finalOpt = Number((optSeries[years] || 0).toFixed(2));
    const totalErosion = Math.max(0, Number((finalGross - finalNet).toFixed(2)));
    const totalOptSavings = Math.max(0, Number((finalOpt - finalNet).toFixed(2)));
    const erosionPctOfFinal = finalGross > 0 ? (totalErosion / finalGross) * 100 : 0;
    const weightedTerOnFeeAssets = totalFeeBearingValue > 0 ? (totalAnnualFees / totalFeeBearingValue) * 100 : 0;
    const weightedTerGlobal = totalPortValue > 0 ? (totalAnnualFees / totalPortValue) * 100 : 0;
    const avgGrossReturn = totalPortValue > 0 ? (weightedGrossReturnSum / totalPortValue) : 0;

    const topCostly = rows
      .filter(r => r.terPct > 0)
      .sort((a, b) => b.erosionEur - a.erosionEur)
      .slice(0, 8);

    const quartierEq = pickQuartierEquivalents(totalErosion);

    return {
      years,
      monthlyDca: feeMonthlyDca,
      totalPortValue,
      totalFeeBearingValue,
      totalAnnualFees,
      weightedTerOnFeeAssets,
      weightedTerGlobal,
      avgGrossReturn,
      finalGross,
      finalNet,
      finalOpt,
      totalErosion,
      totalOptSavings,
      erosionPctOfFinal,
      grossSeries: grossSeries.map(v => Number(v.toFixed(0))),
      netSeries: netSeries.map(v => Number(v.toFixed(0))),
      optSeries: optSeries.map(v => Number(v.toFixed(0))),
      topCostly,
      quartierEq,
      hasTerData: topCostly.length > 0
    };
  };

  window.pfSetFeeAuditHorizon = function (years) {
    feeHorizonYears = [10, 15, 20, 25].includes(Number(years)) ? Number(years) : 20;
    if (typeof playFX === 'function') playFX('tab');
    if (typeof window.renderRadarExposureView === 'function') window.renderRadarExposureView();
  };

  window.pfSetFeeAuditDca = function (dca) {
    feeMonthlyDca = [0, 250, 500, 1000].includes(Number(dca)) ? Number(dca) : 250;
    if (typeof playFX === 'function') playFX('tab');
    if (typeof window.renderRadarExposureView === 'function') window.renderRadarExposureView();
  };

  window.pfBuildFeeErosionHtml = function (includeLiquidity = true) {
    const audit = window.pfComputeFeeErosionAudit(includeLiquidity);
    const horizons = [10, 15, 20, 25];
    const dcaChoices = [0, 250, 500, 1000];

    const controlsHtml = `
      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div class="flex items-center gap-1 flex-wrap">
          <span class="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mr-1">Horizon :</span>
          ${horizons.map(h => `
            <button type="button" onclick="window.pfSetFeeAuditHorizon(${h})"
              class="px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition ${feeHorizonYears === h ? 'bg-amber-500 text-white shadow-xs' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">${h} ans</button>
          `).join('')}
        </div>
        <div class="flex items-center gap-1 flex-wrap">
          <span class="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mr-1">DCA :</span>
          ${dcaChoices.map(d => `
            <button type="button" onclick="window.pfSetFeeAuditDca(${d})"
              class="px-2 py-1 rounded-lg text-[11px] font-extrabold transition ${feeMonthlyDca === d ? 'bg-indigo-600 text-white shadow-xs' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">${d === 0 ? '0 €' : `+${d} €/m`}</button>
          `).join('')}
        </div>
      </div>
    `;

    if (!audit.hasTerData) {
      return `
        <div class="space-y-3 pt-1">
          ${controlsHtml}
          <div class="p-5 rounded-2xl bg-amber-500/10 border border-amber-400/35 text-center space-y-2.5">
            <div class="text-2xl">💸</div>
            <div class="text-sm font-display font-extrabold">Aucun frais annuel (TER %) renseigné pour l'instant</div>
            <p class="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
              Renseignez le <strong>TER %</strong> de vos ETF, fonds ou contrats (via <strong>Swipe ← Expo &amp; TER</strong> dans Actifs ou via le bouton <strong>✨ Affiner via IA</strong> ci-dessous) pour calculer l'érosion composée sur ${audit.years} ans.
            </p>
            <button type="button" onclick="window.pfRadarEnrichWithAI && window.pfRadarEnrichWithAI()"
              class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-extrabold shadow-sm active:scale-95 transition">
              ✨ Estimer automatiquement mes TER via IA
            </button>
          </div>
        </div>
      `;
    }

    const qEqHtml = audit.quartierEq.items.length > 0
      ? `
        <div class="p-3.5 rounded-2xl bg-gradient-to-r from-rose-500/10 via-amber-500/10 to-indigo-500/10 border border-amber-400/35 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="text-xs font-display font-extrabold">🏝️ Coût invisible dans Mon Quartier 3D</div>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/20 text-amber-700 dark:text-amber-300 pf-secret">−${fmtPeA(audit.quartierEq.pe)} manqués</span>
          </div>
          <p class="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
            En ${audit.years} ans, l'érosion composée de vos frais (<strong class="text-rose-500 pf-secret">−${fmtEurA(audit.totalErosion)}</strong>) vous prive dans votre Quartier 3D de :
          </p>
          <div class="flex flex-wrap gap-2">
            ${audit.quartierEq.items.map(it => `
              <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-700/70 shadow-2xs">
                <span class="text-lg leading-none">${it.icon}</span>
                <div class="text-[11px] leading-tight">
                  <div class="font-extrabold">${it.qty > 1 ? `${it.qty}× ` : ''}${escA(it.name)}</div>
                  <div class="text-[10px] opacity-70">${fmtPeA(it.pricePe)} l'unité</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `
      : '';

    const topRowsHtml = audit.topCostly.map((r, i) => `
      <button type="button" onclick="window.pfOpenDirectAssetExtraModal ? window.pfOpenDirectAssetExtraModal('${escA(r.pocheKey)}', '${escA(r.assetId)}') : (window.pfRadarOpenAsset && window.pfRadarOpenAsset('${escA(r.pocheKey)}', '${escA(r.assetId)}'))"
        class="w-full flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/65 border border-slate-200/60 dark:border-slate-700/60 hover:border-amber-400/60 text-left transition active:scale-[0.99]">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-6 h-6 rounded-full ${r.terPct >= 0.6 ? 'bg-rose-500/15 text-rose-500' : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'} text-[11px] font-extrabold flex items-center justify-center shrink-0">${i + 1}</span>
          <div class="min-w-0">
            <div class="text-xs font-extrabold truncate">${escA(r.nom)}</div>
            <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate">${escA(r.pocheNom)} · TER <strong>${r.terPct.toFixed(2).replace('.', ',')} %</strong> · ~${fmtEurExactA(r.annualFee)}/an</div>
          </div>
        </div>
        <div class="text-right shrink-0">
          <div class="text-xs font-extrabold text-rose-500 pf-secret">−${fmtEurA(r.erosionEur)}</div>
          <div class="text-[10px] text-slate-400">sur ${audit.years} ans ✎</div>
        </div>
      </button>
    `).join('');

    return `
      <div class="space-y-3.5 pt-1">
        ${controlsHtml}

        <!-- 3 KPIs Frais & Érosion -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70">
            <div class="text-[10px] font-bold uppercase tracking-wider text-slate-500">Frais actuels / an</div>
            <div class="text-lg font-display font-extrabold text-amber-600 dark:text-amber-400 pf-secret mt-0.5">${fmtEurExactA(audit.totalAnnualFees)}</div>
            <div class="text-[10px] text-slate-500 dark:text-slate-400">TER moy. ${audit.weightedTerOnFeeAssets.toFixed(2).replace('.', ',')} % (actifs à frais)</div>
          </div>
          <div class="p-3 rounded-2xl bg-rose-500/10 border border-rose-400/30">
            <div class="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-300">Érosion cumulée (${audit.years} ans)</div>
            <div class="text-lg font-display font-extrabold text-rose-600 dark:text-rose-400 pf-secret mt-0.5">−${fmtEurA(audit.totalErosion)}</div>
            <div class="text-[10px] text-rose-600/80 dark:text-rose-300/80">−${audit.erosionPctOfFinal.toFixed(1).replace('.', ',')} % de capital final mangé</div>
          </div>
          <div class="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/30">
            <div class="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Gain si ETF ≤ 0,15 %</div>
            <div class="text-lg font-display font-extrabold text-emerald-600 dark:text-emerald-400 pf-secret mt-0.5">+${fmtEurA(audit.totalOptSavings)}</div>
            <div class="text-[10px] text-emerald-700/80 dark:text-emerald-300/80">Récupérables à ${audit.years} ans</div>
          </div>
        </div>

        <!-- Graphique comparatif d'érosion -->
        <div id="pf-fees-erosion-chart" class="w-full h-56 sm:h-64"></div>

        <!-- Traduction Mon Quartier 3D -->
        ${qEqHtml}

        <!-- Top lignes les plus coûteuses -->
        <div class="space-y-2 pt-1">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-xs font-display font-extrabold">🔎 Lignes les plus coûteuses en frais (touchez pour ajuster le TER)</h4>
            <span class="text-[10px] text-slate-400">Rendement moy. ${audit.avgGrossReturn.toFixed(1).replace('.', ',')} %/an</span>
          </div>
          <div class="space-y-1.5">${topRowsHtml}</div>
        </div>
      </div>
    `;
  };

  window.pfRenderFeeErosionChart = function (includeLiquidity = true) {
    const el = document.getElementById('pf-fees-erosion-chart');
    if (!el || typeof echarts === 'undefined') return;
    if (feeChartInstance) {
      try { feeChartInstance.dispose(); } catch (e) {}
      feeChartInstance = null;
    }

    const audit = window.pfComputeFeeErosionAudit(includeLiquidity);
    if (!audit.hasTerData) return;

    const dark = typeof isDarkMode === 'function' ? isDarkMode() : false;
    const txtColor = dark ? '#CBD5E1' : '#334155';
    const gridColor = dark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)';
    const xLabels = Array.from({ length: audit.years + 1 }, (_, i) => i === 0 ? 'Auj.' : `+${i}a`);

    feeChartInstance = echarts.init(el);
    feeChartInstance.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#0F172A',
        borderWidth: 0,
        textStyle: { color: '#F8FAFC', fontSize: 11.5 },
        formatter: (params) => {
          if (!Array.isArray(params) || !params.length) return '';
          const hide = document.documentElement.classList.contains('privacy-mode');
          const header = `<div style="font-weight:800;margin-bottom:4px;">Horizon ${params[0].axisValue}</div>`;
          const lines = params.map(p => `${p.marker} ${p.seriesName} : <strong>${hide ? '••• €' : fmtEurA(p.value)}</strong>`);
          const gVal = params[0] ? Number(params[0].value || 0) : 0;
          const nVal = params[1] ? Number(params[1].value || 0) : 0;
          const diff = Math.max(0, gVal - nVal);
          const diffLine = diff > 0 ? `<div style="margin-top:4px;color:#FDA4AF;font-weight:700;">Érosion : ${hide ? '••• €' : '−' + fmtEurA(diff)}</div>` : '';
          return header + lines.join('<br/>') + diffLine;
        }
      },
      legend: {
        bottom: 0,
        textStyle: { color: txtColor, fontSize: 10.5 },
        itemWidth: 14,
        itemHeight: 8
      },
      grid: { left: 8, right: 14, top: 14, bottom: 34, containLabel: true },
      xAxis: {
        type: 'category',
        data: xLabels,
        axisLine: { lineStyle: { color: gridColor } },
        axisLabel: { color: txtColor, fontSize: 10 }
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: gridColor } },
        axisLabel: {
          color: txtColor,
          fontSize: 10,
          formatter: (v) => {
            if (document.documentElement.classList.contains('privacy-mode')) return '•••';
            return v >= 1000 ? `${Math.round(v / 1000)} k€` : `${v} €`;
          }
        }
      },
      series: [
        {
          name: 'Sans frais (0 %)',
          type: 'line',
          smooth: 0.25,
          symbol: 'none',
          lineStyle: { width: 2.5, color: '#10B981', type: 'dashed' },
          data: audit.grossSeries
        },
        {
          name: 'Vos frais actuels',
          type: 'line',
          smooth: 0.25,
          symbol: 'none',
          lineStyle: { width: 3, color: '#F43F5E' },
          areaStyle: { color: 'rgba(244, 63, 94, 0.08)' },
          data: audit.netSeries
        },
        {
          name: 'ETF optimisés (≤ 0,15 %)',
          type: 'line',
          smooth: 0.25,
          symbol: 'none',
          lineStyle: { width: 2, color: '#6366F1' },
          data: audit.optSeries
        }
      ]
    });
  };

  // ==========================================================================
  // PARTIE 2 : CAPSULES TEMPORELLES SUR LA COURBE DE PATRIMOINE
  // ==========================================================================
  function ensureCapsulesArray() {
    if (typeof state === 'undefined' || !state) return [];
    if (!Array.isArray(state.timeCapsules)) state.timeCapsules = [];
    return state.timeCapsules;
  }

  function getCurrentPatrimoineTotalForCapsule() {
    try {
      if (typeof getPatrimoineStats === 'function') {
        const incCheck = typeof getActiveIncludeChecking === 'function' ? getActiveIncludeChecking() : true;
        const pStats = getPatrimoineStats({ includeChecking: incCheck });
        return Number((pStats.totalActuel || 0).toFixed(2));
      }
    } catch (e) {}
    return 0;
  }

  function interpolatePatrimoineAtDate(dateStr, histArray) {
    const hist = Array.isArray(histArray) ? histArray : (state && Array.isArray(state.historiquePatrimoine) ? state.historiquePatrimoine : []);
    if (!hist.length) return getCurrentPatrimoineTotalForCapsule();

    const incChecking = typeof getActiveIncludeChecking === 'function' ? getActiveIncludeChecking() : true;
    const pts = hist
      .filter(h => h && h.date)
      .map(h => {
        const rawTot = Number(h.total || 0);
        const ccVal = Number(h.compte_courant || 0);
        const val = incChecking ? rawTot : Math.max(0, Number((rawTot - ccVal).toFixed(2)));
        const ts = typeof parseIsoDateToTs === 'function' ? parseIsoDateToTs(h.date) : Date.parse(h.date + 'T12:00:00');
        return { date: h.date, ts, val };
      })
      .sort((a, b) => a.ts - b.ts);

    if (!pts.length) return getCurrentPatrimoineTotalForCapsule();
    const targetTs = typeof parseIsoDateToTs === 'function' ? parseIsoDateToTs(dateStr) : Date.parse(dateStr + 'T12:00:00');

    if (targetTs <= pts[0].ts) return pts[0].val;
    if (targetTs >= pts[pts.length - 1].ts) return pts[pts.length - 1].val;

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (targetTs >= a.ts && targetTs <= b.ts) {
        const span = Math.max(1, b.ts - a.ts);
        const ratio = (targetTs - a.ts) / span;
        return Number((a.val + (b.val - a.val) * ratio).toFixed(2));
      }
    }
    return pts[pts.length - 1].val;
  }

  function formatDateFrLong(dateStr) {
    try {
      const d = new Date(dateStr + 'T12:00:00');
      return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    } catch (e) {
      return dateStr || '';
    }
  }

  // Retourne la série ECharts 'scatter' pour épingler les capsules directement sur la courbe
  window.pfBuildCapsuleChartSeries = function (hist, minTs, maxTs) {
    const caps = ensureCapsulesArray();
    if (!caps.length || !Array.isArray(hist) || !hist.length) return null;

    const padMs = 3 * 86400000;
    const points = [];
    caps.forEach(c => {
      if (!c || !c.date) return;
      const ts = typeof parseIsoDateToTs === 'function' ? parseIsoDateToTs(c.date) : Date.parse(c.date + 'T12:00:00');
      if (isNaN(ts)) return;
      if (ts < (minTs - padMs) || ts > (maxTs + padMs)) return;
      const yVal = interpolatePatrimoineAtDate(c.date, hist);
      points.push({
        value: [ts, yVal],
        capsuleId: String(c.id),
        capsuleEmoji: c.emoji || '⏳',
        capsuleTitle: c.title || 'Capsule temporelle',
        capsuleNote: c.note || '',
        capsuleDate: c.date
      });
    });

    if (!points.length) return null;

    return {
      name: '⏳ Capsules',
      type: 'scatter',
      z: 12,
      symbol: 'pin',
      symbolSize: 34,
      itemStyle: {
        color: '#F59E0B',
        borderColor: '#FFFFFF',
        borderWidth: 2,
        shadowBlur: 10,
        shadowColor: 'rgba(245, 158, 11, 0.55)'
      },
      label: {
        show: true,
        formatter: (p) => (p.data && p.data.capsuleEmoji) ? p.data.capsuleEmoji : '⏳',
        fontSize: 13,
        offset: [0, -2]
      },
      data: points
    };
  };

  window.pfBindEvoCapsuleChartClick = function (chartInstance) {
    if (!chartInstance) return;
    if (chartInstance._pfCapsuleClickBound) return;
    chartInstance._pfCapsuleClickBound = true;
    chartInstance.on('click', (params) => {
      if (params && params.seriesName === '⏳ Capsules' && params.data && params.data.capsuleId) {
        window.pfOpenCapsuleDetailModal(params.data.capsuleId);
      }
    });
  };

  window.pfGetCapsuleTooltipHtmlForTs = function (ts) {
    const caps = ensureCapsulesArray();
    if (!caps.length) return '';
    const hits = caps.filter(c => {
      if (!c || !c.date) return false;
      const cts = typeof parseIsoDateToTs === 'function' ? parseIsoDateToTs(c.date) : Date.parse(c.date + 'T12:00:00');
      return Math.abs(cts - ts) <= 36 * 3600000;
    });
    if (!hits.length) return '';
    return hits.map(c => `
      <div style="margin-top:6px;padding-top:5px;border-top:1px solid rgba(245,158,11,0.35);color:#FDE68A;">
        <strong>${escA(c.emoji || '⏳')} ${escA(c.title)}</strong>
        ${c.note ? `<div style="font-size:11px;color:#FEF3C7;opacity:0.9;margin-top:2px;max-width:240px;white-space:normal;">${escA(c.note.slice(0, 110))}${c.note.length > 110 ? '…' : ''}</div>` : ''}
      </div>
    `).join('');
  };

  window.pfGetCapsulesCount = function () {
    return ensureCapsulesArray().length;
  };

  // --- Détection des anniversaires (1, 2, 3, 5, 10 ans ±7 jours) ---
  window.pfGetCapsuleAnniversaries = function () {
    const caps = ensureCapsulesArray();
    if (!caps.length) return [];
    const today = new Date();
    const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const curYear = today.getFullYear();
    const results = [];

    caps.forEach(c => {
      if (!c || !c.date) return;
      const parts = String(c.date).split('-').map(Number);
      if (parts.length !== 3) return;
      const [cy, cm, cd] = parts;
      const yearsDiff = curYear - cy;
      if (!ANNIVERSARY_YEARS.includes(yearsDiff)) return;

      const dismissKey = `pf_cap_dismiss_${c.id}_${curYear}`;
      if (sessionStorage.getItem(dismissKey) === '1') return;

      const annivTs = new Date(curYear, cm - 1, cd).getTime();
      const diffDays = Math.abs((todayMid - annivTs) / 86400000);
      if (diffDays <= 7) {
        results.push({ capsule: c, yearsAgo: yearsDiff, diffDays: Math.round(diffDays) });
      }
    });
    return results;
  };

  window.pfDismissCapsuleAnniversary = function (capsuleId) {
    const curYear = new Date().getFullYear();
    sessionStorage.setItem(`pf_cap_dismiss_${capsuleId}_${curYear}`, '1');
    if (typeof renderCurrentView === 'function') renderCurrentView();
  };

  window.pfBuildCapsuleAnniversaryBannerHtml = function () {
    const annivs = window.pfGetCapsuleAnniversaries();
    if (!annivs.length) return '';
    const first = annivs[0];
    const c = first.capsule;
    const curTot = getCurrentPatrimoineTotalForCapsule();
    const snap = Number(c.snapshotValue || 0);
    const diff = snap > 0 ? (curTot - snap) : 0;
    const pct = snap > 0 ? ((curTot - snap) / snap) * 100 : 0;
    const progTxt = snap > 0
      ? ` · Depuis : <strong class="pf-secret ${diff >= 0 ? 'text-emerald-600 dark:text-emerald-300' : 'text-rose-500'}">${diff >= 0 ? '+' : ''}${fmtEurA(diff)} (${diff >= 0 ? '+' : ''}${pct.toFixed(0)} %)</strong>`
      : '';

    return `
      <div class="pf-capsule-anniv-banner p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-yellow-400/12 to-indigo-500/15 border border-amber-400/45 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex items-center gap-2.5 min-w-0 flex-1">
          <span class="w-9 h-9 rounded-xl bg-amber-400/25 text-lg flex items-center justify-center shrink-0">${escA(c.emoji || '⏳')}</span>
          <div class="min-w-0">
            <div class="text-xs font-display font-extrabold truncate">⏳ Souvenir · Il y a ${first.yearsAgo} an${first.yearsAgo > 1 ? 's' : ''} : « ${escA(c.title)} »</div>
            <div class="text-[11px] opacity-85 truncate">${formatDateFrLong(c.date)}${progTxt}</div>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="window.pfOpenCapsuleDetailModal('${escA(c.id)}')"
            class="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[11px] font-extrabold shadow-xs active:scale-95 transition">
            Ouvrir
          </button>
          <button type="button" onclick="window.pfDismissCapsuleAnniversary('${escA(c.id)}')" title="Fermer ce rappel"
            class="w-7 h-7 rounded-xl bg-white/70 dark:bg-slate-800/70 text-xs font-bold">✕</button>
        </div>
      </div>
    `;
  };

  window.pfRenderPcCapsuleAnniversarySlot = function () {
    const slot = document.getElementById('pc-capsule-anniv-slot');
    if (slot) slot.innerHTML = window.pfBuildCapsuleAnniversaryBannerHtml();
    const badge = document.getElementById('pc-evo-capsules-count');
    const cnt = window.pfGetCapsulesCount();
    if (badge) {
      badge.textContent = cnt > 0 ? String(cnt) : '';
      badge.classList.toggle('hidden', cnt === 0);
    }
  };

  // --- Modale Liste & Création des Capsules Temporelles ---
  function ensureCapsulesModalDom() {
    let m = document.getElementById('pf-capsules-modal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'pf-capsules-modal';
    m.className = 'fixed inset-0 z-[10078] bg-slate-950/75 backdrop-blur-xs hidden items-center justify-center p-4';
    m.addEventListener('click', (e) => { if (e.target === m) window.pfCloseCapsulesModal(); });
    m.innerHTML = `
      <div class="pf-card w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-amber-400/40">
        <div class="p-4 border-b border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-amber-500/20 text-lg flex items-center justify-center shrink-0">⏳</span>
            <div class="min-w-0">
              <h3 class="text-sm font-display font-extrabold truncate">Capsules Temporelles</h3>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 truncate">Épinglez vos jalons de vie sur votre courbe de patrimoine</p>
            </div>
          </div>
          <button type="button" onclick="window.pfCloseCapsulesModal()" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">✕</button>
        </div>

        <div class="p-4 overflow-y-auto space-y-4 flex-1">
          <div id="pf-cap-add-row" class="flex items-center justify-between gap-2">
            <button type="button" onclick="window.pfOpenCapsuleForm(null)"
              class="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-extrabold shadow-xs active:scale-95 transition">
              + Épingler une capsule
            </button>
            <span class="text-[10.5px] text-slate-500 dark:text-slate-400">Rappel auto à 1, 2, 3, 5 et 10 ans</span>
          </div>

          <!-- Formulaire Ajout / Édition -->
          <form id="pf-cap-form" class="hidden p-3.5 rounded-2xl bg-amber-500/8 border border-amber-400/35 space-y-3">
            <div class="flex items-center justify-between">
              <span id="pf-cap-form-title" class="text-xs font-extrabold text-amber-700 dark:text-amber-300">Nouvelle capsule</span>
              <button type="button" onclick="window.pfHideCapsuleForm()" class="text-[11px] font-bold text-slate-400 hover:text-slate-600">Fermer</button>
            </div>

            <div>
              <span class="block text-[10.5px] font-bold text-slate-500 mb-1">Icône du jalon</span>
              <div id="pf-cap-emoji-grid" class="flex flex-wrap gap-1.5">
                ${CAPSULE_EMOJIS.map(em => `
                  <button type="button" data-cap-emoji="${em}" onclick="window.pfSelectCapsuleEmoji('${em}')"
                    class="pf-cap-emoji-btn w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-base flex items-center justify-center transition">${em}</button>
                `).join('')}
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label for="pf-cap-date" class="block text-[10.5px] font-bold text-slate-500 mb-0.5">Date</label>
                <input type="date" id="pf-cap-date" required class="pf-input w-full px-2.5 py-1.5 text-xs rounded-xl" />
              </div>
              <div class="sm:col-span-2">
                <label for="pf-cap-title" class="block text-[10.5px] font-bold text-slate-500 mb-0.5">Titre de l'événement</label>
                <input type="text" id="pf-cap-title" required maxlength="65" placeholder="Ex : Achat RP, Cap 100 k€, Ouverture PEA…" class="pf-input w-full px-2.5 py-1.5 text-xs rounded-xl" />
              </div>
            </div>

            <div>
              <label for="pf-cap-note" class="block text-[10.5px] font-bold text-slate-500 mb-0.5">Message pour mon « futur moi » (optionnel)</label>
              <textarea id="pf-cap-note" rows="3" maxlength="400" placeholder="Ce que je ressens aujourd'hui, mon objectif pour dans 1 an ou 5 ans…" class="pf-input w-full px-3 py-2 text-xs rounded-xl"></textarea>
            </div>

            <div class="flex items-center justify-end gap-2">
              <button type="button" onclick="window.pfHideCapsuleForm()" class="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-500">Annuler</button>
              <button type="submit" class="px-4 py-1.5 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-amber-500 to-orange-500 shadow-xs">Épingler sur la courbe</button>
            </div>
          </form>

          <!-- Frise des capsules -->
          <div id="pf-cap-list" class="space-y-2.5"></div>
        </div>

        <div class="p-3.5 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between">
          <span id="pf-cap-footer-count" class="text-[11px] font-bold text-slate-500"></span>
          <button type="button" onclick="window.pfCloseCapsulesModal()" class="px-4 py-1.5 rounded-xl text-xs font-extrabold bg-slate-100 dark:bg-slate-800">Fermer</button>
        </div>
      </div>
    `;
    document.body.appendChild(m);
    m.querySelector('#pf-cap-form').addEventListener('submit', (e) => {
      e.preventDefault();
      saveCapsuleForm();
    });
    return m;
  }

  window.pfSelectCapsuleEmoji = function (em) {
    selectedCapsuleEmoji = em || '🎯';
    document.querySelectorAll('.pf-cap-emoji-btn').forEach(btn => {
      const act = btn.getAttribute('data-cap-emoji') === selectedCapsuleEmoji;
      btn.classList.toggle('ring-2', act);
      btn.classList.toggle('ring-amber-500', act);
      btn.classList.toggle('bg-amber-500/20', act);
    });
  };

  window.pfOpenCapsuleForm = function (capId) {
    if (isReadOnlyEnv()) {
      if (typeof showToast === 'function') showToast('🔒 Passez en mode Gestion/Expertise (hors Vue Foyer) pour créer une capsule.', 'info');
      return;
    }
    editingCapsuleId = capId || null;
    const form = document.getElementById('pf-cap-form');
    if (!form) return;
    const cap = capId ? ensureCapsulesArray().find(c => String(c.id) === String(capId)) : null;

    document.getElementById('pf-cap-form-title').textContent = cap ? 'Modifier cette capsule' : 'Nouvelle capsule temporelle';
    document.getElementById('pf-cap-date').value = cap ? cap.date : (typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10));
    document.getElementById('pf-cap-title').value = cap ? (cap.title || '') : '';
    document.getElementById('pf-cap-note').value = cap ? (cap.note || '') : '';
    window.pfSelectCapsuleEmoji(cap ? (cap.emoji || '🎯') : '🎯');

    form.classList.remove('hidden');
  };

  window.pfHideCapsuleForm = function () {
    editingCapsuleId = null;
    const form = document.getElementById('pf-cap-form');
    if (form) form.classList.add('hidden');
  };

  function saveCapsuleForm() {
    if (isReadOnlyEnv()) return;
    const date = (document.getElementById('pf-cap-date').value || '').trim();
    const title = (document.getElementById('pf-cap-title').value || '').trim();
    const note = (document.getElementById('pf-cap-note').value || '').trim();
    if (!date || !title) return;

    const list = ensureCapsulesArray();
    const snapVal = interpolatePatrimoineAtDate(date);

    if (editingCapsuleId) {
      const target = list.find(c => String(c.id) === String(editingCapsuleId));
      if (target) {
        target.date = date;
        target.emoji = selectedCapsuleEmoji || '🎯';
        target.title = title;
        target.note = note;
        target.snapshotValue = snapVal;
      }
    } else {
      list.push({
        id: 'cap_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        date,
        emoji: selectedCapsuleEmoji || '🎯',
        title,
        note,
        snapshotValue: snapVal,
        createdAt: new Date().toISOString()
      });
    }

    list.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    window.pfHideCapsuleForm();
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('success');
    renderCapsulesModalList();
    if (typeof renderCurrentView === 'function') renderCurrentView();
    if (typeof showToast === 'function') showToast(`⏳ Capsule « ${title} » épinglée sur votre courbe !`, 'success');
  }

  window.pfDeleteCapsule = function (capId) {
    if (isReadOnlyEnv()) return;
    if (!confirm('Supprimer cette capsule temporelle ?')) return;
    state.timeCapsules = ensureCapsulesArray().filter(c => String(c.id) !== String(capId));
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('depense');
    window.pfCloseCapsuleDetailModal();
    renderCapsulesModalList();
    if (typeof renderCurrentView === 'function') renderCurrentView();
  };

  function renderCapsulesModalList() {
    const box = document.getElementById('pf-cap-list');
    const footer = document.getElementById('pf-cap-footer-count');
    const addRow = document.getElementById('pf-cap-add-row');
    if (!box) return;

    const ro = isReadOnlyEnv();
    if (addRow) addRow.classList.toggle('hidden', ro);

    const list = ensureCapsulesArray().slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const curTot = getCurrentPatrimoineTotalForCapsule();
    if (footer) footer.textContent = `${list.length} capsule${list.length > 1 ? 's' : ''} épinglée${list.length > 1 ? 's' : ''}`;

    if (!list.length) {
      box.innerHTML = `
        <div class="p-6 text-center rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-dashed border-amber-400/40 space-y-1.5">
          <div class="text-2xl">⏳</div>
          <div class="text-xs font-extrabold">Aucune capsule temporelle pour l'instant</div>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">Notez un achat immobilier, une promotion ou un cap patrimonial pour le revoir remonter 1 an ou 5 ans plus tard.</p>
        </div>
      `;
      return;
    }

    box.innerHTML = list.map(c => {
      const snap = Number(c.snapshotValue || interpolatePatrimoineAtDate(c.date));
      const delta = curTot - snap;
      const pct = snap > 0 ? (delta / snap) * 100 : 0;
      const deltaCls = delta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500';
      return `
        <div class="p-3.5 rounded-2xl bg-white/85 dark:bg-slate-800/75 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-9 h-9 rounded-xl bg-amber-500/15 text-lg flex items-center justify-center shrink-0">${escA(c.emoji || '⏳')}</span>
              <div class="min-w-0">
                <div class="text-xs font-extrabold truncate">${escA(c.title)}</div>
                <div class="text-[10.5px] text-slate-500 dark:text-slate-400">${formatDateFrLong(c.date)}</div>
              </div>
            </div>
            ${!ro ? `
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" onclick="window.pfOpenCapsuleForm('${escA(c.id)}')" title="Modifier" class="w-7 h-7 rounded-lg text-xs border border-slate-200 dark:border-slate-700">✎</button>
                <button type="button" onclick="window.pfDeleteCapsule('${escA(c.id)}')" title="Supprimer" class="w-7 h-7 rounded-lg text-xs border border-rose-200 dark:border-rose-900/60 text-rose-500">🗑</button>
              </div>
            ` : ''}
          </div>
          ${c.note ? `<p class="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line bg-slate-50/80 dark:bg-slate-900/50 p-2.5 rounded-xl italic">« ${escA(c.note)} »</p>` : ''}
          <div class="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10.5px] border-t border-slate-200/60 dark:border-slate-700/60">
            <span class="text-slate-500 dark:text-slate-400">Patrimoine à cette date : <strong class="pf-secret">${fmtEurA(snap)}</strong></span>
            ${snap > 0 ? `<span class="font-extrabold pf-secret ${deltaCls}">Depuis : ${delta >= 0 ? '+' : ''}${fmtEurA(delta)} (${delta >= 0 ? '+' : ''}${pct.toFixed(1).replace('.', ',')} %)</span>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  window.pfOpenCapsulesModal = function (openFormDirectly = false) {
    const m = ensureCapsulesModalDom();
    window.pfHideCapsuleForm();
    renderCapsulesModalList();
    if (openFormDirectly && !isReadOnlyEnv()) window.pfOpenCapsuleForm(null);
    m.classList.remove('hidden');
    m.classList.add('flex');
  };

  window.pfCloseCapsulesModal = function () {
    const m = document.getElementById('pf-capsules-modal');
    if (m) {
      m.classList.add('hidden');
      m.classList.remove('flex');
    }
  };

  // --- Modale Lecture Souvenir (clic sur un pin ou sur la bannière anniversaire) ---
  window.pfOpenCapsuleDetailModal = function (capId) {
    const cap = ensureCapsulesArray().find(c => String(c.id) === String(capId));
    if (!cap) return;

    let m = document.getElementById('pf-capsule-detail-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'pf-capsule-detail-modal';
      m.className = 'fixed inset-0 z-[10082] bg-slate-950/75 backdrop-blur-sm hidden items-center justify-center p-4';
      m.addEventListener('click', (e) => { if (e.target === m) window.pfCloseCapsuleDetailModal(); });
      document.body.appendChild(m);
    }

    const curTot = getCurrentPatrimoineTotalForCapsule();
    const snap = Number(cap.snapshotValue || interpolatePatrimoineAtDate(cap.date));
    const delta = curTot - snap;
    const pct = snap > 0 ? (delta / snap) * 100 : 0;

    m.innerHTML = `
      <div class="pf-card w-full max-w-md p-5 space-y-4 shadow-2xl border border-amber-400/50 text-center">
        <div class="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-amber-400/25 to-orange-500/25 flex items-center justify-center text-3xl shadow-sm">
          ${escA(cap.emoji || '⏳')}
        </div>
        <div class="space-y-1">
          <div class="text-[11px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">⏳ Capsule Temporelle · ${formatDateFrLong(cap.date)}</div>
          <h3 class="text-lg font-display font-extrabold">${escA(cap.title)}</h3>
        </div>
        ${cap.note ? `<blockquote class="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/25 text-xs text-slate-700 dark:text-slate-200 italic leading-relaxed whitespace-pre-line">« ${escA(cap.note)} »</blockquote>` : ''}
        <div class="grid grid-cols-2 gap-2 text-left">
          <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
            <div class="text-[10px] font-bold text-slate-500">Patrimoine alors</div>
            <div class="text-sm font-display font-extrabold pf-secret">${fmtEurA(snap)}</div>
          </div>
          <div class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25">
            <div class="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">Chemin parcouru</div>
            <div class="text-sm font-display font-extrabold pf-secret ${delta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}">${delta >= 0 ? '+' : ''}${fmtEurA(delta)} (${delta >= 0 ? '+' : ''}${pct.toFixed(0)} %)</div>
          </div>
        </div>
        <div class="flex items-center justify-center gap-2 pt-1">
          <button type="button" onclick="window.pfCloseCapsuleDetailModal(); window.pfOpenCapsulesModal(false);"
            class="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800">Toutes les capsules</button>
          <button type="button" onclick="window.pfCloseCapsuleDetailModal()"
            class="px-5 py-2 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-amber-500 to-orange-500 shadow-sm">Fermer</button>
        </div>
      </div>
    `;
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (typeof playFX === 'function') playFX('tab');
  };

  window.pfCloseCapsuleDetailModal = function () {
    const m = document.getElementById('pf-capsule-detail-modal');
    if (m) {
      m.classList.add('hidden');
      m.classList.remove('flex');
    }
  };
})();
