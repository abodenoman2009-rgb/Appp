import * as THREE from 'three';
import { ROADS, getTerrainHeight } from './mapData';
import type { TextureLibrary } from './textures';
import type { RoadDefinition } from './types';
import { buildMotorcycleModel, buildVehicleModel, type BuiltVehicleRig } from './vehicleBuilder';
import { getVehicleById } from './vehicles';
import type { TrafficLightActor } from './worldBuilder';

type TrafficDensity = 'low' | 'normal' | 'dense';

interface TrafficAgent {
  rig: BuiltVehicleRig;
  road: RoadDefinition;
  curve: THREE.CatmullRomCurve3;
  length: number;
  u: number;
  dir: 1 | -1;
  baseSpeedMs: number;
  currentSpeedMs: number;
  laneOffset: number;
  color: string;
  x: number;
  z: number;
  yaw: number;
  tier: TrafficDensity;
  active: boolean;
  hitRadius: number;
}

const _pt = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export class TrafficSystem {
  private group = new THREE.Group();
  private agents: TrafficAgent[] = [];
  private density: TrafficDensity = 'normal';

  constructor(textures: TextureLibrary, parent: THREE.Group) {
    parent.add(this.group);

    const spawnList: Array<{
      roadId: string;
      vehicleId: string;
      color: string;
      u: number;
      dir: 1 | -1;
      tier: TrafficDensity;
      isBike?: boolean;
    }> = [
      { roadId: 'taiz_street', vehicleId: 'ibb_taxi', color: '#f1c12c', u: 0.25, dir: 1, tier: 'low' },
      { roadId: 'taiz_street', vehicleId: 'hilux_2018', color: '#f4f4f1', u: 0.62, dir: -1, tier: 'low' },
      { roadId: 'taiz_street', vehicleId: 'dabab_bus', color: '#f3f1ec', u: 0.78, dir: 1, tier: 'normal' },
      { roadId: 'taiz_street', vehicleId: 'moto', color: '#b53028', u: 0.42, dir: 1, tier: 'normal', isBike: true },
      { roadId: 'yarim_road', vehicleId: 'corolla_2015', color: '#b5bbc2', u: 0.28, dir: 1, tier: 'low' },
      { roadId: 'yarim_road', vehicleId: 'cargo_truck', color: '#2c5368', u: 0.66, dir: -1, tier: 'normal' },
      { roadId: 'ring_road', vehicleId: 'lc_2007_gxr', color: '#f1efe9', u: 0.08, dir: 1, tier: 'low' },
      { roadId: 'ring_road', vehicleId: 'ibb_taxi', color: '#f1c12c', u: 0.26, dir: -1, tier: 'low' },
      { roadId: 'ring_road', vehicleId: 'prado_2016', color: '#1f362c', u: 0.44, dir: 1, tier: 'normal' },
      { roadId: 'ring_road', vehicleId: 'hilux_2018', color: '#9c2d2d', u: 0.64, dir: 1, tier: 'normal' },
      { roadId: 'ring_road', vehicleId: 'nissan_patrol', color: '#252930', u: 0.82, dir: -1, tier: 'low' },
      { roadId: 'ring_road', vehicleId: 'moto', color: '#2c68a0', u: 0.52, dir: -1, tier: 'normal', isBike: true },
      { roadId: 'al_dhihar_ave', vehicleId: 'ibb_taxi', color: '#f1c12c', u: 0.35, dir: 1, tier: 'low' },
      { roadId: 'al_dhihar_ave', vehicleId: 'moto', color: '#24292e', u: 0.68, dir: -1, tier: 'normal', isBike: true },
      { roadId: 'al_mashannah_ave', vehicleId: 'hyundai_tucson', color: '#3a4a5e', u: 0.55, dir: -1, tier: 'normal' },
      { roadId: 'jiblah_road', vehicleId: 'dabab_bus', color: '#e5e0d5', u: 0.42, dir: 1, tier: 'low' },
      { roadId: 'jiblah_road', vehicleId: 'moto', color: '#1c6b4f', u: 0.72, dir: -1, tier: 'normal', isBike: true },
      { roadId: 'badan_road', vehicleId: 'lc_2022', color: '#ebeae4', u: 0.36, dir: 1, tier: 'normal' },
      { roadId: 'al_makhadir_road', vehicleId: 'cargo_truck', color: '#7e3028', u: 0.52, dir: -1, tier: 'normal' },
      // Extra dense-mode vehicles
      { roadId: 'taiz_street', vehicleId: 'ibb_taxi', color: '#f1c12c', u: 0.14, dir: -1, tier: 'dense' },
      { roadId: 'taiz_street', vehicleId: 'corolla_2015', color: '#d7dbe0', u: 0.88, dir: -1, tier: 'dense' },
      { roadId: 'ring_road', vehicleId: 'dabab_bus', color: '#f4f2eb', u: 0.18, dir: 1, tier: 'dense' },
      { roadId: 'ring_road', vehicleId: 'ibb_taxi', color: '#f1c12c', u: 0.92, dir: 1, tier: 'dense' },
      { roadId: 'yarim_road', vehicleId: 'hilux_2018', color: '#eae6dc', u: 0.82, dir: 1, tier: 'dense' },
      { roadId: 'al_mashannah_ave', vehicleId: 'moto', color: '#b53028', u: 0.25, dir: 1, tier: 'dense', isBike: true },
    ];

    for (const s of spawnList) {
      const road = ROADS.find((r) => r.id === s.roadId);
      if (!road) continue;
      const rig = s.isBike
        ? buildMotorcycleModel(s.color, textures)
        : buildVehicleModel(getVehicleById(s.vehicleId), s.color, textures, false);
      const curve = new THREE.CatmullRomCurve3(
        road.points.map((p) => new THREE.Vector3(p.x, p.y ?? 0, p.z)),
        Boolean(road.isLoop),
      );
      const laneOffset = s.isBike
        ? Math.min(4.0, road.width * 0.31)
        : Math.min(3.3, road.width * 0.24);
      const baseSpeedMs = s.isBike
        ? 10.5 + Math.random() * 3.5
        : 7 + (s.vehicleId === 'cargo_truck' ? -1.8 : Math.random() * 4.5);

      const agent: TrafficAgent = {
        rig,
        road,
        curve,
        length: curve.getLength(),
        u: s.u,
        dir: s.dir,
        baseSpeedMs,
        currentSpeedMs: baseSpeedMs,
        laneOffset,
        color: s.color,
        x: 0,
        z: 0,
        yaw: 0,
        tier: s.tier,
        active: true,
        hitRadius: s.isBike ? 0.9 : 1.85,
      };
      this.placeAgent(agent, 0);
      this.group.add(rig.root);
      this.agents.push(agent);
    }
    this.setDensity(this.density);
  }

  setDensity(density: TrafficDensity) {
    this.density = density;
    for (const a of this.agents) {
      const show =
        density === 'dense' ||
        (density === 'normal' ? a.tier !== 'dense' : a.tier === 'low');
      a.active = show;
      a.rig.root.visible = show;
    }
  }

  private placeAgent(a: TrafficAgent, dt: number) {
    a.curve.getPointAt(a.u, _pt);
    a.curve.getTangentAt(a.u, _tan).normalize();
    _right.crossVectors(_tan, _up).normalize();

    const tx = _tan.x * a.dir;
    const tz = _tan.z * a.dir;
    // Right-hand traffic lane offset (Yemen drives on the right!)
    const laneSign = a.dir;
    a.x = _pt.x + _right.x * laneSign * a.laneOffset;
    a.z = _pt.z + _right.z * laneSign * a.laneOffset;
    const y = getTerrainHeight(a.x, a.z);
    a.yaw = Math.atan2(-tx, -tz);

    a.rig.root.position.set(a.x, y, a.z);
    a.rig.root.rotation.set(0, a.yaw, 0);

    // Spin wheels smoothly
    const spinDelta = (a.currentSpeedMs * dt) / 0.36;
    for (const w of a.rig.wheelSpinMeshes) {
      w.rotation.x -= spinDelta;
    }
  }

  update(
    dt: number,
    playerX: number,
    playerZ: number,
    lightsOn: boolean,
    trafficLights?: TrafficLightActor[],
  ) {
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (!a.active) continue;
      // Brake smoothly when near player vehicle
      const dp = Math.hypot(a.x - playerX, a.z - playerZ);
      let targetSpeed = dp < 12 ? 0 : dp < 20 ? a.baseSpeedMs * 0.45 : a.baseSpeedMs;

      // Respect red intersection signals when approaching
      if (trafficLights) {
        const fwdX = -Math.sin(a.yaw);
        const fwdZ = -Math.cos(a.yaw);
        for (const tl of trafficLights) {
          if (tl.state !== 'red') continue;
          const dx = tl.x - a.x;
          const dz = tl.z - a.z;
          const d = Math.hypot(dx, dz);
          if (d < 22 && d > 5) {
            const dot = (dx * fwdX + dz * fwdZ) / d;
            if (dot > 0.65) {
              targetSpeed = d < 12 ? 0 : Math.min(targetSpeed, a.baseSpeedMs * 0.35);
            }
          }
        }
      }

      // Avoid overlapping nearby traffic ahead
      for (let j = 0; j < this.agents.length; j++) {
        if (i === j) continue;
        const b = this.agents[j];
        if (!b.active) continue;
        if (a.road.id === b.road.id && a.dir === b.dir) {
          const dist = Math.hypot(a.x - b.x, a.z - b.z);
          if (dist < 14) {
            targetSpeed = Math.min(targetSpeed, b.currentSpeedMs * 0.5);
          }
        }
      }

      a.currentSpeedMs += (targetSpeed - a.currentSpeedMs) * Math.min(1, dt * 4);
      const du = (a.currentSpeedMs * dt) / a.length;
      a.u += du * a.dir;

      if (a.road.isLoop) {
        a.u = (a.u + 1) % 1;
      } else {
        if (a.u >= 0.98) {
          a.u = 0.98;
          a.dir = -1;
        } else if (a.u <= 0.02) {
          a.u = 0.02;
          a.dir = 1;
        }
      }

      for (const hm of a.rig.headlightMats) {
        hm.emissiveIntensity = lightsOn ? 2.2 : 0.4;
      }
      for (const bm of a.rig.brakeLightMats) {
        bm.emissiveIntensity = a.currentSpeedMs < a.baseSpeedMs * 0.4 ? 2.2 : 0.35;
      }

      this.placeAgent(a, dt);
    }
  }

  getPositions(): Array<{ x: number; z: number; yaw: number; color: string }> {
    return this.agents
      .filter((a) => a.active)
      .map((a) => ({ x: a.x, z: a.z, yaw: a.yaw, color: a.color }));
  }

  resolvePlayerCollision(px: number, pz: number, radius: number): { nx: number; nz: number; push: number } | null {
    for (const a of this.agents) {
      if (!a.active) continue;
      const dx = px - a.x;
      const dz = pz - a.z;
      const minD = radius + a.hitRadius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.001) {
        const d = Math.sqrt(dSq);
        return { nx: dx / d, nz: dz / d, push: minD - d };
      }
    }
    return null;
  }

  dispose() {
    this.agents.forEach((a) => a.rig.dispose());
    this.agents = [];
  }
}
