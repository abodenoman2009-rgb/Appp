import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISTRICTS,
  ROADS,
  geoToWorld,
  getDistrictAt,
  getElevationMeters,
  getSurfaceGrip,
  getTerrainHeight,
  querySurface,
  worldToGeo,
} from './mapData';
import {
  SAMPLE_OSM_GEOJSON,
  analyzeBuildingVerification,
  buildDefaultIbbCatalog,
  exportReconstructionManifest,
  importOsmGeoJson,
} from './buildingRegistry';
import { createInitialVehicleState, stepVehiclePhysics } from './physics';
import { VEHICLES, getVehicleById } from './vehicles';
import { GAME_MODES, MISSIONS, getMissionByMode } from './missions';
import type { PlayerInput } from './types';

const ZERO_INPUT: PlayerInput = {
  throttle: 0,
  brake: 0,
  steer: 0,
  handbrake: false,
  clutch: 0,
  shiftUp: false,
  shiftDown: false,
  horn: false,
};

test('map contains all real requested Ibb districts and named roads', () => {
  const ids = DISTRICTS.map((d) => d.id);
  for (const required of [
    'city_center',
    'taiz_street',
    'ring_road',
    'al_mashannah',
    'al_dhihar',
    'al_udayn',
    'yarim_road',
    'jiblah',
    'badan',
    'al_makhadir',
  ]) {
    assert.ok(ids.includes(required as never), `Missing district ${required}`);
  }
  assert.ok(ROADS.some((r) => r.arabicName.includes('شارع تعز')));
  assert.ok(ROADS.some((r) => r.arabicName.includes('الخط الدائري')));
});

test('terrain height puts Ba’dan higher than City Center and Al Udayn lower', () => {
  const centerH = getTerrainHeight(0, 26);
  const badanH = getTerrainHeight(615, -118);
  const udaynH = getTerrainHeight(-578, 68);
  assert.ok(badanH > centerH + 40, `Expected Ba'dan (${badanH}) >> center (${centerH})`);
  assert.ok(udaynH < centerH - 10, `Expected Al Udayn (${udaynH}) < center (${centerH})`);
  assert.ok(getElevationMeters(centerH) >= 2040 && getElevationMeters(centerH) <= 2060);
});

test('surface query detects Taiz Street asphalt and Ba’dan gravel trail accurately', () => {
  const taiz = querySurface(8, 150);
  assert.equal(taiz.surface, 'asphalt');
  assert.equal(taiz.isOnRoad, true);
  assert.equal(getDistrictAt(8, 150).id, 'taiz_street');

  const gravel = querySurface(445, -135);
  assert.equal(gravel.surface, 'gravel');
  assert.equal(gravel.isOnRoad, true);

  const geo = worldToGeo(0, 0);
  assert.ok(Math.abs(geo.lat - 13.9667) < 0.001);
  assert.ok(Math.abs(geo.lon - 44.1833) < 0.001);
});

test('vehicle accelerates smoothly down Taiz Street and consumes fuel', () => {
  const lc = getVehicleById('lc_2007_gxr');
  const state = createInitialVehicleState(lc, 4, 55, Math.PI);
  const startFuel = state.fuelL;
  const startZ = state.z;

  for (let i = 0; i < 120; i++) {
    stepVehiclePhysics(
      state,
      lc,
      { ...ZERO_INPUT, throttle: 1 },
      'auto',
      'clear',
      0.03,
    );
  }

  assert.ok(state.z > startZ + 20, `Expected forward south travel on Taiz Street, moved ${state.z - startZ}m`);
  assert.ok(state.speedMs > 10, `Expected speed > 10 m/s, got ${state.speedMs}`);
  assert.ok(state.fuelL < startFuel, 'Expected fuel consumption during throttle');
  assert.ok(state.gear >= 2, `Expected auto transmission upshift, gear=${state.gear}`);
});

test('wet asphalt and mud reduce grip compared to dry asphalt, 4x4 improves off-road grip', () => {
  const dry = getSurfaceGrip('asphalt', 0);
  const wet = getSurfaceGrip('wet_asphalt', 0);
  const mudSedan = getSurfaceGrip('mud', 0.02);
  const mud4x4 = getSurfaceGrip('mud', 0.30);

  assert.ok(wet < dry);
  assert.ok(mudSedan < wet);
  assert.ok(mud4x4 > mudSedan + 0.18);
});

test('manual transmission shifts up/down and braking with ABS stops vehicle', () => {
  const corolla = getVehicleById('corolla_2015');
  const state = createInitialVehicleState(corolla, 4, 80, Math.PI);
  assert.equal(state.gear, 1);

  const shiftRes = stepVehiclePhysics(
    state,
    corolla,
    { ...ZERO_INPUT, shiftUp: true },
    'manual',
    'clear',
    0.03,
  );
  assert.equal(shiftRes.didShift, true);
  assert.equal(state.gear, 2);

  // Give it speed then brake hard on wet asphalt to confirm deceleration & ABS
  state.vz = 22;
  state.speedMs = 22;
  let sawAbs = false;
  for (let i = 0; i < 90; i++) {
    stepVehiclePhysics(
      state,
      corolla,
      { ...ZERO_INPUT, brake: 1 },
      'manual',
      'rain',
      0.03,
    );
    if (state.absActive) sawAbs = true;
  }
  assert.equal(sawAbs, true, 'Expected ABS to engage under hard wet braking');
  assert.ok(state.speedMs < 5, `Expected strong deceleration, got ${state.speedMs}`);
});

test('obstacle collision bounces vehicle and records structural damage', () => {
  const hilux = getVehicleById('hilux_2018');
  const state = createInitialVehicleState(hilux, 0, 50, 0);
  state.vz = -16; // heading north straight into obstacle
  const obs = [{ x: 0, z: 48.5, halfW: 3, halfD: 1.5, height: 6 }];

  const res = stepVehiclePhysics(state, hilux, ZERO_INPUT, 'auto', 'clear', 0.03, obs);
  assert.ok(res.impactSeverity > 0.2);
  assert.ok(state.damage > 2);
});

test('all 10 vehicles and all 9 playable modes resolve cleanly', () => {
  assert.equal(VEHICLES.length, 10);
  assert.equal(GAME_MODES.length, 9);
  assert.ok(MISSIONS.length >= 8);
  assert.equal(getMissionByMode('free_roam'), null);
  assert.ok(getMissionByMode('taxi'));
  assert.ok(getMissionByMode('mountain'));
  assert.ok(getMissionByMode('parking'));
  assert.ok(getMissionByMode('traffic'));

  const lc = getVehicleById('lc_2007_gxr');
  assert.equal(lc.engineProfile, 'inline6');
  assert.equal(lc.peakTorqueNm, 407);
  assert.equal(lc.gearRatios.length, 5);
});

test('brake temperature rises under hard braking and cools during coasting', () => {
  const lc = getVehicleById('lc_2007_gxr');
  const state = createInitialVehicleState(lc, 4, 90, Math.PI);
  const initialTemp = state.brakeTempC;

  for (let i = 0; i < 60; i++) {
    state.vz = 24;
    state.speedMs = 24;
    stepVehiclePhysics(state, lc, { ...ZERO_INPUT, brake: 1 }, 'manual', 'clear', 0.05);
  }
  const hotTemp = state.brakeTempC;
  assert.ok(hotTemp > initialTemp + 100, `Expected brake heating, got ${hotTemp}°C from ${initialTemp}°C`);

  for (let i = 0; i < 120; i++) {
    stepVehiclePhysics(state, lc, ZERO_INPUT, 'manual', 'clear', 0.05);
  }
  assert.ok(state.brakeTempC < hotTemp - 20, `Expected brake cooling, hot=${hotTemp}°C now=${state.brakeTempC}°C`);
});

test('geoToWorld is exact inverse of worldToGeo', () => {
  const sample = { x: 142.5, z: -288.2 };
  const geo = worldToGeo(sample.x, sample.z);
  const back = geoToWorld(geo.lat, geo.lon);
  assert.ok(Math.abs(back.x - sample.x) < 0.01);
  assert.ok(Math.abs(back.z - sample.z) < 0.01);
});

test('reconstructed building catalog covers all 10 districts with zero road overlaps', () => {
  const catalog = buildDefaultIbbCatalog();
  assert.ok(catalog.length >= 60, `Expected >= 60 reconstructed buildings, got ${catalog.length}`);

  const districtSet = new Set(catalog.map((b) => b.districtId));
  for (const d of DISTRICTS) {
    assert.ok(districtSet.has(d.id), `Missing reconstructed buildings for district ${d.id}`);
  }

  for (const landmarkId of [
    'lm_governorate_complex',
    'lm_al_manar_hotel',
    'lm_saba_mall',
    'lm_al_thawra_hospital',
    'lm_ibb_university',
    'lm_great_mosque_ibb',
    'lm_queen_arwa_mosque',
  ]) {
    assert.ok(catalog.some((b) => b.id === landmarkId), `Missing landmark ${landmarkId}`);
  }

  const audit = analyzeBuildingVerification(catalog);
  const roadErrors = audit.diffs.filter((d) => d.kind === 'road_overlap');
  assert.equal(roadErrors.length, 0, `Road overlaps detected: ${roadErrors.map((e) => e.buildingName).join(', ')}`);
});

test('OSM GeoJSON importer extrudes polygon footprints and manifest export includes UE5 transforms', () => {
  const res = importOsmGeoJson(SAMPLE_OSM_GEOJSON);
  assert.equal(res.buildings.length, 1);
  assert.equal(res.skipped, 0);
  assert.equal(res.buildings[0].shape, 'polygon');
  assert.equal(res.buildings[0].floors, 5);
  assert.ok((res.buildings[0].footprint?.length ?? 0) >= 6);

  const manifest = JSON.parse(exportReconstructionManifest(res.buildings));
  assert.equal(manifest.schema, 'ibb-city-drive.reconstruction.v1');
  assert.ok(manifest.buildings[0].ue5TransformCm);
  assert.equal(manifest.worldOrigin.elevationM, 2050);
});
