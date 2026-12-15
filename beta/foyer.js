/* ============================================================================
 * PatriFlow v14.2.3 — Module Vue Foyer (Multi-Membres + Listbox Co-détenteurs)
 * - Foyer à N membres (2, 3, 4+ profils) : local, Google Drive ou import .json
 * - Listbox dynamique des co-détenteurs (Comptes joints 50 % & Copropriété Immo)
 * - Consolidation & dédoublonnage intelligent :
 *     * Comptes joints & Immo partagés entre membres du Foyer -> 100 % sans doublon
 *       (même si saisi par un seul membre du foyer avec un co-détenteur du foyer)
 *     * Co-détenteur extérieur hors Foyer -> quote-part exacte conservée
 * - Lecture seule intégrale sur les vues financières + Quartier 3D du Foyer
 *   persistant (budget P€ = patrimoine financier net consolidé × 500)
 * ============================================================================ */
(function () {
  'use strict';

  let foyerActive = false;
  let hostStateRef = null;      // Référence vers le profil personnel de l'utilisateur
  let foyerStateRef = null;     // État consolidé actif en Vue Foyer

  function escF(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normKey(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function cloneDeep(obj) {
    try {
      return structuredClone(obj);
    } catch (_) {
      return JSON.parse(JSON.stringify(obj));
    }
  }

  function getHostState() {
    return (foyerActive && hostStateRef) ? hostStateRef : (typeof state !== 'undefined' ? state : null);
  }

  function ensureFoyerConfig(host) {
    if (!host || !host.meta) return null;
    if (!host.meta.foyerConfig || typeof host.meta.foyerConfig !== 'object') {
      host.meta.foyerConfig = {
        name: 'Mon Foyer',
        memberUids: host.meta.uid ? [host.meta.uid] : [],
        externalSnapshots: {},
        quartier: null,
        avatarPhoto: '',
        avatarSource: '',
        avatarCrop: null
      };
    }
    const cfg = host.meta.foyerConfig;
    if (typeof cfg.name !== 'string' || !cfg.name.trim()) cfg.name = 'Mon Foyer';
    if (!Array.isArray(cfg.memberUids)) cfg.memberUids = [];
    if (host.meta.uid && !cfg.memberUids.includes(host.meta.uid)) {
      cfg.memberUids.unshift(host.meta.uid);
    }
    if (!cfg.externalSnapshots || typeof cfg.externalSnapshots !== 'object') {
      cfg.externalSnapshots = {};
    }
    return cfg;
  }

  function getDisplayFirstName(profile) {
    if (!profile || !profile.meta) return 'Membre';
    const p = String(profile.meta.prenom || '').trim();
    if (p) return p;
    const full = String(profile.meta.profilNom || '').trim();
    return full ? full.split(/\s+/)[0] : 'Membre';
  }

  function getDisplayFullName(profile) {
    if (!profile || !profile.meta) return 'Profil';
    if (typeof formatDisplayFullName === 'function') {
      const f = formatDisplayFullName(profile.meta);
      if (f && f !== 'Nouveau profil') return f;
    }
    return String(profile.meta.profilNom || profile.meta.prenom || profile.meta.uid || 'Profil').trim();
  }

  // --- 1. DÉCOUVERTE DES PROFILS CONNUS (LOCAL + IMPORTS FOYER + GOOGLE DRIVE) ---
  function getKnownOtherProfiles(excludeUid) {
    const host = getHostState();
    const myUid = excludeUid || (host && host.meta ? host.meta.uid : '');
    const map = new Map();

    // A. Profils locaux (profilesStore)
    if (typeof profilesStore !== 'undefined' && profilesStore && profilesStore.profiles) {
      Object.entries(profilesStore.profiles).forEach(([uid, prof]) => {
        if (!prof || !prof.meta || uid === myUid) return;
        const name = getDisplayFullName(prof);
        if (!name || name === 'Nouveau profil') return;
        map.set(uid, {
          uid,
          name,
          firstName: getDisplayFirstName(prof),
          source: 'local',
          hasPassword: Boolean(prof.meta.password),
          updatedAtMs: Number(prof.meta.updatedAtMs || 0),
          profile: prof
        });
      });
    }

    // B. Clichés partenaires importés dans foyerConfig.externalSnapshots
    const cfg = ensureFoyerConfig(host);
    if (cfg && cfg.externalSnapshots) {
      Object.entries(cfg.externalSnapshots).forEach(([uid, snap]) => {
        if (!snap || !snap.meta || uid === myUid) return;
        const name = getDisplayFullName(snap);
        if (!map.has(uid)) {
          map.set(uid, {
            uid,
            name,
            firstName: getDisplayFirstName(snap),
            source: 'import',
            hasPassword: false,
            updatedAtMs: Number(snap.meta.updatedAtMs || 0),
            profile: snap
          });
        }
      });
    }

    // C. Profils détectés sur Google Drive (PatriFlow/) non encore en local
    if (typeof window.pfGDriveGetRemoteProfiles === 'function') {
      const remotes = window.pfGDriveGetRemoteProfiles() || [];
      remotes.forEach(rf => {
        if (!rf || !rf.uid || rf.uid === myUid) return;
        if (!map.has(rf.uid)) {
          map.set(rf.uid, {
            uid: rf.uid,
            name: rf.name || `Profil Drive (${rf.uid.slice(0, 6)}…)`,
            firstName: (rf.name || 'Drive').split(/\s+/)[0],
            source: 'drive',
            fileId: rf.fileId,
            hasPassword: false,
            updatedAtMs: rf.modifiedTime ? Date.parse(rf.modifiedTime) || 0 : 0,
            profile: null
          });
        } else {
          // Enrichir avec l'info Drive
          const existing = map.get(rf.uid);
          existing.onDrive = true;
          existing.fileId = rf.fileId;
        }
      });
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }

  // --- 2. LISTBOX DYNAMIQUE CO-DÉTENTEUR / COPROPRIÉTAIRE ---
  window.pfPopulateCoOwnerSelect = function (selectId, textInputId, selectedUid, selectedName) {
    const sel = document.getElementById(selectId);
    const txt = document.getElementById(textInputId);
    if (!sel) return;

    const others = getKnownOtherProfiles();
    const cleanUid = String(selectedUid || '').trim();
    const cleanName = String(selectedName || '').trim();
    const normCleanName = normKey(cleanName);

    let html = '<option value="">— Sélectionner un profil —</option>';
    others.forEach(p => {
      const srcTag = p.source === 'drive' ? '☁️ Drive' : (p.source === 'import' ? '📥 Foyer' : (p.onDrive ? '💻 Local · ☁️' : '💻 Local'));
      const ico = (p.profile && p.profile.meta && typeof window.pfGetProfileIcon === 'function') ? window.pfGetProfileIcon(p.profile.meta) : '👤';
      html += `<option value="uid:${escF(p.uid)}" data-name="${escF(p.name)}">${ico} ${escF(p.name)} (${srcTag})</option>`;
    });
    html += '<option value="__other__">✏️ Autre personne (hors PatriFlow)…</option>';
    sel.innerHTML = html;

    // Résolution de la sélection initiale (par UID, puis par nom normalisé pour rétrocompatibilité v13)
    let matched = null;
    if (cleanUid) {
      matched = others.find(p => p.uid === cleanUid) || null;
    }
    if (!matched && normCleanName) {
      matched = others.find(p => normKey(p.name) === normCleanName || normKey(p.firstName) === normCleanName) || null;
    }

    if (matched) {
      sel.value = `uid:${matched.uid}`;
      if (txt) {
        txt.value = matched.name;
        txt.dataset.coOwnerUid = matched.uid;
        txt.classList.add('hidden');
      }
    } else if (cleanName) {
      sel.value = '__other__';
      if (txt) {
        txt.value = cleanName;
        txt.dataset.coOwnerUid = '';
        txt.classList.remove('hidden');
      }
    } else {
      sel.value = '';
      if (txt) {
        txt.value = '';
        txt.dataset.coOwnerUid = '';
        txt.classList.add('hidden');
      }
    }
  };

  window.pfOnCoOwnerSelectChange = function (selectId, textInputId, triggerImmoPreview) {
    const sel = document.getElementById(selectId);
    const txt = document.getElementById(textInputId);
    if (!sel || !txt) return;

    const val = sel.value;
    if (val.startsWith('uid:')) {
      const uid = val.slice(4);
      const opt = sel.options[sel.selectedIndex];
      const name = opt ? (opt.getAttribute('data-name') || '') : '';
      txt.value = name;
      txt.dataset.coOwnerUid = uid;
      txt.classList.add('hidden');
    } else if (val === '__other__') {
      txt.dataset.coOwnerUid = '';
      if (txt.classList.contains('hidden')) {
        txt.value = '';
        txt.classList.remove('hidden');
      }
      txt.focus();
    } else {
      txt.value = '';
      txt.dataset.coOwnerUid = '';
      txt.classList.add('hidden');
    }

    if (triggerImmoPreview && typeof updateImmoModalSplitPreview === 'function') {
      updateImmoModalSplitPreview();
    }
  };

  window.pfReadCoOwnerSelection = function (selectId, textInputId) {
    const sel = document.getElementById(selectId);
    const txt = document.getElementById(textInputId);
    const val = sel ? sel.value : '';
    if (val.startsWith('uid:')) {
      const uid = val.slice(4);
      const opt = sel.options[sel.selectedIndex];
      const name = (opt && opt.getAttribute('data-name')) ? opt.getAttribute('data-name').trim() : (txt ? txt.value.trim() : '');
      return { uid, name };
    }
    if (val === '__other__' || (!sel && txt)) {
      return { uid: '', name: txt ? txt.value.trim() : '' };
    }
    return { uid: '', name: '' };
  };

  // --- 3. RÉSOLUTION DES MEMBRES DU FOYER & CONSOLIDATION ---
  function resolveFoyerMemberStates(host) {
    const cfg = ensureFoyerConfig(host);
    if (!cfg) return [];
    const list = [];
    const seen = new Set();

    const addIfValid = (uid, prof) => {
      if (!uid || !prof || !prof.patrimoine || !prof.budget || seen.has(uid)) return;
      seen.add(uid);
      list.push({
        uid,
        name: getDisplayFullName(prof),
        firstName: getDisplayFirstName(prof),
        updatedAtMs: Number((prof.meta && prof.meta.updatedAtMs) || 0),
        data: prof
      });
    };

    // Toujours inclure l'hôte en premier
    if (host && host.meta && host.meta.uid) {
      addIfValid(host.meta.uid, host);
    }

    (cfg.memberUids || []).forEach(uid => {
      if (seen.has(uid)) return;
      const localProf = (typeof profilesStore !== 'undefined' && profilesStore && profilesStore.profiles)
        ? profilesStore.profiles[uid]
        : null;
      const snapProf = cfg.externalSnapshots ? cfg.externalSnapshots[uid] : null;

      // Prendre la version la plus récente entre local et snapshot importé
      let chosen = localProf || snapProf;
      if (localProf && snapProf) {
        const tsL = Number((localProf.meta && localProf.meta.updatedAtMs) || 0);
        const tsS = Number((snapProf.meta && snapProf.meta.updatedAtMs) || 0);
        chosen = tsS > tsL ? snapProf : localProf;
      }
      if (chosen) addIfValid(uid, chosen);
    });

    return list;
  }

  function buildFoyerConsolidatedState(host) {
    const cfg = ensureFoyerConfig(host);
    const members = resolveFoyerMemberStates(host);
    if (members.length < 2) return null;

    const memberUidSet = new Set(members.map(m => m.uid));
    const memberNameSet = new Set();
    members.forEach(m => {
      if (m.name) memberNameSet.add(normKey(m.name));
      if (m.firstName) memberNameSet.add(normKey(m.firstName));
    });

    function isPersonInFoyer(uid, name, ownerUid) {
      if (uid && memberUidSet.has(uid) && uid !== ownerUid) return true;
      const nk = normKey(name);
      if (!nk) return false;
      for (const m of members) {
        if (m.uid === ownerUid) continue;
        if (normKey(m.name) === nk || normKey(m.firstName) === nk) return true;
      }
      return false;
    }

    // Base clonée depuis l'hôte (thème, préférences UI, clé API Gemini, etc.)
    const base = typeof DEFAULT_DATA !== 'undefined' ? cloneDeep(DEFAULT_DATA) : {};
    const foyerName = cfg.name || 'Mon Foyer';
    base.meta = {
      ...cloneDeep(host.meta),
      uid: `foyer_${host.meta.uid}`,
      prenom: foyerName,
      nom: '',
      profilNom: foyerName,
      isFoyerView: true,
      foyerMemberCount: members.length,
      foyerMemberNames: members.map(m => m.firstName),
      foyerAvatarPhoto: cfg.avatarPhoto || '',
      avatarPhoto: cfg.avatarPhoto || ''
    };

    // 1. PATRIMOINE FINANCIER (fusion par enveloppe + dédoublonnage & passage 100 % des comptes joints du Foyer)
    const mergedPat = {};
    const sharedLiquidMap = new Map(); // dedupKey -> { pocheKey, asset, updatedAtMs }

    members.forEach(m => {
      const pat = m.data.patrimoine || {};
      Object.entries(pat).forEach(([pocheKey, pocheObj]) => {
        if (!pocheObj) return;
        if (!mergedPat[pocheKey]) {
          mergedPat[pocheKey] = {
            ...cloneDeep(pocheObj),
            actifs: []
          };
        }
        const isLiq = (typeof isLiquidityPoche === 'function')
          ? isLiquidityPoche(pocheKey, pocheObj)
          : (pocheKey === 'compte_courant' || pocheKey === 'livrets' || pocheObj.isInvestment === false);
        const isCheckingPoche = (typeof window.pfIsCheckingEnvelope === 'function')
          ? window.pfIsCheckingEnvelope(pocheKey, pocheObj)
          : (pocheKey === 'compte_courant');

        (pocheObj.actifs || []).forEach(rawAsset => {
          if (!rawAsset) return;
          const a = cloneDeep(rawAsset);
          a.syncWithBudget = false; // Évite d'écraser un compte courant par la synchro budget en Vue Foyer

          const isCo = Boolean(a.coOwned && isLiq);
          if (isCo && isPersonInFoyer(a.coOwnerUid, a.coOwnerName, m.uid)) {
            // Compte joint entre membres du Foyer -> dédoublonnage intelligent (même si noms légèrement différents)
            let matchedKey = null;
            for (const [kEx, exEntry] of sharedLiquidMap.entries()) {
              if (exEntry.pocheKey !== pocheKey) continue;
              if (exEntry.ownerUid === m.uid) continue; // Ne pas fusionner deux comptes du même membre
              if (areSharedAccountNamesCompatible(exEntry.asset.nom, a.nom, false)) {
                matchedKey = kEx;
                break;
              }
            }
            const dedupKey = matchedKey || `${pocheKey}::${normKey(a.nom)}`;
            a.id = `foyer_shared_${dedupKey}`;
            a.coOwned = false;
            a._foyerShared = true;
            a._foyerOwnerName = 'Commun · 100 %';
            const prev = sharedLiquidMap.get(dedupKey);
            if (!prev) {
              sharedLiquidMap.set(dedupKey, { pocheKey, ownerUid: m.uid, asset: a, updatedAtMs: m.updatedAtMs });
            } else {
              const mergedOps = mergeSharedOperations(prev.asset.operations, a.operations);
              const useNew = m.updatedAtMs >= prev.updatedAtMs;
              const winner = useNew ? a : prev.asset;
              winner.operations = mergedOps;
              sharedLiquidMap.set(dedupKey, {
                pocheKey,
                ownerUid: useNew ? m.uid : prev.ownerUid,
                asset: winner,
                updatedAtMs: Math.max(m.updatedAtMs, prev.updatedAtMs)
              });
            }
          } else {
            // Les actifs individuels exclus du patrimoine ne doivent pas apparaître en Vue Foyer
            if (Boolean(a.excludeFromPatrimoine)) return;
            a.id = `${m.uid}__${a.id}`;
            a._foyerOwnerName = m.firstName;
            a._foyerOwnerUid = m.uid;
            const isMinorMember = Boolean(m.data && m.data.meta && (m.data.meta.isJunior || (Number(m.data.meta.age) > 0 && Number(m.data.meta.age) < 18)));
            if (isCheckingPoche && host && host.meta && m.uid !== host.meta.uid && !isMinorMember) {
              a._foyerPrivateChecking = true;
            }
            a._foyerOwnerMeta = {
              gender: (m.data.meta && m.data.meta.gender) || '',
              age: (m.data.meta && m.data.meta.age) || null,
              avatarPhoto: (m.data.meta && m.data.meta.avatarPhoto) || ''
            };
            mergedPat[pocheKey].actifs.push(a);
          }
        });
      });
    });

    sharedLiquidMap.forEach(({ pocheKey, asset }) => {
      if (mergedPat[pocheKey]) {
        mergedPat[pocheKey].actifs.unshift(asset);
      }
    });
    base.patrimoine = mergedPat;

    // 2. IMMOBILIER (dédoublonnage & passage 100 % si copropriétaire dans le Foyer)
    const mergedImmo = [];
    const sharedImmoMap = new Map();

    members.forEach(m => {
      (m.data.immobilier || []).forEach(rawProp => {
        if (!rawProp) return;
        const prop = cloneDeep(rawProp);
        const isCop = prop.isCoprop !== undefined
          ? Boolean(prop.isCoprop)
          : ((Number(prop.quotePartPct) || 100) < 100 || Boolean((prop.coProprietaire || '').trim()));

        if (isCop && isPersonInFoyer(prop.coProprietaireUid, prop.coProprietaire, m.uid)) {
          const loanRef = normKey(prop.credit && prop.credit.numeroPret);
          const dedupKey = loanRef || `${normKey(prop.nom)}_${Math.round(Number(prop.prixAchat || 0))}`;
          const totalApport = Number(prop.apportGlobal) > 0
            ? Number(prop.apportGlobal)
            : (Number(prop.apportPersonnel || 0) + Number(prop.apportCoProprietaire || 0));

          prop.id = `foyer_immo_${dedupKey}`;
          prop.isCoprop = false;
          prop.quotePartPct = 100;
          prop.apportPersonnel = totalApport;
          prop.apportGlobal = totalApport;
          prop.apportCoProprietaire = 0;
          prop.creditByApport = false;
          prop._foyerShared = true;
          prop._foyerOwnerName = 'Commun · 100 %';

          const prev = sharedImmoMap.get(dedupKey);
          if (!prev || m.updatedAtMs >= prev.updatedAtMs) {
            sharedImmoMap.set(dedupKey, { prop, updatedAtMs: m.updatedAtMs });
          }
        } else {
          prop.id = `${m.uid}__${prop.id}`;
          prop._foyerOwnerName = m.firstName;
          prop._foyerOwnerUid = m.uid;
          mergedImmo.push(prop);
        }
      });
    });

    sharedImmoMap.forEach(({ prop }) => mergedImmo.unshift(prop));
    base.immobilier = mergedImmo;

    // 3. BUDGET MENSUEL CONSOLIDÉ
    const catRevSet = new Set();
    const catDepSet = new Set();
    const passiveSet = new Set();
    const catColors = {};
    const catIcons = {};
    const mergedTxs = [];
    const mergedSoldesDebut = {};
    const mergedAttendus = {};
    const mergedPlafonds = {};

    members.forEach(m => {
      const b = m.data.budget || {};
      (b.categoriesRevenus || []).forEach(c => catRevSet.add(c));
      (b.categoriesDepenses || []).forEach(c => catDepSet.add(c));
      (b.passiveCategories || []).forEach(c => passiveSet.add(c));
      Object.assign(catColors, b.categoryColors || {});
      Object.assign(catIcons, b.categoryIcons || {});

      Object.entries(b.plafondsDepenses || {}).forEach(([k, v]) => {
        mergedPlafonds[k] = Number(((mergedPlafonds[k] || 0) + (Number(v) || 0)).toFixed(2));
      });

      Object.entries(b.soldesDebutMois || {}).forEach(([ym, val]) => {
        mergedSoldesDebut[ym] = Number(((mergedSoldesDebut[ym] || 0) + (Number(val) || 0)).toFixed(2));
      });

      Object.entries(b.attendusParMois || {}).forEach(([ym, obj]) => {
        if (!obj || typeof obj !== 'object') return;
        if (!mergedAttendus[ym]) mergedAttendus[ym] = { revenus: {}, depenses: {}, epargne: 0 };
        Object.entries(obj.revenus || {}).forEach(([k, v]) => {
          mergedAttendus[ym].revenus[k] = Number(((mergedAttendus[ym].revenus[k] || 0) + (Number(v) || 0)).toFixed(2));
        });
        Object.entries(obj.depenses || {}).forEach(([k, v]) => {
          mergedAttendus[ym].depenses[k] = Number(((mergedAttendus[ym].depenses[k] || 0) + (Number(v) || 0)).toFixed(2));
        });
        mergedAttendus[ym].epargne = Number(((mergedAttendus[ym].epargne || 0) + (Number(obj.epargne) || 0)).toFixed(2));
      });

      (b.transactions || []).forEach(rawTx => {
        if (!rawTx) return;
        const tx = cloneDeep(rawTx);
        tx.id = `${m.uid}__${tx.id}`;
        tx._foyerOwnerName = m.firstName;
        tx._foyerOwnerUid = m.uid;
        tx._foyerOwnerMeta = {
          gender: (m.data.meta && m.data.meta.gender) || '',
          age: (m.data.meta && m.data.meta.age) || null,
          avatarPhoto: (m.data.meta && m.data.meta.avatarPhoto) || ''
        };
        mergedTxs.push(tx);
      });
    });

    base.budget = {
      ...(cloneDeep(host.budget || {})),
      categoriesRevenus: Array.from(catRevSet),
      categoriesDepenses: Array.from(catDepSet),
      passiveCategories: Array.from(passiveSet),
      categoryColors: catColors,
      categoryIcons: catIcons,
      plafondsDepenses: mergedPlafonds,
      soldesDebutMois: mergedSoldesDebut,
      attendusParMois: mergedAttendus,
      transactions: mergedTxs
    };

    // 4. HISTORIQUE PATRIMONIAL CONSOLIDÉ (carry-forward par date)
    const allDatesSet = new Set();
    const memberHists = members.map(m => {
      const arr = Array.isArray(m.data.historiquePatrimoine) ? m.data.historiquePatrimoine : [];
      const sorted = [...arr].filter(h => h && h.date).sort((a, b) => String(a.date).localeCompare(String(b.date)));
      sorted.forEach(h => allDatesSet.add(h.date));
      return sorted;
    });
    const allDates = Array.from(allDatesSet).sort((a, b) => String(a).localeCompare(String(b)));
    const mergedHist = [];
    allDates.forEach(dt => {
      const point = { date: dt, total: 0 };
      memberHists.forEach(sorted => {
        let last = null;
        for (let i = 0; i < sorted.length; i++) {
          if (sorted[i].date <= dt) last = sorted[i];
          else break;
        }
        if (last) {
          point.total = Number((point.total + (Number(last.total) || 0)).toFixed(2));
          Object.entries(last).forEach(([k, v]) => {
            if (k === 'date' || k === 'total') return;
            if (typeof v === 'number' && !isNaN(v)) {
              point[k] = Number(((point[k] || 0) + v).toFixed(2));
            }
          });
        }
      });
      mergedHist.push(point);
    });
    base.historiquePatrimoine = mergedHist;

    // 5. OBJECTIFS CONSOLIDÉS
    const mergedGoals = [];
    members.forEach(m => {
      (m.data.objectifs || []).forEach(g => {
        if (!g) return;
        const cg = cloneDeep(g);
        cg.id = `${m.uid}__${cg.id}`;
        cg.nom = `${cg.nom || 'Objectif'} (${m.firstName})`;
        mergedGoals.push(cg);
      });
    });
    base.objectifs = mergedGoals;

    // 6. QUARTIER 3D DU FOYER (propre espace persistant à bâtir ensemble !)
    if (cfg.quartier && typeof cfg.quartier === 'object') {
      base.quartier = cloneDeep(cfg.quartier);
    } else {
      delete base.quartier; // Initialisé proprement à neuf par ensureQuartierState()
    }

    return base;
  }

  // --- 4. BASCULE MOI <-> FOYER & PERSISTANCE QUARTIER 3D FOYER ---
  window.pfFoyerIsActive = function () {
    return foyerActive;
  };

  window.pfFoyerGuardWrite = function () {
    if (!foyerActive) return false;
    if (typeof showToast === 'function') {
      showToast('🏡 Vue Foyer en lecture seule — basculez sur « Moi » pour modifier vos finances.', 'info');
    }
    return true;
  };

  window.pfFoyerPersistQuartierOnly = function () {
    if (!foyerActive || !hostStateRef || !state) return;
    const cfg = ensureFoyerConfig(hostStateRef);
    if (!cfg) return;
    if (state.quartier) {
      cfg.quartier = cloneDeep(state.quartier);
    }
    // Sauvegarde propre du profil hôte SANS jamais écraser ses données financières personnelles
    hostStateRef.meta.updatedAtMs = Date.now();
    if (typeof profilesStore !== 'undefined' && profilesStore && hostStateRef.meta.uid) {
      profilesStore.activeId = hostStateRef.meta.uid;
      profilesStore.profiles[hostStateRef.meta.uid] = hostStateRef;
      try {
        localStorage.setItem(PROFILES_KEY, JSON.stringify(profilesStore));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(hostStateRef));
      } catch (_) {}
      if (typeof saveProfilesStoreToIDB === 'function') {
        try { saveProfilesStoreToIDB(profilesStore); } catch (_) {}
      }
      if (typeof window.pfGDriveSchedulePush === 'function') {
        try { window.pfGDriveSchedulePush(hostStateRef); } catch (_) {}
      }
    }
  };

  window.pfFoyerExitSilent = function () {
    if (!foyerActive) return;
    if (hostStateRef && state && state.quartier) {
      const cfg = ensureFoyerConfig(hostStateRef);
      if (cfg) cfg.quartier = cloneDeep(state.quartier);
    }
    if (hostStateRef) {
      state = hostStateRef;
    }
    foyerActive = false;
    foyerStateRef = null;
    document.documentElement.classList.remove('pf-foyer-active');
    window.pfFoyerUpdateUI();
  };

  window.pfFoyerSetMode = function (enableFoyer) {
    const want = Boolean(enableFoyer);
    if (want === foyerActive) return;

    if (want) {
      const host = getHostState();
      const members = resolveFoyerMemberStates(host);
      if (members.length < 2) {
        window.openFoyerConfigModal();
        return;
      }
      const consolidated = buildFoyerConsolidatedState(host);
      if (!consolidated) {
        window.openFoyerConfigModal();
        return;
      }
      hostStateRef = host;
      foyerStateRef = consolidated;
      state = consolidated;
      foyerActive = true;
      document.documentElement.classList.add('pf-foyer-active');
      if (typeof playFX === 'function') playFX('success');
      if (typeof showToast === 'function') {
        showToast(`🏡 Vue Foyer activée · ${consolidated.meta.profilNom} (${members.length} membres)`, 'success');
      }
    } else {
      window.pfFoyerExitSilent();
      if (typeof playFX === 'function') playFX('tab');
      if (typeof showToast === 'function') showToast('👤 Retour sur votre profil personnel', 'info');
    }

    if (typeof updateHeaderProfileBadge === 'function') updateHeaderProfileBadge();
    window.pfFoyerUpdateUI();
    if (foyerActive && typeof currentView === 'string' && currentView === 'budget' && typeof switchView === 'function') {
      switchView('dashboard');
      return;
    }
    if (typeof renderCurrentView === 'function') renderCurrentView();
    if (typeof currentView === 'string' && currentView === 'quartier' && typeof window.renderQuartierView === 'function') {
      window.renderQuartierView();
    }
  };

  window.pfFoyerUpdateUI = function () {
    const host = getHostState();
    const members = resolveFoyerMemberStates(host);
    const hasFoyer = members.length >= 2;
    const cfg = ensureFoyerConfig(host);

    // 1. Switchs Moi | Foyer (PC & Mobile)
    ['pf-foyer-switch-pc', 'pf-foyer-switch-mob'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.toggle('hidden', !hasFoyer);
      const btnMe = el.querySelector('[data-foyer-btn="me"]');
      const btnFoy = el.querySelector('[data-foyer-btn="foyer"]');
      if (btnMe) btnMe.classList.toggle('is-active', !foyerActive);
      if (btnFoy) {
        btnFoy.classList.toggle('is-active', foyerActive);
        const fPhoto = cfg && cfg.avatarPhoto ? cfg.avatarPhoto : '';
        const iconHtml = fPhoto
          ? `<img src="${escF(fPhoto)}" alt="Foyer" class="pf-foyer-switch-photo" />`
          : '🏡';
        btnFoy.innerHTML = id === 'pf-foyer-switch-pc'
          ? `<span class="inline-flex items-center gap-1">${iconHtml}<span>Foyer</span></span>`
          : iconHtml;
      }
    });

    // 2. Bandeau de contexte Vue Foyer
    const banner = document.getElementById('pf-foyer-banner');
    if (banner) {
      banner.classList.toggle('hidden', !foyerActive);
      const iconEl = document.getElementById('pf-foyer-banner-icon');
      if (iconEl) {
        const fPhoto = cfg && cfg.avatarPhoto ? cfg.avatarPhoto : '';
        iconEl.innerHTML = fPhoto
          ? `<img src="${escF(fPhoto)}" alt="Foyer" class="pf-foyer-switch-photo" />`
          : '🏡';
      }
      const lbl = document.getElementById('pf-foyer-banner-text');
      if (lbl && foyerActive) {
        const names = members.map(m => m.firstName).join(' + ');
        lbl.textContent = `${cfg ? cfg.name : 'Foyer'} (${members.length} membres : ${names}) · Lecture seule · Comptes courants perso privés`;
      }
    }

    // 3. Avatar & sous-titre du bouton Mon Foyer dans le tiroir mobile
    const drawerFoyAv = document.getElementById('min-drawer-foyer-avatar');
    if (drawerFoyAv) {
      const fPhoto = cfg && cfg.avatarPhoto ? cfg.avatarPhoto : '';
      drawerFoyAv.innerHTML = fPhoto && fPhoto.startsWith('data:image/')
        ? `<img src="${escF(fPhoto)}" alt="Foyer" class="w-full h-full object-cover" />`
        : '🏡';
    }
    const drawerSub = document.getElementById('min-drawer-foyer-sub');
    if (drawerSub) {
      drawerSub.textContent = hasFoyer
        ? `${cfg.name} · ${members.length} membres`
        : 'Consolider 2+ profils & Quartier 3D commun';
    }

    // 3b. Option A (v15.0.3) : Carte unique fusionnée dans le tiroir mobile quand Vue Foyer active
    const profCard = document.getElementById('min-drawer-profile-card');
    const foyCard = document.getElementById('min-drawer-foyer-card');
    const mergedCard = document.getElementById('min-drawer-foyer-merged-card');
    if (mergedCard) {
      const showMerged = Boolean(foyerActive && hasFoyer);
      mergedCard.classList.toggle('hidden', !showMerged);
      if (profCard) profCard.classList.toggle('hidden', showMerged);
      if (foyCard) foyCard.classList.toggle('hidden', showMerged);
      if (showMerged) {
        const fPhoto = cfg && cfg.avatarPhoto ? cfg.avatarPhoto : '';
        const mAv = document.getElementById('min-drawer-foyer-merged-avatar');
        if (mAv) {
          mAv.innerHTML = fPhoto && fPhoto.startsWith('data:image/')
            ? `<img src="${escF(fPhoto)}" alt="Foyer" class="w-full h-full object-cover" />`
            : '🏡';
        }
        const mKick = document.getElementById('min-drawer-foyer-merged-kicker');
        if (mKick) mKick.textContent = `Vue Foyer active · ${members.length} membres`;
        const mName = document.getElementById('min-drawer-foyer-merged-name');
        if (mName) mName.textContent = cfg.name || 'Mon Foyer';
        const mMem = document.getElementById('min-drawer-foyer-merged-members');
        if (mMem) mMem.textContent = members.map(m => m.label).join(' + ');
        const backLbl = document.getElementById('min-drawer-foyer-back-lbl');
        if (backLbl) {
          const hostName = (host && host.meta && (host.meta.prenom || host.meta.profilNom))
            ? String(host.meta.prenom || host.meta.profilNom).trim().split(/\s+/)[0]
            : 'moi';
          backLbl.textContent = `Revenir sur ${hostName}`;
        }
      }
    }
  };

  // --- 5. MODALE « CONFIGURER MON FOYER » (Multi-membres Local + Drive + Import JSON) ---
  function ensureFoyerModalDom() {
    let modal = document.getElementById('pf-foyer-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pf-foyer-modal';
      modal.className = 'pf-gi-overlay hidden';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.innerHTML = `
        <div class="pf-gi-dialog" style="max-width: 580px;" onclick="event.stopPropagation()">
          <div class="pf-gi-header">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="pf-gi-logo-badge">🏡</span>
              <div class="min-w-0">
                <h3 class="font-display font-extrabold text-sm sm:text-base leading-tight truncate">Mon Foyer · Multi-Profils</h3>
                <p class="text-[11px] opacity-75 truncate">Fusion budgétaire, patrimoniale (100 % communs) & Quartier 3D</p>
              </div>
            </div>
            <button type="button" onclick="window.closeFoyerConfigModal()" class="pf-gi-close-btn" aria-label="Fermer">✕</button>
          </div>
          <div id="pf-foyer-modal-body" class="pf-gi-body"></div>
        </div>
      `;
      modal.addEventListener('click', (e) => { if (e.target === modal) window.closeFoyerConfigModal(); });
      document.body.appendChild(modal);
    }
    return modal;
  }

  function renderFoyerConfigModalBody() {
    const body = document.getElementById('pf-foyer-modal-body');
    if (!body) return;
    const host = getHostState();
    const cfg = ensureFoyerConfig(host);
    if (!cfg) return;

    const myUid = host.meta.uid;
    const myName = getDisplayFullName(host);
    const others = getKnownOtherProfiles(myUid);
    const activeSet = new Set(cfg.memberUids || []);

    const otherRowsHtml = others.length > 0
      ? others.map(p => {
          const isMember = activeSet.has(p.uid);
          const srcPill = p.source === 'drive'
            ? '<span class="px-1.5 py-0.5 rounded-md bg-sky-500/20 text-sky-300 text-[9.5px] font-bold">☁️ Drive</span>'
            : (p.source === 'import'
              ? '<span class="px-1.5 py-0.5 rounded-md bg-violet-500/20 text-violet-300 text-[9.5px] font-bold">📥 Importé</span>'
              : '<span class="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[9.5px] font-bold">💻 Local</span>');
          const pwdBadge = p.hasPassword ? '<span class="text-[10px] opacity-75" title="Mot de passe requis à l’ajout">🔒</span>' : '';
          const delSnapBtn = p.source === 'import'
            ? `<button type="button" onclick="window._pfFoyerRemoveSnapshot('${escF(p.uid)}')" class="p-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[10px] font-bold" title="Supprimer ce cliché importé">🗑️</button>`
            : '';

          return `
            <div class="pf-foyer-member-card ${isMember ? 'is-selected' : ''}">
              <div class="flex items-center justify-between gap-2">
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    ${(p.profile && p.profile.meta && typeof window.pfBuildAvatarHtml === 'function')
                      ? window.pfBuildAvatarHtml(p.profile.meta, { sizeCls: 'w-7 h-7', textCls: 'text-sm', active: isMember })
                      : `<span class="text-sm">${(p.profile && p.profile.meta && typeof window.pfGetProfileIcon === 'function') ? window.pfGetProfileIcon(p.profile.meta) : '👤'}</span>`
                    }
                    <span class="text-xs font-extrabold text-white truncate">${escF(p.name)}</span>
                    ${srcPill}
                    ${pwdBadge}
                  </div>
                  <div class="text-[10px] text-slate-300/80 mt-0.5">
                    ID : ${escF(p.uid.slice(0, 6))}…${p.updatedAtMs ? ' · Màj ' + new Date(p.updatedAtMs).toLocaleDateString('fr-FR') : ''}
                  </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  ${delSnapBtn}
                  ${isMember
                    ? `<span class="px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold bg-emerald-500/25 text-emerald-200 border border-emerald-400/40">✓ Membre</span>
                       <button type="button" onclick="if(confirm('Retirer ${escF(p.name)} du Foyer ? (Son profil personnel sera conservé)')) window._pfFoyerToggleMember('${escF(p.uid)}', '${escF(p.source)}', '${escF(p.fileId || '')}')" title="Retirer ce membre du Foyer"
                         class="px-2 py-1.5 rounded-xl text-[11px] font-extrabold bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border border-rose-400/35 transition">🗑️</button>`
                    : `<button type="button" onclick="window._pfFoyerToggleMember('${escF(p.uid)}', '${escF(p.source)}', '${escF(p.fileId || '')}')"
                         class="px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold transition bg-white/12 hover:bg-white/20 text-slate-100">+ Ajouter</button>`
                  }
                </div>
              </div>
            </div>
          `;
        }).join('')
      : `<div class="p-3 rounded-xl bg-white/5 border border-white/10 text-[11px] text-slate-300 text-center">
           Aucun autre profil détecté en local ou sur Google Drive pour le moment.<br/>
           Importez un fichier <strong>data-xxxx.json</strong> ci-dessous pour ajouter un membre !
         </div>`;

    const membersCount = resolveFoyerMemberStates(host).length;

    body.innerHTML = `
      <div class="space-y-3.5">
        <!-- 1. Nom & Photo du Foyer -->
        <div class="pf-immo-ai-section space-y-2.5">
          <div class="flex items-center gap-3">
            <div class="w-14 h-14 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-2xl shrink-0 overflow-hidden ring-2 ring-white/25 shadow-md">
              ${cfg.avatarPhoto ? `<img src="${escF(cfg.avatarPhoto)}" alt="Photo du Foyer" class="w-full h-full object-cover" />` : '🏡'}
            </div>
            <div class="min-w-0 flex-1 space-y-1.5">
              <div class="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">Photo du Foyer <span class="opacity-70 font-normal normal-case">(remplace 🏡)</span></div>
              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" onclick="window._pfFoyerTriggerPhotoPick()" class="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer active:scale-95 transition">
                  📷 Importer
                </button>
                <input id="pf-foyer-photo-file-input" type="file" accept="image/*" style="position:fixed;left:-9999px;top:-9999px;opacity:0;width:1px;height:1px;" onchange="window.pfHandleAvatarFilePick && window.pfHandleAvatarFilePick('foyer', this)" />
                ${cfg.avatarPhoto ? `<button type="button" onclick="window._pfFoyerRecropPhoto()" class="px-2.5 py-1 rounded-lg bg-white/12 hover:bg-white/20 text-white text-[11px] font-bold transition">✂️ Recadrer</button>` : ''}
                ${cfg.avatarPhoto ? `<button type="button" onclick="window._pfFoyerClearPhoto()" class="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 text-[11px] font-bold transition" title="Revenir à l'icône 🏡">🗑️</button>` : ''}
              </div>
            </div>
          </div>
          <div class="space-y-1">
            <label for="pf-foyer-name-input" class="block text-[10.5px] font-extrabold uppercase tracking-wider text-sky-300">Nom du Foyer</label>
            <input type="text" id="pf-foyer-name-input" value="${escF(cfg.name)}" oninput="window._pfFoyerRename(this.value)" placeholder="Ex: Foyer Laurent-Baron" class="pf-immo-ai-input text-xs font-bold" />
          </div>
        </div>

        <!-- 2. Liste des membres -->
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-300">Membres du Foyer (${membersCount})</span>
            ${typeof window.pfGDriveRefreshRemoteList === 'function'
              ? `<button type="button" onclick="window._pfFoyerScanDrive()" class="text-[10.5px] font-bold text-sky-300 hover:underline">☁️ Actualiser Drive</button>`
              : ''}
          </div>

          <!-- Profil hôte (toujours inclus) -->
          <div class="pf-foyer-member-card is-selected">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  ${typeof window.pfBuildAvatarHtml === 'function' ? window.pfBuildAvatarHtml(host.meta, { sizeCls: 'w-7 h-7', textCls: 'text-sm', active: true }) : ''}
                  <div class="text-xs font-extrabold text-white truncate">⭐ ${escF(myName)} <span class="opacity-75 font-semibold">(Vous)</span></div>
                </div>
                <div class="text-[10px] text-emerald-200/80">Profil principal hôte du Foyer</div>
              </div>
              <span class="px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 text-[10px] font-extrabold shrink-0">Inclus</span>
            </div>
          </div>

          ${otherRowsHtml}
        </div>

        <!-- 3. Importer un profil partenaire (.json) -->
        <div class="pf-immo-ai-section space-y-2">
          <div class="text-[10.5px] font-extrabold uppercase tracking-wider text-violet-300">Ajouter / Mettre à jour un proche (autre appareil ou autre Drive)</div>
          <p class="text-[10.5px] text-slate-300 leading-snug">
            Importez le fichier <strong>data-xxxx.json</strong> exporté par un proche : il est mémorisé en <strong>lecture seule</strong> dans votre Foyer (et synchronisé sur votre Drive) sans jamais modifier son profil.
          </p>
          <input type="file" id="pf-foyer-import-file" accept=".json,application/json" onchange="window._pfFoyerImportFile(this)" class="hidden" />
          <button type="button" onclick="document.getElementById('pf-foyer-import-file').click()" class="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-white/18 text-white text-xs font-extrabold transition">
            📥 Importer un profil membre (.json)
          </button>
        </div>

        <!-- 4. Actions finales -->
        <div class="flex items-center justify-between gap-2 pt-1">
          <button type="button" onclick="window.closeFoyerConfigModal()" class="pf-gi-btn-soft px-3.5 py-2.5 text-xs font-bold">Fermer</button>
          ${membersCount >= 2
            ? `<button type="button" onclick="window.closeFoyerConfigModal(); window.pfFoyerSetMode(${foyerActive ? 'false' : 'true'});" class="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 text-white text-xs font-extrabold shadow-md active:scale-[0.98] transition">
                 ${foyerActive ? '👤 Revenir sur ma vue personnelle' : `🏡 Activer la Vue Foyer (${membersCount} membres)`}
               </button>`
            : `<span class="text-[10.5px] text-amber-200 font-semibold">Ajoutez au moins 1 autre membre pour activer la Vue Foyer.</span>`
          }
        </div>
      </div>
    `;
  }

  function persistHostConfig() {
    const host = getHostState();
    if (!host) return;
    if (foyerActive) {
      // Reconstruire immédiatement l'état consolidé si la config a changé
      const next = buildFoyerConsolidatedState(host);
      if (next) {
        foyerStateRef = next;
        state = next;
      } else {
        window.pfFoyerExitSilent();
      }
      window.pfFoyerPersistQuartierOnly();
    } else if (typeof saveState === 'function') {
      saveState();
    }
    window.pfFoyerUpdateUI();
    if (typeof renderCurrentView === 'function') renderCurrentView();
  }

  window.openFoyerConfigModal = function () {
    const modal = ensureFoyerModalDom();
    renderFoyerConfigModalBody();
    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
    if (typeof playFX === 'function') playFX('tab');
  };

  window.closeFoyerConfigModal = function () {
    const modal = document.getElementById('pf-foyer-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    setTimeout(() => modal.classList.add('hidden'), 180);
  };

  window._pfFoyerTriggerPhotoPick = function () {
    const inp = document.getElementById('pf-foyer-photo-file-input');
    if (inp) {
      inp.value = '';
      inp.click();
    }
  };

  window._pfOnFoyerAvatarCropped = function (croppedDataUrl, srcDataUrl, cropObj) {
    const host = getHostState();
    const cfg = ensureFoyerConfig(host);
    if (!cfg) return;
    cfg.avatarPhoto = croppedDataUrl || '';
    cfg.avatarSource = srcDataUrl || croppedDataUrl || '';
    cfg.avatarCrop = cropObj || null;
    persistHostConfig();
    if (foyerActive && state && state.meta) {
      state.meta.foyerAvatarPhoto = cfg.avatarPhoto;
      state.meta.avatarPhoto = cfg.avatarPhoto;
      if (typeof updateHeaderProfileBadge === 'function') updateHeaderProfileBadge();
    }
    window.pfFoyerUpdateUI();
    renderFoyerConfigModalBody();
    if (typeof showToast === 'function') showToast('🏡 Photo du Foyer enregistrée !', 'success');
  };

  window._pfFoyerRecropPhoto = function () {
    const host = getHostState();
    const cfg = ensureFoyerConfig(host);
    if (!cfg || !(cfg.avatarSource || cfg.avatarPhoto)) return;
    if (typeof window.pfOpenAvatarCropper === 'function') {
      window.pfOpenAvatarCropper('foyer', cfg.avatarSource || cfg.avatarPhoto, cfg.avatarCrop || { x: 0, y: 0, zoom: 1 });
    }
  };

  window._pfFoyerClearPhoto = function () {
    const host = getHostState();
    const cfg = ensureFoyerConfig(host);
    if (!cfg) return;
    cfg.avatarPhoto = '';
    cfg.avatarSource = '';
    cfg.avatarCrop = null;
    persistHostConfig();
    if (foyerActive && state && state.meta) {
      state.meta.foyerAvatarPhoto = '';
      state.meta.avatarPhoto = '';
      if (typeof updateHeaderProfileBadge === 'function') updateHeaderProfileBadge();
    }
    window.pfFoyerUpdateUI();
    renderFoyerConfigModalBody();
    if (typeof showToast === 'function') showToast('Icône 🏡 du Foyer rétablie.', 'info');
  };

  window._pfFoyerRename = function (val) {
    const host = getHostState();
    const cfg = ensureFoyerConfig(host);
    if (!cfg) return;
    cfg.name = String(val || '').trim() || 'Mon Foyer';
    persistHostConfig();
  };

  window._pfFoyerToggleMember = async function (uid, source, fileId) {
    const host = getHostState();
    const cfg = ensureFoyerConfig(host);
    if (!cfg || !uid || uid === host.meta.uid) return;

    const idx = cfg.memberUids.indexOf(uid);
    if (idx >= 0) {
      cfg.memberUids.splice(idx, 1);
      persistHostConfig();
      renderFoyerConfigModalBody();
      if (typeof showToast === 'function') showToast('Membre retiré du Foyer.', 'info');
      return;
    }

    // Si profil Drive distant pas encore téléchargé -> téléchargement en lecture seule dans externalSnapshots
    if (source === 'drive' && fileId && typeof window.pfGDriveDownloadProfileById === 'function') {
      try {
        if (typeof showToast === 'function') showToast('☁️ Chargement du profil depuis Google Drive…', 'info');
        const remoteProf = await window.pfGDriveDownloadProfileById(fileId);
        if (!remoteProf || !remoteProf.patrimoine || !remoteProf.budget) {
          throw new Error('Fichier profil invalide sur Drive.');
        }
        const norm = typeof normalizeProfileData === 'function' ? normalizeProfileData(cloneDeep(remoteProf), false) : remoteProf;
        cfg.externalSnapshots[uid] = norm;
        cfg.memberUids.push(uid);
        persistHostConfig();
        renderFoyerConfigModalBody();
        if (typeof showToast === 'function') showToast(`🏡 ${getDisplayFullName(norm)} ajouté au Foyer !`, 'success');
      } catch (err) {
        if (typeof showToast === 'function') showToast('Erreur Drive : ' + (err && err.message ? err.message : String(err)), 'error');
      }
      return;
    }

    // Si profil local protégé par mot de passe -> validation unique
    const localProf = (typeof profilesStore !== 'undefined' && profilesStore && profilesStore.profiles)
      ? profilesStore.profiles[uid]
      : null;
    if (localProf && localProf.meta && localProf.meta.password && typeof openPasswordModal === 'function') {
      openPasswordModal({
        mode: 'verify',
        profileId: uid,
        onSuccess: () => {
          if (!cfg.memberUids.includes(uid)) cfg.memberUids.push(uid);
          persistHostConfig();
          renderFoyerConfigModalBody();
          if (typeof showToast === 'function') showToast(`🏡 ${getDisplayFullName(localProf)} ajouté au Foyer !`, 'success');
        }
      });
      return;
    }

    cfg.memberUids.push(uid);
    persistHostConfig();
    renderFoyerConfigModalBody();
    if (typeof showToast === 'function') showToast('🏡 Membre ajouté au Foyer !', 'success');
  };

  window._pfFoyerImportFile = function (inputEl) {
    const file = inputEl && inputEl.files ? inputEl.files[0] : null;
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!parsed || !parsed.patrimoine || !parsed.budget) {
          throw new Error('Ce fichier ne semble pas être un profil PatriFlow valide.');
        }
        const norm = typeof normalizeProfileData === 'function' ? normalizeProfileData(parsed, false) : parsed;
        const host = getHostState();
        const cfg = ensureFoyerConfig(host);
        if (!cfg) return;
        const uid = norm.meta.uid;
        if (uid === host.meta.uid) {
          if (typeof showToast === 'function') showToast('Ce fichier correspond déjà à votre propre profil.', 'warning');
          return;
        }
        cfg.externalSnapshots[uid] = norm;
        if (!cfg.memberUids.includes(uid)) cfg.memberUids.push(uid);
        persistHostConfig();
        renderFoyerConfigModalBody();
        if (typeof playFX === 'function') playFX('success');
        if (typeof showToast === 'function') {
          showToast(`📥 Profil « ${getDisplayFullName(norm)} » importé dans votre Foyer !`, 'success');
        }
      } catch (err) {
        if (typeof showToast === 'function') {
          showToast('Erreur import Foyer : ' + (err && err.message ? err.message : String(err)), 'error');
        }
      } finally {
        if (inputEl) inputEl.value = '';
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  window._pfFoyerRemoveSnapshot = function (uid) {
    const host = getHostState();
    const cfg = ensureFoyerConfig(host);
    if (!cfg || !uid) return;
    if (cfg.externalSnapshots) delete cfg.externalSnapshots[uid];
    cfg.memberUids = (cfg.memberUids || []).filter(x => x !== uid);
    persistHostConfig();
    renderFoyerConfigModalBody();
    if (typeof showToast === 'function') showToast('Cliché membre supprimé du Foyer.', 'info');
  };

  window._pfFoyerScanDrive = async function () {
    if (typeof window.pfGDriveRefreshRemoteList !== 'function') return;
    try {
      await window.pfGDriveRefreshRemoteList();
      renderFoyerConfigModalBody();
      if (typeof showToast === 'function') showToast('☁️ Liste des profils Google Drive actualisée.', 'success');
    } catch (err) {
      if (typeof showToast === 'function') showToast('Connectez d’abord Google Drive pour lister les profils distants.', 'warning');
    }
  };


  // ==========================================================================
  // v14.2.3 : Matching intelligent & Synchronisation bidirectionnelle des
  //           comptes co-détenus (ex. CSL Vert commun <-> CLS Vert - Provision)
  // ==========================================================================
  function tokenizeSharedName(str) {
    const stop = new Set(['de', 'du', 'des', 'le', 'la', 'les', 'et', 'en', 'au', 'aux', 'sur', 'compte', 'livret', 'epargne']);
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(w => w.length >= 2 && !stop.has(w));
  }

  function areSharedAccountNamesCompatible(nameA, nameB, singleCoInPoche) {
    const nA = normKey(nameA);
    const nB = normKey(nameB);
    if (nA && nB && nA === nB) return true;
    const tA = tokenizeSharedName(nameA);
    const tB = tokenizeSharedName(nameB);
    const setB = new Set(tB);
    // Correspondance par mot-clé distinctif (ex. "vert", "coloc", "commun", "joint", "csl"/"cls")
    for (const w of tA) {
      if (setB.has(w)) return true;
      if ((w === 'csl' && setB.has('cls')) || (w === 'cls' && setB.has('csl'))) return true;
    }
    return Boolean(singleCoInPoche);
  }

  function mergeSharedOperations(opsA, opsB) {
    const byId = new Map();
    const list = [...(Array.isArray(opsA) ? opsA : []), ...(Array.isArray(opsB) ? opsB : [])];
    list.forEach(op => {
      if (!op) return;
      const key = op.id !== undefined && op.id !== null
        ? String(op.id)
        : `${op.date || ''}|${op.type || ''}|${Number(op.montant || 0)}|${normKey(op.note || op.categorie || '')}`;
      if (!byId.has(key)) byId.set(key, cloneDeep(op));
    });
    return Array.from(byId.values()).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }

  window.pfSyncSharedAccountsFromProfile = function (sourceProfile) {
    if (!sourceProfile || !sourceProfile.meta || sourceProfile.meta.isFoyerView) return 0;
    if (typeof profilesStore === 'undefined' || !profilesStore || !profilesStore.profiles) return 0;
    const srcUid = sourceProfile.meta.uid;
    const srcName = getDisplayFullName(sourceProfile);
    if (!srcUid) return 0;

    let syncedCount = 0;
    const srcPat = sourceProfile.patrimoine || {};
    const allTargets = Object.values(profilesStore.profiles).filter(p => p && p.meta && !p.meta.isFoyerView && p.meta.uid !== srcUid);
    if (allTargets.length === 0) return 0;

    Object.entries(srcPat).forEach(([pocheKey, srcPoche]) => {
      if (!srcPoche || !Array.isArray(srcPoche.actifs)) return;
      const isLiq = (typeof isLiquidityPoche === 'function')
        ? isLiquidityPoche(pocheKey, srcPoche)
        : (pocheKey === 'compte_courant' || pocheKey === 'livrets' || srcPoche.isInvestment === false);
      if (!isLiq) return;

      const srcCoAssets = srcPoche.actifs.filter(a => a && a.coOwned);
      if (srcCoAssets.length === 0) return;

      allTargets.forEach(tgtProf => {
        const tgtUid = tgtProf.meta.uid;
        const tgtName = getDisplayFullName(tgtProf);
        const tgtPoche = tgtProf.patrimoine && tgtProf.patrimoine[pocheKey];
        if (!tgtPoche || !Array.isArray(tgtPoche.actifs)) return;

        const tgtCoAssets = tgtPoche.actifs.filter(a => a && a.coOwned);
        if (tgtCoAssets.length === 0) return;

        const singlePair = (srcCoAssets.length === 1 && tgtCoAssets.length === 1);

        srcCoAssets.forEach(srcA => {
          const pointsToTgt = (!srcA.coOwnerUid && !srcA.coOwnerName) ||
            (srcA.coOwnerUid && srcA.coOwnerUid === tgtUid) ||
            (srcA.coOwnerName && (normKey(tgtName).includes(normKey(srcA.coOwnerName)) || normKey(srcA.coOwnerName).includes(normKey(tgtProf.meta.prenom || ''))));
          if (!pointsToTgt) return;

          const matchTgt = tgtCoAssets.find(tgtA => {
            const pointsBack = (!tgtA.coOwnerUid && !tgtA.coOwnerName) ||
              (tgtA.coOwnerUid && tgtA.coOwnerUid === srcUid) ||
              (tgtA.coOwnerName && (normKey(srcName).includes(normKey(tgtA.coOwnerName)) || normKey(tgtA.coOwnerName).includes(normKey(sourceProfile.meta.prenom || ''))));
            if (!pointsBack) return false;
            return areSharedAccountNamesCompatible(srcA.nom, tgtA.nom, singlePair);
          });

          if (!matchTgt) return;

          const mergedOps = mergeSharedOperations(srcA.operations, matchTgt.operations);
          const changedBalance = Math.abs(Number(matchTgt.actuel || 0) - Number(srcA.actuel || 0)) >= 0.005;
          const changedOps = mergedOps.length !== (Array.isArray(matchTgt.operations) ? matchTgt.operations.length : 0);

          if (changedBalance || changedOps) {
            matchTgt.actuel = Number(srcA.actuel || 0);
            matchTgt.operations = mergedOps;
            srcA.operations = cloneDeep(mergedOps);
            if (!tgtProf.meta.updatedAtMs || Number(sourceProfile.meta.updatedAtMs || 0) > Number(tgtProf.meta.updatedAtMs || 0)) {
              tgtProf.meta.updatedAtMs = Date.now();
            }
            syncedCount++;
          }
        });
      });
    });

    if (syncedCount > 0) {
      try {
        localStorage.setItem(PROFILES_KEY, JSON.stringify(profilesStore));
      } catch (_) {}
      if (typeof saveProfilesStoreToIDB === 'function') {
        try { saveProfilesStoreToIDB(profilesStore); } catch (_) {}
      }
    }
    return syncedCount;
  };

  window.pfFoyerInit = function () {
    // Nettoyage automatique d'un éventuel profil parasite isFoyerView créé par une version antérieure
    if (typeof profilesStore !== 'undefined' && profilesStore && profilesStore.profiles) {
      let cleaned = false;
      Object.keys(profilesStore.profiles).forEach(k => {
        const p = profilesStore.profiles[k];
        if (p && p.meta && p.meta.isFoyerView) {
          delete profilesStore.profiles[k];
          cleaned = true;
        }
      });
      if (cleaned) {
        try { localStorage.setItem(PROFILES_KEY, JSON.stringify(profilesStore)); } catch (_) {}
      }
    }
    window.pfFoyerUpdateUI();
  };
})();
