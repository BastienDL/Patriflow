/* ============================================================================
 * PatriFlow v16.3.0 — Radar de Sur-Exposition Réelle & Infos Supplémentaires
 * ============================================================================
 * - Popin secondaire "Informations supplémentaires" dans #asset-modal
 * - Couplage natif avec "✨ Trouver via IA" (gemini_import.js) + Batch IA
 * - 3e vue "📡 Radar" dans l'onglet Analyses & 3D (Géographie, Devises, Secteurs)
 * - Compatible Vue Foyer, Mode Confidentialité (.pf-secret) & Immobilier
 * ============================================================================ */

(function () {
  'use strict';

  const GEO_OPTIONS = [
    { id: '', label: 'Automatique (détecté)' },
    { id: 'france', label: '🇫🇷 France' },
    { id: 'europe', label: '🇪🇺 Europe' },
    { id: 'usa', label: '🇺🇸 États-Unis' },
    { id: 'world_msci', label: '🌍 Monde (MSCI World · 70 % US)' },
    { id: 'emerging', label: '🌏 Pays Émergents' },
    { id: 'global', label: '🌐 Global / Décentralisé' }
  ];

  const CURRENCY_OPTIONS = [
    { id: '', label: 'Automatique (détecté)' },
    { id: 'EUR', label: '€ Euro (EUR)' },
    { id: 'USD', label: '$ Dollar (USD)' },
    { id: 'MULTI', label: '💱 Multi-devises' },
    { id: 'CRYPTO', label: '₿ Crypto-actifs' }
  ];

  const SECTOR_OPTIONS = [
    { id: '', label: 'Automatique (détecté)' },
    { id: 'diversifie', label: '📊 Diversifié (ETF large)' },
    { id: 'tech', label: '💻 Technologie' },
    { id: 'finance', label: '🏦 Finance & Banques' },
    { id: 'sante', label: '🩺 Santé & Pharma' },
    { id: 'industrie', label: '🏭 Industrie & Énergie' },
    { id: 'immobilier', label: '🏠 Immobilier' },
    { id: 'liquidites', label: '🛡️ Liquidités & Sécurité' },
    { id: 'revenus_fixes', label: '📑 Obligations & Crowdlending' },
    { id: 'crypto', label: '🪙 Crypto & Web3' },
    { id: 'matieres', label: '🥇 Or & Matières premières' }
  ];

  let draftExtra = { expoGeo: '', expoCurrency: '', expoSector: '', terPct: '', expoSource: '' };
  let directExtraTarget = null;
  let activeRadarTab = 'geo'; // 'geo' | 'currency' | 'sector'
  let radarIncludeImmo = false;
  let radarIncludeLiquidity = true;
  let radarChartInstance = null;
  let radarAiBusy = false;

  function escR(s) {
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

  function ensureExtraModalDom() {
    let modal = document.getElementById('pf-asset-extra-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'pf-asset-extra-modal';
    modal.className = 'fixed inset-0 z-[10065] bg-slate-950/75 backdrop-blur-xs hidden items-center justify-center p-4';
    modal.innerHTML = `
      <div class="pf-card w-full max-w-md p-5 space-y-4 shadow-2xl border border-indigo-500/30">
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <h3 class="text-base font-display font-extrabold truncate">🌐 Informations supplémentaires</h3>
            <p id="pf-extra-modal-subtitle" class="text-[11px] text-slate-500 dark:text-slate-400">Expositions utilisées par le Radar de diversification</p>
          </div>
          <button type="button" onclick="window.pfCloseAssetExtraModal()" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>

        <div class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">Exposition géographique</label>
            <select id="pf-extra-geo" class="pf-input w-full px-3 py-2 text-xs font-semibold rounded-xl">
              ${GEO_OPTIONS.map(o => `<option value="${o.id}">${o.label}</option>`).join('')}
            </select>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">Devise réelle sous-jacente</label>
            <select id="pf-extra-currency" class="pf-input w-full px-3 py-2 text-xs font-semibold rounded-xl">
              ${CURRENCY_OPTIONS.map(o => `<option value="${o.id}">${o.label}</option>`).join('')}
            </select>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">Secteur / Classe dominante</label>
            <select id="pf-extra-sector" class="pf-input w-full px-3 py-2 text-xs font-semibold rounded-xl">
              ${SECTOR_OPTIONS.map(o => `<option value="${o.id}">${o.label}</option>`).join('')}
            </select>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">Frais annuels estimés — TER % <span class="font-normal opacity-75">(optionnel)</span></label>
            <input type="number" step="0.01" min="0" max="10" id="pf-extra-ter" placeholder="Ex : 0,15" class="pf-input w-full px-3 py-2 text-xs font-semibold rounded-xl" />
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
          <button type="button" onclick="window.pfResetAssetExtraModal()" class="px-3 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Réinitialiser (Auto)</button>
          <button type="button" onclick="window.pfSaveAssetExtraModal()" class="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-indigo-600 to-blue-600 shadow-sm active:scale-95 transition">Appliquer</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    if (typeof lucide !== 'undefined') lucide.createIcons();
    return modal;
  }

  window.pfSyncAssetExtraSummary = function () {
    const badge = document.getElementById('asset-extra-status-badge');
    const sub = document.getElementById('asset-extra-summary-txt');
    const hasManual = Boolean(draftExtra.expoGeo || draftExtra.expoCurrency || draftExtra.expoSector || (draftExtra.terPct !== '' && draftExtra.terPct != null));
    if (badge) {
      if (hasManual && draftExtra.expoSource === 'ai') {
        badge.textContent = '✓ IA';
        badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 shrink-0';
      } else if (hasManual) {
        badge.textContent = '✓ Qualifié';
        badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0';
      } else {
        badge.textContent = 'Auto';
        badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 dark:bg-slate-700 text-slate-500 dark:text-slate-300 shrink-0';
      }
    }
    if (sub) {
      if (hasManual) {
        const parts = [];
        const g = GEO_OPTIONS.find(x => x.id === draftExtra.expoGeo);
        const c = CURRENCY_OPTIONS.find(x => x.id === draftExtra.expoCurrency);
        const s = SECTOR_OPTIONS.find(x => x.id === draftExtra.expoSector);
        if (g && g.id) parts.push(g.label.replace(/^[^\s]+\s/, ''));
        if (c && c.id) parts.push(c.id);
        if (s && s.id) parts.push(s.label.replace(/^[^\s]+\s/, ''));
        if (draftExtra.terPct !== '' && draftExtra.terPct != null && !isNaN(Number(draftExtra.terPct))) {
          parts.push(`TER ${Number(draftExtra.terPct).toFixed(2).replace('.', ',')} %`);
        }
        sub.textContent = parts.join(' · ') || 'Expositions personnalisées';
      } else {
        sub.textContent = 'Géo, devise, secteur & frais (détection auto ou IA)';
      }
    }
  };

  window.pfLoadAssetExtraIntoModal = function (asset) {
    draftExtra = {
      expoGeo: (asset && asset.expoGeo) ? String(asset.expoGeo) : '',
      expoCurrency: (asset && asset.expoCurrency) ? String(asset.expoCurrency) : '',
      expoSector: (asset && asset.expoSector) ? String(asset.expoSector) : '',
      terPct: (asset && asset.terPct !== undefined && asset.terPct !== null && asset.terPct !== '') ? String(asset.terPct) : '',
      expoSource: (asset && asset.expoSource) ? String(asset.expoSource) : ''
    };
    window.pfSyncAssetExtraSummary();
  };

  window.pfSetAssetExtraFields = function (fields) {
    if (!fields) return;
    if (fields.expoGeo) draftExtra.expoGeo = String(fields.expoGeo);
    if (fields.expoCurrency) draftExtra.expoCurrency = String(fields.expoCurrency);
    if (fields.expoSector) draftExtra.expoSector = String(fields.expoSector);
    if (fields.terPct !== undefined && fields.terPct !== null && fields.terPct !== '' && !isNaN(Number(fields.terPct))) {
      draftExtra.terPct = String(Number(fields.terPct));
    }
    if (fields.expoSource) draftExtra.expoSource = String(fields.expoSource);
    window.pfSyncAssetExtraSummary();
  };

  window.pfReadAssetExtraFromModal = function () {
    const terNum = draftExtra.terPct !== '' && !isNaN(parseFloat(draftExtra.terPct)) ? Number(parseFloat(draftExtra.terPct).toFixed(2)) : undefined;
    return {
      expoGeo: draftExtra.expoGeo || undefined,
      expoCurrency: draftExtra.expoCurrency || undefined,
      expoSector: draftExtra.expoSector || undefined,
      terPct: terNum,
      expoSource: (draftExtra.expoGeo || draftExtra.expoCurrency || draftExtra.expoSector || terNum !== undefined)
        ? (draftExtra.expoSource || 'manual')
        : undefined
    };
  };

  window.pfOpenAssetExtraModal = function () {
    directExtraTarget = null;
    const modal = ensureExtraModalDom();
    const sub = document.getElementById('pf-extra-modal-subtitle');
    if (sub) sub.textContent = 'Expositions utilisées par le Radar de diversification';
    document.getElementById('pf-extra-geo').value = draftExtra.expoGeo || '';
    document.getElementById('pf-extra-currency').value = draftExtra.expoCurrency || '';
    document.getElementById('pf-extra-sector').value = draftExtra.expoSector || '';
    document.getElementById('pf-extra-ter').value = draftExtra.terPct || '';
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (typeof lucide !== 'undefined') lucide.createIcons();
  };

  window.pfCloseAssetExtraModal = function () {
    directExtraTarget = null;
    const modal = document.getElementById('pf-asset-extra-modal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  window.pfOpenDirectAssetExtraModal = function (pocheKey, assetId) {
    if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
    if (typeof state === 'undefined' || !state || !state.patrimoine || !state.patrimoine[pocheKey]) return;
    const poche = state.patrimoine[pocheKey];
    const asset = (poche.actifs || []).find(a => String(a.id) === String(assetId));
    if (!asset) return;

    draftExtra = {
      expoGeo: asset.expoGeo || '',
      expoCurrency: asset.expoCurrency || '',
      expoSector: asset.expoSector || '',
      terPct: (asset.terPct !== undefined && asset.terPct !== null && asset.terPct !== '') ? String(asset.terPct) : '',
      expoSource: asset.expoSource || ''
    };
    directExtraTarget = { pocheKey, assetId: String(asset.id) };

    const modal = ensureExtraModalDom();
    const sub = document.getElementById('pf-extra-modal-subtitle');
    if (sub) sub.textContent = `${asset.nom || 'Actif'} · ${poche.nom || pocheKey}`;
    document.getElementById('pf-extra-geo').value = draftExtra.expoGeo || '';
    document.getElementById('pf-extra-currency').value = draftExtra.expoCurrency || '';
    document.getElementById('pf-extra-sector').value = draftExtra.expoSector || '';
    document.getElementById('pf-extra-ter').value = draftExtra.terPct || '';
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (typeof lucide !== 'undefined') lucide.createIcons();
  };

  window.pfResetAssetExtraModal = function () {
    draftExtra = { expoGeo: '', expoCurrency: '', expoSector: '', terPct: '', expoSource: '' };
    document.getElementById('pf-extra-geo').value = '';
    document.getElementById('pf-extra-currency').value = '';
    document.getElementById('pf-extra-sector').value = '';
    document.getElementById('pf-extra-ter').value = '';
    window.pfSyncAssetExtraSummary();
  };

  window.pfSaveAssetExtraModal = function () {
    draftExtra.expoGeo = document.getElementById('pf-extra-geo').value || '';
    draftExtra.expoCurrency = document.getElementById('pf-extra-currency').value || '';
    draftExtra.expoSector = document.getElementById('pf-extra-sector').value || '';
    draftExtra.terPct = (document.getElementById('pf-extra-ter').value || '').trim();
    draftExtra.expoSource = (draftExtra.expoGeo || draftExtra.expoCurrency || draftExtra.expoSector || draftExtra.terPct) ? 'manual' : '';

    if (directExtraTarget && typeof state !== 'undefined' && state && state.patrimoine && state.patrimoine[directExtraTarget.pocheKey]) {
      const asset = (state.patrimoine[directExtraTarget.pocheKey].actifs || []).find(a => String(a.id) === String(directExtraTarget.assetId));
      if (asset) {
        if (draftExtra.expoGeo) asset.expoGeo = draftExtra.expoGeo; else delete asset.expoGeo;
        if (draftExtra.expoCurrency) asset.expoCurrency = draftExtra.expoCurrency; else delete asset.expoCurrency;
        if (draftExtra.expoSector) asset.expoSector = draftExtra.expoSector; else delete asset.expoSector;
        const terNum = parseFloat(String(draftExtra.terPct).replace(',', '.'));
        if (draftExtra.terPct !== '' && !isNaN(terNum) && terNum >= 0) asset.terPct = Number(terNum.toFixed(3));
        else delete asset.terPct;
        if (draftExtra.expoSource) asset.expoSource = draftExtra.expoSource; else delete asset.expoSource;
        if (typeof saveState === 'function') saveState();
        if (typeof playFX === 'function') playFX('success');
        if (typeof renderCurrentView === 'function') renderCurrentView();
        if (typeof showToast === 'function') showToast(`🌐 Expositions & TER mis à jour pour « ${asset.nom || 'Actif'} »`, 'success');
      }
      window.pfCloseAssetExtraModal();
      return;
    }

    window.pfSyncAssetExtraSummary();
    window.pfCloseAssetExtraModal();
  };

  function inferAssetExposure(pocheKey, poche, asset) {
    const pk = String(pocheKey || '').toLowerCase();
    const pNom = String((poche && poche.nom) || '').toLowerCase();
    const nom = String((asset && asset.nom) || '').toLowerCase();
    const tick = String((asset && asset.ticker) || '').toUpperCase();
    const isin = String((asset && asset.isin) || '').toUpperCase();
    const hay = `${nom} ${tick.toLowerCase()} ${isin.toLowerCase()}`;

    let geo = asset && asset.expoGeo ? asset.expoGeo : '';
    let cur = asset && asset.expoCurrency ? asset.expoCurrency : '';
    let sec = asset && asset.expoSector ? asset.expoSector : '';

    const isQualified = Boolean(geo || cur || sec);

    if (pk === 'compte_courant' || pk === 'livrets' || pNom.includes('livret') || pNom.includes('courant')) {
      geo = geo || 'france';
      cur = cur || 'EUR';
      sec = sec || 'liquidites';
    } else if (pk === 'crypto' || pNom.includes('crypto') || (asset && asset.coingeckoId)) {
      geo = geo || 'global';
      cur = cur || 'CRYPTO';
      sec = sec || 'crypto';
    } else if (pk === 'crowdlending' || pNom.includes('crowd') || pk === 'obligations' || pNom.includes('oblig')) {
      geo = geo || 'europe';
      cur = cur || 'EUR';
      sec = sec || 'revenus_fixes';
    } else if (asset && asset.supportType === 'fonds_euros') {
      geo = geo || 'france';
      cur = cur || 'EUR';
      sec = sec || 'liquidites';
    } else {
      if (!geo) {
        if (/msci\s*world|world|cw8|wpea|ewld|iwda|swda|acwi|all[\s-]*world/.test(hay)) geo = 'world_msci';
        else if (/s&p|sp500|s&p\s*500|nasdaq|russell|us\s|usa|qdve|ese\.pa|pe500|ust\.pa|puy|aapl|nvda|msft|amzn|googl|meta|tsla|berkshire/.test(hay) || isin.startsWith('US')) geo = 'usa';
        else if (/emerg|paeem|emim|asie|asia|china|chine|inde|india|japon|japan/.test(hay)) geo = 'emerging';
        else if (/cac\s*40|france|air\s*liquide|lvmh|total|l'oreal|loreal|sanofi|bnp|axa|vinci|schneider|hermes|danone|orange|engie|safran|airbus|renault|stellantis|michelin|capgemini/.test(hay) || isin.startsWith('FR0000')) geo = 'france';
        else if (/stoxx|euro|europe|dax|etf\s*eu|asml|sap|siemens|novo/.test(hay)) geo = 'europe';
        else if (/gold|or\s|physique|silver|argent|commodit/.test(hay)) geo = 'global';
        else geo = pk.includes('pea') ? 'europe' : 'world_msci';
      }

      if (!cur) {
        if (geo === 'usa') cur = 'USD';
        else if (geo === 'world_msci' || geo === 'emerging' || geo === 'global') cur = 'MULTI';
        else cur = 'EUR';
      }

      if (!sec) {
        if (/tech|nasdaq|qdve|ai|ia|semi|chip|cloud|software|nvda|aapl|msft|googl|meta|asml|sap|capgemini/.test(hay)) sec = 'tech';
        else if (/bank|banque|financ|bnp|axa|allianz|jpm|visa|mastercard/.test(hay)) sec = 'finance';
        else if (/sante|santé|health|pharma|sanofi|novo|lilly|pfizer/.test(hay)) sec = 'sante';
        else if (/energ|oil|total|indus|air\s*liquide|vinci|schneider|safran|airbus|siemens|defense|défense/.test(hay)) sec = 'industrie';
        else if (/immo|scpi|reit|fonci/.test(hay)) sec = 'immobilier';
        else if (/gold|or\s|silver|matiere|matière/.test(hay)) sec = 'matieres';
        else if (/oblig|bond|tresor|trésor|monetaire|monétaire|ester/.test(hay)) sec = 'revenus_fixes';
        else sec = 'diversifie';
      }
    }

    return { geo, cur, sec, isQualified };
  }

  function addWeighted(map, key, val) {
    map[key] = (map[key] || 0) + val;
  }

  function computeRadarAnalysis() {
    const geoMap = {};
    const curMap = {};
    const secMap = {};
    const themeTotals = {};

    let totalValue = 0;
    let totalAssets = 0;
    let qualifiedAssets = 0;
    let terBaseValue = 0;
    let terAnnualCost = 0;
    const unqualifiedCandidates = [];

    const isFoyer = typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive();

    if (typeof state !== 'undefined' && state && state.patrimoine) {
      Object.entries(state.patrimoine).forEach(([pKey, poche]) => {
        if (!poche || !Array.isArray(poche.actifs)) return;
        const isLiqPoche = pKey === 'compte_courant' || pKey === 'livrets' || /livret|courant/i.test(String(poche.nom || ''));
        if (!radarIncludeLiquidity && isLiqPoche) return;
        poche.actifs.forEach(a => {
          if (!a || a.excludeFromPatrimoine || a._foyerPrivateChecking) return;
          const factor = typeof getAssetPatrimoineFactor === 'function' ? getAssetPatrimoineFactor(pKey, a, poche) : (a.coOwned && !isFoyer ? 0.5 : 1);
          const val = (Number(a.actuel) || 0) * factor;
          if (val <= 0.01) return;

          totalValue += val;
          totalAssets++;
          if (a.terPct !== undefined && a.terPct !== null && a.terPct !== '' && !isNaN(Number(a.terPct)) && Number(a.terPct) > 0) {
            terBaseValue += val;
            terAnnualCost += val * (Number(a.terPct) / 100);
          }

          const inf = inferAssetExposure(pKey, poche, a);
          if (inf.isQualified || pKey === 'compte_courant' || pKey === 'livrets') {
            qualifiedAssets++;
          } else {
            unqualifiedCandidates.push({ pocheKey: pKey, pocheNom: poche.nom || pKey, asset: a });
          }

          if (inf.geo === 'world_msci') {
            addWeighted(geoMap, 'États-Unis', val * 0.70);
            addWeighted(geoMap, 'Europe', val * 0.15);
            addWeighted(geoMap, 'Monde / Autres', val * 0.15);
          } else {
            const gLabel = ({
              france: 'France',
              europe: 'Europe',
              usa: 'États-Unis',
              emerging: 'Pays Émergents',
              global: 'Global / Crypto'
            })[inf.geo] || 'Autres';
            addWeighted(geoMap, gLabel, val);
          }

          if (inf.geo === 'world_msci' && inf.cur === 'MULTI') {
            addWeighted(curMap, 'Dollar (USD)', val * 0.70);
            addWeighted(curMap, 'Euro (EUR)', val * 0.15);
            addWeighted(curMap, 'Autres devises', val * 0.15);
          } else {
            const cLabel = ({
              EUR: 'Euro (EUR)',
              USD: 'Dollar (USD)',
              MULTI: 'Multi-devises',
              CRYPTO: 'Crypto-actifs'
            })[inf.cur] || 'Euro (EUR)';
            addWeighted(curMap, cLabel, val);
          }

          const sLabel = ({
            diversifie: 'ETF / Actions diversifiées',
            tech: 'Technologie',
            finance: 'Finance & Banques',
            sante: 'Santé & Pharma',
            industrie: 'Industrie & Énergie',
            immobilier: 'Immobilier',
            liquidites: 'Liquidités & Sécurité',
            revenus_fixes: 'Obligations & Crowdlending',
            crypto: 'Crypto & Web3',
            matieres: 'Or & Matières premières'
          })[inf.sec] || 'Autres';
          addWeighted(secMap, sLabel, val);

          const normKey = normalizeConcentrationKey(a, pKey);
          if (!themeTotals[normKey.id]) {
            themeTotals[normKey.id] = { label: normKey.label, value: 0, envelopes: new Set(), count: 0 };
          }
          themeTotals[normKey.id].value += val;
          themeTotals[normKey.id].envelopes.add(poche.nom || pKey);
          themeTotals[normKey.id].count++;
        });
      });
    }

    try {
      if (radarIncludeImmo && typeof getImmoTotals === 'function') {
        const immo = getImmoTotals(typeof selectedMonth !== 'undefined' ? selectedMonth : '', 'part');
        const immoVal = Math.max(0, Number(immo && immo.valeur) || 0);
        if (immoVal > 0) {
          totalValue += immoVal;
          addWeighted(geoMap, 'France', immoVal);
          addWeighted(curMap, 'Euro (EUR)', immoVal);
          addWeighted(secMap, 'Immobilier', immoVal);
          themeTotals['__immo_physique__'] = {
            label: `Immobilier physique (${immo.count} bien${immo.count > 1 ? 's' : ''})`,
            value: immoVal,
            envelopes: new Set(['Immobilier']),
            count: immo.count
          };
        }
      }
    } catch (e) {}

    const toSortedList = (m) => Object.entries(m)
      .map(([name, value]) => ({ name, value, pct: totalValue > 0 ? (value / totalValue) * 100 : 0 }))
      .filter(x => x.value > 0.5)
      .sort((a, b) => b.value - a.value);

    const geoList = toSortedList(geoMap);
    const curList = toSortedList(curMap);
    const secList = toSortedList(secMap);

    const concentrations = Object.values(themeTotals)
      .map(t => ({
        label: t.label,
        value: t.value,
        pct: totalValue > 0 ? (t.value / totalValue) * 100 : 0,
        envelopes: Array.from(t.envelopes),
        isDuplicate: t.envelopes.size >= 2
      }))
      .sort((a, b) => b.value - a.value);

    const hhi = (list) => list.reduce((s, x) => s + Math.pow(x.pct / 100, 2), 0);
    const avgHhi = totalValue > 0 ? (hhi(geoList) * 0.35 + hhi(curList) * 0.25 + hhi(secList) * 0.40) : 1;
    const score = totalValue > 0 ? Math.max(10, Math.min(98, Math.round((1 - avgHhi) * 112))) : 0;

    const alerts = [];
    const topGeo = geoList[0];
    if (topGeo && topGeo.pct >= 65) {
      alerts.push({ level: 'warn', title: `Forte concentration géographique (${topGeo.name})`, text: `${fmtPct(topGeo.pct)} de votre patrimoine est exposé à la zone ${topGeo.name}.` });
    }
    const usdEntry = curList.find(c => c.name.includes('USD'));
    if (usdEntry && usdEntry.pct >= 50) {
      alerts.push({ level: 'warn', title: `Exposition élevée au Dollar (USD)`, text: `${fmtPct(usdEntry.pct)} de vos actifs subissent le risque de change EUR/USD (y compris via ETF Monde).` });
    }
    const cryptoEntry = secList.find(s => s.name.includes('Crypto'));
    if (cryptoEntry && cryptoEntry.pct >= 20) {
      alerts.push({ level: 'danger', title: `Volatilité Crypto élevée`, text: `Les crypto-actifs représentent ${fmtPct(cryptoEntry.pct)} de votre patrimoine global.` });
    }
    const techEntry = secList.find(s => s.name === 'Technologie');
    if (techEntry && techEntry.pct >= 25) {
      alerts.push({ level: 'warn', title: `Sur-exposition Technologie`, text: `${fmtPct(techEntry.pct)} concentrés sur le secteur Tech (hors part Tech incluse dans le MSCI World).` });
    }
    concentrations.filter(c => c.isDuplicate).slice(0, 2).forEach(dup => {
      alerts.push({
        level: 'info',
        title: `Doublon détecté : ${dup.label}`,
        text: `Présent sur ${dup.envelopes.length} enveloppes (${dup.envelopes.join(' + ')}) pour ${fmtPct(dup.pct)} du patrimoine.`
      });
    });

    if (alerts.length === 0 && totalValue > 0) {
      alerts.push({ level: 'ok', title: 'Exposition bien équilibrée', text: 'Aucune sur-concentration critique détectée entre vos zones géographiques, devises et secteurs.' });
    }

    return {
      totalValue,
      totalAssets,
      qualifiedAssets,
      unqualifiedCandidates,
      geoList,
      curList,
      secList,
      concentrations: concentrations.slice(0, 6),
      score,
      alerts,
      terBaseValue,
      terAnnualCost,
      terWeightedPct: terBaseValue > 0 ? (terAnnualCost / terBaseValue) * 100 : 0
    };
  }

  function normalizeConcentrationKey(asset, pKey) {
    const raw = String(asset.nom || '').trim();
    const low = raw.toLowerCase();
    const tick = String(asset.ticker || '').toUpperCase().replace(/\.[A-Z]+$/, '');
    if (/msci\s*world|cw8|wpea|ewld|iwda/.test(low + ' ' + tick.toLowerCase())) {
      return { id: 'theme_msci_world', label: 'ETF MSCI World' };
    }
    if (/s&p\s*500|sp500|ese|pe500|sp5/.test(low + ' ' + tick.toLowerCase()) && !/tech/.test(low)) {
      return { id: 'theme_sp500', label: 'ETF S&P 500' };
    }
    if (/nasdaq|s&p\s*500\s*tech|qdve|ust/.test(low + ' ' + tick.toLowerCase())) {
      return { id: 'theme_us_tech', label: 'ETF Tech US / Nasdaq' };
    }
    if (/bitcoin|\bbtc\b/.test(low + ' ' + tick.toLowerCase())) {
      return { id: 'theme_btc', label: 'Bitcoin (BTC)' };
    }
    if (/ethereum|\beth\b/.test(low + ' ' + tick.toLowerCase())) {
      return { id: 'theme_eth', label: 'Ethereum (ETH)' };
    }
    return { id: `${pKey}_${low.slice(0, 24)}`, label: raw || tick || 'Actif' };
  }

  window.pfRadarEnrichWithAI = async function () {
    if (radarAiBusy) return;
    if (typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive()) {
      if (typeof showToast === 'function') showToast('🔒 Passez sur votre profil personnel pour enrichir vos actifs via IA.', 'info');
      return;
    }
    const apiKey = (typeof state !== 'undefined' && state && state.meta && state.meta.geminiApiKey)
      ? String(state.meta.geminiApiKey).trim()
      : (localStorage.getItem('patriflow_gemini_api_key') || '').trim();

    if (!apiKey) {
      if (typeof showToast === 'function') showToast('🔑 Configurez votre clé API Gemini dans Import IA pour lancer l\'analyse automatique.', 'info');
      return;
    }

    const analysis = computeRadarAnalysis();
    const targets = analysis.unqualifiedCandidates.slice(0, 35);
    if (!targets.length) {
      if (typeof showToast === 'function') showToast('✓ Tous vos actifs sont déjà qualifiés !', 'success');
      return;
    }

    radarAiBusy = true;
    window.renderRadarExposureView();

    const listStr = targets.map(t =>
      `- id="${t.asset.id}" | env="${t.pocheNom}" | nom="${t.asset.nom}" | ticker="${t.asset.ticker || ''}" | isin="${t.asset.isin || ''}"`
    ).join('\n');

    const prompt = [
      'Tu es un analyste financier expert des ETF, actions et placements français.',
      'Pour chaque actif ci-dessous, indique son exposition géographique, sa devise réelle sous-jacente, son secteur dominant et son TER annuel estimé (%).',
      'Valeurs autorisées :',
      '- expoGeo : "france" | "europe" | "usa" | "world_msci" | "emerging" | "global"',
      '- expoCurrency : "EUR" | "USD" | "MULTI" | "CRYPTO"',
      '- expoSector : "diversifie" | "tech" | "finance" | "sante" | "industrie" | "immobilier" | "liquidites" | "revenus_fixes" | "crypto" | "matieres"',
      '- terPct : nombre décimal (ex: 0.15) ou null si action/crypto sans frais de gestion.',
      '',
      'ACTIFS :',
      listStr,
      '',
      'Réponds UNIQUEMENT par un JSON valide : {"items":[{"id":"...","expoGeo":"...","expoCurrency":"...","expoSector":"...","terPct":0.15}]}'
    ].join('\n');

    const models = ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite'];
    let parsed = null;

    try {
      for (const m of models) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`;
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
            })
          });
          if (!res.ok) continue;
          const data = await res.json();
          const txt = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts
            ? data.candidates[0].content.parts.map(p => p.text || '').join('')
            : '';
          const match = txt.match(/\{[\s\S]*\}/);
          if (match) {
            parsed = JSON.parse(match[0]);
            break;
          }
        } catch (e) {}
      }

      if (!parsed || !Array.isArray(parsed.items)) {
        throw new Error('Réponse Gemini invalide');
      }

      let updated = 0;
      parsed.items.forEach(item => {
        if (!item || !item.id) return;
        const found = targets.find(t => String(t.asset.id) === String(item.id));
        if (!found) return;
        const a = found.asset;
        if (GEO_OPTIONS.some(g => g.id && g.id === item.expoGeo)) a.expoGeo = item.expoGeo;
        if (CURRENCY_OPTIONS.some(c => c.id && c.id === item.expoCurrency)) a.expoCurrency = item.expoCurrency;
        if (SECTOR_OPTIONS.some(s => s.id && s.id === item.expoSector)) a.expoSector = item.expoSector;
        if (item.terPct !== null && item.terPct !== undefined && !isNaN(Number(item.terPct))) {
          a.terPct = Number(Number(item.terPct).toFixed(2));
        }
        a.expoSource = 'ai';
        updated++;
      });

      if (updated > 0 && typeof saveState === 'function') saveState();
      if (typeof playFX === 'function') playFX('success');
      if (typeof showToast === 'function') showToast(`✨ ${updated} actif${updated > 1 ? 's' : ''} qualifié${updated > 1 ? 's' : ''} par Gemini IA !`, 'success');
    } catch (err) {
      if (typeof showToast === 'function') showToast('⚠️ Analyse IA impossible pour le moment (' + (err.message || 'erreur réseau') + ').', 'error');
    } finally {
      radarAiBusy = false;
      window.renderRadarExposureView();
    }
  };

  window.pfSetRadarTab = function (tab) {
    activeRadarTab = (tab === 'currency' || tab === 'sector' || tab === 'fees') ? tab : 'geo';
    window.renderRadarExposureView();
  };

  window.pfRadarToggleFilter = function (kind) {
    if (kind === 'immo') radarIncludeImmo = !radarIncludeImmo;
    if (kind === 'liquidity') radarIncludeLiquidity = !radarIncludeLiquidity;
    if (typeof playFX === 'function') playFX('tab');
    window.renderRadarExposureView();
  };

  window.pfRadarOpenAsset = function (pocheKey, assetId) {
    if (typeof state === 'undefined' || !state || !state.patrimoine || !state.patrimoine[pocheKey]) return;
    const asset = (state.patrimoine[pocheKey].actifs || []).find(a => String(a.id) === String(assetId));
    if (asset && typeof openAssetModal === 'function') {
      openAssetModal(pocheKey, asset);
    }
  };

  function renderRadarChart(list) {
    const el = document.getElementById('pf-radar-bar-chart');
    if (!el || typeof echarts === 'undefined') return;
    if (radarChartInstance) {
      try { radarChartInstance.dispose(); } catch (e) {}
      radarChartInstance = null;
    }
    radarChartInstance = echarts.init(el);

    const isDark = document.documentElement.classList.contains('dark') || document.documentElement.classList.contains('fairground');
    const txtColor = isDark ? '#CBD5E1' : '#334155';
    const isPriv = Boolean(typeof state !== 'undefined' && state && state.meta && state.meta.privacyMode);
    const palette = ['#3B82F6', '#10B981', '#8B5CF6', '#F59E0B', '#EC4899', '#06B6D4', '#EF4444', '#6366F1'];

    const top = list.slice(0, 7).reverse();

    radarChartInstance.setOption({
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: isDark ? 'rgba(15,23,42,0.94)' : 'rgba(255,255,255,0.96)',
        borderColor: isDark ? '#334155' : '#E2E8F0',
        textStyle: { color: isDark ? '#F8FAFC' : '#0F172A', fontSize: 12 },
        formatter: (params) => {
          const p = params && params[0];
          if (!p) return '';
          const item = top[p.dataIndex];
          const valStr = isPriv ? '••• €' : fmtEur(item.value);
          return `<strong>${escR(item.name)}</strong><br/>${fmtPct(item.pct)} · ${valStr}`;
        }
      },
      grid: { top: 8, left: 10, right: 48, bottom: 8, containLabel: true },
      xAxis: {
        type: 'value',
        max: (v) => Math.min(100, Math.max(20, Math.ceil(v.max / 10) * 10)),
        axisLabel: { show: false },
        splitLine: { show: false }
      },
      yAxis: {
        type: 'category',
        data: top.map(x => x.name),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: txtColor, fontSize: 11, fontWeight: 700 }
      },
      series: [{
        type: 'bar',
        barWidth: 16,
        data: top.map((x, idx) => ({
          value: Number(x.pct.toFixed(1)),
          itemStyle: {
            color: palette[(top.length - 1 - idx) % palette.length],
            borderRadius: [0, 8, 8, 0]
          }
        })),
        label: {
          show: true,
          position: 'right',
          color: txtColor,
          fontSize: 11,
          fontWeight: 800,
          formatter: (p) => `${String(p.value).replace('.', ',')} %`
        }
      }]
    });

    if (typeof echartsInstances !== 'undefined') {
      echartsInstances.radarExposure = radarChartInstance;
    }
  }

  window.renderRadarExposureView = function () {
    const container = document.getElementById('analyses-radar-panel');
    if (!container) return;

    const data = computeRadarAnalysis();
    const activeList = activeRadarTab === 'currency'
      ? data.curList
      : (activeRadarTab === 'sector' ? data.secList : data.geoList);

    const scoreColor = data.score >= 70 ? 'text-emerald-500' : (data.score >= 45 ? 'text-amber-500' : 'text-rose-500');
    const scoreLabel = data.score >= 70 ? 'Bien diversifié' : (data.score >= 45 ? 'Diversification moyenne' : 'Forte concentration');

    const alertsHtml = data.alerts.map(a => {
      const cls = a.level === 'danger'
        ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'
        : (a.level === 'warn'
          ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
          : (a.level === 'info'
            ? 'bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300'
            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'));
      const ico = a.level === 'danger' ? '🚨' : (a.level === 'warn' ? '⚠️' : (a.level === 'info' ? '🔁' : '✅'));
      return `
        <div class="p-3 rounded-xl border ${cls} flex items-start gap-2.5">
          <span class="text-sm leading-none mt-0.5 shrink-0">${ico}</span>
          <div class="min-w-0">
            <div class="text-xs font-extrabold">${escR(a.title)}</div>
            <div class="text-[11px] opacity-90 leading-snug mt-0.5">${escR(a.text)}</div>
          </div>
        </div>
      `;
    }).join('');

    const concHtml = data.concentrations.length > 0
      ? data.concentrations.map((c, idx) => `
          <div class="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/65 border border-slate-200/60 dark:border-slate-700/60">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-6 h-6 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[11px] font-extrabold flex items-center justify-center shrink-0">${idx + 1}</span>
              <div class="min-w-0">
                <div class="text-xs font-extrabold truncate flex items-center gap-1.5">
                  <span class="truncate">${escR(c.label)}</span>
                  ${c.isDuplicate ? '<span class="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-sky-500/15 text-sky-600 dark:text-sky-300 shrink-0">Multi-env.</span>' : ''}
                </div>
                <div class="text-[10px] text-slate-500 dark:text-slate-400 truncate">${escR(c.envelopes.join(' · '))}</div>
              </div>
            </div>
            <div class="text-right shrink-0">
              <div class="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">${fmtPct(c.pct)}</div>
              <div class="text-[10px] text-slate-500 dark:text-slate-400 pf-secret">${fmtEur(c.value)}</div>
            </div>
          </div>
        `).join('')
      : `<div class="text-xs text-slate-500 dark:text-slate-400">Ajoutez des actifs pour afficher vos concentrations.</div>`;

    const unqCount = data.unqualifiedCandidates.length;
    const unqChipsHtml = unqCount > 0
      ? `<div class="flex flex-wrap gap-1.5 pt-1">${data.unqualifiedCandidates.slice(0, 8).map(u => `
          <button type="button" onclick="window.pfRadarOpenAsset('${escR(u.pocheKey)}', '${escR(u.asset.id)}')"
            class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-500/15 text-[10.5px] font-bold text-slate-700 dark:text-slate-200 transition active:scale-95">
            <span class="truncate max-w-[140px]">${escR(u.asset.nom)}</span>
            <span class="opacity-60">›</span>
          </button>
        `).join('')}${unqCount > 8 ? `<span class="text-[10px] font-bold text-slate-400 self-center">+${unqCount - 8} autres</span>` : ''}</div>`
      : '';
    const terRowHtml = data.terAnnualCost > 0.5
      ? `<button type="button" onclick="window.pfSetRadarTab('fees')" class="w-full flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60 hover:opacity-85 transition text-left">
           <span>💸 Frais ETF estimés (TER ${data.terWeightedPct.toFixed(2).replace('.', ',')} %)</span>
           <strong class="text-amber-600 dark:text-amber-400 pf-secret">~${fmtEur(data.terAnnualCost)}/an · Audit →</strong>
         </button>`
      : `<button type="button" onclick="window.pfSetRadarTab('fees')" class="w-full flex items-center justify-between text-[11px] text-amber-600 dark:text-amber-400 pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60 font-bold hover:opacity-85 transition text-left">
           <span>💸 Audit Frais Cachés &amp; Érosion (TER)</span>
           <span>Ouvrir →</span>
         </button>`;

    container.innerHTML = `
      <!-- Filtres rapides Radar (Immo & Liquidités) -->
      <div class="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Périmètre analysé</span>
        <div class="inline-flex items-center gap-1.5">
          <button type="button" onclick="window.pfRadarToggleFilter('immo')"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition active:scale-95 ${radarIncludeImmo ? 'bg-orange-500/15 border-orange-500/40 text-orange-600 dark:text-orange-300' : 'bg-white/75 dark:bg-slate-800/80 border-slate-200/80 dark:border-slate-700 text-slate-500'}">
            <span>🏠 Immo</span>
            <span class="w-2 h-2 rounded-full ${radarIncludeImmo ? 'bg-orange-500' : 'bg-slate-300 dark:bg-slate-600'}"></span>
          </button>
          <button type="button" onclick="window.pfRadarToggleFilter('liquidity')"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition active:scale-95 ${radarIncludeLiquidity ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300' : 'bg-white/75 dark:bg-slate-800/80 border-slate-200/80 dark:border-slate-700 text-slate-500'}">
            <span>🛡️ Livrets &amp; Cash</span>
            <span class="w-2 h-2 rounded-full ${radarIncludeLiquidity ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}"></span>
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="pf-card p-5 lg:col-span-4 flex flex-col justify-between gap-3">
          <div class="flex items-center justify-between">
            <div>
              <div class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Score Diversification</div>
              <div class="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">${scoreLabel}</div>
            </div>
            <span class="text-3xl font-display font-extrabold ${scoreColor}">${data.score}<span class="text-sm text-slate-400 font-bold">/100</span></span>
          </div>
          <div class="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div class="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-500" style="width:${data.score}%"></div>
          </div>
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Patrimoine analysé</span>
              <strong class="pf-secret">${fmtEur(data.totalValue)}</strong>
            </div>
            ${terRowHtml}
          </div>
        </div>

        <div class="pf-card p-5 lg:col-span-8 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-display font-extrabold">📡 Alertes de sur-exposition &amp; doublons</h3>
            <span class="text-[10.5px] font-bold text-slate-400">${data.alerts.length} point${data.alerts.length > 1 ? 's' : ''}</span>
          </div>
          <div class="space-y-2">${alertsHtml}</div>
        </div>
      </div>

      <div class="pf-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-base font-display font-extrabold">Exposition réelle consolidée</h3>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">Croise toutes vos enveloppes (y compris décomposition MSCI World 70 % US &amp; Immobilier)</p>
          </div>
          <div class="inline-flex items-center gap-0.5 sm:gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] sm:text-xs font-extrabold overflow-x-auto max-w-full no-scrollbar">
            <button type="button" onclick="window.pfSetRadarTab('geo')" class="px-2 sm:px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition ${activeRadarTab === 'geo' ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-xs' : 'text-slate-500'}">🌍 Géo</button>
            <button type="button" onclick="window.pfSetRadarTab('currency')" class="px-2 sm:px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition ${activeRadarTab === 'currency' ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-xs' : 'text-slate-500'}">💱 Devises</button>
            <button type="button" onclick="window.pfSetRadarTab('sector')" class="px-2 sm:px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition ${activeRadarTab === 'sector' ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-xs' : 'text-slate-500'}">🏭 Secteurs</button>
            <button type="button" onclick="window.pfSetRadarTab('fees')" class="px-2 sm:px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition ${activeRadarTab === 'fees' ? 'bg-white dark:bg-slate-900 text-amber-600 shadow-xs' : 'text-slate-500'}">💸 Frais<span class="hidden sm:inline"> &amp; Érosion</span></button>
          </div>
        </div>

        ${activeRadarTab === 'fees' && typeof window.pfBuildFeeErosionHtml === 'function'
          ? window.pfBuildFeeErosionHtml(radarIncludeLiquidity)
          : '<div id="pf-radar-bar-chart" class="w-full h-56 sm:h-64"></div>'
        }
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="pf-card p-5 lg:col-span-7 space-y-3">
          <div>
            <h3 class="text-sm font-display font-extrabold">🎯 Top concentrations réelles</h3>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">Lignes et indices cumulés à travers toutes vos enveloppes</p>
          </div>
          <div class="space-y-2">${concHtml}</div>
        </div>

        <div class="pf-card p-5 lg:col-span-5 flex flex-col justify-between gap-4 border border-indigo-500/25">
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-sm font-display font-extrabold">✨ Précision des expositions</h3>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${unqCount === 0 ? 'bg-emerald-500/15 text-emerald-600' : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'}">${data.qualifiedAssets}/${data.totalAssets} qualifiés</span>
            </div>
            <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              ${unqCount === 0
                ? 'Tous vos actifs financiers sont qualifiés (manuellement, par IA ou automatiquement pour vos livrets).'
                : `${unqCount} actif${unqCount > 1 ? 's sont estimés' : ' est estimé'} localement à partir de ${unqCount > 1 ? 'leur' : 'son'} nom. Touchez un actif ou lancez Gemini IA pour affiner en 1 clic.`
              }
            </p>
            ${unqChipsHtml}
          </div>

          <button type="button" ${radarAiBusy || unqCount === 0 ? 'disabled' : ''} onclick="window.pfRadarEnrichWithAI()"
            class="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-extrabold shadow-sm active:scale-[0.98] disabled:opacity-50 transition flex items-center justify-center gap-2">
            <span>${radarAiBusy ? '⏳ Analyse Gemini en cours…' : (unqCount === 0 ? '✓ Portefeuille 100 % qualifié' : `✨ Affiner ${unqCount} actif${unqCount > 1 ? 's' : ''} via IA`)}</span>
          </button>
        </div>
      </div>
    `;

    if (typeof lucide !== 'undefined') lucide.createIcons();
    requestAnimationFrame(() => {
      if (activeRadarTab === 'fees' && typeof window.pfRenderFeeErosionChart === 'function') {
        window.pfRenderFeeErosionChart(radarIncludeLiquidity);
      } else {
        renderRadarChart(activeList);
      }
    });
  };
})();
