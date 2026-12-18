/* ============================================================================
 * PatriFlow v16.3.0 — Logique Applicative Complète (100 % Locale & Autonome)
 * ============================================================================
 * Correctifs & améliorations V3 :
 *   1. Onglet Patrimoine : en vue "Toutes les enveloppes", regroupement clair
 *      par poche (avec en-tête de poche coloré + sous-total) et tri décroissant
 *      des actifs À L'INTÉRIEUR de chaque poche + badge d'enveloppe explicite.
 *   2. Onglet Analyses & 3D :
 *        - Highcharts 3D chargé via jsDelivr + fallback automatique ECharts
 *          (impossible de bloquer le reste de la page).
 *        - Top & Flop Performances isolés et garantis visibles.
 *        - Projection Patrimoniale redimensionnée proprement (plus d'effet
 *          écrasé) + affichage en direct du capital final et des intérêts.
 *   3. Thème Sombre Tailwind 100 % opérationnel (plus de cartes blanches).
 * ============================================================================ */

const STORAGE_KEY = 'patriflow_data_v4';
const PROFILES_KEY = 'patriflow_profiles_v43';
const DISK_IDB_NAME = 'patriflow_disk_db';
const DISK_IDB_STORE = 'handles';
let profilesStore = { activeId: '', profiles: {} };
let pendingPwdAction = null;
let diskDirHandle = null;
let rememberedDirHandle = null;
let diskWriteTimer = null;

const DEFAULT_DATA = {
  "meta": {
    "appName": "PatriFlow",
    "version": "16.3.0",
    "devise": "€",
    "theme": "dark",
    "derniereMiseAJour": "2026-11-29",
    "derniereSyncMarche": null,
    "privacyMode": false,
    "uid": "",
    "prenom": "",
    "nom": "",
    "age": null,
    "profilNom": "",
    "password": "",
    "fileName": "",
    "soundEnabled": true,
    "simplifiedMode": true,
    "uiMode": "simplified",
    "minimalTheme": "dark",
    "includePrecautionInterestInPassive": false,
    "geminiApiKey": "",
    "geminiModel": "auto"
  },
  "patrimoine": {
    "compte_courant": {
      "nom": "Compte courant",
      "categorieRisque": "Liquidités",
      "couleur": "#0EA5E9",
      "gradient": "from-sky-500 to-blue-600",
      "typeMarche": "manuel",
      "isInvestment": false,
      "tauxAttendu": 0,
      "actifs": []
    },
    "livrets": {
      "nom": "Livrets Épargne",
      "categorieRisque": "Sécurisé",
      "couleur": "#10B981",
      "gradient": "from-emerald-500 to-teal-600",
      "typeMarche": "manuel",
      "isInvestment": false,
      "tauxAttendu": 2.5,
      "actifs": []
    },
    "assurance_vie": {
      "nom": "Assurance-Vie",
      "categorieRisque": "Équilibré",
      "couleur": "#EC4899",
      "gradient": "from-pink-500 to-rose-600",
      "typeMarche": "manuel",
      "isInvestment": true,
      "tauxAttendu": 4.5,
      "actifs": []
    },
    "pea": {
      "nom": "PEA",
      "categorieRisque": "Actions / ETF",
      "couleur": "#3B82F6",
      "gradient": "from-blue-500 to-indigo-600",
      "typeMarche": "bourse",
      "isInvestment": true,
      "tauxAttendu": 7.5,
      "actifs": []
    },
    "cto": {
      "nom": "CTO",
      "categorieRisque": "Actions / ETF",
      "couleur": "#6366F1",
      "gradient": "from-indigo-500 to-purple-600",
      "typeMarche": "bourse",
      "isInvestment": true,
      "tauxAttendu": 7.5,
      "actifs": []
    },
    "crypto": {
      "nom": "CryptoMonnaies",
      "categorieRisque": "Alternatif / Crypto",
      "couleur": "#F59E0B",
      "gradient": "from-amber-500 to-orange-600",
      "typeMarche": "crypto",
      "isInvestment": true,
      "tauxAttendu": 12,
      "actifs": []
    },
    "crowdlending": {
      "nom": "Crowdlending",
      "categorieRisque": "Revenus fixes / P2P",
      "couleur": "#8B5CF6",
      "gradient": "from-violet-500 to-fuchsia-600",
      "typeMarche": "manuel",
      "isInvestment": true,
      "tauxAttendu": 10,
      "actifs": []
    },
    "obligations": {
      "nom": "Obligations",
      "categorieRisque": "Revenus fixes / P2P",
      "couleur": "#06B6D4",
      "gradient": "from-cyan-500 to-sky-600",
      "typeMarche": "manuel",
      "isInvestment": true,
      "tauxAttendu": 4.5,
      "actifs": []
    }
  },
  "historiquePatrimoine": [],
  "budget": {
    "categoriesRevenus": [
      "Salaire",
      "Cash-flow immo",
      "Crowdlending",
      "Virements / Autres"
    ],
    "passiveCategories": [
      "Cash-flow immo",
      "Crowdlending"
    ],
    "categoriesDepenses": [
      "Loyer & Charges",
      "Courses",
      "Shopping",
      "Abonnements",
      "Transport",
      "Loisirs & Sorties",
      "Santé",
      "Autres"
    ],
    "soldesDebutMois": {},
    "attendusMensuels": {},
    "sousChargesMensuelles": {},
    "plafondsDepenses": {
      "Épargne": 0,
      "Loyer & Charges": 0,
      "Courses": 0,
      "Shopping": 0,
      "Abonnements": 0,
      "Transport": 0,
      "Loisirs & Sorties": 0,
      "Santé": 0,
      "Autres": 0
    },
    "transactions": []
  },
  "immobilier": [],
  "objectifs": [],
  "quartier": {
    "placements": [],
    "claimedBonuses": {},
    "claimedStreaks": [],
    "totalSpent": 0,
    "totalSold": 0,
    "history": []
  }
};

let isFreshInstall = false;
let obSelectedTheme = 'dark';
let state = loadState();
let currentView = 'dashboard';
let currentEvoMode = 'total';
let currentEvoRange = 'all'; // '1m' | '3m' | '6m' | '1y' | 'all'

function getDefaultExpectedRate(key, categorieRisque = '', isInvestment = true) {
  const g = typeof window.pfGetEnum === 'function' ? window.pfGetEnum : ((_, __, fb) => fb);
  if (key === 'compte_courant') return Number(g('TauxDefaut', 'CompteCourant', 0));
  if (key === 'livrets') return Number(g('TauxDefaut', 'Livrets', 1.7));
  if (key === 'assurance_vie') return Number(g('TauxDefaut', 'AssuranceVie', 4.5));
  if (key === 'obligations') return Number(g('TauxDefaut', 'Obligations', 4.5));
  if (key === 'pea' || key === 'cto') return Number(g('TauxDefaut', 'ActionsETF', 7.5));
  if (key === 'crowdlending') return Number(g('TauxDefaut', 'Crowdlending', 8.0));
  if (key === 'crypto') return Number(g('TauxDefaut', 'Crypto', 10.0));
  if (!isInvestment) return categorieRisque === 'Liquidités' ? 0 : 2.5;
  if (categorieRisque === 'Liquidités') return 0;
  if (categorieRisque === 'Sécurisé') return 2.5;
  if (categorieRisque === 'Immobilier') return 5;
  if (categorieRisque === 'Revenus fixes / P2P') return 6;
  if (categorieRisque === 'Actions / ETF') return 7.5;
  if (categorieRisque === 'Alternatif / Crypto') return 12;
  return 6;
}

function getOrderedPocheKeys(patObj = state.patrimoine) {
  const keys = Object.keys(patObj || {});
  const savedOrder = (state && state.meta && Array.isArray(state.meta.patrimoineOrder))
    ? state.meta.patrimoineOrder
    : null;

  if (savedOrder && savedOrder.length > 0) {
    const ordered = [];
    savedOrder.forEach(k => {
      if (keys.includes(k) && !ordered.includes(k)) ordered.push(k);
    });
    keys.forEach(k => {
      if (!ordered.includes(k)) ordered.push(k);
    });
    return ordered;
  }

  const priority = k => (k === 'compte_courant' ? 0 : (k === 'livrets' ? 1 : 2));
  return keys.sort((a, b) => {
    const pa = priority(a);
    const pb = priority(b);
    if (pa !== pb) return pa - pb;
    return 0;
  });
}

function sortPochesForDisplay(pochesArr) {
  const savedOrder = (state && state.meta && Array.isArray(state.meta.patrimoineOrder))
    ? state.meta.patrimoineOrder
    : null;

  if (savedOrder && savedOrder.length > 0) {
    return [...pochesArr].sort((a, b) => {
      const ia = savedOrder.indexOf(a.key);
      const ib = savedOrder.indexOf(b.key);
      const ra = ia === -1 ? 999 : ia;
      const rb = ib === -1 ? 999 : ib;
      if (ra !== rb) return ra - rb;
      return (b.actuel || 0) - (a.actuel || 0);
    });
  }

  const priority = k => (k === 'compte_courant' ? 0 : (k === 'livrets' ? 1 : 2));
  return [...pochesArr].sort((a, b) => {
    const pa = priority(a.key);
    const pb = priority(b.key);
    if (pa !== pb) return pa - pb;
    return (b.actuel || 0) - (a.actuel || 0);
  });
}

let dragPocheKey = null;
let touchDragPocheKey = null;

function reorderPocheByKeys(fromKey, toKey) {
  if (!fromKey || !toKey || fromKey === toKey) return;
  const current = getOrderedPocheKeys(state.patrimoine);
  const fromIdx = current.indexOf(fromKey);
  const toIdx = current.indexOf(toKey);
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
  current.splice(fromIdx, 1);
  current.splice(toIdx, 0, fromKey);
  state.meta.patrimoineOrder = current;
  saveState();
  playFX('tab');
  renderPatrimoine();
  showToast('Ordre des enveloppes mis à jour', 'info');
}

function handlePocheDragStart(e, key) {
  dragPocheKey = key;
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', key); } catch (err) {}
  }
  if (e.currentTarget) e.currentTarget.classList.add('pat-pill-dragging');
}

function handlePocheDragOver(e, key) {
  if (!dragPocheKey || dragPocheKey === key) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  if (e.currentTarget) e.currentTarget.classList.add('pat-pill-drag-over');
}

function handlePocheDragLeave(e) {
  if (e.currentTarget) e.currentTarget.classList.remove('pat-pill-drag-over');
}

function handlePocheDrop(e, targetKey) {
  e.preventDefault();
  if (e.currentTarget) e.currentTarget.classList.remove('pat-pill-drag-over');
  const fromKey = dragPocheKey || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : null);
  dragPocheKey = null;
  reorderPocheByKeys(fromKey, targetKey);
}

function handlePocheDragEnd(e) {
  dragPocheKey = null;
  if (e.currentTarget) e.currentTarget.classList.remove('pat-pill-dragging');
  document.querySelectorAll('.pat-pill-drag-over').forEach(el => el.classList.remove('pat-pill-drag-over'));
}

function handlePocheTouchStart(e, key) {
  if (!e.touches || e.touches.length !== 1) return;
  touchDragPocheKey = key;
  if (e.currentTarget) e.currentTarget.dataset.touchStartX = String(e.touches[0].clientX);
}

function handlePocheTouchMove(e) {
  if (!touchDragPocheKey || !e.touches || e.touches.length !== 1) return;
  const t = e.touches[0];
  const el = document.elementFromPoint(t.clientX, t.clientY);
  const pill = el ? el.closest('[data-poche-pill]') : null;
  document.querySelectorAll('.pat-pill-drag-over').forEach(p => p.classList.remove('pat-pill-drag-over'));
  if (pill && pill.dataset.pochePill && pill.dataset.pochePill !== touchDragPocheKey) {
    pill.classList.add('pat-pill-drag-over');
  }
}

function handlePocheTouchEnd(e) {
  if (!touchDragPocheKey) return;
  const fromKey = touchDragPocheKey;
  touchDragPocheKey = null;
  const over = document.querySelector('.pat-pill-drag-over');
  document.querySelectorAll('.pat-pill-drag-over').forEach(p => p.classList.remove('pat-pill-drag-over'));
  if (over && over.dataset.pochePill && over.dataset.pochePill !== fromKey) {
    reorderPocheByKeys(fromKey, over.dataset.pochePill);
  }
}
let currentPatrimoineFilter = 'all';
let currentTxType = 'revenu';
let assetCostMode = 'total';
function getLocalTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getCurrentMonthStr() {
  return getLocalTodayStr().slice(0, 7);
}

function getDefaultTxDate(monthStr) {
  return monthStr === getCurrentMonthStr() ? getLocalTodayStr() : `${monthStr}-01`;
}

let selectedMonth = getCurrentMonthStr();
let collapsedPoches = {};
let patrimoineSearchQuery = '';
let patrimoineSort = { field: 'actuel', dir: 'desc' };
let budgetSort = { field: 'date', dir: 'desc' };
let activeSimTab = 'compound';
let compoundChartStyle = 'bar';
let dashboardPatrimoineMode = 'brut'; // 'brut' | 'net'
let dashboardIncludeImmo = true;      // true | false
let dashboardIncludeChecking = false; // false par défaut (Sans compte courant)
let budgetDonutMode = 'actual';       // 'actual' | 'expected'
let subchargesContext = null;         // { monthStr, type, cat }
let subchargesDraft = { items: [], marge: 0 };
let dragCatState = null;
let immoScope = 'part';               // 'part' | 'total'
let immoSimMode = false;              // v10.4.0 : true = Mode Simulation éphémère (aucun enregistrement)
let immoSimList = [];                 // v10.4.0 : biens simulés uniquement en mémoire vive
let budgetTxFilter = 'all';           // 'all' | 'revenu' | 'depense' | 'epargne'
let budgetTxCategoryFilter = '';      // '' ou nom exact d'une catégorie cliquée
let budgetTxSearch = '';
let immoAnnexesDraft = [];
let immoCurrentAnnexesDetail = [];
let budgetViewMode = 'month';         // 'month' | 'year'
let audioCtx = null;

// État du Mode Démo Auto-Pilotée (V6.0)
let isDemoTourActive = false;
let isDemoTourPaused = false;
let demoTourIndex = 0;
let activeDemoMode = 'simplified';
let activeDemoSteps = [];
let demoTourElapsedMs = 0;
let demoTourTickTimer = null;
let demoStepSubTimers = [];
let demoBackupSnapshot = null;
let deferredPwaPrompt = null;
const celebratedGoalIds = new Set();

const echartsInstances = {};
const highchartsInstances = {};

// ============================================================================
// 1. PERSISTANCE & NOTIFICATIONS
// ============================================================================

/**
 * Génère un nom de fichier JSON propre à partir du nom d'un utilisateur.
 * Ex: "a8k3m9p2x7" -> "data-a8k3m9p2x7.json"
 */
/**
 * Génère un identifiant aléatoire de 10 caractères alphanumériques (chiffres et lettres minuscules).
 */
function generateUserId10() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  if (window.crypto && window.crypto.getRandomValues) {
    const arr = new Uint32Array(10);
    window.crypto.getRandomValues(arr);
    for (let i = 0; i < 10; i++) out += chars[arr[i] % chars.length];
  } else {
    for (let i = 0; i < 10; i++) out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function isValidUserId10(id) {
  return typeof id === 'string' && /^[a-z0-9]{10}$/.test(id);
}

/**
 * Génère le nom de fichier JSON à partir de l'identifiant unique de 10 caractères.
 * Ex: "a8k3m9p2x7" -> "data-a8k3m9p2x7.json"
 */
function buildProfileFileName(uid) {
  const cleanId = isValidUserId10(uid) ? uid : generateUserId10();
  return `data-${cleanId}.json`;
}

function formatDisplayFullName(meta) {
  if (!meta) return 'Nouveau profil';
  const full = `${meta.prenom || ''} ${meta.nom || ''}`.trim();
  return full || meta.profilNom || 'Nouveau profil';
}

function normalizeProfileData(parsed, isPrimary = false) {
  if (!parsed.meta) parsed.meta = {};
  if (!isValidUserId10(parsed.meta.uid)) {
    parsed.meta.uid = generateUserId10();
  }
  if (typeof parsed.meta.prenom !== 'string') parsed.meta.prenom = '';
  if (typeof parsed.meta.nom !== 'string') parsed.meta.nom = '';
  if (!parsed.meta.prenom && !parsed.meta.nom && parsed.meta.profilNom) {
    const parts = String(parsed.meta.profilNom).trim().split(/\s+/);
    parsed.meta.prenom = parts[0] || '';
    parsed.meta.nom = parts.slice(1).join(' ') || '';
  }
  const ageNum = Number(parsed.meta.age);
  parsed.meta.age = (!isNaN(ageNum) && ageNum > 0 && ageNum <= 125) ? Math.floor(ageNum) : null;
  parsed.meta.profilNom = formatDisplayFullName(parsed.meta);

  if (typeof parsed.meta.password !== 'string') parsed.meta.password = '';
  if (typeof parsed.meta.geminiApiKey !== 'string') parsed.meta.geminiApiKey = '';
  if (typeof parsed.meta.geminiModel !== 'string' || !parsed.meta.geminiModel) parsed.meta.geminiModel = 'auto';
  parsed.meta.fileName = buildProfileFileName(parsed.meta.uid);
  parsed.meta.version = '16.3.0';

  if (!parsed.budget.plafondsDepenses) {
    parsed.budget.plafondsDepenses = structuredClone(DEFAULT_DATA.budget.plafondsDepenses);
  }
  if (!parsed.budget.soldesDebutMois) {
    parsed.budget.soldesDebutMois = {};
  }
  if (typeof parsed.meta.soundEnabled !== 'boolean') {
    parsed.meta.soundEnabled = true;
  }
  if (typeof parsed.meta.simplifiedMode !== 'boolean') {
    parsed.meta.simplifiedMode = true;
  }
  if (!['minimal', 'simplified', 'expert'].includes(parsed.meta.uiMode)) {
    parsed.meta.uiMode = parsed.meta.simplifiedMode === false ? 'expert' : 'simplified';
  }
  const validMinThemes = parsed.meta.isJunior ? ['junior_boy', 'junior_girl'] : ['dark', 'lagoon', 'girly'];
  if (!validMinThemes.includes(parsed.meta.minimalTheme)) {
    parsed.meta.minimalTheme = validMinThemes.includes(parsed.meta.theme)
      ? parsed.meta.theme
      : (parsed.meta.isJunior ? (parsed.meta.gender === 'femme' ? 'junior_girl' : 'junior_boy') : 'dark');
  }
  if (parsed.budget.plafondsDepenses['Épargne'] === undefined) {
    parsed.budget.plafondsDepenses['Épargne'] = 600;
  }
  if (!Array.isArray(parsed.immobilier)) {
    parsed.immobilier = [];
  }
  if (!Array.isArray(parsed.timeCapsules)) {
    parsed.timeCapsules = [];
  }
  if (!Array.isArray(parsed.coachHistory)) {
    parsed.coachHistory = [];
  }
  if (!parsed.coachQuests || typeof parsed.coachQuests !== 'object') {
    parsed.coachQuests = {};
  }
  if (!Array.isArray(parsed.objectifs)) {
    parsed.objectifs = structuredClone(DEFAULT_DATA.objectifs);
  }
  if (!Array.isArray(parsed.budget.passiveCategories)) {
    parsed.budget.passiveCategories = ['Cash-flow immo', 'Crowdlending'];
  }
  if (!parsed.budget.attendusMensuels || typeof parsed.budget.attendusMensuels !== 'object') {
    parsed.budget.attendusMensuels = {};
  }
  if (!parsed.budget.sousChargesMensuelles || typeof parsed.budget.sousChargesMensuelles !== 'object') {
    parsed.budget.sousChargesMensuelles = {};
  }
  if (typeof parsed.meta.includePrecautionInterestInPassive !== 'boolean') {
    parsed.meta.includePrecautionInterestInPassive = false;
  }
  if (parsed.patrimoine) {
    if (!parsed.patrimoine.compte_courant) {
      parsed.patrimoine.compte_courant = {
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
    const hasExistingAV = Object.entries(parsed.patrimoine).some(([k, p]) =>
      k === 'assurance_vie' || /assurance[\s_-]*vie/i.test(k) || /assurance[\s_-]*vie/i.test((p && p.nom) || '')
    );
    if (!hasExistingAV) {
      parsed.patrimoine.assurance_vie = {
        nom: 'Assurance-Vie',
        categorieRisque: 'Équilibré',
        couleur: '#EC4899',
        gradient: 'from-pink-500 to-rose-600',
        typeMarche: 'manuel',
        isInvestment: true,
        tauxAttendu: 4.5,
        actifs: []
      };
    }
    Object.entries(parsed.patrimoine).forEach(([k, p]) => {
      if (typeof p.isInvestment !== 'boolean') {
        p.isInvestment = (k !== 'livrets' && k !== 'compte_courant');
      }
      if (typeof p.tauxAttendu !== 'number' || isNaN(p.tauxAttendu)) {
        p.tauxAttendu = getDefaultExpectedRate(k, p.categorieRisque, p.isInvestment);
      }
    });
    // Garantir l'ordre natif : Compte courant en 1er, Livrets Épargne en 2e
    const orderedPat = {};
    getOrderedPocheKeys(parsed.patrimoine).forEach(k => {
      orderedPat[k] = parsed.patrimoine[k];
    });
    parsed.patrimoine = orderedPat;
  }
  if (!parsed.quartier || typeof parsed.quartier !== 'object') {
    parsed.quartier = structuredClone(DEFAULT_DATA.quartier);
  }
  if (!Array.isArray(parsed.quartier.placements)) parsed.quartier.placements = [];
  if (!parsed.quartier.claimedBonuses || typeof parsed.quartier.claimedBonuses !== 'object') parsed.quartier.claimedBonuses = {};
  if (!Array.isArray(parsed.quartier.claimedStreaks)) parsed.quartier.claimedStreaks = [];
  if (typeof parsed.quartier.totalSpent !== 'number' || isNaN(parsed.quartier.totalSpent)) parsed.quartier.totalSpent = 0;
  if (typeof parsed.quartier.totalSold !== 'number' || isNaN(parsed.quartier.totalSold)) parsed.quartier.totalSold = 0;
  if (!Array.isArray(parsed.quartier.history)) parsed.quartier.history = [];
  if (!Array.isArray(parsed.quartier.unlockedZones)) parsed.quartier.unlockedZones = [];
  if (!['noob', 'easy', 'hard'].includes(parsed.quartier.difficulty)) parsed.quartier.difficulty = 'easy';
  if (!parsed.quartier.claimedQuests || typeof parsed.quartier.claimedQuests !== 'object') parsed.quartier.claimedQuests = {};
  if (!Array.isArray(parsed.quartier.celebratedGoalIds)) parsed.quartier.celebratedGoalIds = [];
  if (!parsed.quartier.claimedBadges || typeof parsed.quartier.claimedBadges !== 'object') parsed.quartier.claimedBadges = {};
  if (!parsed.quartier.claimedNoSpend || typeof parsed.quartier.claimedNoSpend !== 'object') parsed.quartier.claimedNoSpend = {};
  if (!parsed.quartier.claimedNpcQuests || typeof parsed.quartier.claimedNpcQuests !== 'object') parsed.quartier.claimedNpcQuests = {};
  if (!parsed.quartier.life || typeof parsed.quartier.life !== 'object') {
    parsed.quartier.life = {
      avatar: { name: parsed.meta.prenom || 'Moi', gender: 'homme', silhouette: 'classic', outfitStyle: 'pantalon', beard: false, skin: 'dore', hair: 'court', hairColor: 'chatain', topColor: 'bleu', bottomColor: 'noir' },
      affinities: {},
      spouse: null,
      children: [],
      dog: null
    };
  }
  if (typeof parsed.meta.updatedAtMs !== 'number' || !isFinite(parsed.meta.updatedAtMs)) parsed.meta.updatedAtMs = 0;
  // v16.3.0 : Restauration synchrone du budget principal avant tout premier rendu
  if (!parsed.meta.isFoyerView && parsed.patrimoine && parsed.patrimoine.compte_courant && Array.isArray(parsed.patrimoine.compte_courant.actifs)) {
    const ccList = parsed.patrimoine.compte_courant.actifs.filter(Boolean);
    const primCc = ccList.find(a => a.syncWithBudget === true) || ccList[0];
    if (primCc) {
      const primId = String(primCc.id);
      if (parsed.budgetsByAccount && typeof parsed.budgetsByAccount === 'object') {
        const curActId = parsed.activeBudgetAccountId ? String(parsed.activeBudgetAccountId) : primId;
        if (curActId !== primId && parsed.budgetsByAccount[primId]) {
          if (parsed.budget && typeof parsed.budget === 'object') {
            parsed.budgetsByAccount[curActId] = parsed.budget;
          }
          parsed.budget = parsed.budgetsByAccount[primId];
        }
        parsed.activeBudgetAccountId = primId;
        parsed.primaryBudgetAccountId = primId;
      }
    }
  }
  return parsed;
}

function loadState() {
  try {
    // 1. Charger le store multi-profils s'il existe
    const rawStore = localStorage.getItem(PROFILES_KEY);
    if (rawStore) {
      const parsedStore = JSON.parse(rawStore);
      if (parsedStore && parsedStore.profiles && Object.keys(parsedStore.profiles).length > 0) {
        profilesStore = parsedStore;
        const keys = Object.keys(profilesStore.profiles);
        keys.forEach((k, idx) => {
          profilesStore.profiles[k] = normalizeProfileData(profilesStore.profiles[k], idx === 0);
        });
        const activeId = profilesStore.profiles[profilesStore.activeId]
          ? profilesStore.activeId
          : keys[0];
        profilesStore.activeId = activeId;
        return profilesStore.profiles[activeId];
      }
    }

    // 2. Sinon, migrer automatiquement l'ancien profil unique (v4 / v3 / v2)
    const legacy = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('patriflow_data_v3') || localStorage.getItem('patriflow_data_v2');
    if (legacy) {
      const parsed = JSON.parse(legacy);
      if (parsed && parsed.patrimoine && parsed.budget) {
        const migrated = normalizeProfileData(parsed, true);
        const uid10 = migrated.meta.uid;
        profilesStore = { activeId: uid10, profiles: { [uid10]: migrated } };
        try { localStorage.setItem(PROFILES_KEY, JSON.stringify(profilesStore)); } catch (e) {}
        return migrated;
      }
    }
  } catch (err) {
    console.warn('[PatriFlow] Lecture localStorage impossible, chargement par défaut.', err);
  }

  // 3. Premier lancement vierge : aucun profil ni donnée personnelle pré-remplie
  isFreshInstall = true;
  profilesStore = { activeId: '', profiles: {} };
  return structuredClone(DEFAULT_DATA);
}


function autoRecordPatrimoineSnapshot() {
  if (isDemoTourActive || !state || !state.patrimoine) return;
  if (!Array.isArray(state.historiquePatrimoine)) state.historiquePatrimoine = [];
  const pStats = getPatrimoineStats();
  if (pStats.totalActuel <= 0 && state.historiquePatrimoine.length === 0) return;
  const today = getLocalTodayStr();
  const point = { date: today, total: Number(pStats.totalActuel.toFixed(2)) };
  for (const [k, p] of Object.entries(pStats.poches)) {
    point[k] = Number(p.actuel.toFixed(2));
  }
  const existingIdx = state.historiquePatrimoine.findIndex(h => h.date === today);
  if (existingIdx >= 0) {
    state.historiquePatrimoine[existingIdx] = point;
  } else {
    state.historiquePatrimoine.push(point);
    state.historiquePatrimoine.sort((a, b) => a.date.localeCompare(b.date));
  }
}

function saveState() {
  if (isDemoTourActive) return;
  if ((typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive()) || (state && state.meta && state.meta.isFoyerView)) {
    if (typeof window.pfFoyerPersistQuartierOnly === 'function') window.pfFoyerPersistQuartierOnly();
    return;
  }
  if (!state || !state.meta) return;
  if (!isValidUserId10(state.meta.uid)) {
    state.meta.uid = generateUserId10();
  }
  state.meta.profilNom = formatDisplayFullName(state.meta);
  if (!state.meta.profilNom || state.meta.profilNom === 'Nouveau profil') return;
  isFreshInstall = false;
  try { if (typeof window.pfMultiBudgetSyncBeforeSave === 'function') window.pfMultiBudgetSyncBeforeSave(); } catch (e) {}
  try { syncLinkedCheckingAccount(); } catch (e) { console.warn('[PatriFlow] syncLinkedCheckingAccount:', e); }
  try { if (typeof window.pfSyncSharedAccountsFromProfile === 'function') window.pfSyncSharedAccountsFromProfile(state); } catch (e) { console.warn('[PatriFlow] pfSyncSharedAccountsFromProfile:', e); }
  try { autoRecordPatrimoineSnapshot(); } catch (e) { console.warn('[PatriFlow] autoRecordPatrimoineSnapshot:', e); }
  state.meta.derniereMiseAJour = getLocalTodayStr();
  if (!window._pfSuppressDrivePush) state.meta.updatedAtMs = Date.now();
  state.meta.fileName = buildProfileFileName(state.meta.uid);
  profilesStore.activeId = state.meta.uid;
  profilesStore.profiles[state.meta.uid] = state;
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profilesStore));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('[PatriFlow] Écriture localStorage limitée, sauvegarde IndexedDB active :', err);
  }
  saveProfilesStoreToIDB(profilesStore);

  // Écriture automatique sur le disque dur si le dossier data/ est lié
  if (diskDirHandle) {
    clearTimeout(diskWriteTimer);
    diskWriteTimer = setTimeout(() => {
      writeProfileToDisk(state);
    }, 150);
  }
  updateDiskSyncUI();
  if (typeof window.pfGDriveSchedulePush === 'function') window.pfGDriveSchedulePush(state);
}

// ============================================================================
// 1b. SYNCHRONISATION DISQUE DIRECTE (File System Access API + IndexedDB)
//     1 fichier JSON dédié par utilisateur dans le dossier lié (ex: data/)
// ============================================================================

function openDiskIDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('IndexedDB indisponible'));
    const req = indexedDB.open(DISK_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(DISK_IDB_STORE)) {
        req.result.createObjectStore(DISK_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveDirHandleToIDB(handle) {
  try {
    const db = await openDiskIDB();
    const tx = db.transaction(DISK_IDB_STORE, 'readwrite');
    tx.objectStore(DISK_IDB_STORE).put(handle, 'dataDir');
  } catch (e) {
    console.warn('[PatriFlow] Impossible de mémoriser le dossier dans IndexedDB :', e);
  }
}

async function loadDirHandleFromIDB() {
  try {
    const db = await openDiskIDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(DISK_IDB_STORE, 'readonly');
      const req = tx.objectStore(DISK_IDB_STORE).get('dataDir');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    return null;
  }
}

async function saveProfilesStoreToIDB(storeObj) {
  if (!storeObj || !storeObj.profiles || Object.keys(storeObj.profiles).length === 0) return;
  try {
    const db = await openDiskIDB();
    const tx = db.transaction(DISK_IDB_STORE, 'readwrite');
    tx.objectStore(DISK_IDB_STORE).put(structuredClone(storeObj), 'profilesBackup');
  } catch (e) {
    console.warn('[PatriFlow] Backup IndexedDB ignoré :', e);
  }
}

async function loadProfilesStoreFromIDB() {
  try {
    const db = await openDiskIDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(DISK_IDB_STORE, 'readonly');
      const req = tx.objectStore(DISK_IDB_STORE).get('profilesBackup');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    return null;
  }
}

async function clearProfilesStoreFromIDB() {
  try {
    const db = await openDiskIDB();
    const tx = db.transaction(DISK_IDB_STORE, 'readwrite');
    tx.objectStore(DISK_IDB_STORE).delete('profilesBackup');
  } catch (e) {}
}

function updateDiskSyncUI(lastSavedTime = null) {
  const badgeEl = document.getElementById('disk-sync-badge');
  const dotEl = document.getElementById('disk-sync-dot');
  const labelEl = document.getElementById('disk-sync-label');
  const fileEl = document.getElementById('disk-sync-file');
  const btnLabelEl = document.getElementById('btn-link-disk-label');

  if (fileEl && state && state.meta) {
    fileEl.textContent = state.meta.fileName || buildProfileFileName(state.meta.profilNom);
  }

  if (!badgeEl || !dotEl || !labelEl || !btnLabelEl) return;

  if (diskDirHandle) {
    badgeEl.className = 'inline-flex items-center gap-1.5 text-emerald-500 font-bold';
    dotEl.className = 'w-2 h-2 rounded-full bg-emerald-500 animate-pulse';
    labelEl.textContent = lastSavedTime ? `Écrit · ${lastSavedTime}` : 'Synchronisé';
    btnLabelEl.textContent = `Dossier : ${diskDirHandle.name}/`;
  } else if (typeof window.pfGDriveIsConfigured === 'function' && window.pfGDriveIsConfigured()) {
    badgeEl.className = 'inline-flex items-center gap-1.5 text-sky-500 font-bold';
    dotEl.className = 'w-2 h-2 rounded-full bg-sky-500';
    labelEl.textContent = 'Cloud Drive actif';
    btnLabelEl.textContent = 'Dossier local (optionnel)';
  } else if (rememberedDirHandle) {
    badgeEl.className = 'inline-flex items-center gap-1.5 text-blue-500 font-bold';
    dotEl.className = 'w-2 h-2 rounded-full bg-blue-500';
    labelEl.textContent = 'À reconnecter';
    btnLabelEl.textContent = `Reconnecter ${rememberedDirHandle.name}/`;
  } else if (!window.showDirectoryPicker) {
    badgeEl.className = 'inline-flex items-center gap-1.5 text-sky-500 font-bold';
    dotEl.className = 'w-2 h-2 rounded-full bg-sky-500';
    labelEl.textContent = 'Appareil (PWA)';
    btnLabelEl.textContent = 'Stockage interne actif';
    const linkBtn = document.getElementById('btn-link-disk');
    if (linkBtn) linkBtn.classList.add('opacity-75');
  } else {
    badgeEl.className = 'inline-flex items-center gap-1.5 text-amber-500 font-bold';
    dotEl.className = 'w-2 h-2 rounded-full bg-amber-500';
    labelEl.textContent = 'Non lié';
    btnLabelEl.textContent = 'Lier le dossier data/';
  }
  if (typeof syncMinimalDiskUI === 'function') syncMinimalDiskUI(lastSavedTime);
}

/**
 * Écrit un profil utilisateur dans son propre fichier JSON sur le disque.
 */
async function writeProfileToDisk(profileData) {
  if (!diskDirHandle || !profileData) return false;
  try {
    const fileName = (profileData.meta && profileData.meta.fileName)
      ? profileData.meta.fileName
      : buildProfileFileName(profileData.meta?.profilNom);
    const fileHandle = await diskDirHandle.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(profileData, null, 2));
    await writable.close();
    const timeStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    updateDiskSyncUI(timeStr);
    return true;
  } catch (err) {
    console.error('[PatriFlow] Erreur écriture disque :', err);
    showToast('Erreur écriture disque (vérifiez les permissions du dossier)', 'error');
    return false;
  }
}

/**
 * Supprime le fichier JSON d'un utilisateur du dossier lié.
 */
async function deleteProfileFromDisk(fileName) {
  if (!diskDirHandle || !fileName) return;
  try {
    await diskDirHandle.removeEntry(fileName);
  } catch (err) {
    console.warn('[PatriFlow] Fichier déjà absent du disque :', fileName);
  }
}

/**
 * Scanne le dossier lié pour charger tous les fichiers data-*.json existants
 * et synchronise sur disque les profils locaux qui n'y sont pas encore.
 */
async function syncAllProfilesWithDiskFolder() {
  if (!diskDirHandle) return;
  let loadedFromDisk = 0;
  const diskFileNames = new Set();

  // 1. Lire tous les fichiers .json valides présents dans le dossier lié
  for await (const [entryName, handle] of diskDirHandle.entries()) {
    if (handle.kind !== 'file' || !entryName.toLowerCase().endsWith('.json')) continue;
    try {
      const file = await handle.getFile();
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || !parsed.patrimoine || !parsed.budget) continue;

      const matchId10 = entryName.match(/^data-([a-z0-9]{10})\.json$/i);
      if (matchId10) {
        parsed.meta = parsed.meta || {};
        parsed.meta.uid = matchId10[1].toLowerCase();
      }
      const normalized = normalizeProfileData(parsed, false);
      diskFileNames.add(normalized.meta.fileName);

      const uid10 = normalized.meta.uid;
      profilesStore.profiles[uid10] = normalized;
      if (uid10 === profilesStore.activeId || !profilesStore.activeId) {
        profilesStore.activeId = uid10;
        state = normalized;
      }
      loadedFromDisk++;
    } catch (err) {
      console.warn(`[PatriFlow] Fichier ignoré (${entryName}) :`, err);
    }
  }

  // 2. Écrire sur disque les profils présents en mémoire mais absents du dossier
  let createdOnDisk = 0;
  for (const prof of Object.values(profilesStore.profiles)) {
    const fn = prof.meta.fileName || buildProfileFileName(prof.meta.profilNom);
    prof.meta.fileName = fn;
    if (!diskFileNames.has(fn)) {
      const ok = await writeProfileToDisk(prof);
      if (ok) createdOnDisk++;
    }
  }

  // Mettre à jour localStorage + backup IndexedDB + interface
  if (Object.keys(profilesStore.profiles || {}).length > 0) {
    isFreshInstall = false;
    if (typeof closeOnboardingModal === 'function') closeOnboardingModal();
  }
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profilesStore));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {}
  saveProfilesStoreToIDB(profilesStore);
  applyTheme(state.meta.theme || 'dark');
  applyComplexityMode(resolveProfileUiMode(state.meta));
  applyPrivacyMode(Boolean(state.meta.privacyMode));
  updateHeaderProfileBadge();
  updateDiskSyncUI();
  renderCurrentView();

  if (loadedFromDisk > 0 || createdOnDisk > 0) {
    showToast(`Disque lié : ${loadedFromDisk} profil(s) lu(s), ${createdOnDisk} écrit(s) dans ${diskDirHandle.name}/`, 'success');
  } else {
    showToast(`Dossier "${diskDirHandle.name}/" lié en écriture directe !`, 'success');
  }
}

/**
 * Ouvre le sélecteur de dossier local (ou reconnecte le dossier mémorisé en 1 clic).
 */
async function linkDiskFolder() {
  if (!window.showDirectoryPicker) {
    showToast("Votre navigateur ne supporte pas l'écriture directe sur disque (utilisez Chrome ou Edge).", 'error');
    return;
  }

  try {
    // Si un dossier a déjà été mémorisé, demander simplement la ré-autorisation en 1 clic
    if (!diskDirHandle && rememberedDirHandle) {
      const perm = await rememberedDirHandle.requestPermission({ mode: 'readwrite' });
      if (perm === 'granted') {
        diskDirHandle = rememberedDirHandle;
        await syncAllProfilesWithDiskFolder();
        return;
      }
    }

    // Sinon, ouvrir le sélecteur de dossier (ex: PatriFlow-v4.4/data/)
    const handle = await window.showDirectoryPicker({
      id: 'patriflow-data-dir',
      mode: 'readwrite'
    });
    diskDirHandle = handle;
    rememberedDirHandle = handle;
    await saveDirHandleToIDB(handle);
    await syncAllProfilesWithDiskFolder();
  } catch (err) {
    if (err && err.name === 'AbortError') return; // L'utilisateur a annulé
    console.error('[PatriFlow] Erreur liaison dossier :', err);
    showToast("Impossible d'accéder au dossier sélectionné.", 'error');
  }
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  const bgMap = {
    success: 'bg-emerald-600 text-white',
    error: 'bg-rose-600 text-white',
    info: 'bg-slate-900 dark:bg-blue-600 text-white'
  };
  el.className = `toast-msg ${bgMap[type] || bgMap.info} px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xl flex items-center gap-2`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

// ============================================================================
// 2. THÈME CLAIR / SOMBRE
// ============================================================================

const THEME_ORDER = ['dark', 'lagoon', 'jungle', 'fairground', 'girly', 'junior_boy', 'junior_girl'];

function isDarkMode() {
  return document.documentElement.classList.contains('dark') || document.documentElement.classList.contains('fairground');
}

function isLagoonMode() {
  return document.documentElement.classList.contains('lagoon');
}

function isJungleMode() {
  return document.documentElement.classList.contains('jungle');
}

function isFairgroundMode() {
  return document.documentElement.classList.contains('fairground');
}

function isGirlyMode() {
  return document.documentElement.classList.contains('girly');
}

function getCurrentTheme() {
  if (document.documentElement.classList.contains('girly')) return 'girly';
  if (document.documentElement.classList.contains('fairground')) return 'fairground';
  if (document.documentElement.classList.contains('jungle')) return 'jungle';
  if (document.documentElement.classList.contains('lagoon')) return 'lagoon';
  return 'dark';
}

function getChartThemeTokens() {
  if (isFairgroundMode()) {
    return { text: '#F9A8D4', textStrong: '#FDE047', grid: 'rgba(244, 114, 182, 0.24)', cardBg: '#271247', primary: '#F472B6', accent: '#22D3EE' };
  }
  if (document.documentElement.classList.contains('dark')) {
    return { text: '#94A3B8', textStrong: '#CBD5E1', grid: '#1E293B', cardBg: '#151F32', primary: '#3B82F6', accent: '#10B981' };
  }
  if (isJungleMode()) {
    return { text: '#14532D', textStrong: '#07291A', grid: 'rgba(5, 150, 105, 0.22)', cardBg: '#F6FCF7', primary: '#059669', accent: '#65A30D' };
  }
  if (isGirlyMode()) {
    return { text: '#701A55', textStrong: '#3B0F2E', grid: 'rgba(236, 72, 153, 0.18)', cardBg: '#FFF7FA', primary: '#EC4899', accent: '#C084FC' };
  }
  if (isLagoonMode()) {
    return { text: '#0E4D6B', textStrong: '#06283D', grid: 'rgba(2, 132, 199, 0.20)', cardBg: '#F8FDFF', primary: '#0284C7', accent: '#0EA5E9' };
  }
  return { text: '#94A3B8', textStrong: '#CBD5E1', grid: '#1E293B', cardBg: '#151F32', primary: '#3B82F6', accent: '#10B981' };
}

/**
 * Déclenche une salve de feu d'artifice festif en mode Fête Foraine
 * lorsqu'on remplit ou soumet des informations.
 */
let lastFairgroundSparkAt = 0;
function triggerFairgroundFireworks(originX = null, originY = null, intense = false) {
  if (!isFairgroundMode() || isDemoTourActive) return;
  const now = Date.now();
  if (!intense && now - lastFairgroundSparkAt < 280) return;
  lastFairgroundSparkAt = now;

  const container = document.createElement('div');
  container.className = 'fg-firework-container';
  document.body.appendChild(container);

  const cx = typeof originX === 'number' && originX > 0 ? originX : window.innerWidth * (0.3 + Math.random() * 0.4);
  const cy = typeof originY === 'number' && originY > 0 ? originY : window.innerHeight * (0.25 + Math.random() * 0.45);
  const symbols = ['🎆', '🎇', '✨', '🎉', '⭐', '💥', '🎡', '🌟'];
  const glows = [
    'rgba(244, 114, 182, 0.95)',
    'rgba(250, 204, 21, 0.95)',
    'rgba(34, 211, 238, 0.95)',
    'rgba(251, 146, 60, 0.95)'
  ];
  const count = intense ? 24 : 13;

  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const dist = (intense ? 95 : 55) + Math.random() * (intense ? 140 : 85);
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist - (18 + Math.random() * 25);

    const spark = document.createElement('span');
    spark.className = 'fg-spark';
    spark.textContent = symbols[i % symbols.length];
    spark.style.left = `${cx}px`;
    spark.style.top = `${cy}px`;
    spark.style.setProperty('--dx', `${dx.toFixed(0)}px`);
    spark.style.setProperty('--dy', `${dy.toFixed(0)}px`);
    spark.style.setProperty('--sz', `${(intense ? 18 : 15) + Math.floor(Math.random() * 10)}px`);
    spark.style.setProperty('--dur', `${(intense ? 950 : 750) + Math.floor(Math.random() * 350)}ms`);
    spark.style.setProperty('--glow', glows[i % glows.length]);
    container.appendChild(spark);
  }

  setTimeout(() => container.remove(), 1400);
}

/**
 * Effets visuels calibrés (V6.1.0) :
 * - level === 'minor' : quasi silencieux (pas d'effet distrayant)
 * - level === 'major' :
 *     * Fête Foraine : double salve festive généreuse
 *     * Obscur / Lagoon / Jungle : micro-effet élégant adapté au thème
 */
function triggerThemeEffect(level = 'major', originX = null, originY = null) {
  if (isDemoTourActive || level === 'minor') return;
  const theme = getCurrentTheme();
  if (theme === 'fairground') {
    triggerFairgroundFireworks(originX, originY, true);
    setTimeout(() => {
      triggerFairgroundFireworks(
        window.innerWidth * (0.32 + Math.random() * 0.36),
        window.innerHeight * (0.25 + Math.random() * 0.35),
        true
      );
    }, 190);
    return;
  }

  // Micro-effet subtil pour les 3 autres thèmes lors des modifications majeures
  const palettes = {
    dark: { symbols: ['✦', '✧', '•'], glow: 'rgba(96, 165, 250, 0.75)', color: '#93C5FD' },
    lagoon: { symbols: ['🫧', '✦', '💧'], glow: 'rgba(14, 165, 233, 0.70)', color: '#38BDF8' },
    jungle: { symbols: ['🌿', '✦', '🍃'], glow: 'rgba(16, 185, 129, 0.70)', color: '#34D399' },
    girly: { symbols: ['🌸', '✨', '💖'], glow: 'rgba(236, 72, 153, 0.65)', color: '#F472B6' }
  };
  const cfg = palettes[theme] || palettes.dark;
  const container = document.createElement('div');
  container.className = 'fg-firework-container';
  document.body.appendChild(container);

  const cx = typeof originX === 'number' && originX > 0 ? originX : window.innerWidth * 0.5;
  const cy = typeof originY === 'number' && originY > 0 ? originY : window.innerHeight * 0.35;
  const count = 8;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
    const dist = 42 + Math.random() * 52;
    const spark = document.createElement('span');
    spark.className = 'pf-subtle-spark';
    spark.textContent = cfg.symbols[i % cfg.symbols.length];
    spark.style.color = cfg.color;
    spark.style.left = `${cx}px`;
    spark.style.top = `${cy}px`;
    spark.style.setProperty('--dx', `${(Math.cos(angle) * dist).toFixed(0)}px`);
    spark.style.setProperty('--dy', `${(Math.sin(angle) * dist - 14).toFixed(0)}px`);
    spark.style.setProperty('--sz', `${13 + (i % 3) * 2}px`);
    spark.style.setProperty('--dur', `${650 + Math.floor(Math.random() * 200)}ms`);
    spark.style.setProperty('--glow', cfg.glow);
    container.appendChild(spark);
  }
  setTimeout(() => container.remove(), 950);
}

function updateThemeDropdownChecks(validTheme) {
  document.querySelectorAll('.theme-option-btn').forEach(btn => {
    const isSel = btn.dataset.themeOption === validTheme;
    const chk = btn.querySelector('.theme-check-icon');
    if (chk) chk.classList.toggle('hidden', !isSel);
    btn.classList.toggle('bg-blue-50/70', isSel);
    btn.classList.toggle('dark:bg-slate-800', isSel);
  });
}

function toggleThemeDropdown(e) {
  if (e) e.stopPropagation();
  const menu = document.getElementById('theme-dropdown-menu');
  const btn = document.getElementById('btn-theme-toggle');
  if (!menu) return;
  const willOpen = menu.classList.contains('hidden');
  menu.classList.toggle('hidden', !willOpen);
  if (btn) btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  lucide.createIcons();
}

function closeThemeDropdown() {
  const menu = document.getElementById('theme-dropdown-menu');
  const btn = document.getElementById('btn-theme-toggle');
  if (menu) menu.classList.add('hidden');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function selectThemeFromMenu(theme) {
  closeThemeDropdown();
  applyTheme(theme);
  if (state && state.meta && (theme === 'junior_boy' || theme === 'junior_girl')) {
    state.meta.minimalTheme = theme;
    saveState();
  }
  playFX('tab');
  renderCurrentView();
  if (typeof window.pfIsJuniorConsultActive === 'function' && window.pfIsJuniorConsultActive() && typeof window.pfRenderJuniorConsultView === 'function') {
    window.pfRenderJuniorConsultView();
  }
  if (theme === 'fairground') {
    triggerThemeEffect('major', window.innerWidth * 0.78, 70);
  }
  const labels = {
    dark: 'Thème Obscur activé',
    lagoon: 'Thème Lagoon & Océan activé 🌊',
    jungle: 'Thème Jungle activé 🌿',
    fairground: 'Thème Fête Foraine activé 🎡🎆',
    girly: 'Thème Girly rosé activé 🌸✨',
    junior_boy: 'Thème Junior Bleu activé 🎮',
    junior_girl: 'Thème Junior Rose activé 🧸'
  };
  showToast(labels[theme] || 'Thème activé', 'info');
}

function applyTheme(theme) {
  const validTheme = THEME_ORDER.includes(theme) ? theme : 'dark';
  const htmlEl = document.documentElement;
  const iconEl = document.getElementById('theme-icon');
  const labelEl = document.getElementById('theme-label');

  htmlEl.classList.remove('dark', 'lagoon', 'jungle', 'fairground', 'girly', 'junior_boy', 'junior_girl');

  if (validTheme === 'dark') {
    htmlEl.classList.add('dark');
    if (iconEl) iconEl.setAttribute('data-lucide', 'sun');
    if (labelEl) labelEl.textContent = 'Obscur';
  } else if (validTheme === 'lagoon') {
    htmlEl.classList.add('lagoon');
    if (iconEl) iconEl.setAttribute('data-lucide', 'waves');
    if (labelEl) labelEl.textContent = 'Lagoon';
  } else if (validTheme === 'jungle') {
    htmlEl.classList.add('jungle');
    if (iconEl) iconEl.setAttribute('data-lucide', 'trees');
    if (labelEl) labelEl.textContent = 'Jungle';
  } else if (validTheme === 'fairground') {
    htmlEl.classList.add('fairground');
    if (iconEl) iconEl.setAttribute('data-lucide', 'sparkles');
    if (labelEl) labelEl.textContent = 'Fête Foraine';
  } else if (validTheme === 'girly') {
    htmlEl.classList.add('girly');
    if (iconEl) iconEl.setAttribute('data-lucide', 'flower-2');
    if (labelEl) labelEl.textContent = 'Girly';
  } else if (validTheme === 'junior_boy') {
    htmlEl.classList.add('junior_boy');
    if (iconEl) iconEl.setAttribute('data-lucide', 'gamepad-2');
    if (labelEl) labelEl.textContent = 'Junior Bleu';
  } else if (validTheme === 'junior_girl') {
    htmlEl.classList.add('junior_girl');
    if (iconEl) iconEl.setAttribute('data-lucide', 'sparkles');
    if (labelEl) labelEl.textContent = 'Junior Rose';
  }
  updateThemeDropdownChecks(validTheme);
  if (state && state.meta) {
    state.meta.theme = validTheme;
    saveState();
  }
  if (typeof syncMinimalDrawerUI === 'function') syncMinimalDrawerUI();
  if (typeof window.syncQuartierTheme === 'function') {
    window.syncQuartierTheme(validTheme);
  }
  if (typeof currentView !== 'undefined' && currentView === 'analyses' && typeof window.renderAnalysesLudic3D === 'function') {
    window.renderAnalysesLudic3D();
  }
  lucide.createIcons();
}

function toggleTheme() {
  toggleThemeDropdown();
}

/**
 * Active ou désactive le mode Confidentialité (floute tous les montants en €).
 */
function applyPrivacyMode(enabled) {
  const htmlEl = document.documentElement;
  const iconEl = document.getElementById('privacy-icon');
  const labelEl = document.getElementById('privacy-label');
  if (enabled) {
    htmlEl.classList.add('privacy-mode');
    if (iconEl) iconEl.setAttribute('data-lucide', 'eye-off');
    if (labelEl) labelEl.textContent = 'Afficher';
  } else {
    htmlEl.classList.remove('privacy-mode');
    if (iconEl) iconEl.setAttribute('data-lucide', 'eye');
    if (labelEl) labelEl.textContent = 'Masquer';
  }
  state.meta.privacyMode = Boolean(enabled);
  saveState();
  if (typeof syncMinimalTopBar === 'function') syncMinimalTopBar();
  lucide.createIcons();
}

function togglePrivacyMode() {
  applyPrivacyMode(!state.meta.privacyMode);
  if (typeof window.pfTriggerVaultScan === 'function') window.pfTriggerVaultScan(Boolean(state.meta.privacyMode));
  renderCurrentView();
  showToast(state.meta.privacyMode ? 'Mode confidentialité activé' : 'Montants visibles', 'info');
}

// ============================================================================
// 2b. MICRO-INTERACTIONS SONORES (Web Audio API 100 % autonome & douce)
// ============================================================================

function getAudioContext() {
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) audioCtx = new AudioCtx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(ctx, freq, startOffset, duration, type = 'sine', volume = 0.06, endFreq = null) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/**
 * Joue un effet sonore doux et subtil selon l'action :
 * 'tab' | 'revenu' | 'depense' | 'epargne' | 'success'
 */
function playFX(kind) {
  if (!state || !state.meta || state.meta.soundEnabled === false) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (kind === 'tab') {
      // Petit woosh/pop aérien très doux
      playTone(ctx, 320, 0, 0.09, 'sine', 0.035, 520);
    } else if (kind === 'revenu') {
      // Carillon ascendant cristallin (+€)
      playTone(ctx, 523.25, 0.00, 0.16, 'sine', 0.065);      // Do5
      playTone(ctx, 659.25, 0.07, 0.18, 'sine', 0.065);      // Mi5
      playTone(ctx, 783.99, 0.14, 0.28, 'triangle', 0.07);   // Sol5
    } else if (kind === 'depense') {
      // Tap mat et discret (-€)
      playTone(ctx, 260, 0, 0.11, 'triangle', 0.055, 165);
    } else if (kind === 'epargne') {
      // Double "pling" rond et valorisant (Épargne sécurisée)
      playTone(ctx, 587.33, 0.00, 0.18, 'sine', 0.065);      // Ré5
      playTone(ctx, 880.00, 0.09, 0.34, 'sine', 0.075);      // La5
    } else if (kind === 'success') {
      playTone(ctx, 440, 0.00, 0.12, 'sine', 0.045);
      playTone(ctx, 659.25, 0.07, 0.20, 'sine', 0.05);
    }
  } catch (e) {}
}

function applySoundMode(enabled) {
  const iconEl = document.getElementById('sound-icon');
  if (iconEl) {
    iconEl.setAttribute('data-lucide', enabled ? 'volume-2' : 'volume-x');
    iconEl.className = enabled ? 'w-4 h-4 text-blue-500' : 'w-4 h-4 text-slate-400';
  }
  state.meta.soundEnabled = Boolean(enabled);
  saveState();
  lucide.createIcons();
}

function toggleSoundMode() {
  const next = !state.meta.soundEnabled;
  applySoundMode(next);
  if (next) playFX('success');
  showToast(next ? 'Effets sonores activés' : 'Effets sonores coupés', 'info');
}



function getUiMode() {
  if (document.documentElement.classList.contains('minimal-mode')) return 'minimal';
  if (document.documentElement.classList.contains('simplified-mode')) return 'simplified';
  return 'expert';
}

function isMinimalMode() {
  return document.documentElement.classList.contains('minimal-mode');
}

function isSimplifiedMode() {
  return document.documentElement.classList.contains('simplified-mode') || document.documentElement.classList.contains('minimal-mode');
}

function resolveUiModeInput(modeOrBool) {
  if (modeOrBool === 'minimal' || modeOrBool === 'simplified' || modeOrBool === 'expert') {
    return modeOrBool;
  }
  return modeOrBool ? 'simplified' : 'expert';
}

function resolveProfileUiMode(meta) {
  if (meta && ['minimal', 'simplified', 'expert'].includes(meta.uiMode)) {
    return meta.uiMode;
  }
  if (meta && meta.isJunior) return 'minimal';
  return (meta && meta.simplifiedMode === false) ? 'expert' : 'simplified';
}

function applyComplexityMode(modeOrBool) {
  const mode = resolveUiModeInput(modeOrBool);
  const isMin = mode === 'minimal';
  const isSim = mode === 'simplified';

  document.documentElement.classList.toggle('minimal-mode', isMin);
  document.documentElement.classList.toggle('simplified-mode', isSim);
  if (document.body) {
    document.body.classList.toggle('minimal-mode', isMin);
    document.body.classList.toggle('simplified-mode', isSim);
  }

  const btnEl = document.getElementById('btn-complexity-toggle');
  const iconEl = document.getElementById('complexity-icon');
  const labelEl = document.getElementById('complexity-label');
  if (iconEl) iconEl.setAttribute('data-lucide', isMin ? 'smartphone' : (isSim ? 'feather' : 'sliders'));
  if (labelEl) labelEl.textContent = isMin ? 'Consultation' : (isSim ? 'Gestion' : 'Expertise');
  if (btnEl) {
    btnEl.className = isMin
      ? 'relative z-10 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-500/30 hover:opacity-95 transition cursor-pointer'
      : (isSim
        ? 'relative z-10 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30 hover:opacity-95 transition cursor-pointer'
        : 'relative z-10 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white border border-indigo-500 hover:opacity-95 shadow-xs transition cursor-pointer');
  }

  if (state && state.meta && !isDemoTourActive) {
    state.meta.uiMode = mode;
    state.meta.simplifiedMode = (mode !== 'expert');
    saveState();
  }

  if (isMin) {
    if (typeof getMinimalEffectiveTheme === 'function' && typeof applyMinimalVisualTheme === 'function') {
      applyMinimalVisualTheme(getMinimalEffectiveTheme());
    }
  } else if (state && state.meta) {
    applyTheme(state.meta.theme || 'dark');
  }
  if (typeof window.pfSyncJuniorMode === 'function') {
    window.pfSyncJuniorMode();
  }

  const forbiddenViews = isMin
    ? ['immobilier', 'analyses', 'simulateurs', 'quartier']
    : (isSim ? ['immobilier'] : []);
  if (forbiddenViews.includes(currentView)) {
    if (currentView === 'quartier' && typeof window.pauseQuartier3D === 'function') {
      window.pauseQuartier3D();
      document.documentElement.classList.remove('q-walk-active');
    }
    currentView = 'dashboard';
    document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
    const dashEl = document.getElementById('view-dashboard');
    if (dashEl) dashEl.classList.remove('hidden');
    document.querySelectorAll('.nav-item, .mobile-nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === 'dashboard');
    });
    const pt = document.getElementById('page-title');
    const ps = document.getElementById('page-subtitle');
    if (pt) pt.textContent = VIEW_META.dashboard.title;
    if (ps) ps.textContent = VIEW_META.dashboard.subtitle;
  }

  if (typeof syncMinimalTopBar === 'function') syncMinimalTopBar();
  if (typeof syncMinimalDrawerUI === 'function') syncMinimalDrawerUI();
  if (typeof updateComplexityDropdownChecks === 'function') updateComplexityDropdownChecks();
  lucide.createIcons();
}

function setUiMode(mode, withFeedback = true) {
  const valid = resolveUiModeInput(mode);
  applyComplexityMode(valid);
  if (withFeedback) playFX('tab');
  renderCurrentView();
  if (withFeedback) {
    const msgs = {
      minimal: 'Mode Consultation activé (Lecture rapide)',
      simplified: 'Mode Gestion activé (Mobile complet)',
      expert: 'Mode Expertise activé (Tous les outils)'
    };
    showToast(msgs[valid] || 'Mode activé', 'info');
  }
}

function toggleComplexityMode() {
  if (typeof toggleComplexityDropdown === 'function') {
    toggleComplexityDropdown();
    return;
  }
  const order = ['minimal', 'simplified', 'expert'];
  const cur = getUiMode();
  const next = order[(order.indexOf(cur) + 1) % order.length];
  setUiMode(next, true);
}

// ============================================================================
// 3. FORMATAGE & CALCULS FINANCIERS
// ============================================================================

function formatEuro(val) {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number(val) || 0);
}

function formatEuroRound(val) {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0
  }).format(Number(val) || 0);
}

function formatPct(val) {
  const num = Number(val) || 0;
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(2).replace('.', ',')} %`;
}

function formatQty(val) {
  const num = Number(val) || 0;
  if (num === 0) return '—';
  return num.toLocaleString('fr-FR', { maximumFractionDigits: 6 });
}

function formatMonthLabel(monthStr) {
  if (!monthStr) return '';
  const [y, m] = monthStr.split('-');
  const date = new Date(Number(y), Number(m) - 1, 1);
  const label = date.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}


// ============================================================================
// HELPERS v10.4.0 : ASSURANCE-VIE (FONDS EUROS/UC) & JALONS FISCAUX (AV/PEA/PEL)
// ============================================================================

function isAssuranceViePocheKey(key) {
  if (!key) return false;
  if (key === 'assurance_vie') return true;
  const p = (typeof state !== 'undefined' && state && state.patrimoine) ? state.patrimoine[key] : null;
  return /assurance[\s_-]*vie/i.test(String(key)) || /assurance[\s_-]*vie/i.test(String((p && p.nom) || ''));
}

function isPelAccountName(nom) {
  return /\bpel\b|plan\s+d['’]?[eé]pargne\s+logement/i.test(String(nom || ''));
}

function getOpeningAgeMonthsYM(ymStr) {
  if (!ymStr || !/^\d{4}-\d{2}/.test(String(ymStr))) return -1;
  const [y, m] = String(ymStr).slice(0, 7).split('-').map(Number);
  if (!y || !m) return -1;
  const now = new Date();
  return (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
}

function formatMonthsDurationFr(months) {
  const mTotal = Math.max(0, Math.round(months));
  const yrs = Math.floor(mTotal / 12);
  const rem = mTotal % 12;
  if (yrs > 0 && rem > 0) return `${yrs} an${yrs > 1 ? 's' : ''} ${rem} mois`;
  if (yrs > 0) return `${yrs} an${yrs > 1 ? 's' : ''}`;
  return `${rem} mois`;
}

function getFiscalOpeningInfo(ymStr, kind) {
  const ageM = getOpeningAgeMonthsYM(ymStr);
  if (ageM < 0) return null;
  const [y, m] = String(ymStr).slice(0, 7).split('-');
  const openLbl = `${m}/${y}`;

  if (kind === 'pea') {
    if (ageM >= 60) {
      return {
        mature: true,
        badge: `✅ PEA mature (> 5 ans · ouvert ${openLbl})`,
        detail: `Ouvert en ${openLbl} (${formatMonthsDurationFr(ageM)}) — Cap fiscal des 5 ans atteint (exonération IR) !`,
        cls: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
      };
    }
    const rem = 60 - ageM;
    return {
      mature: false,
      badge: `⏳ PEA 5 ans dans ${formatMonthsDurationFr(rem)}`,
      detail: `Ouvert en ${openLbl} · Exonération IR des 5 ans dans ${formatMonthsDurationFr(rem)}.`,
      cls: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
    };
  }

  if (kind === 'av') {
    if (ageM >= 96) {
      return {
        mature: true,
        badge: `✅ AV mature (> 8 ans · ${openLbl})`,
        detail: `Ouvert en ${openLbl} (${formatMonthsDurationFr(ageM)}) — Abattement fiscal des 8 ans acquis (4 600 € / 9 200 €) !`,
        cls: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
      };
    }
    const rem = 96 - ageM;
    return {
      mature: false,
      badge: `⏳ AV 8 ans dans ${formatMonthsDurationFr(rem)}`,
      detail: `Ouvert en ${openLbl} · Maturité fiscale des 8 ans dans ${formatMonthsDurationFr(rem)}.`,
      cls: 'bg-pink-50 dark:bg-pink-500/15 text-pink-700 dark:text-pink-300'
    };
  }

  if (kind === 'pel') {
    if (ageM >= 180) {
      return {
        mature: true,
        badge: `⚠️ PEL > 15 ans (${openLbl})`,
        detail: `Ouvert en ${openLbl} (${formatMonthsDurationFr(ageM)}) — Seuil des 15 ans atteint (clôture auto pour les PEL ouverts depuis mars 2011).`,
        cls: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
      };
    }
    if (ageM >= 120) {
      const rem15 = 180 - ageM;
      return {
        mature: true,
        badge: `🔒 PEL > 10 ans (clôture 15 ans dans ${formatMonthsDurationFr(rem15)})`,
        detail: `Ouvert en ${openLbl} · Versements clos (> 10 ans), intérêts en cours · Cap 15 ans dans ${formatMonthsDurationFr(rem15)}.`,
        cls: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
      };
    }
    if (ageM >= 48) {
      const rem10 = 120 - ageM;
      return {
        mature: true,
        badge: `✅ PEL > 4 ans (fin versements dans ${formatMonthsDurationFr(rem10)})`,
        detail: `Ouvert en ${openLbl} · Seuil minimal des 4 ans franchi · Fin des versements (10 ans) dans ${formatMonthsDurationFr(rem10)}.`,
        cls: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
      };
    }
    const rem4 = 48 - ageM;
    return {
      mature: false,
      badge: `⏳ PEL 4 ans dans ${formatMonthsDurationFr(rem4)}`,
      detail: `Ouvert en ${openLbl} · Seuil minimal des 4 ans dans ${formatMonthsDurationFr(rem4)} (puis 10 ans / 15 ans).`,
      cls: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300'
    };
  }

  return {
    mature: false,
    badge: `📅 Ouvert ${openLbl} (${formatMonthsDurationFr(ageM)})`,
    detail: `Ouvert en ${openLbl} (ancienneté : ${formatMonthsDurationFr(ageM)}).`,
    cls: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
  };
}

function populatePastYearSelect(selectId, selectedYear = '') {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const curY = new Date().getFullYear();
  let opts = '<option value="">— Année —</option>';
  for (let y = curY; y >= curY - 35; y--) {
    opts += `<option value="${y}"${String(selectedYear) === String(y) ? ' selected' : ''}>${y}</option>`;
  }
  sel.innerHTML = opts;
}

function getSelectedYMFromPair(monthId, yearId) {
  const m = document.getElementById(monthId)?.value || '';
  const y = document.getElementById(yearId)?.value || '';
  if (!m || !y) return '';
  return `${y}-${m}`;
}

function setPairFromYM(monthId, yearId, ymStr) {
  const mEl = document.getElementById(monthId);
  const yEl = document.getElementById(yearId);
  if (!mEl || !yEl) return;
  if (ymStr && /^\d{4}-\d{2}/.test(String(ymStr))) {
    const [y, m] = String(ymStr).slice(0, 7).split('-');
    populatePastYearSelect(yearId, y);
    mEl.value = m;
    yEl.value = y;
  } else {
    populatePastYearSelect(yearId, '');
    mEl.value = '';
    yEl.value = '';
  }
}

function updatePocheOpenPreview() {
  const ym = getSelectedYMFromPair('poche-open-month', 'poche-open-year');
  const clearBtn = document.getElementById('btn-poche-open-clear');
  const prevEl = document.getElementById('poche-open-preview');
  const editKey = document.getElementById('poche-edit-key')?.value || '';
  const nom = (document.getElementById('poche-nom')?.value || '').trim();
  const kind = (editKey === 'pea' || /^pea\b/i.test(nom)) ? 'pea' : (isAssuranceViePocheKey(editKey) || /assurance[\s_-]*vie/i.test(nom) ? 'av' : 'generic');
  if (clearBtn) clearBtn.classList.toggle('hidden', !ym);
  if (!prevEl) return;
  if (!ym) {
    prevEl.textContent = kind === 'pea'
      ? 'Renseignez la date d’ouverture de votre PEA pour suivre automatiquement le cap fiscal des 5 ans.'
      : 'Optionnel — utile pour suivre l’ancienneté fiscale (ex. 5 ans pour le PEA).';
    return;
  }
  const info = getFiscalOpeningInfo(ym, kind);
  prevEl.textContent = info ? info.detail : '';
}

function clearPocheOpenDate() {
  setPairFromYM('poche-open-month', 'poche-open-year', '');
  updatePocheOpenPreview();
}

function updateAssetOpenPreview() {
  const ym = getSelectedYMFromPair('asset-open-month', 'asset-open-year');
  const clearBtn = document.getElementById('btn-asset-open-clear');
  const prevEl = document.getElementById('asset-open-preview');
  const key = document.getElementById('asset-poche')?.value || '';
  const nom = document.getElementById('asset-nom')?.value || '';
  const kind = isAssuranceViePocheKey(key) ? 'av' : ((key === 'livrets' && isPelAccountName(nom)) ? 'pel' : 'generic');
  if (clearBtn) clearBtn.classList.toggle('hidden', !ym);
  if (!prevEl) return;
  if (!ym) {
    if (kind === 'av') prevEl.textContent = 'Date d’ouverture du contrat (cap fiscal des 8 ans & badge Maturité AV).';
    else if (kind === 'pel') prevEl.textContent = 'Date d’ouverture du PEL (suivi automatique des caps 4 ans, 10 ans et 15 ans).';
    else prevEl.textContent = 'Date d’ouverture optionnelle pour suivre l’ancienneté de ce compte.';
    return;
  }
  const info = getFiscalOpeningInfo(ym, kind);
  prevEl.textContent = info ? info.detail : '';
}

function clearAssetOpenDate() {
  setPairFromYM('asset-open-month', 'asset-open-year', '');
  updateAssetOpenPreview();
}

function setAssetSupportType(mode) {
  const val = mode === 'uc' ? 'uc' : 'fonds_euros';
  const hidden = document.getElementById('asset-support-type');
  if (hidden) hidden.value = val;
  const btnFe = document.getElementById('btn-asset-av-fe');
  const btnUc = document.getElementById('btn-asset-av-uc');
  const hint = document.getElementById('asset-av-support-hint');
  if (btnFe) btnFe.classList.toggle('active', val === 'fonds_euros');
  if (btnUc) btnUc.classList.toggle('active', val === 'uc');
  if (hint) {
    hint.textContent = val === 'fonds_euros'
      ? 'Fonds Euros : capital garanti, taux annuel estimé, classé côté Sécurité dans la Balance 3D.'
      : 'Unités de Compte (ETF, fonds, SCPI…) : suivi quantité / PRU / cours, classé côté Dynamique dans la Balance 3D.';
  }
  updateAssetModalContext();
}

function getPatrimoineStats(options = {}) {
  const includeChecking = options.includeChecking !== false;
  let totalActuel = 0;
  let totalInvesti = 0;
  let investedOnlyActuel = 0;
  let investedOnlyInvesti = 0;
  let liquiditesActuel = 0;
  let globalExpectedAnnualGain = 0;
  let investedExpectedAnnualGain = 0;
  let precautionExpectedAnnualGain = 0;
  const poches = {};

  for (const key of getOrderedPocheKeys(state.patrimoine)) {
    const poche = state.patrimoine[key];
    if (!poche) continue;
    if (!includeChecking && key === 'compte_courant') continue;
    const isInv = poche.isInvestment !== undefined ? Boolean(poche.isInvestment) : (key !== 'livrets' && key !== 'compte_courant');
    const pocheDefaultRate = (typeof poche.tauxAttendu === 'number' && !isNaN(poche.tauxAttendu))
      ? poche.tauxAttendu
      : getDefaultExpectedRate(key, poche.categorieRisque, isInv);

    let actuel = 0;
    let investi = 0;
    let pocheExpectedGain = 0;
    let allIncludedHaveRate = true;
    const includedActifs = [];
    (poche.actifs || []).forEach(a => {
      const factor = getAssetPatrimoineFactor(key, a, poche);
      if (factor <= 0) return;
      includedActifs.push(a);
      const aAct = Number(a.actuel || 0) * factor;
      const aInv = Number(a.investi || 0) * factor;
      actuel += aAct;
      investi += aInv;
      const hasCustomRate = a.tauxAttendu !== null && a.tauxAttendu !== undefined && a.tauxAttendu !== '' && !isNaN(Number(a.tauxAttendu));
      if (!hasCustomRate) allIncludedHaveRate = false;
      const isAvFondsEuros = isAssuranceViePocheKey(key) && a.supportType === 'fonds_euros';
      const fallbackRate = isAvFondsEuros ? 2.8 : pocheDefaultRate;
      const effRate = hasCustomRate ? Number(a.tauxAttendu) : fallbackRate;
      const gain = aAct * (effRate / 100);
      pocheExpectedGain += gain;
      globalExpectedAnnualGain += gain;

      const assetIsInv = a.nature === 'investment'
        ? true
        : (a.nature === 'precaution' ? false : (isAvFondsEuros ? false : isInv));
      if (assetIsInv) {
        investedOnlyActuel += aAct;
        investedOnlyInvesti += aInv;
        investedExpectedAnnualGain += gain;
      } else {
        liquiditesActuel += aAct;
        precautionExpectedAnnualGain += gain;
      }
    });
    const plusValue = actuel - investi;
    const perfPct = investi > 0 ? (plusValue / investi) * 100 : 0;
    const isWeightedAvgRate = includedActifs.length > 0 && allIncludedHaveRate && actuel > 0;
    const effectiveExpectedRate = isWeightedAvgRate
      ? (pocheExpectedGain / actuel) * 100
      : (actuel > 0 ? (pocheExpectedGain / actuel) * 100 : pocheDefaultRate);
    poches[key] = {
      ...poche,
      key,
      isInvestment: isInv,
      tauxAttendu: pocheDefaultRate,
      isWeightedAvgRate,
      effectiveExpectedRate,
      expectedAnnualGain: pocheExpectedGain,
      includedActifs,
      includedCount: includedActifs.length,
      actuel,
      investi,
      plusValue,
      perfPct
    };
    totalActuel += actuel;
    totalInvesti += investi;
  }

  const totalPlusValue = totalActuel - totalInvesti;
  const totalPerfPct = totalInvesti > 0 ? (totalPlusValue / totalInvesti) * 100 : 0;
  const investedOnlyPlusValue = investedOnlyActuel - investedOnlyInvesti;
  const investedOnlyPerfPct = investedOnlyInvesti > 0 ? (investedOnlyPlusValue / investedOnlyInvesti) * 100 : 0;
  const globalExpectedRate = totalActuel > 0 ? (globalExpectedAnnualGain / totalActuel) * 100 : 0;
  const investedExpectedRate = investedOnlyActuel > 0 ? (investedExpectedAnnualGain / investedOnlyActuel) * 100 : 0;
  const precautionExpectedRate = liquiditesActuel > 0 ? (precautionExpectedAnnualGain / liquiditesActuel) * 100 : 0;

  const rateBreakdown = Object.values(poches)
    .filter(p => p.actuel > 0 && p.expectedAnnualGain > 0)
    .map(p => ({
      key: p.key,
      nom: p.nom,
      couleur: p.couleur,
      rate: p.effectiveExpectedRate,
      expectedGain: p.expectedAnnualGain,
      contributionPct: totalActuel > 0 ? (p.expectedAnnualGain / totalActuel) * 100 : 0
    }))
    .sort((a, b) => b.contributionPct - a.contributionPct);

  return {
    totalActuel,
    totalInvesti,
    totalPlusValue,
    totalPerfPct,
    investedOnlyActuel,
    investedOnlyInvesti,
    investedOnlyPlusValue,
    investedOnlyPerfPct,
    liquiditesActuel,
    globalExpectedRate,
    globalExpectedAnnualGain,
    investedExpectedRate,
    investedExpectedAnnualGain,
    precautionExpectedRate,
    precautionExpectedAnnualGain,
    rateBreakdown,
    poches
  };
}

function isSavingsTx(t) {
  return t.type === 'epargne' || (t.type === 'depense' && t.categorie === 'Épargne');
}

function isTxPassive(t) {
  if (!t || t.type !== 'revenu' || t.isNeutral || t.isHidden) return false;
  if (typeof t.isPassive === 'boolean') return t.isPassive;
  const passiveCats = Array.isArray(state.budget.passiveCategories) ? state.budget.passiveCategories : ['Cash-flow immo', 'Crowdlending'];
  return passiveCats.includes(t.categorie);
}

function getAverageMonthlyRegularExpenses() {
  const byMonth = {};
  (state.budget.transactions || []).forEach(t => {
    if (t.isNeutral || t.isHidden || t.type !== 'depense' || isSavingsTx(t)) return;
    if (t.depenseTag === 'exceptionnelle') return;
    const m = String(t.date || '').slice(0, 7);
    if (!m) return;
    byMonth[m] = (byMonth[m] || 0) + Number(t.montant || 0);
  });
  const vals = Object.values(byMonth).filter(v => v > 0);
  if (vals.length === 0) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function getMonthExpected(monthStr) {
  if (!state.budget.attendusMensuels) state.budget.attendusMensuels = {};
  const existing = state.budget.attendusMensuels[monthStr];
  if (existing) {
    if (!existing.revenus) existing.revenus = {};
    if (!existing.depenses) existing.depenses = {};
    if (typeof existing.epargne !== 'number') existing.epargne = Number(existing.epargne) || 0;
    return existing;
  }
  return { revenus: {}, depenses: {}, epargne: 0 };
}

function ensureMonthExpected(monthStr) {
  if (!state.budget.attendusMensuels) state.budget.attendusMensuels = {};
  if (!state.budget.attendusMensuels[monthStr]) {
    state.budget.attendusMensuels[monthStr] = { revenus: {}, depenses: {}, epargne: 0 };
  }
  const entry = state.budget.attendusMensuels[monthStr];
  if (!entry.revenus) entry.revenus = {};
  if (!entry.depenses) entry.depenses = {};
  if (typeof entry.epargne !== 'number') entry.epargne = Number(entry.epargne) || 0;
  return entry;
}

function setMonthExpected(monthStr, type, cat, value, skipRender = false) {
  const entry = ensureMonthExpected(monthStr);
  const num = parseFloat(value);
  const clean = (!isNaN(num) && num > 0) ? Number(num.toFixed(2)) : 0;
  if (type === 'epargne' || cat === 'Épargne') {
    entry.epargne = clean;
    if (!state.budget.plafondsDepenses) state.budget.plafondsDepenses = {};
    state.budget.plafondsDepenses['Épargne'] = clean;
  } else if (type === 'revenu') {
    entry.revenus[cat] = clean;
  } else {
    entry.depenses[cat] = clean;
    if (!state.budget.plafondsDepenses) state.budget.plafondsDepenses = {};
    state.budget.plafondsDepenses[cat] = clean;
  }
  saveState();
  if (!skipRender) {
    renderCurrentView();
  }
}

function syncLinkedCheckingAccount() {
  if (!state || !state.patrimoine || !state.patrimoine.compte_courant) return;
  const actifs = state.patrimoine.compte_courant.actifs || [];
  const linked = (typeof window.pfMultiBudgetGetActiveAccount === 'function' && state.activeBudgetAccountId)
    ? window.pfMultiBudgetGetActiveAccount()
    : actifs.find(a => a && a.syncWithBudget === true);
  if (!linked) return;
  const curMonth = getCurrentMonthStr();
  const bCur = getBudgetStats(curMonth);
  const newSolde = Number((bCur.soldeActuel || 0).toFixed(2));
  linked.actuel = newSolde;
  linked.prixActuel = newSolde;
  if (!linked.positions || Number(linked.positions) <= 0) linked.positions = 1;
  if (linked.investi === undefined || linked.investi === null || linked.investi === '') {
    linked.investi = newSolde;
  }
}

function getTxBudgetMonth(t) {
  if (t && typeof t.budgetMonth === 'string' && /^\d{4}-\d{2}$/.test(t.budgetMonth)) {
    return t.budgetMonth;
  }
  return (t && typeof t.date === 'string') ? t.date.slice(0, 7) : '';
}

function getBudgetStats(monthStr) {
  const txs = state.budget.transactions.filter(t => getTxBudgetMonth(t) === monthStr);
  const activeTxs = txs.filter(t => !t.isNeutral && !t.isHidden);
  // v16.3.0 : Les opérations masquées restent exclues du budget & des enveloppes,
  // mais leur impact réel sur le compte courant est conservé (masquer/démasquer = 0 € d'écart de solde).
  const hiddenTxs = txs.filter(t => !t.isNeutral && t.isHidden);
  const soldeDebut = Number((state.budget.soldesDebutMois && state.budget.soldesDebutMois[monthStr]) || 0);

  const revenus = activeTxs.filter(t => t.type === 'revenu').reduce((s, t) => s + Number(t.montant), 0);
  const revenusPassifs = activeTxs.filter(t => isTxPassive(t)).reduce((s, t) => s + Number(t.montant), 0);
  const epargne = activeTxs.filter(t => isSavingsTx(t)).reduce((s, t) => s + Number(t.montant), 0);
  const depenses = activeTxs.filter(t => t.type === 'depense' && !isSavingsTx(t)).reduce((s, t) => s + Number(t.montant), 0);
  const depensesCourantes = activeTxs.filter(t => t.type === 'depense' && !isSavingsTx(t) && t.depenseTag !== 'exceptionnelle').reduce((s, t) => s + Number(t.montant), 0);

  const hiddenRevenus = hiddenTxs.filter(t => t.type === 'revenu').reduce((s, t) => s + Number(t.montant), 0);
  const hiddenOutflows = hiddenTxs.filter(t => t.type !== 'revenu').reduce((s, t) => s + Number(t.montant), 0);
  const fluxNetHidden = hiddenRevenus - hiddenOutflows;

  const expected = getMonthExpected(monthStr);
  const totalRevenusAttendus = (state.budget.categoriesRevenus || []).reduce((s, c) => s + (Number(expected.revenus[c]) || 0), 0);
  const totalDepensesAttendues = (state.budget.categoriesDepenses || []).filter(c => c !== 'Épargne').reduce((s, c) => s + (Number(expected.depenses[c]) || 0), 0);
  const epargneAttendue = Number(expected.epargne) || 0;

  // v16.3.0 : Repli automatique sur les revenus réellement reçus si aucun revenu attendu n'est saisi
  const revenusBaseCalcul = totalRevenusAttendus > 0 ? totalRevenusAttendus : revenus;

  const parSourceRevenu = {};
  (state.budget.categoriesRevenus || []).forEach(c => parSourceRevenu[c] = 0);
  activeTxs.filter(t => t.type === 'revenu').forEach(t => {
    parSourceRevenu[t.categorie] = (parSourceRevenu[t.categorie] || 0) + Number(t.montant);
  });

  const passiveSources = Array.from(new Set(activeTxs.filter(t => isTxPassive(t)).map(t => t.categorie)));

  const parCatDepense = {};
  (state.budget.categoriesDepenses || []).filter(c => c !== 'Épargne').forEach(c => parCatDepense[c] = 0);
  activeTxs.filter(t => t.type === 'depense' && !isSavingsTx(t)).forEach(t => {
    parCatDepense[t.categorie] = (parCatDepense[t.categorie] || 0) + Number(t.montant);
  });

  const fluxNetBudget = revenus - depenses - epargne;
  const fluxNetActuel = fluxNetBudget + fluxNetHidden;
  const soldeActuel = soldeDebut + fluxNetActuel;

  // v16.3.0 : Projection glissante poste par poste (et source par source)
  // Tout dépassement sur une enveloppe (ex. +40 € en Loisirs) réduit immédiatement le solde fin de mois de 40 €,
  // et tout surplus sur une source de revenu l'augmente immédiatement sans rogner les autres revenus attendus.
  const resteRevenusAttendus = (state.budget.categoriesRevenus || []).reduce((sum, c) => {
    const att = Number(expected.revenus[c]) || 0;
    const real = Number(parSourceRevenu[c]) || 0;
    return sum + Math.max(0, att - real);
  }, 0);
  const resteDepensesAttendues = (state.budget.categoriesDepenses || [])
    .filter(c => c !== 'Épargne')
    .reduce((sum, c) => {
      const att = Number(expected.depenses[c]) || 0;
      const real = Number(parCatDepense[c]) || 0;
      return sum + Math.max(0, att - real);
    }, 0);
  const resteEpargneAttendue = Math.max(0, epargneAttendue - epargne);
  const soldePrevisionnelFinMois = soldeActuel + resteRevenusAttendus - resteDepensesAttendues - resteEpargneAttendue;
  const fluxNetPrevisionnel = soldePrevisionnelFinMois - soldeDebut;

  const tauxEpargneAttendu = revenusBaseCalcul > 0 ? (epargneAttendue / revenusBaseCalcul) * 100 : 0;
  const tauxEpargneEnCours = revenusBaseCalcul > 0 ? (epargne / revenusBaseCalcul) * 100 : 0;
  const tauxEpargneReel = revenus > 0 ? (epargne / revenus) * 100 : 0;

  return {
    txs,
    soldeDebut,
    expected,
    revenus,
    totalRevenusAttendus,
    revenusBaseCalcul,
    revenusPassifs,
    passiveSources,
    depenses,
    depensesCourantes,
    totalDepensesAttendues,
    epargne,
    epargneAttendue,
    fluxNet: fluxNetActuel,
    fluxNetBudget,
    fluxNetHidden,
    fluxNetActuel,
    fluxNetPrevisionnel,
    resteRevenusAttendus,
    resteDepensesAttendues,
    resteEpargneAttendue,
    soldeActuel,
    soldePrevisionnelFinMois,
    soldeAttendu: soldePrevisionnelFinMois,
    reste: soldePrevisionnelFinMois,
    tauxEpargneAttendu,
    tauxEpargneEnCours,
    tauxEpargneReel,
    tauxEpargne: tauxEpargneAttendu,
    parSourceRevenu,
    parCatDepense
  };
}

/**
 * Helper robuste pour initialiser ou récupérer une instance ECharts
 * en s'assurant que le conteneur est visible et correctement dimensionné.
 */
function getOrInitEChart(key, elementId) {
  const el = document.getElementById(elementId);
  if (!el) return null;
  if (echartsInstances[key] && typeof echartsInstances[key].getDom === 'function' && echartsInstances[key].getDom() !== el) {
    try { echartsInstances[key].dispose(); } catch (e) {}
    delete echartsInstances[key];
  }
  if (!echartsInstances[key]) {
    echartsInstances[key] = echarts.init(el);
  }
  return echartsInstances[key];
}

function resizeAllCharts() {
  Object.values(echartsInstances).forEach(c => {
    try { if (c && c.resize) c.resize(); } catch (e) {}
  });
  Object.values(highchartsInstances).forEach(c => {
    try { if (c && c.reflow) c.reflow(); } catch (e) {}
  });
  if (typeof window.resizeQuartier3D === 'function') {
    try { window.resizeQuartier3D(); } catch (e) {}
  }
}

// ============================================================================
// 4. SYNCHRONISATION TEMPS RÉEL DES COURS (CoinGecko & Yahoo Finance)
// ============================================================================

const PATRIFLOW_QUOTES_WORKER_URL = 'https://patriflow-quotes.bastienlaurent10.workers.dev';

function convertMarketPriceToEur(price, currency, fxRates) {
  const raw = Number(price) || 0;
  if (raw <= 0) return 0;
  const cur = String(currency || 'EUR').trim();
  const fx = fxRates || { EUR: 1, USD: 1.08, GBP: 0.85, CHF: 0.94, CAD: 1.50 };
  if (cur === 'EUR') return raw;
  if (cur === 'GBp' || cur === 'GBX') return (raw / 100) / (fx.GBP || 0.85);
  if (cur === 'USc' || cur === 'USX') return (raw / 100) / (fx.USD || 1.08);
  const rate = fx[cur.toUpperCase()];
  return rate > 0 ? (raw / rate) : raw;
}

async function fetchBatchFromQuotesWorker(items) {
  if (!PATRIFLOW_QUOTES_WORKER_URL || !Array.isArray(items) || items.length === 0) return null;
  const allResults = {};
  let lastFx = null;
  const CHUNK = 50;

  for (let i = 0; i < items.length; i += CHUNK) {
    const slice = items.slice(i, i + CHUNK);
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 16000) : null;
    try {
      const resp = await fetch(PATRIFLOW_QUOTES_WORKER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: slice }),
        signal: controller ? controller.signal : undefined
      });
      if (timer) clearTimeout(timer);
      if (!resp.ok) return null;
      const data = await resp.json();
      if (!data || !data.ok || !data.results || typeof data.results !== 'object') return null;
      Object.assign(allResults, data.results);
      if (data.fx && typeof data.fx === 'object') lastFx = data.fx;
    } catch (e) {
      if (timer) clearTimeout(timer);
      return null;
    }
  }
  return { results: allResults, fx: lastFx };
}

async function fetchYahooPriceEur(ticker) {
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  for (const host of hosts) {
    const yahooUrl = `https://${host}/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=5d`;
    const proxies = [
      `https://api.allorigins.win/raw?url=${encodeURIComponent(yahooUrl)}`,
      `https://corsproxy.io/?${encodeURIComponent(yahooUrl)}`
    ];
    for (const proxyUrl of proxies) {
      try {
        const resp = await fetch(proxyUrl);
        if (!resp.ok) continue;
        const json = await resp.json();
        const result = json?.chart?.result?.[0];
        const meta = result?.meta;
        if (!meta) continue;
        const price = (typeof meta.regularMarketPrice === 'number' && meta.regularMarketPrice > 0)
          ? meta.regularMarketPrice
          : (typeof meta.chartPreviousClose === 'number' ? meta.chartPreviousClose : 0);
        if (price > 0) {
          return { price, currency: meta.currency || 'EUR', symbol: meta.symbol || ticker };
        }
      } catch (e) {}
    }
  }
  return null;
}

async function resolveYahooTickerByQuery(query) {
  const q = String(query || '').trim();
  if (!q) return null;
  const searchUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`;
  const proxies = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(searchUrl)}`,
    `https://corsproxy.io/?${encodeURIComponent(searchUrl)}`
  ];
  const preferredSuffixes = ['.PA', '.DE', '.AS', '.MI', '.BR', '.F', '.SW', '.L'];

  for (const proxyUrl of proxies) {
    try {
      const resp = await fetch(proxyUrl);
      if (!resp.ok) continue;
      const json = await resp.json();
      const quotes = (json && Array.isArray(json.quotes)) ? json.quotes.filter(x => x && x.symbol) : [];
      if (quotes.length === 0) continue;

      for (const suf of preferredSuffixes) {
        const match = quotes.find(x => String(x.symbol).toUpperCase().endsWith(suf));
        if (match) return match.symbol;
      }
      return quotes[0].symbol;
    } catch (e) {}
  }
  return null;
}

async function syncMarketPrices() {
  const btn = document.getElementById('btn-sync-prices');
  const icon = document.getElementById('sync-icon');
  const banner = document.getElementById('sync-status-banner');
  const bannerText = document.getElementById('sync-status-text');

  if (btn) btn.disabled = true;
  if (icon) icon.classList.add('spin-anim');
  document.querySelectorAll('.sync-spin-target').forEach(el => el.classList.add('spin-anim'));
  showToast('Récupération des cours du marché en cours...', 'info');

  const beforeSyncFinTotal = (typeof getPatrimoineStats === 'function')
    ? Number((getPatrimoineStats({ includeChecking: false }).totalActuel) || 0)
    : 0;
  let updatedCount = 0;
  let failedAssets = [];
  const syncStamp = new Date().toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  // A. Cryptos via CoinGecko (toutes les enveloppes de type crypto)
  const cryptoAssets = [];
  for (const [pocheKey, pocheObj] of Object.entries(state.patrimoine)) {
    if (!pocheObj || (pocheObj.typeMarche !== 'crypto' && pocheKey !== 'crypto')) continue;
    (pocheObj.actifs || []).forEach(a => {
      if (a && Number(a.positions) > 0 && (a.coingeckoId || a.isin || a.ticker)) {
        cryptoAssets.push(a);
      }
    });
  }
  const cgIds = [...new Set(cryptoAssets.map(a => (a.coingeckoId || a.isin || a.nom).toLowerCase().trim()).filter(Boolean))];

  if (cgIds.length > 0) {
    try {
      const cgUrl = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(cgIds.join(','))}&vs_currencies=eur`;
      const resp = await fetch(cgUrl);
      if (resp.ok) {
        const prices = await resp.json();
        cryptoAssets.forEach(asset => {
          const id = (asset.coingeckoId || asset.isin || asset.nom).toLowerCase().trim();
          if (prices[id] && typeof prices[id].eur === 'number') {
            asset.prixActuel = prices[id].eur;
            asset.actuel = Number((Number(asset.positions) * asset.prixActuel).toFixed(2));
            asset.lastSyncStatus = 'ok';
            asset.lastSyncAt = syncStamp;
            updatedCount++;
          } else {
            asset.lastSyncStatus = 'error';
            asset.lastSyncAt = syncStamp;
            failedAssets.push(asset.nom);
          }
        });
      } else {
        cryptoAssets.forEach(a => { a.lastSyncStatus = 'error'; a.lastSyncAt = syncStamp; failedAssets.push(a.nom); });
      }
    } catch (e) {
      cryptoAssets.forEach(a => { a.lastSyncStatus = 'error'; a.lastSyncAt = syncStamp; failedAssets.push(a.nom); });
    }
  }

  // B. Actions & ETF (PEA, CTO, et supports UC d'Assurance-Vie) — 1 appel groupé via Relais PatriFlow
  const bourseEntries = [];
  for (const [pocheKey, pocheObj] of Object.entries(state.patrimoine)) {
    if (!pocheObj || !Array.isArray(pocheObj.actifs)) continue;
    const isBourse = pocheObj.typeMarche === 'bourse';
    const isAv = typeof isAssuranceViePocheKey === 'function' && isAssuranceViePocheKey(pocheKey);
    if (!isBourse && !isAv) continue;
    pocheObj.actifs.forEach((asset, idx) => {
      if (!asset) return;
      if (isAv && asset.supportType === 'fonds_euros') return;
      if (Number(asset.positions) > 0 && ((asset.ticker || '').trim() || (asset.isin || '').trim())) {
        bourseEntries.push({
          key: `${pocheKey}__${asset.id || idx}`,
          asset,
          ticker: (asset.ticker || '').trim(),
          isin: (asset.isin || '').trim()
        });
      }
    });
  }

  let usedWorker = false;
  if (bourseEntries.length > 0) {
    const workerPayload = bourseEntries.map(e => ({ key: e.key, ticker: e.ticker, isin: e.isin }));
    const workerData = await fetchBatchFromQuotesWorker(workerPayload);

    if (workerData && workerData.results) {
      usedWorker = true;
      bourseEntries.forEach(entry => {
        const r = workerData.results[entry.key];
        const asset = entry.asset;
        if (r && r.ok && Number(r.priceEur) > 0) {
          const priceEur = Number(r.priceEur);
          asset.prixActuel = Number(priceEur.toFixed(priceEur < 20 ? 4 : 2));
          asset.actuel = Number((Number(asset.positions) * priceEur).toFixed(2));
          if (r.resolvedTicker && (!asset.ticker || asset.ticker.trim() === '')) {
            asset.ticker = r.resolvedTicker;
          }
          asset.lastSyncStatus = 'ok';
          asset.lastSyncAt = syncStamp;
          updatedCount++;
        } else {
          asset.lastSyncStatus = 'error';
          asset.lastSyncAt = syncStamp;
          failedAssets.push(`${asset.nom} (${entry.ticker || entry.isin})`);
        }
      });
    } else {
      // Filet de sécurité navigateur : requêtes cadencées par lots de 2 + conversion multi-devises
      const fxRates = { EUR: 1, USD: 1.08, GBP: 0.85, CHF: 0.94, CAD: 1.50 };
      const usdFx = await fetchYahooPriceEur('EURUSD=X');
      if (usdFx && usdFx.price > 0) fxRates.USD = usdFx.price;
      const gbpFx = await fetchYahooPriceEur('EURGBP=X');
      if (gbpFx && gbpFx.price > 0) fxRates.GBP = gbpFx.price;

      const BATCH = 2;
      for (let i = 0; i < bourseEntries.length; i += BATCH) {
        const slice = bourseEntries.slice(i, i + BATCH);
        const batchRes = await Promise.all(slice.map(async entry => {
          let res = null;
          if (entry.ticker) res = await fetchYahooPriceEur(entry.ticker);
          if (!res && (entry.isin || entry.ticker)) {
            const resolved = await resolveYahooTickerByQuery(entry.isin || entry.ticker);
            if (resolved) {
              res = await fetchYahooPriceEur(resolved);
              if (res && res.price > 0) entry.asset.ticker = resolved;
            }
          }
          return { entry, res };
        }));

        batchRes.forEach(({ entry, res }) => {
          const asset = entry.asset;
          if (res && res.price > 0) {
            const priceEur = convertMarketPriceToEur(res.price, res.currency, fxRates);
            asset.prixActuel = Number(priceEur.toFixed(priceEur < 20 ? 4 : 2));
            asset.actuel = Number((Number(asset.positions) * priceEur).toFixed(2));
            asset.lastSyncStatus = 'ok';
            asset.lastSyncAt = syncStamp;
            updatedCount++;
          } else {
            asset.lastSyncStatus = 'error';
            asset.lastSyncAt = syncStamp;
            failedAssets.push(`${asset.nom} (${entry.ticker || entry.isin})`);
          }
        });

        if (i + BATCH < bourseEntries.length) {
          await new Promise(r => setTimeout(r, 320));
        }
      }
    }
  }

  const nowStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  state.meta.derniereSyncMarche = `${new Date().toLocaleDateString('fr-FR')} à ${nowStr}`;
  saveState();

  if (btn) btn.disabled = false;
  if (icon) icon.classList.remove('spin-anim');
  document.querySelectorAll('.sync-spin-target').forEach(el => el.classList.remove('spin-anim'));

  if (banner) banner.classList.remove('hidden');
  const fixAiBtn = document.getElementById('btn-sync-banner-fix-ai');
  if (fixAiBtn) fixAiBtn.classList.toggle('hidden', failedAssets.length === 0 && (typeof window.getTickerAiAlertCount === 'function' ? window.getTickerAiAlertCount() === 0 : true));
  if (updatedCount > 0) {
    const failNote = failedAssets.length > 0 ? ` · Non trouvés : ${failedAssets.slice(0, 3).join(', ')}${failedAssets.length > 3 ? '...' : ''}` : '';
    const relayNote = usedWorker ? ' · Relais PatriFlow ⚡' : '';
    if (bannerText) bannerText.textContent = `✓ ${updatedCount} actif(s) actualisé(s) le ${state.meta.derniereSyncMarche}${relayNote}${failNote}`;
    showToast(failedAssets.length === 0
      ? `${updatedCount} cours mis à jour en temps réel (100 %) !`
      : `${updatedCount} cours mis à jour · ${failedAssets.length} non trouvé(s)`,
      failedAssets.length === 0 ? 'success' : 'info');
    triggerThemeEffect('major');
    try {
      const afterSyncFinTotal = Number((getPatrimoineStats({ includeChecking: false }).totalActuel) || 0);
      const syncDelta = Number((afterSyncFinTotal - beforeSyncFinTotal).toFixed(2));
      window._pfLastSyncDelta = { delta: syncDelta, expiresAt: Date.now() + 5000 };
      if (window._pfSyncDeltaTimer) clearTimeout(window._pfSyncDeltaTimer);
      window._pfSyncDeltaTimer = setTimeout(() => {
        document.querySelectorAll('.pf-sync-delta-pill').forEach(el => el.classList.add('pf-sync-delta-fadeout'));
        setTimeout(() => {
          if (window._pfLastSyncDelta && Date.now() >= window._pfLastSyncDelta.expiresAt) {
            window._pfLastSyncDelta = null;
            document.querySelectorAll('.pf-sync-delta-pill').forEach(el => el.remove());
          }
        }, 420);
      }, 4600);
    } catch (e) {}
  } else {
    if (bannerText) bannerText.textContent = `Aucun cours récupéré (vérifiez votre connexion internet ou les tickers).`;
    showToast('Impossible de joindre les APIs de marché', 'error');
  }

  renderCurrentView();
  if (typeof window.updateTickerAiBadges === 'function') window.updateTickerAiBadges();
}

// ============================================================================
// 5. NAVIGATION & RENDU DES VUES
// ============================================================================

const VIEW_META = {
  dashboard: { title: "Vue d'ensemble", subtitle: "Pilotage global de votre patrimoine et de vos enveloppes" },
  patrimoine: { title: "Patrimoine détaillé", subtitle: "Actifs regroupés par enveloppe, quantités et cours temps réel" },
  budget: { title: "Budget mensuel", subtitle: "Sources de revenus, catégories de dépenses, reste à vivre et taux d'épargne" },
  analyses: { title: "Analyses & 3D", subtitle: "Graphiques 3D design, top performances et projection patrimoniale" },
  immobilier: { title: "Immobilier", subtitle: "Biens locatifs, quote-part, loyers, charges et amortissement du crédit" },
  simulateurs: { title: "Simulateurs", subtitle: "Intérêts composés (façon Finary) et simulateur de crédit" },
  fiscalite: { title: "Fiscalité & Rente", subtitle: "Impôt latent (IR + PS), jalons fiscaux et simulateur de décaissement optimal" },
  quartier: { title: "Mon quartier patrimonial", subtitle: "Ville côtière 3D financée par votre patrimoine financier net hors compte courant (1 € = 500 P€)" }
};

function shiftSelectedMonth(delta) {
  const [y, m] = (selectedMonth || getCurrentMonthStr()).split('-').map(Number);
  const next = new Date(y, m - 1 + delta, 1);
  selectedMonth = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
  const monthInput = document.getElementById('global-month-picker');
  if (monthInput) monthInput.value = selectedMonth;
  playFX('tab');
  renderCurrentView();
}

function switchView(viewName) {
  if (typeof window.pfIsJuniorActive === 'function' && window.pfIsJuniorActive() && ['simulateurs', 'immobilier', 'fiscalite'].includes(viewName)) {
    viewName = 'dashboard';
  }
  if (viewName !== 'budget' && typeof window.pfMultiBudgetRestorePrimary === 'function') {
    window.pfMultiBudgetRestorePrimary(true);
  }
  if (viewName === 'budget' && typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive()) {
    viewName = 'dashboard';
    if (typeof showToast === 'function') {
      showToast('🔒 Onglet Budget masqué en Vue Foyer pour préserver la vie privée de chacun.', 'info');
    }
  }
  if (viewName !== currentView) playFX('tab');
  if (currentView === 'quartier' && viewName !== 'quartier') {
    if (typeof window.pauseQuartier3D === 'function') window.pauseQuartier3D();
    document.documentElement.classList.remove('q-walk-active');
  }
  if (currentView === 'analyses' && viewName !== 'analyses' && typeof window.stopAnalysesLudic3D === 'function') {
    window.stopAnalysesLudic3D();
  }
  currentView = viewName;
  const pcBriefBtn = document.getElementById('btn-audio-briefing');
  if (pcBriefBtn) pcBriefBtn.classList.toggle('hidden', viewName !== 'dashboard');
  document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
  document.getElementById(`view-${viewName}`).classList.remove('hidden');
  try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); }

  document.querySelectorAll('.nav-item, .mobile-nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  const vm = VIEW_META[viewName] || { title: viewName, subtitle: '' };
  document.getElementById('page-title').textContent = vm.title;
  document.getElementById('page-subtitle').textContent = vm.subtitle;
  if (typeof syncMinimalTopBar === 'function') syncMinimalTopBar();

  // Attend le prochain frame de peinture pour que le conteneur ait sa vraie largeur
  requestAnimationFrame(() => {
    renderCurrentView();
    setTimeout(resizeAllCharts, 120);
  });
}

function renderCurrentView() {
  if (currentView === 'dashboard') renderDashboard();
  if (currentView === 'patrimoine') { renderPatrimoine(); if (typeof window.updateTickerAiBadges === 'function') window.updateTickerAiBadges(); }
  if (currentView === 'budget') renderBudget();
  if (currentView === 'analyses') renderAnalyses();
  if (currentView === 'immobilier') renderImmobilier();
  if (currentView === 'simulateurs') renderSimulateurs();
  if (currentView === 'fiscalite' && typeof window.renderFiscalSimulator === 'function') window.renderFiscalSimulator('fiscalite-dedicated-panel');
  if (currentView === 'quartier' && typeof window.renderQuartierView === 'function') window.renderQuartierView();
  lucide.createIcons();
  setTimeout(resizeAllCharts, 80);
}

// ============================================================================
// 6. VUE 1 : VUE D'ENSEMBLE
// ============================================================================

function setDashboardPatrimoineMode(mode) {
  dashboardPatrimoineMode = mode;
  renderDashboard();
  lucide.createIcons();
}

function setDashboardIncludeImmo(include) {
  dashboardIncludeImmo = Boolean(include);
  if (state && state.meta) state.meta.mobileIncludeImmo = dashboardIncludeImmo;
  renderDashboard();
  lucide.createIcons();
}

function setDashboardIncludeChecking(include) {
  dashboardIncludeChecking = Boolean(include);
  if (state && state.meta) state.meta.mobileIncludeChecking = dashboardIncludeChecking;
  renderDashboard();
  lucide.createIcons();
}

function renderDashboard() {
  if (typeof window.pfRenderPcCapsuleAnniversarySlot === 'function') window.pfRenderPcCapsuleAnniversarySlot();
  if (typeof window.renderDashboardGamificationSummary === 'function') window.renderDashboardGamificationSummary();
  const includeChecking = !isSimplifiedMode() && dashboardIncludeChecking;
  const pStats = getPatrimoineStats({ includeChecking });
  const bStats = getBudgetStats(selectedMonth);
  const immoStats = getImmoTotals(selectedMonth, 'part');

  // Synchroniser les boutons Brut/Net, Avec/Sans Immo & Avec/Sans Compte courant
  document.getElementById('btn-dash-mode-brut').classList.toggle('active', dashboardPatrimoineMode === 'brut');
  document.getElementById('btn-dash-mode-net').classList.toggle('active', dashboardPatrimoineMode === 'net');
  document.getElementById('btn-dash-immo-on').classList.toggle('active', dashboardIncludeImmo);
  document.getElementById('btn-dash-immo-off').classList.toggle('active', !dashboardIncludeImmo);
  const chkOn = document.getElementById('btn-dash-checking-on');
  const chkOff = document.getElementById('btn-dash-checking-off');
  if (chkOn) chkOn.classList.toggle('active', dashboardIncludeChecking);
  if (chkOff) chkOff.classList.toggle('active', !dashboardIncludeChecking);

  const immoVal = dashboardIncludeImmo ? immoStats.valeur : 0;
  const immoDette = dashboardIncludeImmo ? immoStats.dette : 0;
  const immoApport = dashboardIncludeImmo ? immoStats.apport : 0;

  const patrimoineBrut = pStats.totalActuel + immoVal;
  const patrimoineNet = patrimoineBrut - immoDette;
  const displayedTotal = dashboardPatrimoineMode === 'net' ? patrimoineNet : patrimoineBrut;

  const labelEl = document.getElementById('kpi-patrimoine-label');
  if (labelEl) {
    const modeLbl = dashboardPatrimoineMode === 'net' ? 'Patrimoine Net' : 'Patrimoine Brut';
    labelEl.textContent = dashboardIncludeImmo && immoVal > 0 ? `${modeLbl} (avec Immo)` : `${modeLbl} (Financier)`;
  }

  const pillEl = document.getElementById('dash-immo-pill');
  if (pillEl) {
    if (immoStats.count > 0) {
      pillEl.innerHTML = dashboardIncludeImmo
        ? `Immo inclus (ma part) : <strong class="pf-secret">${formatEuroRound(immoStats.valeur)}</strong> · Dette : <strong class="text-rose-500 pf-secret">-${formatEuroRound(immoStats.dette)}</strong>`
        : `Immobilier masqué (<span class="pf-secret">${formatEuroRound(immoStats.net)}</span> net)`;
    } else {
      pillEl.textContent = '';
    }
  }

  document.getElementById('kpi-total-patrimoine').textContent = formatEuro(displayedTotal);
  const pvEl = document.getElementById('kpi-plus-value');
  if (dashboardPatrimoineMode === 'net' && dashboardIncludeImmo && immoDette > 0) {
    pvEl.textContent = `Brut : ${formatEuroRound(patrimoineBrut)} · Dette : -${formatEuroRound(immoDette)}`;
  } else {
    const isPos = pStats.totalPlusValue >= 0;
    pvEl.textContent = `${isPos ? '+' : ''}${formatEuro(pStats.totalPlusValue)} (${formatPct(pStats.totalPerfPct)})`;
  }

  document.getElementById('kpi-total-investi').textContent = formatEuro(pStats.investedOnlyInvesti + immoApport);
  const invSubEl = document.getElementById('kpi-investi-sub');
  if (invSubEl) invSubEl.textContent = `Investissements : ${formatPct(pStats.investedOnlyPerfPct)} · Précaution : ${formatEuroRound(pStats.liquiditesActuel)}`;

  const resteEl = document.getElementById('kpi-reste-a-vivre');
  resteEl.textContent = formatEuro(bStats.soldePrevisionnelFinMois);
  resteEl.className = `mt-2.5 text-2xl font-display font-extrabold pf-secret ${bStats.soldePrevisionnelFinMois >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`;
  document.getElementById('kpi-budget-resume').textContent = `Actuel : ${formatEuro(bStats.soldeActuel)} · Attendus : +${formatEuroRound(bStats.totalRevenusAttendus)} / -${formatEuroRound(bStats.totalDepensesAttendues)}`;

  const tauxClamp = Math.max(0, Math.min(100, bStats.tauxEpargneAttendu));
  document.getElementById('kpi-taux-epargne').textContent = `${bStats.tauxEpargneAttendu.toFixed(1).replace('.', ',')} %`;
  document.getElementById('kpi-taux-bar').style.width = `${tauxClamp}%`;

  // Bandeau Rendement annuel visé du patrimoine (V6.1.1)
  const fullPStats = getPatrimoineStats({ includeChecking: true });
  const dashYieldGlobal = document.getElementById('dash-yield-global-badge');
  const dashYieldGlobalEur = document.getElementById('dash-yield-global-eur');
  const dashYieldInvPct = document.getElementById('dash-yield-invest-pct');
  const dashYieldInvEur = document.getElementById('dash-yield-invest-eur');
  const dashYieldBreak = document.getElementById('dash-yield-breakdown');
  if (dashYieldGlobal) dashYieldGlobal.textContent = `${fullPStats.globalExpectedRate.toFixed(2).replace('.', ',')} % / an`;
  if (dashYieldGlobalEur) dashYieldGlobalEur.textContent = `(+${formatEuroRound(fullPStats.globalExpectedAnnualGain)}/an)`;
  if (dashYieldInvPct) dashYieldInvPct.textContent = `${fullPStats.investedExpectedRate.toFixed(2).replace('.', ',')} %`;
  if (dashYieldInvEur) dashYieldInvEur.textContent = `(+${formatEuroRound(fullPStats.investedExpectedAnnualGain)}/an)`;
  if (dashYieldBreak) {
    if (fullPStats.rateBreakdown.length > 0) {
      dashYieldBreak.textContent = 'Contributions : ' + fullPStats.rateBreakdown.slice(0, 4)
        .map(b => `${b.nom} +${b.contributionPct.toFixed(1).replace('.', ',')} pt (${b.rate.toFixed(1).replace('.', ',')} %)`)
        .join(' · ');
    } else {
      dashYieldBreak.textContent = 'Pondéré selon la répartition actuelle et le taux attendu de chaque enveloppe';
    }
  }

  const listEl = document.getElementById('dashboard-poches-list');
  listEl.innerHTML = sortPochesForDisplay(Object.values(pStats.poches))
    .map(p => {
      const weight = pStats.totalActuel > 0 ? (p.actuel / pStats.totalActuel) * 100 : 0;
      const perfBadge = p.perfPct >= 0
        ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15'
        : 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15';
      const rightTag = p.isInvestment
        ? `<span class="px-1.5 py-0.5 rounded-md font-bold ${perfBadge}">${formatPct(p.perfPct)}</span>`
        : `<span class="px-1.5 py-0.5 rounded-md font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15">${p.effectiveExpectedRate.toFixed(1).replace('.', ',')} %/an</span>`;
      return `
        <div onclick="openPocheFilter('${p.key}')" class="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-blue-400/60 bg-slate-50/50 dark:bg-slate-800/40 transition cursor-pointer">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <span class="w-3 h-3 rounded-full shadow-xs" style="background:${p.couleur}"></span>
              <span class="text-xs font-bold">${p.nom}</span>
            </div>
            <span class="text-xs font-extrabold pf-secret">${formatEuro(p.actuel)}</span>
          </div>
          <div class="mt-2 w-full bg-slate-200/70 dark:bg-slate-700/70 h-1.5 rounded-full overflow-hidden">
            <div class="h-1.5 rounded-full" style="width:${weight.toFixed(1)}%; background:${p.couleur}"></div>
          </div>
          <div class="mt-1.5 flex items-center justify-between text-[11px]">
            <span class="text-slate-400 font-medium">${weight.toFixed(1).replace('.', ',')} % du total</span>
            ${rightTag}
          </div>
        </div>
      `;
    }).join('');

  renderSimplifiedDashboard(pStats, bStats, immoStats, displayedTotal);
  if ((isMinimalMode() || getUiMode() === 'simplified') && typeof renderMinimalDashboard === 'function') renderMinimalDashboard(pStats, bStats, immoStats, displayedTotal);
  if (!isSimplifiedMode()) {
    renderEvolutionChart();
    renderTreemapChart(pStats);
    renderDashboardGoalsAndPassive(pStats, bStats, immoStats);
  }
}

function renderSimplifiedDashboard(pStats, bStats, immoStats, displayedTotal) {
  const patEl = document.getElementById('sim-kpi-patrimoine');
  if (!patEl) return;

  patEl.textContent = formatEuro(displayedTotal);

  const perfEl = document.getElementById('sim-kpi-perf');
  if (perfEl) {
    const isPos = pStats.totalPlusValue >= 0;
    perfEl.textContent = `${isPos ? '+' : ''}${formatEuro(pStats.totalPlusValue)} (${formatPct(pStats.totalPerfPct)})`;
  }

  const activePoches = Object.values(pStats.poches).filter(p => p.actuel > 0);
  const countEl = document.getElementById('sim-kpi-count');
  if (countEl) {
    const nbAssets = Object.values(pStats.poches).reduce((s, p) => s + (Array.isArray(p.includedActifs) ? p.includedActifs.length : (p.actifs || []).filter(a => !a.excludeFromPatrimoine).length), 0);
    countEl.textContent = `${activePoches.length} enveloppe${activePoches.length > 1 ? 's' : ''} · ${nbAssets} actif${nbAssets > 1 ? 's' : ''}`;
  }

  const mLbl = document.getElementById('sim-month-label');
  if (mLbl) mLbl.textContent = formatMonthLabel(selectedMonth);

  const revEl = document.getElementById('sim-kpi-revenus');
  const revSubEl = document.getElementById('sim-kpi-revenus-sub');
  const depEl = document.getElementById('sim-kpi-depenses');
  const depSubEl = document.getElementById('sim-kpi-depenses-sub');
  const solEl = document.getElementById('sim-kpi-solde');
  const solSubEl = document.getElementById('sim-kpi-solde-sub');
  const tauxEl = document.getElementById('sim-kpi-taux');
  const tauxSubEl = document.getElementById('sim-kpi-taux-sub');
  const barEl = document.getElementById('sim-kpi-taux-bar');

  if (revEl) revEl.textContent = formatEuro(bStats.totalRevenusAttendus);
  if (revSubEl) revSubEl.textContent = `Reçus : ${formatEuro(bStats.revenus)}`;
  if (depEl) depEl.textContent = formatEuro(bStats.totalDepensesAttendues);
  if (depSubEl) depSubEl.textContent = `Réalisées : ${formatEuro(bStats.depenses)}`;
  if (solEl) {
    solEl.textContent = formatEuro(bStats.soldePrevisionnelFinMois);
    solEl.className = `mt-1 text-lg font-display font-extrabold pf-secret ${bStats.soldePrevisionnelFinMois >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-rose-600 dark:text-rose-400'}`;
  }
  if (solSubEl) solSubEl.textContent = `Actuel : ${formatEuro(bStats.soldeActuel)}`;
  const tauxClamp = Math.max(0, Math.min(100, bStats.tauxEpargneAttendu));
  if (tauxEl) tauxEl.textContent = `${bStats.tauxEpargneAttendu.toFixed(1).replace('.', ',')} %`;
  if (tauxSubEl) tauxSubEl.textContent = `(en cours : ${bStats.tauxEpargneEnCours.toFixed(1).replace('.', ',')} %)`;
  if (barEl) barEl.style.width = `${tauxClamp}%`;

  // 5 dernières opérations du mois
  const txListEl = document.getElementById('sim-recent-tx-list');
  if (txListEl) {
    const recent = [...bStats.txs].sort((a, z) => String(z.date).localeCompare(String(a.date))).slice(0, 5);
    txListEl.innerHTML = recent.length ? recent.map(t => {
      const isSav = isSavingsTx(t);
      const amtCls = t.type === 'revenu'
        ? 'text-emerald-600 dark:text-emerald-400'
        : (isSav ? 'text-violet-600 dark:text-violet-400' : 'text-rose-600 dark:text-rose-400');
      const prefix = t.type === 'revenu' ? '+' : (isSav ? '↗ ' : '-');
      return `
        <div onclick="editTransaction(${t.id})" class="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 hover:border-blue-400/60 flex items-center justify-between gap-2 cursor-pointer transition">
          <div class="min-w-0">
            <div class="text-xs font-bold truncate">${t.categorie}</div>
            <div class="text-[11px] text-slate-400 truncate">${t.date.split('-').reverse().join('/')}${t.note ? ` · ${t.note}` : ''}</div>
          </div>
          <div class="text-xs font-extrabold whitespace-nowrap pf-secret ${amtCls}">${prefix}${formatEuro(t.montant)}</div>
        </div>
      `;
    }).join('') : '<p class="text-xs text-slate-400 text-center py-6">Aucune opération ce mois-ci. Appuyez sur <strong>+ Opération</strong> pour démarrer.</p>';
  }

  // Enveloppes résumées
  const simPochesEl = document.getElementById('sim-poches-list');
  if (simPochesEl) {
    const sorted = sortPochesForDisplay(Object.values(pStats.poches));
    const toShow = activePoches.length > 0 ? sorted.filter(p => p.actuel > 0) : sorted.slice(0, 4);
    simPochesEl.innerHTML = toShow.map(p => {
      const weight = pStats.totalActuel > 0 ? (p.actuel / pStats.totalActuel) * 100 : 0;
      return `
        <div onclick="openPocheFilter('${p.key}')" class="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 hover:border-blue-400/60 cursor-pointer transition">
          <div class="flex items-center justify-between text-xs">
            <div class="flex items-center gap-2 font-bold">
              <span class="w-2.5 h-2.5 rounded-full" style="background:${p.couleur}"></span>
              <span>${p.nom}</span>
            </div>
            <span class="font-extrabold pf-secret">${formatEuro(p.actuel)}</span>
          </div>
          <div class="mt-2 w-full bg-slate-200/70 dark:bg-slate-700/70 h-1.5 rounded-full overflow-hidden">
            <div class="h-1.5 rounded-full" style="width:${weight.toFixed(1)}%; background:${p.couleur}"></div>
          </div>
        </div>
      `;
    }).join('');
  }
}


/**
 * Calcule la valeur actuelle associée à un objectif patrimonial.
 */
function computeGoalProgress(g, pStats, bStats, immoStats) {
  const gType = g.type || 'enveloppes';
  const metric = g.metric || 'valeur';

  if (gType === 'revenus_passifs_eur') {
    const cur = bStats.revenusPassifs || 0;
    const tgt = Math.max(1, Number(g.cible) || 1);
    return {
      currentVal: cur,
      targetVal: tgt,
      pct: Math.min(100, (cur / tgt) * 100),
      reached: cur >= tgt,
      curLabel: `${formatEuro(cur)}/m`,
      tgtLabel: `${formatEuroRound(tgt)}/m`,
      unitType: 'eur_month'
    };
  }

  if (gType === 'revenus_passifs_pct') {
    const baseExp = bStats.totalDepensesAttendues || 0;
    const cur = baseExp > 0 ? ((bStats.revenusPassifs || 0) / baseExp) * 100 : 0;
    const tgt = Math.max(1, Number(g.cible) || 1);
    return {
      currentVal: cur,
      targetVal: tgt,
      pct: Math.min(100, (cur / tgt) * 100),
      reached: cur >= tgt,
      curLabel: `${cur.toFixed(1).replace('.', ',')} %`,
      tgtLabel: `${tgt.toFixed(0)} %`,
      unitType: 'pct'
    };
  }

  if (gType === 'matelas_mois') {
    const avgExp = getAverageMonthlyRegularExpenses() || bStats.depensesCourantes || bStats.depenses || 1500;
    const moisCible = Math.max(1, Number(g.cible) || 6);
    const tgtEur = avgExp * moisCible;
    const curEur = pStats.liquiditesActuel;
    return {
      currentVal: curEur,
      targetVal: tgtEur,
      pct: Math.min(100, (curEur / Math.max(1, tgtEur)) * 100),
      reached: curEur >= tgtEur,
      curLabel: `${formatEuroRound(curEur)} (${(curEur / Math.max(1, avgExp)).toFixed(1).replace('.', ',')} mois)`,
      tgtLabel: `${formatEuroRound(tgtEur)} (${moisCible} mois)`,
      unitType: 'eur'
    };
  }

  // Type 'enveloppes' (nouveau multi-sélection) OU rétrocompatibilité 'source'
  let cur = 0;
  if (Array.isArray(g.enveloppes) && g.enveloppes.length > 0) {
    g.enveloppes.forEach(k => {
      if (k === '__immo_net__') {
        cur += metric === 'investi' ? immoStats.apport : immoStats.net;
      } else if (pStats.poches[k]) {
        cur += metric === 'investi' ? pStats.poches[k].investi : pStats.poches[k].actuel;
      }
    });
  } else {
    const src = g.source || 'patrimoine_net';
    if (src === 'patrimoine_net') cur = pStats.totalActuel + immoStats.net;
    else if (src === 'patrimoine_financier') cur = pStats.totalActuel;
    else if (src === 'livrets') cur = pStats.poches.livrets ? pStats.poches.livrets.actuel : 0;
    else if (src === 'bourse') cur = (pStats.poches.pea ? pStats.poches.pea.actuel : 0) + (pStats.poches.cto ? pStats.poches.cto.actuel : 0);
    else if (src === 'crypto') cur = pStats.poches.crypto ? pStats.poches.crypto.actuel : 0;
    else cur = pStats.totalActuel;
  }
  const tgt = Math.max(1, Number(g.cible) || 1);
  return {
    currentVal: cur,
    targetVal: tgt,
    pct: Math.min(100, (cur / tgt) * 100),
    reached: cur >= tgt,
    curLabel: formatEuroRound(cur),
    tgtLabel: formatEuroRound(tgt),
    unitType: 'eur'
  };
}

function renderDashboardGoalsAndPassive(pStats, bStats, immoStats) {
  const goals = Array.isArray(state.objectifs) ? state.objectifs : [];
  const goalsEl = document.getElementById('dashboard-goals-list');
  if (goalsEl) {
    goalsEl.innerHTML = goals.length ? goals.map(g => {
      const pr = computeGoalProgress(g, pStats, bStats, immoStats);
      if (pr.reached && !isDemoTourActive && !celebratedGoalIds.has(g.id)) {
        celebratedGoalIds.add(g.id);
        setTimeout(() => showToast(`Objectif atteint : ${g.nom} !`, 'success'), 350);
      }

      // Calcul ETA / effort mensuel si date cible renseignée sur un objectif en €
      let etaHtml = '';
      if (!pr.reached && pr.unitType === 'eur') {
        const remaining = Math.max(0, pr.targetVal - pr.currentVal);
        if (g.targetDate) {
          const parts = g.targetDate.split('-').map(Number);
          const ty = parts[0], tm = parts[1] || 1, td = parts[2] || 1;
          const now = new Date();
          const targetDt = new Date(ty, tm - 1, td);
          const daysLeft = Math.max(1, Math.round((targetDt.getTime() - now.getTime()) / 86400000));
          const monthsLeft = Math.max(1, daysLeft / 30.4375);
          const neededPerMonth = remaining / monthsLeft;
          etaHtml = `<div class="text-[11px] text-slate-400">Échéance ${formatGoalTargetDate(g.targetDate)} · Effort estimé : <strong class="text-indigo-500 dark:text-indigo-300 pf-secret">${formatEuroRound(neededPerMonth)}/mois</strong></div>`;
        } else {
          const monthlySav = bStats.epargneAttendue > 0 ? bStats.epargneAttendue : bStats.epargne;
          if (monthlySav > 0) {
            const estMonths = Math.ceil(remaining / monthlySav);
            const savLbl = bStats.epargneAttendue > 0 ? "d'épargne attendu" : "d'épargne actuel";
            etaHtml = `<div class="text-[11px] text-slate-400">Au rythme ${savLbl} (~${formatEuroRound(monthlySav)}/m) : ~<strong>${estMonths} mois</strong></div>`;
          }
        }
      }

      return `
        <div class="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-2">
          <div class="flex items-center justify-between gap-2 text-xs">
            <div class="flex items-center gap-2 font-bold flex-wrap">
              <span>${g.nom}</span>
              ${pr.reached ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">Atteint ✓</span>' : `<span class="text-[11px] font-semibold text-blue-600 dark:text-blue-400">${pr.pct.toFixed(1).replace('.', ',')} %</span>`}
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <span class="font-bold"><span class="pf-secret">${pr.curLabel}</span> <span class="text-slate-400 font-normal">/ <span class="pf-secret">${pr.tgtLabel}</span></span></span>
              <button onclick="editGoal('${g.id}')" class="text-slate-400 hover:text-blue-500 p-0.5" title="Modifier l'objectif">
                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
              </button>
              <button onclick="deleteGoal('${g.id}')" class="text-slate-400 hover:text-rose-500 p-0.5" title="Supprimer l'objectif">
                <i data-lucide="x" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>
          <div class="w-full bg-slate-200/70 dark:bg-slate-700/70 h-2 rounded-full overflow-hidden">
            <div class="h-2 rounded-full transition-all duration-500 ${pr.reached ? 'bg-gradient-to-r from-emerald-400 to-teal-500' : 'bg-gradient-to-r from-blue-500 to-violet-500'}" style="width:${pr.pct.toFixed(1)}%"></div>
          </div>
          ${etaHtml}
        </div>
      `;
    }).join('') : '<p class="text-xs text-slate-400 text-center py-4">Aucun objectif défini. Cliquez sur « + Nouvel objectif » pour démarrer.</p>';
  }

  // 2. Compteur de Revenus Passifs (couverture basée sur les dépenses attendues du mois en cours)
  const fullPStatsPassive = getPatrimoineStats({ includeChecking: true });
  const precautionMonthlyEst = (fullPStatsPassive.precautionExpectedAnnualGain || 0) / 12;
  const includePrecautionInt = Boolean(state.meta.includePrecautionInterestInPassive);
  const togglePrecEl = document.getElementById('toggle-passive-precaution');
  const estPrecEl = document.getElementById('kpi-passive-precaution-est');
  if (togglePrecEl) togglePrecEl.checked = includePrecautionInt;
  if (estPrecEl) estPrecEl.textContent = `+${formatEuro(precautionMonthlyEst)}/m`;

  const passiveMonthly = (bStats.revenusPassifs || 0) + (includePrecautionInt ? precautionMonthlyEst : 0);
  const baseExp = bStats.totalDepensesAttendues || 0;
  const coverage = baseExp > 0 ? (passiveMonthly / baseExp) * 100 : 0;

  const pmEl = document.getElementById('kpi-passive-monthly');
  const pyEl = document.getElementById('kpi-passive-yearly');
  const pcEl = document.getElementById('kpi-passive-coverage');
  const pbEl = document.getElementById('kpi-passive-bar');
  const psEl = document.getElementById('kpi-passive-sources');

  if (pmEl) pmEl.textContent = `${formatEuro(passiveMonthly)} / mois`;
  if (pyEl) pyEl.textContent = `Soit ${formatEuroRound(passiveMonthly * 12)} / an`;
  if (pcEl) pcEl.textContent = `${coverage.toFixed(1).replace('.', ',')} %`;
  if (pbEl) pbEl.style.width = `${Math.min(100, coverage).toFixed(1)}%`;
  if (psEl) {
    const srcList = [...(bStats.passiveSources || [])];
    if (includePrecautionInt && precautionMonthlyEst > 0) srcList.push('Intérêts livrets (est.)');
    psEl.textContent = srcList.length
      ? `Sources incluses : ${srcList.join(', ')}`
      : 'Taguez vos revenus passifs (Immo, Crowdlending, Dividendes) dans Budget.';
  }
}

function togglePassivePrecautionInterest(enabled) {
  state.meta.includePrecautionInterestInPassive = Boolean(enabled);
  saveState();
  renderCurrentView();
}

function formatGoalTargetDate(dateStr) {
  if (!dateStr) return 'Aucune échéance sélectionnée';
  const parts = String(dateStr).split('-').map(Number);
  if (parts.length >= 3 && parts[0] && parts[1] && parts[2]) {
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    return dt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  return formatMonthLabel(dateStr);
}

function updateGoalModalFields() {
  const gType = document.getElementById('goal-type').value;
  const lbl = document.getElementById('goal-cible-label');
  const envBox = document.getElementById('goal-enveloppes-options');
  if (gType === 'matelas_mois') {
    lbl.textContent = 'Nombre de mois de dépenses';
    envBox.classList.add('hidden');
  } else if (gType === 'revenus_passifs_eur') {
    lbl.textContent = 'Revenus passifs cibles (€ / mois)';
    envBox.classList.add('hidden');
  } else if (gType === 'revenus_passifs_pct') {
    lbl.textContent = 'Couverture des dépenses (%)';
    envBox.classList.add('hidden');
  } else {
    lbl.textContent = 'Montant cible (€)';
    envBox.classList.remove('hidden');
  }
}

function openGoalModal(goal = null) {
  document.getElementById('goal-modal-title').textContent = goal ? "Modifier l'objectif" : 'Nouvel objectif patrimonial';
  document.getElementById('goal-edit-id').value = goal ? goal.id : '';
  const delGoalBtn = document.getElementById('btn-delete-goal-modal');
  if (delGoalBtn) delGoalBtn.classList.toggle('hidden', !goal);
  document.getElementById('goal-nom').value = goal ? goal.nom : '';
  document.getElementById('goal-type').value = goal ? (goal.type || 'enveloppes') : 'enveloppes';
  document.getElementById('goal-cible').value = goal ? goal.cible : '';
  document.getElementById('goal-metric').value = goal ? (goal.metric || 'valeur') : 'valeur';
  initGoalDatePicker(goal ? (goal.targetDate || '') : '');

  // Peupler la multi-sélection des enveloppes
  const selectedEnvs = goal && Array.isArray(goal.enveloppes)
    ? goal.enveloppes
    : Object.keys(state.patrimoine);
  const listEl = document.getElementById('goal-enveloppes-checklist');
  const items = [
    ...Object.entries(state.patrimoine).map(([k, p]) => ({ key: k, nom: p.nom, color: p.couleur })),
    { key: '__immo_net__', nom: 'Immobilier (net)', color: '#14B8A6' }
  ];
  listEl.innerHTML = items.map(it => `
    <label class="flex items-center gap-1.5 text-xs font-semibold cursor-pointer p-1.5 rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-700/50">
      <input type="checkbox" class="goal-env-chk accent-blue-600 w-3.5 h-3.5" value="${it.key}" ${selectedEnvs.includes(it.key) ? 'checked' : ''} />
      <span class="w-2 h-2 rounded-full shrink-0" style="background:${it.color}"></span>
      <span class="truncate">${it.nom}</span>
    </label>
  `).join('');

  updateGoalModalFields();
  const modal = document.getElementById('goal-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => document.getElementById('goal-nom').focus(), 40);
}

function editGoal(id) {
  const goal = (state.objectifs || []).find(g => g.id === id);
  if (goal) openGoalModal(goal);
}

let goalDpSelectedDay = 1;

function initGoalDatePicker(valueStr = '') {
  const hiddenEl = document.getElementById('goal-target-date');
  const monthSel = document.getElementById('goal-dp-month');
  const yearSel = document.getElementById('goal-dp-year');
  const calWrap = document.getElementById('goal-dp-cal-wrap');
  if (!hiddenEl || !monthSel || !yearSel) return;

  const curYear = new Date().getFullYear();
  if (yearSel.options.length === 0) {
    let opts = '<option value="">— Année —</option>';
    for (let y = curYear; y <= curYear + 30; y++) {
      opts += `<option value="${y}">${y}</option>`;
    }
    yearSel.innerHTML = opts;
  }

  if (calWrap) calWrap.classList.add('hidden');
  hiddenEl.value = valueStr || '';

  if (valueStr && /^\d{4}-\d{2}/.test(valueStr)) {
    const parts = valueStr.split('-');
    const y = parts[0];
    const m = parts[1];
    goalDpSelectedDay = parts[2] ? Math.max(1, parseInt(parts[2], 10) || 1) : 1;
    if (!Array.from(yearSel.options).some(o => o.value === y)) {
      const opt = document.createElement('option');
      opt.value = y;
      opt.textContent = y;
      yearSel.insertBefore(opt, yearSel.options[1] || null);
    }
    yearSel.value = y;
    monthSel.value = m;
  } else {
    yearSel.value = '';
    monthSel.value = '';
    goalDpSelectedDay = new Date().getDate();
  }
  syncGoalDatePickerUI();
}

function setGoalHorizonMonths(monthsAhead) {
  const d = new Date();
  d.setMonth(d.getMonth() + Number(monthsAhead || 0));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const yearSel = document.getElementById('goal-dp-year');
  const monthSel = document.getElementById('goal-dp-month');
  if (yearSel) yearSel.value = String(y);
  if (monthSel) monthSel.value = m;
  goalDpSelectedDay = d.getDate();
  const hiddenEl = document.getElementById('goal-target-date');
  if (hiddenEl) hiddenEl.value = `${y}-${m}-${day}`;
  syncGoalDatePickerUI();
}

function clearGoalDatePicker() {
  const hiddenEl = document.getElementById('goal-target-date');
  const monthSel = document.getElementById('goal-dp-month');
  const yearSel = document.getElementById('goal-dp-year');
  const calWrap = document.getElementById('goal-dp-cal-wrap');
  if (hiddenEl) hiddenEl.value = '';
  if (monthSel) monthSel.value = '';
  if (yearSel) yearSel.value = '';
  if (calWrap) calWrap.classList.add('hidden');
  syncGoalDatePickerUI();
}

function onGoalDpSelectChange() {
  const monthSel = document.getElementById('goal-dp-month');
  const yearSel = document.getElementById('goal-dp-year');
  const hiddenEl = document.getElementById('goal-target-date');
  if (!monthSel || !yearSel || !hiddenEl) return;
  let y = yearSel.value;
  let m = monthSel.value;
  if (m && !y) {
    y = String(new Date().getFullYear() + 1);
    yearSel.value = y;
  } else if (y && !m) {
    m = String(new Date().getMonth() + 1).padStart(2, '0');
    monthSel.value = m;
  }
  if (y && m) {
    const maxDay = new Date(Number(y), Number(m), 0).getDate();
    goalDpSelectedDay = Math.min(goalDpSelectedDay || 1, maxDay);
    hiddenEl.value = `${y}-${m}-${String(goalDpSelectedDay).padStart(2, '0')}`;
  } else {
    hiddenEl.value = '';
  }
  syncGoalDatePickerUI();
}

function selectGoalDpDay(day) {
  const monthSel = document.getElementById('goal-dp-month');
  const yearSel = document.getElementById('goal-dp-year');
  const hiddenEl = document.getElementById('goal-target-date');
  if (!monthSel || !yearSel || !hiddenEl) return;
  if (!yearSel.value) yearSel.value = String(new Date().getFullYear() + 1);
  if (!monthSel.value) monthSel.value = String(new Date().getMonth() + 1).padStart(2, '0');
  goalDpSelectedDay = Number(day);
  hiddenEl.value = `${yearSel.value}-${monthSel.value}-${String(goalDpSelectedDay).padStart(2, '0')}`;
  syncGoalDatePickerUI();
}

function toggleGoalDpCalendar() {
  const calWrap = document.getElementById('goal-dp-cal-wrap');
  const monthSel = document.getElementById('goal-dp-month');
  const yearSel = document.getElementById('goal-dp-year');
  if (!calWrap) return;
  if (calWrap.classList.contains('hidden')) {
    if (monthSel && !monthSel.value) monthSel.value = String(new Date().getMonth() + 1).padStart(2, '0');
    if (yearSel && !yearSel.value) yearSel.value = String(new Date().getFullYear() + 1);
    onGoalDpSelectChange();
    calWrap.classList.remove('hidden');
  } else {
    calWrap.classList.add('hidden');
  }
  renderGoalDpCalendarGrid();
}

function syncGoalDatePickerUI() {
  const hiddenEl = document.getElementById('goal-target-date');
  const prevEl = document.getElementById('goal-dp-preview');
  const clearBtn = document.getElementById('btn-goal-dp-clear');
  const val = hiddenEl ? hiddenEl.value : '';
  if (clearBtn) clearBtn.classList.toggle('hidden', !val);
  if (prevEl) {
    if (val) {
      const parts = val.split('-').map(Number);
      const targetDt = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
      const monthsDiff = Math.max(0, Math.round((targetDt.getTime() - Date.now()) / (86400000 * 30.4375)));
      const relStr = monthsDiff >= 12
        ? `${Math.floor(monthsDiff / 12)} an${Math.floor(monthsDiff / 12) > 1 ? 's' : ''}${monthsDiff % 12 > 0 ? ` et ${monthsDiff % 12} mois` : ''}`
        : `${monthsDiff} mois`;
      prevEl.textContent = `Échéance : ${formatGoalTargetDate(val)} (dans ~${relStr})`;
    } else {
      prevEl.textContent = 'Aucune échéance sélectionnée';
    }
  }
  renderGoalDpCalendarGrid();
}

function renderGoalDpCalendarGrid() {
  const gridEl = document.getElementById('goal-dp-cal-grid');
  const monthSel = document.getElementById('goal-dp-month');
  const yearSel = document.getElementById('goal-dp-year');
  if (!gridEl || !monthSel || !yearSel || !monthSel.value || !yearSel.value) return;
  const y = Number(yearSel.value);
  const m = Number(monthSel.value);
  const firstDow = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(y, m, 0).getDate();
  let cells = '';
  for (let i = 0; i < firstDow; i++) cells += '<span></span>';
  for (let d = 1; d <= daysInMonth; d++) {
    const active = d === goalDpSelectedDay;
    cells += `<button type="button" onclick="selectGoalDpDay(${d})" class="py-1 rounded-lg text-[11px] font-bold transition ${
      active
        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs'
        : 'text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-500/20'
    }">${d}</button>`;
  }
  gridEl.innerHTML = cells;
}

function closeGoalModal() {
  const modal = document.getElementById('goal-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function deleteGoal(id) {
  const goal = (state.objectifs || []).find(g => g.id === id);
  const label = goal ? `"${goal.nom}"` : 'cet objectif';
  if (!confirm(`Supprimer définitivement l'objectif ${label} ?`)) return;
  state.objectifs = (state.objectifs || []).filter(g => g.id !== id);
  saveState();
  renderCurrentView();
  showToast('Objectif supprimé');
}

function openPocheFilter(pocheKey) {
  currentPatrimoineFilter = pocheKey;
  switchView('patrimoine');
}

function setEvoRange(rangeKey) {
  currentEvoRange = rangeKey || 'all';
  document.querySelectorAll('.evo-range-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.evoRange === currentEvoRange);
  });
  renderEvolutionChart();
  if (typeof renderMobileDashOpenExpertCharts === 'function') renderMobileDashOpenExpertCharts();
}

function parseIsoDateToTs(dateStr) {
  if (!dateStr) return 0;
  const parts = String(dateStr).split('-').map(Number);
  if (parts.length < 3) return Date.parse(dateStr) || 0;
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0).getTime();
}

function renderEvolutionChart(targetKey = 'evolution', targetElementId = 'chart-evolution') {
  const chart = getOrInitEChart(targetKey, targetElementId);
  if (!chart) return;

  const tok = getChartThemeTokens();
  const jungle = isJungleMode();
  const textColor = tok.text;
  const gridLine = tok.grid;

  const allHist = [...(state.historiquePatrimoine || [])]
    .filter(h => h && h.date)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));

  let hist = allHist;
  if (currentEvoRange !== 'all' && allHist.length > 0) {
    const latestTs = parseIsoDateToTs(allHist[allHist.length - 1].date);
    const refDate = new Date(Math.max(latestTs, Date.now()));
    const cutoff = new Date(refDate.getTime());
    if (currentEvoRange === '1m') cutoff.setMonth(cutoff.getMonth() - 1);
    else if (currentEvoRange === '3m') cutoff.setMonth(cutoff.getMonth() - 3);
    else if (currentEvoRange === '6m') cutoff.setMonth(cutoff.getMonth() - 6);
    else if (currentEvoRange === '1y') cutoff.setFullYear(cutoff.getFullYear() - 1);
    const cutoffTs = cutoff.getTime();
    const filtered = allHist.filter(h => parseIsoDateToTs(h.date) >= cutoffTs);
    hist = filtered.length > 0 ? filtered : allHist.slice(-1);
  }

  const minTs = hist.length > 0 ? parseIsoDateToTs(hist[0].date) : Date.now();
  const maxTs = hist.length > 0 ? parseIsoDateToTs(hist[hist.length - 1].date) : Date.now();
  const spanDays = Math.max(1, (maxTs - minTs) / 86400000);

  const incChecking = typeof getActiveIncludeChecking === 'function' ? getActiveIncludeChecking() : true;
  const isZoomChart = targetElementId === 'pf-evo-zoom-chart';

  let series = [];
  if (currentEvoMode === 'total') {
    series = [{
      name: incChecking ? 'Patrimoine Total' : 'Patrimoine (hors C. Courant)',
      type: 'line',
      smooth: 0.3,
      symbol: 'circle',
      symbolSize: hist.length <= 20 ? (isZoomChart ? 9 : 7) : 5,
      data: hist.map(h => {
        const rawTot = Number(h.total || 0);
        const ccVal = Number(h.compte_courant || 0);
        const val = incChecking ? rawTot : Math.max(0, Number((rawTot - ccVal).toFixed(2)));
        return [parseIsoDateToTs(h.date), val];
      }),
      lineStyle: { width: 3.5, color: isFairgroundMode() ? '#22D3EE' : (jungle ? '#059669' : (isLagoonMode() ? '#0D9488' : '#3B82F6')) },
      itemStyle: { color: isFairgroundMode() ? '#EC4899' : (jungle ? '#059669' : (isLagoonMode() ? '#0D9488' : '#3B82F6')), borderColor: '#fff', borderWidth: 2 },
      areaStyle: {
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, jungle ? [
          { offset: 0, color: 'rgba(16, 185, 129, 0.34)' },
          { offset: 1, color: 'rgba(245, 158, 11, 0.04)' }
        ] : [
          { offset: 0, color: 'rgba(59, 130, 246, 0.30)' },
          { offset: 1, color: 'rgba(124, 58, 237, 0.01)' }
        ])
      }
    }];
  } else {
    const keys = getOrderedPocheKeys(state.patrimoine).filter(k => incChecking || k !== 'compte_courant');
    series = keys.map(k => ({
      name: state.patrimoine[k].nom,
      type: 'line',
      stack: 'total',
      smooth: 0.3,
      symbolSize: hist.length <= 20 ? (isZoomChart ? 7 : 5) : 3,
      areaStyle: { opacity: 0.30 },
      lineStyle: { width: isZoomChart ? 2.4 : 1.8 },
      itemStyle: { color: state.patrimoine[k].couleur },
      data: hist.map(h => [parseIsoDateToTs(h.date), Number(h[k] || 0)])
    }));
  }

  if (typeof window.pfBuildCapsuleChartSeries === 'function') {
    const capSeries = window.pfBuildCapsuleChartSeries(hist, minTs, maxTs);
    if (capSeries) series.push(capSeries);
  }

  chart.setOption({
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#0F172A',
      borderWidth: 0,
      textStyle: { color: '#F8FAFC', fontSize: 12 },
      formatter: params => {
        if (!Array.isArray(params) || params.length === 0) return '';
        const ts = Array.isArray(params[0].value) ? params[0].value[0] : params[0].axisValue;
        const dStr = new Date(ts).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        const hide = document.documentElement.classList.contains('privacy-mode');
        const lines = params
          .filter(p => p.seriesName !== '⏳ Capsules')
          .map(p => {
            const val = Array.isArray(p.value) ? p.value[1] : p.value;
            return `${p.marker} ${p.seriesName} : <strong>${hide ? '••• €' : formatEuro(val)}</strong>`;
          });
        const capHtml = typeof window.pfGetCapsuleTooltipHtmlForTs === 'function'
          ? window.pfGetCapsuleTooltipHtmlForTs(ts)
          : '';
        return `<div style="font-weight:700;margin-bottom:4px;">${dStr}</div>${lines.join('<br/>')}${capHtml}`;
      }
    },
    legend: currentEvoMode === 'stacked' ? {
      type: isZoomChart ? 'plain' : 'scroll',
      bottom: 0,
      left: 6,
      right: 6,
      itemWidth: 14,
      itemHeight: 8,
      itemGap: isZoomChart ? 14 : 10,
      pageIconColor: '#3B82F6',
      pageIconInactiveColor: '#64748B',
      pageTextStyle: { color: textColor, fontSize: 10 },
      textStyle: { fontSize: isZoomChart ? 11.5 : 10.5, color: textColor }
    } : { show: false },
    grid: {
      left: 10,
      right: 18,
      top: 16,
      bottom: currentEvoMode === 'stacked' ? (isZoomChart ? 64 : 44) : 18,
      containLabel: true
    },
    xAxis: {
      type: 'time',
      boundaryGap: false,
      splitNumber: window.innerWidth < 640 ? 4 : 6,
      axisLine: { lineStyle: { color: gridLine } },
      axisLabel: {
        color: textColor,
        fontSize: window.innerWidth < 640 ? 10 : 11,
        hideOverlap: true,
        margin: 10,
        formatter: val => {
          const d = new Date(val);
          if (spanDays > 180) {
            return d.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' }).replace('.', '');
          }
          return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
        }
      }
    },
    yAxis: {
      type: 'value',
      scale: currentEvoMode === 'total',
      splitLine: { lineStyle: { color: gridLine } },
      axisLabel: {
        color: textColor,
        fontSize: 11,
        formatter: v => (v >= 1000 || v <= -1000) ? ((v / 1000).toFixed(0) + ' k€') : (v + ' €')
      }
    },
    series
  }, true);
  if (typeof window.pfBindEvoCapsuleChartClick === 'function') {
    window.pfBindEvoCapsuleChartClick(chart);
  }
}

function renderTreemapChart(pStats, targetKey = 'treemap', targetElementId = 'chart-treemap') {
  const chart = getOrInitEChart(targetKey, targetElementId);
  if (!chart) return;

  const dark = isDarkMode();
  const treeData = Object.values(pStats.poches).map(p => ({
    name: p.nom,
    value: Math.round(p.actuel),
    itemStyle: { color: p.couleur },
    children: (p.actifs || []).filter(a => !a.excludeFromPatrimoine && getAssetEffectiveActuel(p.key, a, p) > 0).map(a => {
      const effAct = getAssetEffectiveActuel(p.key, a, p);
      const effInv = getAssetEffectiveInvesti(p.key, a, p);
      return {
        name: a.coOwned && isLiquidityPoche(p.key, p) ? `${a.nom} (50 %)` : a.nom,
        value: Math.round(effAct),
        investi: effInv,
        actuel: effAct
      };
    })
  }));

  const isPrivate = Boolean(state.meta.privacyMode);
  chart.setOption({
    backgroundColor: 'transparent',
    tooltip: {
      backgroundColor: '#0F172A',
      borderWidth: 0,
      textStyle: { color: '#F8FAFC', fontSize: 12 },
      formatter: info => {
        const d = info.data;
        if (isPrivate) {
          if (d.investi !== undefined) {
            const pv = d.actuel - d.investi;
            const pct = d.investi > 0 ? (pv / d.investi) * 100 : 0;
            return `<strong>${d.name}</strong><br/>Valeur : ••• €<br/>Perf : ${formatPct(pct)}`;
          }
          return `<strong>${d.name}</strong><br/>Total : ••• €`;
        }
        if (d.investi !== undefined) {
          const pv = d.actuel - d.investi;
          const pct = d.investi > 0 ? (pv / d.investi) * 100 : 0;
          return `<strong>${d.name}</strong><br/>Valeur : ${formatEuro(d.actuel)}<br/>Investi : ${formatEuro(d.investi)}<br/>Perf : ${formatPct(pct)}`;
        }
        return `<strong>${d.name}</strong><br/>Total : ${formatEuro(d.value)}`;
      }
    },
    series: [{
      type: 'treemap',
      width: '100%',
      height: '92%',
      top: 4,
      roam: false,
      nodeClick: 'zoomToNode',
      breadcrumb: {
        show: true,
        bottom: 0,
        itemStyle: { color: dark ? '#1E293B' : '#E2E8F0', textStyle: { color: dark ? '#F8FAFC' : '#0F172A', fontSize: 11 } }
      },
      label: { show: true, formatter: isPrivate ? '{b}\n••• €' : '{b}\n{c} €', fontSize: 11, fontWeight: 600, color: '#FFFFFF' },
      upperLabel: { show: true, height: 24, color: '#FFFFFF', fontWeight: 700, fontSize: 11 },
      itemStyle: { borderColor: dark ? '#0F172A' : '#FFFFFF', borderWidth: 2, gapWidth: 2, borderRadius: 6 },
      data: treeData
    }]
  }, true);
}

// ============================================================================
// 7. VUE 2 : PATRIMOINE DÉTAILLÉ (Regroupé par enveloppe + tri décroissant)
// ============================================================================

/**
 * Met à jour les indicateurs visuels de tri (↑ / ↓) sur les colonnes Patrimoine.
 */
function updatePatrimoineSortIndicators() {
  const fields = ['nom', 'positions', 'unitPrice', 'investi', 'actuel', 'pv', 'weight', 'effRate'];
  fields.forEach(f => {
    const el = document.getElementById(`sort-pat-${f}`);
    if (!el) return;
    if (patrimoineSort.field === f) {
      el.textContent = patrimoineSort.dir === 'asc' ? '↑' : '↓';
      el.classList.remove('opacity-60');
      el.classList.add('text-blue-600', 'dark:text-blue-400');
    } else {
      el.textContent = '↕';
      el.classList.add('opacity-60');
      el.classList.remove('text-blue-600', 'dark:text-blue-400');
    }
  });
}

function setPatrimoineSort(field) {
  if (patrimoineSort.field === field) {
    patrimoineSort.dir = patrimoineSort.dir === 'desc' ? 'asc' : 'desc';
  } else {
    patrimoineSort.field = field;
    patrimoineSort.dir = field === 'nom' ? 'asc' : 'desc';
  }
  renderPatrimoine();
  lucide.createIcons();
}

function isPocheCollapsed(pocheKey) {
  // Replié par défaut en vue "Toutes les enveloppes" tant que l'utilisateur n'a pas déplié
  return collapsedPoches[pocheKey] !== false;
}

function togglePocheCollapse(pocheKey) {
  collapsedPoches[pocheKey] = !isPocheCollapsed(pocheKey);
  renderPatrimoine();
  lucide.createIcons();
}

function toggleAllPochesCollapse() {
  const keys = Object.keys(state.patrimoine);
  const allCollapsed = keys.every(k => isPocheCollapsed(k));
  keys.forEach(k => { collapsedPoches[k] = !allCollapsed; });
  renderPatrimoine();
  lucide.createIcons();
}

function clearPatrimoineSearch() {
  patrimoineSearchQuery = '';
  const el = document.getElementById('patrimoine-search');
  if (el) { el.value = ''; el.focus(); }
  renderPatrimoine();
  lucide.createIcons();
}

function clearBudgetSearch() {
  budgetTxSearch = '';
  const el = document.getElementById('budget-tx-search');
  if (el) { el.value = ''; el.focus(); }
  renderBudget();
  lucide.createIcons();
}

function renderPatrimoine() {
  const pStats = getPatrimoineStats();

  if (state.meta.derniereSyncMarche) {
    document.getElementById('sync-status-banner').classList.remove('hidden');
    document.getElementById('sync-status-text').textContent = `Dernière actualisation marché : ${state.meta.derniereSyncMarche}`;
  }

  // Mise à jour du bandeau Rendement annuel visé (Patrimoine)
  const patYieldGlob = document.getElementById('pat-yield-global');
  const patYieldGlobEur = document.getElementById('pat-yield-global-eur');
  const patYieldInv = document.getElementById('pat-yield-invest');
  const patPrecInt = document.getElementById('pat-precaution-interest-val');
  if (patYieldGlob) patYieldGlob.textContent = `${pStats.globalExpectedRate.toFixed(2).replace('.', ',')} % / an`;
  if (patYieldGlobEur) patYieldGlobEur.textContent = `+${formatEuroRound(pStats.globalExpectedAnnualGain)}/an`;
  if (patYieldInv) patYieldInv.textContent = `${pStats.investedExpectedRate.toFixed(2).replace('.', ',')} %`;
  if (patPrecInt) patPrecInt.textContent = `+${formatEuroRound(pStats.precautionExpectedAnnualGain)}/an`;

  // Filtres d'enveloppes (Compte courant 1er, Livrets 2e par défaut)
  const orderedAllPoches = getOrderedPocheKeys(pStats.poches).map(k => pStats.poches[k]);
  const filtersEl = document.getElementById('patrimoine-filters');
  const allButtons = [
    { key: 'all', nom: 'Toutes les enveloppes' },
    ...orderedAllPoches.map(p => ({ key: p.key, nom: p.nom }))
  ];
  filtersEl.innerHTML = allButtons.map(b => {
    const isAll = b.key === 'all';
    const dndAttrs = isAll
      ? ''
      : `draggable="true" data-poche-pill="${b.key}" title="Glisser-déposer pour réorganiser vos enveloppes" ondragstart="handlePocheDragStart(event, '${b.key}')" ondragover="handlePocheDragOver(event, '${b.key}')" ondragleave="handlePocheDragLeave(event)" ondrop="handlePocheDrop(event, '${b.key}')" ondragend="handlePocheDragEnd(event)" ontouchstart="handlePocheTouchStart(event, '${b.key}')" ontouchmove="handlePocheTouchMove(event)" ontouchend="handlePocheTouchEnd(event)"`;
    return `
    <button type="button" onclick="setPatrimoineFilter('${b.key}')" ${dndAttrs}
      class="${isAll ? '' : 'pat-poche-pill'} inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition border ${
        currentPatrimoineFilter === b.key
          ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-transparent shadow-sm'
          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
      }">
      ${isAll ? '' : '<span class="opacity-45 text-[11px] leading-none">⠿</span>'}
      <span>${b.nom}</span>
    </button>
  `;
  }).join('');

  // Enveloppes visibles : Compte courant en 1er, Livrets en 2e, puis investissements par valorisation décroissante
  const visiblePoches = sortPochesForDisplay(
    currentPatrimoineFilter === 'all'
      ? Object.values(pStats.poches)
      : (pStats.poches[currentPatrimoineFilter] ? [pStats.poches[currentPatrimoineFilter]] : Object.values(pStats.poches))
  );

  // Cartes de synthèse
  const cardsEl = document.getElementById('patrimoine-summary-cards');
  cardsEl.innerHTML = visiblePoches.map(p => {
    const rateTxt = `${p.effectiveExpectedRate.toFixed(1).replace('.', ',')} %/an`;
    const gainTxt = `+${formatEuroRound(p.expectedAnnualGain)}/an`;
    const pocheFiscalKind = p.key === 'pea' ? 'pea' : (isAssuranceViePocheKey(p.key) ? 'av' : 'generic');
    const pocheFiscalInfo = p.dateOuverture ? getFiscalOpeningInfo(p.dateOuverture, pocheFiscalKind) : null;
    return `
    <div class="pf-card p-4 relative overflow-hidden">
      <div class="absolute top-0 left-0 right-0 h-1" style="background:${p.couleur}"></div>
      <div class="flex items-center justify-between pt-1 gap-2">
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <span class="w-2.5 h-2.5 rounded-full" style="background:${p.couleur}"></span>
            <span class="text-xs font-bold text-slate-500 dark:text-slate-400">${p.nom}</span>
            <button type="button" onclick="togglePocheInvestment('${p.key}')" title="Cliquer pour basculer entre Investissement et Précaution/Liquidités"
              class="pf-tag-pill ${p.isInvestment ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}">
              ${p.isInvestment ? 'Investissement' : 'Précaution'}
            </button>
            ${pocheFiscalInfo ? `<span class="pf-tag-pill ${pocheFiscalInfo.cls}" title="${pocheFiscalInfo.detail}">${pocheFiscalInfo.badge}</span>` : ''}
          </div>
          <div class="mt-1.5 text-xl font-display font-extrabold pf-secret">${formatEuro(p.actuel)}</div>
          ${p.isInvestment
            ? `<div class="text-[11px] text-slate-400">Investi : <span class="pf-secret">${formatEuro(p.investi)}</span> · <span class="text-indigo-500 dark:text-indigo-300 font-semibold" title="${p.isWeightedAvgRate ? 'Taux moyen pondéré des comptes de cette enveloppe' : 'Rendement annuel visé sur cette enveloppe'}">${p.isWeightedAvgRate ? 'Moy.' : 'Visé'} ${rateTxt}</span></div>`
            : `<div class="text-[11px] text-slate-400">${p.actifs.length} compte${p.actifs.length > 1 ? 's' : ''} · ${p.isWeightedAvgRate ? 'Moy.' : 'Taux attendu'} : <strong class="text-emerald-600 dark:text-emerald-400">${rateTxt}</strong></div>`
          }
        </div>
        <div class="text-right shrink-0">
          <div class="flex items-center justify-end gap-1 mb-1">
            ${!(typeof window.pfIsCheckingEnvelope === 'function' ? window.pfIsCheckingEnvelope(p.key, p) : (p.key === 'compte_courant')) ? `<button type="button" onclick="window.openPocheEvoModal && window.openPocheEvoModal('${p.key}', event)" class="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 rounded-lg transition text-xs leading-none" title="Graphique d'évolution de l'enveloppe">📊</button>` : ''}
            <button type="button" onclick="editPoche('${p.key}')" class="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/15 rounded-lg transition" title="Modifier l'enveloppe & le rendement attendu">
              <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
            </button>
            <button type="button" onclick="deletePoche('${p.key}')" class="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-lg transition" title="Supprimer l'enveloppe">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
          ${p.isInvestment
            ? `<span class="inline-block px-2.5 py-1 rounded-lg text-xs font-extrabold ${p.plusValue >= 0 ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'}">${formatPct(p.perfPct)}</span>
               <div class="mt-1 text-xs font-bold pf-secret ${p.plusValue >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${p.plusValue >= 0 ? '+' : ''}${formatEuro(p.plusValue)}</div>`
            : `<span class="inline-block px-2.5 py-1 rounded-lg text-xs font-extrabold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">${rateTxt}</span>
               <div class="mt-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 pf-secret">${p.expectedAnnualGain > 0 ? `${gainTxt} attendus` : 'Liquidité disponible'}</div>`
          }
        </div>
      </div>
    </div>
  `;
  }).join('');

  // Bouton Tout replier / Tout déplier (visible uniquement si "Toutes les enveloppes")
  const toggleAllBtn = document.getElementById('btn-toggle-all-poches');
  const toggleAllLabel = document.getElementById('toggle-all-label');
  const toggleAllIcon = document.getElementById('toggle-all-icon');
  if (toggleAllBtn) {
    if (currentPatrimoineFilter === 'all') {
      toggleAllBtn.classList.remove('hidden');
      const allCollapsed = visiblePoches.length > 0 && visiblePoches.every(p => isPocheCollapsed(p.key));
      toggleAllLabel.textContent = allCollapsed ? 'Tout déplier' : 'Tout replier';
      toggleAllIcon.setAttribute('data-lucide', allCollapsed ? 'chevrons-down' : 'chevrons-up');
    } else {
      toggleAllBtn.classList.add('hidden');
    }
  }

  // En-tête de tableau adapté : 3 colonnes de données (+ Actions) en vue Précaution seule, 9 colonnes sinon
  const isSinglePrecautionView = (currentPatrimoineFilter !== 'all' && visiblePoches.length === 1 && !visiblePoches[0].isInvestment);
  const theadEl = document.getElementById('patrimoine-table-head');
  if (theadEl) {
    if (isSinglePrecautionView) {
      theadEl.innerHTML = `
        <tr class="bg-slate-50/80 dark:bg-slate-800/60 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200/70 dark:border-slate-700/60">
          <th onclick="setPatrimoineSort('nom')" class="th-sortable py-3.5 px-5 font-bold">Nom du compte <span id="sort-pat-nom" class="ml-1 opacity-60"></span></th>
          <th onclick="setPatrimoineSort('effRate')" class="th-sortable py-3.5 px-4 font-bold text-right">Taux annuel attendu <span id="sort-pat-effRate" class="ml-1 opacity-60"></span></th>
          <th onclick="setPatrimoineSort('actuel')" class="th-sortable py-3.5 px-4 font-bold text-right">Solde actuel (Poids) <span id="sort-pat-actuel" class="ml-1 opacity-60"></span></th>
          <th class="py-3.5 px-5 font-bold text-right">Actions</th>
        </tr>
      `;
    } else {
      theadEl.innerHTML = `
        <tr class="bg-slate-50/80 dark:bg-slate-800/60 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200/70 dark:border-slate-700/60">
          <th onclick="setPatrimoineSort('nom')" class="th-sortable py-3.5 px-5 font-bold">Compte / Actif & Enveloppe <span id="sort-pat-nom" class="ml-1 opacity-60"></span></th>
          <th class="py-3.5 px-3 font-bold">Ticker / ISIN</th>
          <th onclick="setPatrimoineSort('positions')" class="th-sortable py-3.5 px-3 font-bold text-right">Quantité <span id="sort-pat-positions" class="ml-1 opacity-60"></span></th>
          <th onclick="setPatrimoineSort('unitPrice')" class="th-sortable py-3.5 px-3 font-bold text-right">Prix actuel <span id="sort-pat-unitPrice" class="ml-1 opacity-60"></span></th>
          <th onclick="setPatrimoineSort('investi')" class="th-sortable py-3.5 px-3 font-bold text-right">Investi <span id="sort-pat-investi" class="ml-1 opacity-60"></span></th>
          <th onclick="setPatrimoineSort('actuel')" class="th-sortable py-3.5 px-3 font-bold text-right">Solde / Valeur <span id="sort-pat-actuel" class="ml-1 opacity-60"></span></th>
          <th onclick="setPatrimoineSort('pv')" class="th-sortable py-3.5 px-3 font-bold text-right">+/- Value / Intérêts <span id="sort-pat-pv" class="ml-1 opacity-60"></span></th>
          <th onclick="setPatrimoineSort('weight')" class="th-sortable py-3.5 px-3 font-bold text-right">Poids <span id="sort-pat-weight" class="ml-1 opacity-60"></span></th>
          <th class="py-3.5 px-5 font-bold text-right">Actions</th>
        </tr>
      `;
    }
  }

  // Construction du tableau REGROUPÉ PAR ENVELOPPE + RECHERCHE + TRI + ACCORDÉON
  const query = patrimoineSearchQuery.trim().toLowerCase();
  const clearPatBtn = document.getElementById('btn-clear-pat-search');
  if (clearPatBtn) clearPatBtn.classList.toggle('hidden', !patrimoineSearchQuery);
  let totalAssetsCount = 0;
  let htmlRows = '';

  visiblePoches.forEach(p => {
    const pocheRate = typeof p.tauxAttendu === 'number' ? p.tauxAttendu : getDefaultExpectedRate(p.key, p.categorieRisque, p.isInvestment);
    const isLiqPoche = isLiquidityPoche(p.key, p);
    let assets = p.actifs.map(a => {
      const isExcluded = Boolean(a.excludeFromPatrimoine);
      const isCo = Boolean(a.coOwned && isLiqPoche);
      const effAct = getAssetEffectiveActuel(p.key, a, p);
      const effInv = getAssetEffectiveInvesti(p.key, a, p);
      const pv = effAct - effInv;
      const perf = effInv > 0 ? (pv / effInv) * 100 : 0;
      const weight = (!isExcluded && pStats.totalActuel > 0) ? (effAct / pStats.totalActuel) * 100 : 0;
      const unitPrice = a.prixActuel > 0 ? a.prixActuel : (Number(a.positions) > 0 ? Number(a.actuel) / Number(a.positions) : 0);
      const hasCustomRate = a.tauxAttendu !== null && a.tauxAttendu !== undefined && a.tauxAttendu !== '' && !isNaN(Number(a.tauxAttendu));
      const effRate = hasCustomRate ? Number(a.tauxAttendu) : pocheRate;
      const annualInt = isExcluded ? 0 : (effAct * (effRate / 100));
      return { ...a, effAct, effInv, isExcluded, isCo, isLiqPoche, pv, perf, weight, unitPrice, effRate, annualInt };
    });

    if (query) {
      assets = assets.filter(a =>
        (a.nom || '').toLowerCase().includes(query) ||
        (a.ticker || '').toLowerCase().includes(query) ||
        (a.isin || '').toLowerCase().includes(query) ||
        (a.coingeckoId || '').toLowerCase().includes(query) ||
        (p.nom || '').toLowerCase().includes(query)
      );
      if (assets.length === 0) return;
    }

    const dirMult = patrimoineSort.dir === 'asc' ? 1 : -1;
    assets.sort((a, b) => {
      const f = patrimoineSort.field;
      if (f === 'nom') return (a.nom || '').localeCompare(b.nom || '', 'fr') * dirMult;
      return ((Number(a[f]) || 0) - (Number(b[f]) || 0)) * dirMult;
    });

    totalAssetsCount += assets.length;
    const pocheWeight = pStats.totalActuel > 0 ? (p.actuel / pStats.totalActuel) * 100 : 0;
    const isCollapsed = currentPatrimoineFilter === 'all' && !query && isPocheCollapsed(p.key);
    const itemUnit = p.isInvestment ? 'actif' : 'compte';

    if (currentPatrimoineFilter === 'all') {
      htmlRows += `
        <tr onclick="togglePocheCollapse('${p.key}')" class="poche-group-row bg-slate-100/90 dark:bg-slate-800/80 border-t-2 border-slate-200 dark:border-slate-700">
          <td colspan="4" class="py-2.5 px-5">
            <div class="flex items-center gap-2.5 flex-wrap">
              <i data-lucide="${isCollapsed ? 'chevron-right' : 'chevron-down'}" class="w-4 h-4 text-slate-400"></i>
              <span class="w-3 h-3 rounded-full" style="background:${p.couleur}"></span>
              <span class="font-display font-extrabold text-xs uppercase tracking-wider">${p.nom}</span>
              <span class="text-[11px] font-semibold text-slate-400">(${assets.length} ${itemUnit}${assets.length > 1 ? 's' : ''})</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">Visé ${p.effectiveExpectedRate.toFixed(1).replace('.', ',')} %/an</span>
            </div>
          </td>
          <td class="py-2.5 px-3 text-right text-xs font-bold text-slate-500 dark:text-slate-400 pf-secret">${p.isInvestment ? formatEuro(p.investi) : '—'}</td>
          <td class="py-2.5 px-3 text-right text-xs font-extrabold pf-secret">${formatEuro(p.actuel)}</td>
          <td class="py-2.5 px-3 text-right text-xs font-bold ${p.isInvestment ? (p.plusValue >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400') : 'text-emerald-600 dark:text-emerald-400'}">
            ${p.isInvestment ? formatPct(p.perfPct) : (p.expectedAnnualGain > 0 ? `<span class="pf-secret">+${formatEuroRound(p.expectedAnnualGain)}/an</span>` : '—')}
          </td>
          <td class="py-2.5 px-3 text-right text-xs font-bold text-slate-500 dark:text-slate-400">${pocheWeight.toFixed(1).replace('.', ',')} %</td>
          <td class="py-2.5 px-5 text-right">
            <span class="text-[10px] font-semibold text-slate-400">${isCollapsed ? 'Déplier' : 'Replier'}</span>
          </td>
        </tr>
      `;
    }

    if (isCollapsed) return;

    assets.forEach(a => {
      const isAvPoche = isAssuranceViePocheKey(p.key);
      const isAvFe = isAvPoche && a.supportType === 'fonds_euros';
      const isAvUc = isAvPoche && !isAvFe;
      const assetFiscalKind = isAvPoche ? 'av' : ((p.key === 'livrets' && isPelAccountName(a.nom)) ? 'pel' : 'generic');
      const assetFiscal = a.dateOuverture ? getFiscalOpeningInfo(a.dateOuverture, assetFiscalKind) : null;
      const assetFiscalPill = assetFiscal ? `<span class="pf-tag-pill ${assetFiscal.cls}" title="${assetFiscal.detail}">${assetFiscal.badge}</span>` : '';
      const avSupportPill = isAvPoche
        ? (isAvFe
          ? '<span class="pf-tag-pill bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" title="Support sécurisé · côté Sécurité en 3D">🛡️ Fonds Euros</span>'
          : '<span class="pf-tag-pill bg-pink-50 dark:bg-pink-500/15 text-pink-700 dark:text-pink-300" title="Support dynamique · côté Risque en 3D">📈 UC</span>')
        : '';
      const excludedPill = a.isExcluded
        ? '<span class="pf-asset-excluded-badge" title="Exclu de tous les calculs du patrimoine">🚫 Hors patrimoine</span>'
        : '';
      const foyerOwnerPill = a._foyerOwnerName
        ? `<span class="pf-foyer-owner-pill ${a._foyerShared ? 'is-shared' : ''}">${typeof window.pfBuildInlineOwnerHtml === 'function' ? window.pfBuildInlineOwnerHtml(a._foyerOwnerMeta, a._foyerOwnerName, a._foyerShared) : ((a._foyerShared ? '🏡 ' : '👤 ') + _pfEscAcc(a._foyerOwnerName))}</span>`
        : '';
      const coOwnedPill = (a.isCo
        ? `<span class="pf-asset-coowned-badge" title="Compte co-détenu : 50 % pris en compte">👥 50 %${a.coOwnerName ? ' · ' + _pfEscAcc(a.coOwnerName) : ''}</span>`
        : '') + (foyerOwnerPill ? ' ' + foyerOwnerPill : '');
      const rowDimCls = a.isExcluded ? ' pf-asset-excluded-row' : '';
      const isPrivateOtherChecking = Boolean(a._foyerPrivateChecking);
      const rawDispValHtml = a.isExcluded
        ? `<span class="line-through opacity-70">${formatEuro(a.actuel)}</span>`
        : (a.isCo
          ? `${formatEuro(a.effAct)}<div class="text-[10px] font-medium text-slate-400">Solde 100 % : ${formatEuro(a.actuel)}</div>`
          : formatEuro(a.actuel));
      const dispValHtml = isPrivateOtherChecking
        ? `<span class="pf-foyer-private-blur" title="Compte courant individuel privé (exclu du total)">${rawDispValHtml}</span><div class="text-[9.5px] font-semibold text-slate-400">🔒 Privé · hors total</div>`
        : rawDispValHtml;
      const liqActionBtns = a.isLiqPoche
        ? (isPrivateOtherChecking
          ? `<span class="inline-flex items-center justify-center p-1.5 text-slate-400 opacity-65 text-xs select-none" title="Compte courant individuel privé — historique indisponible">🔒</span>`
          : `${!a.syncWithBudget ? `<button onclick="openAccountOpModal('${p.key}', '${a.id}')" class="p-1.5 text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 rounded-lg transition" title="Ajouter une opération"><i data-lucide="plus" class="w-3.5 h-3.5"></i></button>` : ''}<button onclick="openAccountHistoryModal('${p.key}', '${a.id}')" class="p-1.5 text-sky-500 hover:bg-sky-50 dark:hover:bg-sky-500/15 rounded-lg transition" title="Historique des opérations"><i data-lucide="history" class="w-3.5 h-3.5"></i></button>`)
        : '';

      if (isSinglePrecautionView) {
        htmlRows += `
          <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition${rowDimCls}">
            <td class="py-3.5 px-5">
              <div class="font-bold flex items-center gap-2">
                <span>${a.nom}</span>
              </div>
              <div class="mt-0.5 flex items-center gap-1 flex-wrap">
                <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  <span class="w-1.5 h-1.5 rounded-full" style="background:${p.couleur}"></span>
                  ${p.nom}
                </span>
                ${a.syncWithBudget ? '<span class="pf-tag-pill bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-300" title="Solde synchronisé en temps réel avec le Budget mensuel">⚡ Synchro Budget</span>' : ''}
                ${coOwnedPill}
                ${excludedPill}
                ${assetFiscalPill}
              </div>
            </td>
            <td class="py-3.5 px-4 text-right">
              <span class="inline-block px-2.5 py-0.5 rounded-lg text-xs font-extrabold ${a.effRate > 0 ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}">
                ${a.effRate.toFixed(2).replace(/\.?0+$/, '').replace('.', ',')} % / an
              </span>
              ${a.annualInt > 0 ? `<div class="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5 pf-secret">+${formatEuroRound(a.annualInt)}/an attendus</div>` : ''}
            </td>
            <td class="py-3.5 px-4 text-right">
              <div class="font-extrabold text-sm pf-secret">${dispValHtml}</div>
              <div class="text-[11px] text-slate-400">${a.isExcluded ? 'Exclu' : a.weight.toFixed(1).replace('.', ',') + ' % du patrimoine'}</div>
            </td>
            <td class="py-3.5 px-5 text-right whitespace-nowrap">
              ${liqActionBtns}
              <button onclick="editAsset('${p.key}', '${a.id}')" class="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/15 rounded-lg transition" title="Modifier">
                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
              </button>
              <button onclick="deleteAsset('${p.key}', '${a.id}')" class="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-lg transition" title="Supprimer">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </td>
          </tr>
        `;
      } else if (!p.isInvestment || isAvFe) {
        htmlRows += `
          <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition${rowDimCls}">
            <td class="py-3.5 px-5">
              <div class="font-bold flex items-center gap-2">
                <span>${a.nom}</span>
              </div>
              <div class="mt-0.5 flex items-center gap-1 flex-wrap">
                <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  <span class="w-1.5 h-1.5 rounded-full" style="background:${p.couleur}"></span>
                  ${p.nom}
                </span>
                ${avSupportPill}
                ${a.syncWithBudget ? '<span class="pf-tag-pill bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-300" title="Solde synchronisé en temps réel avec le Budget mensuel">⚡ Synchro Budget</span>' : ''}
                ${coOwnedPill}
                ${excludedPill}
                ${assetFiscalPill}
              </div>
            </td>
            <td colspan="4" class="py-3.5 px-3 text-xs text-slate-500 dark:text-slate-400">
              <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold ${a.effRate > 0 ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}">
                Taux attendu : ${a.effRate.toFixed(2).replace(/\.?0+$/, '').replace('.', ',')} %/an
              </span>
            </td>
            <td class="py-3.5 px-3 text-right font-extrabold pf-secret">${dispValHtml}</td>
            <td class="py-3.5 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400">
              ${a.annualInt > 0 ? `<span class="pf-secret text-xs">+${formatEuroRound(a.annualInt)}/an</span><span class="block text-[10px] text-slate-400 font-medium">attendus</span>` : '<span class="text-xs text-slate-400 font-normal">—</span>'}
            </td>
            <td class="py-3.5 px-3 text-right text-xs text-slate-400">${a.isExcluded ? '—' : a.weight.toFixed(1).replace('.', ',') + ' %'}</td>
            <td class="py-3.5 px-5 text-right whitespace-nowrap">
              ${liqActionBtns}
              <button onclick="editAsset('${p.key}', '${a.id}')" class="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/15 rounded-lg transition" title="Modifier">
                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
              </button>
              <button onclick="deleteAsset('${p.key}', '${a.id}')" class="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-lg transition" title="Supprimer">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </td>
          </tr>
        `;
      } else {
        htmlRows += `
          <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition${rowDimCls}">
            <td class="py-3.5 px-5">
              <div class="font-bold flex items-center gap-2">
                <span>${a.nom}</span>
                ${a.lastSyncStatus === 'ok' ? `<span class="pf-sync-dot pf-sync-dot-ok" title="Cours trouvé et mis à jour${a.lastSyncAt ? ' (' + a.lastSyncAt + ')' : ''}"></span>` : ''}
                ${a.lastSyncStatus === 'error' ? `<span class="pf-sync-dot pf-sync-dot-err" title="Cours introuvable lors de la mise à jour${a.lastSyncAt ? ' (' + a.lastSyncAt + ')' : ''} — vérifiez le ticker ou l'ISIN"></span>` : ''}
              </div>
              <div class="mt-0.5 flex items-center gap-1 flex-wrap">
                <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  <span class="w-1.5 h-1.5 rounded-full" style="background:${p.couleur}"></span>
                  ${p.nom}
                </span>
                ${a.syncWithBudget ? '<span class="pf-tag-pill bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-300" title="Solde synchronisé en temps réel avec le Budget mensuel">⚡ Synchro Budget</span>' : ''}
                ${coOwnedPill}
                ${excludedPill}
                ${avSupportPill}
                ${a.nature === 'investment' ? '<span class="pf-tag-pill bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300">Invest.</span>' : ''}
                ${a.nature === 'precaution' ? '<span class="pf-tag-pill bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300">Précaution</span>' : ''}
                ${assetFiscalPill}
              </div>
            </td>
            <td class="py-3.5 px-3">
              ${a.ticker ? `<span class="inline-block px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300">${a.ticker}</span>` : '<span class="text-xs text-slate-400">—</span>'}
              ${a.isin ? `<div class="text-[10px] text-slate-400 font-mono mt-0.5">${a.isin}</div>` : ''}
            </td>
            <td class="py-3.5 px-3 text-right font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">${formatQty(a.positions)}</td>
            <td class="py-3.5 px-3 text-right text-xs text-slate-500 dark:text-slate-400 pf-secret">${a.unitPrice > 0 ? formatEuro(a.unitPrice) : '—'}</td>
            <td class="py-3.5 px-3 text-right text-slate-500 dark:text-slate-400 pf-secret">${formatEuro(a.investi)}</td>
            <td class="py-3.5 px-3 text-right font-extrabold pf-secret">${dispValHtml}</td>
            <td class="py-3.5 px-3 text-right font-bold ${a.pv >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">
              <span class="pf-secret">${a.isExcluded ? '—' : (a.pv >= 0 ? '+' : '') + formatEuro(a.pv)}</span>
              <span class="block text-[11px] font-semibold">${a.isExcluded ? '' : formatPct(a.perf)}</span>
            </td>
            <td class="py-3.5 px-3 text-right text-xs text-slate-400">${a.isExcluded ? '—' : a.weight.toFixed(1).replace('.', ',') + ' %'}</td>
            <td class="py-3.5 px-5 text-right whitespace-nowrap">
              ${liqActionBtns}
              <button onclick="editAsset('${p.key}', '${a.id}')" class="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/15 rounded-lg transition" title="Modifier">
                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
              </button>
              <button onclick="deleteAsset('${p.key}', '${a.id}')" class="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-lg transition" title="Supprimer">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </td>
          </tr>
        `;
      }
    });
  });

  if (!htmlRows) {
    const emptyColspan = isSinglePrecautionView ? 4 : 9;
    htmlRows = `<tr><td colspan="${emptyColspan}" class="py-10 text-center text-xs text-slate-400">Aucun compte ou actif trouvé pour cette recherche ou cette enveloppe.</td></tr>`;
  }

  document.getElementById('patrimoine-count').textContent = `${totalAssetsCount} ligne${totalAssetsCount > 1 ? 's' : ''}`;
  document.getElementById('patrimoine-table-body').innerHTML = htmlRows;
  updatePatrimoineSortIndicators();
  if ((isMinimalMode() || getUiMode() === 'simplified') && typeof renderMinimalPatrimoine === 'function') renderMinimalPatrimoine();
}

function setPatrimoineFilter(key) {
  currentPatrimoineFilter = key;
  renderPatrimoine();
  lucide.createIcons();
}

// ============================================================================
// 8. VUE 3 : BUDGET MENSUEL
// ============================================================================

function getBudgetDepPalette() {
  if (isFairgroundMode()) return ['#EC4899', '#22D3EE', '#F97316', '#A855F7', '#FACC15', '#38BDF8', '#F43F5E', '#10B981'];
  if (isJungleMode()) return ['#059669', '#16A34A', '#65A30D', '#F59E0B', '#0D9488', '#FB7185', '#84CC16', '#EAB308'];
  if (isLagoonMode()) return ['#0284C7', '#0D9488', '#FB7185', '#F59E0B', '#06B6D4', '#38BDF8', '#14B8A6', '#F97316'];
  return ['#3B82F6', '#EC4899', '#F59E0B', '#10B981', '#06B6D4', '#F43F5E', '#6366F1', '#14B8A6'];
}

function hexToRgba(hex, alpha = 0.15) {
  const clean = String(hex || '#3B82F6').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (isNaN(num)) return `rgba(59, 130, 246, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getBudgetCategoryColor(cat, type = 'depense') {
  if (type === 'epargne' || cat === 'Épargne') return '#8B5CF6';
  if (type === 'revenu') {
    const revPalette = ['#10B981', '#0D9488', '#06B6D4', '#22C55E', '#14B8A6', '#34D399'];
    const idx = (state.budget.categoriesRevenus || []).indexOf(cat);
    return revPalette[(idx >= 0 ? idx : 0) % revPalette.length];
  }
  const palette = getBudgetDepPalette();
  const deps = ['Épargne', ...(state.budget.categoriesDepenses || []).filter(c => c !== 'Épargne')];
  const idx = deps.indexOf(cat);
  if (idx >= 0) return palette[idx % palette.length];
  let hash = 0;
  for (let i = 0; i < String(cat || '').length; i++) hash = ((hash << 5) - hash) + String(cat).charCodeAt(i);
  return palette[Math.abs(hash) % palette.length];
}

function setBudgetTxFilter(filterType) {
  budgetTxFilter = filterType;
  renderBudget();
  lucide.createIcons();
}

function toggleBudgetTypeTagFilter(typeKey) {
  budgetTxFilter = (budgetTxFilter === typeKey) ? 'all' : typeKey;
  playFX('tab');
  renderBudget();
  lucide.createIcons();
}

function toggleBudgetCatTagFilter(encodedCat) {
  const cat = decodeURIComponent(encodedCat);
  budgetTxCategoryFilter = (budgetTxCategoryFilter === cat) ? '' : cat;
  playFX('tab');
  renderBudget();
  lucide.createIcons();
}

function clearAllBudgetTxFilters() {
  budgetTxFilter = 'all';
  budgetTxCategoryFilter = '';
  budgetTxSearch = '';
  const searchEl = document.getElementById('budget-tx-search');
  if (searchEl) searchEl.value = '';
  playFX('tab');
  renderBudget();
  lucide.createIcons();
}

function setBudgetDonutMode(mode) {
  budgetDonutMode = mode === 'expected' ? 'expected' : 'actual';
  playFX('tab');
  renderBudget();
  lucide.createIcons();
}

function updateInlineExpected(type, encodedCat, value) {
  const cat = decodeURIComponent(encodedCat);
  setMonthExpected(selectedMonth, type, cat, value, false);
}

function renderBudget() {
  if (typeof window.pfMultiBudgetEnsure === 'function') window.pfMultiBudgetEnsure();
  if (typeof window.pfRenderPcMultiBudgetBar === 'function') window.pfRenderPcMultiBudgetBar();
  if (typeof window.renderBudgetGamificationStrip === 'function') window.renderBudgetGamificationStrip();
  const b = getBudgetStats(selectedMonth);
  const dark = isDarkMode();

  document.getElementById('budget-month-label').textContent = formatMonthLabel(selectedMonth);

  // Synchroniser le champ Solde de début de mois
  const startBalEl = document.getElementById('budget-start-balance');
  if (startBalEl && document.activeElement !== startBalEl) {
    startBalEl.value = b.soldeDebut ? b.soldeDebut : '';
  }

  // 1. Cartouche Total Revenus attendus
  document.getElementById('budget-kpi-revenus').textContent = formatEuro(b.totalRevenusAttendus);
  const revSubEl = document.getElementById('budget-kpi-revenus-sub');
  if (revSubEl) {
    const defLink = b.totalRevenusAttendus <= 0
      ? ` · <button type="button" onclick="openCatModal()" class="text-emerald-600 dark:text-emerald-400 font-bold hover:underline">Définir mes attendus</button>`
      : '';
    revSubEl.innerHTML = `Déjà reçus : <strong class="text-slate-600 dark:text-slate-300 pf-secret">${formatEuro(b.revenus)}</strong>${defLink}`;
  }

  // 2. Cartouche Total Dépenses attendues
  document.getElementById('budget-kpi-depenses').textContent = formatEuro(b.totalDepensesAttendues);
  const depSubEl = document.getElementById('budget-kpi-depenses-sub');
  if (depSubEl) {
    const defLink = b.totalDepensesAttendues <= 0
      ? ` · <button type="button" onclick="openCatModal()" class="text-rose-500 font-bold hover:underline">Définir mes attendus</button>`
      : '';
    depSubEl.innerHTML = `Déjà réalisées : <strong class="text-slate-600 dark:text-slate-300 pf-secret">${formatEuro(b.depenses)}</strong>${defLink}`;
  }

  // 3. Cartouche Solde compte courant prévisionnel en fin de mois
  const resteEl = document.getElementById('budget-kpi-reste');
  resteEl.textContent = formatEuro(b.soldePrevisionnelFinMois);
  resteEl.className = `mt-2 text-2xl font-display font-extrabold pf-secret ${b.soldePrevisionnelFinMois >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-rose-600 dark:text-rose-400'}`;

  const soldeActuelEl = document.getElementById('budget-kpi-solde-actuel');
  if (soldeActuelEl) {
    soldeActuelEl.textContent = `Solde actuel : ${formatEuro(b.soldeActuel)}`;
  }
  const soldeDetailEl = document.getElementById('budget-kpi-solde-detail');
  if (soldeDetailEl) {
    const fluxPrvSign = b.fluxNetPrevisionnel >= 0 ? '+' : '';
    const fluxActSign = b.fluxNetActuel >= 0 ? '+' : '';
    soldeDetailEl.textContent = `Début : ${formatEuroRound(b.soldeDebut)} · Flux prév. : ${fluxPrvSign}${formatEuroRound(b.fluxNetPrevisionnel)} (actuel ${fluxActSign}${formatEuroRound(b.fluxNetActuel)})`;
  }

  // 4. Cartouche Taux d'épargne attendu
  document.getElementById('budget-kpi-taux').textContent = `${b.tauxEpargneAttendu.toFixed(1).replace('.', ',')} %`;
  const epValEl = document.getElementById('budget-kpi-epargne-val');
  if (epValEl) {
    epValEl.textContent = `En cours : ${b.tauxEpargneEnCours.toFixed(1).replace('.', ',')} % · Épargné : ${formatEuro(b.epargne)}`;
  }

  // Tableau Sources de revenus (avec attendus modifiables en ligne + calculatrice Mode Expert)
  const revEl = document.getElementById('budget-revenus-list');
  const expRevMap = b.expected.revenus || {};
  const orderedRevenus = state.budget.categoriesRevenus.map(cat => [cat, b.parSourceRevenu[cat] || 0, Number(expRevMap[cat]) || 0]);
  revEl.innerHTML = orderedRevenus
    .map(([cat, val, expVal]) => {
      const pct = expVal > 0 ? Math.min(100, (val / expVal) * 100) : (b.revenus > 0 ? (val / b.revenus) * 100 : 0);
      const ratioTxt = expVal > 0 ? `${((val / expVal) * 100).toFixed(0)} %` : (b.revenus > 0 ? `${pct.toFixed(0)} %` : '0 %');
      const enc = encodeURIComponent(cat);
      const hasSub = hasSubchargesFor(selectedMonth, 'revenu', cat);
      return `
        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-2 text-xs font-semibold">
            <span class="truncate">${cat}</span>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="pf-secret font-bold text-emerald-600 dark:text-emerald-400">${formatEuro(val)}</span>
              <span class="text-slate-400 font-normal">/</span>
              <input type="number" min="0" step="10" value="${expVal || ''}" placeholder="Attendu €"
                onchange="updateInlineExpected('revenu', '${enc}', this.value)"
                title="Revenu attendu pour ${cat} (€)"
                class="pf-input pf-inline-cap-input pf-secret" />
              <button type="button" onclick="openSubchargesModal('revenu', '${enc}')" title="Calculer le détail des sous-postes (Mode Expert)"
                class="pf-expert-only p-1 rounded-lg transition ${hasSub ? 'text-indigo-500 bg-indigo-50 dark:bg-indigo-500/20' : 'text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-800'}">
                <i data-lucide="calculator" class="w-3.5 h-3.5"></i>
              </button>
              <span class="text-[10px] text-slate-400 font-normal w-8 text-right">${ratioTxt}</span>
            </div>
          </div>
          <div class="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
            <div class="bg-gradient-to-r from-emerald-400 to-teal-500 h-2 rounded-full transition-all duration-500" style="width:${pct.toFixed(1)}%"></div>
          </div>
        </div>
      `;
    }).join('');

  // Mise à jour des badges & de la grande jauge élégante « Taux d'épargne attendu » (V6.1.2)
  const gStatus = document.getElementById('budget-gauge-status-pill');
  const gCur = document.getElementById('budget-gauge-current');
  const gExp = document.getElementById('budget-gauge-expected');
  if (gStatus) gStatus.textContent = `${b.tauxEpargneAttendu.toFixed(1).replace('.', ',')} %`;
  if (gCur) gCur.textContent = `${b.tauxEpargneEnCours.toFixed(1).replace('.', ',')} % (${formatEuroRound(b.epargne)})`;
  if (gExp) gExp.textContent = `${formatEuroRound(b.epargneAttendue)}`;

  const tokGauge = getChartThemeTokens();
  const gaugeGrad = isFairgroundMode()
    ? [{ offset: 0, color: '#EC4899' }, { offset: 0.55, color: '#F59E0B' }, { offset: 1, color: '#22D3EE' }]
    : (isJungleMode()
      ? [{ offset: 0, color: '#059669' }, { offset: 0.6, color: '#10B981' }, { offset: 1, color: '#84CC16' }]
      : (isLagoonMode()
        ? [{ offset: 0, color: '#0369A1' }, { offset: 0.55, color: '#0EA5E9' }, { offset: 1, color: '#10B981' }]
        : [{ offset: 0, color: '#3B82F6' }, { offset: 0.55, color: '#6366F1' }, { offset: 1, color: '#10B981' }]));

  const gauge = getOrInitEChart('savingsGauge', 'chart-savings-gauge');
  if (gauge) {
    gauge.setOption({
      backgroundColor: 'transparent',
      series: [{
        type: 'gauge',
        startAngle: 195,
        endAngle: -15,
        min: 0,
        max: 50,
        splitNumber: 5,
        radius: '96%',
        center: ['50%', '66%'],
        progress: {
          show: true,
          width: 20,
          roundCap: true,
          itemStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 1, 0, gaugeGrad),
            shadowBlur: 12,
            shadowColor: isFairgroundMode() ? 'rgba(236,72,153,0.4)' : 'rgba(16,185,129,0.28)'
          }
        },
        axisLine: {
          roundCap: true,
          lineStyle: {
            width: 20,
            color: [[1, isFairgroundMode() ? 'rgba(244,114,182,0.18)' : (dark ? '#1E293B' : '#E2E8F0')]]
          }
        },
        pointer: { show: false },
        axisTick: {
          show: true,
          distance: -28,
          length: 4,
          splitNumber: 2,
          lineStyle: { color: tokGauge.text, width: 1, opacity: 0.45 }
        },
        splitLine: {
          show: true,
          distance: -30,
          length: 8,
          lineStyle: { color: tokGauge.text, width: 1.5, opacity: 0.65 }
        },
        axisLabel: {
          show: true,
          distance: -44,
          color: tokGauge.text,
          fontSize: 10,
          formatter: v => `${v}%`
        },
        title: {
          show: true,
          offsetCenter: [0, '18%'],
          fontSize: 11,
          fontWeight: 600,
          color: tokGauge.text
        },
        detail: {
          valueAnimation: true,
          offsetCenter: [0, '-10%'],
          fontSize: 28,
          fontWeight: 800,
          color: isFairgroundMode() ? '#FFF7FB' : (dark ? '#F8FAFC' : tokGauge.textStrong),
          formatter: () => `${b.tauxEpargneAttendu.toFixed(1).replace('.', ',')} %`
        },
        data: [{ value: Math.max(0, Math.min(50, b.tauxEpargneAttendu)), name: b.tauxEpargneAttendu >= 20 ? 'Excellent rythme !' : "Objectif d'épargne" }]
      }]
    }, true);
  }

  // Carte 3 : « Équilibre du mois » — affichée UNIQUEMENT si les dépenses surpassent nettement les revenus (comble la zone blanche sans alourdir sinon)
  const balCard = document.getElementById('budget-balance-card');
  if (balCard) {
    const nbRevCats = (state.budget.categoriesRevenus || []).length;
    const nbDepCats = (state.budget.categoriesDepenses || []).filter(c => c !== 'Épargne').length + 1;
    const shouldShowBalance = (nbDepCats - nbRevCats) >= 2;
    balCard.classList.toggle('hidden', !shouldShowBalance);
    if (shouldShowBalance) {
      const activeMonthTxs = b.txs.filter(t => !t.isNeutral && !t.isHidden);
      const depFixes = activeMonthTxs.filter(t => t.type === 'depense' && !isSavingsTx(t) && t.depenseTag === 'fixe').reduce((s, t) => s + Number(t.montant || 0), 0);
      const depVars = Math.max(0, b.depenses - depFixes);
      const epVal = b.epargneAttendue > 0 ? b.epargneAttendue : b.epargne;
      const revRef = b.totalRevenusAttendus > 0 ? b.totalRevenusAttendus : b.revenus;
      const depTotalRef = b.totalDepensesAttendues > 0 ? b.totalDepensesAttendues : b.depenses;
      // Si aucune opération fixe encore taguée ce mois, utiliser le prévisionnel global en dépenses
      const showFixes = depFixes > 0 ? depFixes : 0;
      const showVars = depFixes > 0 ? Math.max(depVars, Math.max(0, depTotalRef - depFixes)) : depTotalRef;
      const resteDisp = Math.max(0, revRef - showFixes - showVars - epVal);
      const denom = Math.max(1, showFixes + showVars + epVal + resteDisp);

      const segments = [
        { label: 'Charges fixes', val: showFixes, pct: (showFixes / denom) * 100, color: '#3B82F6' },
        { label: depFixes > 0 ? 'Variables & autres' : 'Dépenses attendues', val: showVars, pct: (showVars / denom) * 100, color: '#F43F5E' },
        { label: 'Épargne', val: epVal, pct: (epVal / denom) * 100, color: '#8B5CF6' },
        { label: 'Reste disponible', val: resteDisp, pct: (resteDisp / denom) * 100, color: '#10B981' }
      ].filter(seg => seg.val > 0 || seg.label === 'Reste disponible');

      const barEl = document.getElementById('budget-balance-bar');
      const pillsEl = document.getElementById('budget-balance-pills');
      if (barEl) {
        barEl.innerHTML = segments.map(s => `
          <div style="width:${s.pct.toFixed(1)}%; background:${s.color};" title="${s.label} : ${formatEuroRound(s.val)} (${s.pct.toFixed(0)} %)" class="h-full transition-all duration-500"></div>
        `).join('');
      }
      if (pillsEl) {
        pillsEl.innerHTML = segments.map(s => `
          <div class="pf-soft-panel flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
            <span class="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
              <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${s.color}"></span>
              <span class="truncate">${s.label}</span>
            </span>
            <span class="font-extrabold text-xs pf-secret shrink-0">${formatEuroRound(s.val)}</span>
          </div>
        `).join('');
      }
    }
  }

  // Gérer bascule Mois / Année
  document.getElementById('btn-budget-view-month').classList.toggle('active', budgetViewMode === 'month');
  document.getElementById('btn-budget-view-year').classList.toggle('active', budgetViewMode === 'year');
  document.getElementById('budget-monthly-content').classList.toggle('hidden', budgetViewMode !== 'month');
  document.getElementById('budget-annual-content').classList.toggle('hidden', budgetViewMode !== 'year');
  if (budgetViewMode === 'year') {
    if ((isMinimalMode() || getUiMode() === 'simplified') && typeof renderMinimalBudget === 'function') {
      renderMinimalBudget();
    } else {
      renderAnnualBudget();
    }
    return;
  }

  const depColors = getBudgetDepPalette();
  const expDepMap = b.expected.depenses || {};
  const epCap = Number(b.epargneAttendue) || 0;

  // Toutes les catégories de dépenses + Épargne en tête pour édition directe des plafonds
  const orderedDepCats = ['Épargne', ...state.budget.categoriesDepenses.filter(c => c !== 'Épargne')];

  // Alertes automatiques de seuils Budget (80% vigilance / > 100% strictement dépassé)
  const alertsBanner = document.getElementById('budget-alerts-banner');
  const alertsListEl = document.getElementById('budget-alerts-list');
  const alertsTitleEl = document.getElementById('budget-alerts-title');
  if (alertsBanner && alertsListEl) {
    const budgetAlerts = [];
    orderedDepCats.filter(c => c !== 'Épargne').forEach(cat => {
      const cap = Number(expDepMap[cat]) || 0;
      const val = b.parCatDepense[cat] || 0;
      if (cap > 0 && val > 0) {
        const pct = (val / cap) * 100;
        if (val > cap + 0.005) {
          budgetAlerts.push({ cat, pct, level: 'danger', val, cap });
        } else if (pct >= 80 && Math.abs(val - cap) >= 0.005) {
          budgetAlerts.push({ cat, pct, level: 'warn', val, cap });
        }
      }
    });
    if (budgetAlerts.length > 0) {
      const hasDanger = budgetAlerts.some(a => a.level === 'danger');
      alertsBanner.classList.remove('hidden');
      alertsBanner.className = hasDanger
        ? 'pf-card p-4 border-l-4 border-l-rose-500 bg-rose-50/70 dark:bg-rose-500/10'
        : 'pf-card p-4 border-l-4 border-l-amber-500 bg-amber-50/70 dark:bg-amber-500/10';
      if (alertsTitleEl) {
        alertsTitleEl.textContent = hasDanger
          ? `${budgetAlerts.length} alerte(s) de dépassement sur ${formatMonthLabel(selectedMonth)}`
          : `Vigilance plafonds (≥ 80 %) sur ${formatMonthLabel(selectedMonth)}`;
        alertsTitleEl.className = hasDanger
          ? 'text-xs font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300'
          : 'text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300';
      }
      alertsListEl.innerHTML = budgetAlerts.map(a => `
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
          a.level === 'danger'
            ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200'
            : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200'
        }">
          <span>${a.cat} : ${a.pct.toFixed(0)} %</span>
          <span class="opacity-75 pf-secret">(${formatEuroRound(a.val)} / ${formatEuroRound(a.cap)})</span>
        </span>
      `).join('');
    } else {
      alertsBanner.classList.add('hidden');
    }
  }

  const totalDepCap = b.totalDepensesAttendues;
  const capSummaryEl = document.getElementById('budget-cap-summary');
  if (capSummaryEl) {
    if (totalDepCap > 0) {
      const globalPct = (b.depenses / totalDepCap) * 100;
      capSummaryEl.innerHTML = `Dépenses : <strong class="pf-secret">${formatEuro(b.depenses)}</strong> / <span class="pf-secret">${formatEuro(totalDepCap)}</span> (${globalPct.toFixed(0)} %) · Épargne : <strong class="text-violet-500 pf-secret">${formatEuro(b.epargne)}</strong>`;
    } else {
      capSummaryEl.innerHTML = `Saisissez vos montants attendus directement ci-dessous ou dans « Catégories & plafonds »`;
    }
  }

  const depListEl = document.getElementById('budget-depenses-list');
  depListEl.innerHTML = orderedDepCats.map((cat, idx) => {
    const isEp = cat === 'Épargne';
    const val = isEp ? b.epargne : (b.parCatDepense[cat] || 0);
    const cap = isEp ? epCap : (Number(expDepMap[cat]) || 0);
    const totalOut = b.depenses + b.epargne;
    const ratio = cap > 0 ? (val / cap) * 100 : (totalOut > 0 ? (val / totalOut) * 100 : 0);
    const clamped = Math.min(100, ratio);
    const dotColor = isEp ? '#8B5CF6' : depColors[idx % depColors.length];
    const enc = encodeURIComponent(cat);
    const typeKey = isEp ? 'epargne' : 'depense';
    const hasSub = hasSubchargesFor(selectedMonth, typeKey, cat);

    let barGradient = 'from-emerald-400 to-teal-500';
    let badgeHtml = '';

    if (isEp) {
      if (cap > 0 && ratio >= 100) {
        barGradient = 'from-violet-500 to-emerald-500';
        badgeHtml = `<span class="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">Objectif atteint ✓</span>`;
      } else {
        barGradient = 'from-violet-500 to-fuchsia-500';
        badgeHtml = cap > 0
          ? `<span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300">Objectif ${ratio.toFixed(0)} %</span>`
          : `<span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300">Épargne</span>`;
      }
    } else if (cap > 0) {
      // V6.1.0 : "Dépassé" uniquement au dépassement STRICT (> 100%), "Pile" à 100% exact
      if (val > cap + 0.005) {
        barGradient = 'from-rose-500 to-red-600';
        badgeHtml = `<span class="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400">Dépassé</span>`;
      } else if (Math.abs(val - cap) <= 0.005) {
        barGradient = 'from-blue-500 to-emerald-500';
        badgeHtml = `<span class="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300">Pile poil</span>`;
      } else if (ratio >= 75) {
        barGradient = 'from-amber-400 to-orange-500';
        badgeHtml = `<span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400">${ratio.toFixed(0)} %</span>`;
      } else {
        badgeHtml = `<span class="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">${ratio.toFixed(0)} %</span>`;
      }
    }

    return `
      <div class="space-y-1 ${isEp ? 'p-2.5 rounded-xl bg-violet-50/60 dark:bg-violet-500/10 border border-violet-200/60 dark:border-violet-500/20' : ''}">
        <div class="flex items-center justify-between gap-2 text-xs">
          <div class="flex items-center gap-2 font-semibold min-w-0">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${dotColor}"></span>
            <span class="truncate ${isEp ? 'font-bold text-violet-700 dark:text-violet-300' : ''}">${cat}</span>
            ${badgeHtml}
          </div>
          <div class="flex items-center gap-1.5 font-bold shrink-0">
            <span class="pf-secret ${isEp ? 'text-violet-600 dark:text-violet-300' : ''}">${formatEuro(val)}</span>
            <span class="text-slate-400 font-normal">/</span>
            <input type="number" min="0" step="10" value="${cap || ''}" placeholder="${isEp ? 'Objectif €' : 'Attendu €'}"
              onchange="updateInlineExpected('${typeKey}', '${enc}', this.value)"
              title="Montant attendu pour ${cat} (€)"
              class="pf-input pf-inline-cap-input pf-secret" />
            <button type="button" onclick="openSubchargesModal('${typeKey}', '${enc}')" title="Calculer le détail des sous-charges (Mode Expert)"
              class="pf-expert-only p-1 rounded-lg transition ${hasSub ? 'text-indigo-500 bg-indigo-50 dark:bg-indigo-500/20' : 'text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-800'}">
              <i data-lucide="calculator" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </div>
        <div class="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
          <div class="bg-gradient-to-r ${barGradient} h-2 rounded-full transition-all duration-500" style="width:${clamped.toFixed(1)}%"></div>
        </div>
      </div>
    `;
  }).join('');

  // Synchroniser le switch graphique [ En cours | Attendues ]
  const btnActual = document.getElementById('btn-donut-mode-actual');
  const btnExpected = document.getElementById('btn-donut-mode-expected');
  if (btnActual) btnActual.classList.toggle('active', budgetDonutMode === 'actual');
  if (btnExpected) btnExpected.classList.toggle('active', budgetDonutMode === 'expected');

  // Données du Donut 3D selon le mode choisi (En cours vs Attendues)
  let depEntries = [];
  if (budgetDonutMode === 'expected') {
    depEntries = state.budget.categoriesDepenses
      .filter(c => c !== 'Épargne')
      .map(c => [c, Number(expDepMap[c]) || 0])
      .filter(([, v]) => v > 0)
      .sort((x, y) => y[1] - x[1]);
    if (epCap > 0) depEntries.unshift(['Épargne', epCap]);
  } else {
    depEntries = Object.entries(b.parCatDepense).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]);
    if (b.epargne > 0) depEntries.unshift(['Épargne', b.epargne]);
  }

  const emptyDonutLabel = budgetDonutMode === 'expected' ? 'Aucun attendu défini' : 'Aucune dépense';
  const textColor3d = dark ? '#CBD5E1' : '#334155';
  const donutData3d = depEntries.length
    ? depEntries.map(([name, value], idx) => ({ name, y: Number(value.toFixed(2)), color: name === 'Épargne' ? '#8B5CF6' : depColors[idx % depColors.length] }))
    : [{ name: emptyDonutLabel, y: 1, color: dark ? '#1E293B' : '#E2E8F0' }];

  try {
    if (typeof Highcharts !== 'undefined') {
      highchartsInstances.budgetDonut3d = Highcharts.chart('chart-budget-donut', {
        chart: {
          type: 'pie',
          backgroundColor: 'transparent',
          options3d: { enabled: true, alpha: 46, beta: 0 }
        },
        credits: { enabled: false },
        title: { text: null },
        tooltip: {
          backgroundColor: '#0F172A',
          borderWidth: 0,
          style: { color: '#F8FAFC', fontSize: '12px' },
          pointFormatter: function () {
            if (this.name === emptyDonutLabel) return emptyDonutLabel;
            return `<b>${formatEuro(this.y)}</b> (${this.percentage.toFixed(1)} %)`;
          }
        },
        plotOptions: {
          pie: {
            innerSize: '46%',
            depth: 36,
            cursor: 'pointer',
            dataLabels: {
              enabled: depEntries.length > 0,
              format: '<b>{point.name}</b><br>{point.percentage:.0f} %',
              distance: 16,
              style: { color: textColor3d, textOutline: 'none', fontSize: '10px', fontWeight: '600' }
            }
          }
        },
        series: [{ name: budgetDonutMode === 'expected' ? 'Dépenses attendues' : 'Dépenses en cours', data: donutData3d }]
      });
    } else {
      throw new Error('Highcharts indisponible');
    }
  } catch (e) {
    const donut = getOrInitEChart('budgetDonut', 'chart-budget-donut');
    if (donut) {
      donut.setOption({
        backgroundColor: 'transparent',
        tooltip: { trigger: 'item', backgroundColor: '#0F172A', borderWidth: 0, textStyle: { color: '#fff', fontSize: 12 }, formatter: p => `${p.name} : ${formatEuro(p.value)} (${p.percent}%)` },
        color: depColors,
        series: [{
          type: 'pie',
          radius: ['52%', '80%'],
          itemStyle: { borderRadius: 8, borderColor: dark ? '#151F32' : '#FFFFFF', borderWidth: 3 },
          label: { show: false },
          data: depEntries.length ? depEntries.map(([name, value]) => ({ name, value })) : [{ name: emptyDonutLabel, value: 1, itemStyle: { color: dark ? '#1E293B' : '#E2E8F0' } }]
        }]
      }, true);
    }
  }

  // Mettre à jour les pills de filtre du journal
  ['all', 'revenu', 'depense', 'epargne'].forEach(ft => {
    const btn = document.getElementById(`btn-btx-filter-${ft}`);
    if (btn) btn.classList.toggle('active', budgetTxFilter === ft);
  });

  const qTx = budgetTxSearch.trim().toLowerCase();
  const clearBudBtn = document.getElementById('btn-clear-bud-search');
  if (clearBudBtn) clearBudBtn.classList.toggle('hidden', !budgetTxSearch);
  const filteredTx = b.txs.filter(t => {
    const effectiveType = isSavingsTx(t) ? 'epargne' : t.type;
    if (budgetTxFilter !== 'all' && effectiveType !== budgetTxFilter) return false;
    if (budgetTxCategoryFilter && t.categorie !== budgetTxCategoryFilter) return false;
    if (qTx) {
      return (t.categorie || '').toLowerCase().includes(qTx) || (t.note || '').toLowerCase().includes(qTx);
    }
    return true;
  });

  const bDir = budgetSort.dir === 'asc' ? 1 : -1;
  const sortedTx = [...filteredTx].sort((a, z) => {
    const f = budgetSort.field;
    if (f === 'montant') return (Number(a.montant) - Number(z.montant)) * bDir;
    return String(a[f] || '').localeCompare(String(z[f] || ''), 'fr') * bDir;
  });
  updateBudgetSortIndicators();
  document.getElementById('budget-tx-count').textContent = `${sortedTx.length} opération${sortedTx.length > 1 ? 's' : ''}`;

  // Barre de filtres actifs + sous-total dynamique (V6.1.2)
  const activeBar = document.getElementById('budget-active-filters-bar');
  const activeChips = document.getElementById('budget-active-filters-chips');
  const subtotalEl = document.getElementById('budget-filtered-subtotal');
  const hasAnyFilter = budgetTxFilter !== 'all' || Boolean(budgetTxCategoryFilter) || Boolean(qTx);
  if (activeBar && activeChips && subtotalEl) {
    activeBar.classList.toggle('hidden', !hasAnyFilter);
    if (hasAnyFilter) {
      const chips = [];
      if (budgetTxFilter !== 'all') {
        const tLbl = budgetTxFilter === 'revenu' ? 'Revenus' : (budgetTxFilter === 'epargne' ? 'Épargne' : 'Dépenses');
        chips.push(`<button type="button" onclick="setBudgetTxFilter('all')" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-600 text-white hover:opacity-90">Type : ${tLbl} <span>×</span></button>`);
      }
      if (budgetTxCategoryFilter) {
        const cEnc = encodeURIComponent(budgetTxCategoryFilter);
        chips.push(`<button type="button" onclick="toggleBudgetCatTagFilter('${cEnc}')" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-600 text-white hover:opacity-90">Catégorie : ${budgetTxCategoryFilter} <span>×</span></button>`);
      }
      if (qTx) {
        chips.push(`<button type="button" onclick="clearBudgetSearch()" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-600 text-white hover:opacity-90">Recherche : « ${budgetTxSearch} » <span>×</span></button>`);
      }
      activeChips.innerHTML = `<span class="text-[11px] font-bold text-slate-500 dark:text-slate-400">Filtres actifs :</span>` + chips.join('');

      const signedSum = sortedTx.reduce((sum, t) => {
        const m = Number(t.montant || 0);
        return sum + (t.type === 'revenu' ? m : -m);
      }, 0);
      const sumPrefix = signedSum > 0 ? '+' : '';
      const sumColor = signedSum > 0
        ? 'text-emerald-600 dark:text-emerald-400'
        : (signedSum < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-300');
      subtotalEl.className = `font-display font-extrabold pf-secret ${sumColor}`;
      subtotalEl.textContent = `Sous-total (${sortedTx.length}) : ${sumPrefix}${formatEuro(signedSum)}`;
    }
  }

  document.getElementById('budget-tx-body').innerHTML = sortedTx.length ? sortedTx.map(t => {
    const isSav = isSavingsTx(t);
    const effType = isSav ? 'epargne' : t.type;
    const typeColor = effType === 'revenu' ? '#10B981' : (effType === 'epargne' ? '#8B5CF6' : '#F43F5E');
    const typeBg = hexToRgba(typeColor, dark ? 0.22 : 0.13);
    const typeBorder = hexToRgba(typeColor, dark ? 0.45 : 0.30);
    const typeActive = budgetTxFilter === effType;
    const badgeLbl = t.type === 'revenu' ? 'Revenu' : (isSav ? 'Épargne' : 'Dépense');

    const catColor = getBudgetCategoryColor(t.categorie, effType);
    const catBg = hexToRgba(catColor, dark ? 0.22 : 0.14);
    const catBorder = hexToRgba(catColor, dark ? 0.45 : 0.32);
    const catActive = budgetTxCategoryFilter === t.categorie;
    const catEnc = encodeURIComponent(t.categorie || '');

    const amtCls = t.type === 'revenu'
      ? 'text-emerald-600 dark:text-emerald-400'
      : (isSav ? 'text-violet-600 dark:text-violet-400' : '');
    const amtPrefix = t.type === 'revenu' ? '+' : (isSav ? '↗ ' : '-');
    return `
    <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition">
      <td class="py-3.5 px-5 text-xs text-slate-500 dark:text-slate-400">${t.date.split('-').reverse().join('/')}</td>
      <td class="py-3.5 px-4">
        <button type="button" onclick="toggleBudgetTypeTagFilter('${effType}')" title="${typeActive ? 'Cliquer pour retirer le filtre Type' : 'Filtrer uniquement sur ' + badgeLbl}"
          class="pf-tx-tag ${typeActive ? 'is-active-filter' : ''}"
          style="background:${typeBg}; border-color:${typeBorder}; color:${typeColor};">
          <span class="w-1.5 h-1.5 rounded-full" style="background:${typeColor}"></span>
          <span>${badgeLbl}</span>
        </button>
      </td>
      <td class="py-3.5 px-4">
        <button type="button" onclick="toggleBudgetCatTagFilter('${catEnc}')" title="${catActive ? 'Cliquer pour retirer le filtre Catégorie' : 'Filtrer uniquement sur ' + (t.categorie || '')}"
          class="pf-tx-tag ${catActive ? 'is-active-filter' : ''}"
          style="background:${catBg}; border-color:${catBorder}; color:${dark ? '#F8FAFC' : catColor};">
          <span class="w-2 h-2 rounded-full shrink-0" style="background:${catColor}"></span>
          <span>${t.categorie}</span>
        </button>
      </td>
      <td class="py-3.5 px-4 text-xs ${t.isHidden ? 'opacity-50' : ''}">
        <span class="font-bold text-slate-800 dark:text-slate-100 ${t.isHidden ? 'line-through' : ''}">${t.note || t.categorie || '—'}</span>
        ${t.isHidden ? '<span class="ml-1.5 pf-tag-pill bg-slate-300/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300">👁️ Masquée</span>' : ''}
        ${t.isNeutral ? '<span class="ml-1.5 pf-tag-pill bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">Neutre</span>' : ''}
        ${isTxPassive(t) ? '<span class="ml-1.5 pf-tag-pill bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">Passif</span>' : ''}
        ${t.type === 'depense' && t.depenseTag === 'fixe' ? '<span class="ml-1.5 pf-tag-pill bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300">Fixe</span>' : ''}
        ${t.type === 'depense' && t.depenseTag === 'exceptionnelle' ? '<span class="ml-1.5 pf-tag-pill bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300">Exceptionnelle</span>' : ''}
        ${t.budgetMonth && t.date && t.budgetMonth !== t.date.slice(0, 7) ? '<span class="ml-1.5 pf-tag-pill bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300" title="Attribuée au budget d\'un mois adjacent">📅 décalé</span>' : ''}
        ${t.linkedSavings ? `<span class="ml-1.5 pf-tag-pill bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-300" title="Virement synchronisé avec vos actifs">→ ${getLinkedSavingsBadgeLabel(t)}</span>` : ''}
        ${t.noteAdditionnelle ? `<div class="text-[11px] italic text-slate-400 dark:text-slate-400 mt-0.5">📝 ${t.noteAdditionnelle}</div>` : ''}
      </td>
      <td class="py-3.5 px-4 text-right font-extrabold pf-secret ${amtCls} ${t.isHidden ? 'opacity-45 line-through' : ''}">
        ${amtPrefix}${formatEuro(t.montant)}
      </td>
      <td class="py-3.5 px-5 text-right whitespace-nowrap">
        <button onclick="toggleTransactionHidden(${t.id})" class="p-1.5 ${t.isHidden ? 'text-amber-500' : 'text-slate-400'} hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition" title="${t.isHidden ? 'Réafficher dans le budget (solde compte inchangé)' : 'Masquer du budget (solde compte inchangé)'}">
          <i data-lucide="${t.isHidden ? 'eye-off' : 'eye'}" class="w-3.5 h-3.5"></i>
        </button>
        <button onclick="editTransaction(${t.id})" class="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/15 rounded-lg transition" title="Modifier">
          <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
        </button>
        <button onclick="deleteTransaction(${t.id})" class="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-lg transition" title="Supprimer">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
        </button>
      </td>
    </tr>`;
  }).join('') : '<tr><td colspan="6" class="py-10 text-center text-xs text-slate-400">Aucune opération correspondante sur ce mois.</td></tr>';
  if ((isMinimalMode() || getUiMode() === 'simplified') && typeof renderMinimalBudget === 'function') renderMinimalBudget();
}

function updateBudgetSortIndicators() {
  ['date', 'type', 'categorie', 'note', 'montant'].forEach(f => {
    const el = document.getElementById(`sort-bud-${f}`);
    if (!el) return;
    if (budgetSort.field === f) {
      el.textContent = budgetSort.dir === 'asc' ? '↑' : '↓';
      el.classList.remove('opacity-60');
      el.classList.add('text-blue-600', 'dark:text-blue-400');
    } else {
      el.textContent = '↕';
      el.classList.add('opacity-60');
      el.classList.remove('text-blue-600', 'dark:text-blue-400');
    }
  });
}

function setBudgetSort(field) {
  if (budgetSort.field === field) {
    budgetSort.dir = budgetSort.dir === 'desc' ? 'asc' : 'desc';
  } else {
    budgetSort.field = field;
    budgetSort.dir = (field === 'date' || field === 'montant') ? 'desc' : 'asc';
  }
  renderBudget();
  lucide.createIcons();
}


function setBudgetViewMode(mode) {
  budgetViewMode = mode;
  playFX('tab');
  renderBudget();
  lucide.createIcons();
}

/**
 * Affiche le bilan annuel sur 12 mois (Revenus, Dépenses, Épargne).
 */
function renderAnnualBudget() {
  const year = (selectedMonth || '2026-11').slice(0, 4);
  const monthNames = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];

  let totRev = 0, totDep = 0, totEp = 0;
  const revSeries = [], depSeries = [], epSeries = [];
  const rowsHtml = [];

  for (let m = 1; m <= 12; m++) {
    const mStr = `${year}-${String(m).padStart(2, '0')}`;
    const st = getBudgetStats(mStr);
    totRev += st.revenus;
    totDep += st.depenses;
    totEp += st.epargne;

    revSeries.push(Math.round(st.revenus));
    depSeries.push(Math.round(st.depenses));
    epSeries.push(Math.round(st.epargne));

    const flux = st.revenus - st.depenses - st.epargne;
    rowsHtml.push(`
      <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 cursor-pointer" onclick="selectedMonth='${mStr}'; document.getElementById('global-month-picker').value='${mStr}'; setBudgetViewMode('month');">
        <td class="py-2.5 px-5 font-bold">${monthNames[m - 1]} ${year}</td>
        <td class="py-2.5 px-4 text-right text-emerald-600 dark:text-emerald-400 font-semibold pf-secret">${formatEuro(st.revenus)}</td>
        <td class="py-2.5 px-4 text-right text-rose-500 font-semibold pf-secret">${formatEuro(st.depenses)}</td>
        <td class="py-2.5 px-4 text-right text-violet-600 dark:text-violet-400 font-bold pf-secret">${formatEuro(st.epargne)}</td>
        <td class="py-2.5 px-4 text-right font-semibold">${st.tauxEpargne.toFixed(1).replace('.', ',')} %</td>
        <td class="py-2.5 px-5 text-right font-extrabold pf-secret ${flux >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-rose-500'}">${flux >= 0 ? '+' : ''}${formatEuro(flux)}</td>
      </tr>
    `);
  }

  const yrTaux = totRev > 0 ? (totEp / totRev) * 100 : 0;
  const yrNet = totRev - totDep - totEp;

  document.getElementById('bud-yr-label-sub').textContent = `Année ${year}`;
  document.getElementById('bud-yr-revenus').textContent = formatEuroRound(totRev);
  document.getElementById('bud-yr-depenses').textContent = formatEuroRound(totDep);
  document.getElementById('bud-yr-epargne').textContent = formatEuroRound(totEp);
  document.getElementById('bud-yr-taux').textContent = `Taux annuel : ${yrTaux.toFixed(1).replace('.', ',')} %`;
  document.getElementById('bud-yr-net').textContent = `${yrNet >= 0 ? '+' : ''}${formatEuroRound(yrNet)}`;
  document.getElementById('bud-yr-table-body').innerHTML = rowsHtml.join('');

  const dark = isDarkMode();
  const textColor = dark ? '#94A3B8' : '#64748B';
  const gridLine = dark ? '#1E293B' : '#F1F5F9';
  const chart = getOrInitEChart('budgetAnnual', 'chart-budget-annual');
  if (chart) {
    chart.setOption({
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', backgroundColor: '#0F172A', borderWidth: 0, textStyle: { color: '#fff', fontSize: 12 }, valueFormatter: v => formatEuroRound(v) },
      legend: { bottom: 0, textStyle: { color: textColor, fontSize: 11 } },
      grid: { left: 12, right: 16, top: 18, bottom: 38, containLabel: true },
      xAxis: { type: 'category', data: monthNames, axisLabel: { color: textColor, fontSize: 11 } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: gridLine } }, axisLabel: { color: textColor, fontSize: 10, formatter: v => `${v} €` } },
      series: [
        { name: 'Revenus', type: 'bar', data: revSeries, itemStyle: { color: '#10B981', borderRadius: [4,4,0,0] } },
        { name: 'Dépenses', type: 'bar', data: depSeries, itemStyle: { color: '#F43F5E', borderRadius: [4,4,0,0] } },
        { name: 'Épargne', type: 'bar', data: epSeries, itemStyle: { color: '#8B5CF6', borderRadius: [4,4,0,0] } }
      ]
    }, true);
    chart.resize();
  }
}

/**
 * Auto-catégorise une ligne bancaire CSV selon son libellé.
 */
function guessCsvCategory(label, type) {
  const s = (label || '').toLowerCase();
  if (type === 'revenu') {
    if (s.includes('salaire') || s.includes('paie') || s.includes('employeur')) return 'Salaire';
    if (s.includes('loyer') || s.includes('immo')) return 'Cash-flow immo';
    if (s.includes('loanch') || s.includes('maclear') || s.includes('crowd')) return 'Crowdlending';
    return state.budget.categoriesRevenus[state.budget.categoriesRevenus.length - 1] || 'Virements / Autres';
  }
  if (s.includes('epargne') || s.includes('épargne') || s.includes('pea') || s.includes('livret') || s.includes('ldds')) return 'Épargne';
  if (s.includes('loyer') || s.includes('edf') || s.includes('engie') || s.includes('syndic')) return 'Loyer & Charges';
  if (s.includes('carrefour') || s.includes('leclerc') || s.includes('auchan') || s.includes('lidl') || s.includes('intermarche') || s.includes('super u') || s.includes('monoprix')) return 'Courses';
  if (s.includes('netflix') || s.includes('spotify') || s.includes('orange') || s.includes('free') || s.includes('sfr') || s.includes('bouygues') || s.includes('amazon prime')) return 'Abonnements';
  if (s.includes('total') || s.includes('esso') || s.includes('sncf') || s.includes('peage') || s.includes('uber') || s.includes('carburant')) return 'Transport';
  if (s.includes('pharmacie') || s.includes('doctolib') || s.includes('medecin') || s.includes('mutuelle')) return 'Santé';
  if (s.includes('resto') || s.includes('cinema') || s.includes('bar') || s.includes('restaurant')) return 'Loisirs & Sorties';
  return 'Autres';
}

/**
 * Importe un fichier CSV bancaire dans le journal des opérations du budget.
 */
function handleCsvImport(file) {
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const lines = ev.target.result.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines.length < 2) throw new Error('Fichier vide');
      const sep = lines[0].includes(';') ? ';' : ',';
      const baseId = Date.now();
      let imported = 0;

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(sep).map(c => c.replace(/^"|"$/g, '').trim());
        if (cols.length < 2) continue;

        // Trouver la date (JJ/MM/AAAA ou AAAA-MM-JJ)
        let dateStr = `${selectedMonth}-01`;
        const dateCol = cols.find(c => /^(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})$/.test(c));
        if (dateCol) {
          dateStr = dateCol.includes('/')
            ? dateCol.split('/').reverse().join('-')
            : dateCol;
        }

        // Trouver le montant (dernier nombre valide de la ligne)
        let amount = NaN;
        for (let j = cols.length - 1; j >= 0; j--) {
          if (cols[j] === dateCol) continue;
          const cleaned = cols[j].replace(/[\s€]/g, '').replace(',', '.');
          if (/^[+-]?\d+(\.\d+)?$/.test(cleaned)) {
            amount = parseFloat(cleaned);
            if (amount !== 0) break;
          }
        }
        if (isNaN(amount) || amount === 0) continue;

        // Libellé = plus longue colonne texte
        const note = cols.filter(c => c !== dateCol && !/^[+-]?\d+([.,]\d+)?\s*€?$/.test(c))
          .sort((a, b) => b.length - a.length)[0] || 'Import CSV';

        const rawType = amount > 0 ? 'revenu' : 'depense';
        const cat = guessCsvCategory(note, rawType);
        const finalType = cat === 'Épargne' ? 'epargne' : rawType;

        state.budget.transactions.push({
          id: baseId + i,
          date: dateStr,
          type: finalType,
          categorie: cat,
          montant: Math.abs(amount),
          note
        });
        imported++;
      }

      if (imported > 0) {
        saveState();
        playFX('success');
        renderCurrentView();
        showToast(`${imported} opération(s) importée(s) depuis le CSV !`, 'success');
      } else {
        showToast('Aucune opération reconnue dans ce fichier CSV.', 'error');
      }
    } catch (err) {
      showToast('Erreur de lecture du fichier CSV.', 'error');
    }
  };
  reader.readAsText(file, 'UTF-8');
}

/**
 * Génère la fiche "Dossier Bancaire" imprimable (PDF) et lance window.print().
 */
function openPdfChoiceModal() {
  const modal = document.getElementById('modal-pdf-choice');
  if (!modal) {
    printBankDossier('summary');
    return;
  }
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  playFX('tab');
  lucide.createIcons();
}

function closePdfChoiceModal() {
  const modal = document.getElementById('modal-pdf-choice');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

/**
 * Génère le Dossier Patrimonial & Bancaire coloré imprimable (PDF) :
 * - mode = 'summary'  : Synthèse rapide colorée (1 page)
 * - mode = 'detailed' : Dossier détaillé complet (tous les actifs par enveloppe + immo détaillé + budget + objectifs)
 */
function printBankDossier(mode = 'summary') {
  closePdfChoiceModal();
  const isDetailed = mode === 'detailed';
  const incCheck = typeof getActiveIncludeChecking === 'function' ? getActiveIncludeChecking() : true;
  const incImmo = typeof getActiveIncludeImmo === 'function' ? getActiveIncludeImmo() : true;
  const pStats = getPatrimoineStats({ includeChecking: incCheck });
  const bStats = getBudgetStats(selectedMonth);
  const rawImmoStats = getImmoTotals(selectedMonth, 'part');
  const immoStats = incImmo ? rawImmoStats : { valeur: 0, dette: 0, net: 0, loyerMensuel: 0, cashflowMensuel: 0, biens: [] };
  const profilNom = state.meta.profilNom || 'Utilisateur';
  const todayStr = new Date().toLocaleDateString('fr-FR');
  const patBrut = pStats.totalActuel + immoStats.valeur;
  const patNet = patBrut - immoStats.dette;
  const orderedPoches = sortPochesForDisplay(Object.values(pStats.poches));

  const perfBadge = pct => {
    const val = Number(pct) || 0;
    const bg = val > 0.001 ? '#DCFCE7' : (val < -0.001 ? '#FFE4E6' : '#F1F5F9');
    const col = val > 0.001 ? '#15803D' : (val < -0.001 ? '#BE123C' : '#475569');
    return `<span style="display:inline-block;padding:2px 7px;border-radius:999px;background:${bg};color:${col};font-weight:700;font-size:11px;">${formatPct(val)}</span>`;
  };

  const pochesRows = orderedPoches.map(p => {
    const share = pStats.totalActuel > 0 ? (p.actuel / pStats.totalActuel) * 100 : 0;
    return `
      <tr style="border-bottom:1px solid #F1F5F9;">
        <td style="padding:7px 4px;font-weight:700;color:#0F172A;">
          <span style="display:inline-block;width:9px;height:9px;border-radius:999px;background:${p.couleur || '#3B82F6'};margin-right:7px;"></span>${p.nom}
          <span style="font-size:10px;color:#64748B;font-weight:500;margin-left:4px;">(${share.toFixed(1).replace('.', ',')} %)</span>
        </td>
        <td style="text-align:right;color:#475569;">${formatEuro(p.investi)}</td>
        <td style="text-align:right;font-weight:800;color:#0F172A;">${formatEuro(p.actuel)}</td>
        <td style="text-align:right;">${perfBadge(p.perfPct)}</td>
      </tr>`;
  }).join('');

  const immoRows = (state.immobilier || []).map(prop => {
    const m = getImmoPropertyMetrics(prop, selectedMonth);
    const cfBg = m.myCashflow >= 0 ? '#DCFCE7' : '#FFE4E6';
    const cfCol = m.myCashflow >= 0 ? '#15803D' : '#BE123C';
    return `
      <tr style="border-bottom:1px solid #F1F5F9;">
        <td style="padding:7px 4px;font-weight:700;color:#0F172A;">${prop.nom} <span style="font-size:10px;color:#64748B;font-weight:600;">(${prop.quotePartPct} %)</span></td>
        <td style="text-align:right;">${formatEuroRound(m.myValeur)}</td>
        <td style="text-align:right;color:#BE123C;font-weight:600;">-${formatEuroRound(m.myDette)}</td>
        <td style="text-align:right;color:#0369A1;font-weight:600;">${formatEuro(m.myLoyer)}/m</td>
        <td style="text-align:right;"><span style="display:inline-block;padding:2px 7px;border-radius:999px;background:${cfBg};color:${cfCol};font-weight:700;font-size:11px;">${m.myCashflow >= 0 ? '+' : ''}${formatEuro(m.myCashflow)}/m</span></td>
      </tr>`;
  }).join('');

  let detailedHtml = '';
  if (isDetailed) {
    const envelopesDetailedBlocks = orderedPoches.map(p => {
      const rawAssets = (state.patrimoine[p.key] && Array.isArray(state.patrimoine[p.key].actifs)) ? state.patrimoine[p.key].actifs : [];
      const assets = rawAssets.filter(a => !a.excludeFromPatrimoine);
      const rows = assets.length ? assets.map(a => {
        const inv = getAssetEffectiveInvesti(p.key, a, p);
        const act = getAssetEffectiveActuel(p.key, a, p);
        const pv = act - inv;
        const pct = inv > 0 ? (pv / inv) * 100 : 0;
        const qty = Number(a.positions) || 0;
        const pru = qty > 0 && inv > 0 ? inv / qty : 0;
        const metaInfo = [a.ticker, a.isin, a.coingeckoId].filter(Boolean).join(' · ');
        const rateLbl = a.tauxAttendu !== null && a.tauxAttendu !== undefined && a.tauxAttendu !== ''
          ? `${Number(a.tauxAttendu).toFixed(1).replace('.', ',')} %`
          : `${p.effectiveExpectedRate.toFixed(1).replace('.', ',')} %`;
        return `
          <tr style="border-bottom:1px solid #F1F5F9;">
            <td style="padding:6px 4px;">
              <div style="font-weight:700;color:#0F172A;">${a.nom}${a.coOwned && isLiquidityPoche(p.key, p) ? ' <span style="font-size:10px;color:#7C3AED;font-weight:700;">(50 %)</span>' : ''}</div>
              ${metaInfo ? `<div style="font-size:10px;color:#64748B;">${metaInfo}</div>` : ''}
            </td>
            <td style="text-align:right;color:#475569;">${qty > 0 ? qty.toLocaleString('fr-FR', { maximumFractionDigits: 4 }) : '—'}</td>
            <td style="text-align:right;color:#475569;">${formatEuro(inv)}${pru > 0 ? `<div style="font-size:9px;color:#94A3B8;">PRU ${formatEuro(pru)}</div>` : ''}</td>
            <td style="text-align:right;font-weight:700;color:#0F172A;">${formatEuro(act)}${Number(a.prixActuel) > 0 && qty > 0 ? `<div style="font-size:9px;color:#94A3B8;">Cours ${formatEuro(a.prixActuel)}</div>` : ''}</td>
            <td style="text-align:right;">
              <div style="font-weight:700;color:${pv >= 0 ? '#15803D' : '#BE123C'};">${pv >= 0 ? '+' : ''}${formatEuro(pv)}</div>
              <div style="font-size:10px;color:#64748B;">${formatPct(pct)} · Visé ${rateLbl}</div>
            </td>
          </tr>`;
      }).join('') : '<tr><td colspan="5" style="padding:8px;color:#94A3B8;font-style:italic;">Aucun actif enregistré.</td></tr>';

      return `
        <div class="print-card" style="border-top:4px solid ${p.couleur || '#3B82F6'};">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <div>
              <span style="font-size:13px;font-weight:800;color:#0F172A;">${p.nom}</span>
              <span style="margin-left:6px;padding:2px 7px;border-radius:999px;background:#F1F5F9;color:#475569;font-size:10px;font-weight:600;">${p.categorieRisque || 'Enveloppe'}</span>
            </div>
            <div style="text-align:right;font-size:12px;">
              <strong style="color:#0F172A;">${formatEuro(p.actuel)}</strong>
              <span style="margin-left:6px;">${perfBadge(p.perfPct)}</span>
            </div>
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:11px;">
            <thead>
              <tr style="border-bottom:1px solid #CBD5E1;color:#64748B;font-size:10px;text-transform:uppercase;">
                <th style="text-align:left;padding-bottom:5px;">Actif / Support</th>
                <th style="text-align:right;">Qté</th>
                <th style="text-align:right;">Investi / PRU</th>
                <th style="text-align:right;">Valeur / Cours</th>
                <th style="text-align:right;">+/- Value & Taux</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    }).join('');

    const immoDetailedBlocks = (state.immobilier || []).map(prop => {
      const m = getImmoPropertyMetrics(prop, selectedMonth);
      const tenants = (prop.loyers || []).map(l => `${l.locataire || 'Locataire'} (${formatEuro(l.montant)})`).join(', ') || 'Aucun loyer';
      return `
        <div class="print-card" style="border-left:4px solid #0EA5E9;background:#F8FAFC;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <div style="font-size:13px;font-weight:800;color:#0F172A;">${prop.nom} · ${prop.surface || 0} m² (${prop.quotePartPct} %)</div>
            <div style="font-size:12px;font-weight:800;color:${m.myCashflow >= 0 ? '#15803D' : '#BE123C'};">Cash-flow : ${m.myCashflow >= 0 ? '+' : ''}${formatEuro(m.myCashflow)}/mois</div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;font-size:11px;margin-bottom:6px;">
            <div><span style="color:#64748B;">Ma valeur :</span> <strong>${formatEuroRound(m.myValeur)}</strong></div>
            <div><span style="color:#64748B;">Capital restant dû :</span> <strong style="color:#BE123C;">${formatEuroRound(m.myDette)}</strong></div>
            <div><span style="color:#64748B;">Net immo :</span> <strong style="color:#15803D;">${formatEuroRound(m.myValeur - m.myDette)}</strong></div>
            <div><span style="color:#64748B;">Crédit :</span> <strong>${prop.credit ? `${prop.credit.banque || ''} (${prop.credit.tauxAnnuel || 0} %)` : '—'}</strong></div>
          </div>
          <div style="font-size:11px;color:#475569;"><strong>Loyers :</strong> ${tenants} · <strong>Charges mensuelles (ma part) :</strong> ${formatEuro(m.myCharges)} · <strong>Mensualité (ma part) :</strong> ${formatEuro(m.myMensualite)}</div>
        </div>`;
    }).join('');

    const expMap = typeof getMonthExpected === 'function' ? getMonthExpected(selectedMonth) : { depenses: {} };
    const budgetCats = Array.from(new Set([
      ...Object.keys(bStats.depensesParCat || {}),
      ...Object.keys((expMap && expMap.depenses) || {})
    ])).filter(c => Number((bStats.depensesParCat || {})[c] || 0) > 0 || Number(((expMap && expMap.depenses) || {})[c] || 0) > 0);

    const budgetRows = budgetCats.map(cat => {
      const real = Number((bStats.depensesParCat || {})[cat] || 0);
      const exp = Number(((expMap && expMap.depenses) || {})[cat] || 0);
      const diff = exp > 0 ? exp - real : 0;
      const stColor = exp > 0 ? (real > exp + 0.005 ? '#BE123C' : (Math.abs(real - exp) <= 0.005 ? '#2563EB' : '#15803D')) : '#475569';
      const stLabel = exp > 0 ? (real > exp + 0.005 ? 'Dépassé' : (Math.abs(real - exp) <= 0.005 ? 'Pile poil' : `Reste ${formatEuro(diff)}`)) : '—';
      return `<tr style="border-bottom:1px solid #F1F5F9;"><td style="padding:5px 4px;font-weight:600;">${cat}</td><td style="text-align:right;">${exp > 0 ? formatEuro(exp) : '—'}</td><td style="text-align:right;font-weight:700;">${formatEuro(real)}</td><td style="text-align:right;font-weight:700;color:${stColor};">${stLabel}</td></tr>`;
    }).join('');

    const goalsRows = (state.objectifs || []).map(g => {
      const pr = computeGoalProgress(g, pStats, bStats, immoStats);
      const pct = Math.min(100, Math.max(0, pr ? pr.pct : 0));
      return `
        <tr style="border-bottom:1px solid #F1F5F9;">
          <td style="padding:6px 4px;font-weight:700;">${g.nom}</td>
          <td style="text-align:right;">${pr ? pr.currentText : '—'}</td>
          <td style="text-align:right;font-weight:700;">${pr ? pr.targetText : '—'}</td>
          <td style="text-align:right;font-weight:800;color:${pr && pr.reached ? '#15803D' : '#2563EB'};">${pct.toFixed(0)} % ${pr && pr.reached ? '✓' : ''}</td>
        </tr>`;
    }).join('');

    detailedHtml = `
      <div class="print-page-break" style="padding-top:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #6366F1;padding-bottom:8px;margin-bottom:14px;">
          <h2 style="font-size:17px;font-weight:800;margin:0;color:#1E1B4B;">Inventaire Détaillé des Actifs Financiers</h2>
          <span style="font-size:11px;color:#64748B;font-weight:600;">Rendement annuel visé : ${pStats.globalExpectedRate.toFixed(2).replace('.', ',')} % (+${formatEuroRound(pStats.globalExpectedAnnualGain)}/an)</span>
        </div>
        ${envelopesDetailedBlocks}
      </div>
      ${immoDetailedBlocks ? `
      <div style="margin-top:14px;">
        <h2 style="font-size:15px;font-weight:800;margin:0 0 10px;color:#0C4A6E;">Fiches Immobilières Détaillées</h2>
        ${immoDetailedBlocks}
      </div>` : ''}
      ${budgetRows ? `
      <div class="print-card" style="border-top:4px solid #8B5CF6;">
        <h2 style="font-size:14px;font-weight:800;margin:0 0 8px;color:#3B0764;">Détail Budgétaire par Catégorie (${formatMonthLabel(selectedMonth)})</h2>
        <table style="width:100%;border-collapse:collapse;font-size:11px;">
          <thead><tr style="border-bottom:1px solid #CBD5E1;color:#64748B;font-size:10px;text-transform:uppercase;"><th style="text-align:left;padding-bottom:5px;">Catégorie</th><th style="text-align:right;">Attendu</th><th style="text-align:right;">Réel</th><th style="text-align:right;">Statut</th></tr></thead>
          <tbody>${budgetRows}</tbody>
        </table>
      </div>` : ''}
      ${goalsRows ? `
      <div class="print-card" style="border-top:4px solid #10B981;">
        <h2 style="font-size:14px;font-weight:800;margin:0 0 8px;color:#064E3B;">Suivi des Objectifs Patrimoniaux</h2>
        <table style="width:100%;border-collapse:collapse;font-size:11px;">
          <thead><tr style="border-bottom:1px solid #CBD5E1;color:#64748B;font-size:10px;text-transform:uppercase;"><th style="text-align:left;padding-bottom:5px;">Objectif</th><th style="text-align:right;">Actuel</th><th style="text-align:right;">Cible</th><th style="text-align:right;">Progression</th></tr></thead>
          <tbody>${goalsRows}</tbody>
        </table>
      </div>` : ''}
    `;
  }

  document.getElementById('dossier-print-sheet').innerHTML = `
    <div style="max-width:840px;margin:0 auto;padding:22px;font-family:'Inter',sans-serif;color:#0F172A;">
      <div style="background:linear-gradient(135deg,#1D4ED8 0%,#4F46E5 55%,#7C3AED 100%);color:#FFFFFF;border-radius:16px;padding:18px 22px;display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
        <div>
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;opacity:0.85;">${isDetailed ? 'Dossier Patrimonial Complet · Multi-pages' : 'Synthèse Patrimoniale & Bancaire'}</div>
          <h1 style="font-size:21px;font-weight:800;margin:3px 0 0;color:#FFFFFF;">Dossier PatriFlow — ${profilNom}</h1>
          <p style="font-size:11px;color:#E0E7FF;margin:4px 0 0;">Édité le ${todayStr} · Période : ${formatMonthLabel(selectedMonth)} · PatriFlow v16.3.0</p>
        </div>
        <div style="text-align:right;background:rgba(255,255,255,0.16);padding:10px 16px;border-radius:12px;">
          <div style="font-size:10px;color:#E0E7FF;font-weight:600;">Patrimoine Net Total</div>
          <div style="font-size:21px;font-weight:800;color:#FFFFFF;">${formatEuro(patNet)}</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px;">
        <div class="print-card" style="margin:0;background:#EFF6FF;border-color:#BFDBFE;border-top:3px solid #2563EB;">
          <div style="font-size:10px;color:#1D4ED8;font-weight:700;">Patrimoine Brut</div>
          <div style="font-size:16px;font-weight:800;color:#0F172A;margin-top:3px;">${formatEuroRound(patBrut)}</div>
        </div>
        <div class="print-card" style="margin:0;background:#F5F3FF;border-color:#DDD6FE;border-top:3px solid #7C3AED;">
          <div style="font-size:10px;color:#6D28D9;font-weight:700;">Actifs Financiers</div>
          <div style="font-size:16px;font-weight:800;color:#0F172A;margin-top:3px;">${formatEuroRound(pStats.totalActuel)}</div>
        </div>
        <div class="print-card" style="margin:0;background:#FFF1F2;border-color:#FECDD3;border-top:3px solid #E11D48;">
          <div style="font-size:10px;color:#BE123C;font-weight:700;">Dettes (Ma part)</div>
          <div style="font-size:16px;font-weight:800;color:#E11D48;margin-top:3px;">-${formatEuroRound(immoStats.dette)}</div>
        </div>
        <div class="print-card" style="margin:0;background:#ECFDF5;border-color:#A7F3D0;border-top:3px solid #059669;">
          <div style="font-size:10px;color:#047857;font-weight:700;">Revenus (${formatMonthLabel(selectedMonth)})</div>
          <div style="font-size:16px;font-weight:800;color:#059669;margin-top:3px;">${formatEuro(bStats.revenus)}</div>
        </div>
      </div>

      <div class="print-card" style="border-top:4px solid #2563EB;">
        <h2 style="font-size:14px;font-weight:800;margin:0 0 8px;color:#1E3A8A;">Synthèse du Patrimoine Financier</h2>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead><tr style="border-bottom:2px solid #E2E8F0;color:#64748B;font-size:10px;text-transform:uppercase;"><th style="text-align:left;padding-bottom:6px;">Enveloppe</th><th style="text-align:right;">Investi</th><th style="text-align:right;">Valeur actuelle</th><th style="text-align:right;">Perf.</th></tr></thead>
          <tbody>${pochesRows}</tbody>
        </table>
      </div>

      ${immoRows ? `
      <div class="print-card" style="border-top:4px solid #0EA5E9;">
        <h2 style="font-size:14px;font-weight:800;margin:0 0 8px;color:#0C4A6E;">Patrimoine Immobilier (Quote-part)</h2>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead><tr style="border-bottom:2px solid #E2E8F0;color:#64748B;font-size:10px;text-transform:uppercase;"><th style="text-align:left;padding-bottom:6px;">Bien</th><th style="text-align:right;">Valeur</th><th style="text-align:right;">Restant dû</th><th style="text-align:right;">Loyers</th><th style="text-align:right;">Cash-flow</th></tr></thead>
          <tbody>${immoRows}</tbody>
        </table>
      </div>` : ''}

      <div class="print-card" style="background:linear-gradient(90deg,#F8FAFC,#EEF2FF);border-color:#C7D2FE;border-top:4px solid #6366F1;">
        <h2 style="font-size:14px;font-weight:800;margin:0 0 8px;color:#312E81;">Synthèse Budgétaire (${formatMonthLabel(selectedMonth)})</h2>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;font-size:12px;">
          <div><div style="font-size:10px;color:#64748B;">Revenus</div><strong style="color:#059669;">${formatEuro(bStats.revenus)}</strong></div>
          <div><div style="font-size:10px;color:#64748B;">Dépenses</div><strong style="color:#E11D48;">${formatEuro(bStats.depenses)}</strong></div>
          <div><div style="font-size:10px;color:#64748B;">Épargne mensuelle</div><strong style="color:#7C3AED;">${formatEuro(bStats.epargne)} (${bStats.tauxEpargneReel.toFixed(1)} %)</strong></div>
          <div><div style="font-size:10px;color:#64748B;">Solde compte attendu</div><strong style="color:#1D4ED8;">${formatEuro(bStats.soldeAttendu)}</strong></div>
        </div>
      </div>

      ${detailedHtml}
    </div>
  `;

  playFX('success');
  setTimeout(() => window.print(), 120);
}

// ============================================================================
// 9. VUE 4 : ANALYSES & 3D (Blindée avec try/catch + Fallback ECharts)
// ============================================================================

function renderAnalyses() {
  if (typeof window.getAnalysesViewMode === 'function' && window.getAnalysesViewMode() === 'radar') {
    if (typeof window.renderRadarExposureView === 'function') window.renderRadarExposureView();
    return;
  }
  if (typeof window.ensureAnalysesDefaultMode === 'function') window.ensureAnalysesDefaultMode();
  const isLudicNow = typeof window.getAnalysesViewMode === 'function' && window.getAnalysesViewMode() === 'ludic';
  if (isLudicNow) {
    if (typeof window.renderAnalysesLudic3D === 'function') window.renderAnalysesLudic3D();
    return;
  }
  if (typeof window.syncAnalysesModeUI === 'function') window.syncAnalysesModeUI();
  const pStats = getPatrimoineStats({ includeChecking: getActiveIncludeChecking() });
  const dark = isDarkMode();
  const tok = getChartThemeTokens();
  const textColor = tok.textStrong;
  const gridColor = tok.grid;
  const pochesList = Object.values(pStats.poches).sort((a, b) => b.actuel - a.actuel);

  // --- A. Top & Flop Performances (exécuté en premier pour être toujours garanti) ---
  try {
    const allAssets = [];
    Object.values(pStats.poches).forEach(p => {
      (p.actifs || []).forEach(a => {
        if (a.excludeFromPatrimoine) return;
        const effInv = getAssetEffectiveInvesti(p.key, a, p);
        const effAct = getAssetEffectiveActuel(p.key, a, p);
        if (effInv > 0) {
          const pv = effAct - effInv;
          const perf = (pv / effInv) * 100;
          allAssets.push({ nom: a.nom, poche: p.nom, pv, perf });
        }
      });
    });

    const tops = [...allAssets].sort((a, b) => b.perf - a.perf).slice(0, 4);
    const flops = [...allAssets].sort((a, b) => a.perf - b.perf).slice(0, 4);

    document.getElementById('top-performers-list').innerHTML = tops.map(a => `
      <div class="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/60 dark:border-emerald-500/20 flex items-center justify-between">
        <div>
          <div class="text-xs font-bold">${a.nom}</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400">${a.poche}</div>
        </div>
        <div class="text-right">
          <div class="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">${formatPct(a.perf)}</div>
          <div class="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 pf-secret">+${formatEuro(a.pv)}</div>
        </div>
      </div>
    `).join('');

    document.getElementById('flop-performers-list').innerHTML = flops.map(a => `
      <div class="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-500/10 border border-rose-200/60 dark:border-rose-500/20 flex items-center justify-between">
        <div>
          <div class="text-xs font-bold">${a.nom}</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400">${a.poche}</div>
        </div>
        <div class="text-right">
          <div class="text-xs font-extrabold text-rose-600 dark:text-rose-400">${formatPct(a.perf)}</div>
          <div class="text-[11px] text-rose-600/80 dark:text-rose-400/80 pf-secret">${formatEuro(a.pv)}</div>
        </div>
      </div>
    `).join('');
  } catch (e) {
    console.error('[PatriFlow] Erreur Top/Flop:', e);
  }

  // --- B. Simulateur de Projection Patrimoniale ---
  const projGlobLbl = document.getElementById('proj-portfolio-rate-label');
  const projInvLbl = document.getElementById('proj-invest-rate-label');
  if (projGlobLbl) projGlobLbl.textContent = pStats.globalExpectedRate.toFixed(1).replace('.', ',');
  if (projInvLbl) projInvLbl.textContent = pStats.investedExpectedRate.toFixed(1).replace('.', ',');
  renderProjectionChart(pStats.totalActuel);

  // --- C. Donut 3D (Highcharts 3D + Fallback ECharts si bloqué) ---
  try {
    if (typeof Highcharts !== 'undefined') {
      highchartsInstances.donut3d = Highcharts.chart('chart-3d-donut', {
        chart: {
          type: 'pie',
          backgroundColor: 'transparent',
          options3d: { enabled: true, alpha: 46, beta: 0 }
        },
        credits: { enabled: false },
        title: { text: null },
        tooltip: {
          backgroundColor: '#0F172A',
          borderWidth: 0,
          style: { color: '#F8FAFC', fontSize: '12px' },
          pointFormatter: function () {
            return `<b>${formatEuro(this.y)}</b> (${this.percentage.toFixed(1)} %)`;
          }
        },
        plotOptions: {
          pie: {
            innerSize: '46%',
            depth: 40,
            cursor: 'pointer',
            dataLabels: {
              enabled: true,
              format: '<b>{point.name}</b><br>{point.percentage:.1f} %',
              style: { color: textColor, textOutline: 'none', fontSize: '11px', fontWeight: '600' }
            }
          }
        },
        series: [{
          name: 'Patrimoine',
          data: pochesList.map(p => ({
            name: p.nom.replace('Livrets Épargne', 'Livrets').replace('CryptoMonnaies', 'Crypto'),
            y: Math.round(p.actuel),
            color: p.couleur
          }))
        }]
      });
    } else {
      throw new Error('Highcharts indisponible');
    }
  } catch (e) {
    const fallbackDonut = getOrInitEChart('fallbackDonut', 'chart-3d-donut');
    if (fallbackDonut) {
      fallbackDonut.setOption({
        backgroundColor: 'transparent',
        tooltip: { trigger: 'item', formatter: p => `${p.name} : ${formatEuro(p.value)} (${p.percent}%)` },
        series: [{
          type: 'pie',
          radius: ['45%', '75%'],
          itemStyle: { borderRadius: 8, borderColor: dark ? '#151F32' : '#fff', borderWidth: 3 },
          label: { color: textColor, fontSize: 11 },
          data: pochesList.map(p => ({ name: p.nom, value: Math.round(p.actuel), itemStyle: { color: p.couleur } }))
        }]
      }, true);
    }
  }

  // --- D. Colonnes 3D Comparatives (Highcharts 3D + Fallback ECharts) ---
  try {
    if (typeof Highcharts !== 'undefined') {
      highchartsInstances.cols3d = Highcharts.chart('chart-3d-columns', {
        chart: {
          type: 'column',
          backgroundColor: 'transparent',
          options3d: { enabled: true, alpha: 14, beta: 16, depth: 55, viewDistance: 28 }
        },
        credits: { enabled: false },
        title: { text: null },
        xAxis: {
          categories: pochesList.map(p => p.nom.replace('Livrets Épargne', 'Livrets').replace('CryptoMonnaies', 'Crypto')),
          labels: { style: { color: textColor, fontSize: '11px', fontWeight: '600' } },
          gridLineColor: gridColor
        },
        yAxis: {
          title: { text: null },
          labels: { style: { color: textColor, fontSize: '10px' }, formatter: function () { return (this.value / 1000) + ' k€'; } },
          gridLineColor: gridColor
        },
        legend: { itemStyle: { color: textColor, fontSize: '11px' } },
        tooltip: {
          backgroundColor: '#0F172A',
          borderWidth: 0,
          style: { color: '#F8FAFC', fontSize: '12px' },
          pointFormatter: function () {
            return `${this.series.name} : <b>${formatEuro(this.y)}</b><br/>`;
          }
        },
        plotOptions: {
          column: { depth: 28, grouping: true, groupZPadding: 8 }
        },
        series: [
          { name: 'Investi', color: dark ? '#475569' : '#94A3B8', data: pochesList.map(p => Math.round(p.investi)) },
          { name: 'Valeur actuelle', color: '#3B82F6', data: pochesList.map(p => ({ y: Math.round(p.actuel), color: p.couleur })) }
        ]
      });
    } else {
      throw new Error('Highcharts indisponible');
    }
  } catch (e) {
    const fallbackCols = getOrInitEChart('fallbackCols', 'chart-3d-columns');
    if (fallbackCols) {
      fallbackCols.setOption({
        backgroundColor: 'transparent',
        tooltip: { trigger: 'axis', valueFormatter: v => formatEuro(v) },
        legend: { bottom: 0, textStyle: { color: textColor } },
        xAxis: { type: 'category', data: pochesList.map(p => p.nom), axisLabel: { color: textColor, fontSize: 10 } },
        yAxis: { type: 'value', splitLine: { lineStyle: { color: gridColor } }, axisLabel: { color: textColor, formatter: v => (v/1000)+' k€' } },
        series: [
          { name: 'Investi', type: 'bar', data: pochesList.map(p => Math.round(p.investi)), itemStyle: { color: '#94A3B8', borderRadius: [6,6,0,0] } },
          { name: 'Actuel', type: 'bar', data: pochesList.map(p => ({ value: Math.round(p.actuel), itemStyle: { color: p.couleur, borderRadius: [6,6,0,0] } })) }
        ]
      }, true);
    }
  }
}

/**
 * Calcule et trace la projection d'intérêts composés (avec resize garanti).
 */
function renderProjectionChart(startCapital) {
  document.getElementById('sim-start-val').textContent = formatEuro(startCapital);
  const monthly = Number(document.getElementById('sim-monthly').value);
  const annualRate = Number(document.getElementById('sim-rate').value) / 100;
  const years = Number(document.getElementById('sim-years').value);

  document.getElementById('sim-monthly-val').textContent = monthly;
  document.getElementById('sim-rate-val').textContent = (annualRate * 100).toFixed(1).replace('.0', '');
  document.getElementById('sim-years-val').textContent = years;

  const labels = [];
  const totalSeries = [];
  const investedSeries = [];
  const baseYear = new Date().getFullYear();

  let capital = startCapital;
  let invested = startCapital;
  for (let y = 0; y <= years; y++) {
    labels.push(String(baseYear + y));
    totalSeries.push(Math.round(capital));
    investedSeries.push(Math.round(invested));
    for (let m = 0; m < 12; m++) {
      capital = (capital + monthly) * (1 + annualRate / 12);
      invested += monthly;
    }
  }

  const finalCap = totalSeries[totalSeries.length - 1] || 0;
  const finalInv = investedSeries[investedSeries.length - 1] || 0;
  const interests = Math.max(0, finalCap - finalInv);

  document.getElementById('sim-final-val').textContent = formatEuroRound(finalCap);
  document.getElementById('sim-interest-val').textContent = `+${formatEuroRound(interests)}`;

  const dark = isDarkMode();
  const textColor = dark ? '#94A3B8' : '#64748B';
  const gridLine = dark ? '#1E293B' : '#F1F5F9';

  const chart = getOrInitEChart('projection', 'chart-projection');
  if (!chart) return;

  chart.setOption({
    backgroundColor: 'transparent',
    tooltip: { trigger: 'axis', backgroundColor: '#0F172A', borderWidth: 0, textStyle: { color: '#fff', fontSize: 12 }, valueFormatter: v => formatEuroRound(v) },
    legend: { bottom: 0, textStyle: { fontSize: 11, color: textColor } },
    grid: { left: 12, right: 16, top: 14, bottom: 34, containLabel: true },
    xAxis: { type: 'category', data: labels, axisLabel: { color: textColor, fontSize: 10 } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: gridLine } }, axisLabel: { color: textColor, fontSize: 10, formatter: v => (v / 1000).toFixed(0) + ' k€' } },
    series: [
      {
        name: 'Patrimoine projeté',
        type: 'line',
        smooth: true,
        symbol: 'none',
        lineStyle: { width: 3, color: '#10B981' },
        areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: 'rgba(16,185,129,0.28)' }, { offset: 1, color: 'rgba(16,185,129,0.01)' }]) },
        data: totalSeries
      },
      {
        name: 'Effort épargne cumulé',
        type: 'line',
        smooth: true,
        symbol: 'none',
        lineStyle: { width: 2, type: 'dashed', color: '#6366F1' },
        data: investedSeries
      }
    ]
  }, true);

  // Force un recalcul de la largeur réelle du graphique
  chart.resize();
}


// ============================================================================
// 9b. VUE 5 : SIMULATEURS (Intérêts composés façon Finary & Crédit)
// ============================================================================

function switchSimulatorTab(tab) {
  activeSimTab = tab;
  const isCompound = tab === 'compound';
  const isCredit = tab === 'credit';
  const isFiscal = tab === 'fiscal';

  document.getElementById('sim-panel-compound').classList.toggle('hidden', !isCompound);
  document.getElementById('sim-panel-credit').classList.toggle('hidden', !isCredit);
  const fPanel = document.getElementById('sim-panel-fiscal');
  if (fPanel) fPanel.classList.toggle('hidden', !isFiscal);

  document.getElementById('btn-sim-tab-compound').classList.toggle('active', isCompound);
  document.getElementById('btn-sim-tab-credit').classList.toggle('active', isCredit);
  const fBtn = document.getElementById('btn-sim-tab-fiscal');
  if (fBtn) fBtn.classList.toggle('active', isFiscal);
  const activeTabBtn = document.getElementById('btn-sim-tab-' + tab);
  if (activeTabBtn && typeof activeTabBtn.scrollIntoView === 'function') {
    try { activeTabBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (e) {}
  }

  // Le bouton "Injecter mon patrimoine actuel" est pertinent pour les intérêts composés
  const usePatBtn = document.getElementById('btn-sim-use-patrimoine');
  if (usePatBtn) usePatBtn.classList.toggle('hidden', !isCompound);

  requestAnimationFrame(() => {
    renderSimulateurs();
    setTimeout(resizeAllCharts, 90);
  });
}

function applyPortfolioRateToProjection(scope = 'global') {
  const pStats = getPatrimoineStats({ includeChecking: getActiveIncludeChecking() });
  const rawRate = scope === 'invest' ? pStats.investedExpectedRate : pStats.globalExpectedRate;
  const clamped = Math.max(0, Math.min(20, Number(rawRate.toFixed(1))));
  const rateEl = document.getElementById('sim-rate');
  if (rateEl) rateEl.value = clamped;
  renderProjectionChart(pStats.totalActuel);
  showToast(`Rendement appliqué : ${clamped.toFixed(1).replace('.', ',')} %/an (${scope === 'invest' ? 'poche Investissements' : 'patrimoine global'})`, 'success');
}

function openProjectionWithPortfolioRate() {
  switchView('analyses');
  setTimeout(() => applyPortfolioRateToProjection('global'), 120);
}

function applyPortfolioRateToCompound() {
  const pStats = getPatrimoineStats({ includeChecking: getActiveIncludeChecking() });
  const rate = Number(pStats.globalExpectedRate.toFixed(1));
  setCompoundPreset(rate);
  showToast(`Rendement visé de votre patrimoine appliqué (${rate.toFixed(1).replace('.', ',')} %/an)`, 'success');
}

function setCompoundPreset(rate) {
  const numEl = document.getElementById('ci-rate-num');
  const rngEl = document.getElementById('ci-rate-range');
  if (numEl) numEl.value = rate;
  if (rngEl) rngEl.value = Math.min(Number(rngEl.max), rate);
  renderCompoundSimulator();
}

function toggleSimTable(wrapId, chevronId) {
  const wrap = document.getElementById(wrapId);
  const chev = document.getElementById(chevronId);
  if (!wrap) return;
  const isHidden = wrap.classList.toggle('hidden');
  if (chev) {
    chev.setAttribute('data-lucide', isHidden ? 'chevron-down' : 'chevron-up');
    lucide.createIcons();
  }
}

function renderSimulateurs() {
  const pStats = getPatrimoineStats({ includeChecking: getActiveIncludeChecking() });
  const ciPortLbl = document.getElementById('ci-portfolio-rate-label');
  if (ciPortLbl) ciPortLbl.textContent = pStats.globalExpectedRate.toFixed(1).replace('.', ',');
  if (activeSimTab === 'compound') {
    renderCompoundSimulator();
  } else if (activeSimTab === 'fiscal') {
    if (typeof window.renderFiscalSimulator === 'function') window.renderFiscalSimulator('sim-panel-fiscal');
  } else {
    renderCreditSimulator();
  }
}

/**
 * Calcule et affiche le simulateur d'intérêts composés façon Finary.
 * Modèle mois par mois gérant librement la fréquence de versement et de capitalisation.
 */
function renderCompoundSimulator() {
  const initial = Math.max(0, parseFloat(document.getElementById('ci-initial-num').value) || 0);
  const contrib = Math.max(0, parseFloat(document.getElementById('ci-contrib-num').value) || 0);
  const contribFreq = parseInt(document.getElementById('ci-contrib-freq').value, 10) || 12; // 12, 4 ou 1
  const years = Math.max(1, Math.min(50, parseInt(document.getElementById('ci-years-num').value, 10) || 20));
  const annualRate = Math.max(0, parseFloat(document.getElementById('ci-rate-num').value) || 0) / 100;
  const compFreq = parseInt(document.getElementById('ci-compounding').value, 10) || 12; // 12, 4 ou 1

  const contribStepMonths = 12 / contribFreq; // 1, 3 ou 12
  const compStepMonths = 12 / compFreq;       // 1, 3 ou 12
  const periodRate = annualRate / compFreq;

  const baseYear = new Date().getFullYear();
  const labels = [];
  const initSeries = [];
  const contribSeries = [];
  const interestSeries = [];
  const tableRows = [];

  let balance = initial;
  let totalContrib = 0;
  let prevTotalInterest = 0;

  for (let y = 0; y <= years; y++) {
    const cumInterest = Math.max(0, balance - initial - totalContrib);
    const yearInterest = Math.max(0, cumInterest - prevTotalInterest);

    labels.push(String(baseYear + y));
    initSeries.push(Math.round(initial));
    contribSeries.push(Math.round(totalContrib));
    interestSeries.push(Math.round(cumInterest));

    if (y > 0) {
      tableRows.push({
        yearLabel: `Année ${y} (${baseYear + y})`,
        investi: initial + totalContrib,
        yearInterest,
        cumInterest,
        total: balance
      });
    }
    prevTotalInterest = cumInterest;

    if (y < years) {
      for (let m = 1; m <= 12; m++) {
        // Versement régulier selon la fréquence choisie
        if (m % contribStepMonths === 0) {
          balance += contrib;
          totalContrib += contrib;
        }
        // Capitalisation des intérêts selon l'intervalle choisi
        if (m % compStepMonths === 0) {
          balance *= (1 + periodRate);
        }
      }
    }
  }

  const totalInvested = initial + totalContrib;
  const totalInterest = Math.max(0, balance - totalInvested);
  const mult = totalInvested > 0 ? (balance / totalInvested) : 1;
  const invPct = balance > 0 ? (totalInvested / balance) * 100 : 100;
  const intPct = balance > 0 ? (totalInterest / balance) * 100 : 0;

  // Mise à jour des 3 cartes résultats
  document.getElementById('ci-res-final').textContent = formatEuroRound(balance);
  document.getElementById('ci-res-mult').textContent = `× ${mult.toFixed(2).replace('.', ',')} votre mise`;
  document.getElementById('ci-res-invested').textContent = formatEuroRound(totalInvested);
  document.getElementById('ci-res-invested-pct').textContent = `${invPct.toFixed(1).replace('.', ',')} % du capital final`;
  document.getElementById('ci-res-interest').textContent = `+${formatEuroRound(totalInterest)}`;
  document.getElementById('ci-res-interest-pct').textContent = `${intPct.toFixed(1).replace('.', ',')} % du capital final`;

  // Graphique ECharts empilé façon Finary
  const dark = isDarkMode();
  const textColor = dark ? '#94A3B8' : '#64748B';
  const gridLine = dark ? '#1E293B' : '#F1F5F9';
  const chart = getOrInitEChart('simCompound', 'chart-sim-compound');
  if (chart) {
    const isBar = compoundChartStyle === 'bar';
    chart.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: isBar ? 'shadow' : 'line' },
        backgroundColor: '#0F172A',
        borderWidth: 0,
        textStyle: { color: '#F8FAFC', fontSize: 12 },
        formatter: params => {
          const year = params[0]?.axisValue || '';
          const total = params.reduce((s, p) => s + (Number(p.value) || 0), 0);
          const lines = params.map(p => `${p.marker} ${p.seriesName} : <b>${formatEuroRound(p.value)}</b>`);
          return `<div style="margin-bottom:4px"><strong>${year}</strong> · Total : <strong>${formatEuroRound(total)}</strong></div>` + lines.join('<br/>');
        }
      },
      legend: { bottom: 0, textStyle: { fontSize: 11, color: textColor } },
      grid: { left: 12, right: 16, top: 18, bottom: 38, containLabel: true },
      xAxis: { type: 'category', data: labels, axisLine: { lineStyle: { color: gridLine } }, axisLabel: { color: textColor, fontSize: 11 } },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: gridLine } },
        axisLabel: {
          color: textColor,
          fontSize: 11,
          formatter: v => v >= 1000000 ? `${(v / 1000000).toFixed(1)} M€` : `${(v / 1000).toFixed(0)} k€`
        }
      },
      series: [
        {
          name: 'Capital initial',
          type: isBar ? 'bar' : 'line',
          stack: 'total',
          smooth: true,
          areaStyle: isBar ? undefined : { opacity: 0.75 },
          itemStyle: { color: dark ? '#64748B' : '#94A3B8' },
          data: initSeries
        },
        {
          name: 'Versements cumulés',
          type: isBar ? 'bar' : 'line',
          stack: 'total',
          smooth: true,
          areaStyle: isBar ? undefined : { opacity: 0.75 },
          itemStyle: { color: '#3B82F6' },
          data: contribSeries
        },
        {
          name: 'Intérêts composés',
          type: isBar ? 'bar' : 'line',
          stack: 'total',
          smooth: true,
          areaStyle: isBar ? undefined : { opacity: 0.8 },
          itemStyle: { color: '#10B981', borderRadius: isBar ? [4, 4, 0, 0] : 0 },
          data: interestSeries
        }
      ]
    }, true);
    chart.resize();
  }

  // Remplissage du tableau annuel
  const tbody = document.getElementById('ci-table-body');
  if (tbody) {
    tbody.innerHTML = tableRows.map(r => `
      <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
        <td class="py-2.5 px-5 font-semibold">${r.yearLabel}</td>
        <td class="py-2.5 px-4 text-right text-slate-500 dark:text-slate-400">${formatEuroRound(r.invested)}</td>
        <td class="py-2.5 px-4 text-right text-emerald-600 dark:text-emerald-400 font-semibold">+${formatEuroRound(r.yearInterest)}</td>
        <td class="py-2.5 px-4 text-right text-emerald-600 dark:text-emerald-400 font-bold">+${formatEuroRound(r.cumInterest)}</td>
        <td class="py-2.5 px-5 text-right font-extrabold">${formatEuroRound(r.total)}</td>
      </tr>
    `).join('');
  }
}

/**
 * Calcule et affiche le simulateur de crédit (mensualité, coût total, amortissement).
 */
function renderCreditSimulator() {
  const amount = Math.max(1000, parseFloat(document.getElementById('cr-amount-num').value) || 200000);
  const years = Math.max(1, Math.min(35, parseInt(document.getElementById('cr-years-num').value, 10) || 20));
  const annualRate = Math.max(0, parseFloat(document.getElementById('cr-rate-num').value) || 0) / 100;
  const insRate = Math.max(0, parseFloat(document.getElementById('cr-ins-num').value) || 0) / 100;
  const downPayment = Math.max(0, parseFloat(document.getElementById('cr-down-num').value) || 0);

  const totalMonths = years * 12;
  const monthlyRate = annualRate / 12;

  // Mensualité hors assurance (formule standard à échéances constantes)
  let monthlyCredit = 0;
  if (monthlyRate === 0) {
    monthlyCredit = amount / totalMonths;
  } else {
    monthlyCredit = amount * (monthlyRate / (1 - Math.pow(1 + monthlyRate, -totalMonths)));
  }

  // Assurance mensuelle calculée sur le capital initial (convention classique en France)
  const monthlyInsurance = (amount * insRate) / 12;
  const monthlyTotal = monthlyCredit + monthlyInsurance;

  const totalInsurance = monthlyInsurance * totalMonths;
  const totalInterest = Math.max(0, (monthlyCredit * totalMonths) - amount);
  const totalCost = totalInterest + totalInsurance;
  const totalRepaid = amount + totalCost;

  // Mise à jour des KPIs & note budget
  document.getElementById('cr-budget-note').textContent = downPayment > 0
    ? `Budget total projet : ${formatEuroRound(amount + downPayment)} (dont ${formatEuroRound(downPayment)} d'apport)`
    : `Budget total financé : ${formatEuroRound(amount)}`;

  document.getElementById('cr-res-monthly').textContent = formatEuro(monthlyTotal);
  document.getElementById('cr-res-monthly-split').textContent = `Crédit : ${formatEuro(monthlyCredit)} · Assurance : ${formatEuro(monthlyInsurance)}`;
  document.getElementById('cr-res-total-cost').textContent = formatEuroRound(totalCost);
  document.getElementById('cr-res-interest-only').textContent = `Dont intérêts : ${formatEuroRound(totalInterest)}`;
  document.getElementById('cr-res-total-repaid').textContent = formatEuroRound(totalRepaid);
  document.getElementById('cr-res-ins-only').textContent = `Assurance : ${formatEuroRound(totalInsurance)}`;

  // Construction du tableau d'amortissement annuel
  let remaining = amount;
  const baseYear = new Date().getFullYear();
  const labels = [String(baseYear)];
  const remainingSeries = [Math.round(amount)];
  const amortRows = [];

  for (let y = 1; y <= years; y++) {
    let yearPrincipal = 0;
    let yearInterest = 0;
    const yearIns = monthlyInsurance * 12;

    for (let m = 1; m <= 12; m++) {
      const interestM = remaining * monthlyRate;
      const principalM = Math.min(remaining, monthlyCredit - interestM);
      remaining = Math.max(0, remaining - principalM);
      yearPrincipal += principalM;
      yearInterest += interestM;
    }

    labels.push(String(baseYear + y));
    remainingSeries.push(Math.round(remaining));
    amortRows.push({
      yearLabel: `Année ${y} (${baseYear + y})`,
      principal: yearPrincipal,
      interest: yearInterest,
      insurance: yearIns,
      remaining
    });
  }

  const dark = isDarkMode();
  const textColor = dark ? '#94A3B8' : '#64748B';
  const gridLine = dark ? '#1E293B' : '#F1F5F9';

  // Graphique 1 : Donut de répartition du coût total
  const donut = getOrInitEChart('simCreditDonut', 'chart-sim-credit-donut');
  if (donut) {
    donut.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        backgroundColor: '#0F172A',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 12 },
        formatter: p => `${p.name} : <b>${formatEuroRound(p.value)}</b> (${p.percent}%)`
      },
      legend: { bottom: 0, textStyle: { fontSize: 10, color: textColor } },
      series: [{
        type: 'pie',
        radius: ['50%', '76%'],
        center: ['50%', '44%'],
        itemStyle: { borderRadius: 6, borderColor: dark ? '#151F32' : '#FFFFFF', borderWidth: 3 },
        label: { show: false },
        data: [
          { name: 'Capital', value: Math.round(amount), itemStyle: { color: '#3B82F6' } },
          { name: 'Intérêts', value: Math.round(totalInterest), itemStyle: { color: '#F43F5E' } },
          { name: 'Assurance', value: Math.round(totalInsurance), itemStyle: { color: '#F59E0B' } }
        ]
      }]
    }, true);
    donut.resize();
  }

  // Graphique 2 : Courbe d'amortissement du capital restant dû
  const amortChart = getOrInitEChart('simCreditAmort', 'chart-sim-credit-amort');
  if (amortChart) {
    amortChart.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#0F172A',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 12 },
        valueFormatter: v => formatEuroRound(v)
      },
      grid: { left: 10, right: 14, top: 14, bottom: 20, containLabel: true },
      xAxis: { type: 'category', data: labels, axisLabel: { color: textColor, fontSize: 10 } },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: gridLine } },
        axisLabel: { color: textColor, fontSize: 10, formatter: v => `${(v / 1000).toFixed(0)} k€` }
      },
      series: [{
        name: 'Capital restant dû',
        type: 'line',
        smooth: true,
        symbol: 'none',
        lineStyle: { width: 3, color: '#6366F1' },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(99, 102, 241, 0.30)' },
            { offset: 1, color: 'rgba(99, 102, 241, 0.02)' }
          ])
        },
        data: remainingSeries
      }]
    }, true);
    amortChart.resize();
  }

  // Tableau d'amortissement annuel
  const tbody = document.getElementById('cr-table-body');
  if (tbody) {
    tbody.innerHTML = amortRows.map(r => `
      <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
        <td class="py-2.5 px-5 font-semibold">${r.yearLabel}</td>
        <td class="py-2.5 px-4 text-right text-blue-600 dark:text-blue-400 font-semibold">${formatEuroRound(r.principal)}</td>
        <td class="py-2.5 px-4 text-right text-rose-500 font-semibold">${formatEuroRound(r.interest)}</td>
        <td class="py-2.5 px-4 text-right text-amber-500">${formatEuroRound(r.insurance)}</td>
        <td class="py-2.5 px-5 text-right font-extrabold">${formatEuroRound(r.remaining)}</td>
      </tr>
    `).join('');
  }
}

/**
 * Lie un champ numérique et un curseur (range) de manière bidirectionnelle.
 */
function bindRangeAndNumber(rangeId, numId, onChange) {
  const rng = document.getElementById(rangeId);
  const num = document.getElementById(numId);
  if (!rng || !num) return;
  rng.addEventListener('input', () => {
    num.value = rng.value;
    onChange();
  });
  num.addEventListener('input', () => {
    const val = parseFloat(num.value);
    if (!isNaN(val)) {
      rng.value = Math.max(Number(rng.min), Math.min(Number(rng.max), val));
    }
    onChange();
  });
}


// ============================================================================
// 9c. VUE 6 : IMMOBILIER (Calculs exacts, Quote-part, Loyers, Crédit & CRUD)
// ============================================================================

/**
 * Calcule l'échéancier mensuel et le capital restant dû d'un bien pour un mois donné (AAAA-MM).
 */
function computeImmoLoanSchedule(credit, targetMonthStr) {
  const capInit = Number(credit?.capitalAmortir || credit?.montantEmprunte || 0);
  const mensualite = Number(credit?.mensualite || 0);
  const tauxAnnuel = Number(credit?.tauxAnnuel || 0) / 100;
  const monthlyRate = tauxAnnuel / 12;
  const startStr = credit?.dateDebutAmort || '2026-09';
  const [startY, startM] = startStr.split('-').map(Number);

  if (capInit <= 0 || mensualite <= 0) {
    return { remainingAtTarget: 0, amortizedAtTarget: 0, annualRows: [], chartYears: [], chartRemaining: [], chartAmortized: [] };
  }

  const [tY, tM] = (targetMonthStr || '2026-11').split('-').map(Number);
  const monthsElapsed = (tY - startY) * 12 + (tM - startM) + 1;

  let remaining = capInit;
  let remainingAtTarget = monthsElapsed <= 0 ? capInit : 0;
  let monthIndex = 0;

  const byYear = {};
  let curY = startY;
  let curM = startM;

  // Boucle mensuelle (max 420 mois = 35 ans par sécurité)
  while (remaining > 0.01 && monthIndex < 420) {
    monthIndex++;
    const interest = remaining * monthlyRate;
    const principal = Math.min(remaining, Math.max(0, mensualite - interest));
    remaining = Math.max(0, remaining - principal);

    if (monthIndex === monthsElapsed) {
      remainingAtTarget = remaining;
    }

    if (!byYear[curY]) byYear[curY] = { year: curY, principal: 0, interest: 0, remaining };
    byYear[curY].principal += principal;
    byYear[curY].interest += interest;
    byYear[curY].remaining = remaining;

    curM++;
    if (curM > 12) { curM = 1; curY++; }
  }

  if (monthsElapsed > monthIndex) remainingAtTarget = 0;

  const annualRows = Object.values(byYear).sort((a, b) => a.year - b.year);
  return {
    remainingAtTarget: Number(remainingAtTarget.toFixed(2)),
    amortizedAtTarget: Number(Math.max(0, capInit - remainingAtTarget).toFixed(2)),
    annualRows,
    chartYears: annualRows.map(r => String(r.year)),
    chartRemaining: annualRows.map(r => Math.round(r.remaining)),
    chartAmortized: annualRows.map(r => Math.round(Math.max(0, capInit - r.remaining)))
  };
}

/**
 * Calcule tous les indicateurs financiers d'un bien immobilier (en 100% et en quote-part).
 */
function toMonthlyAmount(val, period = 'monthly') {
  const num = Number(val) || 0;
  if (period === 'quarterly') return num / 3;
  if (period === 'yearly') return num / 12;
  return num;
}

function getImmoChargeMonthly(charges, rawKey, periodKey, legacyMonthlyKey, legacyYearlyKey = null) {
  if (!charges) return 0;
  if (charges[rawKey] !== undefined && charges[rawKey] !== null && charges[rawKey] !== '') {
    return toMonthlyAmount(charges[rawKey], charges[periodKey] || 'monthly');
  }
  if (legacyMonthlyKey && charges[legacyMonthlyKey] !== undefined) {
    return Number(charges[legacyMonthlyKey] || 0);
  }
  if (legacyYearlyKey && charges[legacyYearlyKey] !== undefined) {
    return Number(charges[legacyYearlyKey] || 0) / 12;
  }
  return 0;
}

/**
 * Calcule tous les indicateurs financiers d'un bien immobilier (100 % et quote-part réelle,
 * incluant le recalcul du crédit en cas d'apports asymétriques en co-propriété).
 */
function getImmoPropertyMetrics(prop, monthStr) {
  const isCoprop = prop.isCoprop !== undefined
    ? Boolean(prop.isCoprop)
    : ((Number(prop.quotePartPct) || 100) < 100 || Boolean((prop.coProprietaire || '').trim()));
  const ratio = isCoprop
    ? Math.max(0.01, Math.min(1, (Number(prop.quotePartPct) || 50) / 100))
    : 1;

  const loan = computeImmoLoanSchedule(prop.credit, monthStr);
  const capInit = Number(prop.credit?.capitalAmortir || prop.credit?.montantEmprunte || 0);

  const apportPerso = Number(prop.apportPersonnel || 0);
  const rawApportGlobal = prop.apportGlobal !== undefined && prop.apportGlobal !== null && prop.apportGlobal !== ''
    ? Number(prop.apportGlobal)
    : (apportPerso + Number(prop.apportCoProprietaire || 0));
  const apportGlobal = isCoprop ? Math.max(apportPerso, rawApportGlobal) : apportPerso;
  const apportCoprop = Math.max(0, apportGlobal - apportPerso);

  const creditByApport = isCoprop && (prop.creditByApport !== false) && apportGlobal > 0 && capInit > 0;
  let myLoanInit = capInit * ratio;
  let creditRatio = ratio;
  if (creditByApport) {
    const baseFinancement = capInit + apportGlobal;
    myLoanInit = Math.max(0, Math.min(capInit, (baseFinancement * ratio) - apportPerso));
    creditRatio = capInit > 0 ? (myLoanInit / capInit) : ratio;
  }
  const copropLoanInit = Math.max(0, capInit - myLoanInit);

  const loyerMensuel100 = (prop.loyers || []).reduce((s, l) => s + Number(l.montant || 0), 0);
  const coproM = getImmoChargeMonthly(prop.charges, 'coproMontant', 'coproPeriod', 'coproMensuel');
  const impotsM = getImmoChargeMonthly(prop.charges, 'impotsMontant', 'impotsPeriod', null, 'impotsLocauxAnnuel');
  const annexesM = getImmoChargeMonthly(prop.charges, 'annexesMontant', 'annexesPeriod', 'chargesAnnexesMensuel');
  const assurM = getImmoChargeMonthly(prop.charges, 'assurMontant', 'assurPeriod', 'assuranceEmprunteurMensuel');
  const creditM = Number(prop.credit?.mensualite || 0);

  const chargesHorsCredit100 = coproM + impotsM + annexesM;
  const sortiesTotales100 = chargesHorsCredit100 + creditM + assurM;
  const cashflow100 = loyerMensuel100 - sortiesTotales100;

  const valeur100 = Number(prop.valeurActuelle || prop.prixAchat || 0);
  const dette100 = loan.remainingAtTarget;
  const amorti100 = loan.amortizedAtTarget;
  const net100 = valeur100 - dette100;

  // Ma part réelle (propriété sur valeur/loyers/charges ; part crédit recalculée sur dette/mensualité/assurance)
  const myValeur = valeur100 * ratio;
  const myDette = dette100 * creditRatio;
  const myAmorti = amorti100 * creditRatio;
  const myNet = myValeur - myDette;
  const myLoyer = loyerMensuel100 * ratio;
  const myChargesHorsCredit = chargesHorsCredit100 * ratio;
  const myCreditM = creditM * creditRatio;
  const myAssurM = assurM * creditRatio;
  const mySorties = myChargesHorsCredit + myCreditM + myAssurM;
  const myCashflow = myLoyer - mySorties;

  const coutTotalAcq = Number(prop.prixAchat || 0)
    + Number(prop.fraisNotaire || 0)
    + Number(prop.fraisGarantie || 0)
    + Number(prop.fraisDossier || 0)
    + Number(prop.autresFrais || 0);

  const rendementBrut = coutTotalAcq > 0 ? ((loyerMensuel100 * 12) / coutTotalAcq) * 100 : 0;
  const rendementNet = coutTotalAcq > 0 ? (((loyerMensuel100 - chargesHorsCredit100) * 12) / coutTotalAcq) * 100 : 0;
  const cashOnCash = apportPerso > 0 ? ((myCashflow * 12) / apportPerso) * 100 : 0;

  return {
    isCoprop,
    ratio,
    creditRatio,
    creditByApport,
    apportPerso,
    apportGlobal,
    apportCoprop,
    myLoanInit,
    copropLoanInit,
    loan,
    valeur100,
    dette100,
    amorti100,
    net100,
    myValeur,
    myDette,
    myAmorti,
    myNet,
    loyerMensuel100,
    myLoyer,
    coproM,
    impotsM,
    annexesM,
    assurM,
    creditM,
    myCreditM,
    myAssurM,
    chargesHorsCredit100,
    myChargesHorsCredit,
    sortiesTotales100,
    mySorties,
    cashflow100,
    myCashflow,
    coutTotalAcq,
    rendementBrut,
    rendementNet,
    cashOnCash
  };
}

/**
 * Agrège tous les biens immobiliers selon le périmètre ('part' ou 'total').
 */
function getImmoTotals(monthStr, scope = 'part', customList = null) {
  const list = Array.isArray(customList) ? customList : (Array.isArray(state.immobilier) ? state.immobilier : []);
  let valeur = 0, dette = 0, amorti = 0, loyers = 0, sorties = 0, cashflow = 0, apport = 0, coutAcq = 0, chargesHorsCredit = 0;

  list.forEach(prop => {
    const m = getImmoPropertyMetrics(prop, monthStr);
    if (scope === 'part') {
      valeur += m.myValeur;
      dette += m.myDette;
      amorti += m.myAmorti;
      loyers += m.myLoyer;
      sorties += m.mySorties;
      chargesHorsCredit += m.myChargesHorsCredit;
      cashflow += m.myCashflow;
      coutAcq += m.coutTotalAcq * m.ratio;
      apport += m.apportPerso;
    } else {
      valeur += m.valeur100;
      dette += m.dette100;
      amorti += m.amorti100;
      loyers += m.loyerMensuel100;
      sorties += m.sortiesTotales100;
      chargesHorsCredit += m.chargesHorsCredit100;
      cashflow += m.cashflow100;
      coutAcq += m.coutTotalAcq;
      apport += m.apportGlobal;
    }
  });

  const net = valeur - dette;
  const rendementBrut = coutAcq > 0 ? ((loyers * 12) / coutAcq) * 100 : 0;
  const rendementNet = coutAcq > 0 ? (((loyers - chargesHorsCredit) * 12) / coutAcq) * 100 : 0;
  const cashOnCash = apport > 0 ? ((cashflow * 12) / apport) * 100 : 0;

  return { count: list.length, valeur, dette, amorti, net, loyers, sorties, cashflow, apport, rendementBrut, rendementNet, cashOnCash };
}

function setImmoScope(scope) {
  immoScope = scope;
  renderImmobilier();
  lucide.createIcons();
}

function toggleImmoSimMode(enabled) {
  immoSimMode = Boolean(enabled);
  if (typeof playFX === 'function') playFX('tab');
  renderImmobilier();
  lucide.createIcons();
  if (immoSimMode) {
    showToast('🧪 Mode Simulation Immobilier activé (analyse ponctuelle non enregistrée)', 'info');
  } else {
    showToast('Retour sur vos biens immobiliers réels', 'info');
  }
}

function resetImmoSimulation() {
  immoSimList = [];
  renderImmobilier();
  lucide.createIcons();
  showToast('Simulation immobilière réinitialisée', 'info');
}

function loadSampleImmoSimulation() {
  const curM = typeof selectedMonth !== 'undefined' ? selectedMonth : getCurrentMonthStr();
  immoSimList = [{
    id: 'sim_' + Date.now(),
    nom: 'T2 Locatif Centre (Simulation)',
    surface: 44,
    prixAchat: 165000,
    valeurActuelle: 165000,
    isCoprop: false,
    quotePartPct: 100,
    coProprietaire: '',
    apportPersonnel: 20000,
    apportGlobal: 20000,
    apportCoProprietaire: 0,
    creditByApport: false,
    fraisNotaire: 13200,
    fraisGarantie: 2500,
    fraisDossier: 0,
    autresFrais: 0,
    loyers: [{ locataire: 'Loyer estimé (meublé)', montant: 890 }],
    charges: {
      coproMontant: 95,
      coproPeriod: 'monthly',
      coproMensuel: 95,
      impotsMontant: 960,
      impotsPeriod: 'yearly',
      impotsLocauxAnnuel: 960,
      annexesMontant: 45,
      annexesPeriod: 'monthly',
      chargesAnnexesMensuel: 45,
      chargesAnnexesDetail: [],
      assurMontant: 32,
      assurPeriod: 'monthly',
      assuranceEmprunteurMensuel: 32
    },
    credit: {
      banque: 'Simulation prêt 20 ans',
      numeroPret: '',
      capitalAmortir: 160700,
      mensualite: 928,
      tauxAnnuel: 3.45,
      dateDebutAmort: curM
    }
  }];
  renderImmobilier();
  lucide.createIcons();
  showToast('Exemple locatif chargé en Mode Simulation — modifiez-le librement !', 'info');
}

function estimateImmoNotaryFees(pct) {
  const price = parseFloat(document.getElementById('immo-prix-achat')?.value) || 0;
  if (price <= 0) {
    showToast("Saisissez d'abord un prix d'achat pour estimer les frais de notaire.", 'info');
    return;
  }
  const el = document.getElementById('immo-notaire');
  if (el) {
    el.value = Math.round(price * (pct / 100));
    updateImmoModalSplitPreview();
  }
}

function promoteSimImmoToReal(simId) {
  const simProp = immoSimList.find(p => p.id === simId);
  if (!simProp) return;
  if (!confirm(`Ajouter « ${simProp.nom} » à vos biens immobiliers réels ?\nIl sera enregistré dans votre profil et pris en compte dans vos statistiques et badges.`)) return;
  const realCopy = structuredClone(simProp);
  realCopy.id = 'immo_' + Date.now();
  realCopy.nom = String(realCopy.nom || 'Bien immobilier').replace(/\s*\(Simulation\)\s*/gi, '').trim() || 'Bien immobilier';
  if (!Array.isArray(state.immobilier)) state.immobilier = [];
  state.immobilier.push(realCopy);
  immoSimList = immoSimList.filter(p => p.id !== simId);
  immoSimMode = false;
  saveState();
  renderCurrentView();
  if (typeof playFX === 'function') playFX('success');
  if (typeof triggerThemeEffect === 'function') triggerThemeEffect('major');
  showToast(`🏠 « ${realCopy.nom} » ajouté à vos biens réels !`, 'success');
}

function renderImmobilier() {
  if (typeof isMobileShellMode === 'function' && isMobileShellMode() && typeof window.renderMinimalImmobilier === 'function') {
    window.renderMinimalImmobilier();
    return;
  }
  document.getElementById('btn-immo-scope-part').classList.toggle('active', immoScope === 'part');
  document.getElementById('btn-immo-scope-total').classList.toggle('active', immoScope === 'total');

  // Synchronisation visuelle du switch Biens réels / Simulation
  const simToggle = document.getElementById('immo-sim-toggle');
  if (simToggle) simToggle.checked = immoSimMode;
  const viewEl = document.getElementById('view-immobilier');
  if (viewEl) viewEl.classList.toggle('pf-immo-sim-active', immoSimMode);
  const simBanner = document.getElementById('immo-sim-banner');
  if (simBanner) simBanner.classList.toggle('hidden', !immoSimMode);
  const simResetBtn = document.getElementById('btn-immo-sim-reset');
  if (simResetBtn) simResetBtn.classList.toggle('hidden', !immoSimMode || immoSimList.length === 0);
  const lblReal = document.getElementById('immo-switch-label-real');
  const lblSim = document.getElementById('immo-switch-label-sim');
  if (lblReal) lblReal.className = immoSimMode ? 'text-slate-400' : 'text-slate-700 dark:text-slate-200';
  if (lblSim) lblSim.className = immoSimMode ? 'text-amber-600 dark:text-amber-400 font-extrabold' : 'text-slate-400';
  const addLbl = document.getElementById('btn-open-immo-label');
  if (addLbl) addLbl.textContent = immoSimMode ? 'Simuler un bien' : 'Ajouter un bien';

  const activeList = immoSimMode ? immoSimList : (Array.isArray(state.immobilier) ? state.immobilier : []);
  const totals = getImmoTotals(selectedMonth, immoScope, activeList);
  const scopeLbl = immoScope === 'part' ? 'Ma part' : '100 %';

  document.getElementById('immo-kpi-val-label').textContent = `Valeur immobilière (${scopeLbl})`;
  document.getElementById('immo-kpi-valeur').textContent = formatEuroRound(totals.valeur);
  document.getElementById('immo-kpi-net-sub').textContent = `Net de crédit : ${formatEuroRound(totals.net)}`;
  document.getElementById('immo-kpi-dette').textContent = formatEuroRound(totals.dette);
  document.getElementById('immo-kpi-amorti').textContent = `Déjà amorti : ${formatEuroRound(totals.amorti)}`;

  const cfEl = document.getElementById('immo-kpi-cashflow');
  cfEl.textContent = `${totals.cashflow >= 0 ? '+' : ''}${formatEuro(totals.cashflow)}`;
  cfEl.className = `mt-2 text-2xl font-display font-extrabold pf-secret ${totals.cashflow >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`;
  document.getElementById('immo-kpi-loyers').textContent = `Loyers : ${formatEuroRound(totals.loyers)} · Sorties : ${formatEuroRound(totals.sorties)}`;

  document.getElementById('immo-kpi-rendement').textContent = `${totals.rendementBrut.toFixed(1).replace('.', ',')} % brut`;
  document.getElementById('immo-kpi-coc').textContent = `Net : ${totals.rendementNet.toFixed(1).replace('.', ',')} % · Cash-on-Cash : ${totals.cashOnCash.toFixed(1).replace('.', ',')} %`;

  const list = activeList;
  const container = document.getElementById('immo-properties-container');

  if (list.length === 0) {
    container.innerHTML = immoSimMode
      ? `
      <div class="pf-card p-10 text-center space-y-3 border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-500/5">
        <p class="text-sm font-bold text-amber-800 dark:text-amber-200">Aucun projet immobilier en cours de simulation.</p>
        <p class="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">Testez la rentabilité, le cash-flow et l'amortissement d'un futur achat en toute liberté : rien n'est enregistré dans votre patrimoine.</p>
        <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button onclick="openImmoModal()" class="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-amber-500 to-orange-600 rounded-xl shadow-sm">
            + Simuler un bien à acheter
          </button>
          <button onclick="loadSampleImmoSimulation()" class="px-4 py-2 text-xs font-bold bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-300 border border-amber-300/70 dark:border-amber-500/40 rounded-xl">
            ⚡ Charger un exemple locatif
          </button>
        </div>
      </div>`
      : `
      <div class="pf-card p-10 text-center space-y-3">
        <p class="text-sm font-semibold text-slate-500 dark:text-slate-400">Aucun bien immobilier enregistré pour ce profil.</p>
        <button onclick="openImmoModal()" class="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl">
          + Ajouter mon premier bien
        </button>
      </div>`;
    document.getElementById('immo-charts-row').classList.add('hidden');
    document.getElementById('immo-amort-table-card').classList.add('hidden');
    return;
  }

  document.getElementById('immo-charts-row').classList.remove('hidden');
  document.getElementById('immo-amort-table-card').classList.remove('hidden');

  container.innerHTML = list.map(prop => {
    const m = getImmoPropertyMetrics(prop, selectedMonth);
    const isPart = immoScope === 'part';
    const propMult = isPart ? m.ratio : 1;
    const credMult = isPart ? m.creditRatio : 1;
    const dispSorties = isPart ? m.mySorties : m.sortiesTotales100;
    const dispCashflow = isPart ? m.myCashflow : m.cashflow100;
    const creditDiffers = m.isCoprop && Math.abs(m.creditRatio - m.ratio) > 0.002;
    const copropLabel = prop.coProprietaire ? prop.coProprietaire : 'Co-propriétaire';

    const loyersHtml = (prop.loyers || []).map(l => `
      <div class="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
        <span class="font-semibold">${l.locataire}</span>
        <span class="font-bold text-emerald-600 dark:text-emerald-400 pf-secret">+${formatEuro(Number(l.montant) * propMult)}</span>
      </div>
    `).join('') || '<p class="text-xs text-slate-400">Aucun loyer renseigné</p>';

    return `
      <div class="pf-card p-5 space-y-5">
        <div class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-lg font-display font-extrabold">${prop.nom}</h3>
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300">${prop.surface || '—'} m²</span>
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300">Propriété : ${(m.ratio * 100).toFixed(0)} %${m.isCoprop && prop.coProprietaire ? ` · avec ${prop.coProprietaire}` : ''}</span>
              ${creditDiffers ? `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300" title="Part du prêt recalculée selon les apports initiaux">Part crédit : ${(m.creditRatio * 100).toFixed(1).replace('.', ',')} %</span>` : ''}
            </div>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Prêt ${prop.credit?.banque || ''} ${prop.credit?.numeroPret ? `n° ${prop.credit.numeroPret}` : ''} · Taux ${prop.credit?.tauxAnnuel || 0} % · Coût total acquisition : <span class="pf-secret font-semibold">${formatEuroRound(m.coutTotalAcq)}</span>
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${immoSimMode ? `<button onclick="promoteSimImmoToReal('${prop.id}')" class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:opacity-95 rounded-xl shadow-xs transition" title="Enregistrer définitivement ce projet dans vos biens immobiliers réels">🏠 Ajouter à mes biens réels</button>` : ''}
            <button onclick="editImmoProperty('${prop.id}')" class="px-3 py-1.5 text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/20 hover:text-blue-600 rounded-xl transition">Modifier</button>
            <button onclick="deleteImmoProperty('${prop.id}')" class="p-1.5 text-slate-400 hover:text-rose-500 rounded-xl transition" title="Supprimer">
              <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
          <!-- Colonne 1 : Locataires & Loyers -->
          <div class="pf-soft-panel p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/50 space-y-2">
            <div class="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-emerald-500">
              <span>Loyers (${scopeLbl})</span>
              <span class="pf-secret">${formatEuro(m.loyerMensuel100 * propMult)}/m</span>
            </div>
            <div>${loyersHtml}</div>
          </div>

          <!-- Colonne 2 : Charges & Crédit -->
          <div class="pf-soft-panel p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/50 space-y-1.5 text-xs">
            <div class="flex items-center justify-between font-extrabold uppercase tracking-wider text-rose-500 mb-2">
              <span>Sorties (${scopeLbl})</span>
              <span class="pf-secret">-${formatEuro(dispSorties)}/m</span>
            </div>
            <div class="flex justify-between"><span>Crédit mensuel${creditDiffers && isPart ? ` (${(m.creditRatio*100).toFixed(1).replace('.',',')}%)` : ''}</span><span class="font-bold pf-secret">-${formatEuro(m.creditM * credMult)}</span></div>
            <div class="flex justify-between"><span>Copropriété (mens.)</span><span class="font-semibold pf-secret">-${formatEuro(m.coproM * propMult)}</span></div>
            <div class="flex justify-between"><span>Impôts locaux (mens.)</span><span class="font-semibold pf-secret">-${formatEuro(m.impotsM * propMult)}</span></div>
            <div class="flex justify-between"><span>Charges annexes (mens.)</span><span class="font-semibold pf-secret">-${formatEuro(m.annexesM * propMult)}</span></div>
            ${m.assurM > 0 ? `<div class="flex justify-between"><span>Assurance prêt</span><span class="font-semibold pf-secret">-${formatEuro(m.assurM * credMult)}</span></div>` : ''}
          </div>

          <!-- Colonne 3 : Synthèse Rentabilité & Apport -->
          <div class="pf-soft-panel p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/50 space-y-1.5 text-xs">
            <div class="font-extrabold uppercase tracking-wider text-blue-500 mb-2">Synthèse & Acquisition</div>
            <div class="flex justify-between"><span>Prix d'achat</span><span class="font-bold pf-secret">${formatEuroRound(prop.prixAchat)}</span></div>
            <div class="flex justify-between"><span>Frais notaire + banque</span><span class="font-semibold pf-secret">${formatEuroRound(Number(prop.fraisNotaire||0)+Number(prop.fraisGarantie||0)+Number(prop.fraisDossier||0)+Number(prop.autresFrais||0))}</span></div>
            <div class="flex justify-between"><span>Mon apport${m.isCoprop ? ` / Global` : ''}</span><span class="font-bold text-blue-600 dark:text-blue-400 pf-secret">${formatEuroRound(m.apportPerso)}${m.isCoprop ? ` / ${formatEuroRound(m.apportGlobal)}` : ''}</span></div>
            ${creditDiffers ? `<div class="flex justify-between"><span>Crédit (Moi / ${copropLabel})</span><span class="font-semibold pf-secret">${formatEuroRound(m.myLoanInit)} / ${formatEuroRound(m.copropLoanInit)}</span></div>` : ''}
            <div class="flex justify-between pt-1.5 border-t border-slate-200/70 dark:border-slate-700"><span>Rendement brut / net</span><span class="font-extrabold">${m.rendementBrut.toFixed(1).replace('.', ',')}% / ${m.rendementNet.toFixed(1).replace('.', ',')}%</span></div>
            <div class="flex justify-between"><span>Cash-flow (${scopeLbl})</span><span class="font-extrabold pf-secret ${dispCashflow >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}">${dispCashflow >= 0 ? '+' : ''}${formatEuro(dispCashflow)}/m</span></div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // Graphiques modernisés (V6.1.2 : Transparence, repères & Colonnes 3D)
  const firstProp = list[0];
  const fm = getImmoPropertyMetrics(firstProp, selectedMonth);
  const isPart = immoScope === 'part';
  const propMult = isPart ? fm.ratio : 1;
  const credMult = isPart ? fm.creditRatio : 1;
  const tok = getChartThemeTokens();
  const dark = isDarkMode();
  const textColor = tok.textStrong;
  const gridLine = tok.grid;

  const remSeries = fm.loan.chartRemaining.map(v => Math.round(v * credMult));
  const amoSeries = fm.loan.chartAmortized.map(v => Math.round(v * credMult));
  const curYearStr = String(new Date().getFullYear());
  const hasCurYear = fm.loan.chartYears.includes(curYearStr);
  let crossIdx = -1;
  for (let idx = 0; idx < remSeries.length; idx++) {
    if (amoSeries[idx] >= remSeries[idx]) { crossIdx = idx; break; }
  }

  // Graphique 1 : Amortissement du crédit (Aires en dégradé translucide + repère Aujourd'hui & Croisement)
  const amortChart = getOrInitEChart('immoAmort', 'chart-immo-amort');
  if (amortChart) {
    amortChart.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#0F172A',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 12 },
        valueFormatter: v => formatEuroRound(v)
      },
      legend: { bottom: 0, textStyle: { fontSize: 11, color: textColor } },
      grid: { left: 12, right: 18, top: 24, bottom: 36, containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: fm.loan.chartYears,
        axisLine: { lineStyle: { color: gridLine } },
        axisLabel: { color: textColor, fontSize: 10 }
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: gridLine, type: 'dashed' } },
        axisLabel: { color: textColor, fontSize: 10, formatter: v => `${(v/1000).toFixed(0)} k€` }
      },
      series: [
        {
          name: 'Capital restant dû',
          type: 'line',
          smooth: 0.35,
          symbol: 'circle',
          symbolSize: 5,
          showSymbol: false,
          lineStyle: { width: 3.5, color: '#F43F5E', shadowBlur: 10, shadowColor: 'rgba(244,63,94,0.35)' },
          itemStyle: { color: '#F43F5E' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(244, 63, 94, 0.38)' },
              { offset: 1, color: 'rgba(244, 63, 94, 0.02)' }
            ])
          },
          markLine: hasCurYear ? {
            symbol: ['none', 'none'],
            silent: true,
            lineStyle: { type: 'dashed', color: '#3B82F6', width: 1.5 },
            label: { formatter: "Aujourd'hui", color: '#3B82F6', fontSize: 10, fontWeight: 700, position: 'insideEndTop' },
            data: [{ xAxis: curYearStr }]
          } : undefined,
          data: remSeries
        },
        {
          name: 'Capital amorti',
          type: 'line',
          smooth: 0.35,
          symbol: 'circle',
          symbolSize: 5,
          showSymbol: false,
          lineStyle: { width: 3.5, color: '#10B981', shadowBlur: 10, shadowColor: 'rgba(16,185,129,0.35)' },
          itemStyle: { color: '#10B981' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(16, 185, 129, 0.40)' },
              { offset: 1, color: 'rgba(16, 185, 129, 0.02)' }
            ])
          },
          markPoint: crossIdx > 0 ? {
            symbol: 'pin',
            symbolSize: 40,
            itemStyle: { color: '#6366F1' },
            label: { formatter: '50 %', color: '#fff', fontSize: 9, fontWeight: 800 },
            data: [{ coord: [fm.loan.chartYears[crossIdx], amoSeries[crossIdx]], name: 'Point de croisement' }]
          } : undefined,
          data: amoSeries
        }
      ]
    }, true);
    amortChart.resize();
  }

  // Graphique 2 : Décomposition mensuelle en Colonnes 3D Highcharts (+ fallback ECharts)
  const cfCategories = ['Loyers', 'Crédit', 'Copro', 'Impôts', 'Annexes', 'Cash-flow'];
  const dispCfBar = isPart ? fm.myCashflow : fm.cashflow100;
  const cfPoints = [
    { y: Number((fm.loyerMensuel100 * propMult).toFixed(2)), color: 'rgba(16, 185, 129, 0.88)' },
    { y: Number((fm.creditM * credMult).toFixed(2)), color: 'rgba(99, 102, 241, 0.88)' },
    { y: Number((fm.coproM * propMult).toFixed(2)), color: 'rgba(245, 158, 11, 0.88)' },
    { y: Number((fm.impotsM * propMult).toFixed(2)), color: 'rgba(236, 72, 153, 0.88)' },
    { y: Number((fm.annexesM * propMult).toFixed(2)), color: 'rgba(6, 182, 212, 0.88)' },
    { y: Number(dispCfBar.toFixed(2)), color: dispCfBar >= 0 ? 'rgba(37, 99, 235, 0.90)' : 'rgba(244, 63, 94, 0.90)' }
  ];

  try {
    if (typeof Highcharts !== 'undefined') {
      highchartsInstances.immoCf3d = Highcharts.chart('chart-immo-cashflow', {
        chart: {
          type: 'column',
          backgroundColor: 'transparent',
          options3d: { enabled: true, alpha: 14, beta: 14, depth: 52, viewDistance: 26 }
        },
        credits: { enabled: false },
        title: { text: null },
        legend: { enabled: false },
        xAxis: {
          categories: cfCategories,
          labels: { style: { color: textColor, fontSize: '11px', fontWeight: '700' } },
          gridLineColor: gridLine
        },
        yAxis: {
          title: { text: null },
          labels: { style: { color: textColor, fontSize: '10px' }, formatter: function () { return `${Math.round(this.value)} €`; } },
          gridLineColor: gridLine
        },
        tooltip: {
          backgroundColor: '#0F172A',
          borderWidth: 0,
          style: { color: '#F8FAFC', fontSize: '12px' },
          pointFormatter: function () {
            const hide = document.documentElement.classList.contains('privacy-mode');
            return `${this.category} : <b>${hide ? '••• €' : formatEuro(this.y)}</b>`;
          }
        },
        plotOptions: {
          column: {
            depth: 32,
            borderRadius: 4,
            dataLabels: {
              enabled: true,
              formatter: function () {
                if (document.documentElement.classList.contains('privacy-mode')) return '•••';
                return `${Math.round(this.y)} €`;
              },
              style: { color: textColor, textOutline: 'none', fontSize: '10px', fontWeight: '700' }
            }
          }
        },
        series: [{ name: 'Mensuel', data: cfPoints }]
      });
    } else {
      throw new Error('Highcharts indisponible');
    }
  } catch (e) {
    const cfChart = getOrInitEChart('immoCf', 'chart-immo-cashflow');
    if (cfChart) {
      cfChart.setOption({
        backgroundColor: 'transparent',
        tooltip: { trigger: 'axis', backgroundColor: '#0F172A', borderWidth: 0, textStyle: { color: '#fff', fontSize: 12 }, valueFormatter: v => formatEuro(v) },
        grid: { left: 12, right: 16, top: 18, bottom: 24, containLabel: true },
        xAxis: { type: 'category', data: cfCategories, axisLabel: { color: textColor, fontSize: 10 } },
        yAxis: { type: 'value', splitLine: { lineStyle: { color: gridLine } }, axisLabel: { color: textColor, fontSize: 10, formatter: v => `${v} €` } },
        series: [{
          type: 'bar',
          barMaxWidth: 36,
          data: cfPoints.map(pt => ({ value: pt.y, itemStyle: { color: pt.color, borderRadius: [8,8,0,0] } }))
        }]
      }, true);
      cfChart.resize();
    }
  }

  // Tableau d'amortissement annuel
  document.getElementById('immo-amort-body').innerHTML = fm.loan.annualRows.map(r => `
    <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
      <td class="py-2.5 px-5 font-bold">${r.year}</td>
      <td class="py-2.5 px-4 text-right text-emerald-600 dark:text-emerald-400 font-semibold pf-secret">${formatEuroRound(r.principal * credMult)}</td>
      <td class="py-2.5 px-4 text-right text-rose-500 pf-secret">${formatEuroRound(r.interest * credMult)}</td>
      <td class="py-2.5 px-5 text-right font-extrabold pf-secret">${formatEuroRound(r.remaining * credMult)}</td>
    </tr>
  `).join('');
}

// --- HELPERS MODALE IMMOBILIER (Co-propriété, Périodicités, Datepicker & Calculatrice Annexes) ---
function toggleImmoCopropFields() {
  const isCop = Boolean(document.getElementById('immo-is-coprop')?.checked);
  const wrap = document.getElementById('immo-coprop-fields');
  if (wrap) wrap.classList.toggle('hidden', !isCop);
  if (isCop) {
    const qp = document.getElementById('immo-quotepart');
    if (qp && (!qp.value || Number(qp.value) >= 100)) qp.value = 50;
    const apPerso = parseFloat(document.getElementById('immo-apport')?.value) || 0;
    const apGlobEl = document.getElementById('immo-apport-global');
    if (apGlobEl && (!apGlobEl.value || Number(apGlobEl.value) < apPerso)) {
      apGlobEl.value = apPerso;
    }
  }
  updateImmoModalSplitPreview();
}

function updateImmoModalSplitPreview() {
  const isCop = Boolean(document.getElementById('immo-is-coprop')?.checked);
  const hintEl = document.getElementById('immo-apport-coprop-hint');
  const prevEl = document.getElementById('immo-credit-split-preview');
  if (!isCop) {
    if (prevEl) prevEl.classList.add('hidden');
    return;
  }
  const copName = (document.getElementById('immo-coprop')?.value || '').trim() || 'Co-propriétaire';
  const qpPct = Math.max(1, Math.min(100, parseFloat(document.getElementById('immo-quotepart')?.value) || 50));
  const ratio = qpPct / 100;
  const apPerso = Math.max(0, parseFloat(document.getElementById('immo-apport')?.value) || 0);
  const apGlobalRaw = Math.max(0, parseFloat(document.getElementById('immo-apport-global')?.value) || 0);
  const apGlobal = Math.max(apPerso, apGlobalRaw);
  const apCoprop = Math.max(0, apGlobal - apPerso);
  const byApport = Boolean(document.getElementById('immo-credit-by-apport')?.checked);
  const capInit = Math.max(0, parseFloat(document.getElementById('immo-credit-cap')?.value) || 0);
  const mens = Math.max(0, parseFloat(document.getElementById('immo-credit-mens')?.value) || 0);

  if (hintEl) {
    hintEl.textContent = `Apport ${copName} déduit : ${formatEuroRound(apCoprop)}`;
  }
  if (!prevEl) return;
  if (capInit <= 0) {
    prevEl.classList.add('hidden');
    return;
  }
  let myLoan = capInit * ratio;
  let cRatio = ratio;
  if (byApport && apGlobal > 0) {
    myLoan = Math.max(0, Math.min(capInit, ((capInit + apGlobal) * ratio) - apPerso));
    cRatio = myLoan / capInit;
  }
  const copLoan = Math.max(0, capInit - myLoan);
  const myMens = mens * cRatio;
  const copMens = mens * (1 - cRatio);

  prevEl.classList.remove('hidden');
  prevEl.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-1">
      <span class="font-bold text-blue-700 dark:text-blue-300">Ma part du crédit :</span>
      <span class="font-extrabold">${formatEuroRound(myLoan)} (${(cRatio * 100).toFixed(1).replace('.', ',')} %)${mens > 0 ? ` · ${formatEuro(myMens)}/m` : ''}</span>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-1 text-slate-600 dark:text-slate-300">
      <span class="font-semibold">Part ${copName} :</span>
      <span class="font-bold">${formatEuroRound(copLoan)} (${((1 - cRatio) * 100).toFixed(1).replace('.', ',')} %)${mens > 0 ? ` · ${formatEuro(copMens)}/m` : ''}</span>
    </div>
  `;
}

function updateImmoChargeHints() {
  const pairs = [
    ['immo-copro', 'immo-copro-period', 'immo-copro-hint'],
    ['immo-impots', 'immo-impots-period', 'immo-impots-hint'],
    ['immo-annexes', 'immo-annexes-period', 'immo-annexes-hint'],
    ['immo-assur-pret', 'immo-assur-period', 'immo-assur-hint']
  ];
  pairs.forEach(([valId, perId, hintId]) => {
    const v = parseFloat(document.getElementById(valId)?.value) || 0;
    const p = document.getElementById(perId)?.value || 'monthly';
    const m = toMonthlyAmount(v, p);
    const el = document.getElementById(hintId);
    if (el) el.textContent = `soit ${formatEuro(m)} / mois (${formatEuroRound(m * 12)} / an)`;
  });
}

// --- DATEPICKER ÉLÉGANT « DÉBUT D'AMORTISSEMENT » (V6.1.2) ---
const IMMO_MONTH_SHORT = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];

function initImmoDebutPicker(ymStr = '2026-09') {
  const hiddenEl = document.getElementById('immo-credit-debut');
  const mSel = document.getElementById('immo-dp-month');
  const ySel = document.getElementById('immo-dp-year');
  const grid = document.getElementById('immo-dp-grid');
  if (!hiddenEl || !mSel || !ySel) return;

  const curY = new Date().getFullYear();
  if (ySel.options.length === 0) {
    let opts = '';
    for (let y = curY - 30; y <= curY + 5; y++) {
      opts += `<option value="${y}">${y}</option>`;
    }
    ySel.innerHTML = opts;
  }

  const clean = /^\d{4}-\d{2}$/.test(ymStr) ? ymStr : getCurrentMonthStr();
  const [y, m] = clean.split('-');
  if (!Array.from(ySel.options).some(o => o.value === y)) {
    const opt = document.createElement('option');
    opt.value = y;
    opt.textContent = y;
    ySel.appendChild(opt);
  }
  ySel.value = y;
  mSel.value = m;
  hiddenEl.value = `${y}-${m}`;
  if (grid) grid.classList.add('hidden');
  renderImmoDpGrid();
}

function setImmoDebutOffset(monthsOffset) {
  const d = new Date();
  d.setMonth(d.getMonth() + Number(monthsOffset || 0));
  const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  initImmoDebutPicker(ym);
}

function onImmoDpChange() {
  const mSel = document.getElementById('immo-dp-month');
  const ySel = document.getElementById('immo-dp-year');
  const hiddenEl = document.getElementById('immo-credit-debut');
  if (!mSel || !ySel || !hiddenEl) return;
  hiddenEl.value = `${ySel.value}-${mSel.value}`;
  renderImmoDpGrid();
}

function toggleImmoDpGrid() {
  const grid = document.getElementById('immo-dp-grid');
  if (!grid) return;
  grid.classList.toggle('hidden');
  renderImmoDpGrid();
}

function selectImmoDpMonth(mStr) {
  const mSel = document.getElementById('immo-dp-month');
  if (mSel) mSel.value = mStr;
  onImmoDpChange();
}

function renderImmoDpGrid() {
  const grid = document.getElementById('immo-dp-grid');
  const mSel = document.getElementById('immo-dp-month');
  if (!grid || !mSel) return;
  const curM = mSel.value;
  grid.innerHTML = IMMO_MONTH_SHORT.map((lbl, idx) => {
    const mStr = String(idx + 1).padStart(2, '0');
    const active = mStr === curM;
    return `<button type="button" onclick="selectImmoDpMonth('${mStr}')" class="py-1.5 rounded-lg text-[11px] font-bold transition ${
      active
        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs'
        : 'bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-500/20'
    }">${lbl}</button>`;
  }).join('');
}

// --- CALCULATRICE CHARGES ANNEXES IMMOBILIER (V6.1.2) ---
function openImmoAnnexesModal() {
  if (Array.isArray(immoCurrentAnnexesDetail) && immoCurrentAnnexesDetail.length > 0) {
    immoAnnexesDraft = immoCurrentAnnexesDetail.map(it => ({
      label: it.label || '',
      montant: Number(it.montant) || 0,
      period: it.period || 'monthly'
    }));
  } else {
    immoAnnexesDraft = [
      { label: 'Assurance PNO', montant: '', period: 'yearly' },
      { label: 'Internet / Eau / Élec.', montant: '', period: 'monthly' }
    ];
  }
  renderImmoAnnexesRows();
  updateImmoAnnexesPreview();
  const modal = document.getElementById('immo-annexes-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  lucide.createIcons();
}

function closeImmoAnnexesModal() {
  const modal = document.getElementById('immo-annexes-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function renderImmoAnnexesRows() {
  const container = document.getElementById('immo-annexes-rows');
  if (!container) return;
  container.innerHTML = immoAnnexesDraft.map((it, idx) => `
    <div class="flex items-center gap-2">
      <input type="text" value="${(it.label || '').replace(/"/g, '&quot;')}" placeholder="Ex: Assurance PNO, Box, Comptable..."
        oninput="updateImmoAnnexeItem(${idx}, 'label', this.value)"
        class="pf-input flex-1 px-3 py-2 text-xs font-semibold rounded-xl" />
      <input type="number" step="0.01" min="0" value="${it.montant !== '' && it.montant !== 0 ? it.montant : ''}" placeholder="0"
        oninput="updateImmoAnnexeItem(${idx}, 'montant', this.value)"
        class="pf-input w-20 px-2 py-2 text-xs font-bold text-right rounded-xl" />
      <select onchange="updateImmoAnnexeItem(${idx}, 'period', this.value)" class="pf-input px-2 py-2 text-[11px] font-semibold rounded-xl">
        <option value="monthly" ${it.period === 'monthly' ? 'selected' : ''}>/ mois</option>
        <option value="quarterly" ${it.period === 'quarterly' ? 'selected' : ''}>/ trim.</option>
        <option value="yearly" ${it.period === 'yearly' ? 'selected' : ''}>/ an</option>
      </select>
      <button type="button" onclick="removeImmoAnnexeRow(${idx})" class="p-2 text-slate-400 hover:text-rose-500 rounded-lg transition" title="Supprimer">
        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
      </button>
    </div>
  `).join('');
  lucide.createIcons();
}

function addImmoAnnexeRow() {
  immoAnnexesDraft.push({ label: '', montant: '', period: 'monthly' });
  renderImmoAnnexesRows();
  updateImmoAnnexesPreview();
}

function removeImmoAnnexeRow(idx) {
  immoAnnexesDraft.splice(idx, 1);
  if (immoAnnexesDraft.length === 0) immoAnnexesDraft.push({ label: '', montant: '', period: 'monthly' });
  renderImmoAnnexesRows();
  updateImmoAnnexesPreview();
}

function updateImmoAnnexeItem(idx, field, val) {
  if (!immoAnnexesDraft[idx]) return;
  immoAnnexesDraft[idx][field] = field === 'montant' ? (parseFloat(val) || 0) : val;
  updateImmoAnnexesPreview();
}

function updateImmoAnnexesPreview() {
  const monthly = immoAnnexesDraft.reduce((s, it) => s + toMonthlyAmount(it.montant, it.period), 0);
  const mEl = document.getElementById('immo-annexes-monthly-preview');
  const yEl = document.getElementById('immo-annexes-yearly-preview');
  if (mEl) mEl.textContent = `${formatEuro(monthly)} / mois`;
  if (yEl) yEl.textContent = `Soit ${formatEuroRound(monthly * 12)} / an`;
}

function applyImmoAnnexesToField() {
  const cleaned = immoAnnexesDraft
    .map(it => ({ label: (it.label || '').trim(), montant: parseFloat(it.montant) || 0, period: it.period || 'monthly' }))
    .filter(it => it.label || it.montant > 0);
  const monthlyTotal = Number(cleaned.reduce((s, it) => s + toMonthlyAmount(it.montant, it.period), 0).toFixed(2));
  immoCurrentAnnexesDetail = cleaned;
  const annInput = document.getElementById('immo-annexes');
  const annPeriod = document.getElementById('immo-annexes-period');
  if (annInput) annInput.value = monthlyTotal;
  if (annPeriod) annPeriod.value = 'monthly';
  updateImmoChargeHints();
  closeImmoAnnexesModal();
  playFX('success');
  showToast(`Charges annexes calculées : ${formatEuro(monthlyTotal)}/mois`, 'success');
}

// --- MODALE CRUD BIEN IMMOBILIER ---
function openImmoModal(prop = null) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  const simHint = document.getElementById('immo-modal-sim-hint');
  if (simHint) simHint.classList.toggle('hidden', !immoSimMode);
  document.getElementById('immo-modal-title').textContent = immoSimMode
    ? (prop ? 'Modifier la simulation immobilière' : 'Simuler un achat immobilier')
    : (prop ? 'Modifier le bien immobilier' : 'Ajouter un bien immobilier');
  document.getElementById('immo-edit-id').value = prop ? prop.id : '';
  const delImmoBtn = document.getElementById('btn-delete-immo-modal');
  if (delImmoBtn) delImmoBtn.classList.toggle('hidden', !prop);
  document.getElementById('immo-nom').value = prop ? prop.nom : '';
  document.getElementById('immo-surface').value = prop ? (prop.surface || '') : '';
  document.getElementById('immo-prix-achat').value = prop ? prop.prixAchat : '';
  document.getElementById('immo-valeur-actuelle').value = prop ? prop.valeurActuelle : '';
  document.getElementById('immo-apport').value = prop ? (prop.apportPersonnel || 0) : 0;
  document.getElementById('immo-notaire').value = prop ? (prop.fraisNotaire || 0) : 0;
  document.getElementById('immo-banque-frais').value = prop ? (Number(prop.fraisGarantie||0)+Number(prop.fraisDossier||0)+Number(prop.autresFrais||0)) : 0;

  const isCop = prop
    ? (prop.isCoprop !== undefined ? Boolean(prop.isCoprop) : ((Number(prop.quotePartPct) || 100) < 100 || Boolean((prop.coProprietaire || '').trim())))
    : false;
  const copChk = document.getElementById('immo-is-coprop');
  if (copChk) copChk.checked = isCop;
  document.getElementById('immo-coprop').value = prop ? (prop.coProprietaire || '') : '';
  if (typeof window.pfPopulateCoOwnerSelect === 'function') {
    window.pfPopulateCoOwnerSelect('immo-coprop-select', 'immo-coprop', prop ? prop.coProprietaireUid : '', prop ? prop.coProprietaire : '');
  }
  document.getElementById('immo-quotepart').value = prop ? (prop.quotePartPct || (isCop ? 50 : 100)) : 50;
  const apPerso = prop ? Number(prop.apportPersonnel || 0) : 0;
  const apGlob = prop
    ? (prop.apportGlobal !== undefined ? Number(prop.apportGlobal) : (apPerso + Number(prop.apportCoProprietaire || 0)))
    : 0;
  document.getElementById('immo-apport-global').value = apGlob;
  const byApChk = document.getElementById('immo-credit-by-apport');
  if (byApChk) byApChk.checked = prop ? (prop.creditByApport !== false) : true;

  document.getElementById('immo-loyers-text').value = prop && prop.loyers
    ? prop.loyers.map(l => `${l.locataire} : ${l.montant}`).join('\n')
    : '';

  // Charges & périodicités (rétrocompatible)
  const ch = prop?.charges || {};
  document.getElementById('immo-copro').value = ch.coproMontant !== undefined ? ch.coproMontant : (ch.coproMensuel || 0);
  document.getElementById('immo-copro-period').value = ch.coproPeriod || 'monthly';
  document.getElementById('immo-impots').value = ch.impotsMontant !== undefined ? ch.impotsMontant : (ch.impotsLocauxAnnuel || 0);
  document.getElementById('immo-impots-period').value = ch.impotsPeriod || 'yearly';
  document.getElementById('immo-annexes').value = ch.annexesMontant !== undefined ? ch.annexesMontant : (ch.chargesAnnexesMensuel || 0);
  document.getElementById('immo-annexes-period').value = ch.annexesPeriod || 'monthly';
  document.getElementById('immo-assur-pret').value = ch.assurMontant !== undefined ? ch.assurMontant : (ch.assuranceEmprunteurMensuel || 0);
  document.getElementById('immo-assur-period').value = ch.assurPeriod || 'monthly';
  immoCurrentAnnexesDetail = Array.isArray(ch.chargesAnnexesDetail) ? structuredClone(ch.chargesAnnexesDetail) : [];

  document.getElementById('immo-credit-cap').value = prop?.credit?.capitalAmortir || 0;
  document.getElementById('immo-credit-mens').value = prop?.credit?.mensualite || 0;
  document.getElementById('immo-credit-taux').value = prop?.credit?.tauxAnnuel || 3.22;
  initImmoDebutPicker(prop?.credit?.dateDebutAmort || '2026-09');

  window._pfImmoPendingEstimationMeta = (prop && prop.estimationMeta) ? structuredClone(prop.estimationMeta) : null;
  updateImmoLastEstimateHint();
  toggleImmoCopropFields();
  updateImmoChargeHints();
  updateImmoModalSplitPreview();

  const modal = document.getElementById('immo-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  lucide.createIcons();
}

function updateImmoLastEstimateHint() {
  const el = document.getElementById('immo-ai-last-estimate-hint');
  if (!el) return;
  const est = window._pfImmoPendingEstimationMeta && window._pfImmoPendingEstimationMeta.lastEstimate;
  if (!est || !(Number(est.appliedValue || est.mid) > 0)) {
    el.classList.add('hidden');
    el.textContent = '';
    return;
  }
  const val = Math.round(Number(est.appliedValue || est.mid));
  const dt = est.date && est.date.length >= 10
    ? `${est.date.slice(8, 10)}/${est.date.slice(5, 7)}/${est.date.slice(0, 4)}`
    : '';
  el.textContent = `✨ Dernière estimation IA : ${val.toLocaleString('fr-FR')} €${dt ? ' le ' + dt : ''}`;
  el.classList.remove('hidden');
}

function closeImmoModal() {
  const modal = document.getElementById('immo-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function editImmoProperty(id) {
  const src = immoSimMode ? immoSimList : (state.immobilier || []);
  const prop = src.find(p => String(p.id) === String(id));
  if (prop) openImmoModal(prop);
}

function deleteImmoProperty(id) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  if (immoSimMode) {
    immoSimList = immoSimList.filter(p => String(p.id) !== String(id));
    if (currentView === 'immobilier') renderImmobilier();
    else renderCurrentView();
    lucide.createIcons();
    showToast('Bien retiré de la simulation', 'info');
    return;
  }
  if (!confirm('Supprimer définitivement ce bien immobilier ?')) return;
  state.immobilier = (state.immobilier || []).filter(p => String(p.id) !== String(id));
  saveState();
  renderCurrentView();
  showToast('Bien immobilier supprimé');
}

// ============================================================================
// 10. MODALES : ACTIFS, OPÉRATIONS BUDGET & CATÉGORIES
// ============================================================================

function populateAssetPocheSelect() {
  const sel = document.getElementById('asset-poche');
  if (!sel) return;
  sel.innerHTML = getOrderedPocheKeys(state.patrimoine)
    .map(k => `<option value="${k}">${state.patrimoine[k].nom}</option>`)
    .join('');
}


// ============================================================================
// V16.3.0 : ICÔNES ENVELOPPES D'ACTIFS & VIREMENT AUTO ÉPARGNE -> COMPTE CIBLE
// ============================================================================
function getPocheIcon(p) {
  if (!p) return '📊';
  if (typeof p.icon === 'string' && p.icon.trim() !== '') return p.icon.trim();
  const key = String(p.key || '').toLowerCase();
  const nom = String(p.nom || '').toLowerCase();
  const risk = String(p.categorieRisque || '').toLowerCase();
  if (key === 'compte_courant' || nom.includes('courant') || nom.includes('liquidit') || risk.includes('liquidit')) return '💵';
  if (key === 'livrets' || nom.includes('livret') || nom.includes('précaution') || nom.includes('precaution') || risk.includes('précaution')) return '🔒';
  return '📊';
}

function getSavingsTargetOptions() {
  const opts = [];
  const keys = getOrderedPocheKeys(state.patrimoine || {});
  keys.forEach(k => {
    if (k === 'compte_courant') return;
    const p = state.patrimoine[k];
    if (!p || !Array.isArray(p.actifs)) return;
    const risk = String(p.categorieRisque || '').toLowerCase();
    const nom = String(p.nom || '').toLowerCase();
    const isPocheLiquidOrSavings = (p.isInvestment === false)
      || k === 'livrets'
      || risk.includes('précaution') || risk.includes('precaution') || risk.includes('liquidit')
      || nom.includes('livret') || nom.includes('épargne') || nom.includes('epargne') || nom.includes('liquidit');
    p.actifs.forEach(a => {
      const assetIsNonInv = (a.isInvestmentOverride === false)
        || (a.isInvestmentOverride !== true && isPocheLiquidOrSavings);
      if (!assetIsNonInv) return;
      opts.push({
        value: `${k}::${a.id}`,
        label: `${getPocheIcon({ ...p, key: k })} ${p.nom} — ${a.nom}`
      });
    });
  });
  return opts;
}

function getLinkedSavingsBadgeLabel(tx) {
  if (!tx || !tx.linkedSavings) return '';
  const { pocheKey, assetId } = tx.linkedSavings;
  const p = state && state.patrimoine && state.patrimoine[pocheKey];
  if (!p || !Array.isArray(p.actifs)) return 'Épargne liée';
  const a = p.actifs.find(x => String(x.id) === String(assetId));
  return a ? a.nom : (p.nom || 'Épargne liée');
}

function populateSavingsTargetSelect(selectId, selectedVal = '') {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const opts = getSavingsTargetOptions();
  if (!opts.length) {
    sel.innerHTML = '<option value="">Aucun compte cible disponible</option>';
    return;
  }
  sel.innerHTML = opts.map(o => `<option value="${o.value}" ${o.value === selectedVal ? 'selected' : ''}>${o.label}</option>`).join('');
  if (selectedVal && opts.some(o => o.value === selectedVal)) {
    sel.value = selectedVal;
  }
}

function toggleTxSavingsSelect(surface) {
  const chkId = surface === 'mobile' ? 'min-sheet-sav-link-chk' : 'tx-savings-link-chk';
  const selId = surface === 'mobile' ? 'min-sheet-sav-target-select' : 'tx-savings-target-select';
  const chk = document.getElementById(chkId);
  const sel = document.getElementById(selId);
  if (sel && chk) {
    sel.classList.toggle('hidden', !chk.checked);
    if (chk.checked && sel.options.length === 0) {
      populateSavingsTargetSelect(selId);
    }
  }
}

function adjustAssetBalanceForSavings(pocheKey, assetId, delta) {
  if (!delta || Math.abs(delta) < 0.001) return;
  const p = state.patrimoine && state.patrimoine[pocheKey];
  if (p && Array.isArray(p.actifs)) {
    const a = p.actifs.find(x => String(x.id) === String(assetId));
    if (a) {
      a.actuel = Math.max(0, Math.round((Number(a.actuel || 0) + delta) * 100) / 100);
      a.investi = Math.max(0, Math.round((Number(a.investi || 0) + delta) * 100) / 100);
    }
  }
  const cc = state.patrimoine && state.patrimoine.compte_courant;
  if (cc && Array.isArray(cc.actifs) && cc.actifs.length > 0) {
    const cAsset = cc.actifs[0];
    cAsset.actuel = Math.round((Number(cAsset.actuel || 0) - delta) * 100) / 100;
    cAsset.investi = Math.round((Number(cAsset.investi || 0) - delta) * 100) / 100;
  }
}

function syncSavingsLinkOnTxSave(oldTx, newTx, enabled, targetValue) {
  const prevLink = oldTx && oldTx.linkedSavings ? oldTx.linkedSavings : null;
  if (prevLink) {
    adjustAssetBalanceForSavings(prevLink.pocheKey, prevLink.assetId, -Number(prevLink.amount || 0));
  }
  if (enabled && targetValue && targetValue.includes('::') && Number(newTx.montant) > 0) {
    const [pocheKey, assetId] = targetValue.split('::');
    const amount = Number(newTx.montant);
    adjustAssetBalanceForSavings(pocheKey, assetId, amount);
    newTx.linkedSavings = { pocheKey, assetId, amount };
  } else {
    delete newTx.linkedSavings;
  }
}

function renderMobileSavingsGauge(bStats) {
  const gauge = getOrInitEChart('min_savingsGauge', 'min-chart-savings-gauge');
  if (!gauge) return;
  const dark = isDarkMode();
  const rate = Math.max(0, Math.min(60, Number(bStats.tauxEpargneEnCours || 0)));
  const target = Number(bStats.tauxEpargneAttendu || 0);
  const reached = rate >= target && target > 0;
  gauge.setOption({
    backgroundColor: 'transparent',
    series: [{
      type: 'gauge',
      startAngle: 195,
      endAngle: -15,
      min: 0,
      max: Math.max(50, Math.ceil((Math.max(rate, target) + 10) / 10) * 10),
      splitNumber: 5,
      radius: '95%',
      center: ['50%', '58%'],
      progress: {
        show: true,
        width: 16,
        roundCap: true,
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 1, 0, reached
            ? [{ offset: 0, color: '#10B981' }, { offset: 1, color: '#14B8A6' }]
            : [{ offset: 0, color: '#6366F1' }, { offset: 1, color: '#EC4899' }])
        }
      },
      axisLine: { roundCap: true, lineStyle: { width: 16, color: [[1, dark ? 'rgba(148,163,184,0.18)' : 'rgba(148,163,184,0.22)']] } },
      pointer: { show: true, length: '52%', width: 4, offsetCenter: [0, '-12%'], itemStyle: { color: reached ? '#10B981' : '#8B5CF6' } },
      anchor: { show: true, showAbove: true, size: 8, itemStyle: { color: reached ? '#10B981' : '#8B5CF6' } },
      axisTick: { show: false },
      splitLine: { length: 7, lineStyle: { width: 1.5, color: dark ? '#64748B' : '#94A3B8' } },
      axisLabel: { distance: 20, color: dark ? '#94A3B8' : '#64748B', fontSize: 10, formatter: '{value}%' },
      title: { show: true, offsetCenter: [0, '50%'], fontSize: 11, color: dark ? '#94A3B8' : '#64748B' },
      detail: {
        valueAnimation: true,
        fontSize: 21,
        fontWeight: 800,
        offsetCenter: [0, '26%'],
        color: reached ? '#10B981' : (dark ? '#F8FAFC' : '#0F172A'),
        formatter: v => `${Number(v).toFixed(1).replace('.', ',')} %`
      },
      data: [{ value: Number(rate.toFixed(1)), name: target > 0 ? `Objectif ${target.toFixed(0)} %` : "Taux d'épargne" }]
    }]
  });
}

function renderMobileBudgetBreakdownChart(bStats) {
  const chart = getOrInitEChart('min_budgetExpReal', 'min-chart-budget-exp-real');
  if (!chart) return;
  const dark = isDarkMode();
  const cats = (state.budget.categoriesDepenses || []).filter(c => c !== 'Épargne');
  const rows = cats.map(c => ({
    cat: c,
    exp: Number((bStats.expected && bStats.expected.depenses && bStats.expected.depenses[c]) || 0),
    real: Number((bStats.parCatDepense && bStats.parCatDepense[c]) || 0)
  })).filter(r => r.exp > 0 || r.real > 0);

  const isPriv = Boolean(state && state.meta && state.meta.privacyMode);
  chart.setOption({
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: '#0F172A',
      borderWidth: 0,
      textStyle: { color: '#F8FAFC', fontSize: 11 },
      valueFormatter: v => isPriv ? '••• €' : formatEuroRound(v)
    },
    legend: {
      top: 0,
      textStyle: { color: dark ? '#CBD5E1' : '#475569', fontSize: 11 }
    },
    grid: { left: 4, right: 12, top: 30, bottom: 4, containLabel: true },
    xAxis: {
      type: 'value',
      axisLabel: { color: dark ? '#94A3B8' : '#64748B', fontSize: 10, formatter: v => isPriv ? '•' : `${v}€` },
      splitLine: { lineStyle: { color: dark ? 'rgba(148,163,184,0.12)' : 'rgba(148,163,184,0.18)' } }
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map(r => r.cat.length > 14 ? r.cat.slice(0, 13) + '…' : r.cat),
      axisLabel: { color: dark ? '#E2E8F0' : '#334155', fontSize: 10.5, fontWeight: 600 }
    },
    series: [
      {
        name: 'Attendu',
        type: 'bar',
        barMaxWidth: 10,
        data: rows.map(r => Math.round(r.exp)),
        itemStyle: { color: dark ? '#475569' : '#CBD5E1', borderRadius: [0, 4, 4, 0] }
      },
      {
        name: 'Réalisé',
        type: 'bar',
        barMaxWidth: 10,
        data: rows.map(r => ({
          value: Math.round(r.real),
          itemStyle: {
            color: (r.exp > 0 && r.real > r.exp) ? '#F43F5E' : '#3B82F6',
            borderRadius: [0, 4, 4, 0]
          }
        }))
      }
    ]
  });
}

function openPocheModal(editKey = null) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  const existing = editKey ? state.patrimoine[editKey] : null;
  document.getElementById('poche-edit-key').value = existing ? editKey : '';
  const delPocheBtn = document.getElementById('btn-delete-poche-modal');
  if (delPocheBtn) delPocheBtn.classList.toggle('hidden', !existing);
  document.getElementById('poche-modal-title').textContent = existing ? "Modifier l'enveloppe" : 'Nouvelle enveloppe';
  document.getElementById('btn-submit-poche').textContent = existing ? 'Enregistrer' : "Créer l'enveloppe";
  document.getElementById('poche-nom').value = existing ? existing.nom : '';
  const pEtabEl = document.getElementById('poche-etablissement');
  if (pEtabEl) pEtabEl.value = existing ? (existing.etablissement || '') : '';
  const pIconEl = document.getElementById('poche-icon');
  if (pIconEl) pIconEl.value = existing ? getPocheIcon({ ...existing, key: editKey }) : '📊';
  const pAnimEl = document.getElementById('poche-card-anim');
  if (pAnimEl) pAnimEl.value = existing ? (existing.cardAnim || 'auto') : 'auto';
  document.getElementById('poche-risque').value = existing ? (existing.categorieRisque || 'Autre') : 'Sécurisé';
  document.getElementById('poche-type').value = existing ? (existing.typeMarche || 'manuel') : 'manuel';
  const initPocheCol = existing ? (existing.couleur || '#3B82F6') : '#EC4899';
  renderNuancierFavorites('poche');
  syncNuancierFromHex('poche', initPocheCol);
  const isInv = existing ? (existing.isInvestment !== undefined ? Boolean(existing.isInvestment) : (editKey !== 'livrets' && editKey !== 'compte_courant')) : true;
  document.getElementById('poche-is-investment').value = isInv ? 'true' : 'false';
  const expRateEl = document.getElementById('poche-expected-rate');
  if (expRateEl) {
    const defRate = existing
      ? (typeof existing.tauxAttendu === 'number' ? existing.tauxAttendu : getDefaultExpectedRate(editKey, existing.categorieRisque, isInv))
      : 5;
    expRateEl.value = defRate;
  }
  setPairFromYM('poche-open-month', 'poche-open-year', existing ? (existing.dateOuverture || '') : '');
  updatePocheOpenPreview();
  const modal = document.getElementById('poche-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function editPoche(pocheKey) {
  openPocheModal(pocheKey);
}

function deletePoche(pocheKey) {
  const keys = Object.keys(state.patrimoine);
  if (keys.length <= 1) {
    showToast('Impossible de supprimer la dernière enveloppe.', 'error');
    return;
  }
  const p = state.patrimoine[pocheKey];
  if (!p) return;
  const nb = (p.actifs || []).length;
  const msg = nb > 0
    ? `Supprimer définitivement l'enveloppe "${p.nom}" et ses ${nb} actif(s) ?`
    : `Supprimer définitivement l'enveloppe "${p.nom}" ?`;
  if (!confirm(msg)) return;
  delete state.patrimoine[pocheKey];
  if (currentPatrimoineFilter === pocheKey) currentPatrimoineFilter = 'all';
  saveState();
  renderCurrentView();
  showToast(`Enveloppe "${p.nom}" supprimée`);
}

function closePocheModal() {
  const modal = document.getElementById('poche-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}


// ============================================================================
// V16.3.0 : NUANCIER TACTILE CONTINU (HSL CONTRÔLÉ + APERÇU EN DIRECT)
// ============================================================================
function pfHslToHex(h, s, l) {
  const hh = ((Number(h) % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(100, Number(s))) / 100;
  const ll = Math.max(0, Math.min(100, Number(l))) / 100;
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r = 0, g = 0, b = 0;
  if (hh < 60) { r = c; g = x; }
  else if (hh < 120) { r = x; g = c; }
  else if (hh < 180) { g = c; b = x; }
  else if (hh < 240) { g = x; b = c; }
  else if (hh < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = v => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function pfHexToHsl(hex) {
  const clean = String(hex || '#3B82F6').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)); break;
      case g: h = ((b - r) / d + 2); break;
      default: h = ((r - g) / d + 4); break;
    }
    h *= 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function pfDarkenHex(hex, factor = 0.56) {
  const clean = String(hex || '#3B82F6').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = Math.max(0, Math.min(255, Math.round(parseInt(full.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(full.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(full.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function getNuancierFavoriteColors(kind) {
  const used = [];
  if (kind === 'poche' && state && state.patrimoine) {
    Object.values(state.patrimoine).forEach(p => {
      if (p && p.couleur) used.push(p.couleur.toUpperCase());
    });
  } else if (kind === 'cat' && state && state.budget && state.budget.categoryStyles) {
    Object.values(state.budget.categoryStyles).forEach(st => {
      if (st && st.color) used.push(st.color.toUpperCase());
    });
  }
  const baseDefaults = ['#3B82F6', '#10B981', '#8B5CF6', '#F97316', '#EC4899', '#06B6D4', '#EAB308', '#EF4444'];
  const unique = [];
  [...used, ...baseDefaults].forEach(c => {
    if (c && !unique.includes(c)) unique.push(c);
  });
  return unique.slice(0, 10);
}

function refreshNuancierPreview(kind) {
  const isPoche = kind === 'poche';
  const hex = (document.getElementById(isPoche ? 'poche-couleur' : 'cat-style-color-input')?.value || '#3B82F6').toUpperCase();
  const darkHex = pfDarkenHex(hex, 0.55);
  const prevEl = document.getElementById(isPoche ? 'poche-color-preview' : 'cat-color-preview');
  const wmEl = document.getElementById(isPoche ? 'poche-preview-watermark' : 'cat-preview-watermark');
  const nameEl = document.getElementById(isPoche ? 'poche-preview-name' : 'cat-preview-name');
  const badgeEl = document.getElementById(isPoche ? 'poche-color-hex-badge' : 'cat-color-hex-badge');
  const depthSlider = document.getElementById(isPoche ? 'poche-depth-slider' : 'cat-depth-slider');
  const hueSlider = document.getElementById(isPoche ? 'poche-hue-slider' : 'cat-hue-slider');

  if (prevEl) {
    prevEl.style.background = `linear-gradient(135deg, ${darkHex} 0%, ${hex} 100%)`;
    prevEl.style.boxShadow = `0 10px 24px -8px ${hex}88`;
  }
  if (badgeEl) badgeEl.textContent = hex;
  if (wmEl) {
    const ic = (document.getElementById(isPoche ? 'poche-icon' : 'cat-style-icon-input')?.value || '').trim();
    wmEl.textContent = ic;
  }
  if (nameEl) {
    nameEl.textContent = isPoche
      ? ((document.getElementById('poche-nom')?.value || '').trim() || 'Mon enveloppe')
      : (catStyleModalTarget || 'Catégorie');
  }
  if (depthSlider && hueSlider) {
    const h = Number(hueSlider.value) || 0;
    const softC = pfHslToHex(h, 52, 54);
    const midC = pfHslToHex(h, 76, 44);
    const deepC = pfHslToHex(h, 88, 28);
    depthSlider.style.background = `linear-gradient(90deg, ${softC} 0%, ${midC} 50%, ${deepC} 100%)`;
  }
}

function updateNuancierFromSliders(kind) {
  const isPoche = kind === 'poche';
  const hueEl = document.getElementById(isPoche ? 'poche-hue-slider' : 'cat-hue-slider');
  const depthEl = document.getElementById(isPoche ? 'poche-depth-slider' : 'cat-depth-slider');
  const colorInp = document.getElementById(isPoche ? 'poche-couleur' : 'cat-style-color-input');
  const hueValEl = document.getElementById(isPoche ? 'poche-hue-val' : 'cat-hue-val');
  const depthValEl = document.getElementById(isPoche ? 'poche-depth-val' : 'cat-depth-val');
  if (!hueEl || !depthEl || !colorInp) return;

  const h = Number(hueEl.value) || 0;
  const d = Number(depthEl.value);
  const sat = Math.round(52 + (d / 100) * 36);
  const light = Math.round(54 - (d / 100) * 26);
  const hex = pfHslToHex(h, sat, light);
  colorInp.value = hex;
  if (hueValEl) hueValEl.textContent = `${h}°`;
  if (depthValEl) depthValEl.textContent = `${d} %`;
  refreshNuancierPreview(kind);
}

function syncNuancierFromHex(kind, hex) {
  const isPoche = kind === 'poche';
  const cleanHex = String(hex || '#3B82F6').toUpperCase();
  const colorInp = document.getElementById(isPoche ? 'poche-couleur' : 'cat-style-color-input');
  const hueEl = document.getElementById(isPoche ? 'poche-hue-slider' : 'cat-hue-slider');
  const depthEl = document.getElementById(isPoche ? 'poche-depth-slider' : 'cat-depth-slider');
  const hueValEl = document.getElementById(isPoche ? 'poche-hue-val' : 'cat-hue-val');
  const depthValEl = document.getElementById(isPoche ? 'poche-depth-val' : 'cat-depth-val');
  if (colorInp) colorInp.value = cleanHex;

  const { h, l } = pfHexToHsl(cleanHex);
  const depth = Math.max(0, Math.min(100, Math.round(((54 - l) / 26) * 100)));
  if (hueEl) hueEl.value = String(h);
  if (depthEl) depthEl.value = String(depth);
  if (hueValEl) hueValEl.textContent = `${h}°`;
  if (depthValEl) depthValEl.textContent = `${depth} %`;
  refreshNuancierPreview(kind);
}

function renderNuancierFavorites(kind) {
  const wrap = document.getElementById(kind === 'poche' ? 'poche-color-favorites' : 'cat-style-swatches');
  if (!wrap) return;
  const favs = getNuancierFavoriteColors(kind);
  wrap.innerHTML = favs.map(c => `
    <button type="button" onclick="syncNuancierFromHex('${kind}', '${c}')" title="${c}"
      class="w-6 h-6 rounded-full border border-white/50 shadow-xs hover:scale-110 active:scale-95 transition" style="background:${c}"></button>
  `).join('');
}

function setPocheIconValue(em) {
  const el = document.getElementById('poche-icon');
  if (el) el.value = em;
  refreshNuancierPreview('poche');
}

function setCatIconValue(em) {
  const el = document.getElementById('cat-style-icon-input');
  if (el) el.value = em;
  refreshNuancierPreview('cat');
}

function setPocheColor(hex) {
  syncNuancierFromHex('poche', hex);
}


function togglePocheInvestment(pocheKey) {
  const p = state.patrimoine[pocheKey];
  if (!p) return;
  p.isInvestment = !p.isInvestment;
  saveState();
  playFX('tab');
  renderCurrentView();
  showToast(`${p.nom} classé en ${p.isInvestment ? 'Compte d’investissement' : 'Précaution / Liquidités'}`, 'info');
}

function setAssetCostMode(mode) {
  assetCostMode = mode === 'pru' ? 'pru' : 'total';
  const btnTot = document.getElementById('btn-asset-mode-total');
  const btnPru = document.getElementById('btn-asset-mode-pru');
  const invWrap = document.getElementById('asset-investi-wrap');
  const pruWrap = document.getElementById('asset-pru-wrap');
  if (btnTot) btnTot.classList.toggle('active', assetCostMode === 'total');
  if (btnPru) btnPru.classList.toggle('active', assetCostMode === 'pru');
  if (invWrap) invWrap.classList.toggle('hidden', assetCostMode === 'pru');
  if (pruWrap) pruWrap.classList.toggle('hidden', assetCostMode !== 'pru');
  const invInp = document.getElementById('asset-investi');
  const pruInp = document.getElementById('asset-pru');
  if (invInp) invInp.disabled = (invWrap && invWrap.classList.contains('hidden'));
  if (pruInp) pruInp.disabled = (pruWrap && pruWrap.classList.contains('hidden'));
  updateAssetCostPreview();
}

function updateAssetCostPreview() {
  const previewEl = document.getElementById('asset-cost-preview');
  if (!previewEl) return;
  const qty = parseFloat(document.getElementById('asset-positions').value) || 0;
  if (assetCostMode === 'pru') {
    const pru = parseFloat(document.getElementById('asset-pru').value) || 0;
    const total = qty * pru;
    document.getElementById('asset-investi').value = total > 0 ? total.toFixed(2) : '';
    previewEl.textContent = qty > 0 && pru > 0 ? `→ Montant total investi calculé : ${formatEuro(total)}` : 'Renseignez la quantité et le PRU pour calculer le total investi.';
  } else {
    const inv = parseFloat(document.getElementById('asset-investi').value) || 0;
    const pru = qty > 0 ? inv / qty : 0;
    document.getElementById('asset-pru').value = pru > 0 ? pru.toFixed(4) : '';
    previewEl.textContent = qty > 0 && inv > 0 ? `→ PRU calculé : ${formatEuro(pru)} / unité` : '';
  }
}

function togglePassiveCategory(catName) {
  if (!Array.isArray(state.budget.passiveCategories)) state.budget.passiveCategories = [];
  const idx = state.budget.passiveCategories.indexOf(catName);
  if (idx >= 0) state.budget.passiveCategories.splice(idx, 1);
  else state.budget.passiveCategories.push(catName);
  saveState();
  renderCategoriesModalLists();
}

function openAssetModal(pocheKey = null, asset = null) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  populateAssetPocheSelect();
  const orderedKeys = getOrderedPocheKeys(state.patrimoine);
  const resolvedKey = (pocheKey && state.patrimoine[pocheKey]) ? pocheKey : (orderedKeys[0] || 'compte_courant');
  const modal = document.getElementById('asset-modal');
  document.getElementById('asset-edit-id').value = asset ? asset.id : '';
  const delAssetBtn = document.getElementById('btn-delete-asset-modal');
  if (delAssetBtn) delAssetBtn.classList.toggle('hidden', !asset);
  document.getElementById('asset-edit-old-poche').value = asset ? resolvedKey : '';
  document.getElementById('asset-poche').value = resolvedKey;
  document.getElementById('asset-nom').value = asset ? asset.nom : '';
  document.getElementById('asset-ticker').value = asset ? (asset.ticker || '') : '';
  document.getElementById('asset-isin').value = asset ? (asset.coingeckoId || asset.isin || '') : '';
  if (typeof window.pfLoadAssetExtraIntoModal === 'function') window.pfLoadAssetExtraIntoModal(asset);
  document.getElementById('asset-positions').value = asset ? (asset.positions ?? '') : '';
  document.getElementById('asset-investi').value = asset ? asset.investi : '';
  const initPru = asset && Number(asset.positions) > 0 ? (Number(asset.investi || 0) / Number(asset.positions)) : 0;
  document.getElementById('asset-pru').value = initPru > 0 ? initPru.toFixed(4) : '';
  document.getElementById('asset-actuel').value = asset ? asset.actuel : '';
  const rateInput = document.getElementById('asset-expected-rate');
  if (rateInput) {
    rateInput.value = (asset && asset.tauxAttendu !== null && asset.tauxAttendu !== undefined && asset.tauxAttendu !== '')
      ? asset.tauxAttendu
      : '';
  }
  const natEl = document.getElementById('asset-nature');
  if (natEl) natEl.value = (asset && asset.nature) ? asset.nature : 'default';
  const syncChk = document.getElementById('asset-sync-budget');
  if (syncChk) syncChk.checked = Boolean(asset && asset.syncWithBudget);
  const budEnChk = document.getElementById('asset-budget-enabled');
  if (budEnChk) budEnChk.checked = asset ? (asset.budgetEnabled !== false) : true;
  const exclChk = document.getElementById('asset-exclude-patrimoine');
  if (exclChk) exclChk.checked = Boolean(asset && asset.excludeFromPatrimoine);
  const coChk = document.getElementById('asset-coowned');
  if (coChk) coChk.checked = Boolean(asset && asset.coOwned);
  const coNameInp = document.getElementById('asset-coowner-name');
  if (coNameInp) coNameInp.value = asset && asset.coOwnerName ? asset.coOwnerName : '';
  if (typeof window.pfPopulateCoOwnerSelect === 'function') {
    window.pfPopulateCoOwnerSelect('asset-coowner-select', 'asset-coowner-name', asset ? asset.coOwnerUid : '', asset ? asset.coOwnerName : '');
  }
  const supportEl = document.getElementById('asset-support-type');
  const initSupport = (asset && asset.supportType) ? asset.supportType : 'fonds_euros';
  if (supportEl) supportEl.value = initSupport;
  const btnFe = document.getElementById('btn-asset-av-fe');
  const btnUc = document.getElementById('btn-asset-av-uc');
  if (btnFe) btnFe.classList.toggle('active', initSupport === 'fonds_euros');
  if (btnUc) btnUc.classList.toggle('active', initSupport === 'uc');
  setPairFromYM('asset-open-month', 'asset-open-year', asset ? (asset.dateOuverture || '') : '');
  setAssetCostMode('total');
  updateAssetModalContext();
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function updateAssetModalContext() {
  const pocheSel = document.getElementById('asset-poche');
  if (!pocheSel) return;
  const key = pocheSel.value;
  const poche = state.patrimoine[key] || {};
  const isAv = isAssuranceViePocheKey(key);
  const supportType = isAv ? (document.getElementById('asset-support-type')?.value || 'fonds_euros') : '';
  const isAvFondsEuros = isAv && supportType === 'fonds_euros';
  const rawIsInv = poche.isInvestment !== undefined ? Boolean(poche.isInvestment) : (key !== 'livrets' && key !== 'compte_courant');
  const isInvFields = rawIsInv && !isAvFondsEuros;
  const isEdit = Boolean(document.getElementById('asset-edit-id')?.value);

  const avWrap = document.getElementById('asset-av-support-wrap');
  if (avWrap) avWrap.classList.toggle('hidden', !isAv);

  const titleEl = document.getElementById('asset-modal-title');
  if (titleEl) {
    titleEl.textContent = isAv
      ? (isEdit ? "Modifier le support Assurance-Vie" : "Ajouter un support Assurance-Vie")
      : (isInvFields
        ? (isEdit ? "Modifier l'actif" : "Ajouter un actif")
        : (isEdit ? "Modifier le compte" : "Ajouter un compte"));
  }

  const nomLabel = document.getElementById('asset-nom-label');
  const nomInput = document.getElementById('asset-nom');
  if (nomLabel) nomLabel.textContent = isAv ? "Nom du contrat / support" : (isInvFields ? "Nom de l'actif" : "Nom du compte");
  if (nomInput) {
    if (isAv) {
      nomInput.placeholder = isAvFondsEuros ? 'Ex: Linxea Spirit 2 — Fonds Euros...' : 'Ex: Linxea Spirit 2 — ETF MSCI World (UC)...';
    } else if (isInvFields) {
      nomInput.placeholder = 'Ex: Amundi MSCI World, S&P 500, Bitcoin...';
    } else if (key === 'compte_courant') {
      nomInput.placeholder = 'Ex: Compte courant principal, Compte joint...';
    } else {
      nomInput.placeholder = 'Ex: Livret A, LDDS, LEP, PEL...';
    }
  }

  const marketWrap = document.getElementById('asset-market-fields');
  const costHeader = document.getElementById('asset-cost-mode-header');
  const posWrap = document.getElementById('asset-positions-wrap');
  const invWrap = document.getElementById('asset-investi-wrap');
  const pruWrap = document.getElementById('asset-pru-wrap');
  const costPreview = document.getElementById('asset-cost-preview');
  const rateWrap = document.getElementById('asset-rate-wrap');
  const natureWrap = document.getElementById('asset-nature-wrap');
  const amountsGrid = document.getElementById('asset-amounts-grid');
  const actuelLabel = document.getElementById('asset-actuel-label');
  const rateInput = document.getElementById('asset-expected-rate');
  const rateHint = document.getElementById('asset-rate-hint');

  if (marketWrap) marketWrap.classList.toggle('hidden', !isInvFields);
  if (costHeader) costHeader.classList.toggle('hidden', !isInvFields);
  if (posWrap) posWrap.classList.toggle('hidden', !isInvFields);
  if (invWrap) invWrap.classList.toggle('hidden', !isInvFields || assetCostMode === 'pru');
  if (pruWrap) pruWrap.classList.toggle('hidden', !isInvFields || assetCostMode !== 'pru');
  if (costPreview) costPreview.classList.toggle('hidden', !isInvFields);
  if (rateWrap) rateWrap.classList.toggle('hidden', isInvFields);

  // v16.3.0 : Désactiver les champs numériques masqués afin qu'ils ne bloquent jamais la validation HTML5
  const posInp = document.getElementById('asset-positions');
  const invInp = document.getElementById('asset-investi');
  const pruInp = document.getElementById('asset-pru');
  if (posInp) posInp.disabled = !isInvFields;
  if (invInp) invInp.disabled = !isInvFields || assetCostMode === 'pru';
  if (pruInp) pruInp.disabled = !isInvFields || assetCostMode !== 'pru';
  if (rateInput) rateInput.disabled = isInvFields;
  if (natureWrap) natureWrap.classList.toggle('hidden', !isInvFields || isAv);

  if (amountsGrid) {
    amountsGrid.className = isInvFields ? 'grid grid-cols-3 gap-3' : 'grid grid-cols-1 sm:grid-cols-2 gap-3';
  }
  if (actuelLabel) {
    actuelLabel.textContent = isInvFields ? 'Valeur actuelle (€)' : 'Montant / Solde (€)';
  }
  const envDefaultRate = isAvFondsEuros
    ? 2.8
    : ((typeof poche.tauxAttendu === 'number' && !isNaN(poche.tauxAttendu))
      ? poche.tauxAttendu
      : getDefaultExpectedRate(key, poche.categorieRisque, rawIsInv));
  if (rateInput) {
    rateInput.placeholder = `Ex: ${envDefaultRate} %`;
  }
  if (rateHint) {
    rateHint.textContent = isAvFondsEuros
      ? `Optionnel — par défaut ${envDefaultRate.toFixed(1).replace('.', ',')} % (rendement Fonds Euros)`
      : `Optionnel — par défaut ${envDefaultRate.toFixed(1).replace('.', ',')} % (taux de l'enveloppe)`;
  }

  // Date d'ouverture facultative : visible sur Assurance-Vie (par contrat) et sur PEL dans Livrets
  const openDateWrap = document.getElementById('asset-opening-date-wrap');
  const openDateLabel = document.getElementById('asset-open-date-label');
  const showOpenDate = isAv || (key === 'livrets' && (isPelAccountName(nomInput ? nomInput.value : '') || Boolean(getSelectedYMFromPair('asset-open-month', 'asset-open-year'))));
  if (openDateWrap) openDateWrap.classList.toggle('hidden', !showOpenDate);
  if (openDateLabel) {
    openDateLabel.textContent = isAv
      ? "📅 Date d'ouverture du contrat (cap fiscal 8 ans)"
      : "📅 Date d'ouverture du PEL (caps 4 / 10 / 15 ans)";
  }
  updateAssetOpenPreview();
  updateAssetBudgetSyncVisibility();
}

function updateAssetBudgetSyncVisibility() {
  const pocheSel = document.getElementById('asset-poche');
  const wrap = document.getElementById('asset-budget-sync-wrap');
  const syncChk = document.getElementById('asset-sync-budget');
  const actuelInput = document.getElementById('asset-actuel');
  const coWrap = document.getElementById('asset-coowned-wrap');
  const coChk = document.getElementById('asset-coowned');
  const coNameWrap = document.getElementById('asset-coowner-name-wrap');
  if (!pocheSel || !wrap) return;
  const isChecking = pocheSel.value === 'compte_courant';
  const isLiq = isLiquidityPoche(pocheSel.value);
  wrap.classList.toggle('hidden', !isChecking);
  if (!isChecking && syncChk) syncChk.checked = false;
  if (coWrap) coWrap.classList.toggle('hidden', !isLiq);
  if (!isLiq && coChk) coChk.checked = false;
  if (coNameWrap) coNameWrap.classList.toggle('hidden', !(isLiq && coChk && coChk.checked));
  const isSynced = isChecking && syncChk && syncChk.checked;
  if (actuelInput) {
    actuelInput.readOnly = isSynced;
    actuelInput.classList.toggle('opacity-60', isSynced);
    if (isSynced) {
      const bCur = getBudgetStats(getCurrentMonthStr());
      actuelInput.value = Number((bCur.soldeActuel || 0).toFixed(2));
    }
  }
}

function closeAssetModal() {
  const modal = document.getElementById('asset-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function editAsset(pocheKey, assetId) {
  const asset = state.patrimoine[pocheKey] && state.patrimoine[pocheKey].actifs.find(a => String(a.id) === String(assetId));
  if (asset) openAssetModal(pocheKey, asset);
}

function deleteAsset(pocheKey, assetId) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  if (!confirm('Supprimer définitivement cet actif ?')) return;
  state.patrimoine[pocheKey].actifs = state.patrimoine[pocheKey].actifs.filter(a => String(a.id) !== String(assetId));
  if (pocheKey === 'compte_courant' && typeof window.pfMultiBudgetOnAccountDeleted === 'function') {
    window.pfMultiBudgetOnAccountDeleted(assetId);
  }
  saveState();
  renderCurrentView();
  showToast('Actif supprimé');
}

function updateTxCategoryOptions(selectedCat = null) {
  const sel = document.getElementById('tx-categorie');
  let cats = [];
  if (currentTxType === 'revenu') {
    cats = state.budget.categoriesRevenus;
  } else if (currentTxType === 'epargne') {
    cats = ['Épargne'];
  } else {
    cats = state.budget.categoriesDepenses.filter(c => c !== 'Épargne');
  }
  sel.innerHTML = cats.map(c => `<option value="${c}">${c}</option>`).join('');
  if (selectedCat && cats.includes(selectedCat)) sel.value = selectedCat;
}

function setTxModalType(type) {
  currentTxType = type;
  const btnRev = document.getElementById('tx-type-revenu');
  const btnDep = document.getElementById('tx-type-depense');
  const btnEp = document.getElementById('tx-type-epargne');
  const inactiveCls = 'py-2 rounded-lg text-xs font-bold transition text-slate-500 dark:text-slate-400';

  btnRev.className = type === 'revenu' ? 'py-2 rounded-lg text-xs font-bold transition bg-emerald-500 text-white shadow-sm' : inactiveCls;
  btnDep.className = type === 'depense' ? 'py-2 rounded-lg text-xs font-bold transition bg-rose-500 text-white shadow-sm' : inactiveCls;
  if (btnEp) {
    btnEp.className = type === 'epargne' ? 'py-2 rounded-lg text-xs font-bold transition bg-violet-600 text-white shadow-sm' : inactiveCls;
  }
  const savWrapT = document.getElementById('tx-savings-target-wrap');
  if (savWrapT) savWrapT.classList.toggle('hidden', type !== 'epargne');
  updateTxCategoryOptions();
  const passWrap = document.getElementById('tx-passive-wrap');
  const depWrap = document.getElementById('tx-depense-tag-wrap');
  if (passWrap) passWrap.classList.toggle('hidden', type !== 'revenu');
  if (depWrap) depWrap.classList.toggle('hidden', type !== 'depense');
  if (type === 'revenu') {
    const cat = document.getElementById('tx-categorie').value;
    const passiveCats = Array.isArray(state.budget.passiveCategories) ? state.budget.passiveCategories : [];
    const chk = document.getElementById('tx-is-passive');
    if (chk) chk.checked = passiveCats.includes(cat);
  }
}

let txModalBudgetOffset = 0;

function shiftYmStr(ymStr, delta) {
  if (!ymStr || ymStr.length < 7) return getCurrentMonthStr();
  const [y, m] = ymStr.slice(0, 7).split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatShortMonthNameFr(ymStr) {
  if (!ymStr || ymStr.length < 7) return '';
  const names = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
  const m = parseInt(ymStr.slice(5, 7), 10) - 1;
  return (m >= 0 && m < 12) ? names[m] : ymStr;
}

function refreshTxModalBudgetPills() {
  const dateEl = document.getElementById('tx-date');
  const baseYm = (dateEl && dateEl.value && dateEl.value.length >= 7) ? dateEl.value.slice(0, 7) : selectedMonth;
  const prevYm = shiftYmStr(baseYm, -1);
  const nextYm = shiftYmStr(baseYm, 1);

  const bPrev = document.getElementById('tx-bm-prev');
  const bCurr = document.getElementById('tx-bm-curr');
  const bNext = document.getElementById('tx-bm-next');
  const hint = document.getElementById('tx-modal-bmonth-hint');

  if (bPrev) bPrev.textContent = `‹ ${formatShortMonthNameFr(prevYm)}`;
  if (bCurr) bCurr.textContent = formatShortMonthNameFr(baseYm);
  if (bNext) bNext.textContent = `${formatShortMonthNameFr(nextYm)} ›`;

  document.querySelectorAll('.tx-bmonth-btn').forEach(btn => {
    const isAct = Number(btn.dataset.txBmonthOffset) === Number(txModalBudgetOffset);
    btn.className = isAct
      ? 'tx-bmonth-btn active py-1.5 px-2 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs transition'
      : 'tx-bmonth-btn py-1.5 px-2 rounded-lg text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition';
  });
  if (hint) {
    const off = Number(txModalBudgetOffset) || 0;
    hint.classList.toggle('hidden', off === 0);
    if (off !== 0) {
      hint.textContent = `Compté en ${formatShortMonthNameFr(shiftYmStr(baseYm, off))}`;
    }
  }
}

function setTxModalBudgetOffset(offset) {
  txModalBudgetOffset = Math.max(-1, Math.min(1, Number(offset) || 0));
  refreshTxModalBudgetPills();
}

function openTxModal(defaultType = 'depense', tx = null) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  const modal = document.getElementById('tx-modal');
  document.getElementById('tx-modal-title').textContent = tx ? "Modifier l'opération" : "Nouvelle opération";
  document.getElementById('tx-edit-id').value = tx ? tx.id : '';
  setTxModalType(tx ? tx.type : defaultType);
  updateTxCategoryOptions(tx ? tx.categorie : null);
  document.getElementById('tx-montant').value = tx ? tx.montant : '';
  const resolvedTxDate = tx ? tx.date : getDefaultTxDate(selectedMonth);
  document.getElementById('tx-date').value = resolvedTxDate;
  txModalBudgetOffset = 0;
  if (tx && tx.budgetMonth && tx.date) {
    const [y1, m1] = tx.date.slice(0, 7).split('-').map(Number);
    const [y2, m2] = tx.budgetMonth.slice(0, 7).split('-').map(Number);
    const diff = (y2 - y1) * 12 + (m2 - m1);
    if (diff === -1 || diff === 1) txModalBudgetOffset = diff;
  }
  refreshTxModalBudgetPills();
  document.getElementById('tx-note').value = tx ? (tx.note || '') : '';
  const noteAddEl = document.getElementById('tx-note-add');
  if (noteAddEl) noteAddEl.value = tx ? (tx.noteAdditionnelle || '') : '';
  const passChk = document.getElementById('tx-is-passive');
  if (passChk) {
    if (tx && typeof tx.isPassive === 'boolean') passChk.checked = tx.isPassive;
    else {
      const cat = document.getElementById('tx-categorie').value;
      passChk.checked = (state.budget.passiveCategories || []).includes(cat);
    }
  }
  const savWrap = document.getElementById('tx-savings-target-wrap');
  const savChk = document.getElementById('tx-savings-link-chk');
  const savSel = document.getElementById('tx-savings-target-select');
  const isSavMode = (tx ? tx.type : defaultType) === 'epargne';
  if (savWrap) savWrap.classList.toggle('hidden', !isSavMode);
  if (savChk && savSel) {
    const linked = tx && tx.linkedSavings ? `${tx.linkedSavings.pocheKey}::${tx.linkedSavings.assetId}` : '';
    savChk.checked = Boolean(linked);
    populateSavingsTargetSelect('tx-savings-target-select', linked);
    savSel.classList.toggle('hidden', !savChk.checked);
  }
  const depTagSel = document.getElementById('tx-depense-tag');
  if (depTagSel) depTagSel.value = (tx && tx.depenseTag) ? tx.depenseTag : 'variable';
  const neuChk = document.getElementById('tx-is-neutral');
  if (neuChk) neuChk.checked = Boolean(tx && tx.isNeutral);
  const hidChk = document.getElementById('tx-is-hidden');
  if (hidChk) hidChk.checked = Boolean(tx && tx.isHidden);
  const saveNextBtn = document.getElementById('btn-tx-save-next');
  if (saveNextBtn) saveNextBtn.classList.toggle('hidden', Boolean(tx));
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => {
    const amtInput = document.getElementById('tx-montant');
    if (amtInput) { amtInput.focus(); amtInput.select(); }
  }, 40);
}

function saveTxFromModal(keepOpen = false) {
  const editId = document.getElementById('tx-edit-id').value;
  const montant = parseFloat(document.getElementById('tx-montant').value);
  const date = document.getElementById('tx-date').value;
  const categorie = document.getElementById('tx-categorie').value;
  const note = document.getElementById('tx-note').value.trim();
  const noteAddEl = document.getElementById('tx-note-add');
  const noteAdditionnelle = noteAddEl ? noteAddEl.value.trim() : '';

  if (!montant || montant <= 0 || !date) {
    showToast('Veuillez renseigner un montant valide.', 'error');
    document.getElementById('tx-montant').focus();
    return;
  }

  const isPassive = currentTxType === 'revenu' ? Boolean(document.getElementById('tx-is-passive')?.checked) : false;
  const depenseTag = currentTxType === 'depense' ? (document.getElementById('tx-depense-tag')?.value || 'variable') : undefined;
  const isNeutral = Boolean(document.getElementById('tx-is-neutral')?.checked);
  const isHidden = Boolean(document.getElementById('tx-is-hidden')?.checked);
  const baseDateYm = date.slice(0, 7);
  const off = Number(txModalBudgetOffset) || 0;
  const effectiveBudgetMonth = off !== 0 ? shiftYmStr(baseDateYm, off) : baseDateYm;

  const txObj = { id: editId ? Number(editId) : Date.now(), date, type: currentTxType, categorie, montant, note, isPassive, isNeutral, isHidden };
  if (noteAdditionnelle) txObj.noteAdditionnelle = noteAdditionnelle;
  if (depenseTag) txObj.depenseTag = depenseTag;
  if (off !== 0) txObj.budgetMonth = effectiveBudgetMonth;

  const savChkEl = document.getElementById('tx-savings-link-chk');
  const savSelEl = document.getElementById('tx-savings-target-select');
  const savEnabled = currentTxType === 'epargne' && Boolean(savChkEl && savChkEl.checked);
  const savTargetVal = savSelEl ? savSelEl.value : '';

  if (editId) {
    const idx = state.budget.transactions.findIndex(t => String(t.id) === String(editId));
    if (idx >= 0) {
      syncSavingsLinkOnTxSave(state.budget.transactions[idx], txObj, savEnabled, savTargetVal);
      state.budget.transactions[idx] = txObj;
    }
  } else {
    syncSavingsLinkOnTxSave(null, txObj, savEnabled, savTargetVal);
    state.budget.transactions.push(txObj);
  }

  saveState();
  if (effectiveBudgetMonth && effectiveBudgetMonth !== selectedMonth) {
    selectedMonth = effectiveBudgetMonth;
    const monthInput = document.getElementById('global-month-picker');
    if (monthInput) monthInput.value = selectedMonth;
  }

  playFX(currentTxType);
  renderCurrentView();

  if (keepOpen && !editId) {
    document.getElementById('tx-montant').value = '';
    document.getElementById('tx-note').value = '';
    document.getElementById('tx-montant').focus();
    showToast('Opération enregistrée — saisissez la suivante !');
  } else {
    closeTxModal();
    triggerThemeEffect('major');
    showToast(editId ? 'Opération modifiée' : 'Opération enregistrée');
  }
}

function closeTxModal() {
  const modal = document.getElementById('tx-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function editTransaction(id) {
  const tx = state.budget.transactions.find(t => t.id === id);
  if (tx) openTxModal(tx.type, tx);
}

function toggleTransactionHidden(id) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  const tx = (state.budget.transactions || []).find(t => String(t.id) === String(id));
  if (!tx) return;
  tx.isHidden = !tx.isHidden;
  saveState();
  if (typeof playFX === 'function') playFX('tab');
  renderCurrentView();
  if (typeof showToast === 'function') {
    showToast(tx.isHidden ? '👁️ Opération masquée du budget (solde compte inchangé)' : '👁️ Opération réaffichée dans le budget (solde compte inchangé)', 'info');
  }
}

function deleteTransaction(id) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  if (!confirm('Supprimer cette opération ?')) return;
  const targetTx = state.budget.transactions.find(t => String(t.id) === String(id));
  if (targetTx && targetTx.linkedSavings) {
    adjustAssetBalanceForSavings(targetTx.linkedSavings.pocheKey, targetTx.linkedSavings.assetId, -Number(targetTx.linkedSavings.amount || 0));
  }
  state.budget.transactions = state.budget.transactions.filter(t => String(t.id) !== String(id));
  saveState();
  renderCurrentView();
  showToast('Opération supprimée');
}

/**
 * Réordonne une catégorie par glisser-déposer (Drag & Drop PC + Mobile).
 */
function reorderCategory(type, fromIndex, toIndex) {
  const list = type === 'revenu' ? state.budget.categoriesRevenus : state.budget.categoriesDepenses;
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= list.length || toIndex >= list.length) return;
  const [moved] = list.splice(fromIndex, 1);
  list.splice(toIndex, 0, moved);
  saveState();
  renderCategoriesModalLists();
}

function handleCatDragStart(e, type, index) {
  dragCatState = { type, index };
  e.dataTransfer.effectAllowed = 'move';
  try { e.dataTransfer.setData('text/plain', `${type}:${index}`); } catch (err) {}
  if (e.currentTarget) e.currentTarget.classList.add('dragging');
}

function handleCatDragOver(e, type) {
  if (!dragCatState || dragCatState.type !== type) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  if (e.currentTarget) e.currentTarget.classList.add('drag-over');
}

function handleCatDragLeave(e) {
  if (e.currentTarget) e.currentTarget.classList.remove('drag-over');
}

function handleCatDrop(e, type, toIndex) {
  e.preventDefault();
  if (e.currentTarget) e.currentTarget.classList.remove('drag-over');
  if (!dragCatState || dragCatState.type !== type) return;
  const fromIndex = dragCatState.index;
  dragCatState = null;
  reorderCategory(type, fromIndex, toIndex);
}

function handleCatDragEnd(e) {
  dragCatState = null;
  document.querySelectorAll('.pf-cat-drag-row').forEach(el => el.classList.remove('dragging', 'drag-over'));
}

// Support tactile mobile pour le glisser-déposer via la poignée ⠿
let touchDragInfo = null;
function handleCatTouchStart(e, type, index) {
  if (!e.touches || !e.touches.length) return;
  const row = e.currentTarget.closest('.pf-cat-drag-row');
  if (!row) return;
  touchDragInfo = { type, fromIndex: index, currentIndex: index, row };
  row.classList.add('dragging');
}

function handleCatTouchMove(e) {
  if (!touchDragInfo || !e.touches || !e.touches.length) return;
  e.preventDefault();
  const touch = e.touches[0];
  const el = document.elementFromPoint(touch.clientX, touch.clientY);
  const targetRow = el ? el.closest(`.pf-cat-drag-row[data-cat-type="${touchDragInfo.type}"]`) : null;
  document.querySelectorAll('.pf-cat-drag-row.drag-over').forEach(r => r.classList.remove('drag-over'));
  if (targetRow && targetRow !== touchDragInfo.row) {
    targetRow.classList.add('drag-over');
    touchDragInfo.currentIndex = Number(targetRow.dataset.catIndex);
  }
}

function handleCatTouchEnd() {
  if (!touchDragInfo) return;
  const { type, fromIndex, currentIndex, row } = touchDragInfo;
  row.classList.remove('dragging');
  document.querySelectorAll('.pf-cat-drag-row.drag-over').forEach(r => r.classList.remove('drag-over'));
  touchDragInfo = null;
  if (fromIndex !== currentIndex) {
    reorderCategory(type, fromIndex, currentIndex);
  }
}

/**
 * Renommage en direct d'une catégorie (double-clic PC ou appui long mobile)
 * avec propagation complète dans transactions, attendus, sous-charges et tags.
 */
let longPressTimer = null;
function startCatLabelLongPress(el, type, encodedCat) {
  clearTimeout(longPressTimer);
  longPressTimer = setTimeout(() => {
    startRenameCategory(el, type, encodedCat);
  }, 500);
}
function cancelCatLabelLongPress() {
  clearTimeout(longPressTimer);
}

function startRenameCategory(spanEl, type, encodedCat) {
  if (!spanEl || spanEl.dataset.editing === '1') return;
  const oldName = decodeURIComponent(encodedCat);
  if (oldName === 'Épargne') return;
  spanEl.dataset.editing = '1';
  const input = document.createElement('input');
  input.type = 'text';
  input.value = oldName;
  input.className = 'pf-input px-2 py-0.5 text-xs font-bold rounded-lg w-full';
  spanEl.innerHTML = '';
  spanEl.appendChild(input);
  input.focus();
  input.select();

  let committed = false;
  const commit = () => {
    if (committed) return;
    committed = true;
    const newName = input.value.trim();
    if (newName && newName !== oldName) {
      renameBudgetCategory(type, oldName, newName);
    } else {
      renderCategoriesModalLists();
    }
  };
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', ev => {
    if (ev.key === 'Enter') { ev.preventDefault(); commit(); }
    if (ev.key === 'Escape') { ev.preventDefault(); committed = true; renderCategoriesModalLists(); }
  });
}

function renameBudgetCategory(type, oldName, newName) {
  if (!newName || oldName === newName) return;
  const list = type === 'revenu' ? state.budget.categoriesRevenus : state.budget.categoriesDepenses;
  if (list.includes(newName)) {
    showToast(`La catégorie "${newName}" existe déjà.`, 'error');
    renderCategoriesModalLists();
    return;
  }
  const idx = list.indexOf(oldName);
  if (idx < 0) return;
  list[idx] = newName;

  // Propager dans toutes les transactions
  (state.budget.transactions || []).forEach(t => {
    if (type === 'revenu' && t.type === 'revenu' && t.categorie === oldName) t.categorie = newName;
    if (type === 'depense' && t.type === 'depense' && t.categorie === oldName) t.categorie = newName;
  });

  // Propager dans attendusMensuels (tous les mois)
  if (state.budget.attendusMensuels) {
    Object.values(state.budget.attendusMensuels).forEach(mObj => {
      const bucket = type === 'revenu' ? mObj.revenus : mObj.depenses;
      if (bucket && bucket[oldName] !== undefined) {
        bucket[newName] = bucket[oldName];
        delete bucket[oldName];
      }
    });
  }

  // Propager dans sousChargesMensuelles (tous les mois)
  if (state.budget.sousChargesMensuelles) {
    const oldKey = `${type}:${oldName}`;
    const newKey = `${type}:${newName}`;
    Object.values(state.budget.sousChargesMensuelles).forEach(mObj => {
      if (mObj && mObj[oldKey] !== undefined) {
        mObj[newKey] = mObj[oldKey];
        delete mObj[oldKey];
      }
    });
  }

  // Propager dans plafondsDepenses & passiveCategories
  if (type === 'depense' && state.budget.plafondsDepenses && state.budget.plafondsDepenses[oldName] !== undefined) {
    state.budget.plafondsDepenses[newName] = state.budget.plafondsDepenses[oldName];
    delete state.budget.plafondsDepenses[oldName];
  }
  if (type === 'revenu' && Array.isArray(state.budget.passiveCategories)) {
    const pIdx = state.budget.passiveCategories.indexOf(oldName);
    if (pIdx >= 0) state.budget.passiveCategories[pIdx] = newName;
  }

  saveState();
  renderCategoriesModalLists();
  renderCurrentView();
  showToast(`Catégorie renommée : "${oldName}" → "${newName}"`, 'success');
}

/**
 * Met à jour l'attendu mensuel (€) d'une catégorie (revenu, depense ou epargne).
 */
function updateCategoryExpected(type, encodedCat, value) {
  const cat = decodeURIComponent(encodedCat);
  setMonthExpected(selectedMonth, type, cat, value, true);
}

/**
 * Mini-calculatrice de sous-charges & marge supplémentaire (Mode Expert uniquement).
 */
function getSubchargeKey(type, cat) {
  return `${type}:${cat}`;
}

function hasSubchargesFor(monthStr, type, cat) {
  const mMap = state.budget.sousChargesMensuelles && state.budget.sousChargesMensuelles[monthStr];
  if (!mMap) return false;
  const entry = mMap[getSubchargeKey(type, cat)];
  return Boolean(entry && ((entry.items && entry.items.length > 0) || Number(entry.marge) > 0));
}


// ============================================================================
// V16.3.0 : SWITCHS ACCUEIL (IMMO / COMPTE COURANT) & STYLES CATÉGORIES BUDGET
// ============================================================================
const V109_COLOR_PALETTE = [
  '#3B82F6', '#2563EB', '#0EA5E9', '#06B6D4', '#14B8A6', '#10B981',
  '#22C55E', '#84CC16', '#EAB308', '#F59E0B', '#F97316', '#EF4444',
  '#F43F5E', '#EC4899', '#D946EF', '#A855F7', '#8B5CF6', '#6366F1'
];

const V109_EMOJI_PALETTE = [
  '🏠', '🛒', '🚗', '📱', '🛍️', '🏥', '🍽️', '🏦',
  '✈️', '🎮', '🎁', '⚡', '🎓', '🐾', '💼', '🧾'
];

function isMobileImmoIncluded() {
  return Boolean(state && state.meta && state.meta.mobileIncludeImmo === true);
}

function isMobileCheckingIncluded() {
  return Boolean(state && state.meta && state.meta.mobileIncludeChecking === true);
}

function toggleMobileIncludeImmo() {
  if (!state || !state.meta) return;
  state.meta.mobileIncludeImmo = !isMobileImmoIncluded();
  saveState();
  if (typeof playFX === 'function') playFX('tab');
  renderCurrentView();
}

function getActiveIncludeChecking() {
  if (typeof isMobileFirstMode === 'function' && isMobileFirstMode()) {
    return typeof isMobileCheckingIncluded === 'function' ? isMobileCheckingIncluded() : Boolean(dashboardIncludeChecking);
  }
  return Boolean(dashboardIncludeChecking);
}

function getActiveIncludeImmo() {
  if (typeof isMobileFirstMode === 'function' && isMobileFirstMode()) {
    return typeof isMobileImmoIncluded === 'function' ? isMobileImmoIncluded() : Boolean(dashboardIncludeImmo);
  }
  return Boolean(dashboardIncludeImmo);
}

function toggleMobileIncludeChecking() {
  if (!state || !state.meta) return;
  const nextVal = !isMobileCheckingIncluded();
  state.meta.mobileIncludeChecking = nextVal;
  dashboardIncludeChecking = nextVal;
  saveState();
  if (typeof playFX === 'function') playFX('tab');
  renderCurrentView();
}

function getDefaultCategoryIcon(catName) {
  const s = String(catName || '').toLowerCase();
  if (s.includes('loyer') || s.includes('logement') || s.includes('maison') || s.includes('charge')) return '🏠';
  if (s.includes('course') || s.includes('alim') || s.includes('super')) return '🛒';
  if (s.includes('transport') || s.includes('voiture') || s.includes('essence') || s.includes('train')) return '🚗';
  if (s.includes('abonnement') || s.includes('tel') || s.includes('mobile') || s.includes('internet')) return '📱';
  if (s.includes('shopping') || s.includes('vêtement') || s.includes('achat')) return '🛍️';
  if (s.includes('santé') || s.includes('sante') || s.includes('mutuelle') || s.includes('médecin')) return '🏥';
  if (s.includes('loisir') || s.includes('sortie') || s.includes('resto') || s.includes('vacance')) return '🍽️';
  if (s.includes('banque') || s.includes('impôt') || s.includes('impot') || s.includes('taxe')) return '🏦';
  if (s.includes('cadeau') || s.includes('noël') || s.includes('noel')) return '🎁';
  return '🧾';
}

function getCategoryStyle(catName, fallbackIdx = 0) {
  const map = (state && state.budget && state.budget.categoryStyles) ? state.budget.categoryStyles : {};
  const saved = map[catName] || {};
  return {
    color: saved.color || V109_COLOR_PALETTE[fallbackIdx % V109_COLOR_PALETTE.length],
    icon: saved.icon !== undefined ? saved.icon : getDefaultCategoryIcon(catName)
  };
}

let catStyleModalTarget = '';

function openCategoryStyleModal(ev, encodedCat) {
  if (ev) { ev.stopPropagation(); ev.preventDefault(); }
  const cat = decodeURIComponent(encodedCat);
  catStyleModalTarget = cat;
  const idx = Math.max(0, (state.budget.categoriesDepenses || []).indexOf(cat));
  const cur = getCategoryStyle(cat, idx);

  const titleEl = document.getElementById('cat-style-modal-title');
  const colorInp = document.getElementById('cat-style-color-input');
  const iconInp = document.getElementById('cat-style-icon-input');
  const swatchesEl = document.getElementById('cat-style-swatches');
  const emojisEl = document.getElementById('cat-style-emojis');

  if (titleEl) titleEl.textContent = `Style — ${cat}`;
  if (colorInp) colorInp.value = cur.color;
  if (iconInp) iconInp.value = cur.icon;

  renderNuancierFavorites('cat');
  syncNuancierFromHex('cat', cur.color);
  if (emojisEl) {
    emojisEl.innerHTML = V109_EMOJI_PALETTE.map(em => `
      <button type="button" onclick="setCatIconValue('${em}')"
        class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/20 text-base flex items-center justify-center transition">${em}</button>
    `).join('') + `<button type="button" onclick="setCatIconValue('')" class="px-2 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500">Aucun</button>`;
  }

  const modal = document.getElementById('cat-style-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeCategoryStyleModal() {
  const modal = document.getElementById('cat-style-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function saveCategoryStyleModal() {
  if (!catStyleModalTarget) return;
  const color = (document.getElementById('cat-style-color-input')?.value || '#3B82F6').trim();
  const icon = (document.getElementById('cat-style-icon-input')?.value || '').trim();
  if (!state.budget.categoryStyles) state.budget.categoryStyles = {};
  state.budget.categoryStyles[catStyleModalTarget] = { color, icon };
  saveState();
  closeCategoryStyleModal();
  if (typeof renderCategoriesModalLists === 'function') renderCategoriesModalLists();
  renderCurrentView();
  showToast(`Style mis à jour pour "${catStyleModalTarget}"`, 'success');
}

function getPastSubchargeTransactions(type, cat, monthStr) {
  const all = state.budget.transactions || [];
  return all.filter(t => {
    if (t.isNeutral || t.isHidden) return false;
    if (getTxBudgetMonth(t) !== monthStr) return false;
    if (type === 'revenu') return t.type === 'revenu' && t.categorie === cat;
    if (type === 'epargne') return isSavingsTx(t);
    return t.type === 'depense' && !isSavingsTx(t) && t.categorie === cat;
  });
}

function fillSubchargesFromPastExpenses() {
  if (!subchargesContext) return;
  const { monthStr, type, cat } = subchargesContext;
  const pastTxs = getPastSubchargeTransactions(type, cat, monthStr);
  const kindSing = type === 'revenu' ? 'revenu reçu' : (type === 'epargne' ? "virement d'épargne" : 'dépense passée');
  const kindPlur = type === 'revenu' ? 'revenus reçus' : (type === 'epargne' ? "virements d'épargne" : 'dépenses passées');
  if (!pastTxs.length) {
    showToast(`Aucun ${kindSing} trouvé sur ce mois pour cette catégorie.`, 'info');
    return;
  }
  subchargesDraft.items = (subchargesDraft.items || []).filter(it => String(it.label || '').trim() !== '' || Number(it.montant) > 0);

  let added = 0;
  pastTxs.forEach(t => {
    const lbl = (t.note && t.note.trim()) ? t.note.trim() : `${cat} (${t.date.slice(8, 10)}/${t.date.slice(5, 7)})`;
    const amt = Number(t.montant) || 0;
    const exists = subchargesDraft.items.some(it =>
      String(it.label || '').trim().toLowerCase() === lbl.toLowerCase() &&
      Math.abs((Number(it.montant) || 0) - amt) < 0.01
    );
    if (!exists && amt > 0) {
      subchargesDraft.items.push({ label: lbl, montant: amt });
      added++;
    }
  });
  if (subchargesDraft.items.length === 0) subchargesDraft.items.push({ label: '', montant: '' });
  renderSubchargesRows();
  updateSubchargesTotalPreview();
  const addedMsg = type === 'revenu'
    ? (added > 0 ? `${added} revenu${added > 1 ? 's' : ''} déjà reçu${added > 1 ? 's' : ''} ajouté${added > 1 ? 's' : ''} au prévisionnel !` : 'Tous les revenus reçus sont déjà dans la liste.')
    : (type === 'epargne'
      ? (added > 0 ? `${added} virement${added > 1 ? 's' : ''} d'épargne ajouté${added > 1 ? 's' : ''} au prévisionnel !` : "Tous les virements d'épargne sont déjà dans la liste.")
      : (added > 0 ? `${added} dépense${added > 1 ? 's' : ''} déjà passée${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''} au prévisionnel !` : 'Toutes les dépenses passées sont déjà dans la liste.'));
  showToast(addedMsg, 'success');
}

function openSubchargesModal(type, encodedCat) {
  const cat = decodeURIComponent(encodedCat);
  subchargesContext = { monthStr: selectedMonth, type, cat };
  const mMap = (state.budget.sousChargesMensuelles && state.budget.sousChargesMensuelles[selectedMonth]) || {};
  const saved = mMap[getSubchargeKey(type, cat)];

  if (saved && Array.isArray(saved.items)) {
    subchargesDraft = {
      items: saved.items.map(it => ({ label: it.label || '', montant: Number(it.montant) || 0 })),
      marge: Number(saved.marge) || 0
    };
  } else {
    subchargesDraft = {
      items: [{ label: '', montant: '' }],
      marge: 0
    };
  }

  document.getElementById('subcharges-modal-title').textContent = `Détail attendu — ${cat}`;
  document.getElementById('subcharges-modal-subtitle').textContent = `Sous-postes à venir pour ${formatMonthLabel(selectedMonth)}`;
  document.getElementById('subcharges-marge').value = subchargesDraft.marge || '';

  const addRowBtn = document.getElementById('btn-add-subcharge-row');
  if (addRowBtn) {
    addRowBtn.textContent = type === 'revenu'
      ? '+ Ajouter un sous-revenu'
      : (type === 'epargne' ? "+ Ajouter un virement d'épargne" : '+ Ajouter une sous-charge');
  }

  const fillBtn = document.getElementById('btn-subcharges-fill-past');
  const fillLbl = document.getElementById('subcharges-fill-past-label');
  if (fillBtn) {
    const pastTxs = getPastSubchargeTransactions(type, cat, selectedMonth);
    fillBtn.classList.toggle('hidden', pastTxs.length === 0);
    if (fillLbl && pastTxs.length > 0) {
      const pastSum = pastTxs.reduce((s, t) => s + (Number(t.montant) || 0), 0);
      if (type === 'revenu') {
        fillLbl.textContent = `Alimenter avec ${pastTxs.length > 1 ? `les ${pastTxs.length} revenus reçus` : 'le revenu déjà reçu'} (${formatEuroRound(pastSum)})`;
      } else if (type === 'epargne') {
        fillLbl.textContent = `Alimenter avec ${pastTxs.length > 1 ? `les ${pastTxs.length} virements passés` : 'le virement passé'} (${formatEuroRound(pastSum)})`;
      } else {
        fillLbl.textContent = `Alimenter avec ${pastTxs.length > 1 ? `les ${pastTxs.length} dépenses passées` : 'la dépense passée'} (${formatEuroRound(pastSum)})`;
      }
    }
  }

  renderSubchargesRows();
  updateSubchargesTotalPreview();
  const modal = document.getElementById('subcharges-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  lucide.createIcons();
}

function closeSubchargesModal() {
  const modal = document.getElementById('subcharges-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
  subchargesContext = null;
}

function renderSubchargesRows() {
  const container = document.getElementById('subcharges-rows');
  if (!container) return;
  const subType = subchargesContext ? subchargesContext.type : 'depense';
  const rowPlaceholder = subType === 'revenu'
    ? 'Ex: Salaire net, Prime, Loyer...'
    : (subType === 'epargne' ? 'Ex: Livret A, PEL, PEA...' : 'Ex: Loyer, EDF, Wifi...');
  container.innerHTML = subchargesDraft.items.map((it, idx) => `
    <div class="flex items-center gap-2">
      <input type="text" value="${(it.label || '').replace(/"/g, '&quot;')}" placeholder="${rowPlaceholder}"
        oninput="updateSubchargeItem(${idx}, 'label', this.value)"
        class="pf-input flex-1 px-3 py-2 text-xs font-semibold rounded-xl" />
      <div class="flex items-center gap-1 shrink-0">
        <input type="number" step="0.01" min="0" value="${it.montant !== '' && it.montant !== 0 ? it.montant : ''}" placeholder="0"
          oninput="updateSubchargeItem(${idx}, 'montant', this.value)"
          class="pf-input w-24 px-2.5 py-2 text-xs font-bold text-right rounded-xl" />
        <span class="text-xs font-bold text-slate-400">€</span>
      </div>
      <button type="button" onclick="removeSubchargeRow(${idx})" class="p-2 text-slate-400 hover:text-rose-500 rounded-lg transition" title="Supprimer cette ligne">
        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
      </button>
    </div>
  `).join('');
  lucide.createIcons();
}

function addSubchargeRow() {
  subchargesDraft.items.push({ label: '', montant: '' });
  renderSubchargesRows();
  updateSubchargesTotalPreview();
  const inputs = document.querySelectorAll('#subcharges-rows input[type="text"]');
  if (inputs.length) inputs[inputs.length - 1].focus();
}

function removeSubchargeRow(idx) {
  subchargesDraft.items.splice(idx, 1);
  if (subchargesDraft.items.length === 0) {
    subchargesDraft.items.push({ label: '', montant: '' });
  }
  renderSubchargesRows();
  updateSubchargesTotalPreview();
}

function updateSubchargeItem(idx, field, val) {
  if (!subchargesDraft.items[idx]) return;
  subchargesDraft.items[idx][field] = field === 'montant' ? (parseFloat(val) || 0) : val;
  updateSubchargesTotalPreview();
}

function updateSubchargesTotalPreview() {
  const sumItems = subchargesDraft.items.reduce((s, it) => s + (parseFloat(it.montant) || 0), 0);
  const marge = Math.max(0, parseFloat(document.getElementById('subcharges-marge')?.value) || 0);
  subchargesDraft.marge = marge;
  const total = Number((sumItems + marge).toFixed(2));
  const brkEl = document.getElementById('subcharges-summary-breakdown');
  const totEl = document.getElementById('subcharges-summary-total');
  const btnApply = document.getElementById('btn-apply-subcharges');
  const subType = subchargesContext ? subchargesContext.type : 'depense';
  const itemsLbl = subType === 'revenu' ? 'Sous-revenus' : (subType === 'epargne' ? 'Virements' : 'Sous-charges');
  const applyLbl = subType === 'revenu' ? "Appliquer à l'attendu" : (subType === 'epargne' ? "Appliquer à l'objectif" : 'Appliquer au plafond');
  if (brkEl) brkEl.textContent = `${itemsLbl} : ${formatEuroRound(sumItems)} + Marge : ${formatEuroRound(marge)}`;
  if (totEl) totEl.textContent = formatEuro(total);
  if (btnApply) btnApply.textContent = `${applyLbl} (${formatEuroRound(total)})`;
}

function applySubchargesToExpected() {
  if (!subchargesContext) return;
  const { monthStr, type, cat } = subchargesContext;
  const cleanedItems = subchargesDraft.items
    .map(it => ({ label: (it.label || '').trim(), montant: parseFloat(it.montant) || 0 }))
    .filter(it => it.label || it.montant > 0);
  const marge = Math.max(0, parseFloat(document.getElementById('subcharges-marge')?.value) || 0);
  const total = Number((cleanedItems.reduce((s, it) => s + it.montant, 0) + marge).toFixed(2));

  if (!state.budget.sousChargesMensuelles) state.budget.sousChargesMensuelles = {};
  if (!state.budget.sousChargesMensuelles[monthStr]) state.budget.sousChargesMensuelles[monthStr] = {};
  state.budget.sousChargesMensuelles[monthStr][getSubchargeKey(type, cat)] = {
    items: cleanedItems,
    marge
  };

  setMonthExpected(monthStr, type, cat, total, false);
  closeSubchargesModal();
  const catModal = document.getElementById('cat-modal');
  if (catModal && !catModal.classList.contains('hidden')) {
    renderCategoriesModalLists();
  }
  playFX('success');
  showToast(`Attendu "${cat}" mis à jour : ${formatEuro(total)}`, 'success');
}

/**
 * Reporte automatiquement le solde compte courant actuel du mois précédent
 * comme solde de début du mois affiché.
 */
function carryOverPreviousBalance() {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  const [y, m] = selectedMonth.split('-').map(Number);
  const prevDate = new Date(y, m - 2, 1);
  const prevMonthStr = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const prevStats = getBudgetStats(prevMonthStr);
  const carried = Number(prevStats.soldeActuel.toFixed(2));

  if (!state.budget.soldesDebutMois) state.budget.soldesDebutMois = {};
  state.budget.soldesDebutMois[selectedMonth] = carried;
  saveState();
  playFX('success');
  renderBudget();
  lucide.createIcons();
  showToast(`Solde reporté depuis ${formatMonthLabel(prevMonthStr)} : ${formatEuro(carried)}`, 'success');
}

function importCheckingBalanceToBudget() {
  const cc = state.patrimoine && state.patrimoine.compte_courant;
  if (!cc || !Array.isArray(cc.actifs) || cc.actifs.length === 0) {
    showToast('Aucun compte renseigné dans votre enveloppe Compte courant (Patrimoine).', 'info');
    return;
  }
  const linkedCc = cc.actifs.find(a => a && a.syncWithBudget && !a.excludeFromPatrimoine);
  const totalChecking = linkedCc ? Number(linkedCc.actuel || 0) : cc.actifs.filter(a => !a.excludeFromPatrimoine).reduce((sum, a) => sum + getAssetEffectiveActuel('compte_courant', a, cc), 0);
  const rounded = Number(totalChecking.toFixed(2));
  if (!state.budget.soldesDebutMois) state.budget.soldesDebutMois = {};
  state.budget.soldesDebutMois[selectedMonth] = rounded;
  saveState();
  playFX('success');
  renderBudget();
  lucide.createIcons();
  showToast(`Solde du Compte courant repris : ${formatEuro(rounded)}`, 'success');
}

function getPreviousMonthStr(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  const prevDate = new Date(y, m - 2, 1);
  return `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
}

function openDuplicateMonthModal() {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  const prevMonthStr = getPreviousMonthStr(selectedMonth);
  const prevTxs = state.budget.transactions.filter(t => getTxBudgetMonth(t) === prevMonthStr);
  const fixedTxs = prevTxs.filter(t => !t.isNeutral && !t.isHidden && (t.type === 'revenu' || isSavingsTx(t) || (t.type === 'depense' && t.depenseTag === 'fixe')));

  document.getElementById('dup-month-subtitle').textContent = `${formatMonthLabel(prevMonthStr)} → ${formatMonthLabel(selectedMonth)}`;
  document.getElementById('dup-fixed-count').textContent = `Copie les attendus + ${fixedTxs.length} revenu(s), épargne et charge(s) fixe(s) de ${formatMonthLabel(prevMonthStr)}.`;
  document.getElementById('dup-all-count').textContent = `Copie les attendus + toutes les ${prevTxs.length} opération(s) de ${formatMonthLabel(prevMonthStr)}.`;

  // Option prioritaire "Seulement les attendus / plafonds" sélectionnée par défaut
  const defaultRadio = document.querySelector('input[name="dup-mode"][value="caps_only"]');
  if (defaultRadio) defaultRadio.checked = true;

  const modal = document.getElementById('duplicate-month-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  lucide.createIcons();
}

function closeDuplicateMonthModal() {
  const modal = document.getElementById('duplicate-month-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function executeDuplicatePreviousMonth(mode = 'caps_only') {
  const prevMonthStr = getPreviousMonthStr(selectedMonth);
  const [y, m] = selectedMonth.split('-').map(Number);
  const maxDay = new Date(y, m, 0).getDate();

  // 1. Copier les attendus mensuels & sous-charges du mois précédent
  const prevExp = getMonthExpected(prevMonthStr);
  const hasPrevExp = Object.values(prevExp.revenus || {}).some(v => v > 0)
    || Object.values(prevExp.depenses || {}).some(v => v > 0)
    || (Number(prevExp.epargne) || 0) > 0;

  if (!state.budget.attendusMensuels) state.budget.attendusMensuels = {};
  state.budget.attendusMensuels[selectedMonth] = structuredClone(prevExp);

  if (state.budget.sousChargesMensuelles && state.budget.sousChargesMensuelles[prevMonthStr]) {
    state.budget.sousChargesMensuelles[selectedMonth] = structuredClone(state.budget.sousChargesMensuelles[prevMonthStr]);
  }

  // Rétrocompatibilité plafondsDepenses
  if (!state.budget.plafondsDepenses) state.budget.plafondsDepenses = {};
  state.budget.plafondsDepenses['Épargne'] = Number(prevExp.epargne) || 0;
  Object.entries(prevExp.depenses || {}).forEach(([k, v]) => {
    state.budget.plafondsDepenses[k] = Number(v) || 0;
  });

  let copiedTxCount = 0;
  if (mode === 'caps_and_fixed' || mode === 'caps_and_all') {
    const prevTxs = state.budget.transactions.filter(t => getTxBudgetMonth(t) === prevMonthStr);
    const toCopy = mode === 'caps_and_fixed'
      ? prevTxs.filter(t => !t.isNeutral && !t.isHidden && (t.type === 'revenu' || isSavingsTx(t) || (t.type === 'depense' && t.depenseTag === 'fixe')))
      : prevTxs;

    const baseId = Date.now();
    toCopy.forEach((t, i) => {
      const origDay = parseInt(t.date.slice(8, 10), 10) || 1;
      const clampedDay = String(Math.min(origDay, maxDay)).padStart(2, '0');
      state.budget.transactions.push({
        ...t,
        id: baseId + i,
        date: `${selectedMonth}-${clampedDay}`
      });
    });
    copiedTxCount = toCopy.length;
  }

  saveState();
  closeDuplicateMonthModal();
  renderCurrentView();
  playFX('success');
  triggerThemeEffect('major');

  if (mode === 'caps_only') {
    showToast(hasPrevExp
      ? `Attendus & sous-charges copiés depuis ${formatMonthLabel(prevMonthStr)} !`
      : `Aucun attendu défini sur ${formatMonthLabel(prevMonthStr)} (attendus initialisés à 0 €).`, hasPrevExp ? 'success' : 'info');
  } else {
    showToast(`Attendus + ${copiedTxCount} opération(s) copiée(s) depuis ${formatMonthLabel(prevMonthStr)} !`, 'success');
  }
}

function renderCategoriesModalLists() {
  const exp = getMonthExpected(selectedMonth);
  const expRev = exp.revenus || {};
  const expDep = exp.depenses || {};

  document.getElementById('list-cat-revenus').innerHTML = state.budget.categoriesRevenus.map((cat, idx) => {
    const enc = encodeURIComponent(cat);
    const hasSub = hasSubchargesFor(selectedMonth, 'revenu', cat);
    return `
    <div draggable="true" data-cat-type="revenu" data-cat-index="${idx}"
      ondragstart="handleCatDragStart(event, 'revenu', ${idx})"
      ondragover="handleCatDragOver(event, 'revenu')"
      ondragleave="handleCatDragLeave(event)"
      ondrop="handleCatDrop(event, 'revenu', ${idx})"
      ondragend="handleCatDragEnd(event)"
      class="pf-cat-drag-row flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-transparent text-xs font-semibold">
      <span class="pf-drag-handle text-slate-400 hover:text-blue-500 px-0.5 select-none"
        ontouchstart="handleCatTouchStart(event, 'revenu', ${idx})"
        ontouchmove="handleCatTouchMove(event)"
        ontouchend="handleCatTouchEnd()"
        title="Glisser-déposer pour réordonner">⠿</span>
      <span class="truncate flex-1 cursor-text" title="Double-clic (PC) ou appui long (mobile) pour renommer"
        ondblclick="startRenameCategory(this, 'revenu', '${enc}')"
        ontouchstart="startCatLabelLongPress(this, 'revenu', '${enc}')"
        ontouchend="cancelCatLabelLongPress()"
        ontouchmove="cancelCatLabelLongPress()">${cat}</span>
      <button type="button" onclick="togglePassiveCategory('${cat.replace(/'/g, "\'")}')" title="Marquer cette source comme Revenu passif par défaut"
        class="pf-tag-pill ${(state.budget.passiveCategories || []).includes(cat) ? 'bg-emerald-500 text-white' : 'bg-slate-200/80 dark:bg-slate-700 text-slate-500 dark:text-slate-300'}">
        Passif
      </button>
      <div class="flex items-center gap-1 shrink-0">
        <input type="number" min="0" step="10" value="${expRev[cat] || ''}" placeholder="Attendu €"
          onchange="updateCategoryExpected('revenu', '${enc}', this.value)"
          title="Montant attendu en € (${formatMonthLabel(selectedMonth)})"
          class="pf-input w-20 px-2 py-1 text-[11px] rounded-lg text-right" />
        <button type="button" onclick="openSubchargesModal('revenu', '${enc}')" title="Calculer les sous-postes + marge"
          class="pf-non-minimal p-1 rounded-lg transition ${hasSub ? 'text-indigo-500 bg-indigo-50 dark:bg-indigo-500/20' : 'text-slate-400 hover:text-indigo-500'}">
          <i data-lucide="calculator" class="w-3.5 h-3.5"></i>
        </button>
        <button type="button" onclick="removeCategory('revenu', ${idx})" class="text-slate-400 hover:text-rose-500 p-1" title="Supprimer">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
        </button>
      </div>
    </div>
  `;
  }).join('');

  // Carte native protégée pour l'attendu mensuel d'Épargne
  const epEnc = encodeURIComponent('Épargne');
  const epHasSub = hasSubchargesFor(selectedMonth, 'epargne', 'Épargne');
  const epargneRowHtml = `
    <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-violet-50/80 dark:bg-violet-500/15 border border-violet-200/70 dark:border-violet-500/30 text-xs font-bold">
      <div class="flex items-center gap-1.5 truncate flex-1 text-violet-700 dark:text-violet-300">
        <i data-lucide="sparkles" class="w-3.5 h-3.5 shrink-0"></i>
        <span class="truncate">Épargne (Attendu)</span>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        <input type="number" min="0" step="10" value="${exp.epargne || ''}" placeholder="Attendu €"
          onchange="updateCategoryExpected('epargne', '${epEnc}', this.value)"
          title="Épargne mensuelle attendue en €"
          class="pf-input w-20 px-2 py-1 text-[11px] rounded-lg text-right font-bold" />
        <button type="button" onclick="openSubchargesModal('epargne', '${epEnc}')" title="Calculer le détail de l'épargne attendue"
          class="pf-non-minimal p-1 rounded-lg transition ${epHasSub ? 'text-indigo-500 bg-indigo-50 dark:bg-indigo-500/20' : 'text-violet-400 hover:text-indigo-500'}">
          <i data-lucide="calculator" class="w-3.5 h-3.5"></i>
        </button>
        <span class="p-1 text-violet-400" title="Catégorie native protégée">
          <i data-lucide="lock" class="w-3.5 h-3.5"></i>
        </span>
      </div>
    </div>`;

  const regularDeps = state.budget.categoriesDepenses
    .map((cat, idx) => ({ cat, idx }))
    .filter(item => item.cat !== 'Épargne');

  document.getElementById('list-cat-depenses').innerHTML = epargneRowHtml + regularDeps.map(({ cat, idx }) => {
    const enc = encodeURIComponent(cat);
    const hasSub = hasSubchargesFor(selectedMonth, 'depense', cat);
    return `
    <div draggable="true" data-cat-type="depense" data-cat-index="${idx}"
      ondragstart="handleCatDragStart(event, 'depense', ${idx})"
      ondragover="handleCatDragOver(event, 'depense')"
      ondragleave="handleCatDragLeave(event)"
      ondrop="handleCatDrop(event, 'depense', ${idx})"
      ondragend="handleCatDragEnd(event)"
      class="pf-cat-drag-row flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-transparent text-xs font-semibold">
      <span class="pf-drag-handle text-slate-400 hover:text-blue-500 px-0.5 select-none"
        ontouchstart="handleCatTouchStart(event, 'depense', ${idx})"
        ontouchmove="handleCatTouchMove(event)"
        ontouchend="handleCatTouchEnd()"
        title="Glisser-déposer pour réordonner">⠿</span>
      <span class="truncate flex-1 cursor-text" title="Double-clic (PC) ou appui long (mobile) pour renommer"
        ondblclick="startRenameCategory(this, 'depense', '${enc}')"
        ontouchstart="startCatLabelLongPress(this, 'depense', '${enc}')"
        ontouchend="cancelCatLabelLongPress()"
        ontouchmove="cancelCatLabelLongPress()">${cat}</span>
      <div class="flex items-center gap-1 shrink-0">
        <input type="number" min="0" step="10" value="${expDep[cat] || ''}" placeholder="Attendu €"
          onchange="updateCategoryExpected('depense', '${enc}', this.value)"
          title="Dépense mensuelle attendue en € (${formatMonthLabel(selectedMonth)})"
          class="pf-input w-20 px-2 py-1 text-[11px] rounded-lg text-right" />
        <button type="button" onclick="openCategoryStyleModal(event, '${enc}')" title="Couleur & icône filigrane"
        class="px-1.5 py-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-700/70 text-[11px] hover:opacity-80 shrink-0">${getCategoryStyle(cat, idx).icon || '🎨'}</button>
      <button type="button" onclick="openSubchargesModal('depense', '${enc}')" title="Calculer les sous-charges + marge"
          class="pf-non-minimal p-1 rounded-lg transition ${hasSub ? 'text-indigo-500 bg-indigo-50 dark:bg-indigo-500/20' : 'text-slate-400 hover:text-indigo-500'}">
          <i data-lucide="calculator" class="w-3.5 h-3.5"></i>
        </button>
        <button type="button" onclick="removeCategory('depense', ${idx})" class="text-slate-400 hover:text-rose-500 p-1" title="Supprimer">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
        </button>
      </div>
    </div>
  `;
  }).join('');
  lucide.createIcons();
}

// ============================================================================
// 10b. ASSISTANT DE DÉMARRAGE DE ZÉRO (ONBOARDING 3 ÉTAPES)
// ============================================================================

const ONBOARDING_TEMPLATES = [
  { key: 'compte_courant', nom: 'Compte courant', risque: 'Liquidités', type: 'manuel', isInvestment: false, tauxAttendu: 0, couleur: '#0EA5E9', checked: true, placeholder: 'Ex: 1500' },
  { key: 'livrets', nom: 'Livrets Épargne', risque: 'Sécurisé', type: 'manuel', isInvestment: false, tauxAttendu: 2.5, couleur: '#10B981', checked: true, placeholder: 'Ex: 5000' },
  { key: 'pea', nom: 'PEA', risque: 'Actions / ETF', type: 'bourse', isInvestment: true, tauxAttendu: 7.5, couleur: '#3B82F6', checked: true, placeholder: 'Ex: 3000' },
  { key: 'cto', nom: 'CTO', risque: 'Actions / ETF', type: 'bourse', isInvestment: true, tauxAttendu: 7.5, couleur: '#6366F1', checked: false, placeholder: 'Ex: 2000' },
  { key: 'crypto', nom: 'CryptoMonnaies', risque: 'Alternatif / Crypto', type: 'crypto', isInvestment: true, tauxAttendu: 12, couleur: '#F59E0B', checked: false, placeholder: 'Ex: 1000' },
  { key: 'crowdlending', nom: 'Crowdlending', risque: 'Revenus fixes / P2P', type: 'manuel', isInvestment: true, tauxAttendu: 10, couleur: '#8B5CF6', checked: false, placeholder: 'Ex: 1500' },
  { key: 'assurance_vie', nom: 'Assurance-Vie', risque: 'Équilibré', type: 'manuel', isInvestment: true, tauxAttendu: 4.5, couleur: '#EC4899', checked: true, placeholder: 'Ex: 4000' },
  { key: 'obligations', nom: 'Obligations', risque: 'Revenus fixes / P2P', type: 'manuel', isInvestment: true, tauxAttendu: 4.5, couleur: '#06B6D4', checked: false, placeholder: 'Ex: 500' },
  { key: 'immobilier', nom: 'Immobilier', risque: 'Immobilier', type: 'manuel', isInvestment: true, tauxAttendu: 5, couleur: '#14B8A6', checked: false, placeholder: 'Ex: 150000' }
];

function openOnboardingModal(startStep = 0) {
  // Peupler la grille d'enveloppes de l'étape 2
  const envEl = document.getElementById('ob-enveloppes-list');
  envEl.innerHTML = ONBOARDING_TEMPLATES.map(tpl => `
    <div class="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/50 flex items-center justify-between gap-2">
      <label class="flex items-center gap-2 cursor-pointer text-xs font-bold">
        <input type="checkbox" id="ob-chk-${tpl.key}" ${tpl.checked ? 'checked' : ''} class="accent-blue-600 w-4 h-4 rounded" />
        <span class="w-2.5 h-2.5 rounded-full" style="background:${tpl.couleur}"></span>
        <span>${tpl.nom}</span>
      </label>
      <input type="number" id="ob-val-${tpl.key}" min="0" step="10" placeholder="${tpl.placeholder}" class="pf-input w-24 px-2 py-1 text-xs rounded-lg text-right" />
    </div>
  `).join('');

  selectObTheme(state.meta.theme || 'dark');
  showOnboardingStep(startStep);
  const modal = document.getElementById('onboarding-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  lucide.createIcons();
}

function closeOnboardingModal() {
  const modal = document.getElementById('onboarding-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function showOnboardingStep(step) {
  [0, 1, 2, 3].forEach(s => {
    document.getElementById(`ob-step-${s}`).classList.toggle('hidden', s !== step);
  });
  const stepper = document.getElementById('ob-stepper');
  if (step === 0) {
    stepper.classList.add('hidden');
    stepper.classList.remove('flex');
  } else {
    stepper.classList.remove('hidden');
    stepper.classList.add('flex');
    [1, 2, 3].forEach(d => {
      const dot = document.getElementById(`ob-dot-${d}`);
      dot.classList.remove('active', 'done');
      if (d < step) dot.classList.add('done');
      if (d === step) dot.classList.add('active');
    });
  }
  lucide.createIcons();
}

function selectObTheme(theme) {
  const validTheme = THEME_ORDER.includes(theme) ? theme : 'dark';
  obSelectedTheme = validTheme;
  const btns = {
    dark: document.getElementById('ob-theme-dark'),
    lagoon: document.getElementById('ob-theme-lagoon'),
    jungle: document.getElementById('ob-theme-jungle'),
    fairground: document.getElementById('ob-theme-fairground'),
    girly: document.getElementById('ob-theme-girly')
  };
  Object.entries(btns).forEach(([key, btn]) => {
    if (!btn) return;
    btn.classList.remove('border-blue-500', 'border-sky-600', 'border-emerald-600', 'border-yellow-300', 'ring-2', 'ring-sky-400/40', 'ring-emerald-400/40', 'ring-pink-400/50', 'ring-blue-400/40');
    if (key === validTheme) {
      if (key === 'lagoon') btn.classList.add('border-sky-600', 'ring-2', 'ring-sky-400/40');
      else if (key === 'jungle') btn.classList.add('border-emerald-600', 'ring-2', 'ring-emerald-400/40');
      else if (key === 'fairground') btn.classList.add('border-yellow-300', 'ring-2', 'ring-pink-400/50');
      else if (key === 'girly') btn.classList.add('border-pink-500', 'ring-2', 'ring-pink-400/50');
      else btn.classList.add('border-blue-500', 'ring-2', 'ring-blue-400/40');
    }
  });
  applyTheme(validTheme);
  if (validTheme === 'fairground') {
    triggerFairgroundFireworks(window.innerWidth * 0.5, window.innerHeight * 0.45, true);
  }
}

function validateOnboardingStep1() {
  const prenom = (document.getElementById('ob-profil-prenom').value || '').trim();
  const nom = (document.getElementById('ob-profil-nom').value || '').trim();
  const pwd = (document.getElementById('ob-profil-password').value || '').trim();
  const pwdConfirm = (document.getElementById('ob-profil-password-confirm').value || '').trim();
  const errEl = document.getElementById('ob-step1-error');

  if (!prenom && !nom) {
    errEl.textContent = 'Veuillez renseigner au moins votre prénom ou votre nom.';
    errEl.classList.remove('hidden');
    return false;
  }
  if (pwd || pwdConfirm) {
    if (pwd !== pwdConfirm) {
      errEl.textContent = 'Les deux saisies du mot de passe ne correspondent pas.';
      errEl.classList.remove('hidden');
      return false;
    }
  }
  errEl.classList.add('hidden');
  errEl.textContent = '';
  return true;
}

function finishOnboarding() {
  if (!validateOnboardingStep1()) {
    showOnboardingStep(1);
    return;
  }
  const prenom = (document.getElementById('ob-profil-prenom').value || '').trim();
  const nom = (document.getElementById('ob-profil-nom').value || '').trim();
  const ageRaw = parseInt(document.getElementById('ob-profil-age').value, 10);
  const age = (!isNaN(ageRaw) && ageRaw > 0 && ageRaw <= 125) ? ageRaw : null;
  const obGenderEl = document.querySelector('input[name="ob-gender"]:checked');
  const obGender = obGenderEl ? obGenderEl.value : '';
  const obPhoto = (typeof window.pfGetPendingProfilePhoto === 'function') ? window.pfGetPendingProfilePhoto('ob') : { avatarPhoto: '', avatarSource: '', avatarCrop: { x: 0, y: 0, zoom: 1 } };
  const profilNom = `${prenom} ${nom}`.trim() || `Profil ${Object.keys(profilesStore.profiles).length + 1}`;
  const profilPassword = (document.getElementById('ob-profil-password').value || '').trim();
  const uid10 = generateUserId10();
  const today = new Date().toISOString().slice(0, 10);
  const thisMonth = today.slice(0, 7);

  const newPatrimoine = {};
  const histPoint = { date: today, total: 0 };

  ONBOARDING_TEMPLATES.forEach(tpl => {
    const chk = document.getElementById(`ob-chk-${tpl.key}`);
    if (!chk || !chk.checked) return;
    const val = parseFloat(document.getElementById(`ob-val-${tpl.key}`).value) || 0;
    const isInv = tpl.isInvestment !== false;
    const actifs = val > 0 ? [{
      id: `${tpl.key}_init`,
      nom: isInv ? `Solde initial ${tpl.nom}` : `${tpl.nom} principal`,
      ticker: '',
      isin: '',
      positions: isInv ? 1 : 0,
      investi: val,
      prixActuel: isInv ? val : 0,
      actuel: val,
      tauxAttendu: null
    }] : [];

    newPatrimoine[tpl.key] = {
      nom: tpl.nom,
      categorieRisque: tpl.risque,
      couleur: tpl.couleur,
      typeMarche: tpl.type,
      isInvestment: isInv,
      tauxAttendu: typeof tpl.tauxAttendu === 'number' ? tpl.tauxAttendu : getDefaultExpectedRate(tpl.key, tpl.risque, isInv),
      actifs
    };
    histPoint[tpl.key] = val;
    histPoint.total += val;
  });

  if (!newPatrimoine.compte_courant) {
    newPatrimoine.compte_courant = {
      nom: 'Compte courant',
      categorieRisque: 'Liquidités',
      couleur: '#0EA5E9',
      typeMarche: 'manuel',
      isInvestment: false,
      tauxAttendu: 0,
      actifs: []
    };
    histPoint.compte_courant = 0;
  }
  if (!newPatrimoine.livrets && Object.keys(newPatrimoine).length <= 1) {
    newPatrimoine.livrets = { nom: 'Livrets Épargne', categorieRisque: 'Sécurisé', couleur: '#10B981', typeMarche: 'manuel', isInvestment: false, tauxAttendu: 2.5, actifs: [] };
    histPoint.livrets = 0;
  }
  const orderedNewPat = {};
  getOrderedPocheKeys(newPatrimoine).forEach(k => { orderedNewPat[k] = newPatrimoine[k]; });
  Object.keys(newPatrimoine).forEach(k => delete newPatrimoine[k]);
  Object.assign(newPatrimoine, orderedNewPat);

  const revSalaire = parseFloat(document.getElementById('ob-rev-salaire').value) || 0;
  const revAutres = parseFloat(document.getElementById('ob-rev-autres').value) || 0;
  const txs = [];
  if (revSalaire > 0) txs.push({ id: Date.now(), date: `${thisMonth}-01`, type: 'revenu', categorie: 'Salaire', montant: revSalaire, note: 'Revenu mensuel' });
  if (revAutres > 0) txs.push({ id: Date.now() + 1, date: `${thisMonth}-05`, type: 'revenu', categorie: 'Virements / Autres', montant: revAutres, note: 'Autres revenus' });

  const newCaps = {
    'Loyer & Charges': parseFloat(document.getElementById('ob-cap-loyer').value) || 0,
    'Courses': parseFloat(document.getElementById('ob-cap-courses').value) || 0,
    'Abonnements': parseFloat(document.getElementById('ob-cap-abos').value) || 0,
    'Loisirs & Sorties': parseFloat(document.getElementById('ob-cap-loisirs').value) || 0
  };

  state = {
    meta: {
      appName: 'PatriFlow',
      version: '16.3.0',
      devise: '€',
      theme: obSelectedTheme,
      privacyMode: false,
      simplifiedMode: true,
      uiMode: 'simplified',
      minimalTheme: ['dark', 'lagoon', 'girly'].includes(obSelectedTheme) ? obSelectedTheme : 'dark',
      uid: uid10,
      prenom,
      nom,
      age,
      gender: obGender,
      avatarPhoto: obPhoto.avatarPhoto,
      avatarSource: obPhoto.avatarSource,
      avatarCrop: obPhoto.avatarCrop,
      profilNom,
      password: profilPassword,
      fileName: buildProfileFileName(uid10),
      derniereMiseAJour: today,
      derniereSyncMarche: null
    },
    patrimoine: newPatrimoine,
    historiquePatrimoine: [histPoint],
    budget: {
      categoriesRevenus: ['Salaire', 'Cash-flow immo', 'Crowdlending', 'Virements / Autres'],
      passiveCategories: ['Cash-flow immo', 'Crowdlending'],
      categoriesDepenses: ['Loyer & Charges', 'Courses', 'Shopping', 'Abonnements', 'Transport', 'Loisirs & Sorties', 'Santé', 'Autres'],
      soldesDebutMois: {},
      plafondsDepenses: newCaps,
      attendusMensuels: {
        [thisMonth]: {
          revenus: {
            'Salaire': revSalaire,
            'Virements / Autres': revAutres
          },
          depenses: { ...newCaps },
          epargne: 0
        }
      },
      sousChargesMensuelles: {},
      transactions: txs
    },
    immobilier: [],
    objectifs: [],
    quartier: structuredClone(DEFAULT_DATA.quartier)
  };

  isFreshInstall = false;
  profilesStore.activeId = uid10;
  profilesStore.profiles[uid10] = state;

  selectedMonth = thisMonth;
  document.getElementById('global-month-picker').value = selectedMonth;
  currentPatrimoineFilter = 'all';
  collapsedPoches = {};
  if (typeof minimalExpandedEnvelopes !== 'undefined' && minimalExpandedEnvelopes && minimalExpandedEnvelopes.clear) minimalExpandedEnvelopes.clear();
  if (typeof mobileActiveWalletCard !== 'undefined') mobileActiveWalletCard = 'all';
  saveState();
  updateHeaderProfileBadge();
  closeOnboardingModal();
  switchView('dashboard');
  if (typeof window.pfMultiBudgetRestorePrimary === 'function') window.pfMultiBudgetRestorePrimary(true);
  if (typeof window.pfSyncJuniorMode === 'function') window.pfSyncJuniorMode();
  showToast(`Bienvenue ${profilNom} ! Espace créé (ID : ${uid10}).`, 'success');
}

function openCatModal() {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  renderCategoriesModalLists();
  const modal = document.getElementById('cat-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeCatModal() {
  const modal = document.getElementById('cat-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  renderCurrentView();
}

function removeCategory(type, index) {
  const list = type === 'revenu' ? state.budget.categoriesRevenus : state.budget.categoriesDepenses;
  if (list[index] === 'Épargne') {
    showToast('La catégorie native Épargne est protégée.', 'error');
    return;
  }
  if (list.length <= 1) {
    showToast('Vous devez conserver au moins une catégorie.', 'error');
    return;
  }
  list.splice(index, 1);
  saveState();
  renderCategoriesModalLists();
  showToast('Catégorie supprimée');
}


// ============================================================================
// 10c. GESTION MULTI-UTILISATEURS, ID 10 CARACTÈRES & ÉDITION PROFIL (V6.2)
// ============================================================================

function updateHeaderProfileBadge() {
  const nameEl = document.getElementById('header-profile-name');
  const lockEl = document.getElementById('header-profile-lock');
  const displayName = (state && state.meta && (state.meta.prenom || state.meta.nom || state.meta.profilNom))
    ? formatDisplayFullName(state.meta)
    : 'Espace vierge';

  if (nameEl) {
    nameEl.textContent = displayName;
  }
  const hdrAv = document.getElementById('header-profile-avatar');
  if (hdrAv && typeof window.pfBuildAvatarHtml === 'function') {
    const metaRef = state && state.meta ? state.meta : {};
    if (metaRef.isFoyerView) {
      const fPhoto = metaRef.foyerAvatarPhoto || metaRef.avatarPhoto || '';
      hdrAv.innerHTML = fPhoto && fPhoto.startsWith('data:image/')
        ? `<img src="${fPhoto}" alt="Foyer" class="w-full h-full object-cover" />`
        : '<span class="text-sm leading-none">🏡</span>';
    } else if (metaRef.avatarPhoto && metaRef.avatarPhoto.startsWith('data:image/')) {
      hdrAv.innerHTML = `<img src="${metaRef.avatarPhoto}" alt="" class="w-full h-full object-cover" />`;
    } else {
      hdrAv.innerHTML = `<span class="text-sm leading-none">${window.pfGetProfileIcon(metaRef)}</span>`;
    }
  }
  if (lockEl) {
    const hasPwd = Boolean(state && state.meta && state.meta.password);
    lockEl.setAttribute('data-lucide', hasPwd ? 'lock' : 'unlock');
    lockEl.className = hasPwd ? 'w-3.5 h-3.5 text-emerald-500 ml-0.5' : 'w-3.5 h-3.5 text-amber-500 ml-0.5';
  }
  if (typeof syncMinimalDrawerUI === 'function') syncMinimalDrawerUI();
  lucide.createIcons();
}

function openProfilesModal() {
  renderProfilesList();
  const modal = document.getElementById('profiles-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  lucide.createIcons();
}

function closeProfilesModal() {
  const modal = document.getElementById('profiles-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function renderProfilesList() {
  const container = document.getElementById('profiles-list');
  const entries = Object.entries(profilesStore.profiles).filter(([, p]) => p && (!p.meta || !p.meta.isFoyerView));
  if (entries.length === 0) {
    container.innerHTML = '<p class="text-xs text-slate-400 text-center py-4">Aucun profil enregistré pour le moment.</p>';
    return;
  }
  container.innerHTML = entries.map(([id, prof]) => {
    const uid10 = isValidUserId10(prof.meta?.uid) ? prof.meta.uid : (isValidUserId10(id) ? id : generateUserId10());
    if (prof.meta) {
      prof.meta.uid = uid10;
      prof.meta.fileName = buildProfileFileName(uid10);
    }
    const isActive = uid10 === profilesStore.activeId;
    const name = formatDisplayFullName(prof.meta);
    const ageText = (prof.meta?.isJunior ? '🌱 Junior' + (prof.meta?.age ? ` · ${prof.meta.age} ans` : '') : (prof.meta?.age ? `${prof.meta.age} ans` : ''));
    const hasPwd = Boolean(prof.meta && prof.meta.password);
    return `
      <div class="p-3.5 rounded-xl border ${isActive ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-500/15' : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60'} flex items-center justify-between gap-2">
        <div class="flex items-center gap-3 min-w-0">
          ${typeof window.pfBuildAvatarHtml === 'function'
            ? window.pfBuildAvatarHtml(prof.meta, { sizeCls: 'w-10 h-10', textCls: 'text-lg', active: isActive })
            : `<span class="w-9 h-9 rounded-full ${isActive ? 'bg-gradient-to-br from-blue-600 to-violet-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200'} flex items-center justify-center font-bold text-xs shrink-0">${(name || 'PF').slice(0, 2).toUpperCase()}</span>`
          }
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-sm font-bold truncate">${name}</span>
              ${ageText ? `<span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">· ${ageText}</span>` : ''}
              ${isActive ? '<span class="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-blue-600 text-white">Actif</span>' : ''}
            </div>
            <div class="text-[11px] text-slate-400 flex items-center gap-1 flex-wrap">
              <i data-lucide="${hasPwd ? 'lock' : 'unlock'}" class="w-3 h-3 ${hasPwd ? 'text-emerald-500' : 'text-amber-500'}"></i>
              <span>${hasPwd ? 'Protégé' : 'Sans mot de passe'}</span>
              <span class="mx-0.5">·</span>
              <span class="font-mono text-[10px] text-indigo-500 dark:text-indigo-300">ID: ${uid10}</span>
            </div>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          ${!isActive ? `<button onclick="requestSwitchProfile('${uid10}')" class="px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition">Ouvrir</button>` : ''}
          ${entries.length > 1 ? `<button onclick="deleteProfile('${uid10}')" class="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg" title="Supprimer ce profil"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : ''}
        </div>
      </div>
    `;
  }).join('');
  lucide.createIcons();
}

function openEditProfileModal() {
  if ((typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive()) || (state && state.meta && state.meta.isFoyerView)) {
    if (typeof window.openFoyerConfigModal === 'function') window.openFoyerConfigModal();
    return;
  }
  if (!state || !state.meta || !(state.meta.prenom || state.meta.nom || state.meta.profilNom)) {
    openOnboardingModal(1);
    return;
  }
  if (!isValidUserId10(state.meta.uid)) {
    state.meta.uid = generateUserId10();
    state.meta.fileName = buildProfileFileName(state.meta.uid);
  }
  document.getElementById('edit-profile-id-label').textContent = `ID unique : ${state.meta.uid} (${state.meta.fileName})`;
  document.getElementById('ep-prenom').value = state.meta.prenom || '';
  document.getElementById('ep-nom').value = state.meta.nom || '';
  document.getElementById('ep-age').value = state.meta.age || '';
  const epJr = document.getElementById('ep-is-junior'); if (epJr) epJr.checked = Boolean(state.meta.isJunior);
  document.querySelectorAll('input[name="ep-gender"]').forEach(r => {
    r.checked = (r.value === (state.meta.gender || ''));
  });
  if (typeof window.pfSetPendingProfilePhoto === 'function') {
    window.pfSetPendingProfilePhoto('edit', state.meta);
  }
  const hasPwd = Boolean(state.meta.password);
  document.getElementById('ep-pwd-status').textContent = hasPwd ? 'Mot de passe : activé (modifiable)' : 'Mot de passe : non défini';

  const modal = document.getElementById('edit-profile-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => document.getElementById('ep-prenom').focus(), 40);
  lucide.createIcons();
}

function closeEditProfileModal() {
  const modal = document.getElementById('edit-profile-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

/**
 * Ouvre la popin Mot de passe :
 *   - mode 'verify' : vérifie le mot de passe avant de basculer sur un profil protégé
 *   - mode 'set'    : premier renseignement -> double vérification obligatoire
 *   - mode 'edit'   : modification d'un mot de passe existant (vérifie l'ancien si présent + double saisie du nouveau, ou effacement si vide)
 */
function openPasswordModal({ mode, profileId, onSuccess }) {
  pendingPwdAction = { mode, profileId, onSuccess };
  const prof = profilesStore.profiles[profileId] || state;
  const name = formatDisplayFullName(prof && prof.meta);

  const titleEl = document.getElementById('pwd-modal-title');
  const subEl = document.getElementById('pwd-modal-subtitle');
  const labelEl = document.getElementById('pwd-input-label');
  const curWrap = document.getElementById('pwd-current-wrap');
  const curInput = document.getElementById('pwd-current-input');
  const inputEl = document.getElementById('pwd-input');
  const confirmWrap = document.getElementById('pwd-confirm-wrap');
  const confirmLabel = document.getElementById('pwd-confirm-label');
  const confirmInput = document.getElementById('pwd-confirm-input');
  const errEl = document.getElementById('pwd-error-msg');
  const skipBtn = document.getElementById('btn-pwd-skip');
  const submitBtn = document.getElementById('btn-pwd-submit');

  curInput.value = '';
  inputEl.value = '';
  confirmInput.value = '';
  errEl.classList.add('hidden');
  errEl.textContent = '';

  if (mode === 'verify') {
    titleEl.textContent = `Accéder à ${name}`;
    subEl.textContent = 'Ce profil est protégé par mot de passe.';
    labelEl.textContent = 'Mot de passe du profil';
    curWrap.classList.add('hidden');
    confirmWrap.classList.add('hidden');
    submitBtn.textContent = 'Déverrouiller';
    skipBtn.classList.add('hidden');
  } else if (mode === 'edit') {
    const alreadyHasPwd = Boolean(prof && prof.meta && prof.meta.password);
    titleEl.textContent = `Mot de passe · ${name}`;
    subEl.textContent = alreadyHasPwd
      ? 'Saisissez le mot de passe actuel puis confirmez le nouveau (laissez vide pour retirer).'
      : 'Définissez un mot de passe avec double vérification.';
    curWrap.classList.toggle('hidden', !alreadyHasPwd);
    labelEl.textContent = 'Nouveau mot de passe';
    confirmWrap.classList.remove('hidden');
    confirmLabel.textContent = 'Confirmer le nouveau mot de passe';
    submitBtn.textContent = 'Mettre à jour';
    skipBtn.classList.add('hidden');
  } else {
    titleEl.textContent = `Protéger « ${name} »`;
    subEl.textContent = 'Premier renseignement : saisissez le mot de passe deux fois.';
    curWrap.classList.add('hidden');
    labelEl.textContent = 'Mot de passe';
    confirmWrap.classList.remove('hidden');
    confirmLabel.textContent = 'Confirmer le mot de passe';
    submitBtn.textContent = 'Enregistrer';
    skipBtn.classList.remove('hidden');
  }

  const modal = document.getElementById('password-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => {
    if (!curWrap.classList.contains('hidden')) curInput.focus();
    else inputEl.focus();
  }, 50);
  lucide.createIcons();
}

function closePasswordModal() {
  const modal = document.getElementById('password-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  pendingPwdAction = null;
}

function requestSwitchProfile(targetId) {
  const target = profilesStore.profiles[targetId];
  if (!target) return;
  closeProfilesModal();

  const hasPwd = Boolean(target.meta && target.meta.password);
  if (hasPwd) {
    openPasswordModal({
      mode: 'verify',
      profileId: targetId,
      onSuccess: () => activateProfile(targetId)
    });
  } else {
    activateProfile(targetId);
  }
}

function activateProfile(targetId) {
  if (typeof window.pfFoyerExitSilent === 'function') window.pfFoyerExitSilent();
  const target = profilesStore.profiles[targetId];
  if (!target) return;
  const normalized = normalizeProfileData(target, false);
  const uid10 = normalized.meta.uid;
  profilesStore.activeId = uid10;
  profilesStore.profiles[uid10] = normalized;
  state = normalized;
  saveState();
  applyTheme(state.meta.theme || 'dark');
  applyComplexityMode(resolveProfileUiMode(state.meta));
  applyPrivacyMode(Boolean(state.meta.privacyMode));
  updateHeaderProfileBadge();
  updateDiskSyncUI();
  if (typeof window.pfGDriveUpdateUI === 'function') window.pfGDriveUpdateUI();
  if (typeof window.pfFoyerUpdateUI === 'function') window.pfFoyerUpdateUI();
  currentPatrimoineFilter = 'all';
  collapsedPoches = {};
  if (typeof minimalExpandedEnvelopes !== 'undefined' && minimalExpandedEnvelopes && minimalExpandedEnvelopes.clear) minimalExpandedEnvelopes.clear();
  if (typeof mobileActiveWalletCard !== 'undefined') mobileActiveWalletCard = 'all';
  if (typeof window.pfSyncJuniorMode === 'function') window.pfSyncJuniorMode();
  switchView('dashboard');
  showToast(`Profil actif : ${formatDisplayFullName(state.meta)}`, 'success');
}

function deleteProfile(profileId) {
  const keys = Object.keys(profilesStore.profiles);
  if (keys.length <= 1) {
    showToast('Impossible de supprimer le dernier profil.', 'error');
    return;
  }
  const profObj = profilesStore.profiles[profileId];
  const name = formatDisplayFullName(profObj?.meta);
  const fileName = profObj?.meta?.fileName;
  if (!confirm(`Supprimer définitivement le profil "${name}"${diskDirHandle && fileName ? ` (et son fichier ${fileName})` : ''} ?`)) return;
  delete profilesStore.profiles[profileId];
  if (diskDirHandle && fileName) {
    deleteProfileFromDisk(fileName);
  }
  if (profilesStore.activeId === profileId) {
    const nextId = Object.keys(profilesStore.profiles)[0];
    profilesStore.activeId = nextId;
    state = normalizeProfileData(profilesStore.profiles[nextId], false);
  }
  saveState();
  updateHeaderProfileBadge();
  renderProfilesList();
  renderCurrentView();
  showToast(`Profil "${name}" supprimé`);
}

// ============================================================================
// 10d. MODE DÉMO AUTO-PILOTÉE ADAPTATIVE PAR MODE (V10.5.1)
//      - Minimaliste : présentation succincte (5 étapes)
//      - Simplifié   : présentation complète & fournie (8 étapes)
//      - Expert      : présentation ultra détaillée (12 étapes)
// ============================================================================

function buildDemoSandboxData() {
  const demo = structuredClone(DEFAULT_DATA);
  const curMonth = getCurrentMonthStr();
  const [cy, cm] = curMonth.split('-').map(Number);
  const shiftM = delta => {
    const d = new Date(cy, cm - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };
  const m1 = shiftM(-1);
  const m2 = shiftM(-2);
  const m3 = shiftM(-3);
  const m4 = shiftM(-4);
  const m5 = shiftM(-5);

  demo.meta.prenom = 'Alex';
  demo.meta.nom = 'Martin';
  demo.meta.profilNom = 'Alex Martin (Démo)';
  demo.meta.password = '';
  demo.meta.fileName = 'demo-alex-martin.json';
  demo.meta.privacyMode = false;
  demo.meta.soundEnabled = state?.meta?.soundEnabled !== false;
  demo.meta.derniereSyncMarche = new Date().toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  demo.patrimoine.compte_courant.actifs = [
    { id: 101, nom: 'Compte courant principal', ticker: '', isin: '', positions: 1, investi: 2350, actuel: 2350, syncWithBudget: true },
    { id: 102, nom: 'Compte joint', ticker: '', isin: '', positions: 1, investi: 950, actuel: 950 }
  ];
  demo.patrimoine.livrets.actifs = [
    { id: 201, nom: 'Livret A', ticker: '', isin: '', positions: 1, investi: 12000, actuel: 12420, tauxAttendu: 2.5 },
    { id: 202, nom: 'LDDS', ticker: '', isin: '', positions: 1, investi: 6000, actuel: 6210, tauxAttendu: 2.5 }
  ];
  demo.patrimoine.assurance_vie.actifs = [
    { id: 251, nom: 'Fonds Euros Sécurité', ticker: '', isin: '', positions: 1, investi: 7500, actuel: 7920, supportType: 'fonds_euros', tauxAttendu: 3.1 },
    { id: 252, nom: 'UC MSCI World', ticker: '', isin: '', positions: 1, investi: 4000, actuel: 4680, supportType: 'uc', tauxAttendu: 7.0 }
  ];
  demo.patrimoine.pea.actifs = [
    { id: 301, nom: 'ETF MSCI World (WPEA)', ticker: 'WPEA.PA', isin: 'IE0002XZSHO1', positions: 2600, investi: 13800, actuel: 16450, lastSyncStatus: 'ok' },
    { id: 302, nom: 'ETF S&P 500 (ESE)', ticker: 'ESE.PA', isin: 'FR0011550185', positions: 380, investi: 8900, actuel: 10400, lastSyncStatus: 'ok' }
  ];
  demo.patrimoine.cto.actifs = [
    { id: 401, nom: 'ETF Tech US (QDVE)', ticker: 'QDVE.DE', isin: 'IE00B3WJKG14', positions: 320, investi: 8200, actuel: 9650, lastSyncStatus: 'ok' },
    { id: 402, nom: 'Air Liquide', ticker: 'AI.PA', isin: 'FR0000120073', positions: 25, investi: 3900, actuel: 4380, lastSyncStatus: 'ok' }
  ];
  demo.patrimoine.crypto.actifs = [
    { id: 501, nom: 'Bitcoin', ticker: 'BTC', coingeckoId: 'bitcoin', isin: '', positions: 0.055, investi: 3400, actuel: 4620, lastSyncStatus: 'ok' },
    { id: 502, nom: 'Ethereum', ticker: 'ETH', coingeckoId: 'ethereum', isin: '', positions: 0.65, investi: 1650, actuel: 1980, lastSyncStatus: 'ok' }
  ];
  demo.patrimoine.crowdlending.actifs = [
    { id: 601, nom: 'Portefeuille Immo P2P', ticker: '', isin: '', positions: 1, investi: 5500, actuel: 6180, tauxAttendu: 10 }
  ];
  demo.patrimoine.obligations.actifs = [
    { id: 701, nom: 'Obligations Corporate 2029', ticker: '', isin: '', positions: 1, investi: 3000, actuel: 3240, tauxAttendu: 4.8 }
  ];

  demo.historiquePatrimoine = [
    { date: `${m5}-01`, total: 74200 },
    { date: `${m4}-01`, total: 77500 },
    { date: `${m3}-01`, total: 80100 },
    { date: `${m2}-01`, total: 83400 },
    { date: `${m1}-01`, total: 86200 },
    { date: `${curMonth}-01`, total: 89430 }
  ];

  demo.budget.soldesDebutMois = {
    [m3]: 1420,
    [m2]: 1580,
    [m1]: 1610,
    [curMonth]: 1650
  };
  const monthCaps = {
    revenus: { 'Salaire': 3200, 'Cash-flow immo': 260, 'Crowdlending': 90, 'Dividendes / Primes': 150 },
    depenses: { 'Loyer & Charges': 890, 'Courses': 380, 'Abonnements': 85, 'Transport': 110, 'Loisirs & Sorties': 180, 'Shopping': 140, 'Santé': 65 },
    epargne: 1100
  };
  demo.budget.attendusMensuels = {
    [m3]: structuredClone(monthCaps),
    [m2]: structuredClone(monthCaps),
    [m1]: structuredClone(monthCaps),
    [curMonth]: structuredClone(monthCaps)
  };
  demo.budget.sousChargesMensuelles = {
    [`${curMonth}::depense::Abonnements`]: {
      items: [
        { label: 'Fibre & Mobile', amount: 42 },
        { label: 'Streaming & Musique', amount: 23 },
        { label: 'Cloud & Apps', amount: 12 }
      ],
      marge: 8
    },
    [`${curMonth}::depense::Loyer & Charges`]: {
      items: [
        { label: 'Loyer principal', amount: 760 },
        { label: 'Électricité & Eau', amount: 95 },
        { label: 'Assurance habitation', amount: 25 }
      ],
      marge: 10
    }
  };
  demo.budget.plafondsDepenses = {
    'Épargne': 1100,
    'Loyer & Charges': 890,
    'Courses': 380,
    'Abonnements': 85,
    'Transport': 110,
    'Loisirs & Sorties': 180,
    'Shopping': 140,
    'Santé': 65
  };
  demo.budget.transactions = [
    // Mois précédents (pour Bilan 12 mois & Arbre 3D)
    { id: 9101, date: `${m3}-01`, type: 'revenu', categorie: 'Salaire', montant: 3200, note: 'Salaire mensuel', isPassive: false },
    { id: 9102, date: `${m3}-04`, type: 'revenu', categorie: 'Cash-flow immo', montant: 260, note: 'Loyers nets', isPassive: true },
    { id: 9103, date: `${m3}-05`, type: 'depense', categorie: 'Loyer & Charges', montant: 880, note: 'Loyer', depenseTag: 'fixe' },
    { id: 9104, date: `${m3}-12`, type: 'depense', categorie: 'Courses', montant: 355, note: 'Courses', depenseTag: 'variable' },
    { id: 9105, date: `${m3}-06`, type: 'epargne', categorie: 'Épargne', montant: 1050, note: 'DCA PEA + Livret' },

    { id: 9201, date: `${m2}-01`, type: 'revenu', categorie: 'Salaire', montant: 3200, note: 'Salaire mensuel', isPassive: false },
    { id: 9202, date: `${m2}-05`, type: 'revenu', categorie: 'Crowdlending', montant: 95, note: 'Intérêts mensuels', isPassive: true },
    { id: 9203, date: `${m2}-05`, type: 'depense', categorie: 'Loyer & Charges', montant: 890, note: 'Loyer', depenseTag: 'fixe' },
    { id: 9204, date: `${m2}-15`, type: 'depense', categorie: 'Courses', montant: 360, note: 'Courses', depenseTag: 'variable' },
    { id: 9205, date: `${m2}-06`, type: 'epargne', categorie: 'Épargne', montant: 1120, note: 'DCA mensuel' },

    { id: 9301, date: `${m1}-01`, type: 'revenu', categorie: 'Salaire', montant: 3200, note: 'Salaire mensuel', isPassive: false },
    { id: 9302, date: `${m1}-05`, type: 'revenu', categorie: 'Cash-flow immo', montant: 260, note: 'Loyers nets', isPassive: true },
    { id: 9303, date: `${m1}-04`, type: 'depense', categorie: 'Loyer & Charges', montant: 890, note: 'Loyer & charges', depenseTag: 'fixe' },
    { id: 9304, date: `${m1}-14`, type: 'depense', categorie: 'Courses', montant: 342, note: 'Courses', depenseTag: 'variable' },
    { id: 9305, date: `${m1}-06`, type: 'epargne', categorie: 'Épargne', montant: 1150, note: 'Virement PEA + AV' },

    // Mois courant
    { id: 9001, date: `${curMonth}-01`, type: 'revenu', categorie: 'Salaire', montant: 3200, note: 'Salaire mensuel', isPassive: false },
    { id: 9002, date: `${curMonth}-04`, type: 'revenu', categorie: 'Cash-flow immo', montant: 260, note: 'Quote-part loyers nette', isPassive: true },
    { id: 9003, date: `${curMonth}-06`, type: 'revenu', categorie: 'Crowdlending', montant: 92, note: 'Intérêts P2P', isPassive: true },
    { id: 9004, date: `${curMonth}-02`, type: 'depense', categorie: 'Loyer & Charges', montant: 890, note: 'Loyer & charges', depenseTag: 'fixe' },
    { id: 9005, date: `${curMonth}-05`, type: 'depense', categorie: 'Courses', montant: 185, note: 'Supermarché & primeur', depenseTag: 'variable' },
    { id: 9006, date: `${curMonth}-11`, type: 'depense', categorie: 'Courses', montant: 128, note: 'Marché bio', depenseTag: 'variable' },
    { id: 9007, date: `${curMonth}-08`, type: 'depense', categorie: 'Abonnements', montant: 74, note: 'Fibre, mobile & streaming', depenseTag: 'fixe' },
    { id: 9008, date: `${curMonth}-09`, type: 'depense', categorie: 'Transport', montant: 82, note: 'Carburant & péage', depenseTag: 'variable' },
    { id: 9009, date: `${curMonth}-12`, type: 'depense', categorie: 'Loisirs & Sorties', montant: 135, note: 'Restaurant & cinéma', depenseTag: 'variable' },
    { id: 9010, date: `${curMonth}-06`, type: 'epargne', categorie: 'Épargne', montant: 1200, note: 'DCA PEA + Assurance-Vie' }
  ];

  demo.immobilier = [
    {
      id: 'immo_demo_1',
      nom: 'Colocation T3 — Centre-Ville',
      surface: 72,
      prixAchat: 138000,
      valeurActuelle: 146000,
      isCoprop: true,
      quotePartPct: 50,
      coProprietaire: 'Co-investisseur',
      apportPersonnel: 16000,
      apportGlobal: 32000,
      apportCoProprietaire: 16000,
      fraisNotaire: 11200,
      fraisGarantie: 1500,
      fraisDossier: 800,
      autresFrais: 0,
      loyers: [
        { locataire: 'Chambre 1', montant: 530 },
        { locataire: 'Chambre 2', montant: 530 }
      ],
      charges: { coproMensuel: 165, impotsLocauxAnnuel: 1150, chargesAnnexesMensuel: 65, assuranceEmprunteurMensuel: 24 },
      credit: { banque: 'Banque Démo', numeroPret: 'DEMO-01', montantEmprunte: 119000, capitalAmortir: 119000, tauxAnnuel: 3.25, dureeMois: 240, mensualite: 675, dateDebutAmort: '2024-06' }
    },
    {
      id: 'immo_demo_2',
      nom: 'Studio Étudiant — Quartier Fac',
      surface: 24,
      prixAchat: 72000,
      valeurActuelle: 76500,
      isCoprop: false,
      quotePartPct: 100,
      coProprietaire: '',
      apportPersonnel: 9000,
      apportGlobal: 9000,
      apportCoProprietaire: 0,
      fraisNotaire: 6100,
      fraisGarantie: 900,
      fraisDossier: 500,
      autresFrais: 0,
      loyers: [{ locataire: 'Étudiant', montant: 495 }],
      charges: { coproMensuel: 65, impotsLocauxAnnuel: 580, chargesAnnexesMensuel: 30, assuranceEmprunteurMensuel: 14 },
      credit: { banque: 'Banque Démo', numeroPret: 'DEMO-02', montantEmprunte: 70500, capitalAmortir: 70500, tauxAnnuel: 3.45, dureeMois: 240, mensualite: 407, dateDebutAmort: '2025-02' }
    }
  ];

  demo.objectifs = [
    { id: 'd_obj_1', nom: 'Matelas de sécurité (6 mois)', type: 'matelas_mois', cible: 6, enveloppes: ['livrets'] },
    { id: 'd_obj_2', nom: 'Cap des 100 000 € financier', type: 'enveloppes', cible: 100000, metric: 'valeur', enveloppes: ['livrets', 'pea', 'cto', 'crypto', 'assurance_vie', 'crowdlending', 'obligations'] },
    { id: 'd_obj_3', nom: 'Revenus passifs 400 €/mois', type: 'revenus_passifs_eur', cible: 400 }
  ];
  demo.quartier = {
    placements: [
      { id: 'dq_1', itemId: 'villa', slotId: 'hill_2', rotation: 0, paidPrice: 1250000, boughtAt: getLocalTodayStr() },
      { id: 'dq_2', itemId: 'maison', slotId: 'land_2', rotation: 0, paidPrice: 320000, boughtAt: getLocalTodayStr() },
      { id: 'dq_3', itemId: 'supercar_ferrari', slotId: 'car_2', rotation: 0, paidPrice: 280000, boughtAt: getLocalTodayStr() },
      { id: 'dq_4', itemId: 'voilier', slotId: 'water_2', rotation: 0, paidPrice: 250000, boughtAt: getLocalTodayStr() },
      { id: 'dq_5', itemId: 'parc', slotId: 'land_3', rotation: 0, paidPrice: 35000, boughtAt: getLocalTodayStr() }
    ],
    claimedBonuses: {},
    claimedStreaks: [],
    claimedQuests: {},
    claimedBadges: {},
    claimedNoSpend: {},
    claimedNpcQuests: {},
    unlockedZones: [],
    difficulty: 'easy',
    totalSpent: 2135000,
    totalSold: 0,
    history: []
  };
  return demo;
}

function clearDemoSubTimers() {
  demoStepSubTimers.forEach(id => clearTimeout(id));
  demoStepSubTimers = [];
  document.querySelectorAll('.demo-spotlight').forEach(el => el.classList.remove('demo-spotlight'));
}

function setDemoHudTopPosition(atTop = false) {
  const hud = document.getElementById('demo-autopilot-hud');
  if (!hud) return;
  hud.classList.toggle('demo-hud-top', Boolean(atTop));
}

function closeAllDemoOverlays() {
  if (typeof closeMinimalTxSheet === 'function') closeMinimalTxSheet();
  if (typeof closeMinimalDrawer === 'function') closeMinimalDrawer();
  if (typeof closeTxModal === 'function') closeTxModal();
  if (typeof closeSubchargesModal === 'function') closeSubchargesModal();
  if (typeof closePdfChoiceModal === 'function') closePdfChoiceModal();
  if (typeof closeCatModal === 'function') closeCatModal();
  setDemoHudTopPosition(false);
}

function spotlightDemoElement(selector, scrollOffsetPx = 180) {
  document.querySelectorAll('.demo-spotlight').forEach(el => el.classList.remove('demo-spotlight'));
  if (!selector) return;
  const el = document.querySelector(selector);
  if (el && el.offsetParent !== null) {
    el.classList.add('demo-spotlight');
    const rect = el.getBoundingClientRect();
    const targetY = window.scrollY + rect.top - 120 + scrollOffsetPx;
    window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
  }
}

const DEMO_MODE_LABELS = {
  minimal: { short: 'Consultation', tag: 'Démo Consultation · Express', nextMode: 'simplified', nextLabel: 'Découvrir le mode Gestion →' },
  simplified: { short: 'Gestion', tag: 'Démo Gestion · Mobile Complet', nextMode: 'expert', nextLabel: 'Découvrir le mode Expertise →' },
  expert: { short: 'Expertise', tag: 'Démo Expertise · Complète', nextMode: 'minimal', nextLabel: 'Découvrir le mode Consultation →' }
};

function getDemoStepsForMode(mode) {
  // --------------------------------------------------------------------------
  // 1. PARCOURS MINIMALISTE — SUCCINCT (5 étapes · ~34 s)
  // --------------------------------------------------------------------------
  if (mode === 'minimal') {
    return [
      {
        badge: '1 · Accueil zen',
        title: 'L’essentiel de vos finances en un coup d’œil',
        sub: 'Patrimoine total en tête, grille 2×2 Attendu / Réalisé du mois et accès direct à vos dernières opérations.',
        duration: 6200,
        run: () => {
          closeAllDemoOverlays();
          applyMinimalVisualTheme('dark');
          applyPrivacyMode(false);
          switchView('dashboard');
          demoStepSubTimers.push(setTimeout(() => spotlightDemoElement('#minimal-dashboard-shell .min-hero-card', 0), 250));
          demoStepSubTimers.push(setTimeout(() => window.scrollTo({ top: 180, behavior: 'smooth' }), 3100));
        }
      },
      {
        badge: '2 · Saisie express',
        title: 'Ajoutez une dépense en 3 secondes au pouce',
        sub: 'Le tiroir tactile glisse par le bas : type, montant au pavé numérique, catégorie en 1 tap et note rapide.',
        duration: 7800,
        actionHint: 'Saisie Bottom Sheet : 42,50 € · Courses · Marché de quartier',
        run: () => {
          closeAllDemoOverlays();
          switchView('dashboard');
          setDemoHudTopPosition(true);
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof openMinimalTxSheet === 'function') openMinimalTxSheet('depense');
          }, 500));
          demoStepSubTimers.push(setTimeout(() => {
            const amt = document.getElementById('min-sheet-amount');
            if (amt) amt.value = '42.50';
          }, 1900));
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof selectMinimalSheetCategory === 'function') selectMinimalSheetCategory(encodeURIComponent('Courses'));
          }, 3300));
          demoStepSubTimers.push(setTimeout(() => {
            const note = document.getElementById('min-sheet-note');
            if (note) note.value = 'Marché de quartier';
          }, 4700));
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof closeMinimalTxSheet === 'function') closeMinimalTxSheet();
            setDemoHudTopPosition(false);
          }, 6800));
        }
      },
      {
        badge: '3 · Budget quotidien',
        title: 'Postes repliables, zéro bruit & Journal filtrable',
        sub: 'Chaque catégorie se déplie en accordéon pour inspecter le détail. Seule une alerte de découvert peut apparaître.',
        duration: 6800,
        run: () => {
          closeAllDemoOverlays();
          if (typeof minimalOpenCats !== 'undefined') minimalOpenCats.clear();
          if (typeof minimalJournalFilter !== 'undefined') minimalJournalFilter = 'all';
          switchView('budget');
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof toggleMinimalCategory === 'function') toggleMinimalCategory(encodeURIComponent('Courses'));
            window.scrollTo({ top: 340, behavior: 'smooth' });
          }, 1800));
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof setMinimalJournalFilter === 'function') setMinimalJournalFilter('depense');
            window.scrollTo({ top: 560, behavior: 'smooth' });
          }, 4400));
        }
      },
      {
        badge: '4 · Patrimoine serein',
        title: 'Consultation pure & cours actualisés en 1 tap',
        sub: 'Enveloppes repliées au démarrage, zéro bouton de suppression : consultez vos comptes sans risque de fausse manip.',
        duration: 6500,
        run: () => {
          closeAllDemoOverlays();
          if (typeof minimalExpandedEnvelopes !== 'undefined') minimalExpandedEnvelopes.clear();
          switchView('patrimoine');
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof toggleMinimalEnvelope === 'function') toggleMinimalEnvelope('pea');
          }, 2400));
          demoStepSubTimers.push(setTimeout(() => window.scrollTo({ top: 180, behavior: 'smooth' }), 3600));
        }
      },
      {
        badge: '5 · 3 Thèmes & Discrétion',
        title: 'Obscur, Lagoon, Girly & Mode Confidentialité',
        sub: 'Le menu ≡ réunit profil, dossier data/, 3 modes et 3 thèmes épurés. Floutez vos montants d’un tap sur l’œil.',
        duration: 7500,
        actionHint: 'Ambiances Consultation : Obscur → Lagoon → Girly · Confidentialité',
        run: () => {
          closeAllDemoOverlays();
          switchView('dashboard');
          applyMinimalVisualTheme('dark');
          demoStepSubTimers.push(setTimeout(() => applyMinimalVisualTheme('lagoon'), 1500));
          demoStepSubTimers.push(setTimeout(() => applyMinimalVisualTheme('girly'), 3100));
          demoStepSubTimers.push(setTimeout(() => applyPrivacyMode(true), 4800));
          demoStepSubTimers.push(setTimeout(() => applyPrivacyMode(false), 6400));
        }
      }
    ];
  }

  // --------------------------------------------------------------------------
  // 2. PARCOURS SIMPLIFIÉ — COMPLET & FOURNI (8 étapes · ~64 s)
  // --------------------------------------------------------------------------
  if (mode === 'simplified') {
    return [
      {
        badge: '1 · Accueil & Objectifs',
        title: 'Votre cockpit mobile complet avec Brut / Net & Objectifs',
        sub: 'Patrimoine global unifié, grille 2×2 du mois, accès directs 3D et suivi de vos objectifs avec estimation d’échéance.',
        duration: 7500,
        run: () => {
          closeAllDemoOverlays();
          applyTheme('dark');
          applyPrivacyMode(false);
          dashboardPatrimoineMode = 'brut';
          switchView('dashboard');
          demoStepSubTimers.push(setTimeout(() => toggleMobilePatrimoineMode(), 2100));
          demoStepSubTimers.push(setTimeout(() => {
            toggleMobilePatrimoineMode();
            window.scrollTo({ top: 360, behavior: 'smooth' });
          }, 4500));
        }
      },
      {
        badge: '2 · Saisie Bottom Sheet',
        title: 'Saisissez ou modifiez vos opérations au pouce',
        sub: 'La feuille tactile glisse par le bas : choisissez Dépense, Revenu ou Épargne, tapez le montant et la catégorie en 1 tap.',
        duration: 8000,
        actionHint: 'Saisie tactile : 85 € · Loisirs & Sorties · Dîner entre amis',
        run: () => {
          closeAllDemoOverlays();
          switchView('dashboard');
          setDemoHudTopPosition(true);
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof openMinimalTxSheet === 'function') openMinimalTxSheet('depense');
          }, 500));
          demoStepSubTimers.push(setTimeout(() => {
            const amt = document.getElementById('min-sheet-amount');
            if (amt) amt.value = '85';
          }, 2000));
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof selectMinimalSheetCategory === 'function') selectMinimalSheetCategory(encodeURIComponent('Loisirs & Sorties'));
          }, 3400));
          demoStepSubTimers.push(setTimeout(() => {
            const note = document.getElementById('min-sheet-note');
            if (note) note.value = 'Dîner entre amis';
          }, 4800));
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof closeMinimalTxSheet === 'function') closeMinimalTxSheet();
            setDemoHudTopPosition(false);
          }, 7000));
        }
      },
      {
        badge: '3 · Budget, 🧮 & 12 mois',
        title: 'Postes repliables, calculatrice sous-charges & Bilan 12 mois',
        sub: 'Dépliez un poste pour détailler vos sous-charges (🧮), dupliquez le mois précédent ou consultez l’année entière.',
        duration: 8200,
        actionHint: 'Ouverture d’un poste + bascule vers le Bilan 12 mois',
        run: () => {
          closeAllDemoOverlays();
          budgetViewMode = 'month';
          if (typeof minimalOpenCats !== 'undefined') minimalOpenCats.clear();
          switchView('budget');
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof toggleMinimalCategory === 'function') toggleMinimalCategory(encodeURIComponent('Abonnements'));
            window.scrollTo({ top: 360, behavior: 'smooth' });
          }, 1700));
          demoStepSubTimers.push(setTimeout(() => {
            setBudgetViewMode('year');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }, 4600));
          demoStepSubTimers.push(setTimeout(() => setBudgetViewMode('month'), 7400));
        }
      },
      {
        badge: '4 · Portefeuille & Cartes',
        title: 'Glissez entre Portefeuille Global et Cartes Bancaires',
        sub: 'Chaque enveloppe (Livrets, PEA, CTO, Crypto…) dispose de sa carte dédiée qui filtre instantanément vos actifs.',
        duration: 7800,
        actionHint: 'Carrousel : Portefeuille Global → PEA → CryptoMonnaies',
        run: () => {
          closeAllDemoOverlays();
          if (typeof mobileActiveWalletCard !== 'undefined') mobileActiveWalletCard = 'all';
          switchView('patrimoine');
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof selectMobileWalletCard === 'function') selectMobileWalletCard('pea', true);
          }, 2200));
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof selectMobileWalletCard === 'function') selectMobileWalletCard('crypto', true);
          }, 5000));
        }
      },
      {
        badge: '5 · Petite Maison Immo',
        title: 'Pilotez tout votre immobilier depuis la carte Maison',
        sub: 'Sans ajouter de 6e onglet : suivez valeur, dette, loyers, cash-flow, basculez Ma part / 100 % et gérez vos biens.',
        duration: 7600,
        actionHint: 'Carte Maison Immo · Bascule Ma part ↔ 100 %',
        run: () => {
          closeAllDemoOverlays();
          immoScope = 'part';
          if (currentView !== 'patrimoine') switchView('patrimoine');
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof selectMobileWalletCard === 'function') selectMobileWalletCard('immo', true);
          }, 400));
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof toggleMobileImmoScope === 'function') toggleMobileImmoScope();
            window.scrollTo({ top: 180, behavior: 'smooth' });
          }, 3200));
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof toggleMobileImmoScope === 'function') toggleMobileImmoScope();
          }, 5800));
        }
      },
      {
        badge: '6 · Univers 3D & Graphiques',
        title: '6 scènes 3D interactives en mode Focus + Graphiques',
        sub: 'Explorez Arbre de l’Épargne, Système Solaire, Vases, Sommet, Balance et Neige — ou passez aux graphiques classiques.',
        duration: 8500,
        actionHint: 'Focus 3D : 🌳 Arbre → 🪐 Solaire → 🏔️ Sommet → 📊 Graphiques',
        run: () => {
          closeAllDemoOverlays();
          switchView('analyses');
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof window.setAnalysesViewMode === 'function') window.setAnalysesViewMode('ludic', true);
            if (typeof window.scrollToAnalyses3DCard === 'function') window.scrollToAnalyses3DCard('an3d-card-tree');
          }, 300));
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof window.scrollToAnalyses3DCard === 'function') window.scrollToAnalyses3DCard('an3d-card-solar');
          }, 2600));
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof window.scrollToAnalyses3DCard === 'function') window.scrollToAnalyses3DCard('an3d-card-summit');
          }, 4800));
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof window.setAnalysesViewMode === 'function') window.setAnalysesViewMode('classic', true);
          }, 6800));
        }
      },
      {
        badge: '7 · Quartier 3D & Balade',
        title: 'Votre patrimoine devient une ville côtière 3D vivante',
        sub: 'Construisez votre quartier en mode Architecte avec vos Patri€uros, puis promenez-vous en Balade 3D.',
        duration: 8000,
        actionHint: 'Vue Architecte → Passage en Balade 3D sur la promenade',
        run: () => {
          closeAllDemoOverlays();
          switchView('quartier');
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof window.quartierSetMode === 'function') window.quartierSetMode('architect');
          }, 500));
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof window.quartierSetMode === 'function') window.quartierSetMode('walk');
          }, 3800));
          demoStepSubTimers.push(setTimeout(() => {
            if (typeof window.quartierSetMode === 'function') window.quartierSetMode('architect');
          }, 7200));
        }
      },
      {
        badge: '8 · 5 Thèmes & Disque data/',
        title: '5 ambiances visuelles, sauvegarde locale & confidentialité',
        sub: 'Glissez entre Obscur, Lagoon, Girly, Jungle et Fête Foraine dans le menu ≡, liez votre dossier data/ et floutez l’écran.',
        duration: 9200,
        actionHint: '5 thèmes : Obscur → Lagoon → Girly → Jungle → Fête Foraine',
        run: () => {
          closeAllDemoOverlays();
          if (typeof window.quartierSetMode === 'function') window.quartierSetMode('architect');
          switchView('dashboard');
          applyTheme('dark');
          demoStepSubTimers.push(setTimeout(() => { applyTheme('lagoon'); renderCurrentView(); }, 1400));
          demoStepSubTimers.push(setTimeout(() => { applyTheme('girly'); renderCurrentView(); }, 2800));
          demoStepSubTimers.push(setTimeout(() => { applyTheme('jungle'); renderCurrentView(); }, 4200));
          demoStepSubTimers.push(setTimeout(() => { applyTheme('fairground'); renderCurrentView(); }, 5600));
          demoStepSubTimers.push(setTimeout(() => applyPrivacyMode(true), 7000));
          demoStepSubTimers.push(setTimeout(() => applyPrivacyMode(false), 8400));
        }
      }
    ];
  }

  // --------------------------------------------------------------------------
  // 3. PARCOURS EXPERT — ULTRA DÉTAILLÉ (12 étapes · ~96 s)
  // --------------------------------------------------------------------------
  return [
    {
      badge: '1 · Pilotage Global',
      title: 'Vue d’ensemble complète : Brut / Net, Immo & Compte courant',
      sub: 'Pilotez votre patrimoine financier et immobilier avec bascules instantanées Brut vs Net, Avec vs Sans Immo et Compte courant.',
      duration: 7800,
      run: () => {
        closeAllDemoOverlays();
        applyTheme('dark');
        applyPrivacyMode(false);
        dashboardPatrimoineMode = 'brut';
        dashboardIncludeImmo = true;
        switchView('dashboard');
        spotlightDemoElement('#kpi-total-patrimoine', 120);
        demoStepSubTimers.push(setTimeout(() => setDashboardPatrimoineMode('net'), 2000));
        demoStepSubTimers.push(setTimeout(() => setDashboardIncludeImmo(false), 4200));
        demoStepSubTimers.push(setTimeout(() => {
          setDashboardIncludeImmo(true);
          setDashboardPatrimoineMode('brut');
        }, 6200));
      }
    },
    {
      badge: '2 · Courbe, Treemap & Caps',
      title: 'Échelle temporelle réelle, Treemap, Objectifs & Passifs',
      sub: 'Zoomez sur votre historique, explorez la cartographie par enveloppes, vos objectifs chiffrés avec ETA et la couverture passive.',
      duration: 7600,
      run: () => {
        closeAllDemoOverlays();
        switchView('dashboard');
        spotlightDemoElement('#chart-evolution', 180);
        demoStepSubTimers.push(setTimeout(() => spotlightDemoElement('#dashboard-goals-list', 160), 3800));
      }
    },
    {
      badge: '3 · Patrimoine Multi-Enveloppes',
      title: 'PRU, quantités, jalons fiscaux & cours temps réel',
      sub: 'Toutes vos enveloppes (CC, Livrets, Assurance-Vie, PEA, CTO, Crypto…) avec rendement visé, tri multi-colonnes et synchro live.',
      duration: 7800,
      run: () => {
        closeAllDemoOverlays();
        currentPatrimoineFilter = 'all';
        switchView('patrimoine');
        spotlightDemoElement('#patrimoine-summary-cards', 180);
        demoStepSubTimers.push(setTimeout(() => {
          collapsedPoches.pea = false;
          renderPatrimoine();
          lucide.createIcons();
          window.scrollTo({ top: 380, behavior: 'smooth' });
        }, 2500));
      }
    },
    {
      badge: '4 · Immobilier Locatif',
      title: 'Quote-part, locataires, amortissement & Mode Simulation',
      sub: 'Suivez chaque bien seul ou en indivision, basculez Ma part / 100 %, consultez l’échéancier du crédit ou simulez un achat.',
      duration: 8000,
      run: () => {
        closeAllDemoOverlays();
        immoScope = 'part';
        switchView('immobilier');
        spotlightDemoElement('#immo-properties-container', 200);
        demoStepSubTimers.push(setTimeout(() => setImmoScope('total'), 2500));
        demoStepSubTimers.push(setTimeout(() => {
          setImmoScope('part');
          window.scrollTo({ top: 520, behavior: 'smooth' });
        }, 5000));
      }
    },
    {
      badge: '5 · Budget, 🧮 & Donut 3D',
      title: 'Gestion prévisionnelle, sous-charges & Bilan 12 mois',
      sub: 'Pilotez vos attendus en ligne, calculez vos sous-charges + marge (🧮), explorez le Donut 3D et comparez toute l’année.',
      duration: 9200,
      actionHint: 'Saisie guidée + bascule vers le Bilan Annuel 12 mois',
      run: () => {
        closeAllDemoOverlays();
        budgetViewMode = 'month';
        switchView('budget');
        spotlightDemoElement('#chart-budget-donut', 220);
        demoStepSubTimers.push(setTimeout(() => {
          openTxModal('depense');
          const amt = document.getElementById('tx-montant');
          if (amt) amt.value = '180';
          const note = document.getElementById('tx-note');
          if (note) note.value = 'Courses hebdomadaires';
        }, 1600));
        demoStepSubTimers.push(setTimeout(() => {
          closeTxModal();
          setBudgetViewMode('year');
          window.scrollTo({ top: 180, behavior: 'smooth' });
        }, 5200));
        demoStepSubTimers.push(setTimeout(() => setBudgetViewMode('month'), 8200));
      }
    },
    {
      badge: '6 · Analyses Classiques 3D',
      title: 'Graphiques 3D haute définition, Top/Flop & Projection',
      sub: 'Visualisez votre allocation en relief, identifiez instantanément vos meilleurs actifs et projetez votre croissance.',
      duration: 7500,
      run: () => {
        closeAllDemoOverlays();
        switchView('analyses');
        if (typeof window.setAnalysesViewMode === 'function') window.setAnalysesViewMode('classic', true);
        demoStepSubTimers.push(setTimeout(() => spotlightDemoElement('#chart-3d-donut', 220), 300));
        demoStepSubTimers.push(setTimeout(() => window.scrollTo({ top: 540, behavior: 'smooth' }), 3800));
      }
    },
    {
      badge: '7 · Univers 3D Ludique',
      title: '6 expériences 3D interactives (Arbre, Solaire, Sommet…)',
      sub: 'Basculez sur l’Univers 3D pour explorer votre épargne, votre système solaire patrimonial, vos vases et votre balance.',
      duration: 8200,
      run: () => {
        closeAllDemoOverlays();
        if (currentView !== 'analyses') switchView('analyses');
        demoStepSubTimers.push(setTimeout(() => {
          if (typeof window.setAnalysesViewMode === 'function') window.setAnalysesViewMode('ludic', true);
        }, 300));
        demoStepSubTimers.push(setTimeout(() => window.scrollTo({ top: 520, behavior: 'smooth' }), 3600));
      }
    },
    {
      badge: '8 · Intérêts Composés',
      title: 'Simulateur de croissance façon Finary en temps réel',
      sub: 'Ajustez versement mensuel, durée et rendement annuel pour mesurer immédiatement l’effet boule de neige.',
      duration: 8200,
      actionHint: 'Simulation live : 850 €/mois · 25 ans · 8,5 %/an',
      run: () => {
        closeAllDemoOverlays();
        switchView('simulateurs');
        switchSimulatorTab('compound');
        spotlightDemoElement('#ci-contrib-num', 140);
        demoStepSubTimers.push(setTimeout(() => {
          const cNum = document.getElementById('ci-contrib-num');
          const cRng = document.getElementById('ci-contrib-range');
          if (cNum && cRng) { cNum.value = '850'; cRng.value = '850'; renderCompoundSimulator(); }
        }, 1600));
        demoStepSubTimers.push(setTimeout(() => {
          const yNum = document.getElementById('ci-years-num');
          const yRng = document.getElementById('ci-years-range');
          if (yNum && yRng) { yNum.value = '25'; yRng.value = '25'; renderCompoundSimulator(); }
        }, 3800));
        demoStepSubTimers.push(setTimeout(() => {
          const rNum = document.getElementById('ci-rate-num');
          const rRng = document.getElementById('ci-rate-range');
          if (rNum && rRng) { rNum.value = '8.5'; rRng.value = '8.5'; renderCompoundSimulator(); }
        }, 5800));
      }
    },
    {
      badge: '9 · Simulateur de Crédit',
      title: 'Mensualité, coût total & tableau d’amortissement',
      sub: 'Calculez le coût réel d’un financement immobilier (taux, assurance, durée) avant de signer avec votre banque.',
      duration: 7200,
      run: () => {
        closeAllDemoOverlays();
        if (currentView !== 'simulateurs') switchView('simulateurs');
        switchSimulatorTab('credit');
        demoStepSubTimers.push(setTimeout(() => spotlightDemoElement('#chart-sim-credit', 180), 400));
      }
    },
    {
      badge: '10 · Mon Quartier 3D',
      title: 'Ville côtière 3D, Trophées, Badges & Balade interactive',
      sub: 'Transformez votre patrimoine réel en Patri€uros, débloquez des monuments évolutifs et visitez votre ville en 3D.',
      duration: 8200,
      actionHint: 'Mode Architecte → Aperçu Balade 3D',
      run: () => {
        closeAllDemoOverlays();
        switchView('quartier');
        demoStepSubTimers.push(setTimeout(() => {
          if (typeof window.quartierSetMode === 'function') window.quartierSetMode('architect');
        }, 500));
        demoStepSubTimers.push(setTimeout(() => {
          if (typeof window.quartierSetMode === 'function') window.quartierSetMode('walk');
        }, 4000));
        demoStepSubTimers.push(setTimeout(() => {
          if (typeof window.quartierSetMode === 'function') window.quartierSetMode('architect');
        }, 7400));
      }
    },
    {
      badge: '11 · Outils Pro (PDF & CSV)',
      title: 'Dossier Bancaire PDF imprimable & Import/Export CSV',
      sub: 'Générez en un clic une fiche patrimoniale complète pour votre banquier ou importez vos relevés bancaires CSV.',
      duration: 7400,
      actionHint: 'Aperçu du générateur de Dossier Bancaire PDF',
      run: () => {
        closeAllDemoOverlays();
        if (typeof window.quartierSetMode === 'function') window.quartierSetMode('architect');
        switchView('dashboard');
        setDemoHudTopPosition(true);
        demoStepSubTimers.push(setTimeout(() => {
          if (typeof openPdfChoiceModal === 'function') openPdfChoiceModal();
        }, 900));
        demoStepSubTimers.push(setTimeout(() => {
          if (typeof closePdfChoiceModal === 'function') closePdfChoiceModal();
          setDemoHudTopPosition(false);
        }, 6200));
      }
    },
    {
      badge: '12 · 5 Thèmes, data/ & Privé',
      title: '5 ambiances visuelles, Disque local & Confidentialité',
      sub: '100 % local avec écriture directe dans data/, 5 thèmes au choix et floutage instantané des montants.',
      duration: 10200,
      actionHint: '5 thèmes : Obscur → Lagoon → Jungle → Fête Foraine → Girly · Privé',
      run: () => {
        closeAllDemoOverlays();
        switchView('dashboard');
        applyTheme('dark');
        spotlightDemoElement('#btn-theme-toggle', 100);
        demoStepSubTimers.push(setTimeout(() => { applyTheme('lagoon'); renderCurrentView(); }, 1500));
        demoStepSubTimers.push(setTimeout(() => { applyTheme('jungle'); renderCurrentView(); }, 3000));
        demoStepSubTimers.push(setTimeout(() => { applyTheme('fairground'); renderCurrentView(); }, 4500));
        demoStepSubTimers.push(setTimeout(() => { applyTheme('girly'); renderCurrentView(); }, 6000));
        demoStepSubTimers.push(setTimeout(() => {
          spotlightDemoElement('#btn-privacy-toggle', 100);
          applyPrivacyMode(true);
        }, 7600));
        demoStepSubTimers.push(setTimeout(() => applyPrivacyMode(false), 9300));
      }
    }
  ];
}

function startDemoTour(modeOverride = null) {
  if (isDemoTourActive) return;

  // Fermer d'éventuelles modales / tiroirs ouverts
  ['onboarding-modal', 'profiles-modal', 'password-modal', 'asset-modal', 'tx-modal', 'cat-modal', 'poche-modal', 'immo-modal', 'goal-modal', 'demo-end-modal', 'modal-pdf-choice', 'subcharges-modal'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
  });
  closeAllDemoOverlays();

  const targetMode = (modeOverride === 'minimal' || modeOverride === 'simplified' || modeOverride === 'expert')
    ? modeOverride
    : getUiMode();

  // Sauvegarder intégralement l'état utilisateur courant en mémoire pour restauration 100 % fidèle
  demoBackupSnapshot = {
    state: structuredClone(state),
    selectedMonth,
    currentView,
    currentPatrimoineFilter,
    collapsedPoches: structuredClone(collapsedPoches),
    dashboardPatrimoineMode,
    dashboardIncludeImmo,
    immoScope,
    budgetViewMode,
    activeSimTab,
    simplifiedMode: isSimplifiedMode(),
    uiMode: getUiMode(),
    mobileActiveWalletCard: typeof mobileActiveWalletCard !== 'undefined' ? mobileActiveWalletCard : 'all',
    minimalJournalFilter: typeof minimalJournalFilter !== 'undefined' ? minimalJournalFilter : 'all',
    minimalOpenCats: typeof minimalOpenCats !== 'undefined' ? Array.from(minimalOpenCats) : [],
    minimalExpandedEnvelopes: typeof minimalExpandedEnvelopes !== 'undefined' ? Array.from(minimalExpandedEnvelopes) : []
  };

  activeDemoMode = targetMode;
  activeDemoSteps = getDemoStepsForMode(targetMode);
  isDemoTourActive = true;
  isDemoTourPaused = false;
  demoTourIndex = 0;
  demoTourElapsedMs = 0;

  // Appliquer le mode demandé pour la démo sans jamais écraser le profil utilisateur
  applyComplexityMode(targetMode);
  state = buildDemoSandboxData();
  selectedMonth = getCurrentMonthStr();
  const mi = document.getElementById('global-month-picker');
  if (mi) mi.value = selectedMonth;
  updateHeaderProfileBadge();

  const hud = document.getElementById('demo-autopilot-hud');
  if (hud) hud.classList.remove('hidden');

  const modeTagEl = document.getElementById('demo-hud-mode-tag');
  if (modeTagEl) {
    modeTagEl.textContent = (DEMO_MODE_LABELS[targetMode] && DEMO_MODE_LABELS[targetMode].tag) || 'Visite guidée';
  }

  const pauseIcon = document.getElementById('demo-pause-icon');
  if (pauseIcon) pauseIcon.setAttribute('data-lucide', 'pause');

  playFX('success');
  runDemoStep(0);

  clearInterval(demoTourTickTimer);
  demoTourTickTimer = setInterval(() => {
    if (!isDemoTourActive || isDemoTourPaused) return;
    const step = activeDemoSteps[demoTourIndex];
    if (!step) return;
    demoTourElapsedMs += 100;
    const pct = Math.min(100, (demoTourElapsedMs / step.duration) * 100);
    const bar = document.getElementById('demo-hud-progress');
    if (bar) bar.style.width = `${pct.toFixed(1)}%`;

    if (demoTourElapsedMs >= step.duration) {
      if (demoTourIndex + 1 < activeDemoSteps.length) {
        runDemoStep(demoTourIndex + 1);
      } else {
        stopDemoTour(true);
      }
    }
  }, 100);
}

function runDemoStep(index) {
  clearDemoSubTimers();
  if (!activeDemoSteps || activeDemoSteps.length === 0) return;
  demoTourIndex = Math.max(0, Math.min(activeDemoSteps.length - 1, index));
  demoTourElapsedMs = 0;

  const step = activeDemoSteps[demoTourIndex];
  const badgeEl = document.getElementById('demo-hud-badge');
  const counterEl = document.getElementById('demo-hud-counter');
  const titleEl = document.getElementById('demo-hud-title');
  const subEl = document.getElementById('demo-hud-sub');
  const progEl = document.getElementById('demo-hud-progress');
  if (badgeEl) badgeEl.textContent = step.badge;
  if (counterEl) counterEl.textContent = `${demoTourIndex + 1} / ${activeDemoSteps.length}`;
  if (titleEl) titleEl.textContent = step.title;
  if (subEl) subEl.textContent = step.sub;
  if (progEl) progEl.style.width = '0%';

  const actionWrap = document.getElementById('demo-hud-action');
  const actionTxt = document.getElementById('demo-hud-action-text');
  if (actionWrap && actionTxt) {
    if (step.actionHint) {
      actionTxt.textContent = step.actionHint;
      actionWrap.classList.remove('hidden');
    } else {
      actionWrap.classList.add('hidden');
      actionTxt.textContent = '';
    }
  }
  step.run();
  lucide.createIcons();
}

function toggleDemoTourPause() {
  if (!isDemoTourActive) return;
  isDemoTourPaused = !isDemoTourPaused;
  const pauseIcon = document.getElementById('demo-pause-icon');
  if (pauseIcon) {
    pauseIcon.setAttribute('data-lucide', isDemoTourPaused ? 'play' : 'pause');
    lucide.createIcons();
  }
}

function stopDemoTour(completed = false) {
  if (!isDemoTourActive) return;
  clearInterval(demoTourTickTimer);
  demoTourTickTimer = null;
  clearDemoSubTimers();
  closeAllDemoOverlays();
  if (typeof window.quartierSetMode === 'function') {
    try { window.quartierSetMode('architect'); } catch (e) {}
  }
  const finishedDemoMode = activeDemoMode || 'simplified';
  isDemoTourActive = false;
  isDemoTourPaused = false;

  const hud = document.getElementById('demo-autopilot-hud');
  if (hud) hud.classList.add('hidden');

  // Restaurer à l'identique le profil et les réglages de l'utilisateur
  if (demoBackupSnapshot) {
    state = demoBackupSnapshot.state;
    selectedMonth = demoBackupSnapshot.selectedMonth;
    currentPatrimoineFilter = demoBackupSnapshot.currentPatrimoineFilter;
    collapsedPoches = demoBackupSnapshot.collapsedPoches;
    dashboardPatrimoineMode = demoBackupSnapshot.dashboardPatrimoineMode;
    dashboardIncludeImmo = demoBackupSnapshot.dashboardIncludeImmo;
    immoScope = demoBackupSnapshot.immoScope;
    budgetViewMode = demoBackupSnapshot.budgetViewMode;
    activeSimTab = demoBackupSnapshot.activeSimTab;
    if (typeof mobileActiveWalletCard !== 'undefined') mobileActiveWalletCard = demoBackupSnapshot.mobileActiveWalletCard || 'all';
    if (typeof minimalJournalFilter !== 'undefined') minimalJournalFilter = demoBackupSnapshot.minimalJournalFilter || 'all';
    if (typeof minimalOpenCats !== 'undefined' && minimalOpenCats.clear) {
      minimalOpenCats.clear();
      (demoBackupSnapshot.minimalOpenCats || []).forEach(c => minimalOpenCats.add(c));
    }
    if (typeof minimalExpandedEnvelopes !== 'undefined' && minimalExpandedEnvelopes.clear) {
      minimalExpandedEnvelopes.clear();
      (demoBackupSnapshot.minimalExpandedEnvelopes || []).forEach(k => minimalExpandedEnvelopes.add(k));
    }

    const mi = document.getElementById('global-month-picker');
    if (mi) mi.value = selectedMonth;

    const restoredMode = demoBackupSnapshot.uiMode || (demoBackupSnapshot.simplifiedMode === true ? 'simplified' : 'expert');
    applyTheme(state.meta.theme || 'dark');
    applyComplexityMode(restoredMode);
    applyPrivacyMode(Boolean(state.meta.privacyMode));
    updateHeaderProfileBadge();
    switchView(demoBackupSnapshot.currentView || 'dashboard');
    demoBackupSnapshot = null;
  }

  if (completed) {
    playFX('success');
    const metaInfo = DEMO_MODE_LABELS[finishedDemoMode] || DEMO_MODE_LABELS.simplified;
    const endDesc = document.getElementById('demo-end-desc');
    if (endDesc) {
      endDesc.textContent = `Vous avez terminé la visite du mode ${metaInfo.short} (PatriFlow v16.3.0). Vos données personnelles sont restées intactes.`;
    }
    const nextBtn = document.getElementById('btn-demo-end-next-mode');
    if (nextBtn) {
      nextBtn.textContent = metaInfo.nextLabel;
      nextBtn.dataset.nextDemoMode = metaInfo.nextMode;
    }
    const endModal = document.getElementById('demo-end-modal');
    if (endModal) {
      endModal.classList.remove('hidden');
      endModal.classList.add('flex');
      lucide.createIcons();
    }
  } else {
    showToast('Visite guidée terminée — retour sur votre profil.', 'info');
  }
}

function closeDemoEndModal() {
  const endModal = document.getElementById('demo-end-modal');
  if (endModal) {
    endModal.classList.add('hidden');
    endModal.classList.remove('flex');
  }
}

function launchNextModeDemoFromEndModal() {
  const nextBtn = document.getElementById('btn-demo-end-next-mode');
  const nextMode = (nextBtn && nextBtn.dataset.nextDemoMode) ? nextBtn.dataset.nextDemoMode : 'expert';
  closeDemoEndModal();
  startDemoTour(nextMode);
}


// ============================================================================
// 10e. PWA — SERVICE WORKER HORS-LIGNE & INSTALLATION MOBILE / DESKTOP (V6.1)
// ============================================================================

function openPwaInstallModal() {
  const modal = document.getElementById('pwa-install-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    lucide.createIcons();
  }
}

function closePwaInstallModal() {
  const modal = document.getElementById('pwa-install-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

async function triggerPwaInstall() {
  if (deferredPwaPrompt) {
    try {
      deferredPwaPrompt.prompt();
      const choice = await deferredPwaPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        showToast('PatriFlow est en cours d’installation !', 'success');
      }
      deferredPwaPrompt = null;
      return;
    } catch (e) {}
  }
  openPwaInstallModal();
}

function initPwaSupport() {
  // 1. Enregistrement du Service Worker uniquement en HTTP(S) (évite toute erreur en file://)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    let pfSwReloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (pfSwReloading) return;
      pfSwReloading = true;
      window.location.reload();
    });
    navigator.serviceWorker.register('./sw.js?v=16.3.0', { updateViaCache: 'none' }).then(reg => {
      if (reg && typeof reg.update === 'function') reg.update().catch(() => {});
    }).catch(err => {
      console.warn('[PatriFlow PWA] Service Worker non enregistré :', err);
    });
  }

  // 2. Capture de l'événement natif d'installation (Chrome / Edge / Android)
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPwaPrompt = e;
    const lbl = document.getElementById('btn-install-pwa-label');
    if (lbl) lbl.textContent = "Installer l'app (1 clic)";
  });

  // 3. Masquer le bouton si déjà installé en mode standalone
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (isStandalone) {
    const btn = document.getElementById('btn-install-pwa');
    if (btn) btn.classList.add('hidden');
  }

  window.addEventListener('appinstalled', () => {
    deferredPwaPrompt = null;
    const btn = document.getElementById('btn-install-pwa');
    if (btn) btn.classList.add('hidden');
    playFX('success');
    showToast('PatriFlow installé sur votre appareil !', 'success');
  });
}


/**
 * Exporte les opérations du mois sélectionné au format CSV (UTF-8 avec BOM pour Excel).
 */
function exportBudgetCsv() {
  const b = getBudgetStats(selectedMonth);
  if (!b.txs || b.txs.length === 0) {
    showToast('Aucune opération à exporter sur ce mois.', 'error');
    return;
  }
  const escapeCsv = val => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const header = ['Date', 'Type', 'Catégorie', 'Note', 'Montant (€)'].map(escapeCsv).join(';');
  const rows = [...b.txs]
    .sort((a, z) => String(a.date).localeCompare(String(z.date)))
    .map(t => {
      const signed = t.type === 'revenu' ? Number(t.montant) : -Number(t.montant);
      return [
        t.date,
        isSavingsTx(t) ? 'Épargne' : (t.type === 'revenu' ? 'Revenu' : 'Dépense'),
        t.categorie || '',
        t.note || '',
        signed.toFixed(2).replace('.', ',')
      ].map(escapeCsv).join(';');
    });

  const csvContent = '\uFEFF' + [header, ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PatriFlow-Budget-${selectedMonth}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  playFX('success');
  showToast(`Export CSV téléchargé (${b.txs.length} opérations)`, 'success');
}

function updateOnlineStatus() {
  const badge = document.getElementById('offline-status-badge');
  if (!badge) return;
  const offline = navigator.onLine === false;
  badge.classList.toggle('hidden', !offline);
  if (offline) {
    showToast('Mode hors-ligne actif : vos données locales restent disponibles.', 'info');
  }
}

// ============================================================================
// 11. INITIALISATION
// ============================================================================

// V6.1.0 : effets calibrés — pas d'effet sur les saisies mineures, effets riches réservés aux actions majeures.

document.addEventListener('DOMContentLoaded', () => {
  applyTheme(state.meta.theme || 'dark');
  applyComplexityMode(resolveProfileUiMode(state.meta));
  applyPrivacyMode(Boolean(state.meta.privacyMode));
  document.getElementById('btn-theme-toggle').addEventListener('click', toggleTheme);
  document.getElementById('btn-privacy-toggle').addEventListener('click', togglePrivacyMode);

  // Effets sonores ON/OFF + Dossier Bancaire PDF + Import CSV + Objectifs Patrimoniaux
  applySoundMode(state.meta.soundEnabled !== false);
  document.getElementById('btn-sound-toggle').addEventListener('click', toggleSoundMode);
  document.getElementById('btn-print-dossier').addEventListener('click', openPdfChoiceModal);

  document.getElementById('input-import-csv').addEventListener('change', e => {
    const file = e.target.files[0];
    if (file) handleCsvImport(file);
    e.target.value = '';
  });
  document.getElementById('btn-export-csv').addEventListener('click', exportBudgetCsv);
  updateOnlineStatus();
  window.addEventListener('online', () => {
    updateOnlineStatus();
    showToast('Connexion rétablie !', 'success');
  });
  window.addEventListener('offline', updateOnlineStatus);

  document.getElementById('btn-open-goal-modal').addEventListener('click', () => openGoalModal());
  document.getElementById('btn-close-goal-modal').addEventListener('click', closeGoalModal);
  document.getElementById('btn-cancel-goal').addEventListener('click', closeGoalModal);
  document.getElementById('goal-form').addEventListener('submit', e => {
    e.preventDefault();
    const editId = document.getElementById('goal-edit-id').value;
    const nom = document.getElementById('goal-nom').value.trim();
    const type = document.getElementById('goal-type').value;
    const cible = parseFloat(document.getElementById('goal-cible').value) || 0;
    const metric = document.getElementById('goal-metric').value || 'valeur';
    const targetDate = document.getElementById('goal-target-date').value || '';
    const enveloppes = Array.from(document.querySelectorAll('.goal-env-chk:checked')).map(el => el.value);
    if (!nom || cible <= 0) return;
    if (!Array.isArray(state.objectifs)) state.objectifs = [];
    const goalObj = { id: editId || ('obj_' + Date.now()), nom, type, cible, metric, targetDate, enveloppes };
    if (editId) {
      const idx = state.objectifs.findIndex(g => g.id === editId);
      if (idx >= 0) state.objectifs[idx] = goalObj;
    } else {
      state.objectifs.push(goalObj);
    }
    saveState();
    playFX('success');
    closeGoalModal();
    renderCurrentView();
    triggerThemeEffect('major');
    showToast(editId ? `Objectif "${nom}" mis à jour !` : `Objectif "${nom}" ajouté !`);
  });

  // Fermeture globale des modales via clic sur le fond assombri (backdrop) ou touche Échap
  const MODAL_CLOSE_MAP = [
    ['immo-annexes-modal', closeImmoAnnexesModal],
    ['subcharges-modal', closeSubchargesModal],
    ['duplicate-month-modal', closeDuplicateMonthModal],
    ['asset-modal', closeAssetModal],
    ['tx-modal', closeTxModal],
    ['cat-modal', closeCatModal],
    ['poche-modal', closePocheModal],
    ['onboarding-modal', closeOnboardingModal],
    ['profiles-modal', closeProfilesModal],
    ['password-modal', closePasswordModal],
    ['immo-modal', closeImmoModal],
    ['goal-modal', closeGoalModal],
    ['edit-profile-modal', closeEditProfileModal],
    ['demo-end-modal', closeDemoEndModal],
    ['pwa-install-modal', closePwaInstallModal],
    ['daily-welcome-modal', closeDailyWelcomeModal]
  ];
  MODAL_CLOSE_MAP.forEach(([modalId, closeFn]) => {
    const el = document.getElementById(modalId);
    if (el) {
      el.addEventListener('click', e => {
        if (e.target === el) closeFn();
      });
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    for (const [modalId, closeFn] of MODAL_CLOSE_MAP) {
      const el = document.getElementById(modalId);
      if (el && !el.classList.contains('hidden')) {
        closeFn();
        break;
      }
    }
  });

  // Recherche instantanée & Tout replier/déplier (Patrimoine)
  document.getElementById('patrimoine-search').addEventListener('input', e => {
    patrimoineSearchQuery = e.target.value;
    renderPatrimoine();
    lucide.createIcons();
  });
  document.getElementById('btn-toggle-all-poches').addEventListener('click', toggleAllPochesCollapse);

  // Modale Création d'enveloppe personnalisée
  document.getElementById('btn-open-poche-modal').addEventListener('click', () => openPocheModal());
  document.getElementById('btn-close-poche-modal').addEventListener('click', closePocheModal);
  document.getElementById('btn-cancel-poche').addEventListener('click', closePocheModal);
  document.getElementById('poche-form').addEventListener('submit', e => {
    e.preventDefault();
    const editKey = document.getElementById('poche-edit-key').value;
    const nom = document.getElementById('poche-nom').value.trim();
    const etablissement = (document.getElementById('poche-etablissement')?.value || '').trim();
    const categorieRisque = document.getElementById('poche-risque').value;
    const typeMarche = document.getElementById('poche-type').value;
    const couleur = document.getElementById('poche-couleur').value || '#3B82F6';
    const icon = (document.getElementById('poche-icon')?.value || '').trim();
    const cardAnim = document.getElementById('poche-card-anim')?.value || 'auto';
    const isInvestment = document.getElementById('poche-is-investment').value !== 'false';
    const rateRaw = parseFloat(document.getElementById('poche-expected-rate')?.value);
    const tauxAttendu = !isNaN(rateRaw) && rateRaw >= 0 ? rateRaw : getDefaultExpectedRate(editKey || '', categorieRisque, isInvestment);
    const dateOuverture = getSelectedYMFromPair('poche-open-month', 'poche-open-year') || '';
    if (!nom) return;

    if (editKey && state.patrimoine[editKey]) {
      state.patrimoine[editKey].nom = nom;
      state.patrimoine[editKey].categorieRisque = categorieRisque;
      state.patrimoine[editKey].typeMarche = typeMarche;
      state.patrimoine[editKey].couleur = couleur;
      state.patrimoine[editKey].icon = icon;
      state.patrimoine[editKey].cardAnim = cardAnim;
      state.patrimoine[editKey].isInvestment = isInvestment;
      state.patrimoine[editKey].tauxAttendu = tauxAttendu;
      state.patrimoine[editKey].dateOuverture = dateOuverture;
      state.patrimoine[editKey].etablissement = etablissement;
      saveState();
      closePocheModal();
      renderCurrentView();
      showToast(`Enveloppe "${nom}" mise à jour !`);
      return;
    }

    const baseKey = nom.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'poche';
    const key = state.patrimoine[baseKey] ? `${baseKey}_${Date.now()}` : baseKey;

    state.patrimoine[key] = {
      nom,
      categorieRisque,
      couleur, icon, cardAnim,
      typeMarche,
      isInvestment,
      tauxAttendu,
      dateOuverture,
      etablissement,
      actifs: []
    };
    saveState();
    closePocheModal();
    renderCurrentView();
    showToast(`Enveloppe "${nom}" créée !`);
  });

  const monthInput = document.getElementById('global-month-picker');
  monthInput.value = selectedMonth;
  monthInput.addEventListener('change', e => {
    selectedMonth = e.target.value;
    renderCurrentView();
  });

  document.querySelectorAll('.nav-item, .mobile-nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      switchView(btn.dataset.view);
      if (window.innerWidth < 1024) {
        document.getElementById('sidebar-nav').classList.add('hidden');
        document.getElementById('sidebar-footer').classList.add('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });

  // Initialisation PWA & boutons d'installation
  initPwaSupport();
  document.getElementById('btn-install-pwa').addEventListener('click', triggerPwaInstall);
  document.getElementById('btn-close-pwa-modal').addEventListener('click', closePwaInstallModal);
  document.getElementById('btn-done-pwa-modal').addEventListener('click', closePwaInstallModal);
  window.addEventListener('orientationchange', () => setTimeout(resizeAllCharts, 250));

  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    document.getElementById('sidebar-nav').classList.toggle('hidden');
    document.getElementById('sidebar-footer').classList.toggle('hidden');
  });

  document.querySelectorAll('.evo-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      currentEvoMode = btn.dataset.chartMode;
      document.querySelectorAll('.evo-mode-btn').forEach(b => b.classList.toggle('active', b === btn));
      renderEvolutionChart();
    });
  });

  document.getElementById('btn-sync-prices').addEventListener('click', syncMarketPrices);

  document.getElementById('btn-open-asset-modal').addEventListener('click', () => {
    const defKey = currentPatrimoineFilter === 'all' ? (getOrderedPocheKeys(state.patrimoine)[0] || 'compte_courant') : currentPatrimoineFilter;
    openAssetModal(defKey);
  });
  document.getElementById('btn-close-asset-modal').addEventListener('click', closeAssetModal);
  document.getElementById('btn-cancel-asset').addEventListener('click', closeAssetModal);

  ['asset-positions', 'asset-investi', 'asset-pru'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', updateAssetCostPreview);
  });
  const txCatEl = document.getElementById('tx-categorie');
  if (txCatEl) {
    txCatEl.addEventListener('change', () => {
      if (currentTxType === 'revenu') {
        const chk = document.getElementById('tx-is-passive');
        if (chk) chk.checked = (state.budget.passiveCategories || []).includes(txCatEl.value);
      }
    });
  }

  document.getElementById('asset-form').addEventListener('submit', e => {
    e.preventDefault();
    const editId = document.getElementById('asset-edit-id').value;
    const oldPoche = document.getElementById('asset-edit-old-poche').value;
    const poche = document.getElementById('asset-poche').value;
    const pocheObj = state.patrimoine[poche] || {};
    const isAv = isAssuranceViePocheKey(poche);
    const supportType = isAv ? (document.getElementById('asset-support-type')?.value || 'fonds_euros') : undefined;
    const isAvFe = isAv && supportType === 'fonds_euros';
    const rawIsInv = pocheObj.isInvestment !== undefined ? Boolean(pocheObj.isInvestment) : (poche !== 'livrets' && poche !== 'compte_courant');
    const isInv = rawIsInv && !isAvFe;
    if (isInv) updateAssetCostPreview();

    const nom = document.getElementById('asset-nom').value.trim();
    const actuel = parseFloat(document.getElementById('asset-actuel').value) || 0;
    const ticker = isInv ? document.getElementById('asset-ticker').value.trim() : '';
    const isinOrCg = isInv ? document.getElementById('asset-isin').value.trim() : '';
    const positions = isInv ? (parseFloat(document.getElementById('asset-positions').value) || 0) : 0;
    const investi = isInv ? (parseFloat(document.getElementById('asset-investi').value) || 0) : actuel;
    const prixActuel = (isInv && positions > 0) ? Number((actuel / positions).toFixed(2)) : 0;
    const existingSync = editId && oldPoche && state.patrimoine[oldPoche]
      ? (state.patrimoine[oldPoche].actifs.find(a => String(a.id) === String(editId)) || {})
      : {};

    const rateRawStr = (document.getElementById('asset-expected-rate')?.value || '').trim();
    const tauxAttendu = (!isInv && rateRawStr !== '' && !isNaN(parseFloat(rateRawStr))) ? parseFloat(rateRawStr) : (isInv && existingSync.tauxAttendu !== undefined ? existingSync.tauxAttendu : null);
    const dateOuverture = (isAv || (poche === 'livrets' && isPelAccountName(nom)))
      ? (getSelectedYMFromPair('asset-open-month', 'asset-open-year') || '')
      : '';

    if (editId && oldPoche && state.patrimoine[oldPoche]) {
      state.patrimoine[oldPoche].actifs = state.patrimoine[oldPoche].actifs.filter(a => String(a.id) !== String(editId));
    }

    const nature = isAv
      ? (isAvFe ? 'precaution' : 'investment')
      : (isInv ? (document.getElementById('asset-nature')?.value || 'default') : 'default');
    const syncWithBudget = poche === 'compte_courant' && Boolean(document.getElementById('asset-sync-budget')?.checked);
    const budgetEnabled = poche === 'compte_courant' ? (syncWithBudget || Boolean(document.getElementById('asset-budget-enabled')?.checked !== false)) : false;
    const excludeFromPatrimoine = Boolean(document.getElementById('asset-exclude-patrimoine')?.checked);
    const isLiqTarget = isLiquidityPoche(poche);
    const coOwned = isLiqTarget && Boolean(document.getElementById('asset-coowned')?.checked);
    const coSel = (coOwned && typeof window.pfReadCoOwnerSelection === 'function')
      ? window.pfReadCoOwnerSelection('asset-coowner-select', 'asset-coowner-name')
      : { uid: '', name: coOwned ? (document.getElementById('asset-coowner-name')?.value || '').trim() : '' };
    const coOwnerUid = coOwned ? coSel.uid : '';
    const coOwnerName = coOwned ? coSel.name : '';
    if (syncWithBudget && state.patrimoine.compte_courant) {
      (state.patrimoine.compte_courant.actifs || []).forEach(a => { a.syncWithBudget = false; });
    }
    state.patrimoine[poche].actifs.push({
      id: editId || ('a_' + Date.now()),
      nom,
      ticker,
      isin: (isInv && poche !== 'crypto') ? isinOrCg : '',
      coingeckoId: (isInv && poche === 'crypto') ? isinOrCg.toLowerCase() : '',
      positions,
      investi,
      prixActuel,
      actuel,
      tauxAttendu,
      nature,
      supportType,
      dateOuverture,
      syncWithBudget,
      budgetEnabled,
      excludeFromPatrimoine,
      coOwned,
      coOwnerUid,
      coOwnerName,
      ...(typeof window.pfReadAssetExtraFromModal === 'function' ? window.pfReadAssetExtraFromModal() : {}),
      operations: Array.isArray(existingSync.operations) ? existingSync.operations : [],
      lastSyncStatus: isInv ? (existingSync.lastSyncStatus || undefined) : undefined,
      lastSyncAt: isInv ? (existingSync.lastSyncAt || undefined) : undefined
    });
    saveState();
    closeAssetModal();
    renderCurrentView();
    playFX('success');
    triggerThemeEffect('major');
    showToast(isInv
      ? (editId ? 'Actif mis à jour' : 'Actif ajouté au patrimoine')
      : (editId ? 'Compte mis à jour' : 'Compte ajouté au patrimoine'));
  });

  document.getElementById('btn-open-tx-modal').addEventListener('click', () => openTxModal('depense'));
  document.getElementById('btn-close-tx-modal').addEventListener('click', closeTxModal);
  document.getElementById('btn-cancel-tx').addEventListener('click', closeTxModal);
  document.getElementById('tx-type-revenu').addEventListener('click', () => setTxModalType('revenu'));
  document.getElementById('tx-type-depense').addEventListener('click', () => setTxModalType('depense'));
  document.getElementById('tx-type-epargne').addEventListener('click', () => setTxModalType('epargne'));

  // Solde de début de mois (sauvegarde instantanée par mois)
  document.getElementById('budget-start-balance').addEventListener('input', e => {
    if (!state.budget.soldesDebutMois) state.budget.soldesDebutMois = {};
    const val = parseFloat(e.target.value);
    state.budget.soldesDebutMois[selectedMonth] = isNaN(val) ? 0 : val;
    saveState();
    renderBudget();
    lucide.createIcons();
  });

  // Recherche instantanée dans le Journal des opérations
  document.getElementById('budget-tx-search').addEventListener('input', e => {
    budgetTxSearch = e.target.value;
    renderBudget();
    lucide.createIcons();
  });

  document.getElementById('tx-form').addEventListener('submit', e => {
    e.preventDefault();
    saveTxFromModal(false);
  });
  document.getElementById('btn-tx-save-next').addEventListener('click', () => {
    saveTxFromModal(true);
  });

  document.getElementById('btn-open-cat-modal').addEventListener('click', openCatModal);
  document.getElementById('btn-close-cat-modal').addEventListener('click', closeCatModal);
  document.getElementById('btn-done-cat-modal').addEventListener('click', closeCatModal);

  document.getElementById('form-add-cat-revenu').addEventListener('submit', e => {
    e.preventDefault();
    const input = document.getElementById('input-new-cat-revenu');
    const val = input.value.trim();
    if (!val) return;
    if (!state.budget.categoriesRevenus.includes(val)) {
      state.budget.categoriesRevenus.push(val);
      saveState();
      renderCategoriesModalLists();
      showToast(`Source "${val}" ajoutée`);
    }
    input.value = '';
  });

  document.getElementById('form-add-cat-depense').addEventListener('submit', e => {
    e.preventDefault();
    const input = document.getElementById('input-new-cat-depense');
    const val = input.value.trim();
    if (!val) return;
    if (!state.budget.categoriesDepenses.includes(val)) {
      state.budget.categoriesDepenses.push(val);
      saveState();
      renderCategoriesModalLists();
      showToast(`Catégorie "${val}" ajoutée`);
    }
    input.value = '';
  });

  ['sim-monthly', 'sim-rate', 'sim-years'].forEach(id => {
    document.getElementById(id).addEventListener('input', () => {
      renderProjectionChart(getPatrimoineStats({ includeChecking: getActiveIncludeChecking() }).totalActuel);
    });
  });

  // Événements du nouvel onglet Simulateurs (Intérêts composés & Crédit)
  bindRangeAndNumber('ci-initial-range', 'ci-initial-num', renderCompoundSimulator);
  bindRangeAndNumber('ci-contrib-range', 'ci-contrib-num', renderCompoundSimulator);
  bindRangeAndNumber('ci-years-range', 'ci-years-num', renderCompoundSimulator);
  bindRangeAndNumber('ci-rate-range', 'ci-rate-num', renderCompoundSimulator);
  document.getElementById('ci-contrib-freq').addEventListener('change', renderCompoundSimulator);
  document.getElementById('ci-compounding').addEventListener('change', renderCompoundSimulator);
  document.querySelectorAll('.ci-style-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      compoundChartStyle = btn.dataset.ciStyle;
      document.querySelectorAll('.ci-style-btn').forEach(b => b.classList.toggle('active', b === btn));
      renderCompoundSimulator();
    });
  });
  document.getElementById('btn-sim-use-patrimoine').addEventListener('click', () => {
    const total = Math.round(getPatrimoineStats({ includeChecking: getActiveIncludeChecking() }).totalActuel);
    const numEl = document.getElementById('ci-initial-num');
    const rngEl = document.getElementById('ci-initial-range');
    numEl.value = total;
    rngEl.value = Math.min(Number(rngEl.max), total);
    renderCompoundSimulator();
    showToast(`Patrimoine actuel injecté (${formatEuroRound(total)})`, 'info');
  });

  bindRangeAndNumber('cr-amount-range', 'cr-amount-num', renderCreditSimulator);
  bindRangeAndNumber('cr-years-range', 'cr-years-num', renderCreditSimulator);
  bindRangeAndNumber('cr-rate-range', 'cr-rate-num', renderCreditSimulator);
  bindRangeAndNumber('cr-ins-range', 'cr-ins-num', renderCreditSimulator);
  document.getElementById('cr-down-num').addEventListener('input', renderCreditSimulator);

  // Modale Immobilier (CRUD)
  document.getElementById('btn-open-immo-modal').addEventListener('click', () => openImmoModal());
  document.getElementById('btn-close-immo-modal').addEventListener('click', closeImmoModal);
  document.getElementById('btn-cancel-immo').addEventListener('click', closeImmoModal);
  document.getElementById('immo-form').addEventListener('submit', e => {
    e.preventDefault();
    const editId = document.getElementById('immo-edit-id').value;
    const rawLoyers = document.getElementById('immo-loyers-text').value.split('\n').map(line => line.trim()).filter(Boolean);
    const loyers = rawLoyers.map(line => {
      const parts = line.split(':');
      if (parts.length >= 2) {
        return { locataire: parts[0].trim(), montant: parseFloat(parts[1].replace(',', '.')) || 0 };
      }
      return { locataire: 'Loyer', montant: parseFloat(line.replace(',', '.')) || 0 };
    }).filter(l => l.montant > 0);

    const immoSource = immoSimMode ? immoSimList : (state.immobilier || []);
    const existing = editId ? immoSource.find(p => String(p.id) === String(editId)) : null;
    const isCoprop = Boolean(document.getElementById('immo-is-coprop')?.checked);
    const apportPersonnel = parseFloat(document.getElementById('immo-apport').value) || 0;
    const apportGlobalRaw = parseFloat(document.getElementById('immo-apport-global')?.value) || 0;
    const apportGlobal = isCoprop ? Math.max(apportPersonnel, apportGlobalRaw) : apportPersonnel;
    const apportCoProprietaire = Math.max(0, apportGlobal - apportPersonnel);
    const quotePartPct = isCoprop ? (parseFloat(document.getElementById('immo-quotepart').value) || 50) : 100;
    const creditByApport = isCoprop && Boolean(document.getElementById('immo-credit-by-apport')?.checked);

    const coproMontant = parseFloat(document.getElementById('immo-copro').value) || 0;
    const coproPeriod = document.getElementById('immo-copro-period')?.value || 'monthly';
    const impotsMontant = parseFloat(document.getElementById('immo-impots').value) || 0;
    const impotsPeriod = document.getElementById('immo-impots-period')?.value || 'yearly';
    const annexesMontant = parseFloat(document.getElementById('immo-annexes').value) || 0;
    const annexesPeriod = document.getElementById('immo-annexes-period')?.value || 'monthly';
    const assurMontant = parseFloat(document.getElementById('immo-assur-pret').value) || 0;
    const assurPeriod = document.getElementById('immo-assur-period')?.value || 'monthly';

    const newProp = {
      id: editId || ('immo_' + Date.now()),
      nom: document.getElementById('immo-nom').value.trim(),
      surface: parseFloat(document.getElementById('immo-surface').value) || 0,
      prixAchat: parseFloat(document.getElementById('immo-prix-achat').value) || 0,
      valeurActuelle: parseFloat(document.getElementById('immo-valeur-actuelle').value) || 0,
      isCoprop,
      quotePartPct,
      coProprietaireUid: isCoprop && typeof window.pfReadCoOwnerSelection === 'function' ? window.pfReadCoOwnerSelection('immo-coprop-select', 'immo-coprop').uid : '',
      coProprietaire: isCoprop ? (typeof window.pfReadCoOwnerSelection === 'function' ? window.pfReadCoOwnerSelection('immo-coprop-select', 'immo-coprop').name : document.getElementById('immo-coprop').value.trim()) : '',
      apportPersonnel,
      apportGlobal,
      apportCoProprietaire,
      creditByApport,
      fraisNotaire: parseFloat(document.getElementById('immo-notaire').value) || 0,
      fraisGarantie: parseFloat(document.getElementById('immo-banque-frais').value) || 0,
      fraisDossier: 0,
      autresFrais: 0,
      loyers,
      charges: {
        coproMontant,
        coproPeriod,
        coproMensuel: Number(toMonthlyAmount(coproMontant, coproPeriod).toFixed(2)),
        impotsMontant,
        impotsPeriod,
        impotsLocauxAnnuel: Number((toMonthlyAmount(impotsMontant, impotsPeriod) * 12).toFixed(2)),
        annexesMontant,
        annexesPeriod,
        chargesAnnexesMensuel: Number(toMonthlyAmount(annexesMontant, annexesPeriod).toFixed(2)),
        chargesAnnexesDetail: structuredClone(immoCurrentAnnexesDetail || []),
        assurMontant,
        assurPeriod,
        assuranceEmprunteurMensuel: Number(toMonthlyAmount(assurMontant, assurPeriod).toFixed(2))
      },
      credit: {
        banque: existing?.credit?.banque || 'Crédit immobilier',
        numeroPret: existing?.credit?.numeroPret || '',
        capitalAmortir: parseFloat(document.getElementById('immo-credit-cap').value) || 0,
        mensualite: parseFloat(document.getElementById('immo-credit-mens').value) || 0,
        tauxAnnuel: parseFloat(document.getElementById('immo-credit-taux').value) || 0,
        dateDebutAmort: document.getElementById('immo-credit-debut').value || '2026-09'
      },
      estimationMeta: window._pfImmoPendingEstimationMeta
        ? structuredClone(window._pfImmoPendingEstimationMeta)
        : (existing?.estimationMeta ? structuredClone(existing.estimationMeta) : undefined)
    };

    if (immoSimMode) {
      if (!editId) newProp.id = 'sim_' + Date.now();
      if (editId) {
        const idx = immoSimList.findIndex(p => p.id === editId);
        if (idx >= 0) immoSimList[idx] = newProp;
        else immoSimList.push(newProp);
      } else {
        immoSimList.push(newProp);
      }
      closeImmoModal();
      if (currentView === 'immobilier') renderImmobilier();
      else renderCurrentView();
      lucide.createIcons();
      showToast(editId ? 'Simulation mise à jour (non enregistrée)' : 'Bien simulé prêt à analyser (non enregistré) !', 'info');
      return;
    }

    if (!Array.isArray(state.immobilier)) state.immobilier = [];
    if (editId) {
      const idx = state.immobilier.findIndex(p => p.id === editId);
      if (idx >= 0) state.immobilier[idx] = newProp;
      else state.immobilier.push(newProp);
    } else {
      state.immobilier.push(newProp);
    }

    saveState();
    closeImmoModal();
    renderCurrentView();
    triggerThemeEffect('major');
    showToast(editId ? 'Bien immobilier mis à jour' : 'Bien immobilier ajouté !');
  });

  document.getElementById('btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = state.meta.fileName || buildProfileFileName(state.meta.profilNom);
    a.click();
    URL.revokeObjectURL(url);
    showToast('Fichier JSON exporté !');
  });

  document.getElementById('input-import-json').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (!parsed.patrimoine || !parsed.budget) throw new Error('Format invalide');
        state = normalizeProfileData(parsed, false);
        if (!state.meta.prenom && !state.meta.nom && (!state.meta.profilNom || state.meta.profilNom === 'Nouveau profil')) {
          state.meta.prenom = 'Mon profil';
          state.meta.profilNom = 'Mon profil';
        }
        isFreshInstall = false;
        saveState();
        applyTheme(state.meta.theme || 'dark');
        applyComplexityMode(resolveProfileUiMode(state.meta));
        updateHeaderProfileBadge();
        renderCurrentView();
        showToast('Données JSON importées avec succès !');
      } catch (err) {
        showToast('Fichier JSON invalide', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  document.getElementById('btn-reset-data').addEventListener('click', () => {
    if (!confirm("Effacer toutes les données locales et remettre PatriFlow à zéro ?")) return;
    localStorage.removeItem(PROFILES_KEY);
    localStorage.removeItem(STORAGE_KEY);
    clearProfilesStoreFromIDB();
    profilesStore = { activeId: '', profiles: {} };
    state = structuredClone(DEFAULT_DATA);
    isFreshInstall = true;
    applyTheme('light');
    const hName = document.getElementById('header-profile-name');
    if (hName) hName.textContent = 'Espace vierge';
    renderCurrentView();
    openOnboardingModal(0);
    showToast('Application remise à zéro');
  });

  window.addEventListener('resize', resizeAllCharts);

  // Bouton Dupliquer le mois précédent (Budget Bankin')
  document.getElementById('btn-duplicate-prev-month').addEventListener('click', openDuplicateMonthModal);
  document.getElementById('btn-close-dup-modal').addEventListener('click', closeDuplicateMonthModal);
  document.getElementById('btn-cancel-dup-modal').addEventListener('click', closeDuplicateMonthModal);
  document.getElementById('dup-month-form').addEventListener('submit', e => {
    e.preventDefault();
    const chosen = document.querySelector('input[name="dup-mode"]:checked')?.value || 'caps_only';
    executeDuplicatePreviousMonth(chosen);
  });

  // Sous-popin Calculatrice de sous-charges & Marge supplémentaire (Mode Expert)
  document.getElementById('btn-close-subcharges-modal').addEventListener('click', closeSubchargesModal);
  document.getElementById('btn-cancel-subcharges').addEventListener('click', closeSubchargesModal);
  document.getElementById('btn-add-subcharge-row').addEventListener('click', addSubchargeRow);
  document.getElementById('subcharges-marge').addEventListener('input', updateSubchargesTotalPreview);
  document.getElementById('btn-apply-subcharges').addEventListener('click', applySubchargesToExpected);

  // Fermeture du menu déroulant Thèmes au clic extérieur
  document.addEventListener('click', e => {
    const wrap = document.getElementById('theme-dropdown-wrap');
    if (wrap && !wrap.contains(e.target)) closeThemeDropdown();
  });

  // Liaison temps réel Compte courant <-> Budget mensuel dans la modale Actif
  const assetPocheSel = document.getElementById('asset-poche');
  const assetSyncChk = document.getElementById('asset-sync-budget');
  if (assetPocheSel) assetPocheSel.addEventListener('change', updateAssetModalContext);
  if (assetSyncChk) assetSyncChk.addEventListener('change', updateAssetBudgetSyncVisibility);
  const assetCoChk = document.getElementById('asset-coowned');
  if (assetCoChk) assetCoChk.addEventListener('change', updateAssetBudgetSyncVisibility);
  const assetNomInput = document.getElementById('asset-nom');
  if (assetNomInput) assetNomInput.addEventListener('input', updateAssetModalContext);

  // Bouton Liaison Disque Directe + Cloud personnel Google Drive
  updateDiskSyncUI();
  if (typeof window.pfGDriveInit === 'function') window.pfGDriveInit();
  if (typeof window.pfFoyerInit === 'function') window.pfFoyerInit();
  document.getElementById('btn-link-disk').addEventListener('click', linkDiskFolder);
  // Hydratation résiliente au démarrage (IndexedDB + dossier disque data/) — évite tout retour à zéro après rafraîchissement !
  (async () => {
    if (isFreshInstall) {
      const idbStore = await loadProfilesStoreFromIDB();
      if (idbStore && idbStore.profiles && Object.keys(idbStore.profiles).length > 0) {
        profilesStore = idbStore;
        const keys = Object.keys(profilesStore.profiles);
        keys.forEach((k, idx) => {
          profilesStore.profiles[k] = normalizeProfileData(profilesStore.profiles[k], idx === 0);
        });
        const activeId = profilesStore.profiles[profilesStore.activeId] ? profilesStore.activeId : keys[0];
        profilesStore.activeId = activeId;
        state = profilesStore.profiles[activeId];
        isFreshInstall = false;
        try {
          localStorage.setItem(PROFILES_KEY, JSON.stringify(profilesStore));
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (e) {}
        applyTheme(state.meta.theme || 'dark');
        applyComplexityMode(resolveProfileUiMode(state.meta));
        applyPrivacyMode(Boolean(state.meta.privacyMode));
        updateHeaderProfileBadge();
        renderCurrentView();
      }
    }

    const isDriveActive = typeof window.pfGDriveIsConfigured === 'function' && window.pfGDriveIsConfigured();
    const handle = isDriveActive ? null : await loadDirHandleFromIDB();
    if (handle) {
      rememberedDirHandle = handle;
      try {
        const perm = await handle.queryPermission({ mode: 'readwrite' });
        if (perm === 'granted') {
          diskDirHandle = handle;
          await syncAllProfilesWithDiskFolder();
        }
      } catch (e) {}
      updateDiskSyncUI();
      if (typeof renderMinimalActiveView === 'function') renderMinimalActiveView();
    }

    if (isFreshInstall) {
      openOnboardingModal(0);
      updateDiskSyncUI();
    } else {
      setTimeout(() => maybeShowDailyWelcome(), 380);
    }
  })();

  // Badge Profil central & Switcher d'utilisateurs
  updateHeaderProfileBadge();
  document.getElementById('btn-header-profile').addEventListener('click', openProfilesModal);
  document.getElementById('btn-open-profiles-sidebar').addEventListener('click', openProfilesModal);
  document.getElementById('btn-close-profiles-modal').addEventListener('click', closeProfilesModal);
  document.getElementById('btn-profiles-create-new').addEventListener('click', () => {
    closeProfilesModal();
    openOnboardingModal(1);
  });
  document.getElementById('btn-profiles-edit-current').addEventListener('click', () => {
    closeProfilesModal();
    openEditProfileModal();
  });

  document.getElementById('btn-close-edit-profile-modal').addEventListener('click', closeEditProfileModal);
  document.getElementById('btn-cancel-edit-profile').addEventListener('click', closeEditProfileModal);
  document.getElementById('btn-ep-change-pwd').addEventListener('click', () => {
    const curUid = isValidUserId10(state.meta.uid) ? state.meta.uid : (profilesStore.activeId || generateUserId10());
    if (!profilesStore.profiles[curUid]) profilesStore.profiles[curUid] = state;
    closeEditProfileModal();
    openPasswordModal({
      mode: 'edit',
      profileId: curUid,
      onSuccess: () => {
        updateHeaderProfileBadge();
        showToast('Mot de passe mis à jour !', 'success');
      }
    });
  });

  document.getElementById('edit-profile-form').addEventListener('submit', e => {
    e.preventDefault();
    if ((typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive()) || (state && state.meta && state.meta.isFoyerView)) {
      closeEditProfileModal();
      if (typeof window.openFoyerConfigModal === 'function') window.openFoyerConfigModal();
      return;
    }
    const prenom = (document.getElementById('ep-prenom').value || '').trim();
    const nom = (document.getElementById('ep-nom').value || '').trim();
    const ageRaw = parseInt(document.getElementById('ep-age').value, 10);
    const age = (!isNaN(ageRaw) && ageRaw > 0 && ageRaw <= 125) ? ageRaw : null;

    if (!prenom && !nom) {
      showToast('Veuillez renseigner au moins un prénom ou un nom.', 'error');
      return;
    }

    const epGenderEl = document.querySelector('input[name="ep-gender"]:checked');
    state.meta.prenom = prenom;
    state.meta.nom = nom;
    state.meta.age = age;
    state.meta.gender = epGenderEl ? epGenderEl.value : '';
    const epJrEl = document.getElementById('ep-is-junior');
    if (epJrEl) {
      const wasJr = Boolean(state.meta.isJunior);
      state.meta.isJunior = Boolean(epJrEl.checked);
      if (state.meta.isJunior && !wasJr) {
        state.meta.uiMode = 'minimal';
        state.meta.simplifiedMode = true;
        if (typeof applyComplexityMode === 'function') applyComplexityMode('minimal');
      }
    }
    if (typeof window.pfGetPendingProfilePhoto === 'function') {
      const ph = window.pfGetPendingProfilePhoto('edit');
      state.meta.avatarPhoto = ph.avatarPhoto;
      state.meta.avatarSource = ph.avatarSource;
      state.meta.avatarCrop = ph.avatarCrop;
    }
    state.meta.profilNom = formatDisplayFullName(state.meta);
    if (!isValidUserId10(state.meta.uid)) {
      state.meta.uid = generateUserId10();
    }
    state.meta.fileName = buildProfileFileName(state.meta.uid);
    profilesStore.activeId = state.meta.uid;
    profilesStore.profiles[state.meta.uid] = state;

    saveState();
    updateHeaderProfileBadge();
    closeEditProfileModal();
    if (typeof window.pfSyncJuniorMode === 'function') window.pfSyncJuniorMode();
    showToast('Profil mis à jour !', 'success');
  });

  document.getElementById('btn-profiles-set-pwd').addEventListener('click', () => {
    const curUid = isValidUserId10(state.meta.uid) ? state.meta.uid : profilesStore.activeId;
    if (!curUid || !profilesStore.profiles[curUid]) {
      closeProfilesModal();
      openOnboardingModal(1);
      return;
    }
    const alreadyHas = Boolean(profilesStore.profiles[curUid]?.meta?.password);
    closeProfilesModal();
    openPasswordModal({
      mode: alreadyHas ? 'edit' : 'set',
      profileId: curUid,
      onSuccess: () => {
        updateHeaderProfileBadge();
        showToast('Mot de passe enregistré !', 'success');
      }
    });
  });

  document.getElementById('btn-ob-next-2').addEventListener('click', () => {
    if (validateOnboardingStep1()) showOnboardingStep(2);
  });

  // Popin Mot de passe
  document.getElementById('btn-close-pwd-modal').addEventListener('click', closePasswordModal);
  document.getElementById('btn-pwd-cancel').addEventListener('click', closePasswordModal);
  document.getElementById('btn-pwd-skip').addEventListener('click', () => {
    const cb = pendingPwdAction && pendingPwdAction.onSuccess;
    closePasswordModal();
    if (cb) cb();
  });
  document.getElementById('pwd-form').addEventListener('submit', e => {
    e.preventDefault();
    if (!pendingPwdAction) return;
    const curVal = (document.getElementById('pwd-current-input').value || '').trim();
    const val = (document.getElementById('pwd-input').value || '').trim();
    const confirmVal = (document.getElementById('pwd-confirm-input').value || '').trim();
    const errEl = document.getElementById('pwd-error-msg');
    const prof = profilesStore.profiles[pendingPwdAction.profileId];
    if (!prof) return;

    if (pendingPwdAction.mode === 'verify') {
      if (!val || val !== (prof.meta.password || '')) {
        errEl.textContent = 'Mot de passe incorrect.';
        errEl.classList.remove('hidden');
        return;
      }
      const cb = pendingPwdAction.onSuccess;
      closePasswordModal();
      if (cb) cb();
    } else if (pendingPwdAction.mode === 'edit') {
      const existingPwd = prof.meta.password || '';
      if (existingPwd && curVal !== existingPwd) {
        errEl.textContent = 'Le mot de passe actuel est incorrect.';
        errEl.classList.remove('hidden');
        return;
      }
      if (val !== confirmVal) {
        errEl.textContent = 'Les deux saisies du nouveau mot de passe ne correspondent pas.';
        errEl.classList.remove('hidden');
        return;
      }
      prof.meta.password = val;
      if (pendingPwdAction.profileId === profilesStore.activeId) {
        state.meta.password = val;
      }
      saveState();
      const cb = pendingPwdAction.onSuccess;
      closePasswordModal();
      if (cb) cb();
    } else {
      if (!val) {
        errEl.textContent = 'Veuillez saisir un mot de passe (ou cliquez sur "Plus tard").';
        errEl.classList.remove('hidden');
        return;
      }
      if (val !== confirmVal) {
        errEl.textContent = 'Les deux saisies du mot de passe ne correspondent pas.';
        errEl.classList.remove('hidden');
        return;
      }
      prof.meta.password = val;
      if (pendingPwdAction.profileId === profilesStore.activeId) {
        state.meta.password = val;
      }
      saveState();
      const cb = pendingPwdAction.onSuccess;
      closePasswordModal();
      if (cb) cb();
    }
  });

  // Assistant de démarrage de zéro (Onboarding)
  document.getElementById('btn-start-onboarding').addEventListener('click', () => {
    openOnboardingModal(1);
  });
  document.getElementById('btn-close-onboarding').addEventListener('click', closeOnboardingModal);
  document.getElementById('btn-ob-start-zero').addEventListener('click', () => showOnboardingStep(1));
  document.getElementById('btn-ob-load-demo').addEventListener('click', () => {
    startDemoTour();
  });
  document.getElementById('btn-header-demo-tour').addEventListener('click', () => startDemoTour());
  document.getElementById('btn-sidebar-demo-tour').addEventListener('click', () => {
    if (window.innerWidth < 1024) {
      document.getElementById('sidebar-nav').classList.add('hidden');
      document.getElementById('sidebar-footer').classList.add('hidden');
    }
    startDemoTour();
  });
  document.getElementById('btn-demo-prev').addEventListener('click', () => runDemoStep(demoTourIndex - 1));
  document.getElementById('btn-demo-next').addEventListener('click', () => {
    if (demoTourIndex + 1 < activeDemoSteps.length) runDemoStep(demoTourIndex + 1);
    else stopDemoTour(true);
  });
  document.getElementById('btn-demo-pause').addEventListener('click', toggleDemoTourPause);
  document.getElementById('btn-demo-stop').addEventListener('click', () => stopDemoTour(false));

  document.getElementById('btn-demo-end-close').addEventListener('click', closeDemoEndModal);
  document.getElementById('btn-demo-end-replay').addEventListener('click', () => {
    closeDemoEndModal();
    startDemoTour(activeDemoMode);
  });
  document.getElementById('btn-demo-end-create').addEventListener('click', () => {
    closeDemoEndModal();
    openOnboardingModal(1);
  });
  document.getElementById('input-ob-import-json').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (!parsed.patrimoine || !parsed.budget) throw new Error('Format invalide');
        state = normalizeProfileData(parsed, false);
        if (!state.meta.prenom && !state.meta.nom && (!state.meta.profilNom || state.meta.profilNom === 'Nouveau profil')) {
          state.meta.prenom = 'Mon profil';
          state.meta.profilNom = 'Mon profil';
        }
        isFreshInstall = false;
        saveState();
        applyTheme(state.meta.theme || 'dark');
        applyComplexityMode(resolveProfileUiMode(state.meta));
        updateHeaderProfileBadge();
        closeOnboardingModal();
        renderCurrentView();
        showToast('Sauvegarde JSON importée avec succès !');
      } catch (err) {
        showToast('Fichier JSON invalide', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });
  document.getElementById('btn-ob-finish').addEventListener('click', finishOnboarding);

  if (isFreshInstall) {
    const hName = document.getElementById('header-profile-name');
    if (hName) hName.textContent = 'Espace vierge';
    const dFile = document.getElementById('disk-sync-file');
    if (dFile) dFile.textContent = 'aucun-profil.json';
  }
  renderDashboard();
  lucide.createIcons();

  // L'ouverture éventuelle de l'onboarding est désormais gérée après vérification IndexedDB + dossier data/ ci-dessus.
});

/* ============================================================================
 * V6.1.1 : POP-IN DE BIENVENUE QUOTIDIENNE (1re visite du jour · 20 phrases)
 * ============================================================================ */
const DAILY_WELCOME_QUOTES = [
  "Chaque euro mis de côté aujourd'hui achète un peu plus de liberté pour demain.",
  "La régularité bat toujours le timing : c'est la constance qui construit les grands patrimoines.",
  "Piloter son budget, ce n'est pas se priver — c'est décider consciemment de ce qui compte vraiment.",
  "Les intérêts composés sont discrets au début, puis impossibles à arrêter. Laissez le temps jouer pour vous.",
  "Prendre deux minutes pour suivre ses finances, c'est déjà prendre une longueur d'avance.",
  "Un objectif chiffré et suivi de près n'est plus un rêve : c'est un plan en marche.",
  "Votre épargne de précaution est le meilleur amortisseur contre les imprévus du quotidien.",
  "On ne contrôle pas les marchés, mais on contrôle son épargne, sa stratégie et son sang-froid.",
  "Ce qui se mesure s'améliore : garder une vue claire sur ses comptes change déjà la donne.",
  "Le meilleur moment pour planter un arbre financier était hier. Le deuxième meilleur moment, c'est aujourd'hui.",
  "Les petits versements réguliers finissent toujours par créer de grandes différences.",
  "Savoir exactement où va votre argent est le premier pas vers la sérénité financière.",
  "Un patrimoine solide se bâtit brique par brique, jamais sur un coup de chance.",
  "Votre futur vous remerciera pour chaque bonne habitude prise aujourd'hui.",
  "L'argent est un excellent serviteur quand il suit vos projets, jamais l'inverse.",
  "Ne regardez pas seulement ce qu'il reste à parcourir : mesurez déjà tout le chemin accompli.",
  "Investir sur le long terme, c'est ignorer les vagues du jour pour profiter de la marée montante.",
  "Automatiser ses bons réflexes d'épargne, c'est s'offrir la paix d'esprit sans effort.",
  "Un euro qui travaille pour vous aujourd'hui est un allié qui ne prend jamais de vacances.",
  "Clarifier ses chiffres, c'est transformer le flou en décisions simples et confiantes."
];

function drawNextDailyQuote() {
  const DECK_KEY = 'patriflow_welcome_deck_v611';
  let deck = [];
  try {
    const raw = localStorage.getItem(DECK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) deck = parsed.filter(i => Number.isInteger(i) && i >= 0 && i < DAILY_WELCOME_QUOTES.length);
    }
  } catch (e) {}

  if (deck.length === 0) {
    deck = DAILY_WELCOME_QUOTES.map((_, idx) => idx);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  }

  const nextIdx = deck.pop();
  try {
    localStorage.setItem(DECK_KEY, JSON.stringify(deck));
  } catch (e) {}
  return DAILY_WELCOME_QUOTES[nextIdx] || DAILY_WELCOME_QUOTES[0];
}

function maybeShowDailyWelcome() {
  if (isDemoTourActive) return;
  const obModal = document.getElementById('onboarding-modal');
  const pwdModal = document.getElementById('password-modal');
  if (obModal && !obModal.classList.contains('hidden')) return;
  if (pwdModal && !pwdModal.classList.contains('hidden')) return;

  const uid = (state && state.meta && state.meta.uid) ? state.meta.uid : 'default';
  const today = getLocalTodayStr();
  const seenKey = `patriflow_daily_welcome_${uid}`;
  try {
    if (localStorage.getItem(seenKey) === today) return;
    localStorage.setItem(seenKey, today);
  } catch (e) {}

  const modal = document.getElementById('daily-welcome-modal');
  if (!modal) return;

  const prenom = (state && state.meta && state.meta.prenom) ? state.meta.prenom.trim() : '';
  const titleEl = document.getElementById('daily-welcome-title');
  const dateEl = document.getElementById('daily-welcome-date');
  const quoteEl = document.getElementById('daily-welcome-quote');

  if (titleEl) {
    titleEl.textContent = prenom
      ? `Bon retour sur PatriFlow, ${prenom}.`
      : 'Bon retour sur PatriFlow.';
  }
  if (dateEl) {
    const labelDate = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    dateEl.textContent = labelDate.charAt(0).toUpperCase() + labelDate.slice(1);
  }
  if (quoteEl) {
    quoteEl.textContent = `« ${drawNextDailyQuote()} »`;
  }

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function closeDailyWelcomeModal() {
  const modal = document.getElementById('daily-welcome-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function dailyWelcomeSyncAndClose() {
  closeDailyWelcomeModal();
  syncMarketPrices();
}


// ============================================================================
// PatriFlow v16.3.0 — Modale Loupe Plein Écran (Évolution du patrimoine)
// ============================================================================
window.openEvoZoomModal = function () {
  let modal = document.getElementById('pf-evo-zoom-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'pf-evo-zoom-modal';
    modal.className = 'pf-evo-zoom-overlay hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <div class="pf-evo-zoom-dialog" onclick="event.stopPropagation()">
        <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-500/20">
          <div>
            <h3 class="text-sm sm:text-base font-display font-extrabold min-text-main">🔍 Évolution du patrimoine</h3>
            <p class="text-[11px] min-text-muted">Vue agrandie interactive · touchez une date pour le détail</p>
          </div>
          <div class="flex items-center gap-2">
            <div class="inline-flex items-center gap-1 p-0.5 rounded-xl min-soft-box text-[11px] font-extrabold">
              <button type="button" id="pf-evo-zoom-mode-total" onclick="window._pfSetEvoZoomMode('total')" class="min-seg-btn !py-1 !px-2.5">Total</button>
              <button type="button" id="pf-evo-zoom-mode-stacked" onclick="window._pfSetEvoZoomMode('stacked')" class="min-seg-btn !py-1 !px-2.5">Par enveloppe</button>
            </div>
            <button type="button" onclick="window.pfOpenCapsulesModal && window.pfOpenCapsulesModal(false)" title="Capsules temporelles" class="px-2.5 h-8 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-300 font-extrabold text-xs flex items-center gap-1">⏳</button>
            <button type="button" onclick="window.closeEvoZoomModal()" class="w-8 h-8 rounded-xl min-soft-box min-text-main font-extrabold text-sm flex items-center justify-center" aria-label="Fermer">✕</button>
          </div>
        </div>
        <div class="flex items-center justify-between gap-2 px-4 pt-2.5">
          <div id="pf-evo-zoom-ranges" class="flex items-center gap-1.5 text-[11px] font-extrabold">
            ${['1m','3m','6m','1y','all'].map(rk => {
              const lbl = rk === 'all' ? 'Tout' : rk.toUpperCase().replace('Y','A');
              return `<button type="button" data-range="${rk}" onclick="window._pfSetEvoZoomRange('${rk}')" class="px-2.5 py-1 rounded-lg transition min-soft-box min-text-muted">${lbl}</button>`;
            }).join('')}
          </div>
        </div>
        <div class="p-3 sm:p-4 flex-1 min-h-0">
          <div id="pf-evo-zoom-chart" class="w-full" style="height: 58vh; min-height: 300px; max-height: 520px;"></div>
        </div>
      </div>
    `;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) window.closeEvoZoomModal();
    });
    document.body.appendChild(modal);
  }
  modal.classList.remove('hidden');
  requestAnimationFrame(() => {
    modal.classList.add('is-open');
    window._pfRefreshEvoZoomChart();
  });
  if (typeof playFX === 'function') playFX('tab');
};

window.closeEvoZoomModal = function () {
  const modal = document.getElementById('pf-evo-zoom-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  setTimeout(() => modal.classList.add('hidden'), 180);
};

window._pfRefreshEvoZoomChart = function () {
  const btnTot = document.getElementById('pf-evo-zoom-mode-total');
  const btnStk = document.getElementById('pf-evo-zoom-mode-stacked');
  if (btnTot) btnTot.classList.toggle('active', currentEvoMode !== 'stacked');
  if (btnStk) btnStk.classList.toggle('active', currentEvoMode === 'stacked');
  const rangeWrap = document.getElementById('pf-evo-zoom-ranges');
  if (rangeWrap) {
    rangeWrap.querySelectorAll('button[data-range]').forEach(b => {
      const act = b.dataset.range === currentEvoRange;
      b.className = 'px-2.5 py-1 rounded-lg transition ' + (act ? 'bg-blue-600 text-white' : 'min-soft-box min-text-muted');
    });
  }
  setTimeout(() => {
    renderEvolutionChart('evoZoomModal', 'pf-evo-zoom-chart');
    if (echartsInstances.evoZoomModal) echartsInstances.evoZoomModal.resize();
  }, 50);
};

window._pfSetEvoZoomMode = function (mode) {
  currentEvoMode = mode === 'stacked' ? 'stacked' : 'total';
  window._pfRefreshEvoZoomChart();
  if (document.getElementById('min-home-chart-evolution')) {
    renderEvolutionChart('minHomeEvo', 'min-home-chart-evolution');
  }
  if (document.getElementById('chart-evolution')) {
    renderEvolutionChart('evolution', 'chart-evolution');
  }
};

window._pfSetEvoZoomRange = function (range) {
  currentEvoRange = range;
  window._pfRefreshEvoZoomChart();
  if (document.getElementById('min-home-chart-evolution')) {
    renderEvolutionChart('minHomeEvo', 'min-home-chart-evolution');
  }
  if (document.getElementById('chart-evolution')) {
    renderEvolutionChart('evolution', 'chart-evolution');
  }
};


// ============================================================================
// PatriFlow v16.3.0 — Modale Grand Format « Analyses Immobilières » (Gestion)
// ============================================================================
window.openImmoAnalysesModal = function (propId) {
  const list = typeof getActiveImmoList === 'function' ? getActiveImmoList() : (state.immobilier || []);
  const prop = list.find(p => String(p.id) === String(propId)) || list[0];
  if (!prop) return;

  const escTxt = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const scope = typeof immoScope !== 'undefined' ? immoScope : 'part';
  const isPart = scope === 'part';
  const m = getImmoPropertyMetrics(prop, selectedMonth);
  const propMult = isPart ? m.ratio : 1;
  const credMult = isPart ? m.creditRatio : 1;
  const scopeLbl = isPart ? 'Ma part' : '100 %';
  const creditDiffers = m.isCoprop && Math.abs(m.creditRatio - m.ratio) > 0.002;
  const copropLabel = escTxt(prop.coProprietaire || 'Co-propriétaire');

  let modal = document.getElementById('pf-immo-analyses-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'pf-immo-analyses-modal';
    modal.className = 'pf-evo-zoom-overlay hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.addEventListener('click', (e) => {
      if (e.target === modal) window.closeImmoAnalysesModal();
    });
    document.body.appendChild(modal);
  }

  // Nettoyer d'éventuelles instances ECharts / Highcharts liées à l'ancien DOM
  if (typeof echartsInstances !== 'undefined') {
    ['immoModalAmort', 'immoModalCf'].forEach(k => {
      if (echartsInstances[k]) {
        try { echartsInstances[k].dispose(); } catch (_) {}
        delete echartsInstances[k];
      }
    });
  }
  if (typeof highchartsInstances !== 'undefined' && highchartsInstances.immoModalCf3d) {
    try { highchartsInstances.immoModalCf3d.destroy(); } catch (_) {}
    delete highchartsInstances.immoModalCf3d;
  }

  const cfVal = isPart ? m.myCashflow : m.cashflow100;
  const cfSign = cfVal >= 0 ? '+' : '';
  const cfColor = cfVal >= 0 ? 'text-emerald-500' : 'text-rose-500';
  const dispSorties = isPart ? m.mySorties : m.sortiesTotales100;
  const fraisTotal = Number(prop.fraisNotaire || 0) + Number(prop.fraisGarantie || 0) + Number(prop.fraisDossier || 0) + Number(prop.autresFrais || 0);
  const subTxt = `${prop.surface ? prop.surface + ' m² · ' : ''}${isPart && m.isCoprop ? 'Ma part ' + Math.round(m.ratio * 100) + ' %' : '100 %'} · Rdt net ${m.rendementNet.toFixed(1).replace('.', ',')} %`;

  const loyersList = Array.isArray(prop.loyers) && prop.loyers.length > 0 ? prop.loyers : [];
  const loyersRowsHtml = loyersList.length > 0
    ? loyersList.map(l => {
        const lVal = Number(l.montant || 0) * propMult;
        return `<div class="flex items-center justify-between py-1 border-b border-slate-500/15 last:border-0">
          <span class="min-text-main font-semibold truncate pr-2">${escTxt(l.locataire || 'Locataire')}</span>
          <span class="font-bold text-emerald-500 shrink-0 pf-secret">+${formatEuro(lVal)}</span>
        </div>`;
      }).join('')
    : `<div class="flex items-center justify-between py-1">
         <span class="min-text-muted">Loyer mensuel</span>
         <span class="font-bold text-emerald-500 pf-secret">+${formatEuro(m.loyerMensuel100 * propMult)}</span>
       </div>`;

  modal.innerHTML = `
    <div class="pf-evo-zoom-dialog" onclick="event.stopPropagation()">
      <div class="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-500/20 shrink-0">
        <div class="min-w-0">
          <h3 class="text-sm sm:text-base font-display font-extrabold min-text-main truncate">📊 ${escTxt(prop.nom || 'Bien immobilier')}</h3>
          <p class="text-[11px] min-text-muted truncate">${subTxt} · <span class="font-extrabold ${cfColor}">CF ${cfSign}${formatEuroRound(cfVal)}/m</span></p>
        </div>
        <button type="button" onclick="window.closeImmoAnalysesModal()" class="w-8 h-8 rounded-xl min-soft-box min-text-main font-extrabold text-sm flex items-center justify-center shrink-0" aria-label="Fermer">✕</button>
      </div>
      <div id="pf-immo-modal-scroll" class="p-3 sm:p-4 overflow-y-auto space-y-3">
        <!-- Récapitulatif financier complet (identique au mode Expertise) -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          <!-- 1. Loyers -->
          <div class="pf-card min-card p-3 space-y-1">
            <div class="flex items-center justify-between font-extrabold uppercase tracking-wider text-emerald-500 mb-1">
              <span>Loyers (${scopeLbl})</span>
              <span class="pf-secret">${formatEuro(m.loyerMensuel100 * propMult)}/m</span>
            </div>
            <div>${loyersRowsHtml}</div>
          </div>

          <!-- 2. Sorties -->
          <div class="pf-card min-card p-3 space-y-1">
            <div class="flex items-center justify-between font-extrabold uppercase tracking-wider text-rose-500 mb-1">
              <span>Sorties (${scopeLbl})</span>
              <span class="pf-secret">-${formatEuro(dispSorties)}/m</span>
            </div>
            <div class="flex justify-between"><span class="min-text-muted">Crédit mensuel${creditDiffers && isPart ? ` (${(m.creditRatio * 100).toFixed(1).replace('.', ',')}%)` : ''}</span><span class="font-bold min-text-main pf-secret">-${formatEuro(m.creditM * credMult)}</span></div>
            <div class="flex justify-between"><span class="min-text-muted">Copropriété (mens.)</span><span class="font-semibold min-text-main pf-secret">-${formatEuro(m.coproM * propMult)}</span></div>
            <div class="flex justify-between"><span class="min-text-muted">Impôts locaux (mens.)</span><span class="font-semibold min-text-main pf-secret">-${formatEuro(m.impotsM * propMult)}</span></div>
            <div class="flex justify-between"><span class="min-text-muted">Charges annexes (mens.)</span><span class="font-semibold min-text-main pf-secret">-${formatEuro(m.annexesM * propMult)}</span></div>
            ${m.assurM > 0 ? `<div class="flex justify-between"><span class="min-text-muted">Assurance prêt</span><span class="font-semibold min-text-main pf-secret">-${formatEuro(m.assurM * credMult)}</span></div>` : ''}
          </div>

          <!-- 3. Synthèse & Acquisition -->
          <div class="pf-card min-card p-3 space-y-1">
            <div class="font-extrabold uppercase tracking-wider text-blue-500 mb-1">Synthèse & Acquisition</div>
            <div class="flex justify-between"><span class="min-text-muted">Prix d'achat</span><span class="font-bold min-text-main pf-secret">${formatEuroRound(prop.prixAchat)}</span></div>
            <div class="flex justify-between"><span class="min-text-muted">Frais notaire + banque</span><span class="font-semibold min-text-main pf-secret">${formatEuroRound(fraisTotal)}</span></div>
            <div class="flex justify-between"><span class="min-text-muted">Mon apport${m.isCoprop ? ' / Global' : ''}</span><span class="font-bold text-blue-500 pf-secret">${formatEuroRound(m.apportPerso)}${m.isCoprop ? ' / ' + formatEuroRound(m.apportGlobal) : ''}</span></div>
            ${creditDiffers ? `<div class="flex justify-between"><span class="min-text-muted">Crédit (Moi / ${copropLabel})</span><span class="font-semibold min-text-main pf-secret">${formatEuroRound(m.myLoanInit)} / ${formatEuroRound(m.copropLoanInit)}</span></div>` : ''}
            <div class="flex justify-between pt-1 border-t border-slate-500/20"><span class="min-text-muted">Rendement brut / net</span><span class="font-extrabold min-text-main">${m.rendementBrut.toFixed(1).replace('.', ',')}% / ${m.rendementNet.toFixed(1).replace('.', ',')}%</span></div>
            <div class="flex justify-between"><span class="min-text-muted">Cash-flow (${scopeLbl})</span><span class="font-extrabold ${cfColor} pf-secret">${cfSign}${formatEuro(cfVal)}/m</span></div>
          </div>
        </div>

        <!-- Graphique 1 : Amortissement du crédit -->
        <div class="pf-card min-card p-3.5 space-y-1.5">
          <div class="text-xs font-display font-extrabold min-text-main">Évolution du crédit & Capital amorti</div>
          <div class="text-[10.5px] min-text-muted">Trajectoire de remboursement jusqu'à la fin du prêt</div>
          <div id="pf-immo-modal-amort-chart" class="w-full" style="height: 250px; min-height: 250px;"></div>
        </div>

        <!-- Graphique 2 : Décomposition mensuelle 3D -->
        <div class="pf-card min-card p-3.5 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="text-xs font-display font-extrabold min-text-main">Décomposition mensuelle (Loyers vs Charges)</div>
              <div class="text-[10.5px] min-text-muted">Colonnes 3D haute définition de votre cash-flow mensuel</div>
            </div>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-500 shrink-0">3D Design</span>
          </div>
          <div id="pf-immo-modal-cf-chart" class="w-full" style="height: 250px; min-height: 250px;"></div>
        </div>
      </div>
    </div>
  `;

  modal.classList.remove('hidden');
  const scrollWrap = document.getElementById('pf-immo-modal-scroll');
  if (scrollWrap) scrollWrap.scrollTop = 0;

  requestAnimationFrame(() => {
    modal.classList.add('is-open');
    setTimeout(() => {
      const tok = getChartThemeTokens();
      const textColor = tok.text;
      const gridColor = tok.grid;

      // 1. Graphique Amortissement du crédit (mêmes clés exactes chartRemaining / chartAmortized que Expertise)
      try {
        const amortEl = document.getElementById('pf-immo-modal-amort-chart');
        const chartYears = Array.isArray(m.loan?.chartYears) ? m.loan.chartYears : [];
        const rawRem = Array.isArray(m.loan?.chartRemaining) ? m.loan.chartRemaining : [];
        const rawAmo = Array.isArray(m.loan?.chartAmortized) ? m.loan.chartAmortized : [];

        if (amortEl && typeof echarts !== 'undefined' && chartYears.length > 0) {
          const remSeries = rawRem.map(v => Math.round(v * credMult));
          const amoSeries = rawAmo.map(v => Math.round(v * credMult));
          const curYearStr = String(new Date().getFullYear());
          const hasCurYear = chartYears.includes(curYearStr);
          let crossIdx = -1;
          for (let idx = 0; idx < remSeries.length; idx++) {
            if (amoSeries[idx] >= remSeries[idx]) { crossIdx = idx; break; }
          }
          const amortChart = echarts.init(amortEl);
          if (typeof echartsInstances !== 'undefined') echartsInstances.immoModalAmort = amortChart;
          amortChart.setOption({
            backgroundColor: 'transparent',
            tooltip: {
              trigger: 'axis',
              backgroundColor: '#0F172A',
              borderWidth: 0,
              textStyle: { color: '#fff', fontSize: 12 },
              valueFormatter: v => formatEuroRound(v)
            },
            legend: { bottom: 0, textStyle: { fontSize: 11, color: textColor } },
            grid: { left: 10, right: 16, top: 24, bottom: 34, containLabel: true },
            xAxis: {
              type: 'category',
              boundaryGap: false,
              data: chartYears,
              axisLine: { lineStyle: { color: gridColor } },
              axisLabel: { color: textColor, fontSize: 10 }
            },
            yAxis: {
              type: 'value',
              splitLine: { lineStyle: { color: gridColor, type: 'dashed' } },
              axisLabel: { color: textColor, fontSize: 10, formatter: v => `${(v / 1000).toFixed(0)} k€` }
            },
            series: [
              {
                name: 'Capital restant dû',
                type: 'line',
                smooth: 0.35,
                symbol: 'circle',
                symbolSize: 5,
                showSymbol: false,
                lineStyle: { width: 3.5, color: '#F43F5E', shadowBlur: 10, shadowColor: 'rgba(244,63,94,0.35)' },
                itemStyle: { color: '#F43F5E' },
                areaStyle: {
                  color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: 'rgba(244, 63, 94, 0.38)' },
                    { offset: 1, color: 'rgba(244, 63, 94, 0.02)' }
                  ])
                },
                markLine: hasCurYear ? {
                  symbol: ['none', 'none'],
                  silent: true,
                  lineStyle: { type: 'dashed', color: '#3B82F6', width: 1.5 },
                  label: { formatter: "Aujourd'hui", color: '#3B82F6', fontSize: 10, fontWeight: 700, position: 'insideEndTop' },
                  data: [{ xAxis: curYearStr }]
                } : undefined,
                data: remSeries
              },
              {
                name: 'Capital amorti',
                type: 'line',
                smooth: 0.35,
                symbol: 'circle',
                symbolSize: 5,
                showSymbol: false,
                lineStyle: { width: 3.5, color: '#10B981', shadowBlur: 10, shadowColor: 'rgba(16,185,129,0.35)' },
                itemStyle: { color: '#10B981' },
                areaStyle: {
                  color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: 'rgba(16, 185, 129, 0.40)' },
                    { offset: 1, color: 'rgba(16, 185, 129, 0.02)' }
                  ])
                },
                markPoint: crossIdx > 0 ? {
                  symbol: 'pin',
                  symbolSize: 40,
                  itemStyle: { color: '#6366F1' },
                  label: { formatter: '50 %', color: '#fff', fontSize: 9, fontWeight: 800 },
                  data: [{ coord: [chartYears[crossIdx], amoSeries[crossIdx]], name: 'Point de croisement' }]
                } : undefined,
                data: amoSeries
              }
            ]
          }, true);
          amortChart.resize();
        } else if (amortEl) {
          amortEl.innerHTML = '<div class="h-full flex items-center justify-center text-xs min-text-muted">Aucun crédit amortissable renseigné sur ce bien.</div>';
        }
      } catch (errAmort) {
        console.error('[PatriFlow] Erreur graphique amortissement modale:', errAmort);
      }

      // 2. Graphique Décomposition mensuelle 3D (Highcharts 3D + fallback ECharts)
      try {
        const cfCategories = ['Loyers', 'Crédit', 'Copro', 'Impôts', 'Annexes', 'Cash-flow'];
        const cfPoints = [
          { y: Number(((m.loyerMensuel100 || 0) * propMult).toFixed(2)), color: 'rgba(16, 185, 129, 0.88)' },
          { y: Number((((m.creditM || 0) + (m.assurM || 0)) * credMult).toFixed(2)), color: 'rgba(99, 102, 241, 0.88)' },
          { y: Number(((m.coproM || 0) * propMult).toFixed(2)), color: 'rgba(245, 158, 11, 0.88)' },
          { y: Number(((m.impotsM || 0) * propMult).toFixed(2)), color: 'rgba(236, 72, 153, 0.88)' },
          { y: Number(((m.annexesM || 0) * propMult).toFixed(2)), color: 'rgba(6, 182, 212, 0.88)' },
          { y: Number((cfVal || 0).toFixed(2)), color: cfVal >= 0 ? 'rgba(37, 99, 235, 0.90)' : 'rgba(244, 63, 94, 0.90)' }
        ];
        const cfEl = document.getElementById('pf-immo-modal-cf-chart');
        let hcOk = false;
        if (cfEl && typeof Highcharts !== 'undefined') {
          try {
            const hcInst = Highcharts.chart(cfEl, {
              chart: {
                type: 'column',
                backgroundColor: 'transparent',
                options3d: { enabled: true, alpha: 14, beta: 14, depth: 52, viewDistance: 26 }
              },
              title: { text: null },
              credits: { enabled: false },
              legend: { enabled: false },
              xAxis: {
                categories: cfCategories,
                labels: { style: { color: textColor, fontSize: '11px', fontWeight: '700' } },
                gridLineColor: gridColor
              },
              yAxis: {
                title: { text: null },
                labels: { style: { color: textColor, fontSize: '10px' }, formatter: function () { return `${Math.round(this.value)} €`; } },
                gridLineColor: gridColor
              },
              tooltip: {
                backgroundColor: '#0F172A',
                borderWidth: 0,
                style: { color: '#F8FAFC', fontSize: '12px' },
                pointFormatter: function () {
                  const hide = document.documentElement.classList.contains('privacy-mode');
                  return `${this.category} : <b>${hide ? '••• €' : formatEuro(this.y)}</b>`;
                }
              },
              plotOptions: {
                column: {
                  depth: 32,
                  borderRadius: 4,
                  dataLabels: {
                    enabled: true,
                    formatter: function () {
                      if (document.documentElement.classList.contains('privacy-mode')) return '•••';
                      return `${Math.round(this.y)} €`;
                    },
                    style: { color: textColor, textOutline: 'none', fontSize: '10px', fontWeight: '700' }
                  }
                }
              },
              series: [{ name: 'Mensuel', data: cfPoints }]
            });
            if (typeof highchartsInstances !== 'undefined') highchartsInstances.immoModalCf3d = hcInst;
            hcOk = true;
          } catch (_) {
            hcOk = false;
          }
        }
        if (!hcOk && cfEl && typeof echarts !== 'undefined') {
          const cfChart = echarts.init(cfEl);
          if (typeof echartsInstances !== 'undefined') echartsInstances.immoModalCf = cfChart;
          cfChart.setOption({
            backgroundColor: 'transparent',
            tooltip: { trigger: 'axis', valueFormatter: v => formatEuro(v) },
            grid: { left: 10, right: 12, top: 20, bottom: 26, containLabel: true },
            xAxis: { type: 'category', data: cfCategories, axisLabel: { color: textColor, fontSize: 10.5 } },
            yAxis: { type: 'value', axisLabel: { color: textColor, fontSize: 10.5 } },
            series: [{
              type: 'bar',
              data: cfPoints.map(p => ({ value: p.y, itemStyle: { color: p.color, borderRadius: [6, 6, 0, 0] } }))
            }]
          }, true);
          cfChart.resize();
        }
      } catch (errCf) {
        console.error('[PatriFlow] Erreur graphique cashflow 3D modale:', errCf);
      }
    }, 100);
  });
  if (typeof playFX === 'function') playFX('tab');
};

window.closeImmoAnalysesModal = function () {
  const modal = document.getElementById('pf-immo-analyses-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  setTimeout(() => modal.classList.add('hidden'), 180);
};


// ============================================================================
// PatriFlow v16.3.0 — Multi-Comptes Courants (Liquidités), Co-détention 50 %
// & Exclusion Patrimoine : Helpers + Pop-ins Opérations & Historique
// ============================================================================
function isLiquidityPoche(pocheKey, pocheObj = null) {
  if (pocheKey === 'compte_courant' || pocheKey === 'livrets') return true;
  const p = pocheObj || (state && state.patrimoine && state.patrimoine[pocheKey]);
  if (!p) return false;
  if (p.isInvestment === false) return true;
  const risk = String(p.categorieRisque || '').toLowerCase();
  return risk.includes('liquidit') || risk.includes('sécuris') || risk.includes('securis')
    || risk.includes('précaution') || risk.includes('precaution');
}

function isSavingsAccountPoche(pocheKey, pocheObj = null) {
  if (pocheKey === 'compte_courant') return false;
  return isLiquidityPoche(pocheKey, pocheObj);
}

function getAssetPatrimoineFactor(pocheKey, asset, pocheObj = null) {
  if (!asset || asset.excludeFromPatrimoine || asset._foyerPrivateChecking) return 0;
  if (asset.coOwned && isLiquidityPoche(pocheKey, pocheObj)) return 0.5;
  return 1;
}

function getAssetEffectiveActuel(pocheKey, asset, pocheObj = null) {
  const f = getAssetPatrimoineFactor(pocheKey, asset, pocheObj);
  return Number(((Number(asset && asset.actuel) || 0) * f).toFixed(2));
}

function getAssetEffectiveInvesti(pocheKey, asset, pocheObj = null) {
  const f = getAssetPatrimoineFactor(pocheKey, asset, pocheObj);
  return Number(((Number(asset && asset.investi) || 0) * f).toFixed(2));
}

function findAssetByKeys(pocheKey, assetId) {
  const poche = state && state.patrimoine && state.patrimoine[pocheKey];
  if (!poche || !Array.isArray(poche.actifs)) return { poche: null, asset: null };
  const asset = poche.actifs.find(a => String(a.id) === String(assetId)) || null;
  return { poche, asset };
}

function getAccountOpBalanceDelta(op) {
  if (!op) return 0;
  const amt = Math.abs(Number(op.montant || 0));
  return op.type === 'revenu' ? amt : -amt;
}

function _pfEscAcc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

let pfAccOpCtx = null;   // { pocheKey, assetId, editOpId, isSynced, type, depenseTag }
let pfAccHistCtx = null; // { pocheKey, assetId, monthFilter, searchQuery }

window.openAccountOpModal = function (pocheKey, assetId, editOpId = null) {
  if (typeof window.pfFoyerGuardWrite === 'function' && window.pfFoyerGuardWrite()) return;
  if (typeof isMinimalMode === 'function' && isMinimalMode()) return;
  const { poche, asset } = findAssetByKeys(pocheKey, assetId);
  if (!poche || !asset) return;
  const isSynced = Boolean(asset.syncWithBudget);
  if (isSynced && !editOpId) {
    return;
  }

  const mbSlot = (typeof window.pfMultiBudgetGetSlotForAccount === 'function')
    ? window.pfMultiBudgetGetSlotForAccount(pocheKey, asset)
    : null;
  let existingOp = null;
  if (editOpId !== null && editOpId !== undefined) {
    const srcList = mbSlot
      ? (mbSlot.transactions || [])
      : (isSynced ? (state.budget.transactions || []) : (asset.operations || []));
    existingOp = srcList.find(o => String(o.id) === String(editOpId)) || null;
  }

  const isSavingsAcc = isSavingsAccountPoche(pocheKey, poche);
  const initType = existingOp
    ? (isSavingsTx(existingOp) ? (isSavingsAcc ? 'revenu' : 'epargne') : (existingOp.type === 'revenu' ? 'revenu' : 'depense'))
    : (isSavingsAcc ? 'revenu' : 'depense');
  const initTag = (existingOp && existingOp.depenseTag) ? existingOp.depenseTag : 'variable';

  pfAccOpCtx = {
    pocheKey,
    assetId: String(asset.id),
    editOpId: existingOp ? String(existingOp.id) : null,
    isSynced,
    isSavingsAcc,
    type: initType,
    depenseTag: initTag
  };

  let modal = document.getElementById('pf-acc-op-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'pf-acc-op-modal';
    modal.className = 'pf-evo-zoom-overlay hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.addEventListener('click', (e) => {
      if (e.target === modal) window.closeAccountOpModal();
    });
    document.body.appendChild(modal);
  }

  const initDate = existingOp && existingOp.date ? existingOp.date : getLocalTodayStr();
  const initAmt = existingOp ? Number(existingOp.montant || 0) : '';
  const initNote = existingOp ? (existingOp.note || '') : '';
  const initExtraNote = existingOp ? (existingOp.extraNote || '') : '';
  const initNeutral = Boolean(existingOp && existingOp.isNeutral);
  const initCat = existingOp ? (existingOp.categorie || '') : '';
  const isReadOnly = typeof isMinimalMode === 'function' && isMinimalMode();

  const coOwnedPill = (asset.coOwned && isLiquidityPoche(pocheKey, poche))
    ? `<span class="pf-asset-coowned-badge">👥 50 %${asset.coOwnerName ? ' · ' + _pfEscAcc(asset.coOwnerName) : ''}</span>`
    : '';

  const aiBtnHtml = (!isReadOnly && !isSynced && !existingOp)
    ? `<button type="button" onclick="window._pfLaunchAccOpGemini()" class="pf-gi-mobile-pill w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-extrabold active:scale-[0.98] transition">
         <span>✨</span>
         <span>Importer via IA Gemini pour ce compte</span>
       </button>`
    : '';

  modal.innerHTML = `
    <div class="pf-evo-zoom-dialog" style="max-width: 520px;" onclick="event.stopPropagation()">
      <div class="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-500/20 shrink-0">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 flex-wrap">
            <h3 class="text-sm font-display font-extrabold min-text-main truncate">${existingOp ? "Modifier l'opération" : 'Nouvelle opération'} · ${_pfEscAcc(asset.nom)}</h3>
            ${coOwnedPill}
          </div>
          <p class="text-[11px] min-text-muted">Solde réel actuel : <strong class="pf-secret min-text-main">${formatEuro(Number(asset.actuel || 0))}</strong></p>
        </div>
        <button type="button" onclick="window.closeAccountOpModal()" class="w-8 h-8 rounded-xl min-soft-box min-text-main font-extrabold text-sm flex items-center justify-center shrink-0" aria-label="Fermer">✕</button>
      </div>

      <form id="pf-acc-op-form" onsubmit="window._pfSaveAccOp(event)" class="p-4 overflow-y-auto space-y-3">
        ${aiBtnHtml}

        <!-- Type d'opération -->
        <div class="flex items-center gap-1.5">
          ${isSavingsAcc
            ? `<button type="button" id="pf-acc-type-revenu" onclick="window._pfSetAccOpType('revenu')" class="pf-acc-type-pill">+ Versement / Intérêts</button>
               <button type="button" id="pf-acc-type-depense" onclick="window._pfSetAccOpType('depense')" class="pf-acc-type-pill">− Retrait</button>`
            : `<button type="button" id="pf-acc-type-depense" onclick="window._pfSetAccOpType('depense')" class="pf-acc-type-pill">− Dépense</button>
               <button type="button" id="pf-acc-type-revenu" onclick="window._pfSetAccOpType('revenu')" class="pf-acc-type-pill">+ Revenu</button>
               <button type="button" id="pf-acc-type-epargne" onclick="window._pfSetAccOpType('epargne')" class="pf-acc-type-pill">↗ Épargne</button>`
          }
        </div>

        <!-- Montant & Date -->
        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <label class="block text-[11px] font-bold min-text-muted mb-1">Montant (€)</label>
            <input type="number" id="pf-acc-op-amount" step="0.01" min="0.01" required value="${initAmt}" placeholder="0,00" class="pf-input w-full px-3 py-2 text-sm font-extrabold rounded-xl" />
          </div>
          <div>
            <label class="block text-[11px] font-bold min-text-muted mb-1">Date</label>
            <input type="date" id="pf-acc-op-date" required value="${initDate}" class="pf-input w-full px-3 py-2 text-xs font-semibold rounded-xl" />
          </div>
        </div>

        <!-- Catégorie -->
        <div id="pf-acc-op-cat-wrap">
          <label class="block text-[11px] font-bold min-text-muted mb-1">Catégorie</label>
          <select id="pf-acc-op-cat" class="pf-input w-full px-3 py-2 text-xs font-semibold rounded-xl"></select>
        </div>

        <!-- Nature de dépense -->
        <div id="pf-acc-op-tag-wrap" class="space-y-1">
          <span class="block text-[11px] font-bold min-text-muted">Nature de la dépense</span>
          <div class="flex items-center gap-1.5">
            <button type="button" data-acc-tag="variable" onclick="window._pfSetAccOpTag('variable')" class="pf-acc-tag-pill">Variable</button>
            <button type="button" data-acc-tag="fixe" onclick="window._pfSetAccOpTag('fixe')" class="pf-acc-tag-pill">Fixe</button>
            <button type="button" data-acc-tag="exceptionnelle" onclick="window._pfSetAccOpTag('exceptionnelle')" class="pf-acc-tag-pill">Exceptionnelle</button>
          </div>
        </div>

        <!-- Intitulé & Note additionnelle -->
        <div>
          <label class="block text-[11px] font-bold min-text-muted mb-1">Intitulé</label>
          <input type="text" id="pf-acc-op-note" value="${_pfEscAcc(initNote)}" placeholder="Ex: Courses, Loyer, Virement commun..." class="pf-input w-full px-3 py-2 text-xs font-semibold rounded-xl" />
        </div>
        <div>
          <label class="block text-[11px] font-bold min-text-muted mb-1">Note additionnelle (optionnel)</label>
          <input type="text" id="pf-acc-op-extra" value="${_pfEscAcc(initExtraNote)}" placeholder="Détail complémentaire discret..." class="pf-input w-full px-3 py-2 text-xs rounded-xl" />
        </div>

        <!-- Option Neutre -->
        <label class="flex items-center gap-2 text-xs font-semibold min-text-muted cursor-pointer pt-0.5">
          <input type="checkbox" id="pf-acc-op-neutral" ${initNeutral ? 'checked' : ''} class="accent-indigo-500 w-4 h-4 rounded" />
          <span>Transfert interne / Neutre (hors totaux Entrées/Sorties)</span>
        </label>

        <div class="pt-2 flex items-center justify-end gap-2">
          <button type="button" onclick="window.closeAccountOpModal()" class="px-3.5 py-2 text-xs font-bold rounded-xl min-soft-box min-text-main">Annuler</button>
          <button type="submit" class="px-4 py-2 text-xs font-extrabold text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl shadow-md active:scale-95 transition">
            ${existingOp ? 'Mettre à jour' : "Enregistrer l'opération"}
          </button>
        </div>
      </form>
    </div>
  `;

  modal.classList.remove('hidden');
  window._pfSetAccOpType(initType, initCat);
  window._pfSetAccOpTag(initTag);
  requestAnimationFrame(() => {
    modal.classList.add('is-open');
    const amtEl = document.getElementById('pf-acc-op-amount');
    if (amtEl && !existingOp) setTimeout(() => amtEl.focus(), 60);
  });
  if (typeof playFX === 'function') playFX('tab');
};

window.closeAccountOpModal = function () {
  const modal = document.getElementById('pf-acc-op-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  setTimeout(() => modal.classList.add('hidden'), 180);
};

window._pfSetAccOpType = function (type, presetCat = '') {
  if (!pfAccOpCtx) return;
  pfAccOpCtx.type = type;
  const isSav = Boolean(pfAccOpCtx.isSavingsAcc);
  const btnDep = document.getElementById('pf-acc-type-depense');
  const btnRev = document.getElementById('pf-acc-type-revenu');
  const btnEp = document.getElementById('pf-acc-type-epargne');
  if (btnDep) btnDep.className = 'pf-acc-type-pill' + (type === 'depense' ? ' is-depense' : '');
  if (btnRev) btnRev.className = 'pf-acc-type-pill' + (type === 'revenu' ? ' is-revenu' : '');
  if (btnEp) btnEp.className = 'pf-acc-type-pill' + (type === 'epargne' ? ' is-epargne' : '');

  const tagWrap = document.getElementById('pf-acc-op-tag-wrap');
  if (tagWrap) tagWrap.classList.toggle('hidden', isSav || type !== 'depense');

  const catWrap = document.getElementById('pf-acc-op-cat-wrap');
  const catSel = document.getElementById('pf-acc-op-cat');
  if (catWrap) catWrap.classList.toggle('hidden', type === 'epargne');
  if (catSel && type !== 'epargne') {
    let cats;
    if (isSav) {
      cats = type === 'revenu'
        ? ['Versement épargne', 'Intérêts annuels', 'Virement reçu', 'Prime / Autre']
        : ['Retrait vers compte courant', 'Dépense financée', 'Virement émis', 'Autre'];
    } else {
      cats = type === 'revenu'
        ? (state.budget.categoriesRevenus || ['Salaire', 'Virements / Autres'])
        : (state.budget.categoriesDepenses || ['Autres']).filter(c => c !== 'Épargne');
    }
    if (presetCat && !cats.includes(presetCat)) cats = [presetCat, ...cats];
    catSel.innerHTML = cats.map(c => `<option value="${_pfEscAcc(c)}">${_pfEscAcc(c)}</option>`).join('');
    if (presetCat) catSel.value = presetCat;
  }
};

window._pfSetAccOpTag = function (tag) {
  if (!pfAccOpCtx) return;
  pfAccOpCtx.depenseTag = tag;
  document.querySelectorAll('#pf-acc-op-modal button[data-acc-tag]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.accTag === tag);
  });
};

window._pfLaunchAccOpGemini = function () {
  if (!pfAccOpCtx) return;
  const target = { pocheKey: pfAccOpCtx.pocheKey, assetId: pfAccOpCtx.assetId };
  window.closeAccountOpModal();
  if (typeof window.openGeminiImportModal === 'function') {
    window.openGeminiImportModal('budget', null, target);
  }
};

window._pfSaveAccOp = function (event) {
  event.preventDefault();
  if (!pfAccOpCtx) return;
  const { pocheKey, assetId, editOpId, isSynced, type, depenseTag } = pfAccOpCtx;
  const { asset } = findAssetByKeys(pocheKey, assetId);
  if (!asset) return;

  const montant = Number(Math.abs(parseFloat(document.getElementById('pf-acc-op-amount')?.value) || 0).toFixed(2));
  const date = document.getElementById('pf-acc-op-date')?.value || getLocalTodayStr();
  const note = (document.getElementById('pf-acc-op-note')?.value || '').trim();
  const extraNote = (document.getElementById('pf-acc-op-extra')?.value || '').trim();
  const isNeutral = Boolean(document.getElementById('pf-acc-op-neutral')?.checked);
  const categorie = type === 'epargne' ? 'Épargne' : (document.getElementById('pf-acc-op-cat')?.value || 'Autres');

  if (montant <= 0) {
    showToast('Veuillez saisir un montant supérieur à 0 €.', 'warning');
    return;
  }

  const passiveCats = Array.isArray(state.budget.passiveCategories) ? state.budget.passiveCategories : [];
  const newOp = {
    id: editOpId || ('op_' + Date.now() + '_' + Math.floor(Math.random() * 1000)),
    date,
    type,
    categorie,
    montant,
    note,
    extraNote,
    isNeutral,
    isPassive: type === 'revenu' && passiveCats.includes(categorie)
  };
  if (type === 'depense') newOp.depenseTag = depenseTag || 'variable';

  const mbSlot = (typeof window.pfMultiBudgetGetSlotForAccount === 'function')
    ? window.pfMultiBudgetGetSlotForAccount(pocheKey, asset)
    : null;

  if (mbSlot) {
    if (!Array.isArray(mbSlot.transactions)) mbSlot.transactions = [];
    const curMonth = typeof getCurrentMonthStr === 'function' ? getCurrentMonthStr() : new Date().toISOString().slice(0, 7);
    let pastDelta = 0;
    if (editOpId) {
      const idx = mbSlot.transactions.findIndex(t => String(t.id) === String(editOpId));
      if (idx >= 0) {
        const prev = mbSlot.transactions[idx];
        const prevYm = typeof getTxBudgetMonth === 'function' ? getTxBudgetMonth(prev) : String(prev.date || '').slice(0, 7);
        const newYm = typeof getTxBudgetMonth === 'function' ? getTxBudgetMonth({ ...prev, ...newOp }) : String(newOp.date || '').slice(0, 7);
        if (!isSynced) {
          if (prevYm !== curMonth) pastDelta -= getAccountOpBalanceDelta(prev);
          if (newYm !== curMonth) pastDelta += getAccountOpBalanceDelta(newOp);
        }
        mbSlot.transactions[idx] = { ...prev, ...newOp, libelle: note || prev.libelle || categorie, id: prev.id };
      } else if (!isSynced) {
        const newYm = String(newOp.date || '').slice(0, 7);
        if (newYm !== curMonth) pastDelta += getAccountOpBalanceDelta(newOp);
        mbSlot.transactions.push({ ...newOp, libelle: note || categorie });
      }
    } else if (!isSynced) {
      const newYm = String(newOp.date || '').slice(0, 7);
      if (newYm !== curMonth) pastDelta += getAccountOpBalanceDelta(newOp);
      mbSlot.transactions.push({ ...newOp, libelle: note || categorie });
    }
    if (typeof window.pfMultiBudgetRecalcAccountBalance === 'function') {
      window.pfMultiBudgetRecalcAccountBalance(asset, mbSlot, { pastMonthDelta: pastDelta });
    } else if (isSynced && typeof syncLinkedCheckingAccount === 'function') {
      syncLinkedCheckingAccount();
    }
  } else if (isSynced) {
    if (!Array.isArray(state.budget.transactions)) state.budget.transactions = [];
    const idx = state.budget.transactions.findIndex(t => String(t.id) === String(editOpId));
    if (idx >= 0) {
      const prev = state.budget.transactions[idx];
      state.budget.transactions[idx] = { ...prev, ...newOp, id: prev.id };
    }
    if (typeof syncLinkedCheckingAccount === 'function') syncLinkedCheckingAccount();
  } else {
    if (!Array.isArray(asset.operations)) asset.operations = [];
    let oldDelta = 0;
    if (editOpId) {
      const idx = asset.operations.findIndex(o => String(o.id) === String(editOpId));
      if (idx >= 0) {
        oldDelta = getAccountOpBalanceDelta(asset.operations[idx]);
        asset.operations[idx] = { ...asset.operations[idx], ...newOp, id: asset.operations[idx].id };
      } else {
        asset.operations.push(newOp);
      }
    } else {
      asset.operations.push(newOp);
    }
    const newDelta = getAccountOpBalanceDelta(newOp);
    const updatedBal = Number(((Number(asset.actuel || 0)) + (newDelta - oldDelta)).toFixed(2));
    asset.actuel = updatedBal;
    asset.prixActuel = updatedBal;
    asset.investi = updatedBal;
  }

  saveState();
  window.closeAccountOpModal();
  renderCurrentView();
  if (pfAccHistCtx && pfAccHistCtx.pocheKey === pocheKey && String(pfAccHistCtx.assetId) === String(assetId)) {
    const histModal = document.getElementById('pf-acc-hist-modal');
    if (histModal && !histModal.classList.contains('hidden')) {
      window._pfRefreshAccHist();
    }
  }
  if (typeof playFX === 'function') playFX(type === 'revenu' ? 'revenu' : (type === 'epargne' ? 'epargne' : 'depense'));
  showToast(editOpId ? 'Opération mise à jour !' : `Opération enregistrée sur « ${asset.nom} » !`, 'success');
};

window.openAccountHistoryModal = function (pocheKey, assetId) {
  const { poche, asset } = findAssetByKeys(pocheKey, assetId);
  if (!poche || !asset) return;
  if (asset._foyerPrivateChecking) {
    if (typeof showToast === 'function') {
      showToast('🔒 Historique privé — compte courant individuel d’un autre membre.', 'info');
    }
    return;
  }

  pfAccHistCtx = {
    pocheKey,
    assetId: String(asset.id),
    monthFilter: 'all',
    searchQuery: ''
  };

  let modal = document.getElementById('pf-acc-hist-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'pf-acc-hist-modal';
    modal.className = 'pf-evo-zoom-overlay hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.addEventListener('click', (e) => {
      if (e.target === modal) window.closeAccountHistoryModal();
    });
    document.body.appendChild(modal);
  }

  window._pfRefreshAccHist();
  modal.classList.remove('hidden');
  requestAnimationFrame(() => modal.classList.add('is-open'));
  if (typeof playFX === 'function') playFX('tab');
};

window.closeAccountHistoryModal = function () {
  const modal = document.getElementById('pf-acc-hist-modal');
  if (!modal) return;
  modal.classList.remove('is-open');
  setTimeout(() => modal.classList.add('hidden'), 180);
};

window._pfSetAccHistFilter = function (monthVal, searchVal) {
  if (!pfAccHistCtx) return;
  if (monthVal !== null && monthVal !== undefined) pfAccHistCtx.monthFilter = monthVal;
  if (searchVal !== null && searchVal !== undefined) pfAccHistCtx.searchQuery = searchVal;
  window._pfRefreshAccHist(true);
};

window._pfRefreshAccHist = function (keepFocusSearch = false) {
  if (!pfAccHistCtx) return;
  const modal = document.getElementById('pf-acc-hist-modal');
  if (!modal) return;
  const { poche, asset } = findAssetByKeys(pfAccHistCtx.pocheKey, pfAccHistCtx.assetId);
  if (!poche || !asset) {
    window.closeAccountHistoryModal();
    return;
  }

  const isReadOnly = typeof isMinimalMode === 'function' && isMinimalMode();
  const isSynced = Boolean(asset.syncWithBudget);
  const mbSlot = (typeof window.pfMultiBudgetGetSlotForAccount === 'function')
    ? window.pfMultiBudgetGetSlotForAccount(pfAccHistCtx.pocheKey, asset)
    : null;
  const usesBudgetSlot = Boolean(mbSlot || isSynced);
  const linkedBudgetSavOps = (!usesBudgetSlot && isSavingsAccountPoche(pfAccHistCtx.pocheKey, poche))
    ? (Array.isArray(state.budget.transactions) ? state.budget.transactions : [])
        .filter(t => t && t.linkedSavings
          && t.linkedSavings.pocheKey === pfAccHistCtx.pocheKey
          && String(t.linkedSavings.assetId) === String(asset.id))
        .map(t => ({
          id: 'b_sav_' + t.id,
          date: t.date,
          type: 'revenu',
          categorie: 'Versement Budget',
          montant: Number(t.linkedSavings.amount || t.montant || 0),
          note: (t.note && t.note.trim()) ? t.note.trim() : 'Virement épargne (Budget)',
          extraNote: t.extraNote || '',
          isNeutral: false,
          isHidden: Boolean(t.isHidden),
          _fromLinkedBudget: true
        }))
    : [];
  const allOps = mbSlot
    ? (Array.isArray(mbSlot.transactions) ? mbSlot.transactions : [])
    : (isSynced
      ? (Array.isArray(state.budget.transactions) ? state.budget.transactions : [])
      : [...(Array.isArray(asset.operations) ? asset.operations : []), ...linkedBudgetSavOps]);

  const monthsSet = new Set();
  allOps.forEach(o => {
    const ym = usesBudgetSlot && typeof getTxBudgetMonth === 'function'
      ? getTxBudgetMonth(o)
      : String(o.date || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) monthsSet.add(ym);
  });
  const monthsList = Array.from(monthsSet).sort((a, b) => b.localeCompare(a));

  const q = (pfAccHistCtx.searchQuery || '').trim().toLowerCase();
  const mf = pfAccHistCtx.monthFilter || 'all';

  const filteredOps = [...allOps]
    .filter(o => {
      const ym = usesBudgetSlot && typeof getTxBudgetMonth === 'function'
        ? getTxBudgetMonth(o)
        : String(o.date || '').slice(0, 7);
      if (mf !== 'all' && ym !== mf) return false;
      if (q) {
        const hay = `${o.note || ''} ${o.categorie || ''} ${o.extraNote || ''} ${o.date || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.id || '').localeCompare(String(a.id || '')));

  const sumIn = filteredOps
    .filter(o => !o.isNeutral && !o.isHidden && o.type === 'revenu')
    .reduce((s, o) => s + Number(o.montant || 0), 0);
  const sumOut = filteredOps
    .filter(o => !o.isNeutral && !o.isHidden && o.type !== 'revenu')
    .reduce((s, o) => s + Number(o.montant || 0), 0);

  const safePKey = _pfEscAcc(pfAccHistCtx.pocheKey);
  const safeAId = _pfEscAcc(pfAccHistCtx.assetId);

  const badges = [];
  if (isSynced) badges.push('<span class="pf-tag-pill bg-sky-500/20 text-sky-400">⚡ Synchro Budget</span>');
  if (asset.coOwned && isLiquidityPoche(pfAccHistCtx.pocheKey, poche)) {
    badges.push(`<span class="pf-asset-coowned-badge">👥 50 %${asset.coOwnerName ? ' · ' + _pfEscAcc(asset.coOwnerName) : ''}</span>`);
  }
  if (asset.excludeFromPatrimoine) {
    badges.push('<span class="pf-asset-excluded-badge">🚫 Hors patrimoine</span>');
  }

  const rowsHtml = filteredOps.length > 0
    ? filteredOps.map(o => {
        const isRev = o.type === 'revenu';
        const isEp = isSavingsTx(o);
        const sign = isRev ? '+' : '−';
        const amtCls = isRev ? 'text-emerald-500' : (isEp ? 'text-violet-400' : 'text-rose-500');
        const titleTxt = (o.note && o.note.trim()) ? o.note.trim() : (o.categorie || 'Opération');
        const dateFr = (o.date && o.date.length >= 10)
          ? `${o.date.slice(8, 10)}/${o.date.slice(5, 7)}/${o.date.slice(0, 4)}`
          : '';
        const safeOpId = _pfEscAcc(o.id);
        const rowMuted = (o.isHidden || o.isNeutral) ? 'opacity-65' : '';
        const editBtns = (!isReadOnly && !o._fromLinkedBudget)
          ? `<div class="flex items-center gap-1 shrink-0 ml-1">
               <button type="button" onclick="window.openAccountOpModal('${safePKey}', '${safeAId}', '${safeOpId}')" class="p-1.5 rounded-lg min-soft-box text-sky-500 hover:opacity-80 transition" title="Modifier">
                 <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
               </button>
               <button type="button" onclick="window._pfDeleteAccOp('${safeOpId}')" class="p-1.5 rounded-lg min-soft-box text-rose-500 hover:opacity-80 transition" title="Supprimer">
                 <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
               </button>
             </div>`
          : '';
        return `
          <div class="py-2.5 flex items-center justify-between gap-2 ${rowMuted}">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-bold min-text-main truncate">${_pfEscAcc(titleTxt)}</div>
              <div class="text-[10px] min-text-muted flex items-center gap-1.5 flex-wrap mt-0.5">
                <span>${dateFr}</span>
                <span>·</span>
                <span>${_pfEscAcc(o.categorie || 'Autres')}</span>
                ${o._fromLinkedBudget ? '<span class="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-400 text-[9px] font-bold" title="Créé depuis Budget · modifiable dans Budget">⚡ Depuis Budget</span>' : ''}
                ${o.isNeutral ? '<span class="px-1.5 py-0.2 rounded bg-slate-500/20 text-[9px] font-bold">Neutre</span>' : ''}
                ${o.isHidden ? '<span class="px-1.5 py-0.2 rounded bg-slate-500/20 text-[9px] font-bold">Masquée</span>' : ''}
              </div>
              ${o.extraNote ? `<div class="text-[10px] italic min-text-muted opacity-80 truncate mt-0.5">${_pfEscAcc(o.extraNote)}</div>` : ''}
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="text-xs font-extrabold pf-secret ${amtCls}">${sign}${formatEuro(Number(o.montant || 0))}</span>
              ${editBtns}
            </div>
          </div>
        `;
      }).join('')
    : `<div class="py-8 text-center text-xs min-text-muted">Aucune opération enregistrée${mf !== 'all' || q ? ' pour ce filtre' : ' sur ce compte pour le moment'}.</div>`;

  const addBtnHtml = (!isReadOnly && !isSynced)
    ? `<button type="button" onclick="window.openAccountOpModal('${safePKey}', '${safeAId}')" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[11px] font-extrabold shadow-sm active:scale-95 transition shrink-0">
         <i data-lucide="plus" class="w-3.5 h-3.5"></i>
         <span>Opération</span>
       </button>`
    : '';

  const monthOptionsHtml = `<option value="all" ${mf === 'all' ? 'selected' : ''}>Tous les mois (${allOps.length})</option>` +
    monthsList.map(m => `<option value="${m}" ${mf === m ? 'selected' : ''}>${typeof formatMonthLabel === 'function' ? formatMonthLabel(m) : m}</option>`).join('');

  modal.innerHTML = `
    <div class="pf-evo-zoom-dialog" style="max-width: 640px;" onclick="event.stopPropagation()">
      <div class="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-500/20 shrink-0">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 flex-wrap">
            <h3 class="text-sm sm:text-base font-display font-extrabold min-text-main truncate">📜 ${_pfEscAcc(asset.nom)}</h3>
            ${badges.join('')}
          </div>
          <p class="text-[10.5px] min-text-muted">${isSynced ? 'Historique synchronisé avec votre onglet Budget' : 'Historique dédié de ce compte'}${isReadOnly ? ' · Lecture seule' : ''}</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          ${addBtnHtml}
          <button type="button" onclick="window.closeAccountHistoryModal()" class="w-8 h-8 rounded-xl min-soft-box min-text-main font-extrabold text-sm flex items-center justify-center" aria-label="Fermer">✕</button>
        </div>
      </div>

      <!-- Bandeau récapitulatif Entrées / Sorties / Solde -->
      <div class="px-4 pt-3 pb-2 grid grid-cols-3 gap-2 shrink-0">
        <div class="p-2.5 rounded-xl min-soft-box text-center">
          <div class="text-[9.5px] font-bold min-text-muted uppercase">Entrées</div>
          <div class="text-xs sm:text-sm font-extrabold text-emerald-500 pf-secret">+${formatEuro(sumIn)}</div>
        </div>
        <div class="p-2.5 rounded-xl min-soft-box text-center">
          <div class="text-[9.5px] font-bold min-text-muted uppercase">Sorties</div>
          <div class="text-xs sm:text-sm font-extrabold text-rose-500 pf-secret">−${formatEuro(sumOut)}</div>
        </div>
        <div class="p-2.5 rounded-xl min-soft-box text-center">
          <div class="text-[9.5px] font-bold min-text-muted uppercase">Solde réel</div>
          <div class="text-xs sm:text-sm font-extrabold text-sky-500 pf-secret">${formatEuro(Number(asset.actuel || 0))}</div>
        </div>
      </div>

      <!-- Filtres Mois + Recherche -->
      <div class="px-4 pb-2.5 flex items-center gap-2 shrink-0">
        <select onchange="window._pfSetAccHistFilter(this.value, null)" class="pf-input px-2.5 py-1.5 text-xs font-semibold rounded-xl shrink-0" style="max-width: 165px;">
          ${monthOptionsHtml}
        </select>
        <input type="text" id="pf-acc-hist-search" value="${_pfEscAcc(pfAccHistCtx.searchQuery)}" oninput="window._pfSetAccHistFilter(null, this.value)" placeholder="Rechercher..." class="pf-input flex-1 min-w-0 px-3 py-1.5 text-xs rounded-xl" />
      </div>

      <!-- Liste des opérations -->
      <div class="px-4 pb-4 overflow-y-auto divide-y min-divide flex-1 min-h-0" style="max-height: 52vh;">
        ${rowsHtml}
      </div>
    </div>
  `;

  if (typeof lucide !== 'undefined') lucide.createIcons();
  if (keepFocusSearch) {
    const inp = document.getElementById('pf-acc-hist-search');
    if (inp) {
      inp.focus();
      const len = inp.value.length;
      try { inp.setSelectionRange(len, len); } catch (_) {}
    }
  }
};

window._pfDeleteAccOp = function (opId) {
  if (typeof isMinimalMode === 'function' && isMinimalMode()) return;
  if (!pfAccHistCtx) return;
  if (!confirm("Supprimer cette opération de l'historique ? Le solde du compte sera ajusté automatiquement.")) return;

  const { asset } = findAssetByKeys(pfAccHistCtx.pocheKey, pfAccHistCtx.assetId);
  if (!asset) return;

  const mbSlot = (typeof window.pfMultiBudgetGetSlotForAccount === 'function')
    ? window.pfMultiBudgetGetSlotForAccount(pfAccHistCtx.pocheKey, asset)
    : null;

  if (mbSlot) {
    if (!Array.isArray(mbSlot.transactions)) return;
    const target = mbSlot.transactions.find(t => String(t.id) === String(opId));
    if (!target) return;
    const curMonth = typeof getCurrentMonthStr === 'function' ? getCurrentMonthStr() : new Date().toISOString().slice(0, 7);
    const tYm = typeof getTxBudgetMonth === 'function' ? getTxBudgetMonth(target) : String(target.date || '').slice(0, 7);
    const pastDelta = (!asset.syncWithBudget && tYm !== curMonth) ? -getAccountOpBalanceDelta(target) : 0;
    mbSlot.transactions = mbSlot.transactions.filter(t => String(t.id) !== String(opId));
    if (typeof window.pfMultiBudgetRecalcAccountBalance === 'function') {
      window.pfMultiBudgetRecalcAccountBalance(asset, mbSlot, { pastMonthDelta: pastDelta });
    } else if (asset.syncWithBudget && typeof syncLinkedCheckingAccount === 'function') {
      syncLinkedCheckingAccount();
    }
  } else if (asset.syncWithBudget) {
    state.budget.transactions = (state.budget.transactions || []).filter(t => String(t.id) !== String(opId));
    if (typeof syncLinkedCheckingAccount === 'function') syncLinkedCheckingAccount();
  } else {
    if (!Array.isArray(asset.operations)) return;
    const target = asset.operations.find(o => String(o.id) === String(opId));
    if (!target) return;
    const oldDelta = getAccountOpBalanceDelta(target);
    asset.operations = asset.operations.filter(o => String(o.id) !== String(opId));
    const updatedBal = Number(((Number(asset.actuel || 0)) - oldDelta).toFixed(2));
    asset.actuel = updatedBal;
    asset.prixActuel = updatedBal;
    asset.investi = updatedBal;
  }

  saveState();
  renderCurrentView();
  window._pfRefreshAccHist();
  if (typeof playFX === 'function') playFX('depense');
  showToast('Opération supprimée et solde mis à jour.', 'info');
};


// ============================================================================
// PatriFlow v16.3.0 — Avatars de profil (Homme/Femme, Enfant <18, Photo recadrable)
// ============================================================================
(function () {
  'use strict';

  function escAv(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  window.pfGetProfileIcon = function (meta) {
    const m = meta || {};
    const g = String(m.gender || '').toLowerCase();
    const ageNum = Number(m.age);
    const isChild = !isNaN(ageNum) && ageNum > 0 && ageNum < 18;
    if (isChild) {
      if (g === 'femme') return '👧';
      if (g === 'homme') return '👦';
      return '🧒';
    }
    if (g === 'femme') return '👩';
    if (g === 'homme') return '👨';
    return '👤';
  };

  window.pfBuildAvatarHtml = function (meta, opts) {
    const m = meta || {};
    const o = opts || {};
    const sizeCls = o.sizeCls || 'w-9 h-9';
    const textCls = o.textCls || 'text-base';
    const photo = (typeof m.avatarPhoto === 'string' && m.avatarPhoto.startsWith('data:image/')) ? m.avatarPhoto : '';
    const icon = window.pfGetProfileIcon(m);
    const ringCls = o.active
      ? 'bg-gradient-to-br from-blue-600 to-violet-600 text-white'
      : (o.bgCls || 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-100');

    if (photo) {
      return `<span class="pf-avatar-bubble ${sizeCls} rounded-full overflow-hidden shrink-0 inline-flex items-center justify-center ring-2 ring-white/30 shadow-xs"><img src="${escAv(photo)}" alt="Avatar" class="w-full h-full object-cover" /></span>`;
    }
    return `<span class="pf-avatar-bubble ${sizeCls} rounded-full ${ringCls} ${textCls} shrink-0 inline-flex items-center justify-center shadow-xs leading-none select-none" aria-hidden="true">${icon}</span>`;
  };

  window.pfBuildInlineOwnerHtml = function (meta, fallbackName, isShared) {
    if (isShared) {
      return `<span class="inline-flex items-center gap-1"><span>🏡</span><span>${escAv(fallbackName || 'Commun · 100 %')}</span></span>`;
    }
    const m = meta || {};
    const label = fallbackName || (m.prenom || m.profilNom || 'Membre');
    const photo = (typeof m.avatarPhoto === 'string' && m.avatarPhoto.startsWith('data:image/')) ? m.avatarPhoto : '';
    if (photo) {
      return `<span class="inline-flex items-center gap-1"><img src="${escAv(photo)}" alt="" class="w-3.5 h-3.5 rounded-full object-cover inline-block shrink-0 ring-1 ring-white/40" /><span>${escAv(label)}</span></span>`;
    }
    const ico = window.pfGetProfileIcon(m);
    return `<span class="inline-flex items-center gap-1"><span>${ico}</span><span>${escAv(label)}</span></span>`;
  };

  // --- État temporaire d'édition / onboarding photo ---
  const pendingDraft = {
    edit: { avatarPhoto: '', avatarSource: '', avatarCrop: { x: 0, y: 0, zoom: 1 } },
    ob: { avatarPhoto: '', avatarSource: '', avatarCrop: { x: 0, y: 0, zoom: 1 } }
  };

  window.pfGetPendingProfilePhoto = function (scope) {
    const d = pendingDraft[scope === 'ob' ? 'ob' : 'edit'];
    return {
      avatarPhoto: d.avatarPhoto || '',
      avatarSource: d.avatarSource || '',
      avatarCrop: d.avatarCrop ? { ...d.avatarCrop } : { x: 0, y: 0, zoom: 1 }
    };
  };

  window.pfSetPendingProfilePhoto = function (scope, meta) {
    const key = scope === 'ob' ? 'ob' : 'edit';
    const m = meta || {};
    pendingDraft[key] = {
      avatarPhoto: typeof m.avatarPhoto === 'string' ? m.avatarPhoto : '',
      avatarSource: typeof m.avatarSource === 'string' ? m.avatarSource : (typeof m.avatarPhoto === 'string' ? m.avatarPhoto : ''),
      avatarCrop: (m.avatarCrop && typeof m.avatarCrop === 'object')
        ? { x: Number(m.avatarCrop.x) || 0, y: Number(m.avatarCrop.y) || 0, zoom: Number(m.avatarCrop.zoom) || 1 }
        : { x: 0, y: 0, zoom: 1 }
    };
    window.pfRefreshProfileAvatarPreview(key);
  };

  window.pfRefreshProfileAvatarPreview = function (scope) {
    const key = scope === 'ob' ? 'ob' : 'edit';
    const d = pendingDraft[key];
    const prevEl = document.getElementById(key === 'ob' ? 'ob-avatar-preview' : 'ep-avatar-preview');
    const cropBtn = document.getElementById(key === 'ob' ? 'ob-avatar-crop-btn' : 'ep-avatar-crop-btn');
    const delBtn = document.getElementById(key === 'ob' ? 'ob-avatar-del-btn' : 'ep-avatar-del-btn');
    const genderInput = document.querySelector(`input[name="${key === 'ob' ? 'ob-gender' : 'ep-gender'}"]:checked`);
    const ageInput = document.getElementById(key === 'ob' ? 'ob-profil-age' : 'ep-age');
    const previewMeta = {
      gender: genderInput ? genderInput.value : '',
      age: ageInput ? parseInt(ageInput.value, 10) : null,
      avatarPhoto: d.avatarPhoto
    };
    if (prevEl) {
      prevEl.innerHTML = window.pfBuildAvatarHtml(previewMeta, { sizeCls: 'w-14 h-14', textCls: 'text-2xl', active: true });
    }
    const hasPhoto = Boolean(d.avatarPhoto);
    if (cropBtn) cropBtn.classList.toggle('hidden', !hasPhoto);
    if (delBtn) delBtn.classList.toggle('hidden', !hasPhoto);
  };

  window.pfClearPendingProfilePhoto = function (scope) {
    const key = scope === 'ob' ? 'ob' : 'edit';
    pendingDraft[key] = { avatarPhoto: '', avatarSource: '', avatarCrop: { x: 0, y: 0, zoom: 1 } };
    window.pfRefreshProfileAvatarPreview(key);
  };

  function compressImageToDataUrl(img, maxDim, quality) {
    const w = img.naturalWidth || img.width || 1;
    const h = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, cw, ch);
    return c.toDataURL('image/jpeg', quality);
  }

  window.pfHandleAvatarFilePick = function (scope, inputEl) {
    const file = inputEl && inputEl.files ? inputEl.files[0] : null;
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const srcDataUrl = compressImageToDataUrl(img, 600, 0.80);
        window.pfOpenAvatarCropper(scope, srcDataUrl, { x: 0, y: 0, zoom: 1 });
      };
      img.onerror = () => {
        if (typeof showToast === 'function') showToast('Impossible de lire cette image.', 'error');
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    inputEl.value = '';
  };

  // --- CROPPER INTERACTIF CIRCULAIRE (Tactile Mobile + Souris PC) ---
  let cropCtx = null; // { scope, srcDataUrl, img, x, y, zoom, dragging, lastX, lastY }

  function ensureCropperModalDom() {
    let modal = document.getElementById('pf-avatar-crop-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'pf-avatar-crop-modal';
    modal.className = 'pf-gi-overlay hidden';
    modal.style.zIndex = '10070';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <div class="pf-gi-dialog" style="max-width: 380px;" onclick="event.stopPropagation()">
        <div class="pf-gi-header">
          <div class="flex items-center gap-2 min-w-0">
            <span class="pf-gi-logo-badge">✂️</span>
            <div class="min-w-0">
              <h3 class="font-display font-extrabold text-sm leading-tight truncate">Recadrer la photo de profil</h3>
              <p class="text-[11px] opacity-75 truncate">Glissez l'image et ajustez le zoom</p>
            </div>
          </div>
          <button type="button" onclick="window.pfCloseAvatarCropper()" class="pf-gi-close-btn" aria-label="Fermer">✕</button>
        </div>
        <div class="pf-gi-body space-y-3.5">
          <div class="flex justify-center">
            <div class="pf-crop-stage-wrap">
              <canvas id="pf-avatar-crop-canvas" width="240" height="240" class="pf-crop-canvas"></canvas>
            </div>
          </div>
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-[11px] font-bold text-slate-200">
              <span>🔍 Zoom</span>
              <span id="pf-crop-zoom-val" class="font-mono">100 %</span>
            </div>
            <input type="range" id="pf-crop-zoom-slider" min="1" max="3" step="0.02" value="1" class="w-full accent-sky-400 cursor-pointer" />
          </div>
          <div class="flex items-center justify-between gap-2 pt-1">
            <button type="button" onclick="window.pfResetAvatarCrop()" class="pf-gi-btn-soft px-3 py-2 text-xs font-bold">↺ Centrer</button>
            <button type="button" onclick="window.pfConfirmAvatarCrop()" class="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 text-white text-xs font-extrabold shadow-md active:scale-95 transition">✓ Valider</button>
          </div>
        </div>
      </div>
    `;
    modal.addEventListener('click', (e) => { if (e.target === modal) window.pfCloseAvatarCropper(); });
    document.body.appendChild(modal);

    const canvas = document.getElementById('pf-avatar-crop-canvas');
    const slider = document.getElementById('pf-crop-zoom-slider');

    const onStart = (clientX, clientY) => {
      if (!cropCtx) return;
      cropCtx.dragging = true;
      cropCtx.lastX = clientX;
      cropCtx.lastY = clientY;
    };
    const onMove = (clientX, clientY) => {
      if (!cropCtx || !cropCtx.dragging) return;
      cropCtx.x += (clientX - cropCtx.lastX);
      cropCtx.y += (clientY - cropCtx.lastY);
      cropCtx.lastX = clientX;
      cropCtx.lastY = clientY;
      clampCropOffsets();
      drawCropCanvas();
    };
    const onEnd = () => {
      if (cropCtx) cropCtx.dragging = false;
    };

    canvas.addEventListener('mousedown', (e) => { e.preventDefault(); onStart(e.clientX, e.clientY); });
    window.addEventListener('mousemove', (e) => onMove(e.clientX, e.clientY));
    window.addEventListener('mouseup', onEnd);

    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        e.preventDefault();
        onStart(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1 && cropCtx && cropCtx.dragging) {
        e.preventDefault();
        onMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: false });
    canvas.addEventListener('touchend', onEnd);

    canvas.addEventListener('wheel', (e) => {
      if (!cropCtx) return;
      e.preventDefault();
      const nextZ = Math.max(1, Math.min(3, cropCtx.zoom + (e.deltaY < 0 ? 0.12 : -0.12)));
      cropCtx.zoom = Number(nextZ.toFixed(2));
      if (slider) slider.value = String(cropCtx.zoom);
      clampCropOffsets();
      drawCropCanvas();
    }, { passive: false });

    if (slider) {
      slider.addEventListener('input', () => {
        if (!cropCtx) return;
        cropCtx.zoom = parseFloat(slider.value) || 1;
        clampCropOffsets();
        drawCropCanvas();
      });
    }
    return modal;
  }

  function getCropDrawMetrics(size) {
    const img = cropCtx.img;
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const baseScale = Math.max(size / iw, size / ih);
    const drawW = iw * baseScale * cropCtx.zoom;
    const drawH = ih * baseScale * cropCtx.zoom;
    return { drawW, drawH };
  }

  function clampCropOffsets() {
    if (!cropCtx || !cropCtx.img) return;
    const size = 240;
    const { drawW, drawH } = getCropDrawMetrics(size);
    const maxX = Math.max(0, (drawW - size) / 2);
    const maxY = Math.max(0, (drawH - size) / 2);
    cropCtx.x = Math.max(-maxX, Math.min(maxX, cropCtx.x));
    cropCtx.y = Math.max(-maxY, Math.min(maxY, cropCtx.y));
  }

  function drawCropCanvas() {
    if (!cropCtx || !cropCtx.img) return;
    const canvas = document.getElementById('pf-avatar-crop-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const { drawW, drawH } = getCropDrawMetrics(size);
    const dx = (size - drawW) / 2 + cropCtx.x;
    const dy = (size - drawH) / 2 + cropCtx.y;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(cropCtx.img, dx, dy, drawW, drawH);

    // Masque circulaire sombre autour du cadre
    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.58)';
    ctx.beginPath();
    ctx.rect(0, 0, size, size);
    ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2, true);
    ctx.fill();

    // Cercle guide net
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const zLbl = document.getElementById('pf-crop-zoom-val');
    if (zLbl) zLbl.textContent = `${Math.round(cropCtx.zoom * 100)} %`;
  }

  window.pfOpenAvatarCropper = function (scope, optSrcDataUrl, optCrop) {
    const key = (scope === 'ob' || scope === 'foyer') ? scope : 'edit';
    const d = pendingDraft[key] || { avatarPhoto: '', avatarSource: '', avatarCrop: { x: 0, y: 0, zoom: 1 } };
    const srcUrl = optSrcDataUrl || d.avatarSource || d.avatarPhoto;
    if (!srcUrl) {
      if (typeof showToast === 'function') showToast('Importez d’abord une photo.', 'info');
      return;
    }
    const modal = ensureCropperModalDom();
    const img = new Image();
    img.onload = () => {
      const initCrop = optCrop || d.avatarCrop || { x: 0, y: 0, zoom: 1 };
      cropCtx = {
        scope: key,
        srcDataUrl: srcUrl,
        img,
        x: Number(initCrop.x) || 0,
        y: Number(initCrop.y) || 0,
        zoom: Math.max(1, Math.min(3, Number(initCrop.zoom) || 1)),
        dragging: false,
        lastX: 0,
        lastY: 0
      };
      const slider = document.getElementById('pf-crop-zoom-slider');
      if (slider) slider.value = String(cropCtx.zoom);
      clampCropOffsets();
      drawCropCanvas();
      modal.classList.remove('hidden');
      requestAnimationFrame(() => modal.classList.add('is-open'));
    };
    img.src = srcUrl;
  };

  window.pfResetAvatarCrop = function () {
    if (!cropCtx) return;
    cropCtx.x = 0;
    cropCtx.y = 0;
    cropCtx.zoom = 1;
    const slider = document.getElementById('pf-crop-zoom-slider');
    if (slider) slider.value = '1';
    drawCropCanvas();
  };

  window.pfCloseAvatarCropper = function () {
    const modal = document.getElementById('pf-avatar-crop-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    setTimeout(() => modal.classList.add('hidden'), 180);
  };

  window.pfConfirmAvatarCrop = function () {
    if (!cropCtx || !cropCtx.img) return;
    const outSize = 192;
    const scaleRatio = outSize / 240;
    const { drawW, drawH } = getCropDrawMetrics(240);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outSize;
    outCanvas.height = outSize;
    const octx = outCanvas.getContext('2d');
    octx.fillStyle = '#0F172A';
    octx.fillRect(0, 0, outSize, outSize);
    octx.drawImage(
      cropCtx.img,
      ((240 - drawW) / 2 + cropCtx.x) * scaleRatio,
      ((240 - drawH) / 2 + cropCtx.y) * scaleRatio,
      drawW * scaleRatio,
      drawH * scaleRatio
    );
    const croppedDataUrl = outCanvas.toDataURL('image/jpeg', 0.84);
    const savedCrop = { x: Math.round(cropCtx.x), y: Math.round(cropCtx.y), zoom: Number(cropCtx.zoom.toFixed(2)) };
    if (cropCtx.scope === 'foyer') {
      const srcUrl = cropCtx.srcDataUrl;
      window.pfCloseAvatarCropper();
      if (typeof window._pfOnFoyerAvatarCropped === 'function') {
        window._pfOnFoyerAvatarCropped(croppedDataUrl, srcUrl, savedCrop);
      }
      return;
    }
    pendingDraft[cropCtx.scope] = {
      avatarPhoto: croppedDataUrl,
      avatarSource: cropCtx.srcDataUrl,
      avatarCrop: savedCrop
    };
    window.pfRefreshProfileAvatarPreview(cropCtx.scope);
    window.pfCloseAvatarCropper();
    if (typeof playFX === 'function') playFX('tab');
  };
})();


// ============================================================================
// PatriFlow v16.3.0 — Pop-in Graphique d'évolution dédiée à une enveloppe (CB)
// ============================================================================
(function () {
  'use strict';

  let pocheEvoCtx = { key: null, range: 'all' };

  function escPe(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  window.pfIsCheckingEnvelope = function (key, poche) {
    const k = String(key || '').toLowerCase();
    const n = String((poche && poche.nom) || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    return k === 'compte_courant' || k.startsWith('compte_courant_') || n.includes('compte courant') || n.includes('comptes courants');
  };

  function ensurePocheEvoModalDom() {
    let modal = document.getElementById('pf-poche-evo-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'pf-poche-evo-modal';
    modal.className = 'pf-evo-zoom-overlay hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.addEventListener('click', (e) => {
      if (e.target === modal) window.closePocheEvoModal();
    });
    document.body.appendChild(modal);

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const m = document.getElementById('pf-poche-evo-modal');
        if (m && !m.classList.contains('hidden')) window.closePocheEvoModal();
      }
    });
    return modal;
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '#3B82F6').replace('#', '').trim();
    const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
    const num = parseInt(full, 16);
    if (isNaN(num)) return `rgba(59, 130, 246, ${alpha})`;
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function renderPocheEvoChartAndStats() {
    const modal = document.getElementById('pf-poche-evo-modal');
    if (!modal || !pocheEvoCtx.key) return;
    const key = pocheEvoCtx.key;
    const pStats = typeof getPatrimoineStats === 'function' ? getPatrimoineStats() : { poches: {} };
    const p = (pStats.poches && pStats.poches[key]) || (state && state.patrimoine && state.patrimoine[key]);
    if (!p) {
      window.closePocheEvoModal();
      return;
    }

    const col = p.couleur || '#3B82F6';
    const curVal = Number(p.actuel || 0);
    const todayIso = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);

    // Collecter l'historique spécifique de cette enveloppe
    const rawHist = [...((state && state.historiquePatrimoine) || [])]
      .filter(h => h && h.date && h[key] !== undefined && h[key] !== null && !isNaN(Number(h[key])))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .map(h => ({ date: String(h.date), val: Number(h[key] || 0) }));

    // S'assurer que le point actuel figure bien en fin de courbe
    if (rawHist.length === 0) {
      rawHist.push({ date: todayIso, val: curVal });
    } else {
      const last = rawHist[rawHist.length - 1];
      if (last.date < todayIso) {
        rawHist.push({ date: todayIso, val: curVal });
      } else if (last.date === todayIso) {
        last.val = curVal;
      }
    }

    // Filtrage par période sélectionnée
    let hist = rawHist;
    const rKey = pocheEvoCtx.range || 'all';
    if (rKey !== 'all' && rawHist.length > 0 && typeof parseIsoDateToTs === 'function') {
      const latestTs = parseIsoDateToTs(rawHist[rawHist.length - 1].date);
      const refDate = new Date(Math.max(latestTs, Date.now()));
      const cutoff = new Date(refDate.getTime());
      if (rKey === '1m') cutoff.setMonth(cutoff.getMonth() - 1);
      else if (rKey === '3m') cutoff.setMonth(cutoff.getMonth() - 3);
      else if (rKey === '6m') cutoff.setMonth(cutoff.getMonth() - 6);
      else if (rKey === '1y') cutoff.setFullYear(cutoff.getFullYear() - 1);
      const cutoffTs = cutoff.getTime();
      const filtered = rawHist.filter(h => parseIsoDateToTs(h.date) >= cutoffTs);
      hist = filtered.length > 0 ? filtered : rawHist.slice(-1);
    }

    const firstVal = hist.length > 0 ? hist[0].val : curVal;
    const lastVal = hist.length > 0 ? hist[hist.length - 1].val : curVal;
    const deltaEur = lastVal - firstVal;
    const deltaPct = firstVal > 0 ? (deltaEur / firstVal) * 100 : (lastVal > 0 && firstVal === 0 && hist.length > 1 ? 100 : 0);
    const minVal = hist.reduce((m, h) => Math.min(m, h.val), lastVal);
    const maxVal = hist.reduce((m, h) => Math.max(m, h.val), lastVal);
    const isPos = deltaEur >= 0;

    const ranges = [
      { k: '1m', l: '1M' },
      { k: '3m', l: '3M' },
      { k: '6m', l: '6M' },
      { k: '1y', l: '1A' },
      { k: 'all', l: 'Tout' }
    ];
    const rangesHtml = ranges.map(r => `
      <button type="button" onclick="window._pfSetPocheEvoRange('${r.k}')"
        class="px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition ${rKey === r.k ? 'bg-blue-600 text-white shadow-xs' : 'min-soft-box min-text-muted hover:opacity-90'}">
        ${r.l}
      </button>
    `).join('');

    const iconStr = typeof getPocheIcon === 'function' ? getPocheIcon(p) : '📊';

    modal.innerHTML = `
      <div class="pf-evo-zoom-dialog" style="max-width: 620px;" onclick="event.stopPropagation()">
        <div class="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-slate-500/20 shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-9 h-9 rounded-xl flex items-center justify-center text-base text-white shrink-0 shadow-sm" style="background:${escPe(col)};">${iconStr}</span>
            <div class="min-w-0">
              <div class="text-sm font-display font-extrabold min-text-main truncate">Évolution · ${escPe(p.nom)}</div>
              <div class="text-[11px] min-text-muted flex items-center gap-1.5 flex-wrap">
                <span>Actuel : <strong class="pf-secret min-text-main">${formatEuro(curVal)}</strong></span>
                <span>·</span>
                <span class="font-bold pf-secret ${isPos ? 'text-emerald-500' : 'text-rose-500'}">${isPos ? '+' : ''}${formatEuro(deltaEur)} (${formatPct(deltaPct)})</span>
              </div>
            </div>
          </div>
          <button type="button" onclick="window.closePocheEvoModal()" class="w-8 h-8 rounded-xl min-soft-box min-text-main font-extrabold text-sm flex items-center justify-center shrink-0" aria-label="Fermer">✕</button>
        </div>

        <div class="p-4 space-y-3 overflow-y-auto">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-1">${rangesHtml}</div>
            <span class="text-[10.5px] font-semibold min-text-muted">${hist.length} point${hist.length > 1 ? 's' : ''}</span>
          </div>

          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="p-2 rounded-xl min-soft-box">
              <div class="text-[9.5px] font-bold uppercase min-text-muted">Variation</div>
              <div class="text-xs font-extrabold pf-secret ${isPos ? 'text-emerald-500' : 'text-rose-500'}">${isPos ? '+' : ''}${formatEuroRound(deltaEur)}</div>
            </div>
            <div class="p-2 rounded-xl min-soft-box">
              <div class="text-[9.5px] font-bold uppercase min-text-muted">Plus bas</div>
              <div class="text-xs font-extrabold min-text-main pf-secret">${formatEuroRound(minVal)}</div>
            </div>
            <div class="p-2 rounded-xl min-soft-box">
              <div class="text-[9.5px] font-bold uppercase min-text-muted">Plus haut</div>
              <div class="text-xs font-extrabold min-text-main pf-secret">${formatEuroRound(maxVal)}</div>
            </div>
          </div>

          <div class="rounded-2xl min-soft-box p-2">
            <div id="pf-poche-evo-chart" class="w-full" style="height: 250px;"></div>
          </div>

          ${hist.length <= 1 ? `<p class="text-[11px] text-center min-text-muted">Un seul relevé disponible pour cette enveloppe : la courbe se tracera automatiquement au fil de vos prochaines mises à jour.</p>` : ''}
        </div>
      </div>
    `;

    // Rendu ECharts à axe temporel réel
    requestAnimationFrame(() => {
      const el = document.getElementById('pf-poche-evo-chart');
      if (!el || typeof echarts === 'undefined') return;
      const chart = typeof getOrInitEChart === 'function'
        ? getOrInitEChart('pocheEvoModal', 'pf-poche-evo-chart')
        : echarts.init(el);
      if (!chart) return;

      const tok = typeof getChartThemeTokens === 'function'
        ? getChartThemeTokens()
        : { text: '#94A3B8', grid: 'rgba(148,163,184,0.18)' };
      const parseTs = typeof parseIsoDateToTs === 'function'
        ? parseIsoDateToTs
        : (d) => Date.parse(d) || Date.now();

      const minTs = parseTs(hist[0].date);
      const maxTs = parseTs(hist[hist.length - 1].date);
      const spanDays = Math.max(1, (maxTs - minTs) / 86400000);
      const hidePriv = document.documentElement.classList.contains('privacy-mode');

      chart.setOption({
        backgroundColor: 'transparent',
        tooltip: {
          trigger: 'axis',
          backgroundColor: '#0F172A',
          borderWidth: 0,
          textStyle: { color: '#F8FAFC', fontSize: 12 },
          formatter: (params) => {
            if (!Array.isArray(params) || !params.length) return '';
            const pt = params[0];
            const ts = Array.isArray(pt.value) ? pt.value[0] : pt.axisValue;
            const val = Array.isArray(pt.value) ? pt.value[1] : pt.value;
            const dStr = new Date(ts).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
            const privNow = document.documentElement.classList.contains('privacy-mode');
            return `<div style="font-weight:700;margin-bottom:3px;">${dStr}</div>${pt.marker} ${escPe(p.nom)} : <strong>${privNow ? '••• €' : formatEuro(val)}</strong>`;
          }
        },
        grid: { left: 8, right: 16, top: 18, bottom: 22, containLabel: true },
        xAxis: {
          type: 'time',
          boundaryGap: false,
          splitNumber: window.innerWidth < 520 ? 4 : 6,
          axisLine: { lineStyle: { color: tok.grid } },
          axisLabel: {
            color: tok.text,
            fontSize: 10,
            formatter: (val) => {
              const d = new Date(val);
              if (spanDays > 300) return d.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
              return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
            }
          }
        },
        yAxis: {
          type: 'value',
          scale: true,
          splitLine: { lineStyle: { color: tok.grid, type: 'dashed' } },
          axisLabel: {
            color: tok.text,
            fontSize: 10,
            formatter: (v) => {
              if (hidePriv) return '•••';
              if (Math.abs(v) >= 1000) return `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k €`;
              return `${Math.round(v)} €`;
            }
          }
        },
        series: [{
          name: p.nom,
          type: 'line',
          smooth: 0.3,
          symbol: 'circle',
          symbolSize: hist.length <= 20 ? 7 : 4,
          data: hist.map(h => [parseTs(h.date), h.val]),
          lineStyle: { width: 3, color: col },
          itemStyle: { color: col, borderColor: '#FFFFFF', borderWidth: 2 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: hexToRgba(col, 0.38) },
              { offset: 1, color: hexToRgba(col, 0.02) }
            ])
          }
        }]
      }, true);
      try { chart.resize(); } catch (_) {}
    });
  }

  window.openPocheEvoModal = function (pocheKey, ev) {
    if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
    if (!pocheKey || !state || !state.patrimoine || !state.patrimoine[pocheKey]) return;
    pocheEvoCtx = { key: pocheKey, range: 'all' };
    const modal = ensurePocheEvoModalDom();
    renderPocheEvoChartAndStats();
    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
    if (typeof playFX === 'function') playFX('tab');
  };

  window._pfSetPocheEvoRange = function (rangeKey) {
    pocheEvoCtx.range = rangeKey || 'all';
    renderPocheEvoChartAndStats();
    if (typeof playFX === 'function') playFX('tab');
  };

  window.closePocheEvoModal = function () {
    const modal = document.getElementById('pf-poche-evo-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    setTimeout(() => modal.classList.add('hidden'), 180);
  };
})();


// ============================================================================
// PatriFlow v16.3.0 — Moteur d'énumérations & Fiscalité décomposée (data/enums.txt)
// ============================================================================
(function () {
  'use strict';

  const DEFAULT_SECTIONS = {
    TauxReglementes: {
      LivretA: 1.7,
      LDDS: 1.7,
      LEP: 2.5,
      CEL: 1.25,
      LivretJeune: 1.7
    },
    Plafonds: {
      LivretA: 22950,
      LDDS: 12000,
      LEP: 10000,
      LivretJeune: 1600,
      CEL: 15300,
      PEL: 61200,
      PEA: 150000,
      PEA_PME: 225000,
      AssuranceVie_SeuilTauxReduit: 150000
    },
    Fiscalite_PS: {
      PS_Mobilier_CSG: 10.6,
      PS_Mobilier_CRDS: 0.5,
      PS_Mobilier_Solidarite: 7.5,
      PS_Patrimoine_CSG: 9.2,
      PS_Patrimoine_CRDS: 0.5,
      PS_Patrimoine_Solidarite: 7.5,
      PS_CSG_Deductible: 6.8
    },
    Fiscalite_IR: {
      IR_PFU_Standard: 12.8,
      IR_PEA_Apres5Ans: 0.0,
      IR_AV_Apres8Ans_Reduit: 7.5,
      IR_AV_Apres8Ans_Sup150k: 12.8,
      IR_PV_Immo: 19.0,
      AV_Abattement_Celibataire_Eur: 4600,
      AV_Abattement_Couple_Eur: 9200,
      Dividendes_Abattement_Bareme_Pct: 40,
      MicroFoncier_Abattement_Pct: 30,
      MicroBIC_LMNP_LongueDuree_Pct: 50,
      TMI_Tranches: '0,11,30,41,45'
    },
    Fiscalite_Jalons: {
      PEA_Exoneration_IR_Ans: 5,
      AV_Maturite_Ans: 8,
      PEL_Seuil_Taux_Ans: 4,
      PEL_Fin_Versements_Ans: 10,
      PEL_Fiscalite_Ancien_Ans: 12,
      PEL_Cloture_Auto_Ans: 15,
      PV_Immo_Exo_IR_Ans: 22,
      PV_Immo_Exo_PS_Ans: 30
    },
    TauxDefaut: {
      CompteCourant: 0.0,
      Livrets: 1.7,
      FondsEuros: 2.8,
      AssuranceVie: 4.5,
      ActionsETF: 7.5,
      Obligations: 4.5,
      Crowdlending: 8.0,
      Crypto: 10.0,
      Immobilier: 5.0,
      Autre: 3.0
    },
    Budget: {
      AlertePlafondOrangePct: 80,
      ObjectifEpargneVertPct: 20,
      FenetreSoldeDebutMoisJours: 11
    },
    Quartier3D: {
      MultiplicateurPE: 500,
      ReventePct: 80,
      PalierEpargne1_Pct: 20,
      PalierEpargne1_BonusPE: 25000,
      PalierEpargne2_Pct: 30,
      PalierEpargne2_BonusPE: 60000,
      PalierEpargne3_Pct: 50,
      PalierEpargne3_BonusPE: 150000,
      Serie3Mois_BonusPE: 50000
    },
    App: {
      WrappedMoisActifs: '12,1',
      GeminiModeleDefaut: 'gemini-2.5-flash',
      WorkerBourseURL: ''
    }
  };

  function cloneDefaults() {
    const out = {};
    Object.entries(DEFAULT_SECTIONS).forEach(([sec, obj]) => {
      out[sec] = { ...obj };
    });
    return out;
  }

  window.PF_ENUMS = {
    loaded: false,
    source: 'fallback',
    sections: cloneDefaults(),
    raw: {},
    rates: { ...DEFAULT_SECTIONS.TauxReglementes },
    ceilings: { ...DEFAULT_SECTIONS.Plafonds }
  };

  function normEnumToken(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');
  }

  function normEnumWords(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
  }

  function parseEnumsTxt(text) {
    const sections = cloneDefaults();
    const raw = {};
    let currentSection = 'TauxReglementes';

    String(text || '').split(/\r?\n/).forEach(line => {
      const clean = line.trim();
      if (!clean || clean.startsWith('#') || clean.startsWith('//') || clean.startsWith(';')) return;
      const secMatch = clean.match(/^\[([^\]]+)\]$/);
      if (secMatch) {
        currentSection = secMatch[1].trim();
        if (!sections[currentSection]) sections[currentSection] = {};
        return;
      }
      const eq = clean.indexOf('=');
      if (eq <= 0) return;
      const key = clean.slice(0, eq).trim();
      const valStr = clean.slice(eq + 1).trim();
      if (!key) return;
      raw[`${currentSection}.${key}`] = valStr;

      if (!sections[currentSection]) sections[currentSection] = {};
      const numCandidate = valStr.replace(',', '.').replace('%', '').trim();
      const isPureNumber = /^-?\d+(?:\.\d+)?$/.test(numCandidate);
      sections[currentSection][key] = isPureNumber ? parseFloat(numCandidate) : valStr;
    });

    return { sections, raw };
  }

  window.pfGetEnum = function (section, key, fallback) {
    const secObj = window.PF_ENUMS && window.PF_ENUMS.sections && window.PF_ENUMS.sections[section];
    if (secObj && secObj[key] !== undefined && secObj[key] !== '') {
      return secObj[key];
    }
    const defSec = DEFAULT_SECTIONS[section];
    if (defSec && defSec[key] !== undefined) return defSec[key];
    return fallback;
  };

  window.pfGetFiscalSummary = function () {
    const g = window.pfGetEnum;
    const psMobCsg = Number(g('Fiscalite_PS', 'PS_Mobilier_CSG', 10.6)) || 0;
    const psMobCrds = Number(g('Fiscalite_PS', 'PS_Mobilier_CRDS', 0.5)) || 0;
    const psMobSol = Number(g('Fiscalite_PS', 'PS_Mobilier_Solidarite', 7.5)) || 0;
    const psMobilier = Number((psMobCsg + psMobCrds + psMobSol).toFixed(2));

    const psPatCsg = Number(g('Fiscalite_PS', 'PS_Patrimoine_CSG', 9.2)) || 0;
    const psPatCrds = Number(g('Fiscalite_PS', 'PS_Patrimoine_CRDS', 0.5)) || 0;
    const psPatSol = Number(g('Fiscalite_PS', 'PS_Patrimoine_Solidarite', 7.5)) || 0;
    const psPatrimoine = Number((psPatCsg + psPatCrds + psPatSol).toFixed(2));

    const irPfu = Number(g('Fiscalite_IR', 'IR_PFU_Standard', 12.8)) || 0;
    const irPea5 = Number(g('Fiscalite_IR', 'IR_PEA_Apres5Ans', 0)) || 0;
    const irAv8 = Number(g('Fiscalite_IR', 'IR_AV_Apres8Ans_Reduit', 7.5)) || 0;
    const peaAns = Number(g('Fiscalite_Jalons', 'PEA_Exoneration_IR_Ans', 5)) || 5;
    const avAns = Number(g('Fiscalite_Jalons', 'AV_Maturite_Ans', 8)) || 8;

    return {
      psMobilier,
      psPatrimoine,
      irPfu,
      irPea5,
      irAv8,
      pfuMobilier: Number((irPfu + psMobilier).toFixed(2)),
      pfuPatrimoine: Number((irPfu + psPatrimoine).toFixed(2)),
      peaAns,
      avAns
    };
  };

  function matchKeyInMap(assetName, mapObj) {
    const compactName = normEnumToken(assetName);
    const words = normEnumWords(assetName);
    if (!compactName || !mapObj) return null;

    const entries = Object.entries(mapObj).sort((a, b) => b[0].length - a[0].length);
    for (const [key, val] of entries) {
      if (typeof val !== 'number' || isNaN(val)) continue;
      const kNorm = normEnumToken(key);
      if (!kNorm) continue;
      if (kNorm.length <= 4) {
        if (words.includes(kNorm) || compactName === kNorm) return { key, value: val };
        if (kNorm === 'ldds' && words.includes('ldd')) return { key, value: val };
      } else {
        if (compactName.includes(kNorm)) return { key, value: val };
      }
    }
    return null;
  }

  window.pfMatchEnumRate = function (assetName) {
    const rates = (window.PF_ENUMS && window.PF_ENUMS.rates) ? window.PF_ENUMS.rates : DEFAULT_SECTIONS.TauxReglementes;
    const m = matchKeyInMap(assetName, rates);
    return m ? { key: m.key, rate: m.value } : null;
  };

  window.pfMatchCeiling = function (nameOrKey) {
    const ceilings = (window.PF_ENUMS && window.PF_ENUMS.ceilings) ? window.PF_ENUMS.ceilings : DEFAULT_SECTIONS.Plafonds;
    const m = matchKeyInMap(nameOrKey, ceilings);
    return m ? { key: m.key, ceiling: m.value } : null;
  };

  window.pfEstimateEnvelopeTax = function (poche) {
    if (!poche || !poche.isInvestment) return null;
    const pv = Number(poche.plusValue || 0);
    if (pv <= 0) return null;
    const f = window.pfGetFiscalSummary();
    const kLow = String(poche.key || poche.nom || '').toLowerCase();

    let ageMonths = 0;
    if (poche.dateOuverture && /^\d{4}-\d{2}/.test(poche.dateOuverture)) {
      const [oy, om] = poche.dateOuverture.split('-').map(Number);
      const nowD = new Date();
      ageMonths = Math.max(0, (nowD.getFullYear() - oy) * 12 + (nowD.getMonth() + 1 - om));
    }

    let irPct = f.irPfu;
    let psPct = f.psMobilier;
    let regimeLabel = 'PFU Mobilier';

    if (kLow.includes('pea')) {
      psPct = f.psMobilier;
      if (ageMonths >= f.peaAns * 12) {
        irPct = f.irPea5;
        regimeLabel = `PEA ≥ ${f.peaAns} ans`;
      } else {
        irPct = f.irPfu;
        regimeLabel = `PEA < ${f.peaAns} ans`;
      }
    } else if (kLow.includes('assurance') || kLow === 'av' || kLow.startsWith('av_')) {
      psPct = f.psPatrimoine;
      if (ageMonths >= f.avAns * 12) {
        irPct = f.irAv8;
        regimeLabel = `AV ≥ ${f.avAns} ans`;
      } else {
        irPct = f.irPfu;
        regimeLabel = `AV < ${f.avAns} ans`;
      }
    }

    const irEur = pv * (irPct / 100);
    const psEur = pv * (psPct / 100);
    const totalTax = irEur + psEur;
    const netPv = Math.max(0, pv - totalTax);
    return { regimeLabel, irPct, psPct, irEur, psEur, totalTax, netPv };
  };

  window.pfApplyDynamicEnumRatesToProfile = function (profileObj) {
    if (!profileObj || !profileObj.patrimoine) return 0;
    let updated = 0;
    Object.entries(profileObj.patrimoine).forEach(([pocheKey, poche]) => {
      if (!poche || !Array.isArray(poche.actifs)) return;
      const isLiq = typeof isLiquidityPoche === 'function'
        ? isLiquidityPoche(pocheKey, poche)
        : (pocheKey === 'livrets' || pocheKey === 'compte_courant' || poche.isInvestment === false);
      if (!isLiq) return;
      poche.actifs.forEach(a => {
        if (!a || !a.nom) return;
        const match = window.pfMatchEnumRate(a.nom);
        if (!match) return;
        if (a.tauxAttendu === null || a.tauxAttendu === undefined || a.tauxAttendu === '' || Number(a.tauxAttendu) !== Number(match.rate)) {
          a.tauxAttendu = match.rate;
          a._enumRateKey = match.key;
          updated++;
        }
      });
    });
    return updated;
  };

  window.pfLoadEnumsAndApply = async function () {
    let loadedFromFile = false;
    if (window.location.protocol !== 'file:') {
      try {
        const resp = await fetch('./data/enums.txt?v=16.3.0', { cache: 'no-cache' });
        if (resp && resp.ok) {
          const txt = await resp.text();
          const parsed = parseEnumsTxt(txt);
          window.PF_ENUMS.sections = parsed.sections;
          window.PF_ENUMS.raw = parsed.raw;
          window.PF_ENUMS.rates = { ...(parsed.sections.TauxReglementes || DEFAULT_SECTIONS.TauxReglementes) };
          window.PF_ENUMS.ceilings = { ...(parsed.sections.Plafonds || DEFAULT_SECTIONS.Plafonds) };
          window.PF_ENUMS.source = 'data/enums.txt';
          loadedFromFile = true;
        }
      } catch (_) {}
    }
    window.PF_ENUMS.loaded = true;
    if (!loadedFromFile) {
      window.PF_ENUMS.source = 'fallback';
    }

    let totalUpdated = 0;
    if (typeof state !== 'undefined' && state) {
      totalUpdated += window.pfApplyDynamicEnumRatesToProfile(state);
    }
    if (typeof profilesStore !== 'undefined' && profilesStore && profilesStore.profiles) {
      Object.values(profilesStore.profiles).forEach(prof => {
        if (prof && prof !== state) {
          totalUpdated += window.pfApplyDynamicEnumRatesToProfile(prof);
        }
      });
    }

    if (totalUpdated > 0) {
      try {
        const isFoyer = typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive();
        if (!isFoyer && typeof saveState === 'function') {
          window._pfSuppressDrivePush = true;
          try { saveState(); } finally { window._pfSuppressDrivePush = false; }
        }
      } catch (_) {}
    }
    if (typeof window.pfSyncWrappedSeasonVisibility === 'function') {
      try { window.pfSyncWrappedSeasonVisibility(); } catch (_) {}
    }
    if (typeof renderCurrentView === 'function') {
      try { renderCurrentView(); } catch (_) {}
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    const nomInput = document.getElementById('asset-nom');
    const rateInput = document.getElementById('asset-expected-rate');
    const rateHint = document.getElementById('asset-rate-hint');
    if (nomInput && rateInput) {
      nomInput.addEventListener('input', () => {
        const pKey = document.getElementById('asset-poche')?.value || '';
        const poche = (typeof state !== 'undefined' && state && state.patrimoine) ? state.patrimoine[pKey] : null;
        const isLiq = typeof isLiquidityPoche === 'function' ? isLiquidityPoche(pKey, poche) : (pKey === 'livrets');
        if (!isLiq) return;
        const match = window.pfMatchEnumRate(nomInput.value);
        if (match) {
          rateInput.value = match.rate;
          if (rateHint) {
            rateHint.textContent = `✨ Taux officiel (${match.key} = ${String(match.rate).replace('.', ',')} % · data/enums.txt)`;
          }
        }
      });
    }
    setTimeout(() => { window.pfLoadEnumsAndApply(); }, 180);
  });
})();
