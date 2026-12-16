/* ============================================================================
 * PatriFlow v16.0.3 — Suite Audio Native (Saisie Vocale & Briefing 60s)
 *                    + Barre Mobile Glassy (Encoche SVG concave & Orbe actif)
 * ============================================================================
 * 100 % natif navigateur (Web Speech API + SpeechSynthesis + SVG dynamique).
 * Zéro serveur tiers, zéro clé API requise.
 * ============================================================================ */

(function () {
  'use strict';

  // ==========================================================================
  // A. SAISIE VOCALE EXPRESS (Web Speech API — SpeechRecognition)
  // ==========================================================================
  let activeRecognition = null;
  let activeVoiceTarget = null; // 'mobile' | 'pc'

  const FRENCH_NUM_WORDS = {
    'zero': 0, 'zéro': 0, 'un': 1, 'une': 1, 'deux': 2, 'trois': 3, 'quatre': 4,
    'cinq': 5, 'six': 6, 'sept': 7, 'huit': 8, 'neuf': 9, 'dix': 10,
    'onze': 11, 'douze': 12, 'treize': 13, 'quatorze': 14, 'quinze': 15,
    'seize': 16, 'vingt': 20, 'trente': 30, 'quarante': 40, 'cinquante': 50,
    'soixante': 60, 'cent': 100, 'mille': 1000
  };

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function extractAmountFromSpeech(raw) {
    let txt = String(raw || '').toLowerCase().replace(/\u00a0/g, ' ').trim();

    let m = txt.match(/(\d+(?:[\s']\d{3})*)\s*(?:euros?|€)\s*(\d{1,2})\b/);
    if (m) {
      const euros = parseInt(m[1].replace(/[\s']/g, ''), 10);
      const cents = parseInt(m[2].padEnd(2, '0'), 10);
      return { amount: Number((euros + cents / 100).toFixed(2)), matchedStr: m[0] };
    }

    m = txt.match(/(\d+(?:[\s']\d{3})*(?:[.,]\d{1,2})?)\s*(?:euros?|€|eur)?\b/);
    if (m) {
      const cleaned = m[1].replace(/[\s']/g, '').replace(',', '.');
      const val = parseFloat(cleaned);
      if (!isNaN(val) && val > 0) {
        return { amount: Number(val.toFixed(2)), matchedStr: m[0] };
      }
    }

    const words = txt.split(/\s+/);
    for (let i = 0; i < words.length; i++) {
      const w = words[i].replace(/[^a-zàâäéèêëïîôöùûüç-]/g, '');
      if (FRENCH_NUM_WORDS[w] !== undefined && FRENCH_NUM_WORDS[w] > 0) {
        return { amount: FRENCH_NUM_WORDS[w], matchedStr: words[i] };
      }
    }
    return { amount: null, matchedStr: '' };
  }

  function detectTxTypeFromSpeech(norm) {
    const revKw = ['salaire', 'prime', 'remboursement', 'revenu', 'loyer recu', 'virement recu', 'dividende', 'encaisse', 'gagne', 'caf', 'aide', 'allocation', 'vente', 'bonus'];
    const epKw  = ['epargne', 'epargner', 'livret', 'pea', 'assurance vie', 'cto', 'crypto', 'bitcoin', 'investi', 'investissement', 'mis de cote', 'de cote', 'virement epargne'];
    if (epKw.some(k => norm.includes(k))) return 'epargne';
    if (revKw.some(k => norm.includes(k))) return 'revenu';
    return 'depense';
  }

  function matchCategoryFromSpeech(norm, type) {
    if (type === 'epargne') return 'Épargne';
    const cats = (type === 'revenu')
      ? ((typeof state !== 'undefined' && state.budget && Array.isArray(state.budget.categoriesRevenus)) ? state.budget.categoriesRevenus : [])
      : ((typeof state !== 'undefined' && state.budget && Array.isArray(state.budget.categoriesDepenses)) ? state.budget.categoriesDepenses.filter(c => c !== 'Épargne') : []);

    if (!cats.length) return '';

    for (const c of cats) {
      const cn = normalizeText(c);
      if (cn.length >= 3 && norm.includes(cn)) return c;
      const tokens = cn.split(/[\s&/,-]+/).filter(t => t.length >= 4);
      if (tokens.some(t => norm.includes(t))) return c;
    }

    const keywordMap = type === 'revenu' ? [
      { keys: ['salaire', 'paie', 'employeur', 'fiche de paie', 'prime'], hints: ['salaire', 'travail', 'revenu'] },
      { keys: ['loyer', 'locataire', 'immo', 'appartement', 'airbnb'], hints: ['immo', 'loyer', 'locatif'] },
      { keys: ['crowdlending', 'dividende', 'interet', 'bourse', 'obligation'], hints: ['crowd', 'passif', 'dividende', 'placement'] },
      { keys: ['remboursement', 'virement', 'caf', 'vente', 'cadeau', 'autre'], hints: ['virement', 'autre'] }
    ] : [
      { keys: ['carrefour', 'lidl', 'leclerc', 'auchan', 'intermarche', 'biocoop', 'monoprix', 'franprix', 'super u', 'aldi', 'picard', 'boulangerie', 'boucherie', 'marche', 'supermarche', 'courses', 'alimentation', 'epicerie'], hints: ['course', 'alim', 'nourriture'] },
      { keys: ['essence', 'carburant', 'gasoil', 'diesel', 'total', 'peage', 'autoroute', 'sncf', 'train', 'tgv', 'uber', 'taxi', 'bus', 'metro', 'tram', 'navigo', 'parking', 'garage', 'voiture', 'velo', 'avion'], hints: ['transport', 'voiture', 'mobilite', 'auto'] },
      { keys: ['resto', 'restaurant', 'mcdo', 'burger', 'pizza', 'sushi', 'kebab', 'cafe', 'bar', 'biere', 'cinema', 'cine', 'concert', 'sortie', 'vacances', 'hotel', 'sport', 'salle', 'loisir', 'bowling', 'musee'], hints: ['loisir', 'sortie', 'resto', 'plaisir', 'vacance'] },
      { keys: ['pharmacie', 'medecin', 'docteur', 'dentiste', 'osteo', 'kine', 'hopital', 'mutuelle', 'lunettes', 'opticien', 'sante', 'medicament'], hints: ['sante', 'medic'] },
      { keys: ['loyer', 'edf', 'engie', 'electricite', 'gaz', 'eau', 'chauffage', 'charges', 'copro', 'assurance', 'habitation', 'taxe', 'impot', 'maison', 'travaux', 'bricolage', 'leroy'], hints: ['loyer', 'charge', 'logement', 'maison', 'habitation'] },
      { keys: ['netflix', 'spotify', 'disney', 'canal', 'amazon prime', 'icloud', 'google', 'forfait', 'mobile', 'orange', 'free', 'sfr', 'bouygues', 'fibre', 'internet', 'abonnement'], hints: ['abonnement', 'telecom', 'forfait'] },
      { keys: ['amazon', 'fnac', 'zara', 'hm', 'decathlon', 'ikea', 'vetement', 'chaussure', 'cadeau', 'coiffeur', 'beaute', 'shopping', 'achat', 'electronique', 'telephone'], hints: ['shopping', 'achat', 'vetement', 'perso'] }
    ];

    for (const rule of keywordMap) {
      if (rule.keys.some(k => norm.includes(k))) {
        const found = cats.find(c => {
          const cn = normalizeText(c);
          return rule.hints.some(h => cn.includes(h));
        });
        if (found) return found;
      }
    }

    return cats[cats.length - 1] || cats[0];
  }

  function cleanVoiceLabel(raw, matchedAmountStr) {
    let s = String(raw || '').trim();
    if (matchedAmountStr) {
      s = s.replace(matchedAmountStr, ' ');
    }
    s = s.replace(/\b(euros?|eur|€)\b/gi, ' ');
    s = s.replace(/^(depense|dépense|revenu|epargne|épargne|ajout|ajoute|ajouter|j'ai paye|j'ai payé|paye|payé|achat|achete|acheté|pour|de|du|des|d'|chez|au|aux|a|à|en|un|une|le|la|les)\s+/gi, '');
    s = s.replace(/\s+/g, ' ').trim();
    s = s.replace(/^(pour|de|du|des|chez|au|aux|a|à|en|un|une|le|la|les)\s+/gi, '').trim();
    if (!s) return '';
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function stripVoiceConfirmKeyword(raw) {
    const s = String(raw || '').trim();
    const m = s.match(/(?:^|\s|[.,;!?]+)(enregistrer|valider|go)[.,;!?\s]*$/i);
    if (m) {
      const cleaned = s.slice(0, m.index).trim();
      return { text: cleaned, autoSubmit: true, keyword: m[1].toLowerCase() };
    }
    return { text: s, autoSubmit: false, keyword: '' };
  }

  function parseFrenchVoiceTx(transcript) {
    const { text, autoSubmit, keyword } = stripVoiceConfirmKeyword(transcript);
    const raw = text.trim();
    const norm = normalizeText(raw);
    const { amount, matchedStr } = extractAmountFromSpeech(raw);
    const type = detectTxTypeFromSpeech(norm);
    const categorie = matchCategoryFromSpeech(norm, type);
    const label = cleanVoiceLabel(raw, matchedStr) || categorie || '';
    return { amount, type, categorie, label, raw, autoSubmit, keyword };
  }

  function updateVoiceBtnUI(target, listening, statusText) {
    const btnId = target === 'mobile' ? 'min-sheet-voice-btn' : 'tx-modal-voice-btn';
    const statusId = target === 'mobile' ? 'min-sheet-voice-status' : 'tx-modal-voice-status';
    const btn = document.getElementById(btnId);
    const st = document.getElementById(statusId);
    if (btn) {
      btn.classList.toggle('pf-voice-listening', listening);
      btn.setAttribute('aria-pressed', listening ? 'true' : 'false');
    }
    if (st) {
      if (statusText) {
        st.textContent = statusText;
        st.classList.remove('hidden');
      } else {
        st.textContent = '';
        st.classList.add('hidden');
      }
    }
  }

  function applyVoiceResultToForm(target, parsed) {
    if (target === 'mobile') {
      if (typeof setMinimalSheetType === 'function') setMinimalSheetType(parsed.type);
      if (parsed.amount && parsed.amount > 0) {
        const amtEl = document.getElementById('min-sheet-amount');
        if (amtEl) amtEl.value = parsed.amount;
      }
      if (parsed.categorie && parsed.type !== 'epargne' && typeof selectMinimalSheetCategory === 'function') {
        selectMinimalSheetCategory(encodeURIComponent(parsed.categorie));
      }
      if (parsed.label) {
        const noteEl = document.getElementById('min-sheet-note');
        if (noteEl) noteEl.value = parsed.label;
      }
    } else {
      if (typeof setTxModalType === 'function') setTxModalType(parsed.type);
      if (parsed.amount && parsed.amount > 0) {
        const amtEl = document.getElementById('tx-montant');
        if (amtEl) amtEl.value = parsed.amount;
      }
      if (parsed.categorie) {
        const catEl = document.getElementById('tx-categorie');
        if (catEl) {
          const opt = Array.from(catEl.options).find(o => o.value === parsed.categorie);
          if (opt) catEl.value = parsed.categorie;
        }
      }
      if (parsed.label) {
        const noteEl = document.getElementById('tx-note');
        if (noteEl) noteEl.value = parsed.label;
      }
    }
  }

  window.pfVoiceStop = function () {
    if (activeRecognition) {
      try { activeRecognition.stop(); } catch (e) {}
      activeRecognition = null;
    }
    if (activeVoiceTarget) {
      updateVoiceBtnUI(activeVoiceTarget, false, '');
      activeVoiceTarget = null;
    }
  };

  window.pfVoiceToggle = function (target) {
    const tgt = target === 'pc' ? 'pc' : 'mobile';
    if (activeRecognition && activeVoiceTarget === tgt) {
      window.pfVoiceStop();
      return;
    }
    if (activeRecognition) window.pfVoiceStop();

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      if (typeof showToast === 'function') {
        showToast('🎙️ La saisie vocale nécessite Chrome, Edge ou Safari (API Web Speech).', 'info');
      }
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'fr-FR';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      activeRecognition = rec;
      activeVoiceTarget = tgt;
      updateVoiceBtnUI(tgt, true, '🎙️ Parlez… dites « valider », « enregistrer » ou « go » à la fin');

      let finalTranscript = '';

      rec.onresult = function (event) {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) finalTranscript += res[0].transcript + ' ';
          else interim += res[0].transcript;
        }
        const preview = (finalTranscript + interim).trim();
        if (preview) updateVoiceBtnUI(tgt, true, `🎙️ « ${preview} »`);
      };

      rec.onerror = function (ev) {
        const code = ev && ev.error ? ev.error : '';
        window.pfVoiceStop();
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          if (typeof showToast === 'function') showToast('🔒 Autorisez le microphone dans votre navigateur pour utiliser la saisie vocale.', 'error');
        } else if (code === 'no-speech') {
          if (typeof showToast === 'function') showToast('🎙️ Aucune voix détectée. Réessayez plus près du micro.', 'info');
        } else if (code !== 'aborted') {
          if (typeof showToast === 'function') showToast('🎙️ Saisie vocale interrompue (' + code + ').', 'info');
        }
      };

      rec.onend = function () {
        const text = finalTranscript.trim();
        const usedTarget = activeVoiceTarget || tgt;
        activeRecognition = null;
        activeVoiceTarget = null;
        if (text) {
          const parsed = parseFrenchVoiceTx(text);
          applyVoiceResultToForm(usedTarget, parsed);
          const amtTxt = parsed.amount ? `${parsed.amount.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : 'montant à compléter';
          if (parsed.autoSubmit && parsed.amount && parsed.amount > 0) {
            updateVoiceBtnUI(usedTarget, false, `✅ Validé (${parsed.keyword}) : ${amtTxt} · ${parsed.categorie || parsed.type}`);
            if (typeof playFX === 'function') playFX('success');
            setTimeout(() => {
              if (usedTarget === 'mobile' && typeof saveMinimalTxFromSheet === 'function') {
                saveMinimalTxFromSheet(false);
              } else if (usedTarget === 'pc') {
                const f = document.getElementById('tx-form');
                if (f) {
                  if (typeof f.requestSubmit === 'function') f.requestSubmit();
                  else f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
                }
              }
              if (typeof showToast === 'function') {
                showToast(`🎙️ Opération enregistrée (${amtTxt} · ${parsed.label || parsed.categorie})`, 'success');
              }
            }, 180);
          } else {
            updateVoiceBtnUI(usedTarget, false, `✓ Reconnu : ${amtTxt} · ${parsed.categorie || parsed.type}${parsed.label ? ' (' + parsed.label + ')' : ''}`);
            if (typeof playFX === 'function') playFX('success');
            setTimeout(() => {
              if (!activeRecognition) updateVoiceBtnUI(usedTarget, false, '');
            }, 4200);
          }
        } else {
          updateVoiceBtnUI(usedTarget, false, '');
        }
      };

      rec.start();
    } catch (e) {
      window.pfVoiceStop();
      if (typeof showToast === 'function') {
        showToast('🎙️ Impossible de démarrer le micro : ' + (e.message || e), 'error');
      }
    }
  };

  // ==========================================================================
  // B. BRIEFING AUDIO « 60 SECONDES » (Web SpeechSynthesis)
  // ==========================================================================
  let briefingActive = false;
  let briefingPaused = false;
  let briefingQueue = [];
  let briefingIndex = 0;

  function pickFrenchVoice() {
    if (!window.speechSynthesis) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    const frVoices = voices.filter(v => /^fr\b/i.test(v.lang || ''));
    if (!frVoices.length) return null;
    const preferred = frVoices.find(v => /google|thomas|amelie|amélie|denise|henri|audrey|natural/i.test(v.name || ''));
    return preferred || frVoices[0];
  }

  function fmtVocalEur(val) {
    const n = Math.round(Number(val) || 0);
    return `${n.toLocaleString('fr-FR')} euros`;
  }

  function buildAudioBriefingSegments() {
    if (typeof state === 'undefined' || !state) return [];
    const isPrivate = Boolean(state.meta && state.meta.privacyMode);
    const isFoyer = typeof window.pfFoyerIsActive === 'function' && window.pfFoyerIsActive();
    const who = isFoyer
      ? ((state.meta && state.meta.profilNom) || 'votre foyer')
      : ((state.meta && state.meta.prenom) || (state.meta && state.meta.profilNom) || 'cher investisseur');

    const now = new Date();
    const monthLabel = now.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    const segments = [];

    segments.push({
      title: 'Introduction',
      text: isFoyer
        ? `Bonjour ! Voici votre briefing audio PatriFlow pour ${who}, en ${monthLabel}.`
        : `Bonjour ${who} ! Voici votre briefing patrimonial PatriFlow pour ${monthLabel}.`
    });

    try {
      const pStats = typeof getPatrimoineStats === 'function' ? getPatrimoineStats() : null;
      const immoStats = typeof getImmobilierStats === 'function' ? getImmobilierStats() : null;
      if (pStats) {
        const fin = Number(pStats.totalActuel || 0);
        const immoVal = immoStats ? Number(immoStats.partValeurTotal || 0) : 0;
        const immoDette = immoStats ? Number(immoStats.partDetteTotal || 0) : 0;
        const net = fin + immoVal - immoDette;

        let evoTxt = '';
        if (Array.isArray(state.historiquePatrimoine) && state.historiquePatrimoine.length >= 2) {
          const last = state.historiquePatrimoine[state.historiquePatrimoine.length - 1];
          const prev = state.historiquePatrimoine[state.historiquePatrimoine.length - 2];
          if (last && prev && prev.total > 0) {
            const diff = last.total - prev.total;
            const pct = ((diff / prev.total) * 100).toFixed(1).replace('.', ',');
            if (Math.abs(diff) >= 1) {
              evoTxt = isPrivate
                ? ` Votre patrimoine financier évolue de ${diff >= 0 ? 'plus' : 'moins'} ${pct.replace('-', '')} pour cent depuis le relevé précédent.`
                : ` C'est une variation de ${diff >= 0 ? 'plus' : 'moins'} ${fmtVocalEur(Math.abs(diff))}, soit ${pct.replace('-', '')} pour cent par rapport au relevé précédent.`;
            }
          }
        }

        if (isPrivate) {
          segments.push({
            title: 'Patrimoine (Mode discret)',
            text: `Le mode confidentialité est activé, les montants en euros sont donc masqués.${evoTxt || ' Votre patrimoine est suivi et à jour.'}`
          });
        } else {
          segments.push({
            title: 'Patrimoine net',
            text: `Votre patrimoine net s'élève à ${fmtVocalEur(net)}, dont ${fmtVocalEur(fin)} en actifs financiers${immoVal > 0 ? ` et ${fmtVocalEur(immoVal - immoDette)} d'immobilier net` : ''}.${evoTxt}`
          });
        }
      }
    } catch (e) {}

    if (!isFoyer && typeof getBudgetStats === 'function') {
      try {
        const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : new Date().toISOString().slice(0, 7);
        const b = getBudgetStats(mStr);
        if (b && (b.revenus > 0 || b.depenses > 0 || b.totalDepensesAttendues > 0)) {
          const txEp = Math.round(b.tauxEpargneReel || b.tauxEpargneEnCours || 0);
          if (isPrivate) {
            const pctDep = b.totalDepensesAttendues > 0 ? Math.round((b.depenses / b.totalDepensesAttendues) * 100) : 0;
            segments.push({
              title: 'Budget du mois',
              text: `Côté budget, vous avez consommé ${pctDep} pour cent de vos dépenses prévues ce mois-ci, avec un taux d'épargne de ${txEp} pour cent.`
            });
          } else {
            const finMois = Number(b.soldePrevisionnelFinMois || 0);
            segments.push({
              title: 'Budget du mois',
              text: `Sur votre budget du mois, vous avez encaissé ${fmtVocalEur(b.revenus)}, dépensé ${fmtVocalEur(b.depenses)}, et épargné ${fmtVocalEur(b.epargne)}, soit un taux d'épargne de ${txEp} pour cent. Votre solde prévisionnel en fin de mois est estimé à ${finMois >= 0 ? fmtVocalEur(finMois) : 'moins ' + fmtVocalEur(Math.abs(finMois))}.`
            });
          }

          const alertCats = [];
          if (b.depensesParCategorie && state.budget && state.budget.plafondsDepenses) {
            Object.entries(b.depensesParCategorie).forEach(([cat, val]) => {
              const plaf = Number(state.budget.plafondsDepenses[cat] || 0);
              if (plaf > 0 && val / plaf >= 0.85) {
                alertCats.push(`${cat} à ${Math.round((val / plaf) * 100)} pour cent`);
              }
            });
          }
          if (alertCats.length > 0) {
            segments.push({
              title: 'Alertes plafonds',
              text: `Point de vigilance sur vos plafonds mensuels : ${alertCats.slice(0, 2).join(', et ')}.`
            });
          }
        }
      } catch (e) {}
    }

    try {
      const pStats = typeof getPatrimoineStats === 'function' ? getPatrimoineStats() : null;
      const immoStats = typeof getImmobilierStats === 'function' ? getImmobilierStats() : null;
      const annualFin = pStats ? Number(pStats.investedExpectedAnnualGain || pStats.globalExpectedAnnualGain || 0) : 0;
      const monthlyImmo = immoStats ? Number(immoStats.partCashFlowMensuel || 0) : 0;
      const passiveMonth = (annualFin / 12) + Math.max(0, monthlyImmo);

      if (!isPrivate && passiveMonth >= 10) {
        segments.push({
          title: 'Revenus passifs',
          text: `Vos placements et biens génèrent l'équivalent d'environ ${fmtVocalEur(passiveMonth)} de revenus passifs par mois.`
        });
      }

      const milestones = [];
      if (state.patrimoine) {
        Object.entries(state.patrimoine).forEach(([k, poche]) => {
          if (!poche || !poche.dateOuverture) return;
          const d = new Date(poche.dateOuverture);
          if (isNaN(d.getTime())) return;
          const years = (Date.now() - d.getTime()) / (365.25 * 86400000);
          const nm = (poche.nom || k).toLowerCase();
          if (nm.includes('pea') && years < 5) {
            const rem = Math.max(1, Math.ceil((5 - years) * 12));
            if (rem <= 18) milestones.push(`votre ${poche.nom} atteindra sa maturité fiscale de 5 ans dans ${rem} mois`);
          } else if ((nm.includes('assurance') || nm.includes('av')) && years < 8) {
            const rem = Math.max(1, Math.ceil((8 - years) * 12));
            if (rem <= 18) milestones.push(`votre ${poche.nom} atteindra ses 8 ans dans ${rem} mois`);
          }
        });
      }
      if (milestones.length > 0) {
        segments.push({
          title: 'Jalons fiscaux',
          text: `Côté fiscalité, bonne nouvelle : ${milestones[0]}.`
        });
      }
    } catch (e) {}

    segments.push({
      title: 'Conclusion',
      text: `C'était votre point PatriFlow. Bonne journée et bons investissements !`
    });

    return segments;
  }

  function ensureBriefingHud() {
    let hud = document.getElementById('pf-audio-briefing-hud');
    if (hud) return hud;
    hud = document.createElement('div');
    hud.id = 'pf-audio-briefing-hud';
    hud.className = 'pf-audio-hud hidden';
    hud.innerHTML = `
      <div class="pf-audio-eq" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
      <div class="min-w-0 flex-1">
        <div class="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">Briefing Audio</div>
        <div id="pf-audio-hud-step" class="text-xs font-bold text-white truncate">Lecture en cours…</div>
      </div>
      <button type="button" id="pf-audio-hud-pause" onclick="window.pfAudioBriefingPauseResume()" class="pf-audio-hud-btn" title="Pause / Reprendre" aria-label="Pause ou reprendre">⏸</button>
      <button type="button" onclick="window.pfAudioBriefingStop()" class="pf-audio-hud-btn pf-audio-hud-stop" title="Arrêter" aria-label="Arrêter">✕</button>
    `;
    document.body.appendChild(hud);
    return hud;
  }

  function updateBriefingButtonsUI() {
    ['minimal-briefing-btn', 'btn-audio-briefing'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.classList.toggle('pf-briefing-playing', briefingActive);
        el.setAttribute('aria-pressed', briefingActive ? 'true' : 'false');
      }
    });
    const hud = document.getElementById('pf-audio-briefing-hud');
    if (hud) {
      hud.classList.toggle('hidden', !briefingActive);
      hud.classList.toggle('is-paused', briefingPaused);
    }
    const pauseBtn = document.getElementById('pf-audio-hud-pause');
    if (pauseBtn) pauseBtn.textContent = briefingPaused ? '▶' : '⏸';
  }

  function speakNextSegment() {
    if (!briefingActive || briefingIndex >= briefingQueue.length) {
      window.pfAudioBriefingStop();
      return;
    }
    const seg = briefingQueue[briefingIndex];
    const stepEl = document.getElementById('pf-audio-hud-step');
    if (stepEl) stepEl.textContent = `${briefingIndex + 1}/${briefingQueue.length} · ${seg.title}`;

    const utter = new SpeechSynthesisUtterance(seg.text);
    utter.lang = 'fr-FR';
    utter.rate = 1.03;
    utter.pitch = 1.0;
    const v = pickFrenchVoice();
    if (v) utter.voice = v;

    utter.onend = function () {
      if (!briefingActive) return;
      briefingIndex++;
      speakNextSegment();
    };
    utter.onerror = function () {
      window.pfAudioBriefingStop();
    };
    window.speechSynthesis.speak(utter);
  }

  window.pfAudioBriefingStop = function () {
    briefingActive = false;
    briefingPaused = false;
    briefingQueue = [];
    briefingIndex = 0;
    try {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (e) {}
    updateBriefingButtonsUI();
  };

  window.pfAudioBriefingPauseResume = function () {
    if (!briefingActive || !window.speechSynthesis) return;
    if (briefingPaused) {
      window.speechSynthesis.resume();
      briefingPaused = false;
    } else {
      window.speechSynthesis.pause();
      briefingPaused = true;
    }
    updateBriefingButtonsUI();
  };

  window.pfAudioBriefingToggle = function () {
    if (!('speechSynthesis' in window)) {
      if (typeof showToast === 'function') {
        showToast('🎧 La synthèse vocale n\'est pas disponible sur ce navigateur.', 'info');
      }
      return;
    }
    if (briefingActive) {
      window.pfAudioBriefingStop();
      return;
    }
    try { window.speechSynthesis.cancel(); } catch (e) {}
    briefingQueue = buildAudioBriefingSegments();
    if (!briefingQueue.length) return;
    briefingIndex = 0;
    briefingActive = true;
    briefingPaused = false;
    ensureBriefingHud();
    updateBriefingButtonsUI();
    speakNextSegment();
  };

  // ==========================================================================
  // C. BARRE DE NAVIGATION MOBILE « OPAQUE-GLASS » (v16.0.3 · 100 % CSS)
  // ==========================================================================
  window.pfUpdateGlassyNav = function () {
    const nav = document.getElementById('mobile-bottom-nav');
    if (nav) nav.classList.add('pf-glassy-nav');
  };

  function updateMobileNavScrollChevrons() {
    const nav = document.getElementById('mobile-bottom-nav');
    if (!nav) return;
    const scroller = nav.querySelector('div');
    const btnL = document.getElementById('pf-nav-scroll-left');
    const btnR = document.getElementById('pf-nav-scroll-right');
    if (!scroller || !btnL || !btnR) return;
    const isMin = document.documentElement.classList.contains('minimal-mode');
    const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    if (isMin || maxScroll < 8) {
      btnL.classList.add('hidden');
      btnR.classList.add('hidden');
      return;
    }
    btnL.classList.toggle('hidden', scroller.scrollLeft <= 6);
    btnR.classList.toggle('hidden', scroller.scrollLeft >= maxScroll - 6);
  }

  function initGlassyNav() {
    const nav = document.getElementById('mobile-bottom-nav');
    if (!nav) return;
    nav.classList.add('pf-glassy-nav');
    const oldSvg = document.getElementById('pf-glassy-notch-svg');
    if (oldSvg) oldSvg.remove();
    const oldBar = document.getElementById('pf-glassy-home-bar');
    if (oldBar) oldBar.remove();

    const scroller = nav.querySelector('div');
    if (scroller && !document.getElementById('pf-nav-scroll-right')) {
      const btnL = document.createElement('button');
      btnL.id = 'pf-nav-scroll-left';
      btnL.type = 'button';
      btnL.className = 'pf-nav-chevron pf-nav-chevron-left hidden';
      btnL.setAttribute('aria-label', 'Voir les onglets précédents');
      btnL.innerHTML = '‹';
      btnL.onclick = () => {
        scroller.scrollTo({ left: 0, behavior: 'smooth' });
      };

      const btnR = document.createElement('button');
      btnR.id = 'pf-nav-scroll-right';
      btnR.type = 'button';
      btnR.className = 'pf-nav-chevron pf-nav-chevron-right hidden';
      btnR.setAttribute('aria-label', 'Voir Immo et Fiscalité');
      btnR.innerHTML = '›';
      btnR.onclick = () => {
        scroller.scrollTo({ left: scroller.scrollWidth, behavior: 'smooth' });
      };

      nav.appendChild(btnL);
      nav.appendChild(btnR);

      scroller.addEventListener('scroll', updateMobileNavScrollChevrons, { passive: true });
      window.addEventListener('resize', updateMobileNavScrollChevrons);
      const mo = new MutationObserver(() => setTimeout(updateMobileNavScrollChevrons, 60));
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      setTimeout(updateMobileNavScrollChevrons, 120);
      setTimeout(updateMobileNavScrollChevrons, 480);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGlassyNav);
  } else {
    initGlassyNav();
  }
})();
