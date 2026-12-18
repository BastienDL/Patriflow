/* ============================================================================
 * PatriFlow v10.5.0 — Mon Quartier Patrimonial (Ville Côtière 3D)
 * Étape 1 : Moteur 3D Low-Poly (Three.js), Économie Patri€uros (1 € = 500 P€),
 *           Mode Découvert, Revente -20 %, Bonus Épargne, 6 Trophées évolutifs (dont Assurance-Vie)
 *           et Mode Architecte complet (PC & Mobile tactile).
 * ============================================================================ */

(function () {
  'use strict';

  const DIFFICULTY_MODES = {
    noob: { id: 'noob', label: 'Noob', rate: 1000, rateText: '1 € = 1 000 P€' },
    easy: { id: 'easy', label: 'Easy', rate: 500, rateText: '1 € = 500 P€' },
    hard: { id: 'hard', label: 'Hard', rate: 100, rateText: '1 € = 100 P€' }
  };
  const RESALE_RATIO = 0.80; // Décote de 20 % à la revente
  const DAILY_TREASURE_PE = 2000;

  const DAILY_TREASURE_SPOTS = [
    { x: -16, y: 0.14, z: 15.2, hint: 'Plage Ouest' },
    { x: 14, y: 0.14, z: 15.0, hint: 'Plage Est' },
    { x: -21, y: 0.25, z: -1.5, hint: 'Avenue Ouest' },
    { x: 21, y: 0.25, z: -1.5, hint: 'Avenue Est' },
    { x: 0, y: 2.6, z: -16.2, hint: 'Hauteurs panoramiques' },
    { x: 30, y: 1.1, z: 1.5, hint: 'Entrée du Cap Privé' },
    { x: -14, y: 0.22, z: 18.8, hint: 'Jetée Ouest de la Marina' },
    { x: 10, y: 0.22, z: 18.8, hint: 'Jetée Est de la Marina' }
  ];

  // Paliers mensuels de taux d'épargne réel
  const SAVINGS_BONUS_TIERS = [
    { id: 't20', minPct: 20, totalBonus: 25000, label: '≥ 20 % (Épargnant solide)' },
    { id: 't30', minPct: 30, totalBonus: 60000, label: '≥ 30 % (Super gestionnaire)' },
    { id: 't50', minPct: 50, totalBonus: 150000, label: '≥ 50 % (Mode FIRE 🔥)' }
  ];
  const STREAK_BONUS_PE = 50000; // 3 mois consécutifs >= 20 %

  // ==========================================================================
  // 1. CATALOGUE PATRIMONIAL (17 BIENS CALIBRÉS SUR LES PRIX RÉELS MOYENS)
  // ==========================================================================
  const QUARTIER_CATALOG = [
    // LOGEMENTS
    { id: 'yourte', name: 'Yourte bohème + terrasse bois', category: 'logement', price: 75000, slotTypes: ['land', 'hill', 'cape', 'suburb'], zoneLabel: 'Tout terrain', icon: '⛺', desc: 'Habitat circulaire écolo très cosy avec lucarne et guirlande.' },
    { id: 'studio', name: 'Cabanon côtier / Studio', category: 'logement', price: 120000, slotTypes: ['land', 'hill', 'suburb'], zoneLabel: 'Cœur côtier', icon: '🏠', desc: 'Première résidence cosy face à la promenade.' },
    { id: 'studio_moderne', name: 'Studio design + roof-top', category: 'logement', price: 185000, slotTypes: ['land', 'hill', 'suburb'], zoneLabel: 'Cœur côtier', icon: '🪟', desc: 'Studio vitré moderne avec toit-terrasse panoramique et parasol.' },
    { id: 'maison', name: 'Maison familiale + jardin', category: 'logement', price: 320000, slotTypes: ['land', 'hill', 'suburb'], zoneLabel: 'Cœur côtier', icon: '🏡', desc: 'Pavillon chaleureux avec jardin arboré.' },
    { id: 'immeuble', name: 'Petit immeuble (4 lots)', category: 'logement', price: 650000, slotTypes: ['land', 'suburb'], zoneLabel: 'Cœur côtier', icon: '🏢', desc: 'Immeuble de rapport côtier avec balcons.' },
    { id: 'villa', name: 'Villa contemporaine + piscine', category: 'logement', price: 1250000, slotTypes: ['hill', 'cape', 'suburb'], zoneLabel: 'Hauteurs / Cap', icon: '🏖️', desc: 'Architecture moderne, baies vitrées et piscine turquoise.' },
    { id: 'chalet_architecte', name: 'Villa d’Architecte & Patio', category: 'logement', price: 890000, slotTypes: ['land', 'hill', 'cape', 'suburb'], zoneLabel: 'Tout terrain', icon: '🏡', desc: 'Pavillon contemporain bois & verre avec patio lumineux.' },
    { id: 'manoir', name: 'Manoir patrimonial', category: 'logement', price: 4500000, slotTypes: ['cape', 'hill', 'suburb'], zoneLabel: 'Cap Privé', icon: '🏰', desc: 'Demeure d’exception avec tourelles et parc privé.' },
    { id: 'tour', name: 'Tour résidentielle', category: 'logement', price: 15000000, slotTypes: ['hill', 'suburb'], zoneLabel: 'Hauteurs', icon: '🏙️', desc: 'Tour cylindrique vitrée qui domine toute la baie.' },
    { id: 'gratte_ciel', name: 'Gratte-ciel iconique (Skyline)', category: 'logement', price: 25000000, slotTypes: ['hill', 'cape', 'suburb'], zoneLabel: 'Hauteurs / Cap', icon: '🗼', desc: 'Monumental gratte-ciel à gradins vitrés et flèche illuminée.' },

    // VÉHICULES (VOITURES & 2-ROUES)
    { id: 'scooter', name: 'Scooter rétro (type Vespa)', category: 'voiture', price: 5500, slotTypes: ['car'], zoneLabel: 'Boucle côtière', icon: '🛵', desc: 'Deux-roues rétro agile et chic pour longer la plage.' },
    { id: 'moto', name: 'Moto sportive / Roadster', category: 'voiture', price: 16000, slotTypes: ['car'], zoneLabel: 'Boucle côtière', icon: '🏍️', desc: 'Roadster racé, échappement chromé et sensations garanties.' },
    { id: 'citadine', name: 'Citadine sobre', category: 'voiture', price: 22000, slotTypes: ['car'], zoneLabel: 'Boucle côtière', icon: '🚗', desc: 'Compacte urbaine fiable et économique.' },
    { id: 'suv_elec', name: 'Berline / SUV électrique', category: 'voiture', price: 55000, slotTypes: ['car'], zoneLabel: 'Boucle côtière', icon: '🚙', desc: 'Silencieuse et moderne avec sa borne de recharge.' },
    { id: 'sportive_911', name: 'Sportive allemande (type 911)', category: 'voiture', price: 160000, slotTypes: ['car'], zoneLabel: 'Boucle côtière', icon: '🏎️', desc: 'Coupé sportif racé prêt pour la corniche.' },
    { id: 'kart_course', name: 'Kart de compétition', category: 'voiture', price: 12000, slotTypes: ['car'], zoneLabel: 'Route / Circuit', icon: '🏁', desc: 'Ultra-agile et nerveux — taillé sur mesure pour le Grand Circuit !' },
    { id: 'van_camper', name: 'Van aménagé Road-trip', category: 'voiture', price: 68000, slotTypes: ['car'], zoneLabel: 'Route / Circuit', icon: '🚐', desc: 'Fourgon aménagé chic pour sillonner la côte en liberté.' },
    { id: 'suv_luxe', name: '4x4 / Limousine de luxe', category: 'voiture', price: 125000, slotTypes: ['car'], zoneLabel: 'Route / Circuit', icon: '🚘', desc: 'Prestige royal, silhouette imposante et confort absolu.' },
    { id: 'supercar_ferrari', name: 'Supercar italienne (type Ferrari)', category: 'voiture', price: 280000, slotTypes: ['car'], zoneLabel: 'Route / Circuit', icon: '🔥', desc: 'Rouge iconique, aileron bas et prestige absolu.' },
    { id: 'hypercar_f1', name: 'Hypercar / Proto Grand Prix', category: 'voiture', price: 950000, slotTypes: ['car'], zoneLabel: 'Route / Circuit', icon: '⚡', desc: 'Monstre d’aérodynamique à vitesse record — la reine du Circuit !' },

    // MER & AIR
    { id: 'bateau_moteur', name: 'Bateau à moteur (day-cruiser)', category: 'mer_air', price: 45000, slotTypes: ['water', 'yacht'], zoneLabel: 'Ponton Marina', icon: '🚤', desc: 'Idéal pour les sorties rapides sur la baie.' },
    { id: 'voilier', name: 'Voilier de croisière', category: 'mer_air', price: 250000, slotTypes: ['water', 'yacht'], zoneLabel: 'Ponton Marina', icon: '⛵', desc: 'Grand mât et voiles blanches gonflées par le vent.' },
    { id: 'hors_bord_sport', name: 'Hors-bord Offshore (Course)', category: 'mer_air', price: 95000, slotTypes: ['water', 'yacht'], zoneLabel: 'Ponton / Île', icon: '🚤', desc: 'Coque profilée ultra-rapide pour fendre les vagues de la baie !' },
    { id: 'house_boat', name: 'Villa Flottante / Catamaran', category: 'mer_air', price: 520000, slotTypes: ['water', 'yacht'], zoneLabel: 'Ponton / Île', icon: '⛵', desc: 'Lodge flottant vitré et habitable, amarrable sur tous les pontons.' },
    { id: 'yacht', name: 'Yacht de luxe', category: 'mer_air', price: 3000000, slotTypes: ['yacht'], zoneLabel: 'Grande Marina', icon: '🛳️', desc: 'Multi-ponts illuminé amarré à la grande jetée.' },
    { id: 'mega_yacht', name: 'Méga-Yacht Impérial', category: 'mer_air', price: 8500000, slotTypes: ['yacht'], zoneLabel: 'Grande Marina / Île', icon: '🚢', desc: 'Paquebot privé monumental multi-ponts pour les plus grands quais.' },
    { id: 'helicoptere', name: 'Hélicoptère + Hélipad', category: 'mer_air', price: 3500000, slotTypes: ['heli'], zoneLabel: 'Cap Privé', icon: '🚁', desc: 'Héliport privé avec rotor animé vue océan.' },
    { id: 'jet_prive', name: 'Jet Privé + Piste d’atterrissage', category: 'mer_air', price: 12000000, slotTypes: ['runway'], zoneLabel: 'Aérodrome Privé', icon: '✈️', desc: 'Biréacteur prestige sur sa piste balisée — survole toute la côte !' },

    // CADRE DE VIE, LOISIRS & ATTRACTIONS
    { id: 'parc', name: 'Parc arboré & fontaine', category: 'cadre', price: 35000, slotTypes: ['land', 'hill', 'cape'], zoneLabel: 'Tout terrain', icon: '🌳', desc: 'Espace vert fleuri avec bancs et petit bassin.' },
    { id: 'petanque', name: 'Terrain de pétanque', category: 'cadre', price: 28000, slotTypes: ['land', 'hill', 'cape'], zoneLabel: 'Tout terrain', icon: '⚪', desc: 'Boulodrome sablé, cochonnet, boules chromées et banc ombragé.' },
    { id: 'cafe', name: 'Café de plage', category: 'cadre', price: 65000, slotTypes: ['land'], zoneLabel: 'Cœur côtier', icon: '☕', desc: 'Terrasse ensoleillée et parasols face à la mer.' },
    { id: 'aire_jeux', name: 'Aire de jeux enfants', category: 'cadre', price: 85000, slotTypes: ['land', 'hill', 'cape'], zoneLabel: 'Tout terrain', icon: '🛝', desc: 'Toboggan coloré, balançoire et tourniquet animés — attire vos enfants !' },
    { id: 'tennis', name: 'Terrain de tennis', category: 'cadre', price: 90000, slotTypes: ['land', 'hill', 'cape'], zoneLabel: 'Quartier / Cap', icon: '🎾', desc: 'Court en terre battue avec filet et éclairage.' },
    { id: 'football', name: 'Terrain de football', category: 'cadre', price: 140000, slotTypes: ['land', 'hill', 'cape'], zoneLabel: 'Tout terrain', icon: '⚽', desc: 'Pelouse tracée, 2 cages avec filets et 4 projecteurs nocturnes.' },
    { id: 'basket', name: 'Terrain de basket', category: 'cadre', price: 115000, slotTypes: ['land', 'hill', 'cape'], zoneLabel: 'Tout terrain', icon: '🏀', desc: 'Playground tracé avec 2 paniers, joueurs animés et ballon rebondissant.' },
    { id: 'piscine_olympique', name: 'Grande piscine olympique', category: 'cadre', price: 480000, slotTypes: ['land', 'hill', 'cape'], zoneLabel: 'Tout terrain', icon: '🏊', desc: 'Bassin 6 couloirs avec lignes d’eau, plongeoir et nageurs animés.' },
    { id: 'grande_roue', name: 'Grande roue panoramique', category: 'cadre', price: 1800000, slotTypes: ['land', 'hill', 'cape'], zoneLabel: 'Tout terrain', icon: '🎡', desc: 'Roue illuminée animée — embarquez dans une nacelle vue 360° !' },
    { id: 'jardin_zen', name: 'Jardin Japonais Zen (Torii & Koï)', category: 'cadre', price: 165000, slotTypes: ['land', 'hill', 'cape'], zoneLabel: 'Tout terrain', icon: '⛩️', desc: 'Portail Torii vermillon, pont courbé, bassin turquoise et cerisiers.' },
    { id: 'mini_golf', name: 'Mini-Golf Ludique (Moulin & Défi)', category: 'cadre', price: 160000, slotTypes: ['land', 'hill', 'cape'], zoneLabel: 'Tout terrain', icon: '⛳', desc: 'Moulin à vent animé, pont de bois, joueur qui putte & défi d’adresse !' },
    { id: 'observatoire', name: 'Observatoire Astronomique', category: 'cadre', price: 1450000, slotTypes: ['hill', 'cape', 'land'], zoneLabel: 'Hauteurs / Cap', icon: '🔭', desc: 'Coupole blanche rotative et télescope pointé vers les étoiles.' },
    { id: 'montagne_russe', name: 'Montagne russe (Grand huit)', category: 'cadre', price: 4200000, slotTypes: ['hill', 'cape', 'land'], zoneLabel: 'Tout terrain', icon: '🎢', desc: 'Circuit ondulé 3D et wagon lancé à pleine vitesse — embarquez à bord !' },
    // COLLECTORS EXCLUSIFS COACH IA (GRATUITS UNE FOIS DÉBLOQUÉS · v16.3.0)
    { id: 'collector_montgolfiere', name: 'Montgolfière Royale (Collector)', category: 'cadre', price: 0, isCollector: true, slotTypes: ['land', 'hill', 'cape'], zoneLabel: 'Tout terrain', icon: '🎈', desc: 'Objet Collector Coach IA · Ballon doré flottant au-dessus de votre baie !' },
    { id: 'collector_foodtruck', name: 'Food-Truck Gourmet (Collector)', category: 'cadre', price: 0, isCollector: true, slotTypes: ['land', 'hill', 'suburb'], zoneLabel: 'Cœur côtier', icon: '🚚', desc: 'Objet Collector Coach IA · Camion street-food festif avec auvent et terrasse !' },
    { id: 'collector_phare', name: 'Phare Lumineux (Collector)', category: 'cadre', price: 0, isCollector: true, slotTypes: ['cape', 'hill', 'land'], zoneLabel: 'Cap / Tout terrain', icon: '🚨', desc: 'Objet Collector Coach IA · Phare côtier rayé avec faisceau rotatif lumineux !' }
  ];

  // ==========================================================================
  // 2. PLAN DES PARCELLES DE LA VILLE CÔTIÈRE (4 ZONES)
  // ==========================================================================
  const QUARTIER_SLOTS = [
    // Cœur côtier (Centre — y = 0.25)
    { id: 'land_1', type: 'land', zone: 'Cœur côtier', label: 'Parcelle Promenade Ouest', x: -18, y: 0.25, z: 3, w: 7.4, d: 7.4 },
    { id: 'land_2', type: 'land', zone: 'Cœur côtier', label: 'Parcelle Avenue Centrale', x: -8, y: 0.25, z: 3, w: 7.4, d: 7.4 },
    { id: 'land_3', type: 'land', zone: 'Cœur côtier', label: 'Parcelle Place Est', x: 8, y: 0.25, z: 3, w: 7.4, d: 7.4 },
    { id: 'land_4', type: 'land', zone: 'Cœur côtier', label: 'Parcelle Corniche Est', x: 18, y: 0.25, z: 3, w: 7.4, d: 7.4 },
    { id: 'land_5', type: 'land', zone: 'Cœur côtier', label: 'Parcelle Jardin Nord-Ouest', x: -18, y: 0.25, z: -7, w: 7.4, d: 7.4 },
    { id: 'land_6', type: 'land', zone: 'Cœur côtier', label: 'Parcelle Villa Centrale', x: -8, y: 0.25, z: -7, w: 7.4, d: 7.4 },
    { id: 'land_7', type: 'land', zone: 'Cœur côtier', label: 'Parcelle Parc Est', x: 8, y: 0.25, z: -7, w: 7.4, d: 7.4 },
    { id: 'land_8', type: 'land', zone: 'Cœur côtier', label: 'Parcelle Belvédère Sud', x: 18, y: 0.25, z: -7, w: 7.4, d: 7.4 },

    // Hauteurs panoramiques (Nord — plateau surélevé y = 2.6)
    { id: 'hill_1', type: 'hill', zone: 'Hauteurs panoramiques', label: 'Terrasse Panoramique Ouest', x: -16, y: 2.6, z: -21, w: 9.2, d: 8.6 },
    { id: 'hill_2', type: 'hill', zone: 'Hauteurs panoramiques', label: 'Sommet Vue Baie', x: 0, y: 2.6, z: -22, w: 9.6, d: 8.8 },
    { id: 'hill_3', type: 'hill', zone: 'Hauteurs panoramiques', label: 'Terrasse Panoramique Est', x: 16, y: 2.6, z: -21, w: 9.2, d: 8.6 },

    // Cap Privé (Presqu'île Est — y = 1.1)
    { id: 'cape_1', type: 'cape', zone: 'Cap Privé', label: 'Domaine du Cap', x: 33, y: 1.1, z: -4, w: 9.8, d: 9.4 },
    { id: 'cape_2', type: 'cape', zone: 'Cap Privé', label: 'Jardin du Cap', x: 33, y: 1.1, z: 7.5, w: 8.4, d: 7.8 },
    { id: 'heli_1', type: 'heli', zone: 'Cap Privé', label: 'Héliport du Cap', x: 43, y: 1.1, z: 1.5, w: 7.5, d: 7.5 },
    { id: 'runway_1', type: 'runway', zone: 'Aérodrome Privé', label: 'Piste Jet Privé', x: 48, y: 1.1, z: -22, w: 18.0, d: 8.4 },

    // Stationnements côtiers (Voitures — y = 0.26)
    { id: 'car_1', type: 'car', zone: 'Boucle côtière', label: 'Place Corniche Ouest', x: -13, y: 0.26, z: 10.6, w: 4.2, d: 2.6 },
    { id: 'car_2', type: 'car', zone: 'Boucle côtière', label: 'Place Promenade Centre', x: -3.5, y: 0.26, z: 10.6, w: 4.2, d: 2.6 },
    { id: 'car_3', type: 'car', zone: 'Boucle côtière', label: 'Place Marina Est', x: 12.5, y: 0.26, z: 10.6, w: 4.2, d: 2.6 },
    { id: 'car_4', type: 'car', zone: 'Boucle côtière', label: 'Place Avenue Nord', x: 0, y: 0.26, z: -13.4, w: 4.2, d: 2.6 },

    // Front de mer & Marina (Sud — sur l'eau y = -0.35)
    { id: 'water_1', type: 'water', zone: 'Marina Sud', label: 'Ponton Ouest A', x: -14, y: -0.35, z: 23.5, w: 5.5, d: 7.5 },
    { id: 'water_2', type: 'water', zone: 'Marina Sud', label: 'Ponton Ouest B', x: -5, y: -0.35, z: 23.5, w: 5.5, d: 7.5 },
    { id: 'water_3', type: 'water', zone: 'Marina Sud', label: 'Ponton Est C', x: 7, y: -0.35, z: 23.5, w: 5.5, d: 7.5 },
    { id: 'yacht_1', type: 'yacht', zone: 'Grande Marina', label: 'Quai Grande Marina', x: 20, y: -0.35, z: 26.5, w: 10.5, d: 9.0 },

    // Extension Ouest — Quartier Résidentiel (déblocable)
    { id: 'land_w1', extId: 'ext_west', type: 'land', zone: 'Quartier Ouest', label: 'Parcelle Promenade Ouest II', x: -34, y: 0.25, z: 3, w: 7.4, d: 7.4 },
    { id: 'land_w2', extId: 'ext_west', type: 'land', zone: 'Quartier Ouest', label: 'Parcelle Corniche Ouest', x: -44, y: 0.25, z: 3, w: 7.4, d: 7.4 },
    { id: 'land_w3', extId: 'ext_west', type: 'land', zone: 'Quartier Ouest', label: 'Parcelle Jardin Ouest II', x: -34, y: 0.25, z: -7, w: 7.4, d: 7.4 },
    { id: 'land_w4', extId: 'ext_west', type: 'land', zone: 'Quartier Ouest', label: 'Parcelle Parc Ouest', x: -44, y: 0.25, z: -7, w: 7.4, d: 7.4 },
    { id: 'car_w1', extId: 'ext_west', type: 'car', zone: 'Quartier Ouest', label: 'Place Corniche Ouest II', x: -34, y: 0.26, z: 10.6, w: 4.2, d: 2.6 },
    { id: 'car_w2', extId: 'ext_west', type: 'car', zone: 'Quartier Ouest', label: 'Place Avenue Ouest', x: -44, y: 0.26, z: 10.6, w: 4.2, d: 2.6 },

    // Extension Nord — Terrasses des Hauteurs (déblocable)
    { id: 'hill_n1', extId: 'ext_north', type: 'hill', zone: 'Hauteurs Nord', label: 'Belvédère Nord-Ouest', x: -16, y: 2.6, z: -33.5, w: 9.2, d: 8.6 },
    { id: 'hill_n2', extId: 'ext_north', type: 'hill', zone: 'Hauteurs Nord', label: 'Grand Sommet Panoramique', x: 0, y: 2.6, z: -34.5, w: 9.6, d: 8.8 },
    { id: 'hill_n3', extId: 'ext_north', type: 'hill', zone: 'Hauteurs Nord', label: 'Belvédère Nord-Est', x: 16, y: 2.6, z: -33.5, w: 9.2, d: 8.6 },

    // Extension Sud-Est — L'Île Privée (déblocable)
    { id: 'cape_i1', extId: 'ext_island', type: 'cape', zone: 'Île Privée', label: 'Domaine Ouest de l’Île', x: 40, y: 1.1, z: 26.5, w: 9.4, d: 8.8 },
    { id: 'cape_i2', extId: 'ext_island', type: 'cape', zone: 'Île Privée', label: 'Domaine Royal de l’Île', x: 50.5, y: 1.1, z: 33.5, w: 9.4, d: 8.8 },
    { id: 'yacht_2', extId: 'ext_island', type: 'yacht', zone: 'Île Privée', label: 'Quai Privé de l’Île', x: 34.5, y: -0.35, z: 39.5, w: 10.5, d: 9.0 },
    { id: 'water_i1', extId: 'ext_island', type: 'water', zone: 'Île Privée', label: 'Ponton Privé de l’Île', x: 49.5, y: -0.35, z: 43.2, w: 5.8, d: 7.5 },

    // Extension Nord-Ouest — Grand Circuit Automobile (4 stands véhicules terrestres)
    { id: 'car_c1', extId: 'ext_circuit', type: 'car', zone: 'Grand Circuit', label: 'Stand Paddock #1', x: -76, y: 0.26, z: -27.2, w: 4.4, d: 2.8 },
    { id: 'car_c2', extId: 'ext_circuit', type: 'car', zone: 'Grand Circuit', label: 'Stand Paddock #2', x: -67, y: 0.26, z: -27.2, w: 4.4, d: 2.8 },
    { id: 'car_c3', extId: 'ext_circuit', type: 'car', zone: 'Grand Circuit', label: 'Stand Paddock #3', x: -58, y: 0.26, z: -27.2, w: 4.4, d: 2.8 },
    { id: 'car_c4', extId: 'ext_circuit', type: 'car', zone: 'Grand Circuit', label: 'Stand Paddock #4', x: -49, y: 0.26, z: -27.2, w: 4.4, d: 2.8 },

    // Extension Nord-Est — Grand Golf & Country Club (1 seul emplacement : Héliport VIP)
    { id: 'heli_2', extId: 'ext_golf', type: 'heli', zone: 'Grand Golf', label: 'Héliport du Country Club', x: 49, y: 1.1, z: -69, w: 7.5, d: 7.5 },

    // Extension Banlieue Résidentielle (Logements habitables uniquement · -50 % sur le prix !)
    { id: 'sub_w1', extId: 'ext_suburb', type: 'suburb', zone: 'Banlieue Ouest (-50 %)', label: 'Banlieue Ouest · Lot 1', x: -128.5, y: 2.35, z: 4, w: 8.6, d: 8.6 },
    { id: 'sub_w2', extId: 'ext_suburb', type: 'suburb', zone: 'Banlieue Ouest (-50 %)', label: 'Banlieue Ouest · Lot 2', x: -128.5, y: 2.35, z: -12, w: 8.6, d: 8.6 },
    { id: 'sub_w3', extId: 'ext_suburb', type: 'suburb', zone: 'Banlieue Ouest (-50 %)', label: 'Banlieue Ouest · Lot 3', x: -128.5, y: 2.35, z: -28, w: 8.6, d: 8.6 },
    { id: 'sub_w4', extId: 'ext_suburb', type: 'suburb', zone: 'Banlieue Ouest (-50 %)', label: 'Banlieue Ouest · Lot 4', x: -128.5, y: 2.35, z: -44, w: 8.6, d: 8.6 },
    { id: 'sub_w5', extId: 'ext_suburb', type: 'suburb', zone: 'Banlieue Ouest (-50 %)', label: 'Banlieue Ouest · Lot 5', x: -128.5, y: 2.35, z: -60, w: 8.6, d: 8.6 },
    { id: 'sub_n1', extId: 'ext_suburb', type: 'suburb', zone: 'Banlieue Nord (-50 %)', label: 'Banlieue Nord · Lot 1', x: -106, y: 2.35, z: -94.5, w: 8.8, d: 8.8 },
    { id: 'sub_n2', extId: 'ext_suburb', type: 'suburb', zone: 'Banlieue Nord (-50 %)', label: 'Banlieue Nord · Lot 2', x: -88, y: 2.35, z: -94.5, w: 8.8, d: 8.8 },
    { id: 'sub_n3', extId: 'ext_suburb', type: 'suburb', zone: 'Banlieue Nord (-50 %)', label: 'Banlieue Nord · Lot 3', x: -70, y: 2.35, z: -94.5, w: 8.8, d: 8.8 },
    { id: 'sub_n4', extId: 'ext_suburb', type: 'suburb', zone: 'Banlieue Nord (-50 %)', label: 'Banlieue Nord · Lot 4', x: -52, y: 2.35, z: -94.5, w: 8.8, d: 8.8 },
    { id: 'sub_n5', extId: 'ext_suburb', type: 'suburb', zone: 'Banlieue Nord (-50 %)', label: 'Banlieue Nord · Lot 5', x: -34, y: 2.35, z: -94.5, w: 8.8, d: 8.8 },
    { id: 'sub_n6', extId: 'ext_suburb', type: 'suburb', zone: 'Banlieue Nord (-50 %)', label: 'Banlieue Nord · Lot 6', x: -16, y: 2.35, z: -94.5, w: 8.8, d: 8.8 }
  ];

  const TERRAIN_EXTENSIONS = [
    {
      id: 'ext_suburb',
      name: 'Banlieue Résidentielle (-50 % Logements)',
      price: 150000,
      icon: '🏘️',
      zoneLabel: 'Banlieue',
      desc: 'Ouvre les 2 grandes rives du fond (+11 parcelles logements habitables à -50 % du prix ville) + 2 Grands Ponts suspendus & Chrono Grand Tour !',
      signPos: [-118, 2.8, -14],
      focus: [-84, 2.5, -56, 88]
    },
    {
      id: 'ext_west',
      name: 'Extension Ouest — Quartier Résidentiel',
      price: 1500000,
      icon: '🗺️',
      zoneLabel: 'Ouest',
      desc: 'Prolonge le front de mer & la route vers l’Ouest (+4 parcelles résidentielles, +2 places voitures).',
      signPos: [-38, 1.0, -2],
      focus: [-38, 0.5, -1, 44]
    },
    {
      id: 'ext_north',
      name: 'Terrasses des Hauteurs Nord',
      price: 3000000,
      icon: '⛰️',
      zoneLabel: 'Hauteurs Nord',
      desc: 'Agrandit le plateau panoramique Nord (+3 grands terrains pour Villas, Manoirs ou Tours).',
      signPos: [0, 0.9, -35.5],
      focus: [0, 2.8, -33, 44]
    },
    {
      id: 'ext_circuit',
      name: 'Grand Circuit Automobile (F1 & Drift)',
      price: 4000000,
      icon: '🏁',
      zoneLabel: 'Grand Circuit',
      desc: 'Énorme circuit de course avec vibreurs, tribune, paddock, chrono Grand Prix & +4 places véhicules terrestres !',
      signPos: [-64, 1.0, -35],
      focus: [-64, 1.2, -35, 62]
    },
    {
      id: 'ext_golf',
      name: 'Grand Golf & Country Club (Rive du Fleuve)',
      price: 4500000,
      icon: '⛳',
      zoneLabel: 'Grand Golf',
      desc: 'Immense parcours 3 trous vivant avec Club-House, lac, golfeurs & voiturettes animées, viaduc sur le fleuve & +1 Héliport VIP !',
      signPos: [30, 1.2, -74],
      focus: [30, 1.8, -76, 62]
    },
    {
      id: 'ext_island',
      name: "L'Île Privée Sud-Est",
      price: 5000000,
      icon: '🏝️',
      zoneLabel: 'Île Privée',
      desc: 'Île paradisiaque reliée par un pont courbé (+2 domaines prestige, 1 quai Yacht & +1 ponton bateau).',
      signPos: [45, 1.4, 30],
      focus: [45, 1.2, 30, 48]
    }
  ];

  const ITEM_COLOR_PALETTE = [
    { hex: '#DC2626', num: 0xDC2626, label: 'Rouge' },
    { hex: '#2563EB', num: 0x2563EB, label: 'Bleu' },
    { hex: '#10B981', num: 0x10B981, label: 'Émeraude' },
    { hex: '#FACC15', num: 0xFACC15, label: 'Or' },
    { hex: '#F8FAFC', num: 0xF8FAFC, label: 'Blanc' },
    { hex: '#1E293B', num: 0x1E293B, label: 'Anthracite' },
    { hex: '#EC4899', num: 0xEC4899, label: 'Corail' },
    { hex: '#D97706', num: 0xD97706, label: 'Ocre / Terracotta' }
  ];

  const SECONDARY_COLOR_PALETTE = [
    { hex: '#EA580C', label: 'Tuiles' },
    { hex: '#334155', label: 'Ardoise' },
    { hex: '#F8FAFC', label: 'Blanc' },
    { hex: '#0EA5E9', label: 'Lagon' },
    { hex: '#FACC15', label: 'Or' },
    { hex: '#E11D48', label: 'Rubis' },
    { hex: '#8B5CF6', label: 'Violet' },
    { hex: '#10B981', label: 'Émeraude' }
  ];

  // Positions fixes des 6 Trophées d'enveloppes gratuits
  const TROPHY_DEFS = [
    {
      id: 'phare',
      name: 'Le Phare de Précaution',
      envelopeLabel: 'Livrets Épargne',
      zone: 'Pointe Rocheuse Ouest',
      x: -31, y: 1.0, z: 16,
      thresholds: [1, 5000, 15000],
      tiers: ['Petit phare côtier', 'Phare rayé & lanterne', 'Grand phare à faisceau doré']
    },
    {
      id: 'obelisque',
      name: "L'Obélisque de la Bourse",
      envelopeLabel: 'PEA & CTO',
      zone: 'Place Centrale',
      x: 0, y: 0.28, z: -2,
      thresholds: [1, 5000, 25000],
      tiers: ['Stèle bleue', 'Colonne marbre & or', 'Obélisque au cristal lumineux']
    },
    {
      id: 'monolithe',
      name: 'Le Monolithe Crypto',
      envelopeLabel: 'CryptoMonnaies',
      zone: 'Belvédère Nord-Ouest',
      x: -29, y: 2.3, z: -16,
      thresholds: [1, 2000, 10000],
      tiers: ['Prisme ambre', 'Monolithe en lévitation', 'Cristal aux anneaux orbitaux']
    },
    {
      id: 'fontaine',
      name: 'La Fontaine des Flux',
      envelopeLabel: 'Crowdlending & Obligations',
      zone: 'Promenade Côtière',
      x: 0, y: 0.28, z: 6.2,
      thresholds: [1, 2000, 10000],
      tiers: ['Bassin côtier', 'Fontaine à jets animés', 'Fontaine monumentale illuminée']
    },
    {
      id: 'arche',
      name: "L'Arche des Caps",
      envelopeLabel: 'Objectifs Patrimoniaux',
      zone: 'Entrée de la Marina',
      x: 1, y: 0.26, z: 16.2,
      thresholds: [1, 2, 3],
      tiers: ['Arche inaugurée (1 objectif)', 'Arche rayonnante (2 objectifs)', 'Arche légendaire (3+ objectifs)']
    },
    {
      id: 'transmission',
      name: 'La Statue de la Transmission',
      envelopeLabel: 'Assurance-Vie',
      zone: 'Belvédère Nord-Est',
      x: 29, y: 2.3, z: -16,
      thresholds: [1, 10000, 50000],
      tiers: ['Statue Bronze · La Graine offerte', 'Statue Argent · Pilier de Transmission', 'Statue Or · Flamme d’Héritage']
    }
  ];

  const CAMERA_PRESETS = {
    overview: { target: [2, 0, 2], radius: 74, theta: 0.52, phi: 0.90 },
    marina: { target: [3, 0, 21], radius: 34, theta: 0.35, phi: 1.04 },
    centre: { target: [0, 0.5, -1], radius: 36, theta: 0.45, phi: 0.95 },
    hauteurs: { target: [0, 2.5, -24], radius: 42, theta: 0.55, phi: 0.96 },
    cap: { target: [39, 1.2, 10], radius: 44, theta: 0.68, phi: 0.95 },
    circuit: { target: [-64, 1.0, -35], radius: 58, theta: 0.42, phi: 0.88 },
    golf: { target: [30, 1.8, -76], radius: 58, theta: 0.48, phi: 0.88 },
    banlieue: { target: [-84, 2.5, -56], radius: 88, theta: 0.56, phi: 0.88 }
  };

  // ==========================================================================
  // 3. ÉTAT LOCAL DU MOTEUR 3D & UI ARCHITECTE
  // ==========================================================================
  let qState = {
    initialized: false,
    webglOk: true,
    animFrameId: null,
    paused: true,
    activeTab: 'shop', // 'shop' | 'owned' | 'trophies' | 'bonuses'
    activeCategory: 'all', // 'all' | 'logement' | 'voiture' | 'mer_air' | 'cadre'
    selectedSlotId: null,
    selectedExtId: null,
    selectedTrophyId: null,
    expandedOwnedId: null,
    pendingBuyItemId: null,
    movingPlacementId: null,
    drawerOpen: false,
    lightMode: 'auto', // 'auto' | 'day' | 'sunset' | 'night'
    aerialExposure: 1.0,
    baseSunInt: 1.15,
    baseHemiInt: 0.65,
    wasOverdraft: false,
    clockTime: 0
  };

  // Three.js objects
  let scene = null;
  let camera = null;
  let renderer = null;
  let raycaster = null;
  let pointerVec = null;
  let sunLight = null;
  let hemiLight = null;
  let ambientLight = null;
  let seaMesh = null;
  let seaBaseY = null;
  let cloudsGroup = null;
  let terrainTreesGroup = null;
  let coastalEnvGroup = null;
  let starsPoints = null;
  let fairgroundLights = [];
  let nightLights = [];
  let animatedObjects = [];
  let slotMeshes = {};      // slotId -> Mesh (clickable pad)
  let placementGroups = {}; // placementId -> Group
  let trophyGroups = {};    // trophyId -> Group
  let helipadStaticGroup = null;
  let extensionsGroup = null;
  let extSignMeshes = {};   // extId -> Group
  let rainbowGroup = null;
  let dailyTreasureGroup = null;
  let savingsTreeGroup = null;
  let milestoneEventsGroup = null;
  let balloonMesh = null;
  let dolphinsList = [];
  let cruiseShipMesh = null;
  let bayBillboardGroup = null;

  // Custom Orbit / Pan / Zoom state
  let camCtrl = {
    target: { x: 4, y: 0, z: 2 },
    desiredTarget: { x: 4, y: 0, z: 2 },
    radius: 64,
    desiredRadius: 64,
    theta: 0.55,
    desiredTheta: 0.55,
    phi: 0.92,
    desiredPhi: 0.92,
    isDragging: false,
    dragMode: 'orbit', // 'orbit' | 'pan'
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    movedDist: 0,
    pinchDist: 0,
    pointers: new Map()
  };

  // ==========================================================================
  // 4. ÉCONOMIE PATRI€UROS, MODE DÉCOUVERT, BONUS ÉPARGNE & TROPHÉES
  // ==========================================================================

  function ensureQuartierState() {
    if (typeof state === 'undefined' || !state) return null;
    if (!state.quartier || typeof state.quartier !== 'object') {
      state.quartier = {
        placements: [],
        claimedBonuses: {},
        claimedStreaks: [],
        totalSpent: 0,
        totalSold: 0,
        history: []
      };
    }
    const q = state.quartier;
    if (!Array.isArray(q.placements)) q.placements = [];
    if (!q.claimedBonuses || typeof q.claimedBonuses !== 'object') q.claimedBonuses = {};
    if (!Array.isArray(q.claimedStreaks)) q.claimedStreaks = [];
    if (typeof q.totalSpent !== 'number' || isNaN(q.totalSpent)) q.totalSpent = 0;
    if (typeof q.totalSold !== 'number' || isNaN(q.totalSold)) q.totalSold = 0;
    if (!Array.isArray(q.history)) q.history = [];
    if (!Array.isArray(q.unlockedZones)) q.unlockedZones = [];
    if (!['noob', 'easy', 'hard'].includes(q.difficulty)) q.difficulty = 'easy';
    if (!q.claimedQuests || typeof q.claimedQuests !== 'object') q.claimedQuests = {};
    if (!Array.isArray(q.celebratedGoalIds)) q.celebratedGoalIds = [];
    if (!q.records || typeof q.records !== 'object') q.records = {};
    if (!q.claimedChallenges || typeof q.claimedChallenges !== 'object') q.claimedChallenges = {};
    return q;
  }

  function isZoneUnlocked(extId) {
    if (!extId) return true;
    const q = ensureQuartierState();
    return Boolean(q && Array.isArray(q.unlockedZones) && q.unlockedZones.includes(extId));
  }

  function isSlotUnlocked(slot) {
    if (!slot) return false;
    return !slot.extId || isZoneUnlocked(slot.extId);
  }

  function getActiveSlots() {
    return QUARTIER_SLOTS.filter(isSlotUnlocked);
  }

  function formatPE(val) {
    const n = Math.round(Number(val) || 0);
    return `${n.toLocaleString('fr-FR')} P€`;
  }

  function getCatalogItem(itemId) {
    return QUARTIER_CATALOG.find(it => it.id === itemId) || null;
  }

  function getEffectiveItemPrice(item, slot) {
    if (!item) return 0;
    if (slot && slot.type === 'suburb' && item.category === 'logement') {
      return Math.round(item.price * 0.5);
    }
    return item.price;
  }

  function hasFreeSuburbSlot() {
    if (!isZoneUnlocked('ext_suburb')) return false;
    return getActiveSlots().some(s => s.type === 'suburb' && !getPlacementOnSlot(s.id));
  }

  function getMinAvailablePrice(item, selSlot = null) {
    if (!item) return 0;
    if (selSlot) return getEffectiveItemPrice(item, selSlot);
    if (item.category === 'logement' && item.slotTypes.includes('suburb') && hasFreeSuburbSlot()) {
      return Math.round(item.price * 0.5);
    }
    return item.price;
  }

  function getSlotById(slotId) {
    return QUARTIER_SLOTS.find(s => s.id === slotId) || null;
  }

  function getPlacementOnSlot(slotId) {
    const q = ensureQuartierState();
    if (!q) return null;
    return q.placements.find(p => p.slotId === slotId) || null;
  }

  function getPlacementById(pid) {
    const q = ensureQuartierState();
    if (!q) return null;
    return q.placements.find(p => p.id === pid) || null;
  }

  function getTotalBonusesClaimed(q) {
    let sum = 0;
    Object.values(q.claimedBonuses || {}).forEach(v => { sum += Number(v) || 0; });
    Object.values(q.claimedQuests || {}).forEach(v => { sum += Number(v) || 0; });
    Object.values(q.claimedChallenges || {}).forEach(v => { sum += Number(v) || 0; });
    sum += (q.claimedStreaks || []).length * STREAK_BONUS_PE;
    return Math.round(sum);
  }

  function getCurrentDifficulty() {
    const q = ensureQuartierState();
    const id = (q && q.difficulty && DIFFICULTY_MODES[q.difficulty]) ? q.difficulty : 'easy';
    return DIFFICULTY_MODES[id];
  }

  function getCurrentPERate() {
    return getCurrentDifficulty().rate;
  }

  function getTodayTreasureSpot() {
    const today = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
    let hash = 0;
    for (let i = 0; i < today.length; i++) hash = (hash * 31 + today.charCodeAt(i)) % 997;
    const spot = DAILY_TREASURE_SPOTS[hash % DAILY_TREASURE_SPOTS.length];
    return { ...spot, date: today };
  }

  function isDailyTreasureAvailable() {
    const q = ensureQuartierState();
    if (!q) return false;
    const today = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
    return q.dailyTreasureClaimedDate !== today;
  }

  function getDailyTreasurePos() {
    if (!isDailyTreasureAvailable()) return null;
    return getTodayTreasureSpot();
  }

  function getCityStats() {
    const q = ensureQuartierState();
    const econ = getQuartierEconomy();
    const trophies = getTrophiesStatus();
    const placements = (q && Array.isArray(q.placements)) ? q.placements : [];
    const extCount = (q && Array.isArray(q.unlockedZones)) ? q.unlockedZones.length : 0;
    const trophyPts = trophies.reduce((s, t) => s + (t.level || 0), 0);
    const life = (q && q.life) ? q.life : {};
    const familyCount = (life.spouse ? 1 : 0) + (Array.isArray(life.children) ? life.children.length : 0) + (Array.isArray(life.pets) ? life.pets.length : 0);

    let housings = 0;
    let leisures = 0;
    let attractions = 0;
    placements.forEach(p => {
      const it = getCatalogItem(p.itemId);
      if (!it) return;
      if (it.category === 'logement') housings++;
      if (it.category === 'cadre') {
        leisures++;
        if (p.itemId === 'grande_roue' || p.itemId === 'montagne_russe') attractions++;
      }
    });

    // Niveau de la ville (5 paliers)
    const cityScore = placements.length * 2 + extCount * 6 + trophyPts * 2 + familyCount * 2 + attractions * 4;
    let rank = { level: 1, icon: '🏕️', title: 'Crique Sauvage', nextAt: 6 };
    if (cityScore >= 42) rank = { level: 5, icon: '👑', title: 'Capitale Patrimoniale', nextAt: null };
    else if (cityScore >= 28) rank = { level: 4, icon: '✨', title: 'Perle de la Côte', nextAt: 42 };
    else if (cityScore >= 16) rank = { level: 3, icon: '🏖️', title: 'Station Balnéaire', nextAt: 28 };
    else if (cityScore >= 6) rank = { level: 2, icon: '🏡', title: 'Village Côtier', nextAt: 16 };

    // Jauge de bonheur (0 - 100 %)
    let happiness = 50;
    happiness += Math.min(24, leisures * 6);
    happiness += Math.min(12, attractions * 6);
    happiness += Math.min(10, familyCount * 3);
    happiness += Math.min(8, trophyPts);
    if (housings > 0 && leisures === 0) happiness -= 10;
    if (econ.isOverdraft) happiness -= 28;
    happiness = Math.max(10, Math.min(100, Math.round(happiness)));

    return { cityScore, rank, happiness, housings, leisures, attractions, extCount };
  }

  function getMayorQuestsStatus(monthStr) {
    const q = ensureQuartierState();
    const mStr = monthStr || (typeof selectedMonth !== 'undefined' ? selectedMonth : getCurrentMonthStr());
    const bStats = typeof getBudgetStats === 'function'
      ? getBudgetStats(mStr)
      : { depensesParCat: {}, epargne: 0, epargneAttendue: 0, revenusPassifs: 0, depenses: 0, revenus: 0 };
    const pStats = typeof getPatrimoineStats === 'function'
      ? getPatrimoineStats({ includeChecking: true })
      : { poches: {} };
    const claimed = (q && q.claimedQuests) ? q.claimedQuests : {};

    const expMap = typeof getMonthExpected === 'function' ? getMonthExpected(mStr) : { depenses: {}, epargne: 0 };
    const depExp = (expMap && expMap.depenses) ? expMap.depenses : {};
    const capsDefined = Object.entries(depExp).filter(([, v]) => Number(v) > 0);
    const hasOverrun = capsDefined.some(([cat, cap]) => Number((bStats.depensesParCat || {})[cat] || 0) > Number(cap) + 0.005);
    const pilePoilDone = capsDefined.length > 0 && Number(bStats.depenses || 0) > 0 && !hasOverrun;

    const epTarget = Number((expMap && expMap.epargne) || bStats.epargneAttendue || 0);
    const dcaDone = epTarget > 0 && Number(bStats.epargne || 0) >= epTarget - 0.01;

    const activeEnvelopes = Object.values(pStats.poches || {}).filter(p => Number(p.actuel || 0) > 0).length;
    const balancedDone = activeEnvelopes >= 4;

    const passiveVal = Number(bStats.revenusPassifs || 0);
    const passiveDone = passiveVal >= 100;

    return [
      {
        key: `pile_poil_${mStr}`,
        title: '🎯 Budget « Pile poil »',
        desc: 'Zéro catégorie de dépense en dépassement rouge ce mois-ci.',
        reward: 15000,
        done: pilePoilDone,
        claimed: Boolean(claimed[`pile_poil_${mStr}`]),
        progressText: capsDefined.length === 0 ? 'Définissez vos attendus Budget' : (hasOverrun ? 'Au moins 1 catégorie dépassée' : 'Aucune catégorie dépassée ✓')
      },
      {
        key: `dca_${mStr}`,
        title: '📈 Objectif Épargne du mois',
        desc: 'Atteignez votre objectif d’épargne prévu dans Budget.',
        reward: 10000,
        done: dcaDone,
        claimed: Boolean(claimed[`dca_${mStr}`]),
        progressText: epTarget > 0 ? `${Math.round(bStats.epargne || 0)} € / ${Math.round(epTarget)} €` : 'Définissez un objectif Épargne'
      },
      {
        key: 'balanced_4_poches',
        title: '⚖️ Portefeuille équilibré',
        desc: 'Détenir au moins 4 enveloppes actives (solde > 0 €).',
        reward: 30000,
        done: balancedDone,
        claimed: Boolean(claimed['balanced_4_poches']),
        progressText: `${activeEnvelopes} / 4 enveloppes`
      },
      {
        key: 'passive_100',
        title: '💸 Cap 100 € passifs / mois',
        desc: 'Générer au moins 100 € de revenus passifs sur un mois.',
        reward: 40000,
        done: passiveDone,
        claimed: Boolean(claimed['passive_100']),
        progressText: `${Math.round(passiveVal)} € / 100 €`
      }
    ];
  }

  function claimMayorQuest(questKey) {
    const q = ensureQuartierState();
    const quests = getMayorQuestsStatus();
    const target = quests.find(x => x.key === questKey);
    if (!q || !target || !target.done || target.claimed) return;
    q.claimedQuests[target.key] = target.reward;
    q.history.unshift({
      date: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10),
      type: 'bonus',
      label: `Défi : ${target.title}`,
      delta: target.reward
    });
    if (q.history.length > 40) q.history = q.history.slice(0, 40);
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('revenu');
    if (typeof triggerThemeEffect === 'function') triggerThemeEffect('major');
    if (typeof showToast === 'function') showToast(`🏆 Défi validé ! +${formatPE(target.reward)} ajoutés !`, 'success');
    applySceneAtmosphere();
    renderQuartierHUD();
  }

  function claimDailyTreasure() {
    const q = ensureQuartierState();
    if (!q || !isDailyTreasureAvailable()) return false;
    const spot = getTodayTreasureSpot();
    q.dailyTreasureClaimedDate = spot.date;
    q.claimedQuests[`treasure_${spot.date}`] = DAILY_TREASURE_PE;
    q.history.unshift({
      date: spot.date,
      type: 'bonus',
      label: `🪙 Coffre quotidien (${spot.hint})`,
      delta: DAILY_TREASURE_PE
    });
    if (q.history.length > 40) q.history = q.history.slice(0, 40);
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('revenu');
    if (typeof window._Q3D_launchFireworks === 'function') {
      window._Q3D_launchFireworks(spot.x, spot.y + 1.5, spot.z, 2);
    }
    if (typeof showToast === 'function') showToast(`🪙 Trésor trouvé (${spot.hint}) ! +${formatPE(DAILY_TREASURE_PE)} !`, 'success');
    rebuildDailyTreasure();
    applySceneAtmosphere();
    renderQuartierHUD();
    return true;
  }

  function checkGoalCelebrations() {
    const q = ensureQuartierState();
    if (!q || typeof state === 'undefined' || !Array.isArray(state.objectifs) || typeof computeGoalProgress !== 'function') return;
    const pStats = typeof getPatrimoineStats === 'function' ? getPatrimoineStats({ includeChecking: false }) : { totalActuel: 0, poches: {} };
    const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : getCurrentMonthStr();
    const bStats = typeof getBudgetStats === 'function' ? getBudgetStats(mStr) : { revenusPassifs: 0, totalDepensesAttendues: 0, depenses: 0, depensesCourantes: 0 };
    const immoStats = typeof getImmoTotals === 'function' ? getImmoTotals(mStr, 'part') : { valeur: 0, dette: 0, net: 0, apport: 0 };

    const newlyReached = [];
    state.objectifs.forEach(g => {
      const pr = computeGoalProgress(g, pStats, bStats, immoStats);
      if (pr && pr.reached && !q.celebratedGoalIds.includes(g.id)) {
        q.celebratedGoalIds.push(g.id);
        newlyReached.push(g.nom || 'Objectif patrimonial');
      }
    });
    if (newlyReached.length > 0) {
      if (typeof saveState === 'function') saveState();
      setTimeout(() => {
        if (typeof window._Q3D_launchFireworks === 'function') {
          window._Q3D_launchFireworks(0, 4, 14, 4);
        }
        if (typeof window._Q3D_playWeddingBells === 'function') {
          window._Q3D_playWeddingBells();
        }
        if (typeof showToast === 'function') {
          showToast(`🎆 Nouveau cap patrimonial atteint : ${newlyReached.join(', ')} ! Feu d'artifice sur la baie !`, 'success');
        }
      }, 600);
    }
  }

  /**
   * Calcule l'économie exacte des Patri€uros :
   * Assiette = Patrimoine financier net UNIQUEMENT, SANS compte courant.
   * Formule = (PatrimoineFinancierHorsCC * 500) + BonusCumules - Achats + Reventes80%
   */
  function getQuartierEconomy() {
    const q = ensureQuartierState();
    const pStats = typeof getPatrimoineStats === 'function'
      ? getPatrimoineStats({ includeChecking: false })
      : { totalActuel: 0, poches: {} };

    const financialNetEur = Math.max(0, Number(pStats.totalActuel) || 0);
    const peRate = getCurrentPERate();
    const basePE = Math.round(financialNetEur * peRate);
    const bonusesPE = getTotalBonusesClaimed(q);
    const spentPE = Math.round(Number(q.totalSpent) || 0);
    const soldPE = Math.round(Number(q.totalSold) || 0);
    const balancePE = basePE + bonusesPE - spentPE + soldPE;
    const isOverdraft = balancePE < 0;

    let assetsValuePE = 0;
    let assetsResalePE = 0;
    q.placements.forEach(p => {
      const it = getCatalogItem(p.itemId);
      const price = Number(p.paidPrice || (it ? it.price : 0));
      assetsValuePE += price;
      assetsResalePE += Math.round(price * RESALE_RATIO);
    });

    return {
      financialNetEur,
      basePE,
      bonusesPE,
      spentPE,
      soldPE,
      balancePE,
      isOverdraft,
      assetsValuePE,
      assetsResalePE,
      itemsCount: q.placements.length,
      pStats
    };
  }

  function getPrevMonthYM(ym, delta) {
    const [y, m] = String(ym || '2026-11').split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  /**
   * Évalue les bonus d'épargne mensuels (basés sur le taux d'épargne RÉEL
   * du mois sélectionné dans Budget, dès qu'un revenu > 0 est saisi).
   */
  function getSavingsBonusStatus(monthStr) {
    const q = ensureQuartierState();
    const mStr = monthStr || (typeof selectedMonth !== 'undefined' ? selectedMonth : getCurrentMonthStr());
    const bStats = typeof getBudgetStats === 'function'
      ? getBudgetStats(mStr)
      : { revenus: 0, epargne: 0, tauxEpargneReel: 0 };

    const hasIncome = (Number(bStats.revenus) || 0) > 0;
    const realRate = hasIncome ? (Number(bStats.tauxEpargneReel) || 0) : 0;

    let eligibleTotal = 0;
    let reachedTier = null;
    SAVINGS_BONUS_TIERS.forEach(t => {
      if (hasIncome && realRate >= t.minPct) {
        eligibleTotal = t.totalBonus;
        reachedTier = t;
      }
    });

    const alreadyClaimed = Number(q.claimedBonuses[mStr] || 0);
    const claimableComplement = Math.max(0, eligibleTotal - alreadyClaimed);

    // Série 3 mois consécutifs >= 20 % finissant sur mStr
    const m2 = getPrevMonthYM(mStr, -2);
    const m1 = getPrevMonthYM(mStr, -1);
    const months3 = [m2, m1, mStr];
    let streakCount = 0;
    const streakDetails = months3.map(ms => {
      const bs = typeof getBudgetStats === 'function' ? getBudgetStats(ms) : { revenus: 0, tauxEpargneReel: 0 };
      const ok = (Number(bs.revenus) || 0) > 0 && (Number(bs.tauxEpargneReel) || 0) >= 20;
      if (ok) streakCount++;
      return { month: ms, ok, rate: (Number(bs.revenus) || 0) > 0 ? Number(bs.tauxEpargneReel || 0) : 0 };
    });

    const streakAlreadyClaimed = q.claimedStreaks.includes(mStr);
    const streakClaimable = (streakCount === 3 && !streakAlreadyClaimed) ? STREAK_BONUS_PE : 0;

    return {
      monthStr: mStr,
      hasIncome,
      realRate,
      revenus: Number(bStats.revenus || 0),
      epargne: Number(bStats.epargne || 0),
      reachedTier,
      eligibleTotal,
      alreadyClaimed,
      claimableComplement,
      streakCount,
      streakDetails,
      streakAlreadyClaimed,
      streakClaimable
    };
  }

  /**
   * Calcule le palier (0 = absent, 1 = Bronze, 2 = Argent, 3 = Or)
   * de chacun des 6 trophées gratuits d'enveloppes.
   */
  function getTrophiesStatus() {
    const pStats = typeof getPatrimoineStats === 'function'
      ? getPatrimoineStats({ includeChecking: false })
      : { totalActuel: 0, poches: {} };
    const bStats = typeof getBudgetStats === 'function'
      ? getBudgetStats(typeof selectedMonth !== 'undefined' ? selectedMonth : getCurrentMonthStr())
      : { revenusPassifs: 0, totalDepensesAttendues: 0, depenses: 0, depensesCourantes: 0 };
    const immoStats = typeof getImmoTotals === 'function'
      ? getImmoTotals(typeof selectedMonth !== 'undefined' ? selectedMonth : getCurrentMonthStr(), 'part')
      : { valeur: 0, dette: 0, net: 0, apport: 0 };

    const livretsVal = pStats.poches.livrets ? Number(pStats.poches.livrets.actuel || 0) : 0;
    const bourseVal = (pStats.poches.pea ? Number(pStats.poches.pea.actuel || 0) : 0)
      + (pStats.poches.cto ? Number(pStats.poches.cto.actuel || 0) : 0);
    const cryptoVal = pStats.poches.crypto ? Number(pStats.poches.crypto.actuel || 0) : 0;
    const fluxVal = (pStats.poches.crowdlending ? Number(pStats.poches.crowdlending.actuel || 0) : 0)
      + (pStats.poches.obligations ? Number(pStats.poches.obligations.actuel || 0) : 0);
    const avKey = pStats.poches.assurance_vie
      ? 'assurance_vie'
      : Object.keys(pStats.poches || {}).find(k => /assurance[\s_-]*vie/i.test(k) || /assurance[\s_-]*vie/i.test((pStats.poches[k] && pStats.poches[k].nom) || ''));
    const avVal = (avKey && pStats.poches[avKey]) ? Number(pStats.poches[avKey].actuel || 0) : 0;

    let goalsReached = 0;
    const goalsList = (typeof state !== 'undefined' && state && Array.isArray(state.objectifs)) ? state.objectifs : [];
    goalsList.forEach(g => {
      if (typeof computeGoalProgress === 'function') {
        const pr = computeGoalProgress(g, pStats, bStats, immoStats);
        if (pr && pr.reached) goalsReached++;
      }
    });

    const rawValues = {
      phare: livretsVal,
      obelisque: bourseVal,
      monolithe: cryptoVal,
      fontaine: fluxVal,
      arche: goalsReached,
      transmission: avVal
    };

    return TROPHY_DEFS.map(def => {
      const val = rawValues[def.id] || 0;
      let level = 0;
      if (val >= def.thresholds[2]) level = 3;
      else if (val >= def.thresholds[1]) level = 2;
      else if (val >= def.thresholds[0]) level = 1;

      const isCount = def.id === 'arche';
      const nextThreshold = level < 3 ? def.thresholds[level] : null;
      return {
        ...def,
        value: val,
        isCount,
        level,
        levelName: level === 0 ? 'Verrouillé' : (level === 1 ? 'Bronze' : (level === 2 ? 'Argent' : 'Or')),
        tierLabel: level > 0 ? def.tiers[level - 1] : 'Alimentez cette enveloppe pour débloquer',
        nextThreshold
      };
    });
  }

  // ==========================================================================
  // 5. ACTIONS JOUEUR : ACHETER, POSER, PIVOTER, DÉPLACER, VENDRE, BONUS
  // ==========================================================================

  function buyAndPlaceItem(itemId, slotId) {
    const q = ensureQuartierState();
    const item = getCatalogItem(itemId);
    const slot = getSlotById(slotId);
    if (!q || !item || !slot) return false;

    if (!isSlotUnlocked(slot)) {
      if (typeof showToast === 'function') showToast('Achetez d’abord cette extension de terrain dans la Boutique !', 'error');
      return false;
    }
    if (!item.slotTypes.includes(slot.type)) {
      if (typeof showToast === 'function') showToast(`Emplacement incompatible avec « ${item.name} ».`, 'error');
      return false;
    }
    if (getPlacementOnSlot(slotId)) {
      if (typeof showToast === 'function') showToast('Cette parcelle est déjà occupée.', 'error');
      return false;
    }

    if (item.isCollector && !(typeof window.pfIsCollectorUnlocked === 'function' && window.pfIsCollectorUnlocked(item.id))) {
      if (typeof showToast === 'function') showToast('🏆 Validez une Quête Coach IA pour débloquer gratuitement ce Collector 3D !', 'info');
      return false;
    }
    const effectivePrice = getEffectiveItemPrice(item, slot);
    const isSuburbDiscount = (slot.type === 'suburb' && effectivePrice < item.price);
    const econ = getQuartierEconomy();
    if (econ.isOverdraft) {
      if (typeof showToast === 'function') showToast('Achats bloqués en mode Découvert : vendez un bien (-20 %) ou renforcez votre patrimoine.', 'error');
      return false;
    }
    if (econ.balancePE < effectivePrice) {
      const hintSub = (!isSuburbDiscount && item.category === 'logement' && hasFreeSuburbSlot())
        ? ` (Astuce : ${formatPE(Math.round(item.price * 0.5))} en Banlieue !)`
        : '';
      if (typeof showToast === 'function') showToast(`Solde insuffisant : il manque ${formatPE(effectivePrice - econ.balancePE)}.${hintSub}`, 'error');
      return false;
    }

    const placement = {
      id: 'qp_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      itemId: item.id,
      slotId: slot.id,
      rotation: 0,
      paidPrice: effectivePrice,
      boughtAt: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10)
    };
    q.placements.push(placement);
    q.totalSpent = Math.round((Number(q.totalSpent) || 0) + effectivePrice);
    q.history.unshift({
      date: placement.boughtAt,
      type: 'buy',
      label: isSuburbDiscount ? `Achat (Banlieue -50 %) : ${item.name}` : `Achat : ${item.name}`,
      delta: -effectivePrice
    });
    if (q.history.length > 40) q.history = q.history.slice(0, 40);

    qState.pendingBuyItemId = null;
    qState.selectedSlotId = slot.id;

    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('epargne');
    if (typeof triggerThemeEffect === 'function') triggerThemeEffect('major');
    if (typeof showToast === 'function') {
      showToast(
        isSuburbDiscount
          ? `${item.icon} ${item.name} installé en Banlieue (-50 % : ${formatPE(effectivePrice)}) !`
          : `${item.icon} ${item.name} installé sur ${slot.label} !`,
        'success'
      );
    }

    rebuildPlacedMeshes();
    updateSlotHighlights();
    focusCameraOnPoint(slot.x, slot.y, slot.z, 30);
    renderQuartierHUD();
    return true;
  }

  function sellPlacementById(placementId) {
    const q = ensureQuartierState();
    const p = getPlacementById(placementId);
    if (!q || !p) return;
    const item = getCatalogItem(p.itemId);
    const paid = Number(p.paidPrice || (item ? item.price : 0));
    const refund = Math.round(paid * RESALE_RATIO);
    const itemName = item ? item.name : p.itemId;

    if (!confirm(`Vendre « ${itemName} » ?\n\nPrix d'achat : ${formatPE(paid)}\nDécote (-20 %) : -${formatPE(paid - refund)}\nMontant crédité : +${formatPE(refund)}`)) {
      return;
    }

    const wasInOverdraft = getQuartierEconomy().isOverdraft;
    q.placements = q.placements.filter(x => x.id !== placementId);
    q.totalSold = Math.round((Number(q.totalSold) || 0) + refund);
    q.history.unshift({
      date: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10),
      type: 'sell',
      label: `Revente (-20 %) : ${itemName}`,
      delta: refund
    });
    if (q.history.length > 40) q.history = q.history.slice(0, 40);

    if (qState.movingPlacementId === placementId) qState.movingPlacementId = null;

    if (typeof saveState === 'function') saveState();
    const nowEcon = getQuartierEconomy();
    if (wasInOverdraft && !nowEcon.isOverdraft) {
      if (typeof playFX === 'function') playFX('revenu');
      if (typeof showToast === 'function') showToast(`Découvert résorbé ! Le soleil revient sur votre côte (+${formatPE(refund)}).`, 'success');
    } else {
      if (typeof playFX === 'function') playFX('depense');
      if (typeof showToast === 'function') showToast(`${itemName} vendu (+${formatPE(refund)} crédités).`, 'info');
    }

    rebuildPlacedMeshes();
    updateSlotHighlights();
    applySceneAtmosphere();
    renderQuartierHUD();
  }

  function rotatePlacementById(placementId) {
    const p = getPlacementById(placementId);
    if (!p) return;
    p.rotation = ((Number(p.rotation) || 0) + 90) % 360;
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('tab');
    const grp = placementGroups[placementId];
    if (grp) grp.rotation.y = (p.rotation * Math.PI) / 180;
    renderQuartierHUD();
  }

  function startMovePlacement(placementId) {
    const p = getPlacementById(placementId);
    if (!p) return;
    const item = getCatalogItem(p.itemId);
    const freeCompatible = getActiveSlots().filter(s => item && item.slotTypes.includes(s.type) && !getPlacementOnSlot(s.id));
    if (freeCompatible.length === 0) {
      if (typeof showToast === 'function') showToast('Aucune autre parcelle libre compatible pour déplacer ce bien.', 'info');
      return;
    }
    qState.pendingBuyItemId = null;
    qState.movingPlacementId = placementId;
    if (typeof playFX === 'function') playFX('tab');
    if (typeof showToast === 'function') showToast('Cliquez sur une parcelle libre surlignée en bleu pour déplacer ce bien.', 'info');
    updateSlotHighlights();
    renderQuartierHUD();
  }

  function completeMovePlacement(targetSlotId) {
    const p = getPlacementById(qState.movingPlacementId);
    const slot = getSlotById(targetSlotId);
    if (!p || !slot) return false;
    const item = getCatalogItem(p.itemId);
    if (!item || !item.slotTypes.includes(slot.type) || getPlacementOnSlot(targetSlotId)) {
      if (typeof showToast === 'function') showToast('Choisissez une parcelle libre compatible.', 'error');
      return false;
    }
    const paid = Number(p.paidPrice || item.price);
    if (slot.type !== 'suburb' && paid < item.price * 0.95) {
      if (typeof showToast === 'function') showToast('Un logement acheté à -50 % en Banlieue ne peut être déplacé que sur une autre parcelle de Banlieue.', 'error');
      return false;
    }
    p.slotId = targetSlotId;
    qState.movingPlacementId = null;
    qState.selectedSlotId = targetSlotId;
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('success');
    if (typeof showToast === 'function') showToast(`${item.name} déplacé sur ${slot.label} !`, 'success');
    rebuildPlacedMeshes();
    updateSlotHighlights();
    focusCameraOnPoint(slot.x, slot.y, slot.z, 30);
    renderQuartierHUD();
    return true;
  }

  function buyTerrainExtension(extId) {
    const q = ensureQuartierState();
    const ext = TERRAIN_EXTENSIONS.find(e => e.id === extId);
    if (!q || !ext) return false;
    if (isZoneUnlocked(extId)) {
      if (typeof showToast === 'function') showToast('Cette extension est déjà débloquée !', 'info');
      return false;
    }
    const econ = getQuartierEconomy();
    if (econ.isOverdraft) {
      if (typeof showToast === 'function') showToast('Achats bloqués en mode Découvert : revenez en positif d’abord.', 'error');
      return false;
    }
    if (econ.balancePE < ext.price) {
      if (typeof showToast === 'function') showToast(`Solde insuffisant : il manque ${formatPE(ext.price - econ.balancePE)}.`, 'error');
      return false;
    }
    if (!confirm(`Débloquer « ${ext.name} » ?\n\nPrix : ${formatPE(ext.price)}\n${ext.desc}`)) return false;

    q.unlockedZones.push(ext.id);
    q.totalSpent = Math.round((Number(q.totalSpent) || 0) + ext.price);
    q.history.unshift({
      date: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10),
      type: 'buy',
      label: `Terrain : ${ext.name}`,
      delta: -ext.price
    });
    if (q.history.length > 40) q.history = q.history.slice(0, 40);
    qState.selectedExtId = null;

    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('revenu');
    if (typeof triggerThemeEffect === 'function') triggerThemeEffect('major');
    if (typeof showToast === 'function') showToast(`${ext.icon} ${ext.name} débloqué ! Nouvelles parcelles disponibles.`, 'success');

    rebuildTerrainExtensions();
    buildSlotPads();
    updateSlotHighlights();
    focusCameraOnPoint(ext.focus[0], ext.focus[1], ext.focus[2], ext.focus[3]);
    if (typeof window._Q3D_onPlacementsChanged === 'function') window._Q3D_onPlacementsChanged();
    renderQuartierHUD();
    return true;
  }

  function setPlacementColor(placementId, hexStr) {
    setPlacementCustomization(placementId, { customColor: hexStr || null });
  }

  function setPlacementCustomization(placementId, patch) {
    const p = getPlacementById(placementId);
    if (!p || !patch) return;
    if ('customColor' in patch) p.customColor = patch.customColor || null;
    if ('customSecondaryColor' in patch) p.customSecondaryColor = patch.customSecondaryColor || null;
    if ('lightStyle' in patch) p.lightStyle = patch.lightStyle === 'neon' ? 'neon' : 'warm';
    if ('customName' in patch) p.customName = String(patch.customName || '').trim().slice(0, 28);
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('tab');
    rebuildPlacedMeshes();
    renderQuartierHUD();
  }

  function addChallengeRewardPE(amount, historyLabel, claimKey = null) {
    const q = ensureQuartierState();
    if (!q || amount <= 0) return false;
    if (claimKey && q.claimedChallenges[claimKey]) return false;
    if (claimKey) q.claimedChallenges[claimKey] = amount;
    else q.claimedChallenges[`ch_${Date.now()}`] = amount;
    q.history.unshift({
      date: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10),
      type: 'bonus',
      label: historyLabel,
      delta: amount
    });
    if (q.history.length > 40) q.history = q.history.slice(0, 40);
    if (typeof saveState === 'function') saveState();
    renderQuartierHUD();
    return true;
  }

  function claimMonthlySavingsBonus() {
    const q = ensureQuartierState();
    const st = getSavingsBonusStatus();
    if (!q || st.claimableComplement <= 0) return;

    q.claimedBonuses[st.monthStr] = st.eligibleTotal;
    q.history.unshift({
      date: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10),
      type: 'bonus',
      label: `Bonus épargne ${st.monthStr} (${st.realRate.toFixed(1).replace('.', ',')} %)`,
      delta: st.claimableComplement
    });
    if (q.history.length > 40) q.history = q.history.slice(0, 40);

    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('revenu');
    if (typeof triggerThemeEffect === 'function') triggerThemeEffect('major');
    if (typeof showToast === 'function') showToast(`Coffre débloqué ! +${formatPE(st.claimableComplement)} ajoutés à votre quartier !`, 'success');
    applySceneAtmosphere();
    renderQuartierHUD();
  }

  function claimStreakBonus() {
    const q = ensureQuartierState();
    const st = getSavingsBonusStatus();
    if (!q || st.streakClaimable <= 0) return;

    q.claimedStreaks.push(st.monthStr);
    q.history.unshift({
      date: typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10),
      type: 'bonus',
      label: `Série 3 mois ≥ 20 % (${st.monthStr})`,
      delta: STREAK_BONUS_PE
    });
    if (q.history.length > 40) q.history = q.history.slice(0, 40);

    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('revenu');
    if (typeof triggerThemeEffect === 'function') triggerThemeEffect('major');
    if (typeof showToast === 'function') showToast(`Discipline d'acier ! +${formatPE(STREAK_BONUS_PE)} crédités !`, 'success');
    applySceneAtmosphere();
    renderQuartierHUD();
  }

  // ==========================================================================
  // 6. CONSTRUCTION PROCÉDURALE 3D LOW-POLY (THREE.JS)
  // ==========================================================================

  let _qStudioEnv = null;
  function getQStudioEnvMap() {
    if (_qStudioEnv || typeof THREE === 'undefined' || typeof document === 'undefined') return _qStudioEnv;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, '#1D4ED8');
    g.addColorStop(0.35, '#7DD3FC');
    g.addColorStop(0.49, '#FEF9C3');
    g.addColorStop(0.55, '#0284C7');
    g.addColorStop(1.0, '#0F172A');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
    const sunSpot = ctx.createRadialGradient(72, 34, 2, 72, 34, 28);
    sunSpot.addColorStop(0, 'rgba(255,255,255,0.9)');
    sunSpot.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sunSpot;
    ctx.fillRect(42, 4, 60, 60);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    _qStudioEnv = tex;
    return tex;
  }

  function mat(color, opts = {}) {
    const cfg = {
      color,
      map: opts.map || null,
      normalMap: opts.normalMap || null,
      roughnessMap: opts.roughnessMap || null,
      bumpMap: opts.bumpMap || null,
      roughness: opts.roughness !== undefined ? opts.roughness : 0.68,
      metalness: opts.metalness !== undefined ? opts.metalness : 0.08,
      envMapIntensity: opts.envMapIntensity !== undefined ? opts.envMapIntensity : 0.55,
      flatShading: opts.flatShading !== undefined ? opts.flatShading : true,
      emissive: opts.emissive !== undefined ? opts.emissive : 0x000000,
      emissiveIntensity: opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0,
      transparent: Boolean(opts.transparent),
      opacity: opts.opacity !== undefined ? opts.opacity : 1
    };
    if (opts.normalScale) cfg.normalScale = opts.normalScale;
    if (opts.bumpScale !== undefined) cfg.bumpScale = opts.bumpScale;
    return new THREE.MeshStandardMaterial(cfg);
  }

  function addBox(parent, w, h, d, color, x, y, z, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.castShadow !== false;
    mesh.receiveShadow = opts.receiveShadow !== false;
    if (opts.isWindow) mesh.userData.isWindow = true;
    parent.add(mesh);
    return mesh;
  }

  function addCyl(parent, rt, rb, h, seg, color, x, y, z, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, opts));
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.castShadow !== false;
    mesh.receiveShadow = opts.receiveShadow !== false;
    parent.add(mesh);
    return mesh;
  }

  function smoothMat(color, opts = {}) {
    return new THREE.MeshStandardMaterial({
      color,
      map: opts.map || null,
      roughness: opts.roughness !== undefined ? opts.roughness : 0.42,
      metalness: opts.metalness !== undefined ? opts.metalness : 0.16,
      envMapIntensity: opts.envMapIntensity !== undefined ? opts.envMapIntensity : 0.78,
      flatShading: false,
      emissive: opts.emissive !== undefined ? opts.emissive : 0x000000,
      emissiveIntensity: opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0,
      transparent: Boolean(opts.transparent),
      opacity: opts.opacity !== undefined ? opts.opacity : 1
    });
  }

  function lacquerMat(color, opts = {}) {
    if (typeof THREE.MeshPhysicalMaterial === 'function') {
      return new THREE.MeshPhysicalMaterial({
        color,
        map: opts.map || null,
        roughness: opts.roughness !== undefined ? opts.roughness : 0.18,
        metalness: opts.metalness !== undefined ? opts.metalness : 0.48,
        clearcoat: opts.clearcoat !== undefined ? opts.clearcoat : 0.88,
        clearcoatRoughness: opts.clearcoatRoughness !== undefined ? opts.clearcoatRoughness : 0.12,
        envMapIntensity: opts.envMapIntensity !== undefined ? opts.envMapIntensity : 1.05,
        transparent: Boolean(opts.transparent),
        opacity: opts.opacity !== undefined ? opts.opacity : 1
      });
    }
    return smoothMat(color, { roughness: 0.2, metalness: 0.55, ...opts });
  }

  function createPalmTree(x, y, z, scale = 1) {
    if (window.PatriFlowAssetsV8 && window.PatriFlowAssetsV8.isKenneyActive()) {
      const km = window.PatriFlowAssetsV8.buildTree('palm', x, y, z, scale);
      if (km) {
        if (window.PatriFlowVisualsV8) window.PatriFlowVisualsV8.attachContactShadow(km, 2.2 * scale, 2.2 * scale, 0.03, 0.44);
        return km;
      }
    }
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const trunkMat = smoothMat(0x8B5A2B, { roughness: 0.82, metalness: 0.02 });
    // Tronc segmenté légèrement courbé
    const lean = Math.sin(x * 1.7 + z) * 0.16;
    for (let s = 0; s < 4; s++) {
      const segH = 0.76 * scale;
      const rB = (0.24 - s * 0.025) * scale;
      const rT = (0.21 - s * 0.025) * scale;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, segH, 10), trunkMat);
      seg.position.set(lean * s * 0.45 * scale, (s * 0.70 + 0.36) * scale, 0);
      seg.rotation.z = -lean * 0.35;
      seg.castShadow = true;
      g.add(seg);
    }
    const topX = lean * 1.4 * scale;
    const topY = 2.82 * scale;
    // Petites noix de coco rondes
    const cocoMat = smoothMat(0x713F12, { roughness: 0.7 });
    for (let c = 0; c < 3; c++) {
      const ca = (c / 3) * Math.PI * 2;
      const coco = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 8, 8), cocoMat);
      coco.position.set(topX + Math.cos(ca) * 0.18 * scale, topY - 0.14 * scale, Math.sin(ca) * 0.18 * scale);
      g.add(coco);
    }
    // Palmes arrondies arquées
    const leafMat = smoothMat(0x16A34A, { roughness: 0.58, metalness: 0.04 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const leafGrp = new THREE.Group();
      leafGrp.position.set(topX, topY, 0);
      leafGrp.rotation.y = a;
      const frond = new THREE.Mesh(new THREE.SphereGeometry(0.42 * scale, 10, 8), leafMat);
      frond.scale.set(2.4, 0.24, 0.78);
      frond.position.set(0.85 * scale, -0.05 * scale, 0);
      frond.rotation.z = -0.34;
      frond.castShadow = true;
      leafGrp.add(frond);
      g.add(leafGrp);
    }
    return g;
  }

  function createPineTree(x, y, z, scale = 1) {
    if (window.PatriFlowAssetsV8 && window.PatriFlowAssetsV8.isKenneyActive()) {
      const kind = (Math.abs(Math.round(x + z)) % 2 === 0) ? 'oak' : 'pine';
      const km = window.PatriFlowAssetsV8.buildTree(kind, x, y, z, scale);
      if (km) {
        if (window.PatriFlowVisualsV8) window.PatriFlowVisualsV8.attachContactShadow(km, 2.3 * scale, 2.3 * scale, 0.03, 0.46);
        return km;
      }
    }
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * scale, 0.22 * scale, 1.0 * scale, 10), smoothMat(0x7C4A22, { roughness: 0.85 }));
    trunk.position.y = 0.5 * scale;
    trunk.castShadow = true;
    g.add(trunk);
    // Feuillage rond organique en grappe
    const m1 = smoothMat(0x15803D, { roughness: 0.65 });
    const m2 = smoothMat(0x22C55E, { roughness: 0.62 });
    const puffCoords = [
      [0, 1.65, 0, 0.92, m1],
      [-0.48, 1.45, 0.35, 0.62, m2],
      [0.50, 1.48, -0.28, 0.65, m1],
      [0.12, 2.35, 0.05, 0.68, m2]
    ];
    puffCoords.forEach(([px, py, pz, pr, pm]) => {
      const sp = new THREE.Mesh(new THREE.SphereGeometry(pr * scale, 12, 10), pm);
      sp.position.set(px * scale, py * scale, pz * scale);
      sp.castShadow = true;
      g.add(sp);
    });
    return g;
  }

  function createStreetLamp(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    addCyl(g, 0.07, 0.1, 2.7, 6, 0x334155, 0, 1.35, 0);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      mat(0xFEF08A, { emissive: 0xFACC15, emissiveIntensity: 0.4 })
    );
    bulb.position.set(0, 2.75, 0);
    bulb.userData.isLampBulb = true;
    g.add(bulb);
    if (window.PatriFlowVisualsV8) {
      window.PatriFlowVisualsV8.attachLampHalo(g, 0, 2.76, 0, 2.5);
    }
    nightLights.push(bulb);
    return g;
  }

  const _texCache = {};
  function getProceduralTexture(kind) {
    if (_texCache[kind]) return _texCache[kind];
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (kind === 'grass_stripes') {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#16A34A' : '#15803D';
        ctx.fillRect(i * 32, 0, 32, 256);
      }
    } else if (kind === 'skyscraper_glass') {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, 256, 256);
      for (let y = 8; y < 256; y += 24) {
        for (let x = 8; x < 256; x += 20) {
          const lit = ((x * 7 + y * 13) % 5) !== 0;
          ctx.fillStyle = lit ? '#38BDF8' : '#1E3A5F';
          ctx.fillRect(x, y, 13, 16);
        }
      }
    } else if (kind === 'wood_planks') {
      ctx.fillStyle = '#B45309';
      ctx.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 256; y += 16) {
        ctx.fillStyle = y % 32 === 0 ? '#9A4408' : '#C25E0E';
        ctx.fillRect(0, y, 256, 14);
        ctx.fillStyle = 'rgba(69, 26, 3, 0.35)';
        ctx.fillRect(0, y + 14, 256, 2);
        ctx.fillStyle = 'rgba(253, 230, 138, 0.12)';
        ctx.fillRect((y * 5) % 180, y + 4, 48, 2);
      }
    } else if (kind === 'asphalt') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 420; i++) {
        const x = (i * 53) % 256;
        const y = (i * 97) % 256;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(15, 23, 42, 0.25)' : 'rgba(148, 163, 184, 0.16)';
        ctx.fillRect(x, y, 3, 3);
      }
    } else if (kind === 'paving') {
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
      ctx.lineWidth = 2;
      for (let y = 0; y < 256; y += 32) {
        const off = (y / 32) % 2 === 0 ? 0 : 16;
        for (let x = -16; x < 256; x += 32) {
          ctx.fillStyle = ((x + y) % 64 === 0) ? 'rgba(248, 250, 252, 0.5)' : 'rgba(203, 213, 225, 0.35)';
          ctx.fillRect(x + off + 1, y + 1, 30, 30);
          ctx.strokeRect(x + off, y, 32, 32);
        }
      }
    } else if (kind === 'grass_rich') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 240; i++) {
        const x = (i * 61) % 256;
        const y = (i * 89) % 256;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(22, 163, 74, 0.14)' : 'rgba(187, 247, 208, 0.18)';
        ctx.fillRect(x, y, 6, 4);
      }
    } else if (kind === 'sand_grain') {
      ctx.fillStyle = '#FDE68A';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 320; i++) {
        const x = (i * 71) % 256;
        const y = (i * 103) % 256;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(217, 119, 6, 0.16)' : 'rgba(255, 251, 235, 0.35)';
        ctx.fillRect(x, y, 3, 2);
      }
    } else if (kind === 'water_ripples') {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 256; y += 12) {
        ctx.strokeStyle = y % 24 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(30,30,30,0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let x = 0; x <= 256; x += 16) {
          const wy = y + Math.sin((x / 256) * Math.PI * 4) * 3;
          if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (kind === 'asphalt' || kind === 'paving') tex.repeat.set(8, 2);
    else if (kind === 'grass_rich' || kind === 'sand_grain') tex.repeat.set(6, 4);
    else if (kind === 'water_ripples') tex.repeat.set(14, 12);
    _texCache[kind] = tex;
    return tex;
  }

  function createMiniActivityPerson(shirtHex, skinHex, scale = 0.72) {
    const p = new THREE.Group();
    const sMat = smoothMat(shirtHex, { roughness: 0.62 });
    const kMat = smoothMat(skinHex, { roughness: 0.65 });
    const lMat = smoothMat(0x1E293B, { roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.17, 0.56, 10), sMat);
    body.position.y = 0.76;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), kMat);
    head.position.y = 1.24;
    head.castShadow = true;
    const lLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.48, 8), lMat);
    lLeg.position.set(-0.10, 0.25, 0);
    const rLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.48, 8), lMat);
    rLeg.position.set(0.10, 0.25, 0);
    const lArm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.40, 8), sMat);
    lArm.position.set(-0.26, 0.80, 0);
    const rArm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.40, 8), sMat);
    rArm.position.set(0.26, 0.80, 0);
    p.add(body, head, lLeg, rLeg, lArm, rArm);
    p.scale.setScalar(scale);
    p.userData.miniLimbs = { lLeg, rLeg, lArm, rArm };
    return p;
  }

  function createRunwayStaticMesh() {
    const g = new THREE.Group();
    addBox(g, 19.2, 0.20, 7.2, 0x1E293B, 0, 0.10, 0, { roughness: 0.88 });
    addBox(g, 18.4, 0.03, 0.18, 0xF8FAFC, 0, 0.22, 3.1, { castShadow: false });
    addBox(g, 18.4, 0.03, 0.18, 0xF8FAFC, 0, 0.22, -3.1, { castShadow: false });
    for (let rx = -7.2; rx <= 7.2; rx += 2.4) {
      addBox(g, 1.3, 0.03, 0.20, 0xF8FAFC, rx, 0.22, 0, { castShadow: false });
    }
    [-8.4, 8.4].forEach(sx => {
      [-1.8, -0.9, 0.9, 1.8].forEach(sz => {
        addBox(g, 1.1, 0.03, 0.35, 0xF8FAFC, sx, 0.22, sz, { castShadow: false });
      });
    });
    for (let bx = -8.5; bx <= 8.5; bx += 3.4) {
      [-3.45, 3.45].forEach(bz => {
        const col = Math.abs(bx) > 7 ? 0xEF4444 : 0x38BDF8;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), smoothMat(col, { emissive: col, emissiveIntensity: 0.95 }));
        b.position.set(bx, 0.28, bz);
        g.add(b);
      });
    }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.5, 8), smoothMat(0xE2E8F0));
    pole.position.set(-8.6, 1.3, -4.1);
    const sock = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.1, 8), smoothMat(0xF97316));
    sock.rotation.z = -Math.PI / 2;
    sock.position.set(-8.0, 2.35, -4.1);
    g.add(pole, sock);
    return g;
  }

  function rebuildTerrainTrees() {
    if (!coastalEnvGroup) return;
    if (terrainTreesGroup) coastalEnvGroup.remove(terrainTreesGroup);
    terrainTreesGroup = new THREE.Group();
    terrainTreesGroup.name = 'terrain_trees_v8';
    [
      [-26, 0.2, 12.6, 1.1], [-19, 0.2, 12.8, 0.95], [-10, 0.2, 12.8, 1.05],
      [9, 0.2, 12.8, 1.0], [19, 0.2, 12.8, 1.1], [27, 0.9, 10.5, 1.05],
      [39, 0.9, -8.5, 1.15], [42, 0.9, 9.5, 0.95]
    ].forEach(([x, y, z, s]) => terrainTreesGroup.add(createPalmTree(x, y, z, s)));
    [
      [-26, 2.5, -24, 1.1], [-22, 2.5, -27, 1.3], [-9, 2.5, -27.5, 1.2],
      [8, 2.5, -27.5, 1.25], [22, 2.5, -26.5, 1.3], [26, 2.5, -22, 1.05]
    ].forEach(([x, y, z, s]) => terrainTreesGroup.add(createPineTree(x, y, z, s)));
    if (window.PatriFlowAssetsV8 && window.PatriFlowAssetsV8.isKenneyActive()) {
      [[-27, 0.1, 14.8, 1.2], [25.5, 0.85, 11.8, 1.35], [38.5, 0.95, 11.2, 1.25], [-24, 2.45, -18.5, 1.15], [24.5, 2.45, -18.5, 1.1]].forEach(([x, y, z, s]) => {
        const rk = window.PatriFlowAssetsV8.buildTree('rock', x, y, z, s);
        if (rk) terrainTreesGroup.add(rk);
      });
    }
    coastalEnvGroup.add(terrainTreesGroup);
  }

  function buildCoastalTerrain() {
    const envGroup = new THREE.Group();
    envGroup.name = 'coastal_environment';
    coastalEnvGroup = envGroup;

    const V8 = window.PatriFlowVisualsV8 || null;
    if (V8 && typeof V8.resetLampHalos === 'function') V8.resetLampHalos();

    // 0. Dôme céleste atmosphérique physique (Étape 2 v10.5.0)
    if (V8 && typeof V8.createAtmosphericSkyDome === 'function') {
      const skyDome = V8.createAtmosphericSkyDome();
      if (skyDome) envGroup.add(skyDome);
    }

    // 1. Eau physique GLSL réfléchissante (Fresnel, soleil, écume côtière)
    if (V8 && typeof V8.createPhysicalSeaMesh === 'function') {
      seaMesh = V8.createPhysicalSeaMesh();
      seaBaseY = null;
      envGroup.add(seaMesh);
    } else {
      const seaGeo = new THREE.PlaneGeometry(240, 200, 36, 28);
      seaGeo.rotateX(-Math.PI / 2);
      const posAttr = seaGeo.attributes.position;
      seaBaseY = new Float32Array(posAttr.count);
      for (let i = 0; i < posAttr.count; i++) seaBaseY[i] = posAttr.getY(i);
      const rippleTex = getProceduralTexture('water_ripples');
      const seaMat = new THREE.MeshStandardMaterial({
        color: 0x0EA5E9,
        bumpMap: rippleTex || null,
        bumpScale: 0.08,
        roughness: 0.20,
        metalness: 0.34,
        envMapIntensity: 1.05,
        flatShading: true,
        transparent: true,
        opacity: 0.92
      });
      seaMesh = new THREE.Mesh(seaGeo, seaMat);
      seaMesh.position.set(4, -0.55, 22);
      seaMesh.receiveShadow = true;
      envGroup.add(seaMesh);
    }

    // Fond marin profond sous la mer
    const seabed = new THREE.Mesh(new THREE.PlaneGeometry(440, 380), mat(0x0369A1, { roughness: 1 }));
    seabed.rotation.x = -Math.PI / 2;
    seabed.position.set(-12, -2.2, -16);
    envGroup.add(seabed);

    // Helper PBR 512×512 (Albedo + Normal Map + Roughness Map)
    const pbrOpts = (kind, rx, ry, extra) => {
      const pack = V8 && V8.getPBRSet ? V8.getPBRSet(kind, renderer, rx, ry) : null;
      if (pack) {
        return Object.assign({
          map: pack.map,
          normalMap: pack.normalMap,
          normalScale: pack.normalScale,
          roughnessMap: pack.roughnessMap,
          flatShading: false
        }, extra || {});
      }
      return Object.assign({ map: getProceduralTexture(kind) }, extra || {});
    };

    // 2. Plage de sable doré PBR (ondulations éoliennes en Normal Map)
    addBox(envGroup, 62, 0.5, 11, 0xFFF3C4, 0, -0.15, 14.5, pbrOpts('sand_grain', 10, 2, { roughness: 0.88 }));
    // Promenade côtière pavée PBR (dalles biseautées en relief)
    addBox(envGroup, 56, 0.35, 3.2, 0xF8FAFC, 0, 0.08, 12.2, pbrOpts('paving', 18, 1, { roughness: 0.72 }));

    // 3. Cœur côtier (Plateau central herbeux PBR)
    const mainLand = addBox(envGroup, 58, 1.2, 27, 0x4ADE80, 0, -0.4, -2.5, pbrOpts('grass_rich', 8, 4, { roughness: 0.86 }));
    mainLand.userData.isGrass = true;

    // 4. Hauteurs panoramiques (Plateau surélevé Nord PBR — reculé derrière l'Avenue Nord z=-14.3, dessus exact y=2.60)
    const hillBase = addBox(envGroup, 58, 3.6, 15.6, 0x22C55E, 0, 0.80, -22.2, pbrOpts('grass_rich', 8, 3, { roughness: 0.88 }));
    hillBase.userData.isGrass = true;
    // Falaise / muret de soutènement en pierre stratifiée PBR (alignée à z = -14.8, derrière le bord Nord de la route)
    addBox(envGroup, 58, 2.35, 1.0, 0xCBD5E1, 0, 1.42, -14.8, pbrOpts('stone_cliff', 14, 1, { roughness: 0.90 }));
    // Rampes d'accès propres vers les Hauteurs (départ au ras du bitume z=-14.3 -> arrivée plateau z=-18.5, sans couper la route !)
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.26, 4.82), mat(0xFFFFFF, pbrOpts('asphalt', 1, 2, { roughness: 0.84 })));
    ramp.position.set(-22.8, 1.32, -16.4);
    ramp.rotation.x = 0.508;
    ramp.receiveShadow = true;
    envGroup.add(ramp);
    const rampE = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.26, 4.82), mat(0xCBD5E1, { roughness: 0.82 }));
    rampE.position.set(22.8, 1.32, -16.4);
    rampE.rotation.x = 0.508;
    rampE.receiveShadow = true;
    envGroup.add(rampE);

    const airBase = addBox(envGroup, 24, 2.2, 13.5, 0x34D399, 48, 0.0, -22, { roughness: 0.88 });
    airBase.userData.isGrass = true;
    addBox(envGroup, 5.2, 1.8, 7.2, 0x475569, 43, 0.20, -12.8, { roughness: 0.85 });

    // 5. Cap Privé (Presqu'île Est rocheuse & verdoyante — bord Ouest à x=27.6, laisse l'Avenue Est x=22.3..25.7 100 % libre, dessus exact y=1.10)
    const capeBase = addBox(envGroup, 20.4, 2.2, 23, 0x34D399, 37.8, 0.0, 1.5, { roughness: 0.88 });
    capeBase.userData.isGrass = true;
    // Rochers autour du Cap
    [[47, -0.1, -7, 2.2], [48.5, -0.1, 4, 2.5], [44, -0.2, 12.5, 2.4], [25, -0.2, 12.5, 1.8]].forEach(([rx, ry, rz, rs]) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), mat(0x64748B, { roughness: 0.95 }));
      rock.position.set(rx, ry, rz);
      rock.scale.set(1.2, 0.7, 1.1);
      rock.castShadow = false;
      rock.receiveShadow = true;
      envGroup.add(rock);
    });

    // Pointe Rocheuse Ouest (Socle du Phare de Précaution)
    const westPoint = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 7.5, 2.2, 7), mat(0x64748B, { roughness: 0.95 }));
    westPoint.position.set(-31, -0.15, 16);
    westPoint.receiveShadow = true;
    envGroup.add(westPoint);

    // Belvédère Nord-Ouest (Socle Monolithe Crypto)
    const nwBelv = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.8, 3.2, 6), mat(0x475569, { roughness: 0.9 }));
    nwBelv.position.set(-29, 0.65, -16);
    nwBelv.receiveShadow = true;
    envGroup.add(nwBelv);

    // Belvédère Nord-Est (Socle Statue de la Transmission — Assurance-Vie)
    const neBelv = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.8, 3.2, 6), mat(0x475569, { roughness: 0.9 }));
    neBelv.position.set(29, 0.65, -16);
    neBelv.receiveShadow = true;
    envGroup.add(neBelv);

    // 6. Boucle routière côtière PBR (bitume haute définition + Normal Map)
    const roadColor = 0xFFFFFF;
    const roadOptsH = pbrOpts('asphalt', 14, 1, { roughness: 0.82, castShadow: false });
    const roadOptsV = pbrOpts('asphalt', 1, 8, { roughness: 0.82, castShadow: false });
    addBox(envGroup, 50, 0.08, 3.4, roadColor, 0, 0.22, 9.4, roadOptsH);
    addBox(envGroup, 50, 0.08, 3.4, roadColor, 0, 0.22, -12.6, roadOptsH);
    addBox(envGroup, 3.4, 0.08, 25.4, roadColor, -24, 0.22, -1.6, roadOptsV);
    addBox(envGroup, 3.4, 0.08, 25.4, roadColor, 24, 0.22, -1.6, roadOptsV);
    addBox(envGroup, 3.2, 0.08, 22, roadColor, 0, 0.22, -1.6, roadOptsV);
    // Rampe bitumée d'accès au Cap Privé (raccord propre bord Est x=25.7 y=0.26 -> plateau Cap x=28.1 y=1.10)
    const capeRoad = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.22, 3.4), mat(roadColor, pbrOpts('asphalt', 1, 1, { roughness: 0.82 })));
    capeRoad.position.set(26.9, 0.58, 1.5);
    capeRoad.rotation.z = 0.337;
    capeRoad.receiveShadow = true;
    envGroup.add(capeRoad);

    // Marquages blancs discontinus instanciés (1 seul draw call GPU !)
    const dashGeo = new THREE.BoxGeometry(1.8, 0.02, 0.16);
    const dashMat = mat(0xF8FAFC, { roughness: 0.7 });
    const dashCoords = [];
    for (let x = -21; x <= 21; x += 4.5) {
      dashCoords.push([x, 0.27, 9.4], [x, 0.27, -12.6]);
    }
    const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashCoords.length);
    const dummyM = new THREE.Object3D();
    dashCoords.forEach(([dx, dy, dz], i) => {
      dummyM.position.set(dx, dy, dz);
      dummyM.updateMatrix();
      dashInst.setMatrixAt(i, dummyM.matrix);
    });
    dashInst.instanceMatrix.needsUpdate = true;
    envGroup.add(dashInst);

    // 7. Marina en bois PBR (planches veinées + Normal Map)
    const woodH = pbrOpts('wood_planks', 10, 1, { roughness: 0.72 });
    const woodV = pbrOpts('wood_planks', 1, 4, { roughness: 0.72 });
    addBox(envGroup, 38, 0.3, 2.2, 0xFFFFFF, 1, 0.02, 18.8, woodH); // Jetée transversale
    addBox(envGroup, 2.6, 0.3, 4.8, 0xFFFFFF, 1, 0.05, 16.4, woodV); // Accès plage -> marina
    [-18, -9.5, 1.5, 12.5].forEach(px => {
      addBox(envGroup, 1.3, 0.28, 9.5, 0xFFFFFF, px, 0.0, 23.5, woodV);
      // Petits bollards blancs/rouges
      addCyl(envGroup, 0.18, 0.2, 0.7, 6, 0xF8FAFC, px, 0.45, 28.0);
    });
    // Grande jetée Yacht
    addBox(envGroup, 12, 0.35, 2.4, 0xE2C59B, 20, 0.04, 21.0, pbrOpts('wood_planks', 4, 1, { roughness: 0.70 }));

    // 8. Végétation côtière & lampadaires (reconstructible à chaud en v10.5.0)
    rebuildTerrainTrees();

    [-20, -10, 0, 10, 20].forEach(lx => {
      envGroup.add(createStreetLamp(lx, 0.22, 11.4));
    });

    // 8b. GRAND FLEUVE NORD & LES 2 ESTUAIRES (Rives naturelles + Bouées flottantes)
    const riverCliffOpts = pbrOpts('stone_cliff', 10, 1, { roughness: 0.90 });
    const riverGrassOpts = pbrOpts('grass_rich', 8, 3, { roughness: 0.88 });

    // Rive Ouest / Banlieue Ouest (unifiée à y = 2.35, reliée au coin Nord-Ouest)
    const bankW = addBox(envGroup, 20, 3.4, 96, 0x16A34A, -126, 0.65, -32, riverGrassOpts);
    bankW.userData.isGrass = true;
    addBox(envGroup, 1.4, 2.4, 94, 0x94A3B8, -116.2, 0.2, -32, riverCliffOpts);
    // Rive Nord-Ouest / Banlieue Nord (unifiée à y = 2.35 jusqu'à x = -136)
    const bankNW = addBox(envGroup, 132, 3.4, 22, 0x15803D, -70, 0.65, -91, riverGrassOpts);
    bankNW.userData.isGrass = true;
    addBox(envGroup, 114, 2.4, 1.4, 0x94A3B8, -60, 0.2, -80.2, riverCliffOpts);
    // Rive Nord-Est lointaine (au-delà du futur Grand Golf)
    const bankNE = addBox(envGroup, 40, 3.4, 26, 0x15803D, 82, 0.65, -89, riverGrassOpts);
    bankNE.userData.isGrass = true;
    addBox(envGroup, 38, 2.4, 1.4, 0x94A3B8, 82, 0.2, -76.2, riverCliffOpts);
    // Rive Est (encadre l'Estuaire Est — Sortie vers la mer)
    const bankE = addBox(envGroup, 16, 3.0, 92, 0x16A34A, 94, 0.45, -30, riverGrassOpts);
    bankE.userData.isGrass = true;
    addBox(envGroup, 1.4, 2.2, 90, 0x94A3B8, 86.2, 0.1, -30, riverCliffOpts);

    // Collines boisées, pins et rochers pittoresques le long des rives du fleuve
    [
      [-134.5, 2.35, 12, 1.35], [-134.5, 2.35, -4, 1.45], [-134.5, 2.35, -20, 1.45], [-134.5, 2.35, -36, 1.45], [-134.5, 2.35, -52, 1.4], [-134.5, 2.35, -70, 1.45],
      [-126, 2.35, -100, 1.5], [-97, 2.35, -100, 1.55], [-79, 2.35, -100, 1.5], [-61, 2.35, -100, 1.55], [-43, 2.35, -100, 1.45], [-25, 2.35, -100, 1.45], [-7, 2.35, -100, 1.4],
      [74, 2.3, -84, 1.5], [91, 2.3, -82, 1.4],
      [94, 1.9, -52, 1.5], [93, 1.9, -24, 1.45], [95, 1.9, 4, 1.35]
    ].forEach(([tx, ty, tz, ts]) => envGroup.add(createPineTree(tx, ty, tz, ts)));

    [[-116, -0.1, 16, 2.6], [-116, -0.1, -66, 2.8], [86, -0.1, 16, 2.6], [86, -0.1, -72, 2.8], [-10, -0.1, -79, 2.4]].forEach(([rx, ry, rz, rs]) => {
      const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), mat(0x64748B, { roughness: 0.94 }));
      rk.position.set(rx, ry, rz);
      rk.scale.set(1.3, 0.72, 1.15);
      envGroup.add(rk);
    });

    // Bouées flottantes de balisage maritime (Rouge bâbord / Verte tribord) aux 2 Estuaires
    const makeChannelBuoy = (bx, bz, colHex) => {
      const bg = new THREE.Group();
      bg.position.set(bx, -0.35, bz);
      const floatBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.45, 10), smoothMat(colHex, { roughness: 0.45 }));
      floatBase.position.y = 0.15;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 1.35, 8), smoothMat(colHex, { roughness: 0.4 }));
      mast.position.y = 0.92;
      const topLight = new THREE.Mesh(
        new THREE.SphereGeometry(0.20, 8, 8),
        smoothMat(colHex, { emissive: colHex, emissiveIntensity: 0.95 })
      );
      topLight.position.y = 1.65;
      bg.add(floatBase, mast, topLight);
      bg.userData.buoyBob = { baseY: -0.35, phase: bx * 0.2 + bz * 0.15 };
      animatedObjects.push(bg);
      return bg;
    };
    // Estuaire Ouest (Entrée du Fleuve) & Estuaire Est (Sortie vers la mer)
    [
      [-113, 18, 0xEF4444], [-95, 18, 0x10B981],
      [-113, -12, 0xEF4444], [-95, -12, 0x10B981],
      [64, -22, 0xEF4444], [83, -22, 0x10B981],
      [64, 14, 0xEF4444], [83, 14, 0x10B981]
    ].forEach(([bx, bz, c]) => envGroup.add(makeChannelBuoy(bx, bz, c)));

        // 9. Guirlandes festives (visibles surtout en thème Fête Foraine)
    fairgroundLights = [];
    const fgColors = [0xEC4899, 0xFACC15, 0x22D3EE, 0xA855F7, 0xFB923C];
    for (let i = 0; i < 16; i++) {
      const gx = -22 + i * 2.95;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 8, 8),
        mat(fgColors[i % fgColors.length], { emissive: fgColors[i % fgColors.length], emissiveIntensity: 0.9 })
      );
      orb.position.set(gx, 3.0 + Math.sin(i * 0.9) * 0.22, 11.6);
      orb.visible = false;
      envGroup.add(orb);
      fairgroundLights.push(orb);
    }

    // 10. Nuages (plus nombreux / sombres en mode Découvert)
    cloudsGroup = new THREE.Group();
    const cloudCoords = [
      [-28, 24, -18, 1.4], [-6, 26, -24, 1.6], [18, 25, -14, 1.3],
      [-18, 23, 8, 1.2], [12, 24, 14, 1.5], [34, 25, -4, 1.3]
    ];
    cloudCoords.forEach(([cx, cy, cz, cs], idx) => {
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      cg.userData.baseX = cx;
      cg.userData.speed = 0.25 + (idx % 3) * 0.12;
      const cm = mat(0xFFFFFF, { roughness: 0.95, transparent: true, opacity: 0.88 });
      const cmSmooth = smoothMat(0xFFFFFF, { roughness: 0.92, transparent: true, opacity: 0.88 });
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(2.3 * cs, 9, 8), cmSmooth);
      b1.scale.set(1.2, 0.72, 0.95);
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(1.75 * cs, 9, 8), cmSmooth);
      b2.scale.set(1.1, 0.72, 0.95);
      b2.position.set(2.0 * cs, -0.25, 0.35);
      const b3 = new THREE.Mesh(new THREE.SphereGeometry(1.65 * cs, 9, 8), cmSmooth);
      b3.scale.set(1.1, 0.70, 0.95);
      b3.position.set(-2.0 * cs, -0.35, -0.3);
      cg.add(b1, b2, b3);
      cloudsGroup.add(cg);
    });
    envGroup.add(cloudsGroup);

    // 11. Étoiles nocturnes (mode Obscur & Fête Foraine)
    const starCount = 260;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 75 + Math.random() * 55;
      starPos[i * 3] = Math.cos(a) * r;
      starPos[i * 3 + 1] = 28 + Math.random() * 45;
      starPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starsPoints = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xF8FAFC, size: 0.75 }));
    envGroup.add(starsPoints);

    scene.add(envGroup);
  }

  // ==========================================================================
  // 7. MODÈLES 3D PROCÉDURAUX DES 17 BIENS ACHETABLES
  // ==========================================================================

  function parseColorNum(hexStr, fallbackNum) {
    if (!hexStr || typeof hexStr !== 'string') return fallbackNum;
    const clean = hexStr.replace('#', '');
    const n = parseInt(clean, 16);
    return isNaN(n) ? fallbackNum : n;
  }

  function createSleekCarMesh(g, itemId, customColor) {
    const specs = {
      citadine: {
        body: 0x3B82F6, accent: 0xF8FAFC, len: 2.55, wid: 1.38,
        profile: [
          [-1.22, 0.30], [1.22, 0.30], [1.25, 0.56], [1.05, 0.72],
          [0.55, 0.80], [0.22, 1.18], [-0.72, 1.18], [-1.08, 0.84], [-1.24, 0.62]
        ],
        cabinX: -0.20, cabinW: 1.24, cabinH: 0.42, cabinY: 0.96, wheelX: 0.78, wheelR: 0.27, roundLights: true, spoiler: false
      },
      suv_elec: {
        body: 0x10B981, accent: 0x0F172A, len: 3.12, wid: 1.56,
        profile: [
          [-1.50, 0.34], [1.50, 0.34], [1.54, 0.68], [1.34, 0.86],
          [0.72, 0.92], [0.35, 1.36], [-1.05, 1.34], [-1.42, 0.96], [-1.52, 0.70]
        ],
        cabinX: -0.32, cabinW: 1.65, cabinH: 0.46, cabinY: 1.10, wheelX: 0.98, wheelR: 0.32, roundLights: false, spoiler: false
      },
      sportive_911: {
        body: 0xFACC15, accent: 0x0F172A, len: 3.15, wid: 1.54,
        profile: [
          [-1.52, 0.28], [1.52, 0.28], [1.58, 0.48], [1.22, 0.68],
          [0.58, 0.74], [0.05, 1.08], [-0.58, 1.06], [-1.25, 0.76], [-1.54, 0.58]
        ],
        cabinX: -0.22, cabinW: 1.35, cabinH: 0.36, cabinY: 0.88, wheelX: 0.96, wheelR: 0.28, roundLights: true, spoiler: true
      },
      supercar_ferrari: {
        body: 0xDC2626, accent: 0x111827, len: 3.35, wid: 1.66,
        profile: [
          [-1.62, 0.24], [1.64, 0.24], [1.68, 0.42], [1.18, 0.62],
          [0.56, 0.68], [0.02, 0.98], [-0.62, 0.96], [-1.35, 0.72], [-1.64, 0.56]
        ],
        cabinX: -0.24, cabinW: 1.32, cabinH: 0.32, cabinY: 0.82, wheelX: 1.02, wheelR: 0.28, roundLights: false, spoiler: true
      }
    }[itemId];

    // Carrosserie profilée extrudée avec chanfreins doux & peinture vernie métallisée
    const shape = new THREE.Shape();
    const pts = specs.profile;
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      shape.lineTo(pts[i][0], pts[i][1]);
    }
    shape.closePath();

    const bodyDepth = specs.wid - 0.18;
    const bodyGeo = new THREE.ExtrudeGeometry(shape, {
      depth: bodyDepth,
      bevelEnabled: true,
      bevelThickness: 0.10,
      bevelSize: 0.08,
      bevelSegments: 4,
      curveSegments: 8
    });
    bodyGeo.translate(0, 0, -bodyDepth / 2);
    const bodyHex = parseColorNum(customColor, specs.body);
    const paintMat = lacquerMat(bodyHex, { roughness: 0.16, metalness: 0.58, clearcoat: 0.92 });
    const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    g.add(bodyMesh);

    // Vitres / habitacle profilé avec montants + pare-brise incliné réfléchissant
    const glassMat = lacquerMat(0x0B1324, { roughness: 0.06, metalness: 0.85, clearcoat: 1.0, envMapIntensity: 1.25 });
    const cabShape = new THREE.Shape();
    const cw = specs.cabinW * 0.52;
    const ch = specs.cabinH * 0.88;
    cabShape.moveTo(-cw, 0);
    cabShape.lineTo(cw, 0);
    cabShape.lineTo(cw * 0.54, ch);
    cabShape.lineTo(-cw * 0.68, ch);
    cabShape.closePath();
    const cabDepth = specs.wid * 0.72;
    const cabGeo = new THREE.ExtrudeGeometry(cabShape, { depth: cabDepth, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3 });
    cabGeo.translate(0, 0, -cabDepth / 2);
    const glassMesh = new THREE.Mesh(cabGeo, glassMat);
    glassMesh.position.set(specs.cabinX, specs.cabinY - ch * 0.42, 0);
    // Pavillon peint par-dessus l'habitacle
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(cw * 1.18, 0.05, cabDepth * 0.94), paintMat);
    roofCap.position.set(specs.cabinX - cw * 0.06, specs.cabinY + ch * 0.56, 0);
    g.add(glassMesh, roofCap);

    // Calandre chromée / noire sculptée à l'avant
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.17, specs.wid * 0.52),
      smoothMat(0x0F172A, { roughness: 0.25, metalness: 0.75 })
    );
    grille.position.set(specs.len / 2 + 0.02, 0.42, 0);
    const grilleTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.03, specs.wid * 0.55),
      smoothMat(0xE2E8F0, { roughness: 0.18, metalness: 0.9 })
    );
    grilleTrim.position.set(specs.len / 2 + 0.025, 0.51, 0);
    g.add(grille, grilleTrim);

    // Bande pare-chocs / diffuseur bas
    const bumper = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, specs.wid * 0.92, 12), smoothMat(0x1E293B, { roughness: 0.5, metalness: 0.3 }));
    bumper.rotation.x = Math.PI / 2;
    bumper.position.set(-specs.len / 2 + 0.04, 0.34, 0);
    g.add(bumper);

    // Phares avant lumineux (ronds pour Citadine/911, bande LED fluide pour SUV/Ferrari)
    const headLightM = smoothMat(0xFEF9C3, { emissive: 0xFDE047, emissiveIntensity: 0.85, roughness: 0.1 });
    const tailLightM = smoothMat(0xEF4444, { emissive: 0xDC2626, emissiveIntensity: 0.8, roughness: 0.15 });
    const fX = specs.len / 2 + 0.02;
    const rX = -specs.len / 2 - 0.02;
    [-specs.wid * 0.32, specs.wid * 0.32].forEach(lz => {
      if (specs.roundLights) {
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), headLightM);
        hl.scale.set(0.55, 1.0, 1.0);
        hl.position.set(fX - 0.06, 0.56, lz);
        g.add(hl);
      } else {
        const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.28, 10), headLightM);
        hl.rotation.x = Math.PI / 2;
        hl.position.set(fX - 0.06, 0.52, lz);
        g.add(hl);
      }
      const tl = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), tailLightM);
      tl.scale.set(0.45, 0.85, 1.35);
      tl.position.set(rX + 0.04, 0.56, lz);
      g.add(tl);
    });

    // Rétroviseurs ronds
    [-specs.wid * 0.52, specs.wid * 0.52].forEach(mz => {
      const mir = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), paintMat);
      mir.scale.set(1.2, 0.8, 1.3);
      mir.position.set(0.32, 0.78, mz);
      g.add(mir);
    });

    // Aileron sport profilé (911 / Ferrari)
    if (specs.spoiler) {
      const wingMat = smoothMat(itemId === 'supercar_ferrari' ? 0x111827 : specs.body, { roughness: 0.25, metalness: 0.55 });
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, specs.wid * 0.94), wingMat);
      wing.position.set(-specs.len / 2 + 0.22, 0.88, 0);
      g.add(wing);
      [-specs.wid * 0.32, specs.wid * 0.32].forEach(sz => {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.22, 8), wingMat);
        strut.position.set(-specs.len / 2 + 0.22, 0.75, sz);
        g.add(strut);
      });
    }

    // Borne de recharge design (SUV électrique)
    if (itemId === 'suv_elec') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.15, 12), smoothMat(0xF1F5F9, { roughness: 0.35 }));
      pole.position.set(0, 0.58, -1.25);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), smoothMat(0x10B981, { emissive: 0x10B981, emissiveIntensity: 0.8 }));
      cap.position.set(0, 1.15, -1.25);
      g.add(pole, cap);
    }

    // 4 vraies roues rondes (pneu Torus + jante alliage brillante qui tourne)
    const wheels = [];
    const tireMat = smoothMat(0x111827, { roughness: 0.82, metalness: 0.08 });
    const rimMat = smoothMat(itemId === 'supercar_ferrari' ? 0xFDE047 : 0xE2E8F0, { roughness: 0.2, metalness: 0.82 });
    const r = specs.wheelR;
    [[-specs.wheelX, -specs.wid * 0.48], [specs.wheelX, -specs.wid * 0.48], [-specs.wheelX, specs.wid * 0.48], [specs.wheelX, specs.wid * 0.48]].forEach(([wx, wz]) => {
      const wg = new THREE.Group();
      wg.position.set(wx, r, wz);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, r * 0.30, 10, 18), tireMat);
      tire.castShadow = true;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.54, r * 0.54, 0.14, 14), smoothMat(0x1E293B, { metalness: 0.7, roughness: 0.3 }));
      hub.rotation.x = Math.PI / 2;
      const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(r * 0.96, 0.045, 0.17), rimMat);
      const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, r * 0.96, 0.17), rimMat);
      const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.18, r * 0.18, 0.18, 10), rimMat);
      centerCap.rotation.x = Math.PI / 2;
      wg.add(tire, hub, spoke1, spoke2, centerCap);
      g.add(wg);
      wheels.push(wg);
    });
    g.userData.wheels = wheels;
  }

  function createPointedBoatHull(width, length, height, hullColor, stripeColor) {
    const grp = new THREE.Group();
    const shape = new THREE.Shape();
    const hw = width / 2;
    const hl = length / 2;
    // Proue pointue orientée +Z (dans le repère XY de Shape -> puis rotX Math.PI/2)
    shape.moveTo(-hw * 0.82, -hl);
    shape.lineTo(hw * 0.82, -hl);
    shape.quadraticCurveTo(hw * 1.05, 0, 0, hl);
    shape.quadraticCurveTo(-hw * 1.05, 0, -hw * 0.82, -hl);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.10,
      bevelSegments: 4,
      curveSegments: 14
    });
    geo.rotateX(Math.PI / 2);
    const hull = new THREE.Mesh(geo, lacquerMat(hullColor, { roughness: 0.18, metalness: 0.28, clearcoat: 0.85 }));
    hull.position.y = height;
    hull.castShadow = true;
    hull.receiveShadow = true;
    grp.add(hull);

    // Pont en teck marin texturé
    const deckGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false, curveSegments: 14 });
    deckGeo.rotateX(Math.PI / 2);
    const teakDeck = new THREE.Mesh(deckGeo, smoothMat(0xD97706, { map: getProceduralTexture('wood_planks'), roughness: 0.65, metalness: 0.05 }));
    teakDeck.scale.set(0.86, 1, 0.88);
    teakDeck.position.y = height + 0.03;
    grp.add(teakDeck);

    // Liseré de flottaison
    const stripeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false, curveSegments: 14 });
    stripeGeo.rotateX(Math.PI / 2);
    const stripe = new THREE.Mesh(stripeGeo, smoothMat(stripeColor, { roughness: 0.3, metalness: 0.3 }));
    stripe.scale.set(1.03, 1, 1.02);
    stripe.position.y = height * 0.55;
    grp.add(stripe);
    return grp;
  }

  function createHelipadStaticMesh() {
    const g = new THREE.Group();
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.24, 28), smoothMat(0x334155, { roughness: 0.75 }));
    pad.position.set(0, 0.12, 0);
    pad.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.08, 8, 32), smoothMat(0xFACC15, { emissive: 0xEAB308, emissiveIntensity: 0.5 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.25;
    g.add(pad, ring);
    addBox(g, 0.35, 0.04, 2.2, 0xFACC15, -0.75, 0.26, 0, { castShadow: false });
    addBox(g, 0.35, 0.04, 2.2, 0xFACC15, 0.75, 0.26, 0, { castShadow: false });
    addBox(g, 1.5, 0.04, 0.35, 0xFACC15, 0, 0.26, 0, { castShadow: false });
    return g;
  }

  function createItemMesh(itemId, customColor = null, customSecondaryColor = null) {
    if (window.PatriFlowAssetsV8 && window.PatriFlowAssetsV8.isKenneyActive()) {
      const kGroup = window.PatriFlowAssetsV8.buildItem(itemId, customColor, customSecondaryColor);
      if (kGroup) return kGroup;
    }
    const g = new THREE.Group();
    g.userData.itemId = itemId;
    const secCol = (fallback) => parseColorNum(customSecondaryColor, fallback);

    if (itemId === 'yourte') {
      addBox(g, 5.4, 0.18, 5.4, 0xD97706, 0, 0.09, 0);
      const wallCol = parseColorNum(customColor, 0xFFFBEB);
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.15, 1.75, 22), smoothMat(wallCol, { roughness: 0.78 }));
      wall.position.y = 1.05;
      wall.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(2.14, 2.14, 0.24, 22), smoothMat(0xF59E0B, { roughness: 0.6 }));
      band.position.y = 1.82;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.35, 1.25, 14), smoothMat(secCol(0xFEF3C7), { roughness: 0.72 }));
      roof.position.y = 2.55;
      roof.castShadow = true;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.24, 14), smoothMat(0x38BDF8, { metalness: 0.5, roughness: 0.15 }));
      crown.position.y = 3.15;
      crown.userData.isWindow = true;
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.38, 0.22), smoothMat(0x92400E, { roughness: 0.75 }));
      door.position.set(0, 0.88, 2.08);
      g.add(wall, band, roof, crown, door);
      g.add(createPalmTree(2.2, 0.18, -1.9, 0.68));
    } else if (itemId === 'studio_moderne') {
      addBox(g, 5.6, 0.20, 5.4, 0xE2E8F0, 0, 0.10, 0);
      addBox(g, 4.4, 2.6, 3.8, parseColorNum(customColor, 0xF8FAFC), 0, 1.48, -0.3);
      addBox(g, 4.5, 0.22, 3.9, secCol(0x334155), 0, 2.86, -0.3);
      addBox(g, 3.4, 1.9, 0.14, 0x0EA5E9, 0, 1.45, 1.62, { isWindow: true, metalness: 0.5, roughness: 0.15 });
      addBox(g, 0.18, 2.5, 3.6, 0xB45309, -2.24, 1.48, -0.3);
      addBox(g, 4.2, 0.55, 0.08, 0xBAE6FD, 0, 3.22, 1.55, { transparent: true, opacity: 0.55 });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8), smoothMat(0x475569));
      pole.position.set(1.1, 3.6, -0.2);
      const umb = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), smoothMat(0xEC4899));
      umb.position.set(1.1, 4.1, -0.2);
      g.add(pole, umb);
    } else if (itemId === 'gratte_ciel') {
      const glassTex = getProceduralTexture('skyscraper_glass');
      const baseCol = parseColorNum(customColor, 0x0EA5E9);
      const towerMat = new THREE.MeshStandardMaterial({
        color: baseCol,
        map: glassTex || null,
        metalness: 0.62,
        roughness: 0.20,
        emissive: 0x0284C7,
        emissiveIntensity: 0.18
      });
      addBox(g, 7.6, 2.0, 7.2, 0x1E293B, 0, 1.0, 0);
      const tier1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 12.5, 5.4), towerMat);
      tier1.position.set(0, 8.2, 0);
      tier1.castShadow = true;
      tier1.userData.isWindow = true;
      const tier2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 8.5, 4.1), towerMat);
      tier2.position.set(0, 18.6, 0);
      tier2.castShadow = true;
      tier2.userData.isWindow = true;
      const tier3 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 5.2, 2.8), towerMat);
      tier3.position.set(0, 25.4, 0);
      tier3.castShadow = true;
      const crown = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.12, 8, 24), smoothMat(0xFACC15, { emissive: 0xFACC15, emissiveIntensity: 0.9 }));
      crown.rotation.x = Math.PI / 2;
      crown.position.y = 28.1;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.65, 5.5, 12), smoothMat(0xE2E8F0, { metalness: 0.8, roughness: 0.18 }));
      spire.position.y = 30.8;
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), smoothMat(0xEF4444, { emissive: 0xEF4444, emissiveIntensity: 1.0 }));
      beacon.position.y = 33.7;
      g.add(tier1, tier2, tier3, crown, spire, beacon);
    } else if (itemId === 'scooter' || itemId === 'moto') {
      const isMoto = itemId === 'moto';
      const col = parseColorNum(customColor, isMoto ? 0x2563EB : 0xF472B6);
      const bodyM = lacquerMat(col, { roughness: 0.18, metalness: isMoto ? 0.62 : 0.42, clearcoat: 0.9 });
      const darkM = smoothMat(0x111827, { roughness: 0.6 });
      const chromeM = smoothMat(0xE2E8F0, { metalness: 0.85, roughness: 0.18 });
      const wheels = [];
      const r = isMoto ? 0.34 : 0.25;
      [-0.75, 0.75].forEach(wx => {
        const wg = new THREE.Group();
        wg.position.set(wx, r, 0);
        const tire = new THREE.Mesh(new THREE.TorusGeometry(r * 0.74, r * 0.28, 10, 18), darkM);
        tire.castShadow = true;
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.14, 10), chromeM);
        rim.rotation.x = Math.PI / 2;
        wg.add(tire, rim);
        g.add(wg);
        wheels.push(wg);
      });
      if (isMoto) {
        const tank = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), bodyM);
        tank.scale.set(1.65, 0.85, 0.82);
        tank.position.set(0.15, 0.82, 0);
        tank.castShadow = true;
        const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.42, 12), darkM);
        engine.rotation.x = Math.PI / 2;
        engine.position.set(0.0, 0.50, 0);
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.36), darkM);
        seat.position.set(-0.45, 0.76, 0);
        const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.88, 10), chromeM);
        fork.position.set(0.62, 0.72, 0);
        fork.rotation.z = 0.32;
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.85, 10), chromeM);
        pipe.rotation.z = Math.PI / 2 - 0.15;
        pipe.position.set(-0.55, 0.42, 0.24);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.76, 8), darkM);
        handle.rotation.x = Math.PI / 2;
        handle.position.set(0.48, 1.06, 0);
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), smoothMat(0xFEF9C3, { emissive: 0xFDE047, emissiveIntensity: 0.9 }));
        hl.position.set(0.78, 0.88, 0);
        const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10, 0, Math.PI, 0, Math.PI * 0.6), bodyM);
        cowl.position.set(0.68, 0.96, 0);
        cowl.rotation.z = -0.35;
        [-0.34, 0.34].forEach(mz => {
          const mir = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), chromeM);
          mir.scale.set(0.5, 0.9, 1.3);
          mir.position.set(0.50, 1.15, mz);
          g.add(mir);
        });
        g.add(tank, engine, seat, fork, pipe, handle, hl, cowl);
      } else {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 0.44), bodyM);
        deck.position.set(-0.08, 0.34, 0);
        const rear = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), bodyM);
        rear.scale.set(1.35, 0.88, 0.88);
        rear.position.set(-0.52, 0.56, 0);
        rear.castShadow = true;
        const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.78, 14), bodyM);
        shield.scale.set(0.55, 1, 1.0);
        shield.position.set(0.52, 0.68, 0);
        shield.rotation.z = 0.20;
        const seat = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), smoothMat(0x92400E));
        seat.scale.set(1.55, 0.45, 0.88);
        seat.position.set(-0.40, 0.84, 0);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.66, 8), chromeM);
        handle.rotation.x = Math.PI / 2;
        handle.position.set(0.48, 1.06, 0);
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), smoothMat(0xFEF9C3, { emissive: 0xFDE047, emissiveIntensity: 0.9 }));
        hl.position.set(0.62, 1.04, 0);
        g.add(deck, rear, shield, seat, handle, hl);
      }
      g.userData.wheels = wheels;
    } else if (itemId === 'jet_prive') {
      const accentHex = parseColorNum(customColor, 0x2563EB);
      const hullM = smoothMat(0xFFFFFF, { roughness: 0.18, metalness: 0.35 });
      const stripeM = smoothMat(accentHex, { roughness: 0.22, metalness: 0.45 });
      const glassM = smoothMat(0x0F172A, { roughness: 0.10, metalness: 0.82 });
      const jet = new THREE.Group();
      jet.position.y = 1.05;
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 7.6, 20), hullM);
      fuse.rotation.x = Math.PI / 2;
      fuse.castShadow = true;
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.74, 18, 14), hullM);
      nose.scale.set(1.0, 0.92, 2.35);
      nose.position.z = 3.8;
      const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.74, 3.0, 18), hullM);
      tailCone.rotation.x = -Math.PI / 2;
      tailCone.position.z = -5.25;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 7.2, 20), stripeM);
      band.rotation.x = Math.PI / 2;
      band.scale.set(1.01, 1, 0.30);
      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.64, 14, 10), glassM);
      cockpit.scale.set(0.92, 0.58, 1.25);
      cockpit.position.set(0, 0.32, 3.95);
      [-1, 1].forEach(side => {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 1.65), hullM);
        wing.position.set(side * 2.55, -0.18, 0.1);
        wing.rotation.y = side * -0.32;
        wing.castShadow = true;
        const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.65), stripeM);
        winglet.position.set(side * 5.0, 0.25, -0.72);
        winglet.rotation.z = side * -0.25;
        const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 1.85, 14), stripeM);
        eng.rotation.x = Math.PI / 2;
        eng.position.set(side * 1.10, 0.12, -2.9);
        const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.15, 14), glassM);
        intake.rotation.x = Math.PI / 2;
        intake.position.set(side * 1.10, 0.12, -1.96);
        jet.add(wing, winglet, eng, intake);
      });
      const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.35, 1.65), stripeM);
      vTail.position.set(0, 1.35, -4.45);
      vTail.rotation.x = -0.35;
      const hTail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.85), hullM);
      hTail.position.set(0, 2.35, -4.85);
      [[0, 3.0], [-1.2, -0.3], [1.2, -0.3]].forEach(([gx, gz]) => {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8), smoothMat(0x64748B));
        strut.position.set(gx, -0.62, gz);
        const wh = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.07, 8, 12), smoothMat(0x111827));
        wh.rotation.y = Math.PI / 2;
        wh.position.set(gx, -0.95, gz);
        jet.add(strut, wh);
      });
      jet.add(fuse, nose, tailCone, band, cockpit, vTail, hTail);
      g.add(jet);
    } else if (itemId === 'studio') {
      // Cabanon côtier cosy
      addBox(g, 3.6, 2.2, 3.2, parseColorNum(customColor, 0xFFF7ED), 0, 1.1, 0);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.4, 4), mat(secCol(0xE11D48)));
      roof.position.set(0, 2.9, 0);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      g.add(roof);
      addBox(g, 0.7, 1.2, 0.12, 0x92400E, 0, 0.6, 1.62);
      addBox(g, 0.8, 0.7, 0.12, 0x38BDF8, -1.0, 1.25, 1.62, { isWindow: true });
      addBox(g, 0.8, 0.7, 0.12, 0x38BDF8, 1.0, 1.25, 1.62, { isWindow: true });
      addBox(g, 3.8, 0.18, 1.2, 0xD97706, 0, 0.09, 2.1);
      // Bouée décorative ronde sur la façade
      const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 8, 16), smoothMat(0xF43F5E));
      buoy.position.set(-1.35, 0.65, 1.66);
      g.add(buoy);
    } else if (itemId === 'maison') {
      addBox(g, 6.4, 0.14, 6.2, 0x86EFAC, 0, 0.07, 0);
      addBox(g, 4.4, 2.8, 3.8, parseColorNum(customColor, 0xFEF3C7), -0.3, 1.45, -0.4);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.8, 4), mat(secCol(0xEA580C)));
      roof.position.set(-0.3, 3.7, -0.4);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      g.add(roof);
      addBox(g, 0.5, 1.3, 0.5, 0xB45309, 0.9, 3.5, -1.0);
      addBox(g, 0.8, 1.4, 0.14, 0x78350F, -0.3, 0.78, 1.52);
      addBox(g, 0.9, 0.85, 0.14, 0x60A5FA, -1.5, 1.6, 1.52, { isWindow: true });
      addBox(g, 0.9, 0.85, 0.14, 0x60A5FA, 0.9, 1.6, 1.52, { isWindow: true });
      g.add(createPineTree(2.3, 0.14, 1.8, 0.72));
      g.add(createPineTree(-2.4, 0.14, 2.0, 0.58));
    } else if (itemId === 'immeuble') {
      addBox(g, 5.4, 7.2, 4.8, parseColorNum(customColor, 0xE2E8F0), 0, 3.6, 0);
      addBox(g, 5.7, 0.35, 5.1, secCol(0x475569), 0, 7.35, 0);
      for (let f = 0; f < 3; f++) {
        const fy = 1.6 + f * 2.1;
        addBox(g, 1.3, 1.1, 0.14, 0x38BDF8, -1.4, fy, 2.42, { isWindow: true });
        addBox(g, 1.3, 1.1, 0.14, 0x38BDF8, 1.4, fy, 2.42, { isWindow: true });
        addBox(g, 1.6, 0.14, 0.65, 0x64748B, -1.4, fy - 0.55, 2.7);
        addBox(g, 1.6, 0.14, 0.65, 0x64748B, 1.4, fy - 0.55, 2.7);
      }
      // Porche d'entrée arrondi
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.2, 16, 1, false, 0, Math.PI), smoothMat(0x1E293B));
      arch.rotation.z = Math.PI / 2;
      arch.rotation.y = Math.PI / 2;
      arch.position.set(0, 1.45, 2.45);
      g.add(arch);
      addBox(g, 1.1, 1.45, 0.15, 0x1E293B, 0, 0.72, 2.42);
    } else if (itemId === 'villa') {
      addBox(g, 8.2, 0.25, 7.6, 0xF1F5F9, 0, 0.12, 0);
      addBox(g, 5.6, 2.5, 3.8, parseColorNum(customColor, 0xFFFFFF), -0.8, 1.4, -1.4);
      addBox(g, 4.4, 2.2, 3.4, 0xF8FAFC, 0.6, 3.7, -1.6);
      addBox(g, 4.8, 0.22, 3.8, secCol(0x334155), 0.6, 4.9, -1.6);
      addBox(g, 4.2, 1.8, 0.14, 0x0EA5E9, -0.8, 1.35, 0.52, { isWindow: true, metalness: 0.4, roughness: 0.2 });
      addBox(g, 3.4, 1.5, 0.14, 0x38BDF8, 0.6, 3.65, 0.12, { isWindow: true, metalness: 0.4, roughness: 0.2 });
      // Piscine turquoise aux extrémités arrondies + bouée rose
      const pool = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.18, 18), smoothMat(0x06B6D4, { emissive: 0x0891B2, emissiveIntensity: 0.28, roughness: 0.18 }));
      pool.scale.set(2.15, 1, 1.0);
      pool.position.set(-0.8, 0.24, 2.1);
      g.add(pool);
      const floaty = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.10, 10, 18), smoothMat(0xF472B6, { roughness: 0.35 }));
      floaty.rotation.x = Math.PI / 2;
      floaty.position.set(-1.3, 0.38, 2.15);
      g.add(floaty);
      addBox(g, 0.6, 0.18, 1.3, 0xF97316, 2.4, 0.32, 2.0);
      addBox(g, 0.6, 0.18, 1.3, 0xF97316, 3.2, 0.32, 2.0);
      g.add(createPalmTree(3.2, 0.24, -2.5, 0.85));
    } else if (itemId === 'manoir') {
      addBox(g, 8.8, 0.2, 8.2, 0x4ADE80, 0, 0.1, 0);
      addBox(g, 6.2, 4.0, 4.2, parseColorNum(customColor, 0xFEF3C7), 0, 2.1, -0.8);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.4, 4), mat(secCol(0x1E293B)));
      roof.position.set(0, 5.3, -0.8);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      g.add(roof);
      // 2 tourelles rondes lissées + dômes élégants
      [-3.3, 3.3].forEach(tx => {
        const tow = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 5.2, 18), smoothMat(0xFDE68A, { roughness: 0.65 }));
        tow.position.set(tx, 2.6, -0.6);
        tow.castShadow = true;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1.06, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), smoothMat(0x312E81, { roughness: 0.4, metalness: 0.25 }));
        dome.position.set(tx, 5.15, -0.6);
        dome.castShadow = true;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.2, 12), smoothMat(0xFACC15, { metalness: 0.6, roughness: 0.25 }));
        spire.position.set(tx, 6.55, -0.6);
        g.add(tow, dome, spire);
      });
      [-1.7, 0, 1.7].forEach(wx => {
        addBox(g, 0.8, 1.1, 0.14, 0x60A5FA, wx, 2.9, 1.32, { isWindow: true });
      });
      addBox(g, 1.2, 1.8, 0.16, 0x78350F, 0, 1.0, 1.32);
      // Bassin rond devant l'allée
      const pond = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.25, 18), smoothMat(0xE2E8F0));
      pond.position.set(0, 0.24, 2.8);
      const water = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.28, 18), smoothMat(0x38BDF8, { roughness: 0.2 }));
      water.position.set(0, 0.25, 2.8);
      g.add(pond, water);
    } else if (itemId === 'tour') {
      addBox(g, 6.4, 1.6, 6.4, 0x1E293B, 0, 0.8, 0);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.95, 15.6, 20), smoothMat(parseColorNum(customColor, 0x0F172A), { metalness: 0.5, roughness: 0.22 }));
      shaft.position.set(0, 9.3, 0);
      shaft.castShadow = true;
      g.add(shaft);
      for (let fy = 2.6; fy <= 16.0; fy += 1.65) {
        const ringW = new THREE.Mesh(new THREE.CylinderGeometry(2.78, 2.82, 0.72, 20), smoothMat(0x38BDF8, { metalness: 0.55, roughness: 0.18 }));
        ringW.position.set(0, fy, 0);
        ringW.userData.isWindow = true;
        g.add(ringW);
      }
      const crown = new THREE.Mesh(new THREE.SphereGeometry(2.55, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), smoothMat(0x334155, { metalness: 0.45, roughness: 0.28 }));
      crown.position.set(0, 17.0, 0);
      g.add(crown);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 3.2, 10), smoothMat(0xE2E8F0, { metalness: 0.7 }));
      ant.position.set(0, 19.6, 0);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), smoothMat(0xEF4444, { emissive: 0xEF4444, emissiveIntensity: 1.0 }));
      beacon.position.set(0, 21.3, 0);
      g.add(ant, beacon);
    } else if (itemId === 'citadine' || itemId === 'suv_elec' || itemId === 'sportive_911' || itemId === 'supercar_ferrari') {
      createSleekCarMesh(g, itemId, customColor);
    } else if (itemId === 'kart_course') {
      createSleekCarMesh(g, 'citadine', customColor || '#EF4444');
      g.scale.set(0.76, 0.72, 0.80);
    } else if (itemId === 'van_camper') {
      createSleekCarMesh(g, 'suv_elec', customColor || '#38BDF8');
      g.scale.set(1.06, 1.12, 1.04);
    } else if (itemId === 'suv_luxe') {
      createSleekCarMesh(g, 'suv_elec', customColor || '#0F172A');
      g.scale.set(1.08, 1.05, 1.06);
    } else if (itemId === 'hypercar_f1') {
      createSleekCarMesh(g, 'supercar_ferrari', customColor || '#7C3AED');
      g.scale.set(1.10, 0.86, 1.06);
    } else if (itemId === 'hors_bord_sport') {
      g.add(createPointedBoatHull(2.1, 4.9, 0.68, parseColorNum(customColor, 0xEF4444), secCol(0xF8FAFC)));
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.42), smoothMat(0x0F172A));
      wing.position.set(0, 0.92, -1.65);
      g.add(wing);
      g.userData.floatAnim = true;
    } else if (itemId === 'house_boat') {
      g.add(createPointedBoatHull(3.0, 5.8, 0.72, parseColorNum(customColor, 0xF8FAFC), secCol(0x0EA5E9)));
      addBox(g, 2.35, 1.55, 3.1, 0xF8FAFC, 0, 1.48, -0.25);
      addBox(g, 2.42, 0.95, 2.3, 0x38BDF8, 0, 1.55, -0.25, { isWindow: true, metalness: 0.5, roughness: 0.15 });
      addBox(g, 2.6, 0.16, 3.3, secCol(0xB45309), 0, 2.32, -0.25);
      g.userData.floatAnim = true;
    } else if (itemId === 'mega_yacht') {
      g.add(createPointedBoatHull(4.4, 11.2, 1.65, parseColorNum(customColor, 0xFFFFFF), secCol(0x1E293B)));
      addBox(g, 3.4, 1.45, 6.2, 0xF8FAFC, 0, 2.35, -0.5);
      addBox(g, 3.48, 0.55, 5.4, 0x0EA5E9, 0, 2.45, -0.5, { isWindow: true, metalness: 0.65, roughness: 0.12 });
      addBox(g, 2.7, 1.25, 4.2, 0xFFFFFF, 0, 3.65, -0.8);
      addBox(g, 2.78, 0.45, 3.4, 0x38BDF8, 0, 3.72, -0.8, { isWindow: true, metalness: 0.65, roughness: 0.12 });
      addCyl(g, 0.48, 0.62, 1.4, 12, secCol(0xF59E0B), 0, 4.9, -1.6);
      g.userData.floatAnim = true;
    } else if (itemId === 'chalet_architecte') {
      addBox(g, 7.0, 0.22, 6.6, 0xE2E8F0, 0, 0.11, 0);
      addBox(g, 5.2, 2.7, 4.0, parseColorNum(customColor, 0xFFFBEB), -0.4, 1.55, -0.4);
      addBox(g, 5.8, 0.26, 4.6, secCol(0x334155), -0.4, 3.02, -0.4);
      addBox(g, 3.8, 2.0, 0.14, 0x38BDF8, -0.4, 1.50, 1.62, { isWindow: true, metalness: 0.5, roughness: 0.15 });
      addBox(g, 1.5, 2.5, 2.6, 0xB45309, 2.2, 1.45, 0.2);
      g.add(createPalmTree(-2.7, 0.22, 2.2, 0.72));
    } else if (itemId === 'bateau_moteur') {
      g.add(createPointedBoatHull(2.2, 4.8, 0.78, parseColorNum(customColor, 0xFFFFFF), secCol(0x0284C7)));
      // Pare-brise courbé arrondi
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.82, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), smoothMat(0x38BDF8, { metalness: 0.55, roughness: 0.15 }));
      canopy.scale.set(1.05, 0.75, 1.35);
      canopy.position.set(0, 0.80, -0.2);
      g.add(canopy);
      g.userData.floatAnim = true;
    } else if (itemId === 'voilier') {
      g.add(createPointedBoatHull(2.3, 5.6, 0.86, 0xF8FAFC, parseColorNum(customColor, 0x1D4ED8)));
      const cabin = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), smoothMat(0xFFFFFF, { roughness: 0.3 }));
      cabin.scale.set(1.05, 0.65, 1.85);
      cabin.position.set(0, 0.86, -0.4);
      g.add(cabin);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 5.8, 12), smoothMat(0xCBD5E1, { metalness: 0.5 }));
      mast.position.set(0, 3.65, 0.15);
      g.add(mast);
      // Grande voile bombée
      const sail = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 10, 0, Math.PI * 0.42, 0.15, Math.PI * 0.72), smoothMat(secCol(0xFFFFFF), { roughness: 0.45 }));
      sail.scale.set(0.55, 1.25, 0.92);
      sail.position.set(-0.35, 3.6, -0.55);
      sail.rotation.y = Math.PI / 2;
      sail.castShadow = true;
      g.add(sail);
      g.userData.floatAnim = true;
    } else if (itemId === 'yacht') {
      g.add(createPointedBoatHull(3.8, 8.8, 1.38, parseColorNum(customColor, 0xFFFFFF), secCol(0x0F172A)));
      // Superstructure galbée multi-ponts
      const deck1 = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.52, 1.15, 18), smoothMat(0xF8FAFC, { roughness: 0.25 }));
      deck1.scale.set(1.0, 1.0, 1.85);
      deck1.position.set(0, 1.92, -0.45);
      deck1.castShadow = true;
      const winBand = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.48, 0.48, 18), smoothMat(0x0EA5E9, { metalness: 0.65, roughness: 0.12 }));
      winBand.scale.set(1.02, 1.0, 1.82);
      winBand.position.set(0, 2.02, -0.45);
      winBand.userData.isWindow = true;
      const deck2 = new THREE.Mesh(new THREE.SphereGeometry(1.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), smoothMat(0xFFFFFF, { roughness: 0.22 }));
      deck2.scale.set(0.95, 0.78, 1.65);
      deck2.position.set(0, 2.48, -0.75);
      // Jacuzzi rond lumineux sur le pont avant
      const jac = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.78, 0.24, 18), smoothMat(0x06B6D4, { emissive: 0x06B6D4, emissiveIntensity: 0.45, roughness: 0.15 }));
      jac.position.set(0, 1.46, 2.55);
      g.add(deck1, winBand, deck2, jac);
      g.userData.floatAnim = true;
    } else if (itemId === 'helicoptere') {
      // Hélicoptère seul (l'hélipad reste ancré au sol dans helipadStaticGroup !)
      const heli = new THREE.Group();
      heli.position.y = 0.25;
      const fuselage = new THREE.Mesh(new THREE.SphereGeometry(0.88, 18, 16), smoothMat(parseColorNum(customColor, 0x1E293B), { metalness: 0.45, roughness: 0.24 }));
      fuselage.scale.set(0.95, 0.85, 1.75);
      fuselage.position.set(0, 1.08, 0.2);
      fuselage.castShadow = true;
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.82, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65), smoothMat(0x38BDF8, { metalness: 0.72, roughness: 0.12 }));
      canopy.scale.set(0.92, 0.75, 1.15);
      canopy.position.set(0, 1.16, 0.72);
      const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.24, 2.6, 10), smoothMat(secCol(0xEF4444), { metalness: 0.35, roughness: 0.3 }));
      tailBoom.rotation.x = Math.PI / 2;
      tailBoom.position.set(0, 1.16, -2.0);
      const tailFin = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), smoothMat(0xEF4444, { metalness: 0.35 }));
      tailFin.scale.set(0.28, 1.65, 0.95);
      tailFin.position.set(0, 1.48, -3.22);
      // Patins cylindriques courbés
      [-0.75, 0.75].forEach(sx => {
        const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.7, 10), smoothMat(0x94A3B8, { metalness: 0.65 }));
        skid.rotation.x = Math.PI / 2;
        skid.position.set(sx, 0.18, 0.25);
        const leg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.75, 8), smoothMat(0x94A3B8));
        leg1.position.set(sx * 0.82, 0.52, 0.75);
        const leg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.75, 8), smoothMat(0x94A3B8));
        leg2.position.set(sx * 0.82, 0.52, -0.35);
        heli.add(skid, leg1, leg2);
      });
      // Rotor principal + moyeu rond
      const rotor = new THREE.Group();
      rotor.position.set(0, 1.92, 0.18);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.24, 12), smoothMat(0x334155, { metalness: 0.6 }));
      rotor.add(hub);
      addBox(rotor, 4.9, 0.05, 0.20, 0x0F172A, 0, 0.05, 0);
      addBox(rotor, 0.20, 0.05, 4.9, 0x0F172A, 0, 0.05, 0);
      rotor.userData.spinSpeed = 5.2;
      animatedObjects.push(rotor);
      heli.add(fuselage, canopy, tailBoom, tailFin, rotor);
      g.add(heli);
    } else if (itemId === 'parc') {
      addBox(g, 6.4, 0.18, 6.4, 0x4ADE80, 0, 0.09, 0);
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.56, 0.42, 22), smoothMat(0xCBD5E1));
      basin.position.set(0, 0.28, 0);
      const wat = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.46, 22), smoothMat(0x38BDF8, { emissive: 0x0284C7, emissiveIntensity: 0.25 }));
      wat.position.set(0, 0.30, 0);
      g.add(basin, wat);
      g.add(createPineTree(-2.1, 0.18, -2.0, 0.88));
      g.add(createPineTree(2.1, 0.18, -2.0, 0.82));
      g.add(createPalmTree(-2.1, 0.18, 2.0, 0.8));
      g.add(createPalmTree(2.1, 0.18, 2.0, 0.75));
    } else if (itemId === 'cafe') {
      addBox(g, 6.4, 0.2, 6.2, 0xFDE68A, 0, 0.1, 0);
      addBox(g, 4.6, 2.4, 3.0, 0xFFFBEB, 0, 1.3, -1.2);
      // Auvent courbé arrondi
      const awning = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 4.9, 14, 1, false, 0, Math.PI), smoothMat(parseColorNum(customColor, 0x0EA5E9), { roughness: 0.45 }));
      awning.rotation.z = Math.PI / 2;
      awning.position.set(0, 2.45, 0.25);
      g.add(awning);
      addBox(g, 3.4, 1.2, 0.15, 0x38BDF8, 0, 1.25, 0.32, { isWindow: true });
      // 2 parasols en dômes courbes + tables rondes
      [-1.7, 1.7].forEach((px, idx) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.95, 10), smoothMat(0x78350F));
        pole.position.set(px, 1.08, 1.6);
        const table = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.08, 16), smoothMat(0xFFFFFF));
        table.position.set(px, 0.82, 1.6);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1.12, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), smoothMat(idx === 0 ? 0xF43F5E : 0xF59E0B, { roughness: 0.45 }));
        dome.position.set(px, 1.75, 1.6);
        dome.castShadow = true;
        g.add(pole, table, dome);
      });
    } else if (itemId === 'tennis') {
      addBox(g, 6.8, 0.18, 6.4, 0x15803D, 0, 0.09, 0);
      addBox(g, 5.4, 0.22, 4.4, parseColorNum(customColor, 0xC2410C), 0, 0.12, 0);
      addBox(g, 5.1, 0.24, 0.08, 0xFFFFFF, 0, 0.13, 1.9, { castShadow: false });
      addBox(g, 5.1, 0.24, 0.08, 0xFFFFFF, 0, 0.13, -1.9, { castShadow: false });
      addBox(g, 0.08, 0.24, 3.8, 0xFFFFFF, 2.5, 0.13, 0, { castShadow: false });
      addBox(g, 0.08, 0.24, 3.8, 0xFFFFFF, -2.5, 0.13, 0, { castShadow: false });
      addBox(g, 0.08, 0.72, 4.4, 0xF8FAFC, 0, 0.52, 0, { transparent: true, opacity: 0.7 });
      const tp1 = createMiniActivityPerson(0x3B82F6, 0xFCD5B5, 0.76);
      tp1.position.set(-1.9, 0.24, 0);
      tp1.rotation.y = Math.PI / 2;
      tp1.userData.sportPlayer = { mode: 'strafeZ', baseX: -1.9, baseZ: 0, amp: 1.2, speed: 2.1, phase: 0 };
      const tp2 = createMiniActivityPerson(0xEC4899, 0xE8B48A, 0.76);
      tp2.position.set(1.9, 0.24, 0);
      tp2.rotation.y = -Math.PI / 2;
      tp2.userData.sportPlayer = { mode: 'strafeZ', baseX: 1.9, baseZ: 0, amp: 1.2, speed: 2.1, phase: 1.8 };
      const tBall = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), smoothMat(0xBEF264, { emissive: 0xA3E635, emissiveIntensity: 0.7 }));
      tBall.userData.ballRally = { ampX: 1.85, baseY: 0.95, arcH: 0.65, speed: 2.6 };
      animatedObjects.push(tp1, tp2, tBall);
      g.add(tp1, tp2, tBall);
    } else if (itemId === 'basket') {
      addBox(g, 6.8, 0.18, 5.2, 0x1E3A8A, 0, 0.09, 0);
      addBox(g, 6.1, 0.21, 4.5, parseColorNum(customColor, 0x2563EB), 0, 0.11, 0);
      addBox(g, 1.4, 0.22, 1.8, 0xF97316, -2.35, 0.11, 0);
      addBox(g, 1.4, 0.22, 1.8, 0xF97316, 2.35, 0.11, 0);
      const cRing = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.04, 6, 20), smoothMat(0xFFFFFF));
      cRing.rotation.x = Math.PI / 2;
      cRing.position.y = 0.23;
      g.add(cRing);
      [-3.15, 3.15].forEach(hx => {
        const dir = hx < 0 ? 1 : -1;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 2.55, 8), smoothMat(0x475569));
        post.position.set(hx, 1.38, 0);
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.85, 1.25), smoothMat(0xF8FAFC, { transparent: true, opacity: 0.78 }));
        board.position.set(hx + dir * 0.22, 2.45, 0);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 16), smoothMat(0xF97316));
        rim.rotation.x = Math.PI / 2;
        rim.position.set(hx + dir * 0.48, 2.20, 0);
        g.add(post, board, rim);
      });
      [[-1.2, 0.6, 0xFACC15, 0], [0.8, -0.7, 0xEF4444, 1.9], [1.6, 0.5, 0x38BDF8, 3.4]].forEach(([px, pz, col, ph]) => {
        const bp = createMiniActivityPerson(col, 0xC68652, 0.72);
        bp.position.set(px, 0.22, pz);
        bp.userData.sportPlayer = { mode: 'orbit', cx: px * 0.45, cz: pz * 0.45, r: 1.05, speed: 1.8, phase: ph, hop: true };
        animatedObjects.push(bp);
        g.add(bp);
      });
      const bBall = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), smoothMat(0xEA580C, { roughness: 0.45 }));
      bBall.userData.bounceBall = { x: 0.2, z: 0.1, baseY: 0.38, amp: 1.35, speed: 4.2 };
      animatedObjects.push(bBall);
      g.add(bBall);
    } else if (itemId === 'piscine_olympique') {
      addBox(g, 7.6, 0.24, 6.4, 0xF1F5F9, 0, 0.12, 0);
      addBox(g, 6.4, 0.26, 4.8, parseColorNum(customColor, 0x06B6D4), 0, 0.15, 0, { emissive: 0x0891B2, emissiveIntensity: 0.22, roughness: 0.15 });
      for (let i = -2; i <= 2; i++) {
        const lz = i * 0.85;
        addBox(g, 6.2, 0.06, 0.07, i % 2 === 0 ? 0xEF4444 : 0xF8FAFC, 0, 0.29, lz, { castShadow: false });
      }
      for (let i = -2; i <= 2; i++) {
        addBox(g, 0.38, 0.36, 0.36, 0x334155, -3.45, 0.42, i * 0.85);
      }
      addBox(g, 0.26, 1.35, 0.55, 0xCBD5E1, 3.45, 0.88, 0);
      addBox(g, 1.35, 0.10, 0.48, 0x38BDF8, 2.95, 1.56, 0);
      [[-1.28, 0xF43F5E, 0.0], [0.42, 0xFACC15, 2.1], [1.28, 0x8B5CF6, 4.2]].forEach(([lz, capCol, ph]) => {
        const sw = new THREE.Group();
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), smoothMat(0xE8B48A));
        body.scale.set(2.1, 0.45, 0.72);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), smoothMat(capCol));
        cap.position.set(0.38, 0.08, 0);
        sw.add(body, cap);
        sw.position.set(0, 0.30, lz);
        sw.userData.swimmer = { z: lz, ampX: 2.45, speed: 1.15, phase: ph };
        animatedObjects.push(sw);
        g.add(sw);
      });
    } else if (itemId === 'petanque') {
      addBox(g, 6.6, 0.16, 4.6, 0x92400E, 0, 0.08, 0);
      addBox(g, 6.1, 0.19, 4.1, parseColorNum(customColor, 0xFDE68A), 0, 0.10, 0, { roughness: 0.95 });
      const jack = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 10), smoothMat(0xEF4444, { emissive: 0xDC2626, emissiveIntensity: 0.35 }));
      jack.position.set(1.6, 0.28, 0.2);
      g.add(jack);
      const bouleMat = smoothMat(0xCBD5E1, { metalness: 0.85, roughness: 0.18 });
      [[1.3, 0.55], [1.85, -0.18], [1.1, -0.45], [-1.7, 0.35], [-1.95, -0.25], [0.7, 0.12]].forEach(([bx, bz]) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), bouleMat);
        b.position.set(bx, 0.31, bz);
        b.castShadow = true;
        g.add(b);
      });
      addBox(g, 2.2, 0.12, 0.52, 0xB45309, -0.6, 0.52, -2.75);
      addBox(g, 0.14, 0.45, 0.44, 0x475569, -1.45, 0.25, -2.75);
      addBox(g, 0.14, 0.45, 0.44, 0x475569, 0.25, 0.25, -2.75);
      g.add(createPineTree(2.4, 0.16, -2.6, 0.65));
      const pq1 = createMiniActivityPerson(0x0EA5E9, 0xFCD5B5, 0.76);
      pq1.position.set(-2.3, 0.20, 0.3);
      pq1.rotation.y = Math.PI / 2;
      pq1.userData.sportPlayer = { mode: 'throw', baseX: -2.3, baseZ: 0.3, speed: 2.2, phase: 0 };
      const pq2 = createMiniActivityPerson(0xF59E0B, 0xE8B48A, 0.76);
      pq2.position.set(-2.1, 0.20, -1.1);
      pq2.rotation.y = Math.PI / 2.4;
      pq2.userData.sportPlayer = { mode: 'throw', baseX: -2.1, baseZ: -1.1, speed: 1.8, phase: 2.2 };
      animatedObjects.push(pq1, pq2);
      g.add(pq1, pq2);
    } else if (itemId === 'football') {
      addBox(g, 6.8, 0.18, 5.2, parseColorNum(customColor, 0x16A34A), 0, 0.09, 0);
      addBox(g, 6.2, 0.21, 0.08, 0xFFFFFF, 0, 0.10, 2.2, { castShadow: false });
      addBox(g, 6.2, 0.21, 0.08, 0xFFFFFF, 0, 0.10, -2.2, { castShadow: false });
      addBox(g, 0.08, 0.21, 4.4, 0xFFFFFF, -3.1, 0.10, 0, { castShadow: false });
      addBox(g, 0.08, 0.21, 4.4, 0xFFFFFF, 3.1, 0.10, 0, { castShadow: false });
      addBox(g, 0.08, 0.21, 4.4, 0xFFFFFF, 0, 0.10, 0, { castShadow: false });
      const circle = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.04, 6, 20), smoothMat(0xFFFFFF));
      circle.rotation.x = Math.PI / 2;
      circle.position.y = 0.21;
      g.add(circle);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), smoothMat(0xF8FAFC, { roughness: 0.4 }));
      ball.position.set(0, 0.36, 0);
      ball.castShadow = true;
      ball.userData.ballRally = { ampX: 2.2, baseY: 0.36, arcH: 0.22, speed: 1.9 };
      animatedObjects.push(ball);
      g.add(ball);
      [[-1.6, 0.7, 0x2563EB, 0], [-0.5, -0.9, 0x2563EB, 1.7], [1.5, -0.6, 0xEF4444, 3.1], [0.6, 0.9, 0xEF4444, 4.6]].forEach(([fx, fz, col, ph]) => {
        const fp = createMiniActivityPerson(col, 0xE8B48A, 0.68);
        fp.position.set(fx, 0.20, fz);
        fp.userData.sportPlayer = { mode: 'orbit', cx: fx * 0.55, cz: fz * 0.5, r: 0.85, speed: 2.4, phase: ph };
        animatedObjects.push(fp);
        g.add(fp);
      });
      [-3.15, 3.15].forEach(gx => {
        addBox(g, 0.09, 1.05, 0.09, 0xFFFFFF, gx, 0.68, -0.82);
        addBox(g, 0.09, 1.05, 0.09, 0xFFFFFF, gx, 0.68, 0.82);
        addBox(g, 0.09, 0.09, 1.72, 0xFFFFFF, gx, 1.20, 0);
        addBox(g, 0.45, 0.95, 1.62, 0xF8FAFC, gx + (gx < 0 ? -0.22 : 0.22), 0.68, 0, { transparent: true, opacity: 0.35 });
      });
      [[-3.2, -2.4], [3.2, -2.4], [-3.2, 2.4], [3.2, 2.4]].forEach(([px, pz]) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.9, 8), smoothMat(0x475569));
        pole.position.set(px, 1.5, pz);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), smoothMat(0xFEF9C3, { emissive: 0xFACC15, emissiveIntensity: 0.5 }));
        lamp.position.set(px, 2.95, pz);
        lamp.userData.isWindow = true;
        g.add(pole, lamp);
      });
    } else if (itemId === 'aire_jeux') {
      addBox(g, 6.6, 0.18, 6.2, 0xFDE68A, 0, 0.09, 0);
      addBox(g, 5.9, 0.21, 5.5, 0x60A5FA, 0, 0.10, 0, { roughness: 0.85 });
      const slideColor = parseColorNum(customColor, 0xF43F5E);
      addBox(g, 1.1, 1.65, 1.1, 0xF59E0B, -1.9, 1.0, -1.5);
      const slideRoof = new THREE.Mesh(new THREE.ConeGeometry(0.98, 0.8, 4), smoothMat(0x3B82F6));
      slideRoof.position.set(-1.9, 2.35, -1.5);
      slideRoof.rotation.y = Math.PI / 4;
      const chute = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 2.35), smoothMat(slideColor, { roughness: 0.3 }));
      chute.position.set(-1.9, 0.92, -0.05);
      chute.rotation.x = 0.62;
      chute.castShadow = true;
      g.add(slideRoof, chute);

      const swingBar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 10), smoothMat(0x10B981));
      swingBar.rotation.z = Math.PI / 2;
      swingBar.position.set(1.5, 2.35, -1.4);
      g.add(swingBar);
      [0.3, 2.7].forEach(sx => {
        const legA = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.45, 8), smoothMat(0x10B981));
        legA.position.set(sx, 1.25, -1.85);
        legA.rotation.x = 0.2;
        const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.45, 8), smoothMat(0x10B981));
        legB.position.set(sx, 1.25, -0.95);
        legB.rotation.x = -0.2;
        g.add(legA, legB);
      });
      const swingPivot = new THREE.Group();
      swingPivot.position.set(1.5, 2.32, -1.4);
      [-0.45, 0.45].forEach(rx => {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.45, 6), smoothMat(0xE2E8F0));
        rope.position.set(rx, -0.72, 0);
        swingPivot.add(rope);
      });
      addBox(swingPivot, 1.15, 0.10, 0.36, 0xFACC15, 0, -1.45, 0);
      swingPivot.userData.swingAnim = true;
      animatedObjects.push(swingPivot);
      g.add(swingPivot);

      const merry = new THREE.Group();
      merry.position.set(1.2, 0.32, 1.65);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.14, 18), smoothMat(0x8B5CF6, { roughness: 0.35 }));
      const poleM = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.95, 10), smoothMat(0xFACC15));
      poleM.position.y = 0.5;
      const wheelM = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 8, 16), smoothMat(0xEC4899));
      wheelM.rotation.x = Math.PI / 2;
      wheelM.position.y = 0.92;
      merry.add(disc, poleM, wheelM);
      const kidMerry = createMiniActivityPerson(0xEC4899, 0xFCD5B5, 0.54);
      kidMerry.position.set(0.68, 0.08, 0);
      merry.add(kidMerry);
      merry.userData.spinSpeed = 1.25;
      animatedObjects.push(merry);
      g.add(merry);
      const kid1 = createMiniActivityPerson(0x10B981, 0xE8B48A, 0.56);
      kid1.position.set(-1.6, 0.22, 1.6);
      kid1.userData.sportPlayer = { mode: 'orbit', cx: -1.6, cz: 1.4, r: 0.75, speed: 2.5, phase: 0.5, hop: true };
      const kid2 = createMiniActivityPerson(0xF59E0B, 0xC68652, 0.54);
      kid2.position.set(0.4, 0.22, 0.1);
      kid2.userData.sportPlayer = { mode: 'strafeZ', baseX: 0.2, baseZ: 0.2, amp: 0.85, speed: 2.2, phase: 2.0, hop: true };
      animatedObjects.push(kid1, kid2);
      g.add(kid1, kid2);
    } else if (itemId === 'grande_roue') {
      addBox(g, 6.6, 0.24, 6.2, 0xCBD5E1, 0, 0.12, 0);
      const frameMat = smoothMat(0xE2E8F0, { metalness: 0.45, roughness: 0.32 });
      const hubY = 6.2;
      [-1.05, 1.05].forEach(sz => {
        const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 6.8, 10), frameMat);
        legL.position.set(-1.35, 3.25, sz);
        legL.rotation.z = -0.22;
        legL.castShadow = true;
        const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 6.8, 10), frameMat);
        legR.position.set(1.35, 3.25, sz);
        legR.rotation.z = 0.22;
        legR.castShadow = true;
        g.add(legL, legR);
      });
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.5, 14), smoothMat(0xFACC15, { metalness: 0.6 }));
      axle.rotation.x = Math.PI / 2;
      axle.position.set(0, hubY, 0);
      g.add(axle);

      const wheel = new THREE.Group();
      wheel.position.set(0, hubY, 0);
      const rimCol = parseColorNum(customColor, 0xF43F5E);
      const rimMat = smoothMat(rimCol, { metalness: 0.35, roughness: 0.28, emissive: rimCol, emissiveIntensity: 0.18 });
      [-0.65, 0.65].forEach(rz => {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.14, 10, 32), rimMat);
        rim.position.z = rz;
        rim.castShadow = true;
        wheel.add(rim);
      });

      const gondolas = [];
      const gondolaColors = [0x3B82F6, 0x10B981, 0xFACC15, 0xEC4899, 0x8B5CF6, 0x06B6D4, 0xF97316, 0xEF4444];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 8.8, 8), frameMat);
        spoke.rotation.z = a;
        wheel.add(spoke);

        const gx = Math.cos(a) * 4.4;
        const gy = Math.sin(a) * 4.4;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), smoothMat(0xFEF08A, { emissive: 0xFACC15, emissiveIntensity: 0.85 }));
        bulb.position.set(gx, gy, 0.78);
        bulb.userData.isWindow = true;
        wheel.add(bulb);

        const gond = new THREE.Group();
        gond.position.set(gx, gy, 0);
        const pod = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 10), smoothMat(gondolaColors[i % gondolaColors.length], { roughness: 0.32, metalness: 0.2 }));
        pod.position.y = -0.58;
        pod.scale.set(1.0, 0.95, 1.35);
        pod.castShadow = true;
        const win = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.26, 12), smoothMat(0xBAE6FD, { metalness: 0.5, roughness: 0.15 }));
        win.position.y = -0.42;
        win.userData.isWindow = true;
        gond.add(pod, win);
        wheel.add(gond);
        gondolas.push(gond);
      }
      wheel.userData.ferrisWheel = true;
      wheel.userData.gondolas = gondolas;
      animatedObjects.push(wheel);
      g.add(wheel);
      g.userData.gondolas = gondolas;
    } else if (itemId === 'montagne_russe') {
      addBox(g, 8.2, 0.22, 7.6, 0x334155, 0, 0.11, 0);
      const trackPts = [
        new THREE.Vector3(-3.3, 1.2, 2.7),
        new THREE.Vector3(0.0, 2.2, 3.1),
        new THREE.Vector3(3.2, 5.2, 2.2),
        new THREE.Vector3(3.4, 3.2, -1.2),
        new THREE.Vector3(1.2, 1.4, -3.1),
        new THREE.Vector3(-1.8, 4.4, -2.7),
        new THREE.Vector3(-3.5, 2.6, -0.4)
      ];
      const curve = new THREE.CatmullRomCurve3(trackPts, true, 'catmullrom', 0.5);
      const railCol = parseColorNum(customColor, 0x0EA5E9);
      const railGeo = new THREE.TubeGeometry(curve, 64, 0.16, 10, true);
      const railMesh = new THREE.Mesh(railGeo, smoothMat(railCol, { metalness: 0.48, roughness: 0.25 }));
      railMesh.castShadow = true;
      g.add(railMesh);

      const pillarMat = smoothMat(0xCBD5E1, { metalness: 0.5, roughness: 0.4 });
      for (let i = 0; i < 12; i++) {
        const pt = curve.getPointAt(i / 12);
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, pt.y, 8), pillarMat);
        pil.position.set(pt.x, pt.y / 2, pt.z);
        pil.castShadow = true;
        g.add(pil);
      }

      const cart = new THREE.Group();
      const cartBody = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), smoothMat(0xEF4444, { metalness: 0.4, roughness: 0.25 }));
      cartBody.scale.set(0.85, 0.72, 1.75);
      cartBody.position.y = 0.28;
      cartBody.castShadow = true;
      const trim = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), smoothMat(0xFACC15, { emissive: 0xEAB308, emissiveIntensity: 0.5 }));
      trim.position.set(0, 0.48, 0.25);
      cart.add(cartBody, trim);
      cart.userData.coasterCurve = curve;
      cart.userData.coasterU = 0;
      animatedObjects.push(cart);
      g.add(cart);
      g.userData.coasterCart = cart;
    } else if (itemId === 'jardin_zen') {
      addBox(g, 7.0, 0.18, 6.6, 0xE2E8F0, 0, 0.09, 0);
      const pond = new THREE.Mesh(
        new THREE.CylinderGeometry(1.95, 2.05, 0.14, 20),
        smoothMat(0x06B6D4, { emissive: 0x0891B2, emissiveIntensity: 0.28, roughness: 0.15, metalness: 0.22 })
      );
      pond.scale.set(1.25, 1, 0.92);
      pond.position.set(0.3, 0.16, 0.4);
      g.add(pond);
      const bridgeRed = parseColorNum(customColor, 0xDC2626);
      for (let bi = -2; bi <= 2; bi++) {
        const yB = 0.36 + (1 - (bi * bi) / 5.5) * 0.45;
        addBox(g, 0.58, 0.12, 1.35, bridgeRed, 0.3 + bi * 0.52, yB, 0.4);
      }
      addCyl(g, 0.14, 0.16, 2.9, 10, bridgeRed, -1.8, 1.55, -2.1);
      addCyl(g, 0.14, 0.16, 2.9, 10, bridgeRed, 0.2, 1.55, -2.1);
      addBox(g, 2.95, 0.22, 0.30, 0x1E293B, -0.8, 3.05, -2.1);
      addBox(g, 2.55, 0.16, 0.22, bridgeRed, -0.8, 2.55, -2.1);
      addCyl(g, 0.18, 0.24, 0.95, 6, 0x94A3B8, -2.4, 0.65, 1.8);
      const lanGlow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), smoothMat(0xFEF08A, { emissive: 0xFACC15, emissiveIntensity: 0.5 }));
      lanGlow.position.set(-2.4, 1.25, 1.8);
      lanGlow.userData.isWindow = true;
      g.add(lanGlow);
      addCyl(g, 0.12, 0.18, 1.4, 8, 0x78350F, 2.4, 0.85, -1.9);
      const sak = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), smoothMat(secCol(0xF472B6), { roughness: 0.6 }));
      sak.scale.set(1.2, 0.78, 1.1);
      sak.position.set(2.4, 1.85, -1.9);
      sak.castShadow = true;
      g.add(sak);
    } else if (itemId === 'mini_golf') {
      // Mini-Golf Ludique animé : piste bordée bois, moulin rotatif, pont, bassin, joueur & balle animée
      addBox(g, 7.2, 0.18, 6.8, 0x22C55E, 0, 0.09, 0);
      // Piste verte sinueuse encadrée de bordures bois
      addBox(g, 5.2, 0.14, 1.8, 0x4ADE80, -0.3, 0.20, 1.35);
      addBox(g, 5.4, 0.24, 0.14, 0xB45309, -0.3, 0.25, 2.28);
      addBox(g, 5.4, 0.24, 0.14, 0xB45309, -0.3, 0.25, 0.42);
      // Green circulaire d'arrivée + trou noir + drapeau coloré
      const green = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.65, 0.16, 18), smoothMat(0x4ADE80, { roughness: 0.75 }));
      green.position.set(1.75, 0.20, 1.35);
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 12), smoothMat(0x0F172A));
      hole.position.set(2.05, 0.28, 1.35);
      addCyl(g, 0.03, 0.03, 1.95, 6, 0xF8FAFC, 2.05, 1.22, 1.35);
      addBox(g, 0.68, 0.38, 0.05, parseColorNum(customColor, 0xEF4444), 2.38, 1.98, 1.35);
      // Petit bassin turquoise & bunker de sable
      const lake = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.12, 0.12, 14), smoothMat(0x06B6D4, { emissive: 0x0891B2, emissiveIntensity: 0.25, roughness: 0.16 }));
      lake.position.set(-2.1, 0.16, -1.65);
      const bunker = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 0.12, 14), smoothMat(0xFDE68A, { roughness: 0.92 }));
      bunker.position.set(0.2, 0.16, -1.85);
      // Moulin à vent rouge & blanc aux pales rotatives
      const millCol = parseColorNum(customColor, 0xDC2626);
      const millTower = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.66, 1.85, 10), smoothMat(millCol, { roughness: 0.55 }));
      millTower.position.set(0.2, 1.12, 1.35);
      millTower.castShadow = true;
      const millRoof = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.65, 10), smoothMat(secCol(0x1E293B)));
      millRoof.position.set(0.2, 2.35, 1.35);
      const bladesGrp = new THREE.Group();
      bladesGrp.position.set(0.2, 1.78, 1.84);
      const bladeM = smoothMat(0xF8FAFC, { roughness: 0.45 });
      for (let bi = 0; bi < 4; bi++) {
        const bl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 0.05), bladeM);
        bl.position.set(Math.sin(bi * Math.PI / 2) * 0.55, Math.cos(bi * Math.PI / 2) * 0.55, 0);
        bl.rotation.z = -bi * Math.PI / 2;
        bladesGrp.add(bl);
      }
      bladesGrp.userData.windmillSpin = 1.65;
      animatedObjects.push(bladesGrp);
      // Arche ludique jaune + petit kiosque d'accueil
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.10, 8, 16, Math.PI), smoothMat(0xFACC15, { roughness: 0.4 }));
      arch.position.set(-1.35, 0.25, 1.35);
      arch.rotation.y = Math.PI / 2;
      addBox(g, 1.9, 1.35, 1.5, 0xFFFBEB, 2.15, 0.85, -1.85);
      const kRoof = new THREE.Mesh(new THREE.ConeGeometry(1.48, 0.78, 4), smoothMat(secCol(0x0F766E)));
      kRoof.position.set(2.15, 1.90, -1.85);
      kRoof.rotation.y = Math.PI / 4;
      // Joueur animé qui putte + balle blanche qui roule vers le trou
      const golfer = createMiniActivityPerson(0x2563EB, 0xE8B48A, 0.78);
      golfer.position.set(-2.35, 0.28, 1.75);
      golfer.rotation.y = Math.PI / 2;
      const putter = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.78, 6), smoothMat(0xCBD5E1, { metalness: 0.7 }));
      putter.position.set(0.02, -0.34, 0.18);
      putter.rotation.x = 0.35;
      if (golfer.userData.miniLimbs && golfer.userData.miniLimbs.rArm) golfer.userData.miniLimbs.rArm.add(putter);
      golfer.userData.sportPlayer = { mode: 'throw', speed: 2.2, phase: 0.4 };
      animatedObjects.push(golfer);
      const golfBall = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), smoothMat(0xFFFFFF, { emissive: 0xF8FAFC, emissiveIntensity: 0.35 }));
      golfBall.position.set(-2.0, 0.34, 1.35);
      golfBall.userData.golfArcBall = { x0: -2.05, z0: 1.35, x1: 2.02, z1: 1.35, baseY: 0.34, arcH: 0.22, speed: 0.52, phase: 0 };
      animatedObjects.push(golfBall);
      g.add(green, hole, lake, bunker, millTower, millRoof, bladesGrp, arch, kRoof, golfer, golfBall);
    } else if (itemId === 'observatoire') {
      addBox(g, 6.8, 0.24, 6.4, 0x334155, 0, 0.12, 0);
      const baseCol = parseColorNum(customColor, 0xF8FAFC);
      const cylBase = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.55, 2.8, 22), smoothMat(baseCol, { roughness: 0.45 }));
      cylBase.position.y = 1.62;
      cylBase.castShadow = true;
      const neonRing = new THREE.Mesh(new THREE.TorusGeometry(2.32, 0.09, 8, 28), smoothMat(secCol(0x38BDF8), { emissive: secCol(0x0EA5E9), emissiveIntensity: 0.7 }));
      neonRing.rotation.x = Math.PI / 2;
      neonRing.position.y = 3.02;
      neonRing.userData.isWindow = true;
      const domeGrp = new THREE.Group();
      domeGrp.position.y = 3.02;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(2.22, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), smoothMat(0xE2E8F0, { metalness: 0.35, roughness: 0.25 }));
      dome.castShadow = true;
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.8, 2.3), smoothMat(0x0F172A, { roughness: 0.5 }));
      slit.position.set(0, 1.05, 0.72);
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 2.4, 12), smoothMat(0xF59E0B, { metalness: 0.75, roughness: 0.22 }));
      scope.position.set(0, 1.45, 1.25);
      scope.rotation.x = 0.72;
      domeGrp.add(dome, slit, scope);
      domeGrp.userData.spinSpeed = 0.28;
      animatedObjects.push(domeGrp);
      g.add(cylBase, neonRing, domeGrp);
    } else if (itemId === 'collector_montgolfiere') {
      // Socle d'amarrage + Montgolfière Royale animée
      addCyl(g, 1.8, 2.0, 0.22, 0xD97706, 0, 0.11, 0, 18);
      const floatGrp = new THREE.Group();
      floatGrp.position.y = 4.6;
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.95), smoothMat(0x92400E, { roughness: 0.8 }));
      basket.position.y = -2.25;
      basket.castShadow = true;
      const burner = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 0.9 }));
      burner.position.y = -1.55;
      const colMain = parseColorNum(customColor, 0xEC4899);
      const colGold = secCol(0xF59E0B);
      const balloon = new THREE.Mesh(new THREE.SphereGeometry(1.95, 22, 18), smoothMat(colMain, { roughness: 0.42 }));
      balloon.scale.set(1, 1.18, 1);
      balloon.position.y = 0.55;
      balloon.castShadow = true;
      const belt = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.14, 10, 26), smoothMat(colGold, { roughness: 0.3, metalness: 0.4 }));
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 0.55;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.65, 10), smoothMat(0xFBBF24, { metalness: 0.6, roughness: 0.25 }));
      crown.position.y = 2.95;
      floatGrp.add(basket, burner, balloon, belt, crown);
      floatGrp.userData.bobBaseY = 4.6;
      floatGrp.userData.spinSpeed = 0.22;
      floatGrp.userData._fromPlacement = true;
      animatedObjects.push(floatGrp);
      g.add(floatGrp);
    } else if (itemId === 'collector_foodtruck') {
      // Terrasse bois + Food-Truck Gourmet coloré + auvent rayé
      addBox(g, 5.2, 0.16, 3.8, 0xB45309, 0, 0.08, 0);
      const bodyCol = parseColorNum(customColor, 0x10B981);
      const trimCol = secCol(0xF59E0B);
      addBox(g, 3.6, 1.85, 1.75, bodyCol, -0.2, 1.25, -0.35);
      addBox(g, 1.0, 1.35, 1.65, 0xF8FAFC, 2.0, 1.0, -0.35);
      addBox(g, 1.8, 0.72, 0.12, 0xFEF3C7, -0.2, 1.4, 0.54);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.85), smoothMat(trimCol, { roughness: 0.5 }));
      awning.position.set(-0.2, 2.02, 0.88);
      awning.rotation.x = 0.35;
      g.add(awning);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.45, 0.18), new THREE.MeshStandardMaterial({ color: 0xFDE047, emissive: 0xF59E0B, emissiveIntensity: 0.55 }));
      sign.position.set(-0.2, 2.42, -0.35);
      g.add(sign);
      [-1.1, 1.5].forEach(wx => {
        [-1.18, 0.48].forEach(wz => {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 14), smoothMat(0x1E293B, { roughness: 0.85 }));
          wh.rotation.x = Math.PI / 2;
          wh.position.set(wx, 0.42, wz);
          g.add(wh);
        });
      });
    } else if (itemId === 'collector_phare') {
      // Rocher + Tour rayée rouge & blanc + Lanterne rotative
      addCyl(g, 1.85, 2.25, 0.45, 0x64748B, 0, 0.22, 0, 10);
      const stripeCol = parseColorNum(customColor, 0xEF4444);
      addCyl(g, 0.92, 1.18, 1.4, 0xF8FAFC, 0, 1.15, 0, 16);
      addCyl(g, 0.76, 0.92, 1.35, stripeCol, 0, 2.52, 0, 16);
      addCyl(g, 0.62, 0.76, 1.35, 0xF8FAFC, 0, 3.87, 0, 16);
      addCyl(g, 0.88, 0.88, 0.18, 0x1E293B, 0, 4.62, 0, 16);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.86, 0.85, 16), smoothMat(stripeCol, { roughness: 0.4 }));
      roof.position.y = 5.85;
      g.add(roof);
      const lampGrp = new THREE.Group();
      lampGrp.position.y = 5.05;
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.65, 14), new THREE.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0xFACC15, emissiveIntensity: 1.0 }));
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xFEF08A, transparent: true, opacity: 0.28, depthWrite: false });
      const beam1 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 5.2, 14, 1, true), beamMat);
      beam1.rotation.z = Math.PI / 2;
      beam1.position.x = 2.8;
      const beam2 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 5.2, 14, 1, true), beamMat);
      beam2.rotation.z = -Math.PI / 2;
      beam2.position.x = -2.8;
      lampGrp.add(bulb, beam1, beam2);
      lampGrp.userData.spinSpeed = 1.35;
      lampGrp.userData._fromPlacement = true;
      animatedObjects.push(lampGrp);
      g.add(lampGrp);
    }

    return g;
  }

  // ==========================================================================
  // 8. MODÈLES 3D DES 5 TROPHÉES GRATUITS ÉVOLUTIFS
  // ==========================================================================

  function buildTrophyMeshes() {
    Object.values(trophyGroups).forEach(g => scene.remove(g));
    trophyGroups = {};

    const trophies = getTrophiesStatus();
    trophies.forEach(tr => {
      const g = new THREE.Group();
      g.position.set(tr.x, tr.y, tr.z);
      g.userData.trophyId = tr.id;

      // Socle gravé toujours visible (même si niveau 0, pour montrer l'emplacement)
      const socleColor = tr.level === 3 ? 0xF59E0B : (tr.level === 2 ? 0xCBD5E1 : (tr.level === 1 ? 0xB45309 : 0x334155));
      addCyl(g, 2.1, 2.5, 0.45, 8, socleColor, 0, 0.22, 0, { metalness: 0.35, roughness: 0.4 });

      if (tr.level === 0) {
        // Petit anneau discret d'attente
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1.4, 0.08, 6, 16),
          mat(0x64748B, { transparent: true, opacity: 0.5 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.5;
        g.add(ring);
      } else if (tr.id === 'phare') {
        const h = tr.level === 1 ? 4.2 : (tr.level === 2 ? 6.2 : 8.5);
        addCyl(g, 0.75, 1.3, h, 10, 0xF8FAFC, 0, 0.45 + h / 2, 0);
        if (tr.level >= 2) {
          addCyl(g, 0.96, 1.12, h * 0.28, 10, 0xEF4444, 0, 0.45 + h * 0.52, 0);
        }
        const topY = 0.45 + h;
        addCyl(g, 0.85, 0.85, 1.1, 8, 0xFEF08A, 0, topY + 0.55, 0, { emissive: 0xFACC15, emissiveIntensity: tr.level >= 2 ? 0.9 : 0.35 });
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.2, 8), mat(0xDC2626));
        roof.position.y = topY + 1.65;
        g.add(roof);
        if (tr.level === 3) {
          const beamGroup = new THREE.Group();
          beamGroup.position.y = topY + 0.55;
          const beam = new THREE.Mesh(
            new THREE.ConeGeometry(1.6, 11, 8),
            mat(0xFEF08A, { emissive: 0xFACC15, emissiveIntensity: 0.8, transparent: true, opacity: 0.26, castShadow: false })
          );
          beam.rotation.z = -Math.PI / 2;
          beam.position.x = 5.5;
          beamGroup.add(beam);
          beamGroup.userData.spinSpeed = 0.9;
          animatedObjects.push(beamGroup);
          g.add(beamGroup);
        }
      } else if (tr.id === 'obelisque') {
        const h = tr.level === 1 ? 3.5 : (tr.level === 2 ? 5.6 : 7.6);
        const col = tr.level === 1 ? 0x3B82F6 : (tr.level === 2 ? 0xE2E8F0 : 0xF8FAFC);
        addCyl(g, 0.55, 1.05, h, 4, col, 0, 0.45 + h / 2, 0, { metalness: 0.25, roughness: 0.35 });
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.2, 4), mat(tr.level === 3 ? 0xFACC15 : 0x38BDF8, { emissive: 0x2563EB, emissiveIntensity: 0.5 }));
        tip.position.y = 0.45 + h + 0.6;
        g.add(tip);
        if (tr.level === 3) {
          const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), mat(0x38BDF8, { emissive: 0x38BDF8, emissiveIntensity: 0.95 }));
          crystal.position.y = 0.45 + h + 2.2;
          crystal.userData.bobBaseY = crystal.position.y;
          crystal.userData.spinSpeed = 1.4;
          animatedObjects.push(crystal);
          g.add(crystal);
        }
      } else if (tr.id === 'monolithe') {
        const sc = tr.level === 1 ? 0.95 : (tr.level === 2 ? 1.35 : 1.75);
        const prism = new THREE.Mesh(
          new THREE.OctahedronGeometry(1.1 * sc, 0),
          mat(0xF59E0B, { emissive: 0xD97706, emissiveIntensity: 0.45 + tr.level * 0.2, metalness: 0.45, roughness: 0.2 })
        );
        prism.scale.set(0.75, 1.7, 0.75);
        prism.position.y = tr.level === 1 ? 2.1 : 3.4;
        prism.userData.spinSpeed = 0.7 + tr.level * 0.3;
        if (tr.level >= 2) prism.userData.bobBaseY = prism.position.y;
        animatedObjects.push(prism);
        g.add(prism);
        if (tr.level === 3) {
          const orbRing = new THREE.Mesh(
            new THREE.TorusGeometry(2.3, 0.12, 8, 24),
            mat(0xFDE047, { emissive: 0xFACC15, emissiveIntensity: 0.9 })
          );
          orbRing.position.y = 3.4;
          orbRing.rotation.x = 1.1;
          orbRing.userData.spinSpeed = 1.3;
          animatedObjects.push(orbRing);
          g.add(orbRing);
        }
      } else if (tr.id === 'fontaine') {
        addCyl(g, 1.7, 1.9, 0.7, 12, 0xE2E8F0, 0, 0.7, 0);
        addCyl(g, 1.45, 1.45, 0.75, 12, 0x06B6D4, 0, 0.72, 0, { emissive: 0x0891B2, emissiveIntensity: tr.level >= 3 ? 0.8 : 0.3 });
        if (tr.level >= 2) {
          addCyl(g, 0.25, 0.35, 1.8, 8, 0xCBD5E1, 0, 1.6, 0);
          const jet = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), mat(0x7DD3FC, { emissive: 0x38BDF8, emissiveIntensity: 0.75, transparent: true, opacity: 0.85 }));
          jet.position.y = 2.85;
          jet.userData.bobBaseY = 2.85;
          jet.userData.spinSpeed = 2.2;
          animatedObjects.push(jet);
          g.add(jet);
        }
      } else if (tr.id === 'arche') {
        const stoneCol = 0xE2E8F0;
        const accentCol = tr.level === 3 ? 0xFACC15 : (tr.level === 2 ? 0xA78BFA : 0x38BDF8);
        const goldM = smoothMat(0xF59E0B, { metalness: 0.72, roughness: 0.24, emissive: 0xD97706, emissiveIntensity: 0.18 });
        addBox(g, 6.2, 0.22, 2.6, 0xCBD5E1, 0, 0.11, 0, { roughness: 0.78 });
        addBox(g, 5.4, 0.22, 2.0, 0xE2E8F0, 0, 0.32, 0, { roughness: 0.75 });
        [-1.95, 1.95].forEach(px => {
          addBox(g, 0.95, 0.36, 0.95, 0xCBD5E1, px, 0.60, 0, { roughness: 0.7 });
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 3.2, 12), smoothMat(stoneCol, { roughness: 0.45 }));
          col.position.set(px, 2.38, 0);
          col.castShadow = true;
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.36, 0.32, 12), goldM);
          cap.position.set(px, 4.10, 0);
          const upLight = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), smoothMat(0xFEF08A, { emissive: 0xFACC15, emissiveIntensity: 0.6 }));
          upLight.position.set(px, 0.50, 0.58);
          nightLights.push(upLight);
          g.add(col, cap, upLight);
        });
        const vault = new THREE.Mesh(
          new THREE.TorusGeometry(1.95, 0.32, 10, 22, Math.PI),
          smoothMat(accentCol, { roughness: 0.32, metalness: 0.25, emissive: accentCol, emissiveIntensity: 0.22 })
        );
        vault.position.set(0, 4.15, 0);
        vault.castShadow = true;
        g.add(vault);
        addBox(g, 4.9, 0.62, 0.72, 0x1E293B, 0, 6.28, 0, { roughness: 0.45 });
        addBox(g, 5.2, 0.14, 0.86, 0xF59E0B, 0, 6.64, 0, { metalness: 0.65, roughness: 0.25 });
        const starCount = Math.min(5, Math.max(1, tr.value));
        for (let s = 0; s < starCount; s++) {
          const sx = -((starCount - 1) * 0.85) / 2 + s * 0.85;
          const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mat(0xFDE047, { emissive: 0xFACC15, emissiveIntensity: 1.0 }));
          star.position.set(sx, 7.25, 0);
          star.userData.spinSpeed = 1.8;
          star.userData.bobBaseY = 7.25;
          animatedObjects.push(star);
          g.add(star);
        }
      } else if (tr.id === 'transmission') {
        const statueCol = tr.level === 3 ? 0xF5D06B : (tr.level === 2 ? 0xE2E8F0 : 0xB87333);
        const statueMet = tr.level === 3 ? 0.78 : (tr.level === 2 ? 0.55 : 0.62);
        const statueRough = tr.level === 3 ? 0.24 : (tr.level === 2 ? 0.32 : 0.38);
        const statueM = smoothMat(statueCol, { metalness: statueMet, roughness: statueRough });
        const robeM = smoothMat(tr.level === 3 ? 0xEAB308 : (tr.level === 2 ? 0xCBD5E1 : 0x92400E), { metalness: statueMet * 0.8, roughness: statueRough + 0.08 });
        const stoneM = smoothMat(0xE2E8F0, { roughness: 0.68 });
        const goldM = smoothMat(0xFACC15, { emissive: 0xF59E0B, emissiveIntensity: tr.level === 3 ? 1.15 : (tr.level === 2 ? 0.75 : 0.45), metalness: 0.75, roughness: 0.18 });

        addCyl(g, 1.85, 2.05, 0.34, 12, 0xE2E8F0, 0, 0.62, 0, { roughness: 0.65 });
        addCyl(g, 1.55, 1.72, 0.36, 12, 0xF8FAFC, 0, 0.96, 0, { roughness: 0.55 });
        const baseY = 1.14;

        // Silhouette 1 : L'Aîné (à gauche, incliné vers l'enfant, tenant sa canne)
        const elder = new THREE.Group();
        elder.position.set(-0.62, baseY, 0);
        const eSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 1.55, 12), robeM);
        eSkirt.position.y = 0.78; eSkirt.castShadow = true; elder.add(eSkirt);
        const eTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.92, 12), statueM);
        eTorso.position.set(0.08, 1.92, 0); eTorso.rotation.z = -0.18; eTorso.castShadow = true; elder.add(eTorso);
        const eShoulders = new THREE.Mesh(new THREE.SphereGeometry(0.30, 12, 10), robeM);
        eShoulders.scale.set(1.15, 0.65, 0.9); eShoulders.position.set(0.14, 2.34, 0); elder.add(eShoulders);
        const eHead = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), statueM);
        eHead.position.set(0.22, 2.74, 0); eHead.castShadow = true; elder.add(eHead);
        const eBun = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), statueM);
        eBun.position.set(0.01, 2.82, 0); elder.add(eBun);
        const eArmGive = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.88, 10), statueM);
        eArmGive.position.set(0.46, 2.02, 0.14); eArmGive.rotation.z = 1.05; eArmGive.rotation.y = -0.18; elder.add(eArmGive);
        const eArmCane = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.80, 10), statueM);
        eArmCane.position.set(-0.22, 1.92, 0.12); eArmCane.rotation.z = -0.45; elder.add(eArmCane);
        const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 1.65, 8), smoothMat(0x78350F, { metalness: 0.4, roughness: 0.5 }));
        cane.position.set(-0.44, 0.82, 0.16); elder.add(cane);
        g.add(elder);

        // Silhouette 2 : L'Enfant (à droite, mains tendues pour recevoir l'offrande)
        const child = new THREE.Group();
        child.position.set(0.66, baseY, 0.04);
        const cLegs = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.82, 12), robeM);
        cLegs.position.y = 0.41; cLegs.castShadow = true; child.add(cLegs);
        const cTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.20, 0.62, 12), statueM);
        cTorso.position.set(-0.04, 1.08, 0); cTorso.rotation.z = 0.10; cTorso.castShadow = true; child.add(cTorso);
        const cHead = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), statueM);
        cHead.position.set(-0.09, 1.58, 0); cHead.castShadow = true; child.add(cHead);
        [-0.12, 0.12].forEach(az => {
          const cArm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.66, 8), statueM);
          cArm.position.set(-0.34, 1.38, az); cArm.rotation.z = -1.08; child.add(cArm);
        });
        g.add(child);

        // Graine / flamme dorée lumineuse transmise de main à main
        const giftGroup = new THREE.Group();
        giftGroup.position.set(0.06, baseY + 1.72, 0.10);
        const seedCore = new THREE.Mesh(new THREE.OctahedronGeometry(tr.level === 3 ? 0.24 : 0.18, 1), goldM);
        seedCore.scale.set(0.85, 1.35, 0.85); giftGroup.add(seedCore);
        if (tr.level >= 2) {
          const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 8, 22), smoothMat(0xFDE047, { emissive: 0xFACC15, emissiveIntensity: 0.9 }));
          innerRing.rotation.x = 0.7; giftGroup.add(innerRing);
        }
        giftGroup.userData.bobBaseY = baseY + 1.72;
        giftGroup.userData.spinSpeed = 1.15;
        animatedObjects.push(giftGroup);
        g.add(giftGroup);

        if (tr.level >= 2) {
          const haloArc = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.08, 8, 28, Math.PI), tr.level === 3 ? goldM : stoneM);
          haloArc.position.set(0, baseY + 1.55, -0.32); g.add(haloArc);
        }
        if (tr.level === 3) {
          const crownHalo = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.05, 8, 32), smoothMat(0xFEF08A, { emissive: 0xFACC15, emissiveIntensity: 1.0, transparent: true, opacity: 0.82 }));
          crownHalo.position.set(0, baseY + 3.35, 0); crownHalo.rotation.x = Math.PI / 2;
          crownHalo.userData.spinSpeed = 0.8; animatedObjects.push(crownHalo); g.add(crownHalo);
          [-1.35, 1.35].forEach(lx => {
            const spot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), smoothMat(0xFEF08A, { emissive: 0xFACC15, emissiveIntensity: 0.85 }));
            spot.position.set(lx, baseY + 0.08, 0.95); nightLights.push(spot); g.add(spot);
          });
        }
      }

      const plaqueTex = createSignCanvasTexture(tr.name, `${tr.level > 0 ? tr.levelName + ' · ' : 'À débloquer · '}${tr.envelopeLabel}`, tr.level === 3 ? '#FACC15' : (tr.level === 2 ? '#E2E8F0' : (tr.level === 1 ? '#FB923C' : '#94A3B8')), '#0F172A');
      if (plaqueTex) {
        const isArch = tr.id === 'arche' && tr.level > 0;
        const pW = isArch ? 4.4 : 3.2;
        const pH = isArch ? 0.56 : 0.85;
        const plaqueM = new THREE.MeshBasicMaterial({ map: plaqueTex });
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(pW, pH), plaqueM);
        if (isArch) {
          plaque.position.set(0, 6.28, 0.39);
          const plaqueBack = plaque.clone();
          plaqueBack.rotation.y = Math.PI;
          plaqueBack.position.z = -0.39;
          g.add(plaqueBack);
        } else {
          const stand = new THREE.Mesh(new THREE.BoxGeometry(pW + 0.16, pH + 0.14, 0.12), smoothMat(0xF59E0B, { metalness: 0.6, roughness: 0.3 }));
          stand.position.set(0, 0.72, 2.38);
          stand.rotation.x = -0.36;
          plaque.position.set(0, 0.74, 2.46);
          plaque.rotation.x = -0.36;
          g.add(stand);
        }
        g.add(plaque);
      }

      g.traverse(ch => { if (ch.isMesh) ch.userData.trophyId = tr.id; });
      scene.add(g);
      trophyGroups[tr.id] = g;
    });
  }

  function createSignCanvasTexture(line1, line2, accentCss = '#FACC15', bgCss = '#0F172A') {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 148;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bgCss;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, c.width - 12, c.height - 12);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(line1 || '').slice(0, 28), c.width / 2, line2 ? 52 : 74);
    if (line2) {
      ctx.fillStyle = accentCss;
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(String(line2).slice(0, 38), c.width / 2, 102);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function rebuildBayBillboard() {
    if (!scene) return;
    if (bayBillboardGroup) scene.remove(bayBillboardGroup);
    bayBillboardGroup = new THREE.Group();
    const prenom = (typeof state !== 'undefined' && state && state.meta && (state.meta.prenom || state.meta.profilNom))
      ? String(state.meta.prenom || state.meta.profilNom).split(' ')[0]
      : 'PatriFlow';
    const citySt = getCityStats();
    const unlockedTrophies = getTrophiesStatus().filter(t => t.level > 0).length;
    const tex = createSignCanvasTexture(
      `BAIE DE ${prenom.toUpperCase()}`,
      `Niv.${citySt.rank.level} ${citySt.rank.title} · ${unlockedTrophies}/${TROPHY_DEFS.length} Trophées`,
      '#38BDF8',
      '#0F172A'
    );
    bayBillboardGroup.position.set(-22.5, 0.25, 13.6);
    bayBillboardGroup.rotation.y = 0.28;
    [-2.0, 2.0].forEach(px => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.2, 8), smoothMat(0x94A3B8, { metalness: 0.6 }));
      post.position.set(px, 1.6, 0);
      bayBillboardGroup.add(post);
    });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.85, 0.24), smoothMat(0xF59E0B, { metalness: 0.65, roughness: 0.25 }));
    frame.position.set(0, 3.3, 0);
    bayBillboardGroup.add(frame);
    if (tex) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(5.25, 1.55), new THREE.MeshBasicMaterial({ map: tex }));
      face.position.set(0, 3.3, 0.13);
      const back = face.clone();
      back.rotation.y = Math.PI;
      back.position.z = -0.13;
      bayBillboardGroup.add(face, back);
    }
    scene.add(bayBillboardGroup);
  }

  // ==========================================================================
  // 9. PARCELLES CLIQUABLES & RECONSTRUCTION DES BIENS POSÉS
  // ==========================================================================

  function createForSaleSign(ext) {
    const g = new THREE.Group();
    g.position.set(ext.signPos[0], ext.signPos[1], ext.signPos[2]);
    g.userData.extId = ext.id;

    // Socle sablonneux / panneau 3D « À VENDRE »
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 0.4, 14), smoothMat(0xFDE68A, { roughness: 0.9, transparent: true, opacity: 0.85 }));
    base.position.y = -0.35;
    g.add(base);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.6, 10), smoothMat(0x92400E, { roughness: 0.8 }));
    post.position.y = 1.6;
    post.castShadow = true;
    g.add(post);

    // Panneau horizontal + bordure dorée lumineuse
    const board = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.1, 0.28), smoothMat(0xF59E0B, { emissive: 0xD97706, emissiveIntensity: 0.35, roughness: 0.35 }));
    board.position.set(0, 3.5, 0);
    board.castShadow = true;
    g.add(board);

    const shortName = String(ext.name || 'Terrain').split('—').pop().trim();
    const signTex = createSignCanvasTexture(`À VENDRE · ${shortName}`, formatPE(ext.price), '#34D399', '#0F172A');
    const inner = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.55, 0.30), smoothMat(0x0F172A, { roughness: 0.4 }));
    inner.position.set(0, 3.5, 0);
    g.add(inner);
    if (signTex) {
      const fPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.95, 1.48), new THREE.MeshBasicMaterial({ map: signTex }));
      fPlane.position.set(0, 3.5, 0.17);
      const bPlane = fPlane.clone();
      bPlane.rotation.y = Math.PI;
      bPlane.position.z = -0.17;
      g.add(fPlane, bPlane);
    }

    // Flèche/diamant flottant au-dessus du panneau pour attirer l'œil
    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.68, 0),
      smoothMat(0x34D399, { emissive: 0x10B981, emissiveIntensity: 0.85 })
    );
    beacon.position.set(0, 5.4, 0);
    beacon.userData.bobBaseY = 5.4;
    beacon.userData.spinSpeed = 1.4;
    beacon.userData._fromExt = true;
    animatedObjects.push(beacon);
    g.add(beacon);

    g.traverse(child => {
      if (child.isMesh) child.userData.extId = ext.id;
    });
    return g;
  }

  function rebuildTerrainExtensions() {
    if (!scene) return;
    if (extensionsGroup) scene.remove(extensionsGroup);
    extensionsGroup = new THREE.Group();
    extensionsGroup.name = 'terrain_extensions';
    extSignMeshes = {};
    animatedObjects = animatedObjects.filter(obj => !obj.userData._fromExt);

    // 1. EXTENSION OUEST (Quartier Résidentiel)
    if (isZoneUnlocked('ext_west')) {
      // Plage, promenade, terrain herbeux et prolongement de la boucle routière
      addBox(extensionsGroup, 22, 0.5, 11, 0xFDE68A, -40, -0.15, 14.5, { roughness: 0.92 });
      addBox(extensionsGroup, 22, 0.35, 3.2, 0xE2E8F0, -40, 0.08, 12.2, { roughness: 0.85 });
      const westGrass = addBox(extensionsGroup, 22, 1.2, 27, 0x4ADE80, -40, -0.4, -2.5, { roughness: 0.88 });
      westGrass.userData.isGrass = true;
      // Prolongement des avenues Sud, Nord & Rue Extrême-Ouest
      const rc = 0x334155;
      addBox(extensionsGroup, 25, 0.08, 3.4, rc, -37.5, 0.22, 9.4, { castShadow: false });
      addBox(extensionsGroup, 25, 0.08, 3.4, rc, -37.5, 0.22, -12.6, { castShadow: false });
      addBox(extensionsGroup, 3.4, 0.08, 25.4, rc, -49.5, 0.22, -1.6, { castShadow: false });
      for (let x = -47; x <= -27; x += 4.5) {
        addBox(extensionsGroup, 1.8, 0.02, 0.16, 0xF8FAFC, x, 0.27, 9.4, { castShadow: false });
        addBox(extensionsGroup, 1.8, 0.02, 0.16, 0xF8FAFC, x, 0.27, -12.6, { castShadow: false });
      }
      [[-34, 0.2, 12.8, 1.0], [-44, 0.2, 12.8, 1.1], [-49.5, 0.2, 12.6, 0.95]].forEach(([x, y, z, s]) => {
        extensionsGroup.add(createPalmTree(x, y, z, s));
      });
      extensionsGroup.add(createStreetLamp(-34, 0.22, 11.4));
      extensionsGroup.add(createStreetLamp(-44, 0.22, 11.4));
    } else {
      const signW = createForSaleSign(TERRAIN_EXTENSIONS.find(e => e.id === 'ext_west'));
      extensionsGroup.add(signW);
      extSignMeshes.ext_west = signW;
    }

    // 2. EXTENSION NORD (Terrasses des Hauteurs)
    if (isZoneUnlocked('ext_north')) {
      const northHill = addBox(extensionsGroup, 58, 3.6, 13.5, 0x22C55E, 0, 0.80, -35.8, { roughness: 0.9 });
      northHill.userData.isGrass = true;
      // Allée panoramique & pins arrondis
      addBox(extensionsGroup, 48, 0.08, 2.4, 0xCBD5E1, 0, 2.58, -28.0, { castShadow: false });
      [[-25, 2.5, -39, 1.2], [-10, 2.5, -40.5, 1.3], [10, 2.5, -40.5, 1.25], [25, 2.5, -39, 1.15]].forEach(([x, y, z, s]) => {
        extensionsGroup.add(createPineTree(x, y, z, s));
      });
    } else {
      const northPreviewWater = new THREE.Mesh(
        new THREE.PlaneGeometry(59.5, 15.0),
        smoothMat(0x67E8F9, { emissive: 0x22D3EE, emissiveIntensity: 0.25, transparent: true, opacity: 0.42, roughness: 0.2 })
      );
      northPreviewWater.rotation.x = -Math.PI / 2;
      northPreviewWater.position.set(0, -0.44, -35.8);
      northPreviewWater.userData.extId = 'ext_north';
      extensionsGroup.add(northPreviewWater);
      const signN = createForSaleSign(TERRAIN_EXTENSIONS.find(e => e.id === 'ext_north'));
      extensionsGroup.add(signN);
      extSignMeshes.ext_north = signN;
    }

    // 3. EXTENSION SUD-EST (L'Île Privée + Pont courbé + Quai Yacht 2)
    if (isZoneUnlocked('ext_island')) {
      // Plage dorée & plateau verdoyant de l'Île Privée
      addBox(extensionsGroup, 26, 0.65, 22, 0xFDE68A, 45, 0.0, 30.5, { roughness: 0.92 });
      const islandGrass = addBox(extensionsGroup, 22.5, 1.9, 18.5, 0x34D399, 45, 0.15, 30.0, { roughness: 0.88 });
      islandGrass.userData.isGrass = true;
      // Pont courbé reliant le Cap Privé (z=12) à l'Île Privée (z=21)
      const bridgeWood = 0xB45309;
      for (let i = 0; i <= 8; i++) {
        const f = i / 8;
        const bz = 12.2 + f * 9.0;
        const by = 1.05 + Math.sin(f * Math.PI) * 1.15;
        const plank = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.28, 1.3), smoothMat(bridgeWood, { roughness: 0.78 }));
        plank.position.set(40.0, by, bz);
        plank.castShadow = true;
        plank.receiveShadow = true;
        extensionsGroup.add(plank);
        // Garde-corps latéraux
        [-2.05, 2.05].forEach(rx => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.95, 8), smoothMat(0xF8FAFC));
          post.position.set(40.0 + rx, by + 0.48, bz);
          extensionsGroup.add(post);
        });
      }
      // Quai privé pour le 2e Yacht
      addBox(extensionsGroup, 10.5, 0.35, 2.2, 0x92400E, 35.0, 0.04, 34.5);
      // Ponton Privé supplémentaire de l'Île (place bateau water_i1)
      addBox(extensionsGroup, 2.4, 0.32, 4.2, 0xB45309, 46.0, 0.04, 41.2);
      addBox(extensionsGroup, 8.2, 0.30, 1.6, 0xB45309, 49.5, 0.02, 39.4);
      addCyl(extensionsGroup, 0.16, 0.18, 0.72, 6, 0xF8FAFC, 46.0, 0.42, 43.2);
      addCyl(extensionsGroup, 0.16, 0.18, 0.72, 6, 0xF8FAFC, 53.2, 0.42, 39.6);
      // Palmiers & rochers autour de l'île
      [[35.5, 1.0, 22.0, 1.1], [54.5, 1.0, 23.5, 1.15], [55.0, 1.0, 38.0, 1.0], [45.0, 1.0, 39.2, 1.05]].forEach(([x, y, z, s]) => {
        extensionsGroup.add(createPalmTree(x, y, z, s));
      });
      [[57.5, -0.1, 26, 2.3], [56.5, -0.1, 39, 2.1], [32.5, -0.2, 24, 1.8]].forEach(([rx, ry, rz, rs]) => {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 1), smoothMat(0x64748B, { roughness: 0.9 }));
        rock.position.set(rx, ry, rz);
        rock.scale.set(1.2, 0.65, 1.1);
        extensionsGroup.add(rock);
      });
    } else {
      const signI = createForSaleSign(TERRAIN_EXTENSIONS.find(e => e.id === 'ext_island'));
      extensionsGroup.add(signI);
      extSignMeshes.ext_island = signI;
    }

    // 4. EXTENSION NORD-OUEST — GRAND CIRCUIT AUTOMOBILE (F1 & DRIFT + 4 STANDS PADDOCK)
    if (isZoneUnlocked('ext_circuit')) {
      const V8 = window.PatriFlowVisualsV8 || null;
      const cPbr = (kind, rx, ry, extra) => {
        const pk = V8 && V8.getPBRSet ? V8.getPBRSet(kind, renderer, rx, ry) : null;
        return pk ? Object.assign({ map: pk.map, normalMap: pk.normalMap, normalScale: pk.normalScale, roughnessMap: pk.roughnessMap, flatShading: false }, extra || {}) : (extra || {});
      };

      const circLand = addBox(extensionsGroup, 56, 1.2, 42, 0x22C55E, -64, -0.4, -35, cPbr('grass_rich', 8, 6, { roughness: 0.88 }));
      circLand.userData.isGrass = true;

      // Bretelle routière d'accès reliant le Circuit à l'Avenue Nord (fonctionne même sans Extension Ouest)
      addBox(extensionsGroup, 26, 0.12, 3.8, 0x334155, -37, 0.22, -12.6, { castShadow: false });
      addBox(extensionsGroup, 4.4, 0.12, 10.5, 0x334155, -42, 0.22, -16.8, { castShadow: false });

      // Esplanade Paddock (4 stands véhicules terrestres car_c1..c4)
      addBox(extensionsGroup, 38, 0.08, 6.8, 0x475569, -62.5, 0.22, -27.2, { castShadow: false });
      [-76, -67, -58, -49].forEach(sx => {
        addBox(extensionsGroup, 4.8, 0.03, 0.16, 0xFACC15, sx, 0.27, -25.6, { castShadow: false });
        addBox(extensionsGroup, 4.8, 0.03, 0.16, 0xFACC15, sx, 0.27, -28.8, { castShadow: false });
        addBox(extensionsGroup, 5.2, 0.16, 2.2, 0x1E293B, sx, 2.35, -30.2);
        addBox(extensionsGroup, 5.2, 0.14, 0.22, 0xEF4444, sx, 2.42, -29.15);
        addCyl(extensionsGroup, 0.09, 0.10, 2.2, 6, 0xCBD5E1, sx - 2.3, 1.25, -31.1);
        addCyl(extensionsGroup, 0.09, 0.10, 2.2, 6, 0xCBD5E1, sx + 2.3, 1.25, -31.1);
      });

      // Tracé Grand Prix fermé (piste asphaltée 6.3 m + vibreurs rouge/blanc)
      const gpPts = [
        new THREE.Vector3(-44, 0.28, -20),
        new THREE.Vector3(-64, 0.28, -20),
        new THREE.Vector3(-82, 0.28, -20),
        new THREE.Vector3(-87, 0.28, -26),
        new THREE.Vector3(-87, 0.28, -45),
        new THREE.Vector3(-81, 0.28, -51),
        new THREE.Vector3(-60, 0.28, -51),
        new THREE.Vector3(-53, 0.28, -47),
        new THREE.Vector3(-52, 0.28, -39),
        new THREE.Vector3(-43, 0.28, -38),
        new THREE.Vector3(-40, 0.28, -30),
        new THREE.Vector3(-40, 0.28, -23)
      ];
      const gpCurve = new THREE.CatmullRomCurve3(gpPts, true, 'catmullrom', 0.42);
      const trackSamples = 110;
      const halfW = 3.15;
      const curbW = 0.65;

      const tPos = [], tUvs = [], tIdx = [];
      for (let i = 0; i <= trackSamples; i++) {
        const u = i / trackSamples;
        const p = gpCurve.getPointAt(u % 1);
        const tan = gpCurve.getTangentAt(u % 1).normalize();
        const nx = -tan.z, nz = tan.x;
        tPos.push(p.x - nx * halfW, 0.28, p.z - nz * halfW);
        tPos.push(p.x + nx * halfW, 0.28, p.z + nz * halfW);
        tUvs.push(0, u * 30, 1, u * 30);
        if (i < trackSamples) {
          const b = i * 2;
          tIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
      const trackGeo = new THREE.BufferGeometry();
      trackGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
      trackGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUvs, 2));
      trackGeo.setIndex(tIdx);
      trackGeo.computeVertexNormals();
      const trackMesh = new THREE.Mesh(trackGeo, mat(0x1E293B, { roughness: 0.78, metalness: 0.08, flatShading: false, side: THREE.DoubleSide }));
      trackMesh.receiveShadow = true;
      extensionsGroup.add(trackMesh);

      const curbGeo = new THREE.BoxGeometry(curbW, 0.09, 1.35);
      const redMat = smoothMat(0xEF4444, { roughness: 0.55 });
      const whtMat = smoothMat(0xF8FAFC, { roughness: 0.55 });
      const curbRedList = [], curbWhtList = [], dashList = [];
      for (let i = 0; i < 84; i++) {
        const u = i / 84;
        const p = gpCurve.getPointAt(u);
        const tan = gpCurve.getTangentAt(u).normalize();
        const nx = -tan.z, nz = tan.x;
        const ang = Math.atan2(tan.x, tan.z);
        const targetArr = (i % 2 === 0) ? curbRedList : curbWhtList;
        targetArr.push([p.x - nx * (halfW + curbW * 0.45), 0.29, p.z - nz * (halfW + curbW * 0.45), ang]);
        targetArr.push([p.x + nx * (halfW + curbW * 0.45), 0.29, p.z + nz * (halfW + curbW * 0.45), ang]);
        if (i % 2 === 0) dashList.push([p.x, 0.30, p.z, ang]);
      }
      const buildInst = (geo, mtrl, coords) => {
        const im = new THREE.InstancedMesh(geo, mtrl, coords.length);
        const dm = new THREE.Object3D();
        coords.forEach(([x, y, z, ry], idx) => {
          dm.position.set(x, y, z);
          dm.rotation.set(0, ry, 0);
          dm.updateMatrix();
          im.setMatrixAt(idx, dm.matrix);
        });
        im.instanceMatrix.needsUpdate = true;
        extensionsGroup.add(im);
      };
      buildInst(curbGeo, redMat, curbRedList);
      buildInst(curbGeo, whtMat, curbWhtList);
      buildInst(new THREE.BoxGeometry(0.16, 0.03, 1.25), whtMat, dashList);

      // Portique Départ / Arrivée + 5 Feux F1 + Damier
      addCyl(extensionsGroup, 0.22, 0.26, 4.6, 8, 0xE2E8F0, -62, 2.5, -16.2);
      addCyl(extensionsGroup, 0.22, 0.26, 4.6, 8, 0xE2E8F0, -62, 2.5, -23.8);
      addBox(extensionsGroup, 0.65, 1.15, 8.2, 0x0F172A, -62, 4.55, -20.0);
      addBox(extensionsGroup, 0.70, 0.16, 8.3, 0xEF4444, -62, 5.15, -20.0);
      for (let li = 0; li < 5; li++) {
        const lamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.19, 8, 8),
          smoothMat(0xEF4444, { emissive: 0xEF4444, emissiveIntensity: 0.95 })
        );
        lamp.position.set(-61.62, 4.45, -22.0 + li * 1.0);
        extensionsGroup.add(lamp);
      }
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 8; col++) {
          const isW = (row + col) % 2 === 0;
          addBox(extensionsGroup, 0.75, 0.03, 0.72, isW ? 0xF8FAFC : 0x0F172A, -62.4 + row * 0.78, 0.305, -22.5 + col * 0.72, { castShadow: false });
        }
      }

      // Grande Tribune couverte + spectateurs colorés
      addBox(extensionsGroup, 16.5, 0.6, 4.2, 0x334155, -72, 0.55, -36.5);
      addBox(extensionsGroup, 16.0, 0.65, 3.0, 0x475569, -72, 1.15, -37.1);
      addBox(extensionsGroup, 15.6, 0.65, 1.8, 0x64748B, -72, 1.75, -37.7);
      addBox(extensionsGroup, 17.2, 0.22, 4.8, 0xF8FAFC, -72, 3.85, -37.0);
      [-79.8, -72.0, -64.2].forEach(px => {
        addCyl(extensionsGroup, 0.12, 0.14, 3.6, 6, 0x94A3B8, px, 2.05, -38.8);
      });
      const specCols = [0xEF4444, 0x3B82F6, 0xFACC15, 0x10B981, 0xEC4899, 0xFFFFFF];
      for (let s = 0; s < 16; s++) {
        const r = s % 2;
        const sx = -78.8 + s * 0.90;
        const spMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 7, 7), smoothMat(specCols[s % specCols.length]));
        spMesh.position.set(sx, 1.1 + r * 0.62, -35.8 - r * 0.9);
        extensionsGroup.add(spMesh);
      }

      // Tour de contrôle Race Control
      addBox(extensionsGroup, 4.0, 4.8, 3.6, 0xF8FAFC, -60, 2.65, -37.5);
      addBox(extensionsGroup, 4.2, 1.25, 3.8, 0x0EA5E9, -60, 4.25, -37.5, { isWindow: true, metalness: 0.6, roughness: 0.15 });
      addBox(extensionsGroup, 4.5, 0.26, 4.1, 0xEF4444, -60, 5.15, -37.5);

      // Projecteurs nocturnes & arbres périphériques
      [[-84, 0.22, -16], [-44, 0.22, -16], [-84, 0.22, -53], [-50, 0.22, -53]].forEach(([lx, ly, lz]) => {
        extensionsGroup.add(createStreetLamp(lx, ly, lz));
      });
      [[-90, 0.22, -35, 1.15], [-74, 0.22, -54, 1.2], [-38, 0.22, -46, 1.1], [-70, 0.22, -43, 0.95]].forEach(([tx, ty, tz, ts]) => {
        extensionsGroup.add(createPineTree(tx, ty, tz, ts));
      });
    } else {
      const signC = createForSaleSign(TERRAIN_EXTENSIONS.find(e => e.id === 'ext_circuit'));
      extensionsGroup.add(signC);
      extSignMeshes.ext_circuit = signC;
    }

    // 5. EXTENSION NORD-EST — GRAND GOLF & COUNTRY CLUB (Rive du Fleuve + Viaduc + 1 Héliport VIP)
    if (isZoneUnlocked('ext_golf')) {
      const V8 = window.PatriFlowVisualsV8 || null;
      const gPbr = (kind, rx, ry, extra) => {
        const pk = V8 && V8.getPBRSet ? V8.getPBRSet(kind, renderer, rx, ry) : null;
        return pk ? Object.assign({ map: pk.map, normalMap: pk.normalMap, normalScale: pk.normalScale, roughnessMap: pk.roughnessMap, flatShading: false }, extra || {}) : (extra || {});
      };

      // Grand domaine verdoyant vallonné surplombant le Grand Fleuve (56m x 36m, y = 1.1)
      const golfBase = addBox(extensionsGroup, 56, 2.2, 36, 0x22C55E, 30, 0.0, -78, gPbr('grass_rich', 8, 5, { roughness: 0.86 }));
      golfBase.userData.isGrass = true;
      // Falaise de soutènement en pierre côté fleuve (Sud)
      addBox(extensionsGroup, 56, 2.0, 1.2, 0x94A3B8, 30, 0.1, -60.2, gPbr('stone_cliff', 14, 1, { roughness: 0.90 }));

      // GRAND VIADUC EN ARCHE HAUTE AU-DESSUS DU FLEUVE (x = 42, z = -28.6 -> -60.6, apex y = 9.3m)
      // Permet à TOUS les bateaux (Voilier, Yacht, Méga-Yacht) de naviguer librement dessous !
      const vSteps = 18;
      for (let i = 0; i <= vSteps; i++) {
        const f = i / vSteps;
        const vz = -28.6 - f * 32.0;
        const vy = 1.1 + Math.sin(f * Math.PI) * 8.2;
        const slope = Math.cos(f * Math.PI) * (8.2 * Math.PI / 32.0);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.36, 2.05), smoothMat(0xE2E8F0, { roughness: 0.72 }));
        seg.position.set(42.0, vy, vz);
        seg.rotation.x = Math.atan(slope);
        seg.castShadow = true;
        seg.receiveShadow = true;
        extensionsGroup.add(seg);
        // Parapets dorés / blancs latéraux
        [-2.35, 2.35].forEach(rx => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.95, 6), smoothMat(0xF8FAFC));
          post.position.set(42.0 + rx, vy + 0.55, vz);
          extensionsGroup.add(post);
        });
      }
      // 2 piles massives sur les rives (en dehors du chenal navigable !)
      [-31.5, -57.7].forEach(pz => {
        addBox(extensionsGroup, 5.2, 4.2, 1.8, 0x64748B, 42.0, 1.1, pz);
      });

      // Fairways tondus en bandes vertes alternées (Parcours 3 Trous)
      const fwTex = getProceduralTexture('grass_stripes');
      addBox(extensionsGroup, 26, 0.10, 7.6, 0x4ADE80, 18, 1.12, -68, { map: fwTex, roughness: 0.80, castShadow: false });
      addBox(extensionsGroup, 9.2, 0.10, 22, 0x4ADE80, 12, 1.12, -79, { map: fwTex, roughness: 0.80, castShadow: false });
      addBox(extensionsGroup, 34, 0.10, 8.2, 0x4ADE80, 31, 1.12, -88, { map: fwTex, roughness: 0.80, castShadow: false });

      // 3 Greens surélevés + Trous + Drapeaux colorés au vent
      const golfGreens = [
        { x: 11, z: -68, col: 0xEF4444, r: 3.4 },
        { x: 14, z: -88, col: 0xFACC15, r: 3.6 },
        { x: 45, z: -88, col: 0x38BDF8, r: 3.8 }
      ];
      golfGreens.forEach(gr => {
        const gPad = new THREE.Mesh(new THREE.CylinderGeometry(gr.r, gr.r + 0.35, 0.24, 22), smoothMat(0x86EFAC, { roughness: 0.72 }));
        gPad.position.set(gr.x, 1.22, gr.z);
        gPad.receiveShadow = true;
        const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 10), smoothMat(0x0F172A));
        hole.position.set(gr.x, 1.35, gr.z);
        addCyl(extensionsGroup, 0.04, 0.04, 2.75, 6, 0xF8FAFC, gr.x, 2.65, gr.z);
        addBox(extensionsGroup, 0.95, 0.52, 0.06, gr.col, gr.x + 0.48, 3.72, gr.z);
        extensionsGroup.add(gPad, hole);
      });

      // 4 Bunkers de sable doré sculptés
      [[17, -64.5, 2.0], [7, -75, 2.2], [23, -91.5, 2.5], [40, -83.5, 2.1]].forEach(([bx, bz, br]) => {
        const bk = new THREE.Mesh(new THREE.CylinderGeometry(br, br + 0.25, 0.14, 14), smoothMat(0xFDE68A, { roughness: 0.92 }));
        bk.scale.set(1.3, 1, 0.82);
        bk.position.set(bx, 1.14, bz);
        extensionsGroup.add(bk);
      });

      // Grand Lac central du Golf + Passerelle en bois courbée
      const gLake = new THREE.Mesh(
        new THREE.CylinderGeometry(5.6, 5.8, 0.16, 24),
        smoothMat(0x06B6D4, { emissive: 0x0891B2, emissiveIntensity: 0.28, roughness: 0.14, metalness: 0.28 })
      );
      gLake.scale.set(1.42, 1, 0.85);
      gLake.position.set(28, 1.12, -79.5);
      extensionsGroup.add(gLake);
      for (let bi = -3; bi <= 3; bi++) {
        const py = 1.28 + (1 - (bi * bi) / 11) * 0.72;
        addBox(extensionsGroup, 1.45, 0.14, 2.1, 0xB45309, 28 + bi * 1.4, py, -79.5);
      }

      // CLUB-HOUSE VIP PANORAMIQUE (x = 34, z = -66)
      addBox(extensionsGroup, 11.5, 0.24, 7.6, 0xE2E8F0, 34, 1.18, -66.5);
      addBox(extensionsGroup, 8.8, 3.2, 5.2, 0xFFFBEB, 34, 2.85, -67.2);
      const chRoof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 2.2, 4), smoothMat(0x0F766E, { roughness: 0.65 }));
      chRoof.position.set(34, 5.5, -67.2);
      chRoof.rotation.y = Math.PI / 4;
      chRoof.castShadow = true;
      extensionsGroup.add(chRoof);
      addBox(extensionsGroup, 6.4, 2.1, 0.16, 0x38BDF8, 34, 2.75, -64.55, { isWindow: true, metalness: 0.55, roughness: 0.14 });
      // Colonnes & parasols sur la terrasse vue fleuve
      [-3.8, -1.3, 1.3, 3.8].forEach(cx => {
        addCyl(extensionsGroup, 0.12, 0.14, 2.9, 8, 0xF8FAFC, 34 + cx, 2.7, -63.2);
      });
      [[29.5, -63.6, 0x10B981], [38.5, -63.6, 0xF59E0B]].forEach(([px, pz, pc]) => {
        addCyl(extensionsGroup, 0.05, 0.05, 2.1, 6, 0x475569, px, 2.3, pz);
        const umb = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), smoothMat(pc));
        umb.position.set(px, 3.15, pz);
        extensionsGroup.add(umb);
      });

      // 4 GOLFEURS PNJ ANIMÉS + BALLES QUI VOLENT EN ARC PARABOLIQUE !
      const golfersDefs = [
        { x: 24, z: -68, rot: -Math.PI / 2, shirt: 0x2563EB, skin: 0xE8B48A, tx: 11, tz: -68 },
        { x: 11.5, z: -77, rot: Math.PI, shirt: 0xEC4899, skin: 0xFCD5B5, tx: 14, tz: -88 },
        { x: 31, z: -88, rot: Math.PI / 2, shirt: 0x10B981, skin: 0xC68652, tx: 45, tz: -88 },
        { x: 43, z: -86.5, rot: 0.4, shirt: 0xF59E0B, skin: 0xE8B48A, tx: 45, tz: -88 }
      ];
      golfersDefs.forEach((gd, idx) => {
        const gp = createMiniActivityPerson(gd.shirt, gd.skin, 0.85);
        gp.position.set(gd.x, 1.24, gd.z);
        gp.rotation.y = gd.rot;
        const club = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.95, 6), smoothMat(0xE2E8F0, { metalness: 0.75 }));
        club.position.set(0.02, -0.40, 0.20);
        club.rotation.x = 0.4;
        if (gp.userData.miniLimbs && gp.userData.miniLimbs.rArm) gp.userData.miniLimbs.rArm.add(club);
        gp.userData.sportPlayer = { mode: 'throw', speed: 1.9 + idx * 0.25, phase: idx * 1.4 };
        gp.userData._fromExt = true;
        animatedObjects.push(gp);
        extensionsGroup.add(gp);

        // Balle blanche qui file en arc vers le green cible
        const gBall = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), smoothMat(0xFFFFFF, { emissive: 0xF8FAFC, emissiveIntensity: 0.45 }));
        gBall.userData.golfArcBall = {
          x0: gd.x, z0: gd.z, x1: gd.tx, z1: gd.tz,
          baseY: 1.32, arcH: idx === 3 ? 0.45 : 3.2, speed: 0.34 + idx * 0.05, phase: idx * 0.25
        };
        gBall.userData._fromExt = true;
        animatedObjects.push(gBall);
        extensionsGroup.add(gBall);
      });

      // 2 VOITURETTES DE GOLF ANIMÉES QUI CIRCULENT SUR LE PARCOURS !
      const cartCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(38, 1.25, -62.5),
        new THREE.Vector3(22, 1.25, -62.5),
        new THREE.Vector3(6, 1.25, -66),
        new THREE.Vector3(6, 1.25, -92),
        new THREE.Vector3(28, 1.25, -93.5),
        new THREE.Vector3(53, 1.25, -92),
        new THREE.Vector3(54, 1.25, -78),
        new THREE.Vector3(41, 1.25, -75)
      ], true, 'catmullrom', 0.4);

      const makeGolfCart = (bodyHex) => {
        const cg = new THREE.Group();
        addBox(cg, 1.15, 0.42, 2.05, bodyHex, 0, 0.38, 0);
        addBox(cg, 1.05, 0.38, 0.65, 0xFFFBEB, 0, 0.72, -0.15);
        // Toit blanc de voiturette + 4 montants + sac de clubs à l'arrière
        addBox(cg, 1.18, 0.10, 1.75, 0xF8FAFC, 0, 1.48, -0.05);
        [[-0.50, 0.68], [0.50, 0.68], [-0.50, -0.78], [0.50, -0.78]].forEach(([px, pz]) => {
          addCyl(cg, 0.035, 0.035, 0.95, 6, 0xCBD5E1, px, 1.02, pz);
        });
        addCyl(cg, 0.16, 0.16, 0.65, 8, 0x1E293B, 0.25, 0.78, -0.85);
        [[-0.58, 0.65], [0.58, 0.65], [-0.58, -0.65], [0.58, -0.65]].forEach(([wx, wz]) => {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 10), smoothMat(0x0F172A));
          wh.rotation.z = Math.PI / 2;
          wh.position.set(wx, 0.22, wz);
          cg.add(wh);
        });
        return cg;
      };
      [0xF8FAFC, 0x10B981].forEach((cHex, ci) => {
        const cart = makeGolfCart(cHex);
        cart.userData.golfCartCurve = cartCurve;
        cart.userData.golfCartU = ci * 0.5;
        cart.userData._fromExt = true;
        animatedObjects.push(cart);
        extensionsGroup.add(cart);
      });

      // Bosquets de pins, palmiers & lampadaires nocturnes sur le Country Club
      [[5, 1.1, -63, 1.1], [5, 1.1, -83, 1.25], [20, 1.1, -94, 1.2], [38, 1.1, -94, 1.15], [55, 1.1, -92, 1.2], [55, 1.1, -63, 1.05]].forEach(([tx, ty, tz, ts]) => {
        extensionsGroup.add(createPineTree(tx, ty, tz, ts));
      });
      [[27, 1.1, -62.5], [40, 1.1, -62.5], [16, 1.1, -93.5], [46, 1.1, -93.5]].forEach(([lx, ly, lz]) => {
        extensionsGroup.add(createStreetLamp(lx, ly, lz));
      });
    } else {
      const signG = createForSaleSign(TERRAIN_EXTENSIONS.find(e => e.id === 'ext_golf'));
      extensionsGroup.add(signG);
      extSignMeshes.ext_golf = signG;
    }

    // 6. EXTENSION BANLIEUE RÉSIDENTIELLE (Boulevards + 2 GRANDS PONTS SUSPENDUS SUR LE FLEUVE)
    if (isZoneUnlocked('ext_suburb')) {
      const roadC = 0x334155;
      const pylonRed = smoothMat(0xDC2626, { roughness: 0.42, metalness: 0.25 });
      const pylonBlue = smoothMat(0x2563EB, { roughness: 0.42, metalness: 0.25 });
      const cableMat = smoothMat(0xE2E8F0, { metalness: 0.65, roughness: 0.35 });
      const pierMat = smoothMat(0x64748B, { roughness: 0.85 });

      // 6a. Boulevards de la Banlieue (Ouest & Nord, y = 2.38) + marquages blancs + lampadaires
      addBox(extensionsGroup, 4.0, 0.08, 96, roadC, -119.5, 2.38, -36, { castShadow: false });
      addBox(extensionsGroup, 114, 0.08, 4.0, roadC, -64.5, 2.38, -84.0, { castShadow: false });
      // Trottoirs résidentiels devant les 11 lots
      addBox(extensionsGroup, 1.4, 0.12, 90, 0xCBD5E1, -122.4, 2.40, -34, { castShadow: false });
      addBox(extensionsGroup, 110, 0.12, 1.4, 0xCBD5E1, -64, 2.40, -87.0, { castShadow: false });
      for (let z = 8; z >= -80; z -= 5.2) {
        addBox(extensionsGroup, 0.16, 0.03, 1.9, 0xF8FAFC, -119.5, 2.43, z, { castShadow: false });
      }
      for (let x = -114; x <= -12; x += 5.2) {
        addBox(extensionsGroup, 1.9, 0.03, 0.16, 0xF8FAFC, x, 2.43, -84.0, { castShadow: false });
      }
      [-4, -20, -36, -52, -68].forEach(lz => extensionsGroup.add(createStreetLamp(-122.2, 2.38, lz)));
      [-114, -96, -78, -60, -42, -24].forEach(lx => extensionsGroup.add(createStreetLamp(lx, 2.38, -86.8)));

      // 6b. Bretelle côtière Sud-Ouest (z = 9.4, x = -24 .. -50.5) si Extension Ouest pas encore achetée
      if (!isZoneUnlocked('ext_west')) {
        addBox(extensionsGroup, 26.5, 0.28, 4.6, roadC, -37.25, 0.18, 9.4);
        [-31, -40, -49].forEach(px => {
          addBox(extensionsGroup, 1.1, 2.4, 4.2, 0x64748B, px, -0.9, 9.4);
        });
      }

      // 6c. GRAND PONT SUSPENDU OUEST (VIADUC DE L'ESTUAIRE : z = 9.4, x = -50.5 -> -116.5, apex y ~ 10.9m)
      // Hauteur généreuse au-dessus du chenal Estuaire Ouest (x = -104 => y ~ 8.8m) pour tous les bateaux !
      const wbSteps = 32;
      const wbX0 = -50.5;
      const wbSpan = 66.0;
      const wbY = (f) => 0.25 + f * (2.35 - 0.25) + Math.pow(Math.sin(f * Math.PI), 0.58) * 9.6;
      for (let i = 0; i <= wbSteps; i++) {
        const f = i / wbSteps;
        const fNext = Math.min(1, (i + 1) / wbSteps);
        const fPrev = Math.max(0, (i - 1) / wbSteps);
        const bx = wbX0 - f * wbSpan;
        const by = wbY(f);
        const dy = wbY(fNext) - wbY(fPrev);
        const dx = -(fNext - fPrev) * wbSpan;
        const slopeAngle = Math.atan2(dy, -dx);
        const segLen = (wbSpan / wbSteps) * 1.18;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.42, 4.8), smoothMat(roadC, { roughness: 0.78 }));
        deck.position.set(bx, by, 9.4);
        deck.rotation.z = -slopeAngle;
        deck.castShadow = true;
        deck.receiveShadow = true;
        extensionsGroup.add(deck);
        // Garde-corps blancs latéraux
        [-2.25, 2.25].forEach(rz => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.52, 0.14), smoothMat(0xF8FAFC, { roughness: 0.5 }));
          rail.position.set(bx, by + 0.46, 9.4 + rz);
          rail.rotation.z = -slopeAngle;
          extensionsGroup.add(rail);
        });
      }
      // 2 Pylônes rouges monumentaux + haubans + feux nocturnes (en dehors du chenal principal x = -104)
      [-68.0, -96.0].forEach(tx => {
        const fT = (wbX0 - tx) / wbSpan;
        const deckY = wbY(fT);
        const topH = 21.5;
        [-2.5, 2.5].forEach(tz => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(1.15, topH + 2.0, 1.05), pylonRed);
          leg.position.set(tx, (topH - 2.0) / 2, 9.4 + tz);
          leg.castShadow = true;
          extensionsGroup.add(leg);
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), smoothMat(0xFEF08A, { emissive: 0xF59E0B, emissiveIntensity: 1.0 }));
          beacon.position.set(tx, topH + 0.2, 9.4 + tz);
          extensionsGroup.add(beacon);
        });
        addBox(extensionsGroup, 1.05, 0.9, 5.8, 0xDC2626, tx, topH - 1.4, 9.4);
        addBox(extensionsGroup, 1.05, 0.8, 5.8, 0xDC2626, tx, deckY + 4.8, 9.4);
        // Haubans symétriques ancrés sur le tablier
        [-13, -8, -4, 4, 8, 13].forEach(offX => {
          const ax = tx + offX;
          const af = Math.max(0.02, Math.min(0.98, (wbX0 - ax) / wbSpan));
          const ay = wbY(af) + 0.35;
          [-2.35, 2.35].forEach(cz => {
            const pTop = new THREE.Vector3(tx, topH - 1.2, 9.4 + cz);
            const pBot = new THREE.Vector3(ax, ay, 9.4 + cz);
            const len = pTop.distanceTo(pBot);
            const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, len, 5), cableMat);
            cab.position.copy(pTop).add(pBot).multiplyScalar(0.5);
            cab.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pBot.clone().sub(pTop).normalize());
            extensionsGroup.add(cab);
          });
        });
      });

      // 6d. Bretelle Nord sur Hauteurs Ouest (x = -24.0, z = -18.4 .. -42.5, raccord propre haut de rampe)
      addBox(extensionsGroup, 4.4, 0.24, 24.4, roadC, -24.0, 2.58, -30.5, { castShadow: false });
      if (!isZoneUnlocked('ext_north')) {
        [-34, -41].forEach(pz => {
          const pCol = new THREE.Mesh(new THREE.BoxGeometry(3.8, 4.2, 1.2), pierMat);
          pCol.position.set(-24.0, 0.5, pz);
          extensionsGroup.add(pCol);
        });
      }

      // 6e. GRAND PONT SUSPENDU NORD (VIADUC DU FLEUVE : x = -24.0, z = -42.5 -> -80.2, apex y ~ 10.7m)
      const nbSteps = 22;
      const nbZ0 = -42.5;
      const nbSpan = 37.7;
      const nbY = (f) => 2.60 + f * (2.35 - 2.60) + Math.pow(Math.sin(f * Math.PI), 0.65) * 8.2;
      for (let i = 0; i <= nbSteps; i++) {
        const f = i / nbSteps;
        const fNext = Math.min(1, (i + 1) / nbSteps);
        const fPrev = Math.max(0, (i - 1) / nbSteps);
        const bz = nbZ0 - f * nbSpan;
        const by = nbY(f);
        const dy = nbY(fNext) - nbY(fPrev);
        const dz = -(fNext - fPrev) * nbSpan;
        const slopeAngle = Math.atan2(dy, -dz);
        const segLen = (nbSpan / nbSteps) * 1.18;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.42, segLen), smoothMat(roadC, { roughness: 0.78 }));
        deck.position.set(-24.0, by, bz);
        deck.rotation.x = slopeAngle;
        deck.castShadow = true;
        deck.receiveShadow = true;
        extensionsGroup.add(deck);
        [-2.25, 2.25].forEach(rx => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, segLen), smoothMat(0xF8FAFC, { roughness: 0.5 }));
          rail.position.set(-24.0 + rx, by + 0.46, bz);
          rail.rotation.x = slopeAngle;
          extensionsGroup.add(rail);
        });
      }
      // 2 Pylônes bleus élégants à haubans sur les rives du Grand Fleuve
      [-50.5, -72.2].forEach(tz => {
        const topH = 19.5;
        [-2.5, 2.5].forEach(tx => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(1.05, topH + 2.0, 1.15), pylonBlue);
          leg.position.set(-24.0 + tx, (topH - 2.0) / 2, tz);
          leg.castShadow = true;
          extensionsGroup.add(leg);
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), smoothMat(0x38BDF8, { emissive: 0x0EA5E9, emissiveIntensity: 1.0 }));
          beacon.position.set(-24.0 + tx, topH + 0.2, tz);
          extensionsGroup.add(beacon);
        });
        addBox(extensionsGroup, 5.8, 0.85, 1.05, 0x2563EB, -24.0, topH - 1.3, tz);
        [-9, -5, 5, 9].forEach(offZ => {
          const az = tz + offZ;
          const af = Math.max(0.02, Math.min(0.98, (nbZ0 - az) / nbSpan));
          const ay = nbY(af) + 0.35;
          [-2.35, 2.35].forEach(cx => {
            const pTop = new THREE.Vector3(-24.0 + cx, topH - 1.2, tz);
            const pBot = new THREE.Vector3(-24.0 + cx, ay, az);
            const len = pTop.distanceTo(pBot);
            const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 5), cableMat);
            cab.position.copy(pTop).add(pBot).multiplyScalar(0.5);
            cab.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pBot.clone().sub(pTop).normalize());
            extensionsGroup.add(cab);
          });
        });
      });
      // Raccord Nord entre le Viaduc (z = -80.2) et le Boulevard Nord (z = -84.0)
      addBox(extensionsGroup, 4.8, 0.14, 5.0, roadC, -24.0, 2.38, -82.0, { castShadow: false });
      // Raccord Ouest entre le Viaduc (x = -116.5) et le Boulevard Ouest (x = -119.5)
      addBox(extensionsGroup, 5.2, 0.14, 4.8, roadC, -118.0, 2.38, 9.4, { castShadow: false });
    } else {
      const signS = createForSaleSign(TERRAIN_EXTENSIONS.find(e => e.id === 'ext_suburb'));
      extensionsGroup.add(signS);
      extSignMeshes.ext_suburb = signS;
    }

    scene.add(extensionsGroup);
  }

  function buildRainbowArc() {
    if (rainbowGroup) scene.remove(rainbowGroup);
    rainbowGroup = new THREE.Group();
    rainbowGroup.position.set(2, -1.5, 42);
    const colors = [0xEF4444, 0xF97316, 0xFACC15, 0x22C55E, 0x06B6D4, 0x3B82F6, 0xA855F7];
    colors.forEach((col, i) => {
      const r = 36 - i * 0.72;
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.34, 8, 48, Math.PI),
        smoothMat(col, { emissive: col, emissiveIntensity: 0.45, transparent: true, opacity: 0.55 })
      );
      rainbowGroup.add(arc);
    });
    rainbowGroup.visible = false;
    scene.add(rainbowGroup);
  }

  function rebuildDailyTreasure() {
    if (!scene) return;
    if (dailyTreasureGroup) {
      scene.remove(dailyTreasureGroup);
      dailyTreasureGroup = null;
    }
    animatedObjects = animatedObjects.filter(obj => !obj.userData._fromTreasure);
    if (!isDailyTreasureAvailable()) return;

    const spot = getTodayTreasureSpot();
    const g = new THREE.Group();
    g.position.set(spot.x, spot.y + 0.05, spot.z);
    g.userData.isDailyTreasure = true;

    addBox(g, 1.05, 0.62, 0.72, 0x92400E, 0, 0.32, 0);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.06, 12, 1, false, 0, Math.PI), smoothMat(0xB45309, { roughness: 0.45 }));
    lid.rotation.z = Math.PI / 2;
    lid.position.set(0, 0.62, 0);
    const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), smoothMat(0xFACC15, { emissive: 0xF59E0B, emissiveIntensity: 0.8, metalness: 0.7 }));
    clasp.position.set(0, 0.52, 0.38);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.06, 8, 24), smoothMat(0xFDE047, { emissive: 0xFACC15, emissiveIntensity: 0.9, transparent: true, opacity: 0.75 }));
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.08;
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 16), smoothMat(0xFACC15, { emissive: 0xF59E0B, emissiveIntensity: 0.9, metalness: 0.8 }));
    coin.rotation.x = Math.PI / 2;
    coin.position.set(0, 1.65, 0);
    coin.userData.bobBaseY = 1.65;
    coin.userData.spinSpeed = 2.4;
    coin.userData._fromTreasure = true;
    animatedObjects.push(coin);

    g.add(lid, clasp, halo, coin);
    g.traverse(ch => { if (ch.isMesh) ch.userData.isDailyTreasure = true; });
    scene.add(g);
    dailyTreasureGroup = g;
  }

  function rebuildQuartierSavingsTree() {
    if (!scene || typeof window.buildSavingsTreeMesh !== 'function' || typeof window.getSavingsTreeMetrics !== 'function') return;
    if (savingsTreeGroup) {
      scene.remove(savingsTreeGroup);
      savingsTreeGroup = null;
    }
    const m = window.getSavingsTreeMetrics();
    const qTreeScale = m.stage >= 7 ? 0.86 : (m.stage >= 5 ? 0.94 : 1.08);
    const grp = window.buildSavingsTreeMesh(m, qTreeScale);
    grp.position.set(-13, 0.25, -2.0); // Placette verte centrale dégagée
    grp.userData.isSavingsTree = true;
    scene.add(grp);
    savingsTreeGroup = grp;
  }

  function buildMilestoneEvents3D() {
    if (!scene) return;
    if (milestoneEventsGroup) scene.remove(milestoneEventsGroup);
    milestoneEventsGroup = new THREE.Group();
    dolphinsList = [];

    // 1. Montgolfière aux couleurs PatriFlow (Niv >= 2 ou patrimoine >= 10k€)
    const bal = new THREE.Group();
    const envColors = [0x3B82F6, 0xEC4899, 0xFACC15, 0x10B981];
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(2.4, 18, 16), smoothMat(0xEC4899, { roughness: 0.45 }));
    bulb.scale.set(1.0, 1.22, 1.0);
    bulb.position.y = 3.2;
    bulb.castShadow = true;
    bal.add(bulb);
    // Bandeaux colorés sur le ballon
    envColors.forEach((col, i) => {
      const band = new THREE.Mesh(new THREE.TorusGeometry(2.25 - Math.abs(i - 1.5) * 0.28, 0.16, 8, 24), smoothMat(col, { emissive: col, emissiveIntensity: 0.18 }));
      band.rotation.x = Math.PI / 2;
      band.position.y = 2.2 + i * 0.72;
      bal.add(band);
    });
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 0.72, 12), smoothMat(0x92400E, { roughness: 0.8 }));
    basket.position.y = 0;
    bal.add(basket);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 6), smoothMat(0xCBD5E1));
      rope.position.set(Math.cos(a) * 0.48, 0.9, Math.sin(a) * 0.48);
      bal.add(rope);
    }
    bal.position.set(-18, 17, 26);
    bal.visible = false;
    milestoneEventsGroup.add(bal);
    balloonMesh = bal;

    // 2. Deux Dauphins qui sautent près de la marina (Bonheur >= 90 %)
    const dolphMat = smoothMat(0x38BDF8, { roughness: 0.25, metalness: 0.22 });
    const bellyMat = smoothMat(0xE0F2FE, { roughness: 0.35 });
    [0, 1].forEach(idx => {
      const d = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), dolphMat);
      body.scale.set(0.75, 0.72, 2.35);
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), bellyMat);
      belly.scale.set(0.68, 0.55, 1.9);
      belly.position.y = -0.10;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 10), dolphMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.z = 1.15;
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.52, 8), dolphMat);
      fin.position.set(0, 0.36, -0.1);
      fin.rotation.x = -0.35;
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.36), dolphMat);
      tail.position.set(0, 0.02, -1.12);
      d.add(body, belly, nose, fin, tail);
      d.userData = { cx: idx === 0 ? -24 : 12, cz: idx === 0 ? 33 : 35, phase: idx * 2.8 };
      d.visible = false;
      milestoneEventsGroup.add(d);
      dolphinsList.push(d);
    });

    // 3. Paquebot de croisière illuminé au large (Niv >= 4 ou patrimoine >= 50k€)
    const ship = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(22, 2.4, 5.2), smoothMat(0x0F172A, { roughness: 0.35, metalness: 0.25 }));
    hull.position.y = 0.8;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5.2, 6), smoothMat(0x0F172A, { roughness: 0.35 }));
    bow.rotation.z = -Math.PI / 2;
    bow.position.set(13.5, 0.8, 0);
    const deck1 = new THREE.Mesh(new THREE.BoxGeometry(18.5, 1.8, 4.6), smoothMat(0xFFFFFF, { roughness: 0.28 }));
    deck1.position.set(-0.5, 2.8, 0);
    const deck2 = new THREE.Mesh(new THREE.BoxGeometry(14.5, 1.6, 4.0), smoothMat(0xF8FAFC, { roughness: 0.28 }));
    deck2.position.set(-0.5, 4.4, 0);
    const winLine = new THREE.Mesh(new THREE.BoxGeometry(18.7, 0.45, 4.7), smoothMat(0x38BDF8, { emissive: 0x38BDF8, emissiveIntensity: 0.75 }));
    winLine.position.set(-0.5, 2.9, 0);
    const winLine2 = new THREE.Mesh(new THREE.BoxGeometry(14.7, 0.40, 4.1), smoothMat(0xFEF08A, { emissive: 0xFACC15, emissiveIntensity: 0.75 }));
    winLine2.position.set(-0.5, 4.5, 0);
    [-3.5, 1.5].forEach(fx => {
      const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 2.2, 14), smoothMat(0xE11D48, { roughness: 0.35 }));
      funnel.position.set(fx, 6.2, 0);
      ship.add(funnel);
    });
    ship.add(hull, bow, deck1, deck2, winLine, winLine2);
    ship.position.set(-40, -0.35, 58);
    ship.visible = false;
    milestoneEventsGroup.add(ship);
    cruiseShipMesh = ship;

    scene.add(milestoneEventsGroup);
  }

  function updateMilestoneEventsVisibility() {
    if (!milestoneEventsGroup) return;
    const econ = getQuartierEconomy();
    const cs = getCityStats();
    const overdraft = econ.isOverdraft;
    if (balloonMesh) {
      balloonMesh.visible = !overdraft && (cs.rank.level >= 2 || econ.financialNetEur >= 10000);
    }
    dolphinsList.forEach(d => {
      d.visible = !overdraft && cs.happiness >= 90;
    });
    if (cruiseShipMesh) {
      cruiseShipMesh.visible = !overdraft && (cs.rank.level >= 4 || econ.financialNetEur >= 50000);
    }
  }

  function buildSlotPads() {
    Object.values(slotMeshes).forEach(m => scene.remove(m));
    slotMeshes = {};

    const baseColors = {
      land: 0x22C55E,
      hill: 0x8B5CF6,
      cape: 0xF59E0B,
      car: 0x64748B,
      water: 0x0EA5E9,
      yacht: 0x06B6D4,
      heli: 0xEC4899,
      runway: 0x0EA5E9,
      suburb: 0x14B8A6
    };

    getActiveSlots().forEach(slot => {
      const geo = new THREE.BoxGeometry(slot.w, 0.14, slot.d);
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          color: baseColors[slot.type] || 0x3B82F6,
          roughness: 0.65,
          metalness: 0.1,
          transparent: true,
          opacity: 0.42
        })
      );
      m.position.set(slot.x, slot.y + 0.04, slot.z);
      m.receiveShadow = true;
      m.userData.slotId = slot.id;
      scene.add(m);
      slotMeshes[slot.id] = m;
    });
  }

  function rebuildPlacedMeshes() {
    if (!scene) return;
    Object.values(placementGroups).forEach(g => scene.remove(g));
    placementGroups = {};
    if (helipadStaticGroup) scene.remove(helipadStaticGroup);
    helipadStaticGroup = new THREE.Group();
    scene.add(helipadStaticGroup);
    animatedObjects = animatedObjects.filter(obj => !obj.userData._fromPlacement);

    const q = ensureQuartierState();
    if (!q) return;

    q.placements.forEach(p => {
      const slot = getSlotById(p.slotId);
      if (!slot) return;
      if (p.itemId === 'helicoptere') {
        const hPad = createHelipadStaticMesh();
        hPad.position.set(slot.x, slot.y + 0.08, slot.z);
        hPad.userData.slotId = slot.id;
        hPad.traverse(ch => { if (ch.isMesh) ch.userData.slotId = slot.id; });
        helipadStaticGroup.add(hPad);
      }
      if (p.itemId === 'jet_prive') {
        const rPad = createRunwayStaticMesh();
        rPad.position.set(slot.x, slot.y + 0.08, slot.z);
        rPad.userData.slotId = slot.id;
        rPad.traverse(ch => { if (ch.isMesh) ch.userData.slotId = slot.id; });
        helipadStaticGroup.add(rPad);
      }
      const beforeLen = animatedObjects.length;
      const meshGroup = createItemMesh(p.itemId, p.customColor || null, p.customSecondaryColor || null);
      meshGroup.userData.lightStyle = p.lightStyle || 'warm';
      meshGroup.userData.customName = p.customName || '';
      for (let i = beforeLen; i < animatedObjects.length; i++) {
        animatedObjects[i].userData._fromPlacement = true;
      }
      meshGroup.position.set(slot.x, slot.y + 0.08, slot.z);
      meshGroup.rotation.y = ((Number(p.rotation) || 0) * Math.PI) / 180;
      meshGroup.userData.placementId = p.id;
      meshGroup.userData.slotId = slot.id;
      meshGroup.traverse(child => {
        if (child.isMesh) {
          child.userData.slotId = slot.id;
          child.userData.placementId = p.id;
        }
      });
      if (window.PatriFlowVisualsV8 && slot.type !== 'water' && slot.type !== 'yacht') {
        const isCar = slot.type === 'car';
        window.PatriFlowVisualsV8.attachContactShadow(
          meshGroup,
          isCar ? 3.5 : null,
          isCar ? 2.1 : null,
          isCar ? 0.02 : 0.025,
          isCar ? 0.62 : 0.48
        );
      }
      scene.add(meshGroup);
      placementGroups[p.id] = meshGroup;
    });

    applyNightWindowGlow();
    if (typeof window._Q3D_onPlacementsChanged === 'function') window._Q3D_onPlacementsChanged();
  }

  function updateSlotHighlights() {
    if (!scene) return;
    const pendingItem = qState.pendingBuyItemId ? getCatalogItem(qState.pendingBuyItemId) : null;
    const movingPl = qState.movingPlacementId ? getPlacementById(qState.movingPlacementId) : null;
    const movingItem = movingPl ? getCatalogItem(movingPl.itemId) : null;

    QUARTIER_SLOTS.forEach(slot => {
      const pad = slotMeshes[slot.id];
      if (!pad) return;
      const occ = getPlacementOnSlot(slot.id);
      const isSelected = qState.selectedSlotId === slot.id;

      const econCur = pendingItem ? getQuartierEconomy() : null;
      if (movingItem) {
        const paidMv = Number(movingPl.paidPrice || movingItem.price);
        const allowMove = !(slot.type !== 'suburb' && paidMv < movingItem.price * 0.95);
        const compat = movingItem.slotTypes.includes(slot.type) && !occ && allowMove;
        pad.material.color.setHex(compat ? 0x38BDF8 : 0x475569);
        pad.material.emissive.setHex(compat ? 0x0284C7 : 0x000000);
        pad.material.emissiveIntensity = compat ? 0.75 : 0;
        pad.material.opacity = compat ? 0.85 : 0.16;
      } else if (pendingItem) {
        const slotPrice = getEffectiveItemPrice(pendingItem, slot);
        const compat = pendingItem.slotTypes.includes(slot.type) && !occ && (!econCur || (!econCur.isOverdraft && econCur.balancePE >= slotPrice));
        pad.material.color.setHex(compat ? (slot.type === 'suburb' ? 0x14B8A6 : 0x10B981) : 0x475569);
        pad.material.emissive.setHex(compat ? (slot.type === 'suburb' ? 0x0D9488 : 0x059669) : 0x000000);
        pad.material.emissiveIntensity = compat ? 0.75 : 0;
        pad.material.opacity = compat ? 0.85 : 0.16;
      } else if (isSelected) {
        pad.material.color.setHex(0xFACC15);
        pad.material.emissive.setHex(0xEAB308);
        pad.material.emissiveIntensity = 0.65;
        pad.material.opacity = 0.85;
      } else if (occ) {
        pad.material.color.setHex(0x94A3B8);
        pad.material.emissive.setHex(0x000000);
        pad.material.emissiveIntensity = 0;
        pad.material.opacity = 0.14;
      } else {
        const baseColors = { land: 0x22C55E, hill: 0x8B5CF6, cape: 0xF59E0B, car: 0x64748B, water: 0x0EA5E9, yacht: 0x06B6D4, heli: 0xEC4899, runway: 0x0EA5E9 };
        pad.material.color.setHex(baseColors[slot.type] || 0x3B82F6);
        pad.material.emissive.setHex(0x000000);
        pad.material.emissiveIntensity = 0;
        pad.material.opacity = 0.36;
      }
    });
  }

  // ==========================================================================
  // 10. AMBIANCE 4 THÈMES PATRIFLOW & MÉTÉO MODE DÉCOUVERT
  // ==========================================================================

  function applyNightWindowGlow() {
    if (!scene) return;
    const theme = typeof getCurrentTheme === 'function' ? getCurrentTheme() : 'dark';
    const lm = qState.lightMode || 'auto';
    const isNight = lm === 'night' || lm === 'sunset' || (lm === 'auto' && (theme === 'dark' || theme === 'fairground'));
    Object.values(placementGroups).forEach(grp => {
      const neon = grp.userData && grp.userData.lightStyle === 'neon';
      grp.traverse(obj => {
        if (obj.isMesh && obj.userData.isWindow && obj.material) {
          obj.material.emissive.setHex(isNight ? (neon ? 0x22D3EE : 0xFDE047) : 0x000000);
          obj.material.emissiveIntensity = isNight ? (neon ? 0.92 : 0.72) : 0;
        }
        if (obj.isMesh && obj.userData.isHeadlight && obj.material) {
          obj.material.emissive.setHex(isNight ? 0xFEF08A : 0x000000);
          obj.material.emissiveIntensity = isNight ? 1.15 : 0;
        }
        if (obj.isMesh && obj.userData.isTaillight && obj.material) {
          obj.material.emissive.setHex(isNight ? 0xEF4444 : 0x000000);
          obj.material.emissiveIntensity = isNight ? 1.05 : 0;
        }
        if (obj.userData && obj.userData.isHeadlightBeam) {
          obj.visible = isNight;
        }
      });
    });
  }

  function applySceneAtmosphere() {
    if (!scene) return;
    const theme = typeof getCurrentTheme === 'function' ? getCurrentTheme() : 'dark';
    const econ = getQuartierEconomy();
    const overdraft = econ.isOverdraft;

    const presets = {
      dark: { sky: 0x0B1528, fog: 0x0E1B33, sunCol: 0xCBD5E1, sunInt: 0.72, sunPos: [36, 52, 28], hemiSky: 0x3B82F6, hemiGnd: 0x0F172A, hemiInt: 0.58, sea: 0x075985, stars: true, lamps: 1.0, fg: false },
      lagoon: { sky: 0x7DD3FC, fog: 0xBAE6FD, sunCol: 0xFFFBEB, sunInt: 1.25, sunPos: [36, 52, 28], hemiSky: 0xE0F2FE, hemiGnd: 0x0284C7, hemiInt: 0.78, sea: 0x06B6D4, stars: false, lamps: 0.1, fg: false },
      jungle: { sky: 0xA7F3D0, fog: 0xD1FAE5, sunCol: 0xFEF9C3, sunInt: 1.18, sunPos: [36, 52, 28], hemiSky: 0xDCFCE7, hemiGnd: 0x065F46, hemiInt: 0.78, sea: 0x0D9488, stars: false, lamps: 0.15, fg: false },
      fairground: { sky: 0x2E1065, fog: 0x3B0764, sunCol: 0xF472B6, sunInt: 0.92, sunPos: [36, 52, 28], hemiSky: 0xE879F9, hemiGnd: 0x1E1B4B, hemiInt: 0.68, sea: 0x1D4ED8, stars: true, lamps: 1.0, fg: true },
      girly: { sky: 0xFBCFE8, fog: 0xFCE7F3, sunCol: 0xFFF1F2, sunInt: 1.24, sunPos: [38, 54, 28], hemiSky: 0xFCE7F3, hemiGnd: 0xDB2777, hemiInt: 0.80, sea: 0x38BDF8, stars: false, lamps: 0.12, fg: false },
      manual_day: { sky: 0x60A5FA, fog: 0xBAE6FD, sunCol: 0xFFFBEB, sunInt: 1.32, sunPos: [42, 58, 26], hemiSky: 0xE0F2FE, hemiGnd: 0x0369A1, hemiInt: 0.82, sea: 0x0EA5E9, stars: false, lamps: 0.08, fg: false },
      manual_sunset: { sky: 0xFB923C, fog: 0xFDBA74, sunCol: 0xFDE047, sunInt: 1.15, sunPos: [-58, 17, 24], hemiSky: 0xFDBA74, hemiGnd: 0x4C1D95, hemiInt: 0.72, sea: 0x1E40AF, stars: false, lamps: 0.85, fg: false },
      manual_night: { sky: 0x060D1E, fog: 0x0B1528, sunCol: 0x93C5FD, sunInt: 0.55, sunPos: [28, 48, 24], hemiSky: 0x1D4ED8, hemiGnd: 0x020617, hemiInt: 0.52, sea: 0x0C4A6E, stars: true, lamps: 1.0, fg: false }
    };
    const lm = qState.lightMode || 'auto';
    const cfg = lm === 'day'
      ? presets.manual_day
      : (lm === 'sunset' ? presets.manual_sunset : (lm === 'night' ? presets.manual_night : (presets[theme] || presets.dark)));
    if (sunLight && cfg.sunPos) sunLight.position.set(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]);

    const skyHex = overdraft ? 0x475569 : cfg.sky;
    const fogHex = overdraft ? 0x64748B : cfg.fog;
    scene.background = new THREE.Color(skyHex);
    scene.fog = new THREE.Fog(fogHex, 155, 365);

    qState.baseSunInt = overdraft ? 0.55 : cfg.sunInt;
    qState.baseHemiInt = overdraft ? 0.62 : cfg.hemiInt;
    const ae = qState.aerialExposure || 1.0;
    if (sunLight) {
      sunLight.color.setHex(overdraft ? 0x94A3B8 : cfg.sunCol);
      sunLight.intensity = qState.baseSunInt * ae;
    }
    if (hemiLight) {
      hemiLight.color.setHex(overdraft ? 0x94A3B8 : cfg.hemiSky);
      hemiLight.groundColor.setHex(cfg.hemiGnd);
      hemiLight.intensity = qState.baseHemiInt * (0.3 + 0.7 * ae);
    }
    if (seaMesh) {
      if (!seaMesh.userData.isPhysicalWater && seaMesh.material && seaMesh.material.color) {
        seaMesh.material.color.setHex(overdraft ? 0x334155 : cfg.sea);
      }
    }
    if (window.PatriFlowVisualsV8 && typeof window.PatriFlowVisualsV8.syncAtmosphere === 'function') {
      window.PatriFlowVisualsV8.syncAtmosphere(scene, sunLight, cfg, overdraft, theme, lm);
    }
    if (starsPoints) {
      starsPoints.visible = !overdraft && cfg.stars;
    }
    if (cloudsGroup) {
      cloudsGroup.children.forEach(cg => {
        cg.children.forEach(b => {
          b.material.color.setHex(overdraft ? 0x64748B : (theme === 'fairground' ? 0xF9A8D4 : 0xFFFFFF));
          b.material.opacity = overdraft ? 0.96 : (theme === 'dark' ? 0.38 : 0.85);
        });
      });
    }
    nightLights.forEach(bulb => {
      if (bulb.material) bulb.material.emissiveIntensity = (overdraft || cfg.lamps > 0.5) ? 0.95 : 0.12;
    });
    fairgroundLights.forEach(orb => {
      orb.visible = cfg.fg && !overdraft;
    });
    if (rainbowGroup) {
      const mStr = typeof selectedMonth !== 'undefined' ? selectedMonth : getCurrentMonthStr();
      const bSt = typeof getBudgetStats === 'function' ? getBudgetStats(mStr) : { epargne: 0, epargneAttendue: 0, tauxEpargneReel: 0 };
      const goalMet = (Number(bSt.epargneAttendue || 0) > 0 && Number(bSt.epargne || 0) >= Number(bSt.epargneAttendue)) || Number(bSt.tauxEpargneReel || 0) >= 20;
      rainbowGroup.visible = !overdraft && goalMet;
    }
    // Palette de terrain nuancée en mode 🌍 Réaliste (herbe naturelle vs vert bonbon Kenney)
    const isRealStyle = Boolean(window.PatriFlowAssetsV8 && window.PatriFlowAssetsV8.isRealisticActive && window.PatriFlowAssetsV8.isRealisticActive());
    if (scene) {
      scene.traverse(obj => {
        if (obj.isMesh && obj.userData && obj.userData.isGrass && obj.material && obj.material.color) {
          if (obj.userData._origGrassHex === undefined) {
            obj.userData._origGrassHex = obj.material.color.getHex();
          }
          if (isRealStyle) {
            const c = new THREE.Color(obj.userData._origGrassHex);
            c.lerp(new THREE.Color(0x2E5D3B), 0.56);
            obj.material.color.copy(c);
          } else {
            obj.material.color.setHex(obj.userData._origGrassHex);
          }
        }
      });
    }
    updateMilestoneEventsVisibility();
    applyNightWindowGlow();
  }

  // ==========================================================================
  // 11. CONTRÔLES CAMÉRA (SOURIS PC + TACTILE MOBILE) & RAYCASTING
  // ==========================================================================

  function updateCameraTransform() {
    if (!camera) return;
    if (typeof window._Q3D_customCamera === 'function' && window._Q3D_customCamera()) return;
    const lerp = 0.14;
    camCtrl.theta += (camCtrl.desiredTheta - camCtrl.theta) * lerp;
    camCtrl.phi += (camCtrl.desiredPhi - camCtrl.phi) * lerp;
    camCtrl.radius += (camCtrl.desiredRadius - camCtrl.radius) * lerp;
    camCtrl.target.x += (camCtrl.desiredTarget.x - camCtrl.target.x) * lerp;
    camCtrl.target.y += (camCtrl.desiredTarget.y - camCtrl.target.y) * lerp;
    camCtrl.target.z += (camCtrl.desiredTarget.z - camCtrl.target.z) * lerp;

    const sinPhi = Math.sin(camCtrl.phi);
    const x = camCtrl.target.x + camCtrl.radius * sinPhi * Math.sin(camCtrl.theta);
    const y = camCtrl.target.y + camCtrl.radius * Math.cos(camCtrl.phi);
    const z = camCtrl.target.z + camCtrl.radius * sinPhi * Math.cos(camCtrl.theta);
    camera.position.set(x, Math.max(2.5, y), z);
    camera.lookAt(camCtrl.target.x, camCtrl.target.y, camCtrl.target.z);
  }

  function focusCameraOnPoint(x, y, z, radius = 34) {
    camCtrl.desiredTarget = { x, y, z };
    camCtrl.desiredRadius = Math.max(18, Math.min(95, radius));
  }

  function applyCameraPreset(presetName) {
    const p = CAMERA_PRESETS[presetName] || CAMERA_PRESETS.overview;
    camCtrl.desiredTarget = { x: p.target[0], y: p.target[1], z: p.target[2] };
    camCtrl.desiredRadius = p.radius;
    camCtrl.desiredTheta = p.theta;
    camCtrl.desiredPhi = p.phi;
  }

  function zoomQuartierCamera(factor) {
    camCtrl.desiredRadius = Math.max(18, Math.min(100, camCtrl.desiredRadius * factor));
  }

  function handleCanvasTap(clientX, clientY) {
    if (!renderer || !camera || !raycaster) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerVec, camera);

    const pickables = [
      ...(dailyTreasureGroup ? [dailyTreasureGroup] : []),
      ...Object.values(placementGroups),
      ...Object.values(extSignMeshes),
      ...Object.values(trophyGroups),
      ...Object.values(slotMeshes)
    ];
    const hits = raycaster.intersectObjects(pickables, true);
    if (hits.length === 0) {
      if (!qState.pendingBuyItemId && !qState.movingPlacementId) {
        qState.selectedSlotId = null;
        qState.selectedExtId = null;
        qState.selectedTrophyId = null;
        updateSlotHighlights();
        renderQuartierHUD();
      }
      return;
    }

    let obj = hits[0].object;
    let foundSlotId = null;
    let foundPlacementId = null;
    let foundTrophyId = null;
    let foundExtId = null;
    let foundTreasure = false;
    while (obj) {
      if (obj.userData) {
        if (obj.userData.isDailyTreasure) { foundTreasure = true; break; }
        if (!foundPlacementId && obj.userData.placementId) foundPlacementId = obj.userData.placementId;
        if (!foundSlotId && obj.userData.slotId) foundSlotId = obj.userData.slotId;
        if (!foundTrophyId && obj.userData.trophyId) foundTrophyId = obj.userData.trophyId;
        if (!foundExtId && obj.userData.extId) foundExtId = obj.userData.extId;
      }
      if (foundPlacementId || foundSlotId || foundTrophyId || foundExtId) break;
      obj = obj.parent;
    }

    if (foundTreasure) {
      claimDailyTreasure();
      return;
    }

    if (foundExtId) {
      const ext = TERRAIN_EXTENSIONS.find(e => e.id === foundExtId);
      if (ext) {
        qState.selectedExtId = foundExtId;
        qState.selectedSlotId = null;
        qState.activeTab = 'shop';
        qState.activeCategory = 'terrain';
        focusCameraOnPoint(ext.focus[0], ext.focus[1], ext.focus[2], ext.focus[3]);
        if (typeof playFX === 'function') playFX('tab');
        renderQuartierHUD();
      }
      return;
    }

    // Embarquement direct au clic sur un véhicule en Mode Balade !
    if (foundPlacementId && typeof window._Q3D_getMode === 'function' && window._Q3D_getMode() === 'walk') {
      const pl = getPlacementById(foundPlacementId);
      const it = pl ? getCatalogItem(pl.itemId) : null;
      if (it && (it.category === 'voiture' || it.category === 'mer_air' || pl.itemId === 'grande_roue' || pl.itemId === 'montagne_russe') && typeof window.quartierDrivePlacement === 'function') {
        window.quartierDrivePlacement(foundPlacementId);
        return;
      }
    }

    if (foundTrophyId) {
      const tr = getTrophiesStatus().find(t => t.id === foundTrophyId);
      if (tr) {
        qState.selectedTrophyId = tr.id;
        qState.selectedSlotId = null;
        qState.selectedExtId = null;
        focusCameraOnPoint(tr.x, tr.y + 1.5, tr.z, 24);
        if (typeof playFX === 'function') playFX('tab');
        renderQuartierHUD();
      }
      return;
    }

    if (foundSlotId) {
      if (qState.movingPlacementId) {
        completeMovePlacement(foundSlotId);
        return;
      }
      if (qState.pendingBuyItemId) {
        buyAndPlaceItem(qState.pendingBuyItemId, foundSlotId);
        return;
      }
      qState.selectedExtId = null;
      qState.selectedSlotId = foundSlotId;
      const slot = getSlotById(foundSlotId);
      if (slot && !getPlacementOnSlot(foundSlotId)) { qState.activeTab = 'shop'; qState.drawerOpen = true; }
      if (slot) focusCameraOnPoint(slot.x, slot.y, slot.z, 32);
      if (typeof playFX === 'function') playFX('tab');
      updateSlotHighlights();
      renderQuartierHUD();
    }
  }

  function bindCanvasControls(domEl) {
    domEl.style.touchAction = 'none';
    domEl.addEventListener('contextmenu', e => e.preventDefault());

    domEl.addEventListener('pointerdown', e => {
      domEl.setPointerCapture(e.pointerId);
      camCtrl.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (camCtrl.pointers.size === 1) {
        camCtrl.isDragging = true;
        camCtrl.dragMode = (e.button === 2 || e.shiftKey) ? 'pan' : 'orbit';
        camCtrl.startX = e.clientX;
        camCtrl.startY = e.clientY;
        camCtrl.lastX = e.clientX;
        camCtrl.lastY = e.clientY;
        camCtrl.movedDist = 0;
      } else if (camCtrl.pointers.size === 2) {
        const pts = Array.from(camCtrl.pointers.values());
        camCtrl.pinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        camCtrl.movedDist = 999;
      }
    });

    domEl.addEventListener('pointermove', e => {
      if (!camCtrl.pointers.has(e.pointerId)) return;
      camCtrl.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (camCtrl.pointers.size === 2) {
        const pts = Array.from(camCtrl.pointers.values());
        const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (camCtrl.pinchDist > 0 && d > 0) {
          const ratio = camCtrl.pinchDist / d;
          camCtrl.desiredRadius = Math.max(18, Math.min(100, camCtrl.desiredRadius * ratio));
        }
        camCtrl.pinchDist = d;
        return;
      }

      if (!camCtrl.isDragging) return;
      const dx = e.clientX - camCtrl.lastX;
      const dy = e.clientY - camCtrl.lastY;
      camCtrl.lastX = e.clientX;
      camCtrl.lastY = e.clientY;
      camCtrl.movedDist += Math.hypot(dx, dy);

      if (camCtrl.dragMode === 'orbit') {
        camCtrl.desiredTheta -= dx * 0.007;
        camCtrl.desiredPhi = Math.max(0.35, Math.min(1.36, camCtrl.desiredPhi - dy * 0.006));
      } else {
        const panScale = camCtrl.desiredRadius * 0.0014;
        const cosT = Math.cos(camCtrl.theta);
        const sinT = Math.sin(camCtrl.theta);
        camCtrl.desiredTarget.x = Math.max(-35, Math.min(48, camCtrl.desiredTarget.x - (dx * cosT + dy * sinT) * panScale));
        camCtrl.desiredTarget.z = Math.max(-32, Math.min(34, camCtrl.desiredTarget.z - (-dx * sinT + dy * cosT) * panScale));
      }
    });

    const onPointerUp = e => {
      const wasSingleTap = camCtrl.pointers.size === 1 && camCtrl.movedDist < 8;
      camCtrl.pointers.delete(e.pointerId);
      if (camCtrl.pointers.size === 0) camCtrl.isDragging = false;
      if (wasSingleTap) handleCanvasTap(e.clientX, e.clientY);
    };
    domEl.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointercancel', onPointerUp);

    domEl.addEventListener('wheel', e => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.09 : 0.91;
      zoomQuartierCamera(factor);
    }, { passive: false });
  }

  // ==========================================================================
  // 12. INITIALISATION THREE.JS & BOUCLE D'ANIMATION
  // ==========================================================================

  function initQuartier3D() {
    if (qState.initialized) return true;
    const container = document.getElementById('quartier-3d-canvas-wrap');
    if (!container) return false;

    if (typeof THREE === 'undefined') {
      qState.webglOk = false;
      container.innerHTML = '<div class="h-full flex flex-col items-center justify-center p-6 text-center text-xs text-slate-400 space-y-2"><p class="font-bold text-sm text-slate-200">Moteur 3D Three.js indisponible hors-ligne</p><p>Reconnectez-vous une fois à Internet pour mettre en cache Three.js dans la PWA. La gestion économique et le catalogue restent 100 % utilisables.</p></div>';
      return false;
    }

    try {
      scene = new THREE.Scene();
      const w = Math.max(300, container.clientWidth || 640);
      const h = Math.max(320, container.clientHeight || 480);

      camera = new THREE.PerspectiveCamera(46, w / h, 0.5, 620);
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
      const isMobGpu = window.innerWidth < 1024;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputEncoding = THREE.sRGBEncoding;
      if (THREE.ACESFilmicToneMapping) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
      }
      const qEnv = getQStudioEnvMap();
      if (qEnv) scene.environment = qEnv;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      raycaster = new THREE.Raycaster();
      pointerVec = new THREE.Vector2();

      // Éclairages
      ambientLight = new THREE.AmbientLight(0xFFFFFF, 0.25);
      scene.add(ambientLight);
      hemiLight = new THREE.HemisphereLight(0xBAE6FD, 0x0F172A, 0.65);
      scene.add(hemiLight);
      sunLight = new THREE.DirectionalLight(0xFFFBEB, 1.15);
      sunLight.position.set(36, 52, 28);
      sunLight.castShadow = true;
      const shSize = isMobGpu ? 1024 : 2048;
      sunLight.shadow.mapSize.width = shSize;
      sunLight.shadow.mapSize.height = shSize;
      sunLight.shadow.bias = -0.0004;
      sunLight.shadow.camera.near = 10;
      sunLight.shadow.camera.far = 280;
      sunLight.shadow.camera.left = -148;
      sunLight.shadow.camera.right = 108;
      sunLight.shadow.camera.top = 124;
      sunLight.shadow.camera.bottom = -85;
      scene.add(sunLight);

      if (window.PatriFlowAssetsV8) {
        window.PatriFlowAssetsV8.applyQualityToRenderer(renderer, sunLight, scene);
      }
      buildCoastalTerrain();
      buildRainbowArc();
      rebuildDailyTreasure();
      rebuildQuartierSavingsTree();
      buildMilestoneEvents3D();
      rebuildTerrainExtensions();
      buildSlotPads();
      buildTrophyMeshes();
      rebuildBayBillboard();
      rebuildPlacedMeshes();
      applySceneAtmosphere();
      updateSlotHighlights();
      bindCanvasControls(renderer.domElement);

      qState.initialized = true;
      if (window.PatriFlowAssetsV8) {
        const fileNotice = document.getElementById('q-file-protocol-notice');
        if (fileNotice && window.PatriFlowAssetsV8.isFileProtocol()) {
          fileNotice.classList.remove('hidden');
        }
        const refreshAfterAssets = function () {
          if (!scene) return;
          rebuildTerrainTrees();
          rebuildTerrainExtensions();
          rebuildPlacedMeshes();
          applySceneAtmosphere();
          window.PatriFlowAssetsV8.applyQualityToRenderer(renderer, sunLight, scene);
          if (typeof window._Q3D_onAssetsReady === 'function') window._Q3D_onAssetsReady();
          renderQuartierHUD();
        };
        window.PatriFlowAssetsV8.preloadAll(function (ok) {
          if (ok && scene) {
            refreshAfterAssets();
          } else {
            renderQuartierHUD();
          }
        });
        if (window.PatriFlowAssetsV8.getVisualStyle() === 'realistic') {
          window.PatriFlowAssetsV8.preloadRealistic(function (ok) {
            if (ok && scene) refreshAfterAssets();
            else renderQuartierHUD();
          }, function () {
            renderQuartierHUD();
          });
        }
      }
      qState.webglOk = true;
      return true;
    } catch (err) {
      console.error('[PatriFlow Quartier 3D] Init WebGL échouée :', err);
      qState.webglOk = false;
      const errMsg = (err && err.message) ? String(err.message).replace(/</g, '&lt;') : '';
      container.innerHTML = `<div class="h-full flex flex-col items-center justify-center p-6 text-center text-xs text-slate-400 space-y-1.5"><p>WebGL non disponible sur ce navigateur. Vous pouvez tout de même gérer vos achats, ventes et bonus dans le panneau latéral.</p>${errMsg ? `<p class="text-[10px] opacity-60">(${errMsg})</p>` : ''}</div>`;
      return false;
    }
  }

  function animateQuartier3D() {
    if (qState.paused || !qState.initialized || !renderer) return;
    qState.animFrameId = requestAnimationFrame(animateQuartier3D);
    qState.clockTime += 0.016;
    const t = qState.clockTime;

    updateCameraTransform();

    // Eau physique GLSL & ciel atmosphérique (Étape 2 v10.5.0)
    if (window.PatriFlowVisualsV8 && typeof window.PatriFlowVisualsV8.updateSea === 'function') {
      window.PatriFlowVisualsV8.updateSea(t, sunLight);
    }
    // Vagues douces sur la mer (repli classique si shader inactif)
    if (seaMesh && seaBaseY) {
      const pos = seaMesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        pos.setY(i, seaBaseY[i] + Math.sin(vx * 0.14 + t * 1.6) * 0.14 + Math.cos(vz * 0.18 + t * 1.2) * 0.12);
      }
      pos.needsUpdate = true;
    }

    // Dérive lente des nuages
    if (cloudsGroup) {
      cloudsGroup.children.forEach(cg => {
        cg.position.x += cg.userData.speed * 0.04;
        if (cg.position.x > 62) cg.position.x = -58;
      });
    }

    // Flottement doux des bateaux & yachts
    Object.values(placementGroups).forEach(grp => {
      if (grp.userData.floatAnim) {
        const slot = getSlotById(grp.userData.slotId);
        if (slot) {
          grp.position.y = slot.y + 0.08 + Math.sin(t * 2.1 + slot.x) * 0.08;
          grp.rotation.z = Math.sin(t * 1.5 + slot.z) * 0.03;
        }
      }
    });

    // Animations trophées, rotor hélico, balançoire, Grande Roue & Montagne Russe
    animatedObjects.forEach(obj => {
      if (obj.userData.spinSpeed) obj.rotation.y += obj.userData.spinSpeed * 0.016;
      if (obj.userData.bobBaseY !== undefined) {
        obj.position.y = obj.userData.bobBaseY + Math.sin(t * 2.2) * 0.22;
      }
      if (obj.userData.swingAnim) {
        obj.rotation.x = Math.sin(t * 2.4) * 0.42;
      }
      if (obj.userData.ferrisWheel) {
        obj.rotation.z += 0.34 * 0.016;
        (obj.userData.gondolas || []).forEach(gond => {
          gond.rotation.z = -obj.rotation.z;
        });
      }
      if (obj.userData.coasterCurve) {
        const u = (obj.userData.coasterU + 0.14 * 0.016) % 1;
        obj.userData.coasterU = u;
        const pos = obj.userData.coasterCurve.getPointAt(u);
        const nextPos = obj.userData.coasterCurve.getPointAt((u + 0.02) % 1);
        obj.position.copy(pos);
        const dir = new THREE.Vector3().subVectors(nextPos, pos).normalize();
        obj.rotation.y = Math.atan2(dir.x, dir.z);
        obj.rotation.x = -Math.asin(Math.max(-0.85, Math.min(0.85, dir.y)));
      }
      if (obj.userData.sportPlayer) {
        const sp = obj.userData.sportPlayer;
        const ph = t * sp.speed + sp.phase;
        if (sp.mode === 'orbit') {
          const nx = sp.cx + Math.cos(ph) * sp.r;
          const nz = sp.cz + Math.sin(ph) * sp.r;
          obj.position.x = nx;
          obj.position.z = nz;
          obj.rotation.y = Math.atan2(-Math.sin(ph), Math.cos(ph));
        } else if (sp.mode === 'strafeZ') {
          obj.position.z = sp.baseZ + Math.sin(ph) * sp.amp;
        }
        if (sp.hop) {
          obj.position.y = 0.22 + Math.abs(Math.sin(ph * 2.2)) * 0.26;
        }
        if (obj.userData.miniLimbs) {
          const m = obj.userData.miniLimbs;
          const s = Math.sin(ph * 3.0);
          m.lLeg.rotation.x = sp.mode === 'throw' ? 0 : s * 0.55;
          m.rLeg.rotation.x = sp.mode === 'throw' ? 0 : -s * 0.55;
          m.rArm.rotation.x = sp.mode === 'throw' ? (Math.sin(ph) * 0.9 - 0.5) : s * 0.6;
          m.lArm.rotation.x = sp.mode === 'throw' ? 0.1 : -s * 0.6;
        }
      }
      if (obj.userData.swimmer) {
        const sw = obj.userData.swimmer;
        const ph = t * sw.speed + sw.phase;
        const x = Math.sin(ph) * sw.ampX;
        obj.position.x = x;
        obj.position.z = sw.z;
        obj.rotation.y = Math.cos(ph) >= 0 ? 0 : Math.PI;
        obj.position.y = 0.30 + Math.sin(ph * 4) * 0.03;
      }
      if (obj.userData.ballRally) {
        const br = obj.userData.ballRally;
        const ph = t * br.speed;
        obj.position.x = Math.sin(ph) * br.ampX;
        obj.position.y = br.baseY + Math.abs(Math.cos(ph)) * br.arcH;
      }
      if (obj.userData.bounceBall) {
        const bb = obj.userData.bounceBall;
        obj.position.x = bb.x + Math.sin(t * 1.4) * 0.6;
        obj.position.z = bb.z + Math.cos(t * 1.4) * 0.4;
        obj.position.y = bb.baseY + Math.abs(Math.sin(t * bb.speed)) * bb.amp;
      }
      if (obj.userData.windmillSpin) {
        obj.rotation.z -= obj.userData.windmillSpin * 0.016;
      }
      if (obj.userData.buoyBob) {
        const b = obj.userData.buoyBob;
        obj.position.y = b.baseY + Math.sin(t * 2.3 + b.phase) * 0.14;
        obj.rotation.z = Math.sin(t * 1.7 + b.phase) * 0.11;
      }
      if (obj.userData.golfArcBall) {
        const gb = obj.userData.golfArcBall;
        const u = ((t * gb.speed + gb.phase) % 1.45);
        const f = Math.min(1, u);
        obj.position.x = gb.x0 + (gb.x1 - gb.x0) * f;
        obj.position.z = gb.z0 + (gb.z1 - gb.z0) * f;
        obj.position.y = gb.baseY + Math.sin(f * Math.PI) * gb.arcH;
        obj.visible = u <= 1.25;
      }
      if (obj.userData.golfCartCurve) {
        obj.userData.golfCartU = (obj.userData.golfCartU + 0.032 * 0.016) % 1;
        const u = obj.userData.golfCartU;
        const pos = obj.userData.golfCartCurve.getPointAt(u);
        const nxt = obj.userData.golfCartCurve.getPointAt((u + 0.015) % 1);
        obj.position.copy(pos);
        obj.rotation.y = Math.atan2(nxt.x - pos.x, nxt.z - pos.z);
      }
    });

    // Animation Arbre de l'Épargne (pétales si >= 15 %) + Événements de paliers 3D
    if (savingsTreeGroup && typeof window.animateSavingsTreePetals === 'function') {
      window.animateSavingsTreePetals(savingsTreeGroup, 0.016, t);
    }
    if (balloonMesh && balloonMesh.visible) {
      balloonMesh.position.x = Math.sin(t * 0.12) * 32;
      balloonMesh.position.z = 26 + Math.cos(t * 0.12) * 14;
      balloonMesh.position.y = 17.5 + Math.sin(t * 0.9) * 1.1;
      balloonMesh.rotation.y += 0.005;
    }
    dolphinsList.forEach(d => {
      if (!d.visible) return;
      const ph = (t * 1.55 + d.userData.phase) % (Math.PI * 2);
      const jump = Math.sin(ph);
      d.position.x = d.userData.cx + Math.cos(t * 0.35 + d.userData.phase) * 5.2;
      d.position.z = d.userData.cz + Math.sin(t * 0.35 + d.userData.phase) * 3.0;
      d.position.y = -0.95 + jump * 2.15;
      d.rotation.x = -Math.cos(ph) * 0.85;
      d.rotation.y = Math.atan2(-Math.sin(t * 0.35 + d.userData.phase), Math.cos(t * 0.35 + d.userData.phase));
    });
    if (cruiseShipMesh && cruiseShipMesh.visible) {
      cruiseShipMesh.position.x += 0.045;
      if (cruiseShipMesh.position.x > 82) cruiseShipMesh.position.x = -82;
      cruiseShipMesh.position.y = -0.35 + Math.sin(t * 1.1) * 0.08;
    }

    if (typeof window._Q3D_onFrame === 'function') window._Q3D_onFrame(0.016, t);
    renderer.render(scene, camera);
  }

  function resizeQuartier3D() {
    if (!qState.initialized || !renderer || !camera) return;
    const container = document.getElementById('quartier-3d-canvas-wrap');
    if (!container || container.clientWidth === 0 || container.clientHeight === 0) return;
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  }

  function resumeQuartier3D() {
    if (!qState.initialized) initQuartier3D();
    if (!qState.initialized) return;
    if (qState.paused) {
      qState.paused = false;
      animateQuartier3D();
    }
    setTimeout(resizeQuartier3D, 60);
  }

  function pauseQuartier3D() {
    qState.paused = true;
    if (typeof window._Q3D_onPause === 'function') window._Q3D_onPause();
    if (qState.animFrameId) {
      cancelAnimationFrame(qState.animFrameId);
      qState.animFrameId = null;
    }
  }

  // ==========================================================================
  // 13. RENDU DU HUD & PANNEAU ARCHITECTE (SOLDE, DÉCOUVERT, CATALOGUE, BONUS)
  // ==========================================================================

  function renderQuartierHUD() {
    const q = ensureQuartierState();
    if (!q) return;
    const econ = getQuartierEconomy();
    const bonusSt = getSavingsBonusStatus();
    const trophies = getTrophiesStatus();

    // 1. KPIs du bandeau supérieur
    const balEl = document.getElementById('q-kpi-balance');
    const baseEl = document.getElementById('q-kpi-base-eur');
    const valEl = document.getElementById('q-kpi-assets-val');
    const bonusEl = document.getElementById('q-kpi-bonuses');
    const countEl = document.getElementById('q-kpi-count');

    if (balEl) {
      balEl.textContent = formatPE(econ.balancePE);
      balEl.className = `mt-1 text-2xl font-display font-extrabold ${econ.isOverdraft ? 'text-rose-200' : 'text-white'}`;
    }
    if (baseEl) {
      const eurTxt = typeof formatEuro === 'function' ? formatEuro(econ.financialNetEur) : `${econ.financialNetEur.toFixed(2)} €`;
      baseEl.innerHTML = `Assiette : <span class="pf-secret font-bold">${eurTxt}</span> × ${getCurrentPERate().toLocaleString('fr-FR')} = <strong>${formatPE(econ.basePE)}</strong>`;
    }
    if (valEl) valEl.textContent = formatPE(econ.assetsValuePE);
    if (countEl) countEl.textContent = `${econ.itemsCount} bien${econ.itemsCount > 1 ? 's' : ''} · Revente : ${formatPE(econ.assetsResalePE)}`;
    if (bonusEl) bonusEl.textContent = `+${formatPE(econ.bonusesPE)}`;

    // 2. Bannière Mode Découvert
    const odBanner = document.getElementById('q-overdraft-banner');
    const odText = document.getElementById('q-overdraft-text');
    if (odBanner) {
      odBanner.classList.toggle('hidden', !econ.isOverdraft);
      if (econ.isOverdraft && odText) {
        odText.textContent = `Découvert actif : ${formatPE(econ.balancePE)} — Nouveaux achats bloqués et ciel nuageux sur la côte. Vendez un bien (-20 % de décote) ou renforcez votre patrimoine financier.`;
      }
    }

    // Badge notification coffre bonus
    const bonusBadge = document.getElementById('q-tab-bonus-badge');
    const quests = getMayorQuestsStatus();
    const questsClaimable = quests.filter(x => x.done && !x.claimed).reduce((s, x) => s + x.reward, 0);
    const totalClaimable = bonusSt.claimableComplement + bonusSt.streakClaimable + questsClaimable;

    const curDiff = getCurrentDifficulty();
    if (typeof currentView !== 'undefined' && currentView === 'quartier') {
      const subEl = document.getElementById('page-subtitle');
      if (subEl) {
        subEl.textContent = `Ville côtière 3D financée par votre patrimoine financier net hors compte courant (Mode ${curDiff.label} · ${curDiff.rateText})`;
      }
    }
    ['noob', 'easy', 'hard'].forEach(dId => {
      const dBtn = document.getElementById(`q-diff-${dId}`);
      if (dBtn) {
        const active = curDiff.id === dId;
        dBtn.className = `px-2 py-0.5 rounded-full text-[10px] font-extrabold transition ${
          active ? 'bg-white text-slate-900 shadow-xs' : 'bg-white/15 text-blue-100 hover:bg-white/25'
        }`;
      }
    });

    const citySt = getCityStats();
    const rankEl = document.getElementById('q-city-rank-badge');
    const hapPctEl = document.getElementById('q-city-happiness-pct');
    const hapBarEl = document.getElementById('q-city-happiness-bar');
    const trHintEl = document.getElementById('q-city-treasure-hint');
    if (rankEl) {
      rankEl.textContent = `${citySt.rank.icon} Niv. ${citySt.rank.level} · ${citySt.rank.title}`;
    }
    if (hapPctEl) {
      const emoji = citySt.happiness >= 80 ? '😄' : (citySt.happiness >= 55 ? '🙂' : '😟');
      hapPctEl.textContent = `${emoji} Bonheur : ${citySt.happiness} %`;
    }
    if (hapBarEl) {
      hapBarEl.style.width = `${citySt.happiness}%`;
      hapBarEl.className = `h-full rounded-full transition-all duration-500 ${
        citySt.happiness >= 80 ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
          : (citySt.happiness >= 55 ? 'bg-gradient-to-r from-sky-400 to-blue-500' : 'bg-gradient-to-r from-rose-500 to-amber-500')
      }`;
    }
    if (trHintEl) {
      if (isDailyTreasureAvailable()) {
        const sp = getTodayTreasureSpot();
        trHintEl.innerHTML = `<button type="button" onclick="window.quartierFocusTreasure()" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-amber-400/20 text-amber-600 dark:text-amber-300 border border-amber-400/40 hover:bg-amber-400/30 transition">🪙 Trésor du jour (${sp.hint}) →</button>`;
      } else {
        trHintEl.innerHTML = '<span class="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">✓ Coffre du jour trouvé</span>';
      }
    }
    if (bonusBadge) {
      bonusBadge.classList.toggle('hidden', totalClaimable <= 0);
      if (totalClaimable > 0) bonusBadge.textContent = `+${Math.round(totalClaimable / 1000)}k`;
    }
    const drawerBadge = document.getElementById('q-drawer-bonus-badge');
    if (drawerBadge) {
      drawerBadge.classList.toggle('hidden', totalClaimable <= 0);
      if (totalClaimable > 0) drawerBadge.textContent = `+${Math.round(totalClaimable / 1000)}k`;
    }
    const drawerEl = document.getElementById('q-drawer-panel');
    if (drawerEl) {
      drawerEl.classList.toggle('q-drawer-open', Boolean(qState.drawerOpen));
      drawerEl.classList.toggle('q-drawer-closed', !qState.drawerOpen);
    }
    const drawerToggleBtn = document.getElementById('q-btn-drawer-toggle');
    if (drawerToggleBtn) {
      drawerToggleBtn.innerHTML = qState.drawerOpen
        ? '<span>✕ Fermer gestion</span>'
        : '<span>🛠️ Gérer</span><span id="q-drawer-bonus-badge" class="' + (totalClaimable > 0 ? 'ml-1 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-500 text-white' : 'hidden') + '">' + (totalClaimable > 0 ? `+${Math.round(totalClaimable / 1000)}k` : '') + '</span>';
    }
    const styleBtn = document.getElementById('q-btn-style-toggle');
    if (styleBtn && window.PatriFlowAssetsV8) {
      const st = window.PatriFlowAssetsV8.getStatus();
      if (window.PatriFlowAssetsV8.isFileProtocol()) {
        styleBtn.innerHTML = '🧱 <span class="hidden sm:inline">Classique (local)</span>';
        styleBtn.title = 'Ouvrez via Lancer_PatriFlow.bat / .command ou GitHub Pages pour activer Kenney 3D & Réaliste (.glb)';
      } else if (st.style === 'realistic' && st.realLoadStatus === 'loading') {
        styleBtn.innerHTML = '⏳ <span class="hidden sm:inline">Réaliste ' + st.realLoadedCount + '/' + st.realTotalCount + '</span>';
      } else if (st.style === 'realistic' && st.realLoadedCount > 0) {
        styleBtn.innerHTML = '🌍 <span class="hidden sm:inline">Réaliste</span>';
      } else if (st.loadStatus === 'loading') {
        styleBtn.innerHTML = '⏳ <span class="hidden sm:inline">3D…</span>';
      } else if (st.style === 'kenney' && st.loadedCount > 0) {
        styleBtn.innerHTML = '🎮 <span class="hidden sm:inline">Kenney 3D</span>';
      } else {
        styleBtn.innerHTML = '🧱 <span class="hidden sm:inline">Classique</span>';
      }
    }
    const qualBtn = document.getElementById('q-btn-quality-toggle');
    if (qualBtn && window.PatriFlowAssetsV8) {
      const qp = window.PatriFlowAssetsV8.getQualityProfile();
      qualBtn.innerHTML = qp.icon + ' <span class="hidden sm:inline">' + qp.label + '</span>';
    }
        const lightBtn = document.getElementById('q-btn-light-toggle');
    if (lightBtn) {
      const lMap = { auto: '🌓 <span class="hidden sm:inline">Auto</span>', day: '☀️ <span class="hidden sm:inline">Jour</span>', sunset: '🌇 <span class="hidden sm:inline">Coucher</span>', night: '🌙 <span class="hidden sm:inline">Nuit</span>' };
      lightBtn.innerHTML = lMap[qState.lightMode || 'auto'] || lMap.auto;
    }

    // 3. Bannière d'aide contextuelle (Placement / Déplacement / Parcelle sélectionnée)
    renderCanvasOverlayBanner(econ);

    // 4. Onglets du panneau latéral
    ['shop', 'owned', 'family', 'trophies', 'bonuses'].forEach(t => {
      const btn = document.getElementById(`q-panel-tab-${t}`);
      if (btn) btn.classList.toggle('active', qState.activeTab === t);
    });

    const bodyEl = document.getElementById('q-panel-body');
    if (!bodyEl) return;

    if (qState.activeTab === 'shop') {
      renderShopTab(bodyEl, econ);
    } else if (qState.activeTab === 'owned') {
      renderOwnedTab(bodyEl, q, econ);
    } else if (qState.activeTab === 'trophies') {
      renderTrophiesTab(bodyEl, trophies);
    } else if (qState.activeTab === 'family' && typeof window._Q3D_renderFamilyTab === 'function') {
      window._Q3D_renderFamilyTab(bodyEl, econ);
    } else if (qState.activeTab === 'bonuses') {
      renderBonusesTab(bodyEl, bonusSt, q);
    }
    if (typeof window._Q3D_syncUI === 'function') window._Q3D_syncUI(econ);

    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  function renderCanvasOverlayBanner(econ) {
    const bar = document.getElementById('q-canvas-action-bar');
    if (!bar) return;

    if (qState.movingPlacementId) {
      const p = getPlacementById(qState.movingPlacementId);
      const it = p ? getCatalogItem(p.itemId) : null;
      bar.classList.remove('hidden');
      bar.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="font-bold text-sky-300">Déplacement : cliquez sur une parcelle libre bleue pour poser « ${it ? it.name : ''} »</span>
          <button type="button" onclick="window.quartierCancelAction()" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold">Annuler</button>
        </div>`;
      return;
    }

    if (qState.pendingBuyItemId) {
      const it = getCatalogItem(qState.pendingBuyItemId);
      const freeCompat = getActiveSlots().filter(s => it && it.slotTypes.includes(s.type) && !getPlacementOnSlot(s.id) && econ.balancePE >= getEffectiveItemPrice(it, s));
      const subTag = (it && it.category === 'logement' && hasFreeSuburbSlot()) ? ` · Banlieue -50 % : ${formatPE(Math.round(it.price * 0.5))}` : '';
      bar.classList.remove('hidden');
      bar.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="font-bold text-emerald-300">${it.icon} ${it.name} (${formatPE(it.price)}${subTag}) — Cliquez sur une parcelle verte (${freeCompat.length} libre${freeCompat.length > 1 ? 's' : ''})</span>
          <div class="flex items-center gap-1.5">
            ${freeCompat.length > 0 ? `<button type="button" onclick="window.quartierAutoPlace('${it.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-bold">Pose auto</button>` : ''}
            <button type="button" onclick="window.quartierCancelAction()" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold">Annuler</button>
          </div>
        </div>`;
      return;
    }

    if (qState.selectedExtId) {
      const ext = TERRAIN_EXTENSIONS.find(e => e.id === qState.selectedExtId);
      if (ext && !isZoneUnlocked(ext.id)) {
        const canBuy = !econ.isOverdraft && econ.balancePE >= ext.price;
        bar.classList.remove('hidden');
        bar.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div class="min-w-0">
              <span class="font-extrabold text-emerald-300">${ext.icon} ${ext.name}</span>
              <span class="text-slate-300 ml-1.5">· ${formatPE(ext.price)}</span>
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" ${canBuy ? '' : 'disabled'} onclick="window.quartierBuyExtension('${ext.id}')" class="px-3 py-1 rounded-lg font-extrabold ${canBuy ? 'bg-emerald-500 hover:bg-emerald-600 text-white' : 'bg-slate-700 text-slate-400 cursor-not-allowed'}">Acheter ce terrain</button>
              <button type="button" onclick="window.quartierCancelAction()" class="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 font-bold">✕</button>
            </div>
          </div>`;
        return;
      }
    }

    if (qState.selectedTrophyId) {
      const tr = getTrophiesStatus().find(t => t.id === qState.selectedTrophyId);
      if (tr) {
        const valStr = tr.isCount
          ? `${tr.value} objectif${tr.value > 1 ? 's' : ''}`
          : (typeof formatEuroRound === 'function' ? formatEuroRound(tr.value) : `${Math.round(tr.value)} €`);
        const nextStr = tr.nextThreshold
          ? (tr.isCount ? `${tr.nextThreshold} objectifs` : (typeof formatEuroRound === 'function' ? formatEuroRound(tr.nextThreshold) : `${tr.nextThreshold} €`))
          : 'Palier Max atteint';
        bar.classList.remove('hidden');
        bar.innerHTML = `
          <div class="space-y-1.5 text-xs">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <span class="font-extrabold text-amber-300">🏆 ${tr.name}</span>
                <span class="ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-200">${tr.levelName}</span>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" onclick="window.quartierSetTab('trophies');window.quartierToggleDrawer(true);" class="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold">Tous les trophées</button>
                <button type="button" onclick="window.quartierCancelAction()" class="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 font-bold">✕</button>
              </div>
            </div>
            <div class="text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span>${tr.envelopeLabel} · <strong>${tr.tierLabel}</strong></span>
              <span class="text-emerald-300 font-bold pf-secret">${valStr} · Prochain : ${nextStr}</span>
            </div>
          </div>`;
        return;
      }
    }

    if (qState.selectedSlotId) {
      const slot = getSlotById(qState.selectedSlotId);
      const occ = getPlacementOnSlot(qState.selectedSlotId);
      if (slot && occ) {
        const it = getCatalogItem(occ.itemId);
        const paid = Number(occ.paidPrice || (it ? it.price : 0));
        const refund = Math.round(paid * RESALE_RATIO);
        const isVeh = it && (it.category === 'voiture' || it.category === 'mer_air' || occ.itemId === 'grande_roue' || occ.itemId === 'montagne_russe');
        const sportMap = { tennis: '🎾 Jouer au Tennis', football: '⚽ Tirer un Penalty', petanque: '⚪ Jouer à la Pétanque', basket: '🏀 Lancer-Franc' };
        const sportLbl = sportMap[occ.itemId] || '';
        const isBuilding = it && it.category === 'logement';
        const hasSecondary = isBuilding || ['bateau_moteur', 'voilier', 'yacht', 'helicoptere'].includes(occ.itemId);
        const priLabel = isBuilding ? 'Façade' : (it && it.category === 'mer_air' ? 'Coque' : 'Couleur');
        const secLabel = occ.itemId === 'voilier' ? 'Voiles' : (isBuilding ? 'Toit' : 'Finition');
        const driveLbl = occ.itemId === 'grande_roue' ? '🎡 Faire un tour' : (occ.itemId === 'montagne_russe' ? '🎢 Embarquer' : (occ.itemId === 'moto' ? '🏍️ Piloter' : (occ.itemId === 'scooter' ? '🛵 Conduire' : (it && it.category === 'voiture' ? '🚗 Conduire' : (occ.itemId === 'helicoptere' ? '🚁 Piloter' : (occ.itemId === 'jet_prive' ? '✈️ Décoller' : '⛵ Naviguer'))))));
        const displayTitle = occ.customName ? `${occ.customName} (${it ? it.name : occ.itemId})` : (it ? it.name : occ.itemId);
        const swatches = ITEM_COLOR_PALETTE.map(c => `
          <button type="button" title="${priLabel} : ${c.label}" onclick="window.quartierCustomizePlacement('${occ.id}', { customColor: '${c.hex}' })"
            class="w-4 h-4 rounded-full border ${occ.customColor === c.hex ? 'border-white scale-125 ring-2 ring-amber-400' : 'border-slate-500 hover:scale-110'} transition"
            style="background:${c.hex}"></button>
        `).join('');
        const secSwatches = hasSecondary ? SECONDARY_COLOR_PALETTE.map(c => `
          <button type="button" title="${secLabel} : ${c.label}" onclick="window.quartierCustomizePlacement('${occ.id}', { customSecondaryColor: '${c.hex}' })"
            class="w-4 h-4 rounded-full border ${occ.customSecondaryColor === c.hex ? 'border-white scale-125 ring-2 ring-sky-400' : 'border-slate-500 hover:scale-110'} transition"
            style="background:${c.hex}"></button>
        `).join('') : '';
        bar.classList.remove('hidden');
        bar.innerHTML = `
          <div class="space-y-2 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0">
                <span class="font-extrabold text-amber-300">${it ? it.icon : ''} ${displayTitle}</span>
                <span class="text-slate-300 ml-1.5">· ${slot.label}</span>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                ${isVeh ? `<button type="button" onclick="window.quartierDrivePlacement('${occ.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold">${driveLbl}</button>` : ''}
                ${sportLbl ? `<button type="button" onclick="window.quartierPlaySportChallenge('${occ.itemId}', '${occ.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold">${sportLbl}</button>` : ''}
                <button type="button" onclick="window.quartierRotatePlacement('${occ.id}')" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold">↻ Pivoter</button>
                <button type="button" onclick="window.quartierStartMove('${occ.id}')" class="px-2 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold">↔ Déplacer</button>
                <button type="button" onclick="window.quartierSellPlacement('${occ.id}')" class="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold">Vendre (+${formatPE(refund)})</button>
                <button type="button" onclick="window.quartierCancelAction()" class="px-2 py-1 rounded-lg bg-slate-800/80 text-slate-300 font-bold">✕</button>
              </div>
            </div>
            ${occ.itemId !== 'parc' ? `
            <div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-700/70">
              <span class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-0.5">${priLabel} :</span>
              ${swatches}
              ${hasSecondary ? `<span class="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-2 mr-0.5">${secLabel} :</span>${secSwatches}` : ''}
              ${isBuilding ? `<button type="button" onclick="window.quartierCustomizePlacement('${occ.id}', { lightStyle: '${occ.lightStyle === 'neon' ? 'warm' : 'neon'}' })" class="ml-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold ${occ.lightStyle === 'neon' ? 'text-cyan-300 border border-cyan-400/50' : 'text-amber-200'}">${occ.lightStyle === 'neon' ? '🌈 Néon' : '💡 Chaud'}</button>` : ''}
              <button type="button" title="Réinitialiser les couleurs" onclick="window.quartierCustomizePlacement('${occ.id}', { customColor: '', customSecondaryColor: '' })" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 font-bold">↺</button>
            </div>` : ''}
          </div>`;
        return;
      } else if (slot && !occ) {
        bar.classList.remove('hidden');
        bar.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span class="font-bold text-amber-200">Parcelle libre : <strong>${slot.label}</strong> (${slot.zone}) — Choisissez un bien compatible dans la boutique</span>
            <button type="button" onclick="window.quartierCancelAction()" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold">Désélectionner</button>
          </div>`;
        return;
      }
    }

    bar.classList.add('hidden');
    bar.innerHTML = '';
  }

  function renderShopTab(container, econ) {
    const selSlot = qState.selectedSlotId && !getPlacementOnSlot(qState.selectedSlotId) ? getSlotById(qState.selectedSlotId) : null;

    const cats = [
      { id: 'all', label: 'Tout' },
      { id: 'terrain', label: '🗺️ Terrains' },
      { id: 'logement', label: 'Logements' },
      { id: 'voiture', label: '🚗 Véhicules' },
      { id: 'mer_air', label: 'Mer & Air' },
      { id: 'cadre', label: '🎡 Loisirs & Vie' }
    ];

    const filtered = QUARTIER_CATALOG.filter(it => {
      if (qState.activeCategory !== 'all' && it.category !== qState.activeCategory) return false;
      if (selSlot && !it.slotTypes.includes(selSlot.type)) return false;
      return true;
    });

    const catPills = cats.map(c => `
      <button type="button" onclick="window.quartierSetCategory('${c.id}')"
        class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
          qState.activeCategory === c.id
            ? 'bg-blue-600 text-white shadow-xs'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
        }">${c.label}</button>
    `).join('');

    const subUnlockedFree = hasFreeSuburbSlot();
    const itemsHtml = filtered.length ? filtered.map(it => {
      const freeCompat = getActiveSlots().filter(s => it.slotTypes.includes(s.type) && !getPlacementOnSlot(s.id));
      const isSubSel = Boolean(selSlot && selSlot.type === 'suburb' && it.category === 'logement');
      const effPrice = getMinAvailablePrice(it, selSlot);
      const halfPrice = Math.round(it.price * 0.5);
      const showSubPill = !selSlot && it.category === 'logement' && subUnlockedFree;
      const isColLocked = Boolean(it.isCollector && !(typeof window.pfIsCollectorUnlocked === 'function' && window.pfIsCollectorUnlocked(it.id)));
      const canAfford = !isColLocked && !econ.isOverdraft && econ.balancePE >= effPrice;
      const hasSpace = freeCompat.length > 0;
      const canBuy = canAfford && hasSpace;
      const isSelectedItem = qState.pendingBuyItemId === it.id;
      const resale = Math.round((isSubSel ? halfPrice : it.price) * RESALE_RATIO);

      let btnLabel = it.isCollector ? 'Poser (Gratuit)' : 'Choisir parcelle';
      if (isColLocked) btnLabel = '🏆 Quête Coach IA';
      else if (econ.isOverdraft) btnLabel = 'Bloqué (Découvert)';
      else if (!hasSpace) btnLabel = 'Zone complète';
      else if (!canAfford) btnLabel = 'Solde insuffisant';
      else if (selSlot) btnLabel = isSubSel ? 'Poser (-50 %)' : 'Acheter & Poser ici';
      else if (isSelectedItem) btnLabel = 'Parcelle à cliquer…';
      else if (showSubPill && econ.balancePE < it.price) btnLabel = 'Poser en Banlieue (-50 %)';

      const clickHandler = selSlot
        ? `window.quartierBuyOnSelected('${it.id}', '${selSlot.id}')`
        : `window.quartierSelectBuyItem('${it.id}')`;

      const lockedByMoney = !canAfford;
      const missingPE = Math.max(0, effPrice - Math.max(0, econ.balancePE));
      const pctAvail = Math.max(0, Math.min(100, Math.round((Math.max(0, econ.balancePE) / Math.max(1, effPrice)) * 100)));

      return `
        <div class="pf-soft-panel p-3 rounded-xl border space-y-2 transition ${
          isSelectedItem
            ? 'bg-slate-50/90 dark:bg-slate-800/75 border-emerald-500 ring-2 ring-emerald-500/30'
            : (lockedByMoney
              ? 'bg-slate-100/70 dark:bg-slate-900/55 border-dashed border-slate-300/80 dark:border-slate-700/80 opacity-75'
              : 'bg-slate-50/80 dark:bg-slate-800/60 border-slate-200/70 dark:border-slate-700/70')
        }">
          <div class="space-y-1">
            <div class="text-xs font-extrabold flex items-start gap-1.5 leading-snug ${lockedByMoney ? 'text-slate-500 dark:text-slate-400' : ''}">
              <span class="text-base leading-none shrink-0 ${lockedByMoney ? 'grayscale opacity-70' : ''}">${it.icon}</span>
              <span>${lockedByMoney ? '🔒 ' : ''}${it.name}</span>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              ${isSubSel
                ? `<span class="inline-flex items-center gap-1.5"><span class="text-[10px] line-through text-slate-400">${formatPE(it.price)}</span><span class="text-xs font-display font-extrabold text-emerald-500">${formatPE(halfPrice)}</span><span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 text-[9px] font-extrabold">-50 % Banlieue</span></span>`
                : (it.isCollector ? `<span class="text-xs font-display font-extrabold ${isColLocked ? 'text-amber-500' : 'text-emerald-500'}">${isColLocked ? '🏆 Collector Coach IA' : '✨ Gratuit (Débloqué)'}</span>` : `<span class="text-xs font-display font-extrabold ${canAfford ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'}">${formatPE(it.price)}</span>`)}
              <span class="text-[10px] text-slate-400">Revente : ${formatPE(resale)}</span>
            </div>
            ${showSubPill ? `<div class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-teal-500/15 text-teal-700 dark:text-teal-300 text-[10px] font-bold">🏘️ Banlieue (-50 %) : ${formatPE(halfPrice)}</div>` : ''}
            <p class="text-[11px] text-slate-500 dark:text-slate-400">${it.desc}</p>
          </div>
          ${lockedByMoney ? `
          <div class="space-y-1">
            <div class="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <span>Manque ${formatPE(missingPE)}</span>
              <span>${pctAvail} %</span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div class="h-full rounded-full bg-gradient-to-r from-slate-400 to-blue-500" style="width:${pctAvail}%"></div>
            </div>
          </div>` : ''}
          <div class="flex items-center justify-between gap-2 pt-0.5">
            <span class="text-[10px] font-semibold text-slate-400">${it.zoneLabel} · ${freeCompat.length} libre${freeCompat.length > 1 ? 's' : ''}</span>
            <div class="flex items-center gap-1.5">
              ${canBuy && !selSlot ? `<button type="button" onclick="window.quartierAutoPlace('${it.id}')" title="Acheter et poser automatiquement sur une parcelle libre" class="px-2 py-1 rounded-lg text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 transition">Pose auto</button>` : ''}
              <button type="button" ${canBuy ? '' : 'disabled'} onclick="${clickHandler}"
                class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  canBuy
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:opacity-95 shadow-xs'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                }">${lockedByMoney && !econ.isOverdraft ? '🔒 Trop cher' : btnLabel}</button>
            </div>
          </div>
        </div>
      `;
    }).join('') : '<p class="text-xs text-slate-400 text-center py-6">Aucun bien compatible dans cette catégorie pour la parcelle sélectionnée.</p>';

    const showExts = !selSlot && (qState.activeCategory === 'terrain' || qState.activeCategory === 'all');
    const extsHtml = showExts ? TERRAIN_EXTENSIONS.map(ext => {
      const unlocked = isZoneUnlocked(ext.id);
      const canBuy = !unlocked && !econ.isOverdraft && econ.balancePE >= ext.price;
      return `
        <div class="pf-soft-panel p-3 rounded-xl bg-gradient-to-br from-emerald-500/10 to-teal-500/10 border ${unlocked ? 'border-emerald-500/40' : 'border-amber-400/50'} space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="text-xs font-extrabold flex items-center gap-1.5">
                <span class="text-base leading-none">${ext.icon}</span>
                <span class="truncate">${ext.name}</span>
              </div>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">${ext.desc}</p>
            </div>
            <div class="text-right shrink-0">
              <div class="text-xs font-display font-extrabold ${unlocked ? 'text-emerald-500' : (canBuy ? 'text-blue-600 dark:text-blue-400' : 'text-rose-500')}">${unlocked ? 'Débloqué ✓' : formatPE(ext.price)}</div>
            </div>
          </div>
          <div class="flex items-center justify-between gap-2 pt-0.5">
            <button type="button" onclick="window.quartierFocusExtension('${ext.id}')" class="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline">Voir sur la carte →</button>
            ${unlocked
              ? '<span class="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-500/20 text-emerald-600 dark:text-emerald-300">Actif ✓</span>'
              : `<button type="button" ${canBuy ? '' : 'disabled'} onclick="window.quartierBuyExtension('${ext.id}')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${canBuy ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-xs hover:opacity-95' : 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'}">${econ.isOverdraft ? 'Bloqué (Découvert)' : (canBuy ? 'Agrandir le quartier' : 'Solde insuffisant')}</button>`
            }
          </div>
        </div>
      `;
    }).join('') : '';

    const listBody = qState.activeCategory === 'terrain' ? extsHtml : (extsHtml + itemsHtml);

    container.innerHTML = `
      ${selSlot ? `<div class="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-500/15 border border-amber-300/60 dark:border-amber-500/30 text-[11px] font-semibold flex items-center justify-between gap-2">
        <span>Filtré pour : <strong>${selSlot.label}</strong></span>
        <button type="button" onclick="window.quartierCancelAction()" class="text-amber-700 dark:text-amber-300 underline font-bold">Tout voir</button>
      </div>` : ''}
      <div class="flex flex-wrap gap-1.5">${catPills}</div>
      <div class="space-y-2.5 overflow-y-auto pr-1">${listBody}</div>
    `;
  }

  function renderOwnedTab(container, q, econ) {
    if (q.placements.length === 0) {
      container.innerHTML = `
        <div class="text-center py-8 space-y-2">
          <p class="text-xs text-slate-400">Votre quartier est encore vierge.</p>
          <button type="button" onclick="window.quartierSetTab('shop')" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 text-white">Ouvrir la boutique</button>
        </div>`;
      return;
    }

    const rows = q.placements.map(p => {
      const it = getCatalogItem(p.itemId);
      const slot = getSlotById(p.slotId);
      const paid = Number(p.paidPrice || (it ? it.price : 0));
      const refund = Math.round(paid * RESALE_RATIO);
      const isExp = qState.expandedOwnedId === p.id;
      const isBld = it && it.category === 'logement';
      const hasSec = isBld || ['bateau_moteur', 'voilier', 'yacht', 'helicoptere'].includes(p.itemId);
      const priLbl = isBld ? 'Façade' : (it && it.category === 'mer_air' ? 'Coque' : 'Peinture');
      const secLbl = p.itemId === 'voilier' ? 'Voiles' : (isBld ? 'Toit' : 'Finition');
      const titleDisp = p.customName ? `${p.customName} <span class="font-normal text-slate-400">(${it ? it.name : p.itemId})</span>` : (it ? it.name : p.itemId);
      const priSw = ITEM_COLOR_PALETTE.map(c => `<button type="button" title="${c.label}" onclick="window.quartierCustomizePlacement('${p.id}', { customColor: '${c.hex}' })" class="w-5 h-5 rounded-full border-2 transition ${p.customColor === c.hex ? 'border-indigo-400 scale-110 ring-2 ring-indigo-400/40' : 'border-white/60 dark:border-slate-700'}" style="background:${c.hex}"></button>`).join('');
      const secSw = hasSec ? SECONDARY_COLOR_PALETTE.map(c => `<button type="button" title="${c.label}" onclick="window.quartierCustomizePlacement('${p.id}', { customSecondaryColor: '${c.hex}' })" class="w-5 h-5 rounded-full border-2 transition ${p.customSecondaryColor === c.hex ? 'border-sky-400 scale-110 ring-2 ring-sky-400/40' : 'border-white/60 dark:border-slate-700'}" style="background:${c.hex}"></button>`).join('') : '';
      const customBox = isExp ? `
        <div class="pt-2 mt-1 border-t border-slate-200/70 dark:border-slate-700/70 space-y-2.5 text-[11px]">
          <div>
            <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Surnom personnalisé</label>
            <input type="text" value="${String(p.customName || '').replace(/"/g, '&quot;')}" placeholder="Ex : Villa Soleil, Le Patri-Yacht..." onchange="window.quartierCustomizePlacement('${p.id}', { customName: this.value })" class="pf-input w-full px-2.5 py-1.5 text-xs font-bold rounded-lg" />
          </div>
          ${p.itemId !== 'parc' ? `
          <div>
            <span class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">${priLbl}</span>
            <div class="flex flex-wrap gap-1.5">${priSw}</div>
          </div>` : ''}
          ${hasSec ? `
          <div>
            <span class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">${secLbl}</span>
            <div class="flex flex-wrap gap-1.5">${secSw}</div>
          </div>` : ''}
          ${isBld ? `
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Éclairage nocturne</span>
            <div class="inline-flex gap-1">
              <button type="button" onclick="window.quartierCustomizePlacement('${p.id}', { lightStyle: 'warm' })" class="px-2 py-0.5 rounded-lg text-[10px] font-bold ${p.lightStyle !== 'neon' ? 'bg-amber-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-400'}">💡 Chaud</button>
              <button type="button" onclick="window.quartierCustomizePlacement('${p.id}', { lightStyle: 'neon' })" class="px-2 py-0.5 rounded-lg text-[10px] font-bold ${p.lightStyle === 'neon' ? 'bg-cyan-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-400'}">🌈 Néon</button>
            </div>
          </div>` : ''}
        </div>` : '';

      return `
        <div class="pf-soft-panel p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2">
          <div class="flex items-start justify-between gap-2">
            <button type="button" onclick="window.quartierFocusSlot('${p.slotId}')" class="text-left min-w-0 hover:underline">
              <div class="text-xs font-extrabold leading-snug">${it ? it.icon : ''} ${titleDisp}</div>
              <div class="text-[10px] text-slate-400">${slot ? `${slot.label} (${slot.zone})` : p.slotId}</div>
            </button>
            <div class="text-right shrink-0">
              <div class="text-xs font-bold">${formatPE(paid)}</div>
              <div class="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">Revente : +${formatPE(refund)}</div>
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-end gap-1.5">
            ${(it && (it.category === 'voiture' || it.category === 'mer_air' || p.itemId === 'grande_roue' || p.itemId === 'montagne_russe')) ? `<button type="button" onclick="window.quartierDrivePlacement('${p.id}')" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-emerald-500 hover:bg-emerald-600 text-white transition">${p.itemId === 'grande_roue' ? '🎡 Tour 360°' : (p.itemId === 'montagne_russe' ? '🎢 Embarquer' : (p.itemId === 'moto' ? '🏍️ Piloter' : (p.itemId === 'scooter' ? '🛵 Conduire' : (it.category === 'voiture' ? '🚗 Conduire' : (p.itemId === 'helicoptere' ? '🚁 Piloter' : (p.itemId === 'jet_prive' ? '✈️ Décoller' : '⛵ Naviguer'))))))}</button>` : ''}
            ${(['tennis', 'football', 'petanque', 'basket'].includes(p.itemId)) ? `<button type="button" onclick="window.quartierPlaySportChallenge('${p.itemId}', '${p.id}')" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-emerald-500 hover:bg-emerald-600 text-white transition">${p.itemId === 'tennis' ? '🎾 Jouer' : (p.itemId === 'football' ? '⚽ Penalty' : (p.itemId === 'petanque' ? '⚪ Pétanque' : '🏀 Basket'))}</button>` : ''}
            <button type="button" onclick="window.quartierToggleOwnedCustomize('${p.id}')" class="px-2 py-1 rounded-lg text-[10px] font-bold transition ${isExp ? 'bg-indigo-600 text-white' : 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'}">🎨 Style</button>
            <button type="button" onclick="window.quartierRotatePlacement('${p.id}')" class="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-200/80 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 transition">↻</button>
            <button type="button" onclick="window.quartierStartMove('${p.id}')" class="px-2 py-1 rounded-lg text-[10px] font-bold bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 transition">↔ Déplacer</button>
            <button type="button" onclick="window.quartierSellPlacement('${p.id}')" class="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-500 hover:bg-rose-600 text-white transition">Vendre</button>
          </div>
          ${customBox}
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-500/10 border border-indigo-200/60 dark:border-indigo-500/25 flex items-center justify-between text-xs">
        <span class="font-semibold text-slate-600 dark:text-slate-300">Valeur totale (${q.placements.length} biens)</span>
        <span class="font-display font-extrabold text-indigo-600 dark:text-indigo-300">${formatPE(econ.assetsValuePE)}</span>
      </div>
      <div class="space-y-2.5 overflow-y-auto pr-1">${rows}</div>
    `;
  }

  function renderTrophiesTab(container, trophies) {
    const cards = trophies.map(tr => {
      const badgeCls = tr.level === 3
        ? 'bg-amber-400/20 text-amber-500 border-amber-400/40'
        : (tr.level === 2
          ? 'bg-slate-300/25 text-slate-500 dark:text-slate-200 border-slate-400/40'
          : (tr.level === 1
            ? 'bg-orange-500/20 text-orange-600 dark:text-orange-300 border-orange-400/40'
            : 'bg-slate-200/60 dark:bg-slate-800 text-slate-400 border-slate-300/40'));

      const valLabel = tr.isCount
        ? `${tr.value} objectif${tr.value > 1 ? 's' : ''} atteint${tr.value > 1 ? 's' : ''}`
        : (typeof formatEuroRound === 'function' ? formatEuroRound(tr.value) : `${Math.round(tr.value)} €`);
      const nextLabel = tr.nextThreshold
        ? (tr.isCount ? `Prochain palier : ${tr.nextThreshold} objectif(s)` : `Prochain palier : ${typeof formatEuroRound === 'function' ? formatEuroRound(tr.nextThreshold) : tr.nextThreshold + ' €'}`)
        : 'Palier maximum Or atteint !';

      return `
        <div onclick="window.quartierFocusTrophy('${tr.id}')" class="pf-soft-panel p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 hover:border-blue-400 cursor-pointer space-y-1.5 transition">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-xs font-extrabold truncate">${tr.name}</div>
              <div class="text-[10px] text-slate-400">${tr.envelopeLabel} · ${tr.zone}</div>
            </div>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${badgeCls}">${tr.levelName}</span>
          </div>
          <div class="text-[11px] font-semibold text-slate-600 dark:text-slate-300">${tr.tierLabel}</div>
          <div class="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
            <span>Actuel : <strong class="${tr.isCount ? '' : 'pf-secret'} text-slate-600 dark:text-slate-200">${valLabel}</strong></span>
            <span>${nextLabel}</span>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <p class="text-[11px] text-slate-500 dark:text-slate-400">Ces 6 monuments gratuits reflètent vos vraies enveloppes PatriFlow (y compris l’Assurance-Vie) et évoluent en Bronze, Argent et Or. Cliquez pour zoomer.</p>
      <div class="space-y-2.5 overflow-y-auto pr-1">${cards}</div>
    `;
  }

  function renderBonusesTab(container, bonusSt, q) {
    const monthLbl = typeof formatMonthLabel === 'function' ? formatMonthLabel(bonusSt.monthStr) : bonusSt.monthStr;
    const tiersHtml = SAVINGS_BONUS_TIERS.map(t => {
      const reached = bonusSt.hasIncome && bonusSt.realRate >= t.minPct;
      const claimed = bonusSt.alreadyClaimed >= t.totalBonus;
      return `
        <div class="flex items-center justify-between px-3 py-2 rounded-xl text-xs ${reached ? 'bg-emerald-50/80 dark:bg-emerald-500/15 border border-emerald-300/60 dark:border-emerald-500/30' : 'bg-slate-100/70 dark:bg-slate-800/50 border border-transparent'}">
          <span class="font-bold ${reached ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400'}">${t.label}</span>
          <span class="font-extrabold ${claimed ? 'text-emerald-600 dark:text-emerald-400' : ''}">${claimed ? '✓ Réclamé' : `+${formatPE(t.totalBonus)}`}</span>
        </div>
      `;
    }).join('');

    const streakDots = bonusSt.streakDetails.map(d => `
      <div class="flex-1 p-2 rounded-xl text-center text-[10px] font-bold border ${d.ok ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 border-slate-200/70 dark:border-slate-700 text-slate-400'}">
        <div>${d.month}</div>
        <div class="text-xs font-extrabold mt-0.5">${d.rate.toFixed(0)} %</div>
      </div>
    `).join('');

    const historyHtml = (q.history || []).slice(0, 8).map(h => `
      <div class="flex items-center justify-between text-[11px] py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
        <span class="truncate text-slate-600 dark:text-slate-300">${h.label}</span>
        <span class="font-extrabold shrink-0 ml-2 ${h.delta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}">${h.delta >= 0 ? '+' : ''}${formatPE(h.delta)}</span>
      </div>
    `).join('') || '<p class="text-[11px] text-slate-400 text-center py-2">Aucun mouvement P€ enregistré.</p>';

    container.innerHTML = `
      <div class="p-3.5 rounded-xl bg-gradient-to-br from-emerald-500/10 to-teal-500/10 border border-emerald-400/30 space-y-2.5">
        <div class="flex items-center justify-between text-xs">
          <span class="font-extrabold">Taux d'épargne réel (${monthLbl})</span>
          <span class="px-2 py-0.5 rounded-full font-extrabold bg-emerald-600 text-white">${bonusSt.realRate.toFixed(1).replace('.', ',')} %</span>
        </div>
        <p class="text-[11px] text-slate-500 dark:text-slate-400">
          ${bonusSt.hasIncome
            ? `Épargné : <span class="pf-secret font-bold">${typeof formatEuro === 'function' ? formatEuro(bonusSt.epargne) : bonusSt.epargne + ' €'}</span> / Revenus : <span class="pf-secret font-bold">${typeof formatEuro === 'function' ? formatEuro(bonusSt.revenus) : bonusSt.revenus + ' €'}</span>`
            : 'Ajoutez au moins un revenu et un virement Épargne dans l’onglet Budget sur ce mois pour débloquer le coffre.'}
        </p>
        <div class="space-y-1.5">${tiersHtml}</div>
        <button type="button" ${bonusSt.claimableComplement > 0 ? '' : 'disabled'} onclick="window.quartierClaimBonus()"
          class="w-full py-2.5 rounded-xl text-xs font-extrabold transition ${
            bonusSt.claimableComplement > 0
              ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md hover:opacity-95'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
          }">
          ${bonusSt.claimableComplement > 0 ? `🎁 Réclamer +${formatPE(bonusSt.claimableComplement)}` : (bonusSt.alreadyClaimed > 0 ? `Palier du mois déjà réclamé (${formatPE(bonusSt.alreadyClaimed)})` : 'Atteignez 20 % d’épargne réelle')}
        </button>
      </div>

      <div class="p-3.5 rounded-xl bg-violet-50/70 dark:bg-violet-500/10 border border-violet-300/50 dark:border-violet-500/30 space-y-2">
        <div class="flex items-center justify-between text-xs font-extrabold">
          <span>🔥 Série Discipline (3 mois ≥ 20 %)</span>
          <span class="text-violet-600 dark:text-violet-300">${bonusSt.streakCount} / 3</span>
        </div>
        <div class="flex gap-1.5">${streakDots}</div>
        <button type="button" ${bonusSt.streakClaimable > 0 ? '' : 'disabled'} onclick="window.quartierClaimStreak()"
          class="w-full py-2 rounded-xl text-xs font-bold transition ${
            bonusSt.streakClaimable > 0
              ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm hover:opacity-95'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
          }">
          ${bonusSt.streakClaimable > 0 ? `🏆 Réclamer coffre Série (+${formatPE(STREAK_BONUS_PE)})` : (bonusSt.streakAlreadyClaimed ? 'Coffre Série déjà réclamé ✓' : `+${formatPE(STREAK_BONUS_PE)} après 3 mois consécutifs`)}
        </button>
      </div>

      <div class="space-y-2">
        <div class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">🎯 Défis du Maire</div>
        <div class="space-y-1.5">
          ${getMayorQuestsStatus().map(qu => `
            <div class="p-2.5 rounded-xl border text-xs space-y-1.5 ${qu.claimed ? 'bg-emerald-50/50 dark:bg-emerald-500/10 border-emerald-400/30' : (qu.done ? 'bg-amber-50/70 dark:bg-amber-500/15 border-amber-400/50' : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200/60 dark:border-slate-700/60')}">
              <div class="flex items-center justify-between gap-2">
                <span class="font-extrabold">${qu.title}</span>
                <span class="font-display font-extrabold text-[11px] ${qu.claimed ? 'text-emerald-500' : 'text-blue-600 dark:text-blue-400'}">${qu.claimed ? '✓ Réclamé' : `+${formatPE(qu.reward)}`}</span>
              </div>
              <p class="text-[10px] text-slate-500 dark:text-slate-400">${qu.desc}</p>
              <div class="flex items-center justify-between gap-2 pt-0.5">
                <span class="text-[10px] font-semibold text-slate-400">${qu.progressText}</span>
                ${qu.done && !qu.claimed
                  ? `<button type="button" onclick="window.quartierClaimQuest('${qu.key}')" class="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs hover:opacity-95 transition">🎁 Réclamer</button>`
                  : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="space-y-1">
        <div class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Derniers mouvements P€</div>
        <div class="max-h-32 overflow-y-auto pr-1">${historyHtml}</div>
      </div>
    `;
  }

  // ==========================================================================
  // 14. API GLOBALE EXPOSÉE À APP.JS ET AUX HANDLERS HTML
  // ==========================================================================

  window.renderQuartierView = function () {
    ensureQuartierState();
    resumeQuartier3D();
    if (qState.initialized) {
      rebuildTerrainExtensions();
      rebuildDailyTreasure();
      rebuildQuartierSavingsTree();
      updateMilestoneEventsVisibility();
      buildSlotPads();
      buildTrophyMeshes();
      checkGoalCelebrations();
      rebuildPlacedMeshes();
      applySceneAtmosphere();
      updateSlotHighlights();
      if (typeof window._Q3D_onEnterView === 'function') window._Q3D_onEnterView();
    }
    renderQuartierHUD();
  };

  window.renderQuartierHUD = renderQuartierHUD;
  window.pauseQuartier3D = pauseQuartier3D;
  window.resizeQuartier3D = resizeQuartier3D;
  window.syncQuartierTheme = function () {
    applySceneAtmosphere();
    rebuildQuartierSavingsTree();
  };
  window._Q3D_rebuildSavingsTree = rebuildQuartierSavingsTree;

  window.quartierSetTab = function (tab) {
    qState.activeTab = tab;
    qState.drawerOpen = true;
    if (typeof playFX === 'function') playFX('tab');
    renderQuartierHUD();
  };

  window.quartierSetCategory = function (cat) {
    qState.activeCategory = cat;
    renderQuartierHUD();
  };

  window.quartierSelectBuyItem = function (itemId) {
    qState.movingPlacementId = null;
    qState.pendingBuyItemId = (qState.pendingBuyItemId === itemId) ? null : itemId;
    if (typeof playFX === 'function') playFX('tab');
    updateSlotHighlights();
    renderQuartierHUD();
  };

  window.quartierBuyOnSelected = function (itemId, slotId) {
    buyAndPlaceItem(itemId, slotId);
  };

  window.quartierAutoPlace = function (itemId) {
    const it = getCatalogItem(itemId);
    if (!it) return;
    const econ = getQuartierEconomy();
    const compatFree = getActiveSlots().filter(s => it.slotTypes.includes(s.type) && !getPlacementOnSlot(s.id));
    const affordable = compatFree.find(s => econ.balancePE >= getEffectiveItemPrice(it, s));
    const freeSlot = affordable || compatFree[0];
    if (!freeSlot) {
      if (typeof showToast === 'function') showToast('Plus aucune parcelle libre compatible.', 'error');
      return;
    }
    buyAndPlaceItem(itemId, freeSlot.id);
  };

  window.quartierCancelAction = function () {
    qState.pendingBuyItemId = null;
    qState.movingPlacementId = null;
    qState.selectedSlotId = null;
    qState.selectedExtId = null;
    qState.selectedTrophyId = null;
    updateSlotHighlights();
    renderQuartierHUD();
  };
  window.quartierCustomizePlacement = setPlacementCustomization;
  window.quartierToggleOwnedCustomize = function (pid) {
    qState.expandedOwnedId = qState.expandedOwnedId === pid ? null : pid;
    if (typeof playFX === 'function') playFX('tab');
    renderQuartierHUD();
  };

  window.quartierRotatePlacement = rotatePlacementById;
  window.quartierStartMove = startMovePlacement;
  window.quartierSellPlacement = sellPlacementById;
  window.quartierClaimBonus = claimMonthlySavingsBonus;
  window.quartierClaimStreak = claimStreakBonus;

  window.quartierFocusSlot = function (slotId) {
    const slot = getSlotById(slotId);
    if (!slot) return;
    qState.selectedSlotId = slotId;
    focusCameraOnPoint(slot.x, slot.y, slot.z, 28);
    updateSlotHighlights();
    renderQuartierHUD();
  };

  window.quartierFocusTrophy = function (trophyId) {
    const tr = TROPHY_DEFS.find(t => t.id === trophyId);
    if (!tr) return;
    focusCameraOnPoint(tr.x, tr.y + 1.5, tr.z, 24);
  };

  window.quartierSetCameraPreset = function (presetName) {
    applyCameraPreset(presetName);
    if (typeof playFX === 'function') playFX('tab');
  };

  window.quartierZoomCamera = function (factor) {
    zoomQuartierCamera(factor);
  };

  window.quartierToggleDrawer = function (forceState) {
    qState.drawerOpen = typeof forceState === 'boolean' ? forceState : !qState.drawerOpen;
    if (typeof playFX === 'function') playFX('tab');
    renderQuartierHUD();
  };

  window.quartierToggleVisualStyle = function () {
    if (!window.PatriFlowAssetsV8) return;
    if (window.PatriFlowAssetsV8.isFileProtocol()) {
      const fileNotice = document.getElementById('q-file-protocol-notice');
      if (fileNotice) fileNotice.classList.remove('hidden');
      if (typeof showToast === 'function') showToast('Lancez Lancer_PatriFlow.bat (Windows) ou .command (Mac) pour activer les modes Kenney 3D & Réaliste (.glb)', 'info');
      return;
    }
    const next = window.PatriFlowAssetsV8.toggleVisualStyle();
    if (typeof playFX === 'function') playFX('tab');

    const applyWorldRebuild = function () {
      rebuildTerrainTrees();
      rebuildTerrainExtensions();
      rebuildPlacedMeshes();
      applySceneAtmosphere();
      if (typeof window._Q3D_onAssetsReady === 'function') window._Q3D_onAssetsReady();
      renderQuartierHUD();
    };

    if (next === 'realistic') {
      const st = window.PatriFlowAssetsV8.getStatus();
      if (st.realLoadStatus !== 'ready') {
        renderQuartierHUD();
        if (typeof showToast === 'function') showToast('Chargement du pack 3D Réaliste (35 modèles : véhicules, bâtiments & habitants)… 🌍', 'info');
        window.PatriFlowAssetsV8.preloadRealistic(function (ok) {
          applyWorldRebuild();
          if (typeof showToast === 'function') {
            showToast(ok ? 'Monde Réaliste activé (35 modèles 3D HD & habitants animés) 🌍' : 'Pack Réaliste indisponible hors-ligne — repli Kenney actif.', ok ? 'success' : 'info');
          }
        }, function () {
          renderQuartierHUD();
        });
        return;
      }
      applyWorldRebuild();
      if (typeof showToast === 'function') showToast('Monde Réaliste activé 🌍', 'info');
      return;
    }

    applyWorldRebuild();
    if (typeof showToast === 'function') {
      showToast(next === 'kenney' ? 'Monde Kenney 3D activé (style Nintendo) 🎮' : 'Monde Classique procédural activé 🧱', 'info');
    }
  };

  window.quartierCycleQuality = function () {
    if (!window.PatriFlowAssetsV8) return;
    window.PatriFlowAssetsV8.cycleQuality();
    const qp = window.PatriFlowAssetsV8.getQualityProfile();
    if (typeof playFX === 'function') playFX('tab');
    if (renderer) {
      window.PatriFlowAssetsV8.applyQualityToRenderer(renderer, sunLight, scene);
      applySceneAtmosphere();
      resizeQuartier3D();
      if (typeof window.refreshAnalyses3DQuality === 'function') window.refreshAnalyses3DQuality();
    }
    renderQuartierHUD();
    if (typeof showToast === 'function') showToast('Qualité 3D : ' + qp.icon + ' ' + qp.label, 'info');
  };

  window.quartierCycleLightMode = function () {
    const order = ['auto', 'day', 'sunset', 'night'];
    const cur = order.indexOf(qState.lightMode || 'auto');
    qState.lightMode = order[(cur + 1) % order.length];
    if (typeof playFX === 'function') playFX('tab');
    applySceneAtmosphere();
    renderQuartierHUD();
    const labels = { auto: 'Lumière synchronisée au thème PatriFlow', day: 'Ambiance Jour ensoleillé ☀️', sunset: 'Ambiance Coucher de soleil doré 🌇', night: 'Ambiance Nuit étoilée 🌙' };
    if (typeof showToast === 'function') showToast(labels[qState.lightMode], 'info');
  };

  window.quartierToggleFullscreen = function () {
    const card = document.getElementById('q-stage-card');
    if (!card) return;
    const isNativeFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if (isNativeFs) {
      (document.exitFullscreen || document.webkitExitFullscreen || (() => {})).call(document);
      card.classList.remove('q-pseudo-fullscreen');
    } else if (card.classList.contains('q-pseudo-fullscreen')) {
      card.classList.remove('q-pseudo-fullscreen');
    } else if (card.requestFullscreen) {
      card.requestFullscreen().catch(() => card.classList.add('q-pseudo-fullscreen'));
    } else if (card.webkitRequestFullscreen) {
      card.webkitRequestFullscreen();
    } else {
      card.classList.add('q-pseudo-fullscreen');
    }
    setTimeout(resizeQuartier3D, 120);
    setTimeout(resizeQuartier3D, 320);
  };

  document.addEventListener('fullscreenchange', () => {
    setTimeout(resizeQuartier3D, 80);
  });

  window.quartierTakePhoto = function () {
    if (!qState.initialized || !renderer || !scene || !camera) return;
    // Masquer temporairement les pastilles de parcelles pour une carte postale propre
    const prevVis = {};
    Object.entries(slotMeshes).forEach(([k, m]) => {
      prevVis[k] = m.visible;
      m.visible = false;
    });
    renderer.render(scene, camera);
    let dataUrl = '';
    try {
      dataUrl = renderer.domElement.toDataURL('image/png');
    } catch (e) {}
    Object.entries(slotMeshes).forEach(([k, m]) => {
      m.visible = prevVis[k];
    });
    renderer.render(scene, camera);

    // Effet visuel flash doux
    const flash = document.getElementById('q-photo-flash-layer');
    if (flash) {
      flash.classList.remove('hidden', 'q-photo-flash');
      void flash.offsetWidth;
      flash.classList.add('q-photo-flash');
      setTimeout(() => flash.classList.add('hidden'), 480);
    }

    if (dataUrl) {
      const a = document.createElement('a');
      const dStr = typeof getLocalTodayStr === 'function' ? getLocalTodayStr() : new Date().toISOString().slice(0, 10);
      a.href = dataUrl;
      a.download = `patriflow-quartier-${dStr}.png`;
      a.click();
      if (typeof playFX === 'function') playFX('success');
      if (typeof showToast === 'function') showToast('📷 Carte postale PNG de votre quartier enregistrée !', 'success');
    }
  };

  window.quartierBuyExtension = buyTerrainExtension;
  window.quartierSetPlacementColor = setPlacementColor;
  window.quartierFocusExtension = function (extId) {
    const ext = TERRAIN_EXTENSIONS.find(e => e.id === extId);
    if (!ext) return;
    qState.selectedExtId = isZoneUnlocked(ext.id) ? null : ext.id;
    focusCameraOnPoint(ext.focus[0], ext.focus[1], ext.focus[2], ext.focus[3]);
    renderQuartierHUD();
  };

  window.quartierSetDifficulty = function (modeId) {
    const q = ensureQuartierState();
    if (!q || !DIFFICULTY_MODES[modeId]) return;
    q.difficulty = modeId;
    if (typeof saveState === 'function') saveState();
    if (typeof playFX === 'function') playFX('tab');
    applySceneAtmosphere();
    renderQuartierHUD();
    const d = DIFFICULTY_MODES[modeId];
    if (typeof showToast === 'function') showToast(`Mode ${d.label} activé (${d.rateText}) !`, 'info');
  };

  window.quartierClaimQuest = claimMayorQuest;
  window.quartierClaimDailyTreasure = claimDailyTreasure;
  window.quartierFocusTreasure = function () {
    const sp = getDailyTreasurePos();
    if (!sp) return;
    focusCameraOnPoint(sp.x, sp.y + 1, sp.z, 22);
    if (typeof playFX === 'function') playFX('tab');
    if (typeof showToast === 'function') showToast(`🪙 Indice : cherchez le coffre doré près de « ${sp.hint} » et cliquez dessus !`, 'info');
  };

  function getBuildingColliders() {
    const q = ensureQuartierState();
    const list = [];
    const solidDims = {
      yourte: { hx: 2.3, hz: 2.3 },
      studio: { hx: 2.0, hz: 1.9 },
      studio_moderne: { hx: 2.4, hz: 2.1 },
      maison: { hx: 2.4, hz: 2.2 },
      immeuble: { hx: 2.9, hz: 2.6 },
      villa: { hx: 3.1, hz: 2.3, offZ: -1.4 },
      manoir: { hx: 3.8, hz: 2.4, offZ: -0.7 },
      tour: { hx: 3.3, hz: 3.3 },
      gratte_ciel: { hx: 3.9, hz: 3.7 },
      cafe: { hx: 2.5, hz: 1.7, offZ: -1.1 },
      grande_roue: { hx: 2.2, hz: 1.7 },
      montagne_russe: { hx: 3.7, hz: 3.3 }
    };
    (q && q.placements ? q.placements : []).forEach(p => {
      const dims = solidDims[p.itemId];
      if (!dims) return;
      const slot = getSlotById(p.slotId);
      if (!slot) return;
      const rot90 = ((Number(p.rotation) || 0) % 180) !== 0;
      const hx = rot90 ? dims.hz : dims.hx;
      const hz = rot90 ? dims.hx : dims.hz;
      const cx = slot.x;
      const cz = slot.z + (dims.offZ || 0);
      list.push({ minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz, y: slot.y });
    });
    TROPHY_DEFS.forEach(tr => {
      if (tr.id === 'arche') {
        // Les 2 colonnes de l'Arche bloquent, le passage central reste libre
        list.push({ minX: tr.x - 2.45, maxX: tr.x - 1.45, minZ: tr.z - 0.55, maxZ: tr.z + 0.55, y: tr.y });
        list.push({ minX: tr.x + 1.45, maxX: tr.x + 2.45, minZ: tr.z - 0.55, maxZ: tr.z + 0.55, y: tr.y });
        return;
      }
      list.push({ minX: tr.x - 2.1, maxX: tr.x + 2.1, minZ: tr.z - 2.1, maxZ: tr.z + 2.1, y: tr.y });
    });
    // Arbre de l'Épargne 3D (place centrale)
    list.push({ minX: -14.4, maxX: -11.6, minZ: -3.4, maxZ: -0.6, y: 0.25 });

    // Helper cylindre/poteau fin (lampadaires, troncs, parasols, pylônes)
    const addPost = (px, pz, r = 0.22, yVal = 0.25) => {
      list.push({ minX: px - r, maxX: px + r, minZ: pz - r, maxZ: pz + r, y: yVal, isPost: true });
    };

    // Lampadaires de la promenade côtière
    [-20, -10, 0, 10, 20].forEach(lx => addPost(lx, 11.4, 0.22, 0.25));
    // Palmiers & pins côtiers principaux
    [[-26, 12.6], [-19, 12.8], [-10, 12.8], [9, 12.8], [19, 12.8], [27, 10.5], [39, -8.5], [42, 9.5]].forEach(([tx, tz]) => addPost(tx, tz, 0.30, 0.25));
    [[-26, -24], [-22, -27], [-9, -27.5], [8, -27.5], [22, -26.5], [26, -22]].forEach(([tx, tz]) => addPost(tx, tz, 0.32, 2.60));

    // Extension Ouest : lampadaires & palmiers
    if (isZoneUnlocked('ext_west')) {
      [-34, -44].forEach(lx => addPost(lx, 11.4, 0.22, 0.25));
      [[-34, 12.8], [-44, 12.8], [-49.5, 12.6]].forEach(([tx, tz]) => addPost(tx, tz, 0.30, 0.25));
    }

    // Extension Circuit : Grande Tribune, Tour Race Control, portique de départ & projecteurs
    if (isZoneUnlocked('ext_circuit')) {
      list.push({ minX: -80.4, maxX: -63.6, minZ: -38.9, maxZ: -34.2, y: 0.25 }); // Grande Tribune
      list.push({ minX: -62.2, maxX: -57.8, minZ: -39.5, maxZ: -35.5, y: 0.25 }); // Tour Race Control
      addPost(-62, -16.2, 0.32, 0.25);
      addPost(-62, -23.8, 0.32, 0.25);
      [[-84, -16], [-44, -16], [-84, -53], [-50, -53]].forEach(([lx, lz]) => addPost(lx, lz, 0.24, 0.25));
    }

    // Extension Grand Golf : Club-House (bâtiment principal, terrasse libre!), parasols, lampadaires & pins
    if (isZoneUnlocked('ext_golf')) {
      list.push({ minX: 29.6, maxX: 38.4, minZ: -69.8, maxZ: -64.6, y: 1.30 }); // Murs du Club-House
      [-3.8, -1.3, 1.3, 3.8].forEach(cx => addPost(34 + cx, -63.2, 0.20, 1.30)); // Colonnes terrasse
      [[29.5, -63.6], [38.5, -63.6]].forEach(([px, pz]) => addPost(px, pz, 0.20, 1.30)); // Parasols
      [[27, -62.5], [40, -62.5], [16, -93.5], [46, -93.5]].forEach(([lx, lz]) => addPost(lx, lz, 0.22, 1.10));
      [[5, -63], [5, -83], [20, -94], [38, -94], [55, -92], [55, -63]].forEach(([tx, tz]) => addPost(tx, tz, 0.35, 1.10));
    }

    // Extension Banlieue : lampadaires sur trottoirs & pylônes des 2 Grands Ponts Suspendus
    if (isZoneUnlocked('ext_suburb')) {
      [-4, -20, -36, -52, -68].forEach(lz => addPost(-122.2, lz, 0.22, 2.47));
      [-114, -96, -78, -60, -42, -24].forEach(lx => addPost(lx, -86.8, 0.22, 2.47));
      // Pylônes du Pont Ouest (hors chaussée centrale)
      [-68.0, -96.0].forEach(tx => {
        [-2.5, 2.5].forEach(tz => addPost(tx, 9.4 + tz, 0.58, 6.0));
      });
      // Pylônes du Pont Nord (hors chaussée centrale)
      [-50.5, -72.2].forEach(tz => {
        [-2.5, 2.5].forEach(tx => addPost(-24.0 + tx, tz, 0.58, 6.0));
      });
    }

    return list;
  }

  window._Q3D = {
    getScene: () => scene,
    getCamera: () => camera,
    getRenderer: () => renderer,
    getCamCtrl: () => camCtrl,
    getQState: () => qState,
    ensureQuartierState,
    isZoneUnlocked,
    getCityStats,
    getDailyTreasurePos,
    getBuildingColliders,
    getQuartierEconomy,
    formatPE,
    getCatalogItem,
    getSlotById,
    getPlacementById,
    getPlacementOnSlot,
    getPlacementGroups: () => placementGroups,
    getSlotMeshes: () => slotMeshes,
    QUARTIER_SLOTS,
    QUARTIER_CATALOG,
    mat,
    addBox,
    addCyl,
    focusCameraOnPoint,
    applyCameraPreset,
    rebuildPlacedMeshes,
    updateSlotHighlights,
    getTrophiesStatus,
    addChallengeRewardPE,
    rebuildBayBillboard,
    setAerialExposure(factor) {
      qState.aerialExposure = Math.max(0.55, Math.min(1.0, Number(factor) || 1.0));
      if (sunLight) sunLight.intensity = (qState.baseSunInt || 1.15) * qState.aerialExposure;
      if (hemiLight) hemiLight.intensity = (qState.baseHemiInt || 0.65) * (0.3 + 0.7 * qState.aerialExposure);
    },
    applySceneAtmosphere,
    renderQuartierHUD
  };
})();
