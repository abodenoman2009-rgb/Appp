import * as THREE from 'three';
import {
  LANDMARKS,
  ROADS,
  TERRAIN_EXTENT,
  getTerrainHeight,
  querySurface,
} from './mapData';
import { buildReconstructedBuildings, type ReconstructedBuildingLayer } from './buildingBuilder';
import { loadReconstructedBuildings } from './buildingRegistry';
import type { ReconstructedBuilding } from './buildingTypes';
import type { ObstacleBox } from './physics';
import type { TextureLibrary } from './textures';
import type { RoadDefinition } from './types';

export interface PedestrianActor {
  mesh: THREE.Group;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  t: number;
  dir: number;
  speed: number;
}

export interface TrafficLightActor {
  group: THREE.Group;
  redMat: THREE.MeshStandardMaterial;
  amberMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
  x: number;
  z: number;
  axis: 'ns' | 'ew';
  phaseOffset: number;
  state: 'green' | 'amber' | 'red';
}

export function updateTrafficLights(lights: TrafficLightActor[], timeS: number) {
  const cycle = 22;
  for (const tl of lights) {
    const t = ((timeS + tl.phaseOffset) % cycle + cycle) % cycle;
    const isNs = tl.axis === 'ns';
    const localT = isNs ? t : (t + cycle * 0.5) % cycle;
    const nextState: 'green' | 'amber' | 'red' =
      localT < 8.5 ? 'green' : localT < 11 ? 'amber' : 'red';
    tl.state = nextState;
    tl.redMat.emissiveIntensity = nextState === 'red' ? 3.2 : 0.12;
    tl.amberMat.emissiveIntensity = nextState === 'amber' ? 3.0 : 0.1;
    tl.greenMat.emissiveIntensity = nextState === 'green' ? 3.0 : 0.12;
  }
}

export interface BuiltWorld {
  group: THREE.Group;
  obstacles: ObstacleBox[];
  roadMaterials: THREE.MeshStandardMaterial[];
  streetlightBulbMats: THREE.MeshStandardMaterial[];
  windowGlowMats: THREE.MeshStandardMaterial[];
  pedestrians: PedestrianActor[];
  trafficLights: TrafficLightActor[];
  cloudGroup: THREE.Group;
  fuelStations: Array<{ x: number; z: number; radius: number }>;
  missionBeacon: THREE.Group;
  parkingBayMesh: THREE.Mesh;
  buildings: ReconstructedBuilding[];
  rebuildBuildings: (next: ReconstructedBuilding[]) => void;
  dispose: () => void;
}

// Seeded PRNG for deterministic placement of buildings, trees, stalls
function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildRoadRibbon(
  road: RoadDefinition,
  textures: TextureLibrary,
  mat: THREE.MeshStandardMaterial,
  sidewalkMat: THREE.MeshStandardMaterial,
  medianMat: THREE.MeshStandardMaterial,
  guardrailMat: THREE.MeshStandardMaterial,
  group: THREE.Group,
  geos: THREE.BufferGeometry[],
) {
  const pts = road.points;
  const closed = Boolean(road.isLoop);
  const vectors = pts.map((p) => new THREE.Vector3(p.x, p.y ?? 0, p.z));
  const curve = new THREE.CatmullRomCurve3(vectors, closed, 'catmullrom', 0.3);
  const totalLen = curve.getLength();
  const segments = Math.max(18, Math.round(totalLen / 8));
  const halfW = road.width * 0.5;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3();
  const pt = new THREE.Vector3();
  const tangent = new THREE.Vector3();

  const swPositions: number[] = [];
  const swIndices: number[] = [];

  const stepCount = closed ? segments : segments;
  for (let i = 0; i <= stepCount; i++) {
    const u = i / stepCount;
    curve.getPointAt(u % 1, pt);
    curve.getTangentAt(u % 1, tangent).normalize();
    right.crossVectors(tangent, up).normalize();

    const yRoad = pt.y + 0.16;
    const lx = pt.x - right.x * halfW;
    const lz = pt.z - right.z * halfW;
    const rx = pt.x + right.x * halfW;
    const rz = pt.z + right.z * halfW;

    positions.push(lx, yRoad, lz, rx, yRoad, rz);
    const vCoord = (u * totalLen) / 14;
    uvs.push(0, vCoord, 1, vCoord);

    const inRoundabout = road.id !== 'central_roundabout' && Math.hypot(pt.x, pt.z) < 33.5;
    if (road.hasSidewalk && road.id !== 'central_roundabout') {
      const swW = 2.6;
      const ySw = inRoundabout ? yRoad - 0.5 : yRoad + 0.14;
      // Left sidewalk ribbon
      swPositions.push(
        lx - right.x * swW, ySw, lz - right.z * swW,
        lx, ySw, lz,
        rx, ySw, rz,
        rx + right.x * swW, ySw, rz + right.z * swW,
      );
    }

    if (i < stepCount) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      if (road.hasSidewalk && road.id !== 'central_roundabout') {
        const sb = i * 4;
        swIndices.push(sb, sb + 1, sb + 4, sb + 1, sb + 5, sb + 4);
        swIndices.push(sb + 2, sb + 3, sb + 6, sb + 3, sb + 7, sb + 6);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geos.push(geo);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  group.add(mesh);

  if (road.hasSidewalk && swPositions.length > 0) {
    const swGeo = new THREE.BufferGeometry();
    swGeo.setAttribute('position', new THREE.Float32BufferAttribute(swPositions, 3));
    swGeo.setIndex(swIndices);
    swGeo.computeVertexNormals();
    geos.push(swGeo);
    const swMesh = new THREE.Mesh(swGeo, sidewalkMat);
    swMesh.receiveShadow = true;
    group.add(swMesh);
  }

  // Concrete median islands along Taiz Street, Yarim Road, Ring Road
  if (road.hasMedian) {
    const medianGeo = new THREE.BoxGeometry(0.48, 0.28, 7.6);
    geos.push(medianGeo);
    const count = Math.floor(totalLen / 18);
    const dummy = new THREE.Object3D();
    const im = new THREE.InstancedMesh(medianGeo, medianMat, Math.max(1, count));
    let placed = 0;
    for (let i = 1; i < count; i++) {
      const u = i / count;
      curve.getPointAt(u, pt);
      curve.getTangentAt(u, tangent).normalize();
      // Keep junctions clear
      if (Math.hypot(pt.x, pt.z) < 42) continue;
      if (Math.hypot(pt.x - 14, pt.z - 258) < 20) continue;
      if (Math.hypot(pt.x - 2, pt.z + 265) < 20) continue;
      if (Math.hypot(pt.x - 10, pt.z - 170) < 18) continue;
      dummy.position.set(pt.x, pt.y + 0.2, pt.z);
      dummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
      dummy.updateMatrix();
      im.setMatrixAt(placed++, dummy.matrix);
    }
    im.count = placed;
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
  }

  // Mountain Guardrails along steep scenic drops
  if (road.hasGuardrail) {
    const railGeo = new THREE.BoxGeometry(0.24, 0.42, 7.2);
    geos.push(railGeo);
    const count = Math.floor(totalLen / 10);
    const dummy = new THREE.Object3D();
    const im = new THREE.InstancedMesh(railGeo, guardrailMat, Math.max(1, count * 2));
    let placed = 0;
    for (let i = 1; i < count; i++) {
      const u = i / count;
      curve.getPointAt(u, pt);
      curve.getTangentAt(u, tangent).normalize();
      right.crossVectors(tangent, up).normalize();
      // Skip right around main intersections
      if (Math.hypot(pt.x - 265, pt.z + 12) < 18) continue;
      if (Math.hypot(pt.x + 272, pt.z - 18) < 18) continue;
      if (Math.hypot(pt.x - 14, pt.z - 258) < 20) continue;
      if (Math.hypot(pt.x + 122, pt.z - 244) < 18) continue;
      if (Math.hypot(pt.x - 2, pt.z + 265) < 20) continue;
      for (const side of [-1, 1]) {
        const gx = pt.x + right.x * side * (halfW + 0.55);
        const gz = pt.z + right.z * side * (halfW + 0.55);
        dummy.position.set(gx, pt.y + 0.58, gz);
        dummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
        dummy.updateMatrix();
        im.setMatrixAt(placed++, dummy.matrix);
      }
    }
    im.count = placed;
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
  }

  void textures;
}

function buildMosque(
  x: number,
  z: number,
  isQueenArwa: boolean,
  group: THREE.Group,
  obstacles: ObstacleBox[],
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[],
) {
  const y = getTerrainHeight(x, z);
  const m = new THREE.Group();
  m.position.set(x, y, z);

  const plasterMat = new THREE.MeshStandardMaterial({ color: 0xf4efe3, roughness: 0.8 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xcab892, roughness: 0.72 });
  const domeMat = new THREE.MeshStandardMaterial({
    color: isQueenArwa ? 0xf6f3ea : 0x1e6b4f,
    roughness: 0.45,
    metalness: 0.12,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a838, metalness: 0.85, roughness: 0.22 });
  mats.push(plasterMat, trimMat, domeMat, goldMat);

  // Main sanctuary hall
  const hallW = isQueenArwa ? 26 : 22;
  const hallD = isQueenArwa ? 20 : 18;
  const hallH = isQueenArwa ? 9.5 : 8.5;
  const hallGeo = new THREE.BoxGeometry(hallW, hallH, hallD);
  geos.push(hallGeo);
  const hall = new THREE.Mesh(hallGeo, plasterMat);
  hall.position.y = hallH * 0.5;
  hall.castShadow = true;
  hall.receiveShadow = true;
  m.add(hall);

  // Roofline parapet trim
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.6, 1.0, hallD + 0.6), trimMat);
  parapet.position.y = hallH + 0.35;
  m.add(parapet);

  // Central dome + smaller flanking domes
  const mainDome = new THREE.Mesh(new THREE.SphereGeometry(5.2, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), domeMat);
  mainDome.position.y = hallH + 0.2;
  m.add(mainDome);

  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.2, 8), goldMat);
  finial.position.y = hallH + 6.1;
  m.add(finial);

  const minaretPositions = isQueenArwa
    ? [
        [-hallW * 0.46, -hallD * 0.44, 28],
        [hallW * 0.46, hallD * 0.44, 25],
      ]
    : [[hallW * 0.45, -hallD * 0.42, 30]];

  for (const [mx, mz, mh] of minaretPositions) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 8, 3.4), trimMat);
    base.position.set(mx, 4, mz);
    m.add(base);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, mh - 10, 14), plasterMat);
    shaft.position.set(mx, 8 + (mh - 10) * 0.5, mz);
    shaft.castShadow = true;
    m.add(shaft);

    const balcony = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.5, 0.9, 14), trimMat);
    balcony.position.set(mx, mh - 5.5, mz);
    m.add(balcony);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.2, 5.2, 12), domeMat);
    cap.position.set(mx, mh - 2.4, mz);
    m.add(cap);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 2.2, 6), goldMat);
    spire.position.set(mx, mh + 1.0, mz);
    m.add(spire);
  }

  group.add(m);
  obstacles.push({
    x,
    z,
    halfW: hallW * 0.5 + 1.2,
    halfD: hallD * 0.5 + 1.2,
    height: hallH,
  });
}

export function buildIbbWorld(textures: TextureLibrary): BuiltWorld {
  const group = new THREE.Group();
  const obstacles: ObstacleBox[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const rng = createRng(13966744);

  // 1. Lush Green Highland Terrain Mesh (proper sRGB->linear vertex colors + zero road clipping)
  const tSegs = 160;
  const terrainGeo = new THREE.PlaneGeometry(TERRAIN_EXTENT * 2, TERRAIN_EXTENT * 2, tSegs, tSegs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const surf = querySurface(x, z);
    // Drop coarse terrain triangle skirt cleanly below roadbeds/sidewalks so terrain never pokes through asphalt
    const underRoadOffset =
      surf.isOnRoad
        ? -0.85
        : surf.distanceToRoad < 18
          ? -0.55 * (1 - surf.distanceToRoad / 18)
          : 0;
    const h = surf.height + underRoadOffset;
    posAttr.setY(i, h);

    // Rich Ibb green highland palette ("اللواء الأخضر" — proper hex converts sRGB -> Linear!)
    const r = Math.hypot(x, z);
    if (surf.isOnRoad) {
      col.setHex(0x47453e);
    } else if (h > 105) {
      // High rocky basalt ridges of Jabal Ba'dan & outer highland wall
      col.setHex(0x3a4732);
    } else if (h > 18) {
      // Stepped Yemeni agricultural terraces — alternating lush emerald & olive
      const band = Math.sin(h * 1.15) * 0.5 + 0.5;
      col.setHex(band > 0.5 ? 0x2d5924 : 0x42662b);
    } else if (r < 270) {
      // Urban highland ground (deep olive-green & stone-earth plazas)
      const n = Math.sin(x * 0.05) * Math.cos(z * 0.05);
      col.setHex(n > 0 ? 0x3f5432 : 0x4c543c);
    } else {
      // Verdant rural highland valleys
      const n = Math.sin(x * 0.03 + z * 0.025);
      col.setHex(n > 0 ? 0x2a5223 : 0x3d6329);
    }
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  geos.push(terrainGeo);

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });
  mats.push(terrainMat);
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 2. Road Network Ribbons
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    bumpMap: textures.roadBump,
    bumpScale: 0.06,
    roughness: 0.86,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const damagedMat = new THREE.MeshStandardMaterial({
    map: textures.damagedAsphalt,
    bumpMap: textures.roadBump,
    bumpScale: 0.11,
    roughness: 0.9,
    metalness: 0.03,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const gravelMat = new THREE.MeshStandardMaterial({
    map: textures.gravel,
    bumpMap: textures.roadBump,
    bumpScale: 0.15,
    roughness: 0.95,
    metalness: 0.01,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mudMat = new THREE.MeshStandardMaterial({
    map: textures.mud,
    bumpMap: textures.roadBump,
    bumpScale: 0.14,
    roughness: 0.88,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xa9a395,
    roughness: 0.88,
    metalness: 0.04,
  });
  const medianMat = new THREE.MeshStandardMaterial({
    color: 0xcdc7b8,
    roughness: 0.82,
  });
  const guardrailMat = new THREE.MeshStandardMaterial({
    color: 0x8f969c,
    roughness: 0.42,
    metalness: 0.72,
  });
  const roadMaterials = [asphaltMat, damagedMat, gravelMat, mudMat];
  mats.push(...roadMaterials, sidewalkMat, medianMat, guardrailMat);

  for (const road of ROADS) {
    const rMat =
      road.surface === 'asphalt'
        ? asphaltMat
        : road.surface === 'damaged_asphalt'
          ? damagedMat
          : road.surface === 'gravel'
            ? gravelMat
            : mudMat;
    buildRoadRibbon(road, textures, rMat, sidewalkMat, medianMat, guardrailMat, group, geos);
  }

  // 3. Central Roundabout Monument (`دوار وسط المدينة`)
  const rbGroup = new THREE.Group();
  const rbLawn = new THREE.Mesh(
    new THREE.CylinderGeometry(14.5, 16, 0.75, 28),
    new THREE.MeshStandardMaterial({ color: 0x3b6e35, roughness: 0.95 }),
  );
  rbLawn.position.y = 0.35;
  rbLawn.receiveShadow = true;
  const rbCurb = new THREE.Mesh(
    new THREE.TorusGeometry(15.2, 0.45, 8, 28),
    new THREE.MeshStandardMaterial({ color: 0xe6e0d0, roughness: 0.78 }),
  );
  rbCurb.rotation.x = Math.PI / 2;
  rbCurb.position.y = 0.65;
  const archStone = new THREE.MeshStandardMaterial({ color: 0xd9cbb0, roughness: 0.72 });
  const rbPlinth = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.2, 1.8, 12), archStone);
  rbPlinth.position.y = 1.4;
  // Traditional Yemeni arch monument
  const rbArch = new THREE.Mesh(new THREE.TorusGeometry(4.0, 0.65, 10, 20, Math.PI), archStone);
  rbArch.position.y = 2.6;
  const rbCrescent = new THREE.Mesh(
    new THREE.SphereGeometry(0.6, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xd9a838, metalness: 0.85, roughness: 0.2 }),
  );
  rbCrescent.position.y = 7.4;
  // Yemeni flag pole (Red / White / Black horizontal tricolor)
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.14, 15, 8),
    new THREE.MeshStandardMaterial({ color: 0xd8dce0, metalness: 0.85, roughness: 0.25 }),
  );
  pole.position.set(6.5, 7.6, -2.5);
  const flagRed = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 0.06), new THREE.MeshStandardMaterial({ color: 0xce1126, roughness: 0.7 }));
  flagRed.position.set(8.2, 14.3, -2.5);
  const flagWhite = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 0.06), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }));
  flagWhite.position.set(8.2, 13.6, -2.5);
  const flagBlack = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 0.06), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 }));
  flagBlack.position.set(8.2, 12.9, -2.5);

  rbGroup.add(rbLawn, rbCurb, rbPlinth, rbArch, rbCrescent, pole, flagRed, flagWhite, flagBlack);
  group.add(rbGroup);
  obstacles.push({ x: 0, z: 0, halfW: 11.5, halfD: 11.5, height: 10 });

  // 4. Historic Mosques: Great Mosque of Ibb & Queen Arwa Mosque in Jiblah
  buildMosque(78, -48, false, group, obstacles, geos, mats);
  buildMosque(-395, 446, true, group, obstacles, geos, mats);

  // 5. Georeferenced Real-World Building Reconstruction Layer (ZERO random boxes!)
  const staticObstacles: ObstacleBox[] = [...obstacles];
  let buildings: ReconstructedBuilding[] = loadReconstructedBuildings();
  let buildingLayer: ReconstructedBuildingLayer = buildReconstructedBuildings(buildings, textures);
  group.add(buildingLayer.group);

  obstacles.push(...buildingLayer.obstacles);
  const windowGlowMats: THREE.MeshStandardMaterial[] = [...buildingLayer.windowGlowMats];

  // Keep tree exclusion list synced with actual reconstructed buildings
  const placedBuildings: Array<{ x: number; z: number; r: number }> = [
    { x: 78, z: -48, r: 22 },
    { x: -395, z: 446, r: 26 },
    { x: -148, z: 56, r: 20 },
    { x: -16, z: 196, r: 16 },
    { x: -222, z: -135, r: 16 },
    ...buildings.map((b) => ({
      x: b.x,
      z: b.z,
      r: Math.max(b.width, b.depth) * 0.58,
    })),
  ];

  const urbanRoads = ROADS.filter(
    (r) => r.surface !== 'gravel' && r.surface !== 'mud' && r.id !== 'central_roundabout',
  );

  const rebuildBuildings = (next: ReconstructedBuilding[]) => {
    group.remove(buildingLayer.group);
    buildingLayer.dispose();
    buildings = next;
    buildingLayer = buildReconstructedBuildings(buildings, textures);
    group.add(buildingLayer.group);
    obstacles.length = 0;
    obstacles.push(...staticObstacles, ...buildingLayer.obstacles);
    windowGlowMats.length = 0;
    windowGlowMats.push(...buildingLayer.windowGlowMats);
  };

  // 6. Fuel Stations (Taiz Street & Ring Road — stopping near them refuels vehicle!)
  const fuelStations: Array<{ x: number; z: number; radius: number }> = [];
  for (const lm of LANDMARKS.filter((l) => l.kind === 'fuel')) {
    const fy = getTerrainHeight(lm.x, lm.z);
    const fg = new THREE.Group();
    fg.position.set(lm.x, fy, lm.z);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xb93026, roughness: 0.45 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.5 });
    mats.push(canopyMat, whiteMat);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(11, 1.0, 8), canopyMat);
    canopy.position.y = 5.2;
    fg.add(canopy);
    for (const px of [-4.6, 4.6]) {
      for (const pz of [-3.0, 3.0]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 5.2, 8), whiteMat);
        col.position.set(px, 2.6, pz);
        fg.add(col);
      }
    }
    const signTex = textures.createRoadSignTexture('محطة وقود', 'FUEL', '#b93026');
    const signPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 1.4),
      new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide }),
    );
    signPlane.position.set(0, 6.4, 0);
    fg.add(signPlane);
    group.add(fg);
    fuelStations.push({ x: lm.x, z: lm.z, radius: 14 });
  }

  // 7. Overhead & Roadside Arabic Directional Signs
  const signConfigs = [
    { x: 2, z: 72, rot: 0, ar: 'شارع تعز', en: 'Taiz Street', bg: '#13593a' },
    { x: -10, z: -48, rot: Math.PI, ar: 'طريق يريم · المخادر', en: 'Yarim · Al Makhadir', bg: '#13593a' },
    { x: 24, z: 245, rot: 0.3, ar: 'الخط الدائري', en: 'Ibb Ring Road', bg: '#194f78' },
    { x: -135, z: 256, rot: 0.7, ar: 'جبلة', en: 'Jiblah', bg: '#6e4d23' },
    { x: -288, z: 18, rot: Math.PI / 2, ar: 'طريق العدين', en: 'Al Udayn Road', bg: '#13593a' },
    { x: 282, z: -18, rot: -Math.PI / 2, ar: 'بعدان · المشنة', en: 'Ba’dan Highlands', bg: '#13593a' },
  ];
  const signPoleMat = new THREE.MeshStandardMaterial({ color: 0x6f767c, metalness: 0.7, roughness: 0.4 });
  mats.push(signPoleMat);
  for (const sc of signConfigs) {
    const sy = getTerrainHeight(sc.x, sc.z);
    const sg = new THREE.Group();
    sg.position.set(sc.x, sy, sc.z);
    sg.rotation.y = sc.rot;
    const tex = textures.createRoadSignTexture(sc.ar, sc.en, sc.bg);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(8.4, 2.7, 0.2),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }),
    );
    board.position.y = 7.4;
    // Wide overhead gantry truss tucked cleanly behind the Arabic sign board
    const beam = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.34, 0.34), signPoleMat);
    beam.position.set(0, 7.4, 0.28);
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7.6, 8), signPoleMat);
    p1.position.set(-9.4, 3.8, 0.28);
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7.6, 8), signPoleMat);
    p2.position.set(9.4, 3.8, 0.28);
    sg.add(beam, board, p1, p2);
    group.add(sg);
  }

  // 8. Streetlights & Electricity Poles with Sagging Overhead Cables
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x4b5157, metalness: 0.65, roughness: 0.48 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffc65c,
    emissiveIntensity: 0.15,
    roughness: 0.2,
  });
  const streetlightBulbMats = [bulbMat];
  mats.push(poleMat, bulbMat);

  const poleGeo = new THREE.CylinderGeometry(0.09, 0.13, 7.6, 6);
  const armGeo = new THREE.BoxGeometry(1.9, 0.12, 0.12);
  const lampGeo = new THREE.BoxGeometry(0.6, 0.16, 0.34);
  geos.push(poleGeo, armGeo, lampGeo);

  const lampPoints: THREE.Vector3[] = [];
  for (const road of urbanRoads.slice(0, 6)) {
    const pts = road.points.map((p) => new THREE.Vector3(p.x, p.y ?? 0, p.z));
    const curve = new THREE.CatmullRomCurve3(pts, Boolean(road.isLoop));
    const count = Math.floor(curve.getLength() / 42);
    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const right = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 1; i < count; i++) {
      curve.getPointAt(i / count, pt);
      curve.getTangentAt(i / count, tan).normalize();
      right.crossVectors(tan, up).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const lx = pt.x + right.x * side * (road.width * 0.5 + 1.4);
      const lz = pt.z + right.z * side * (road.width * 0.5 + 1.4);
      const ly = pt.y;
      lampPoints.push(new THREE.Vector3(lx, ly, lz));

      const pMesh = new THREE.Mesh(poleGeo, poleMat);
      pMesh.position.set(lx, ly + 3.8, lz);
      group.add(pMesh);

      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set(lx - right.x * side * 0.8, ly + 7.5, lz - right.z * side * 0.8);
      arm.rotation.y = Math.atan2(right.x, right.z);
      group.add(arm);

      const lamp = new THREE.Mesh(lampGeo, bulbMat);
      lamp.position.set(lx - right.x * side * 1.45, ly + 7.36, lz - right.z * side * 1.45);
      lamp.rotation.y = Math.atan2(right.x, right.z);
      group.add(lamp);
    }
  }

  // Overhead cables linking nearby poles (iconic Yemeni street detail)
  const cableMat = new THREE.LineBasicMaterial({ color: 0x202226, transparent: true, opacity: 0.65 });
  mats.push(cableMat);
  for (let i = 0; i < lampPoints.length - 1; i += 2) {
    const a = lampPoints[i];
    const b = lampPoints[i + 1];
    if (a.distanceTo(b) > 55) continue;
    const mid = a.clone().lerp(b, 0.5);
    mid.y += 6.1;
    const cGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(a.x, a.y + 7.0, a.z),
      mid,
      new THREE.Vector3(b.x, b.y + 7.0, b.z),
    ]);
    geos.push(cGeo);
    group.add(new THREE.Line(cGeo, cableMat));
  }

  // 9. Instanced Highland Trees & Green Terrace Shrubs (Zero-GC InstancedMesh!)
  const treeCount = 460;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.30, 3.2, 6);
  const canopyGeo = new THREE.DodecahedronGeometry(2.3, 1);
  geos.push(trunkGeo, canopyGeo);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4f3b2a, roughness: 0.94 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  mats.push(trunkMat, canopyMat);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  let tPlaced = 0;

  for (let attempt = 0; attempt < 2600 && tPlaced < treeCount; attempt++) {
    const angle = rng() * Math.PI * 2;
    const radius = 55 + Math.pow(rng(), 0.72) * 840;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    const s = querySurface(tx, tz);
    if (s.distanceToRoad < 11) continue;
    let blocked = false;
    for (let j = 0; j < placedBuildings.length; j++) {
      if (Math.hypot(tx - placedBuildings[j].x, tz - placedBuildings[j].z) < placedBuildings[j].r + 5) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    const scale = 0.72 + rng() * 0.88;
    const ty = s.height;
    dummy.position.set(tx, ty + 1.5 * scale, tz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(tPlaced, dummy.matrix);

    dummy.position.set(tx, ty + 3.9 * scale, tz);
    dummy.scale.set(scale * (0.9 + rng() * 0.4), scale * (0.8 + rng() * 0.45), scale * (0.9 + rng() * 0.4));
    dummy.updateMatrix();
    canopies.setMatrixAt(tPlaced, dummy.matrix);
    cTmp.setHSL(0.26 + rng() * 0.08, 0.36 + rng() * 0.2, 0.24 + rng() * 0.14);
    canopies.setColorAt(tPlaced, cTmp);
    tPlaced++;
  }
  trunks.count = tPlaced;
  canopies.count = tPlaced;
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  group.add(trunks, canopies);

  // 10. Instanced Basalt Highland Rocks
  const rockCount = 180;
  const rockGeo = new THREE.DodecahedronGeometry(1.5, 0);
  geos.push(rockGeo);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.04 });
  mats.push(rockMat);
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  let rPlaced = 0;
  for (let attempt = 0; attempt < 900 && rPlaced < rockCount; attempt++) {
    const a = rng() * Math.PI * 2;
    const r = 180 + rng() * 680;
    const rx = Math.cos(a) * r;
    const rz = Math.sin(a) * r;
    const s = querySurface(rx, rz);
    if (s.distanceToRoad < 10) continue;
    const sc = 0.8 + rng() * 2.1;
    dummy.position.set(rx, s.height + sc * 0.35, rz);
    dummy.rotation.set(rng() * 0.5, rng() * Math.PI, rng() * 0.5);
    dummy.scale.set(sc * 1.2, sc * 0.65, sc);
    dummy.updateMatrix();
    rocks.setMatrixAt(rPlaced, dummy.matrix);
    const tone = 0.28 + rng() * 0.18;
    cTmp.setRGB(tone + 0.05, tone + 0.03, tone);
    rocks.setColorAt(rPlaced, cTmp);
    rPlaced++;
  }
  rocks.count = rPlaced;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  rocks.computeBoundingSphere();
  group.add(rocks);

  // 11. Pedestrians on Taiz Street & City Center sidewalks (composite figures)
  const pedestrians: PedestrianActor[] = [];
  const pedTorsoGeo = new THREE.CylinderGeometry(0.21, 0.25, 0.92, 8);
  const pedLegGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.55, 6);
  const pedArmGeo = new THREE.CylinderGeometry(0.06, 0.055, 0.52, 6);
  const pedHeadGeo = new THREE.SphereGeometry(0.16, 8, 8);
  const pedCapGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.09, 8);
  geos.push(pedTorsoGeo, pedLegGeo, pedArmGeo, pedHeadGeo, pedCapGeo);
  const outfitColors = [0xe8e2d2, 0x3b4958, 0x6b4f3a, 0x2a5442, 0xcabca4];
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb98c68, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x241e1a, roughness: 0.9 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xd9cfbc, roughness: 0.85 });
  mats.push(skinMat, shoeMat, capMat);

  for (let i = 0; i < 16; i++) {
    const p = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: outfitColors[i % outfitColors.length], roughness: 0.88 });
    mats.push(bodyMat);
    const torso = new THREE.Mesh(pedTorsoGeo, bodyMat);
    torso.position.y = 0.96;
    const legL = new THREE.Mesh(pedLegGeo, shoeMat);
    legL.position.set(-0.09, 0.28, 0);
    const legR = new THREE.Mesh(pedLegGeo, shoeMat);
    legR.position.set(0.09, 0.28, 0);
    const armL = new THREE.Mesh(pedArmGeo, bodyMat);
    armL.position.set(-0.27, 1.02, 0);
    const armR = new THREE.Mesh(pedArmGeo, bodyMat);
    armR.position.set(0.27, 1.02, 0);
    const head = new THREE.Mesh(pedHeadGeo, skinMat);
    head.position.y = 1.56;
    const cap = new THREE.Mesh(pedCapGeo, capMat);
    cap.position.y = 1.67;
    p.add(torso, legL, legR, armL, armR, head, cap);

    const side = i % 2 === 0 ? 1 : -1;
    const startZ = 42 + i * 11.5;
    const ax = side * 9.5 + (startZ / 250) * 10;
    const bx = ax + 0.6;
    const bz = startZ + 18;
    p.position.set(ax, getTerrainHeight(ax, startZ), startZ);
    group.add(p);
    pedestrians.push({
      mesh: p,
      ax,
      az: startZ,
      bx,
      bz,
      t: rng(),
      dir: rng() > 0.5 ? 1 : -1,
      speed: 0.06 + rng() * 0.05,
    });
  }

  // 12. Al Dhihar Market Parking Bay Marker
  const py = getTerrainHeight(-148, 56);
  const parkingBayMesh = new THREE.Mesh(
    new THREE.RingGeometry(4.4, 5.2, 4),
    new THREE.MeshBasicMaterial({ color: 0xf1c12c, side: THREE.DoubleSide }),
  );
  parkingBayMesh.rotation.x = -Math.PI / 2;
  parkingBayMesh.rotation.z = Math.PI / 4;
  parkingBayMesh.position.set(-148, py + 0.14, 56);
  group.add(parkingBayMesh);

  // 13. Active Mission Beacon (repositioned dynamically during missions)
  const missionBeacon = new THREE.Group();
  missionBeacon.visible = false;
  const beaconRing = new THREE.Mesh(
    new THREE.TorusGeometry(6.5, 0.35, 10, 32),
    new THREE.MeshBasicMaterial({ color: 0xf4c44e }),
  );
  beaconRing.rotation.x = Math.PI / 2;
  beaconRing.position.y = 0.5;
  const beaconPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 6.2, 34, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xf4c44e,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beaconPillar.position.y = 17;
  missionBeacon.add(beaconRing, beaconPillar);
  group.add(missionBeacon);

  // 14. Roadside Yemeni Vendor Stalls (striped canopies + produce crates)
  const stallClusters = [
    { x: 34, z: 162, rot: 0, count: 4, spacing: 5.4 }, // Taiz Street Market
    { x: -118, z: -420, rot: Math.PI / 2, count: 3, spacing: 5.6 }, // Al Makhadir Produce Souq
  ];
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x8a5f32, roughness: 0.88 });
  const fruitColors = [0xd6482b, 0x4b8f38, 0xe8b92f, 0xd47626];
  const canopyPalette = [0xb93026, 0x1e6b4f, 0x2a548a, 0xc77d24];
  const stallPostGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.55, 6);
  const stallCanopyGeo = new THREE.BoxGeometry(3.8, 0.14, 2.8);
  const crateGeo = new THREE.BoxGeometry(1.15, 0.55, 0.9);
  const produceGeo = new THREE.BoxGeometry(0.95, 0.2, 0.72);
  geos.push(stallPostGeo, stallCanopyGeo, crateGeo, produceGeo);
  mats.push(crateMat);

  for (const sc of stallClusters) {
    const cg = new THREE.Group();
    cg.position.set(sc.x, getTerrainHeight(sc.x, sc.z), sc.z);
    cg.rotation.y = sc.rot;
    for (let i = 0; i < sc.count; i++) {
      const sg = new THREE.Group();
      sg.position.set(0, 0, (i - (sc.count - 1) * 0.5) * sc.spacing);
      const canopyMat = new THREE.MeshStandardMaterial({
        color: canopyPalette[i % canopyPalette.length],
        roughness: 0.78,
      });
      const prodMat = new THREE.MeshStandardMaterial({
        color: fruitColors[i % fruitColors.length],
        roughness: 0.72,
      });
      mats.push(canopyMat, prodMat);

      const canopy = new THREE.Mesh(stallCanopyGeo, canopyMat);
      canopy.position.y = 2.55;
      canopy.rotation.z = 0.08;
      sg.add(canopy);
      for (const px of [-1.7, 1.7]) {
        for (const pz of [-1.2, 1.2]) {
          const post = new THREE.Mesh(stallPostGeo, poleMat);
          post.position.set(px, 1.27, pz);
          sg.add(post);
        }
      }
      for (const cz of [-0.72, 0.72]) {
        const crate = new THREE.Mesh(crateGeo, crateMat);
        crate.position.set(0.35, 0.28, cz);
        sg.add(crate);
        const prod = new THREE.Mesh(produceGeo, prodMat);
        prod.position.set(0.35, 0.62, cz);
        sg.add(prod);
      }
      cg.add(sg);
    }
    group.add(cg);
  }

  // 15. Working 3D Traffic Light Signals at Major Ibb Intersections
  const trafficLights: TrafficLightActor[] = [];
  const tlConfigs: Array<{ x: number; z: number; rot: number; axis: 'ns' | 'ew'; phase: number }> = [
    { x: 18, z: 170, rot: 0, axis: 'ns', phase: 0 }, // Taiz St / Market crossroad
    { x: 24, z: 258, rot: 0.25, axis: 'ns', phase: 4 }, // South Ring / Taiz St
    { x: -272, z: 28, rot: Math.PI / 2, axis: 'ew', phase: 2 }, // Al Dhihar / West Ring
    { x: 12, z: -265, rot: Math.PI, axis: 'ns', phase: 7 }, // North Ring / Yarim Rd
  ];
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.55, metalness: 0.4 });
  const tlPoleGeo = new THREE.CylinderGeometry(0.11, 0.14, 5.4, 8);
  const tlArmGeo = new THREE.BoxGeometry(3.2, 0.16, 0.16);
  const tlBoxGeo = new THREE.BoxGeometry(0.46, 1.24, 0.42);
  const tlLampGeo = new THREE.CircleGeometry(0.14, 12);
  geos.push(tlPoleGeo, tlArmGeo, tlBoxGeo, tlLampGeo);
  mats.push(housingMat);

  for (const cfg of tlConfigs) {
    const tlg = new THREE.Group();
    const ty = getTerrainHeight(cfg.x, cfg.z);
    tlg.position.set(cfg.x, ty, cfg.z);
    tlg.rotation.y = cfg.rot;

    const pMesh = new THREE.Mesh(tlPoleGeo, poleMat);
    pMesh.position.y = 2.7;
    const arm = new THREE.Mesh(tlArmGeo, poleMat);
    arm.position.set(-1.5, 5.2, 0);
    const box = new THREE.Mesh(tlBoxGeo, housingMat);
    box.position.set(-2.9, 5.05, 0);

    const redMat = new THREE.MeshStandardMaterial({ color: 0x551212, emissive: 0xff2218, emissiveIntensity: 0.15, roughness: 0.2 });
    const amberMat = new THREE.MeshStandardMaterial({ color: 0x554210, emissive: 0xffb318, emissiveIntensity: 0.1, roughness: 0.2 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x114f26, emissive: 0x20df66, emissiveIntensity: 2.8, roughness: 0.2 });
    mats.push(redMat, amberMat, greenMat);

    for (const faceZ of [0.22, -0.22]) {
      const fRot = faceZ > 0 ? 0 : Math.PI;
      const rLamp = new THREE.Mesh(tlLampGeo, redMat);
      rLamp.position.set(-2.9, 5.42, faceZ);
      rLamp.rotation.y = fRot;
      const aLamp = new THREE.Mesh(tlLampGeo, amberMat);
      aLamp.position.set(-2.9, 5.05, faceZ);
      aLamp.rotation.y = fRot;
      const gLamp = new THREE.Mesh(tlLampGeo, greenMat);
      gLamp.position.set(-2.9, 4.68, faceZ);
      gLamp.rotation.y = fRot;
      tlg.add(rLamp, aLamp, gLamp);
    }
    tlg.add(pMesh, arm, box);
    group.add(tlg);

    trafficLights.push({
      group: tlg,
      redMat,
      amberMat,
      greenMat,
      x: cfg.x,
      z: cfg.z,
      axis: cfg.axis,
      phaseOffset: cfg.phase,
      state: 'green',
    });
  }

  // 16. Drifting Highland Clouds over Ibb's Terraced Peaks
  const cloudGroup = new THREE.Group();
  const cloudPuffGeo = new THREE.DodecahedronGeometry(1, 1);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f8,
    roughness: 0.96,
    metalness: 0,
    transparent: true,
    opacity: 0.78,
  });
  geos.push(cloudPuffGeo);
  mats.push(cloudMat);
  for (let i = 0; i < 14; i++) {
    const cg = new THREE.Group();
    const angle = (i / 14) * Math.PI * 2 + rng() * 0.35;
    const rad = 220 + rng() * 620;
    const cy = 175 + rng() * 65;
    cg.position.set(Math.cos(angle) * rad, cy, Math.sin(angle) * rad);
    const puffCount = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffCount; p++) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      const sx = 18 + rng() * 20;
      const sy = 5.5 + rng() * 4.5;
      const sz = 14 + rng() * 14;
      puff.scale.set(sx, sy, sz);
      puff.position.set((p - puffCount * 0.4) * 14, (rng() - 0.5) * 4, (rng() - 0.5) * 10);
      cg.add(puff);
    }
    cloudGroup.add(cg);
  }
  group.add(cloudGroup);

  return {
    group,
    obstacles,
    roadMaterials,
    streetlightBulbMats,
    windowGlowMats,
    pedestrians,
    trafficLights,
    cloudGroup,
    fuelStations,
    missionBeacon,
    parkingBayMesh,
    get buildings() {
      return buildings;
    },
    rebuildBuildings,
    dispose: () => {
      buildingLayer.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
