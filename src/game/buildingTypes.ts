import type { DistrictId, Vec2 } from './types';

export type BuildingShapeKind = 'rect' | 'l_shape' | 'u_shape' | 'courtyard' | 'polygon';

export type BuildingRoofType =
  | 'flat_parapet'
  | 'stairwell_tower'
  | 'terraced'
  | 'domed'
  | 'corrugated_market';

export type BuildingStyle =
  | 'yemeni_tower_dark'
  | 'yemeni_tower_warm'
  | 'old_stone_white'
  | 'modern_concrete'
  | 'commercial_glass'
  | 'hospital'
  | 'school'
  | 'hotel'
  | 'market_arcade'
  | 'government'
  | 'mosque';

export type BuildingSource = 'survey_catalog' | 'osm_geojson' | 'manual_override';

export type VerificationStatus = 'verified' | 'estimated' | 'needs_review';

export interface ReconstructedBuilding {
  id: string;
  name: string;
  arabicName: string;
  districtId: DistrictId;
  roadId?: string;
  lat: number;
  lon: number;
  x: number;
  z: number;
  orientationRad: number;
  shape: BuildingShapeKind;
  width: number;
  depth: number;
  /** Optional local-space footprint polygon (meters around x,z) for OSM/custom extrusions */
  footprint?: Vec2[];
  floors: number;
  heightM: number;
  roofType: BuildingRoofType;
  style: BuildingStyle;
  hasGroundShops: boolean;
  shopSignArabic?: string;
  awningColor?: string;
  /** 1-indexed upper floor numbers that have projecting street-facing balconies */
  balconyFloors: number[];
  hasStairTower: boolean;
  hasWaterTank: boolean;
  hasSolarPanel: boolean;
  hasAcUnits: boolean;
  source: BuildingSource;
  verificationStatus: VerificationStatus;
  notes?: string;
}

export interface GeoJsonImportResult {
  buildings: ReconstructedBuilding[];
  skipped: number;
  warnings: string[];
}

export interface ReferenceDiffItem {
  buildingId: string;
  buildingName: string;
  districtId: DistrictId;
  severity: 'error' | 'warning' | 'info';
  kind: 'road_overlap' | 'neighbor_overlap' | 'steep_foundation' | 'estimated_height' | 'unverified';
  message: string;
}

export interface DistrictReconstructionSummary {
  districtId: DistrictId;
  total: number;
  verified: number;
  estimated: number;
  needsReview: number;
  osmImported: number;
  manualOverrides: number;
}
