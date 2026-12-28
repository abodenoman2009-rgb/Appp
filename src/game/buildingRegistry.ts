import * as THREE from 'three';
import {
  IBB_BASE_ELEVATION_M,
  IBB_ORIGIN_LAT,
  IBB_ORIGIN_LON,
  ROADS,
  geoToWorld,
  getTerrainHeight,
  querySurface,
  worldToGeo,
} from './mapData';
import type {
  BuildingRoofType,
  BuildingShapeKind,
  BuildingStyle,
  DistrictReconstructionSummary,
  GeoJsonImportResult,
  ReconstructedBuilding,
  ReferenceDiffItem,
} from './buildingTypes';
import type { DistrictId, Vec2 } from './types';

export const BUILDING_OVERRIDES_STORAGE_KEY = 'ibb_city_drive_buildings_v1';

interface SeedOptions {
  id: string;
  name: string;
  arabicName: string;
  districtId: DistrictId;
  roadId?: string;
  x: number;
  z: number;
  orientationRad: number;
  shape?: BuildingShapeKind;
  width: number;
  depth: number;
  floors: number;
  roofType?: BuildingRoofType;
  style: BuildingStyle;
  hasGroundShops?: boolean;
  shopSignArabic?: string;
  awningColor?: string;
  balconyFloors?: number[];
  hasStairTower?: boolean;
  hasWaterTank?: boolean;
  hasSolarPanel?: boolean;
  hasAcUnits?: boolean;
  verificationStatus?: 'verified' | 'estimated' | 'needs_review';
  notes?: string;
}

function makeBuilding(opts: SeedOptions): ReconstructedBuilding {
  const geo = worldToGeo(opts.x, opts.z);
  const floorH = opts.style === 'commercial_glass' || opts.style === 'hotel' ? 3.6 : 3.3;
  return {
    id: opts.id,
    name: opts.name,
    arabicName: opts.arabicName,
    districtId: opts.districtId,
    roadId: opts.roadId,
    lat: Number(geo.lat.toFixed(6)),
    lon: Number(geo.lon.toFixed(6)),
    x: Number(opts.x.toFixed(2)),
    z: Number(opts.z.toFixed(2)),
    orientationRad: opts.orientationRad,
    shape: opts.shape ?? 'rect',
    width: opts.width,
    depth: opts.depth,
    floors: opts.floors,
    heightM: Number((opts.floors * floorH).toFixed(1)),
    roofType: opts.roofType ?? (opts.hasStairTower ? 'stairwell_tower' : 'flat_parapet'),
    style: opts.style,
    hasGroundShops: opts.hasGroundShops ?? false,
    shopSignArabic: opts.shopSignArabic,
    awningColor: opts.awningColor,
    balconyFloors: opts.balconyFloors ?? [],
    hasStairTower: opts.hasStairTower ?? false,
    hasWaterTank: opts.hasWaterTank ?? true,
    hasSolarPanel: opts.hasSolarPanel ?? false,
    hasAcUnits: opts.hasAcUnits ?? false,
    source: 'survey_catalog',
    verificationStatus: opts.verificationStatus ?? 'estimated',
    notes: opts.notes,
  };
}

/** Deterministic block-by-block facade generator along a real named road corridor */
function populateRoadCorridor(
  out: ReconstructedBuilding[],
  occupied: Array<{ x: number; z: number; r: number }>,
  cfg: {
    roadId: string;
    prefix: string;
    districtId: DistrictId;
    startU: number;
    endU: number;
    stepM: number;
    isRural?: boolean;
    sides?: Array<1 | -1>;
    palette: Array<{
      style: BuildingStyle;
      shape: BuildingShapeKind;
      floors: number;
      width: number;
      depth: number;
      shopSign?: string;
      awning?: string;
      balconyFloors?: number[];
      nameEn: string;
      nameAr: string;
    }>;
  },
) {
  const road = ROADS.find((r) => r.id === cfg.roadId);
  if (!road) return;
  const curve = new THREE.CatmullRomCurve3(
    road.points.map((p) => new THREE.Vector3(p.x, p.y ?? 0, p.z)),
    Boolean(road.isLoop),
  );
  const len = curve.getLength();
  const span = Math.max(0.05, cfg.endU - cfg.startU);
  const steps = Math.max(2, Math.floor((len * span) / cfg.stepM));
  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const sides = cfg.sides ?? [-1, 1];
  let idx = 0;

  for (let i = 0; i <= steps; i++) {
    const u = cfg.startU + (i / steps) * span;
    if (u <= 0.01 || u >= 0.99) continue;
    curve.getPointAt(u, pt);
    curve.getTangentAt(u, tan).normalize();
    right.crossVectors(tan, up).normalize();

    for (const side of sides) {
      const tpl = cfg.palette[(i * 2 + (side > 0 ? 1 : 0)) % cfg.palette.length];
      const setback = cfg.isRural ? 10.5 : 5.6;
      const dist = road.width * 0.5 + tpl.depth * 0.5 + setback;
      const bx = pt.x + right.x * side * dist;
      const bz = pt.z + right.z * side * dist;
      const radius = Math.hypot(tpl.width * 0.5, tpl.depth * 0.5);

      // Keep roundabout, mosques, fuel stations, parking bay, and roads clear
      if (Math.hypot(bx, bz) < 46) continue;
      const surf = querySurface(bx, bz);
      if (surf.distanceToRoad < Math.min(tpl.width, tpl.depth) * 0.48 + 3.2) continue;

      let collides = false;
      for (const o of occupied) {
        if (Math.hypot(bx - o.x, bz - o.z) < radius + o.r + 1.8) {
          collides = true;
          break;
        }
      }
      if (collides) continue;

      // Exact street-facing rotation so local +Z points directly toward the road centerline!
      const toRoadX = -right.x * side;
      const toRoadZ = -right.z * side;
      const orientationRad = Math.atan2(toRoadX, toRoadZ);

      idx++;
      const hasGroundShops = !cfg.isRural && (tpl.style !== 'old_stone_white' || cfg.roadId === 'taiz_street');
      const id = `${cfg.prefix}_${side > 0 ? 'e' : 'w'}_${idx}`;
      out.push(
        makeBuilding({
          id,
          name: `${tpl.nameEn} #${idx}`,
          arabicName: tpl.nameAr,
          districtId: cfg.districtId,
          roadId: cfg.roadId,
          x: bx,
          z: bz,
          orientationRad,
          shape: tpl.shape,
          width: tpl.width,
          depth: tpl.depth,
          floors: tpl.floors,
          style: tpl.style,
          roofType: idx % 3 === 0 ? 'stairwell_tower' : tpl.style === 'market_arcade' ? 'corrugated_market' : 'flat_parapet',
          hasGroundShops,
          shopSignArabic: hasGroundShops ? tpl.shopSign : undefined,
          awningColor: tpl.awning,
          balconyFloors: tpl.balconyFloors ?? [],
          hasStairTower: idx % 3 === 0,
          hasWaterTank: true,
          hasSolarPanel: idx % 2 === 0,
          hasAcUnits: !cfg.isRural && tpl.floors >= 3,
          verificationStatus: 'estimated',
          notes: `Street-aligned block reconstruction along ${road.name}. Refine floors/footprint with verified survey or OSM GeoJSON.`,
        }),
      );
      occupied.push({ x: bx, z: bz, r: radius * 0.9 });
    }
  }
}

/** Canonical real-world-anchored Ibb Governorate building catalog (NO random PRNG placement) */
export function buildDefaultIbbCatalog(): ReconstructedBuilding[] {
  const buildings: ReconstructedBuilding[] = [];

  // Keep reserved footprints clear (mosques, fuel stations, parking bay)
  const occupied: Array<{ x: number; z: number; r: number }> = [
    { x: 0, z: 0, r: 44 }, // Central roundabout
    { x: 78, z: -48, r: 24 }, // Great Mosque of Ibb
    { x: -395, z: 446, r: 28 }, // Queen Arwa Mosque
    { x: -148, z: 56, r: 20 }, // Al Dhihar Parking Lot
    { x: -16, z: 196, r: 16 }, // Taiz Street Fuel Station
    { x: -222, z: -135, r: 16 }, // Ring Road Fuel Station
    { x: 34, z: 162, r: 15 }, // Taiz Street outdoor vendor stalls
    { x: -118, z: -420, r: 15 }, // Al Makhadir outdoor souq stalls
  ];

  const addLandmark = (b: SeedOptions) => {
    const built = makeBuilding(b);
    buildings.push(built);
    occupied.push({ x: b.x, z: b.z, r: Math.hypot(b.width * 0.5, b.depth * 0.5) });
  };

  // --- 1. INDIVIDUALLY MODELED LANDMARKS & KEY ANCHORS ---
  // Ibb Governorate Municipal Complex (City Center NW plaza facing roundabout)
  addLandmark({
    id: 'lm_governorate_complex',
    name: 'Ibb Governorate Complex',
    arabicName: 'مجمع محافظة إب',
    districtId: 'city_center',
    roadId: 'central_roundabout',
    x: -44,
    z: -42,
    orientationRad: Math.atan2(44, 42),
    shape: 'u_shape',
    width: 28,
    depth: 20,
    floors: 4,
    style: 'government',
    roofType: 'flat_parapet',
    hasGroundShops: false,
    balconyFloors: [2, 3],
    hasStairTower: true,
    hasWaterTank: true,
    hasSolarPanel: true,
    hasAcUnits: true,
    verificationStatus: 'estimated',
    notes: 'Anchored to Ibb City Center administrative zone; U-shaped courtyard facade facing the roundabout.',
  });

  // Central Post & Telecom Building (NE quadrant facing roundabout)
  addLandmark({
    id: 'lm_central_telecom',
    name: 'Central Post & Telecom',
    arabicName: 'البريد والاتصالات',
    districtId: 'city_center',
    roadId: 'central_roundabout',
    x: 42,
    z: -38,
    orientationRad: Math.atan2(-42, 38),
    shape: 'l_shape',
    width: 22,
    depth: 16,
    floors: 4,
    style: 'commercial_glass',
    roofType: 'stairwell_tower',
    hasGroundShops: true,
    shopSignArabic: 'الاتصالات اليمنية',
    awningColor: '#1b5078',
    balconyFloors: [],
    hasStairTower: true,
    hasWaterTank: true,
    hasSolarPanel: true,
    hasAcUnits: true,
    verificationStatus: 'estimated',
  });

  // Al-Manar Commercial Hotel (Taiz Street gateway, West side)
  addLandmark({
    id: 'lm_al_manar_hotel',
    name: 'Al-Manar Tower Hotel',
    arabicName: 'فندق المنار السياحي',
    districtId: 'taiz_street',
    roadId: 'taiz_street',
    x: -22,
    z: 66,
    orientationRad: Math.PI / 2,
    shape: 'l_shape',
    width: 19,
    depth: 15,
    floors: 6,
    style: 'hotel',
    roofType: 'stairwell_tower',
    hasGroundShops: true,
    shopSignArabic: 'فندق المنار السياحي',
    awningColor: '#184d3a',
    balconyFloors: [2, 3, 4, 5],
    hasStairTower: true,
    hasWaterTank: true,
    hasSolarPanel: true,
    hasAcUnits: true,
    verificationStatus: 'estimated',
    notes: 'Prominent gateway tower along Taiz Street south of the central roundabout.',
  });

  // Saba Commercial Mall & Arcade (Taiz Street East side)
  addLandmark({
    id: 'lm_saba_mall',
    name: 'Saba Commercial Center',
    arabicName: 'مركز سبأ التجاري',
    districtId: 'taiz_street',
    roadId: 'taiz_street',
    x: 26,
    z: 76,
    orientationRad: -Math.PI / 2,
    shape: 'courtyard',
    width: 24,
    depth: 18,
    floors: 5,
    style: 'commercial_glass',
    roofType: 'flat_parapet',
    hasGroundShops: true,
    shopSignArabic: 'مركز سبأ التجاري',
    awningColor: '#8b302a',
    balconyFloors: [],
    hasStairTower: true,
    hasWaterTank: true,
    hasSolarPanel: true,
    hasAcUnits: true,
    verificationStatus: 'estimated',
  });

  // Taiz Street Central Souq Arcade (East of Taiz St market stalls)
  addLandmark({
    id: 'lm_taiz_souq_hall',
    name: 'Taiz Street Souq Hall',
    arabicName: 'سوق شارع تعز المركزي',
    districtId: 'taiz_street',
    roadId: 'taiz_street',
    x: 42,
    z: 198,
    orientationRad: -Math.PI / 2,
    shape: 'u_shape',
    width: 26,
    depth: 18,
    floors: 3,
    style: 'market_arcade',
    roofType: 'corrugated_market',
    hasGroundShops: true,
    shopSignArabic: 'سوق تعز المركزي',
    awningColor: '#1e6b4f',
    balconyFloors: [2],
    hasStairTower: false,
    hasWaterTank: true,
    hasSolarPanel: false,
    hasAcUnits: true,
    verificationStatus: 'estimated',
  });

  // Al-Thawra General Hospital (Ring Road / West corridor medical campus)
  addLandmark({
    id: 'lm_al_thawra_hospital',
    name: 'Al-Thawra General Hospital',
    arabicName: 'مستشفى الثورة العام',
    districtId: 'al_dhihar',
    roadId: 'al_dhihar_ave',
    x: -178,
    z: -16,
    orientationRad: 0.12,
    shape: 'u_shape',
    width: 34,
    depth: 22,
    floors: 4,
    style: 'hospital',
    roofType: 'stairwell_tower',
    hasGroundShops: false,
    shopSignArabic: 'مستشفى الثورة العام',
    awningColor: '#1f6b64',
    balconyFloors: [],
    hasStairTower: true,
    hasWaterTank: true,
    hasSolarPanel: true,
    hasAcUnits: true,
    verificationStatus: 'estimated',
    notes: 'Main referral hospital campus serving Ibb city with dedicated emergency entrance bay.',
  });

  // Ibb University Academic Wing (Southern Ring Road corridor)
  addLandmark({
    id: 'lm_ibb_university',
    name: 'Ibb University Wing',
    arabicName: 'جامعة إب',
    districtId: 'ring_road',
    roadId: 'ring_road',
    x: 118,
    z: 274,
    orientationRad: Math.PI - 0.18,
    shape: 'courtyard',
    width: 36,
    depth: 24,
    floors: 4,
    style: 'school',
    roofType: 'flat_parapet',
    hasGroundShops: false,
    balconyFloors: [2, 3],
    hasStairTower: true,
    hasWaterTank: true,
    hasSolarPanel: true,
    hasAcUnits: false,
    verificationStatus: 'estimated',
  });

  // Great Mosque of Ibb (rendered with dedicated mosque geometry)
  buildings.push(
    makeBuilding({
      id: 'lm_great_mosque_ibb',
      name: 'Great Mosque of Ibb',
      arabicName: 'الجامع الكبير إب',
      districtId: 'al_mashannah',
      x: 78,
      z: -48,
      orientationRad: 0,
      shape: 'rect',
      width: 22,
      depth: 18,
      floors: 3,
      roofType: 'domed',
      style: 'mosque',
      hasGroundShops: false,
      hasStairTower: false,
      hasWaterTank: false,
      verificationStatus: 'verified',
      notes: 'Historic mosque anchor in Al Mashannah / Old City district.',
    }),
  );

  // Queen Arwa Mosque in Jiblah
  buildings.push(
    makeBuilding({
      id: 'lm_queen_arwa_mosque',
      name: 'Queen Arwa Mosque',
      arabicName: 'جامع الملكة أروى',
      districtId: 'jiblah',
      x: -395,
      z: 446,
      orientationRad: 0,
      shape: 'rect',
      width: 26,
      depth: 20,
      floors: 3,
      roofType: 'domed',
      style: 'mosque',
      hasGroundShops: false,
      hasStairTower: false,
      hasWaterTank: false,
      verificationStatus: 'verified',
      notes: 'Twin-minaret historic landmark in Jiblah hill-town.',
    }),
  );

  // Ba'dan Mountain Heritage Fort House
  addLandmark({
    id: 'lm_badan_fort',
    name: 'Ba’dan Heritage Tower',
    arabicName: 'حصن بعدان التراثي',
    districtId: 'badan',
    roadId: 'badan_road',
    x: 615,
    z: -92,
    orientationRad: Math.PI,
    shape: 'rect',
    width: 14,
    depth: 14,
    floors: 6,
    style: 'yemeni_tower_dark',
    roofType: 'terraced',
    hasGroundShops: false,
    balconyFloors: [4, 5],
    hasStairTower: false,
    hasWaterTank: false,
    hasSolarPanel: false,
    verificationStatus: 'estimated',
  });

  // --- 2. BLOCK-BY-BLOCK STREET RECONSTRUCTION ---
  // Priority 1: Taiz Street (South commercial avenue)
  populateRoadCorridor(buildings, occupied, {
    roadId: 'taiz_street',
    prefix: 'taiz',
    districtId: 'taiz_street',
    startU: 0.14,
    endU: 0.94,
    stepM: 22,
    palette: [
      { style: 'yemeni_tower_warm', shape: 'rect', floors: 5, width: 15, depth: 12, shopSign: 'مطعم إب السياحي', awning: '#184d3a', balconyFloors: [2, 3, 4], nameEn: 'Taiz St Tower', nameAr: 'عمارة شارع تعز' },
      { style: 'commercial_glass', shape: 'l_shape', floors: 4, width: 16, depth: 13, shopSign: 'سوبرماركت تعز', awning: '#8c2824', balconyFloors: [], nameEn: 'Taiz Commercial Block', nameAr: 'مجمع تجاري تعز' },
      { style: 'yemeni_tower_dark', shape: 'rect', floors: 5, width: 14, depth: 12, shopSign: 'صيدلية الشفاء', awning: '#1c5c75', balconyFloors: [3, 4], nameEn: 'Al-Shifa Stone Block', nameAr: 'مبنى الشفاء' },
      { style: 'modern_concrete', shape: 'rect', floors: 4, width: 15, depth: 12, shopSign: 'قطع غيار تويوتا', awning: '#22262b', balconyFloors: [2, 3], nameEn: 'Auto Parts Arcade', nameAr: 'معرض قطع الغيار' },
      { style: 'yemeni_tower_warm', shape: 'l_shape', floors: 4, width: 16, depth: 12, shopSign: 'مقهى الجبل الأخضر', awning: '#1f362d', balconyFloors: [2, 3], nameEn: 'Green Mountain Cafe', nameAr: 'مبنى الجبل الأخضر' },
      { style: 'old_stone_white', shape: 'rect', floors: 5, width: 13, depth: 11, shopSign: 'بقالة الأمانة', awning: '#915b20', balconyFloors: [4], nameEn: 'Al-Amanah Block', nameAr: 'عمارة الأمانة' },
    ],
  });

  // Priority 2: Al Mashannah (Eastern Old City hillside tower houses)
  populateRoadCorridor(buildings, occupied, {
    roadId: 'al_mashannah_ave',
    prefix: 'mashannah',
    districtId: 'al_mashannah',
    startU: 0.16,
    endU: 0.92,
    stepM: 22,
    palette: [
      { style: 'yemeni_tower_dark', shape: 'rect', floors: 6, width: 13, depth: 12, shopSign: 'بقالة المشنة', awning: '#184d3a', balconyFloors: [3, 4, 5], nameEn: 'Mashannah Stone Tower', nameAr: 'بيت حجري المشنة' },
      { style: 'old_stone_white', shape: 'l_shape', floors: 5, width: 14, depth: 12, shopSign: 'مخبز إب القديم', awning: '#915b20', balconyFloors: [3, 4], nameEn: 'Old City House', nameAr: 'دار إب القديمة' },
      { style: 'yemeni_tower_warm', shape: 'rect', floors: 5, width: 13, depth: 11, shopSign: 'عطارة الجبل', awning: '#5e3d22', balconyFloors: [2, 3, 4], nameEn: 'Hillside Residence', nameAr: 'عمارة المشنة' },
    ],
  });

  // Priority 3: Al Dhihar Street (Western commercial & residential avenue)
  populateRoadCorridor(buildings, occupied, {
    roadId: 'al_dhihar_ave',
    prefix: 'dhihar',
    districtId: 'al_dhihar',
    startU: 0.14,
    endU: 0.92,
    stepM: 23,
    palette: [
      { style: 'modern_concrete', shape: 'l_shape', floors: 4, width: 16, depth: 13, shopSign: 'سوق الظهار', awning: '#1c5c75', balconyFloors: [2, 3], nameEn: 'Al Dhihar Plaza', nameAr: 'عمارة الظهار' },
      { style: 'yemeni_tower_warm', shape: 'rect', floors: 5, width: 15, depth: 12, shopSign: 'مطعم صنعاء إب', awning: '#8c2824', balconyFloors: [2, 3, 4], nameEn: 'Al Dhihar Block', nameAr: 'مبنى الظهار' },
      { style: 'commercial_glass', shape: 'rect', floors: 4, width: 15, depth: 12, shopSign: 'البنك اليمني', awning: '#184d3a', balconyFloors: [], nameEn: 'Dhihar Bank Building', nameAr: 'مبنى تجاري الظهار' },
    ],
  });

  // Priority 4: Yarim Road (Northern corridor)
  populateRoadCorridor(buildings, occupied, {
    roadId: 'yarim_road',
    prefix: 'yarim',
    districtId: 'yarim_road',
    startU: 0.10,
    endU: 0.92,
    stepM: 28,
    palette: [
      { style: 'yemeni_tower_warm', shape: 'rect', floors: 4, width: 15, depth: 12, shopSign: 'محطة يريم التجارية', awning: '#184d3a', balconyFloors: [2, 3], nameEn: 'Yarim Corridor Block', nameAr: 'عمارة طريق يريم' },
      { style: 'modern_concrete', shape: 'l_shape', floors: 3, width: 16, depth: 12, shopSign: 'ورشة صيانة لاندكروزر', awning: '#22262b', balconyFloors: [2], nameEn: 'Highway Service Block', nameAr: 'ورشة وخدمات' },
      { style: 'old_stone_white', shape: 'rect', floors: 4, width: 13, depth: 11, shopSign: 'بقالة المسافر', awning: '#915b20', balconyFloors: [], nameEn: 'Yarim Stone House', nameAr: 'منزل طريق يريم' },
    ],
  });

  // Priority 5: Ibb Ring Road (selected arterial blocks keeping panoramic vistas open)
  populateRoadCorridor(buildings, occupied, {
    roadId: 'ring_road',
    prefix: 'ring',
    districtId: 'ring_road',
    startU: 0.04,
    endU: 0.96,
    stepM: 54,
    isRural: false,
    palette: [
      { style: 'commercial_glass', shape: 'l_shape', floors: 5, width: 19, depth: 14, shopSign: 'معرض سيارات إب', awning: '#1b4f78', balconyFloors: [], nameEn: 'Ring Rd Showroom', nameAr: 'معرض الخط الدائري' },
      { style: 'yemeni_tower_warm', shape: 'rect', floors: 5, width: 16, depth: 13, shopSign: 'فندق الدائري', awning: '#184d3a', balconyFloors: [2, 3, 4], nameEn: 'Ring Rd Apartments', nameAr: 'عمارة الدائري' },
      { style: 'modern_concrete', shape: 'u_shape', floors: 4, width: 18, depth: 14, shopSign: 'مواد بناء إب', awning: '#8c2824', balconyFloors: [2, 3], nameEn: 'Ring Rd Trade Center', nameAr: 'مركز تجاري الدائري' },
    ],
  });

  // Priority 6: Jiblah Historic Stone Town
  populateRoadCorridor(buildings, occupied, {
    roadId: 'jiblah_road',
    prefix: 'jiblah',
    districtId: 'jiblah',
    startU: 0.16,
    endU: 0.92,
    stepM: 28,
    palette: [
      { style: 'yemeni_tower_dark', shape: 'rect', floors: 5, width: 12, depth: 11, shopSign: 'حرف جبلة التراثية', awning: '#6e4d23', balconyFloors: [3, 4], nameEn: 'Jiblah Tower House', nameAr: 'بيت تراثي جبلة' },
      { style: 'old_stone_white', shape: 'l_shape', floors: 5, width: 13, depth: 11, balconyFloors: [4], nameEn: 'Jiblah Stone Residence', nameAr: 'دار جبلة الحجري' },
    ],
  });

  // Priority 7: Al Udayn, Ba'dan & Al Makhadir rural villages
  populateRoadCorridor(buildings, occupied, {
    roadId: 'al_udayn_road',
    prefix: 'udayn',
    districtId: 'al_udayn',
    startU: 0.18,
    endU: 0.88,
    stepM: 58,
    isRural: true,
    palette: [
      { style: 'yemeni_tower_dark', shape: 'rect', floors: 4, width: 12, depth: 11, nameEn: 'Al Udayn Village House', nameAr: 'قرية العدين' },
      { style: 'yemeni_tower_warm', shape: 'l_shape', floors: 3, width: 13, depth: 11, nameEn: 'Terrace Farmhouse', nameAr: 'منزل زراعي' },
    ],
  });

  populateRoadCorridor(buildings, occupied, {
    roadId: 'badan_road',
    prefix: 'badan',
    districtId: 'badan',
    startU: 0.18,
    endU: 0.84,
    stepM: 56,
    isRural: true,
    palette: [
      { style: 'yemeni_tower_dark', shape: 'rect', floors: 4, width: 12, depth: 11, nameEn: 'Ba’dan Hillside House', nameAr: 'منزل بعدان الجبلي' },
      { style: 'old_stone_white', shape: 'rect', floors: 3, width: 11, depth: 10, nameEn: 'Ba’dan Terrace Cottage', nameAr: 'دار المدرجات' },
    ],
  });

  populateRoadCorridor(buildings, occupied, {
    roadId: 'al_makhadir_road',
    prefix: 'makhadir',
    districtId: 'al_makhadir',
    startU: 0.2,
    endU: 0.88,
    stepM: 52,
    isRural: true,
    palette: [
      { style: 'yemeni_tower_warm', shape: 'rect', floors: 3, width: 14, depth: 12, nameEn: 'Al Makhadir Produce House', nameAr: 'منزل المخادر' },
      { style: 'modern_concrete', shape: 'l_shape', floors: 2, width: 14, depth: 11, nameEn: 'Valley Farm Depot', nameAr: 'مخزن زراعي' },
    ],
  });

  return buildings;
}

/** Sample legal OpenStreetMap-format GeoJSON footprint for testing the import pipeline along Taiz Street */
export const SAMPLE_OSM_GEOJSON = JSON.stringify(
  {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {
          id: 'osm_way_taiz_plaza_1',
          name: 'Taiz Corner Plaza (OSM Sample)',
          'name:ar': 'مجمع ركن تعز',
          building: 'commercial',
          'building:levels': 5,
          shop: 'supermarket',
        },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [44.1819, 13.9616],
              [44.1825, 13.9616],
              [44.1825, 13.9611],
              [44.1822, 13.9611],
              [44.1822, 13.9613],
              [44.1819, 13.9613],
              [44.1819, 13.9616],
            ],
          ],
        },
      },
    ],
  },
  null,
  2,
);

/** Import permitted OpenStreetMap / GeoJSON building footprints and project them into Ibb world coordinates */
export function importOsmGeoJson(rawJson: string): GeoJsonImportResult {
  const warnings: string[] = [];
  let parsed: { type?: string; features?: Array<Record<string, unknown>> };
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return { buildings: [], skipped: 0, warnings: [`Invalid JSON: ${String(err)}`] };
  }

  const features = Array.isArray(parsed.features) ? parsed.features : [];
  if (features.length === 0) {
    return { buildings: [], skipped: 0, warnings: ['GeoJSON contains no features.'] };
  }

  const buildings: ReconstructedBuilding[] = [];
  let skipped = 0;

  for (let i = 0; i < features.length; i++) {
    const f = features[i];
    const props = (f.properties ?? {}) as Record<string, unknown>;
    const geom = (f.geometry ?? {}) as { type?: string; coordinates?: unknown };

    let ring: number[][] | null = null;
    if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      ring = (geom.coordinates as number[][][])[0] ?? null;
    } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
      ring = (geom.coordinates as number[][][][])[0]?.[0] ?? null;
    }

    if (!ring || ring.length < 3) {
      skipped++;
      warnings.push(`Feature #${i + 1} skipped: unsupported geometry type "${geom.type}".`);
      continue;
    }

    // Remove closing duplicate vertex if present
    const openRing =
      ring.length > 3 &&
      ring[0][0] === ring[ring.length - 1][0] &&
      ring[0][1] === ring[ring.length - 1][1]
        ? ring.slice(0, -1)
        : ring;

    const worldPts: Vec2[] = openRing.map(([lon, lat]) => geoToWorld(lat, lon));
    const cx = worldPts.reduce((s, p) => s + p.x, 0) / worldPts.length;
    const cz = worldPts.reduce((s, p) => s + p.z, 0) / worldPts.length;
    const localPts: Vec2[] = worldPts.map((p) => ({
      x: Number((p.x - cx).toFixed(2)),
      z: Number((p.z - cz).toFixed(2)),
    }));

    const xs = localPts.map((p) => p.x);
    const zs = localPts.map((p) => p.z);
    const width = Math.max(4, Math.max(...xs) - Math.min(...xs));
    const depth = Math.max(4, Math.max(...zs) - Math.min(...zs));

    const levelsTag = Number(props['building:levels']);
    const heightTag = Number(props['height']);
    const floors = Number.isFinite(levelsTag) && levelsTag > 0 ? Math.min(18, Math.round(levelsTag)) : 3;
    const heightM = Number.isFinite(heightTag) && heightTag > 0 ? heightTag : floors * 3.4;

    const surf = querySurface(cx, cz);
    const districtId: DistrictId = surf.road ? surf.road.districtId : 'city_center';
    const bTag = String(props['building'] ?? '').toLowerCase();
    const style: BuildingStyle =
      bTag === 'hospital'
        ? 'hospital'
        : bTag === 'school' || bTag === 'university'
          ? 'school'
          : bTag === 'hotel'
            ? 'hotel'
            : bTag === 'commercial' || bTag === 'retail'
              ? 'commercial_glass'
              : 'yemeni_tower_warm';

    const geoCenter = worldToGeo(cx, cz);
    buildings.push({
      id: String(props['id'] ?? props['@id'] ?? `osm_imported_${Date.now()}_${i}`),
      name: String(props['name'] ?? `OSM Building ${i + 1}`),
      arabicName: String(props['name:ar'] ?? props['name'] ?? 'مبنى مستورد'),
      districtId,
      roadId: surf.road?.id,
      lat: Number(geoCenter.lat.toFixed(6)),
      lon: Number(geoCenter.lon.toFixed(6)),
      x: Number(cx.toFixed(2)),
      z: Number(cz.toFixed(2)),
      orientationRad: 0,
      shape: 'polygon',
      width: Number(width.toFixed(2)),
      depth: Number(depth.toFixed(2)),
      footprint: localPts,
      floors,
      heightM: Number(heightM.toFixed(1)),
      roofType: 'flat_parapet',
      style,
      hasGroundShops: Boolean(props['shop']) || bTag === 'commercial' || bTag === 'retail',
      shopSignArabic: props['name:ar'] ? String(props['name:ar']) : undefined,
      awningColor: '#184d3a',
      balconyFloors: floors >= 3 ? [2, 3] : [],
      hasStairTower: true,
      hasWaterTank: true,
      hasSolarPanel: false,
      hasAcUnits: false,
      source: 'osm_geojson',
      verificationStatus: 'needs_review',
      notes: 'Imported from GeoJSON/OSM footprint polygon. Verify height and facade against street references.',
    });
  }

  return { buildings, skipped, warnings };
}

/** Reference Comparison & QA Diff Audit across all reconstructed buildings */
export function analyzeBuildingVerification(
  buildings: ReconstructedBuilding[],
): { diffs: ReferenceDiffItem[]; byDistrict: DistrictReconstructionSummary[] } {
  const diffs: ReferenceDiffItem[] = [];
  const summaryMap = new Map<DistrictId, DistrictReconstructionSummary>();

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (!summaryMap.has(b.districtId)) {
      summaryMap.set(b.districtId, {
        districtId: b.districtId,
        total: 0,
        verified: 0,
        estimated: 0,
        needsReview: 0,
        osmImported: 0,
        manualOverrides: 0,
      });
    }
    const s = summaryMap.get(b.districtId)!;
    s.total++;
    if (b.verificationStatus === 'verified') s.verified++;
    else if (b.verificationStatus === 'needs_review') s.needsReview++;
    else s.estimated++;
    if (b.source === 'osm_geojson') s.osmImported++;
    if (b.source === 'manual_override') s.manualOverrides++;

    // Road overlap check
    const surf = querySurface(b.x, b.z);
    if (surf.isOnRoad && b.style !== 'mosque') {
      diffs.push({
        buildingId: b.id,
        buildingName: b.name,
        districtId: b.districtId,
        severity: 'error',
        kind: 'road_overlap',
        message: `Center overlaps roadbed "${surf.road?.name ?? 'road'}" (offset required).`,
      });
    }

    // Slope / retaining wall foundation check across footprint corners
    const hw = b.width * 0.5;
    const hd = b.depth * 0.5;
    const ys = [
      getTerrainHeight(b.x - hw, b.z - hd),
      getTerrainHeight(b.x + hw, b.z - hd),
      getTerrainHeight(b.x - hw, b.z + hd),
      getTerrainHeight(b.x + hw, b.z + hd),
    ];
    const slopeDelta = Math.max(...ys) - Math.min(...ys);
    if (slopeDelta > 2.2) {
      diffs.push({
        buildingId: b.id,
        buildingName: b.name,
        districtId: b.districtId,
        severity: 'info',
        kind: 'steep_foundation',
        message: `Hillside slope Δ${slopeDelta.toFixed(1)}m — basalt stone retaining foundation active.`,
      });
    }

    if (b.verificationStatus === 'needs_review') {
      diffs.push({
        buildingId: b.id,
        buildingName: b.name,
        districtId: b.districtId,
        severity: 'warning',
        kind: 'unverified',
        message: 'Imported/modified structure pending street-level photo verification.',
      });
    }
  }

  return { diffs, byDistrict: Array.from(summaryMap.values()) };
}

/** Export georeferenced UE5 / external-pipeline manifest (world origin + metric transforms + footprints) */
export function exportReconstructionManifest(buildings: ReconstructedBuilding[]): string {
  const payload = {
    schema: 'ibb-city-drive.reconstruction.v1',
    exportedAt: new Date().toISOString(),
    licensingNote:
      'Georeferenced from permitted/surveyed catalog and optional user-imported OpenStreetMap GeoJSON. No restricted Google Maps/Earth 3D meshes or tiles are bundled.',
    worldOrigin: {
      lat: IBB_ORIGIN_LAT,
      lon: IBB_ORIGIN_LON,
      elevationM: IBB_BASE_ELEVATION_M,
      coordinateSystem: 'Three.js meters (Y-up, -Z North, +X East). Multiply by 100 for Unreal Engine cm.',
    },
    buildingCount: buildings.length,
    buildings: buildings.map((b) => ({
      ...b,
      ue5TransformCm: {
        location: { x: Math.round(b.x * 100), y: Math.round(-b.z * 100), z: Math.round(getTerrainHeight(b.x, b.z) * 100) },
        yawDeg: Number(((b.orientationRad * 180) / Math.PI).toFixed(2)),
      },
    })),
  };
  return JSON.stringify(payload, null, 2);
}

/** Load merged building catalog with saved manual overrides & OSM imports */
export function loadReconstructedBuildings(): ReconstructedBuilding[] {
  const base = buildDefaultIbbCatalog();
  try {
    const raw = localStorage.getItem(BUILDING_OVERRIDES_STORAGE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as {
      overrides?: Record<string, ReconstructedBuilding>;
      imported?: ReconstructedBuilding[];
    };
    const merged = base.map((b) => (saved.overrides?.[b.id] ? saved.overrides[b.id] : b));
    if (Array.isArray(saved.imported)) {
      const existingIds = new Set(merged.map((b) => b.id));
      for (const imp of saved.imported) {
        if (!existingIds.has(imp.id)) {
          merged.push(imp);
        }
      }
    }
    return merged;
  } catch {
    return base;
  }
}

export function saveBuildingOverride(building: ReconstructedBuilding) {
  try {
    const raw = localStorage.getItem(BUILDING_OVERRIDES_STORAGE_KEY);
    const saved = raw
      ? (JSON.parse(raw) as { overrides?: Record<string, ReconstructedBuilding>; imported?: ReconstructedBuilding[] })
      : {};
    if (building.source === 'osm_geojson') {
      const imported = Array.isArray(saved.imported) ? [...saved.imported] : [];
      const idx = imported.findIndex((x) => x.id === building.id);
      if (idx >= 0) imported[idx] = building;
      else imported.push(building);
      saved.imported = imported;
    } else {
      saved.overrides = { ...(saved.overrides ?? {}), [building.id]: building };
    }
    localStorage.setItem(BUILDING_OVERRIDES_STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Ignore storage quota issues
  }
}

export function saveImportedBuildings(importedList: ReconstructedBuilding[]) {
  try {
    const raw = localStorage.getItem(BUILDING_OVERRIDES_STORAGE_KEY);
    const saved = raw
      ? (JSON.parse(raw) as { overrides?: Record<string, ReconstructedBuilding>; imported?: ReconstructedBuilding[] })
      : {};
    const existing = Array.isArray(saved.imported) ? saved.imported : [];
    const byId = new Map<string, ReconstructedBuilding>();
    for (const b of existing) byId.set(b.id, b);
    for (const b of importedList) byId.set(b.id, b);
    saved.imported = Array.from(byId.values());
    localStorage.setItem(BUILDING_OVERRIDES_STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Ignore storage quota issues
  }
}

export function clearBuildingOverrides() {
  try {
    localStorage.removeItem(BUILDING_OVERRIDES_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
