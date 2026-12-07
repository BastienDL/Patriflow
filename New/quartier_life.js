/* ============================================================================
 * PatriFlow v10.5.0 — Mon Quartier Patrimonial : Vie, Rondeurs, Trafic & Son 3D
 * - Personnages & Chien tout en rondeur (style Sims / Animal Crossing lissé)
 * - Avatar complet : Genre (Homme / Femme), Silhouette, Tenue (Pantalon/Short/
 *   Robe), 7 coiffures volumineuses, Barbe optionnelle, Teint & Couleurs
 * - Trafic autonome vivant : voitures sur la boucle côtière (roues qui tournent),
 *   bateaux/yachts dans la baie et hélicoptère en vol panoramique + bouton Garer
 * - Ambiance sonore 3D Web Audio API (0 Mo MP3) : ressac des vagues, pas,
 *   moteurs modulés selon la vitesse (électrique/sport/bateau/hélico) & voix PNJ
 * - Mode Balade 3e personne (PC & Joystick mobile), Mariage, Enfants & Chien
 * ============================================================================ */

(function () {
  'use strict';

  const GIFT_COST_PE = 1500;
  const RING_COST_PE = 15000;
  const DOG_COST_PE = 2500;
  const CAT_COST_PE = 2000;
  const MAX_PETS = 5;
  const MAX_CHILDREN = 3;

  const SKIN_TONES = [
    { id: 'clair', label: 'Clair', hex: 0xFCD5B5, css: '#FCD5B5' },
    { id: 'dore', label: 'Doré', hex: 0xE8B48A, css: '#E8B48A' },
    { id: 'hale', label: 'Hâlé', hex: 0xC68652, css: '#C68652' },
    { id: 'brun', label: 'Brun', hex: 0x8D5524, css: '#8D5524' },
    { id: 'ebene', label: 'Ébène', hex: 0x5C3820, css: '#5C3820' }
  ];

  const HAIR_COLORS = [
    { id: 'noir', hex: 0x1E293B, css: '#1E293B' },
    { id: 'chatain', hex: 0x6B4226, css: '#6B4226' },
    { id: 'blond', hex: 0xEAB308, css: '#EAB308' },
    { id: 'roux', hex: 0xC2410C, css: '#C2410C' },
    { id: 'argent', hex: 0xCBD5E1, css: '#CBD5E1' },
    { id: 'rose', hex: 0xEC4899, css: '#EC4899' }
  ];

  const OUTFIT_COLORS = [
    { id: 'bleu', hex: 0x2563EB, css: '#2563EB' },
    { id: 'emeraude', hex: 0x10B981, css: '#10B981' },
    { id: 'corail', hex: 0xF43F5E, css: '#F43F5E' },
    { id: 'violet', hex: 0x7C3AED, css: '#7C3AED' },
    { id: 'ambre', hex: 0xF59E0B, css: '#F59E0B' },
    { id: 'ivoire', hex: 0xF8FAFC, css: '#E2E8F0' }
  ];

  const BOTTOM_COLORS = [
    { id: 'noir', label: 'Noir', hex: 0x1E293B, css: '#1E293B' },
    { id: 'jean', label: 'Jean', hex: 0x1D4ED8, css: '#1D4ED8' },
    { id: 'beige', label: 'Beige', hex: 0xD6C29F, css: '#D6C29F' },
    { id: 'blanc', label: 'Blanc', hex: 0xF1F5F9, css: '#F1F5F9' },
    { id: 'kaki', label: 'Kaki', hex: 0x4D7C0F, css: '#4D7C0F' },
    { id: 'bordeaux', label: 'Bordeaux', hex: 0x881337, css: '#881337' },
    { id: 'gris', label: 'Gris', hex: 0x64748B, css: '#64748B' }
  ];

  const SHOE_COLORS = [
    { id: 'noir', label: 'Noir', hex: 0x1E293B, css: '#1E293B' },
    { id: 'blanc', label: 'Blanc', hex: 0xF8FAFC, css: '#F8FAFC' },
    { id: 'rouge', label: 'Rouge', hex: 0xDC2626, css: '#DC2626' },
    { id: 'bleu', label: 'Bleu', hex: 0x2563EB, css: '#2563EB' },
    { id: 'or', label: 'Doré', hex: 0xF59E0B, css: '#F59E0B' },
    { id: 'rose', label: 'Rose', hex: 0xEC4899, css: '#EC4899' }
  ];

  const EYE_COLORS = [
    { id: 'noir', label: 'Noir', hex: 0x0F172A, css: '#0F172A' },
    { id: 'bleu', label: 'Bleu', hex: 0x0284C7, css: '#0284C7' },
    { id: 'vert', label: 'Vert', hex: 0x15803D, css: '#15803D' },
    { id: 'noisette', label: 'Noisette', hex: 0x92400E, css: '#92400E' },
    { id: 'violet', label: 'Violet', hex: 0x7C3AED, css: '#7C3AED' }
  ];

  const HAIR_STYLES = [
    { id: 'court', label: 'Courts' },
    { id: 'milong', label: 'Mi-longs' },
    { id: 'carre', label: 'Carré' },
    { id: 'long', label: 'Longs' },
    { id: 'queue', label: 'Queue' },
    { id: 'boucle', label: 'Bouclés' },
    { id: 'chignon', label: 'Chignon' },
    { id: 'crete', label: 'Crête' },
    { id: 'rase', label: 'Rasé' },
    { id: 'casquette', label: 'Casquette' }
  ];

  const OUTFIT_STYLES = [
    { id: 'pantalon', label: 'Pantalon' },
    { id: 'short', label: 'Short' },
    { id: 'robe', label: 'Robe / Jupe' }
  ];

  const TOP_STYLES = [
    { id: 'tshirt', label: 'T-shirt' },
    { id: 'mariniere', label: 'Marinière' },
    { id: 'veste', label: 'Veste' },
    { id: 'sweat', label: 'Sweat' },
    { id: 'costume', label: 'Costume' }
  ];

  const HAT_STYLES = [
    { id: 'none', label: 'Aucun' },
    { id: 'casquette', label: '🧢 Casquette' },
    { id: 'paille', label: '👒 Paille' },
    { id: 'bonnet', label: '🧶 Bonnet' },
    { id: 'bob', label: '🪣 Bob' },
    { id: 'couronne', label: '👑 Couronne' }
  ];

  const GLASSES_STYLES = [
    { id: 'none', label: 'Aucunes' },
    { id: 'classique', label: '👓 Rondes' },
    { id: 'soleil', label: '🕶️ Soleil' },
    { id: 'or', label: '✨ Dorées' }
  ];

  const BACK_ITEMS = [
    { id: 'none', label: 'Aucun' },
    { id: 'sac', label: '🎒 Sac à dos' },
    { id: 'cape', label: '🦸 Cape' },
    { id: 'ailes', label: '🪽 Ailes d’or' }
  ];

  const BEARD_STYLES = [
    { id: 'none', label: 'Aucune' },
    { id: 'barbe', label: 'Barbe' },
    { id: 'moustache', label: 'Moustache' }
  ];

  const DOG_COATS = [
    { id: 'golden', label: 'Golden', hex: 0xEAB308, css: '#EAB308' },
    { id: 'caramel', label: 'Caramel', hex: 0xB45309, css: '#B45309' },
    { id: 'husky', label: 'Husky', hex: 0x94A3B8, css: '#94A3B8' },
    { id: 'noir', label: 'Noir', hex: 0x1E293B, css: '#1E293B' }
  ];

  const CAT_COATS = [
    { id: 'roux', label: 'Roux', hex: 0xEA580C, css: '#EA580C' },
    { id: 'siamois', label: 'Siamois', hex: 0xE7D5B8, css: '#E7D5B8' },
    { id: 'noir', label: 'Noir', hex: 0x1E293B, css: '#1E293B' },
    { id: 'gris', label: 'Gris-Blanc', hex: 0xCBD5E1, css: '#CBD5E1' }
  ];

  const NPC_ROSTER = [
    { id: 'lea', name: 'Léa', gender: 'femme', silhouette: 'slim', outfitStyle: 'robe', skin: 0xFCD5B5, hair: 'long', hairColor: 0x6B4226, top: 0xEC4899, bottom: 0x1E293B, bio: 'Architecte côtière · Adore les couchers de soleil sur la marina.', quote: "Quelle belle vue sur la baie aujourd'hui !" },
    { id: 'lucas', name: 'Lucas', gender: 'homme', silhouette: 'classic', outfitStyle: 'pantalon', beard: true, skin: 0xE8B48A, hair: 'court', hairColor: 0x1E293B, top: 0x0EA5E9, bottom: 0x334155, bio: 'Skipper amateur · Rêve de faire le tour de la Méditerranée.', quote: "Le vent est parfait pour sortir un voilier !" },
    { id: 'chloe', name: 'Chloé', gender: 'femme', silhouette: 'slim', outfitStyle: 'robe', skin: 0xFCD5B5, hair: 'chignon', hairColor: 0xEAB308, top: 0x10B981, bottom: 0x475569, bio: 'Barista sur la promenade · Toujours un café chaud à la main.', quote: "Ton quartier prend vraiment vie, bravo !" },
    { id: 'theo', name: 'Théo', gender: 'homme', silhouette: 'classic', outfitStyle: 'short', beard: false, skin: 0xC68652, hair: 'boucle', hairColor: 0x1E293B, top: 0xF59E0B, bottom: 0x1E293B, bio: 'Investisseur zen · Collectionneur de belles mécaniques.', quote: "La régularité paie toujours, regarde ce quartier !" },
    { id: 'emma', name: 'Emma', gender: 'femme', silhouette: 'slim', outfitStyle: 'short', skin: 0xE8B48A, hair: 'queue', hairColor: 0xC2410C, top: 0x8B5CF6, bottom: 0x334155, bio: 'Paysagiste · Rêve d’un grand parc arboré face à la mer.', quote: "J'adore me promener le long des palmiers." },
    { id: 'nathan', name: 'Nathan', gender: 'homme', silhouette: 'classic', outfitStyle: 'short', beard: true, skin: 0x8D5524, hair: 'casquette', hairColor: 0x1E293B, top: 0x2563EB, bottom: 0x0F172A, bio: 'Coach de tennis · Prêt pour un match sur le Cap Privé.', quote: "Un petit set sur le court quand tu veux !" },
    { id: 'sofia', name: 'Sofia', gender: 'femme', silhouette: 'slim', outfitStyle: 'robe', skin: 0xC68652, hair: 'carre', hairColor: 0x6B4226, top: 0xF43F5E, bottom: 0xF8FAFC, bio: 'Photographe · Immortalise les monuments de la côte.', quote: "Tes trophées patrimoniaux brillent de loin !" },
    { id: 'hugo', name: 'Hugo', gender: 'homme', silhouette: 'classic', outfitStyle: 'pantalon', beard: false, skin: 0xFCD5B5, hair: 'court', hairColor: 0xEAB308, top: 0x14B8A6, bottom: 0x1E293B, bio: 'Pilote passionné · Guette l’arrivée d’un héliport sur le Cap.', quote: "Vue panoramique garantie depuis les Hauteurs !" }
  ];

  const VEHICLE_SPECS = {
    scooter: { kind: 'car', speed: 11.5, cruiseSpeed: 5.8, turn: 3.1, label: '🛵 Conduire le Scooter rétro', engineType: 'scooter' },
    moto: { kind: 'car', speed: 22.0, cruiseSpeed: 9.6, turn: 3.2, label: '🏍️ Piloter la Moto sportive', sporty: true, engineType: 'sport' },
    citadine: { kind: 'car', speed: 12.5, cruiseSpeed: 6.2, turn: 2.6, label: 'Conduire la Citadine', engineType: 'city' },
    suv_elec: { kind: 'car', speed: 15.0, cruiseSpeed: 7.0, turn: 2.5, label: 'Conduire le SUV électrique', engineType: 'electric' },
    sportive_911: { kind: 'car', speed: 20.5, cruiseSpeed: 9.0, turn: 2.8, label: 'Conduire la Sportive 911', engineType: 'sport' },
    kart_course: { kind: 'car', speed: 21.5, cruiseSpeed: 11.2, turn: 3.6, label: '🏁 Piloter le Kart de course', sporty: true, engineType: 'sport' },
    van_camper: { kind: 'car', speed: 14.0, cruiseSpeed: 6.5, turn: 2.4, label: '🚐 Conduire le Van aménagé', engineType: 'city' },
    suv_luxe: { kind: 'car', speed: 17.5, cruiseSpeed: 7.8, turn: 2.5, label: '🚘 Conduire le 4x4 de luxe', engineType: 'city' },
    supercar_ferrari: { kind: 'car', speed: 25.0, cruiseSpeed: 10.5, turn: 3.0, label: 'Conduire la Supercar Ferrari', sporty: true, engineType: 'supercar' },
    hypercar_f1: { kind: 'car', speed: 31.0, cruiseSpeed: 14.5, turn: 3.3, label: '⚡ Piloter l’Hypercar Grand Prix', sporty: true, engineType: 'supercar' },
    bateau_moteur: { kind: 'boat', speed: 14.5, cruiseSpeed: 4.8, turn: 2.1, label: 'Naviguer en Bateau à moteur', engineType: 'boat' },
    voilier: { kind: 'boat', speed: 11.5, cruiseSpeed: 3.4, turn: 1.7, label: 'Naviguer en Voilier', engineType: 'sail' },
    hors_bord_sport: { kind: 'boat', speed: 19.5, cruiseSpeed: 6.8, turn: 2.6, label: '🚤 Piloter le Hors-bord Offshore', engineType: 'boat' },
    house_boat: { kind: 'boat', speed: 10.5, cruiseSpeed: 2.9, turn: 1.6, label: '⛵ Naviguer en Villa Flottante', engineType: 'boat' },
    yacht: { kind: 'boat', speed: 13.0, cruiseSpeed: 3.0, turn: 1.4, label: 'Prendre la barre du Yacht', engineType: 'boat' },
    mega_yacht: { kind: 'boat', speed: 12.0, cruiseSpeed: 2.6, turn: 1.2, label: '🚢 Prendre la barre du Méga-Yacht', engineType: 'boat' },
    helicoptere: { kind: 'heli', speed: 22.0, cruiseSpeed: 7.5, turn: 2.2, label: "Piloter l'Hélicoptère", engineType: 'heli' },
    jet_prive: { kind: 'jet', speed: 34.0, cruiseSpeed: 13.5, turn: 1.8, label: '✈️ Décoller en Jet Privé', engineType: 'jet' },
    grande_roue: { kind: 'ferris', speed: 0, cruiseSpeed: 0, turn: 0, label: '🎡 Monter dans la Grande Roue', engineType: 'ferris' },
    montagne_russe: { kind: 'coaster', speed: 0, cruiseSpeed: 0, turn: 0, label: '🎢 Embarquer dans le Grand Huit', engineType: 'coaster' }
  };

  const FAMILY_HOUSING_IDS = ['maison', 'immeuble', 'villa', 'manoir', 'tour', 'gratte_ciel', 'studio_moderne'];

  // Circuit routier fermé lisse (Cœur côtier : boucle Avenue Sud -> Rue Est -> Avenue Nord -> Rue Ouest)
  const ROAD_WAYPOINTS = [
    { x: -21.5, z: 9.4 },
    { x: 21.5, z: 9.4 },
    { x: 24.0, z: 7.2 },
    { x: 24.0, z: -10.2 },
    { x: 21.5, z: -12.6 },
    { x: -21.5, z: -12.6 },
    { x: -24.0, z: -10.2 },
    { x: -24.0, z: 7.2 }
  ];

  // ==========================================================================
  // 1. MOTEUR SONORE 3D (WEB AUDIO API — 0 MO MP3)
  // ==========================================================================
  const soundEngine = {
    ctx: null,
    enabled: true,
    activeInView: false,
    oceanGain: null,
    oceanNode: null,
    oceanLfo: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    engineKind: null,
    stepTimer: 0
  };

  function isGlobalSoundAllowed() {
    if (!soundEngine.enabled) return false;
    if (typeof state !== 'undefined' && state && state.meta && state.meta.soundEnabled === false) return false;
    return true;
  }

  function ensureAudioCtx() {
    if (!isGlobalSoundAllowed()) return null;
    try {
      if (!soundEngine.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        soundEngine.ctx = new AC();
      }
      if (soundEngine.ctx.state === 'suspended') {
        soundEngine.ctx.resume().catch(() => {});
      }
      return soundEngine.ctx;
    } catch (e) {
      return null;
    }
  }

  function startOceanAmbience() {
    if (!isGlobalSoundAllowed() || !soundEngine.activeInView) return;
    if (soundEngine.oceanNode) {
      if (soundEngine.oceanGain && soundEngine.ctx) {
        soundEngine.oceanGain.gain.setTargetAtTime(0.055, soundEngine.ctx.currentTime, 0.35);
      }
      return;
    }
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    try {
      // Bruit rose filtré passe-bas + LFO lent pour un vrai ressac doux
      const bufLen = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufLen; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2) * 1.4;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 390;

      const waveGain = ctx.createGain();
      waveGain.gain.value = 0.055;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.14; // vague lente toutes les ~7s
      const lfoAmp = ctx.createGain();
      lfoAmp.gain.value = 180;
      lfo.connect(lfoAmp);
      lfoAmp.connect(filter.frequency);

      src.connect(filter);
      filter.connect(waveGain);
      waveGain.connect(ctx.destination);
      src.start();
      lfo.start();

      soundEngine.oceanNode = src;
      soundEngine.oceanLfo = lfo;
      soundEngine.oceanGain = waveGain;
    } catch (e) {}
  }

  function stopOceanAmbience() {
    if (soundEngine.oceanGain && soundEngine.ctx) {
      try {
        soundEngine.oceanGain.gain.setTargetAtTime(0.0001, soundEngine.ctx.currentTime, 0.25);
      } catch (e) {}
    }
  }

  function updateVehicleEngineSound(engineType, throttleMag) {
    if (!isGlobalSoundAllowed() || !soundEngine.activeInView || !engineType) {
      stopVehicleEngineSound();
      return;
    }
    const ctx = ensureAudioCtx();
    if (!ctx) return;

    if (!soundEngine.engineOsc || soundEngine.engineKind !== engineType) {
      stopVehicleEngineSound();
      try {
        const osc = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filt = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        if (engineType === 'electric') {
          osc.type = 'sine';
          osc2.type = 'triangle';
          filt.type = 'lowpass';
          filt.frequency.value = 650;
        } else if (engineType === 'supercar' || engineType === 'sport') {
          osc.type = 'sawtooth';
          osc2.type = 'triangle';
          filt.type = 'lowpass';
          filt.frequency.value = 340;
        } else if (engineType === 'jet') {
          osc.type = 'sawtooth';
          osc2.type = 'sine';
          filt.type = 'bandpass';
          filt.frequency.value = 520;
        } else if (engineType === 'scooter') {
          osc.type = 'triangle';
          osc2.type = 'sawtooth';
          filt.type = 'lowpass';
          filt.frequency.value = 420;
        } else if (engineType === 'heli') {
          osc.type = 'triangle';
          osc2.type = 'sine';
          filt.type = 'lowpass';
          filt.frequency.value = 220;
        } else {
          osc.type = 'triangle';
          osc2.type = 'sine';
          filt.type = 'lowpass';
          filt.frequency.value = 280;
        }

        gain.gain.value = 0.001;
        osc.connect(filt);
        osc2.connect(filt);
        filt.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc2.start();

        soundEngine.engineOsc = osc;
        soundEngine.engineOsc2 = osc2;
        soundEngine.engineGain = gain;
        soundEngine.engineKind = engineType;
      } catch (e) {
        return;
      }
    }

    const now = ctx.currentTime;
    const m = Math.max(0, Math.min(1, throttleMag || 0));
    if (engineType === 'electric') {
      soundEngine.engineOsc.frequency.setTargetAtTime(140 + m * 260, now, 0.08);
      soundEngine.engineOsc2.frequency.setTargetAtTime(280 + m * 420, now, 0.08);
      soundEngine.engineGain.gain.setTargetAtTime(0.015 + m * 0.028, now, 0.08);
    } else if (engineType === 'supercar') {
      soundEngine.engineOsc.frequency.setTargetAtTime(72 + m * 145, now, 0.07);
      soundEngine.engineOsc2.frequency.setTargetAtTime(144 + m * 290, now, 0.07);
      soundEngine.engineGain.gain.setTargetAtTime(0.028 + m * 0.036, now, 0.08);
    } else if (engineType === 'sport') {
      soundEngine.engineOsc.frequency.setTargetAtTime(64 + m * 115, now, 0.08);
      soundEngine.engineOsc2.frequency.setTargetAtTime(128 + m * 220, now, 0.08);
      soundEngine.engineGain.gain.setTargetAtTime(0.024 + m * 0.032, now, 0.08);
    } else if (engineType === 'heli') {
      const pulse = 0.022 + 0.018 * Math.abs(Math.sin(now * 26));
      soundEngine.engineOsc.frequency.setTargetAtTime(52 + m * 24, now, 0.1);
      soundEngine.engineOsc2.frequency.setTargetAtTime(104 + m * 40, now, 0.1);
      soundEngine.engineGain.gain.setTargetAtTime(pulse, now, 0.05);
    } else if (engineType === 'boat' || engineType === 'sail') {
      soundEngine.engineOsc.frequency.setTargetAtTime(55 + m * 65, now, 0.1);
      soundEngine.engineOsc2.frequency.setTargetAtTime(110 + m * 95, now, 0.1);
      soundEngine.engineGain.gain.setTargetAtTime(engineType === 'sail' ? (0.008 + m * 0.014) : (0.018 + m * 0.026), now, 0.1);
    } else if (engineType === 'jet') {
      soundEngine.engineOsc.frequency.setTargetAtTime(160 + m * 240, now, 0.12);
      soundEngine.engineOsc2.frequency.setTargetAtTime(320 + m * 360, now, 0.12);
      soundEngine.engineGain.gain.setTargetAtTime(0.020 + m * 0.025, now, 0.10);
    } else if (engineType === 'scooter') {
      soundEngine.engineOsc.frequency.setTargetAtTime(110 + m * 125, now, 0.08);
      soundEngine.engineOsc2.frequency.setTargetAtTime(220 + m * 210, now, 0.08);
      soundEngine.engineGain.gain.setTargetAtTime(0.016 + m * 0.020, now, 0.08);
    } else if (engineType === 'coaster') {
      const click = 0.018 + 0.014 * Math.abs(Math.sin(now * 19));
      soundEngine.engineOsc.frequency.setTargetAtTime(95 + Math.abs(Math.sin(now * 1.4)) * 90, now, 0.08);
      soundEngine.engineOsc2.frequency.setTargetAtTime(190 + Math.abs(Math.cos(now * 1.4)) * 120, now, 0.08);
      soundEngine.engineGain.gain.setTargetAtTime(click, now, 0.06);
    } else if (engineType === 'ferris') {
      soundEngine.engineOsc.frequency.setTargetAtTime(196 + Math.sin(now * 0.7) * 18, now, 0.15);
      soundEngine.engineOsc2.frequency.setTargetAtTime(293.66, now, 0.15);
      soundEngine.engineGain.gain.setTargetAtTime(0.010, now, 0.12);
    } else {
      soundEngine.engineOsc.frequency.setTargetAtTime(58 + m * 78, now, 0.08);
      soundEngine.engineOsc2.frequency.setTargetAtTime(116 + m * 145, now, 0.08);
      soundEngine.engineGain.gain.setTargetAtTime(0.018 + m * 0.024, now, 0.08);
    }
  }

  function stopVehicleEngineSound() {
    try {
      if (soundEngine.engineOsc) { soundEngine.engineOsc.stop(); soundEngine.engineOsc.disconnect(); }
      if (soundEngine.engineOsc2) { soundEngine.engineOsc2.stop(); soundEngine.engineOsc2.disconnect(); }
      if (soundEngine.engineGain) { soundEngine.engineGain.disconnect(); }
    } catch (e) {}
    soundEngine.engineOsc = null;
    soundEngine.engineOsc2 = null;
    soundEngine.engineGain = null;
    soundEngine.engineKind = null;
  }

  function playFootstepFX() {
    if (!isGlobalSoundAllowed()) return;
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(135 + Math.random() * 35, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.045);
      g.gain.setValueAtTime(0.028, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch (e) {}
  }

  function playNpcVoiceChirp(isFemale) {
    if (!isGlobalSoundAllowed()) return;
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    try {
      const base = isFemale ? 460 : 280;
      [0, 0.075, 0.15].forEach((off, idx) => {
        const now = ctx.currentTime + off;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const f = base * (1 + idx * 0.12 + Math.random() * 0.08);
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 1.15, now + 0.06);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.055, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.075);
      });
    } catch (e) {}
  }

  function playWeddingBellsFX() {
    if (!isGlobalSoundAllowed()) return;
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    try {
      const notes = [
        [523.25, 0.00, 0.45],
        [659.25, 0.22, 0.45],
        [783.99, 0.44, 0.55],
        [1046.50, 0.72, 0.90],
        [783.99, 1.05, 0.45],
        [1046.50, 1.30, 1.15]
      ];
      notes.forEach(([freq, offset, dur]) => {
        const now = ctx.currentTime + offset;
        const osc = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc2.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc2.frequency.setValueAtTime(freq * 2, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc2.start(now);
        osc.stop(now + dur + 0.05);
        osc2.stop(now + dur + 0.05);
      });
    } catch (e) {}
  }

  function playDivorceFX() {
    if (!isGlobalSoundAllowed()) return;
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    try {
      const notes = [[392.0, 0.0, 0.35], [349.23, 0.25, 0.35], [311.13, 0.50, 0.45], [261.63, 0.80, 0.90]];
      notes.forEach(([freq, off, dur]) => {
        const now = ctx.currentTime + off;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 520;
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.055, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(filt);
        filt.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.05);
      });
    } catch (e) {}
  }

  // ==========================================================================
  // 2. ÉTAT RUNTIME MODE BALADE, TRAFIC AUTONOME, PNJ & PARTICULES
  // ==========================================================================
  const lifeRuntime = {
    mode: 'architect',
    trafficEnabled: true,
    playerGroup: null,
    playerPos: { x: 2.8, y: 0.25, z: 11.4 },
    playerRotY: Math.PI,
    playerVelY: 0,
    walkPhase: 0,
    keys: {},
    joyVec: { x: 0, y: 0 },
    joyActive: false,
    joyBound: false,
    keysBound: false,
    riding: null,
    trafficStates: {}, // placementId -> { progress, kind, baseY }
    npcEntities: [],
    spouseEntity: null,
    childEntities: [],
    petEntities: [],
    nearbyTarget: null,
    lastNearbyKey: '',
    fireworkParticles: [],
    boatWakeRings: [],
    walkToolsOpen: false,
    roadChallenge: null,
    skillChallenge: null,
    familySubTab: 'avatar',
    selectedNpcId: null
  };

  function getBridge() {
    return window._Q3D || null;
  }

  function ensureLifeData() {
    const B = getBridge();
    if (!B) return null;
    const q = B.ensureQuartierState();
    if (!q) return null;
    if (!q.life || typeof q.life !== 'object') {
      const defName = (typeof state !== 'undefined' && state && state.meta && state.meta.prenom)
        ? state.meta.prenom.trim()
        : 'Moi';
      q.life = {
        avatar: {
          name: defName || 'Moi',
          gender: 'homme',
          silhouette: 'classic',
          outfitStyle: 'pantalon',
          beard: false,
          skin: 'dore',
          hair: 'court',
          hairColor: 'chatain',
          topColor: 'bleu',
          bottomColor: 'noir'
        },
        affinities: {},
        spouse: null,
        children: [],
        dog: null
      };
    }
    const L = q.life;
    if (!L.avatar || typeof L.avatar !== 'object') {
      L.avatar = { name: 'Moi', gender: 'homme', silhouette: 'classic', outfitStyle: 'pantalon', beard: false, skin: 'dore', hair: 'court', hairColor: 'chatain', topColor: 'bleu', bottomColor: 'noir' };
    }
    if (!L.avatar.gender) L.avatar.gender = (L.avatar.silhouette === 'slim') ? 'femme' : 'homme';
    if (!L.avatar.outfitStyle) L.avatar.outfitStyle = (L.avatar.gender === 'femme') ? 'robe' : 'pantalon';
    if (typeof L.avatar.beard !== 'boolean') L.avatar.beard = false;
    if (!L.avatar.beardStyle) L.avatar.beardStyle = L.avatar.beard ? 'barbe' : 'none';
    if (!L.avatar.bottomColor) L.avatar.bottomColor = 'noir';
    if (!L.avatar.shoeColor) L.avatar.shoeColor = 'noir';
    if (!L.avatar.eyeColor) L.avatar.eyeColor = 'noir';
    if (!L.avatar.topStyle) L.avatar.topStyle = 'tshirt';
    if (!L.avatar.hat) L.avatar.hat = (L.avatar.hair === 'casquette') ? 'casquette' : 'none';
    if (!L.avatar.glasses) L.avatar.glasses = 'none';
    if (!L.avatar.backItem) L.avatar.backItem = 'none';
    if (!L.avatar.heightMode) L.avatar.heightMode = 'normal';
    if (!L.avatar.name && typeof state !== 'undefined' && state && state.meta && state.meta.prenom) {
      L.avatar.name = state.meta.prenom.trim();
    }
    if (!L.affinities || typeof L.affinities !== 'object') L.affinities = {};
    if (!Array.isArray(L.children)) L.children = [];
    if (!Array.isArray(L.pets)) {
      L.pets = [];
      if (L.dog && typeof L.dog === 'object' && L.dog.name) {
        L.pets.push({ id: 'pet_legacy_dog', type: 'dog', name: L.dog.name, coat: L.dog.coat || 'golden' });
      }
    }
    return L;
  }

  function lookupHex(list, id, fallback) {
    const found = list.find(x => x.id === id);
    return found ? found.hex : fallback;
  }

  function smoothMat(color, opts = {}) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness !== undefined ? opts.roughness : 0.58,
      metalness: opts.metalness !== undefined ? opts.metalness : 0.06,
      flatShading: false,
      emissive: opts.emissive !== undefined ? opts.emissive : 0x000000,
      emissiveIntensity: opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0,
      transparent: Boolean(opts.transparent),
      opacity: opts.opacity !== undefined ? opts.opacity : 1
    });
  }

  // ==========================================================================
  // 3. PERSONNAGES & CHIEN TOUT EN RONDEUR (STYLE ANIMAL CROSSING / SIMS LISSÉ)
  // ==========================================================================

  function addRoundedLimb(parent, rTop, rBot, len, color, skinColor, isArm, isShort, shoeHex = 0x1E293B) {
    const limbMat = smoothMat(color, { roughness: 0.62 });
    const skinMat = smoothMat(skinColor, { roughness: 0.60 });
    const half = len * 0.5;
    const rMid = (rTop + rBot) * 0.5;

    // Épaule ou Hanche
    const joint = new THREE.Mesh(new THREE.SphereGeometry(rTop, 12, 10), limbMat);
    joint.castShadow = true;
    parent.add(joint);

    // Segment supérieur (bras / cuisse)
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rMid, half, 12), limbMat);
    upper.position.y = -half / 2;
    upper.castShadow = true;
    parent.add(upper);

    // Pivot articulé Coude / Genou
    const lowerPivot = new THREE.Group();
    lowerPivot.position.set(0, -half, 0);
    const lowerMat = (isShort && !isArm) ? skinMat : limbMat;
    const midJoint = new THREE.Mesh(new THREE.SphereGeometry(rMid * 0.98, 10, 8), lowerMat);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(rMid * 0.96, rBot, half, 12), lowerMat);
    lower.position.y = -half / 2;
    lower.castShadow = true;
    lowerPivot.add(midJoint, lower);

    if (isArm) {
      // Poignet + main articulée
      const hand = new THREE.Mesh(new THREE.SphereGeometry(rBot * 1.12, 12, 10), skinMat);
      hand.scale.set(0.95, 1.15, 0.85);
      hand.position.y = -half - 0.035;
      hand.castShadow = true;
      lowerPivot.add(hand);
    } else {
      // Basket bicolore (tige + semelle blanche stylisée)
      const shoe = new THREE.Mesh(new THREE.SphereGeometry(rBot * 1.24, 12, 10), smoothMat(shoeHex !== undefined ? shoeHex : 0x1E293B, { roughness: 0.42 }));
      shoe.scale.set(1.0, 0.62, 1.52);
      shoe.position.set(0, -half - 0.025, 0.065);
      shoe.castShadow = true;
      const sole = new THREE.Mesh(new THREE.CylinderGeometry(rBot * 1.18, rBot * 1.22, 0.04, 12), smoothMat(0xF8FAFC, { roughness: 0.5 }));
      sole.scale.set(1.0, 1.0, 1.48);
      sole.position.set(0, -half - 0.055, 0.065);
      lowerPivot.add(shoe, sole);
    }

    parent.add(lowerPivot);
    parent.userData.lowerPivot = lowerPivot;
  }

  function buildCharacterMesh(opts) {
    // Avatar du joueur : toujours en style V7 "Playmobil" ultra-personnalisable !
    // Les PNJ / habitants autour conservent le style Kenney 3D quand il est actif.
    if ((!opts || !opts.isPlayer) && window.PatriFlowAssetsV8 && window.PatriFlowAssetsV8.isKenneyActive()) {
      const km = window.PatriFlowAssetsV8.buildCharacter(opts);
      if (km) {
        if (window.PatriFlowVisualsV8) window.PatriFlowVisualsV8.attachContactShadow(km, 0.92, 0.92, 0.025, 0.56);
        return km;
      }
    }
    const g = new THREE.Group();
    const scale = opts.scale || 1.0;
    const isFemale = opts.gender === 'femme';
    const isSlim = opts.silhouette === 'slim' || isFemale;
    const outfitStyle = opts.outfitStyle || (isFemale ? 'robe' : 'pantalon');
    const skinHex = opts.skinHex !== undefined ? opts.skinHex : 0xE8B48A;
    const hairHex = opts.hairHex !== undefined ? opts.hairHex : 0x6B4226;
    const topHex = opts.topHex !== undefined ? opts.topHex : 0x2563EB;
    const bottomHex = opts.bottomHex !== undefined ? opts.bottomHex : 0x1E293B;
    const shoeHex = opts.shoeHex !== undefined ? opts.shoeHex : 0x1E293B;
    const eyeHex = opts.eyeHex !== undefined ? opts.eyeHex : 0x0F172A;
    const topStyle = opts.topStyle || 'tshirt';
    const hatStyle = opts.hat || 'none';
    const glassesStyle = opts.glasses || 'none';
    const backItem = opts.backItem || 'none';
    const beardStyle = opts.beardStyle || (opts.beard ? 'barbe' : 'none');
    const hairStyle = opts.hairStyle || 'court';

    const skinM = smoothMat(skinHex, { roughness: 0.62 });
    const hairM = smoothMat(hairHex, { roughness: 0.72 });
    const topM = smoothMat(topHex, { roughness: 0.62 });
    const botM = smoothMat(bottomHex, { roughness: 0.68 });

    // 1. Jambes arrondies (pivots à la hanche)
    const hipX = isSlim ? 0.14 : 0.16;
    const isShort = outfitStyle === 'short' || outfitStyle === 'robe';
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-hipX, 0.74, 0);
    addRoundedLimb(leftLeg, 0.105, 0.088, 0.66, outfitStyle === 'robe' ? skinHex : bottomHex, skinHex, false, isShort, shoeHex);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(hipX, 0.74, 0);
    addRoundedLimb(rightLeg, 0.105, 0.088, 0.66, outfitStyle === 'robe' ? skinHex : bottomHex, skinHex, false, isShort, shoeHex);
    g.add(leftLeg, rightLeg);

    // 2. Torse galbé (capsule / cylindre profilé + bassin doux)
    const chestR = isSlim ? 0.25 : 0.30;
    const waistR = isSlim ? 0.20 : 0.26;
    const torso = new THREE.Group();
    torso.position.set(0, 1.12, 0);

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(chestR, waistR, 0.62, 16), topM);
    chest.scale.set(1.08, 1.0, 0.76);
    chest.castShadow = true;
    torso.add(chest);

    // Épaules arrondies
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(chestR, 14, 12), topM);
    shoulders.position.y = 0.26;
    shoulders.scale.set(1.12, 0.55, 0.76);
    shoulders.castShadow = true;
    torso.add(shoulders);

    if (outfitStyle === 'robe') {
      // Robe / Jupe évasée fluide
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(waistR * 0.98, waistR * 1.65, 0.48, 18), topM);
      skirt.position.y = -0.34;
      skirt.scale.set(1.06, 1.0, 0.85);
      skirt.castShadow = true;
      torso.add(skirt);
      // Ceinture fine contrastée
      const belt = new THREE.Mesh(new THREE.TorusGeometry(waistR * 1.02, 0.032, 8, 20), botM);
      belt.rotation.x = Math.PI / 2;
      belt.scale.set(1.05, 0.80, 1);
      belt.position.y = -0.11;
      torso.add(belt);
    } else {
      // Bassin arrondi assorti au pantalon/short
      const pelvis = new THREE.Mesh(new THREE.SphereGeometry(waistR * 1.04, 14, 12), botM);
      pelvis.position.y = -0.32;
      pelvis.scale.set(1.08, 0.62, 0.78);
      pelvis.castShadow = true;
      torso.add(pelvis);
    }
    // Styles de haut détaillés (marinière, veste ouverte, sweat à capuche, costume + cravate)
    if (topStyle === 'mariniere') {
      const stripeM = smoothMat(0xFFFFFF, { roughness: 0.55 });
      [-0.16, -0.02, 0.12].forEach(sy => {
        const ringS = new THREE.Mesh(new THREE.CylinderGeometry(chestR * 0.99, chestR * 0.96, 0.055, 16), stripeM);
        ringS.scale.set(1.11, 1.0, 0.79);
        ringS.position.y = sy;
        torso.add(ringS);
      });
    } else if (topStyle === 'veste') {
      const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(chestR * 0.68, 0.56, 0.07), smoothMat(0xF8FAFC, { roughness: 0.5 }));
      shirtFront.position.set(0, -0.01, chestR * 0.74);
      torso.add(shirtFront);
      [-1, 1].forEach(side => {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.08), smoothMat(bottomHex, { roughness: 0.6 }));
        lapel.position.set(side * chestR * 0.36, 0.02, chestR * 0.74);
        lapel.rotation.z = side * -0.10;
        torso.add(lapel);
      });
    } else if (topStyle === 'costume') {
      const shirtV = new THREE.Mesh(new THREE.BoxGeometry(chestR * 0.58, 0.42, 0.07), smoothMat(0xFFFFFF, { roughness: 0.45 }));
      shirtV.position.set(0, 0.08, chestR * 0.74);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.34, 0.085), smoothMat(0xDC2626, { roughness: 0.35, metalness: 0.15 }));
      tie.position.set(0, 0.04, chestR * 0.76);
      const tieKnot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), smoothMat(0xDC2626, { roughness: 0.35 }));
      tieKnot.position.set(0, 0.22, chestR * 0.78);
      const pocketSq = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.032, 0.05), smoothMat(0xFACC15, { roughness: 0.35 }));
      pocketSq.position.set(chestR * 0.48, 0.08, chestR * 0.73);
      torso.add(shirtV, tie, tieKnot, pocketSq);
    } else if (topStyle === 'sweat') {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(chestR * 1.15, 0.16, 0.08), smoothMat(topHex, { roughness: 0.72 }));
      pocket.position.set(0, -0.15, chestR * 0.73);
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 10), topM);
      hood.scale.set(1.15, 0.68, 0.85);
      hood.position.set(0, 0.28, -chestR * 0.78);
      [-0.06, 0.06].forEach(sx => {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6), smoothMat(0xF8FAFC));
        cord.position.set(sx, 0.14, chestR * 0.76);
        torso.add(cord);
      });
      torso.add(pocket, hood);
    }

    // Accessoires de dos (sac à dos, cape de super-investisseur, ailes dorées)
    if (backItem === 'sac') {
      const pack = new THREE.Group();
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.20), smoothMat(0xB45309, { roughness: 0.72 }));
      bag.position.set(0, 0.04, -chestR * 0.96);
      bag.castShadow = true;
      const bagFlap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.22), smoothMat(0xD97706, { roughness: 0.65 }));
      bagFlap.position.set(0, 0.22, -chestR * 0.96);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.04), smoothMat(0xFACC15, { metalness: 0.7, roughness: 0.25 }));
      buckle.position.set(0, 0.14, -chestR * 1.07);
      pack.add(bag, bagFlap, buckle);
      torso.add(pack);
    } else if (backItem === 'cape') {
      const cape = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.86, 0.045),
        smoothMat(0xDC2626, { roughness: 0.55, side: THREE.DoubleSide })
      );
      cape.position.set(0, -0.10, -chestR * 0.92);
      cape.rotation.x = 0.20;
      cape.castShadow = true;
      const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), smoothMat(0xFACC15, { metalness: 0.75, roughness: 0.2 }));
      clasp.position.set(0, 0.28, chestR * 0.74);
      torso.add(cape, clasp);
      g.userData.capeMesh = cape;
    } else if (backItem === 'ailes') {
      const wingM = smoothMat(0xFACC15, { emissive: 0xF59E0B, emissiveIntensity: 0.35, metalness: 0.65, roughness: 0.22 });
      [-1, 1].forEach(side => {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), wingM);
        wing.scale.set(1.45, 0.58, 0.16);
        wing.position.set(side * 0.38, 0.14, -chestR * 0.95);
        wing.rotation.z = side * 0.36;
        wing.rotation.y = side * -0.35;
        wing.castShadow = true;
        torso.add(wing);
      });
    }

    g.add(torso);

    // Col de tenue & cou lisse
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.028, 8, 16), smoothMat(0xF8FAFC, { roughness: 0.55 }));
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 1.43, 0.02);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.16, 12), skinM);
    neck.position.set(0, 1.50, 0);
    g.add(collar, neck);

    // 3. Bras arrondis (pivots aux épaules)
    const armX = chestR * 1.15 + 0.06;
    const leftArm = new THREE.Group();
    leftArm.position.set(-armX, 1.38, 0);
    addRoundedLimb(leftArm, 0.088, 0.072, 0.54, topHex, skinHex, true, false);

    const rightArm = new THREE.Group();
    rightArm.position.set(armX, 1.38, 0);
    addRoundedLimb(rightArm, 0.088, 0.072, 0.54, topHex, skinHex, true, false);
    g.add(leftArm, rightArm);

    // 4. Tête sphérique expressive
    const head = new THREE.Group();
    head.position.set(0, 1.78, 0);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.285, 18, 16), skinM);
    cranium.scale.set(0.98, 1.03, 0.96);
    cranium.castShadow = true;
    head.add(cranium);

    // Oreilles rondes
    [-0.27, 0.27].forEach(ex => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), skinM);
      ear.position.set(ex, -0.01, -0.02);
      head.add(ear);
    });

    // Yeux brillants + petit reflet blanc + joues rosées + nez + sourire
    const eyeDarkM = smoothMat(eyeHex, { roughness: 0.15, metalness: 0.2 });
    const eyeShineM = smoothMat(0xFFFFFF, { emissive: 0xFFFFFF, emissiveIntensity: 0.5 });
    const blushM = smoothMat(0xFDA4AF, { roughness: 0.85, transparent: true, opacity: 0.45 });
    [-0.095, 0.095].forEach(ex => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), eyeDarkM);
      eye.position.set(ex, 0.03, 0.255);
      head.add(eye);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), eyeShineM);
      shine.position.set(ex + 0.012, 0.044, 0.286);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.015, 0.02), hairM);
      brow.position.set(ex, 0.082, 0.264);
      brow.rotation.z = ex < 0 ? 0.10 : -0.10;
      head.add(shine, brow);
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), blushM);
      blush.scale.set(1.2, 0.65, 0.4);
      blush.position.set(ex * 1.45, -0.04, 0.242);
      head.add(blush);
      if (isFemale) {
        // Petits cils courbés discrets
        const lash = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.055, 6), eyeDarkM);
        lash.rotation.z = ex < 0 ? 0.55 : -0.55;
        lash.position.set(ex + (ex < 0 ? -0.03 : 0.03), 0.06, 0.26);
        head.add(lash);
      }
    });

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), skinM);
    nose.position.set(0, -0.015, 0.282);
    head.add(nose);

    // Sourire doux
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.011, 6, 12, Math.PI), smoothMat(isFemale ? 0xE11D48 : 0x7C2D12, { roughness: 0.5 }));
    smile.rotation.z = Math.PI;
    smile.position.set(0, -0.065, 0.256);
    head.add(smile);

    // Option Barbe / Moustache (Homme)
    if (!isFemale && beardStyle === 'barbe') {
      const beard = new THREE.Mesh(
        new THREE.SphereGeometry(0.268, 14, 12, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44),
        hairM
      );
      beard.position.set(0, -0.025, 0.025);
      beard.scale.set(0.99, 1.0, 0.98);
      head.add(beard);
    } else if (!isFemale && beardStyle === 'moustache') {
      [-0.048, 0.048].forEach(mx => {
        const stache = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), hairM);
        stache.scale.set(1.45, 0.55, 0.65);
        stache.position.set(mx, -0.042, 0.272);
        stache.rotation.z = mx < 0 ? 0.18 : -0.18;
        head.add(stache);
      });
    }

    // Lunettes personnalisables (Rondes, Soleil, Dorées)
    if (glassesStyle !== 'none') {
      const frameCol = glassesStyle === 'or' ? 0xFACC15 : (glassesStyle === 'soleil' ? 0x0F172A : 0x334155);
      const frameM = smoothMat(frameCol, { metalness: glassesStyle === 'or' ? 0.75 : 0.35, roughness: 0.25 });
      const lensM = glassesStyle === 'soleil'
        ? smoothMat(0x0F172A, { metalness: 0.75, roughness: 0.12 })
        : smoothMat(0xBAE6FD, { transparent: true, opacity: 0.32, roughness: 0.1 });
      [-0.098, 0.098].forEach(gx => {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.011, 8, 16), frameM);
        rim.position.set(gx, 0.032, 0.285);
        head.add(rim);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.056, 14), lensM);
        lens.position.set(gx, 0.032, 0.286);
        head.add(lens);
      });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.014, 0.014), frameM);
      bridge.position.set(0, 0.038, 0.288);
      head.add(bridge);
    }

    // 5. Coiffures rondes et volumineuses
    if (hairStyle !== 'rase') {
      const capDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.305, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
        hairStyle === 'casquette' ? topM : hairM
      );
      capDome.position.set(0, 0.02, -0.015);
      capDome.castShadow = true;
      head.add(capDome);
    }

    if (hairStyle === 'court') {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), hairM);
      tuft.scale.set(1.3, 0.72, 1.1);
      tuft.position.set(0.02, 0.25, 0.10);
      head.add(tuft);
    } else if (hairStyle === 'milong') {
      [-0.24, 0.24].forEach(hx => {
        const wave = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), hairM);
        wave.scale.set(0.72, 1.45, 1.15);
        wave.position.set(hx, 0.01, -0.03);
        head.add(wave);
      });
      const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), hairM);
      fringe.scale.set(1.45, 0.58, 0.82);
      fringe.position.set(0, 0.21, 0.16);
      head.add(fringe);
    } else if (hairStyle === 'crete') {
      for (let ci = 0; ci < 5; ci++) {
        const spk = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 10), hairM);
        spk.position.set(0, 0.34 - ci * 0.02, 0.14 - ci * 0.09);
        spk.rotation.x = -0.25 - ci * 0.15;
        spk.castShadow = true;
        head.add(spk);
      }
    } else if (hairStyle === 'carre') {
      [-0.25, 0.25].forEach(hx => {
        const side = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 12), hairM);
        side.scale.set(0.75, 1.85, 1.15);
        side.position.set(hx, -0.06, -0.03);
        head.add(side);
      });
      const backBob = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), hairM);
      backBob.scale.set(1.15, 1.25, 0.72);
      backBob.position.set(0, -0.06, -0.18);
      head.add(backBob);
    } else if (hairStyle === 'long') {
      const backLong = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.62, 14), hairM);
      backLong.scale.set(1.08, 1.0, 0.62);
      backLong.position.set(0, -0.22, -0.17);
      backLong.castShadow = true;
      head.add(backLong);
      [-0.24, 0.24].forEach(hx => {
        const lock = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), hairM);
        lock.scale.set(0.75, 2.35, 0.85);
        lock.position.set(hx, -0.16, 0.02);
        head.add(lock);
      });
    } else if (hairStyle === 'queue') {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 8, 12), topM);
      tie.position.set(0, 0.06, -0.30);
      head.add(tie);
      const pony = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 12), hairM);
      pony.scale.set(0.85, 1.95, 0.85);
      pony.position.set(0, -0.12, -0.36);
      pony.rotation.x = 0.28;
      pony.castShadow = true;
      head.add(pony);
    } else if (hairStyle === 'boucle') {
      [[-0.20, 0.22, -0.02], [0, 0.28, 0.02], [0.20, 0.22, -0.02], [-0.27, 0.08, -0.08], [0.27, 0.08, -0.08], [0, 0.08, -0.26], [-0.18, -0.04, -0.22], [0.18, -0.04, -0.22]].forEach(([px, py, pz]) => {
        const curl = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), hairM);
        curl.position.set(px, py, pz);
        curl.castShadow = true;
        head.add(curl);
      });
    } else if (hairStyle === 'chignon') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), hairM);
      bun.position.set(0, 0.34, -0.12);
      bun.castShadow = true;
      head.add(bun);
      const ringTie = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 14), topM);
      ringTie.rotation.x = Math.PI / 2;
      ringTie.position.set(0, 0.26, -0.10);
      head.add(ringTie);
    } else if (hairStyle === 'casquette') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.045, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9), topM);
      brim.position.set(0, 0.14, 0.16);
      brim.scale.set(0.95, 1, 1.3);
      head.add(brim);
    }

    // 5b. Couvre-chefs indépendants (cumulables avec la coiffure !)
    if (hatStyle === 'casquette' && hairStyle !== 'casquette') {
      const hDome = new THREE.Mesh(new THREE.SphereGeometry(0.322, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), topM);
      hDome.position.set(0, 0.06, -0.01);
      const hBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.31, 0.045, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9), topM);
      hBrim.position.set(0, 0.15, 0.17);
      hBrim.scale.set(0.96, 1, 1.32);
      head.add(hDome, hBrim);
    } else if (hatStyle === 'paille') {
      const strawM = smoothMat(0xFDE047, { roughness: 0.78 });
      const brimS = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.045, 20), strawM);
      brimS.position.set(0, 0.21, 0);
      const crownS = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 0.18, 16), strawM);
      crownS.position.set(0, 0.30, 0);
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.30, 0.05, 16), smoothMat(0xEF4444, { roughness: 0.5 }));
      rib.position.set(0, 0.245, 0);
      head.add(brimS, crownS, rib);
    } else if (hatStyle === 'bonnet') {
      const bM = smoothMat(topHex, { roughness: 0.85 });
      const bDome = new THREE.Mesh(new THREE.SphereGeometry(0.325, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54), bM);
      bDome.position.set(0, 0.07, 0);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.048, 8, 18), bM);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, 0.14, 0);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), smoothMat(0xF8FAFC, { roughness: 0.8 }));
      pom.position.set(0, 0.42, 0);
      head.add(bDome, cuff, pom);
    } else if (hatStyle === 'bob') {
      const bobM = smoothMat(0x38BDF8, { roughness: 0.72 });
      const bTop = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.17, 16), bobM);
      bTop.position.set(0, 0.28, 0);
      const bRim = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.40, 0.09, 18, 1, true), bobM);
      bRim.material.side = THREE.DoubleSide;
      bRim.position.set(0, 0.19, 0);
      head.add(bTop, bRim);
    } else if (hatStyle === 'couronne') {
      const goldM = smoothMat(0xFACC15, { emissive: 0xCA8A04, emissiveIntensity: 0.35, metalness: 0.85, roughness: 0.18 });
      const baseC = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.21, 0.11, 16), goldM);
      baseC.position.set(0, 0.31, 0);
      head.add(baseC);
      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * Math.PI * 2;
        const pt = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 6), goldM);
        pt.position.set(Math.cos(ang) * 0.19, 0.41, Math.sin(ang) * 0.19);
        const gem = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), smoothMat(k % 2 === 0 ? 0xEF4444 : 0x38BDF8, { emissive: k % 2 === 0 ? 0xEF4444 : 0x38BDF8, emissiveIntensity: 0.6 }));
        gem.position.set(Math.cos(ang) * 0.225, 0.32, Math.sin(ang) * 0.225);
        head.add(pt, gem);
      }
    }

    // Anneau doré discret sur le conjoint
    if (opts.isSpouse) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.036, 10, 20),
        smoothMat(0xFACC15, { emissive: 0xF59E0B, emissiveIntensity: 0.75, metalness: 0.65, roughness: 0.2 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.56, 0);
      head.add(ring);
    }

    // Marqueur bleu doux au-dessus du joueur
    if (opts.isPlayer) {
      const marker = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.24, 12),
        smoothMat(0x38BDF8, { emissive: 0x0EA5E9, emissiveIntensity: 0.85 })
      );
      marker.rotation.x = Math.PI;
      marker.position.set(0, 0.62, 0);
      head.add(marker);
      g.userData.playerMarker = marker;
    }

    g.add(head);
    if (window.PatriFlowVisualsV8) {
      window.PatriFlowVisualsV8.attachContactShadow(g, 0.88, 0.88, 0.025, 0.54);
    }
    g.scale.setScalar(scale);
    g.userData.parts = { leftLeg, rightLeg, leftArm, rightArm, head, torso };
    return g;
  }

  function animateCharacterLimbs(group, phase, isMoving, isRidingBike = false) {
    if (group && group.userData && group.userData.kenneyMixer && window.PatriFlowAssetsV8) {
      let mode = isRidingBike ? 'drive' : (isMoving ? 'walk' : 'idle');
      if (group.userData.waveTimer && group.userData.waveTimer > 0) {
        group.userData.waveTimer = Math.max(0, group.userData.waveTimer - 0.016);
        mode = 'wave';
      }
      window.PatriFlowAssetsV8.updateCharacterAnim(group, 0.016, mode);
      return;
    }
    if (!group || !group.userData || !group.userData.parts) return;
    const p = group.userData.parts;
    if (isRidingBike) {
      // Posture assise naturelle en selle : genoux pliés sur les cale-pieds, mains vers le guidon
      p.leftLeg.rotation.x = -0.78;
      p.rightLeg.rotation.x = -0.78;
      if (p.leftLeg.userData.lowerPivot) p.leftLeg.userData.lowerPivot.rotation.x = 0.95;
      if (p.rightLeg.userData.lowerPivot) p.rightLeg.userData.lowerPivot.rotation.x = 0.95;
      p.leftArm.rotation.x = -0.68;
      p.rightArm.rotation.x = -0.68;
      if (p.leftArm.userData.lowerPivot) p.leftArm.userData.lowerPivot.rotation.x = -0.35;
      if (p.rightArm.userData.lowerPivot) p.rightArm.userData.lowerPivot.rotation.x = -0.35;
      if (p.torso) p.torso.position.y = 1.10;
      if (group.userData.playerMarker) group.userData.playerMarker.rotation.y += 0.04;
      return;
    }
    const amp = isMoving ? 0.60 : 0.025;
    const s = Math.sin(phase);
    p.leftLeg.rotation.x = s * amp;
    p.rightLeg.rotation.x = -s * amp;
    if (p.leftLeg.userData.lowerPivot) p.leftLeg.userData.lowerPivot.rotation.x = isMoving ? Math.max(0, -s) * 0.55 : 0.03;
    if (p.rightLeg.userData.lowerPivot) p.rightLeg.userData.lowerPivot.rotation.x = isMoving ? Math.max(0, s) * 0.55 : 0.03;
    p.leftArm.rotation.x = -s * amp * 0.80;
    p.rightArm.rotation.x = s * amp * 0.80;
    if (p.leftArm.userData.lowerPivot) p.leftArm.userData.lowerPivot.rotation.x = isMoving ? -0.22 - Math.max(0, s) * 0.25 : -0.10;
    if (p.rightArm.userData.lowerPivot) p.rightArm.userData.lowerPivot.rotation.x = isMoving ? -0.22 - Math.max(0, -s) * 0.25 : -0.10;
    if (p.torso) {
      p.torso.position.y = 1.12 + (isMoving ? Math.abs(Math.cos(phase)) * 0.035 : 0);
    }
    if (group.userData.playerMarker) {
      group.userData.playerMarker.rotation.y += 0.04;
    }
  }

  function buildDogMesh(coatHex) {
    const g = new THREE.Group();
    const furM = smoothMat(coatHex, { roughness: 0.72 });
    const earM = smoothMat(0x78350F, { roughness: 0.78 });
    const muzzleM = smoothMat(0xFFF7ED, { roughness: 0.65 });

    // Corps ovale tout doux
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.29, 16, 14), furM);
    body.scale.set(0.88, 0.82, 1.55);
    body.position.set(0, 0.42, 0);
    body.castShadow = true;
    g.add(body);

    // Tête sphérique + museau rond + truffe + yeux
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), furM);
    head.position.set(0, 0.66, 0.42);
    head.castShadow = true;
    g.add(head);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), muzzleM);
    muzzle.scale.set(1.05, 0.82, 1.15);
    muzzle.position.set(0, 0.60, 0.60);
    g.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), smoothMat(0x0F172A, { roughness: 0.2 }));
    nose.position.set(0, 0.63, 0.70);
    g.add(nose);

    [-0.08, 0.08].forEach(ex => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), smoothMat(0x0F172A, { roughness: 0.15 }));
      eye.position.set(ex, 0.71, 0.59);
      g.add(eye);
    });

    // Oreilles tombantes arrondies
    [-0.19, 0.19].forEach(ex => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), earM);
      ear.scale.set(0.65, 1.45, 0.85);
      ear.position.set(ex, 0.66, 0.38);
      ear.rotation.z = ex < 0 ? 0.25 : -0.25;
      g.add(ear);
    });

    // Collier rouge torique + médaille dorée
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.032, 8, 16), smoothMat(0xEF4444, { roughness: 0.4 }));
    collar.rotation.x = Math.PI / 2.2;
    collar.position.set(0, 0.55, 0.28);
    g.add(collar);

    // 4 pattes cylindriques arrondies
    const legs = [];
    [[-0.13, 0.24], [0.13, 0.24], [-0.13, -0.24], [0.13, -0.24]].forEach(([lx, lz]) => {
      const lg = new THREE.Group();
      lg.position.set(lx, 0.30, lz);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.26, 10), furM);
      cyl.position.y = -0.13;
      cyl.castShadow = true;
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), muzzleM);
      paw.position.set(0, -0.25, 0.02);
      lg.add(cyl, paw);
      g.add(lg);
      legs.push(lg);
    });

    // Queue douce battante
    const tail = new THREE.Group();
    tail.position.set(0, 0.52, -0.38);
    const tailM = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.052, 0.34, 10), furM);
    tailM.position.set(0, 0.12, -0.10);
    tailM.rotation.x = -0.75;
    tail.add(tailM);
    g.add(tail);

    g.userData.dogLegs = legs;
    g.userData.dogTail = tail;
    g.userData.body = body;
    return g;
  }

  function buildCatMesh(coatHex) {
    const g = new THREE.Group();
    const furM = smoothMat(coatHex, { roughness: 0.65 });
    const innerEarM = smoothMat(0xFDA4AF, { roughness: 0.7 });
    const muzzleM = smoothMat(0xFFF7ED, { roughness: 0.62 });
    const eyeM = smoothMat(0x22C55E, { emissive: 0x16A34A, emissiveIntensity: 0.35, roughness: 0.15 });

    // Corps félin svelte et arrondi
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), furM);
    body.scale.set(0.78, 0.76, 1.52);
    body.position.set(0, 0.34, 0);
    body.castShadow = true;
    g.add(body);

    // Tête ronde féline + museau délicat + yeux verts brillants
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 14), furM);
    head.position.set(0, 0.56, 0.33);
    head.castShadow = true;
    g.add(head);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), muzzleM);
    muzzle.scale.set(1.1, 0.78, 0.9);
    muzzle.position.set(0, 0.52, 0.48);
    g.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), innerEarM);
    nose.position.set(0, 0.54, 0.54);
    g.add(nose);

    [-0.072, 0.072].forEach(ex => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), eyeM);
      eye.position.set(ex, 0.59, 0.48);
      g.add(eye);
    });

    // Oreilles pointues triangulaires douces
    [-0.11, 0.11].forEach(ex => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.16, 10), furM);
      ear.position.set(ex, 0.74, 0.32);
      ear.rotation.z = ex < 0 ? 0.22 : -0.22;
      ear.castShadow = true;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.10, 8), innerEarM);
      inner.position.set(ex, 0.73, 0.355);
      inner.rotation.z = ex < 0 ? 0.22 : -0.22;
      g.add(ear, inner);
    });

    // Collier violet à grelot doré
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.025, 8, 16), smoothMat(0x8B5CF6, { roughness: 0.4 }));
    collar.rotation.x = Math.PI / 2.2;
    collar.position.set(0, 0.46, 0.22);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), smoothMat(0xFACC15, { metalness: 0.7, roughness: 0.2 }));
    bell.position.set(0, 0.42, 0.35);
    g.add(collar, bell);

    // 4 pattes fines
    const legs = [];
    [[-0.095, 0.20], [0.095, 0.20], [-0.095, -0.20], [0.095, -0.20]].forEach(([lx, lz]) => {
      const lg = new THREE.Group();
      lg.position.set(lx, 0.24, lz);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.22, 10), furM);
      cyl.position.y = -0.11;
      cyl.castShadow = true;
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), muzzleM);
      paw.position.set(0, -0.21, 0.015);
      lg.add(cyl, paw);
      g.add(lg);
      legs.push(lg);
    });

    // Longue queue dressée élégante qui ondule
    const tail = new THREE.Group();
    tail.position.set(0, 0.42, -0.30);
    const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.44, 10), furM);
    t1.position.set(0, 0.20, -0.06);
    t1.rotation.x = -0.28;
    const tTip = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), furM);
    tTip.position.set(0, 0.41, -0.12);
    tail.add(t1, tTip);
    g.add(tail);

    g.userData.dogLegs = legs;
    g.userData.dogTail = tail;
    g.userData.body = body;
    g.userData.isCat = true;
    return g;
  }

  // ==========================================================================
  // 4. FEUX D'ARTIFICE 3D & PARTICULES
  // ==========================================================================

  function launch3DFireworks(cx, cy, cz, bursts = 3) {
    const B = getBridge();
    const scene = B ? B.getScene() : null;
    if (!scene || typeof THREE === 'undefined') return;
    const palette = [0xFACC15, 0xEC4899, 0x38BDF8, 0x34D399, 0xFB923C, 0xA855F7];
    for (let b = 0; b < bursts; b++) {
      setTimeout(() => {
        const bx = cx + (Math.random() - 0.5) * 14;
        const by = cy + 8 + Math.random() * 6;
        const bz = cz + (Math.random() - 0.5) * 10;
        const col = palette[Math.floor(Math.random() * palette.length)];
        const sparkMat = smoothMat(col, { emissive: col, emissiveIntensity: 1.0 });
        for (let i = 0; i < 22; i++) {
          const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), sparkMat);
          m.position.set(bx, by, bz);
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.random() * Math.PI;
          const spd = 4.5 + Math.random() * 6.5;
          m.userData.vx = Math.sin(phi) * Math.cos(theta) * spd;
          m.userData.vy = Math.cos(phi) * spd + 2.5;
          m.userData.vz = Math.sin(phi) * Math.sin(theta) * spd;
          m.userData.life = 1.6 + Math.random() * 0.7;
          scene.add(m);
          lifeRuntime.fireworkParticles.push(m);
        }
      }, b * 420);
    }
  }

  function spawnVehicleSpark(x, y, z, colorHex) {
    const B = getBridge();
    const scene = B ? B.getScene() : null;
    if (!scene || lifeRuntime.fireworkParticles.length > 90) return;
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 6),
      smoothMat(colorHex, { emissive: colorHex, emissiveIntensity: 0.7, transparent: true, opacity: 0.72 })
    );
    m.position.set(x + (Math.random() - 0.5) * 0.35, y, z + (Math.random() - 0.5) * 0.35);
    m.userData.vx = (Math.random() - 0.5) * 1.1;
    m.userData.vy = 0.6 + Math.random() * 0.8;
    m.userData.vz = (Math.random() - 0.5) * 1.1;
    m.userData.life = 0.42;
    scene.add(m);
    lifeRuntime.fireworkParticles.push(m);
  }

  function spawnBoatWakeRing(x, z) {
    const B = getBridge();
    const scene = B ? B.getScene() : null;
    if (!scene || lifeRuntime.boatWakeRings.length > 16) return;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.055, 5, 14),
      smoothMat(0xE0F2FE, { emissive: 0xBAE6FD, emissiveIntensity: 0.45, transparent: true, opacity: 0.72 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, -0.34, z);
    ring.renderOrder = 4;
    ring.userData.life = 1.0;
    scene.add(ring);
    lifeRuntime.boatWakeRings.push(ring);
  }

  let _petHeartTex = null;
  function getPetHeartTexture() {
    if (_petHeartTex || typeof document === 'undefined' || typeof THREE === 'undefined') return _petHeartTex;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.font = '88px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('❤️', 64, 68);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    _petHeartTex = tex;
    return tex;
  }

  function spawnPetHearts(x, y, z) {
    const B = getBridge();
    const scene = B ? B.getScene() : null;
    if (!scene) return;
    const hTex = getPetHeartTexture();
    for (let i = 0; i < 8; i++) {
      const sp = hTex
        ? new THREE.Sprite(new THREE.SpriteMaterial({ map: hTex, transparent: true, opacity: 1.0, depthTest: false }))
        : new THREE.Mesh(
            new THREE.OctahedronGeometry(0.22, 0),
            smoothMat(0xEC4899, { emissive: 0xF43F5E, emissiveIntensity: 0.95, transparent: true, opacity: 0.95 })
          );
      if (hTex) sp.scale.set(0.65, 0.65, 1);
      sp.renderOrder = 10;
      sp.position.set(x + (Math.random() - 0.5) * 0.9, y + 0.65 + Math.random() * 0.45, z + (Math.random() - 0.5) * 0.9);
      sp.userData.vx = (Math.random() - 0.5) * 0.85;
      sp.userData.vy = 2.1 + Math.random() * 1.1;
      sp.userData.vz = (Math.random() - 0.5) * 0.85;
      sp.userData.noGravity = true;
      sp.userData.life = 1.35;
      scene.add(sp);
      lifeRuntime.fireworkParticles.push(sp);
    }
  }

  function updateFireworkParticles(dt) {
    const B = getBridge();
    const scene = B ? B.getScene() : null;
    if (!scene) return;
    for (let i = lifeRuntime.fireworkParticles.length - 1; i >= 0; i--) {
      const m = lifeRuntime.fireworkParticles[i];
      m.userData.life -= dt;
      if (m.userData.life <= 0) {
        scene.remove(m);
        lifeRuntime.fireworkParticles.splice(i, 1);
      } else {
        m.position.x += m.userData.vx * dt;
        m.position.y += m.userData.vy * dt;
        m.position.z += m.userData.vz * dt;
        if (!m.userData.noGravity) m.userData.vy -= 5.8 * dt;
        m.scale.setScalar(Math.max(0.1, m.userData.life * 0.8));
      }
    }
    for (let i = lifeRuntime.boatWakeRings.length - 1; i >= 0; i--) {
      const r = lifeRuntime.boatWakeRings[i];
      r.userData.life -= dt * 0.95;
      if (r.userData.life <= 0) {
        scene.remove(r);
        lifeRuntime.boatWakeRings.splice(i, 1);
      } else {
        const s = 1 + (1 - r.userData.life) * 2.8;
        r.scale.set(s, s, 1);
        if (r.material) r.material.opacity = r.userData.life * 0.68;
      }
    }
  }

  // ==========================================================================
  // 5. HAUTEUR DU TERRAIN & LIMITES
  // ==========================================================================

  function isZoneOpen(id) {
    const B = getBridge();
    return Boolean(B && typeof B.isZoneUnlocked === 'function' && B.isZoneUnlocked(id));
  }

  function isBlockedByBuilding(x, z, margin = 0.42) {
    const B = getBridge();
    if (!B || typeof B.getBuildingColliders !== 'function') return false;
    const cols = B.getBuildingColliders();
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      const effMargin = c.isPost ? Math.min(margin, 0.24) : margin;
      if (x >= c.minX - effMargin && x <= c.maxX + effMargin && z >= c.minZ - effMargin && z <= c.maxZ + effMargin) {
        return true;
      }
    }
    return false;
  }

  function isOnNorthCliffWall(x, z) {
    // Muret de falaise reculé derrière l'Avenue Nord (z = -14.3 .. -18.5), rampes ouvertes à x = ±22.8
    if (z < -14.25 && z > -18.55 && x > -29 && x < 29) {
      const onWestRamp = (x >= -25.1 && x <= -20.5);
      const onEastRamp = (x >= 20.5 && x <= 25.1);
      if (!onWestRamp && !onEastRamp) return true;
    }
    return false;
  }

  function hasPlacedHelipadAt(slotId) {
    const B = getBridge();
    const q = B && typeof B.ensureQuartierState === 'function' ? B.ensureQuartierState() : null;
    if (!q || !Array.isArray(q.placements)) return false;
    return q.placements.some(p => p.slotId === slotId && p.itemId === 'helicoptere');
  }

  function getTerrainHeightAt(x, z) {
    const hasWest = isZoneOpen('ext_west');
    const hasNorth = isZoneOpen('ext_north');
    const hasIsland = isZoneOpen('ext_island');
    const hasCircuit = isZoneOpen('ext_circuit');
    const hasGolf = isZoneOpen('ext_golf');
    const hasSuburb = isZoneOpen('ext_suburb');
    const minXLand = hasWest ? -51.0 : -29.0;

    if (hasSuburb) {
      // 1. Grand Pont Suspendu Ouest (z = 9.4, x = -50.5 .. -116.5) — face supérieure (+0.21)
      if (z >= 7.0 && z <= 11.8 && x >= -116.8 && x <= -50.2) {
        const f = Math.max(0, Math.min(1, (-50.5 - x) / 66.0));
        return 0.25 + f * (2.35 - 0.25) + Math.pow(Math.sin(f * Math.PI), 0.58) * 9.6 + 0.21;
      }
      // Bretelle côtière Sud-Ouest vers le Pont Ouest (dessus = 0.32)
      if (!hasWest && z >= 7.0 && z <= 11.8 && x >= -50.8 && x <= -24.0) {
        return 0.32;
      }
      // 2. Grand Pont Suspendu Nord (x = -24.0, z = -42.5 .. -80.2) — face supérieure (+0.21)
      if (x >= -26.4 && x <= -21.6 && z >= -80.5 && z <= -42.2) {
        const f = Math.max(0, Math.min(1, (-42.5 - z) / 37.7));
        return 2.60 + f * (2.35 - 2.60) + Math.pow(Math.sin(f * Math.PI), 0.65) * 8.2 + 0.21;
      }
      // Bretelle Nord sur Hauteurs Ouest vers le Viaduc Nord (dessus = 2.70)
      if (x >= -26.2 && x <= -21.8 && z >= -42.6 && z <= -18.4) {
        return 2.70;
      }
      // 3. Banlieue Ouest & Banlieue Nord (trottoirs blancs = 2.47, boulevards = 2.43, pelouse = 2.36)
      if ((x >= -135.8 && x <= -116.0 && z >= -80.5 && z <= 15.8) || (x >= -135.8 && x <= -4.2 && z >= -101.8 && z <= -80.0)) {
        const onWestSidewalk = x >= -123.15 && x <= -121.65 && z >= -79.2 && z <= 11.2;
        const onNorthSidewalk = z >= -87.75 && z <= -86.25 && x >= -119.2 && x <= -8.8;
        if (onWestSidewalk || onNorthSidewalk) return 2.47;
        const onWestBlvd = x >= -121.6 && x <= -117.4 && z >= -84.2 && z <= 12.2;
        const onNorthBlvd = z >= -86.1 && z <= -81.9 && x >= -121.6 && x <= -7.4;
        if (onWestBlvd || onNorthBlvd) return 2.43;
        return 2.36;
      }
    }

    if (hasGolf) {
      // Grand Viaduc en arche haute au-dessus du fleuve (x = 42, z = -28.6 .. -60.6) — face supérieure (+0.18)
      if (x >= 39.4 && x <= 44.6 && z >= -60.8 && z <= -28.4) {
        const f = Math.max(0, Math.min(1, (-28.6 - z) / 32.0));
        return 1.1 + Math.sin(f * Math.PI) * 8.2 + 0.18;
      }
      // Domaine Grand Golf & Country Club (Rive Nord-Est du Fleuve)
      if (x >= 2.0 && x <= 58.0 && z >= -96.0 && z <= -60.0) {
        // Passerelle en bois courbée au-dessus du Lac central (x = 23.0..33.0, z = -80.6..-78.4)
        if (x >= 23.0 && x <= 33.0 && z >= -80.6 && z <= -78.4) {
          const bi = Math.max(-3.2, Math.min(3.2, (x - 28.0) / 1.4));
          return 1.28 + Math.max(0, 1 - (bi * bi) / 11) * 0.72 + 0.08;
        }
        // Lac du Golf hors passerelle : non marchable (empêche avatar et chiens de patauger sous la passerelle)
        const lakeNorm = Math.pow((x - 28.0) / 7.5, 2) + Math.pow((z + 79.5) / 4.45, 2);
        if (lakeNorm < 1.0) return -0.5;
        // Terrasse blanche du Club-House (dessus exact = 1.31)
        if (x >= 28.2 && x <= 39.8 && z >= -70.4 && z <= -62.6) return 1.31;
        // Héliport VIP du Country Club (x = 49, z = -69, rayon 3.55 -> dessus disque 1.37)
        if (Math.hypot(x - 49, z - (-69)) <= 3.55) {
          return hasPlacedHelipadAt('heli_2') ? 1.37 : 1.18;
        }
        return 1.17;
      }
    }

    if (hasCircuit) {
      if (x >= -92.0 && x <= -36.0 && z >= -56.0 && z <= -14.0) return 0.28;
      if (x >= -50.0 && x <= -24.0 && z >= -15.2 && z <= -10.0) return 0.28;
    }
    const minZHill = hasNorth ? -42.0 : -29.5;

    // Aérodrome Privé & bretelle d'accès
    if (x >= 36.2 && x <= 59.8 && z >= -28.6 && z <= -15.4) {
      return 1.12;
    }
    if (x >= 40.4 && x <= 45.6 && z >= -16.4 && z <= -9.2) {
      return 1.12;
    }
    // Hauteurs panoramiques Nord + rampes d'accès (z = -14.3 .. -18.5)
    if (z <= -14.3 && z >= minZHill && x >= -29 && x <= 29) {
      if (z > -18.5) {
        const f = Math.min(1, Math.max(0, (-14.3 - z) / 4.2));
        return 0.26 + f * (2.60 - 0.26);
      }
      return 2.60;
    }
    // Rampe bitumée vers le Cap Privé (x = 25.7 .. 28.1, z = -0.3 .. 3.3)
    if (x >= 25.7 && x < 28.1 && z >= -0.3 && z <= 3.3) {
      const f = Math.min(1, Math.max(0, (x - 25.7) / 2.4));
      return 0.26 + f * (1.10 - 0.26);
    }
    // Cap Privé (x = 27.6 .. 48.0, dessus exact = 1.10, Héliport du Cap = 1.37)
    if (x >= 27.6 && x <= 48.0 && z >= -10.5 && z <= 13.5) {
      if (Math.hypot(x - 43, z - 1.5) <= 3.55) {
        return hasPlacedHelipadAt('heli_1') ? 1.37 : 1.18;
      }
      return 1.10;
    }
    // Extension Île Privée + Pont courbé (face supérieure +0.14)
    if (hasIsland) {
      if (x >= 37.6 && x <= 42.4 && z >= 12.0 && z <= 21.6) {
        const f = Math.max(0, Math.min(1, (z - 12.2) / 9.0));
        return 1.05 + Math.sin(f * Math.PI) * 1.15 + 0.14;
      }
      if (x >= 33.0 && x <= 57.5 && z >= 20.0 && z <= 40.8) {
        return 1.10;
      }
      if (x >= 44.5 && x <= 54.0 && z >= 38.4 && z <= 43.8) {
        return 0.20;
      }
    }
    // Marina & Plage
    if (z > 13.8 && z <= 28.5) {
      const onAccess = Math.abs(x - 1) < 2.2 && z <= 20.5;
      const onMainJetty = x >= -19.5 && x <= 26.5 && z >= 17.4 && z <= 20.4;
      const onPier = z >= 18.5 && z <= 28.2 && (
        Math.abs(x - (-18)) < 1.3 || Math.abs(x - (-9.5)) < 1.3 ||
        Math.abs(x - 1.5) < 1.3 || Math.abs(x - 12.5) < 1.3 ||
        (x >= 13.5 && x <= 26.5 && z >= 19.6 && z <= 22.5)
      );
      if (onAccess || onMainJetty || onPier) return 0.21;
      if (z <= 17.2 && x >= minXLand && x <= 29) return 0.12;
      return -0.5;
    }
    // Cœur côtier, routes & promenade (dessus exact = 0.26)
    if (x >= minXLand && x <= 29 && z >= -14.3 && z <= 17.2) return 0.26;
    return -0.5;
  }

  function isWalkable(x, z) {
    const hasCirc = isZoneOpen('ext_circuit');
    const hasGolf = isZoneOpen('ext_golf');
    const hasSub = isZoneOpen('ext_suburb');
    const minX = hasSub ? -135.2 : (hasCirc ? -91.2 : (isZoneOpen('ext_west') ? -50.5 : -28.5));
    const minZ = hasSub ? -101.2 : (hasGolf ? -95.2 : (hasCirc ? -55.2 : (isZoneOpen('ext_north') ? -41.5 : -28.5)));
    const maxX = Math.max(59.4, isZoneOpen('ext_island') ? 57.0 : 46.5);
    const maxZ = isZoneOpen('ext_island') ? 43.6 : 28.2;
    if (x < minX || x > maxX || z < minZ || z > maxZ) return false;
    if (isOnNorthCliffWall(x, z)) return false;
    if (getTerrainHeightAt(x, z) <= -0.2) return false;
    if (isBlockedByBuilding(x, z, 0.45)) return false;
    return true;
  }

  const SAFE_WALK_SPAWN = { x: 2.8, z: 11.4 };

  function findNearestWalkableSpot(x, z) {
    if (isWalkable(x, z)) return { x, z };
    const radii = [0.9, 1.8, 2.7, 3.6, 4.8];
    for (let rIdx = 0; rIdx < radii.length; rIdx++) {
      const r = radii[rIdx];
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const cx = x + Math.cos(ang) * r;
        const cz = z + Math.sin(ang) * r;
        if (isWalkable(cx, cz)) return { x: cx, z: cz };
      }
    }
    return { x: SAFE_WALK_SPAWN.x, z: SAFE_WALK_SPAWN.z };
  }

  function recenterPlayerToPromenade() {
    const B = getBridge();
    if (lifeRuntime.riding) exitVehicle();
    const spot = findNearestWalkableSpot(SAFE_WALK_SPAWN.x, SAFE_WALK_SPAWN.z);
    lifeRuntime.playerPos.x = spot.x;
    lifeRuntime.playerPos.z = spot.z;
    lifeRuntime.playerPos.y = getTerrainHeightAt(spot.x, spot.z);
    lifeRuntime.playerRotY = Math.PI;
    lifeRuntime.playerVelY = 0;
    if (lifeRuntime.playerGroup) {
      lifeRuntime.playerGroup.position.set(lifeRuntime.playerPos.x, lifeRuntime.playerPos.y, lifeRuntime.playerPos.z);
      lifeRuntime.playerGroup.rotation.y = lifeRuntime.playerRotY;
    }
    if (B) {
      const cc = B.getCamCtrl();
      if (cc) {
        cc.desiredTarget.x = lifeRuntime.playerPos.x;
        cc.desiredTarget.y = lifeRuntime.playerPos.y + 1.4;
        cc.desiredTarget.z = lifeRuntime.playerPos.z;
      }
    }
    if (typeof playFX === 'function') playFX('tab');
    if (typeof showToast === 'function') showToast('Avatar recentré sur la promenade 🎯', 'info');
  }

  function isDriveable(x, z) {
    const hasCirc = isZoneOpen('ext_circuit');
    const hasGolf = isZoneOpen('ext_golf');
    const hasSub = isZoneOpen('ext_suburb');
    const minX = hasSub ? -134.8 : (hasCirc ? -90.8 : (isZoneOpen('ext_west') ? -50.0 : -27.0));
    const minZ = hasSub ? -100.8 : (hasGolf ? -94.5 : (hasCirc ? -54.8 : (isZoneOpen('ext_north') ? -40.0 : -26.0)));
    const maxX = Math.max(58.5, isZoneOpen('ext_island') ? 56.0 : 45.0);
    const maxZ = isZoneOpen('ext_island') ? 39.5 : 13.8;
    if (x < minX || x > maxX || z < minZ || z > maxZ) return false;
    if (isOnNorthCliffWall(x, z)) return false;
    if (getTerrainHeightAt(x, z) <= 0.15) return false;
    if (isBlockedByBuilding(x, z, 0.85)) return false;
    return true;
  }

  function isSailable(x, z) {
    // Grande enveloppe navigable : Mer Sud + Estuaire Ouest + Grand Fleuve Nord + Estuaire Est
    if (x < -114.0 || x > 84.5 || z < -78.0 || z > 66.0) return false;

    // 1. Exclure les rives extérieures du Grand Fleuve (Ouest, Nord, Est)
    if (x < -114.5 && z < 17.5) return false;
    if (z < -78.2 && x < -3.0) return false;
    if (z < -74.5 && x > 61.0) return false;
    if (x > 84.2 && z < 17.0) return false;

    // 2. Exclure les terres fermes du cœur de ville (Plage, Cœur côtier, Hauteurs, Cap, Aérodrome)
    if (x > -30.5 && x < 30.5 && z > -31.0 && z < 20.5) return false; // Cœur + Hauteurs + Plage
    if (x > 23.0 && x < 49.5 && z > -12.0 && z < 14.5) return false;  // Cap Privé
    if (x > 34.5 && x < 61.2 && z > -30.0 && z < -14.0) return false; // Aérodrome Privé
    if (Math.hypot(x - (-31), z - 16) < 8.2) return false;            // Pointe du Phare
    if (Math.hypot(x - (-29), z - (-16)) < 6.8) return false;         // Belvédère Monolithe

    // 3. Exclure les extensions terrestres débloquées (les bateaux contournent proprement !)
    if (isZoneOpen('ext_west') && x > -52.5 && x < -28.0 && z > -16.5 && z < 20.5) return false;
    if (isZoneOpen('ext_north') && x > -30.5 && x < 30.5 && z > -43.5 && z < -28.0) return false;
    if (isZoneOpen('ext_circuit') && x > -93.5 && x < -34.5 && z > -57.5 && z < -12.5) return false;
    if (isZoneOpen('ext_island') && x > 31.5 && x < 59.0 && z > 19.0 && z < 41.8) return false;
    if (isZoneOpen('ext_golf') && x > 0.5 && x < 59.5 && z > -97.0 && z < -58.8) return false;

    return true;
  }

  const RIVER_LOOP_WAYPOINTS = [
    { x: 10, z: 44 }, { x: -45, z: 44 }, { x: -88, z: 34 },
    { x: -104, z: 16 }, { x: -104, z: -28 }, { x: -102, z: -66 },
    { x: -54, z: -68 }, { x: -10, z: -58 }, { x: 28, z: -50 },
    { x: 72, z: -46 }, { x: 74, z: -8 }, { x: 74, z: 24 },
    { x: 66, z: 48 }, { x: 35, z: 52 }
  ];

  function sampleRiverLoop(u) {
    const pts = RIVER_LOOP_WAYPOINTS;
    const n = pts.length;
    const segLens = [];
    let totalLen = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      segLens.push(l);
      totalLen += l;
    }
    let d = (((u % 1) + 1) % 1) * totalLen;
    for (let i = 0; i < n; i++) {
      if (d <= segLens[i] || i === n - 1) {
        const a = pts[i], b = pts[(i + 1) % n];
        const f = segLens[i] > 0 ? d / segLens[i] : 0;
        return {
          x: a.x + (b.x - a.x) * f,
          z: a.z + (b.z - a.z) * f,
          angle: Math.atan2(b.x - a.x, b.z - a.z)
        };
      }
      d -= segLens[i];
    }
    return { x: 10, z: 44, angle: -Math.PI / 2 };
  }

  // ==========================================================================
  // 6. TRAFIC AUTONOME DES VÉHICULES (VOITURES, BATEAUX, HÉLICOPTÈRE)
  // ==========================================================================

  const CIRCUIT_WAYPOINTS = [
    { x: -44, z: -20 }, { x: -64, z: -20 }, { x: -82, z: -20 },
    { x: -87, z: -26 }, { x: -87, z: -45 }, { x: -81, z: -51 },
    { x: -60, z: -51 }, { x: -53, z: -47 }, { x: -52, z: -39 },
    { x: -43, z: -38 }, { x: -40, z: -30 }, { x: -40, z: -23 }
  ];

  function sampleCircuitLoop(u) {
    const pts = CIRCUIT_WAYPOINTS;
    const n = pts.length;
    const segLens = [];
    let totalLen = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      segLens.push(l);
      totalLen += l;
    }
    let d = (((u % 1) + 1) % 1) * totalLen;
    for (let i = 0; i < n; i++) {
      if (d <= segLens[i] || i === n - 1) {
        const a = pts[i], b = pts[(i + 1) % n];
        const f = segLens[i] > 0 ? d / segLens[i] : 0;
        return {
          x: a.x + (b.x - a.x) * f,
          z: a.z + (b.z - a.z) * f,
          angle: Math.atan2(-(b.z - a.z), b.x - a.x)
        };
      }
      d -= segLens[i];
    }
    return { x: -64, z: -20, angle: Math.PI };
  }

  function sampleRoadLoop(u) {
    const westOpen = isZoneOpen('ext_west');
    const pts = westOpen ? [
      { x: -46.5, z: 9.4 },
      { x: 21.5, z: 9.4 },
      { x: 24.0, z: 7.2 },
      { x: 24.0, z: -10.2 },
      { x: 21.5, z: -12.6 },
      { x: -46.5, z: -12.6 },
      { x: -49.2, z: -10.2 },
      { x: -49.2, z: 7.2 }
    ] : ROAD_WAYPOINTS;
    const n = pts.length;
    const segLens = [];
    let totalLen = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      segLens.push(l);
      totalLen += l;
    }
    let d = (((u % 1) + 1) % 1) * totalLen;
    for (let i = 0; i < n; i++) {
      if (d <= segLens[i] || i === n - 1) {
        const a = pts[i];
        const b = pts[(i + 1) % n];
        const f = segLens[i] > 0 ? d / segLens[i] : 0;
        const x = a.x + (b.x - a.x) * f;
        const z = a.z + (b.z - a.z) * f;
        const angle = Math.atan2(-(b.z - a.z), b.x - a.x); // Voitures orientées +X
        return { x, z, angle };
      }
      d -= segLens[i];
    }
    return { x: 0, z: 9.4, angle: 0 };
  }

  function spinVehicleWheels(group, amount) {
    if (!group || !group.userData || !Array.isArray(group.userData.wheels)) return;
    group.userData.wheels.forEach(w => {
      if (w.userData && w.userData.spinAxis === 'x') {
        w.rotation.x += amount;
      } else {
        w.rotation.z -= amount;
      }
    });
  }

  function initTrafficStates() {
    const B = getBridge();
    if (!B) return;
    const q = B.ensureQuartierState();
    const oldStates = lifeRuntime.trafficStates || {};
    const nextStates = {};
    let carIdx = 0;
    let boatIdx = 0;
    let heliIdx = 0;

    const allCars = (q.placements || []).filter(p => VEHICLE_SPECS[p.itemId] && VEHICLE_SPECS[p.itemId].kind === 'car');
    const allBoats = (q.placements || []).filter(p => VEHICLE_SPECS[p.itemId] && VEHICLE_SPECS[p.itemId].kind === 'boat');
    const carStep = 1 / Math.max(1, allCars.length);
    const boatStep = 1 / Math.max(1, allBoats.length);

    (q.placements || []).forEach(p => {
      const spec = VEHICLE_SPECS[p.itemId];
      if (!spec) return;
      if (oldStates[p.id]) {
        nextStates[p.id] = oldStates[p.id];
      } else {
        if (spec.kind === 'car') {
          nextStates[p.id] = { kind: 'car', progress: (carIdx * carStep) % 1, curSpeed: spec.cruiseSpeed };
          carIdx++;
        } else if (spec.kind === 'boat') {
          nextStates[p.id] = { kind: 'boat', progress: (boatIdx * boatStep) % 1, curSpeed: spec.cruiseSpeed, angle: boatIdx * 1.9, radiusX: 20 + boatIdx * 4.5, radiusZ: 7.5 + boatIdx * 2.2 };
          boatIdx++;
        } else if (spec.kind === 'heli') {
          nextStates[p.id] = { kind: 'heli', angle: heliIdx * 2.0 };
          heliIdx++;
        } else if (spec.kind === 'jet') {
          nextStates[p.id] = { kind: 'jet', angle: 0.5 };
        }
      }
    });
    lifeRuntime.trafficStates = nextStates;
  }

  function parkAllTrafficVehicles() {
    const B = getBridge();
    if (!B) return;
    const q = B.ensureQuartierState();
    const groups = B.getPlacementGroups();
    (q.placements || []).forEach(p => {
      if (lifeRuntime.riding && lifeRuntime.riding.placementId === p.id) return;
      const spec = VEHICLE_SPECS[p.itemId];
      const grp = groups[p.id];
      const slot = B.getSlotById(p.slotId);
      if (!spec || !grp || !slot) return;
      grp.position.set(slot.x, slot.y + 0.08, slot.z);
      grp.rotation.set(0, ((Number(p.rotation) || 0) * Math.PI) / 180, 0);
    });
  }

  function updateAutonomousTraffic(dt, t) {
    if (!lifeRuntime.trafficEnabled) return;
    const B = getBridge();
    if (!B) return;
    const q = B.ensureQuartierState();
    const groups = B.getPlacementGroups();
    const placements = q.placements || [];

    // Regrouper voitures (boucle côtière vs circuit) et bateaux pour maintenir une vraie distance de sécurité !
    const roadLoopLen = isZoneOpen('ext_west') ? 186 : 138;
    const circuitLoopLen = 165;
    const riverLoopLen = 520;

    const roadCars = [];
    const circuitCars = [];
    const riverBoats = [];

    placements.forEach(p => {
      if (lifeRuntime.riding && lifeRuntime.riding.placementId === p.id) return;
      const spec = VEHICLE_SPECS[p.itemId];
      const grp = groups[p.id];
      const st = lifeRuntime.trafficStates[p.id];
      if (!spec || !grp || !st) return;
      if (spec.kind === 'car') {
        const slotObj = B.getSlotById ? B.getSlotById(p.slotId) : null;
        const onCircuit = Boolean(slotObj && slotObj.extId === 'ext_circuit' && isZoneOpen('ext_circuit'));
        if (onCircuit) circuitCars.push({ p, spec, grp, st });
        else roadCars.push({ p, spec, grp, st });
      } else if (spec.kind === 'boat') {
        riverBoats.push({ p, spec, grp, st });
      }
    });

    // Liste des obstacles piétons / avatar sur la chaussée pour freinage automatique
    const roadObstacles = [];
    if (lifeRuntime.mode === 'walk') {
      if (lifeRuntime.riding && lifeRuntime.riding.kind === 'car' && lifeRuntime.riding.group) {
        roadObstacles.push({ x: lifeRuntime.riding.group.position.x, z: lifeRuntime.riding.group.position.z, r: 3.6 });
      } else if (!lifeRuntime.riding) {
        roadObstacles.push({ x: lifeRuntime.playerPos.x, z: lifeRuntime.playerPos.z, r: 2.0 });
      }
    }
    if (lifeRuntime.spouseEntity && lifeRuntime.spouseEntity.pos) {
      roadObstacles.push({ x: lifeRuntime.spouseEntity.pos.x, z: lifeRuntime.spouseEntity.pos.z, r: 1.8 });
    }
    (lifeRuntime.npcEntities || []).forEach(n => {
      if (n && n.pos) roadObstacles.push({ x: n.pos.x, z: n.pos.z, r: 1.7 });
    });

    const computeSafeLoopSpeed = (entry, peers, loopLen, baseSpeed, minGapM, checkObstacles) => {
      const myProg = ((entry.st.progress || 0) % 1 + 1) % 1;
      let targetSpeed = baseSpeed;
      let nearestGapM = Infinity;
      let leaderSpeed = baseSpeed;

      for (let i = 0; i < peers.length; i++) {
        const other = peers[i];
        if (other === entry) continue;
        const oProg = ((other.st.progress || 0) % 1 + 1) % 1;
        let dProg = oProg - myProg;
        if (dProg <= 0) dProg += 1;
        const gapM = dProg * loopLen;
        if (gapM < nearestGapM) {
          nearestGapM = gapM;
          leaderSpeed = typeof other.st.curSpeed === 'number' ? other.st.curSpeed : baseSpeed;
        }
      }

      const slowZone = minGapM * 2.1;
      if (nearestGapM < minGapM) {
        targetSpeed = 0;
      } else if (nearestGapM < slowZone) {
        const ratio = (nearestGapM - minGapM) / (slowZone - minGapM);
        targetSpeed = Math.min(baseSpeed, leaderSpeed + (baseSpeed - leaderSpeed) * ratio * 0.65);
        targetSpeed = Math.min(targetSpeed, baseSpeed * (0.15 + 0.85 * ratio));
      }

      if (checkObstacles && entry.grp) {
        const cx = entry.grp.position.x;
        const cz = entry.grp.position.z;
        const fwdX = Math.cos(entry.grp.rotation.y);
        const fwdZ = -Math.sin(entry.grp.rotation.y);
        for (let i = 0; i < roadObstacles.length; i++) {
          const ob = roadObstacles[i];
          const dx = ob.x - cx;
          const dz = ob.z - cz;
          const along = dx * fwdX + dz * fwdZ;
          const lateral = Math.abs(-dx * fwdZ + dz * fwdX);
          if (along > 0.6 && along < 5.6 + ob.r && lateral < ob.r + 1.1) {
            if (along < 2.8 + ob.r) {
              targetSpeed = 0;
              break;
            }
            const f = (along - (2.8 + ob.r)) / 2.8;
            targetSpeed = Math.min(targetSpeed, baseSpeed * f);
          }
        }
      }

      const prevSpd = typeof entry.st.curSpeed === 'number' ? entry.st.curSpeed : baseSpeed;
      const accel = targetSpeed < prevSpd ? 9.5 : 4.2;
      entry.st.curSpeed = prevSpd + (targetSpeed - prevSpd) * Math.min(1, dt * accel);
      return Math.max(0, entry.st.curSpeed);
    };

    const advanceCars = (list, loopLen, onCircuit) => {
      const minGapM = onCircuit ? 9.5 : 7.8;
      list.forEach(entry => {
        const baseSpd = onCircuit ? entry.spec.cruiseSpeed * 1.45 : entry.spec.cruiseSpeed;
        const spd = computeSafeLoopSpeed(entry, list, loopLen, baseSpd, minGapM, !onCircuit);
        entry.st.progress = ((entry.st.progress || 0) + (spd / loopLen) * dt) % 1;
        const pose = onCircuit ? sampleCircuitLoop(entry.st.progress) : sampleRoadLoop(entry.st.progress);
        entry.grp.position.set(pose.x, 0.28, pose.z);
        let diff = pose.angle - entry.grp.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        entry.grp.rotation.y += diff * Math.min(1, dt * 8.5);
        entry.grp.rotation.x = 0;
        entry.grp.rotation.z = 0;
        spinVehicleWheels(entry.grp, spd * dt * 2.1);
      });
    };

    advanceCars(roadCars, roadLoopLen, false);
    advanceCars(circuitCars, circuitLoopLen, true);

    riverBoats.forEach(entry => {
      if (typeof entry.st.progress !== 'number') entry.st.progress = 0;
      const baseSpd = entry.spec.cruiseSpeed * 2.2;
      const spd = computeSafeLoopSpeed(entry, riverBoats, riverLoopLen, baseSpd, 22.0, false);
      entry.st.progress = (entry.st.progress + (spd / riverLoopLen) * dt) % 1;
      const pose = sampleRiverLoop(entry.st.progress);
      entry.grp.position.set(pose.x, -0.32 + Math.sin(t * 2.2 + entry.st.progress * 20) * 0.08, pose.z);
      let bDiff = pose.angle - entry.grp.rotation.y;
      while (bDiff > Math.PI) bDiff -= Math.PI * 2;
      while (bDiff < -Math.PI) bDiff += Math.PI * 2;
      entry.grp.rotation.y += bDiff * Math.min(1, dt * 4.5);
      entry.grp.rotation.z = Math.sin(t * 1.6 + entry.st.progress * 18) * 0.035;
      if (spd > 1 && Math.random() < 0.12) {
        spawnVehicleSpark(pose.x, -0.36, pose.z, 0xE0F2FE);
      }
    });

    placements.forEach(p => {
      if (lifeRuntime.riding && lifeRuntime.riding.placementId === p.id) return;
      const spec = VEHICLE_SPECS[p.itemId];
      const grp = groups[p.id];
      const st = lifeRuntime.trafficStates[p.id];
      if (!spec || !grp || !st) return;

      if (spec.kind === 'heli') {
        st.angle += 0.24 * dt;
        const hx = 6 + Math.cos(st.angle) * 26;
        const hz = 0 + Math.sin(st.angle * 2) * 14;
        const dx = -Math.sin(st.angle) * 26;
        const dz = 2 * Math.cos(st.angle * 2) * 14;
        grp.position.set(hx, 14.5 + Math.sin(t * 1.8) * 0.45, hz);
        grp.rotation.y = Math.atan2(dx, dz);
        grp.rotation.x = 0.08;
      } else if (spec.kind === 'jet') {
        st.angle += 0.28 * dt;
        const jx = 4 + Math.cos(st.angle) * 44;
        const jz = 0 + Math.sin(st.angle) * 32;
        const dx = -Math.sin(st.angle) * 44;
        const dz = Math.cos(st.angle) * 32;
        grp.position.set(jx, 21.5 + Math.sin(t * 1.4) * 0.6, jz);
        grp.rotation.y = Math.atan2(dx, dz);
        grp.rotation.z = -0.22;
        if (Math.random() < 0.22) {
          spawnVehicleSpark(jx, 21.5, jz, 0xF8FAFC);
        }
      }
    });
  }

  // ==========================================================================
  // 7. CONSTRUCTION DES ENTITÉS VIVANTES
  // ==========================================================================

  function getHomeAnchorPos() {
    const B = getBridge();
    if (!B) return { x: -4, y: 0.25, z: 6 };
    const q = B.ensureQuartierState();
    const housingOrder = ['gratte_ciel', 'manoir', 'villa', 'tour', 'immeuble', 'maison', 'studio_moderne', 'studio', 'yourte'];
    for (const hId of housingOrder) {
      const pl = (q.placements || []).find(p => p.itemId === hId);
      if (pl) {
        const slot = B.getSlotById(pl.slotId);
        if (slot) return { x: slot.x, y: slot.y, z: slot.z + 4.4 };
      }
    }
    return { x: -4, y: 0.25, z: 11.4 };
  }

  function hasFamilyHousing() {
    const B = getBridge();
    if (!B) return false;
    const q = B.ensureQuartierState();
    return (q.placements || []).some(p => FAMILY_HOUSING_IDS.includes(p.itemId));
  }

  function rebuildPlayerAvatar() {
    const B = getBridge();
    const scene = B ? B.getScene() : null;
    if (!scene) return;
    if (lifeRuntime.playerGroup) {
      scene.remove(lifeRuntime.playerGroup);
      lifeRuntime.playerGroup = null;
    }
    const L = ensureLifeData();
    if (!L) return;
    const av = L.avatar;
    const hScale = av.heightMode === 'petit' ? 0.92 : (av.heightMode === 'grand' ? 1.15 : 1.04);
    const grp = buildCharacterMesh({
      gender: av.gender || 'homme',
      silhouette: av.silhouette || 'classic',
      outfitStyle: av.outfitStyle || (av.gender === 'femme' ? 'robe' : 'pantalon'),
      topStyle: av.topStyle || 'tshirt',
      beard: Boolean(av.beard),
      beardStyle: av.beardStyle || (av.beard ? 'barbe' : 'none'),
      skinHex: lookupHex(SKIN_TONES, av.skin, 0xE8B48A),
      eyeHex: lookupHex(EYE_COLORS, av.eyeColor, 0x0F172A),
      hairStyle: av.hair || 'court',
      hairHex: lookupHex(HAIR_COLORS, av.hairColor, 0x6B4226),
      topHex: lookupHex(OUTFIT_COLORS, av.topColor, 0x2563EB),
      bottomHex: lookupHex(BOTTOM_COLORS, av.bottomColor, 0x1E293B),
      shoeHex: lookupHex(SHOE_COLORS, av.shoeColor, 0x1E293B),
      hat: av.hat || 'none',
      glasses: av.glasses || 'none',
      backItem: av.backItem || 'none',
      isPlayer: true,
      scale: hScale
    });
    grp.position.set(lifeRuntime.playerPos.x, lifeRuntime.playerPos.y, lifeRuntime.playerPos.z);
    grp.rotation.y = lifeRuntime.playerRotY;
    grp.visible = (lifeRuntime.mode === 'walk' && !lifeRuntime.riding);
    scene.add(grp);
    lifeRuntime.playerGroup = grp;
  }

  function getActiveNpcCount() {
    const B = getBridge();
    if (!B) return 4;
    const q = B.ensureQuartierState();
    let count = 4;
    (q.placements || []).forEach(p => {
      if (p.itemId === 'immeuble' || p.itemId === 'tour' || p.itemId === 'gratte_ciel') count += 2;
      else if (['studio', 'maison', 'villa', 'manoir', 'cafe', 'parc', 'yourte', 'studio_moderne', 'grande_roue', 'montagne_russe', 'aire_jeux', 'basket', 'piscine_olympique'].includes(p.itemId)) count += 1;
    });
    if (B && typeof B.getCityStats === 'function') {
      const cs = B.getCityStats();
      if (cs && cs.happiness >= 80) count += 2;
    }
    return Math.min(NPC_ROSTER.length, count);
  }

  function getPlaygroundAnchorPos() {
    const B = getBridge();
    if (!B) return null;
    const q = B.ensureQuartierState();
    const pl = (q.placements || []).find(p => p.itemId === 'aire_jeux');
    if (!pl) return null;
    const slot = B.getSlotById(pl.slotId);
    return slot ? { x: slot.x, y: slot.y, z: slot.z + 3.2 } : null;
  }

  function rebuildLivingEntities() {
    const B = getBridge();
    const scene = B ? B.getScene() : null;
    if (!scene) return;
    const L = ensureLifeData();
    if (!L) return;

    lifeRuntime.npcEntities.forEach(e => scene.remove(e.group));
    lifeRuntime.npcEntities = [];
    if (lifeRuntime.spouseEntity) {
      scene.remove(lifeRuntime.spouseEntity.group);
      lifeRuntime.spouseEntity = null;
    }
    lifeRuntime.childEntities.forEach(e => scene.remove(e.group));
    lifeRuntime.childEntities = [];
    lifeRuntime.petEntities.forEach(pe => scene.remove(pe.group));
    lifeRuntime.petEntities = [];

    const spouseId = L.spouse ? L.spouse.id : null;
    const maxNpc = getActiveNpcCount();
    const candidates = NPC_ROSTER.filter(n => n.id !== spouseId).slice(0, maxNpc);
    const spawnPts = [
      [-14, 12.0], [-4, 12.2], [7, 12.0], [16, 12.2],
      [-12, -1.5], [12, -1.5], [-6, 14.5], [10, 14.5]
    ];

    candidates.forEach((def, idx) => {
      const grp = buildCharacterMesh({
        npcId: def.id,
        gender: def.gender,
        silhouette: def.silhouette,
        outfitStyle: def.outfitStyle,
        beard: Boolean(def.beard),
        skinHex: def.skin,
        hairStyle: def.hair,
        hairHex: def.hairColor,
        topHex: def.top,
        bottomHex: def.bottom,
        scale: 0.98
      });
      const [sx, sz] = spawnPts[idx % spawnPts.length];
      const sy = getTerrainHeightAt(sx, sz);
      grp.position.set(sx, sy, sz);
      scene.add(grp);
      lifeRuntime.npcEntities.push({
        def,
        group: grp,
        pos: { x: sx, y: sy, z: sz },
        rotY: Math.random() * Math.PI * 2,
        target: { x: sx + (Math.random() - 0.5) * 14, z: 11.8 + (Math.random() - 0.5) * 2.4 },
        waitTimer: Math.random() * 2,
        phase: Math.random() * 6
      });
    });

    const homeAnchor = getHomeAnchorPos();

    if (L.spouse) {
      const sp = L.spouse;
      const grp = buildCharacterMesh({
        npcId: sp.id,
        gender: sp.gender || (sp.silhouette === 'slim' ? 'femme' : 'homme'),
        silhouette: sp.silhouette || 'slim',
        outfitStyle: sp.outfitStyle || (sp.silhouette === 'slim' ? 'robe' : 'pantalon'),
        beard: Boolean(sp.beard),
        skinHex: sp.skin || 0xFCD5B5,
        hairStyle: sp.hair || 'long',
        hairHex: sp.hairColor || 0x6B4226,
        topHex: sp.top || 0xEC4899,
        bottomHex: sp.bottom || 0x1E293B,
        isSpouse: true,
        scale: 1.0
      });
      const sx = homeAnchor.x + 1.8;
      const sz = Math.min(13.2, homeAnchor.z);
      const sy = getTerrainHeightAt(sx, sz);
      grp.position.set(sx, sy, sz);
      scene.add(grp);
      lifeRuntime.spouseEntity = {
        group: grp,
        pos: { x: sx, y: sy, z: sz },
        rotY: 0,
        target: { x: sx, z: sz },
        phase: 0
      };
    }

    const stageScales = [0.48, 0.68, 0.86];
    (L.children || []).forEach((ch, idx) => {
      const sc = stageScales[Math.max(0, Math.min(2, Number(ch.stage) || 0))];
      const grp = buildCharacterMesh({
        gender: idx % 2 === 0 ? 'homme' : 'femme',
        silhouette: 'classic',
        outfitStyle: 'short',
        skinHex: lookupHex(SKIN_TONES, L.avatar.skin, 0xE8B48A),
        hairStyle: ch.stage === 0 ? 'boucle' : 'court',
        hairHex: lookupHex(HAIR_COLORS, ch.hairColor, 0x6B4226),
        topHex: lookupHex(OUTFIT_COLORS, ch.topColor, 0x10B981),
        bottomHex: 0x334155,
        scale: sc
      });
      const cx = homeAnchor.x - 1.5 + idx * 1.4;
      const cz = Math.min(13.0, homeAnchor.z + 1.1);
      const cy = getTerrainHeightAt(cx, cz);
      grp.position.set(cx, cy, cz);
      scene.add(grp);
      lifeRuntime.childEntities.push({
        data: ch,
        group: grp,
        pos: { x: cx, y: cy, z: cz },
        rotY: 0,
        target: { x: cx + (Math.random() - 0.5) * 6, z: cz + (Math.random() - 0.5) * 4 },
        phase: idx * 2.1
      });
    });

    (L.pets || []).forEach((pet, idx) => {
      const isCat = pet.type === 'cat';
      const coatHex = isCat
        ? lookupHex(CAT_COATS, pet.coat, 0xEA580C)
        : lookupHex(DOG_COATS, pet.coat, 0xEAB308);
      const grp = isCat ? buildCatMesh(coatHex) : buildDogMesh(coatHex);
      const angleOff = idx * 1.15;
      const dx = lifeRuntime.playerPos.x - Math.cos(angleOff) * (1.5 + idx * 0.45);
      const dz = lifeRuntime.playerPos.z + Math.sin(angleOff) * (1.2 + idx * 0.4);
      const dy = getTerrainHeightAt(dx, dz);
      grp.position.set(dx, dy, dz);
      scene.add(grp);
      lifeRuntime.petEntities.push({
        id: (pet && pet.id) ? pet.id : ('pet_' + idx),
        pet,
        isCat,
        idx,
        group: grp,
        pos: { x: dx, y: dy, z: dz },
        rotY: 0,
        phase: idx * 1.3,
        happyTimer: 0
      });
    });

    initTrafficStates();
  }

  // ==========================================================================
  // 8. CONDUITE, NAVIGATION & VOL
  // ==========================================================================

  function enterVehicle(placementId) {
    const B = getBridge();
    if (!B) return;
    const pl = B.getPlacementById(placementId);
    if (!pl) return;
    const spec = VEHICLE_SPECS[pl.itemId];
    const groups = B.getPlacementGroups();
    const grp = groups[placementId];
    const slot = B.getSlotById(pl.slotId);
    if (!spec || !grp || !slot) return;

    if (lifeRuntime.mode !== 'walk') setQuartierMode('walk');

    lifeRuntime.riding = {
      placementId,
      itemId: pl.itemId,
      kind: spec.kind,
      engineType: spec.engineType,
      slotId: pl.slotId,
      origX: slot.x,
      origY: slot.y + 0.08,
      origZ: slot.z,
      origRot: ((Number(pl.rotation) || 0) * Math.PI) / 180,
      group: grp,
      speed: 0,
      altitude: grp.position.y
    };

    const isTwoWheeler = pl.itemId === 'moto' || pl.itemId === 'scooter';
    if (lifeRuntime.playerGroup) {
      lifeRuntime.playerGroup.visible = isTwoWheeler;
      if (isTwoWheeler) lifeRuntime.playerGroup.scale.setScalar(0.84);
    }
    if ((spec.kind === 'heli' || spec.kind === 'jet') && typeof B.setAerialExposure === 'function') {
      B.setAerialExposure(0.66);
    }
    if (spec.kind === 'boat' && !isSailable(grp.position.x, grp.position.z)) {
      grp.position.z = Math.max(23.5, grp.position.z);
      grp.position.x = Math.max(-44, Math.min(50, grp.position.x));
    }
    lifeRuntime.playerPos.x = grp.position.x;
    lifeRuntime.playerPos.y = grp.position.y;
    lifeRuntime.playerPos.z = grp.position.z;
    lifeRuntime.playerRotY = grp.rotation.y;

    startOceanAmbience();
    updateVehicleEngineSound(spec.engineType, 0.15);
    if (typeof playFX === 'function') playFX('success');
    const it = B.getCatalogItem(pl.itemId);
    const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const ctrlHint = isTouch ? 'Utilisez le joystick tactile.' : 'Utilisez ZQSD / Flèches ou le joystick.';
    const msgMap = {
      car: isTwoWheeler
        ? `En selle : ${it ? it.name : pl.itemId} ! ${ctrlHint}`
        : `Au volant : ${it ? it.name : pl.itemId} ! ${ctrlHint}`,
      boat: `À la barre : ${it ? it.name : pl.itemId} ! Explorez toute la baie.`,
      heli: `Décollage en cours ! Survolez votre ville côtière en 3D.`,
      jet: `✈️ Décollage en Jet Privé ! Survolez toute la côte à haute altitude !`,
      ferris: `🎡 Bienvenue à bord de la Grande Roue ! Profitez du panorama à 360° sur la côte.`,
      coaster: `🎢 Attachez vos ceintures ! Tour de Montagne Russe en cours !`
    };
    if (typeof showToast === 'function') showToast(msgMap[spec.kind], 'success');
    updateWalkHUD();
  }

  function exitVehicle() {
    const R = lifeRuntime.riding;
    if (!R) return;
    const B = getBridge();
    stopVehicleEngineSound();

    if (!lifeRuntime.trafficEnabled && R.kind !== 'ferris' && R.kind !== 'coaster') {
      R.group.position.set(R.origX, R.origY, R.origZ);
      R.group.rotation.set(0, R.origRot, 0);
    }

    if (R.kind === 'ferris' || R.kind === 'coaster') {
      lifeRuntime.playerPos.x = R.origX;
      lifeRuntime.playerPos.z = Math.min(13.2, R.origZ + 4.4);
      lifeRuntime.playerPos.y = getTerrainHeightAt(lifeRuntime.playerPos.x, lifeRuntime.playerPos.z);
    } else if (R.kind === 'boat') {
      if (isZoneOpen('ext_island') && R.group.position.x > 30 && R.group.position.z > 20) {
        lifeRuntime.playerPos.x = 46.0;
        lifeRuntime.playerPos.z = 39.4;
      } else {
        lifeRuntime.playerPos.x = Math.max(-18, Math.min(20, R.origX));
        lifeRuntime.playerPos.z = 19.0;
      }
      lifeRuntime.playerPos.y = getTerrainHeightAt(lifeRuntime.playerPos.x, lifeRuntime.playerPos.z);
    } else if (R.kind === 'heli' || R.kind === 'jet') {
      lifeRuntime.playerPos.x = R.origX;
      lifeRuntime.playerPos.z = R.origZ + 4.0;
      lifeRuntime.playerPos.y = getTerrainHeightAt(lifeRuntime.playerPos.x, lifeRuntime.playerPos.z);
    } else {
      const ex = R.group.position.x;
      const ez = R.group.position.z + 1.8;
      lifeRuntime.playerPos.x = isWalkable(ex, ez) ? ex : R.origX;
      lifeRuntime.playerPos.z = isWalkable(ex, ez) ? ez : R.origZ + 1.6;
      lifeRuntime.playerPos.y = getTerrainHeightAt(lifeRuntime.playerPos.x, lifeRuntime.playerPos.z);
    }

    if (B && typeof B.setAerialExposure === 'function') B.setAerialExposure(1.0);
    stopRoadChallenge(false);
    lifeRuntime.riding = null;
    if (lifeRuntime.playerGroup) {
      lifeRuntime.playerGroup.scale.setScalar(1.0);
      lifeRuntime.playerGroup.position.set(lifeRuntime.playerPos.x, lifeRuntime.playerPos.y, lifeRuntime.playerPos.z);
      lifeRuntime.playerGroup.visible = (lifeRuntime.mode === 'walk');
    }
    if (typeof playFX === 'function') playFX('tab');
    if (typeof showToast === 'function') showToast('Vous êtes descendu du véhicule.', 'info');
    if (B) B.renderQuartierHUD();
    updateWalkHUD();
  }

  // ==========================================================================
  // 9. INTERACTIONS SOCIALES, MARIAGE, ENFANTS & CHIEN
  // ==========================================================================

  function spendLifePE(cost, historyLabel) {
    const B = getBridge();
    if (!B) return false;
    const econ = B.getQuartierEconomy();
    if (econ.isOverdraft) {
      if (typeof showToast === 'function') showToast('Action bloquée en mode Découvert : revenez en solde positif d’abord.', 'error');
      return false;
    }
    if (econ.balancePE < cost) {
      if (typeof showToast === 'function') showToast(`Solde insuffisant : il manque ${B.formatPE(cost - econ.balancePE)}.`, 'error');
      return false;
    }
    const q = B.ensureQuartierState();
    q.totalSpent = Math.round((Number(q.totalSpent) || 0) + cost);
    q.history.unshift({
      date: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10),
      type: 'buy',
      label: historyLabel,
      delta: -cost
    });
    if (q.history.length > 40) q.history = q.history.slice(0, 40);
    return true;
  }

  function talkToNpc(npcId) {
    const L = ensureLifeData();
    const B = getBridge();
    const def = NPC_ROSTER.find(n => n.id === npcId);
    if (!L || !def) return;
    playNpcVoiceChirp(def.gender === 'femme');
    // Déclenche le salut animé (Wave) du PNJ / conjoint en mode Réaliste !
    const talkEnt = (L.spouse && L.spouse.id === npcId)
      ? lifeRuntime.spouseEntity
      : lifeRuntime.npcEntities.find(e => e.def && e.def.id === npcId);
    if (talkEnt && talkEnt.group) {
      talkEnt.group.userData.waveTimer = 2.4;
      talkEnt.waitTimer = Math.max(talkEnt.waitTimer || 0, 2.5);
      const dxP = lifeRuntime.playerPos.x - talkEnt.pos.x;
      const dzP = lifeRuntime.playerPos.z - talkEnt.pos.z;
      if (Math.hypot(dxP, dzP) > 0.1) {
        talkEnt.rotY = Math.atan2(dxP, dzP);
        talkEnt.group.rotation.y = talkEnt.rotY;
      }
    }
    if (L.spouse && L.spouse.id === npcId) {
      if (typeof showToast === 'function') showToast(`💕 ${L.spouse.name} : « Tellement heureux(se) de vivre ici avec toi ! »`, 'success');
      return;
    }
    const cur = Number(L.affinities[npcId] || 0);
    const next = Math.min(3, cur + 1);
    L.affinities[npcId] = next;
    lifeRuntime.selectedNpcId = npcId;
    if (typeof saveState === 'function') saveState();
    const hearts = '❤️'.repeat(next) + '🤍'.repeat(3 - next);
    const happyBoost = B && typeof B.getCityStats === 'function' && B.getCityStats().happiness >= 80;
    let extraQuest = '';
    if (typeof window.getNpcMiniQuests === 'function') {
      const mq = window.getNpcMiniQuests().find(x => x.npcId === npcId);
      if (mq && !mq.claimed) {
        extraQuest = mq.done
          ? ` — 🎁 Quête « ${mq.title} » prête à réclamer dans Voisins !`
          : ` — 📌 Mission : ${mq.desc}`;
      }
    }
    const quote = happyBoost ? `${def.quote} On adore vivre ici, quel bonheur ! ✨` : def.quote;
    if (typeof showToast === 'function') {
      showToast(`${def.name} : « ${quote} » (${hearts})${extraQuest}`, 'success');
    }
    if (B) B.renderQuartierHUD();
  }

  function giftNpc(npcId) {
    const L = ensureLifeData();
    const B = getBridge();
    const def = NPC_ROSTER.find(n => n.id === npcId);
    if (!L || !B || !def) return;
    const cur = Number(L.affinities[npcId] || 0);
    if (cur >= 3) {
      if (typeof showToast === 'function') showToast(`${def.name} est déjà à 3 cœurs ❤️❤️❤️ — vous pouvez faire votre demande !`, 'info');
      return;
    }
    if (!spendLifePE(GIFT_COST_PE, `Café / Bouquet offert à ${def.name}`)) return;
    const next = Math.min(3, cur + 1);
    L.affinities[npcId] = next;
    lifeRuntime.selectedNpcId = npcId;
    if (typeof saveState === 'function') saveState();
    playNpcVoiceChirp(def.gender === 'femme');
    if (typeof playFX === 'function') playFX('epargne');
    if (typeof showToast === 'function') showToast(`💐 ${def.name} adore votre attention ! (${'❤️'.repeat(next)}${'🤍'.repeat(3 - next)})`, 'success');
    B.renderQuartierHUD();
  }

  function proposeMarriage(npcId) {
    const L = ensureLifeData();
    const B = getBridge();
    const def = NPC_ROSTER.find(n => n.id === npcId);
    if (!L || !B || !def) return;
    if (L.spouse) {
      if (typeof showToast === 'function') showToast(`Vous êtes déjà marié(e) avec ${L.spouse.name}.`, 'info');
      return;
    }
    if ((Number(L.affinities[npcId]) || 0) < 3) {
      if (typeof showToast === 'function') showToast(`Atteignez 3 cœurs ❤️❤️❤️ avec ${def.name} avant de faire votre demande.`, 'info');
      return;
    }
    if (!confirm(`Demander ${def.name} en mariage ?\n\nCoût de la bague : ${B.formatPE(RING_COST_PE)}\nCérémonie festive sur la plage avec feux d'artifice !`)) return;
    if (!spendLifePE(RING_COST_PE, `Bague & Mariage avec ${def.name}`)) return;

    L.spouse = {
      id: def.id,
      name: def.name,
      gender: def.gender,
      silhouette: def.silhouette,
      outfitStyle: def.outfitStyle,
      beard: Boolean(def.beard),
      skin: def.skin,
      hair: def.hair,
      hairColor: def.hairColor,
      top: def.top,
      bottom: def.bottom,
      marriedAt: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10),
      followPlayer: true
    };
    lifeRuntime.familySubTab = 'home';

    if (typeof saveState === 'function') saveState();
    playWeddingBellsFX();
    launch3DFireworks(1, 3, 15.5, 4);
    if (typeof triggerThemeEffect === 'function') triggerThemeEffect('major');
    if (typeof showToast === 'function') showToast(`💍 Félicitations ! ${def.name} a dit OUI ! Cérémonie sur la plage !`, 'success');

    if (lifeRuntime.mode === 'architect') {
      B.focusCameraOnPoint(1, 2.5, 15.5, 32);
    }
    rebuildLivingEntities();
    B.renderQuartierHUD();
  }

  function addChildToFamily() {
    const L = ensureLifeData();
    const B = getBridge();
    if (!L || !B) return;
    if (!L.spouse) {
      if (typeof showToast === 'function') showToast('Mariez-vous d’abord pour fonder une famille !', 'info');
      return;
    }
    if (!hasFamilyHousing()) {
      if (typeof showToast === 'function') showToast('Achetez au moins une Maison familiale (ou Immeuble/Villa/Manoir) pour accueillir un enfant.', 'error');
      return;
    }
    if (L.children.length >= MAX_CHILDREN) {
      if (typeof showToast === 'function') showToast(`Votre foyer compte déjà ${MAX_CHILDREN} enfants !`, 'info');
      return;
    }
    const defaultNames = ['Léo', 'Mia', 'Noah', 'Lina', 'Jade', 'Milo'];
    const defName = defaultNames[L.children.length % defaultNames.length];
    const entered = prompt('Choisissez le prénom de votre enfant :', defName);
    if (entered === null) return;
    const cleanName = entered.trim() || defName;

    const topColors = ['emeraude', 'corail', 'ambre', 'violet', 'bleu'];
    L.children.push({
      id: 'ch_' + Date.now(),
      name: cleanName,
      stage: 0,
      hairColor: L.avatar.hairColor || 'chatain',
      topColor: topColors[L.children.length % topColors.length]
    });
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('revenu');
    const anchor = getHomeAnchorPos();
    launch3DFireworks(anchor.x, anchor.y + 2, anchor.z, 2);
    if (typeof showToast === 'function') showToast(`🎉 Bienvenue à ${cleanName} dans la famille !`, 'success');
    rebuildLivingEntities();
    B.renderQuartierHUD();
  }

  function growChildStage(childId) {
    const L = ensureLifeData();
    const B = getBridge();
    if (!L || !B) return;
    const ch = L.children.find(c => c.id === childId);
    if (!ch || ch.stage >= 2) return;
    ch.stage = Math.min(2, (Number(ch.stage) || 0) + 1);
    const stageLabels = ['Tout-petit', 'Enfant', 'Adolescent'];
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('epargne');
    if (typeof showToast === 'function') showToast(`🎂 Joyeux anniversaire ${ch.name} ! Stade : ${stageLabels[ch.stage]}.`, 'success');
    rebuildLivingEntities();
    B.renderQuartierHUD();
  }

  function adoptPet(type, coatId) {
    const L = ensureLifeData();
    const B = getBridge();
    if (!L || !B) return;
    if (L.pets.length >= MAX_PETS) {
      if (typeof showToast === 'function') showToast(`Votre foyer compte déjà ${MAX_PETS} animaux compagnons !`, 'info');
      return;
    }
    const isCat = type === 'cat';
    const cost = isCat ? CAT_COST_PE : DOG_COST_PE;
    const defNames = isCat ? ['Neko', 'Mimi', 'Simba', 'Plume', 'Félix'] : ['Pixel', 'Louna', 'Max', 'Nala', 'Rocky'];
    const defName = defNames[L.pets.length % defNames.length];
    const kindLabel = isCat ? 'chat' : 'chien';
    const entered = prompt(`Adopter un ${kindLabel} compagnon (${B.formatPE(cost)}) !\n\nChoisissez son prénom :`, defName);
    if (entered === null) return;
    const cleanName = entered.trim() || defName;
    if (!spendLifePE(cost, `Adoption ${kindLabel} : ${cleanName}`)) return;

    L.pets.push({
      id: 'pet_' + Date.now() + '_' + Math.floor(Math.random() * 100),
      type: isCat ? 'cat' : 'dog',
      name: cleanName,
      coat: coatId || (isCat ? 'roux' : 'golden')
    });
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('revenu');
    if (typeof showToast === 'function') showToast(`${isCat ? '🐱' : '🐶'} ${cleanName} rejoint votre famille !`, 'success');
    rebuildLivingEntities();
    B.renderQuartierHUD();
  }

  function changePetCoat(petId, coatId) {
    const L = ensureLifeData();
    const B = getBridge();
    if (!L || !B) return;
    const pet = (L.pets || []).find(p => p.id === petId);
    if (!pet) return;
    pet.coat = coatId;
    if (typeof saveState === 'function') saveState();
    rebuildLivingEntities();
    B.renderQuartierHUD();
  }

  function divorceSpouse() {
    const L = ensureLifeData();
    const B = getBridge();
    if (!L || !B || !L.spouse) return;
    const econ = B.getQuartierEconomy();
    const fortuneTotal = Math.max(0, econ.balancePE + econ.assetsValuePE);
    const halfFortune = Math.round(fortuneTotal * 0.5);
    const afterBal = econ.balancePE - halfFortune;
    const warnOD = afterBal < 0 ? `\n\n⚠️ Attention : votre solde passera en Mode Découvert (${B.formatPE(afterBal)}) !` : '';

    if (!confirm(`Divorcer de ${L.spouse.name} ?\n\nFortune totale du quartier (Solde + Biens) : ${B.formatPE(fortuneTotal)}\nPart de ${L.spouse.name} (50 %) : -${B.formatPE(halfFortune)}${warnOD}\n\nConfirmer le divorce ?`)) {
      return;
    }

    const exName = L.spouse.name;
    const exId = L.spouse.id;
    const q = B.ensureQuartierState();
    q.totalSpent = Math.round((Number(q.totalSpent) || 0) + halfFortune);
    q.history.unshift({
      date: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10),
      type: 'buy',
      label: `💔 Divorce avec ${exName} (50 % fortune)`,
      delta: -halfFortune
    });
    if (q.history.length > 40) q.history = q.history.slice(0, 40);

    L.spouse = null;
    if (exId && L.affinities) L.affinities[exId] = 0;

    if (typeof saveState === 'function') saveState();
    playDivorceFX();
    if (typeof showToast === 'function') {
      showToast(`💔 Divorce prononcé avec ${exName}. Vous lui cédez ${B.formatPE(halfFortune)} (50 % de votre fortune).`, 'error');
    }
    rebuildLivingEntities();
    B.applySceneAtmosphere();
    B.renderQuartierHUD();
  }

  function toggleSpouseFollow() {
    const L = ensureLifeData();
    const B = getBridge();
    if (!L || !L.spouse) return;
    L.spouse.followPlayer = !L.spouse.followPlayer;
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('tab');
    if (B) B.renderQuartierHUD();
  }

  // ==========================================================================
  // 10. MODE BALADE, CONTRÔLES, JOYSTICK & INTERACTIONS
  // ==========================================================================

  function setQuartierMode(newMode) {
    const B = getBridge();
    if (!B) return;
    const valid = newMode === 'walk' ? 'walk' : 'architect';
    if (valid === 'architect' && lifeRuntime.riding) {
      exitVehicle();
    }
    lifeRuntime.mode = valid;
    lifeRuntime.walkToolsOpen = false;
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('q-walk-active', valid === 'walk');
    }
    if (valid !== 'walk') {
      stopRoadChallenge(false);
      closeSkillChallenge();
    }

    const pads = B.getSlotMeshes();
    Object.values(pads).forEach(pad => {
      if (pad) pad.visible = (valid === 'architect');
    });

    if (valid === 'walk') {
      startOceanAmbience();
      if (typeof window.quartierCancelAction === 'function') window.quartierCancelAction();
      if (!lifeRuntime.playerGroup) rebuildPlayerAvatar();
      if (lifeRuntime.playerGroup) {
        lifeRuntime.playerGroup.visible = !lifeRuntime.riding;
        if (!isWalkable(lifeRuntime.playerPos.x, lifeRuntime.playerPos.z)) {
          const safe = findNearestWalkableSpot(lifeRuntime.playerPos.x, lifeRuntime.playerPos.z);
          lifeRuntime.playerPos.x = safe.x;
          lifeRuntime.playerPos.z = safe.z;
        }
        lifeRuntime.playerPos.y = getTerrainHeightAt(lifeRuntime.playerPos.x, lifeRuntime.playerPos.z);
        lifeRuntime.playerGroup.position.set(lifeRuntime.playerPos.x, lifeRuntime.playerPos.y, lifeRuntime.playerPos.z);
      }
      const cc = B.getCamCtrl();
      cc.desiredRadius = 13.5;
      cc.desiredPhi = 1.15;
      bindWalkControls();
    } else {
      if (lifeRuntime.playerGroup) lifeRuntime.playerGroup.visible = false;
      lifeRuntime.keys = {};
      lifeRuntime.joyVec = { x: 0, y: 0 };
      B.applyCameraPreset('overview');
    }

    if (typeof playFX === 'function') playFX('tab');
    updateWalkHUD();
    B.renderQuartierHUD();
  }

  function bindWalkControls() {
    if (!lifeRuntime.keysBound) {
      lifeRuntime.keysBound = true;
      window.addEventListener('keydown', e => {
        if (lifeRuntime.mode !== 'walk') return;
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        const k = e.key.toLowerCase();
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
          e.preventDefault();
        }
        lifeRuntime.keys[k] = true;
        if (k === 'e') triggerContextInteract();
        if (k === ' ') {
          if (lifeRuntime.riding) {
            exitVehicle();
          } else if (Math.abs(lifeRuntime.playerVelY) < 0.01) {
            lifeRuntime.playerVelY = 6.2;
          }
        }
      });
      window.addEventListener('keyup', e => {
        lifeRuntime.keys[e.key.toLowerCase()] = false;
      });
    }

    if (!lifeRuntime.joyBound) {
      const zone = document.getElementById('q-joystick-zone');
      const knob = document.getElementById('q-joystick-knob');
      if (zone && knob) {
        lifeRuntime.joyBound = true;
        let activePid = null;
        const maxR = 36;
        const updateJoy = (clientX, clientY) => {
          const rect = zone.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          let dx = clientX - cx;
          let dy = clientY - cy;
          const dist = Math.hypot(dx, dy);
          if (dist > maxR) {
            dx = (dx / dist) * maxR;
            dy = (dy / dist) * maxR;
          }
          knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
          lifeRuntime.joyVec.x = dx / maxR;
          lifeRuntime.joyVec.y = dy / maxR;
        };
        zone.addEventListener('pointerdown', e => {
          e.stopPropagation();
          zone.setPointerCapture(e.pointerId);
          activePid = e.pointerId;
          lifeRuntime.joyActive = true;
          startOceanAmbience();
          updateJoy(e.clientX, e.clientY);
        });
        zone.addEventListener('pointermove', e => {
          if (e.pointerId !== activePid) return;
          e.stopPropagation();
          updateJoy(e.clientX, e.clientY);
        });
        const releaseJoy = e => {
          if (e.pointerId !== activePid) return;
          activePid = null;
          lifeRuntime.joyActive = false;
          lifeRuntime.joyVec.x = 0;
          lifeRuntime.joyVec.y = 0;
          knob.style.transform = 'translate(0px, 0px)';
        };
        zone.addEventListener('pointerup', releaseJoy);
        zone.addEventListener('pointercancel', releaseJoy);
      }
    }
  }

  function computeInputVector() {
    let ix = lifeRuntime.joyVec.x;
    let iz = lifeRuntime.joyVec.y;
    const K = lifeRuntime.keys;
    if (K['z'] || K['w'] || K['arrowup']) iz -= 1;
    if (K['s'] || K['arrowdown']) iz += 1;
    if (K['q'] || K['a'] || K['arrowleft']) ix -= 1;
    if (K['d'] || K['arrowright']) ix += 1;
    const len = Math.hypot(ix, iz);
    if (len > 1) { ix /= len; iz /= len; }
    return { ix, iz, mag: Math.min(1, len) };
  }

  function detectNearbyInteractive() {
    const B = getBridge();
    if (!B || lifeRuntime.mode !== 'walk' || lifeRuntime.riding) {
      lifeRuntime.nearbyTarget = null;
      return;
    }
    const px = lifeRuntime.playerPos.x;
    const pz = lifeRuntime.playerPos.z;
    let best = null;

    const q = B.ensureQuartierState();
    const groups = B.getPlacementGroups();
    (q.placements || []).forEach(p => {
      const spec = VEHICLE_SPECS[p.itemId];
      const grp = groups[p.id];
      if (!spec || !grp) return;
      const d = Math.hypot(grp.position.x - px, grp.position.z - pz);
      const reach = (spec.kind === 'ferris' || spec.kind === 'coaster' || spec.kind === 'jet') ? 9.5 : (spec.kind === 'boat' ? 8.5 : (spec.kind === 'heli' ? 7.5 : 5.4));
      if (d <= reach && (!best || d < best.dist)) {
        best = { type: 'vehicle', id: p.id, label: spec.label, kind: spec.kind, dist: d };
      }
    });

    const L = ensureLifeData();
    if (L && L.spouse && lifeRuntime.spouseEntity) {
      const d = Math.hypot(lifeRuntime.spouseEntity.pos.x - px, lifeRuntime.spouseEntity.pos.z - pz);
      if (d <= 4.0 && (!best || d < best.dist)) {
        best = { type: 'spouse', id: L.spouse.id, label: `💕 Parler à ${L.spouse.name}`, dist: d };
      }
    }

    lifeRuntime.npcEntities.forEach(ent => {
      const d = Math.hypot(ent.pos.x - px, ent.pos.z - pz);
      if (d <= 4.0 && (!best || d < best.dist)) {
        const hearts = Number((L && L.affinities && L.affinities[ent.def.id]) || 0);
        best = {
          type: 'npc',
          id: ent.def.id,
          label: `💬 Parler à ${ent.def.name} (${'❤️'.repeat(hearts)}${'🤍'.repeat(3 - hearts)})`,
          dist: d
        };
      }
    });

    // 4. Coffre au trésor quotidien 3D
    if (B && typeof B.getDailyTreasurePos === 'function') {
      const trPos = B.getDailyTreasurePos();
      if (trPos) {
        const d = Math.hypot(trPos.x - px, trPos.z - pz);
        if (d <= 4.5 && (!best || d < best.dist)) {
          best = { type: 'treasure', id: 'daily', label: '🪙 Ouvrir le coffre au trésor (+2 000 P€)', dist: d };
        }
      }
    }

    // 5. Mini-défis sportifs d'adresse (Tennis / Football / Pétanque / Basket)
    const sportPrompts = {
      tennis: '🎾 Défi Service Ace (+3 000 P€)',
      football: '⚽ Défi Penalty (+3 000 P€)',
      petanque: '⚪ Défi Pétanque (+3 000 P€)',
      basket: '🏀 Défi Lancer-Franc (+3 000 P€)',
      mini_golf: '⛳ Défi Mini-Golf (+3 000 P€)'
    };
    if (isZoneOpen('ext_golf')) {
      const dg = Math.hypot(11 - px, -68 - pz);
      if (dg <= 7.2 && (!best || dg < best.dist)) {
        best = { type: 'skill', id: 'golf', label: '⛳ Défi Grand Golf · Trou-en-Un (+3 000 P€)', dist: dg };
      }
    }
    (q.placements || []).forEach(p => {
      if (!sportPrompts[p.itemId]) return;
      const grp = groups[p.id];
      if (!grp) return;
      const d = Math.hypot(grp.position.x - px, grp.position.z - pz);
      if (d <= 6.2 && (!best || d < best.dist)) {
        best = { type: 'skill', id: p.itemId, label: sportPrompts[p.itemId], dist: d };
      }
    });

    // 6. Caresser son chien ou son chat
    lifeRuntime.petEntities.forEach(pe => {
      const d = Math.hypot(pe.pos.x - px, pe.pos.z - pz);
      if (d <= 3.0 && (!best || d < best.dist)) {
        best = {
          type: 'pet',
          id: pe.id,
          label: pe.isCat ? '🐱 Caresser le chat' : '🐶 Caresser le chien',
          dist: d
        };
      }
    });

    // 7. Lire la plaque d'un Trophée à proximité
    if (B && typeof B.getTrophiesStatus === 'function') {
      B.getTrophiesStatus().forEach(tr => {
        const d = Math.hypot(tr.x - px, tr.z - pz);
        if (d <= 5.2 && (!best || d < best.dist)) {
          best = { type: 'trophy', id: tr.id, label: `🏆 Lire : ${tr.name}`, dist: d };
        }
      });
    }

    lifeRuntime.nearbyTarget = best;
    const key = best ? `${best.type}:${best.id}:${best.label}` : '';
    if (key !== lifeRuntime.lastNearbyKey) {
      lifeRuntime.lastNearbyKey = key;
      updateWalkHUD();
    }
  }

  function triggerContextInteract() {
    if (lifeRuntime.riding) {
      exitVehicle();
      return;
    }
    const tgt = lifeRuntime.nearbyTarget;
    if (!tgt) return;
    if (tgt.type === 'treasure') {
      if (typeof window.quartierClaimDailyTreasure === 'function') window.quartierClaimDailyTreasure();
    } else if (tgt.type === 'vehicle') {
      enterVehicle(tgt.id);
    } else if (tgt.type === 'skill') {
      openSkillChallenge(tgt.id);
    } else if (tgt.type === 'pet') {
      petCompanion(tgt.id);
    } else if (tgt.type === 'trophy') {
      const B = getBridge();
      const tr = B && typeof B.getTrophiesStatus === 'function' ? B.getTrophiesStatus().find(t => t.id === tgt.id) : null;
      if (tr && typeof showToast === 'function') {
        showToast(`🏆 ${tr.name} (${tr.levelName}) — ${tr.envelopeLabel} : ${tr.tierLabel}`, 'info');
      }
      if (typeof playFX === 'function') playFX('tab');
    } else if (tgt.type === 'npc' || tgt.type === 'spouse') {
      if (typeof window.getNpcMiniQuests === 'function' && typeof window.claimNpcMiniQuest === 'function') {
        const mq = window.getNpcMiniQuests().find(x => x.npcId === tgt.id);
        if (mq && mq.done && !mq.claimed) {
          window.claimNpcMiniQuest(tgt.id);
          return;
        }
      }
      talkToNpc(tgt.id);
      const B = getBridge();
      if (B) {
        B.getQState().activeTab = 'family';
        lifeRuntime.familySubTab = 'social';
        B.renderQuartierHUD();
      }
    }
  }

  function updateWalkHUD() {
    const isWalk = lifeRuntime.mode === 'walk';
    const isTouch = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.innerWidth < 1024;
    const btnArch = document.getElementById('q-mode-btn-architect');
    const btnWalk = document.getElementById('q-mode-btn-walk');
    const presetBar = document.getElementById('q-camera-presets-bar');
    const secRow = document.getElementById('q-secondary-tools-row');
    const walkToolsBtn = document.getElementById('q-btn-walk-tools-toggle');
    const walkHud = document.getElementById('q-walk-hud');
    const interactBtn = document.getElementById('q-walk-interact-btn');
    const exitBtn = document.getElementById('q-walk-exit-btn');
    const raceStartBtn = document.getElementById('q-race-start-btn');
    const raceHud = document.getElementById('q-race-hud');
    const helpTxt = document.getElementById('q-controls-help-text');
    const trafficBtn = document.getElementById('q-btn-traffic-toggle');
    const ambientBtn = document.getElementById('q-btn-ambient-toggle');

    if (btnArch) btnArch.classList.toggle('active', !isWalk);
    if (btnWalk) btnWalk.classList.toggle('active', isWalk);
    if (presetBar) presetBar.classList.toggle('hidden', isWalk);
    if (walkToolsBtn) walkToolsBtn.classList.toggle('hidden', !isWalk);
    if (secRow) secRow.classList.toggle('hidden', isWalk && !lifeRuntime.walkToolsOpen);
    if (walkHud) walkHud.classList.toggle('hidden', !isWalk);

    if (trafficBtn) {
      trafficBtn.innerHTML = lifeRuntime.trafficEnabled
        ? '🚗 <span class="hidden sm:inline">Trafic</span>'
        : '🅿️ <span class="hidden sm:inline">Garés</span>';
      trafficBtn.className = `q-toolbar-btn px-2 py-1 rounded-xl text-[11px] font-bold transition shrink-0 ${
        lifeRuntime.trafficEnabled
          ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-500/35'
          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700'
      }`;
    }

    if (ambientBtn) {
      const on = isGlobalSoundAllowed();
      ambientBtn.innerHTML = on ? '🔊' : '🔇';
      ambientBtn.className = `q-toolbar-btn px-2 py-1 rounded-xl text-[11px] font-bold transition shrink-0 ${
        on
          ? 'bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-300/60 dark:border-sky-500/35'
          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-slate-700'
      }`;
    }

    if (helpTxt) {
      if (isTouch) {
        helpTxt.innerHTML = isWalk
          ? '<strong>Balade tactile :</strong> joystick pour avancer · glissez sur l’écran pour orienter la caméra · approchez vos véhicules, voisins, animaux ou terrains.'
          : '<strong>Mode Architecte :</strong> touchez une parcelle, un bien ou un trophée · glissez pour pivoter · pincez pour zoomer.';
      } else {
        helpTxt.innerHTML = isWalk
          ? '<strong>Mode Balade :</strong> ZQSD / Flèches ou joystick · Glissez pour orienter la caméra · <strong>E</strong> pour interagir · <strong>Espace</strong> pour sauter.'
          : '<strong>Mode Architecte :</strong> cliquez sur une parcelle, un bien ou un trophée · Glissez pour pivoter · Molette pour zoomer · Clic droit pour déplacer.';
      }
    }

    if (raceStartBtn && raceHud) {
      const inChronoVehicle = Boolean(isWalk && lifeRuntime.riding && (lifeRuntime.riding.kind === 'car' || lifeRuntime.riding.kind === 'boat'));
      if (inChronoVehicle && !lifeRuntime.roadChallenge) {
        if (lifeRuntime.riding.kind === 'boat') {
          raceStartBtn.textContent = '⛵ Chrono Tour du Fleuve';
        } else {
          const inCircuit = isZoneOpen('ext_circuit') && lifeRuntime.playerPos.x < -34 && lifeRuntime.playerPos.z < -13;
          raceStartBtn.textContent = inCircuit ? '🏁 Chrono Grand Prix (Circuit)' : '⏱️ Chrono Boucle Côtière';
        }
      }
      raceStartBtn.classList.toggle('hidden', !inChronoVehicle || Boolean(lifeRuntime.roadChallenge));
      raceHud.classList.toggle('hidden', !lifeRuntime.roadChallenge);
      const subRaceBtn = document.getElementById('q-suburb-race-btn');
      if (subRaceBtn) {
        const showSubRace = Boolean(isWalk && lifeRuntime.riding && lifeRuntime.riding.kind === 'car' && isZoneOpen('ext_suburb') && !lifeRuntime.roadChallenge);
        subRaceBtn.classList.toggle('hidden', !showSubRace);
      }
    }

    if (interactBtn && exitBtn) {
      if (lifeRuntime.riding) {
        interactBtn.classList.add('hidden');
        exitBtn.classList.remove('hidden');
        const R = lifeRuntime.riding;
        let exitLabel = 'Descendre';
        if (R.itemId === 'moto') exitLabel = '🏍️ Descendre de moto';
        else if (R.itemId === 'scooter') exitLabel = '🛵 Descendre du scooter';
        else {
          const exitLabels = { car: '🅿️ Descendre de voiture', boat: '⚓ Accoster & Descendre', heli: '🛬 Atterrir sur l’hélipad', jet: '🛬 Atterrir sur la piste', ferris: '🎡 Quitter la Grande Roue', coaster: '🎢 Quitter le Grand Huit' };
          exitLabel = exitLabels[R.kind] || 'Descendre';
        }
        exitBtn.textContent = exitLabel;
      } else {
        exitBtn.classList.add('hidden');
        if (lifeRuntime.nearbyTarget) {
          interactBtn.classList.remove('hidden');
          interactBtn.textContent = isTouch ? lifeRuntime.nearbyTarget.label : `${lifeRuntime.nearbyTarget.label} [E]`;
        } else {
          interactBtn.classList.add('hidden');
        }
      }
    }
  }

  // ==========================================================================
  // 11. BOUCLE PAR FRAME (TRAFIC, JOUEUR, VÉHICULES, PNJ, FAMILLE, SON)
  // ==========================================================================

  function updateFollowerEntity(entity, targetX, targetZ, minDist, speed, dt, isDog = false) {
    if (!entity || !entity.group) return;
    const dx = targetX - entity.pos.x;
    const dz = targetZ - entity.pos.z;
    const dist = Math.hypot(dx, dz);
    let moving = false;

    if (dist > minDist) {
      const step = Math.min(dist - minDist, speed * dt);
      const nx = entity.pos.x + (dx / dist) * step;
      const nz = entity.pos.z + (dz / dist) * step;
      if (isWalkable(nx, nz)) {
        entity.pos.x = nx;
        entity.pos.z = nz;
        entity.pos.y = getTerrainHeightAt(nx, nz);
        entity.rotY = Math.atan2(dx, dz);
        moving = true;
      }
    }
    entity.group.position.set(entity.pos.x, entity.pos.y, entity.pos.z);
    entity.group.rotation.y = entity.rotY;

    if (isDog) {
      entity.phase += dt * (moving ? 14 : 4);
      const legs = entity.group.userData.dogLegs || [];
      const amp = moving ? 0.50 : 0.02;
      if (legs.length === 4) {
        legs[0].rotation.x = Math.sin(entity.phase) * amp;
        legs[3].rotation.x = Math.sin(entity.phase) * amp;
        legs[1].rotation.x = -Math.sin(entity.phase) * amp;
        legs[2].rotation.x = -Math.sin(entity.phase) * amp;
      }
      if (entity.group.userData.dogTail) {
        entity.group.userData.dogTail.rotation.z = Math.sin(entity.phase * 1.5) * 0.45;
      }
    } else {
      entity.phase += dt * (moving ? 9.5 : 1.5);
      animateCharacterLimbs(entity.group, entity.phase, moving);
    }
  }

  function updateWanderEntity(ent, dt, speed, bounds) {
    if (!ent || !ent.group) return;
    if (ent.waitTimer > 0) {
      ent.waitTimer -= dt;
      animateCharacterLimbs(ent.group, ent.phase, false);
      return;
    }
    const dx = ent.target.x - ent.pos.x;
    const dz = ent.target.z - ent.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.7) {
      ent.waitTimer = 1.2 + Math.random() * 2.8;
      ent.target = {
        x: bounds.minX + Math.random() * (bounds.maxX - bounds.minX),
        z: bounds.minZ + Math.random() * (bounds.maxZ - bounds.minZ)
      };
      animateCharacterLimbs(ent.group, ent.phase, false);
      return;
    }
    const nx = ent.pos.x + (dx / dist) * speed * dt;
    const nz = ent.pos.z + (dz / dist) * speed * dt;
    if (isWalkable(nx, nz)) {
      ent.pos.x = nx;
      ent.pos.z = nz;
      ent.pos.y = getTerrainHeightAt(nx, nz);
      ent.rotY = Math.atan2(dx, dz);
      ent.phase += dt * 7.5;
      ent.group.position.set(ent.pos.x, ent.pos.y, ent.pos.z);
      ent.group.rotation.y = ent.rotY;
      animateCharacterLimbs(ent.group, ent.phase, true);
    } else {
      ent.waitTimer = 0.6;
      ent.target = {
        x: bounds.minX + Math.random() * (bounds.maxX - bounds.minX),
        z: bounds.minZ + Math.random() * (bounds.maxZ - bounds.minZ)
      };
    }
  }

  function onFrameUpdate(dt, t) {
    const B = getBridge();
    if (!B) return;

    updateFireworkParticles(dt);
    updateAutonomousTraffic(dt, t);

    lifeRuntime.npcEntities.forEach(ent => {
      updateWanderEntity(ent, dt, 2.2, { minX: -22, maxX: 22, minZ: 10.8, maxZ: 13.4 });
    });

    // Légère répulsion douce entre piétons pour éviter les chevauchements visuels
    const walkers = [...lifeRuntime.npcEntities];
    if (lifeRuntime.spouseEntity && lifeRuntime.spouseEntity.pos) walkers.push(lifeRuntime.spouseEntity);
    const minSep = 1.05;
    for (let i = 0; i < walkers.length; i++) {
      const a = walkers[i];
      if (!a || !a.pos || !a.group) continue;
      for (let j = i + 1; j < walkers.length; j++) {
        const b = walkers[j];
        if (!b || !b.pos || !b.group) continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < minSep) {
          const push = (minSep - d) * 0.35;
          const ux = dx / d;
          const uz = dz / d;
          const ax = a.pos.x - ux * push, az = a.pos.z - uz * push;
          const bx = b.pos.x + ux * push, bz = b.pos.z + uz * push;
          if (isWalkable(ax, az)) { a.pos.x = ax; a.pos.z = az; a.pos.y = getTerrainHeightAt(ax, az); a.group.position.set(ax, a.pos.y, az); }
          if (isWalkable(bx, bz)) { b.pos.x = bx; b.pos.z = bz; b.pos.y = getTerrainHeightAt(bx, bz); b.group.position.set(bx, b.pos.y, bz); }
        }
      }
      if (lifeRuntime.mode === 'walk' && !lifeRuntime.riding) {
        const dx = a.pos.x - lifeRuntime.playerPos.x;
        const dz = a.pos.z - lifeRuntime.playerPos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 0.95) {
          const push = (0.95 - d) * 0.55;
          const nx = a.pos.x + (dx / d) * push;
          const nz = a.pos.z + (dz / d) * push;
          if (isWalkable(nx, nz)) { a.pos.x = nx; a.pos.z = nz; a.pos.y = getTerrainHeightAt(nx, nz); a.group.position.set(nx, a.pos.y, nz); }
        }
      }
    }

    const L = ensureLifeData();
    const home = getHomeAnchorPos();
    if (lifeRuntime.spouseEntity && L && L.spouse) {
      if (L.spouse.followPlayer && lifeRuntime.mode === 'walk' && !lifeRuntime.riding) {
        updateFollowerEntity(lifeRuntime.spouseEntity, lifeRuntime.playerPos.x, lifeRuntime.playerPos.z, 2.4, 7.2, dt, false);
      } else {
        updateWanderEntity(lifeRuntime.spouseEntity, dt, 1.9, {
          minX: Math.max(-24, home.x - 6),
          maxX: Math.min(24, home.x + 6),
          minZ: Math.max(-10, home.z - 3),
          maxZ: Math.min(13.5, home.z + 3)
        });
      }
    }

    const playSpot = getPlaygroundAnchorPos() || home;
    lifeRuntime.childEntities.forEach(ch => {
      updateWanderEntity(ch, dt, 2.6, {
        minX: Math.max(-44, playSpot.x - 4.8),
        maxX: Math.min(50, playSpot.x + 4.8),
        minZ: Math.max(-36, playSpot.z - 3.2),
        maxZ: Math.min(36, playSpot.z + 3.2)
      });
    });

    lifeRuntime.petEntities.forEach(pe => {
      if (!pe || !pe.group) return;
      if (!pe.isCat && lifeRuntime.mode === 'walk' && lifeRuntime.riding && lifeRuntime.riding.kind === 'boat') {
        const boatGrp = lifeRuntime.riding.group;
        if (boatGrp) {
          const rot = boatGrp.rotation.y;
          const bx = boatGrp.position.x + Math.sin(rot) * 1.15;
          const bz = boatGrp.position.z + Math.cos(rot) * 1.15;
          pe.pos.x = bx;
          pe.pos.z = bz;
          pe.group.position.set(bx, boatGrp.position.y + 0.72, bz);
          pe.group.rotation.y = rot;
          if (pe.group.userData && pe.group.userData.dogTail) {
            pe.group.userData.dogTail.rotation.z = Math.sin(t * 16) * 0.55;
          }
        }
        return;
      }
      const angleOff = pe.idx * 1.25;
      const followWalk = (lifeRuntime.mode === 'walk' && !lifeRuntime.riding);
      const baseX = followWalk ? lifeRuntime.playerPos.x : home.x;
      const baseZ = followWalk ? lifeRuntime.playerPos.z : home.z;
      const offDist = pe.isCat ? 2.2 : 1.7;
      const tx = baseX + Math.cos(angleOff) * (offDist + pe.idx * 0.35);
      const tz = baseZ + Math.sin(angleOff) * (offDist + pe.idx * 0.35);
      updateFollowerEntity(pe, tx, tz, 1.35, pe.isCat ? 7.2 : 8.8, dt, true);
      if (pe.happyTimer && pe.happyTimer > 0) {
        pe.happyTimer = Math.max(0, pe.happyTimer - dt);
        const hop = Math.abs(Math.sin(pe.happyTimer * 14)) * 0.42;
        pe.group.position.y = pe.pos.y + hop;
        if (pe.group.userData && pe.group.userData.dogTail) {
          pe.group.userData.dogTail.rotation.z = Math.sin(t * 24) * 0.75;
        }
      }
    });

    if (lifeRuntime.mode !== 'walk') {
      stopVehicleEngineSound();
      return;
    }

    const cc = B.getCamCtrl();
    const { ix, iz, mag } = computeInputVector();
    const sinT = Math.sin(cc.theta);
    const cosT = Math.cos(cc.theta);
    const worldDX = ix * cosT + iz * sinT;
    const worldDZ = -ix * sinT + iz * cosT;

    if (lifeRuntime.riding) {
      const R = lifeRuntime.riding;
      const spec = VEHICLE_SPECS[R.itemId] || { kind: 'car', speed: 14, engineType: 'city' };
      updateVehicleEngineSound(spec.engineType, mag);

      if (R.kind === 'ferris') {
        const gondolas = R.group.userData && R.group.userData.gondolas;
        if (gondolas && gondolas.length > 0) {
          const wp = new THREE.Vector3();
          gondolas[0].getWorldPosition(wp);
          lifeRuntime.playerPos.x = wp.x;
          lifeRuntime.playerPos.y = wp.y;
          lifeRuntime.playerPos.z = wp.z;
        }
        return;
      } else if (R.kind === 'coaster') {
        const cart = R.group.userData && R.group.userData.coasterCart;
        if (cart) {
          const wp = new THREE.Vector3();
          cart.getWorldPosition(wp);
          lifeRuntime.playerPos.x = wp.x;
          lifeRuntime.playerPos.y = wp.y + 0.5;
          lifeRuntime.playerPos.z = wp.z;
        }
        return;
      } else if (R.kind === 'jet') {
        R.altitude += (22.0 - R.altitude) * Math.min(1, dt * 2.2);
        if (mag > 0.08) {
          R.group.position.x = Math.max(-142, Math.min(96, R.group.position.x + worldDX * spec.speed * dt));
          R.group.position.z = Math.max(-114, Math.min(68, R.group.position.z + worldDZ * spec.speed * dt));
          R.group.rotation.y = Math.atan2(worldDX, worldDZ);
          R.group.rotation.z = -ix * 0.28;
          if (Math.random() < 0.45) spawnVehicleSpark(R.group.position.x, R.altitude, R.group.position.z, 0xFFFFFF);
        } else {
          R.group.rotation.z *= 0.92;
        }
        R.group.position.y = R.altitude + Math.sin(t * 2.0) * 0.3;
      } else if (R.kind === 'heli') {
        R.altitude += (14.5 - R.altitude) * Math.min(1, dt * 2.4);
        if (mag > 0.08) {
          R.group.position.x = Math.max(-138, Math.min(84, R.group.position.x + worldDX * spec.speed * dt));
          R.group.position.z = Math.max(-108, Math.min(62, R.group.position.z + worldDZ * spec.speed * dt));
          R.group.rotation.y = Math.atan2(worldDX, worldDZ);
          R.group.rotation.x = 0.14;
        } else {
          R.group.rotation.x *= 0.9;
        }
        R.group.position.y = R.altitude + Math.sin(t * 2.5) * 0.25;
      } else if (R.kind === 'boat') {
        if (mag > 0.08) {
          const nx = R.group.position.x + worldDX * spec.speed * dt;
          const nz = R.group.position.z + worldDZ * spec.speed * dt;
          if (isSailable(nx, nz)) {
            R.group.position.x = nx;
            R.group.position.z = nz;
          } else if (isSailable(nx, R.group.position.z)) {
            R.group.position.x = nx;
          } else if (isSailable(R.group.position.x, nz)) {
            R.group.position.z = nz;
          }
          const targetRot = Math.atan2(worldDX, worldDZ);
          let rDiff = targetRot - R.group.rotation.y;
          while (rDiff > Math.PI) rDiff -= Math.PI * 2;
          while (rDiff < -Math.PI) rDiff += Math.PI * 2;
          R.group.rotation.y += rDiff * Math.min(1, dt * 7.5);
          if (Math.random() < 0.34) {
            const backX = R.group.position.x - Math.sin(R.group.rotation.y) * 2.1;
            const backZ = R.group.position.z - Math.cos(R.group.rotation.y) * 2.1;
            spawnBoatWakeRing(backX, backZ);
          }
        }
        R.group.position.y = -0.32 + Math.sin(t * 2.6) * 0.09;
      } else {
        if (mag > 0.08) {
          const nx = R.group.position.x + worldDX * spec.speed * dt;
          const nz = R.group.position.z + worldDZ * spec.speed * dt;
          if (isDriveable(nx, nz)) {
            R.group.position.x = nx;
            R.group.position.z = nz;
          } else if (isDriveable(nx, R.group.position.z)) {
            R.group.position.x = nx;
          } else if (isDriveable(R.group.position.x, nz)) {
            R.group.position.z = nz;
          }
          const targetYaw = Math.atan2(-worldDZ, worldDX);
          let yDiff = targetYaw - R.group.rotation.y;
          while (yDiff > Math.PI) yDiff -= Math.PI * 2;
          while (yDiff < -Math.PI) yDiff += Math.PI * 2;
          R.group.rotation.y += yDiff * Math.min(1, dt * 11.0);
          spinVehicleWheels(R.group, spec.speed * mag * dt * 2.2);
          if (spec.sporty && Math.random() < 0.32) {
            spawnVehicleSpark(R.group.position.x, R.group.position.y + 0.28, R.group.position.z, 0xF97316);
          }
        }
        // Suivi exact de l'altitude et inclinaison (tangage) sur les ponts et rampes
        const cx = R.group.position.x;
        const cz = R.group.position.z;
        const hCenter = getTerrainHeightAt(cx, cz);
        const fwdX = Math.cos(R.group.rotation.y);
        const fwdZ = -Math.sin(R.group.rotation.y);
        const hFront = getTerrainHeightAt(cx + fwdX * 1.15, cz + fwdZ * 1.15);
        const hBack = getTerrainHeightAt(cx - fwdX * 1.15, cz - fwdZ * 1.15);
        const validSlope = hFront > -0.1 && hBack > -0.1 && Math.abs(hFront - hBack) < 2.2;
        const targetPitch = validSlope ? Math.max(-0.55, Math.min(0.55, Math.atan2(hFront - hBack, 2.3))) : 0;
        R.group.position.y = hCenter + 0.04;
        R.group.rotation.x = 0;
        R.group.rotation.z += (targetPitch - R.group.rotation.z) * Math.min(1, dt * 10.0);
      }

      lifeRuntime.playerPos.x = R.group.position.x;
      lifeRuntime.playerPos.y = R.group.position.y;
      lifeRuntime.playerPos.z = R.group.position.z;
      if (lifeRuntime.playerGroup && (R.itemId === 'moto' || R.itemId === 'scooter')) {
        lifeRuntime.playerGroup.visible = true;
        lifeRuntime.playerGroup.position.set(R.group.position.x, R.group.position.y + 0.22, R.group.position.z);
        lifeRuntime.playerGroup.rotation.y = R.group.rotation.y + Math.PI / 2;
        animateCharacterLimbs(lifeRuntime.playerGroup, 0, false, true);
      }
      if (R.kind === 'car' || R.kind === 'boat') {
        if (lifeRuntime.roadChallenge) {
          updateRoadChallenge(dt);
        } else if (R.kind === 'car') {
          const rBtn = document.getElementById('q-race-start-btn');
          if (rBtn && !rBtn.classList.contains('hidden')) {
            const onCirc = isZoneOpen('ext_circuit') && lifeRuntime.playerPos.x < -34 && lifeRuntime.playerPos.z < -13;
            const wantedTxt = onCirc ? '🏁 Chrono Grand Prix (Circuit)' : '⏱️ Chrono Boucle Côtière';
            if (rBtn.textContent !== wantedTxt) rBtn.textContent = wantedTxt;
          }
        }
      }
    } else {
      stopVehicleEngineSound();
      const walkSpeed = 8.4;
      let isMoving = false;
      if (!isWalkable(lifeRuntime.playerPos.x, lifeRuntime.playerPos.z)) {
        const safe = findNearestWalkableSpot(lifeRuntime.playerPos.x, lifeRuntime.playerPos.z);
        lifeRuntime.playerPos.x = safe.x;
        lifeRuntime.playerPos.z = safe.z;
      }
      if (mag > 0.08) {
        const nx = lifeRuntime.playerPos.x + worldDX * walkSpeed * dt;
        const nz = lifeRuntime.playerPos.z + worldDZ * walkSpeed * dt;
        if (isWalkable(nx, nz)) {
          lifeRuntime.playerPos.x = nx;
          lifeRuntime.playerPos.z = nz;
        } else if (isWalkable(nx, lifeRuntime.playerPos.z)) {
          lifeRuntime.playerPos.x = nx;
        } else if (isWalkable(lifeRuntime.playerPos.x, nz)) {
          lifeRuntime.playerPos.z = nz;
        }
        lifeRuntime.playerRotY = Math.atan2(worldDX, worldDZ);
        isMoving = true;

        soundEngine.stepTimer += dt;
        if (soundEngine.stepTimer >= 0.34) {
          soundEngine.stepTimer = 0;
          playFootstepFX();
        }
      } else {
        soundEngine.stepTimer = 0.22;
      }

      const groundY = getTerrainHeightAt(lifeRuntime.playerPos.x, lifeRuntime.playerPos.z);
      if (lifeRuntime.playerPos.y > groundY || lifeRuntime.playerVelY > 0) {
        lifeRuntime.playerPos.y += lifeRuntime.playerVelY * dt;
        lifeRuntime.playerVelY -= 16.5 * dt;
        if (lifeRuntime.playerPos.y <= groundY) {
          lifeRuntime.playerPos.y = groundY;
          lifeRuntime.playerVelY = 0;
        }
      } else {
        lifeRuntime.playerPos.y = groundY;
      }

      lifeRuntime.walkPhase += dt * (isMoving ? 10.5 : 1.5);
      if (lifeRuntime.playerGroup) {
        lifeRuntime.playerGroup.position.set(lifeRuntime.playerPos.x, lifeRuntime.playerPos.y, lifeRuntime.playerPos.z);
        lifeRuntime.playerGroup.rotation.y = lifeRuntime.playerRotY;
        animateCharacterLimbs(lifeRuntime.playerGroup, lifeRuntime.walkPhase, isMoving);
      }

      detectNearbyInteractive();
    }
  }

  function customWalkCamera() {
    if (lifeRuntime.mode !== 'walk') return false;
    const B = getBridge();
    if (!B) return false;
    const cam = B.getCamera();
    const cc = B.getCamCtrl();
    if (!cam || !cc) return false;

    const R = lifeRuntime.riding;
    const targetDist = R ? (R.kind === 'jet' ? 34 : (R.kind === 'heli' ? 28 : (R.kind === 'ferris' ? 18 : (R.kind === 'coaster' ? 13 : (R.kind === 'boat' ? 20 : 15.5))))) : 12.5;
    const targetYOff = R ? (R.kind === 'heli' ? 1.5 : 1.7) : 1.9;

    cc.desiredTarget.x = lifeRuntime.playerPos.x;
    cc.desiredTarget.y = lifeRuntime.playerPos.y + targetYOff;
    cc.desiredTarget.z = lifeRuntime.playerPos.z;
    if (cc.desiredRadius > 45) cc.desiredRadius = targetDist;

    const lerp = 0.14;
    cc.theta += (cc.desiredTheta - cc.theta) * lerp;
    cc.phi += (cc.desiredPhi - cc.phi) * lerp;
    cc.radius += (cc.desiredRadius - cc.radius) * lerp;
    cc.target.x += (cc.desiredTarget.x - cc.target.x) * 0.18;
    cc.target.y += (cc.desiredTarget.y - cc.target.y) * 0.18;
    cc.target.z += (cc.desiredTarget.z - cc.target.z) * 0.18;

    const sinPhi = Math.sin(cc.phi);
    const x = cc.target.x + cc.radius * sinPhi * Math.sin(cc.theta);
    const y = cc.target.y + cc.radius * Math.cos(cc.phi);
    const z = cc.target.z + cc.radius * sinPhi * Math.cos(cc.theta);
    cam.position.set(x, Math.max(1.8, y), z);
    cam.lookAt(cc.target.x, cc.target.y, cc.target.z);
    return true;
  }

  // ==========================================================================
  // 12. ONGLET UI « FAMILLE » (GENRE HOMME/FEMME, AVATAR, VOISINS, FOYER)
  // ==========================================================================

  function renderFamilyTab(container, econ) {
    const B = getBridge();
    const L = ensureLifeData();
    if (!B || !L) return;

    const subBtns = [
      { id: 'avatar', label: '👤 Avatar' },
      { id: 'social', label: '💕 Voisins' },
      { id: 'home', label: '👨‍👩‍👧 Foyer' }
    ].map(t => `
      <button type="button" onclick="window.quartierSetFamilySubTab('${t.id}')"
        class="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition ${
          lifeRuntime.familySubTab === t.id
            ? 'q-fam-subtab-active bg-indigo-600 text-white shadow-xs'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
        }">${t.label}</button>
    `).join('');

    let innerHtml = '';

    if (lifeRuntime.familySubTab === 'avatar') {
      const av = L.avatar;
      const swatchRow = (list, activeId, fnName) => list.map(item => `
        <button type="button" onclick="window.${fnName}('${item.id}')"
          class="w-6 h-6 rounded-full border-2 transition ${activeId === item.id ? 'border-blue-500 scale-110 ring-2 ring-blue-400/40' : 'border-white/70 dark:border-slate-700'}"
          style="background:${item.css}" title="${item.label || item.id}"></button>
      `).join('');

      const pillRow = (list, activeId, field) => list.map(item => `
        <button type="button" onclick="window.quartierUpdateAvatar('${field}', '${item.id}')"
          class="px-2 py-1 rounded-lg text-[10px] font-bold transition ${activeId === item.id ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">${item.label}</button>
      `).join('');

      const outfitBtns = OUTFIT_STYLES.map(o => `
        <button type="button" onclick="window.quartierUpdateAvatar('outfitStyle', '${o.id}')"
          class="py-1 rounded-lg text-[10px] font-bold transition ${av.outfitStyle === o.id ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">${o.label}</button>
      `).join('');

      innerHtml = `
        <div class="space-y-3 overflow-y-auto pr-1">
          <div class="pf-soft-panel p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10px] font-extrabold uppercase tracking-wider text-indigo-500">✨ Atelier Avatar V7+</span>
              <button type="button" onclick="window.quartierRandomizeAvatar()" class="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-300/50 hover:opacity-90 transition">🎲 Look aléatoire</button>
            </div>

            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Prénom de l'avatar</label>
              <input type="text" value="${String(av.name || '').replace(/"/g, '&quot;')}" onchange="window.quartierUpdateAvatar('name', this.value)"
                placeholder="Votre prénom" class="pf-input w-full px-2.5 py-1.5 text-xs font-bold rounded-lg" />
            </div>

            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Genre & Taille</label>
              <div class="grid grid-cols-2 gap-1.5 mb-1.5">
                <button type="button" onclick="window.quartierSetAvatarGender('homme')" class="py-1.5 rounded-lg text-[11px] font-bold transition ${av.gender !== 'femme' ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">♂ Homme</button>
                <button type="button" onclick="window.quartierSetAvatarGender('femme')" class="py-1.5 rounded-lg text-[11px] font-bold transition ${av.gender === 'femme' ? 'bg-pink-600 text-white shadow-xs' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">♀ Femme</button>
              </div>
              <div class="grid grid-cols-3 gap-1">
                <button type="button" onclick="window.quartierUpdateAvatar('heightMode', 'petit')" class="py-1 rounded-lg text-[10px] font-bold ${av.heightMode === 'petit' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">Petit</button>
                <button type="button" onclick="window.quartierUpdateAvatar('heightMode', 'normal')" class="py-1 rounded-lg text-[10px] font-bold ${av.heightMode !== 'petit' && av.heightMode !== 'grand' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">Normal</button>
                <button type="button" onclick="window.quartierUpdateAvatar('heightMode', 'grand')" class="py-1 rounded-lg text-[10px] font-bold ${av.heightMode === 'grand' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">Grand</button>
              </div>
            </div>

            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Silhouette & Bas de tenue</label>
              <div class="grid grid-cols-2 gap-1.5 mb-1.5">
                <button type="button" onclick="window.quartierUpdateAvatar('silhouette', 'classic')" class="py-1 rounded-lg text-[10px] font-bold ${av.silhouette !== 'slim' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">Classique</button>
                <button type="button" onclick="window.quartierUpdateAvatar('silhouette', 'slim')" class="py-1 rounded-lg text-[10px] font-bold ${av.silhouette === 'slim' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">Élancée</button>
              </div>
              <div class="grid grid-cols-3 gap-1">${outfitBtns}</div>
            </div>

            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Style de haut</label>
              <div class="flex flex-wrap gap-1.5">${pillRow(TOP_STYLES, av.topStyle || 'tshirt', 'topStyle')}</div>
            </div>

            ${av.gender !== 'femme' ? `
            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Pilosité faciale</label>
              <div class="flex flex-wrap gap-1.5">${pillRow(BEARD_STYLES, av.beardStyle || (av.beard ? 'barbe' : 'none'), 'beardStyle')}</div>
            </div>` : ''}

            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Teint & Couleur des yeux</label>
              <div class="flex flex-wrap items-center gap-2 mb-1.5">${swatchRow(SKIN_TONES, av.skin, 'quartierSetAvatarSkin')}</div>
              <div class="flex flex-wrap items-center gap-2">${swatchRow(EYE_COLORS, av.eyeColor || 'noir', 'quartierSetAvatarEyeColor')}</div>
            </div>

            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Coiffure</label>
              <div class="flex flex-wrap gap-1.5">${pillRow(HAIR_STYLES, av.hair, 'hair')}</div>
            </div>

            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Couleur cheveux</label>
              <div class="flex flex-wrap gap-2">${swatchRow(HAIR_COLORS, av.hairColor, 'quartierSetAvatarHairColor')}</div>
            </div>

            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Couleur du haut</label>
              <div class="flex flex-wrap gap-2">${swatchRow(OUTFIT_COLORS, av.topColor, 'quartierSetAvatarTopColor')}</div>
            </div>

            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Couleur du bas / ceinture</label>
              <div class="flex flex-wrap gap-2">${swatchRow(BOTTOM_COLORS, av.bottomColor || 'noir', 'quartierSetAvatarBottomColor')}</div>
            </div>

            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Couleur des baskets</label>
              <div class="flex flex-wrap gap-2">${swatchRow(SHOE_COLORS, av.shoeColor || 'noir', 'quartierSetAvatarShoeColor')}</div>
            </div>

            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Chapeau / Couvre-chef</label>
              <div class="flex flex-wrap gap-1.5">${pillRow(HAT_STYLES, av.hat || 'none', 'hat')}</div>
            </div>

            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Lunettes</label>
              <div class="flex flex-wrap gap-1.5">${pillRow(GLASSES_STYLES, av.glasses || 'none', 'glasses')}</div>
            </div>

            <div>
              <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Accessoire de dos</label>
              <div class="flex flex-wrap gap-1.5">${pillRow(BACK_ITEMS, av.backItem || 'none', 'backItem')}</div>
            </div>
          </div>

          <button type="button" onclick="window.quartierSetMode('${lifeRuntime.mode === 'walk' ? 'architect' : 'walk'}')"
            class="w-full py-2.5 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:opacity-95 shadow-sm transition">
            ${lifeRuntime.mode === 'walk' ? '🏗️ Revenir en Mode Architecte' : '🚶 Partir en balade dans mon quartier !'}
          </button>
        </div>
      `;
    } else if (lifeRuntime.familySubTab === 'social') {
      const spouseId = L.spouse ? L.spouse.id : null;
      const visibleCount = getActiveNpcCount();
      const visibleNpcs = NPC_ROSTER.filter(n => n.id !== spouseId).slice(0, visibleCount);

      const npcCards = visibleNpcs.map(def => {
        const hearts = Number(L.affinities[def.id] || 0);
        const heartsStr = '❤️'.repeat(hearts) + '🤍'.repeat(3 - hearts);
        const canPropose = !L.spouse && hearts >= 3 && !econ.isOverdraft && econ.balancePE >= RING_COST_PE;
        const canGift = hearts < 3 && !econ.isOverdraft && econ.balancePE >= GIFT_COST_PE;

        const mq = typeof window.getNpcMiniQuests === 'function'
          ? window.getNpcMiniQuests().find(x => x.npcId === def.id)
          : null;
        const questBlock = mq ? `
          <div class="p-2 rounded-lg text-[10px] border ${mq.claimed ? 'bg-emerald-50/50 dark:bg-emerald-500/10 border-emerald-300/40 text-emerald-700 dark:text-emerald-300' : (mq.done ? 'bg-amber-50/80 dark:bg-amber-500/15 border-amber-400/50' : 'bg-white/60 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-700/60')}">
            <div class="flex items-center justify-between gap-1.5 font-bold">
              <span>📌 ${mq.title}</span>
              <span class="${mq.claimed ? 'text-emerald-500' : 'text-blue-600 dark:text-blue-400'}">${mq.claimed ? '✓ Terminée' : `+${B.formatPE(mq.reward)}`}</span>
            </div>
            <div class="text-slate-500 dark:text-slate-400 mt-0.5">${mq.desc}</div>
            ${mq.done && !mq.claimed ? `<button type="button" onclick="window.claimNpcMiniQuest('${def.id}')" class="mt-1.5 w-full py-1 rounded-md text-[10px] font-extrabold bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs">🎁 Réclamer la récompense</button>` : ''}
          </div>` : '';

        return `
          <div class="pf-soft-panel p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="text-xs font-extrabold flex items-center gap-1.5">
                  <span>${def.name}</span>
                  <span class="text-[11px]">${heartsStr}</span>
                </div>
                <p class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">${def.bio}</p>
              </div>
            </div>
            ${questBlock}
            <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button type="button" onclick="window.quartierTalkNpc('${def.id}')" class="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 hover:bg-blue-100 transition">💬 Discuter (Gratuit)</button>
              ${hearts < 3 ? `<button type="button" ${canGift ? '' : 'disabled'} onclick="window.quartierGiftNpc('${def.id}')" class="px-2.5 py-1 rounded-lg text-[10px] font-bold transition ${canGift ? 'bg-pink-50 dark:bg-pink-500/20 text-pink-700 dark:text-pink-300 hover:bg-pink-100' : 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'}">💐 Offrir (${B.formatPE(GIFT_COST_PE)})</button>` : ''}
              ${!L.spouse && hearts >= 3 ? `<button type="button" ${canPropose ? '' : 'disabled'} onclick="window.quartierProposeNpc('${def.id}')" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition ${canPropose ? 'bg-gradient-to-r from-pink-500 to-amber-500 text-white shadow-xs' : 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'}">💍 Demander (${B.formatPE(RING_COST_PE)})</button>` : ''}
            </div>
          </div>
        `;
      }).join('');

      innerHtml = `
        <p class="text-[11px] text-slate-500 dark:text-slate-400">${visibleNpcs.length} habitants se promènent actuellement dans votre quartier. Atteignez 3 cœurs ❤️❤️❤️ pour demander en mariage !</p>
        <div class="space-y-2.5 max-h-[385px] overflow-y-auto pr-1">${npcCards}</div>
      `;
    } else {
      const hasHouse = hasFamilyHousing();
      const stageLabels = ['Tout-petit 👶', 'Enfant 🧒', 'Ado 🧑'];

      const spouseCard = L.spouse ? `
        <div class="p-3 rounded-xl bg-gradient-to-r from-pink-500/15 to-amber-500/15 border border-pink-400/35 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="text-xs font-extrabold">💍 Marié(e) avec ${L.spouse.name}</div>
              <div class="text-[10px] text-slate-400">Depuis le ${L.spouse.marriedAt || '—'}</div>
            </div>
            <button type="button" onclick="window.quartierToggleSpouseFollow()" class="px-2.5 py-1 rounded-lg text-[10px] font-bold ${L.spouse.followPlayer ? 'bg-pink-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'}">
              ${L.spouse.followPlayer ? '🤝 Balade ensemble' : '🏠 À la maison'}
            </button>
          </div>
          <div class="flex justify-end pt-1 border-t border-pink-400/20">
            <button type="button" onclick="window.quartierDivorceSpouse()" class="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-rose-500/15 hover:bg-rose-600 text-rose-500 hover:text-white border border-rose-500/30 transition">💔 Divorcer (50 % de la fortune)</button>
          </div>
        </div>
      ` : `
        <div class="pf-soft-panel p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
          <div class="text-xs font-bold text-slate-500 dark:text-slate-300">Célibataire sur la côte</div>
          <p class="text-[11px] text-slate-400">Discutez avec un voisin (3 cœurs ❤️❤️❤️) puis achetez la bague (${B.formatPE(RING_COST_PE)}) pour célébrer votre mariage sur la plage !</p>
          <button type="button" onclick="window.quartierSetFamilySubTab('social')" class="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-pink-600 text-white">Rencontrer les voisins</button>
        </div>
      `;

      const childrenHtml = L.children.length ? L.children.map(ch => `
        <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60 text-xs">
          <div>
            <span class="font-extrabold">${ch.name}</span>
            <span class="ml-1.5 text-[10px] text-slate-400">${stageLabels[ch.stage || 0]}</span>
          </div>
          ${(ch.stage || 0) < 2
            ? `<button type="button" onclick="window.quartierGrowChild('${ch.id}')" class="px-2 py-1 rounded-lg text-[10px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 hover:bg-amber-200 transition">🎂 Grandir</button>`
            : '<span class="text-[10px] font-bold text-emerald-500">Ado ✓</span>'}
        </div>
      `).join('') : '<p class="text-[11px] text-slate-400">Aucun enfant pour le moment.</p>';

      const canAddChild = Boolean(L.spouse) && hasHouse && L.children.length < MAX_CHILDREN;
      const canAdoptDog = L.pets.length < MAX_PETS && !econ.isOverdraft && econ.balancePE >= DOG_COST_PE;
      const canAdoptCat = L.pets.length < MAX_PETS && !econ.isOverdraft && econ.balancePE >= CAT_COST_PE;

      const petsListHtml = L.pets.length ? L.pets.map(pet => {
        const isCat = pet.type === 'cat';
        const coats = isCat ? CAT_COATS : DOG_COATS;
        return `
          <div class="pf-soft-panel p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-500/10 border border-amber-300/45 dark:border-amber-500/25 space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <span class="font-extrabold">${isCat ? '🐱' : '🐶'} ${pet.name}</span>
              <span class="text-[10px] text-slate-400">${isCat ? 'Chat' : 'Chien'}</span>
            </div>
            <div class="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
              <span>Pelage :</span>
              ${coats.map(c => `<button type="button" onclick="window.quartierChangePetCoat('${pet.id}', '${c.id}')" class="w-4 h-4 rounded-full border-2 ${pet.coat === c.id ? 'border-blue-500 scale-110' : 'border-white/80'}" style="background:${c.css}" title="${c.label}"></button>`).join('')}
            </div>
          </div>
        `;
      }).join('') : '<p class="text-[11px] text-slate-400">Aucun compagnon à quatre pattes pour le moment.</p>';

      const dogCard = `
        <div class="space-y-2 pt-1">
          <div class="flex items-center justify-between text-xs">
            <span class="font-extrabold">🐾 Compagnons (${L.pets.length} / ${MAX_PETS})</span>
            <span class="text-[10px] text-slate-400">Chiens & Chats</span>
          </div>
          <div class="space-y-1.5">${petsListHtml}</div>
          <div class="grid grid-cols-2 gap-1.5">
            <button type="button" ${canAdoptDog ? '' : 'disabled'} onclick="window.quartierAdoptPet('dog', 'golden')"
              class="py-2 px-2 rounded-xl text-[10px] font-extrabold transition ${canAdoptDog ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-xs' : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'}">
              🐶 + Chien (${B.formatPE(DOG_COST_PE)})
            </button>
            <button type="button" ${canAdoptCat ? '' : 'disabled'} onclick="window.quartierAdoptPet('cat', 'roux')"
              class="py-2 px-2 rounded-xl text-[10px] font-extrabold transition ${canAdoptCat ? 'bg-violet-500 hover:bg-violet-600 text-white shadow-xs' : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'}">
              🐱 + Chat (${B.formatPE(CAT_COST_PE)})
            </button>
          </div>
        </div>
      `;

      innerHtml = `
        <div class="space-y-3 max-h-[400px] overflow-y-auto pr-1">
          ${spouseCard}
          <div class="space-y-2">
            <div class="flex items-center justify-between text-xs">
              <span class="font-extrabold">Enfants (${L.children.length} / ${MAX_CHILDREN})</span>
              ${!hasHouse ? '<span class="text-[10px] text-amber-500 font-semibold">Maison familiale requise</span>' : ''}
            </div>
            <div class="space-y-1.5">${childrenHtml}</div>
            <button type="button" ${canAddChild ? '' : 'disabled'} onclick="window.quartierAddChild()"
              class="w-full py-2 rounded-xl text-xs font-bold transition ${canAddChild ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs hover:opacity-95' : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'}">
              ${L.children.length >= MAX_CHILDREN ? 'Famille au complet (3 enfants)' : (!L.spouse ? 'Mariage requis' : (!hasHouse ? 'Achetez une Maison familiale' : '👶 Agrandir la famille'))}
            </button>
          </div>
          ${dogCard}
        </div>
      `;
    }

    container.innerHTML = `
      <div class="flex gap-1.5">${subBtns}</div>
      ${innerHtml}
    `;
  }

  // ==========================================================================
  // 13. HOOKS & API PUBLIQUE
  // ==========================================================================


  // ==========================================================================
  // 11b. CARESSER SON ANIMAL & MINI-DÉFIS DÉTENTE (CHRONO + ADRESSE) V10.5.0
  // ==========================================================================

  function petCompanion(petId) {
    const pe = lifeRuntime.petEntities.find(p => p.id === petId || (p.pet && p.pet.id === petId)) || lifeRuntime.petEntities[0];
    if (!pe || !pe.group) return;
    pe.happyTimer = 1.35;
    spawnPetHearts(pe.pos.x, pe.group.position.y + 0.25, pe.pos.z);
    if (typeof playFX === 'function') playFX('success');
    if (typeof showToast === 'function') {
      showToast(pe.isCat ? '🐱 Ronronnements ! Votre chat adore vos caresses 💕' : '🐶 Ouaf ! Votre chien bondit de bonheur 💕', 'success');
    }
  }

  const RACE_CHECKPOINTS = [
    { name: 'Corniche Est', x: 21.5, z: 9.4 },
    { name: 'Avenue Nord-Est', x: 21.5, z: -12.6 },
    { name: 'Avenue Nord-Ouest', x: -21.5, z: -12.6 },
    { name: 'Arrivée Promenade', x: -16.0, z: 9.4 }
  ];

  const CIRCUIT_CHECKPOINTS = [
    { name: 'Virage Ouest', x: -85.0, z: -22.5 },
    { name: 'Ligne Droite Ouest', x: -87.0, z: -42.0 },
    { name: 'Épingle Nord', x: -72.0, z: -51.0 },
    { name: 'Chicane S de la Baie', x: -51.5, z: -41.0 },
    { name: 'Courbe Est', x: -40.5, z: -27.5 },
    { name: 'Ligne d’Arrivée GP', x: -62.0, z: -20.0 }
  ];

  const RIVER_CHECKPOINTS = [
    { name: 'Estuaire Ouest (Entrée)', x: -104.0, z: 10.0 },
    { name: 'Méandre Nord-Ouest', x: -102.0, z: -58.0 },
    { name: 'Grand Fleuve Nord', x: -34.0, z: -64.0 },
    { name: 'Passage du Viaduc', x: 34.0, z: -49.0 },
    { name: 'Estuaire Est (Sortie)', x: 74.0, z: 12.0 },
    { name: 'Arrivée Baie & Marina', x: 6.0, z: 42.0 }
  ];

  const SUBURB_CHECKPOINTS = [
    { name: 'Entrée Pont Ouest', x: -50.0, z: 9.4 },
    { name: 'Sommet Pont Suspendu Ouest', x: -83.5, z: 9.4 },
    { name: 'Boulevard Banlieue Ouest', x: -119.5, z: -26.0 },
    { name: 'Virage Nord-Ouest', x: -119.5, z: -83.5 },
    { name: 'Boulevard Banlieue Nord', x: -64.0, z: -84.0 },
    { name: 'Sommet Viaduc Nord', x: -24.0, z: -61.3 },
    { name: 'Descente des Hauteurs', x: -24.0, z: -13.0 },
    { name: 'Arrivée Promenade Sud', x: 0.0, z: 9.4 }
  ];

  function createRaceGateMesh(x, z) {
    const B = getBridge();
    const scene = B ? B.getScene() : null;
    if (!scene || typeof THREE === 'undefined') return null;
    const g = new THREE.Group();
    const gy = Math.max(0.25, getTerrainHeightAt(x, z));
    g.position.set(x, gy + 0.10, z);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.6, 0.16, 8, 22),
      smoothMat(0xFACC15, { emissive: 0xF59E0B, emissiveIntensity: 0.95, transparent: true, opacity: 0.88 })
    );
    ring.position.y = 2.4;
    g.add(ring);
    scene.add(g);
    return g;
  }

  function startRoadChallenge() {
    if (!lifeRuntime.riding || (lifeRuntime.riding.kind !== 'car' && lifeRuntime.riding.kind !== 'boat')) return;
    stopRoadChallenge(false);
    const isRiverRace = lifeRuntime.riding.kind === 'boat';
    const isCircuitRace = !isRiverRace && isZoneOpen('ext_circuit') && lifeRuntime.playerPos.x < -34 && lifeRuntime.playerPos.z < -13;
    const cps = isRiverRace ? RIVER_CHECKPOINTS : (isCircuitRace ? CIRCUIT_CHECKPOINTS : RACE_CHECKPOINTS);
    const cp0 = cps[0];
    lifeRuntime.roadChallenge = {
      isRiver: isRiverRace,
      isCircuit: isCircuitRace,
      checkpoints: cps,
      startTime: performance.now(),
      cpIndex: 0,
      gateMesh: createRaceGateMesh(cp0.x, cp0.z)
    };
    if (typeof playFX === 'function') playFX('success');
    if (typeof showToast === 'function') {
      showToast(isRiverRace
        ? '⛵ Chrono Tour du Fleuve lancé ! Entrez par l’Estuaire Ouest et faites le tour complet !'
        : (isCircuitRace
          ? '🏁 Chrono Grand Prix lancé ! Enchaînez les 6 portes dorées du circuit !'
          : '🏁 Chrono lancé ! Passez les 4 anneaux dorés autour de la boucle côtière !'), 'info');
    }
    updateWalkHUD();
    updateRoadChallenge(0);
  }

  function startSuburbChallenge() {
    if (!lifeRuntime.riding || lifeRuntime.riding.kind !== 'car') return;
    if (!isZoneOpen('ext_suburb')) {
      if (typeof showToast === 'function') showToast('Débloquez d’abord l’extension Banlieue Résidentielle !', 'info');
      return;
    }
    stopRoadChallenge(false);
    const cps = SUBURB_CHECKPOINTS;
    const cp0 = cps[0];
    lifeRuntime.roadChallenge = {
      isSuburb: true,
      isRiver: false,
      isCircuit: false,
      checkpoints: cps,
      startTime: performance.now(),
      cpIndex: 0,
      gateMesh: createRaceGateMesh(cp0.x, cp0.z)
    };
    if (typeof playFX === 'function') playFX('success');
    if (typeof showToast === 'function') {
      showToast('🌉 Chrono Grand Tour Banlieue lancé ! Traversez les 2 Grands Ponts et la Banlieue (8 portes dorées) !', 'info');
    }
    updateWalkHUD();
    updateRoadChallenge(0);
  }

  function stopRoadChallenge(keepToast = false) {
    const rc = lifeRuntime.roadChallenge;
    if (rc && rc.gateMesh) {
      const B = getBridge();
      const scene = B ? B.getScene() : null;
      if (scene) scene.remove(rc.gateMesh);
    }
    lifeRuntime.roadChallenge = null;
    if (!keepToast) updateWalkHUD();
  }

  function updateRoadChallenge(dt) {
    const rc = lifeRuntime.roadChallenge;
    const R = lifeRuntime.riding;
    if (!rc || !R) return;
    const elapsed = (performance.now() - rc.startTime) / 1000;
    const cps = rc.checkpoints || RACE_CHECKPOINTS;
    const cp = cps[rc.cpIndex];
    const hud = document.getElementById('q-race-hud');
    const B = getBridge();
    const q = B ? B.ensureQuartierState() : null;
    const recKey = rc.isSuburb ? 'bestSuburbLapSec' : (rc.isRiver ? 'bestBoatLapSec' : (rc.isCircuit ? 'bestCircuitLapSec' : 'bestLapSec'));
    const best = (q && q.records && q.records[recKey]) ? Number(q.records[recKey]) : null;

    if (rc.gateMesh) rc.gateMesh.rotation.y += dt * 1.8;

    if (hud) {
      const iconC = rc.isSuburb ? '🌉' : (rc.isRiver ? '⛵' : (rc.isCircuit ? '🏁' : '⏱️'));
      hud.innerHTML = `<span>${iconC} ${elapsed.toFixed(1)}s</span><span class="text-amber-300">· Porte ${rc.cpIndex + 1}/${cps.length} (${cp.name})</span>${best ? `<span class="text-emerald-300 text-[10px]">Record ${best.toFixed(1)}s</span>` : ''}<button type="button" onclick="window.quartierStopRoadChallenge()" class="ml-1 px-1.5 py-0.5 rounded bg-slate-800 text-[10px]">✕</button>`;
    }

    const dist = Math.hypot(R.group.position.x - cp.x, R.group.position.z - cp.z);
    const gateRadius = rc.isRiver ? 7.5 : (rc.isSuburb ? 5.6 : 4.8);
    if (dist <= gateRadius) {
      if (typeof playFX === 'function') playFX('tab');
      const scene = B ? B.getScene() : null;
      if (rc.gateMesh && scene) scene.remove(rc.gateMesh);
      rc.cpIndex++;
      if (rc.cpIndex >= cps.length) {
        const finalSec = Number(elapsed.toFixed(2));
        const isNewRecord = !best || finalSec < best;
        if (q && isNewRecord) {
          q.records[recKey] = finalSec;
          if (typeof saveState === 'function') saveState();
        }
        const reward = rc.isSuburb ? (isNewRecord ? 10000 : 4000) : ((rc.isCircuit || rc.isRiver) ? (isNewRecord ? 8000 : 3000) : (isNewRecord ? 6000 : 2000));
        const raceTitle = rc.isSuburb ? 'Grand Tour Banlieue' : (rc.isRiver ? 'Tour du Fleuve' : (rc.isCircuit ? 'Chrono Grand Prix' : 'Chrono Boucle Côtière'));
        const awarded = B && typeof B.addChallengeRewardPE === 'function'
          ? B.addChallengeRewardPE(reward, `🏁 ${raceTitle} (${finalSec.toFixed(1)}s)`, isNewRecord ? `${recKey}_${Math.floor(finalSec * 10)}` : `${recKey}_day_${typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : 'today'}`)
          : false;
        launch3DFireworks(R.group.position.x, R.group.position.y + 2, R.group.position.z, 2);
        if (typeof playFX === 'function') playFX('success');
        if (typeof showToast === 'function') {
          showToast(`🏆 ${raceTitle} bouclé en ${finalSec.toFixed(1)}s ! ${isNewRecord ? 'Nouveau record personnel ! ' : ''}${awarded ? `+${B.formatPE(reward)} !` : ''}`, 'success');
        }
        stopRoadChallenge(false);
      } else {
        const nextCp = cps[rc.cpIndex];
        rc.gateMesh = createRaceGateMesh(nextCp.x, nextCp.z);
      }
    }
  }

    const SKILL_CONFIGS = {
    tennis: {
      title: '🎾 Défi Tennis · Service Ace',
      hint: 'Frappez quand le curseur passe dans la zone verte pour claquer un Ace !',
      btn: '🎾 Servir !',
      winTitle: '🎾 Jeu, set et Ace !',
      history: '🎾 Ace parfait (Tennis)',
      miss: '🎾 Balle dans le filet ! Retentez votre service !',
      speed: 2.5
    },
    football: {
      title: '⚽ Défi Football · Penalty',
      hint: 'Tirez dans la zone verte pour loger le ballon en pleine lucarne !',
      btn: '⚽ Tirer le penalty !',
      winTitle: '⚽ BUUUT ! En pleine lucarne !',
      history: '⚽ Penalty en lucarne (Football)',
      miss: '⚽ Arrêt du gardien ! Retentez votre frappe !',
      speed: 2.5
    },
    petanque: {
      title: '⚪ Défi Pétanque · Carreau',
      hint: 'Arrêtez le curseur dans la zone verte pour coller au cochonnet !',
      btn: '⚪ Lancer la boule !',
      winTitle: '⚪ Carreau parfait !',
      history: '⚪ Carreau parfait (Pétanque)',
      miss: '⚪ Un peu trop loin du cochonnet ! Réessayez !',
      speed: 2.3
    },
    basket: {
      title: '🏀 Défi Basket · Lancer-Franc',
      hint: 'Tirez au moment où le curseur passe dans la zone verte !',
      btn: '🏀 Tirer !',
      winTitle: '🏀 Swish ! Panier réussi !',
      history: '🏀 Panier parfait (Basket)',
      miss: '🏀 Rebond sur l’arceau ! Retentez votre chance !',
      speed: 2.4
    },
    mini_golf: {
      title: '⛳ Défi Mini-Golf · Putting',
      hint: 'Putter au bon moment dans la zone verte pour franchir le moulin !',
      btn: '⛳ Putter !',
      winTitle: '⛳ Birdie ! Balle en plein dans le trou !',
      history: '⛳ Birdie parfait (Mini-Golf)',
      miss: '⛳ La balle frôle le trou ! Retentez votre putt !',
      speed: 2.35
    },
    golf: {
      title: '⛳ Défi Grand Golf · Trou-en-Un',
      hint: 'Déclenchez votre swing dans la zone verte pour réussir un Eagle !',
      btn: '⛳ Swinguer !',
      winTitle: '⛳ TROU-EN-UN ! Ovation au Country Club !',
      history: '⛳ Trou-en-Un (Grand Golf)',
      miss: '⛳ Dans le bunker ! Retentez votre swing !',
      speed: 2.55
    }
  };

  function openSkillChallenge(kind) {
    closeSkillChallenge();
    const cfg = SKILL_CONFIGS[kind] || SKILL_CONFIGS.petanque;
    const overlay = document.getElementById('q-skill-challenge-overlay');
    if (!overlay) return;
    lifeRuntime.skillChallenge = { kind, pos: 0, dir: 1, raf: null, active: true };
    overlay.classList.remove('hidden');
    overlay.innerHTML = `
      <div class="flex items-center justify-between">
        <span class="text-xs font-extrabold text-amber-300">${cfg.title}</span>
        <button type="button" onclick="window.quartierCloseSkillChallenge()" class="text-slate-400 hover:text-white font-bold text-xs">✕</button>
      </div>
      <p class="text-[11px] text-slate-300">${cfg.hint}</p>
      <div class="relative h-5 rounded-full bg-slate-800 overflow-hidden border border-slate-700">
        <div class="absolute top-0 bottom-0 left-[40%] w-[20%] bg-emerald-500/75"></div>
        <div id="q-skill-cursor" class="absolute top-0 bottom-0 w-2 rounded-full bg-amber-300 shadow-lg" style="left:0%"></div>
      </div>
      <button type="button" onclick="window.quartierShootSkillChallenge()" class="w-full py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md hover:opacity-95 transition">
        ${cfg.btn}
      </button>
    `;
    const tick = () => {
      const sc = lifeRuntime.skillChallenge;
      if (!sc || !sc.active) return;
      sc.pos += sc.dir * cfg.speed;
      if (sc.pos >= 96) { sc.pos = 96; sc.dir = -1; }
      if (sc.pos <= 0) { sc.pos = 0; sc.dir = 1; }
      const curEl = document.getElementById('q-skill-cursor');
      if (curEl) curEl.style.left = `${sc.pos}%`;
      sc.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  function shootSkillChallenge() {
    const sc = lifeRuntime.skillChallenge;
    if (!sc || !sc.active) return;
    sc.active = false;
    if (sc.raf) cancelAnimationFrame(sc.raf);
    const cfg = SKILL_CONFIGS[sc.kind] || SKILL_CONFIGS.petanque;
    const hit = sc.pos >= 38 && sc.pos <= 60;
    const B = getBridge();
    if (hit) {
      const todayKey = `skill_${sc.kind}_${typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : 'today'}`;
      const awarded = B && typeof B.addChallengeRewardPE === 'function'
        ? B.addChallengeRewardPE(3000, cfg.history, todayKey)
        : false;
      launch3DFireworks(lifeRuntime.playerPos.x, lifeRuntime.playerPos.y + 1, lifeRuntime.playerPos.z, 1);
      if (typeof playFX === 'function') playFX('success');
      if (typeof showToast === 'function') {
        showToast(`${cfg.winTitle} ${awarded ? '+3 000 P€ !' : '(Défi du jour déjà validé)'}`, 'success');
      }
    } else {
      if (typeof playFX === 'function') playFX('tab');
      if (typeof showToast === 'function') showToast(cfg.miss, 'info');
    }
    closeSkillChallenge();
  }

  function closeSkillChallenge() {
    const sc = lifeRuntime.skillChallenge;
    if (sc && sc.raf) cancelAnimationFrame(sc.raf);
    lifeRuntime.skillChallenge = null;
    const overlay = document.getElementById('q-skill-challenge-overlay');
    if (overlay) overlay.classList.add('hidden');
  }

  window._Q3D_onEnterView = function () {
    soundEngine.activeInView = true;
    ensureLifeData();
    rebuildPlayerAvatar();
    rebuildLivingEntities();
    if (!lifeRuntime.trafficEnabled) parkAllTrafficVehicles();
    startOceanAmbience();
    updateWalkHUD();
  };

  window._Q3D_onPause = function () {
    soundEngine.activeInView = false;
    stopOceanAmbience();
    stopVehicleEngineSound();
    lifeRuntime.keys = {};
    lifeRuntime.joyVec = { x: 0, y: 0 };
    if (typeof document !== 'undefined') document.documentElement.classList.remove('q-walk-active');
  };

  window._Q3D_getMode = () => lifeRuntime.mode;
  window._Q3D_onFrame = onFrameUpdate;
  window._Q3D_onAssetsReady = function () {
    rebuildPlayerAvatar();
    rebuildLivingEntities();
    initTrafficStates();
  };
  window._Q3D_customCamera = customWalkCamera;
  window._Q3D_renderFamilyTab = renderFamilyTab;
  window._Q3D_syncUI = function () {
    updateWalkHUD();
  };
  window._Q3D_onPlacementsChanged = function () {
    if (lifeRuntime.riding) {
      const B = getBridge();
      if (B && !B.getPlacementById(lifeRuntime.riding.placementId)) {
        lifeRuntime.riding = null;
        stopVehicleEngineSound();
      }
    }
    rebuildLivingEntities();
    if (!lifeRuntime.trafficEnabled) parkAllTrafficVehicles();
    updateWalkHUD();
  };

  window.quartierSetMode = setQuartierMode;
  window.quartierWalkInteract = triggerContextInteract;
  window.quartierExitVehicle = exitVehicle;
  window.quartierDrivePlacement = function (placementId) {
    enterVehicle(placementId);
  };

  window.quartierToggleTraffic = function () {
    lifeRuntime.trafficEnabled = !lifeRuntime.trafficEnabled;
    if (!lifeRuntime.trafficEnabled) {
      parkAllTrafficVehicles();
    } else {
      initTrafficStates();
    }
    if (typeof playFX === 'function') playFX('tab');
    if (typeof showToast === 'function') {
      showToast(lifeRuntime.trafficEnabled ? 'Trafic vivant activé sur la côte et la baie !' : 'Véhicules garés sur leurs emplacements.', 'info');
    }
    updateWalkHUD();
  };

  window.quartierToggleAmbient = function () {
    soundEngine.enabled = !soundEngine.enabled;
    if (soundEngine.enabled) {
      startOceanAmbience();
      if (typeof showToast === 'function') showToast('Ambiance côtière 3D activée.', 'info');
    } else {
      stopOceanAmbience();
      stopVehicleEngineSound();
      if (typeof showToast === 'function') showToast('Ambiance sonore du Quartier coupée.', 'info');
    }
    updateWalkHUD();
  };

  window.quartierSetFamilySubTab = function (sub) {
    lifeRuntime.familySubTab = sub;
    if (typeof playFX === 'function') playFX('tab');
    const B = getBridge();
    if (B) B.renderQuartierHUD();
  };

  window.quartierUpdateAvatar = function (field, val) {
    const L = ensureLifeData();
    const B = getBridge();
    if (!L) return;
    L.avatar[field] = String(val || '').trim() || L.avatar[field];
    if (field === 'beardStyle') L.avatar.beard = (L.avatar.beardStyle === 'barbe');
    if (typeof saveState === 'function') saveState();
    rebuildPlayerAvatar();
    if (B) B.renderQuartierHUD();
  };

  window.quartierSetAvatarGender = function (gender) {
    const L = ensureLifeData();
    const B = getBridge();
    if (!L) return;
    const g = gender === 'femme' ? 'femme' : 'homme';
    L.avatar.gender = g;
    L.avatar.silhouette = g === 'femme' ? 'slim' : 'classic';
    if (g === 'femme') {
      L.avatar.beard = false;
      if (L.avatar.hair === 'court') L.avatar.hair = 'long';
      L.avatar.outfitStyle = 'robe';
    } else {
      if (L.avatar.outfitStyle === 'robe') L.avatar.outfitStyle = 'pantalon';
      if (L.avatar.hair === 'long' || L.avatar.hair === 'chignon') L.avatar.hair = 'court';
    }
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('tab');
    rebuildPlayerAvatar();
    if (B) B.renderQuartierHUD();
  };

  window.quartierToggleAvatarBeard = function () {
    const L = ensureLifeData();
    const B = getBridge();
    if (!L) return;
    L.avatar.beard = !L.avatar.beard;
    if (typeof saveState === 'function') saveState();
    rebuildPlayerAvatar();
    if (B) B.renderQuartierHUD();
  };

  window.quartierSetAvatarSkin = id => window.quartierUpdateAvatar('skin', id);
  window.quartierSetAvatarHairColor = id => window.quartierUpdateAvatar('hairColor', id);
  window.quartierSetAvatarTopColor = id => window.quartierUpdateAvatar('topColor', id);
  window.quartierSetAvatarBottomColor = id => window.quartierUpdateAvatar('bottomColor', id);
  window.quartierSetAvatarShoeColor = id => window.quartierUpdateAvatar('shoeColor', id);
  window.quartierSetAvatarEyeColor = id => window.quartierUpdateAvatar('eyeColor', id);

  window.quartierRandomizeAvatar = function () {
    const L = ensureLifeData();
    const B = getBridge();
    if (!L) return;
    const pick = arr => arr[Math.floor(Math.random() * arr.length)].id;
    L.avatar.skin = pick(SKIN_TONES);
    L.avatar.eyeColor = pick(EYE_COLORS);
    L.avatar.hair = pick(HAIR_STYLES);
    L.avatar.hairColor = pick(HAIR_COLORS);
    L.avatar.topStyle = pick(TOP_STYLES);
    L.avatar.topColor = pick(OUTFIT_COLORS);
    L.avatar.bottomColor = pick(BOTTOM_COLORS);
    L.avatar.shoeColor = pick(SHOE_COLORS);
    L.avatar.hat = pick(HAT_STYLES);
    L.avatar.glasses = pick(GLASSES_STYLES);
    L.avatar.backItem = pick(BACK_ITEMS);
    if (L.avatar.gender !== 'femme') {
      L.avatar.beardStyle = pick(BEARD_STYLES);
      L.avatar.beard = L.avatar.beardStyle === 'barbe';
    }
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('tab');
    rebuildPlayerAvatar();
    if (B) B.renderQuartierHUD();
  };

  window.quartierTalkNpc = talkToNpc;
  window.quartierGiftNpc = giftNpc;
  window.quartierProposeNpc = proposeMarriage;
  window.quartierAddChild = addChildToFamily;
  window.quartierGrowChild = growChildStage;
  window.quartierAdoptPet = adoptPet;
  window.quartierChangePetCoat = changePetCoat;
  window.quartierDivorceSpouse = divorceSpouse;
  window.quartierToggleSpouseFollow = toggleSpouseFollow;
  window._Q3D_launchFireworks = launch3DFireworks;
  window._Q3D_playWeddingBells = playWeddingBellsFX;
  window.quartierToggleWalkTools = function () {
    lifeRuntime.walkToolsOpen = !lifeRuntime.walkToolsOpen;
    if (typeof playFX === 'function') playFX('tab');
    updateWalkHUD();
  };
  window.quartierStartRoadChallenge = startRoadChallenge;
  window.quartierStartSuburbChallenge = startSuburbChallenge;
  window.quartierStopRoadChallenge = () => stopRoadChallenge(false);
  window.quartierPlaySportChallenge = function (kind, placementId) {
    const B = getBridge();
    if (B && placementId) {
      const grp = B.getPlacementGroups()[placementId];
      if (grp) {
        lifeRuntime.playerPos.x = grp.position.x;
        lifeRuntime.playerPos.z = grp.position.z + 3.2;
        lifeRuntime.playerPos.y = getTerrainHeightAt(lifeRuntime.playerPos.x, lifeRuntime.playerPos.z);
      }
      B.getQState().drawerOpen = false;
    }
    if (lifeRuntime.mode !== 'walk') setQuartierMode('walk');
    openSkillChallenge(kind);
  };
  window.quartierShootSkillChallenge = shootSkillChallenge;
  window.quartierCloseSkillChallenge = closeSkillChallenge;
  window.quartierRecenterPlayer = recenterPlayerToPromenade;
})();
