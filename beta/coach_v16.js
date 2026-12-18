/* ============================================================================
 * PatriFlow v16.3.0 — Coach IA (Quêtes & Historique), Timelapse 3D & Carte Postale
 * ============================================================================
 * 1. Historique des scores du Coach IA (state.coachHistory[]) + courbe ECharts
 * 2. Quêtes mensuelles du Coach IA (3 défis/mois, +25 000 P€ + 3 Collectors 3D
 *    exclusifs : Montgolfière Royale, Food-Truck Gourmet, Phare Lumineux)
 * 3. Machine à remonter le temps (Timelapse 3D) sur Mon Quartier 3D
 * 4. Carte Postale 3D Anonyme (1200×800 PNG, 0 montant en € ni P€, 3 cadres)
 * ============================================================================ */

(function () {
  'use strict';

  const COLLECTOR_ORDER = [
    { id: 'collector_montgolfiere', name: 'Montgolfière Royale', icon: '🎈' },
    { id: 'collector_foodtruck', name: 'Food-Truck Gourmet', icon: '🚚' },
    { id: 'collector_phare', name: 'Phare Lumineux', icon: '🚨' }
  ];
  const QUEST_REWARD_PE = 25000;

  let coachModalTab = 'quests'; // 'quests' | 'history'
  let coachHistChart = null;
  let questAiBusy = false;

  // --- État Timelapse 3D ---
  let tlActive = false;
  let tlPlaying = false;
  let tlSpeed = 1; // 1 | 2
  let tlTimer = null;
  let tlSteps = [];
  let tlIndex = 0;
  let tlOriginalStates = null;

  // --- État Carte Postale 3D ---
  let pcFrameTheme = 'azur'; // 'azur' | 'gold' | 'minimal'
  let pcHideName = true;
  let pcSnapshotUrl = '';
  let pcDataUrl = '';

  function escC(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function isReadOnlyEnv() {
    if (typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive()) return true;
    if (typeof state !== 'undefined' && state && state.meta && state.meta.isFoyerView) return true;
    return false;
  }

  function getActiveMonthStr() {
    if (typeof selectedMonth === 'string' && /^\d{4}-\d{2}$/.test(selectedMonth)) return selectedMonth;
    return new Date().toISOString().slice(0, 7);
  }

  function formatMonthFrC(ym) {
    if (typeof formatMonthLabel === 'function') return formatMonthLabel(ym);
    return ym || '';
  }

  function formatDateShortFrC(dateStr) {
    try {
      const d = new Date(String(dateStr).slice(0, 10) + 'T12:00:00');
      return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: '2-digit' }).replace('.', '');
    } catch (e) {
      return String(dateStr || '');
    }
  }

  function parseScoreTen(raw) {
    if (typeof raw === 'number' && isFinite(raw)) return Math.max(0, Math.min(10, Number(raw.toFixed(1))));
    const m = String(raw || '').replace(',', '.').match(/(\d+(?:\.\d+)?)/);
    if (!m) return null;
    const n = parseFloat(m[1]);
    if (isNaN(n)) return null;
    if (n > 10 && n <= 100) return Number((n / 10).toFixed(1));
    return Math.max(0, Math.min(10, Number(n.toFixed(1))));
  }

  function ensureCoachStorage() {
    if (typeof state === 'undefined' || !state) return null;
    if (!Array.isArray(state.coachHistory)) state.coachHistory = [];
    if (!state.coachQuests || typeof state.coachQuests !== 'object') state.coachQuests = {};
    if (!state.quartier || typeof state.quartier !== 'object') state.quartier = {};
    if (!Array.isArray(state.quartier.unlockedCollectors)) state.quartier.unlockedCollectors = [];
    return state;
  }

  // ==========================================================================
  // 1. HISTORIQUE DES SCORES DU COACH IA
  // ==========================================================================
  window.pfCoachRecordHistory = function (mode, payload) {
    if (isReadOnlyEnv() || !payload || !payload.parsed) return;
    const st = ensureCoachStorage();
    if (!st) return;

    const p = payload.parsed;
    const scoreNum = parseScoreTen(p.score);
    const entry = {
      id: 'ch_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      date: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10),
      ts: Date.now(),
      mode: mode === 'patrimoine' ? 'patrimoine' : 'budget',
      monthLabel: payload.monthLabel || formatMonthFrC(getActiveMonthStr()),
      scoreText: String(p.score || (scoreNum !== null ? `${scoreNum}/10` : '—')),
      scoreNum: scoreNum !== null ? scoreNum : 0,
      resume: String(p.resume || '').slice(0, 220),
      model: String(payload.usedModel || '')
    };

    st.coachHistory.unshift(entry);
    if (st.coachHistory.length > 60) st.coachHistory = st.coachHistory.slice(0, 60);
    if (typeof saveState === 'function') saveState();
  };

  window.pfDeleteCoachHistoryEntry = function (entryId) {
    if (isReadOnlyEnv()) return;
    const st = ensureCoachStorage();
    if (!st) return;
    st.coachHistory = st.coachHistory.filter(e => String(e.id) !== String(entryId));
    if (typeof saveState === 'function') saveState();
    renderCoachQuestsModalContent();
  };

  // ==========================================================================
  // 2. QUÊTES MENSUELLES & COLLECTORS 3D EXCLUSIFS
  // ==========================================================================
  function generateDefaultQuestsForMonth(ym) {
    const b = typeof getBudgetStats === 'function' ? getBudgetStats(ym) : {};
    const p = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: false }) : {};
    const targetSav = Math.max(15, Math.min(35, Math.round((Number(b.tauxEpargneAttendu) || 15) + 2)));
    const curExp = Math.round(Number(b.totalDepensesAttendues) || Number(b.depenses) || 1500);
    const totalFin = Math.round(Number(p.totalActuel) || 0);
    const dcaStep = totalFin >= 50000 ? 300 : (totalFin >= 10000 ? 150 : 50);

    return [
      {
        id: `q_${ym}_1`,
        emoji: '🎯',
        title: `Viser ${targetSav} % de taux d'épargne`,
        desc: `Bouclez ${formatMonthFrC(ym)} avec un taux d'épargne supérieur ou égal à ${targetSav} % (ou respectez votre objectif mensuel).`,
        rewardPE: QUEST_REWARD_PE,
        collectorId: COLLECTOR_ORDER[0].id,
        done: false,
        source: 'auto'
      },
      {
        id: `q_${ym}_2`,
        emoji: '🛡️',
        title: 'Zéro dérapage budget ce mois-ci',
        desc: `Gardez vos dépenses sous le cap prévu (~${curExp.toLocaleString('fr-FR')} €) avec un solde de fin de mois positif.`,
        rewardPE: QUEST_REWARD_PE,
        collectorId: COLLECTOR_ORDER[1].id,
        done: false,
        source: 'auto'
      },
      {
        id: `q_${ym}_3`,
        emoji: '📈',
        title: `Renforcer votre patrimoine (+${dcaStep} €) & vérifier vos TER`,
        desc: `Effectuez un versement DCA de ${dcaStep} € minimum et vérifiez vos frais cachés dans l'onglet Radar → Frais.`,
        rewardPE: QUEST_REWARD_PE,
        collectorId: COLLECTOR_ORDER[2].id,
        done: false,
        source: 'auto'
      }
    ];
  }

  function ensureMonthlyQuests(ym) {
    const st = ensureCoachStorage();
    if (!st) return [];
    const key = ym || getActiveMonthStr();
    if (!Array.isArray(st.coachQuests[key]) || st.coachQuests[key].length === 0) {
      st.coachQuests[key] = generateDefaultQuestsForMonth(key);
    }
    return st.coachQuests[key];
  }

  window.pfIsCollectorUnlocked = function (collectorId) {
    if (typeof state === 'undefined' || !state || !state.quartier) return false;
    const list = Array.isArray(state.quartier.unlockedCollectors) ? state.quartier.unlockedCollectors : [];
    return list.includes(String(collectorId));
  };

  window.pfClaimCoachQuest = function (ym, questId) {
    if (isReadOnlyEnv()) return;
    const st = ensureCoachStorage();
    if (!st) return;
    const list = ensureMonthlyQuests(ym);
    const q = list.find(x => String(x.id) === String(questId));
    if (!q || q.done) return;

    q.done = true;
    q.completedAt = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);

    // 1. Créditer les Patri€uros dans Mon Quartier 3D
    const claimKey = `coach_quest_${q.id}`;
    const reward = Number(q.rewardPE || QUEST_REWARD_PE);
    if (window._Q3D && typeof window._Q3D.addChallengeRewardPE === 'function') {
      window._Q3D.addChallengeRewardPE(reward, `Quête Coach IA : ${q.title}`, claimKey);
    } else {
      if (!st.quartier.claimedChallenges || typeof st.quartier.claimedChallenges !== 'object') {
        st.quartier.claimedChallenges = {};
      }
      if (!st.quartier.claimedChallenges[claimKey]) {
        st.quartier.claimedChallenges[claimKey] = reward;
        if (!Array.isArray(st.quartier.history)) st.quartier.history = [];
        st.quartier.history.unshift({
          date: q.completedAt,
          type: 'bonus',
          label: `Quête Coach IA : ${q.title}`,
          delta: reward
        });
      }
    }

    // 2. Débloquer le prochain Collector 3D exclusif non encore débloqué
    const unlocked = st.quartier.unlockedCollectors;
    let newlyUnlocked = null;
    const preferred = COLLECTOR_ORDER.find(c => c.id === q.collectorId && !unlocked.includes(c.id));
    const nextCol = preferred || COLLECTOR_ORDER.find(c => !unlocked.includes(c.id));
    if (nextCol) {
      unlocked.push(nextCol.id);
      newlyUnlocked = nextCol;
    }

    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('success');
    if (typeof launchConfetti === 'function') {
      try { launchConfetti(window.innerWidth * 0.5, window.innerHeight * 0.35); } catch (e) {}
    }
    if (typeof window.renderQuartierHUD === 'function') {
      try { window.renderQuartierHUD(); } catch (e) {}
    }
    renderCoachQuestsModalContent();

    if (typeof showToast === 'function') {
      const colMsg = newlyUnlocked ? ` · ${newlyUnlocked.icon} Collector « ${newlyUnlocked.name} » débloqué dans Mon Quartier 3D !` : '';
      showToast(`🏆 Quête validée ! +${reward.toLocaleString('fr-FR')} P€${colMsg}`, 'success');
    }
  };

  window.pfGenerateQuestsWithAI = async function () {
    if (questAiBusy || isReadOnlyEnv()) return;
    const apiKey = (typeof state !== 'undefined' && state && state.meta && state.meta.geminiApiKey)
      ? String(state.meta.geminiApiKey).trim()
      : (localStorage.getItem('patriflow_gemini_api_key') || '').trim();
    if (!apiKey) {
      if (typeof showToast === 'function') showToast('🔑 Ajoutez votre clé API Gemini pour générer des quêtes personnalisées par IA.', 'info');
      return;
    }

    const ym = getActiveMonthStr();
    const b = typeof getBudgetStats === 'function' ? getBudgetStats(ym) : {};
    const p = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: false }) : {};
    questAiBusy = true;
    renderCoachQuestsModalContent();

    const prompt = [
      'Tu es un coach financier ludique et bienveillant. Génère EXACTEMENT 3 quêtes financières mensuelles concrètes, réalistes et motivantes (en français) pour cet utilisateur :',
      `- Mois : ${formatMonthFrC(ym)}`,
      `- Revenus prévus : ${Math.round(b.totalRevenusAttendus || b.revenus || 0)} €, Dépenses prévues : ${Math.round(b.totalDepensesAttendues || b.depenses || 0)} €`,
      `- Taux d'épargne en cours : ${Number(b.tauxEpargneEnCours || 0).toFixed(1)} % (objectif ${Number(b.tauxEpargneAttendu || 0).toFixed(1)} %)`,
      `- Patrimoine financier : ${Math.round(p.totalActuel || 0)} €`,
      'Réponds UNIQUEMENT en JSON valide : {"quests":[{"emoji":"🎯","title":"Titre court max 48 car.","desc":"Action concrète en 1 phrase max 120 car."}]}'
    ].join('\n');

    const models = ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite'];
    let parsed = null;
    try {
      for (const m of models) {
        try {
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.4, responseMimeType: 'application/json' }
            })
          });
          if (!res.ok) continue;
          const data = await res.json();
          const txt = (((data.candidates || [])[0] || {}).content?.parts || []).map(x => x.text || '').join('\n');
          const mJson = txt.match(/\{[\s\S]*\}/);
          if (mJson) {
            parsed = JSON.parse(mJson[0]);
            break;
          }
        } catch (e) {}
      }
      if (!parsed || !Array.isArray(parsed.quests) || !parsed.quests.length) {
        throw new Error('Réponse IA invalide');
      }
      const st = ensureCoachStorage();
      const prev = ensureMonthlyQuests(ym);
      st.coachQuests[ym] = parsed.quests.slice(0, 3).map((q, idx) => ({
        id: `q_ai_${ym}_${idx + 1}_${Date.now()}`,
        emoji: String(q.emoji || '🎯').slice(0, 4),
        title: String(q.title || 'Défi du mois').slice(0, 64),
        desc: String(q.desc || '').slice(0, 180),
        rewardPE: QUEST_REWARD_PE,
        collectorId: COLLECTOR_ORDER[idx % COLLECTOR_ORDER.length].id,
        done: Boolean(prev[idx] && prev[idx].done),
        source: 'ai'
      }));
      if (typeof saveState === 'function') saveState();
      if (typeof playFX === 'function') playFX('success');
      if (typeof showToast === 'function') showToast('✨ 3 quêtes mensuelles générées par Gemini IA !', 'success');
    } catch (err) {
      if (typeof showToast === 'function') showToast('⚠️ Génération IA indisponible pour le moment.', 'error');
    } finally {
      questAiBusy = false;
      renderCoachQuestsModalContent();
    }
  };

  window.pfBuildCoachHubExtrasHtml = function () {
    const st = ensureCoachStorage();
    const ym = getActiveMonthStr();
    const quests = ensureMonthlyQuests(ym);
    const doneCount = quests.filter(q => q.done).length;
    const histCount = st ? st.coachHistory.length : 0;
    const latest = histCount > 0 ? st.coachHistory[0] : null;
    const colCount = st ? st.quartier.unlockedCollectors.length : 0;

    return `
      <div class="grid grid-cols-2 gap-2 pt-1">
        <button type="button" onclick="window.closeGeminiCoachModal && window.closeGeminiCoachModal(); window.pfOpenCoachQuestsModal('quests');"
          class="p-3 rounded-2xl bg-gradient-to-br from-amber-500/18 to-orange-500/12 border border-amber-400/35 hover:border-amber-300/60 text-left space-y-1 transition active:scale-[0.98]">
          <div class="flex items-center justify-between gap-1">
            <span class="text-xs font-extrabold text-amber-200">🏆 Quêtes du mois</span>
            <span class="px-1.5 py-0.5 rounded-full text-[9.5px] font-extrabold bg-amber-400/25 text-amber-100">${doneCount}/${quests.length}</span>
          </div>
          <div class="text-[10px] text-white/75 leading-snug">Débloquez ${3 - colCount > 0 ? `${3 - colCount} collector(s) 3D` : 'tous les collectors 3D ✓'}</div>
        </button>
        <button type="button" onclick="window.closeGeminiCoachModal && window.closeGeminiCoachModal(); window.pfOpenCoachQuestsModal('history');"
          class="p-3 rounded-2xl bg-gradient-to-br from-sky-500/18 to-indigo-500/12 border border-sky-400/35 hover:border-sky-300/60 text-left space-y-1 transition active:scale-[0.98]">
          <div class="flex items-center justify-between gap-1">
            <span class="text-xs font-extrabold text-sky-200">📈 Historique scores</span>
            <span class="px-1.5 py-0.5 rounded-full text-[9.5px] font-extrabold bg-sky-400/25 text-sky-100">${histCount}</span>
          </div>
          <div class="text-[10px] text-white/75 leading-snug">${latest ? `Dernier : ${escC(latest.scoreText)} (${latest.mode === 'patrimoine' ? 'Patri.' : 'Budget'})` : 'Suivez votre progression /10'}</div>
        </button>
      </div>
    `;
  };

  function ensureCoachQuestsModalDom() {
    let m = document.getElementById('pf-coach-quests-modal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'pf-coach-quests-modal';
    m.className = 'fixed inset-0 z-[10080] bg-slate-950/78 backdrop-blur-sm hidden items-center justify-center p-4';
    m.addEventListener('click', (e) => { if (e.target === m) window.pfCloseCoachQuestsModal(); });
    m.innerHTML = `
      <div class="pf-card w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-indigo-400/40">
        <div class="p-4 border-b border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-indigo-600 text-white flex items-center justify-center text-lg shrink-0">🏆</span>
            <div class="min-w-0">
              <h3 class="text-sm font-display font-extrabold truncate">Quêtes &amp; Historique · Coach IA</h3>
              <p id="pf-cq-subtitle" class="text-[11px] text-slate-500 dark:text-slate-400 truncate"></p>
            </div>
          </div>
          <button type="button" onclick="window.pfCloseCoachQuestsModal()" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">✕</button>
        </div>

        <div class="px-4 pt-3">
          <div class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-extrabold">
            <button type="button" id="pf-cq-tab-quests" onclick="window.pfSetCoachQuestsTab('quests')" class="py-1.5 rounded-lg transition">🏆 Quêtes &amp; Collectors 3D</button>
            <button type="button" id="pf-cq-tab-history" onclick="window.pfSetCoachQuestsTab('history')" class="py-1.5 rounded-lg transition">📈 Historique Scores</button>
          </div>
        </div>

        <div id="pf-cq-body" class="p-4 overflow-y-auto flex-1 space-y-3"></div>

        <div class="p-3.5 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
          <button type="button" onclick="window.pfCloseCoachQuestsModal(); window.openGeminiCoachModal && window.openGeminiCoachModal();"
            class="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline">← Retour Coach IA</button>
          <button type="button" onclick="window.pfCloseCoachQuestsModal()" class="px-4 py-1.5 rounded-xl text-xs font-extrabold bg-slate-100 dark:bg-slate-800">Fermer</button>
        </div>
      </div>
    `;
    document.body.appendChild(m);
    return m;
  }

  window.pfSetCoachQuestsTab = function (tab) {
    coachModalTab = tab === 'history' ? 'history' : 'quests';
    if (typeof playFX === 'function') playFX('tab');
    renderCoachQuestsModalContent();
  };

  window.pfOpenCoachQuestsModal = function (initialTab = 'quests') {
    coachModalTab = initialTab === 'history' ? 'history' : 'quests';
    const m = ensureCoachQuestsModalDom();
    renderCoachQuestsModalContent();
    m.classList.remove('hidden');
    m.classList.add('flex');
  };

  window.pfCloseCoachQuestsModal = function () {
    const m = document.getElementById('pf-coach-quests-modal');
    if (m) {
      m.classList.add('hidden');
      m.classList.remove('flex');
    }
    if (coachHistChart) {
      try { coachHistChart.dispose(); } catch (e) {}
      coachHistChart = null;
    }
  };

  function renderCoachHistoryChart() {
    const el = document.getElementById('pf-coach-history-chart');
    if (!el || typeof echarts === 'undefined') return;
    if (coachHistChart) {
      try { coachHistChart.dispose(); } catch (e) {}
      coachHistChart = null;
    }
    const st = ensureCoachStorage();
    const list = (st && Array.isArray(st.coachHistory)) ? [...st.coachHistory].reverse() : [];
    if (!list.length) return;

    const dark = typeof isDarkMode === 'function' ? isDarkMode() : false;
    const txtColor = dark ? '#CBD5E1' : '#334155';
    const gridColor = dark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)';
    const xLabels = list.map(e => formatDateShortFrC(e.date));
    const budData = list.map(e => e.mode === 'budget' ? e.scoreNum : null);
    const patData = list.map(e => e.mode === 'patrimoine' ? e.scoreNum : null);

    coachHistChart = echarts.init(el);
    coachHistChart.setOption({
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', backgroundColor: '#0F172A', borderWidth: 0, textStyle: { color: '#F8FAFC', fontSize: 11 } },
      legend: { bottom: 0, textStyle: { color: txtColor, fontSize: 10.5 } },
      grid: { left: 10, right: 14, top: 12, bottom: 32, containLabel: true },
      xAxis: { type: 'category', data: xLabels, axisLabel: { color: txtColor, fontSize: 10 }, axisLine: { lineStyle: { color: gridColor } } },
      yAxis: { type: 'value', min: 0, max: 10, splitLine: { lineStyle: { color: gridColor } }, axisLabel: { color: txtColor, fontSize: 10, formatter: '{value}/10' } },
      series: [
        { name: 'Budget', type: 'line', connectNulls: true, smooth: 0.3, symbolSize: 8, lineStyle: { width: 2.5, color: '#6366F1' }, itemStyle: { color: '#6366F1' }, data: budData },
        { name: 'Patrimoine', type: 'line', connectNulls: true, smooth: 0.3, symbolSize: 8, lineStyle: { width: 2.5, color: '#10B981' }, itemStyle: { color: '#10B981' }, data: patData }
      ]
    });
  }

  function renderCoachQuestsModalContent() {
    const body = document.getElementById('pf-cq-body');
    const sub = document.getElementById('pf-cq-subtitle');
    const tQ = document.getElementById('pf-cq-tab-quests');
    const tH = document.getElementById('pf-cq-tab-history');
    if (!body) return;

    const st = ensureCoachStorage();
    const ym = getActiveMonthStr();
    const ro = isReadOnlyEnv();

    if (tQ) tQ.className = `py-1.5 rounded-lg transition ${coachModalTab === 'quests' ? 'bg-white dark:bg-slate-900 text-amber-600 shadow-xs' : 'text-slate-500'}`;
    if (tH) tH.className = `py-1.5 rounded-lg transition ${coachModalTab === 'history' ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-xs' : 'text-slate-500'}`;

    if (coachModalTab === 'quests') {
      const quests = ensureMonthlyQuests(ym);
      const unlocked = st ? st.quartier.unlockedCollectors : [];
      if (sub) sub.textContent = `Défis de ${formatMonthFrC(ym)} · +25 000 P€ & Collectors 3D gratuits`;

      const collectorsHtml = COLLECTOR_ORDER.map(c => {
        const ok = unlocked.includes(c.id);
        return `
          <div class="p-2.5 rounded-xl border ${ok ? 'bg-emerald-500/12 border-emerald-400/40' : 'bg-slate-100/70 dark:bg-slate-800/50 border-dashed border-slate-300 dark:border-slate-700 opacity-75'} text-center space-y-1">
            <div class="text-2xl ${ok ? '' : 'grayscale opacity-60'}">${c.icon}</div>
            <div class="text-[10.5px] font-extrabold leading-tight">${escC(c.name)}</div>
            <div class="text-[9.5px] font-bold ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}">${ok ? '✓ Débloqué (Gratuit)' : '🔒 Quête Coach'}</div>
          </div>
        `;
      }).join('');

      const questsHtml = quests.map(q => `
        <div class="p-3.5 rounded-2xl border ${q.done ? 'bg-emerald-500/10 border-emerald-400/40' : 'bg-white/85 dark:bg-slate-800/75 border-slate-200/80 dark:border-slate-700/80'} space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-start gap-2.5 min-w-0">
              <span class="w-8 h-8 rounded-xl ${q.done ? 'bg-emerald-500/20' : 'bg-amber-500/15'} flex items-center justify-center text-base shrink-0">${escC(q.emoji || '🎯')}</span>
              <div class="min-w-0">
                <div class="text-xs font-extrabold ${q.done ? 'line-through opacity-75' : ''}">${escC(q.title)}</div>
                <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">${escC(q.desc)}</p>
              </div>
            </div>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0">+${(q.rewardPE || QUEST_REWARD_PE).toLocaleString('fr-FR')} P€</span>
          </div>
          <div class="flex items-center justify-between pt-1">
            <span class="text-[10px] text-slate-400">${q.source === 'ai' ? '✨ Défi généré par Gemini IA' : '⚡ Défi calibré sur vos chiffres'}</span>
            ${q.done
              ? `<span class="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">✓ Validée${q.completedAt ? ` · ${formatDateShortFrC(q.completedAt)}` : ''}</span>`
              : (!ro ? `<button type="button" onclick="window.pfClaimCoachQuest('${escC(ym)}', '${escC(q.id)}')" class="px-3 py-1 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-[11px] font-extrabold shadow-xs active:scale-95 transition">✓ Valider &amp; Réclamer</button>` : '')
            }
          </div>
        </div>
      `).join('');

      body.innerHTML = `
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Collectors 3D exclusifs (${unlocked.length}/3)</span>
            <button type="button" onclick="window.pfCloseCoachQuestsModal(); switchView && switchView('quartier');" class="text-[11px] font-extrabold text-blue-500 hover:underline">Voir ma baie 3D →</button>
          </div>
          <div class="grid grid-cols-3 gap-2">${collectorsHtml}</div>
        </div>

        <div class="flex items-center justify-between gap-2 pt-1">
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Mes 3 défis du mois</span>
          ${!ro ? `<button type="button" ${questAiBusy ? 'disabled' : ''} onclick="window.pfGenerateQuestsWithAI()" class="px-2.5 py-1 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-400/30 text-[10.5px] font-extrabold active:scale-95 disabled:opacity-50 transition">${questAiBusy ? '⏳ Gemini…' : '✨ Régénérer via IA'}</button>` : ''}
        </div>

        <div class="space-y-2.5">${questsHtml}</div>
      `;
    } else {
      const list = st ? st.coachHistory : [];
      if (sub) sub.textContent = `${list.length} bilan${list.length > 1 ? 's' : ''} enregistré${list.length > 1 ? 's' : ''} dans votre historique`;

      if (!list.length) {
        body.innerHTML = `
          <div class="p-6 text-center rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-dashed border-indigo-400/35 space-y-2">
            <div class="text-2xl">📈</div>
            <div class="text-xs font-extrabold">Aucun score Coach IA enregistré pour le moment</div>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">Lancez un bilan <strong>Coach Budget</strong> ou <strong>Coach Patrimoine</strong> pour suivre l'évolution de vos notes /10 dans le temps.</p>
          </div>
        `;
        return;
      }

      const avg = list.reduce((s, e) => s + (Number(e.scoreNum) || 0), 0) / list.length;
      const best = Math.max(...list.map(e => Number(e.scoreNum) || 0));

      body.innerHTML = `
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
            <div class="text-[10px] font-bold text-slate-500">Bilans</div>
            <div class="text-base font-display font-extrabold">${list.length}</div>
          </div>
          <div class="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-400/25">
            <div class="text-[10px] font-bold text-indigo-600 dark:text-indigo-300">Moyenne</div>
            <div class="text-base font-display font-extrabold text-indigo-600 dark:text-indigo-300">${avg.toFixed(1).replace('.', ',')}/10</div>
          </div>
          <div class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/25">
            <div class="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">Record</div>
            <div class="text-base font-display font-extrabold text-emerald-600 dark:text-emerald-400">${best.toFixed(1).replace('.', ',')}/10</div>
          </div>
        </div>

        <div id="pf-coach-history-chart" class="w-full h-44"></div>

        <div class="space-y-2">
          ${list.slice(0, 20).map(e => `
            <div class="p-3 rounded-2xl bg-white/85 dark:bg-slate-800/75 border border-slate-200/70 dark:border-slate-700/70 space-y-1">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${e.mode === 'patrimoine' ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300' : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'}">${e.mode === 'patrimoine' ? '🏛️ Patrimoine' : '💳 Budget'}</span>
                  <span class="text-[10.5px] text-slate-500">${formatDateShortFrC(e.date)}</span>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <span class="text-xs font-display font-extrabold text-amber-600 dark:text-amber-400">${escC(e.scoreText)}</span>
                  ${!ro ? `<button type="button" onclick="window.pfDeleteCoachHistoryEntry('${escC(e.id)}')" class="text-[11px] opacity-50 hover:opacity-100" title="Supprimer">✕</button>` : ''}
                </div>
              </div>
              ${e.resume ? `<p class="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">${escC(e.resume)}</p>` : ''}
            </div>
          `).join('')}
        </div>
      `;

      requestAnimationFrame(() => renderCoachHistoryChart());
    }
  }

  // ==========================================================================
  // 3. MACHINE À REMONTER LE TEMPS — TIMELAPSE 3D (MON QUARTIER 3D)
  // ==========================================================================
  function buildTimelapseSteps() {
    const q = (window._Q3D && typeof window._Q3D.ensureQuartierState === 'function')
      ? window._Q3D.ensureQuartierState()
      : (state && state.quartier ? state.quartier : { placements: [] });
    const placements = Array.isArray(q.placements) ? q.placements : [];
    const sortedPlacements = placements.slice().sort((a, b) => String(a.boughtAt || '').localeCompare(String(b.boughtAt || '')));

    const hist = (state && Array.isArray(state.historiquePatrimoine))
      ? state.historiquePatrimoine.filter(h => h && h.date).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)))
      : [];

    // Construire une frise de 6 à 24 étapes fluides
    const steps = [];
    if (hist.length >= 2) {
      const sampleCount = Math.min(24, hist.length);
      for (let i = 0; i < sampleCount; i++) {
        const idx = Math.round((i / Math.max(1, sampleCount - 1)) * (hist.length - 1));
        const h = hist[idx];
        const ratio = i / Math.max(1, sampleCount - 1);
        const visibleCount = Math.round(ratio * sortedPlacements.length);
        steps.push({
          date: h.date,
          patrimoine: Number(h.total || 0),
          visibleIds: sortedPlacements.slice(0, visibleCount).map(p => String(p.id))
        });
      }
    } else {
      const curTot = typeof getPatrimoineStats === 'function' ? Number(getPatrimoineStats({ includeChecking: true }).totalActuel || 0) : 0;
      const totalSteps = Math.max(2, sortedPlacements.length + 1);
      for (let i = 0; i < totalSteps; i++) {
        const pRef = i > 0 ? sortedPlacements[i - 1] : null;
        steps.push({
          date: (pRef && pRef.boughtAt) || (typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10)),
          patrimoine: Math.round(curTot * (i / Math.max(1, totalSteps - 1))),
          visibleIds: sortedPlacements.slice(0, i).map(p => String(p.id))
        });
      }
    }
    return steps;
  }

  function applyTimelapseStep(idx) {
    if (!tlSteps.length) return;
    tlIndex = Math.max(0, Math.min(tlSteps.length - 1, idx));
    const step = tlSteps[tlIndex];
    const groups = (window._Q3D && typeof window._Q3D.getPlacementGroups === 'function') ? window._Q3D.getPlacementGroups() : {};
    const visSet = new Set(step.visibleIds);

    Object.entries(groups).forEach(([pid, grp]) => {
      if (!grp) return;
      const orig = tlOriginalStates && tlOriginalStates[pid];
      const shouldShow = visSet.has(String(pid));
      const wasHidden = !grp.visible;
      grp.visible = shouldShow;
      if (shouldShow && orig) {
        if (wasHidden) {
          // Petit effet pop-in à l'apparition
          grp.scale.set(orig.sx * 0.25, orig.sy * 0.25, orig.sz * 0.25);
          const start = performance.now();
          const anim = (now) => {
            if (!tlActive || !grp.visible) return;
            const k = Math.min(1, (now - start) / 260);
            const ease = 1 - Math.pow(1 - k, 3);
            grp.scale.set(orig.sx * (0.25 + 0.75 * ease), orig.sy * (0.25 + 0.75 * ease), orig.sz * (0.25 + 0.75 * ease));
            if (k < 1) requestAnimationFrame(anim);
          };
          requestAnimationFrame(anim);
        } else {
          grp.scale.set(orig.sx, orig.sy, orig.sz);
        }
      }
    });

    // Mise à jour HUD Timelapse
    const dateEl = document.getElementById('pf-tl-date');
    const valEl = document.getElementById('pf-tl-val');
    const cntEl = document.getElementById('pf-tl-count');
    const slider = document.getElementById('pf-tl-slider');
    if (dateEl) dateEl.textContent = formatDateShortFrC(step.date);
    if (valEl) valEl.textContent = Math.round(step.patrimoine).toLocaleString('fr-FR') + ' €';
    if (cntEl) cntEl.textContent = `${step.visibleIds.length} bien${step.visibleIds.length > 1 ? 's' : ''}`;
    if (slider) slider.value = String(tlIndex);
  }

  function ensureTimelapseHudDom() {
    const stage = document.getElementById('q-canvas-stage-wrap');
    if (!stage) return null;
    let hud = document.getElementById('pf-timelapse-hud');
    if (hud) return hud;
    hud = document.createElement('div');
    hud.id = 'pf-timelapse-hud';
    hud.className = 'hidden absolute bottom-3 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-lg z-30 p-3 rounded-2xl bg-slate-950/88 backdrop-blur-md border border-sky-400/40 text-white shadow-2xl space-y-2';
    hud.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" id="pf-tl-play-btn" onclick="window.pfToggleQuartierTimelapsePlay()" class="w-8 h-8 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white font-extrabold text-xs flex items-center justify-center shrink-0 active:scale-95 transition">⏸</button>
          <div class="min-w-0">
            <div class="text-xs font-display font-extrabold truncate">⏱️ Timelapse · <span id="pf-tl-date">—</span></div>
            <div class="text-[10.5px] text-sky-200 truncate">
              <span id="pf-tl-val" class="pf-secret font-bold">—</span> · <span id="pf-tl-count">0 bien</span>
            </div>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" id="pf-tl-speed-btn" onclick="window.pfCycleTimelapseSpeed()" class="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10.5px] font-extrabold">1×</button>
          <button type="button" onclick="window.pfCloseQuartierTimelapse()" class="w-7 h-7 rounded-lg bg-white/15 hover:bg-rose-500/80 text-xs font-extrabold">✕</button>
        </div>
      </div>
      <input type="range" id="pf-tl-slider" min="0" max="1" value="0" oninput="window.pfScrubQuartierTimelapse(this.value)" class="w-full accent-sky-400 cursor-pointer" />
    `;
    stage.appendChild(hud);
    return hud;
  }

  function scheduleTimelapseTick() {
    if (tlTimer) clearInterval(tlTimer);
    if (!tlActive || !tlPlaying) return;
    const ms = tlSpeed === 2 ? 320 : 650;
    tlTimer = setInterval(() => {
      if (!tlActive || !tlPlaying) return;
      if (tlIndex >= tlSteps.length - 1) {
        tlPlaying = false;
        clearInterval(tlTimer);
        tlTimer = null;
        const btn = document.getElementById('pf-tl-play-btn');
        if (btn) btn.textContent = '↻';
        return;
      }
      applyTimelapseStep(tlIndex + 1);
    }, ms);
  }

  window.pfOpenQuartierTimelapse = function () {
    if (tlActive) {
      window.pfCloseQuartierTimelapse();
      return;
    }
    if (!window._Q3D || typeof window._Q3D.getPlacementGroups !== 'function') {
      if (typeof showToast === 'function') showToast('Ouvrez d’abord la scène 3D du Quartier.', 'info');
      return;
    }
    const hud = ensureTimelapseHudDom();
    if (!hud) return;

    tlSteps = buildTimelapseSteps();
    if (tlSteps.length < 2) {
      if (typeof showToast === 'function') showToast('Ajoutez au moins un bien dans votre Quartier pour lancer le Timelapse 3D.', 'info');
      return;
    }

    const groups = window._Q3D.getPlacementGroups();
    tlOriginalStates = {};
    Object.entries(groups).forEach(([pid, grp]) => {
      if (grp) {
        tlOriginalStates[pid] = { visible: grp.visible, sx: grp.scale.x, sy: grp.scale.y, sz: grp.scale.z };
      }
    });

    if (typeof window._Q3D.applyCameraPreset === 'function') {
      try { window._Q3D.applyCameraPreset('overview'); } catch (e) {}
    }

    tlActive = true;
    tlPlaying = true;
    const slider = document.getElementById('pf-tl-slider');
    if (slider) { slider.min = '0'; slider.max = String(tlSteps.length - 1); }
    const playBtn = document.getElementById('pf-tl-play-btn');
    if (playBtn) playBtn.textContent = '⏸';

    hud.classList.remove('hidden');
    applyTimelapseStep(0);
    scheduleTimelapseTick();
    if (typeof playFX === 'function') playFX('tab');
  };

  window.pfToggleQuartierTimelapsePlay = function () {
    if (!tlActive) return;
    if (!tlPlaying && tlIndex >= tlSteps.length - 1) {
      applyTimelapseStep(0);
    }
    tlPlaying = !tlPlaying;
    const btn = document.getElementById('pf-tl-play-btn');
    if (btn) btn.textContent = tlPlaying ? '⏸' : '▶️';
    if (tlPlaying) scheduleTimelapseTick();
    else if (tlTimer) { clearInterval(tlTimer); tlTimer = null; }
  };

  window.pfCycleTimelapseSpeed = function () {
    tlSpeed = tlSpeed === 1 ? 2 : 1;
    const btn = document.getElementById('pf-tl-speed-btn');
    if (btn) btn.textContent = `${tlSpeed}×`;
    if (tlPlaying) scheduleTimelapseTick();
  };

  window.pfScrubQuartierTimelapse = function (val) {
    if (!tlActive) return;
    tlPlaying = false;
    if (tlTimer) { clearInterval(tlTimer); tlTimer = null; }
    const btn = document.getElementById('pf-tl-play-btn');
    if (btn) btn.textContent = '▶️';
    applyTimelapseStep(parseInt(val, 10) || 0);
  };

  window.pfCloseQuartierTimelapse = function () {
    if (tlTimer) { clearInterval(tlTimer); tlTimer = null; }
    tlPlaying = false;
    tlActive = false;

    const groups = (window._Q3D && typeof window._Q3D.getPlacementGroups === 'function') ? window._Q3D.getPlacementGroups() : {};
    if (tlOriginalStates) {
      Object.entries(groups).forEach(([pid, grp]) => {
        const orig = tlOriginalStates[pid];
        if (grp && orig) {
          grp.visible = orig.visible;
          grp.scale.set(orig.sx, orig.sy, orig.sz);
        }
      });
    }
    tlOriginalStates = null;
    const hud = document.getElementById('pf-timelapse-hud');
    if (hud) hud.classList.add('hidden');
  };

  // ==========================================================================
  // 4. CARTE POSTALE 3D ANONYME (0 € / 0 P€, 1200×800 PNG, 3 CADRES, PARTAGE)
  // ==========================================================================
  function captureCleanQuartierWebGL() {
    if (!window._Q3D) return '';
    const renderer = window._Q3D.getRenderer && window._Q3D.getRenderer();
    const scene = window._Q3D.getScene && window._Q3D.getScene();
    const camera = window._Q3D.getCamera && window._Q3D.getCamera();
    const slotMeshes = window._Q3D.getSlotMeshes ? window._Q3D.getSlotMeshes() : {};
    if (!renderer || !scene || !camera) return '';

    const prevVis = {};
    Object.entries(slotMeshes).forEach(([k, m]) => { prevVis[k] = m.visible; m.visible = false; });
    renderer.render(scene, camera);
    let url = '';
    try { url = renderer.domElement.toDataURL('image/png'); } catch (e) {}
    Object.entries(slotMeshes).forEach(([k, m]) => { m.visible = prevVis[k]; });
    renderer.render(scene, camera);
    return url;
  }

  function composePostcardCanvas(cb) {
    if (!pcSnapshotUrl) { cb(''); return; }
    const img = new Image();
    img.onload = () => {
      const W = 1200, H = 800;
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const ctx = cv.getContext('2d');

      const themes = {
        azur: { bg1: '#0C4A6E', bg2: '#0284C7', card: '#F8FAFC', accent: '#0EA5E9', text: '#0F172A', muted: '#475569' },
        gold: { bg1: '#0F172A', bg2: '#1E1B4B', card: '#111827', accent: '#F59E0B', text: '#F8FAFC', muted: '#CBD5E1' },
        minimal: { bg1: '#F1F5F9', bg2: '#E2E8F0', card: '#FFFFFF', accent: '#2563EB', text: '#0F172A', muted: '#64748B' }
      };
      const th = themes[pcFrameTheme] || themes.azur;

      // Fond dégradé
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, th.bg1);
      grad.addColorStop(1, th.bg2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Cadre carte postale
      const pad = 34;
      ctx.fillStyle = th.card;
      ctx.beginPath();
      ctx.roundRect(pad, pad, W - pad * 2, H - pad * 2, 26);
      ctx.fill();

      // Zone image 3D (cover)
      const imgX = pad + 20, imgY = pad + 20, imgW = W - (pad + 20) * 2, imgH = 540;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(imgX, imgY, imgW, imgH, 18);
      ctx.clip();
      const scale = Math.max(imgW / img.width, imgH / img.height);
      const dw = img.width * scale, dh = img.height * scale;
      ctx.drawImage(img, imgX + (imgW - dw) / 2, imgY + (imgH - dh) / 2, dw, dh);
      ctx.restore();

      // Tampon postal en haut à droite sur l'image
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.roundRect(imgX + imgW - 210, imgY + 18, 192, 42, 21);
      ctx.fill();
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🔒 100 % ANONYME · 0 €', imgX + imgW - 114, imgY + 45);
      ctx.restore();

      // Pied de carte postale (strictement ZERO montant en € ni en P€)
      const stats = (window._Q3D && typeof window._Q3D.getCityStats === 'function') ? window._Q3D.getCityStats() : {};
      const q = (window._Q3D && typeof window._Q3D.ensureQuartierState === 'function') ? window._Q3D.ensureQuartierState() : { placements: [] };
      const trophies = (window._Q3D && typeof window._Q3D.getTrophiesStatus === 'function') ? window._Q3D.getTrophiesStatus() : [];
      const unlockedTrophies = trophies.filter(t => (t.level || 0) > 0).length;
      const itemsCount = Array.isArray(q.placements) ? q.placements.length : 0;
      const colsCount = Array.isArray(q.unlockedCollectors) ? q.unlockedCollectors.length : 0;
      const rankTitle = stats.rankTitle || stats.levelName || 'Baie Patrimoniale 3D';
      const prenom = (!pcHideName && state && state.meta && state.meta.prenom) ? ` de ${state.meta.prenom}` : '';
      const yearStr = new Date().getFullYear();

      const footY = imgY + imgH + 48;
      ctx.fillStyle = th.text;
      ctx.font = '800 30px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`🏝️ Mon Quartier 3D${prenom}`, imgX + 6, footY);

      ctx.fillStyle = th.muted;
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${rankTitle} · ${itemsCount} bien${itemsCount > 1 ? 's' : ''} 3D · ${unlockedTrophies} trophée${unlockedTrophies > 1 ? 's' : ''}${colsCount > 0 ? ` · ${colsCount} collector${colsCount > 1 ? 's' : ''}` : ''}`, imgX + 6, footY + 34);

      // Signature droite
      ctx.fillStyle = th.accent;
      ctx.font = '800 22px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`PatriFlow · ${yearStr}`, imgX + imgW - 6, footY + 6);

      ctx.fillStyle = th.muted;
      ctx.font = '600 14px system-ui, -apple-system, sans-serif';
      ctx.fillText('Carte postale patrimoniale anonyme', imgX + imgW - 6, footY + 32);

      pcDataUrl = cv.toDataURL('image/png');
      cb(pcDataUrl);
    };
    img.src = pcSnapshotUrl;
  }

  function ensurePostcardModalDom() {
    let m = document.getElementById('pf-postcard-modal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'pf-postcard-modal';
    m.className = 'fixed inset-0 z-[10082] bg-slate-950/78 backdrop-blur-sm hidden items-center justify-center p-4';
    m.addEventListener('click', (e) => { if (e.target === m) window.pfClosePostcardModal(); });
    m.innerHTML = `
      <div class="pf-card w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-sky-400/40">
        <div class="p-4 border-b border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-sky-500/20 text-lg flex items-center justify-center shrink-0">📮</span>
            <div class="min-w-0">
              <h3 class="text-sm font-display font-extrabold truncate">Carte Postale 3D Anonyme</h3>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 truncate">Zéro montant en € ni P€ · Prête à partager</p>
            </div>
          </div>
          <button type="button" onclick="window.pfClosePostcardModal()" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">✕</button>
        </div>

        <div class="p-4 overflow-y-auto space-y-3.5 flex-1">
          <div class="rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-700/80 bg-slate-900 shadow-lg">
            <img id="pf-postcard-preview" alt="Aperçu carte postale 3D" class="w-full h-auto block" />
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-extrabold">
              <button type="button" data-pc-th="azur" onclick="window.pfSetPostcardTheme('azur')" class="pf-pc-th-btn px-2.5 py-1 rounded-lg transition">🌊 Côte d'Azur</button>
              <button type="button" data-pc-th="gold" onclick="window.pfSetPostcardTheme('gold')" class="pf-pc-th-btn px-2.5 py-1 rounded-lg transition">✨ Nuit Dorée</button>
              <button type="button" data-pc-th="minimal" onclick="window.pfSetPostcardTheme('minimal')" class="pf-pc-th-btn px-2.5 py-1 rounded-lg transition">🤍 Minimal</button>
            </div>
            <label class="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input type="checkbox" id="pf-pc-hide-name" checked onchange="window.pfTogglePostcardHideName(this.checked)" class="accent-sky-500 w-4 h-4 rounded" />
              <span>Masquer mon prénom</span>
            </label>
          </div>
        </div>

        <div class="p-3.5 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center justify-end gap-2">
          <button type="button" onclick="window.pfSharePostcard()" class="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-400/35 active:scale-95 transition">📤 Partager</button>
          <button type="button" onclick="window.pfDownloadPostcard()" class="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-sky-500 to-blue-600 shadow-sm active:scale-95 transition">⬇️ Télécharger PNG</button>
        </div>
      </div>
    `;
    document.body.appendChild(m);
    return m;
  }

  function refreshPostcardPreview() {
    document.querySelectorAll('.pf-pc-th-btn').forEach(btn => {
      const act = btn.getAttribute('data-pc-th') === pcFrameTheme;
      btn.classList.toggle('bg-white', act);
      btn.classList.toggle('dark:bg-slate-900', act);
      btn.classList.toggle('text-sky-600', act);
      btn.classList.toggle('shadow-xs', act);
    });
    composePostcardCanvas((url) => {
      const img = document.getElementById('pf-postcard-preview');
      if (img && url) img.src = url;
    });
  }

  window.pfOpenPostcardModal = function () {
    const snap = captureCleanQuartierWebGL();
    if (!snap) {
      if (typeof showToast === 'function') showToast('Scène 3D non prête pour la capture.', 'warning');
      return;
    }
    pcSnapshotUrl = snap;
    const m = ensurePostcardModalDom();
    const chk = document.getElementById('pf-pc-hide-name');
    if (chk) chk.checked = pcHideName;
    refreshPostcardPreview();
    m.classList.remove('hidden');
    m.classList.add('flex');
    if (typeof playFX === 'function') playFX('tab');
  };

  window.pfClosePostcardModal = function () {
    const m = document.getElementById('pf-postcard-modal');
    if (m) {
      m.classList.add('hidden');
      m.classList.remove('flex');
    }
  };

  window.pfSetPostcardTheme = function (th) {
    pcFrameTheme = ['azur', 'gold', 'minimal'].includes(th) ? th : 'azur';
    refreshPostcardPreview();
  };

  window.pfTogglePostcardHideName = function (checked) {
    pcHideName = Boolean(checked);
    refreshPostcardPreview();
  };

  window.pfDownloadPostcard = function () {
    if (!pcDataUrl) return;
    const a = document.createElement('a');
    const dStr = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
    a.href = pcDataUrl;
    a.download = `patriflow-carte-postale-${dStr}.png`;
    a.click();
    if (typeof playFX === 'function') playFX('success');
    if (typeof showToast === 'function') showToast('📮 Carte postale 3D anonyme téléchargée !', 'success');
  };

  window.pfSharePostcard = async function () {
    if (!pcDataUrl) return;
    try {
      if (navigator.share && navigator.canShare) {
        const res = await fetch(pcDataUrl);
        const blob = await res.blob();
        const file = new File([blob], 'patriflow-carte-postale.png', { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ title: 'Mon Quartier 3D · PatriFlow', text: 'Ma carte postale patrimoniale 3D (100 % anonyme)', files: [file] });
          return;
        }
      }
    } catch (e) {}
    window.pfDownloadPostcard();
  };
})();
