/* ============================================================================
 * PatriFlow v14.2.3 — Module Import Gemini (Budget & Patrimoine · Asynchrone)
 * - Clé API stockée dans le profil utilisateur (state.meta.geminiApiKey -> JSON)
 * - Détection automatique des modèles Flash actifs sur la clé (zéro obsolescence)
 * - Mode Asynchrone : la modale se ferme pendant l'analyse, un bandeau flottant
 *   s'affiche en haut, puis la modale se rouvre automatiquement sur la validation
 *   quel que soit l'onglet actif !
 * - Support complet :
 *     1. BUDGET : captures bancaires -> Opérations + Solde Compte courant
 *     2. PATRIMOINE : captures Trade Republic, Maclear, Crypto, Livrets...
 *        -> Mise à jour intelligente des actifs existants ou création
 * ============================================================================ */
(function () {
  'use strict';

  const GEMINI_KEY_STORAGE = 'patriflow_gemini_api_key_v1';
  const GEMINI_MODEL_STORAGE = 'patriflow_gemini_model_v1';
  const DEFAULT_MODEL = 'auto';
  const STATIC_FALLBACK_MODELS = [
    'gemini-flash-latest',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-3.0-flash',
    'gemini-3.0-flash-preview'
  ];

  let giMode = 'budget';        // 'budget' | 'patrimoine'
  let giActiveTab = 'direct';   // 'direct' | 'bridge'
  let giTargetPoche = 'auto';   // 'auto' | pocheKey (for patrimoine mode)
  let giTargetAccount = null;   // null | { pocheKey, assetId } (for specific checking/liquidity account)
  let giSelectedImages = [];    // [{ id, name, mimeType, base64, previewUrl }]
  let giPendingRows = [];       // Budget rows
  let giPendingAssets = [];     // Patrimoine rows
  let giDetectedBalance = null; // number | null (Budget)
  let giDetectedBalanceNote = '';
  let giApplyBalance = false;
  let giStep = 'input';         // 'input' | 'review'
  let giBusy = false;
  let giDiscoveredModels = null;

  // Async background state
  let giAbortController = null;
  let giBannerTimer = null;
  let giLastDurationMs = 0;
  let giLastModel = '';
  let pfAiActiveJob = null;
  let giStartedAt = 0;
  let giJobMode = 'budget';
  let giJobImgCount = 0;

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normStr(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  // --- Clé API : stockée dans le JSON profil (state.meta.geminiApiKey) + repli localStorage ---
  function getApiKey() {
    const fromState = (typeof state !== 'undefined' && state && state.meta && typeof state.meta.geminiApiKey === 'string')
      ? state.meta.geminiApiKey.trim()
      : '';
    if (fromState) return fromState;
    try {
      const legacy = (localStorage.getItem(GEMINI_KEY_STORAGE) || '').trim();
      if (legacy && typeof state !== 'undefined' && state && state.meta) {
        state.meta.geminiApiKey = legacy;
        if (typeof saveState === 'function') saveState();
      }
      return legacy;
    } catch (_) {
      return '';
    }
  }

  function saveApiKey(key) {
    const clean = String(key || '').trim();
    if (typeof state !== 'undefined' && state && state.meta) {
      state.meta.geminiApiKey = clean;
      if (typeof saveState === 'function') saveState();
    }
    try {
      if (clean) localStorage.setItem(GEMINI_KEY_STORAGE, clean);
      else localStorage.removeItem(GEMINI_KEY_STORAGE);
    } catch (_) {}
    giDiscoveredModels = null;
  }

  function getSelectedModel() {
    const fromState = (typeof state !== 'undefined' && state && state.meta && typeof state.meta.geminiModel === 'string')
      ? state.meta.geminiModel.trim()
      : '';
    if (fromState) return fromState;
    try {
      const m = (localStorage.getItem(GEMINI_MODEL_STORAGE) || '').trim();
      return m || DEFAULT_MODEL;
    } catch (_) {
      return DEFAULT_MODEL;
    }
  }

  function saveSelectedModel(m) {
    const clean = String(m || DEFAULT_MODEL).trim();
    if (typeof state !== 'undefined' && state && state.meta) {
      state.meta.geminiModel = clean;
      if (typeof saveState === 'function') saveState();
    }
    try { localStorage.setItem(GEMINI_MODEL_STORAGE, clean); } catch (_) {}
  }

  // --- Bandeau flottant asynchrone en haut de l'écran ---
  function ensureAsyncBanner() {
    let el = document.getElementById('pf-gi-async-banner');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'pf-gi-async-banner';
    el.className = 'pf-gi-async-banner hidden';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = `
      <div class="pf-gi-async-inner">
        <span class="pf-gi-spinner"></span>
        <div class="min-w-0 flex-1">
          <div id="pf-gi-async-title" class="text-xs font-extrabold truncate">✨ Analyse IA en cours...</div>
          <div id="pf-gi-async-sub" class="text-[10.5px] opacity-80 truncate">Vous pouvez continuer à naviguer librement</div>
        </div>
        <span id="pf-gi-async-timer" class="text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-full bg-white/15 shrink-0">0:00</span>
        <button type="button" onclick="window._pfGiCancelAsync()" class="pf-gi-async-cancel" title="Annuler l'analyse">✕</button>
      </div>
    `;
    document.body.appendChild(el);
    return el;
  }

  function formatAiDuration(ms) {
    const val = Math.max(0, Number(ms) || 0);
    if (val < 1000) return '< 1 s';
    if (val < 10000) return `${(val / 1000).toFixed(1).replace('.', ',')} s`;
    const totalSec = Math.round(val / 1000);
    if (totalSec < 60) return `${totalSec} s`;
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return s > 0 ? `${m} min ${String(s).padStart(2, '0')} s` : `${m} min`;
  }

  function startSharedAsyncJob(title, sub, onCancel) {
    const el = ensureAsyncBanner();
    const startedAt = Date.now();
    giStartedAt = startedAt;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    pfAiActiveJob = {
      title: String(title || '✨ Analyse IA en cours…'),
      startedAt,
      controller,
      onCancel: typeof onCancel === 'function' ? onCancel : null
    };

    const titleEl = document.getElementById('pf-gi-async-title');
    const subEl = document.getElementById('pf-gi-async-sub');
    const timerEl = document.getElementById('pf-gi-async-timer');
    if (titleEl) titleEl.textContent = pfAiActiveJob.title;
    if (subEl) subEl.textContent = sub || 'La fenêtre se rouvrira automatiquement dès que c’est prêt';
    if (timerEl) timerEl.textContent = '0:00';

    el.classList.remove('hidden');
    requestAnimationFrame(() => el.classList.add('is-visible'));

    if (giBannerTimer) clearInterval(giBannerTimer);
    giBannerTimer = setInterval(() => {
      if (!pfAiActiveJob) return;
      const secs = Math.floor((Date.now() - pfAiActiveJob.startedAt) / 1000);
      const m = Math.floor(secs / 60);
      const s = String(secs % 60).padStart(2, '0');
      const tEl = document.getElementById('pf-gi-async-timer');
      if (tEl) tEl.textContent = `${m}:${s}`;
    }, 500);

    return {
      signal: controller ? controller.signal : undefined,
      startedAt
    };
  }

  function stopSharedAsyncJob() {
    const elapsedMs = pfAiActiveJob ? Math.max(0, Date.now() - pfAiActiveJob.startedAt) : 0;
    pfAiActiveJob = null;
    if (giBannerTimer) {
      clearInterval(giBannerTimer);
      giBannerTimer = null;
    }
    const el = document.getElementById('pf-gi-async-banner');
    if (el) {
      el.classList.remove('is-visible');
      setTimeout(() => {
        if (!pfAiActiveJob && !giBusy) el.classList.add('hidden');
      }, 220);
    }
    return elapsedMs;
  }

  window.pfAiAsync = {
    isBusy: () => Boolean(pfAiActiveJob || giBusy),
    currentLabel: () => (pfAiActiveJob && pfAiActiveJob.title) ? pfAiActiveJob.title : 'Analyse IA en cours',
    start: startSharedAsyncJob,
    stop: stopSharedAsyncJob,
    formatDuration: formatAiDuration,
    renderChronoBadge: (ms, model) => {
      if (!ms || !(Number(ms) > 0)) return '';
      const tip = model ? ` title="Temps de réponse Gemini (${escHtml(model)})"` : ' title="Temps de réponse Gemini"';
      return `<span class="pf-ai-chrono-badge"${tip}>⏱️ ${escHtml(formatAiDuration(ms))}</span>`;
    }
  };

  function showAsyncBanner(modeLabel, imgCount) {
    return startSharedAsyncJob(
      `✨ Analyse IA en cours (${modeLabel} · ${imgCount} capture${imgCount > 1 ? 's' : ''})`,
      'La fenêtre se rouvrira automatiquement dès que c’est prêt',
      () => {
        giBusy = false;
        giAbortController = null;
      }
    );
  }

  function hideAsyncBanner() {
    return stopSharedAsyncJob();
  }

  // --- Découverte dynamique des modèles disponibles pour cette clé API ---
  async function discoverAvailableModels(apiKey, signal) {
    if (Array.isArray(giDiscoveredModels) && giDiscoveredModels.length > 0) {
      return giDiscoveredModels;
    }
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, { signal });
      if (!res.ok) return [];
      const data = await res.json().catch(() => ({}));
      const list = Array.isArray(data.models) ? data.models : [];

      const usable = list
        .filter(m => {
          if (!m || !m.name) return false;
          const methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
          if (!methods.includes('generateContent')) return false;
          const id = m.name.replace(/^models\//, '').toLowerCase();
          if (!id.includes('gemini')) return false;
          if (/embedding|imagen|veo|tts|audio|live|aqa|bisociat|robotics|computer-use/i.test(id)) return false;
          return true;
        })
        .map(m => m.name.replace(/^models\//, ''));

      function scoreModel(id) {
        const low = id.toLowerCase();
        let score = 0;
        if (low.includes('flash')) score += 1000;
        if (low.includes('lite')) score += 15; // Flash-Lite est très rapide pour l'OCR bancaire
        if (low.includes('exp') || low.includes('preview')) score -= 15;
        if (low.includes('latest')) score += 20;
        const ver = low.match(/gemini-(\d+)(?:\.(\d+))?/);
        if (ver) {
          score += Number(ver[1] || 0) * 100 + Number(ver[2] || 0) * 10;
        }
        return score;
      }

      usable.sort((a, b) => scoreModel(b) - scoreModel(a));
      giDiscoveredModels = usable;
      return usable;
    } catch (_) {
      return [];
    }
  }

  // --- Contexte Budget ---
  function getBudgetContext() {
    const b = (typeof state !== 'undefined' && state && state.budget) ? state.budget : {};
    const revCats = Array.isArray(b.categoriesRevenus) && b.categoriesRevenus.length
      ? b.categoriesRevenus
      : ['Salaire', 'Cash-flow immo', 'Crowdlending', 'Virements / Autres'];
    const depCats = Array.isArray(b.categoriesDepenses) && b.categoriesDepenses.length
      ? b.categoriesDepenses
      : ['Loyer & Charges', 'Courses', 'Shopping', 'Abonnements', 'Transport', 'Loisirs & Sorties', 'Santé', 'Épargne', 'Autres'];
    const passiveCats = Array.isArray(b.passiveCategories) ? b.passiveCategories : [];
    let txs = Array.isArray(b.transactions) ? b.transactions : [];
    if (giTargetAccount && typeof findAssetByKeys === 'function') {
      const found = findAssetByKeys(giTargetAccount.pocheKey, giTargetAccount.assetId);
      if (found && found.asset) {
        const mbSlot = (typeof window.pfMultiBudgetGetSlotForAccount === 'function')
          ? window.pfMultiBudgetGetSlotForAccount(giTargetAccount.pocheKey, found.asset)
          : null;
        if (mbSlot) {
          txs = Array.isArray(mbSlot.transactions) ? mbSlot.transactions : [];
          if (Array.isArray(mbSlot.categoriesRevenus) && mbSlot.categoriesRevenus.length) revCats.splice(0, revCats.length, ...mbSlot.categoriesRevenus);
          if (Array.isArray(mbSlot.categoriesDepenses) && mbSlot.categoriesDepenses.length) depCats.splice(0, depCats.length, ...mbSlot.categoriesDepenses);
        } else {
          txs = Array.isArray(found.asset.operations) ? found.asset.operations : [];
        }
      }
    }
    const curMonth = (typeof selectedMonth === 'string' && /^\d{4}-\d{2}$/.test(selectedMonth))
      ? selectedMonth
      : new Date().toISOString().slice(0, 7);

    const recent = [...txs]
      .sort((a, z) => String(z.date || '').localeCompare(String(a.date || '')) || Number(z.id || 0) - Number(a.id || 0))
      .slice(0, 18)
      .map(t => `${t.date} | ${t.type} | ${Number(t.montant || 0).toFixed(2)}€ | ${t.categorie} | ${t.note || ''}`);

    return { revCats, depCats, passiveCats, txs, curMonth, recent };
  }

  // --- Contexte Patrimoine ---
  function getPatrimoineContext() {
    const pat = (typeof state !== 'undefined' && state && state.patrimoine) ? state.patrimoine : {};
    const keys = (typeof getOrderedPocheKeys === 'function')
      ? getOrderedPocheKeys(pat)
      : Object.keys(pat);

    const poches = keys
      .filter(k => pat[k])
      .map(k => ({
        key: k,
        nom: pat[k].nom || k,
        typeMarche: pat[k].typeMarche || 'manuel',
        actifs: Array.isArray(pat[k].actifs) ? pat[k].actifs : []
      }));

    return { poches };
  }

  function buildBudgetPrompt(forBridge) {
    const ctx = getBudgetContext();
    const year = ctx.curMonth.slice(0, 4);
    const recentBlock = ctx.recent.length
      ? ctx.recent.join('\n')
      : '(Aucune opération enregistrée pour le moment)';

    const intro = forBridge
      ? `Tu es mon assistant PatriFlow. Je vais t'envoyer une ou plusieurs captures d'écran de mon application bancaire.\nExtrais uniquement les nouvelles opérations visibles et réponds UNIQUEMENT par un bloc JSON valide (sans texte inutile autour) au format exact ci-dessous.`
      : `Tu es un extracteur de relevés bancaires pour l'application PatriFlow.\nAnalyse les captures d'écran bancaires fournies et renvoie UNIQUEMENT un objet JSON valide au format exact demandé.`;

    return `${intro}

CONTEXTE DE MON BUDGET :
- Mois de référence : ${ctx.curMonth} (Année par défaut si absente : ${year})
- Catégories de REVENUS autorisées : ${JSON.stringify(ctx.revCats)}
- Catégories de DÉPENSES autorisées : ${JSON.stringify(ctx.depCats)}
- Dernières opérations déjà enregistrées (pour éviter les doublons si tu les vois) :
${recentBlock}

RÈGLES STRICTES :
1. "date" au format "YYYY-MM-DD".
2. "type" doit être exactement "depense", "revenu" ou "epargne" (utilise "epargne" pour un virement vers PEA, CTO, Livret, Crypto, etc., avec categorie "Épargne").
3. "montant" doit toujours être un nombre POSITIF (ex: 47.00, jamais -47.00).
4. "categorie" DOIT appartenir exactement aux listes autorisées ci-dessus (choisis la plus logique).
5. "depenseTag" (pour les dépenses) : "fixe", "variable" ou "exceptionnelle".
6. "isNeutral" : false par défaut (mets true uniquement si c'est un remboursement interne évident qui annule une dépense).
7. Dédoublonne les opérations qui apparaissent sur plusieurs captures qui se chevauchent.
8. Si le solde actuel du compte (ou solde incluant les opérations carte en cours) est visible en haut d'une capture, renseigne-le dans "soldeCompteCourant" (nombre positif ou négatif, sinon null).
9. Si la photo est un TICKET DE CAISSE ou une FACTURE unique, extrais une seule opération (date du ticket, montant total TTC, nom de l'enseigne en "note", catégorie adaptée, et soldeCompteCourant: null).

FORMAT JSON ATTENDU :
{
  "soldeCompteCourant": 1528.58,
  "soldeNote": "Solde incluant opérations carte en cours",
  "transactions": [
    {
      "date": "${ctx.curMonth}-05",
      "type": "depense",
      "categorie": "Shopping",
      "montant": 47.00,
      "note": "Fnac Orléans",
      "depenseTag": "variable",
      "isNeutral": false
    }
  ]
}`;
  }

  function buildPatrimoinePrompt(forBridge) {
    const pCtx = getPatrimoineContext();
    const pochesSummary = pCtx.poches.map(p => {
      const assetsStr = p.actifs.length
        ? p.actifs.map(a => `${a.nom} (actuel: ${Number(a.actuel || 0).toFixed(2)}€, investi: ${Number(a.investi || 0).toFixed(2)}€)`).join(' ; ')
        : '(vide)';
      return `- "${p.key}" (${p.nom}) : ${assetsStr}`;
    }).join('\n');

    const targetHint = (giTargetPoche && giTargetPoche !== 'auto')
      ? `ENVELOPPE CIBLE IMPOSÉE PAR L'UTILISATEUR : "${giTargetPoche}". Place tous les actifs extraits dans "pocheKey": "${giTargetPoche}".`
      : `Choisis automatiquement la bonne "pocheKey" parmi celles existantes ci-dessous (ex: Trade Republic PEA -> "pea", CTO -> "cto", Maclear / Loanch / PeerBerry / Mintos -> "crowdlending", Bitcoin / Solana -> "crypto", Livret A / LDDS -> "livrets").`;

    const intro = forBridge
      ? `Tu es mon assistant PatriFlow. Je vais t'envoyer une ou plusieurs captures d'écran de mes courtiers ou plateformes d'investissement (Trade Republic, Maclear, Boursorama, Crypto, Livrets...).\nExtrais la valeur actuelle de chaque position ou plateforme et réponds UNIQUEMENT par un bloc JSON valide au format exact ci-dessous.`
      : `Tu es un extracteur de portefeuille patrimonial pour PatriFlow.\nAnalyse les captures d'écran de courtier / plateforme d'investissement (ex: Trade Republic, Maclear, crypto, livrets) et renvoie UNIQUEMENT un objet JSON valide.`;

    return `${intro}

ENVELOPPES & ACTIFS EXISTANTS DANS MON PATRIMOINE :
${pochesSummary}

${targetHint}

RÈGLES STRICTES :
1. Renvoie un objet JSON contenant un tableau "actifs".
2. Pour chaque ligne / plateforme visible :
   - "pocheKey" : clé exacte d'une enveloppe existante ci-dessus (ex: "pea", "cto", "crowdlending", "crypto", "livrets", "obligations").
   - "nom" : nom clair de l'actif ou plateforme. S'il correspond à un actif déjà présent ci-dessus (ex: "S&P 500 EUR (Acc)" correspond à "S&P 500", "Maclear" correspond à "MacLear"), reprends si possible le nom exact existant dans "matchNom" pour faciliter la mise à jour !
   - "actuel" : valeur actuelle en euros (nombre positif, ex: 3340.72). Pour une plateforme P2P/Crowdlending comme Maclear, prends "Total funds" (ex: 7073.92). Ignore les lignes de liquidités à 0,00 €.
   - "investi" : montant investi en euros si visible OU calculable :
     * Si la capture affiche la valeur actuelle ET le % de performance depuis l'achat (ex: 3340.72 € et +9.57 %), calcule investi = round(actuel / (1 + perfPct/100), 2).
     * Si la capture P2P affiche "Total funds" et "Lifetime earnings" (ex: 7073.92 € et 909.40 €), calcule investi = round(totalFunds - lifetimeEarnings, 2).
     * Sinon mets null (PatriFlow conservera l'ancien montant investi).
   - "positions" : nombre de parts / unités si affiché, sinon null.
   - "ticker" / "isin" : si visible, sinon "".
   - "tauxAttendu" : taux de rendement annuel en % si affiché (ex: "Average rate 16.57%" -> 16.57), sinon null.

FORMAT JSON ATTENDU :
{
  "actifs": [
    {
      "pocheKey": "pea",
      "nom": "S&P 500 EUR (Acc)",
      "matchNom": "S&P 500",
      "actuel": 3340.72,
      "investi": 3048.94,
      "positions": null,
      "ticker": "",
      "isin": "",
      "tauxAttendu": null
    }
  ]
}`;
  }

  function buildActivePrompt(forBridge) {
    return giMode === 'patrimoine' ? buildPatrimoinePrompt(forBridge) : buildBudgetPrompt(forBridge);
  }

  // --- Compression optimisée (1280px, JPEG 0.82 -> rapide et net pour OCR) ---
  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Format image non reconnu.'));
        img.onload = () => {
          const maxDim = 1280;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.max(1, Math.round(w * ratio));
            h = Math.max(1, Math.round(h * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          const base64 = dataUrl.split(',')[1] || '';
          resolve({
            id: 'img_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
            name: file.name || 'capture.jpg',
            mimeType: 'image/jpeg',
            base64,
            previewUrl: dataUrl
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function extractJsonPayload(rawText) {
    const txt = String(rawText || '').trim();
    if (!txt) throw new Error('Le texte à analyser est vide.');

    const candidates = [txt];
    const fenceMatch = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) candidates.push(fenceMatch[1].trim());

    const firstBrace = txt.indexOf('{');
    const lastBrace = txt.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      candidates.push(txt.slice(firstBrace, lastBrace + 1));
    }
    const firstBracket = txt.indexOf('[');
    const lastBracket = txt.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      candidates.push(txt.slice(firstBracket, lastBracket + 1));
    }

    for (const c of candidates) {
      try {
        const parsed = JSON.parse(c);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch (_) {}
    }
    throw new Error('Aucun bloc JSON valide détecté.');
  }

  function normalizeBudgetPayload(parsed) {
    const ctx = getBudgetContext();
    let rawList = [];
    let balance = null;
    let balanceNote = '';

    if (Array.isArray(parsed)) {
      rawList = parsed;
    } else if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.transactions)) rawList = parsed.transactions;
      else if (parsed.budget && Array.isArray(parsed.budget.transactions)) rawList = parsed.budget.transactions;
      else if (Array.isArray(parsed.operations)) rawList = parsed.operations;

      const candBal = parsed.soldeCompteCourant ?? parsed.soldeActuel ?? parsed.solde;
      if (candBal !== null && candBal !== undefined && candBal !== '' && !isNaN(Number(candBal))) {
        balance = Number(Number(candBal).toFixed(2));
        balanceNote = String(parsed.soldeNote || 'Solde détecté sur la capture');
      }
    }

    const existing = ctx.txs || [];
    const seenInBatch = new Set();

    const rows = [];
    rawList.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const rawAmt = Number(String(item.montant ?? item.amount ?? 0).replace(',', '.').replace(/[^\d.-]/g, ''));
      if (!isFinite(rawAmt) || rawAmt === 0) return;
      const montant = Number(Math.abs(rawAmt).toFixed(2));

      let type = String(item.type || (rawAmt < 0 ? 'depense' : 'depense')).toLowerCase().trim();
      if (type === 'dépense' || type === 'debit') type = 'depense';
      else if (type === 'credit' || type === 'recette') type = 'revenu';
      else if (type === 'épargne' || type === 'savings') type = 'epargne';
      if (!['depense', 'revenu', 'epargne'].includes(type)) type = 'depense';

      let dateStr = String(item.date || '').trim();
      const frDate = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (frDate) dateStr = `${frDate[3]}-${frDate[2]}-${frDate[1]}`;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        dateStr = new Date().toISOString().slice(0, 10);
      }

      const validCats = type === 'revenu' ? ctx.revCats : (type === 'epargne' ? ['Épargne', ...ctx.depCats] : ctx.depCats);
      let cat = String(item.categorie || item.category || '').trim();
      if (type === 'epargne' && !cat) cat = 'Épargne';
      if (!validCats.includes(cat)) {
        const lowerMatch = validCats.find(c => c.toLowerCase() === cat.toLowerCase());
        cat = lowerMatch || (type === 'revenu' ? (ctx.revCats[ctx.revCats.length - 1] || 'Virements / Autres') : (type === 'epargne' ? 'Épargne' : (ctx.depCats[ctx.depCats.length - 1] || 'Autres')));
      }

      const note = String(item.note || item.libelle || item.description || '').trim();
      const depenseTag = ['fixe', 'variable', 'exceptionnelle'].includes(item.depenseTag) ? item.depenseTag : 'variable';
      const isNeutral = Boolean(item.isNeutral);

      let isDup = false;
      let dupReason = '';
      const batchKey = `${dateStr}|${type}|${montant.toFixed(2)}|${note.toLowerCase().slice(0, 18)}`;
      if (seenInBatch.has(batchKey)) {
        isDup = true;
        dupReason = 'Doublon dans les captures';
      } else {
        seenInBatch.add(batchKey);
        const matchExisting = existing.find(ex => {
          if (!ex) return false;
          const sameAmt = Math.abs(Number(ex.montant || 0) - montant) < 0.015;
          if (!sameAmt) return false;
          const exType = ex.type === 'epargne' || ex.categorie === 'Épargne' ? 'epargne' : ex.type;
          if (exType !== type && !(exType === 'depense' && type === 'epargne')) return false;
          if (String(ex.date || '') === dateStr) return true;
          const d1 = new Date(dateStr + 'T12:00:00Z').getTime();
          const d2 = new Date(String(ex.date || '') + 'T12:00:00Z').getTime();
          if (isFinite(d1) && isFinite(d2) && Math.abs(d1 - d2) <= 86400000) {
            const n1 = note.toLowerCase().slice(0, 6);
            const n2 = String(ex.note || '').toLowerCase().slice(0, 6);
            if (n1 && n2 && (n1.includes(n2) || n2.includes(n1))) return true;
          }
          return false;
        });
        if (matchExisting) {
          isDup = true;
          dupReason = `Déjà présent (${matchExisting.date})`;
        }
      }

      rows.push({
        _uid: 'gi_' + Date.now() + '_' + idx,
        checked: !isDup,
        isDup,
        dupReason,
        date: dateStr,
        type,
        categorie: cat,
        montant,
        note,
        depenseTag,
        isNeutral
      });
    });

    return { rows, balance, balanceNote };
  }

  // --- Matching intelligent d'un actif extrait avec le patrimoine existant ---
  function findBestAssetMatch(pocheKey, nom, matchNom, ticker, isin) {
    const pat = (typeof state !== 'undefined' && state && state.patrimoine) ? state.patrimoine : {};
    const searchPoches = pocheKey && pat[pocheKey] ? [pocheKey] : Object.keys(pat);

    const targets = [matchNom, nom].map(normStr).filter(Boolean);
    const tNorm = normStr(ticker);
    const iNorm = normStr(isin);

    let best = null;
    let bestScore = 0;

    searchPoches.forEach(pk => {
      const list = (pat[pk] && Array.isArray(pat[pk].actifs)) ? pat[pk].actifs : [];
      list.forEach(a => {
        if (!a) return;
        let score = 0;
        const aNom = normStr(a.nom);
        const aTick = normStr(a.ticker);
        const aIsin = normStr(a.isin);

        if (iNorm && aIsin && iNorm === aIsin) score = 100;
        else if (tNorm && aTick && tNorm === aTick) score = 95;
        else {
          for (const cand of targets) {
            if (!cand || !aNom) continue;
            if (cand === aNom) { score = Math.max(score, 98); continue; }
            if (cand.includes(aNom) || aNom.includes(cand)) {
              // Bonus si les mots-clés discriminants (2x, tech, emerging, nasdaq, world, sp500) concordent
              const cand2x = /\b2x\b|\bleveraged\b/.test(cand);
              const a2x = /\b2x\b|\bleveraged\b/.test(aNom);
              if (cand2x !== a2x) { score = Math.max(score, 30); continue; }
              score = Math.max(score, 82);
              continue;
            }
            const t1 = new Set(cand.split(' ').filter(w => w.length >= 2));
            const t2 = new Set(aNom.split(' ').filter(w => w.length >= 2));
            if (t1.size && t2.size) {
              let common = 0;
              t1.forEach(w => { if (t2.has(w)) common++; });
              const ratio = common / Math.max(t1.size, t2.size);
              const cand2x = /\b2x\b|\bleveraged\b/.test(cand);
              const a2x = /\b2x\b|\bleveraged\b/.test(aNom);
              if (cand2x !== a2x) continue;
              if (ratio >= 0.5) score = Math.max(score, Math.round(ratio * 80));
            }
          }
        }
        if (score > bestScore && score >= 55) {
          bestScore = score;
          best = { pocheKey: pk, asset: a };
        }
      });
    });

    return best;
  }

  function normalizePatrimoinePayload(parsed) {
    const pCtx = getPatrimoineContext();
    const validKeys = pCtx.poches.map(p => p.key);
    const defaultPoche = (giTargetPoche && giTargetPoche !== 'auto' && validKeys.includes(giTargetPoche))
      ? giTargetPoche
      : (validKeys.includes('pea') ? 'pea' : (validKeys[0] || 'pea'));

    let rawList = [];
    if (Array.isArray(parsed)) rawList = parsed;
    else if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.actifs)) rawList = parsed.actifs;
      else if (Array.isArray(parsed.positions)) rawList = parsed.positions;
      else if (Array.isArray(parsed.assets)) rawList = parsed.assets;
    }

    const rows = [];
    rawList.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const parseNum = (v) => {
        if (v === null || v === undefined || v === '') return null;
        const n = Number(String(v).replace(/\s/g, '').replace(',', '.').replace(/[^\d.-]/g, ''));
        return isFinite(n) ? Number(n.toFixed(4)) : null;
      };

      const actuel = parseNum(item.actuel ?? item.valeur ?? item.value ?? item.montant);
      if (actuel === null || actuel <= 0) return;

      let pocheKey = (giTargetPoche && giTargetPoche !== 'auto')
        ? giTargetPoche
        : String(item.pocheKey || item.enveloppe || '').trim();
      if (!validKeys.includes(pocheKey)) {
        const byName = pCtx.poches.find(p => normStr(p.nom) === normStr(pocheKey) || normStr(p.key) === normStr(pocheKey));
        pocheKey = byName ? byName.key : defaultPoche;
      }

      const nom = String(item.nom || item.name || item.actif || 'Actif').trim();
      const matchNom = String(item.matchNom || '').trim();
      const ticker = String(item.ticker || '').trim();
      const isin = String(item.isin || '').trim();
      const positions = parseNum(item.positions ?? item.quantite ?? item.qty);
      let investi = parseNum(item.investi ?? item.verse ?? item.cost);
      const tauxAttendu = parseNum(item.tauxAttendu ?? item.rate);

      // Chercher correspondance dans la poche cible, sinon dans tout le patrimoine
      let match = findBestAssetMatch(pocheKey, nom, matchNom, ticker, isin);
      if (!match && giTargetPoche === 'auto') {
        match = findBestAssetMatch(null, nom, matchNom, ticker, isin);
        if (match) pocheKey = match.pocheKey;
      }

      const existing = match ? match.asset : null;
      if (investi === null && existing && existing.investi !== undefined) {
        investi = Number(existing.investi);
      }
      if (investi === null) investi = Number(actuel.toFixed(2));

      rows.push({
        _uid: 'gia_' + Date.now() + '_' + idx,
        checked: true,
        pocheKey,
        matchId: existing ? existing.id : '',
        oldActuel: existing ? Number(existing.actuel || 0) : null,
        oldNom: existing ? existing.nom : '',
        nom: existing ? existing.nom : nom,
        extractedNom: nom,
        actuel: Number(actuel.toFixed(2)),
        investi: Number(investi.toFixed(2)),
        positions: positions !== null && positions > 0 ? positions : (existing && existing.positions ? Number(existing.positions) : 1),
        ticker: ticker || (existing ? (existing.ticker || '') : ''),
        isin: isin || (existing ? (existing.isin || '') : ''),
        tauxAttendu: tauxAttendu !== null ? Number(tauxAttendu.toFixed(2)) : null
      });
    });

    return rows;
  }

  // --- Appel API Gemini Direct en ASYNCHRONE (ferme la modale + bandeau haut) ---
  async function callGeminiDirectApi() {
    const apiKey = getApiKey();
    if (!apiKey) {
      if (typeof showToast === 'function') showToast('Renseignez d’abord votre clé API Google AI Studio.', 'warning');
      return;
    }
    if (!giSelectedImages.length) {
      if (typeof showToast === 'function') showToast('Sélectionnez au moins une capture d’écran.', 'warning');
      return;
    }
    if (window.pfAiAsync && window.pfAiAsync.isBusy()) {
      if (typeof showToast === 'function') showToast('Une analyse IA est déjà en cours en arrière-plan.', 'info');
      return;
    }

    const jobMode = giMode;
    const jobTargetPoche = giTargetPoche;
    const jobImages = [...giSelectedImages];
    giJobMode = jobMode;
    giJobImgCount = jobImages.length;

    giBusy = true;
    giLastDurationMs = 0;
    giLastModel = '';

    // 1. Fermer immédiatement la modale + afficher le bandeau asynchrone en haut
    closeGeminiImportModal();
    const asyncJob = showAsyncBanner(jobMode === 'patrimoine' ? 'Patrimoine' : 'Budget', jobImages.length);
    const signal = asyncJob.signal;
    const jobStartedAt = asyncJob.startedAt;

    const promptText = buildActivePrompt(false);
    const parts = [{ text: promptText }];
    jobImages.forEach(im => {
      parts.push({
        inline_data: {
          mime_type: im.mimeType,
          data: im.base64
        }
      });
    });

    let lastError = null;
    let responseText = '';
    let usedModel = '';

    try {
      const preferred = getSelectedModel();
      const discovered = await discoverAvailableModels(apiKey, signal);
      const candidates = [];
      if (preferred && preferred !== 'auto') candidates.push(preferred);
      discovered.forEach(m => { if (!candidates.includes(m)) candidates.push(m); });
      STATIC_FALLBACK_MODELS.forEach(m => { if (!candidates.includes(m)) candidates.push(m); });

      const modelsToTry = candidates.slice(0, 6);

      for (const modelName of modelsToTry) {
        if (signal.aborted) throw new Error('ABORTED');
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json'
            }
          })
        });

        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          const cand = data && data.candidates && data.candidates[0];
          const cParts = cand && cand.content && cand.content.parts;
          responseText = Array.isArray(cParts) ? cParts.map(p => p.text || '').join('\n') : '';
          if (responseText) {
            usedModel = modelName;
            break;
          }
          lastError = new Error('Réponse vide de Gemini.');
        } else {
          const msg = (data && data.error && data.error.message) ? data.error.message : `Erreur HTTP ${res.status}`;
          lastError = new Error(msg);
          if (res.status === 401 || res.status === 403 || /API key not valid/i.test(msg)) break;
        }
      }

      if (signal.aborted) return;
      if (!responseText) throw (lastError || new Error('Aucun modèle Gemini disponible pour cette clé API.'));

      const parsed = extractJsonPayload(responseText);

      giMode = jobMode;
      giTargetPoche = jobTargetPoche;

      if (jobMode === 'patrimoine') {
        const assetRows = normalizePatrimoinePayload(parsed);
        if (!assetRows.length) throw new Error('Aucun actif ou montant reconnu sur ces captures.');
        giPendingAssets = assetRows;
        giStep = 'review';
        if (typeof playFX === 'function') playFX('revenu');
        if (typeof showToast === 'function') {
          showToast(`✨ ${assetRows.length} actif(s) détecté(s) via ${usedModel} !`, 'success');
        }
      } else {
        const norm = normalizeBudgetPayload(parsed);
        giPendingRows = norm.rows;
        giDetectedBalance = norm.balance;
        giDetectedBalanceNote = norm.balanceNote;
        giApplyBalance = norm.balance !== null;
        giStep = 'review';
        if (typeof playFX === 'function') playFX('revenu');
        if (typeof showToast === 'function') {
          showToast(`✨ ${norm.rows.length} opération(s) détectée(s) via ${usedModel} !`, 'success');
        }
      }

      // 2. Rouvrir automatiquement la modale sur l'écran de validation, quel que soit l'onglet actif !
      giLastDurationMs = Math.max(0, Date.now() - jobStartedAt);
      giLastModel = usedModel || '';
      giBusy = false;
      giAbortController = null;
      hideAsyncBanner();
      reopenModalOnReview();
    } catch (err) {
      const wasAborted = (err && (err.name === 'AbortError' || err.message === 'ABORTED')) || (signal && signal.aborted);
      giBusy = false;
      giAbortController = null;
      hideAsyncBanner();
      if (wasAborted) {
        if (typeof showToast === 'function') showToast('Analyse Gemini annulée.', 'info');
      } else {
        if (typeof showToast === 'function') {
          showToast('Erreur Gemini : ' + (err && err.message ? err.message : String(err)), 'error');
        }
      }
    }
  }

  function reopenModalOnReview() {
    const modal = ensureModalDom();
    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
    updateModalHeaderText();
    renderModalBody();
  }

  async function copyBridgePrompt(openWindow) {
    const promptText = buildActivePrompt(true);
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(promptText);
        copied = true;
      }
    } catch (_) {}

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = promptText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        copied = true;
      } catch (_) {}
    }

    if (typeof showToast === 'function') {
      showToast(
        copied
          ? (openWindow ? '📋 Prompt copié ! Collez-le dans Gemini avec vos captures.' : '📋 Prompt PatriFlow copié dans le presse-papiers !')
          : 'Impossible de copier automatiquement.',
        copied ? 'success' : 'warning'
      );
    }
    if (openWindow) {
      window.open('https://gemini.google.com/app', '_blank', 'noopener');
    }
  }

  function parseBridgeResponse() {
    const ta = document.getElementById('pf-gi-bridge-json');
    const raw = ta ? ta.value : '';
    try {
      const parsed = extractJsonPayload(raw);
      giLastDurationMs = 0;
      giLastModel = '';
      if (giMode === 'patrimoine') {
        const assetRows = normalizePatrimoinePayload(parsed);
        if (!assetRows.length) throw new Error('Aucun actif trouvé dans le JSON collé.');
        giPendingAssets = assetRows;
        giStep = 'review';
        if (typeof playFX === 'function') playFX('tab');
        if (typeof showToast === 'function') showToast(`✨ ${assetRows.length} actif(s) prêt(s) à vérifier !`, 'success');
      } else {
        const norm = normalizeBudgetPayload(parsed);
        if (!norm.rows.length && norm.balance === null) {
          throw new Error('Aucune opération trouvée dans le JSON collé.');
        }
        giPendingRows = norm.rows;
        giDetectedBalance = norm.balance;
        giDetectedBalanceNote = norm.balanceNote;
        giApplyBalance = norm.balance !== null;
        giStep = 'review';
        if (typeof playFX === 'function') playFX('tab');
        if (typeof showToast === 'function') showToast(`✨ ${norm.rows.length} opération(s) prête(s) à vérifier !`, 'success');
      }
      renderModalBody();
    } catch (err) {
      if (typeof showToast === 'function') {
        showToast(err && err.message ? err.message : 'JSON invalide.', 'error');
      }
    }
  }

  async function pasteBridgeFromClipboard() {
    const ta = document.getElementById('pf-gi-bridge-json');
    if (!ta) return;
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const txt = await navigator.clipboard.readText();
        if (txt) {
          ta.value = txt;
          if (typeof showToast === 'function') showToast('📥 Réponse collée ! Cliquez sur Vérifier.', 'info');
          return;
        }
      }
    } catch (_) {}
    ta.focus();
    if (typeof showToast === 'function') showToast('Collez la réponse de Gemini dans la zone (Ctrl+V / appui long).', 'info');
  }

  // --- Fusion Budget ---
  function commitBudgetMerge() {
    if (typeof state === 'undefined' || !state || !state.budget) return;
    const toAdd = giPendingRows.filter(r => r.checked);
    const balInput = document.getElementById('pf-gi-balance-input');
    const targetBalance = (giApplyBalance && balInput && balInput.value !== '' && !isNaN(Number(balInput.value)))
      ? Number(Number(balInput.value).toFixed(2))
      : null;

    if (!toAdd.length && targetBalance === null) {
      if (typeof showToast === 'function') showToast('Cochez au moins une opération ou la mise à jour du solde.', 'warning');
      return;
    }

    const passiveCats = Array.isArray(state.budget.passiveCategories) ? state.budget.passiveCategories : [];

    // v16.3.0 : Mode ciblé sur un compte courant / liquidité secondaire (unifié avec Multi-Budget)
    if (giTargetAccount && typeof findAssetByKeys === 'function') {
      const found = findAssetByKeys(giTargetAccount.pocheKey, giTargetAccount.assetId);
      if (found && found.asset) {
        const tAsset = found.asset;
        const mbSlot = (typeof window.pfMultiBudgetGetSlotForAccount === 'function')
          ? window.pfMultiBudgetGetSlotForAccount(giTargetAccount.pocheKey, tAsset)
          : null;
        const baseIdAcc = Date.now();
        const curYmAcc = typeof getCurrentMonthStr === 'function' ? getCurrentMonthStr() : new Date().toISOString().slice(0, 7);
        let netDelta = 0;
        let pastMonthDelta = 0;

        if (mbSlot) {
          if (!Array.isArray(mbSlot.transactions)) mbSlot.transactions = [];
          const slotPassive = Array.isArray(mbSlot.passiveCategories) ? mbSlot.passiveCategories : [];
          toAdd.forEach((r, idx) => {
            const amt = Number(Math.abs(Number(r.montant || 0)).toFixed(2));
            const noteTxt = String(r.note || '').trim();
            const op = {
              id: 'op_' + (baseIdAcc + idx),
              date: r.date,
              type: r.type,
              categorie: r.categorie,
              montant: amt,
              note: noteTxt,
              libelle: noteTxt || r.categorie,
              extraNote: '',
              isPassive: r.type === 'revenu' && slotPassive.includes(r.categorie),
              isNeutral: Boolean(r.isNeutral)
            };
            if (r.type === 'depense') op.depenseTag = r.depenseTag || 'variable';
            mbSlot.transactions.push(op);
            if (!op.isNeutral && String(op.date || '').slice(0, 7) !== curYmAcc) {
              pastMonthDelta += (op.type === 'revenu' ? amt : -amt);
            }
          });
          if (typeof window.pfMultiBudgetRecalcAccountBalance === 'function') {
            window.pfMultiBudgetRecalcAccountBalance(tAsset, mbSlot, targetBalance !== null ? { targetBalance } : { pastMonthDelta });
          }
        } else {
          if (!Array.isArray(tAsset.operations)) tAsset.operations = [];
          toAdd.forEach((r, idx) => {
            const op = {
              id: 'op_' + (baseIdAcc + idx),
              date: r.date,
              type: r.type,
              categorie: r.categorie,
              montant: Number(Math.abs(Number(r.montant || 0)).toFixed(2)),
              note: String(r.note || '').trim(),
              extraNote: '',
              isPassive: r.type === 'revenu' && passiveCats.includes(r.categorie),
              isNeutral: Boolean(r.isNeutral)
            };
            if (r.type === 'depense') op.depenseTag = r.depenseTag || 'variable';
            tAsset.operations.push(op);
            if (!op.isNeutral) netDelta += (op.type === 'revenu' ? op.montant : -op.montant);
          });
          if (targetBalance !== null) {
            tAsset.actuel = targetBalance;
            tAsset.prixActuel = targetBalance;
            tAsset.investi = targetBalance;
          } else if (toAdd.length > 0) {
            const nextBal = Number(((Number(tAsset.actuel || 0)) + netDelta).toFixed(2));
            tAsset.actuel = nextBal;
            tAsset.prixActuel = nextBal;
            tAsset.investi = nextBal;
          }
        }
        giSelectedImages = [];
        if (typeof saveState === 'function') saveState();
        if (typeof playFX === 'function') playFX('revenu');
        if (typeof renderCurrentView === 'function') renderCurrentView();
        if (typeof window._pfRefreshAccHist === 'function') {
          const hm = document.getElementById('pf-acc-hist-modal');
          if (hm && !hm.classList.contains('hidden')) window._pfRefreshAccHist();
        }
        const accMsg = [];
        if (toAdd.length) accMsg.push(`${toAdd.length} opération(s) ajoutée(s) sur « ${tAsset.nom} »`);
        if (targetBalance !== null) accMsg.push(`Solde mis à jour (${targetBalance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €)`);
        if (typeof showToast === 'function') showToast('✨ ' + accMsg.join(' · '), 'success');
        giTargetAccount = null;
        closeGeminiImportModal();
        return;
      }
    }

    if (!Array.isArray(state.budget.transactions)) state.budget.transactions = [];

    const baseId = Date.now();
    toAdd.forEach((r, idx) => {
      const tx = {
        id: baseId + idx,
        date: r.date,
        type: r.type,
        categorie: r.categorie,
        montant: Number(Math.abs(Number(r.montant || 0)).toFixed(2)),
        note: String(r.note || '').trim(),
        isPassive: r.type === 'revenu' && passiveCats.includes(r.categorie),
        isNeutral: Boolean(r.isNeutral)
      };
      if (r.type === 'depense') {
        tx.depenseTag = r.depenseTag || 'variable';
      }
      state.budget.transactions.push(tx);
    });

    if (targetBalance !== null) {
      if (!state.patrimoine) state.patrimoine = {};
      if (!state.patrimoine.compte_courant) {
        state.patrimoine.compte_courant = {
          nom: 'Compte courant',
          categorieRisque: 'Liquidités',
          couleur: '#0EA5E9',
          gradient: 'from-sky-500 to-blue-600',
          typeMarche: 'manuel',
          isInvestment: false,
          tauxAttendu: 0,
          actifs: []
        };
      }
      if (!Array.isArray(state.patrimoine.compte_courant.actifs)) {
        state.patrimoine.compte_courant.actifs = [];
      }
      let ccActif = (typeof window.pfMultiBudgetGetActiveAccount === 'function' && state.activeBudgetAccountId)
        ? window.pfMultiBudgetGetActiveAccount()
        : (state.patrimoine.compte_courant.actifs.find(a => a && a.syncWithBudget === true)
          || state.patrimoine.compte_courant.actifs[0]);
      if (!ccActif) {
        ccActif = {
          id: 'cc_' + Date.now(),
          nom: 'Compte courant',
          ticker: '',
          isin: '',
          positions: 1,
          investi: targetBalance,
          prixActuel: targetBalance,
          actuel: targetBalance,
          tauxAttendu: 0,
          nature: 'precaution',
          syncWithBudget: true
        };
        state.patrimoine.compte_courant.actifs.push(ccActif);
      } else {
        ccActif.actuel = targetBalance;
        ccActif.prixActuel = targetBalance;
        ccActif.investi = targetBalance;
      }

      const curYm = (typeof getCurrentMonthStr === 'function')
        ? getCurrentMonthStr()
        : ((typeof selectedMonth === 'string' && selectedMonth) ? selectedMonth : new Date().toISOString().slice(0, 7));

      if (typeof getBudgetStats === 'function') {
        const bStats = getBudgetStats(curYm);
        const fluxMois = Number((bStats.fluxNetActuel !== undefined
          ? bStats.fluxNetActuel
          : ((bStats.revenus || 0) - (bStats.depenses || 0) - (bStats.epargne || 0))
        ).toFixed(2));
        if (!state.budget.soldesDebutMois) state.budget.soldesDebutMois = {};
        state.budget.soldesDebutMois[curYm] = Number((targetBalance - fluxMois).toFixed(2));
      }
    }

    giSelectedImages = [];
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('revenu');
    if (typeof renderCurrentView === 'function') renderCurrentView();

    const partsMsg = [];
    if (toAdd.length) partsMsg.push(`${toAdd.length} opération(s) ajoutée(s)`);
    if (targetBalance !== null) partsMsg.push(`Compte courant mis à jour (${targetBalance.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €)`);
    if (typeof showToast === 'function') showToast('✨ ' + partsMsg.join(' · '), 'success');

    closeGeminiImportModal();
  }

  // --- Fusion Patrimoine ---
  function commitPatrimoineMerge() {
    if (typeof state === 'undefined' || !state || !state.patrimoine) return;
    const toApply = giPendingAssets.filter(a => a.checked);
    if (!toApply.length) {
      if (typeof showToast === 'function') showToast('Cochez au moins un actif à appliquer.', 'warning');
      return;
    }

    let updatedCount = 0;
    let addedCount = 0;
    const stamp = new Date().toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

    toApply.forEach((row, idx) => {
      const poche = state.patrimoine[row.pocheKey];
      if (!poche) return;
      if (!Array.isArray(poche.actifs)) poche.actifs = [];

      const existing = row.matchId ? poche.actifs.find(a => a && a.id === row.matchId) : null;
      const pos = Number(row.positions) > 0 ? Number(row.positions) : 1;
      const act = Number(Number(row.actuel || 0).toFixed(2));
      const inv = Number(Number(row.investi || 0).toFixed(2));
      const unitP = pos > 0 ? Number((act / pos).toFixed(4)) : act;

      if (existing) {
        existing.nom = String(row.nom || existing.nom).trim();
        existing.actuel = act;
        existing.investi = inv;
        if (pos > 0) existing.positions = pos;
        existing.prixActuel = unitP;
        existing.unitPrice = unitP;
        if (row.ticker) existing.ticker = row.ticker;
        if (row.isin) existing.isin = row.isin;
        if (row.tauxAttendu !== null && row.tauxAttendu !== undefined && isFinite(Number(row.tauxAttendu))) {
          existing.tauxAttendu = Number(row.tauxAttendu);
        }
        existing.lastSyncStatus = 'ok';
        existing.lastSyncAt = `Gemini ${stamp}`;
        updatedCount++;
      } else {
        const newAsset = {
          id: `${row.pocheKey}_gi_${Date.now()}_${idx}`,
          nom: String(row.nom || 'Nouvel actif').trim(),
          ticker: row.ticker || '',
          isin: row.isin || '',
          positions: pos,
          prixActuel: unitP,
          unitPrice: unitP,
          investi: inv,
          actuel: act,
          lastSyncStatus: 'ok',
          lastSyncAt: `Gemini ${stamp}`
        };
        if (row.tauxAttendu !== null && row.tauxAttendu !== undefined && isFinite(Number(row.tauxAttendu))) {
          newAsset.tauxAttendu = Number(row.tauxAttendu);
        }
        poche.actifs.push(newAsset);
        addedCount++;
      }
    });

    if (typeof autoRecordPatrimoineSnapshot === 'function') {
      try { autoRecordPatrimoineSnapshot(); } catch (_) {}
    }
    giSelectedImages = [];
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('revenu');
    if (typeof renderCurrentView === 'function') renderCurrentView();

    const parts = [];
    if (updatedCount) parts.push(`${updatedCount} actif(s) mis à jour`);
    if (addedCount) parts.push(`${addedCount} nouvel(aux) actif(s) ajouté(s)`);
    if (typeof showToast === 'function') showToast('✨ Patrimoine actualisé : ' + parts.join(' · '), 'success');

    closeGeminiImportModal();
  }

  // --- Modal Shell & Rendering ---
  function ensureModalDom() {
    let modal = document.getElementById('pf-gemini-modal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'pf-gemini-modal';
    modal.className = 'pf-gi-overlay hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Import Gemini PatriFlow');
    modal.innerHTML = `
      <div class="pf-gi-dialog" onclick="event.stopPropagation()">
        <div class="pf-gi-header">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="pf-gi-logo-badge">✨</span>
            <div class="min-w-0">
              <h3 id="pf-gi-modal-title" class="font-display font-extrabold text-sm sm:text-base leading-tight truncate">Import Gemini</h3>
              <p id="pf-gi-modal-sub" class="text-[11px] opacity-75 truncate">Captures bancaires → Opérations & Solde</p>
            </div>
          </div>
          <button type="button" onclick="closeGeminiImportModal()" class="pf-gi-close-btn" aria-label="Fermer">✕</button>
        </div>
        <div id="pf-gi-body" class="pf-gi-body"></div>
      </div>
    `;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeGeminiImportModal();
    });
    document.body.appendChild(modal);
    return modal;
  }

  function updateModalHeaderText() {
    const t = document.getElementById('pf-gi-modal-title');
    const s = document.getElementById('pf-gi-modal-sub');
    if (giMode === 'patrimoine') {
      if (t) t.textContent = 'Import Gemini · Patrimoine';
      if (s) s.textContent = 'Trade Republic, Maclear, Crypto, Livrets → Actifs';
    } else if (giTargetAccount && typeof findAssetByKeys === 'function') {
      const found = findAssetByKeys(giTargetAccount.pocheKey, giTargetAccount.assetId);
      const accNom = (found && found.asset && found.asset.nom) ? found.asset.nom : 'Compte';
      if (t) t.textContent = `Import Gemini · ${accNom}`;
      if (s) s.textContent = 'Captures bancaires → Historique & Solde de ce compte';
    } else {
      if (t) t.textContent = 'Import Gemini · Budget';
      if (s) s.textContent = 'Captures bancaires → Opérations & Solde';
    }
  }

  function renderModalBody() {
    const body = document.getElementById('pf-gi-body');
    if (!body) return;
    updateModalHeaderText();

    if (giStep === 'review') {
      if (giMode === 'patrimoine') renderPatrimoineReviewStep(body);
      else renderBudgetReviewStep(body);
      return;
    }

    const hasKey = Boolean(getApiKey());
    const curModel = getSelectedModel();
    const modelOptions = ['auto', ...(Array.isArray(giDiscoveredModels) && giDiscoveredModels.length ? giDiscoveredModels.slice(0, 6) : STATIC_FALLBACK_MODELS)];

    const modeSwitchHtml = `
      <div class="pf-gi-mode-row">
        <button type="button" onclick="window._pfGiSetMode('budget')" class="pf-gi-mode-pill ${giMode === 'budget' ? 'is-on' : ''}">
          💳 Budget (Dépenses)
        </button>
        <button type="button" onclick="window._pfGiSetMode('patrimoine')" class="pf-gi-mode-pill ${giMode === 'patrimoine' ? 'is-on' : ''}">
          📈 Patrimoine (Actifs)
        </button>
      </div>
    `;

    const tabsHtml = `
      <div class="pf-gi-tabs">
        <button type="button" onclick="window._pfGiSetTab('direct')" class="pf-gi-tab ${giActiveTab === 'direct' ? 'is-active' : ''}">
          📸 Scan direct <span class="pf-gi-pill-mini">API</span>
        </button>
        <button type="button" onclick="window._pfGiSetTab('bridge')" class="pf-gi-tab ${giActiveTab === 'bridge' ? 'is-active' : ''}">
          🔗 Pont Gemini <span class="pf-gi-pill-mini">Sans clé</span>
        </button>
      </div>
    `;

    const pCtx = giMode === 'patrimoine' ? getPatrimoineContext() : null;
    const pochePickerHtml = (giMode === 'patrimoine' && pCtx)
      ? `
        <div class="pf-gi-card flex items-center justify-between gap-2">
          <label for="pf-gi-poche-select" class="text-xs font-extrabold whitespace-nowrap">📂 Enveloppe cible :</label>
          <select id="pf-gi-poche-select" onchange="window._pfGiSetTargetPoche(this.value)" class="pf-gi-input text-xs font-bold flex-1 max-w-[230px]">
            <option value="auto" ${giTargetPoche === 'auto' ? 'selected' : ''}>✨ Auto (détection IA)</option>
            ${pCtx.poches.map(p => `<option value="${escHtml(p.key)}" ${giTargetPoche === p.key ? 'selected' : ''}>${escHtml(p.nom)}</option>`).join('')}
          </select>
        </div>
      `
      : '';

    if (giActiveTab === 'direct') {
      const keySectionHtml = `
        <details class="pf-gi-card" ${hasKey ? '' : 'open'}>
          <summary class="pf-gi-summary">
            <span class="flex items-center gap-2 text-xs font-extrabold">
              <span>🔑 Clé API Google AI Studio</span>
              ${hasKey
                ? '<span class="pf-gi-badge-ok">Enregistrée dans le profil</span>'
                : '<span class="pf-gi-badge-warn">À renseigner</span>'}
            </span>
            <span class="text-[11px] opacity-70">Modifier</span>
          </summary>
          <div class="mt-3 space-y-2.5">
            <div class="flex gap-1.5">
              <input type="password" id="pf-gi-apikey-input" value="${escHtml(getApiKey())}"
                placeholder="Collez votre clé AIza..." autocomplete="off" spellcheck="false"
                class="pf-gi-input flex-1 text-xs font-mono" />
              <button type="button" onclick="window._pfGiToggleKeyVis()" class="pf-gi-btn-soft px-2.5 text-xs" title="Afficher / masquer">👁️</button>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-1.5">
                <label for="pf-gi-model-select" class="text-[11px] opacity-75 font-semibold">Modèle :</label>
                <select id="pf-gi-model-select" onchange="window._pfGiSaveModel(this.value)" class="pf-gi-input text-[11px] py-1 px-2">
                  ${modelOptions.map(m => `<option value="${escHtml(m)}" ${m === curModel ? 'selected' : ''}>${m === 'auto' ? 'Auto (meilleur Flash actif)' : escHtml(m)}</option>`).join('')}
                </select>
              </div>
              <div class="flex items-center gap-1.5">
                ${hasKey ? '<button type="button" onclick="window._pfGiClearKey()" class="pf-gi-btn-danger text-[11px] px-2.5 py-1">Effacer</button>' : ''}
                <button type="button" onclick="window._pfGiSaveKey()" class="pf-gi-btn-primary text-[11px] px-3 py-1">Enregistrer</button>
              </div>
            </div>
            <p class="text-[10.5px] opacity-70 leading-snug">
              💾 Sauvegardée dans votre profil (<code>data-*.json</code>).
              <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener" class="underline font-bold text-sky-400">Obtenir une clé gratuite ↗</a>
            </p>
          </div>
        </details>
      `;

      const thumbsHtml = giSelectedImages.length
        ? `
          <div class="pf-gi-thumbs">
            ${giSelectedImages.map(im => `
              <div class="pf-gi-thumb">
                <img src="${im.previewUrl}" alt="${escHtml(im.name)}" />
                <button type="button" onclick="window._pfGiRemoveImg('${im.id}')" class="pf-gi-thumb-del" aria-label="Retirer">✕</button>
              </div>
            `).join('')}
          </div>
        `
        : '';

      const dropLabel = giMode === 'patrimoine'
        ? 'Sélectionner vos captures courtier / plateforme'
        : 'Sélectionner vos captures bancaires';
      const dropHint = giMode === 'patrimoine'
        ? 'Ex: Trade Republic (PEA/CTO), Maclear, Loanch, Crypto, Livrets…'
        : 'Captures bancaires OU photo de ticket de caisse / facture (galerie, glisser-déposer ou Ctrl+V)';

      body.innerHTML = `
        ${modeSwitchHtml}
        ${tabsHtml}
        <div class="space-y-3">
          ${keySectionHtml}
          ${pochePickerHtml}

          <div class="pf-gi-dropzone" id="pf-gi-dropzone"
            ondragover="event.preventDefault(); this.classList.add('is-drag');"
            ondragleave="this.classList.remove('is-drag');"
            ondrop="window._pfGiHandleDrop(event)">
            <input type="file" id="pf-gi-file-input" accept="image/*" multiple class="hidden" onchange="window._pfGiHandleFiles(this.files)" />
            <label for="pf-gi-file-input" class="cursor-pointer block py-4 px-3 text-center">
              <div class="text-2xl mb-1">${giMode === 'patrimoine' ? '📊' : '📱'}</div>
              <div class="text-xs sm:text-sm font-extrabold">${dropLabel}</div>
              <div class="text-[11px] opacity-75 mt-0.5">${dropHint}</div>
            </label>
          </div>

          ${thumbsHtml}

          <button type="button" onclick="window._pfGiRunDirect()" ${giBusy || !giSelectedImages.length ? 'disabled' : ''}
            class="pf-gi-btn-cta w-full">
            ${giBusy
              ? '<span class="pf-gi-spinner"></span> Analyse en cours en arrière-plan...'
              : `✨ Lancer l’analyse en arrière-plan ${giSelectedImages.length ? `(${giSelectedImages.length})` : ''}`}
          </button>
          <p class="text-[10.5px] text-center opacity-70">
            ⚡ La fenêtre se ferme pendant l’analyse et se rouvre automatiquement dès que c’est prêt.
          </p>
        </div>
      `;
    } else {
      const bridgePlaceholder = giMode === 'patrimoine'
        ? 'Collez ici le bloc JSON renvoyé par Gemini (ex: { "actifs": [{ "pocheKey": "pea", "nom": "S&P 500", "actuel": 3340.72 }] })'
        : 'Collez ici le bloc JSON renvoyé par Gemini (ex: { "soldeCompteCourant": 1528.58, "transactions": [...] })';

      body.innerHTML = `
        ${modeSwitchHtml}
        ${tabsHtml}
        <div class="space-y-3">
          ${pochePickerHtml}
          <div class="pf-gi-card space-y-2">
            <div class="text-xs font-extrabold">Étape 1 · Envoyer vos captures à Gemini</div>
            <p class="text-[11px] opacity-80 leading-relaxed">
              PatriFlow prépare un prompt sur-mesure (${giMode === 'patrimoine' ? 'avec vos enveloppes et actifs existants' : 'avec vos catégories et dernières opérations'}), puis ouvre Gemini. Collez le prompt et joignez vos captures.
            </p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button type="button" onclick="window._pfGiCopyBridge(true)" class="pf-gi-btn-cta text-xs py-2.5">
                🚀 Copier le prompt & ouvrir Gemini
              </button>
              <button type="button" onclick="window._pfGiCopyBridge(false)" class="pf-gi-btn-soft text-xs py-2.5 font-bold">
                📋 Copier le prompt uniquement
              </button>
            </div>
          </div>

          <div class="pf-gi-card space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-extrabold">Étape 2 · Coller la réponse JSON de Gemini</span>
              <button type="button" onclick="window._pfGiPasteBridge()" class="pf-gi-btn-soft text-[11px] px-2.5 py-1 font-bold">
                📥 Coller
              </button>
            </div>
            <textarea id="pf-gi-bridge-json" rows="6" placeholder='${bridgePlaceholder}'
              class="pf-gi-input w-full text-xs font-mono"></textarea>
            <button type="button" onclick="window._pfGiParseBridge()" class="pf-gi-btn-primary w-full py-2.5 text-xs font-extrabold">
              🔍 Vérifier et préparer la fusion
            </button>
          </div>
        </div>
      `;
    }
  }

  function renderBudgetReviewStep(body) {
    const ctx = getBudgetContext();
    const checkedCount = giPendingRows.filter(r => r.checked).length;
    const dupCount = giPendingRows.filter(r => r.isDup).length;

    const targetAccInfo = (giTargetAccount && typeof findAssetByKeys === 'function')
      ? findAssetByKeys(giTargetAccount.pocheKey, giTargetAccount.assetId)
      : null;
    const targetAccName = (targetAccInfo && targetAccInfo.asset) ? targetAccInfo.asset.nom : null;

    const balHtml = giDetectedBalance !== null
      ? `
        <div class="pf-gi-balance-box">
          <label class="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
            <input type="checkbox" ${giApplyBalance ? 'checked' : ''} onchange="window._pfGiToggleBalance(this.checked)" class="w-4 h-4 accent-sky-500 rounded" />
            <div class="min-w-0">
              <div class="text-xs font-extrabold">${targetAccName ? 'Mettre à jour le solde : ' + escHtml(targetAccName) : 'Synchroniser le Compte courant'}</div>
              <div class="text-[10.5px] opacity-75 truncate">${escHtml(giDetectedBalanceNote || 'Solde détecté')}${targetAccName ? ' (solde réel 100 %)' : ' (ajuste aussi le solde début de mois)'}</div>
            </div>
          </label>
          <div class="flex items-center gap-1 shrink-0">
            <input type="number" step="0.01" id="pf-gi-balance-input" value="${giDetectedBalance.toFixed(2)}"
              class="pf-gi-input w-24 text-right text-xs font-extrabold" />
            <span class="text-xs font-bold opacity-80">€</span>
          </div>
        </div>
      `
      : '';

    const rowsHtml = giPendingRows.length
      ? giPendingRows.map((r, i) => {
          const catList = r.type === 'revenu'
            ? ctx.revCats
            : (r.type === 'epargne' ? Array.from(new Set(['Épargne', ...ctx.depCats])) : ctx.depCats);
          return `
            <div class="pf-gi-row ${r.isDup ? 'is-dup' : ''} ${r.checked ? '' : 'is-unchecked'}">
              <div class="flex items-center justify-between gap-2">
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" ${r.checked ? 'checked' : ''} onchange="window._pfGiUpdateRow(${i}, 'checked', this.checked)" class="w-4 h-4 accent-indigo-500 rounded" />
                  <input type="date" value="${escHtml(r.date)}" onchange="window._pfGiUpdateRow(${i}, 'date', this.value)" class="pf-gi-mini-input text-[11px] font-bold" />
                </label>
                <div class="flex items-center gap-1.5">
                  ${r.isDup ? `<span class="pf-gi-badge-warn" title="${escHtml(r.dupReason)}">⚠️ Doublon</span>` : ''}
                  <button type="button" onclick="window._pfGiUpdateRow(${i}, 'isNeutral', ${!r.isNeutral})"
                    class="pf-gi-neutral-pill ${r.isNeutral ? 'is-on' : ''}" title="Exclure des statistiques revenus/dépenses">
                    ${r.isNeutral ? 'Neutre ✓' : 'Neutre'}
                  </button>
                </div>
              </div>
              <div class="grid grid-cols-12 gap-1.5 mt-2">
                <select onchange="window._pfGiUpdateRow(${i}, 'type', this.value)" class="pf-gi-mini-input col-span-4 text-[11px] font-bold">
                  <option value="depense" ${r.type === 'depense' ? 'selected' : ''}>Dépense</option>
                  <option value="revenu" ${r.type === 'revenu' ? 'selected' : ''}>Revenu</option>
                  <option value="epargne" ${r.type === 'epargne' ? 'selected' : ''}>Épargne</option>
                </select>
                <select onchange="window._pfGiUpdateRow(${i}, 'categorie', this.value)" class="pf-gi-mini-input col-span-5 text-[11px] font-semibold">
                  ${catList.map(c => `<option value="${escHtml(c)}" ${c === r.categorie ? 'selected' : ''}>${escHtml(c)}</option>`).join('')}
                </select>
                <input type="number" step="0.01" min="0" value="${Number(r.montant || 0).toFixed(2)}"
                  onchange="window._pfGiUpdateRow(${i}, 'montant', this.value)"
                  class="pf-gi-mini-input col-span-3 text-right text-[11px] font-extrabold" />
              </div>
              <input type="text" value="${escHtml(r.note)}" placeholder="Intitulé de l'opération..."
                onchange="window._pfGiUpdateRow(${i}, 'note', this.value)"
                class="pf-gi-mini-input w-full mt-1.5 text-[11px]" />
            </div>
          `;
        }).join('')
      : '<p class="text-center text-xs opacity-70 py-6">Aucune nouvelle opération à afficher.</p>';

    body.innerHTML = `
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onclick="window._pfGiBackToInput()" class="pf-gi-btn-soft text-xs px-2.5 py-1.5 font-bold">
            ← Retour
          </button>
          <div class="flex items-center gap-1.5 flex-wrap text-[11px]">
            ${window.pfAiAsync.renderChronoBadge(giLastDurationMs, giLastModel)}
            <span class="font-bold">${checkedCount}/${giPendingRows.length} cochée(s)</span>
            ${dupCount ? `<span class="pf-gi-badge-warn">${dupCount} doublon(s)</span>` : ''}
            <button type="button" onclick="window._pfGiSelectAll(true)" class="pf-gi-btn-soft px-2 py-1 text-[10.5px]">Tout</button>
            <button type="button" onclick="window._pfGiSelectAll(false)" class="pf-gi-btn-soft px-2 py-1 text-[10.5px]">Aucun</button>
          </div>
        </div>

        ${balHtml}

        <div class="pf-gi-review-list">
          ${rowsHtml}
        </div>

        <button type="button" onclick="window._pfGiCommit()" class="pf-gi-btn-cta w-full py-3 text-xs sm:text-sm">
          ✅ Fusionner ${checkedCount} opération${checkedCount > 1 ? 's' : ''}${giApplyBalance ? ' + Solde' : ''} dans PatriFlow
        </button>
      </div>
    `;
  }

  function renderPatrimoineReviewStep(body) {
    const pCtx = getPatrimoineContext();
    const checkedCount = giPendingAssets.filter(a => a.checked).length;
    const updCount = giPendingAssets.filter(a => a.checked && a.matchId).length;
    const newCount = checkedCount - updCount;

    const rowsHtml = giPendingAssets.length
      ? giPendingAssets.map((a, i) => {
          const isUpdate = Boolean(a.matchId);
          const diffStr = (isUpdate && a.oldActuel !== null)
            ? `${a.oldActuel.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} € → ${a.actuel.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €`
            : '';
          return `
            <div class="pf-gi-row ${a.checked ? '' : 'is-unchecked'}">
              <div class="flex items-center justify-between gap-2">
                <label class="flex items-center gap-2 cursor-pointer min-w-0 flex-1">
                  <input type="checkbox" ${a.checked ? 'checked' : ''} onchange="window._pfGiUpdateAsset(${i}, 'checked', this.checked)" class="w-4 h-4 accent-indigo-500 rounded shrink-0" />
                  <select onchange="window._pfGiUpdateAsset(${i}, 'pocheKey', this.value)" class="pf-gi-mini-input text-[11px] font-bold max-w-[140px]">
                    ${pCtx.poches.map(p => `<option value="${escHtml(p.key)}" ${p.key === a.pocheKey ? 'selected' : ''}>${escHtml(p.nom)}</option>`).join('')}
                  </select>
                </label>
                ${isUpdate
                  ? `<span class="pf-gi-badge-ok" title="${escHtml(diffStr)}">🔄 Mise à jour</span>`
                  : `<span class="pf-gi-badge-new">🆕 Nouvel actif</span>`}
              </div>

              <input type="text" value="${escHtml(a.nom)}" placeholder="Nom de l'actif..."
                onchange="window._pfGiUpdateAsset(${i}, 'nom', this.value)"
                class="pf-gi-mini-input w-full mt-2 text-xs font-extrabold" />

              ${diffStr ? `<div class="text-[10.5px] text-emerald-300/90 mt-1 font-semibold">Avant → Après : ${escHtml(diffStr)}</div>` : ''}

              <div class="grid grid-cols-3 gap-1.5 mt-2">
                <div>
                  <label class="block text-[9.5px] opacity-70 mb-0.5">Investi (€)</label>
                  <input type="number" step="0.01" min="0" value="${Number(a.investi || 0).toFixed(2)}"
                    onchange="window._pfGiUpdateAsset(${i}, 'investi', this.value)"
                    class="pf-gi-mini-input w-full text-right text-[11px] font-bold" />
                </div>
                <div>
                  <label class="block text-[9.5px] opacity-70 mb-0.5">Actuel (€)</label>
                  <input type="number" step="0.01" min="0" value="${Number(a.actuel || 0).toFixed(2)}"
                    onchange="window._pfGiUpdateAsset(${i}, 'actuel', this.value)"
                    class="pf-gi-mini-input w-full text-right text-[11px] font-extrabold text-sky-300" />
                </div>
                <div>
                  <label class="block text-[9.5px] opacity-70 mb-0.5">Parts / Qté</label>
                  <input type="number" step="0.0001" min="0" value="${Number(a.positions || 1)}"
                    onchange="window._pfGiUpdateAsset(${i}, 'positions', this.value)"
                    class="pf-gi-mini-input w-full text-right text-[11px] font-mono" />
                </div>
              </div>
            </div>
          `;
        }).join('')
      : '<p class="text-center text-xs opacity-70 py-6">Aucun actif détecté.</p>';

    body.innerHTML = `
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onclick="window._pfGiBackToInput()" class="pf-gi-btn-soft text-xs px-2.5 py-1.5 font-bold">
            ← Retour
          </button>
          <div class="flex items-center gap-1.5 flex-wrap text-[11px]">
            ${window.pfAiAsync.renderChronoBadge(giLastDurationMs, giLastModel)}
            <span class="font-bold">${updCount} MAJ · ${newCount} nouveau(x)</span>
            <button type="button" onclick="window._pfGiSelectAll(true)" class="pf-gi-btn-soft px-2 py-1 text-[10.5px]">Tout</button>
            <button type="button" onclick="window._pfGiSelectAll(false)" class="pf-gi-btn-soft px-2 py-1 text-[10.5px]">Aucun</button>
          </div>
        </div>

        <div class="pf-gi-review-list">
          ${rowsHtml}
        </div>

        <button type="button" onclick="window._pfGiCommit()" class="pf-gi-btn-cta w-full py-3 text-xs sm:text-sm">
          ✅ Appliquer ${checkedCount} actif${checkedCount > 1 ? 's' : ''} au Patrimoine
        </button>
      </div>
    `;
  }

  // --- Global Public API ---
  window.openGeminiImportModal = function (modeOrTab, optPocheKey, optTargetAccount) {
    if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
    if (modeOrTab === 'patrimoine' || modeOrTab === 'budget') {
      giMode = modeOrTab;
    } else if (modeOrTab === 'direct' || modeOrTab === 'bridge') {
      giActiveTab = modeOrTab;
    } else {
      giMode = (typeof currentView === 'string' && currentView === 'patrimoine') ? 'patrimoine' : 'budget';
    }
    giTargetAccount = (optTargetAccount && optTargetAccount.pocheKey && optTargetAccount.assetId) ? optTargetAccount : null;
    if (optPocheKey) giTargetPoche = optPocheKey;
    else if (giMode === 'patrimoine') giTargetPoche = 'auto';

    giStep = 'input';
    const modal = ensureModalDom();
    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
    renderModalBody();
    if (typeof playFX === 'function') playFX('tab');
  };

  window.closeGeminiImportModal = function () {
    const modal = document.getElementById('pf-gemini-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    setTimeout(() => modal.classList.add('hidden'), 180);
  };

  window._pfGiSetMode = function (m) {
    if (m !== 'budget' && m !== 'patrimoine') return;
    giMode = m;
    if (m === 'patrimoine') giTargetAccount = null;
    giStep = 'input';
    renderModalBody();
  };

  window._pfGiSetTab = function (tab) {
    giActiveTab = tab;
    giStep = 'input';
    renderModalBody();
  };

  window._pfGiSetTargetPoche = function (pk) {
    giTargetPoche = pk || 'auto';
  };

  window._pfGiCancelAsync = function () {
    const job = pfAiActiveJob;
    if (job && job.controller) {
      try { job.controller.abort(); } catch (_) {}
    }
    if (giAbortController) {
      try { giAbortController.abort(); } catch (_) {}
    }
    if (job && typeof job.onCancel === 'function') {
      try { job.onCancel(); } catch (_) {}
    }
    giBusy = false;
    giAbortController = null;
    stopSharedAsyncJob();
  };

  window._pfGiSaveKey = function () {
    const inp = document.getElementById('pf-gi-apikey-input');
    if (!inp) return;
    const val = inp.value.trim();
    if (!val) {
      if (typeof showToast === 'function') showToast('Collez votre clé API commençant par AIza...', 'warning');
      return;
    }
    saveApiKey(val);
    if (typeof showToast === 'function') showToast('🔑 Clé API Gemini enregistrée dans votre profil JSON !', 'success');
    renderModalBody();
  };

  window._pfGiClearKey = function () {
    saveApiKey('');
    if (typeof showToast === 'function') showToast('Clé API supprimée du profil.', 'info');
    renderModalBody();
  };

  window._pfGiToggleKeyVis = function () {
    const inp = document.getElementById('pf-gi-apikey-input');
    if (inp) inp.type = inp.type === 'password' ? 'text' : 'password';
  };

  window._pfGiSaveModel = function (m) {
    saveSelectedModel(m);
  };

  window._pfGiHandleFiles = async function (fileList) {
    const files = Array.from(fileList || []).filter(f => f && f.type && f.type.startsWith('image/'));
    if (!files.length) return;
    for (const f of files) {
      try {
        const compressed = await compressImageFile(f);
        giSelectedImages.push(compressed);
      } catch (e) {
        if (typeof showToast === 'function') showToast('Image ignorée : ' + e.message, 'warning');
      }
    }
    renderModalBody();
  };

  window._pfGiHandleDrop = function (ev) {
    ev.preventDefault();
    const dz = document.getElementById('pf-gi-dropzone');
    if (dz) dz.classList.remove('is-drag');
    if (ev.dataTransfer && ev.dataTransfer.files) {
      window._pfGiHandleFiles(ev.dataTransfer.files);
    }
  };

  window._pfGiRemoveImg = function (id) {
    giSelectedImages = giSelectedImages.filter(i => i.id !== id);
    renderModalBody();
  };

  window._pfGiRunDirect = callGeminiDirectApi;
  window._pfGiCopyBridge = copyBridgePrompt;
  window._pfGiPasteBridge = pasteBridgeFromClipboard;
  window._pfGiParseBridge = parseBridgeResponse;
  window._pfGiCommit = function () {
    if (giMode === 'patrimoine') commitPatrimoineMerge();
    else commitBudgetMerge();
  };

  window._pfGiBackToInput = function () {
    giStep = 'input';
    renderModalBody();
  };

  window._pfGiToggleBalance = function (checked) {
    giApplyBalance = Boolean(checked);
    renderModalBody();
  };

  window._pfGiSelectAll = function (val) {
    if (giMode === 'patrimoine') giPendingAssets.forEach(a => { a.checked = Boolean(val); });
    else giPendingRows.forEach(r => { r.checked = Boolean(val); });
    renderModalBody();
  };

  window._pfGiUpdateRow = function (idx, field, val) {
    const r = giPendingRows[idx];
    if (!r) return;
    if (field === 'checked') {
      r.checked = Boolean(val);
      renderModalBody();
    } else if (field === 'isNeutral') {
      r.isNeutral = Boolean(val);
      renderModalBody();
    } else if (field === 'type') {
      r.type = val;
      const ctx = getBudgetContext();
      if (val === 'revenu' && !ctx.revCats.includes(r.categorie)) r.categorie = ctx.revCats[0] || 'Salaire';
      if (val === 'epargne') r.categorie = 'Épargne';
      if (val === 'depense' && !ctx.depCats.includes(r.categorie)) r.categorie = ctx.depCats[0] || 'Autres';
      renderModalBody();
    } else if (field === 'montant') {
      const n = Number(String(val).replace(',', '.'));
      if (isFinite(n) && n >= 0) r.montant = Number(n.toFixed(2));
    } else {
      r[field] = val;
    }
  };

  window._pfGiUpdateAsset = function (idx, field, val) {
    const a = giPendingAssets[idx];
    if (!a) return;
    if (field === 'checked') {
      a.checked = Boolean(val);
      renderModalBody();
    } else if (field === 'pocheKey') {
      a.pocheKey = val;
      const m = findBestAssetMatch(val, a.extractedNom || a.nom, '', a.ticker, a.isin);
      a.matchId = m ? m.asset.id : '';
      a.oldActuel = m ? Number(m.asset.actuel || 0) : null;
      renderModalBody();
    } else if (field === 'actuel' || field === 'investi' || field === 'positions') {
      const n = Number(String(val).replace(',', '.'));
      if (isFinite(n) && n >= 0) a[field] = field === 'positions' ? n : Number(n.toFixed(2));
    } else {
      a[field] = val;
    }
  };

  document.addEventListener('paste', (ev) => {
    const modal = document.getElementById('pf-gemini-modal');
    if (!modal || modal.classList.contains('hidden') || giStep !== 'input' || giActiveTab !== 'direct') return;
    const items = ev.clipboardData && ev.clipboardData.items;
    if (!items) return;
    const imgs = [];
    for (const it of items) {
      if (it.type && it.type.startsWith('image/')) {
        const f = it.getAsFile();
        if (f) imgs.push(f);
      }
    }
    if (imgs.length) {
      ev.preventDefault();
      window._pfGiHandleFiles(imgs);
    }
  });
})();


/* ============================================================================
   PatriFlow v14.2.3 — Coach PatriFlow IA + Calendrier Revenus Passifs (12 mois)
   ============================================================================ */
(function () {
  'use strict';

  function escH(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getSavedKey() {
    const k1 = (typeof state !== 'undefined' && state && state.meta && typeof state.meta.geminiApiKey === 'string')
      ? state.meta.geminiApiKey.trim() : '';
    if (k1) return k1;
    try { return (localStorage.getItem('patriflow_gemini_api_key_v1') || '').trim(); } catch (_) { return ''; }
  }

  // --- A. TON COACH IA (Budget du mois + Coach Patrimonial · Asynchrone + Chrono + Sans API) ---
  const pfCoachSessionCache = {
    budget: null,      // { parsed, elapsedMs, usedModel, monthLabel }
    patrimoine: null   // { parsed, elapsedMs, usedModel }
  };

  function ensureCoachModalDom() {
    let modal = document.getElementById('pf-coach-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pf-coach-modal';
      modal.className = 'pf-gi-overlay hidden';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.innerHTML = `
        <div class="pf-gi-dialog" style="max-width: 580px;" onclick="event.stopPropagation()">
          <div class="pf-gi-header">
            <div class="flex items-center gap-2.5 min-w-0">
              <span id="pf-coach-logo" class="pf-gi-logo-badge">🧠</span>
              <div class="min-w-0">
                <h3 id="pf-coach-title" class="font-display font-extrabold text-sm sm:text-base leading-tight truncate">Ton Coach IA</h3>
                <p id="pf-coach-sub" class="text-[11px] opacity-75 truncate">Données 100 % anonymisées · Exécution en arrière-plan</p>
              </div>
            </div>
            <button type="button" onclick="window.closeGeminiCoachModal()" class="pf-gi-close-btn" aria-label="Fermer">✕</button>
          </div>
          <div id="pf-coach-body" class="pf-gi-body"></div>
        </div>
      `;
      modal.addEventListener('click', (e) => { if (e.target === modal) window.closeGeminiCoachModal(); });
      document.body.appendChild(modal);
    }
    return modal;
  }

  function buildBudgetCoachPrompt() {
    const ym = typeof selectedMonth === 'string' ? selectedMonth : new Date().toISOString().slice(0, 7);
    const monthLabel = typeof formatMonthLabel === 'function' ? formatMonthLabel(ym) : ym;
    const b = typeof getBudgetStats === 'function' ? getBudgetStats(ym) : {};
    const p = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: false }) : {};
    const expMap = (b.expected && b.expected.depenses) ? b.expected.depenses : (b.attendusDepenses || {});
    const depMap = b.parCatDepense || b.depensesParCat || {};
    const catSummary = Object.entries(depMap)
      .filter(([, v]) => Number(v) > 0 || Number(expMap[v]) > 0)
      .map(([k, v]) => `${k}: ${Math.round(v)}€ (prévu ${Math.round(Number(expMap[k]) || 0)}€)`)
      .join(', ');

    const prompt = `Tu es Coach PatriFlow, un conseiller financier personnel bienveillant et direct.
Voici les totaux ANONYMISÉS du mois ${monthLabel} (${ym}) :
- Revenus réalisés : ${Math.round(b.revenus || 0)} € (attendus : ${Math.round(b.totalRevenusAttendus || b.revenusAttendus || 0)} €)
- Dépenses réalisées : ${Math.round(b.depenses || 0)} € (attendues : ${Math.round(b.totalDepensesAttendues || b.depensesAttendues || 0)} €)
- Épargne réalisée : ${Math.round(b.epargne || 0)} € (objectif : ${Math.round(b.epargneAttendue || 0)} €)
- Solde fin de mois prévisionnel : ${Math.round(b.soldePrevisionnelFinMois || 0)} € (solde actuel : ${Math.round(b.soldeActuel || 0)} €)
- Taux d'épargne en cours : ${Number(b.tauxEpargneEnCours || 0).toFixed(1)} % (objectif : ${Number(b.tauxEpargneAttendu || 0).toFixed(1)} %)
- Dépenses par poste : ${catSummary || 'aucune'}
- Patrimoine financier total (hors compte courant) : ${Math.round(p.totalActuel || 0)} € (perf. globale : ${Number(p.totalPerfPct || 0).toFixed(1)} %)

Renvoie UNIQUEMENT un JSON valide avec exactement 3 constats courts et actionnables :
{
  "score": "8/10",
  "resume": "Une phrase courte de synthèse globale du mois.",
  "constats": [
    { "emoji": "🎯", "titre": "Titre court", "texte": "Analyse concrète en 1-2 phrases.", "niveau": "good" }
  ]
}
("niveau" vaut "good", "warn" ou "info").`;

    return { prompt, ym, monthLabel };
  }

  function buildPatrimoineCoachPrompt() {
    const ym = typeof selectedMonth === 'string' ? selectedMonth : new Date().toISOString().slice(0, 7);
    const p = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: false }) : {};
    const pWithChk = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: true }) : p;
    const b = typeof getBudgetStats === 'function' ? getBudgetStats(ym) : {};
    const immo = typeof getImmoTotals === 'function' ? getImmoTotals(ym, 'part') : { count: 0, valeur: 0, dette: 0, net: 0, loyers: 0, cashflow: 0, rendementBrut: 0, rendementNet: 0 };
    const avgExp = (typeof getAverageMonthlyRegularExpenses === 'function' ? getAverageMonthlyRegularExpenses() : 0)
      || Number(b.totalDepensesAttendues || 0);

    const totalFin = Number(p.totalActuel || 0);
    const liq = Number(p.liquiditesActuel || 0);
    const inv = Number(p.investedOnlyActuel || 0);
    const checkingBal = Math.max(0, Number(pWithChk.totalActuel || 0) - totalFin);
    const totalBrutGlobal = totalFin + Number(immo.valeur || 0);
    const totalNetGlobal = totalBrutGlobal - Number(immo.dette || 0);
    const safetyMonths = avgExp > 0 ? (liq / avgExp) : 0;

    // Détail anonymisé par enveloppe + concentration max sur 1 seule ligne
    let maxSingleAssetPct = 0;
    const envLines = Object.values(p.poches || {})
      .filter(po => Number(po.actuel || 0) > 0)
      .sort((a, b2) => b2.actuel - a.actuel)
      .map(po => {
        const w = totalFin > 0 ? (po.actuel / totalFin) * 100 : 0;
        const activeAssets = (po.actifs || []).filter(a => a && !a.excludeFromPatrimoine && Number(a.actuel || 0) > 0);
        activeAssets.forEach(a => {
          const f = (a.coOwned && (po.key === 'compte_courant' || po.key === 'livrets' || po.isInvestment === false)) ? 0.5 : 1;
          const pct = totalFin > 0 ? ((Number(a.actuel || 0) * f) / totalFin) * 100 : 0;
          if (pct > maxSingleAssetPct) maxSingleAssetPct = pct;
        });
        return `- ${po.nom} (${po.categorieRisque || (po.isInvestment ? 'Investissement' : 'Précaution')}) : ${Math.round(po.actuel)} € (${w.toFixed(1)} % du fin.), ${activeAssets.length} ligne(s), perf ${Number(po.perfPct || 0).toFixed(1)} %, rdt visé ${Number(po.effectiveExpectedRate || 0).toFixed(1)} %/an`;
      });

    const age = (typeof state !== 'undefined' && state && state.meta && state.meta.age) ? `${state.meta.age} ans` : 'Non renseigné';
    const goalsList = (typeof state !== 'undefined' && state && Array.isArray(state.objectifs) ? state.objectifs : []);
    const goalsSummary = goalsList.length
      ? `${goalsList.length} objectif(s) configuré(s)`
      : 'Aucun objectif défini';

    const immoLines = immo.count > 0
      ? [
          `- Biens détenus (quote-part utilisateur) : ${immo.count} bien(s)`,
          `- Valeur brute immo (ma part) : ${Math.round(immo.valeur)} € · Capital restant dû : ${Math.round(immo.dette)} € · Immo net : ${Math.round(immo.net)} €`,
          `- Loyers mensuels (ma part) : ${Math.round(immo.loyers)} €/mois · Cash-flow net : ${Math.round(immo.cashflow)} €/mois · Rendement brut : ${Number(immo.rendementBrut || 0).toFixed(1)} %`
        ].join('\n')
      : '- Aucun bien immobilier renseigné.';

    const prompt = `Tu es un conseiller en gestion de patrimoine (CGP) indépendant, pédagogique, lucide et pragmatique (cadre fiscal français : PEA, CTO, Assurance-Vie, Livrets réglementés, Immobilier, Crypto, Crowdlending).
Voici le bilan patrimonial 100 % ANONYMISÉ de l'utilisateur :
- Âge : ${age}
- Patrimoine global BRUT (Financier hors compte courant + Immo) : ${Math.round(totalBrutGlobal)} €
- Patrimoine global NET (après déduction des dettes immo) : ${Math.round(totalNetGlobal)} €
- Patrimoine financier (hors compte courant) : ${Math.round(totalFin)} € (Investi : ${Math.round(inv)} € à ${Number(p.investedOnlyPerfPct || 0).toFixed(1)} % · Précaution/Livrets : ${Math.round(liq)} € · Compte courant : ${Math.round(checkingBal)} €)
- Matelas de sécurité (Précaution / dépenses moyennes mensuelles ~${Math.round(avgExp)} €) : ${avgExp > 0 ? safetyMonths.toFixed(1) + ' mois' : 'non calculable'}
- Concentration maximale sur une seule ligne financière : ${maxSingleAssetPct.toFixed(1)} % du financier
- Rendement annuel pondéré visé (financier) : ${Number(p.globalExpectedRate || 0).toFixed(2)} %/an (~${Math.round(p.globalExpectedAnnualGain || 0)} €/an)
- Capacité d'épargne mensuelle attendue : ${Math.round(b.epargneAttendue || 0)} €/mois (taux d'épargne visé : ${Number(b.tauxEpargneAttendu || 0).toFixed(1)} %)
- Objectifs : ${goalsSummary}

RÉPARTITION PAR ENVELOPPE FINANCIÈRE :
${envLines.length ? envLines.join('\n') : '- Aucune enveloppe financière renseignée.'}

IMMOBILIER (QUOTE-PART) :
${immoLines}

Mission : réalise un audit patrimonial clair, équilibré et concret (points forts, risques/déséquilibres éventuels, enveloppes fiscales, matelas de sécurité, diversification, effet de levier immo).
Renvoie UNIQUEMENT un objet JSON valide (aucun texte autour) au format exact :
{
  "score": "8,1/10",
  "profil_risque": "Dynamique maîtrisé",
  "resume": "Synthèse patrimoniale percutante en 1-2 phrases.",
  "constats": [
    { "emoji": "⚖️", "titre": "Allocation & Diversification", "texte": "Constat chiffré et conseil concret en 1-2 phrases.", "niveau": "good" },
    { "emoji": "🛡️", "titre": "Matelas de sécurité", "texte": "Analyse de la liquidité en mois de dépenses.", "niveau": "info" },
    { "emoji": "🏛️", "titre": "Enveloppes & Fiscalité / Immo", "texte": "Analyse PEA/CTO/AV/Immobilier & levier.", "niveau": "warn" },
    { "emoji": "📈", "titre": "Couple Rendement / Risque", "texte": "Analyse de la concentration et du rendement visé.", "niveau": "good" }
  ],
  "prochaine_etape": "L'action concrète n°1 recommandée pour les 3 à 6 prochains mois (1-2 phrases)."
}
("niveau" vaut "good", "warn" ou "info").`;

    return { prompt };
  }

  function renderCoachHubView() {
    const modal = ensureCoachModalDom();
    const logoEl = document.getElementById('pf-coach-logo');
    const titleEl = document.getElementById('pf-coach-title');
    const subEl = document.getElementById('pf-coach-sub');
    const body = document.getElementById('pf-coach-body');
    if (!body) return;

    if (logoEl) logoEl.textContent = '🧠';
    if (titleEl) titleEl.textContent = 'Ton Coach IA';
    if (subEl) subEl.textContent = 'Choisissez votre analyse · 100 % anonymisée & asynchrone';

    const hasKey = Boolean(getSavedKey());
    const ym = typeof selectedMonth === 'string' ? selectedMonth : new Date().toISOString().slice(0, 7);
    const monthLabel = typeof formatMonthLabel === 'function' ? formatMonthLabel(ym) : ym;
    const p = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: false }) : {};
    const immo = typeof getImmoTotals === 'function' ? getImmoTotals(ym, 'part') : { count: 0, net: 0 };
    const envCount = Object.values(p.poches || {}).filter(po => Number(po.actuel || 0) > 0).length;

    const cachedBudget = pfCoachSessionCache.budget;
    const cachedPat = pfCoachSessionCache.patrimoine;

    body.innerHTML = `
      <div class="space-y-3">
        <!-- Carte 1 : Coach IA Budget du mois -->
        <div class="pf-coach-choice-card is-budget space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-9 h-9 rounded-xl bg-indigo-500/25 border border-indigo-400/40 flex items-center justify-center text-lg shrink-0">💳</span>
              <div class="min-w-0">
                <div class="text-xs sm:text-sm font-display font-extrabold text-white truncate">Coach IA · Budget du mois</div>
                <div class="text-[10.5px] text-indigo-200/85 truncate">${escH(monthLabel)} · Revenus, dépenses & taux d'épargne</div>
              </div>
            </div>
            ${cachedBudget ? `<button type="button" onclick="window._pfCoachShowCached('budget')" class="px-2 py-1 rounded-lg bg-white/12 hover:bg-white/20 text-[10px] font-extrabold text-sky-200 shrink-0 transition">👁️ Revoir</button>` : ''}
          </div>
          <p class="text-[11px] text-slate-200/90 leading-relaxed">
            Identifie vos postes en dérive, évalue votre rythme d'épargne du mois et dégage <strong>3 constats concrets</strong> à partir de vos totaux anonymisés.
          </p>
          <div class="flex items-center gap-2 pt-0.5">
            ${hasKey
              ? `<button type="button" onclick="window._pfCoachRun('budget')" class="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 text-white text-xs font-extrabold shadow-sm active:scale-[0.98] transition">
                   ⚡ Analyser mon budget
                 </button>`
              : `<button type="button" onclick="window._pfCoachCopyPrompt('budget', true)" class="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 text-white text-xs font-extrabold shadow-sm active:scale-[0.98] transition">
                   🚀 Copier & ouvrir Gemini
                 </button>`
            }
            <button type="button" onclick="window._pfCoachCopyPrompt('budget', false)" title="Copier le prompt anonymisé (mode sans clé API)" class="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/18 text-[11px] font-bold text-slate-200 shrink-0 transition">
              📋 Prompt
            </button>
          </div>
        </div>

        <!-- Carte 2 : Coach Patrimonial -->
        <div class="pf-coach-choice-card is-patrimoine space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-9 h-9 rounded-xl bg-emerald-500/25 border border-emerald-400/40 flex items-center justify-center text-lg shrink-0">🏛️</span>
              <div class="min-w-0">
                <div class="text-xs sm:text-sm font-display font-extrabold text-white truncate">Coach Patrimonial</div>
                <div class="text-[10.5px] text-emerald-200/85 truncate">${envCount} enveloppe${envCount > 1 ? 's' : ''}${immo.count > 0 ? ` · ${immo.count} bien${immo.count > 1 ? 's' : ''} immo` : ''} · Audit CGP complet</div>
              </div>
            </div>
            ${cachedPat ? `<button type="button" onclick="window._pfCoachShowCached('patrimoine')" class="px-2 py-1 rounded-lg bg-white/12 hover:bg-white/20 text-[10px] font-extrabold text-emerald-200 shrink-0 transition">👁️ Revoir</button>` : ''}
          </div>
          <p class="text-[11px] text-slate-200/90 leading-relaxed">
            Analyse votre patrimoine global : <strong>allocation & diversification</strong>, matelas de sécurité, enveloppes fiscales (PEA/CTO/AV), immobilier & levier, plus votre <strong>priorité d'action n°1</strong>.
          </p>
          <div class="flex items-center gap-2 pt-0.5">
            ${hasKey
              ? `<button type="button" onclick="window._pfCoachRun('patrimoine')" class="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-extrabold shadow-sm active:scale-[0.98] transition">
                   ⚡ Auditer mon patrimoine
                 </button>`
              : `<button type="button" onclick="window._pfCoachCopyPrompt('patrimoine', true)" class="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-extrabold shadow-sm active:scale-[0.98] transition">
                   🚀 Copier & ouvrir Gemini
                 </button>`
            }
            <button type="button" onclick="window._pfCoachCopyPrompt('patrimoine', false)" title="Copier le prompt anonymisé (mode sans clé API)" class="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/18 text-[11px] font-bold text-slate-200 shrink-0 transition">
              📋 Prompt
            </button>
          </div>
        </div>

        ${typeof window.pfBuildCoachHubExtrasHtml === 'function' ? window.pfBuildCoachHubExtrasHtml() : ''}

        ${!hasKey
          ? `<div class="px-3 py-2 rounded-xl bg-amber-500/12 border border-amber-400/30 text-[10.5px] text-amber-200 flex items-center justify-between gap-2">
               <span>🔑 Ajoutez votre clé gratuite Gemini pour lancer en 1 clic en arrière-plan.</span>
               <button type="button" onclick="window.closeGeminiCoachModal(); window.openGeminiImportModal && window.openGeminiImportModal('budget');" class="px-2.5 py-1 rounded-lg bg-amber-500 text-white font-extrabold shrink-0">Configurer</button>
             </div>`
          : `<div class="text-[10.5px] text-center opacity-70">🔒 Seuls vos totaux agrégés (sans nom, banque ni numéro de compte) sont transmis.</div>`
        }
      </div>
    `;

    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
  }

  function renderCoachResultView(mode, payload) {
    const modal = ensureCoachModalDom();
    const logoEl = document.getElementById('pf-coach-logo');
    const titleEl = document.getElementById('pf-coach-title');
    const subEl = document.getElementById('pf-coach-sub');
    const body = document.getElementById('pf-coach-body');
    if (!body || !payload || !payload.parsed) return;

    const isPat = mode === 'patrimoine';
    const parsed = payload.parsed;
    const constats = Array.isArray(parsed.constats) ? parsed.constats : [];

    if (logoEl) logoEl.textContent = isPat ? '🏛️' : '💳';
    if (titleEl) titleEl.textContent = isPat ? 'Coach Patrimonial · IA' : 'Coach Budget · IA';
    if (subEl) subEl.textContent = isPat
      ? 'Audit patrimonial global · Données 100 % anonymisées'
      : `Bilan ${payload.monthLabel || ''} · Données 100 % anonymisées`;

    const profilBadge = isPat && parsed.profil_risque
      ? `<span class="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold bg-emerald-500/20 text-emerald-200 border border-emerald-400/35">${escH(parsed.profil_risque)}</span>`
      : '';

    const nextStepHtml = isPat && parsed.prochaine_etape
      ? `
        <div class="p-3 rounded-2xl border border-indigo-400/45 bg-gradient-to-r from-indigo-500/18 to-sky-500/14 space-y-1">
          <div class="text-[11px] font-extrabold text-sky-200 flex items-center gap-1.5">
            <span>🎯</span>
            <span>Priorité d'action recommandée</span>
          </div>
          <p class="text-[11.5px] text-white/95 leading-relaxed">${escH(parsed.prochaine_etape)}</p>
        </div>
      `
      : '';

    body.innerHTML = `
      <div class="space-y-3">
        <div class="pf-gi-balance-box">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[10.5px] font-bold uppercase tracking-wider opacity-75">${isPat ? 'Bilan Patrimonial Global' : 'Bilan ' + escH(payload.monthLabel || '')}</span>
              ${profilBadge}
              ${window.pfAiAsync.renderChronoBadge(payload.elapsedMs, payload.usedModel)}
            </div>
            <div class="text-xs font-extrabold mt-1 leading-snug">${escH(parsed.resume || (isPat ? 'Synthèse de votre patrimoine' : 'Synthèse de votre mois'))}</div>
          </div>
          <span class="px-2.5 py-1 rounded-xl bg-white/15 text-sm font-black shrink-0">${escH(parsed.score || '✨')}</span>
        </div>

        <div class="space-y-2">
          ${constats.map(c => {
            const cls = c.niveau === 'warn'
              ? 'border-amber-400/45 bg-amber-500/10'
              : (c.niveau === 'good' ? 'border-emerald-400/45 bg-emerald-500/10' : 'border-sky-400/35 bg-sky-500/10');
            return `
              <div class="p-3 rounded-2xl border ${cls} space-y-1">
                <div class="text-xs font-extrabold flex items-center gap-1.5">
                  <span>${escH(c.emoji || '💡')}</span>
                  <span>${escH(c.titre || 'Constat')}</span>
                </div>
                <p class="text-[11.5px] opacity-90 leading-relaxed">${escH(c.texte || '')}</p>
              </div>
            `;
          }).join('')}
        </div>

        ${nextStepHtml}

        <div class="flex items-center gap-2 pt-1">
          <button type="button" onclick="window._pfCoachBackToHub()" class="pf-gi-btn-soft px-3 py-2.5 text-xs font-bold shrink-0">← Coachs</button>
          <button type="button" onclick="window._pfCoachRun('${isPat ? 'patrimoine' : 'budget'}')" class="pf-gi-btn-soft px-3 py-2.5 text-xs font-bold shrink-0" title="Relancer une nouvelle analyse">🔄</button>
          <button type="button" onclick="window.closeGeminiCoachModal()" class="flex-1 py-2.5 px-4 rounded-xl bg-white/14 hover:bg-white/20 text-white text-xs font-extrabold transition">Fermer</button>
        </div>
      </div>
    `;

    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
  }

  window.openGeminiCoachModal = function (directMode = null) {
    if (directMode === 'budget' || directMode === 'patrimoine') {
      window._pfCoachRun(directMode);
      return;
    }
    renderCoachHubView();
    if (typeof playFX === 'function') playFX('tab');
  };

  window._pfCoachBackToHub = function () {
    renderCoachHubView();
  };

  window._pfCoachShowCached = function (mode) {
    const key = mode === 'patrimoine' ? 'patrimoine' : 'budget';
    if (pfCoachSessionCache[key]) {
      renderCoachResultView(key, pfCoachSessionCache[key]);
      if (typeof playFX === 'function') playFX('tab');
    } else {
      window._pfCoachRun(key);
    }
  };

  window._pfCoachCopyPrompt = async function (mode, openGemini) {
    const isPat = mode === 'patrimoine';
    const built = isPat ? buildPatrimoineCoachPrompt() : buildBudgetCoachPrompt();
    const promptText = built.prompt;
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(promptText);
        copied = true;
      }
    } catch (_) {}
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = promptText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        copied = true;
      } catch (_) {}
    }
    if (typeof showToast === 'function') {
      showToast(
        copied
          ? `📋 Prompt ${isPat ? 'Coach Patrimonial' : 'Coach Budget'} copié ! Collez-le dans Gemini.`
          : 'Impossible de copier automatiquement.',
        copied ? 'success' : 'warning'
      );
    }
    if (openGemini) {
      try { window.open('https://gemini.google.com/app', '_blank', 'noopener'); } catch (_) {}
    }
  };

  window._pfCoachRun = async function (mode) {
    const isPat = mode === 'patrimoine';
    const apiKey = getSavedKey();
    if (!apiKey) {
      if (typeof showToast === 'function') showToast('Renseignez votre clé API dans Import Gemini ou utilisez le bouton 📋 Prompt.', 'warning');
      renderCoachHubView();
      return;
    }
    if (window.pfAiAsync && window.pfAiAsync.isBusy()) {
      if (typeof showToast === 'function') showToast('Une analyse IA est déjà en cours en arrière-plan.', 'info');
      return;
    }

    // Fermer la fenêtre sélecteur immédiatement et passer en mode asynchrone
    window.closeGeminiCoachModal();

    const built = isPat ? buildPatrimoineCoachPrompt() : buildBudgetCoachPrompt();
    const asyncJob = window.pfAiAsync.start(
      isPat ? '🏛️ Coach Patrimonial IA en cours…' : '💳 Coach IA Budget en cours…',
      isPat
        ? 'Audit anonymisé du patrimoine global · réouverture automatique'
        : 'Analyse anonymisée du mois · réouverture automatique'
    );
    const signal = asyncJob.signal;
    const startedAt = asyncJob.startedAt;

    try {
      const candidates = [];
      try {
        const mRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`, { signal });
        if (mRes.ok) {
          const md = await mRes.json();
          const flashes = (md.models || [])
            .filter(m => m.name && Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
            .map(m => m.name.replace(/^models\//, ''))
            .filter(id => /gemini.*flash/i.test(id) && !/audio|tts|image|live|embedding|lite-preview/i.test(id));
          flashes.slice(0, 3).forEach(id => { if (!candidates.includes(id)) candidates.push(id); });
        }
      } catch (e) {
        if (signal && signal.aborted) throw new Error('ABORTED');
      }
      ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite'].forEach(id => {
        if (!candidates.includes(id)) candidates.push(id);
      });

      let parsed = null;
      let usedModel = '';
      let lastErr = 'Réponse Gemini indisponible';

      for (const model of candidates.slice(0, 4)) {
        if (signal && signal.aborted) throw new Error('ABORTED');
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: built.prompt }] }],
            generationConfig: { temperature: 0.3, responseMimeType: 'application/json' }
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          lastErr = (data.error && data.error.message) || `Erreur HTTP ${res.status}`;
          if (res.status === 401 || res.status === 403) break;
          continue;
        }
        const txt = (((data.candidates || [])[0] || {}).content?.parts || []).map(x => x.text || '').join('\n');
        const mJson = txt.match(/\{[\s\S]*\}/);
        try {
          parsed = JSON.parse(mJson ? mJson[0] : txt);
          usedModel = model;
          break;
        } catch (_) {
          lastErr = 'JSON Coach IA invalide';
        }
      }

      if (signal && signal.aborted) return;
      if (!parsed) throw new Error(lastErr);

      const elapsedMs = window.pfAiAsync.stop() || Math.max(0, Date.now() - startedAt);
      const resultPayload = {
        parsed,
        elapsedMs,
        usedModel,
        monthLabel: built.monthLabel || ''
      };
      pfCoachSessionCache[isPat ? 'patrimoine' : 'budget'] = resultPayload;
      if (typeof window.pfCoachRecordHistory === 'function') {
        window.pfCoachRecordHistory(isPat ? 'patrimoine' : 'budget', resultPayload);
      }

      renderCoachResultView(isPat ? 'patrimoine' : 'budget', resultPayload);
      if (typeof playFX === 'function') playFX('revenu');
      if (typeof showToast === 'function') {
        showToast(
          `${isPat ? '🏛️ Bilan Coach Patrimonial' : '💳 Bilan Coach Budget'} prêt (${window.pfAiAsync.formatDuration(elapsedMs)}) !`,
          'success'
        );
      }
    } catch (err) {
      const wasAborted = (err && (err.name === 'AbortError' || err.message === 'ABORTED')) || (signal && signal.aborted);
      window.pfAiAsync.stop();
      if (wasAborted) {
        if (typeof showToast === 'function') showToast('Analyse Coach IA annulée.', 'info');
      } else {
        if (typeof showToast === 'function') {
          showToast('Erreur Coach IA : ' + (err && err.message ? err.message : String(err)), 'error');
        }
      }
    }
  };

  window.closeGeminiCoachModal = function () {
    const modal = document.getElementById('pf-coach-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    setTimeout(() => modal.classList.add('hidden'), 180);
  };

  // --- B. CALENDRIER DES REVENUS PASSIFS (12 MOIS PRÉVISIONNEL) ---
  window.openPassiveCalendarModal = function () {
    let modal = document.getElementById('pf-passive-cal-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pf-passive-cal-modal';
      modal.className = 'pf-gi-overlay hidden';
      modal.innerHTML = `
        <div class="pf-gi-dialog" onclick="event.stopPropagation()">
          <div class="pf-gi-header">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="pf-gi-logo-badge">📅</span>
              <div class="min-w-0">
                <h3 class="font-display font-extrabold text-sm sm:text-base leading-tight truncate">Calendrier Revenus Passifs</h3>
                <p class="text-[11px] opacity-75 truncate">Prévisionnel 12 mois (Immo + Enveloppes)</p>
              </div>
            </div>
            <button type="button" onclick="window.closePassiveCalendarModal()" class="pf-gi-close-btn">✕</button>
          </div>
          <div id="pf-passive-cal-body" class="pf-gi-body"></div>
        </div>
      `;
      modal.addEventListener('click', (e) => { if (e.target === modal) window.closePassiveCalendarModal(); });
      document.body.appendChild(modal);
    }

    const body = document.getElementById('pf-passive-cal-body');
    const pStats = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: false }) : { poches: {} };
    const ym = typeof selectedMonth === 'string' ? selectedMonth : new Date().toISOString().slice(0, 7);
    const immoStats = typeof getImmoTotals === 'function' ? getImmoTotals(ym, 'part') : { cashflow: 0 };
    const bStats = typeof getBudgetStats === 'function' ? getBudgetStats(ym) : { depensesAttendues: 0, depenses: 0 };

    const immoMonthly = Math.max(0, Number(immoStats.cashflow || 0));
    const sources = [];
    if (immoMonthly > 0) {
      sources.push({ nom: 'Cash-flow Immobilier', monthly: immoMonthly, couleur: '#10B981', freq: 'mensuel' });
    }
    Object.values(pStats.poches || {}).forEach(p => {
      const val = Number(p.actuel || 0);
      const rate = Number(p.tauxAttendu || 0);
      if (val > 0 && rate > 0) {
        const yearly = val * (rate / 100);
        const isLivret = /livret|pel|ldds/i.test(p.nom || '');
        sources.push({
          nom: p.nom,
          monthly: yearly / 12,
          yearly,
          couleur: p.couleur || '#6366F1',
          freq: isLivret ? 'annuel_dec' : 'mensuel'
        });
      }
    });

    const now = new Date();
    const months = [];
    const monthNames = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const mIdx = d.getMonth();
      let totalM = 0;
      sources.forEach(s => {
        if (s.freq === 'annuel_dec') {
          if (mIdx === 11) totalM += s.yearly;
        } else {
          totalM += s.monthly;
        }
      });
      months.push({ label: `${monthNames[mIdx]} ${String(d.getFullYear()).slice(2)}`, total: totalM, isDec: mIdx === 11 });
    }

    const totalYear = months.reduce((s, m) => s + m.total, 0);
    const avgMonth = totalYear / 12;
    const maxM = Math.max(1, ...months.map(m => m.total));
    const refExpenses = Number(bStats.depensesAttendues || bStats.depenses || 0);
    const covPct = refExpenses > 0 ? Math.min(100, (avgMonth / refExpenses) * 100) : 0;
    const fmtR = (v) => Math.round(Number(v) || 0).toLocaleString('fr-FR') + ' €';

    body.innerHTML = `
      <div class="space-y-3">
        <div class="grid grid-cols-2 gap-2">
          <div class="pf-gi-card">
            <div class="text-[10px] font-bold uppercase opacity-70">Moyenne mensuelle</div>
            <div class="text-lg font-black text-emerald-300 mt-0.5 pf-secret">${fmtR(avgMonth)} / mois</div>
            <div class="text-[10.5px] opacity-75 pf-secret">Soit ${fmtR(totalYear)} / an</div>
          </div>
          <div class="pf-gi-card">
            <div class="text-[10px] font-bold uppercase opacity-70">Couverture dépenses</div>
            <div class="text-lg font-black text-sky-300 mt-0.5">${covPct.toFixed(1).replace('.', ',')} %</div>
            <div class="text-[10.5px] opacity-75">sur ${fmtR(refExpenses)}/mois</div>
          </div>
        </div>

        <div class="pf-gi-card space-y-2">
          <div class="text-[11px] font-extrabold">Projection mois par mois (12 mois)</div>
          <div class="grid grid-cols-6 gap-1.5 pt-1">
            ${months.map(m => {
              const hPct = Math.max(14, Math.round((m.total / maxM) * 100));
              return `
                <div class="flex flex-col items-center gap-1">
                  <div class="text-[9.5px] font-extrabold pf-secret">${Math.round(m.total)}€</div>
                  <div class="w-full h-16 rounded-lg bg-white/5 flex items-end overflow-hidden p-0.5">
                    <div class="w-full rounded-md ${m.isDec ? 'bg-gradient-to-t from-emerald-500 to-amber-400' : 'bg-gradient-to-t from-indigo-500 to-sky-400'}" style="height:${hPct}%"></div>
                  </div>
                  <div class="text-[9.5px] opacity-75 font-bold">${m.label}</div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="pf-gi-card space-y-1.5">
          <div class="text-[11px] font-extrabold mb-1">Détail par source active</div>
          ${sources.length
            ? sources.map(s => `
                <div class="flex items-center justify-between text-xs py-1 border-b border-white/10 last:border-0">
                  <span class="flex items-center gap-2 min-w-0">
                    <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${s.couleur}"></span>
                    <span class="truncate font-bold">${escH(s.nom)}</span>
                  </span>
                  <span class="font-extrabold text-emerald-300 shrink-0 pf-secret">+${fmtR(s.monthly)}/mois</span>
                </div>
              `).join('')
            : '<div class="text-xs opacity-70">Renseignez un rendement visé sur vos enveloppes pour alimenter ce calendrier.</div>'}
        </div>
      </div>
    `;

    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
    if (typeof playFX === 'function') playFX('tab');
  };

  window.closePassiveCalendarModal = function () {
    const modal = document.getElementById('pf-passive-cal-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    setTimeout(() => modal.classList.add('hidden'), 180);
  };
})();


/* ============================================================================
 * PatriFlow v14.2.3 — Estimation Immobilière par IA (Gemini + Web Grounding)
 * - Pop-in dédiée accessible depuis #immo-modal (Création, Édition & Simulation)
 * - Pré-remplissage intelligent depuis la fiche du bien + estimationMeta sauvé
 * - Appel API Gemini avec Google Search Grounding (repli auto sans grounding)
 * - Retourne 3 fourchettes (prudente / recommandée / haute), €/m², justification
 *   et sources web vérifiées, avec application en 1 clic dans Valeur actuelle (€).
 * ============================================================================ */
(function () {
  'use strict';

  const FALLBACK_FLASH_MODELS = [
    'gemini-2.5-flash',
    'gemini-flash-latest',
    'gemini-2.5-flash-lite',
    'gemini-3.0-flash',
    'gemini-3.0-flash-preview'
  ];

  const TYPE_OPTIONS = [
    { id: 'appartement', label: '🏢 Appartement' },
    { id: 'maison', label: '🏠 Maison' },
    { id: 'immeuble', label: '🏬 Immeuble' },
    { id: 'parking', label: '🅿️ Parking / Box' }
  ];

  const USAGE_OPTIONS = [
    { id: 'residence_principale', label: '🔑 Résidence princ.' },
    { id: 'locatif_nu', label: '📄 Locatif nu' },
    { id: 'locatif_meuble', label: '🛋️ Locatif meublé' },
    { id: 'colocation', label: '👥 Colocation' }
  ];

  const ETAT_OPTIONS = [
    { id: 'a_renover', label: '🔨 À rénover' },
    { id: 'a_rafraichir', label: '🎨 À rafraîchir' },
    { id: 'bon_etat', label: '✅ Bon état' },
    { id: 'refait_neuf', label: '✨ Refait à neuf' }
  ];

  const DPE_OPTIONS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'inconnu'];

  const ATOUTS_OPTIONS = [
    { id: 'balcon', label: '🌿 Balcon / Terrasse' },
    { id: 'jardin', label: '🌳 Jardin' },
    { id: 'parking', label: '🚗 Garage / Parking' },
    { id: 'cave', label: '📦 Cave / Cellier' },
    { id: 'vue_piscine', label: '🏊 Piscine / Vue dégagée' },
    { id: 'meuble', label: '🛋️ Meublé / Équipé' },
    { id: 'travaux_copro', label: '⚠️ Travaux copro prévus', warn: true }
  ];

  const PERIOD_OPTIONS = [
    { id: 'inconnue', label: 'Inconnue' },
    { id: 'avant_1950', label: 'Avant 1950 (Ancien)' },
    { id: '1950_1980', label: '1950 – 1980' },
    { id: '1980_2010', label: '1980 – 2010' },
    { id: 'apres_2010', label: 'Récent / Neuf (> 2010)' }
  ];

  let immoAiDraft = null;
  let immoAiResult = null;
  let immoAiBusy = false;
  let immoAiError = '';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtEur(v) {
    const n = Math.round(Number(v) || 0);
    return n.toLocaleString('fr-FR') + ' €';
  }

  function getSavedGeminiKey() {
    const k1 = (typeof state !== 'undefined' && state && state.meta && typeof state.meta.geminiApiKey === 'string')
      ? state.meta.geminiApiKey.trim() : '';
    if (k1) return k1;
    try { return (localStorage.getItem('patriflow_gemini_api_key_v1') || '').trim(); } catch (_) { return ''; }
  }

  function readLiveImmoFormContext() {
    const nom = (document.getElementById('immo-nom')?.value || '').trim();
    const surface = parseFloat(document.getElementById('immo-surface')?.value) || 0;
    const prixAchat = parseFloat(document.getElementById('immo-prix-achat')?.value) || 0;
    const valeurActuelle = parseFloat(document.getElementById('immo-valeur-actuelle')?.value) || 0;
    const rawLoyers = (document.getElementById('immo-loyers-text')?.value || '')
      .split('\n').map(l => l.trim()).filter(Boolean);
    let totalLoyers = 0;
    rawLoyers.forEach(line => {
      const parts = line.split(':');
      const v = parts.length >= 2 ? parseFloat(parts[1].replace(',', '.')) : parseFloat(line.replace(',', '.'));
      if (!isNaN(v) && v > 0) totalLoyers += v;
    });

    const toM = (amt, per) => {
      const n = parseFloat(amt) || 0;
      if (per === 'quarterly') return n / 3;
      if (per === 'yearly') return n / 12;
      return n;
    };
    const coproM = toM(document.getElementById('immo-copro')?.value, document.getElementById('immo-copro-period')?.value || 'monthly');
    const impotsAn = toM(document.getElementById('immo-impots')?.value, document.getElementById('immo-impots-period')?.value || 'yearly') * 12;

    return {
      nom,
      surface,
      prixAchat,
      valeurActuelle,
      loyersCount: rawLoyers.length,
      loyersMensuels: Math.round(totalLoyers),
      coproMensuel: Math.round(coproM),
      taxeFonciereAn: Math.round(impotsAn)
    };
  }

  function inferDefaultsFromContext(ctx, saved) {
    const base = (saved && typeof saved === 'object') ? saved : {};
    const nomLower = (ctx.nom || '').toLowerCase();

    let defaultType = 'appartement';
    if (/maison|villa|pavillon/i.test(nomLower)) defaultType = 'maison';
    else if (/immeuble/i.test(nomLower)) defaultType = 'immeuble';
    else if (/parking|garage|box/i.test(nomLower)) defaultType = 'parking';

    let defaultUsage = 'residence_principale';
    if (/coloc/i.test(nomLower) || ctx.loyersCount >= 2) defaultUsage = 'colocation';
    else if (ctx.loyersCount === 1) defaultUsage = 'locatif_meuble';

    const cpMatch = (ctx.nom || '').match(/\b(\d{5})\b/);
    const defaultCp = cpMatch ? cpMatch[1] : '';

    return {
      codePostal: base.codePostal !== undefined ? String(base.codePostal) : defaultCp,
      ville: base.ville !== undefined ? String(base.ville) : '',
      quartier: base.quartier !== undefined ? String(base.quartier) : '',
      typeBien: base.typeBien || defaultType,
      usage: base.usage || defaultUsage,
      surface: ctx.surface > 0 ? ctx.surface : (Number(base.surface) || ''),
      pieces: base.pieces !== undefined ? String(base.pieces) : '',
      chambres: base.chambres !== undefined ? String(base.chambres) : '',
      terrain: base.terrain !== undefined ? String(base.terrain) : '',
      etage: base.etage !== undefined ? String(base.etage) : '',
      ascenseur: Boolean(base.ascenseur),
      periode: base.periode || 'inconnue',
      etat: base.etat || 'bon_etat',
      dpe: base.dpe || 'inconnu',
      atouts: Array.isArray(base.atouts) ? [...base.atouts] : [],
      notes: base.notes !== undefined ? String(base.notes) : '',
      useWebSearch: base.useWebSearch !== false,
      lastEstimate: base.lastEstimate || null
    };
  }

  function extractJsonObject(rawText) {
    if (!rawText || typeof rawText !== 'string') return null;
    let txt = rawText.trim();
    const fence = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence && fence[1]) txt = fence[1].trim();
    const first = txt.indexOf('{');
    const last = txt.lastIndexOf('}');
    if (first === -1 || last === -1 || last <= first) return null;
    const candidate = txt.slice(first, last + 1);
    try {
      return JSON.parse(candidate);
    } catch (_) {
      // Nettoyage virgules traînantes éventuelles
      try {
        return JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1'));
      } catch (__) {
        return null;
      }
    }
  }

  function buildEstimationPrompt(draft, ctx) {
    const typeLbl = (TYPE_OPTIONS.find(x => x.id === draft.typeBien)?.label || draft.typeBien).replace(/^[^\wÀ-ÿ]+\s*/, '');
    const usageLbl = (USAGE_OPTIONS.find(x => x.id === draft.usage)?.label || draft.usage).replace(/^[^\wÀ-ÿ]+\s*/, '');
    const etatLbl = (ETAT_OPTIONS.find(x => x.id === draft.etat)?.label || draft.etat).replace(/^[^\wÀ-ÿ]+\s*/, '');
    const periodLbl = PERIOD_OPTIONS.find(x => x.id === draft.periode)?.label || 'Inconnue';
    const atoutsList = (draft.atouts || [])
      .map(id => (ATOUTS_OPTIONS.find(o => o.id === id)?.label || id).replace(/^[^\wÀ-ÿ]+\s*/, ''));
    const surfaceVal = Number(draft.surface) || Number(ctx.surface) || 0;
    const todayIso = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);

    const lines = [
      `Tu es un expert en estimation immobilière française (marché actuel à la date du ${todayIso}).`,
      `Estime la valeur vénale actuelle réaliste du bien décrit ci-dessous en croisant les prix récents au m² de la commune/quartier (type DVF, MeilleursAgents, Notaires de France) et, si le bien est loué, son rendement locatif.`,
      '',
      '=== FICHE DU BIEN ===',
      `- Intitulé : ${ctx.nom || 'Bien immobilier'}`,
      `- Localisation : ${[draft.codePostal, draft.ville, draft.quartier].filter(Boolean).join(' · ') || 'Non précisée'}`,
      `- Type de bien : ${typeLbl}`,
      `- Usage : ${usageLbl}`,
      `- Surface habitable : ${surfaceVal > 0 ? surfaceVal + ' m²' : 'Non renseignée'}`,
      draft.pieces ? `- Nombre de pièces : ${draft.pieces}` : null,
      draft.chambres !== '' ? `- Nombre de chambres : ${draft.chambres}` : null,
      (draft.typeBien === 'maison' || draft.typeBien === 'immeuble') && draft.terrain ? `- Surface terrain : ${draft.terrain} m²` : null,
      draft.typeBien === 'appartement' && draft.etage !== '' ? `- Étage : ${draft.etage} (${draft.ascenseur ? 'avec ascenseur' : 'sans ascenseur'})` : null,
      `- Période de construction : ${periodLbl}`,
      `- État général : ${etatLbl}`,
      `- DPE : ${draft.dpe === 'inconnu' ? 'Inconnu' : 'Classe ' + draft.dpe}`,
      `- Atouts / points d'attention : ${atoutsList.length ? atoutsList.join(', ') : 'Aucun précisé'}`,
      ctx.prixAchat > 0 ? `- Repère prix d'achat initial : ${fmtEur(ctx.prixAchat)}` : null,
      ctx.loyersMensuels > 0 ? `- Loyers mensuels constatés : ${fmtEur(ctx.loyersMensuels)}/mois (${ctx.loyersCount} locataire${ctx.loyersCount > 1 ? 's' : ''})` : null,
      ctx.coproMensuel > 0 ? `- Charges de copropriété : ~${fmtEur(ctx.coproMensuel)}/mois` : null,
      ctx.taxeFonciereAn > 0 ? `- Taxe foncière : ~${fmtEur(ctx.taxeFonciereAn)}/an` : null,
      draft.notes ? `- Informations supplémentaires du propriétaire : ${draft.notes}` : null,
      '',
      '=== FORMAT DE RÉPONSE OBLIGATOIRE ===',
      'Réponds UNIQUEMENT par un objet JSON valide (aucun texte avant ou après), au format exact suivant :',
      '{',
      '  "estimation_basse": 165000,',
      '  "estimation_centrale": 178000,',
      '  "estimation_haute": 192000,',
      '  "prix_m2": 2405,',
      '  "confiance": "élevée",',
      '  "resume": "Synthèse en 1 phrase claire situant le prix au m² local et l\'état du bien.",',
      '  "points": [',
      '    { "type": "plus", "texte": "Facteur qui valorise le bien (1 phrase concise)" },',
      '    { "type": "minus", "texte": "Point de vigilance ou décote potentielle (1 phrase concise)" }',
      '  ]',
      '}',
      'Contraintes : tous les montants doivent être des entiers en euros arrondis à la centaine, avec estimation_basse <= estimation_centrale <= estimation_haute. "confiance" vaut "élevée", "moyenne" ou "indicative". 3 à 4 éléments maximum dans "points" ("type" = "plus", "minus" ou "info").'
    ];

    return lines.filter(x => x !== null).join('\n');
  }

  async function discoverBestFlashModels(apiKey, signal) {
    const candidates = [];
    try {
      const mRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`, { signal });
      if (mRes.ok) {
        const md = await mRes.json();
        const found = (md.models || [])
          .filter(m => m.name && Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
          .map(m => m.name.replace(/^models\//, ''))
          .filter(id => /gemini.*flash/i.test(id) && !/audio|tts|image|live|embedding|lite-preview/i.test(id));
        const rank = (id) => {
          if (/gemini-2\.5-flash$/i.test(id)) return 100;
          if (/gemini-3.*flash/i.test(id)) return 95;
          if (/gemini-flash-latest/i.test(id)) return 90;
          if (/2\.5-flash/i.test(id)) return 80;
          return 50;
        };
        found.sort((a, b) => rank(b) - rank(a));
        found.slice(0, 4).forEach(id => { if (!candidates.includes(id)) candidates.push(id); });
      }
    } catch (_) {}
    FALLBACK_FLASH_MODELS.forEach(id => { if (!candidates.includes(id)) candidates.push(id); });
    return candidates;
  }

  async function callGeminiEstimation(apiKey, prompt, wantWebSearch, signal) {
    const models = await discoverBestFlashModels(apiKey, signal);
    let lastError = 'Réponse Gemini indisponible';

    for (const model of models.slice(0, 4)) {
      if (signal && signal.aborted) throw new Error('ABORTED');
      const attempts = wantWebSearch ? [true, false] : [false];
      for (const useGrounding of attempts) {
        if (signal && signal.aborted) throw new Error('ABORTED');
        try {
          const payload = {
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.25 }
          };
          if (useGrounding) {
            payload.tools = [{ google_search: {} }];
          } else {
            payload.generationConfig.responseMimeType = 'application/json';
          }

          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal,
              body: JSON.stringify(payload)
            }
          );
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            lastError = (data && data.error && data.error.message) ? data.error.message : `HTTP ${res.status}`;
            // Si grounding refusé (400 / quota), on retente immédiatement sans grounding sur le même modèle
            continue;
          }

          const cand = data && Array.isArray(data.candidates) ? data.candidates[0] : null;
          const parts = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts : [];
          const fullText = parts.map(p => p && p.text ? p.text : '').join('\n').trim();
          const parsed = extractJsonObject(fullText);
          if (!parsed) {
            lastError = 'Réponse JSON invalide reçue de Gemini.';
            continue;
          }

          const low = Math.round(Number(parsed.estimation_basse || parsed.low || 0));
          const mid = Math.round(Number(parsed.estimation_centrale || parsed.mid || parsed.estimation || 0));
          const high = Math.round(Number(parsed.estimation_haute || parsed.high || 0));
          if (mid <= 0) {
            lastError = 'Estimation chiffrée manquante dans la réponse.';
            continue;
          }

          const gm = cand && cand.groundingMetadata ? cand.groundingMetadata : null;
          const chunks = (gm && Array.isArray(gm.groundingChunks)) ? gm.groundingChunks : [];
          const sources = [];
          chunks.forEach(c => {
            if (c && c.web && c.web.uri && sources.length < 4) {
              if (!sources.some(s => s.uri === c.web.uri)) {
                sources.push({ title: c.web.title || c.web.uri, uri: c.web.uri });
              }
            }
          });
          const actuallyUsedWeb = Boolean(useGrounding && (sources.length > 0 || (gm && Array.isArray(gm.webSearchQueries) && gm.webSearchQueries.length > 0)));

          const safeLow = low > 0 ? Math.min(low, mid) : Math.round(mid * 0.92);
          const safeHigh = high > 0 ? Math.max(high, mid) : Math.round(mid * 1.08);
          const surfaceRef = Number(immoAiDraft && immoAiDraft.surface) || 0;
          const pricePerSqm = Math.round(Number(parsed.prix_m2 || 0)) || (surfaceRef > 0 ? Math.round(mid / surfaceRef) : 0);

          return {
            low: safeLow,
            mid,
            high: safeHigh,
            pricePerSqm,
            confiance: String(parsed.confiance || 'moyenne'),
            resume: String(parsed.resume || '').trim(),
            points: Array.isArray(parsed.points) ? parsed.points.slice(0, 4) : [],
            usedWebSearch: actuallyUsedWeb,
            sources,
            model,
            date: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10)
          };
        } catch (err) {
          if ((err && (err.name === 'AbortError' || err.message === 'ABORTED')) || (signal && signal.aborted)) {
            throw new Error('ABORTED');
          }
          lastError = (err && err.message) ? err.message : String(err);
        }
      }
    }
    throw new Error(lastError);
  }

  function syncDraftFromDom() {
    if (!immoAiDraft) return;
    const g = (id) => document.getElementById(id);
    if (g('pf-immo-ai-cp')) immoAiDraft.codePostal = g('pf-immo-ai-cp').value.trim();
    if (g('pf-immo-ai-ville')) immoAiDraft.ville = g('pf-immo-ai-ville').value.trim();
    if (g('pf-immo-ai-quartier')) immoAiDraft.quartier = g('pf-immo-ai-quartier').value.trim();
    if (g('pf-immo-ai-surface')) immoAiDraft.surface = g('pf-immo-ai-surface').value.trim();
    if (g('pf-immo-ai-pieces')) immoAiDraft.pieces = g('pf-immo-ai-pieces').value.trim();
    if (g('pf-immo-ai-chambres')) immoAiDraft.chambres = g('pf-immo-ai-chambres').value.trim();
    if (g('pf-immo-ai-terrain')) immoAiDraft.terrain = g('pf-immo-ai-terrain').value.trim();
    if (g('pf-immo-ai-etage')) immoAiDraft.etage = g('pf-immo-ai-etage').value.trim();
    if (g('pf-immo-ai-ascenseur')) immoAiDraft.ascenseur = Boolean(g('pf-immo-ai-ascenseur').checked);
    if (g('pf-immo-ai-periode')) immoAiDraft.periode = g('pf-immo-ai-periode').value;
    if (g('pf-immo-ai-notes')) immoAiDraft.notes = g('pf-immo-ai-notes').value;
    if (g('pf-immo-ai-websearch')) immoAiDraft.useWebSearch = Boolean(g('pf-immo-ai-websearch').checked);
  }

  function persistDraftToPendingMeta() {
    if (!immoAiDraft) return;
    window._pfImmoPendingEstimationMeta = {
      ...immoAiDraft,
      lastEstimate: immoAiDraft.lastEstimate || null
    };
  }

  function renderImmoAiModalBody() {
    const body = document.getElementById('pf-immo-ai-body');
    if (!body || !immoAiDraft) return;

    const ctx = readLiveImmoFormContext();
    const hasKey = Boolean(getSavedGeminiKey());
    const isAppart = immoAiDraft.typeBien === 'appartement';
    const hasTerrain = immoAiDraft.typeBien === 'maison' || immoAiDraft.typeBien === 'immeuble';

    const repereParts = [];
    if (ctx.prixAchat > 0) repereParts.push(`Achat : <strong>${fmtEur(ctx.prixAchat)}</strong>`);
    if (ctx.loyersMensuels > 0) repereParts.push(`Loyers : <strong>${fmtEur(ctx.loyersMensuels)}/mois</strong>`);
    if (ctx.coproMensuel > 0) repereParts.push(`Copro : <strong>${fmtEur(ctx.coproMensuel)}/mois</strong>`);
    if (ctx.taxeFonciereAn > 0) repereParts.push(`Taxe fonc. : <strong>${fmtEur(ctx.taxeFonciereAn)}/an</strong>`);

    const repereHtml = repereParts.length > 0
      ? `<div class="px-3 py-2 rounded-xl bg-sky-500/12 border border-sky-400/30 text-[10.5px] text-sky-200 flex flex-wrap items-center gap-x-3 gap-y-1">
           <span class="font-extrabold text-sky-300">📎 Contexte repris automatiquement :</span>
           ${repereParts.map(p => `<span>${p}</span>`).join('')}
         </div>`
      : '';

    let resultHtml = '';
    if (immoAiBusy) {
      resultHtml = `
        <div id="pf-immo-ai-result-anchor" class="pf-immo-ai-result-card py-6 text-center space-y-2.5">
          <div class="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-indigo-500/25 border border-indigo-400/40">
            <span class="pf-gi-spinner"></span>
          </div>
          <div class="text-xs font-extrabold">Estimation Gemini en cours…</div>
          <div class="text-[10.5px] opacity-75">${immoAiDraft.useWebSearch ? 'Analyse du marché local (prix au m² & rendement) avec recherche Web…' : 'Analyse analytique des caractéristiques du bien…'}</div>
        </div>
      `;
    } else if (immoAiError) {
      resultHtml = `
        <div id="pf-immo-ai-result-anchor" class="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200 space-y-1">
          <div class="font-extrabold">⚠️ Estimation impossible</div>
          <div class="text-[11px] opacity-90">${esc(immoAiError)}</div>
        </div>
      `;
    } else if (immoAiResult) {
      const r = immoAiResult;
      const confColor = /élev/i.test(r.confiance) ? 'text-emerald-300 bg-emerald-500/20' : (/moy/i.test(r.confiance) ? 'text-amber-300 bg-amber-500/20' : 'text-slate-300 bg-slate-500/20');
      const webBadge = r.usedWebSearch
        ? '<span class="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">🌐 Marché vérifié en direct</span>'
        : '<span class="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold bg-indigo-500/25 text-indigo-200 border border-indigo-400/35">🧠 Estimation analytique Gemini</span>';

      const rdtBrut = (ctx.loyersMensuels > 0 && r.mid > 0)
        ? ` · Rdt brut ~${(((ctx.loyersMensuels * 12) / r.mid) * 100).toFixed(1).replace('.', ',')} %`
        : '';

      const pointsHtml = (r.points || []).map(pt => {
        const ico = pt.type === 'plus' ? '✅' : (pt.type === 'minus' ? '⚠️' : 'ℹ️');
        return `<li class="flex items-start gap-1.5 text-[11px] leading-snug"><span class="shrink-0">${ico}</span><span>${esc(pt.texte || '')}</span></li>`;
      }).join('');

      const sourcesHtml = (r.sources && r.sources.length)
        ? `<div class="pt-1.5 border-t border-white/10 text-[9.5px] opacity-75 flex flex-wrap items-center gap-x-2 gap-y-1">
             <span class="font-bold">Sources :</span>
             ${r.sources.map(s => `<a href="${esc(s.uri)}" target="_blank" rel="noopener" class="underline hover:text-sky-300 truncate max-w-[180px]">${esc(s.title)}</a>`).join(' · ')}
           </div>`
        : '';

      resultHtml = `
        <div id="pf-immo-ai-result-anchor" class="pf-immo-ai-result-card space-y-3">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            ${webBadge}
            <div class="flex items-center gap-1.5 flex-wrap">
              ${(window.pfAiAsync && r.durationMs) ? window.pfAiAsync.renderChronoBadge(r.durationMs, r.model) : ''}
              <span class="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold ${confColor}">Confiance : ${esc(r.confiance)}</span>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="p-2 rounded-xl bg-slate-950/45 border border-white/10">
              <div class="text-[9.5px] uppercase font-bold opacity-70">Prudente</div>
              <div class="text-xs sm:text-sm font-extrabold text-amber-300">${fmtEur(r.low)}</div>
            </div>
            <div class="p-2 rounded-xl bg-indigo-500/30 border border-indigo-300/60 shadow-sm">
              <div class="text-[9.5px] uppercase font-extrabold text-indigo-200">Recommandée</div>
              <div class="text-sm sm:text-base font-display font-extrabold text-white">${fmtEur(r.mid)}</div>
            </div>
            <div class="p-2 rounded-xl bg-slate-950/45 border border-white/10">
              <div class="text-[9.5px] uppercase font-bold opacity-70">Optimiste</div>
              <div class="text-xs sm:text-sm font-extrabold text-emerald-300">${fmtEur(r.high)}</div>
            </div>
          </div>

          <div class="text-[11px] font-bold text-sky-200 text-center">
            ${r.pricePerSqm > 0 ? `≈ ${fmtEur(r.pricePerSqm)} / m²` : ''}${rdtBrut}
          </div>

          ${r.resume ? `<p class="text-[11.5px] leading-relaxed text-slate-100">${esc(r.resume)}</p>` : ''}
          ${pointsHtml ? `<ul class="space-y-1 text-slate-200">${pointsHtml}</ul>` : ''}
          ${sourcesHtml}

          <div class="grid grid-cols-3 gap-1.5 pt-1">
            <button type="button" onclick="window._pfImmoAiApply('low')" class="py-2 px-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[10.5px] font-extrabold transition active:scale-95">
              Appliquer prudente
            </button>
            <button type="button" onclick="window._pfImmoAiApply('mid')" class="py-2 px-2 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 text-white text-[10.5px] font-extrabold shadow-md transition active:scale-95">
              ✓ Appliquer centrale
            </button>
            <button type="button" onclick="window._pfImmoAiApply('high')" class="py-2 px-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[10.5px] font-extrabold transition active:scale-95">
              Appliquer haute
            </button>
          </div>
        </div>
      `;
    }

    body.innerHTML = `
      <div class="space-y-3">
        ${repereHtml}

        <!-- 1. Localisation -->
        <div class="pf-immo-ai-section space-y-2">
          <div class="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">1. Localisation</div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block text-[10px] font-bold opacity-75 mb-1">Code postal</label>
              <input type="text" id="pf-immo-ai-cp" maxlength="10" value="${esc(immoAiDraft.codePostal)}" placeholder="45100" class="pf-immo-ai-input" />
            </div>
            <div class="col-span-2">
              <label class="block text-[10px] font-bold opacity-75 mb-1">Ville *</label>
              <input type="text" id="pf-immo-ai-ville" value="${esc(immoAiDraft.ville)}" placeholder="Ex: Orléans, Lyon 6e..." class="pf-immo-ai-input" />
            </div>
          </div>
          <div>
            <label class="block text-[10px] font-bold opacity-75 mb-1">Quartier / Secteur / Proximité</label>
            <input type="text" id="pf-immo-ai-quartier" value="${esc(immoAiDraft.quartier)}" placeholder="Ex: La Source, proche tram/fac, centre historique..." class="pf-immo-ai-input" />
          </div>
        </div>

        <!-- 2. Type & Usage -->
        <div class="pf-immo-ai-section space-y-2.5">
          <div class="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">2. Type de bien & Usage</div>
          <div class="pf-immo-ai-chip-grid">
            ${TYPE_OPTIONS.map(o => `<button type="button" onclick="window._pfImmoAiSetField('typeBien','${o.id}')" class="pf-immo-ai-chip ${immoAiDraft.typeBien === o.id ? 'is-on' : ''}">${o.label}</button>`).join('')}
          </div>
          <div class="pf-immo-ai-chip-grid">
            ${USAGE_OPTIONS.map(o => `<button type="button" onclick="window._pfImmoAiSetField('usage','${o.id}')" class="pf-immo-ai-chip ${immoAiDraft.usage === o.id ? 'is-on' : ''}">${o.label}</button>`).join('')}
          </div>
        </div>

        <!-- 3. Caractéristiques -->
        <div class="pf-immo-ai-section space-y-2">
          <div class="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">3. Caractéristiques</div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block text-[10px] font-bold opacity-75 mb-1">Surface (m²) *</label>
              <input type="number" step="any" min="1" id="pf-immo-ai-surface" value="${esc(immoAiDraft.surface)}" placeholder="74" class="pf-immo-ai-input" />
            </div>
            <div>
              <label class="block text-[10px] font-bold opacity-75 mb-1">Pièces (T1..)</label>
              <input type="number" step="1" min="1" max="30" id="pf-immo-ai-pieces" value="${esc(immoAiDraft.pieces)}" placeholder="4" class="pf-immo-ai-input" />
            </div>
            <div>
              <label class="block text-[10px] font-bold opacity-75 mb-1">Chambres</label>
              <input type="number" step="1" min="0" max="20" id="pf-immo-ai-chambres" value="${esc(immoAiDraft.chambres)}" placeholder="3" class="pf-immo-ai-input" />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[10px] font-bold opacity-75 mb-1">Période construction</label>
              <select id="pf-immo-ai-periode" class="pf-immo-ai-input">
                ${PERIOD_OPTIONS.map(p => `<option value="${p.id}" ${immoAiDraft.periode === p.id ? 'selected' : ''}>${p.label}</option>`).join('')}
              </select>
            </div>
            ${isAppart
              ? `<div>
                   <label class="block text-[10px] font-bold opacity-75 mb-1">Étage</label>
                   <div class="flex items-center gap-2">
                     <input type="text" id="pf-immo-ai-etage" value="${esc(immoAiDraft.etage)}" placeholder="Ex: RDC, 2e, 5e..." class="pf-immo-ai-input flex-1" />
                     <label class="inline-flex items-center gap-1 text-[10.5px] font-bold shrink-0 cursor-pointer">
                       <input type="checkbox" id="pf-immo-ai-ascenseur" ${immoAiDraft.ascenseur ? 'checked' : ''} class="accent-sky-500 w-3.5 h-3.5" />
                       <span>Asc.</span>
                     </label>
                   </div>
                 </div>`
              : (hasTerrain
                ? `<div>
                     <label class="block text-[10px] font-bold opacity-75 mb-1">Surface terrain (m²)</label>
                     <input type="number" step="any" min="0" id="pf-immo-ai-terrain" value="${esc(immoAiDraft.terrain)}" placeholder="450" class="pf-immo-ai-input" />
                   </div>`
                : '<div></div>')
            }
          </div>
        </div>

        <!-- 4. État & DPE -->
        <div class="pf-immo-ai-section space-y-2.5">
          <div class="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">4. État général & DPE</div>
          <div class="pf-immo-ai-chip-grid">
            ${ETAT_OPTIONS.map(o => `<button type="button" onclick="window._pfImmoAiSetField('etat','${o.id}')" class="pf-immo-ai-chip ${immoAiDraft.etat === o.id ? 'is-on' : ''}">${o.label}</button>`).join('')}
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-[10.5px] font-bold opacity-75 mr-1">DPE :</span>
            ${DPE_OPTIONS.map(d => `<button type="button" onclick="window._pfImmoAiSetField('dpe','${d}')" class="pf-immo-ai-dpe-btn pf-immo-ai-dpe-${d} ${immoAiDraft.dpe === d ? 'is-on' : ''}">${d === 'inconnu' ? '?' : d}</button>`).join('')}
          </div>
        </div>

        <!-- 5. Atouts & Points d'attention -->
        <div class="pf-immo-ai-section space-y-2">
          <div class="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">5. Atouts & Points d'attention</div>
          <div class="pf-immo-ai-chip-grid">
            ${ATOUTS_OPTIONS.map(o => {
              const on = (immoAiDraft.atouts || []).includes(o.id);
              return `<button type="button" onclick="window._pfImmoAiToggleAtout('${o.id}')" class="pf-immo-ai-chip ${o.warn ? 'is-warn' : ''} ${on ? 'is-on' : ''}">${o.label}</button>`;
            }).join('')}
          </div>
        </div>

        <!-- 6. Description libre -->
        <div class="pf-immo-ai-section space-y-1.5">
          <label for="pf-immo-ai-notes" class="block text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">6. Informations supplémentaires à transmettre</label>
          <textarea id="pf-immo-ai-notes" rows="3" placeholder="Décrivez librement les points précis : rénovations récentes, cuisine équipée, exposition sud, rue calme, ravalement effectué, tension locative..." class="pf-immo-ai-input">${esc(immoAiDraft.notes)}</textarea>
          <label class="flex items-center gap-2 pt-1 text-[11px] font-semibold text-slate-200 cursor-pointer">
            <input type="checkbox" id="pf-immo-ai-websearch" ${immoAiDraft.useWebSearch ? 'checked' : ''} class="accent-emerald-500 w-3.5 h-3.5 rounded" />
            <span>🌐 Croiser avec les prix au m² récents sur le Web (Google Search)</span>
          </label>
        </div>

        <!-- Résultat estimation -->
        ${resultHtml}

        <!-- Actions -->
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button type="button" onclick="window._pfImmoAiCopyPrompt()" class="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-[11px] font-bold text-slate-200 transition">
            📋 Copier le prompt
          </button>
          <div class="flex items-center gap-2 ml-auto">
            ${hasKey
              ? `<button type="button" ${immoAiBusy ? 'disabled' : ''} onclick="window._pfImmoAiRun()" class="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 via-blue-500 to-sky-500 text-white text-xs font-extrabold shadow-lg active:scale-95 transition disabled:opacity-60">
                   ${immoAiBusy ? '⏳ Analyse en cours…' : (immoAiResult ? '🔄 Relancer l\'estimation IA' : '✨ Estimer avec Gemini')}
                 </button>`
              : `<button type="button" onclick="window.closeImmoAiEstimateModal(); window.openGeminiImportModal && window.openGeminiImportModal('patrimoine');" class="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-extrabold shadow-md active:scale-95 transition">
                   🔑 Configurer ma clé Gemini
                 </button>`
            }
          </div>
        </div>
      </div>
    `;
  }

  window.openImmoAiEstimateModal = function () {
    const ctx = readLiveImmoFormContext();
    const saved = window._pfImmoPendingEstimationMeta || null;
    immoAiDraft = inferDefaultsFromContext(ctx, saved);
    immoAiResult = (saved && saved.lastEstimate && saved.lastEstimate.mid) ? saved.lastEstimate : null;
    immoAiBusy = false;
    immoAiError = '';

    let modal = document.getElementById('pf-immo-ai-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pf-immo-ai-modal';
      modal.className = 'pf-gi-overlay hidden';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.innerHTML = `
        <div class="pf-gi-dialog" style="max-width: 600px;" onclick="event.stopPropagation()">
          <div class="pf-gi-header">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="pf-gi-logo-badge">🏡</span>
              <div class="min-w-0">
                <h3 class="font-display font-extrabold text-sm sm:text-base leading-tight truncate">Estimation Immobilière · IA</h3>
                <p class="text-[11px] opacity-75 truncate">Fourchette de marché Gemini + prix au m² local</p>
              </div>
            </div>
            <button type="button" onclick="window.closeImmoAiEstimateModal()" class="pf-gi-close-btn" aria-label="Fermer">✕</button>
          </div>
          <div id="pf-immo-ai-body" class="pf-gi-body"></div>
        </div>
      `;
      modal.addEventListener('click', (e) => {
        if (e.target === modal) window.closeImmoAiEstimateModal();
      });
      document.body.appendChild(modal);
    }

    renderImmoAiModalBody();
    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
    if (typeof playFX === 'function') playFX('tab');
  };

  window.closeImmoAiEstimateModal = function () {
    syncDraftFromDom();
    persistDraftToPendingMeta();
    const modal = document.getElementById('pf-immo-ai-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    setTimeout(() => modal.classList.add('hidden'), 180);
  };

  window._pfImmoAiSetField = function (field, value) {
    syncDraftFromDom();
    if (!immoAiDraft) return;
    immoAiDraft[field] = value;
    persistDraftToPendingMeta();
    renderImmoAiModalBody();
  };

  window._pfImmoAiToggleAtout = function (atoutId) {
    syncDraftFromDom();
    if (!immoAiDraft) return;
    if (!Array.isArray(immoAiDraft.atouts)) immoAiDraft.atouts = [];
    const idx = immoAiDraft.atouts.indexOf(atoutId);
    if (idx >= 0) immoAiDraft.atouts.splice(idx, 1);
    else immoAiDraft.atouts.push(atoutId);
    persistDraftToPendingMeta();
    renderImmoAiModalBody();
  };

  window._pfImmoAiCopyPrompt = async function () {
    syncDraftFromDom();
    persistDraftToPendingMeta();
    const ctx = readLiveImmoFormContext();
    const promptText = buildEstimationPrompt(immoAiDraft, ctx);
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(promptText);
        copied = true;
      }
    } catch (_) {}
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = promptText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        copied = true;
      } catch (_) {}
    }
    if (typeof showToast === 'function') {
      showToast(copied ? '📋 Prompt d\'estimation copié ! Collez-le dans Gemini.' : 'Impossible de copier automatiquement.', copied ? 'success' : 'warning');
    }
  };

  function reopenImmoAiModalOnResult() {
    const modal = document.getElementById('pf-immo-ai-modal');
    if (!modal) {
      window.openImmoAiEstimateModal();
    } else {
      renderImmoAiModalBody();
      modal.classList.remove('hidden');
      requestAnimationFrame(() => modal.classList.add('is-open'));
    }
    setTimeout(() => {
      const anc = document.getElementById('pf-immo-ai-result-anchor');
      if (anc && anc.scrollIntoView) { try { anc.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {} }
    }, 120);
  }

  window._pfImmoAiRun = async function () {
    syncDraftFromDom();
    if (!immoAiDraft) return;
    if (!immoAiDraft.ville && !immoAiDraft.codePostal) {
      if (typeof showToast === 'function') showToast('Renseignez au moins la ville ou le code postal pour une estimation fiable.', 'warning');
      const vInp = document.getElementById('pf-immo-ai-ville');
      if (vInp) vInp.focus();
      return;
    }
    const apiKey = getSavedGeminiKey();
    if (!apiKey) {
      if (typeof showToast === 'function') showToast('Aucune clé API Gemini configurée.', 'warning');
      return;
    }
    if (window.pfAiAsync && window.pfAiAsync.isBusy()) {
      if (typeof showToast === 'function') showToast('Une analyse IA est déjà en cours en arrière-plan.', 'info');
      return;
    }

    persistDraftToPendingMeta();
    const ctx = readLiveImmoFormContext();
    const prompt = buildEstimationPrompt(immoAiDraft, ctx);
    const placeLabel = [immoAiDraft.ville, immoAiDraft.codePostal].filter(Boolean).join(' ') || 'Bien immobilier';

    immoAiBusy = true;
    immoAiError = '';

    // 1. Fermer immédiatement la pop-in IA + afficher la bande asynchrone en haut
    const modalEl = document.getElementById('pf-immo-ai-modal');
    if (modalEl) {
      modalEl.classList.remove('is-open');
      setTimeout(() => modalEl.classList.add('hidden'), 180);
    }

    const asyncJob = window.pfAiAsync.start(
      `🏡 Estimation IA · ${placeLabel}`,
      'Vous pouvez naviguer librement · réouverture automatique dès que c’est prêt',
      () => { immoAiBusy = false; }
    );
    const signal = asyncJob.signal;
    const startedAt = asyncJob.startedAt;

    try {
      const res = await callGeminiEstimation(apiKey, prompt, Boolean(immoAiDraft.useWebSearch), signal);
      if (signal && signal.aborted) return;
      const elapsedMs = window.pfAiAsync.stop() || Math.max(0, Date.now() - startedAt);
      res.durationMs = elapsedMs;
      immoAiResult = res;
      immoAiDraft.lastEstimate = res;
      persistDraftToPendingMeta();
      immoAiBusy = false;
      if (typeof playFX === 'function') playFX('success');
      if (typeof showToast === 'function') {
        showToast(`🏡 Estimation IA prête : ${fmtEur(res.mid)} (${window.pfAiAsync.formatDuration(elapsedMs)}) !`, 'success');
      }
      reopenImmoAiModalOnResult();
    } catch (err) {
      const wasAborted = (err && (err.name === 'AbortError' || err.message === 'ABORTED')) || (signal && signal.aborted);
      immoAiBusy = false;
      window.pfAiAsync.stop();
      if (wasAborted) {
        if (typeof showToast === 'function') showToast('Estimation immobilière IA annulée.', 'info');
      } else {
        immoAiError = (err && err.message) ? err.message : 'Erreur lors de l\'appel Gemini.';
        if (typeof showToast === 'function') showToast('Erreur Estimation IA : ' + immoAiError, 'error');
        reopenImmoAiModalOnResult();
      }
    }
  };

  window._pfImmoAiApply = function (tier) {
    if (!immoAiResult || !immoAiDraft) return;
    syncDraftFromDom();
    const chosen = tier === 'low' ? immoAiResult.low : (tier === 'high' ? immoAiResult.high : immoAiResult.mid);
    const valInput = document.getElementById('immo-valeur-actuelle');
    if (valInput) {
      valInput.value = Math.round(Number(chosen) || 0);
      valInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const surfInput = document.getElementById('immo-surface');
    if (surfInput && Number(immoAiDraft.surface) > 0) {
      surfInput.value = Number(immoAiDraft.surface);
    }

    immoAiDraft.lastEstimate = {
      ...immoAiResult,
      appliedValue: Math.round(Number(chosen) || 0),
      appliedTier: tier
    };
    persistDraftToPendingMeta();
    if (typeof updateImmoLastEstimateHint === 'function') updateImmoLastEstimateHint();

    window.closeImmoAiEstimateModal();
    // Si l'utilisateur avait fermé la modale Immobilier pendant le calcul en fond, on la rouvre prête à enregistrer
    const parentImmoModal = document.getElementById('immo-modal');
    if (parentImmoModal && parentImmoModal.classList.contains('hidden')) {
      parentImmoModal.classList.remove('hidden');
      parentImmoModal.classList.add('flex');
    }
    if (typeof playFX === 'function') playFX('revenu');
    if (typeof showToast === 'function') {
      showToast(`✨ Valeur actuelle mise à jour : ${fmtEur(chosen)} (pensez à enregistrer le bien)`, 'success');
    }
  };
})();


/* ============================================================================
 * PatriFlow v14.2.3 — Assistant IA Tickers, ISIN & CoinGecko (Avec & Sans API)
 * - Mode Global : audit & complétion de tout le portefeuille en 1 seul appel
 *   (ou en 1 copier-coller via le Pont Gemini sans clé API).
 * - Mode Actif unique : déclenché depuis le bouton "✨ Trouver via IA" dans la
 *   fiche de création/édition d'un actif (#asset-modal).
 * - Garde-fous : envoie enveloppe (PEA/CTO/Crypto/AV UC) + prix unitaire actuel
 *   pour éviter les confusions de parts, validation visuelle Avant -> Après,
 *   et bouton "Appliquer & actualiser les cours" (Yahoo Finance / CoinGecko).
 * ============================================================================ */
(function () {
  'use strict';

  const FALLBACK_FLASH_MODELS = [
    'gemini-2.5-flash',
    'gemini-flash-latest',
    'gemini-2.5-flash-lite',
    'gemini-3.0-flash',
    'gemini-3.0-flash-preview'
  ];

  let taMode = 'portfolio';       // 'portfolio' | 'single'
  let taActiveTab = 'direct';     // 'direct' | 'bridge'
  let taStep = 'input';           // 'input' | 'review'
  let taFilterPoche = 'all';      // 'all' | pocheKey
  let taOnlyProblems = false;
  let taUseWebSearch = true;
  let taSingleContext = null;     // { pocheKey, pocheNom, typeMarche, nom, ticker, isin, unitPrice }
  let taBusy = false;
  let taError = '';
  let taUsedWeb = false;
  let taLastDurationMs = 0;
  let taLastModel = '';
  let taResults = [];             // [{ id, pocheKey, pocheNom, typeMarche, nom, curTicker, curId, propTicker, propId, status, reason, checked }]
  let taShowOkRows = false;
  let taBridgeText = '';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getSavedKey() {
    const k1 = (typeof state !== 'undefined' && state && state.meta && typeof state.meta.geminiApiKey === 'string')
      ? state.meta.geminiApiKey.trim() : '';
    if (k1) return k1;
    try { return (localStorage.getItem('patriflow_gemini_api_key_v1') || '').trim(); } catch (_) { return ''; }
  }

  function isMarketEnvelope(pocheKey, pocheObj) {
    if (!pocheObj) return false;
    if (pocheObj.typeMarche === 'bourse' || pocheObj.typeMarche === 'crypto') return true;
    if (typeof isAssuranceViePocheKey === 'function' && isAssuranceViePocheKey(pocheKey)) {
      return (pocheObj.actifs || []).some(a => a && a.supportType !== 'fonds_euros');
    }
    return false;
  }

  function collectMarketAssets(filterPocheKey = 'all', onlyProblems = false) {
    const pat = (typeof state !== 'undefined' && state && state.patrimoine) ? state.patrimoine : {};
    const keys = typeof getOrderedPocheKeys === 'function' ? getOrderedPocheKeys(pat) : Object.keys(pat);
    const items = [];

    keys.forEach(k => {
      if (filterPocheKey !== 'all' && k !== filterPocheKey) return;
      const p = pat[k];
      if (!p || !isMarketEnvelope(k, p)) return;
      const isAv = typeof isAssuranceViePocheKey === 'function' && isAssuranceViePocheKey(k);
      const kind = (p.typeMarche === 'crypto' || k === 'crypto') ? 'crypto' : 'bourse';

      (p.actifs || []).forEach(a => {
        if (!a) return;
        if (isAv && a.supportType === 'fonds_euros') return;
        const curTicker = String(a.ticker || '').trim();
        const curId = kind === 'crypto'
          ? String(a.coingeckoId || a.isin || '').trim()
          : String(a.isin || '').trim();
        const qty = Number(a.positions) || 0;
        const act = Number(a.actuel) || 0;
        const unitPrice = qty > 0 && act > 0 ? Number((act / qty).toFixed(2)) : (Number(a.prixActuel) || 0);
        const hasMissing = kind === 'crypto' ? !curId : (!curTicker || !curId);
        const hasError = a.lastSyncStatus === 'error';

        if (onlyProblems && !hasMissing && !hasError) return;

        items.push({
          id: String(a.id),
          pocheKey: k,
          pocheNom: p.nom || k,
          typeMarche: kind,
          nom: String(a.nom || '').trim(),
          curTicker,
          curId,
          qty,
          unitPrice,
          hasMissing,
          hasError
        });
      });
    });

    return items;
  }

  window.getTickerAiAlertCount = function () {
    try {
      const pat = (typeof state !== 'undefined' && state && state.patrimoine) ? state.patrimoine : {};
      let count = 0;
      Object.entries(pat).forEach(([k, p]) => {
        if (!p || (p.typeMarche !== 'bourse' && p.typeMarche !== 'crypto')) return;
        const isCrypto = p.typeMarche === 'crypto' || k === 'crypto';
        (p.actifs || []).forEach(a => {
          if (!a || a.excludeFromPatrimoine) return;
          const hasErr = a.lastSyncStatus === 'error';
          const noId = isCrypto
            ? !(String(a.coingeckoId || a.isin || '').trim())
            : !(String(a.ticker || '').trim() || String(a.isin || '').trim());
          if (hasErr || noId) count++;
        });
      });
      return count;
    } catch (_) {
      return 0;
    }
  };

  window.updateTickerAiBadges = function () {
    const cnt = window.getTickerAiAlertCount();
    ['pc-ticker-ai-badge', 'mob-ticker-ai-badge'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = cnt > 99 ? '99+' : String(cnt);
      el.classList.toggle('hidden', cnt <= 0);
    });
  };

  function getActiveTargetItems() {
    if (taMode === 'single' && taSingleContext) {
      return [{
        id: '__single__',
        pocheKey: taSingleContext.pocheKey,
        pocheNom: taSingleContext.pocheNom,
        typeMarche: taSingleContext.typeMarche,
        nom: taSingleContext.nom,
        curTicker: taSingleContext.ticker,
        curId: taSingleContext.isin,
        qty: taSingleContext.qty || 0,
        unitPrice: taSingleContext.unitPrice || 0,
        hasMissing: taSingleContext.typeMarche === 'crypto'
          ? !taSingleContext.isin
          : (!taSingleContext.ticker || !taSingleContext.isin),
        hasError: false
      }];
    }
    return collectMarketAssets(taFilterPoche, taOnlyProblems);
  }

  function buildTickerPrompt(items) {
    const listText = items.map((it, idx) => {
      const idLabel = it.typeMarche === 'crypto' ? 'id_coingecko_actuel' : 'isin_actuel';
      const unitInfo = it.unitPrice > 0 ? ` | prix_unitaire_constate: ~${it.unitPrice} EUR` : '';
      const errInfo = it.hasError ? ' | STATUT: ECHEC_SYNCHRO_COURS' : '';
      return `${idx + 1}. id="${it.id}" | enveloppe="${it.pocheNom}" (${it.typeMarche}) | nom="${it.nom}" | ticker_actuel="${it.curTicker || 'VIDE'}" | ${idLabel}="${it.curId || 'VIDE'}"${unitInfo}${errInfo}`;
    }).join('\n');

    return [
      `Tu es un expert en données de marché (Yahoo Finance & CoinGecko) pour investisseurs particuliers français.`,
      `Mission : pour chaque actif listé ci-dessous, vérifie la cohérence entre le nom, l'enveloppe, le prix unitaire constaté, le ticker Yahoo Finance et le code ISIN (ou l'ID CoinGecko pour les cryptos). Complète les champs vides et corrige toute erreur ou incohérence.`,
      '',
      'RÈGLES STRICTES :',
      '1. Enveloppe PEA : cible prioritairement les ETF/actions éligibles PEA cotés sur Euronext Paris avec suffixe ".PA" (ex: CW8.PA, WPEA.PA, ESE.PA, PAEEM.PA, UST.PA, MC.PA, TTE.PA) et leur ISIN exact (12 caractères). Utilise le prix unitaire constaté pour distinguer deux parts (ex: CW8 ~540€ vs WPEA ~5,50€).',
      '2. Enveloppe CTO / Assurance-Vie UC : donne le ticker Yahoo Finance exact avec le bon suffixe de place (".PA" Paris, ".DE" Xetra, ".AS" Amsterdam, ".SW" Suisse, ou sans suffixe pour actions US comme AAPL, NVDA, MSFT) et l\'ISIN exact.',
      '3. Enveloppe Crypto : "ticker" = sigle majuscule (BTC, ETH, SOL, XRP, BNB...) et "id_secondaire" = ID exact de l\'API CoinGecko en minuscules (ex: "bitcoin", "ethereum", "solana", "ripple", "binancecoin", "usd-coin").',
      '4. Si l\'actif actuel est déjà parfaitement cohérent et complet, mets "statut": "ok" en conservant ses identifiants. S\'il manquait un identifiant, mets "statut": "missing". Si un identifiant actuel était faux, incomplet ou en échec de synchro, mets "statut": "fix".',
      '5. Si tu n\'es pas certain d\'un identifiant (ex: actif non coté), ne l\'invente pas : laisse vide et explique brièvement dans "raison".',
      '',
      '=== ACTIFS À ANALYSER ===',
      listText,
      '',
      '=== FORMAT DE RÉPONSE OBLIGATOIRE ===',
      'Réponds UNIQUEMENT par un JSON valide (aucun texte avant ni après) au format exact :',
      '{',
      '  "items": [',
      '    {',
      '      "id": "ID_EXACT_FOURNI",',
      '      "statut": "missing",',
      '      "ticker": "ESE.PA",',
      '      "id_secondaire": "FR0011550185",',
      '      "expoGeo": "usa", // france | europe | usa | world_msci | emerging | global',
      '      "expoCurrency": "USD", // EUR | USD | MULTI | CRYPTO',
      '      "expoSector": "diversifie", // diversifie | tech | finance | sante | industrie | immobilier | liquidites | revenus_fixes | crypto | matieres',
      '      "terPct": 0.15, // frais annuels % ou null',
      '      "raison": "BNP Paribas Easy S&P 500 UCITS ETF éligible PEA sur Euronext Paris (~26 €/part)."' ,
      '    }',
      '  ]',
      '}'
    ].join('\n');
  }

  function extractJsonPayload(rawText) {
    if (!rawText || typeof rawText !== 'string') return null;
    let txt = rawText.trim();
    const fence = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence && fence[1]) txt = fence[1].trim();
    const first = txt.indexOf('{');
    const last = txt.lastIndexOf('}');
    if (first === -1 || last === -1 || last <= first) return null;
    const cand = txt.slice(first, last + 1);
    try {
      return JSON.parse(cand);
    } catch (_) {
      try {
        return JSON.parse(cand.replace(/,\s*([}\]])/g, '$1'));
      } catch (__) {
        return null;
      }
    }
  }

  function normalizeAiResponse(parsed, sourceItems) {
    const rawList = (parsed && Array.isArray(parsed.items))
      ? parsed.items
      : (Array.isArray(parsed) ? parsed : []);
    if (!rawList.length) return [];

    return sourceItems.map(src => {
      const found = rawList.find(r => r && String(r.id) === String(src.id))
        || (sourceItems.length === 1 ? rawList[0] : null);
      if (!found) {
        return {
          ...src,
          propTicker: src.curTicker,
          propId: src.curId,
          status: 'ok',
          reason: 'Aucune modification proposée.',
          checked: false
        };
      }

      const rawTicker = String(found.ticker || '').trim().toUpperCase();
      let rawSec = String(found.id_secondaire || found.isin || found.coingeckoId || '').trim();
      if (src.typeMarche === 'crypto') rawSec = rawSec.toLowerCase();
      else rawSec = rawSec.toUpperCase();

      const propTicker = rawTicker || src.curTicker;
      const propId = rawSec || src.curId;
      const propExpoGeo = String(found.expoGeo || '').trim();
      const propExpoCurrency = String(found.expoCurrency || '').trim();
      const propExpoSector = String(found.expoSector || '').trim();
      const propTerPct = (found.terPct !== null && found.terPct !== undefined && !isNaN(Number(found.terPct))) ? Number(found.terPct) : '';
      const changed = (propTicker !== src.curTicker) || (propId !== src.curId);

      let status = String(found.statut || found.status || '').toLowerCase();
      if (!changed) {
        status = 'ok';
      } else if (status !== 'missing' && status !== 'fix') {
        status = (src.hasError || (src.curTicker && propTicker !== src.curTicker) || (src.curId && propId !== src.curId))
          ? 'fix'
          : 'missing';
      }

      return {
        ...src,
        propTicker,
        propId,
        propExpoGeo,
        propExpoCurrency,
        propExpoSector,
        propTerPct,
        status,
        reason: String(found.raison || found.reason || '').trim(),
        checked: status !== 'ok' && changed
      };
    });
  }

  async function discoverBestFlashModels(apiKey, signal) {
    const candidates = [];
    try {
      const mRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`, { signal });
      if (mRes.ok) {
        const md = await mRes.json();
        const found = (md.models || [])
          .filter(m => m.name && Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
          .map(m => m.name.replace(/^models\//, ''))
          .filter(id => /gemini.*flash/i.test(id) && !/audio|tts|image|live|embedding|lite-preview/i.test(id));
        const rank = (id) => {
          if (/gemini-2\.5-flash$/i.test(id)) return 100;
          if (/gemini-3.*flash/i.test(id)) return 95;
          if (/gemini-flash-latest/i.test(id)) return 90;
          return 60;
        };
        found.sort((a, b) => rank(b) - rank(a));
        found.slice(0, 4).forEach(id => { if (!candidates.includes(id)) candidates.push(id); });
      }
    } catch (_) {}
    FALLBACK_FLASH_MODELS.forEach(id => { if (!candidates.includes(id)) candidates.push(id); });
    return candidates;
  }

  async function callGeminiTickerApi(apiKey, prompt, wantWeb, signal) {
    const models = await discoverBestFlashModels(apiKey, signal);
    let lastError = 'Réponse Gemini indisponible';

    for (const model of models.slice(0, 4)) {
      if (signal && signal.aborted) throw new Error('ABORTED');
      const attempts = wantWeb ? [true, false] : [false];
      for (const useGrounding of attempts) {
        if (signal && signal.aborted) throw new Error('ABORTED');
        try {
          const payload = {
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.15 }
          };
          if (useGrounding) {
            payload.tools = [{ google_search: {} }];
          } else {
            payload.generationConfig.responseMimeType = 'application/json';
          }

          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal,
              body: JSON.stringify(payload)
            }
          );
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            lastError = (data && data.error && data.error.message) ? data.error.message : `HTTP ${res.status}`;
            continue;
          }
          const cand = data && Array.isArray(data.candidates) ? data.candidates[0] : null;
          const parts = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts : [];
          const fullText = parts.map(p => p && p.text ? p.text : '').join('\n').trim();
          const parsed = extractJsonPayload(fullText);
          if (!parsed) {
            lastError = 'Format JSON invalide retourné par Gemini.';
            continue;
          }
          const gm = cand && cand.groundingMetadata ? cand.groundingMetadata : null;
          const actuallyWeb = Boolean(useGrounding && gm && ((Array.isArray(gm.groundingChunks) && gm.groundingChunks.length > 0) || (Array.isArray(gm.webSearchQueries) && gm.webSearchQueries.length > 0)));
          return { parsed, usedWeb: actuallyWeb, model };
        } catch (err) {
          if ((err && (err.name === 'AbortError' || err.message === 'ABORTED')) || (signal && signal.aborted)) {
            throw new Error('ABORTED');
          }
          lastError = (err && err.message) ? err.message : String(err);
        }
      }
    }
    throw new Error(lastError);
  }

  function ensureTickerModalDom() {
    let modal = document.getElementById('pf-ticker-ai-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pf-ticker-ai-modal';
      modal.className = 'pf-gi-overlay hidden';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.innerHTML = `
        <div class="pf-gi-dialog" style="max-width: 620px;" onclick="event.stopPropagation()">
          <div class="pf-gi-header">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="pf-gi-logo-badge">🔎</span>
              <div class="min-w-0">
                <h3 id="pf-ticker-ai-title" class="font-display font-extrabold text-sm sm:text-base leading-tight truncate">Assistant IA · Tickers & ISIN</h3>
                <p id="pf-ticker-ai-sub" class="text-[11px] opacity-75 truncate">Complétion & contrôle de cohérence Yahoo Finance / CoinGecko</p>
              </div>
            </div>
            <button type="button" onclick="window.closeTickerAiModal()" class="pf-gi-close-btn" aria-label="Fermer">✕</button>
          </div>
          <div id="pf-ticker-ai-body" class="pf-gi-body"></div>
        </div>
      `;
      modal.addEventListener('click', (e) => {
        if (e.target === modal) window.closeTickerAiModal();
      });
      document.body.appendChild(modal);
    }
    return modal;
  }

  function renderTickerModalBody() {
    const body = document.getElementById('pf-ticker-ai-body');
    const titleEl = document.getElementById('pf-ticker-ai-title');
    const subEl = document.getElementById('pf-ticker-ai-sub');
    if (!body) return;

    if (taMode === 'single' && taSingleContext) {
      if (titleEl) titleEl.textContent = `Trouver Ticker / ${taSingleContext.typeMarche === 'crypto' ? 'CoinGecko' : 'ISIN'}`;
      if (subEl) subEl.textContent = `${taSingleContext.nom || 'Nouvel actif'} · ${taSingleContext.pocheNom}`;
    } else {
      if (titleEl) titleEl.textContent = 'Assistant IA · Tickers & ISIN';
      if (subEl) subEl.textContent = '1 seul appel pour auditer & compléter vos actifs cotés';
    }

    if (taStep === 'review') {
      renderReviewStep(body);
      return;
    }

    const hasKey = Boolean(getSavedKey());
    const items = getActiveTargetItems();
    const missingCnt = items.filter(i => i.hasMissing).length;
    const errCnt = items.filter(i => i.hasError).length;

    // Liste des enveloppes de marché pour le filtre (mode portefeuille)
    const pat = (typeof state !== 'undefined' && state && state.patrimoine) ? state.patrimoine : {};
    const keys = typeof getOrderedPocheKeys === 'function' ? getOrderedPocheKeys(pat) : Object.keys(pat);
    const marketPoches = keys.filter(k => pat[k] && isMarketEnvelope(k, pat[k]));

    const filterHtml = taMode === 'portfolio'
      ? `
        <div class="pf-immo-ai-section space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">Périmètre d'analyse</label>
            <span class="text-[10.5px] font-bold text-slate-300">${items.length} actif${items.length > 1 ? 's' : ''} sélectionné${items.length > 1 ? 's' : ''}</span>
          </div>
          <select onchange="window._pfTaSetFilter(this.value)" class="pf-immo-ai-input">
            <option value="all" ${taFilterPoche === 'all' ? 'selected' : ''}>Toutes les enveloppes cotées (PEA, CTO, Crypto, UC…)</option>
            ${marketPoches.map(k => `<option value="${esc(k)}" ${taFilterPoche === k ? 'selected' : ''}>${esc(pat[k].nom || k)}</option>`).join('')}
          </select>
          <label class="flex items-center gap-2 text-[11px] font-semibold text-slate-200 cursor-pointer">
            <input type="checkbox" ${taOnlyProblems ? 'checked' : ''} onchange="window._pfTaSetOnlyProblems(this.checked)" class="accent-amber-500 w-3.5 h-3.5 rounded" />
            <span>Cibler uniquement les actifs incomplets ou en erreur (${missingCnt} à compléter · ${errCnt} 🔴)</span>
          </label>
        </div>
      `
      : `
        <div class="pf-immo-ai-section space-y-1">
          <div class="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">Actif ciblé</div>
          <div class="text-xs font-extrabold text-white">${esc(taSingleContext.nom)}</div>
          <div class="text-[10.5px] text-slate-300">
            Enveloppe : <strong>${esc(taSingleContext.pocheNom)}</strong>
            ${taSingleContext.unitPrice > 0 ? ` · Prix unitaire : <strong>~${taSingleContext.unitPrice.toLocaleString('fr-FR')} €</strong>` : ''}
            ${taSingleContext.ticker ? ` · Ticker actuel : <strong>${esc(taSingleContext.ticker)}</strong>` : ''}
            ${taSingleContext.isin ? ` · ${taSingleContext.typeMarche === 'crypto' ? 'CoinGecko' : 'ISIN'} actuel : <strong>${esc(taSingleContext.isin)}</strong>` : ''}
          </div>
        </div>
      `;

    const tabsHtml = `
      <div class="pf-gi-tabs">
        <button type="button" onclick="window._pfTaSetTab('direct')" class="pf-gi-tab ${taActiveTab === 'direct' ? 'is-active' : ''}">
          ⚡ Analyse directe <span class="pf-gi-pill-mini">API</span>
        </button>
        <button type="button" onclick="window._pfTaSetTab('bridge')" class="pf-gi-tab ${taActiveTab === 'bridge' ? 'is-active' : ''}">
          📋 Mode sans clé API <span class="pf-gi-pill-mini">Pont</span>
        </button>
      </div>
    `;

    let tabContentHtml = '';
    if (taBusy) {
      tabContentHtml = `
        <div class="pf-immo-ai-result-card py-7 text-center space-y-2.5">
          <div class="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-indigo-500/25 border border-indigo-400/40">
            <span class="pf-gi-spinner"></span>
          </div>
          <div class="text-xs font-extrabold">Vérification Gemini en cours (${items.length} actif${items.length > 1 ? 's' : ''})…</div>
          <div class="text-[10.5px] opacity-75">Contrôle des tickers Yahoo Finance, codes ISIN et identifiants CoinGecko…</div>
        </div>
      `;
    } else if (taActiveTab === 'direct') {
      tabContentHtml = `
        <div class="space-y-3">
          ${taError ? `<div class="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">⚠️ ${esc(taError)}</div>` : ''}
          <div class="pf-immo-ai-section space-y-2">
            <p class="text-[11px] text-slate-200 leading-relaxed">
              En <strong>1 seul appel API</strong>, Gemini contrôle la cohérence entre le nom, l'enveloppe, le prix unitaire et les identifiants existants, puis vous propose un tableau <strong>Avant → Après</strong> à valider.
            </p>
            <label class="flex items-center gap-2 text-[11px] font-semibold text-slate-200 cursor-pointer">
              <input type="checkbox" ${taUseWebSearch ? 'checked' : ''} onchange="window._pfTaSetWebSearch(this.checked)" class="accent-emerald-500 w-3.5 h-3.5 rounded" />
              <span>🌐 Vérifier les tickers/ISIN sur le Web (Google Search si disponible)</span>
            </label>
          </div>
          ${hasKey
            ? `<button type="button" ${items.length === 0 ? 'disabled' : ''} onclick="window._pfTaRunDirect()" class="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 text-white text-xs font-extrabold shadow-lg active:scale-[0.99] transition disabled:opacity-50">
                 ✨ ${items.length === 0 ? 'Aucun actif coté à analyser' : `Vérifier & compléter (${items.length} actif${items.length > 1 ? 's' : ''})`}
               </button>`
            : `<div class="p-3 rounded-xl bg-amber-500/15 border border-amber-400/35 text-[11px] text-amber-200 space-y-2">
                 <div>🔑 Aucune clé API Gemini configurée. Utilisez l'onglet <strong>Mode sans clé API</strong> ci-dessus (100 % gratuit par copier-coller), ou renseignez votre clé gratuite dans Import Gemini.</div>
                 <div class="flex items-center gap-2">
                   <button type="button" onclick="window._pfTaSetTab('bridge')" class="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-extrabold">Passer en Mode sans API</button>
                   <button type="button" onclick="window.closeTickerAiModal(); window.openGeminiImportModal && window.openGeminiImportModal('patrimoine');" class="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-[11px] font-extrabold">Configurer ma clé</button>
                 </div>
               </div>`
          }
        </div>
      `;
    } else {
      tabContentHtml = `
        <div class="space-y-3">
          ${taError ? `<div class="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">⚠️ ${esc(taError)}</div>` : ''}
          <div class="pf-immo-ai-section space-y-2">
            <div class="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">Étape 1 · Envoyer la liste à Gemini (gratuit, sans API)</div>
            <p class="text-[11px] text-slate-300 leading-snug">Copiez le prompt pré-construit avec vos ${items.length} actif${items.length > 1 ? 's' : ''} (noms, enveloppes et prix unitaires), puis collez-le dans Gemini.</p>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" ${items.length === 0 ? 'disabled' : ''} onclick="window._pfTaCopyBridge(true)" class="py-2 px-3 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 text-white text-[11px] font-extrabold shadow-sm active:scale-95 transition disabled:opacity-50">
                🚀 Copier & ouvrir Gemini
              </button>
              <button type="button" ${items.length === 0 ? 'disabled' : ''} onclick="window._pfTaCopyBridge(false)" class="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 text-[11px] font-bold active:scale-95 transition disabled:opacity-50">
                📋 Copier le prompt seul
              </button>
            </div>
          </div>

          <div class="pf-immo-ai-section space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-300">Étape 2 · Coller la réponse JSON de Gemini</span>
              <button type="button" onclick="window._pfTaPasteBridge()" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10.5px] font-bold text-sky-200">📋 Coller</button>
            </div>
            <textarea id="pf-ta-bridge-input" rows="4" oninput="window._pfTaBridgeInput(this.value)" placeholder='Collez ici le bloc JSON renvoyé par Gemini ({ "items": [ ... ] })' class="pf-immo-ai-input font-mono text-[11px]">${esc(taBridgeText)}</textarea>
            <button type="button" onclick="window._pfTaParseBridge()" class="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-extrabold shadow-md active:scale-[0.99] transition">
              ✨ Analyser la réponse & vérifier
            </button>
          </div>
        </div>
      `;
    }

    body.innerHTML = `<div class="space-y-3">${filterHtml}${tabsHtml}${tabContentHtml}</div>`;
  }

  function renderReviewStep(body) {
    const actionable = taResults.filter(r => r.status !== 'ok');
    const okRows = taResults.filter(r => r.status === 'ok');
    const checkedCount = taResults.filter(r => r.checked).length;

    const rowsToRender = taShowOkRows ? [...actionable, ...okRows] : (actionable.length > 0 ? actionable : okRows);

    const buildRowHtml = (r) => {
      const idx = taResults.indexOf(r);
      const isCrypto = r.typeMarche === 'crypto';
      const secLbl = isCrypto ? 'ID CoinGecko' : 'Code ISIN';
      const statusBadge = r.status === 'missing'
        ? '<span class="pf-ticker-ai-status pf-ticker-ai-status-missing">🆕 À compléter</span>'
        : (r.status === 'fix'
          ? '<span class="pf-ticker-ai-status pf-ticker-ai-status-fix">⚠️ Correction</span>'
          : '<span class="pf-ticker-ai-status pf-ticker-ai-status-ok">✅ Cohérent</span>');

      const beforeTxt = `${r.curTicker || '—'} · ${r.curId || '—'}`;
      return `
        <div class="pf-ticker-ai-row ${r.status === 'fix' ? 'is-warn' : ''} ${r.checked ? 'is-checked' : ''} space-y-2">
          <div class="flex items-start justify-between gap-2">
            <label class="flex items-start gap-2 cursor-pointer min-w-0 flex-1">
              <input type="checkbox" ${r.checked ? 'checked' : ''} onchange="window._pfTaToggleRow(${idx}, this.checked)" class="accent-sky-500 w-4 h-4 rounded mt-0.5 shrink-0" />
              <div class="min-w-0">
                <div class="text-xs font-extrabold text-white truncate">${esc(r.nom)}</div>
                <div class="text-[10px] text-slate-300 truncate">
                  ${esc(r.pocheNom)} · Avant : <span class="font-mono opacity-80">${esc(beforeTxt)}</span>
                </div>
              </div>
            </label>
            ${statusBadge}
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[9.5px] font-bold uppercase opacity-70 mb-0.5">${isCrypto ? 'Sigle Crypto' : 'Ticker Yahoo'}</label>
              <input type="text" value="${esc(r.propTicker)}" oninput="window._pfTaEditRow(${idx}, 'propTicker', this.value)" placeholder="${isCrypto ? 'BTC' : 'ESE.PA'}" class="pf-immo-ai-input font-mono text-[11.5px] py-1.5" />
            </div>
            <div>
              <label class="block text-[9.5px] font-bold uppercase opacity-70 mb-0.5">${secLbl}</label>
              <input type="text" value="${esc(r.propId)}" oninput="window._pfTaEditRow(${idx}, 'propId', this.value)" placeholder="${isCrypto ? 'bitcoin' : 'FR0011550185'}" class="pf-immo-ai-input font-mono text-[11.5px] py-1.5" />
            </div>
          </div>

          ${r.reason ? `<div class="text-[10.5px] text-slate-200/90 leading-snug">💡 ${esc(r.reason)}</div>` : ''}
        </div>
      `;
    };

    const webPill = taUsedWeb
      ? '<span class="px-2 py-0.5 rounded-full text-[9.5px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">🌐 Vérifié sur le Web</span>'
      : '';

    const footerHtml = taMode === 'single'
      ? `
        <div class="flex items-center justify-between gap-2 pt-2">
          <button type="button" onclick="window._pfTaBack()" class="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200">← Retour</button>
          <button type="button" onclick="window._pfTaApply(false)" class="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 text-white text-xs font-extrabold shadow-md active:scale-95 transition">
            ✓ Appliquer dans la fiche
          </button>
        </div>
      `
      : `
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button type="button" onclick="window._pfTaBack()" class="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200">← Retour</button>
          <div class="flex items-center gap-2 ml-auto">
            <button type="button" ${checkedCount === 0 ? 'disabled' : ''} onclick="window._pfTaApply(false)" class="px-3 py-2 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-bold disabled:opacity-40 transition">
              Appliquer (${checkedCount})
            </button>
            <button type="button" ${checkedCount === 0 ? 'disabled' : ''} onclick="window._pfTaApply(true)" class="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-extrabold shadow-md active:scale-95 disabled:opacity-40 transition">
              ✓ Appliquer & actualiser les cours
            </button>
          </div>
        </div>
      `;

    body.innerHTML = `
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-xs font-extrabold text-white">${actionable.length} proposition${actionable.length > 1 ? 's' : ''}</span>
            <span class="text-[11px] text-slate-300">· ${okRows.length} déjà cohérent${okRows.length > 1 ? 's' : ''}</span>
            ${webPill}
            ${window.pfAiAsync ? window.pfAiAsync.renderChronoBadge(taLastDurationMs, taLastModel) : ''}
          </div>
          ${(okRows.length > 0 && actionable.length > 0)
            ? `<button type="button" onclick="window._pfTaToggleOkRows()" class="text-[10.5px] font-bold text-sky-300 hover:underline">
                 ${taShowOkRows ? 'Masquer les cohérents' : `Voir les ${okRows.length} cohérents`}
               </button>`
            : ''
          }
        </div>

        ${actionable.length === 0
          ? `<div class="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 font-bold">
               ✅ Tous les actifs analysés semblent déjà complets et cohérents !
             </div>`
          : ''
        }

        <div class="space-y-2 max-h-[48vh] overflow-y-auto pr-0.5">
          ${rowsToRender.map(buildRowHtml).join('')}
        </div>

        ${footerHtml}
      </div>
    `;
  }

  // --- API PUBLIQUE ---
  window.openTickerAiModal = function (opts = {}) {
    taMode = 'portfolio';
    taSingleContext = null;
    taStep = 'input';
    taError = '';
    taBusy = false;
    taResults = [];
    taShowOkRows = false;
    taBridgeText = '';
    taFilterPoche = opts.pocheKey || 'all';
    taOnlyProblems = Boolean(opts.onlyProblems);
    taActiveTab = getSavedKey() ? 'direct' : 'bridge';

    const modal = ensureTickerModalDom();
    renderTickerModalBody();
    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
    if (typeof playFX === 'function') playFX('tab');
  };

  window.openTickerAiSingleFromAssetModal = function () {
    const pocheKey = document.getElementById('asset-poche')?.value || 'pea';
    const pocheObj = (typeof state !== 'undefined' && state && state.patrimoine && state.patrimoine[pocheKey]) || {};
    const nom = (document.getElementById('asset-nom')?.value || '').trim();
    if (!nom) {
      if (typeof showToast === 'function') showToast("Saisissez d'abord le nom de l'actif (ex: Amundi MSCI World, Bitcoin…)", 'warning');
      const inp = document.getElementById('asset-nom');
      if (inp) inp.focus();
      return;
    }
    const qty = parseFloat(document.getElementById('asset-positions')?.value) || 0;
    const act = parseFloat(document.getElementById('asset-actuel')?.value) || 0;
    const unitPrice = qty > 0 && act > 0 ? Number((act / qty).toFixed(2)) : 0;
    const isCrypto = pocheObj.typeMarche === 'crypto' || pocheKey === 'crypto';

    taMode = 'single';
    taSingleContext = {
      pocheKey,
      pocheNom: pocheObj.nom || pocheKey,
      typeMarche: isCrypto ? 'crypto' : 'bourse',
      nom,
      ticker: (document.getElementById('asset-ticker')?.value || '').trim(),
      isin: (document.getElementById('asset-isin')?.value || '').trim(),
      qty,
      unitPrice
    };
    taStep = 'input';
    taError = '';
    taBusy = false;
    taResults = [];
    taShowOkRows = true;
    taBridgeText = '';
    taActiveTab = getSavedKey() ? 'direct' : 'bridge';

    const modal = ensureTickerModalDom();
    renderTickerModalBody();
    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
    if (typeof playFX === 'function') playFX('tab');
  };

  window.closeTickerAiModal = function () {
    const modal = document.getElementById('pf-ticker-ai-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    setTimeout(() => modal.classList.add('hidden'), 180);
  };

  window._pfTaSetTab = function (tab) {
    taActiveTab = tab === 'bridge' ? 'bridge' : 'direct';
    taError = '';
    renderTickerModalBody();
  };

  window._pfTaSetFilter = function (pk) {
    taFilterPoche = pk || 'all';
    renderTickerModalBody();
  };

  window._pfTaSetOnlyProblems = function (v) {
    taOnlyProblems = Boolean(v);
    renderTickerModalBody();
  };

  window._pfTaSetWebSearch = function (v) {
    taUseWebSearch = Boolean(v);
  };

  window._pfTaBridgeInput = function (val) {
    taBridgeText = val || '';
  };

  window._pfTaBack = function () {
    taStep = 'input';
    taError = '';
    renderTickerModalBody();
  };

  window._pfTaToggleOkRows = function () {
    taShowOkRows = !taShowOkRows;
    renderTickerModalBody();
  };

  window._pfTaToggleRow = function (idx, checked) {
    if (taResults[idx]) {
      taResults[idx].checked = Boolean(checked);
      renderTickerModalBody();
    }
  };

  window._pfTaEditRow = function (idx, field, val) {
    if (!taResults[idx]) return;
    taResults[idx][field] = String(val || '').trim();
    if (!taResults[idx].checked) taResults[idx].checked = true;
  };

  function reopenTickerModalOnCurrentStep() {
    const modal = ensureTickerModalDom();
    renderTickerModalBody();
    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
  }

  window._pfTaRunDirect = async function () {
    const apiKey = getSavedKey();
    if (!apiKey) {
      taActiveTab = 'bridge';
      renderTickerModalBody();
      return;
    }
    const items = getActiveTargetItems();
    if (!items.length) {
      if (typeof showToast === 'function') showToast('Aucun actif coté dans ce périmètre.', 'info');
      return;
    }
    if (window.pfAiAsync && window.pfAiAsync.isBusy()) {
      if (typeof showToast === 'function') showToast('Une analyse IA est déjà en cours en arrière-plan.', 'info');
      return;
    }

    const jobMode = taMode;
    const jobSingleCtx = taSingleContext ? { ...taSingleContext } : null;
    const jobTitle = jobMode === 'single' && jobSingleCtx
      ? `🔎 Recherche Ticker IA · ${jobSingleCtx.nom}`
      : `🔎 Audit IA · Tickers & ISIN (${items.length} actif${items.length > 1 ? 's' : ''})`;

    taBusy = true;
    taError = '';
    taLastDurationMs = 0;
    taLastModel = '';

    // 1. Fermer immédiatement la pop-in + afficher le bandeau asynchrone en haut
    window.closeTickerAiModal();
    const asyncJob = window.pfAiAsync.start(
      jobTitle,
      'Contrôle Yahoo Finance / CoinGecko · réouverture automatique',
      () => { taBusy = false; }
    );
    const signal = asyncJob.signal;
    const startedAt = asyncJob.startedAt;

    try {
      const prompt = buildTickerPrompt(items);
      const { parsed, usedWeb, model } = await callGeminiTickerApi(apiKey, prompt, taUseWebSearch, signal);
      if (signal && signal.aborted) return;
      const elapsedMs = window.pfAiAsync.stop() || Math.max(0, Date.now() - startedAt);
      taMode = jobMode;
      taSingleContext = jobSingleCtx;
      taUsedWeb = usedWeb;
      taLastDurationMs = elapsedMs;
      taLastModel = model || '';
      taResults = normalizeAiResponse(parsed, items);
      if (!taResults.length) throw new Error("Gemini n'a renvoyé aucun actif exploitable.");
      if (taMode === 'single' && taResults[0]) taResults[0].checked = true;
      taStep = 'review';
      taBusy = false;
      if (typeof playFX === 'function') playFX('success');
      if (typeof showToast === 'function') {
        showToast(`🔎 Audit Tickers IA terminé (${window.pfAiAsync.formatDuration(elapsedMs)}) !`, 'success');
      }
      reopenTickerModalOnCurrentStep();
    } catch (err) {
      const wasAborted = (err && (err.name === 'AbortError' || err.message === 'ABORTED')) || (signal && signal.aborted);
      taBusy = false;
      window.pfAiAsync.stop();
      if (wasAborted) {
        if (typeof showToast === 'function') showToast('Vérification Tickers IA annulée.', 'info');
      } else {
        taError = (err && err.message) ? err.message : 'Erreur lors de la vérification IA.';
        if (typeof showToast === 'function') showToast('Erreur Tickers IA : ' + taError, 'error');
        reopenTickerModalOnCurrentStep();
      }
    }
  };

  window._pfTaCopyBridge = async function (openWindow) {
    const items = getActiveTargetItems();
    if (!items.length) return;
    const promptText = buildTickerPrompt(items);
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(promptText);
        copied = true;
      }
    } catch (_) {}
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = promptText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        copied = true;
      } catch (_) {}
    }
    if (typeof showToast === 'function') {
      showToast(copied ? '📋 Prompt copié ! Collez-le dans Gemini puis copiez sa réponse JSON.' : 'Impossible de copier automatiquement.', copied ? 'success' : 'warning');
    }
    if (openWindow) {
      try { window.open('https://gemini.google.com/app', '_blank', 'noopener'); } catch (_) {}
    }
  };

  window._pfTaPasteBridge = async function () {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const txt = await navigator.clipboard.readText();
        if (txt) {
          taBridgeText = txt;
          const el = document.getElementById('pf-ta-bridge-input');
          if (el) el.value = txt;
          if (typeof showToast === 'function') showToast('📋 Réponse collée ! Cliquez sur Analyser.', 'info');
          return;
        }
      }
    } catch (_) {}
    const el = document.getElementById('pf-ta-bridge-input');
    if (el) el.focus();
    if (typeof showToast === 'function') showToast('Appui long → Coller dans la zone de texte.', 'info');
  };

  window._pfTaParseBridge = function () {
    const el = document.getElementById('pf-ta-bridge-input');
    if (el) taBridgeText = el.value;
    const parsed = extractJsonPayload(taBridgeText);
    if (!parsed) {
      taError = 'JSON introuvable : collez la réponse complète renvoyée par Gemini.';
      renderTickerModalBody();
      return;
    }
    const items = getActiveTargetItems();
    taUsedWeb = false;
    taLastDurationMs = 0;
    taLastModel = '';
    taResults = normalizeAiResponse(parsed, items);
    if (!taResults.length) {
      taError = 'Aucun actif reconnu dans le JSON collé.';
      renderTickerModalBody();
      return;
    }
    if (taMode === 'single' && taResults[0]) taResults[0].checked = true;
    taError = '';
    taStep = 'review';
    if (typeof playFX === 'function') playFX('success');
    renderTickerModalBody();
  };

  window._pfTaApply = function (triggerSync) {
    if (taMode === 'single') {
      const r = taResults[0];
      if (!r) return;
      const tInp = document.getElementById('asset-ticker');
      const iInp = document.getElementById('asset-isin');
      if (tInp && r.propTicker) tInp.value = r.propTicker.trim().toUpperCase();
      if (iInp && r.propId) {
        iInp.value = r.typeMarche === 'crypto'
          ? r.propId.trim().toLowerCase()
          : r.propId.trim().toUpperCase();
      }
      if (typeof window.pfSetAssetExtraFields === 'function' && (r.propExpoGeo || r.propExpoCurrency || r.propExpoSector || r.propTerPct !== '')) {
        window.pfSetAssetExtraFields({
          expoGeo: r.propExpoGeo,
          expoCurrency: r.propExpoCurrency,
          expoSector: r.propExpoSector,
          terPct: r.propTerPct,
          expoSource: 'ai'
        });
      }
      window.closeTickerAiModal();
      // Si l'utilisateur avait fermé la modale Actif pendant le calcul en fond, on la rouvre prête à enregistrer
      const parentAssetModal = document.getElementById('asset-modal');
      if (parentAssetModal && parentAssetModal.classList.contains('hidden')) {
        parentAssetModal.classList.remove('hidden');
        parentAssetModal.classList.add('flex');
      }
      if (typeof playFX === 'function') playFX('revenu');
      if (typeof showToast === 'function') showToast('✨ Ticker & identifiant pré-remplis ! Pensez à enregistrer l\'actif.', 'success');
      return;
    }

    const toApply = taResults.filter(r => r.checked);
    if (!toApply.length) {
      if (typeof showToast === 'function') showToast('Cochez au moins une proposition à appliquer.', 'warning');
      return;
    }

    let updated = 0;
    toApply.forEach(r => {
      const poche = state && state.patrimoine && state.patrimoine[r.pocheKey];
      if (!poche || !Array.isArray(poche.actifs)) return;
      const asset = poche.actifs.find(a => String(a.id) === String(r.id));
      if (!asset) return;

      if (r.typeMarche === 'crypto') {
        if (r.propTicker) asset.ticker = r.propTicker.trim().toUpperCase();
        if (r.propId) asset.coingeckoId = r.propId.trim().toLowerCase();
      } else {
        if (r.propTicker) asset.ticker = r.propTicker.trim().toUpperCase();
        if (r.propId) asset.isin = r.propId.trim().toUpperCase();
      }
      if (r.propExpoGeo) asset.expoGeo = r.propExpoGeo;
      if (r.propExpoCurrency) asset.expoCurrency = r.propExpoCurrency;
      if (r.propExpoSector) asset.expoSector = r.propExpoSector;
      if (r.propTerPct !== '' && r.propTerPct !== undefined && !isNaN(Number(r.propTerPct))) asset.terPct = Number(r.propTerPct);
      if (r.propExpoGeo || r.propExpoCurrency || r.propExpoSector) asset.expoSource = 'ai';
      asset.lastSyncStatus = undefined;
      updated++;
    });

    if (typeof saveState === 'function') saveState();
    window.closeTickerAiModal();
    if (typeof renderCurrentView === 'function') renderCurrentView();
    if (typeof window.updateTickerAiBadges === 'function') window.updateTickerAiBadges();
    if (typeof playFX === 'function') playFX('success');

    if (triggerSync && typeof syncMarketPrices === 'function') {
      showToast(`✨ ${updated} actif(s) mis à jour · actualisation des cours…`, 'success');
      setTimeout(() => syncMarketPrices(), 180);
    } else if (typeof showToast === 'function') {
      showToast(`✨ ${updated} identifiant(s) appliqué(s) avec succès !`, 'success');
    }
  };
})();
