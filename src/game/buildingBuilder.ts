import * as THREE from 'three';
import type { BuildingStyle, ReconstructedBuilding } from './buildingTypes';
import { getTerrainHeight } from './mapData';
import type { ObstacleBox } from './physics';
import type { TextureLibrary } from './textures';

export interface ReconstructedBuildingLayer {
  group: THREE.Group;
  obstacles: ObstacleBox[];
  windowGlowMats: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

function getFacadeMaterial(
  style: BuildingStyle,
  cache: Map<string, THREE.MeshStandardMaterial>,
  textures: TextureLibrary,
  mats: THREE.Material[],
): THREE.MeshStandardMaterial {
  const existing = cache.get(style);
  if (existing) return existing;

  let mat: THREE.MeshStandardMaterial;
  switch (style) {
    case 'yemeni_tower_dark':
      mat = new THREE.MeshStandardMaterial({ map: textures.yemeniTowerDark, roughness: 0.84 });
      break;
    case 'yemeni_tower_warm':
      mat = new THREE.MeshStandardMaterial({ map: textures.yemeniTowerWarm, roughness: 0.8 });
      break;
    case 'old_stone_white':
      mat = new THREE.MeshStandardMaterial({ map: textures.yemeniOldWhite, roughness: 0.84 });
      break;
    case 'commercial_glass':
    case 'hotel':
      mat = new THREE.MeshStandardMaterial({
        map: textures.commercialGlass,
        roughness: 0.36,
        metalness: 0.25,
      });
      break;
    case 'hospital':
    case 'government':
    case 'school':
      mat = new THREE.MeshStandardMaterial({ map: textures.hospitalFacade, roughness: 0.72 });
      break;
    case 'market_arcade':
    case 'modern_concrete':
    default:
      mat = new THREE.MeshStandardMaterial({ map: textures.yemeniModern, roughness: 0.76 });
      break;
  }
  cache.set(style, mat);
  mats.push(mat);
  return mat;
}

function addBoxPart(
  parent: THREE.Group,
  unitBoxGeo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  castShadow = false,
) {
  const m = new THREE.Mesh(unitBoxGeo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Reconstructs every Ibb building individually in its OWN local coordinate frame
 * (+Z strictly faces the street) with sloped basalt retaining foundations so
 * nothing ever floats, sinks, or detaches balconies.
 */
export function buildReconstructedBuildings(
  buildings: ReconstructedBuilding[],
  textures: TextureLibrary,
): ReconstructedBuildingLayer {
  const group = new THREE.Group();
  const obstacles: ObstacleBox[] = [];
  const windowGlowMats: THREE.MeshStandardMaterial[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const tankGeo = new THREE.CylinderGeometry(0.62, 0.62, 1.25, 10);
  geos.push(unitBoxGeo, tankGeo);

  const facadeCache = new Map<string, THREE.MeshStandardMaterial>();
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8b8173, roughness: 0.92 });
  const parapetMat = new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 0.8 });
  const foundationMat = new THREE.MeshStandardMaterial({
    map: textures.stoneFoundation,
    roughness: 0.94,
    metalness: 0.04,
  });
  const ironRailMat = new THREE.MeshStandardMaterial({
    color: 0x23272c,
    metalness: 0.72,
    roughness: 0.42,
  });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x384652, roughness: 0.48, metalness: 0.35 });
  const solarMat = new THREE.MeshStandardMaterial({ color: 0x162b4a, metalness: 0.75, roughness: 0.2 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0xd0d3d6, roughness: 0.5, metalness: 0.2 });
  const corrugatedMat = new THREE.MeshStandardMaterial({
    color: 0x6f7f87,
    roughness: 0.48,
    metalness: 0.55,
  });
  const redTrimMat = new THREE.MeshStandardMaterial({ color: 0xb93026, roughness: 0.55 });
  const tealTrimMat = new THREE.MeshStandardMaterial({ color: 0x1f6b64, roughness: 0.55 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a838, metalness: 0.8, roughness: 0.26 });

  mats.push(
    roofMat,
    parapetMat,
    foundationMat,
    ironRailMat,
    tankMat,
    solarMat,
    acMat,
    corrugatedMat,
    redTrimMat,
    tealTrimMat,
    goldMat,
  );

  const awningMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const getAwningMat = (hex: string) => {
    const k = hex || '#184d3a';
    let m = awningMatCache.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: new THREE.Color(k), roughness: 0.76 });
      awningMatCache.set(k, m);
      mats.push(m);
    }
    return m;
  };

  for (const b of buildings) {
    // Mosques are rendered with their specialized twin/single minaret builder in worldBuilder.ts
    if (b.style === 'mosque') continue;

    const w = Math.max(4, b.width);
    const d = Math.max(4, b.depth);
    const h = Math.max(4, b.heightM);
    const hw = w * 0.5;
    const hd = d * 0.5;

    // Sample all 4 footprint corners in world space for accurate slope retaining foundation!
    const cosY = Math.cos(b.orientationRad);
    const sinY = Math.sin(b.orientationRad);
    const cornerYs = [
      [-hw, -hd],
      [hw, -hd],
      [-hw, hd],
      [hw, hd],
    ].map(([lx, lz]) => {
      const wx = b.x + lx * cosY + lz * sinY;
      const wz = b.z - lx * sinY + lz * cosY;
      return getTerrainHeight(wx, wz);
    });
    const centerY = getTerrainHeight(b.x, b.z);
    const baseDatumY = Math.max(centerY, (Math.max(...cornerYs) + centerY) * 0.5);
    const minCornerY = Math.min(...cornerYs);
    const foundationDepth = Math.max(1.8, baseDatumY - minCornerY + 1.6);

    const bGroup = new THREE.Group();
    bGroup.name = `building_${b.id}`;
    bGroup.position.set(b.x, baseDatumY, b.z);
    bGroup.rotation.y = b.orientationRad;
    bGroup.userData.buildingId = b.id;

    const fMat = getFacadeMaterial(b.style, facadeCache, textures, mats);
    const cast = Math.hypot(b.x, b.z) < 280;

    // 1. Sloped Basalt Retaining Wall / Foundation Plinth (prevents floating on Ibb hillsides!)
    addBoxPart(bGroup, unitBoxGeo, foundationMat, 0, -foundationDepth * 0.5 + 0.08, 0, w + 0.5, foundationDepth, d + 0.5, false);

    // 2. Main Building Massing matching real footprint shape
    if (b.shape === 'polygon' && b.footprint && b.footprint.length >= 3) {
      const shape = new THREE.Shape();
      // Shape lives in XY -> rotated -PI/2 around X so Y maps to -Z
      shape.moveTo(b.footprint[0].x, -b.footprint[0].z);
      for (let i = 1; i < b.footprint.length; i++) {
        shape.lineTo(b.footprint[i].x, -b.footprint[i].z);
      }
      shape.closePath();
      const extGeo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
      extGeo.rotateX(-Math.PI / 2);
      extGeo.computeVertexNormals();
      geos.push(extGeo);
      const polyMesh = new THREE.Mesh(extGeo, fMat);
      polyMesh.castShadow = cast;
      polyMesh.receiveShadow = true;
      bGroup.add(polyMesh);

      // Foundation extrusion skirt
      const fGeo = new THREE.ExtrudeGeometry(shape, { depth: foundationDepth, bevelEnabled: false });
      fGeo.rotateX(-Math.PI / 2);
      fGeo.translate(0, -foundationDepth + 0.1, 0);
      geos.push(fGeo);
      const fMesh = new THREE.Mesh(fGeo, foundationMat);
      fMesh.receiveShadow = true;
      bGroup.add(fMesh);
    } else if (b.shape === 'l_shape') {
      // Street-facing wide bar (+Z) + rear wing (-Z left side)
      const frontD = d * 0.56;
      const rearD = d - frontD;
      const wingW = w * 0.58;
      addBoxPart(bGroup, unitBoxGeo, fMat, 0, h * 0.5, hd - frontD * 0.5, w, h, frontD, cast);
      addBoxPart(bGroup, unitBoxGeo, fMat, -hw + wingW * 0.5, h * 0.5, -hd + rearD * 0.5, wingW, h, rearD, cast);
      // Parapet caps
      addBoxPart(bGroup, unitBoxGeo, roofMat, 0, h + 0.15, hd - frontD * 0.5, w + 0.25, 0.3, frontD + 0.25);
      addBoxPart(bGroup, unitBoxGeo, roofMat, -hw + wingW * 0.5, h + 0.15, -hd + rearD * 0.5, wingW + 0.25, 0.3, rearD + 0.25);
    } else if (b.shape === 'u_shape') {
      // Rear spine + left & right wings framing a street-facing plaza (+Z)
      const spineD = d * 0.44;
      const wingW = w * 0.28;
      const wingD = d - spineD;
      addBoxPart(bGroup, unitBoxGeo, fMat, 0, h * 0.5, -hd + spineD * 0.5, w, h, spineD, cast);
      addBoxPart(bGroup, unitBoxGeo, fMat, -hw + wingW * 0.5, h * 0.5, hd - wingD * 0.5, wingW, h, wingD, cast);
      addBoxPart(bGroup, unitBoxGeo, fMat, hw - wingW * 0.5, h * 0.5, hd - wingD * 0.5, wingW, h, wingD, cast);
      // Roof trim
      addBoxPart(bGroup, unitBoxGeo, roofMat, 0, h + 0.16, -hd + spineD * 0.5, w + 0.3, 0.32, spineD + 0.3);
      addBoxPart(bGroup, unitBoxGeo, roofMat, -hw + wingW * 0.5, h + 0.16, hd - wingD * 0.5, wingW + 0.3, 0.32, wingD + 0.3);
      addBoxPart(bGroup, unitBoxGeo, roofMat, hw - wingW * 0.5, h + 0.16, hd - wingD * 0.5, wingW + 0.3, 0.32, wingD + 0.3);
    } else if (b.shape === 'courtyard') {
      // Four perimeter wings enclosing an open central atrium
      const wallT = Math.min(w, d) * 0.28;
      addBoxPart(bGroup, unitBoxGeo, fMat, 0, h * 0.5, hd - wallT * 0.5, w, h, wallT, cast);
      addBoxPart(bGroup, unitBoxGeo, fMat, 0, h * 0.5, -hd + wallT * 0.5, w, h, wallT, cast);
      addBoxPart(bGroup, unitBoxGeo, fMat, -hw + wallT * 0.5, h * 0.5, 0, wallT, h, d - wallT * 1.9, cast);
      addBoxPart(bGroup, unitBoxGeo, fMat, hw - wallT * 0.5, h * 0.5, 0, wallT, h, d - wallT * 1.9, cast);
      addBoxPart(bGroup, unitBoxGeo, parapetMat, 0, h + 0.18, hd - wallT * 0.5, w + 0.25, 0.36, wallT + 0.25);
      addBoxPart(bGroup, unitBoxGeo, parapetMat, 0, h + 0.18, -hd + wallT * 0.5, w + 0.25, 0.36, wallT + 0.25);
    } else {
      // Classic rectangular tower / block
      addBoxPart(bGroup, unitBoxGeo, fMat, 0, h * 0.5, 0, w, h, d, cast);
      // Roof slab + crisp raised gypsum parapet rim
      addBoxPart(bGroup, unitBoxGeo, roofMat, 0, h + 0.14, 0, w + 0.28, 0.28, d + 0.28);
      addBoxPart(bGroup, unitBoxGeo, parapetMat, 0, h + 0.56, hd - 0.18, w + 0.26, 0.62, 0.28);
      addBoxPart(bGroup, unitBoxGeo, parapetMat, 0, h + 0.56, -hd + 0.18, w + 0.26, 0.62, 0.28);
      addBoxPart(bGroup, unitBoxGeo, parapetMat, -hw + 0.18, h + 0.56, 0, 0.28, 0.62, d);
      addBoxPart(bGroup, unitBoxGeo, parapetMat, hw - 0.18, h + 0.56, 0, 0.28, 0.62, d);
    }

    // 3. Landmark Special Architectural Features
    if (b.style === 'government') {
      // Entrance colonnade + Yemeni tricolor flag on roof
      for (const cx of [-3.6, -1.2, 1.2, 3.6]) {
        addBoxPart(bGroup, unitBoxGeo, parapetMat, cx, 2.3, hd - d * 0.22, 0.55, 4.6, 0.55);
      }
      addBoxPart(bGroup, unitBoxGeo, parapetMat, 0, 4.85, hd - d * 0.22, 8.6, 0.65, 2.8);
      // Flagpole on roof
      addBoxPart(bGroup, unitBoxGeo, ironRailMat, 0, h + 3.6, -hd + 2.5, 0.14, 7.0, 0.14);
      addBoxPart(bGroup, unitBoxGeo, redTrimMat, 1.4, h + 6.4, -hd + 2.5, 2.7, 0.55, 0.08);
      addBoxPart(bGroup, unitBoxGeo, parapetMat, 1.4, h + 5.85, -hd + 2.5, 2.7, 0.55, 0.08);
      addBoxPart(bGroup, unitBoxGeo, ironRailMat, 1.4, h + 5.3, -hd + 2.5, 2.7, 0.55, 0.08);
    } else if (b.style === 'hospital') {
      // Emergency ambulance drop-off canopy + medical teal fascia
      addBoxPart(bGroup, unitBoxGeo, tealTrimMat, 0, 4.2, hd - 2.6, 10.5, 0.6, 5.2);
      addBoxPart(bGroup, unitBoxGeo, redTrimMat, 0, h + 0.9, -hd + 3.0, 3.8, 1.1, 0.5);
      addBoxPart(bGroup, unitBoxGeo, redTrimMat, 0, h + 0.9, -hd + 3.0, 1.1, 3.2, 0.5);
    } else if (b.roofType === 'corrugated_market') {
      // Sloped corrugated market hall roof
      const canopy = addBoxPart(bGroup, unitBoxGeo, corrugatedMat, 0, h + 0.85, 0, w * 0.96, 0.24, d * 0.92);
      canopy.rotation.x = 0.06;
    }

    // 4. Strictly LOCAL +Z Street-Facing Balconies (FLUSH to facade — zero floating!)
    const frontZ = b.shape === 'u_shape' ? -hd + d * 0.44 : hd;
    const balconyMaxW = b.shape === 'u_shape' ? w * 0.36 : Math.min(w * 0.52, 5.6);
    if (b.balconyFloors.length > 0 && b.style !== 'commercial_glass') {
      const floorH = h / Math.max(1, b.floors);
      const balDepth = 1.05;
      for (const fl of b.balconyFloors) {
        if (fl < 2 || fl > b.floors) continue;
        const balY = (fl - 1) * floorH + 0.45;
        // Slab anchored into front wall at frontZ
        addBoxPart(bGroup, unitBoxGeo, parapetMat, 0, balY, frontZ + balDepth * 0.46, balconyMaxW, 0.22, balDepth);
        // Front balustrade rail
        addBoxPart(bGroup, unitBoxGeo, ironRailMat, 0, balY + 0.54, frontZ + balDepth - 0.09, balconyMaxW, 0.72, 0.08);
        // Left & right side rails connecting back to building wall
        addBoxPart(bGroup, unitBoxGeo, ironRailMat, -balconyMaxW * 0.5 + 0.04, balY + 0.54, frontZ + balDepth * 0.46, 0.08, 0.72, balDepth);
        addBoxPart(bGroup, unitBoxGeo, ironRailMat, balconyMaxW * 0.5 - 0.04, balY + 0.54, frontZ + balDepth * 0.46, 0.08, 0.72, balDepth);
      }
    }

    // 5. Street-Facing Commercial Awning & Arabic Shop Signboard (flush on local +Z, stacked cleanly below 2nd-floor balcony!)
    if (b.hasGroundShops || b.shopSignArabic) {
      const awningZ = hd;
      const signW = Math.min(w * 0.76, 7.2);
      if (b.hasGroundShops) {
        const aw = addBoxPart(
          bGroup,
          unitBoxGeo,
          getAwningMat(b.awningColor ?? '#184d3a'),
          0,
          2.32,
          awningZ + 0.55,
          Math.min(w * 0.88, 12),
          0.16,
          1.15,
        );
        aw.rotation.x = 0.2;
      }
      if (b.shopSignArabic) {
        const sTex = textures.createShopSignTexture(
          b.shopSignArabic,
          b.awningColor ?? '#184d3a',
          '#f6d575',
        );
        const sMat = new THREE.MeshStandardMaterial({
          map: sTex,
          emissive: 0x3b3526,
          emissiveMap: sTex,
          emissiveIntensity: 0.24,
          roughness: 0.44,
        });
        mats.push(sMat);
        windowGlowMats.push(sMat);
        const signGeo = new THREE.PlaneGeometry(signW, 1.05);
        geos.push(signGeo);
        const sign = new THREE.Mesh(signGeo, sMat);
        sign.position.set(0, 3.02, awningZ + 0.2);
        bGroup.add(sign);
      }
    }

    // 6. Rooftop Details (Stairwell tower, Water Tank, Tilted Solar Panels, AC Units)
    if (b.hasStairTower && b.roofType !== 'corrugated_market') {
      const stZ = b.shape === 'u_shape' ? -hd + d * 0.22 : -hd * 0.35;
      addBoxPart(bGroup, unitBoxGeo, parapetMat, -hw * 0.42, h + 1.45, stZ, 3.2, 2.7, 3.6);
      addBoxPart(bGroup, unitBoxGeo, roofMat, -hw * 0.42, h + 2.86, stZ, 3.45, 0.22, 3.85);
    }
    if (b.hasWaterTank) {
      const tk = new THREE.Mesh(tankGeo, tankMat);
      tk.position.set(hw * 0.34, h + 0.85, -hd * 0.25);
      bGroup.add(tk);
    }
    if (b.hasSolarPanel) {
      const sp = addBoxPart(bGroup, unitBoxGeo, solarMat, hw * 0.08, h + 0.82, -hd * 0.12, 2.4, 0.08, 1.6);
      sp.rotation.x = 0.32;
    }
    if (b.hasAcUnits) {
      addBoxPart(bGroup, unitBoxGeo, acMat, -hw * 0.1, h + 0.55, hd * 0.2, 0.9, 0.7, 0.48);
    }

    // Subtle landmark highlight brass cornice band for verified landmarks
    if (b.verificationStatus === 'verified') {
      addBoxPart(bGroup, unitBoxGeo, goldMat, 0, h + 0.82, hd - 0.12, w * 0.4, 0.14, 0.14);
    }

    group.add(bGroup);

    // Axis-aligned conservative collision box in world space
    const cAbs = Math.abs(Math.cos(b.orientationRad));
    const sAbs = Math.abs(Math.sin(b.orientationRad));
    const effHalfW = (w * cAbs + d * sAbs) * 0.44;
    const effHalfD = (w * sAbs + d * cAbs) * 0.44;
    obstacles.push({
      x: b.x,
      z: b.z,
      halfW: effHalfW,
      halfD: effHalfD,
      height: h,
    });
  }

  return {
    group,
    obstacles,
    windowGlowMats,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
