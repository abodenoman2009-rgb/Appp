import type {
  DistrictId,
  DistrictInfo,
  LandmarkPoint,
  RoadDefinition,
  RoadNode,
  RoadSurface,
} from './types';

// Real-world anchor: Ibb City Center (Al-Adin / Taiz junction roundabout)
export const IBB_ORIGIN_LAT = 13.9667;
export const IBB_ORIGIN_LON = 44.1833;
export const IBB_BASE_ELEVATION_M = 2050;

export const WORLD_RADIUS = 760;
export const TERRAIN_EXTENT = 1900; // Visual mountains extend well past playable radius

export function worldToGeo(x: number, z: number): { lat: number; lon: number } {
  // Approximate real-world scale mapping anchored at Ibb City Center roundabout
  const lat = IBB_ORIGIN_LAT - z * 0.000042;
  const lon = IBB_ORIGIN_LON + x * 0.000044;
  return { lat, lon };
}

export function geoToWorld(lat: number, lon: number): { x: number; z: number } {
  const x = (lon - IBB_ORIGIN_LON) / 0.000044;
  const z = (IBB_ORIGIN_LAT - lat) / 0.000042;
  return { x, z };
}

export const DISTRICTS: DistrictInfo[] = [
  {
    id: 'city_center',
    name: 'Ibb City Center',
    arabicName: 'وسط المدينة',
    center: { x: 0, z: 24 },
    spawnYaw: Math.PI, // Facing South down Taiz Street
    realElevationM: 2050,
    lat: 13.9667,
    lon: 44.1833,
    description: 'Central roundabout hub linking the Old City stone towers, Taiz Street, and Yarim Road.',
  },
  {
    id: 'taiz_street',
    name: 'Taiz Street',
    arabicName: 'شارع تعز',
    center: { x: 10, z: 165 },
    spawnYaw: Math.PI,
    realElevationM: 2032,
    lat: 13.9565,
    lon: 44.1838,
    description: 'Bustling dual-lane commercial avenue lined with shops, restaurants, and markets.',
  },
  {
    id: 'ring_road',
    name: 'Ibb Ring Road',
    arabicName: 'الخط الدائري',
    center: { x: -245, z: -90 },
    spawnYaw: -0.3,
    realElevationM: 2068,
    lat: 13.9708,
    lon: 44.1725,
    description: 'Sweeping mountain ring highway encircling Ibb with panoramic valley vistas.',
  },
  {
    id: 'al_mashannah',
    name: 'Al Mashannah',
    arabicName: 'المشنة',
    center: { x: 155, z: -30 },
    spawnYaw: -Math.PI / 2,
    realElevationM: 2095,
    lat: 13.9682,
    lon: 44.1912,
    description: 'Eastern hillside district rising toward Old Ibb and Jabal Ba’dan.',
  },
  {
    id: 'al_dhihar',
    name: 'Al Dhihar',
    arabicName: 'الظهار',
    center: { x: -160, z: 32 },
    spawnYaw: Math.PI / 2,
    realElevationM: 2044,
    lat: 13.9652,
    lon: 44.1755,
    description: 'Western urban district connecting market avenues and residential stone neighborhoods.',
  },
  {
    id: 'al_udayn',
    name: 'Al Udayn Road',
    arabicName: 'طريق العدين',
    center: { x: -415, z: 42 },
    spawnYaw: Math.PI / 2,
    realElevationM: 1965,
    lat: 13.9645,
    lon: 44.1605,
    description: 'Winding western mountain highway carving through green terraced valleys.',
  },
  {
    id: 'yarim_road',
    name: 'Yarim Road',
    arabicName: 'طريق يريم',
    center: { x: 12, z: -330 },
    spawnYaw: 0,
    realElevationM: 2115,
    lat: 13.9885,
    lon: 44.1842,
    description: 'Northern highland corridor climbing out of Ibb toward Yarim plateau.',
  },
  {
    id: 'jiblah',
    name: 'Jiblah',
    arabicName: 'جبلة',
    center: { x: -375, z: 430 },
    spawnYaw: 0.72,
    realElevationM: 1990,
    lat: 13.9278,
    lon: 44.1520,
    description: 'Historic hill-town home to the twin-minaret Queen Arwa Mosque and stone alleys.',
  },
  {
    id: 'badan',
    name: 'Ba’dan',
    arabicName: 'بعدان',
    center: { x: 485, z: -15 },
    spawnYaw: -1.15,
    realElevationM: 2295,
    lat: 13.9688,
    lon: 44.2125,
    description: 'Lush mist-shrouded eastern mountain switchbacks with sweeping agricultural terraces.',
  },
  {
    id: 'al_makhadir',
    name: 'Al Makhadir',
    arabicName: 'المخادر',
    center: { x: -120, z: -435 },
    spawnYaw: 0.35,
    realElevationM: 1985,
    lat: 14.0185,
    lon: 44.1720,
    description: 'Northern agricultural valley highway surrounded by terraced farms and rural villages.',
  },
];

export const DISTRICT_MAP: Record<DistrictId, DistrictInfo> = DISTRICTS.reduce(
  (acc, d) => {
    acc[d.id] = d;
    return acc;
  },
  {} as Record<DistrictId, DistrictInfo>,
);

export const ROADS: RoadDefinition[] = [
  {
    id: 'central_roundabout',
    name: 'City Center Roundabout',
    arabicName: 'دوار وسط المدينة',
    districtId: 'city_center',
    width: 11,
    surface: 'asphalt',
    isLoop: true,
    hasSidewalk: true,
    speedLimitKmh: 35,
    points: Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2;
      return { x: Math.cos(a) * 26, z: Math.sin(a) * 26, y: 0 };
    }),
  },
  {
    id: 'taiz_street',
    name: 'Taiz Street',
    arabicName: 'شارع تعز',
    districtId: 'taiz_street',
    width: 16,
    surface: 'asphalt',
    hasMedian: true,
    hasSidewalk: true,
    speedLimitKmh: 60,
    points: [
      { x: 0, z: 26, y: 0 },
      { x: 4, z: 95, y: -1.0 },
      { x: 10, z: 170, y: -2.2 },
      { x: 14, z: 258, y: -3.2 },
      { x: 24, z: 365, y: -6.0 },
      { x: 40, z: 470, y: -11.5 },
    ],
  },
  {
    id: 'yarim_road',
    name: 'Yarim Road',
    arabicName: 'طريق يريم',
    districtId: 'yarim_road',
    width: 14,
    surface: 'asphalt',
    hasMedian: true,
    hasSidewalk: true,
    speedLimitKmh: 80,
    points: [
      { x: 0, z: -26, y: 0 },
      { x: -8, z: -110, y: 1.5 },
      { x: -4, z: -195, y: 4.0 },
      { x: 2, z: -265, y: 7.5 },
      { x: 22, z: -365, y: 15.0 },
      { x: 44, z: -470, y: 24.5 },
      { x: 64, z: -575, y: 34.0 },
    ],
  },
  {
    id: 'al_mashannah_ave',
    name: 'Al Mashannah Avenue',
    arabicName: 'شارع المشنة',
    districtId: 'al_mashannah',
    width: 12,
    surface: 'damaged_asphalt',
    hasSidewalk: true,
    speedLimitKmh: 45,
    points: [
      { x: 26, z: 0, y: 0 },
      { x: 90, z: -12, y: 3.0 },
      { x: 155, z: -26, y: 8.5 },
      { x: 222, z: -18, y: 13.0 },
      { x: 265, z: -12, y: 16.0 },
    ],
  },
  {
    id: 'al_dhihar_ave',
    name: 'Al Dhihar Street',
    arabicName: 'شارع الظهار',
    districtId: 'al_dhihar',
    width: 13,
    surface: 'asphalt',
    hasSidewalk: true,
    speedLimitKmh: 50,
    points: [
      { x: -26, z: 0, y: 0 },
      { x: -95, z: 14, y: -0.6 },
      { x: -165, z: 28, y: -1.2 },
      { x: -235, z: 22, y: 0.5 },
      { x: -272, z: 18, y: 1.5 },
    ],
  },
  {
    id: 'ring_road',
    name: 'Ibb Ring Road',
    arabicName: 'الخط الدائري',
    districtId: 'ring_road',
    width: 15,
    surface: 'asphalt',
    hasMedian: true,
    hasGuardrail: true,
    isLoop: true,
    speedLimitKmh: 75,
    points: [
      { x: 2, z: -265, y: 7.5 },
      { x: 118, z: -248, y: 10.5 },
      { x: 222, z: -165, y: 13.5 },
      { x: 265, z: -12, y: 16.0 },
      { x: 245, z: 120, y: 10.0 },
      { x: 160, z: 228, y: 1.5 },
      { x: 14, z: 258, y: -3.2 },
      { x: -122, z: 244, y: -2.0 },
      { x: -228, z: 162, y: 0.5 },
      { x: -272, z: 18, y: 1.5 },
      { x: -245, z: -115, y: 3.5 },
      { x: -148, z: -225, y: 6.0 },
    ],
  },
  {
    id: 'jiblah_road',
    name: 'Jiblah Historic Road',
    arabicName: 'طريق جبلة',
    districtId: 'jiblah',
    width: 11.5,
    surface: 'damaged_asphalt',
    hasGuardrail: true,
    speedLimitKmh: 50,
    points: [
      { x: -122, z: 244, y: -2.0 },
      { x: -190, z: 295, y: -4.5 },
      { x: -265, z: 345, y: -6.0 },
      { x: -338, z: 392, y: -1.5 },
      { x: -392, z: 440, y: 4.0 },
      { x: -450, z: 488, y: 6.5 },
    ],
  },
  {
    id: 'al_udayn_road',
    name: 'Al Udayn Road',
    arabicName: 'طريق العدين',
    districtId: 'al_udayn',
    width: 11.5,
    surface: 'damaged_asphalt',
    hasGuardrail: true,
    speedLimitKmh: 55,
    points: [
      { x: -272, z: 18, y: 1.5 },
      { x: -348, z: 26, y: -2.5 },
      { x: -425, z: 54, y: -9.5 },
      { x: -505, z: 24, y: -18.0 },
      { x: -578, z: 68, y: -25.0 },
      { x: -640, z: 112, y: -31.0 },
    ],
  },
  {
    id: 'badan_road',
    name: 'Ba’dan Mountain Road',
    arabicName: 'طريق بعدان الجبلي',
    districtId: 'badan',
    width: 11,
    surface: 'damaged_asphalt',
    hasGuardrail: true,
    speedLimitKmh: 45,
    points: [
      { x: 265, z: -12, y: 16.0 },
      { x: 332, z: -48, y: 24.5 },
      { x: 404, z: -58, y: 34.0 },
      { x: 468, z: -20, y: 42.5 },
      { x: 528, z: 34, y: 50.5 },
      { x: 584, z: -28, y: 60.0 },
      { x: 615, z: -118, y: 68.0 },
    ],
  },
  {
    id: 'al_makhadir_road',
    name: 'Al Makhadir Highway',
    arabicName: 'طريق المخادر',
    districtId: 'al_makhadir',
    width: 12.5,
    surface: 'asphalt',
    hasGuardrail: true,
    speedLimitKmh: 75,
    points: [
      { x: 2, z: -265, y: 7.5 },
      { x: -42, z: -338, y: 4.5 },
      { x: -96, z: -412, y: 1.0 },
      { x: -148, z: -492, y: -3.0 },
      { x: -195, z: -582, y: -6.5 },
    ],
  },
  {
    id: 'rural_highland_trail',
    name: 'Ba’dan Terraces Trail',
    arabicName: 'طريق المدرجات الزراعية',
    districtId: 'badan',
    width: 9.0,
    surface: 'gravel',
    speedLimitKmh: 35,
    points: [
      { x: 468, z: -20, y: 42.5 },
      { x: 445, z: -135, y: 39.0 },
      { x: 380, z: -245, y: 31.0 },
      { x: 270, z: -328, y: 21.0 },
      { x: 152, z: -378, y: 17.0 },
      { x: 22, z: -365, y: 15.0 },
    ],
  },
  {
    id: 'mud_farm_lane',
    name: 'Al Makhadir Farm Track',
    arabicName: 'مسار المزارع',
    districtId: 'al_makhadir',
    width: 8.5,
    surface: 'mud',
    speedLimitKmh: 30,
    points: [
      { x: -96, z: -412, y: 1.0 },
      { x: -205, z: -368, y: 2.0 },
      { x: -285, z: -292, y: 4.5 },
      { x: -245, z: -115, y: 3.5 },
    ],
  },
  {
    id: 'taiz_connector_west',
    name: 'Al Dhihar Market Crossroad',
    arabicName: 'شارع السوق',
    districtId: 'al_dhihar',
    width: 11,
    surface: 'asphalt',
    hasSidewalk: true,
    speedLimitKmh: 40,
    points: [
      { x: -165, z: 28, y: -1.2 },
      { x: -110, z: 108, y: -1.8 },
      { x: 10, z: 170, y: -2.2 },
    ],
  },
];

export const LANDMARKS: LandmarkPoint[] = [
  {
    id: 'ibb_roundabout',
    name: 'City Center Roundabout',
    arabicName: 'دوار وسط المدينة',
    districtId: 'city_center',
    x: 0,
    z: 0,
    radius: 26,
    kind: 'roundabout',
  },
  {
    id: 'old_city_mosque',
    name: 'Great Mosque of Ibb',
    arabicName: 'الجامع الكبير إب',
    districtId: 'al_mashannah',
    x: 78,
    z: -48,
    radius: 22,
    kind: 'mosque',
  },
  {
    id: 'taiz_market',
    name: 'Taiz Street Market',
    arabicName: 'سوق شارع تعز',
    districtId: 'taiz_street',
    x: 34,
    z: 162,
    radius: 18,
    kind: 'market',
  },
  {
    id: 'dhihar_parking',
    name: 'Al Dhihar Parking Lot',
    arabicName: 'موقف الظهار',
    districtId: 'al_dhihar',
    x: -148,
    z: 56,
    radius: 18,
    kind: 'parking',
  },
  {
    id: 'queen_arwa_mosque',
    name: 'Queen Arwa Mosque',
    arabicName: 'جامع الملكة أروى',
    districtId: 'jiblah',
    x: -395,
    z: 446,
    radius: 26,
    kind: 'mosque',
  },
  {
    id: 'badan_overlook',
    name: 'Ba’dan Valley Overlook',
    arabicName: 'مطل بعدان',
    districtId: 'badan',
    x: 615,
    z: -118,
    radius: 20,
    kind: 'viewpoint',
  },
  {
    id: 'makhadir_market',
    name: 'Al Makhadir Produce Souq',
    arabicName: 'سوق المخادر',
    districtId: 'al_makhadir',
    x: -118,
    z: -420,
    radius: 22,
    kind: 'market',
  },
  {
    id: 'yarim_gate',
    name: 'Yarim Highland Gate',
    arabicName: 'مدخل طريق يريم',
    districtId: 'yarim_road',
    x: 56,
    z: -545,
    radius: 22,
    kind: 'village',
  },
  {
    id: 'udayn_pass',
    name: 'Al Udayn Terrace Pass',
    arabicName: 'عقبة العدين',
    districtId: 'al_udayn',
    x: -552,
    z: 52,
    radius: 20,
    kind: 'viewpoint',
  },
  {
    id: 'taiz_fuel',
    name: 'Taiz Street Fuel Station',
    arabicName: 'محطة وقود شارع تعز',
    districtId: 'taiz_street',
    x: -16,
    z: 196,
    radius: 16,
    kind: 'fuel',
  },
  {
    id: 'ring_fuel',
    name: 'Ring Road Fuel Station',
    arabicName: 'محطة الخط الدائري',
    districtId: 'ring_road',
    x: -222,
    z: -135,
    radius: 16,
    kind: 'fuel',
  },
];

// Precompute dense polyline segments for fast height carving & surface queries
export interface RoadSegmentSample {
  road: RoadDefinition;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  lenSq: number;
  len: number;
  dirX: number;
  dirZ: number;
}

function buildSegments(): RoadSegmentSample[] {
  const segs: RoadSegmentSample[] = [];
  for (const road of ROADS) {
    const pts = road.points;
    const count = road.isLoop ? pts.length : pts.length - 1;
    for (let i = 0; i < count; i++) {
      const a: RoadNode = pts[i];
      const b: RoadNode = pts[(i + 1) % pts.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const lenSq = dx * dx + dz * dz;
      const len = Math.sqrt(lenSq) || 1;
      segs.push({
        road,
        ax: a.x,
        ay: a.y ?? 0,
        az: a.z,
        bx: b.x,
        by: b.y ?? 0,
        bz: b.z,
        lenSq,
        len,
        dirX: dx / len,
        dirZ: dz / len,
      });
    }
  }
  return segs;
}

export const ROAD_SEGMENTS: RoadSegmentSample[] = buildSegments();

// Deterministic natural highland heightfield BEFORE road flattening
export function getNaturalTerrainHeight(x: number, z: number): number {
  const r = Math.sqrt(x * x + z * z);

  // Jabal Ba'dan rises dramatically in the East (+X)
  const badanRise =
    Math.max(0, (x - 120) / 520) ** 1.45 * 92 +
    Math.exp(-((x - 620) ** 2 + (z + 60) ** 2) / 145000) * 65;

  // Western Al Udayn valleys dip slightly then climb into distant green ridges
  const udaynDip =
    x < -220 ? -Math.min(34, ((Math.abs(x) - 220) / 420) * 32) : 0;
  const udaynRidge =
    x < -580 ? Math.max(0, (-x - 580) / 400) ** 1.5 * 85 : 0;

  // Northern Yarim plateau climbs gently
  const yarimRise =
    z < -180 && x > -80
      ? Math.max(0, (-z - 180) / 500) ** 1.25 * 48
      : 0;

  // Outer dramatic mountain amphitheater surrounding Ibb (natural outdoor perimeter!)
  const ringWall =
    r > 640 ? Math.pow((r - 640) / 560, 1.55) * 190 : 0;

  // Layered rolling highland ridges (sinusoidal fBM without allocations)
  const undulation =
    Math.sin(x * 0.008 + 0.5) * Math.cos(z * 0.007 - 0.3) * 12 +
    Math.sin(x * 0.019 - z * 0.014) * 5.2 +
    Math.cos(x * 0.036 + z * 0.029) * 1.8;

  // Keep central basin gently sloped
  const basinFlatten = Math.min(1, Math.max(0, (r - 120) / 260));
  const raw =
    (undulation + badanRise + udaynDip + udaynRidge + yarimRise) *
      (0.2 + 0.8 * basinFlatten) +
    ringWall;

  // Authentic Yemeni Agricultural Terrace stepping on green hillsides
  if (r > 210 && r < 1150 && raw > 10 && raw < 165) {
    const step = 4.6;
    const phase = raw / step;
    const frac = phase - Math.floor(phase);
    const terraceBlend = Math.min(1, Math.max(0, (r - 240) / 140));
    const stepped =
      (Math.floor(phase) + Math.pow(frac, 3.2) * 0.25) * step;
    return raw * (1 - terraceBlend * 0.62) + stepped * (terraceBlend * 0.62);
  }

  return raw;
}

export interface SurfaceQueryResult {
  height: number;
  surface: Exclude<RoadSurface, 'wet_asphalt'>;
  road: RoadDefinition | null;
  distanceToRoad: number;
  isOnRoad: boolean;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function querySurface(x: number, z: number): SurfaceQueryResult {
  let bestDist = Infinity;
  let bestSeg: RoadSegmentSample | null = null;
  let bestT = 0;

  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const s = ROAD_SEGMENTS[i];
    const apx = x - s.ax;
    const apz = z - s.az;
    const t = Math.max(0, Math.min(1, (apx * (s.bx - s.ax) + apz * (s.bz - s.az)) / s.lenSq));
    const cx = s.ax + (s.bx - s.ax) * t;
    const cz = s.az + (s.bz - s.az) * t;
    const dx = x - cx;
    const dz = z - cz;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < bestDist) {
      bestDist = d;
      bestSeg = s;
      bestT = t;
    }
  }

  const naturalH = getNaturalTerrainHeight(x, z);

  // Also flatten central roundabout island
  const centerR = Math.sqrt(x * x + z * z);
  if (centerR < 34) {
    const islandH = centerR < 15 ? 0.55 * (1 - smoothstep(11, 15, centerR)) : 0;
    return {
      height: islandH,
      surface: centerR < 15 ? 'gravel' : 'asphalt',
      road: ROADS[0],
      distanceToRoad: Math.max(0, Math.abs(centerR - 26) - 5.5),
      isOnRoad: centerR >= 18 && centerR <= 33,
    };
  }

  if (bestSeg) {
    const halfW = bestSeg.road.width * 0.5;
    const shoulder = bestSeg.road.hasSidewalk ? halfW + 2.8 : halfW + 2.0;
    const blendOuter = shoulder + 18;
    const roadH = bestSeg.ay + (bestSeg.by - bestSeg.ay) * bestT;

    if (bestDist <= shoulder) {
      // Smooth sidewalk curb lip slightly raised for crisp visual grounding
      const curb = bestSeg.road.hasSidewalk && bestDist > halfW ? 0.14 : 0;
      return {
        height: roadH + curb,
        surface: bestSeg.road.surface,
        road: bestSeg.road,
        distanceToRoad: Math.max(0, bestDist - halfW),
        isOnRoad: bestDist <= halfW + 0.3,
      };
    }

    if (bestDist < blendOuter) {
      const k = smoothstep(shoulder, blendOuter, bestDist);
      const h = roadH * (1 - k) + naturalH * k;
      return {
        height: h,
        surface: k < 0.35 ? 'gravel' : 'mud',
        road: bestSeg.road,
        distanceToRoad: bestDist - halfW,
        isOnRoad: false,
      };
    }
  }

  return {
    height: naturalH,
    surface: naturalH > 26 ? 'gravel' : 'mud',
    road: null,
    distanceToRoad: bestDist,
    isOnRoad: false,
  };
}

export function getTerrainHeight(x: number, z: number): number {
  return querySurface(x, z).height;
}

export function getElevationMeters(worldY: number): number {
  return Math.round(IBB_BASE_ELEVATION_M + worldY * 3.4);
}

export function getDistrictAt(x: number, z: number): DistrictInfo {
  const surf = querySurface(x, z);
  if (surf.road && surf.distanceToRoad < 42) {
    return DISTRICT_MAP[surf.road.districtId];
  }
  let closest = DISTRICTS[0];
  let best = Infinity;
  for (const d of DISTRICTS) {
    const dx = x - d.center.x;
    const dz = z - d.center.z;
    const dist = dx * dx + dz * dz;
    if (dist < best) {
      best = dist;
      closest = d;
    }
  }
  return closest;
}

export function getSurfaceGrip(
  surface: RoadSurface,
  offRoadBonus = 0,
): number {
  switch (surface) {
    case 'asphalt':
      return 1.0;
    case 'damaged_asphalt':
      return 0.84;
    case 'wet_asphalt':
      return 0.68;
    case 'gravel':
      return Math.min(0.92, 0.56 + offRoadBonus * 0.72);
    case 'mud':
      return Math.min(0.84, 0.42 + offRoadBonus * 0.88);
  }
}

export function getSurfaceRoughnessBump(surface: RoadSurface): number {
  switch (surface) {
    case 'asphalt':
    case 'wet_asphalt':
      return 0.02;
    case 'damaged_asphalt':
      return 0.16;
    case 'gravel':
      return 0.34;
    case 'mud':
      return 0.28;
  }
}
