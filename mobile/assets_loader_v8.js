/* ============================================================================
 * PatriFlow v9.1.0 — Moteur d'Assets 3D Kenney (.glb) & Qualité GPU
 * ============================================================================
 * - Charge et met en cache les 20 modèles .glb autonomes (CC0 Kenney)
 * - Clonage squelettique complet (SkinnedMesh) pour AnimationMixer multi-acteurs
 * - Recoloration intelligente préservant le rendu colormap Nintendo/Kenney
 * - Repli automatique 100 % sans erreur vers le style Classique (file:// ou offline)
 * - Sélecteur de qualité graphique (Éco / Standard / Ultra) + Style (Kenney / Classique)
 * ============================================================================ */

(function () {
  'use strict';

  const QUALITY_KEY = 'patriflow_quality_v8';
  const STYLE_KEY = 'patriflow_style_v8';

  const QUALITY_PROFILES = {
    eco: {
      id: 'eco',
      label: 'Éco',
      icon: '🍃',
      maxPixelRatio: 1.0,
      shadows: false,
      shadowSize: 512,
      envIntensity: 0.78,
      exposure: 1.02,
      toneMapping: true
    },
    standard: {
      id: 'standard',
      label: 'Standard',
      icon: '⚡',
      maxPixelRatio: 1.5,
      shadows: true,
      shadowSize: 1024,
      envIntensity: 1.05,
      exposure: 1.06,
      toneMapping: true
    },
    ultra: {
      id: 'ultra',
      label: 'Ultra',
      icon: '✨',
      maxPixelRatio: 2.0,
      shadows: true,
      shadowSize: 2048,
      envIntensity: 1.28,
      exposure: 1.10,
      toneMapping: true
    }
  };

  const MODEL_MANIFEST = {
    char_male_a: 'assets/glb/char_male_a.glb',
    char_male_b: 'assets/glb/char_male_b.glb',
    char_female_a: 'assets/glb/char_female_a.glb',
    char_female_b: 'assets/glb/char_female_b.glb',
    car_sedan: 'assets/glb/car_sedan.glb',
    car_suv: 'assets/glb/car_suv.glb',
    car_sport: 'assets/glb/car_sport.glb',
    car_supercar: 'assets/glb/car_supercar.glb',
    house_studio: 'assets/glb/house_studio.glb',
    house_studio_mod: 'assets/glb/house_studio_mod.glb',
    house_maison: 'assets/glb/house_maison.glb',
    house_villa: 'assets/glb/house_villa.glb',
    house_manoir: 'assets/glb/house_manoir.glb',
    boat_motor: 'assets/glb/boat_motor.glb',
    boat_sail: 'assets/glb/boat_sail.glb',
    boat_yacht: 'assets/glb/boat_yacht.glb',
    tree_oak: 'assets/glb/tree_oak.glb',
    tree_pine: 'assets/glb/tree_pine.glb',
    tree_palm: 'assets/glb/tree_palm.glb',
    rock_large: 'assets/glb/rock_large.glb',
    car_kart: 'assets/glb/car_kart.glb',
    car_van: 'assets/glb/car_van.glb',
    car_suv_lux: 'assets/glb/car_suv_lux.glb',
    car_hypercar: 'assets/glb/car_hypercar.glb',
    boat_offshore: 'assets/glb/boat_offshore.glb',
    boat_house: 'assets/glb/boat_house.glb',
    boat_megayacht: 'assets/glb/boat_megayacht.glb',
    house_architecte: 'assets/glb/house_architecte.glb'
  };

  const cache = {};
  let loadStatus = 'idle';
  let loadedCount = 0;
  const totalCount = Object.keys(MODEL_MANIFEST).length;
  const readyCallbacks = [];

  function isFileProtocol() {
    try {
      return typeof window !== 'undefined' && window.location && window.location.protocol === 'file:';
    } catch (_) {
      return false;
    }
  }

  function detectDefaultQuality() {
    try {
      const saved = localStorage.getItem(QUALITY_KEY);
      if (saved && QUALITY_PROFILES[saved]) return saved;
    } catch (_) {}
    const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) ? navigator.hardwareConcurrency : 6;
    const isSmall = typeof window !== 'undefined' && window.innerWidth < 768;
    if (isSmall && cores <= 4) return 'eco';
    return 'standard';
  }

  function detectDefaultStyle() {
    try {
      const saved = localStorage.getItem(STYLE_KEY);
      if (saved === 'kenney' || saved === 'classic' || saved === 'realistic') return saved;
    } catch (_) {}
    return 'kenney';
  }

  let currentQuality = detectDefaultQuality();
  let currentStyle = detectDefaultStyle();

  function getQualityProfile() {
    return QUALITY_PROFILES[currentQuality] || QUALITY_PROFILES.standard;
  }

  function setQuality(qId) {
    if (!QUALITY_PROFILES[qId]) return currentQuality;
    currentQuality = qId;
    try { localStorage.setItem(QUALITY_KEY, qId); } catch (_) {}
    return currentQuality;
  }

  function cycleQuality() {
    const order = ['eco', 'standard', 'ultra'];
    const idx = order.indexOf(currentQuality);
    return setQuality(order[(idx + 1) % order.length]);
  }

  function getVisualStyle() {
    return currentStyle;
  }

  function setVisualStyle(st) {
    if (st !== 'kenney' && st !== 'classic' && st !== 'realistic') return currentStyle;
    currentStyle = st;
    try { localStorage.setItem(STYLE_KEY, st); } catch (_) {}
    return currentStyle;
  }

  function toggleVisualStyle() {
    const order = ['kenney', 'realistic', 'classic'];
    const idx = order.indexOf(currentStyle);
    return setVisualStyle(order[(idx + 1) % order.length]);
  }

  function isKenneyActive() {
    // En mode Réaliste, Kenney reste actif en repli propre pour les arbres, rochers & PNJ
    return (currentStyle === 'kenney' || currentStyle === 'realistic') && loadedCount > 0 && !isFileProtocol();
  }

  function hasModel(key) {
    return Boolean(cache[key] && cache[key].scene);
  }

  function cloneSkinnedScene(source) {
    const sourceLookup = new Map();
    const cloneLookup = new Map();
    const clone = source.clone(true);

    function parallelTraverse(a, b, callback) {
      callback(a, b);
      for (let i = 0; i < a.children.length; i++) {
        if (b.children[i]) {
          parallelTraverse(a.children[i], b.children[i], callback);
        }
      }
    }

    parallelTraverse(source, clone, function (sourceNode, clonedNode) {
      sourceLookup.set(clonedNode, sourceNode);
      cloneLookup.set(sourceNode, clonedNode);
    });

    clone.traverse(function (node) {
      if (!node.isSkinnedMesh) return;
      const clonedMesh = node;
      const sourceMesh = sourceLookup.get(node);
      if (!sourceMesh || !sourceMesh.skeleton) return;
      const sourceBones = sourceMesh.skeleton.bones;
      clonedMesh.skeleton = sourceMesh.skeleton.clone();
      clonedMesh.bindMatrix.copy(sourceMesh.bindMatrix);
      clonedMesh.skeleton.bones = sourceBones.map(function (bone) {
        return cloneLookup.get(bone);
      });
      clonedMesh.bind(clonedMesh.skeleton, clonedMesh.bindMatrix);
    });

    return clone;
  }

  function applyQualityToRenderer(renderer, sunLight, scene) {
    if (!renderer) return;
    const prof = getQualityProfile();
    const dpr = Math.min(window.devicePixelRatio || 1, prof.maxPixelRatio);
    renderer.setPixelRatio(dpr);
    renderer.shadowMap.enabled = prof.shadows;
    if (typeof THREE !== 'undefined' && THREE.PCFSoftShadowMap) {
      renderer.shadowMap.type = prof.id === 'eco' ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
    }
    if (typeof THREE !== 'undefined' && THREE.ACESFilmicToneMapping) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = prof.exposure;
    }
    if (sunLight) {
      sunLight.castShadow = prof.shadows;
      if (sunLight.shadow && sunLight.shadow.mapSize) {
        if (sunLight.shadow.mapSize.width !== prof.shadowSize) {
          sunLight.shadow.mapSize.width = prof.shadowSize;
          sunLight.shadow.mapSize.height = prof.shadowSize;
          if (sunLight.shadow.map) {
            sunLight.shadow.map.dispose();
            sunLight.shadow.map = null;
          }
        }
      }
    }
    if (scene) {
      scene.traverse(function (obj) {
        if (obj.isMesh && obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(function (m) {
            if (m && typeof m.envMapIntensity === 'number') {
              m.envMapIntensity = prof.envIntensity;
            }
          });
        }
      });
    }
  }

  function parseHexColor(hexVal) {
    if (hexVal === null || hexVal === undefined || hexVal === '') return null;
    if (typeof hexVal === 'number' && !isNaN(hexVal)) return new THREE.Color(hexVal);
    if (typeof hexVal === 'string') {
      const clean = hexVal.trim();
      if (/^#[0-9a-fA-F]{6}$/.test(clean)) return new THREE.Color(clean);
    }
    return null;
  }

  function prepareInstanceMaterials(root, tintHex, tintStrength, envIntensity) {
    const tintCol = parseHexColor(tintHex);
    const prof = getQualityProfile();
    const envInt = envIntensity !== undefined ? envIntensity : prof.envIntensity;
    const clonedMatMap = new Map();

    root.traverse(function (ch) {
      if (!ch.isMesh) return;
      ch.castShadow = true;
      ch.receiveShadow = true;
      if (!ch.material) return;
      const origMats = Array.isArray(ch.material) ? ch.material : [ch.material];
      const nextMats = origMats.map(function (m) {
        if (!m) return m;
        if (clonedMatMap.has(m)) return clonedMatMap.get(m);
        const cm = m.clone();
        if (cm.map && THREE.sRGBEncoding) {
          cm.map.encoding = THREE.sRGBEncoding;
        }
        if (typeof cm.envMapIntensity === 'number') {
          cm.envMapIntensity = envInt;
        }
        if (tintCol && tintStrength > 0 && cm.color) {
          const base = new THREE.Color(0xFFFFFF);
          base.lerp(tintCol, tintStrength);
          cm.color.multiply(base);
        }
        clonedMatMap.set(m, cm);
        return cm;
      });
      ch.material = Array.isArray(ch.material) ? nextMats : nextMats[0];
    });
  }

  function groundAndScale(modelRoot, targetW, targetH, targetD, uniformMode) {
    modelRoot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(modelRoot);
    const size = new THREE.Vector3();
    box.getSize(size);

    let s = 1.0;
    if (uniformMode === 'width' && size.x > 0.001 && targetW) {
      s = targetW / size.x;
    } else if (uniformMode === 'height' && size.y > 0.001 && targetH) {
      s = targetH / size.y;
    } else if (uniformMode === 'lengthZ' && size.z > 0.001 && targetD) {
      s = targetD / size.z;
    } else if (size.x > 0.001 && size.z > 0.001 && targetW && targetD) {
      s = Math.min(targetW / size.x, targetD / size.z);
    }

    modelRoot.scale.multiplyScalar(s);
    modelRoot.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(modelRoot);
    const c2 = new THREE.Vector3();
    box2.getCenter(c2);
    modelRoot.position.x -= c2.x;
    modelRoot.position.z -= c2.z;
    modelRoot.position.y -= box2.min.y;
    return box2;
  }

  function flushCallbacks(ok) {
    while (readyCallbacks.length > 0) {
      const cb = readyCallbacks.shift();
      try { cb(ok); } catch (e) { console.warn('[AssetsV8] callback err:', e); }
    }
  }

  function preloadAll(onComplete) {
    if (typeof onComplete === 'function') {
      if (loadStatus === 'ready') {
        try { onComplete(true); } catch (_) {}
        return;
      }
      readyCallbacks.push(onComplete);
    }

    if (loadStatus === 'loading' || loadStatus === 'ready') return;

    if (isFileProtocol()) {
      loadStatus = 'fallback_file';
      flushCallbacks(false);
      return;
    }

    if (typeof THREE === 'undefined' || typeof THREE.GLTFLoader !== 'function') {
      loadStatus = 'fallback_error';
      flushCallbacks(false);
      return;
    }

    loadStatus = 'loading';
    const loader = new THREE.GLTFLoader();
    const entries = Object.entries(MODEL_MANIFEST);
    let settled = 0;

    entries.forEach(function (pair) {
      const key = pair[0];
      const url = pair[1] + '?v=9.1.0';
      loader.load(
        url,
        function (gltf) {
          if (gltf && gltf.scene) {
            cache[key] = {
              scene: gltf.scene,
              animations: gltf.animations || []
            };
            loadedCount++;
          }
          settled++;
          if (settled >= entries.length) {
            loadStatus = loadedCount > 0 ? 'ready' : 'fallback_error';
            flushCallbacks(loadedCount > 0);
          }
        },
        undefined,
        function () {
          settled++;
          if (settled >= entries.length) {
            loadStatus = loadedCount > 0 ? 'ready' : 'fallback_error';
            flushCallbacks(loadedCount > 0);
          }
        }
      );
    });
  }

  const VEHICLE_MAP = {
    citadine: { key: 'car_sedan', targetLen: 2.65 },
    suv_elec: { key: 'car_suv', targetLen: 3.10 },
    sportive_911: { key: 'car_sport', targetLen: 3.18 },
    supercar_ferrari: { key: 'car_supercar', targetLen: 3.32 },
    kart_course: { key: 'car_kart', targetLen: 2.05 },
    van_camper: { key: 'car_van', targetLen: 3.28 },
    suv_luxe: { key: 'car_suv_lux', targetLen: 3.35 },
    hypercar_f1: { key: 'car_hypercar', targetLen: 3.52 }
  };

  function buildVehicle(itemId, customColor) {
    if (!isKenneyActive()) return null;
    const spec = VEHICLE_MAP[itemId];
    if (!spec || !hasModel(spec.key)) return null;

    const g = new THREE.Group();
    g.userData.itemId = itemId;
    g.userData.isKenney = true;

    const model = cache[spec.key].scene.clone(true);
    prepareInstanceMaterials(model, customColor, customColor ? 0.62 : 0, 1.15);

    const orientWrap = new THREE.Group();
    orientWrap.add(model);
    orientWrap.rotation.y = Math.PI / 2;

    orientWrap.updateMatrixWorld(true);
    const b0 = new THREE.Box3().setFromObject(orientWrap);
    const sz0 = new THREE.Vector3();
    b0.getSize(sz0);
    if (sz0.x > 0.001) {
      orientWrap.scale.multiplyScalar(spec.targetLen / sz0.x);
    }
    orientWrap.updateMatrixWorld(true);
    const b1 = new THREE.Box3().setFromObject(orientWrap);
    const c1 = new THREE.Vector3();
    b1.getCenter(c1);
    orientWrap.position.set(-c1.x, -b1.min.y, -c1.z);

    const wheels = [];
    model.traverse(function (ch) {
      const nm = (ch.name || '').toLowerCase();
      if (nm.indexOf('wheel-front') === 0 || nm.indexOf('wheel-back-left') === 0 || nm.indexOf('wheel-back-right') === 0) {
        ch.userData.spinAxis = 'x';
        wheels.push(ch);
      }
    });
    const halfL = spec.targetLen * 0.485;
    const hlMat = new THREE.MeshStandardMaterial({ color: 0xFEF9C3, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.15 });
    const tlMat = new THREE.MeshStandardMaterial({ color: 0xDC2626, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.25 });
    [-0.42, 0.42].forEach(function (lz) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), hlMat);
      hl.position.set(halfL, 0.48, lz);
      hl.userData.isHeadlight = true;
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.22), tlMat);
      tl.position.set(-halfL, 0.50, lz);
      tl.userData.isTaillight = true;
      g.add(hl, tl);
    });
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xFEF08A, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.6, 12, 1, true), beamMat);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(halfL + 1.32, 0.42, 0);
    beam.visible = false;
    beam.userData.isHeadlightBeam = true;
    g.add(beam);

    g.userData.wheels = wheels;
    g.add(orientWrap);
    return g;
  }

  const HOUSE_MAP = {
    studio: { key: 'house_studio', targetW: 4.1, pad: false, pool: false },
    studio_moderne: { key: 'house_studio_mod', targetW: 4.5, pad: true, padCol: 0xE2E8F0, padW: 5.4, padD: 5.2, pool: false },
    maison: { key: 'house_maison', targetW: 5.5, pad: true, padCol: 0x86EFAC, padW: 6.5, padD: 6.2, pool: false },
    villa: { key: 'house_villa', targetW: 5.8, pad: true, padCol: 0xF1F5F9, padW: 8.2, padD: 7.6, pool: true },
    manoir: { key: 'house_manoir', targetW: 6.4, pad: true, padCol: 0x4ADE80, padW: 8.6, padD: 8.0, pool: false },
    chalet_architecte: { key: 'house_architecte', targetW: 5.7, pad: true, padCol: 0xE2E8F0, padW: 7.4, padD: 7.0, pool: false }
  };

  function buildHouse(itemId, customColor, customSecondaryColor) {
    if (!isKenneyActive()) return null;
    const spec = HOUSE_MAP[itemId];
    if (!spec || !hasModel(spec.key)) return null;

    const g = new THREE.Group();
    g.userData.itemId = itemId;
    g.userData.isKenney = true;

    let baseY = 0;
    if (spec.pad) {
      const padMesh = new THREE.Mesh(
        new THREE.BoxGeometry(spec.padW, 0.18, spec.padD),
        new THREE.MeshStandardMaterial({ color: spec.padCol, roughness: 0.85, metalness: 0.02 })
      );
      padMesh.position.set(0, 0.09, 0);
      padMesh.receiveShadow = true;
      g.add(padMesh);
      baseY = 0.18;
    }

    const model = cache[spec.key].scene.clone(true);
    prepareInstanceMaterials(model, customColor, customColor ? 0.45 : 0, 0.9);
    groundAndScale(model, spec.targetW, null, null, 'width');
    model.position.y += baseY;
    if (spec.pool) {
      model.position.z -= 1.05;
      const poolRim = new THREE.Mesh(
        new THREE.BoxGeometry(4.6, 0.14, 2.3),
        new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.5 })
      );
      poolRim.position.set(0, baseY + 0.07, 2.2);
      poolRim.receiveShadow = true;
      const poolWater = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 0.16, 1.9),
        new THREE.MeshStandardMaterial({
          color: 0x06B6D4,
          emissive: 0x0891B2,
          emissiveIntensity: 0.25,
          roughness: 0.14,
          metalness: 0.22
        })
      );
      poolWater.position.set(0, baseY + 0.08, 2.2);
      g.add(poolRim, poolWater);
    }

    if (customSecondaryColor) {
      const trimCol = parseHexColor(customSecondaryColor);
      if (trimCol && spec.pad) {
        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(spec.padW + 0.08, 0.08, spec.padD + 0.08),
          new THREE.MeshStandardMaterial({ color: trimCol, roughness: 0.65 })
        );
        trim.position.set(0, 0.04, 0);
        g.add(trim);
      }
    }

    const hBox = new THREE.Box3().setFromObject(model);
    const lanternMat = new THREE.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.25 });
    const frontZ = hBox.max.z + 0.04;
    const lanternY = baseY + Math.max(0.85, (hBox.max.y - baseY) * 0.36);
    [-0.85, 0.85].forEach(function (lx) {
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), lanternMat);
      lan.position.set(lx, lanternY, frontZ);
      lan.userData.isWindow = true;
      g.add(lan);
    });

    g.add(model);
    return g;
  }

  const BOAT_MAP = {
    bateau_moteur: { key: 'boat_motor', targetLen: 4.8 },
    voilier: { key: 'boat_sail', targetLen: 5.6 },
    yacht: { key: 'boat_yacht', targetLen: 9.2 },
    hors_bord_sport: { key: 'boat_offshore', targetLen: 4.9 },
    house_boat: { key: 'boat_house', targetLen: 6.0 },
    mega_yacht: { key: 'boat_megayacht', targetLen: 11.4 }
  };

  function buildBoat(itemId, customColor) {
    if (!isKenneyActive()) return null;
    const spec = BOAT_MAP[itemId];
    if (!spec || !hasModel(spec.key)) return null;

    const g = new THREE.Group();
    g.userData.itemId = itemId;
    g.userData.isKenney = true;
    g.userData.floatAnim = true;

    const model = cache[spec.key].scene.clone(true);
    prepareInstanceMaterials(model, customColor, customColor ? 0.50 : 0, 1.15);
    groundAndScale(model, null, null, spec.targetLen, 'lengthZ');
    model.position.y -= 0.08;
    g.add(model);
    return g;
  }


  // ==========================================================================
  // V9.0.1 (Étape 1) — 3E MONDE : PACK RÉALISTE EN CHARGEMENT À LA DEMANDE
  // ==========================================================================
  const REALISTIC_MANIFEST = {
    real_scooter: 'assets/glb_realistic/real_scooter.glb',
    real_moto: 'assets/glb_realistic/real_moto.glb',
    real_citadine: 'assets/glb_realistic/real_citadine.glb',
    real_suv: 'assets/glb_realistic/real_suv.glb',
    real_kart: 'assets/glb_realistic/real_kart.glb',
    real_van: 'assets/glb_realistic/real_van.glb',
    real_humvee: 'assets/glb_realistic/real_humvee.glb',
    real_sport: 'assets/glb_realistic/real_sport.glb',
    real_supercar: 'assets/glb_realistic/real_supercar.glb',
    real_hypercar: 'assets/glb_realistic/real_hypercar.glb',
    real_boat_motor: 'assets/glb_realistic/real_boat_motor.glb',
    real_boat_offshore: 'assets/glb_realistic/real_boat_offshore.glb',
    real_boat_sail: 'assets/glb_realistic/real_boat_sail.glb',
    real_boat_house: 'assets/glb_realistic/real_boat_house.glb',
    real_boat_yacht: 'assets/glb_realistic/real_boat_yacht.glb',
    real_boat_megayacht: 'assets/glb_realistic/real_boat_megayacht.glb',
    real_heli: 'assets/glb_realistic/real_heli.glb',
    real_jet: 'assets/glb_realistic/real_jet.glb',
    real_house_studio: 'assets/glb_realistic/real_house_studio.glb',
    real_house_studio_mod: 'assets/glb_realistic/real_house_studio_mod.glb',
    real_house_maison: 'assets/glb_realistic/real_house_maison.glb',
    real_house_architecte: 'assets/glb_realistic/real_house_architecte.glb',
    real_house_immeuble: 'assets/glb_realistic/real_house_immeuble.glb',
    real_house_villa: 'assets/glb_realistic/real_house_villa.glb',
    real_house_manoir: 'assets/glb_realistic/real_house_manoir.glb',
    real_house_tour: 'assets/glb_realistic/real_house_tour.glb',
    real_house_gratteciel: 'assets/glb_realistic/real_house_gratteciel.glb',
    real_char_male_beach: 'assets/glb_realistic/real_char_male_beach.glb',
    real_char_male_suit: 'assets/glb_realistic/real_char_male_suit.glb',
    real_char_male_hoodie: 'assets/glb_realistic/real_char_male_hoodie.glb',
    real_char_male_casual: 'assets/glb_realistic/real_char_male_casual.glb',
    real_char_female_suit: 'assets/glb_realistic/real_char_female_suit.glb',
    real_char_female_casual: 'assets/glb_realistic/real_char_female_casual.glb',
    real_char_female_adventurer: 'assets/glb_realistic/real_char_female_adventurer.glb',
    real_char_female_formal: 'assets/glb_realistic/real_char_female_formal.glb'
  };

  const realCache = {};
  let realLoadStatus = 'idle'; // 'idle' | 'loading' | 'ready' | 'fallback_file' | 'fallback_error'
  let realLoadedCount = 0;
  const realTotalCount = Object.keys(REALISTIC_MANIFEST).length;
  const realCallbacks = [];
  let realProgressCb = null;

  function isRealisticActive() {
    return currentStyle === 'realistic' && realLoadedCount > 0 && !isFileProtocol();
  }

  function hasRealModel(key) {
    return Boolean(realCache[key] && realCache[key].scene);
  }

  function flushRealCallbacks(ok) {
    while (realCallbacks.length > 0) {
      const cb = realCallbacks.shift();
      try { cb(ok); } catch (e) { console.warn('[AssetsV9] realistic cb err:', e); }
    }
  }

  function preloadRealistic(onComplete, onProgress) {
    if (typeof onProgress === 'function') realProgressCb = onProgress;
    if (typeof onComplete === 'function') {
      if (realLoadStatus === 'ready') {
        try { onComplete(true); } catch (_) {}
        return;
      }
      realCallbacks.push(onComplete);
    }
    if (realLoadStatus === 'loading' || realLoadStatus === 'ready') return;

    if (isFileProtocol()) {
      realLoadStatus = 'fallback_file';
      flushRealCallbacks(false);
      return;
    }
    if (typeof THREE === 'undefined' || typeof THREE.GLTFLoader !== 'function') {
      realLoadStatus = 'fallback_error';
      flushRealCallbacks(false);
      return;
    }

    realLoadStatus = 'loading';
    const loader = new THREE.GLTFLoader();
    const entries = Object.entries(REALISTIC_MANIFEST);
    let settled = 0;

    entries.forEach(function (pair) {
      const key = pair[0];
      const url = pair[1] + '?v=9.1.0';
      loader.load(
        url,
        function (gltf) {
          if (gltf && gltf.scene) {
            realCache[key] = { scene: gltf.scene, animations: gltf.animations || [] };
            realLoadedCount++;
          }
          settled++;
          if (typeof realProgressCb === 'function') {
            try { realProgressCb(settled, entries.length); } catch (_) {}
          }
          if (settled >= entries.length) {
            realLoadStatus = realLoadedCount > 0 ? 'ready' : 'fallback_error';
            flushRealCallbacks(realLoadedCount > 0);
          }
        },
        undefined,
        function () {
          settled++;
          if (typeof realProgressCb === 'function') {
            try { realProgressCb(settled, entries.length); } catch (_) {}
          }
          if (settled >= entries.length) {
            realLoadStatus = realLoadedCount > 0 ? 'ready' : 'fallback_error';
            flushRealCallbacks(realLoadedCount > 0);
          }
        }
      );
    });
  }

  // Calibrated Realistic Vehicle Specs (PatriFlow road forward = +X)
  const REAL_VEHICLE_MAP = {
    scooter:          { key: 'real_scooter',  targetLen: 2.05, rotY: Math.PI / 2, isTwoWheel: true },
    moto:             { key: 'real_moto',     targetLen: 2.30, rotY: Math.PI / 2, isTwoWheel: true },
    citadine:         { key: 'real_citadine', targetLen: 2.85, rotY: -Math.PI / 2 },
    suv_elec:         { key: 'real_suv',      targetLen: 3.35, rotY: Math.PI / 2 },
    kart_course:      { key: 'real_kart',     targetLen: 2.15, rotY: Math.PI / 2 },
    van_camper:       { key: 'real_van',      targetLen: 3.55, rotY: Math.PI / 2 },
    suv_luxe:         { key: 'real_humvee',   targetLen: 3.55, rotY: Math.PI },
    sportive_911:     { key: 'real_sport',    targetLen: 3.35, rotY: Math.PI / 2 },
    supercar_ferrari: { key: 'real_supercar', targetLen: 3.55, rotY: Math.PI / 2 },
    hypercar_f1:      { key: 'real_hypercar', targetLen: 3.50, rotY: Math.PI / 2 }
  };

  function buildRealisticVehicle(itemId, customColor) {
    const spec = REAL_VEHICLE_MAP[itemId];
    if (!spec || !hasRealModel(spec.key)) return null;

    const g = new THREE.Group();
    g.userData.itemId = itemId;
    g.userData.isRealistic = true;

    const model = realCache[spec.key].scene.clone(true);
    prepareInstanceMaterials(model, customColor, customColor ? 0.36 : 0, 1.22);

    const orientWrap = new THREE.Group();
    orientWrap.add(model);
    orientWrap.rotation.y = spec.rotY || 0;

    orientWrap.updateMatrixWorld(true);
    const b0 = new THREE.Box3().setFromObject(orientWrap);
    const sz0 = new THREE.Vector3();
    b0.getSize(sz0);
    if (sz0.x > 0.0001) {
      orientWrap.scale.multiplyScalar(spec.targetLen / sz0.x);
    }
    orientWrap.updateMatrixWorld(true);
    const b1 = new THREE.Box3().setFromObject(orientWrap);
    const c1 = new THREE.Vector3();
    b1.getCenter(c1);
    orientWrap.position.set(-c1.x, -b1.min.y, -c1.z);

    // Night headlights & taillights (for 4-wheel vehicles)
    if (!spec.isTwoWheel) {
      const halfL = spec.targetLen * 0.485;
      const hlMat = new THREE.MeshStandardMaterial({ color: 0xFEF9C3, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.15 });
      const tlMat = new THREE.MeshStandardMaterial({ color: 0xDC2626, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.25 });
      [-0.44, 0.44].forEach(function (lz) {
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 8), hlMat);
        hl.position.set(halfL, 0.46, lz);
        hl.userData.isHeadlight = true;
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.22), tlMat);
        tl.position.set(-halfL, 0.48, lz);
        tl.userData.isTaillight = true;
        g.add(hl, tl);
      });
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xFEF08A, transparent: true, opacity: 0.15, depthWrite: false, side: THREE.DoubleSide });
      const beam = new THREE.Mesh(new THREE.ConeGeometry(0.88, 2.8, 12, 1, true), beamMat);
      beam.rotation.z = Math.PI / 2;
      beam.position.set(halfL + 1.40, 0.42, 0);
      beam.visible = false;
      beam.userData.isHeadlightBeam = true;
      g.add(beam);
    }

    g.userData.wheels = [];
    g.add(orientWrap);
    return g;
  }

  // Calibrated Realistic Boats & Aircraft (PatriFlow marine/air forward = +Z)
  const REAL_BOAT_AIR_MAP = {
    bateau_moteur:   { key: 'real_boat_motor',     targetLen: 5.0,  rotY: Math.PI,     kind: 'boat', yOff: -0.06 },
    hors_bord_sport: { key: 'real_boat_offshore',  targetLen: 4.8,  rotY: 0,           kind: 'boat', yOff: -0.04 },
    voilier:         { key: 'real_boat_sail',      targetLen: 5.8,  rotY: 0,           kind: 'boat', yOff: -0.08 },
    house_boat:      { key: 'real_boat_house',     targetLen: 6.4,  rotY: 0,           kind: 'boat', yOff: -0.10 },
    yacht:           { key: 'real_boat_yacht',     targetLen: 9.2,  rotY: -Math.PI / 2,kind: 'boat', yOff: -0.10 },
    mega_yacht:      { key: 'real_boat_megayacht', targetLen: 12.2, rotY: 0,           kind: 'boat', yOff: -0.14 },
    helicoptere:     { key: 'real_heli',           targetLen: 6.0,  rotY: Math.PI,     kind: 'heli', yOff: 0.24 },
    jet_prive:       { key: 'real_jet',            targetLen: 11.8, rotY: 0,           kind: 'jet',  yOff: 0.24 }
  };

  function buildRealisticBoatOrAir(itemId, customColor) {
    const spec = REAL_BOAT_AIR_MAP[itemId];
    if (!spec || !hasRealModel(spec.key)) return null;

    const g = new THREE.Group();
    g.userData.itemId = itemId;
    g.userData.isRealistic = true;
    if (spec.kind === 'boat') g.userData.floatAnim = true;

    const model = realCache[spec.key].scene.clone(true);
    prepareInstanceMaterials(model, customColor, customColor ? 0.30 : 0, 1.18);

    const orientWrap = new THREE.Group();
    orientWrap.add(model);
    orientWrap.rotation.y = spec.rotY || 0;

    orientWrap.updateMatrixWorld(true);
    const b0 = new THREE.Box3().setFromObject(orientWrap);
    const sz0 = new THREE.Vector3();
    b0.getSize(sz0);
    if (sz0.z > 0.0001) {
      orientWrap.scale.multiplyScalar(spec.targetLen / sz0.z);
    }
    orientWrap.updateMatrixWorld(true);
    const b1 = new THREE.Box3().setFromObject(orientWrap);
    const c1 = new THREE.Vector3();
    b1.getCenter(c1);
    orientWrap.position.set(-c1.x, -b1.min.y + (spec.yOff || 0), -c1.z);

    g.add(orientWrap);

    // Subtle spinning rotor blur disc on realistic Helicopter
    if (spec.kind === 'heli') {
      const topH = (b1.max.y - b1.min.y) + (spec.yOff || 0);
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(2.8, 2.8, 0.03, 20),
        new THREE.MeshBasicMaterial({ color: 0x0F172A, transparent: true, opacity: 0.22, depthWrite: false })
      );
      disc.position.set(0, topH - 0.06, 0.15);
      g.add(disc);
    }
    return g;
  }

  // Calibrated Realistic Housing & Towers
  const REAL_HOUSE_MAP = {
    studio:            { key: 'real_house_studio',     targetW: 4.5, targetD: 4.5, pad: true, padCol: 0xCBD5E1, padW: 5.4, padD: 5.2, pool: false },
    studio_moderne:    { key: 'real_house_studio_mod', targetW: 5.0, targetD: 4.8, pad: true, padCol: 0xE2E8F0, padW: 5.8, padD: 5.6, pool: false },
    maison:            { key: 'real_house_maison',     targetW: 5.8, targetD: 5.6, pad: true, padCol: 0x65A30D, padW: 6.8, padD: 6.5, pool: false },
    chalet_architecte: { key: 'real_house_architecte', targetW: 5.6, targetD: 5.6, pad: true, padCol: 0xCBD5E1, padW: 7.0, padD: 6.8, pool: false },
    immeuble:          { key: 'real_house_immeuble',   targetW: 5.8, targetD: 5.4, pad: true, padCol: 0x64748B, padW: 6.6, padD: 6.4, pool: false },
    villa:             { key: 'real_house_villa',      targetW: 6.8, targetD: 6.6, pad: true, padCol: 0xE2E8F0, padW: 8.2, padD: 7.6, pool: true },
    manoir:            { key: 'real_house_manoir',     targetW: 7.2, targetD: 6.8, pad: true, padCol: 0x4D7C0F, padW: 8.6, padD: 8.0, pool: false },
    tour:              { key: 'real_house_tour',       targetW: 5.6, targetD: 5.6, targetH: 15.5, pad: true, padCol: 0x334155, padW: 7.4, padD: 7.2, pool: false },
    gratte_ciel:       { key: 'real_house_gratteciel', targetW: 6.4, targetD: 6.4, targetH: 22.0, pad: true, padCol: 0x1E293B, padW: 7.8, padD: 7.6, pool: false }
  };

  function buildRealisticHouse(itemId, customColor, customSecondaryColor) {
    const spec = REAL_HOUSE_MAP[itemId];
    if (!spec || !hasRealModel(spec.key)) return null;

    const g = new THREE.Group();
    g.userData.itemId = itemId;
    g.userData.isRealistic = true;

    let baseY = 0;
    if (spec.pad) {
      const padMesh = new THREE.Mesh(
        new THREE.BoxGeometry(spec.padW, 0.18, spec.padD),
        new THREE.MeshStandardMaterial({ color: spec.padCol, roughness: 0.88, metalness: 0.04 })
      );
      padMesh.position.set(0, 0.09, 0);
      padMesh.receiveShadow = true;
      g.add(padMesh);
      baseY = 0.18;
    }

    const model = realCache[spec.key].scene.clone(true);
    prepareInstanceMaterials(model, customColor, customColor ? 0.28 : 0, 1.0);

    if (spec.targetH) {
      groundAndScale(model, spec.targetW, spec.targetH, spec.targetD, 'height');
    } else {
      groundAndScale(model, spec.targetW, null, spec.targetD, 'fitXZ');
    }
    model.position.y += baseY;

    if (spec.pool) {
      model.position.z -= 0.72;
      const poolRim = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 0.14, 2.1),
        new THREE.MeshStandardMaterial({ color: 0xE2E8F0, roughness: 0.55 })
      );
      poolRim.position.set(0, baseY + 0.07, 2.35);
      poolRim.receiveShadow = true;
      const poolWater = new THREE.Mesh(
        new THREE.BoxGeometry(4.0, 0.16, 1.7),
        new THREE.MeshStandardMaterial({
          color: 0x06B6D4, emissive: 0x0891B2, emissiveIntensity: 0.25, roughness: 0.12, metalness: 0.28
        })
      );
      poolWater.position.set(0, baseY + 0.08, 2.35);
      g.add(poolRim, poolWater);
    }

    if (customSecondaryColor) {
      const trimCol = parseHexColor(customSecondaryColor);
      if (trimCol && spec.pad) {
        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(spec.padW + 0.08, 0.08, spec.padD + 0.08),
          new THREE.MeshStandardMaterial({ color: trimCol, roughness: 0.65 })
        );
        trim.position.set(0, 0.04, 0);
        g.add(trim);
      }
    }

    // Warm night lanterns on building entrance
    const hBox = new THREE.Box3().setFromObject(model);
    const lanternMat = new THREE.MeshStandardMaterial({ color: 0xFEF08A, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.25 });
    const frontZ = Math.min(spec.padD * 0.46, hBox.max.z + 0.06);
    const lanternY = baseY + Math.min(2.2, Math.max(0.85, (hBox.max.y - baseY) * 0.28));
    [-0.95, 0.95].forEach(function (lx) {
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), lanternMat);
      lan.position.set(lx, lanternY, frontZ);
      lan.userData.isWindow = true;
      g.add(lan);
    });

    g.add(model);
    return g;
  }

  function buildItem(itemId, customColor, customSecondaryColor) {
    if (isRealisticActive()) {
      if (REAL_VEHICLE_MAP[itemId]) {
        const rv = buildRealisticVehicle(itemId, customColor);
        if (rv) return rv;
      }
      if (REAL_BOAT_AIR_MAP[itemId]) {
        const rb = buildRealisticBoatOrAir(itemId, customColor);
        if (rb) return rb;
      }
      if (REAL_HOUSE_MAP[itemId]) {
        const rh = buildRealisticHouse(itemId, customColor, customSecondaryColor);
        if (rh) return rh;
      }
    }
    if (!isKenneyActive()) return null;
    if (VEHICLE_MAP[itemId]) return buildVehicle(itemId, customColor);
    if (HOUSE_MAP[itemId]) return buildHouse(itemId, customColor, customSecondaryColor);
    if (BOAT_MAP[itemId]) return buildBoat(itemId, customColor);
    return null;
  }

  const TREE_MAP = {
    palm: { key: 'tree_palm', targetH: 3.35 },
    pine: { key: 'tree_pine', targetH: 2.85 },
    oak: { key: 'tree_oak', targetH: 2.75 },
    rock: { key: 'rock_large', targetH: 0.72 }
  };

  function buildTree(kind, x, y, z, scale) {
    if (!isKenneyActive()) return null;
    const spec = TREE_MAP[kind];
    if (!spec || !hasModel(spec.key)) return null;

    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.userData.isKenney = true;

    const model = cache[spec.key].scene.clone(true);
    prepareInstanceMaterials(model, null, 0, 0.75);
    groundAndScale(model, null, spec.targetH * (scale || 1), null, 'height');
    model.rotation.y = ((Math.abs(Math.sin(x * 12.9898 + z * 78.233)) * 43758.5453) % 1) * Math.PI * 2;
    g.add(model);
    return g;
  }

  const REAL_CHAR_BY_NPC = {
    lea: 'real_char_female_suit',
    chloe: 'real_char_female_casual',
    emma: 'real_char_female_adventurer',
    sofia: 'real_char_female_formal',
    lucas: 'real_char_male_beach',
    theo: 'real_char_male_suit',
    nathan: 'real_char_male_hoodie',
    hugo: 'real_char_male_casual'
  };
  const REAL_CHAR_MALES = ['real_char_male_beach', 'real_char_male_suit', 'real_char_male_hoodie', 'real_char_male_casual'];
  const REAL_CHAR_FEMALES = ['real_char_female_suit', 'real_char_female_casual', 'real_char_female_adventurer', 'real_char_female_formal'];

  function buildRealisticCharacter(opts) {
    if (!isRealisticActive()) return null;
    const isFemale = opts && opts.gender === 'femme';
    let key = (opts && opts.npcId && REAL_CHAR_BY_NPC[opts.npcId]) ? REAL_CHAR_BY_NPC[opts.npcId] : null;
    if (!key || !hasRealModel(key)) {
      const pool = (isFemale ? REAL_CHAR_FEMALES : REAL_CHAR_MALES).filter(hasRealModel);
      if (!pool.length) return null;
      const seed = Math.abs(
        (opts && typeof opts.topHex === 'number' ? opts.topHex : 0) +
        (opts && typeof opts.hairHex === 'number' ? opts.hairHex : 0) +
        (opts && opts.isSpouse ? 2 : 1)
      );
      key = pool[seed % pool.length];
    }
    if (!hasRealModel(key)) return null;

    const g = new THREE.Group();
    g.userData.isRealistic = true;
    const scale = (opts && opts.scale) || 1.0;

    const entry = realCache[key];
    const model = cloneSkinnedScene(entry.scene);

    // Préserver les teintes naturelles Quaternius (peau, yeux, cheveux, tenues sur mesure)
    prepareInstanceMaterials(model, null, 0, 0.92);
    groundAndScale(model, null, 1.78, null, 'height');
    g.add(model);

    const mixer = new THREE.AnimationMixer(model);
    const actions = {};
    (entry.animations || []).forEach(function (clip) {
      if (clip && clip.name) {
        actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
      }
    });

    const initialAction = actions.idle || actions.walk || Object.values(actions)[0] || null;
    if (initialAction) {
      initialAction.play();
    }

    g.userData.kenneyMixer = mixer;
    g.userData.kenneyActions = actions;
    g.userData.kenneyActiveClip = initialAction ? (actions.idle ? 'idle' : 'walk') : '';

    if (opts && opts.isSpouse) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.15, 0.032, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0xFACC15, emissive: 0xEAB308, emissiveIntensity: 0.72, roughness: 0.24 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 2.02, 0);
      g.add(ring);
    }

    g.scale.setScalar(scale);
    return g;
  }

  function buildCharacter(opts) {
    if (isRealisticActive()) {
      const rc = buildRealisticCharacter(opts);
      if (rc) return rc;
    }
    if (!isKenneyActive()) return null;
    const isFemale = opts && opts.gender === 'femme';
    const seed = Math.abs(
      (opts && typeof opts.topHex === 'number' ? opts.topHex : 0) +
      (opts && typeof opts.hairHex === 'number' ? opts.hairHex : 0) +
      (opts && opts.isPlayer ? 0 : 1)
    );
    const pickB = (seed % 2) === 1;
    const key = isFemale
      ? (pickB && hasModel('char_female_b') ? 'char_female_b' : 'char_female_a')
      : (pickB && hasModel('char_male_b') ? 'char_male_b' : 'char_male_a');

    if (!hasModel(key)) return null;

    const g = new THREE.Group();
    g.userData.isKenney = true;
    const scale = (opts && opts.scale) || 1.0;

    const entry = cache[key];
    const model = cloneSkinnedScene(entry.scene);

    const tintHex = opts && opts.topHex !== undefined ? opts.topHex : null;
    prepareInstanceMaterials(model, tintHex, tintHex ? 0.34 : 0, 0.85);

    groundAndScale(model, null, 1.68, null, 'height');
    g.add(model);

    const mixer = new THREE.AnimationMixer(model);
    const actions = {};
    (entry.animations || []).forEach(function (clip) {
      if (clip && clip.name) {
        actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
      }
    });

    const initialAction = actions.idle || actions.static || Object.values(actions)[0] || null;
    if (initialAction) {
      initialAction.play();
    }

    g.userData.kenneyMixer = mixer;
    g.userData.kenneyActions = actions;
    g.userData.kenneyActiveClip = initialAction ? (actions.idle ? 'idle' : 'static') : '';

    if (opts && opts.isSpouse) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.14, 0.032, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0xFACC15, emissive: 0xEAB308, emissiveIntensity: 0.7, roughness: 0.25 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 1.92, 0);
      g.add(ring);
    }

    if (opts && opts.isPlayer) {
      const marker = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.24, 12),
        new THREE.MeshStandardMaterial({ color: 0x38BDF8, emissive: 0x0EA5E9, emissiveIntensity: 0.85, roughness: 0.3 })
      );
      marker.rotation.x = Math.PI;
      marker.position.set(0, 2.02, 0);
      g.add(marker);
      g.userData.playerMarker = marker;
    }

    g.scale.setScalar(scale);
    return g;
  }

  function updateCharacterAnim(group, dt, desiredState) {
    if (!group || !group.userData || !group.userData.kenneyMixer) return false;
    const mixer = group.userData.kenneyMixer;
    const actions = group.userData.kenneyActions || {};
    let targetName = 'idle';
    if (desiredState === 'wave') {
      targetName = actions.wave ? 'wave' : (actions.interact ? 'interact' : (actions.idle ? 'idle' : 'static'));
    } else if (desiredState === 'drive') {
      targetName = actions.drive ? 'drive' : (actions.sit ? 'sit' : 'idle');
    } else if (desiredState === 'sprint') {
      targetName = actions.sprint ? 'sprint' : (actions.run ? 'run' : (actions.walk ? 'walk' : 'idle'));
    } else if (desiredState === 'walk') {
      targetName = actions.walk ? 'walk' : 'idle';
    } else {
      targetName = actions.idle ? 'idle' : 'static';
    }

    if (group.userData.kenneyActiveClip !== targetName && actions[targetName]) {
      const prev = actions[group.userData.kenneyActiveClip];
      const next = actions[targetName];
      next.reset();
      next.fadeIn(0.16);
      next.play();
      if (prev && prev !== next) {
        prev.fadeOut(0.16);
      }
      group.userData.kenneyActiveClip = targetName;
    }

    mixer.update(Math.min(0.05, dt || 0.016));
    if (group.userData.playerMarker) {
      group.userData.playerMarker.rotation.y += 0.04;
    }
    return true;
  }

  window.PatriFlowAssetsV8 = {
    QUALITY_PROFILES,
    MODEL_MANIFEST,
    isFileProtocol,
    getQuality: function () { return currentQuality; },
    getQualityProfile,
    setQuality,
    cycleQuality,
    getVisualStyle,
    setVisualStyle,
    toggleVisualStyle,
    isKenneyActive,
    isRealisticActive,
    getStatus: function () {
      return {
        loadStatus, loadedCount, totalCount,
        realLoadStatus, realLoadedCount, realTotalCount,
        style: currentStyle, quality: currentQuality
      };
    },
    preloadAll,
    preloadRealistic,
    applyQualityToRenderer,
    buildItem,
    buildVehicle,
    buildHouse,
    buildBoat,
    buildTree,
    buildCharacter,
    updateCharacterAnim
  };
})();
