import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISTRICTS,
  ROADS,
  getDistrictAt,
  getElevationMeters,
  getSurfaceGrip,
  getTerrainHeight,
  querySurface,
  worldToGeo,
} from './mapData';
import { createInitialVehicleState, stepVehiclePhysics } from './physics';
import { VEHICLES, getVehicleById } from './vehicles';
import { MISSIONS, getMissionByMode } from './missions';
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

test('all 10 vehicles and all playable modes resolve cleanly', () => {
  assert.equal(VEHICLES.length, 10);
  assert.ok(MISSIONS.length >= 7);
  assert.equal(getMissionByMode('free_roam'), null);
  assert.ok(getMissionByMode('taxi'));
  assert.ok(getMissionByMode('mountain'));
  assert.ok(getMissionByMode('parking'));
});
