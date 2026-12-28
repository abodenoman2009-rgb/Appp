import { getSurfaceGrip, getSurfaceRoughnessBump, querySurface } from './mapData';
import type {
  PlayerInput,
  RoadSurface,
  TransmissionMode,
  VehiclePhysicsState,
  VehicleSpec,
  WeatherMode,
} from './types';

export interface ObstacleBox {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
}

export function createInitialVehicleState(
  spec: VehicleSpec,
  x: number,
  z: number,
  yaw: number,
): VehiclePhysicsState {
  const surf = querySurface(x, z);
  return {
    x,
    y: surf.height,
    z,
    vx: 0,
    vz: 0,
    yaw,
    speedMs: 0,
    forwardSpeedMs: 0,
    lateralSpeedMs: 0,
    steerAngle: 0,
    rpm: spec.idleRpm,
    gear: 1,
    wheelSpin: 0,
    pitch: 0,
    roll: 0,
    suspensionOffset: 0,
    suspensionVel: 0,
    slopePitch: 0,
    slopeRoll: 0,
    fuelL: spec.fuelCapacityL,
    engineTempC: 86,
    brakeTempC: 42,
    damage: 0,
    absActive: false,
    tcsActive: false,
    surface: surf.surface,
    shiftCooldown: 0,
  };
}

function getTorqueCurveFactor(rpm: number, peakRpm: number, redline: number): number {
  const norm = rpm / peakRpm;
  if (norm < 1) {
    // Low-end torque ramp
    return 0.62 + 0.38 * Math.sin(Math.min(1, norm) * (Math.PI * 0.5));
  }
  // Taper after peak torque
  const over = (rpm - peakRpm) / Math.max(400, redline - peakRpm);
  return Math.max(0.55, 1.0 - over * 0.36);
}

export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  spec: VehicleSpec,
  input: PlayerInput,
  transmission: TransmissionMode,
  weather: WeatherMode,
  dtRaw: number,
  obstacles?: ObstacleBox[],
): { impactSeverity: number; didShift: boolean } {
  const dt = Math.min(Math.max(dtRaw, 0.001), 0.05);
  let didShift = false;
  let impactSeverity = 0;

  if (state.shiftCooldown > 0) {
    state.shiftCooldown = Math.max(0, state.shiftCooldown - dt);
  }

  // World forward & right vectors (yaw = 0 faces -Z North)
  const fwdX = -Math.sin(state.yaw);
  const fwdZ = -Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);

  // Sample ground height and surface under center & slight offsets for slope normal
  const centerSurf = querySurface(state.x, state.z);
  const sampleDist = Math.max(1.2, spec.wheelBase * 0.5);
  const frontH = querySurface(state.x + fwdX * sampleDist, state.z + fwdZ * sampleDist).height;
  const backH = querySurface(state.x - fwdX * sampleDist, state.z - fwdZ * sampleDist).height;
  const rightH = querySurface(state.x + rightX * (spec.width * 0.5), state.z + rightZ * (spec.width * 0.5)).height;
  const leftH = querySurface(state.x - rightX * (spec.width * 0.5), state.z - rightZ * (spec.width * 0.5)).height;

  const slopePitch = Math.atan2(frontH - backH, sampleDist * 2);
  const slopeRoll = Math.atan2(leftH - rightH, spec.width);

  let surface: RoadSurface = centerSurf.surface;
  if (weather === 'rain' && (surface === 'asphalt' || surface === 'damaged_asphalt')) {
    surface = 'wet_asphalt';
  }
  state.surface = surface;

  const grip = getSurfaceGrip(surface, spec.offRoadGripBonus);

  // Decompose velocity into vehicle local frame
  let forwardV = state.vx * fwdX + state.vz * fwdZ;
  let lateralV = state.vx * rightX + state.vz * rightZ;

  // Transmission gear shifting
  const gearCount = spec.gearRatios.length;
  if (transmission === 'manual') {
    if (input.shiftUp && state.shiftCooldown <= 0 && state.gear < gearCount) {
      state.gear = state.gear === -1 ? 0 : state.gear + 1;
      state.shiftCooldown = 0.22;
      didShift = true;
    } else if (input.shiftDown && state.shiftCooldown <= 0 && state.gear > -1) {
      state.gear = state.gear === 1 ? 0 : state.gear - 1;
      state.shiftCooldown = 0.22;
      didShift = true;
    }
  } else {
    // Smooth automatic transmission with automatic reverse when braking from standstill
    if (input.brake > 0.2 && forwardV < 0.8 && input.throttle < 0.1) {
      if (state.gear !== -1 && state.shiftCooldown <= 0) {
        state.gear = -1;
        state.shiftCooldown = 0.25;
        didShift = true;
      }
    } else if (input.throttle > 0.15 && forwardV > -0.8 && state.gear <= 0) {
      state.gear = 1;
      state.shiftCooldown = 0.25;
      didShift = true;
    } else if (state.gear >= 1 && state.shiftCooldown <= 0) {
      if (state.rpm > spec.redlineRpm * 0.88 && state.gear < gearCount) {
        state.gear++;
        state.shiftCooldown = 0.35;
        didShift = true;
      } else if (state.rpm < spec.redlineRpm * 0.38 && state.gear > 1) {
        state.gear--;
        state.shiftCooldown = 0.35;
        didShift = true;
      }
    }
  }

  // Throttle & Brake interpretation in Reverse
  let effectiveThrottle = input.throttle;
  let effectiveBrake = input.brake;
  if (transmission === 'auto' && state.gear === -1) {
    // Pressing S/ArrowDown while reversing applies reverse throttle; W/ArrowUp brakes
    effectiveThrottle = input.brake;
    effectiveBrake = input.throttle;
  }

  // Out of fuel cut
  if (state.fuelL <= 0) {
    effectiveThrottle = 0;
  }

  // Compute wheel RPM & engine RPM
  const wheelCircumference = 2 * Math.PI * spec.wheelRadius;
  const wheelRpm = Math.abs(forwardV) / wheelCircumference * 60;
  const gearRatio =
    state.gear === -1
      ? spec.reverseRatio
      : state.gear === 0
        ? 0
        : spec.gearRatios[state.gear - 1];

  const targetRpm =
    gearRatio === 0
      ? spec.idleRpm + effectiveThrottle * (spec.redlineRpm - spec.idleRpm) * 0.85
      : Math.max(
          spec.idleRpm,
          Math.min(
            spec.redlineRpm,
            wheelRpm * Math.abs(gearRatio) * spec.finalDrive + effectiveThrottle * 420,
          ),
        );
  state.rpm += (targetRpm - state.rpm) * Math.min(1, dt * 10);

  // Longitudinal engine drive force
  const clutchEngagement = Math.max(0, 1 - input.clutch);
  const damagePowerScale = 1 - (state.damage / 100) * 0.32;
  const torqueFactor = getTorqueCurveFactor(state.rpm, spec.peakTorqueRpm, spec.redlineRpm);
  const engineTorque =
    spec.peakTorqueNm * torqueFactor * effectiveThrottle * clutchEngagement * damagePowerScale;

  let driveForce = 0;
  if (gearRatio !== 0) {
    driveForce = (engineTorque * gearRatio * spec.finalDrive * 0.84) / spec.wheelRadius;
  }

  // Traction Control System (TCS) clamps wheelspin force to surface limit
  const maxTractionForce = spec.massKg * 9.81 * grip * (spec.is4WD ? 1.15 : 0.88);
  state.tcsActive = false;
  if (Math.abs(driveForce) > maxTractionForce) {
    driveForce = Math.sign(driveForce) * maxTractionForce * 0.96;
    state.tcsActive = true;
  }

  // Braking & ABS modulation
  const absPulse =
    effectiveBrake > 0.65 && Math.abs(forwardV) > 4.5 && grip < 0.95
      ? 0.92 + 0.08 * Math.sin(state.wheelSpin * 8)
      : 1.0;
  state.absActive = effectiveBrake > 0.65 && Math.abs(forwardV) > 4.5 && grip < 0.95;

  // Brake fade when brakes overheat on steep mountain descents
  const brakeFade = state.brakeTempC > 380 ? Math.max(0.68, 1 - (state.brakeTempC - 380) / 900) : 1.0;

  const maxBrakeForce = Math.min(
    spec.brakeForceN * effectiveBrake * absPulse * brakeFade,
    spec.massKg * 9.81 * grip * 1.15,
  );
  let brakeForce = 0;
  if (Math.abs(forwardV) > 0.08) {
    brakeForce = -Math.sign(forwardV) * maxBrakeForce;
  }
  if (input.handbrake && Math.abs(forwardV) > 0.08) {
    brakeForce += -Math.sign(forwardV) * maxTractionForce * 0.72;
  }

  // Uphill / downhill slope gravity force (real physics!)
  const gravityForce = -spec.massKg * 9.81 * Math.sin(slopePitch);

  // Aerodynamic drag & rolling resistance
  const aeroDrag = -0.5 * 1.05 * spec.dragCoeff * (spec.width * spec.height * 0.82) * forwardV * Math.abs(forwardV);
  const rollingRes =
    -spec.rollingResistance *
    (surface === 'mud' ? 2.6 : surface === 'gravel' ? 1.7 : 1.0) *
    spec.massKg *
    9.81 *
    Math.tanh(forwardV * 2.5);

  // Engine braking when coasting off-throttle
  const engineBrake =
    effectiveThrottle < 0.05 && gearRatio !== 0
      ? -Math.sign(forwardV) * (160 + state.rpm * 0.14)
      : 0;

  const totalLongForce = driveForce + brakeForce + gravityForce + aeroDrag + rollingRes + engineBrake;
  const longAccel = totalLongForce / spec.massKg;

  forwardV += longAccel * dt;

  // Prevent micro-crawl jitter at standstill with brake or handbrake
  if (
    effectiveThrottle < 0.05 &&
    (effectiveBrake > 0.15 || input.handbrake) &&
    Math.abs(forwardV) < 0.35
  ) {
    forwardV = 0;
  }

  // Enforce vehicle top speed
  const maxSpeedMs = spec.maxSpeedKmh / 3.6;
  forwardV = Math.max(-maxSpeedMs * 0.35, Math.min(maxSpeedMs, forwardV));

  // Speed-sensitive steering response
  const speedRatio = Math.min(1, Math.abs(forwardV) / 36);
  const maxSteerAtSpeed = spec.maxSteerRad * (1 - speedRatio * 0.56);
  const targetSteer = -input.steer * maxSteerAtSpeed; // positive yaw = counter-clockwise (left)
  state.steerAngle += (targetSteer - state.steerAngle) * Math.min(1, dt * 8.5);

  // Bicycle steering yaw rate
  const yawRate =
    Math.abs(forwardV) > 0.15
      ? (forwardV / spec.wheelBase) * Math.tan(state.steerAngle)
      : 0;
  const handbrakeTurnBoost = input.handbrake ? 1.32 : 1.0;
  state.yaw += yawRate * handbrakeTurnBoost * dt;

  // Lateral tire friction (drifting increases on wet/gravel/mud or handbrake)
  const lateralGrip = input.handbrake ? grip * 2.2 : grip * 6.8;
  lateralV *= Math.exp(-lateralGrip * dt);

  // Reconstruct world velocity along updated heading
  const newFwdX = -Math.sin(state.yaw);
  const newFwdZ = -Math.cos(state.yaw);
  const newRightX = Math.cos(state.yaw);
  const newRightZ = -Math.sin(state.yaw);

  state.vx = newFwdX * forwardV + newRightX * lateralV;
  state.vz = newFwdZ * forwardV + newRightZ * lateralV;

  // Integrate position
  state.x += state.vx * dt;
  state.z += state.vz * dt;

  // World natural mountain perimeter clamp (soft bounce back inside drivable basin)
  const radialDist = Math.sqrt(state.x * state.x + state.z * state.z);
  const maxRadius = 685;
  if (radialDist > maxRadius) {
    const nx = state.x / radialDist;
    const nz = state.z / radialDist;
    state.x = nx * maxRadius;
    state.z = nz * maxRadius;
    const outDot = state.vx * nx + state.vz * nz;
    if (outDot > 0) {
      state.vx -= nx * outDot * 1.3;
      state.vz -= nz * outDot * 1.3;
      impactSeverity = Math.max(impactSeverity, Math.min(1, outDot / 18));
    }
  }

  // Building / obstacle collision resolution
  if (obstacles && obstacles.length > 0) {
    const carRadius = Math.max(spec.width * 0.56, 1.0);
    for (let i = 0; i < obstacles.length; i++) {
      const b = obstacles[i];
      const closestX = Math.max(b.x - b.halfW, Math.min(state.x, b.x + b.halfW));
      const closestZ = Math.max(b.z - b.halfD, Math.min(state.z, b.z + b.halfD));
      const dx = state.x - closestX;
      const dz = state.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < carRadius * carRadius) {
        let nx = 0;
        let nz = 0;
        let overlap = 0;
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          nx = dx / dist;
          nz = dz / dist;
          overlap = carRadius - dist;
        } else {
          // Vehicle center penetrated inside the box — push out along shallowest axis
          const penX = b.halfW - Math.abs(state.x - b.x);
          const penZ = b.halfD - Math.abs(state.z - b.z);
          if (penX < penZ) {
            nx = state.x >= b.x ? 1 : -1;
            overlap = penX + carRadius;
          } else {
            nz = state.z >= b.z ? 1 : -1;
            overlap = penZ + carRadius;
          }
        }
        state.x += nx * overlap;
        state.z += nz * overlap;

        const vn = state.vx * nx + state.vz * nz;
        if (vn < -0.5) {
          impactSeverity = Math.max(impactSeverity, Math.min(1, -vn / 14));
          state.vx -= nx * vn * 1.32;
          state.vz -= nz * vn * 1.32;
          state.vx *= 0.85;
          state.vz *= 0.85;
        }
      }
    }
  }

  if (impactSeverity > 0.08) {
    state.damage = Math.min(100, state.damage + impactSeverity * 18);
  }

  // Update ground height cleanly
  const finalSurf = querySurface(state.x, state.z);
  state.y = finalSurf.height;
  state.slopePitch += (slopePitch - state.slopePitch) * Math.min(1, dt * 10);
  state.slopeRoll += (slopeRoll - state.slopeRoll) * Math.min(1, dt * 10);

  // Suspension pitch/roll & bump vibration
  const targetBodyPitch = Math.max(-0.085, Math.min(0.085, -longAccel * 0.0075));
  const latAccel = forwardV * yawRate;
  const targetBodyRoll = Math.max(-0.095, Math.min(0.095, latAccel * 0.0085));
  state.pitch += (targetBodyPitch - state.pitch) * Math.min(1, dt * 8);
  state.roll += (targetBodyRoll - state.roll) * Math.min(1, dt * 8);

  const bump = getSurfaceRoughnessBump(surface);
  const roadJitter =
    Math.min(1, Math.abs(forwardV) / 14) *
    bump *
    (Math.sin(state.wheelSpin * 2.4) * 0.045 + Math.cos(state.wheelSpin * 5.1) * 0.025);
  const springForce = -spec.suspensionStiffness * (state.suspensionOffset - roadJitter) - spec.suspensionDamping * state.suspensionVel;
  state.suspensionVel += springForce * dt;
  state.suspensionOffset += state.suspensionVel * dt;

  // Wheel rotation
  state.wheelSpin += (forwardV / spec.wheelRadius) * dt;
  state.forwardSpeedMs = forwardV;
  state.lateralSpeedMs = lateralV;
  state.speedMs = Math.sqrt(state.vx * state.vx + state.vz * state.vz);

  // Fuel consumption & engine temperature
  const fuelBurn =
    (0.0012 + (state.rpm / spec.redlineRpm) * effectiveThrottle * 0.014) *
    spec.fuelBurnRate *
    dt;
  state.fuelL = Math.max(0, state.fuelL - fuelBurn);

  const uphillHeat = Math.max(0, Math.sin(slopePitch)) * 22;
  const targetTemp = 84 + (state.rpm / spec.redlineRpm) * effectiveThrottle * 16 + uphillHeat + (state.damage * 0.14);
  state.engineTempC += (targetTemp - state.engineTempC) * Math.min(1, dt * 0.45);

  // Brake temperature rises with kinetic energy dissipated, cools with airflow
  const brakeHeatGain = effectiveBrake * Math.abs(forwardV) * 5.8 * dt;
  const brakeCooling = (state.brakeTempC - 32) * (0.045 + Math.abs(forwardV) * 0.0045) * dt;
  state.brakeTempC = Math.max(28, Math.min(580, state.brakeTempC + brakeHeatGain - brakeCooling));

  return { impactSeverity, didShift };
}
