/* ============================================================================
 * PatriFlow v14.2.3 — Cloud Personnel Google Drive (BYOC · Scope drive.file)
 * - 100 % sans serveur central : chaque utilisateur synchronise ses fichiers
 *   data-<uid>.json dans son propre dossier Google Drive "PatriFlow/".
 * - Architecture Local-First : localStorage + IndexedDB restent instantanés et
 *   100 % utilisables hors-ligne ; Drive se synchronise de manière asynchrone.
 * - Détection et résolution de conflits sans jamais écraser silencieusement.
 * - Utilise uniquement l'ID Client OAuth public Web (aucun code secret client).
 * ============================================================================ */
(function () {
  'use strict';

  const GDRIVE_CLIENT_ID = '918375257704-r78h4b2v79s49v4toii359f2ralk1l06.apps.googleusercontent.com';
  const GDRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const GDRIVE_FOLDER_NAME = 'PatriFlow';
  const META_STORAGE_KEY = 'patriflow_gdrive_meta_v1';
  const TOKEN_SESSION_KEY = 'patriflow_gdrive_token_v1';

  let tokenClient = null;
  let accessToken = null;
  let tokenExpiresAt = 0;
  let isSyncing = false;
  let remoteProfilesCache = [];
  let pushDebounceTimer = null;
  let pendingConflict = null;
  let gsiLoadingPromise = null;

  function loadMeta() {
    try {
      const raw = localStorage.getItem(META_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (!parsed.lastSyncedAtMs || typeof parsed.lastSyncedAtMs !== 'object') parsed.lastSyncedAtMs = {};
          return parsed;
        }
      }
    } catch (_) {}
    return {
      enabled: false,
      userEmail: '',
      userName: '',
      folderId: '',
      lastSyncedAtMs: {},
      lastSyncLabel: '',
      pendingPush: false
    };
  }

  function saveMeta(meta) {
    try {
      localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
    } catch (_) {}
  }

  function loadSessionToken() {
    try {
      const raw = localStorage.getItem(TOKEN_SESSION_KEY) || sessionStorage.getItem(TOKEN_SESSION_KEY);
      if (!raw) return;
      const obj = JSON.parse(raw);
      if (obj && obj.accessToken && Number(obj.expiresAt || 0) > Date.now() + 45000) {
        accessToken = obj.accessToken;
        tokenExpiresAt = Number(obj.expiresAt);
      } else {
        localStorage.removeItem(TOKEN_SESSION_KEY);
        sessionStorage.removeItem(TOKEN_SESSION_KEY);
      }
    } catch (_) {}
  }

  function saveSessionToken(tok, expiresInSec) {
    accessToken = tok;
    tokenExpiresAt = Date.now() + Math.max(300, (Number(expiresInSec) || 3500) - 60) * 1000;
    const serialized = JSON.stringify({ accessToken, expiresAt: tokenExpiresAt });
    try { localStorage.setItem(TOKEN_SESSION_KEY, serialized); } catch (_) {}
    try { sessionStorage.setItem(TOKEN_SESSION_KEY, serialized); } catch (_) {}
  }

  function clearSessionToken() {
    accessToken = null;
    tokenExpiresAt = 0;
    try { localStorage.removeItem(TOKEN_SESSION_KEY); } catch (_) {}
    try { sessionStorage.removeItem(TOKEN_SESSION_KEY); } catch (_) {}
  }

  function hasValidToken() {
    return Boolean(accessToken && tokenExpiresAt > Date.now() + 30000);
  }

  function escGd(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTimeNow() {
    return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  function formatDateTimeFr(ts) {
    if (!ts || !isFinite(Number(ts))) return 'Date inconnue';
    const d = new Date(Number(ts));
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
      + ' à '
      + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  function computeQuickProfileSummary(prof) {
    if (!prof || typeof prof !== 'object') return { totalFin: 0, txCount: 0, immoCount: 0 };
    let totalFin = 0;
    const pat = prof.patrimoine || {};
    Object.keys(pat).forEach(k => {
      const p = pat[k];
      if (!p || !Array.isArray(p.actifs)) return;
      p.actifs.forEach(a => {
        if (!a || a.excludeFromPatrimoine) return;
        const f = (a.coOwned && (k === 'compte_courant' || k === 'livrets' || p.isInvestment === false)) ? 0.5 : 1;
        totalFin += (Number(a.actuel) || 0) * f;
      });
    });
    const txCount = (prof.budget && Array.isArray(prof.budget.transactions)) ? prof.budget.transactions.length : 0;
    const immoCount = Array.isArray(prof.immobilier) ? prof.immobilier.length : 0;
    return { totalFin, txCount, immoCount };
  }

  function ensureGsiScriptLoaded() {
    if (window.google && window.google.accounts && window.google.accounts.oauth2) {
      return Promise.resolve(true);
    }
    if (gsiLoadingPromise) return gsiLoadingPromise;
    gsiLoadingPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
      const waitCheck = () => {
        let tries = 0;
        const iv = setInterval(() => {
          tries++;
          if (window.google && window.google.accounts && window.google.accounts.oauth2) {
            clearInterval(iv);
            resolve(true);
          } else if (tries > 50) {
            clearInterval(iv);
            gsiLoadingPromise = null;
            reject(new Error('Google Identity Services indisponible (vérifiez votre connexion internet).'));
          }
        }, 120);
      };
      if (existing) {
        waitCheck();
        return;
      }
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = () => waitCheck();
      s.onerror = () => {
        gsiLoadingPromise = null;
        reject(new Error('Impossible de charger le module Google (bloqué ou hors-ligne).'));
      };
      document.head.appendChild(s);
    });
    return gsiLoadingPromise;
  }

  function requestOAuthToken(promptMode) {
    return new Promise(async (resolve, reject) => {
      try {
        await ensureGsiScriptLoaded();
      } catch (err) {
        return reject(err);
      }
      try {
        tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: GDRIVE_CLIENT_ID,
          scope: GDRIVE_SCOPE,
          callback: (resp) => {
            if (!resp || resp.error) {
              const code = resp && resp.error ? resp.error : 'oauth_error';
              if (code === 'access_denied') {
                return reject(new Error("Accès refusé. Vérifiez que votre adresse Gmail est autorisée dans les utilisateurs tests OAuth."));
              }
              return reject(new Error('Connexion Google interrompue (' + code + ').'));
            }
            if (!resp.access_token) {
              return reject(new Error('Jeton Google manquant.'));
            }
            saveSessionToken(resp.access_token, resp.expires_in);
            resolve(resp.access_token);
          },
          error_callback: (err) => {
            const kind = err && err.type ? err.type : 'popup_closed';
            if (kind === 'popup_closed') {
              reject(new Error('Fenêtre de connexion Google fermée.'));
            } else if (kind === 'popup_failed_to_open') {
              reject(new Error('Pop-up bloquée par le navigateur : autorisez les fenêtres pop-up pour PatriFlow.'));
            } else {
              reject(new Error('Erreur OAuth Google (' + kind + ').'));
            }
          }
        });
        const metaHint = loadMeta();
        const reqOpts = { prompt: promptMode };
        if (metaHint && metaHint.userEmail) reqOpts.hint = metaHint.userEmail;
        tokenClient.requestAccessToken(reqOpts);
      } catch (e) {
        reject(e);
      }
    });
  }

  async function driveFetch(url, options = {}) {
    if (!hasValidToken()) {
      const err = new Error('TOKEN_EXPIRED');
      err.code = 'TOKEN_EXPIRED';
      throw err;
    }
    const headers = Object.assign({}, options.headers || {}, {
      Authorization: 'Bearer ' + accessToken
    });
    const res = await fetch(url, Object.assign({}, options, { headers }));
    if (res.status === 401) {
      clearSessionToken();
      const meta = loadMeta();
      meta.pendingPush = true;
      saveMeta(meta);
      window.pfGDriveUpdateUI();
      const err = new Error('Session Google Drive expirée (1h) — cliquez sur Reconnecter.');
      err.code = 'TOKEN_EXPIRED';
      throw err;
    }
    if (!res.ok) {
      let msg = 'Erreur Google Drive (' + res.status + ')';
      try {
        const j = await res.json();
        if (j && j.error && j.error.message) msg = j.error.message;
      } catch (_) {}
      throw new Error(msg);
    }
    return res;
  }

  async function fetchDriveUserInfo() {
    try {
      const res = await driveFetch('https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)');
      const data = await res.json();
      if (data && data.user) {
        const meta = loadMeta();
        meta.userEmail = data.user.emailAddress || meta.userEmail || '';
        meta.userName = data.user.displayName || meta.userName || '';
        saveMeta(meta);
      }
    } catch (_) {}
  }

  async function ensurePatriFlowFolderId() {
    const meta = loadMeta();
    if (meta.folderId) {
      try {
        const chk = await driveFetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(meta.folderId)}?fields=id,name,trashed`
        );
        const f = await chk.json();
        if (f && f.id && !f.trashed) return f.id;
      } catch (_) {}
    }

    const q = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${GDRIVE_FOLDER_NAME}' and trashed=false`);
    const searchRes = await driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,name)&pageSize=5`
    );
    const searchData = await searchRes.json();
    if (searchData && Array.isArray(searchData.files) && searchData.files.length > 0) {
      const fid = searchData.files[0].id;
      meta.folderId = fid;
      saveMeta(meta);
      return fid;
    }

    const createRes = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: GDRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder'
      })
    });
    const created = await createRes.json();
    meta.folderId = created.id;
    saveMeta(meta);
    return created.id;
  }

  async function listProfileFilesInFolder(folderId) {
    const q = encodeURIComponent(`'${folderId}' in parents and trashed=false and mimeType!='application/vnd.google-apps.folder'`);
    const res = await driveFetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,name,modifiedTime,size)&pageSize=100`
    );
    const data = await res.json();
    const files = (data && Array.isArray(data.files)) ? data.files : [];
    return files.filter(f => f && /^data-.*\.json$/i.test(f.name || ''));
  }


  // ==========================================================================
  // V15.0.0 : CHIFFREMENT E2EE NATIF (AES-GCM 256 + PBKDF2-SHA256)
  // Utilise automatiquement le mot de passe du profil (state.meta.password)
  // 100 % rétrocompatible avec les fichiers Drive en clair.
  // ==========================================================================
  const E2EE_ITER = 150000;
  const sessionPassphrases = {};

  function bytesToBase64(bytes) {
    let bin = '';
    const arr = new Uint8Array(bytes);
    for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(String(b64 || ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveAesKey(passphrase, saltBytes, iterations) {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey(
      'raw',
      enc.encode(String(passphrase)),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: iterations || E2EE_ITER,
        hash: 'SHA-256'
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptProfileEnvelope(profileData, passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passphrase, salt, E2EE_ITER);
    const plainBytes = new TextEncoder().encode(JSON.stringify(profileData));
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);
    return {
      pfEncrypted: true,
      v: 1,
      alg: 'AES-GCM',
      kdf: 'PBKDF2-SHA256',
      iter: E2EE_ITER,
      uid: (profileData && profileData.meta && profileData.meta.uid) ? String(profileData.meta.uid) : '',
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ct: bytesToBase64(cipherBuf)
    };
  }

  async function decryptProfileEnvelope(envelope, passphrase) {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ct = base64ToBytes(envelope.ct);
    const key = await deriveAesKey(passphrase, salt, envelope.iter || E2EE_ITER);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
    const jsonStr = new TextDecoder().decode(plainBuf);
    return JSON.parse(jsonStr);
  }

  function promptDecryptPasswordModal(uid, hintText) {
    return new Promise((resolve) => {
      const existing = document.getElementById('pf-gdrive-e2ee-modal');
      if (existing) existing.remove();
      const wrap = document.createElement('div');
      wrap.id = 'pf-gdrive-e2ee-modal';
      wrap.className = 'fixed inset-0 z-[10080] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4';
      wrap.innerHTML = `
        <div class="pf-card min-card w-full max-w-sm p-5 space-y-3.5 border border-emerald-500/35 shadow-2xl">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-display font-extrabold min-text-main flex items-center gap-2">
              <span>🔐</span> Déchiffrer le profil Drive
            </h3>
            <button type="button" id="pf-e2ee-cancel-x" class="w-7 h-7 rounded-lg min-soft-box min-text-main text-xs font-bold">✕</button>
          </div>
          <p class="text-xs min-text-muted leading-relaxed">
            Ce fichier Google Drive (${escGd(hintText || uid || 'profil')}) est chiffré de bout en bout (AES-256). Saisissez le <strong>mot de passe du profil</strong> pour le déverrouiller.
          </p>
          <input type="password" id="pf-e2ee-pwd-input" autocomplete="current-password" placeholder="Mot de passe du profil"
            class="pf-input w-full px-3.5 py-2.5 text-sm rounded-xl" />
          <div class="flex items-center justify-end gap-2 pt-1">
            <button type="button" id="pf-e2ee-cancel-btn" class="px-3.5 py-2 rounded-xl min-soft-box min-text-main text-xs font-bold">Ignorer</button>
            <button type="button" id="pf-e2ee-ok-btn" class="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-extrabold shadow-xs">Déchiffrer</button>
          </div>
        </div>
      `;
      document.body.appendChild(wrap);
      const inp = document.getElementById('pf-e2ee-pwd-input');
      if (inp) setTimeout(() => inp.focus(), 40);
      const done = (val) => {
        wrap.remove();
        resolve(val);
      };
      document.getElementById('pf-e2ee-cancel-x').onclick = () => done(null);
      document.getElementById('pf-e2ee-cancel-btn').onclick = () => done(null);
      document.getElementById('pf-e2ee-ok-btn').onclick = () => done(inp ? inp.value : '');
      if (inp) {
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') done(inp.value);
          if (e.key === 'Escape') done(null);
        });
      }
    });
  }

  async function unwrapDownloadedJson(rawObj) {
    if (!rawObj || rawObj.pfEncrypted !== true || !rawObj.ct) {
      return rawObj; // Fichier en clair (rétrocompatible)
    }
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Web Crypto API indisponible (HTTPS requis pour déchiffrer)');
    }
    const uid = String(rawObj.uid || '');
    const candidates = [];
    if (uid && sessionPassphrases[uid]) candidates.push(sessionPassphrases[uid]);
    if (typeof profilesStore !== 'undefined' && profilesStore && profilesStore.profiles && uid && profilesStore.profiles[uid] && profilesStore.profiles[uid].meta && profilesStore.profiles[uid].meta.password) {
      candidates.push(profilesStore.profiles[uid].meta.password);
    }
    if (typeof state !== 'undefined' && state && state.meta && state.meta.password) {
      candidates.push(state.meta.password);
    }

    const tried = new Set();
    for (const pwd of candidates) {
      if (!pwd || tried.has(pwd)) continue;
      tried.add(pwd);
      try {
        const decrypted = await decryptProfileEnvelope(rawObj, pwd);
        if (uid) sessionPassphrases[uid] = pwd;
        return decrypted;
      } catch (e) {}
    }

    // Demande interactive du mot de passe du profil (ex. nouvel appareil)
    for (let attempt = 0; attempt < 3; attempt++) {
      const entered = await promptDecryptPasswordModal(uid, attempt > 0 ? 'Mot de passe incorrect, réessayez' : (uid ? `ID ${uid.slice(0, 6)}…` : 'Profil'));
      if (entered === null || entered === '') return null;
      try {
        const decrypted = await decryptProfileEnvelope(rawObj, entered);
        if (uid) sessionPassphrases[uid] = entered;
        return decrypted;
      } catch (e) {
        if (typeof showToast === 'function') showToast('🔒 Mot de passe incorrect pour déchiffrer ce fichier Drive.', 'error');
      }
    }
    return null;
  }

  function isActiveProfileE2EEEnabled() {
    return Boolean(
      typeof state !== 'undefined' &&
      state &&
      state.meta &&
      state.meta.password &&
      String(state.meta.password).length > 0 &&
      window.crypto &&
      window.crypto.subtle
    );
  }

  async function downloadJsonFile(fileId) {
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
    const rawObj = await res.json();
    return await unwrapDownloadedJson(rawObj);
  }

  async function uploadProfileFile(folderId, existingFileId, fileName, profileData) {
    const boundary = 'pf_gdrive_boundary_' + Date.now();
    const metadata = existingFileId
      ? { name: fileName, mimeType: 'application/json' }
      : { name: fileName, parents: [folderId], mimeType: 'application/json' };
    let payloadToSend = profileData;
    const profPwd = profileData && profileData.meta && profileData.meta.password ? String(profileData.meta.password) : '';
    if (profPwd && window.crypto && window.crypto.subtle) {
      payloadToSend = await encryptProfileEnvelope(profileData, profPwd);
      if (profileData.meta && profileData.meta.uid) sessionPassphrases[profileData.meta.uid] = profPwd;
    }
    const jsonPayload = JSON.stringify(payloadToSend, null, 2);
    const body =
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: application/json\r\n\r\n` +
      `${jsonPayload}\r\n` +
      `--${boundary}--`;

    const url = existingFileId
      ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,name,modifiedTime`
      : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime`;
    const method = existingFileId ? 'PATCH' : 'POST';

    const res = await driveFetch(url, {
      method,
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body
    });
    return await res.json();
  }

  function applyRemoteProfileToApp(remoteRaw, remoteFileModifiedTime, shouldActivate) {
    if (!remoteRaw || typeof remoteRaw !== 'object' || !remoteRaw.patrimoine || !remoteRaw.budget) return null;
    const normalized = normalizeProfileData(remoteRaw, false);
    const remoteTs = Number(normalized.meta.updatedAtMs || 0) || (remoteFileModifiedTime ? Date.parse(remoteFileModifiedTime) : 0) || Date.now();
    normalized.meta.updatedAtMs = remoteTs;
    const uid = normalized.meta.uid;

    profilesStore.profiles[uid] = normalized;
    if (shouldActivate) {
      profilesStore.activeId = uid;
      state = normalized;
      isFreshInstall = false;
      window._pfSuppressDrivePush = true;
      try {
        saveState();
      } finally {
        window._pfSuppressDrivePush = false;
      }
      if (typeof closeOnboardingModal === 'function') closeOnboardingModal();
      if (typeof applyTheme === 'function') applyTheme(state.meta.theme || 'dark');
      if (typeof applyComplexityMode === 'function') applyComplexityMode(resolveProfileUiMode(state.meta));
      if (typeof applyPrivacyMode === 'function') applyPrivacyMode(Boolean(state.meta.privacyMode));
      if (typeof updateHeaderProfileBadge === 'function') updateHeaderProfileBadge();
      if (typeof updateDiskSyncUI === 'function') updateDiskSyncUI();
      if (typeof renderCurrentView === 'function') renderCurrentView();
    } else {
      try {
        localStorage.setItem(PROFILES_KEY, JSON.stringify(profilesStore));
      } catch (_) {}
      if (typeof saveProfilesStoreToIDB === 'function') saveProfilesStoreToIDB(profilesStore);
    }

    const meta = loadMeta();
    meta.lastSyncedAtMs[uid] = remoteTs;
    meta.pendingPush = false;
    meta.lastSyncLabel = formatTimeNow();
    saveMeta(meta);
    return normalized;
  }

  async function pushProfileNow(profileData, cachedFolderId = null, cachedFileId = null) {
    if (!profileData || !profileData.meta) return false;
    const nom = typeof formatDisplayFullName === 'function' ? formatDisplayFullName(profileData.meta) : (profileData.meta.profilNom || '');
    if (!nom || nom === 'Nouveau profil') return false;

    const folderId = cachedFolderId || await ensurePatriFlowFolderId();
    const fileName = profileData.meta.fileName || buildProfileFileName(profileData.meta.uid);
    let fileId = cachedFileId;
    if (!fileId) {
      const files = await listProfileFilesInFolder(folderId);
      const found = files.find(f => f.name === fileName);
      if (found) fileId = found.id;
    }

    if (!profileData.meta.updatedAtMs) {
      profileData.meta.updatedAtMs = Date.now();
    }
    await uploadProfileFile(folderId, fileId, fileName, profileData);

    const meta = loadMeta();
    meta.lastSyncedAtMs[profileData.meta.uid] = Number(profileData.meta.updatedAtMs);
    meta.pendingPush = false;
    meta.lastSyncLabel = formatTimeNow();
    saveMeta(meta);
    return true;
  }

  function openConflictModal(ctx) {
    pendingConflict = ctx;
    let modal = document.getElementById('pf-gdrive-conflict-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pf-gdrive-conflict-modal';
      modal.className = 'pf-evo-zoom-overlay hidden';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      document.body.appendChild(modal);
    }

    const locSum = computeQuickProfileSummary(ctx.localProfile);
    const remSum = computeQuickProfileSummary(ctx.remoteProfile);
    const profName = escGd(ctx.localProfile.meta?.profilNom || ctx.remoteProfile.meta?.profilNom || 'Mon profil');
    const locNewer = ctx.localTs >= ctx.remoteTs;

    modal.innerHTML = `
      <div class="pf-evo-zoom-dialog" style="max-width: 540px;" onclick="event.stopPropagation()">
        <div class="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-500/20">
          <div class="min-w-0">
            <h3 class="text-sm sm:text-base font-display font-extrabold min-text-main truncate">☁️ Choisir la version à conserver</h3>
            <p class="text-[11px] min-text-muted truncate">Profil « ${profName} » présent sur cet appareil et sur Google Drive</p>
          </div>
          <button type="button" onclick="window.pfGDriveCloseConflict()" class="w-8 h-8 rounded-xl min-soft-box min-text-main font-extrabold text-sm flex items-center justify-center shrink-0" aria-label="Fermer">✕</button>
        </div>

        <div class="p-4 space-y-3 overflow-y-auto">
          <p class="text-xs min-text-muted leading-relaxed">
            Deux copies distinctes ont été détectées. Choisissez quelle version fait foi (aucune donnée ne sera perdue sans votre accord) :
          </p>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div class="pf-card min-card p-3 space-y-1.5 ${locNewer ? 'border border-sky-500/55' : ''}">
              <div class="flex items-center justify-between gap-1">
                <span class="text-xs font-extrabold min-text-main">📱 Cet appareil</span>
                ${locNewer ? '<span class="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-sky-500/20 text-sky-400">Plus récent</span>' : ''}
              </div>
              <div class="text-[10.5px] min-text-muted">${formatDateTimeFr(ctx.localTs)}</div>
              <div class="pt-1 text-xs font-extrabold text-sky-500 pf-secret">${formatEuroRound(locSum.totalFin)} fin.</div>
              <div class="text-[10.5px] min-text-muted">${locSum.txCount} opération${locSum.txCount > 1 ? 's' : ''} · ${locSum.immoCount} bien${locSum.immoCount > 1 ? 's' : ''} immo</div>
            </div>

            <div class="pf-card min-card p-3 space-y-1.5 ${!locNewer ? 'border border-emerald-500/55' : ''}">
              <div class="flex items-center justify-between gap-1">
                <span class="text-xs font-extrabold min-text-main">☁️ Google Drive</span>
                ${!locNewer ? '<span class="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-500/20 text-emerald-400">Plus récent</span>' : ''}
              </div>
              <div class="text-[10.5px] min-text-muted">${formatDateTimeFr(ctx.remoteTs)}</div>
              <div class="pt-1 text-xs font-extrabold text-emerald-500 pf-secret">${formatEuroRound(remSum.totalFin)} fin.</div>
              <div class="text-[10.5px] min-text-muted">${remSum.txCount} opération${remSum.txCount > 1 ? 's' : ''} · ${remSum.immoCount} bien${remSum.immoCount > 1 ? 's' : ''} immo</div>
            </div>
          </div>

          <div class="space-y-2 pt-1">
            <button type="button" onclick="window.pfGDriveResolveConflict('remote')" class="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-extrabold shadow-sm active:scale-[0.98] transition">
              ☁️ Charger la version Google Drive sur cet appareil
            </button>
            <button type="button" onclick="window.pfGDriveResolveConflict('local')" class="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-extrabold shadow-sm active:scale-[0.98] transition">
              📱 Conserver cet appareil et envoyer vers Google Drive
            </button>
            <button type="button" onclick="window.pfGDriveBackupLocalBeforeConflict()" class="w-full py-2 px-3 rounded-xl min-soft-box min-text-main text-[11px] font-bold active:scale-[0.98] transition">
              💾 Télécharger une copie de secours locale (.json) d'abord
            </button>
          </div>
        </div>
      </div>
    `;

    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('is-open'));
  }

  window.pfGDriveCloseConflict = function () {
    const modal = document.getElementById('pf-gdrive-conflict-modal');
    if (modal) {
      modal.classList.remove('is-open');
      setTimeout(() => modal.classList.add('hidden'), 180);
    }
    pendingConflict = null;
  };

  window.pfGDriveBackupLocalBeforeConflict = function () {
    if (!pendingConflict || !pendingConflict.localProfile) return;
    try {
      const prof = pendingConflict.localProfile;
      const blob = new Blob([JSON.stringify(prof, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'backup-' + (prof.meta?.fileName || 'patriflow.json');
      a.click();
      URL.revokeObjectURL(url);
      if (typeof showToast === 'function') showToast('💾 Copie de secours téléchargée !', 'success');
    } catch (_) {}
  };

  window.pfGDriveResolveConflict = async function (choice) {
    if (!pendingConflict) return;
    const ctx = pendingConflict;
    window.pfGDriveCloseConflict();
    isSyncing = true;
    window.pfGDriveUpdateUI();
    try {
      if (choice === 'remote') {
        applyRemoteProfileToApp(ctx.remoteProfile, ctx.remoteFile.modifiedTime, true);
        if (typeof playFX === 'function') playFX('success');
        if (typeof showToast === 'function') showToast('☁️ Version Google Drive chargée avec succès !', 'success');
      } else {
        ctx.localProfile.meta.updatedAtMs = Date.now();
        window._pfSuppressDrivePush = true;
        try { saveState(); } finally { window._pfSuppressDrivePush = false; }
        await pushProfileNow(ctx.localProfile, ctx.folderId, ctx.remoteFile.id);
        if (typeof playFX === 'function') playFX('success');
        if (typeof showToast === 'function') showToast('☁️ Version locale envoyée sur Google Drive !', 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('Erreur synchro Drive : ' + (err.message || err), 'error');
    } finally {
      isSyncing = false;
      window.pfGDriveUpdateUI();
    }
  };

  async function syncAllWithDrive(opts = {}) {
    if (isSyncing) return;
    isSyncing = true;
    window.pfGDriveUpdateUI();

    try {
      await fetchDriveUserInfo();
      const folderId = await ensurePatriFlowFolderId();
      const remoteFiles = await listProfileFilesInFolder(folderId);
      remoteProfilesCache = remoteFiles.map(rf => {
        const mUid = String(rf.name || '').match(/^data-([a-zA-Z0-9_-]+)\.json$/i);
        return {
          fileId: rf.id,
          fileName: rf.name,
          uid: mUid ? mUid[1] : '',
          name: mUid ? `Profil Drive (${mUid[1].slice(0, 6)}…)` : rf.name,
          modifiedTime: rf.modifiedTime || ''
        };
      }).filter(x => x.uid);

      const activeHasValidProfile = Boolean(
        !isFreshInstall &&
        state &&
        state.meta &&
        state.meta.profilNom &&
        state.meta.profilNom !== 'Nouveau profil'
      );

      // Cas 1 : Nouvel appareil / Onboarding -> Restauration complète depuis Drive
      if (opts.fromOnboarding || !activeHasValidProfile) {
        if (remoteFiles.length === 0) {
          if (typeof showToast === 'function') {
            showToast('☁️ Connecté ! Aucun profil trouvé dans votre dossier Drive « PatriFlow/ » pour le moment.', 'info');
          }
          const meta = loadMeta();
          meta.lastSyncLabel = formatTimeNow();
          saveMeta(meta);
          return;
        }
        let bestProfile = null;
        let bestFile = null;
        let bestTs = -1;
        let restoredCount = 0;

        for (const f of remoteFiles) {
          try {
            const parsed = await downloadJsonFile(f.id);
            if (!parsed || !parsed.patrimoine || !parsed.budget) continue;
            const norm = applyRemoteProfileToApp(parsed, f.modifiedTime, false);
            if (!norm) continue;
            restoredCount++;
            const ts = Number(norm.meta.updatedAtMs || 0);
            if (ts >= bestTs) {
              bestTs = ts;
              bestProfile = parsed;
              bestFile = f;
            }
          } catch (e) {
            console.warn('[PatriFlow GDrive] Fichier ignoré :', f.name, e);
          }
        }

        if (bestProfile && bestFile) {
          applyRemoteProfileToApp(bestProfile, bestFile.modifiedTime, true);
          if (typeof playFX === 'function') playFX('success');
          if (typeof showToast === 'function') {
            showToast(`☁️ ${restoredCount} profil${restoredCount > 1 ? 's' : ''} restauré${restoredCount > 1 ? 's' : ''} depuis Google Drive !`, 'success');
          }
        } else if (typeof showToast === 'function') {
          showToast('Aucun profil PatriFlow valide trouvé dans Drive.', 'warning');
        }
        return;
      }

      // Cas 2 : Profil local actif -> Synchro bidirectionnelle intelligente
      const activeUid = state.meta.uid;
      const activeFileName = state.meta.fileName || buildProfileFileName(activeUid);
      const activeRemoteFile = remoteFiles.find(f => f.name === activeFileName);

      // Importer discrètement les autres profils présents uniquement sur Drive
      for (const f of remoteFiles) {
        if (activeRemoteFile && f.id === activeRemoteFile.id) continue;
        const mUid = f.name.match(/^data-([a-zA-Z0-9_-]+)\.json$/i);
        const otherUid = mUid ? mUid[1] : null;
        if (otherUid && !profilesStore.profiles[otherUid]) {
          try {
            const otherParsed = await downloadJsonFile(f.id);
            if (otherParsed && otherParsed.patrimoine && otherParsed.budget) {
              applyRemoteProfileToApp(otherParsed, f.modifiedTime, false);
            }
          } catch (_) {}
        }
      }

      if (!activeRemoteFile) {
        if (!state.meta.updatedAtMs) state.meta.updatedAtMs = Date.now();
        await pushProfileNow(state, folderId, null);
        if (!opts.silent && typeof showToast === 'function') {
          showToast('☁️ Profil sauvegardé dans Google Drive (PatriFlow/) !', 'success');
        }
        return;
      }

      const remoteData = await downloadJsonFile(activeRemoteFile.id);
      const localTs = Number(state.meta.updatedAtMs || 0);
      const remoteTs = Number(remoteData && remoteData.meta && remoteData.meta.updatedAtMs || 0)
        || (activeRemoteFile.modifiedTime ? Date.parse(activeRemoteFile.modifiedTime) : 0);
      const meta = loadMeta();
      const lastSynced = Number(meta.lastSyncedAtMs[activeUid] || 0);

      if (Math.abs(localTs - remoteTs) <= 2000 && localTs > 0) {
        meta.lastSyncedAtMs[activeUid] = Math.max(localTs, remoteTs);
        meta.pendingPush = false;
        meta.lastSyncLabel = formatTimeNow();
        saveMeta(meta);
        if (!opts.silent && typeof showToast === 'function') {
          showToast('☁️ Déjà à jour avec Google Drive !', 'success');
        }
        return;
      }

      const firstLinkConflict = (lastSynced === 0);
      const bothEditedConflict = (lastSynced > 0 && localTs > lastSynced + 2000 && remoteTs > lastSynced + 2000);

      if (firstLinkConflict || bothEditedConflict) {
        openConflictModal({
          folderId,
          remoteFile: activeRemoteFile,
          localProfile: state,
          remoteProfile: remoteData,
          localTs,
          remoteTs
        });
        return;
      }

      if (remoteTs > localTs) {
        applyRemoteProfileToApp(remoteData, activeRemoteFile.modifiedTime, true);
        if (!opts.silent && typeof showToast === 'function') {
          showToast('☁️ Dernières modifications récupérées depuis Google Drive !', 'success');
        }
      } else {
        if (!state.meta.updatedAtMs) state.meta.updatedAtMs = Date.now();
        await pushProfileNow(state, folderId, activeRemoteFile.id);
        if (!opts.silent && typeof showToast === 'function') {
          showToast('☁️ Modifications envoyées sur Google Drive !', 'success');
        }
      }
    } catch (err) {
      if (err && err.code === 'TOKEN_EXPIRED') {
        if (!opts.silent && typeof showToast === 'function') {
          showToast(err.message, 'info');
        }
      } else {
        console.warn('[PatriFlow GDrive]', err);
        if (!opts.silent && typeof showToast === 'function') {
          showToast('Google Drive : ' + (err && err.message ? err.message : String(err)), 'error');
        }
      }
    } finally {
      isSyncing = false;
      window.pfGDriveUpdateUI();
    }
  }

  window.pfGDriveConnectOrSync = async function (opts = {}) {
    if (window.location.protocol === 'file:') {
      if (typeof showToast === 'function') {
        showToast('☁️ Google Drive nécessite HTTPS (GitHub Pages) ou Lancer_PatriFlow.bat (localhost).', 'warning');
      }
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (typeof showToast === 'function') {
        showToast('Mode hors-ligne : vos données restent sauvées en local et se synchroniseront au retour du réseau.', 'info');
      }
      return;
    }

    const meta = loadMeta();
    try {
      if (!hasValidToken()) {
        const promptMode = (meta.enabled && !opts.forceSelectAccount) ? '' : 'select_account';
        await requestOAuthToken(promptMode);
        meta.enabled = true;
        saveMeta(meta);
      }
      await syncAllWithDrive(opts);
    } catch (err) {
      console.warn('[PatriFlow GDrive] Connexion :', err);
      if (typeof showToast === 'function') {
        showToast(err && err.message ? err.message : 'Connexion Google Drive annulée.', 'warning');
      }
      window.pfGDriveUpdateUI();
    }
  };

  window.pfGDriveSchedulePush = function (profileData) {
    const meta = loadMeta();
    if (!meta.enabled) return;
    if (window._pfSuppressDrivePush || isDemoTourActive) return;

    meta.pendingPush = true;
    saveMeta(meta);
    window.pfGDriveUpdateUI();

    if (!hasValidToken() || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return;
    }

    clearTimeout(pushDebounceTimer);
    pushDebounceTimer = setTimeout(async () => {
      if (!hasValidToken() || isSyncing) return;
      isSyncing = true;
      window.pfGDriveUpdateUI();
      try {
        await pushProfileNow(profileData);
      } catch (err) {
        console.warn('[PatriFlow GDrive] Auto-push :', err);
      } finally {
        isSyncing = false;
        window.pfGDriveUpdateUI();
      }
    }, 2200);
  };

  window.pfGDriveDisconnect = function () {
    if (!confirm('Déconnecter Google Drive de cet appareil ?\nVos données restent intactes en local et dans votre dossier Google Drive « PatriFlow/ ».')) {
      return;
    }
    clearTimeout(pushDebounceTimer);
    if (accessToken && window.google && window.google.accounts && window.google.accounts.oauth2) {
      try { window.google.accounts.oauth2.revoke(accessToken, () => {}); } catch (_) {}
    }
    clearSessionToken();
    const meta = loadMeta();
    meta.enabled = false;
    meta.pendingPush = false;
    meta.lastSyncLabel = '';
    saveMeta(meta);
    window.pfGDriveUpdateUI();
    if (typeof showToast === 'function') showToast('Google Drive déconnecté (stockage local actif).', 'info');
  };

  window.buildMinimalGDriveBannerHtml = function () {
    const meta = loadMeta();
    if (!meta.enabled) return '';
    if (window.location.protocol === 'file:') return '';
    if (isSyncing || hasValidToken()) return '';

    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const title = offline
      ? 'Google Drive · Hors-ligne'
      : (meta.pendingPush ? 'Modifications à envoyer sur Drive' : 'Google Drive à reconnecter');
    const sub = offline
      ? 'Sauvé en local · synchro au retour du réseau'
      : (meta.userEmail ? escGd(meta.userEmail) + ' · 1 tap' : 'Synchronisation cloud en 1 tap');

    return `
      <div class="pf-card min-card px-3.5 py-2.5 flex items-center justify-between gap-2.5 border border-sky-500/35">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
            <i data-lucide="cloud" class="w-4 h-4"></i>
          </span>
          <div class="min-w-0">
            <div class="text-xs font-extrabold min-text-main truncate">${title}</div>
            <div class="text-[10px] min-text-muted truncate">${sub}</div>
          </div>
        </div>
        ${!offline
          ? `<button type="button" onclick="window.pfGDriveConnectOrSync()" class="px-3 py-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-[11px] font-extrabold shrink-0 shadow-xs active:scale-95 transition">
               ${meta.pendingPush ? 'Sync' : 'Reconnecter'}
             </button>`
          : `<span class="text-[10px] font-extrabold text-amber-500 shrink-0">En attente</span>`
        }
      </div>
    `;
  };

  window.pfGDriveUpdateUI = function () {
    const meta = loadMeta();
    const isFileProto = window.location.protocol === 'file:';
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const connected = meta.enabled && hasValidToken();

    let badgeCls = 'inline-flex items-center gap-1.5 text-slate-400 font-bold';
    let dotCls = 'w-2 h-2 rounded-full bg-slate-400';
    let statusTxt = 'Désactivé';
    let btnTxt = 'Connecter Google Drive';
    let accountTxt = isFileProto
      ? 'Disponible sur HTTPS / localhost'
      : 'Dossier privé PatriFlow/ (optionnel)';

    if (isSyncing) {
      badgeCls = 'inline-flex items-center gap-1.5 text-sky-500 font-bold';
      dotCls = 'w-2 h-2 rounded-full bg-sky-500 animate-pulse';
      statusTxt = 'Synchro…';
      btnTxt = 'Synchronisation…';
      accountTxt = meta.userEmail || 'Google Drive · PatriFlow/';
    } else if (connected) {
      badgeCls = 'inline-flex items-center gap-1.5 text-emerald-500 font-bold';
      dotCls = 'w-2 h-2 rounded-full bg-emerald-500';
      statusTxt = meta.pendingPush
        ? 'Envoi en attente'
        : (meta.lastSyncLabel ? `Synchronisé · ${meta.lastSyncLabel}` : 'Synchronisé');
      btnTxt = 'Synchroniser maintenant';
      const e2eeBadge = isActiveProfileE2EEEnabled() ? ' · 🔐 E2EE' : ' · 🔓 Clair';
      accountTxt = (meta.userEmail ? `${meta.userEmail} · PatriFlow/` : 'Google Drive · PatriFlow/') + e2eeBadge;
    } else if (meta.enabled) {
      badgeCls = offline
        ? 'inline-flex items-center gap-1.5 text-amber-500 font-bold'
        : 'inline-flex items-center gap-1.5 text-sky-500 font-bold';
      dotCls = offline ? 'w-2 h-2 rounded-full bg-amber-500' : 'w-2 h-2 rounded-full bg-sky-500';
      statusTxt = offline ? 'Hors-ligne' : 'À reconnecter';
      btnTxt = offline ? 'En attente réseau' : 'Reconnecter Google Drive';
      accountTxt = meta.userEmail ? `${meta.userEmail} · PatriFlow/` : 'Google Drive · PatriFlow/';
    }

    const targets = [
      {
        badge: 'gdrive-sync-badge',
        dot: 'gdrive-sync-dot',
        label: 'gdrive-sync-label',
        account: 'gdrive-sync-account',
        btnLabel: 'btn-gdrive-sync-label',
        disconn: 'btn-gdrive-disconnect'
      },
      {
        badge: 'min-gdrive-sync-badge',
        dot: 'min-gdrive-sync-dot',
        label: 'min-gdrive-sync-label',
        account: 'min-gdrive-sync-account',
        btnLabel: 'min-btn-gdrive-sync-label',
        disconn: 'min-btn-gdrive-disconnect'
      }
    ];

    targets.forEach(t => {
      const bEl = document.getElementById(t.badge);
      const dEl = document.getElementById(t.dot);
      const lEl = document.getElementById(t.label);
      const aEl = document.getElementById(t.account);
      const blEl = document.getElementById(t.btnLabel);
      const discEl = document.getElementById(t.disconn);
      if (bEl) bEl.className = badgeCls + ' text-[11px]';
      if (dEl) dEl.className = dotCls;
      if (lEl) lEl.textContent = statusTxt;
      if (aEl) aEl.textContent = accountTxt;
      if (blEl) blEl.textContent = btnTxt;
      if (discEl) discEl.classList.toggle('hidden', !meta.enabled);
    });

    const syncStrip = document.getElementById('min-drawer-sync-strip');
    if (syncStrip) {
      syncStrip.classList.toggle('pf-sync-swipe-row', Boolean(meta.enabled));
    }
    const bannerSlot = document.getElementById('min-gdrive-banner-slot');
    if (bannerSlot) {
      bannerSlot.innerHTML = window.buildMinimalGDriveBannerHtml();
      if (typeof lucide !== 'undefined') lucide.createIcons();
    }
  };

  window.pfGDriveGetRemoteProfiles = function () {
    return Array.isArray(remoteProfilesCache) ? remoteProfilesCache : [];
  };

  window.pfGDriveRefreshRemoteList = async function () {
    if (!hasValidToken()) throw new Error('Google Drive non connecté');
    const folderId = await ensurePatriFlowFolderId();
    const remoteFiles = await listProfileFilesInFolder(folderId);
    remoteProfilesCache = remoteFiles.map(rf => {
      const mUid = String(rf.name || '').match(/^data-([a-zA-Z0-9_-]+)\.json$/i);
      return {
        fileId: rf.id,
        fileName: rf.name,
        uid: mUid ? mUid[1] : '',
        name: mUid ? `Profil Drive (${mUid[1].slice(0, 6)}…)` : rf.name,
        modifiedTime: rf.modifiedTime || ''
      };
    }).filter(x => x.uid);
    return remoteProfilesCache;
  };

  window.pfGDriveDownloadProfileById = async function (fileId) {
    if (!fileId) return null;
    return await downloadJsonFile(fileId);
  };

  window.pfGDriveIsConfigured = function () {
    const m = loadMeta();
    return Boolean(m && (m.enabled || m.folderId || m.userEmail));
  };

  window.pfGDriveInit = function () {
    loadSessionToken();
    window.pfGDriveUpdateUI();
    const meta = loadMeta();
    if (meta.enabled && hasValidToken() && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      setTimeout(() => {
        syncAllWithDrive({ silent: true });
      }, 900);
    }
  };

  window.addEventListener('online', () => {
    const meta = loadMeta();
    window.pfGDriveUpdateUI();
    if (meta.enabled && meta.pendingPush && hasValidToken() && state && state.meta) {
      window.pfGDriveSchedulePush(state);
    }
  });
  window.addEventListener('offline', () => {
    window.pfGDriveUpdateUI();
  });
})();
