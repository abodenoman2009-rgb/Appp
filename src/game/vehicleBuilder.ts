import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import type { VehicleSpec } from './types';

export interface BuiltVehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  paintMaterials: THREE.MeshPhysicalMaterial[];
  wheelPivots: {
    fl: THREE.Group;
    fr: THREE.Group;
    rl: THREE.Group;
    rr: THREE.Group;
  };
  wheelSpinMeshes: THREE.Object3D[];
  steeringWheel: THREE.Group;
  leftDoorPivot: THREE.Group;
  rightDoorPivot: THREE.Group;
  headlightMats: THREE.MeshStandardMaterial[];
  brakeLightMats: THREE.MeshStandardMaterial[];
  leftSignalMats: THREE.MeshStandardMaterial[];
  rightSignalMats: THREE.MeshStandardMaterial[];
  rpmNeedle: THREE.Object3D | null;
  speedNeedle: THREE.Object3D | null;
  interiorLight: THREE.PointLight | null;
  dispose: () => void;
}

export function buildVehicleModel(
  spec: VehicleSpec,
  paintHex: string,
  textures: TextureLibrary,
  isHero = true,
): BuiltVehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Materials with realistic PBR contrast
  const paintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      metalness: 0.35,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
    }),
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.accentColor),
      metalness: 0.45,
      roughness: 0.35,
    }),
  );
  const trimDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d2126,
      metalness: 0.15,
      roughness: 0.72,
    }),
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9dde2,
      metalness: 0.92,
      roughness: 0.18,
    }),
  );
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x16242d,
      metalness: 0.1,
      roughness: 0.08,
      transparent: true,
      opacity: isHero ? 0.46 : 0.72,
      clearcoat: 1.0,
      depthWrite: false,
    }),
  );
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a1c1e,
      metalness: 0.05,
      roughness: 0.92,
    }),
  );
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2c8cf,
      metalness: 0.85,
      roughness: 0.26,
    }),
  );
  const interiorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262421,
      metalness: 0.05,
      roughness: 0.85,
    }),
  );

  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xfff2c2,
      emissiveIntensity: 0.6,
      roughness: 0.15,
      metalness: 0.1,
    }),
  );
  const brakeLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f1a1a,
      emissive: 0xff2216,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    }),
  );
  const leftSigMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8a5210,
      emissive: 0xffaa12,
      emissiveIntensity: 0,
      roughness: 0.25,
    }),
  );
  const rightSigMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8a5210,
      emissive: 0xffaa12,
      emissiveIntensity: 0,
      roughness: 0.25,
    }),
  );

  const L = spec.length;
  const W = spec.width;
  const H = spec.height;
  const wheelY = spec.wheelRadius;
  const chassisY = spec.groundClearance + 0.12;
  const lowerH =
    spec.vehicleClass === 'truck'
      ? 0.72
      : spec.vehicleClass === 'bus'
        ? 0.84
        : (H - chassisY) * 0.48;

  // Ground contact shadow plane
  const shadowPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(W * 1.48, L * 1.24)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      }),
    ),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Underbody chassis plate
  const chassis = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W * 0.9, 0.2, L * 0.9)),
    trimDarkMat,
  );
  chassis.position.y = chassisY;
  chassis.castShadow = isHero;
  bodyGroup.add(chassis);

  // Lower main body (distinct silhouette per vehicle class)
  if (spec.vehicleClass === 'pickup') {
    // Hilux front hood + cabin lower + open rear bed sides
    const frontLower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(W, lowerH, L * 0.56)),
      paintMat,
    );
    frontLower.position.set(0, chassisY + lowerH * 0.5, -L * 0.20);
    frontLower.castShadow = true;
    frontLower.receiveShadow = true;
    bodyGroup.add(frontLower);

    // Open pickup bed floor
    const bedFloor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(W * 0.94, 0.18, L * 0.42)),
      trimDarkMat,
    );
    bedFloor.position.set(0, chassisY + 0.18, L * 0.28);
    bodyGroup.add(bedFloor);

    // Bed walls
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.11, lowerH * 0.9, L * 0.42)),
        paintMat,
      );
      wall.position.set(side * (W * 0.5 - 0.055), chassisY + lowerH * 0.48, L * 0.28);
      wall.castShadow = true;
      bodyGroup.add(wall);
    }
    const tailgate = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(W, lowerH * 0.88, 0.11)),
      paintMat,
    );
    tailgate.position.set(0, chassisY + lowerH * 0.48, L * 0.48);
    bodyGroup.add(tailgate);

    // Chrome roll bar in bed
    const rollBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(W * 0.86, 0.58, 0.08)),
      chromeMat,
    );
    rollBar.position.set(0, chassisY + lowerH + 0.28, L * 0.12);
    bodyGroup.add(rollBar);
  } else if (spec.vehicleClass === 'truck') {
    // Forward cab
    const cab = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(W * 0.94, 1.35, 1.95)),
      paintMat,
    );
    cab.position.set(0, chassisY + 0.82, -L * 0.34);
    cab.castShadow = true;
    bodyGroup.add(cab);

    // Large corrugated cargo box
    const cargo = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(W, 2.05, L * 0.68)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xe6e1d5,
          roughness: 0.62,
          metalness: 0.18,
        }),
      ),
    );
    cargo.position.set(0, chassisY + 1.34, L * 0.14);
    cargo.castShadow = true;
    cargo.receiveShadow = true;
    bodyGroup.add(cargo);

    // Cargo stripe accent
    const stripe = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(W + 0.02, 0.22, L * 0.68)),
      accentMat,
    );
    stripe.position.set(0, chassisY + 1.15, L * 0.14);
    bodyGroup.add(stripe);
  } else {
    const lowerBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(W, lowerH, L)),
      paintMat,
    );
    lowerBody.position.set(0, chassisY + lowerH * 0.5, 0);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    bodyGroup.add(lowerBody);
  }

  // Upper cabin & greenhouse
  const cabTopY = chassisY + lowerH;
  const cabH =
    spec.vehicleClass === 'bus'
      ? H - cabTopY
      : spec.vehicleClass === 'truck'
        ? 0.58
        : H - cabTopY;
  const cabLen =
    spec.vehicleClass === 'suv'
      ? L * 0.66
      : spec.vehicleClass === 'bus'
        ? L * 0.96
        : spec.vehicleClass === 'pickup'
          ? L * 0.36
          : spec.vehicleClass === 'truck'
            ? 1.85
            : L * 0.52;
  const cabZ =
    spec.vehicleClass === 'suv'
      ? L * 0.12
      : spec.vehicleClass === 'bus'
        ? 0
        : spec.vehicleClass === 'pickup'
          ? -L * 0.11
          : spec.vehicleClass === 'truck'
            ? -L * 0.34
            : L * 0.04;

  // Classic Land Cruiser / Yemeni taxi side decal stripe
  if (spec.id === 'lc_2007_gxr' || spec.vehicleClass === 'taxi' || spec.vehicleClass === 'bus') {
    const stripeH = spec.vehicleClass === 'taxi' ? 0.18 : 0.12;
    const decal = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(W + 0.03, stripeH, L * 0.9)),
      accentMat,
    );
    decal.position.set(0, chassisY + lowerH * 0.66, 0);
    bodyGroup.add(decal);
  }

  // Skip box greenhouse for truck (already added tall cab)
  if (spec.vehicleClass !== 'truck') {
    // Solid darker rear privacy panel trim so SUV never looks hollow from behind
    const glassShell = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(W * 0.91, cabH * 0.9, cabLen)),
      glassMat,
    );
    glassShell.position.set(0, cabTopY + cabH * 0.44, cabZ);
    glassShell.renderOrder = 3;
    bodyGroup.add(glassShell);

    // Solid roof cap aligned flush over pillars
    const roof = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(W * 0.93, 0.12, cabLen * 0.98)),
      paintMat,
    );
    roof.position.set(0, cabTopY + cabH - 0.05, cabZ);
    roof.castShadow = isHero;
    bodyGroup.add(roof);

    // Corner A/B/C/D pillars flush with cabin corners
    const pillarGeo = trackGeo(new THREE.BoxGeometry(0.11, cabH * 0.94, 0.12));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pillar = new THREE.Mesh(pillarGeo, paintMat);
        pillar.position.set(
          sx * (W * 0.425),
          cabTopY + cabH * 0.45,
          cabZ + sz * (cabLen * 0.45),
        );
        bodyGroup.add(pillar);
      }
      // Mid B-pillar for authentic 4-door SUV/sedan proportions
      if (spec.vehicleClass === 'suv' || spec.vehicleClass === 'sedan' || spec.vehicleClass === 'taxi') {
        const midPillar = new THREE.Mesh(pillarGeo, trimDarkMat);
        midPillar.position.set(sx * (W * 0.43), cabTopY + cabH * 0.45, cabZ - cabLen * 0.02);
        bodyGroup.add(midPillar);
      }
    }
  } else {
    // Truck front windshield
    const truckWindshield = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(W * 0.86, 0.68, 0.08)),
      glassMat,
    );
    truckWindshield.position.set(0, chassisY + 1.12, -L * 0.34 - 0.96);
    bodyGroup.add(truckWindshield);
  }

  // SUV iconic roof rack + rear spare tire (LC 2007 GXR, Prado, Patrol)
  if (spec.id === 'lc_2007_gxr' || spec.id === 'prado_2016' || spec.id === 'nissan_patrol') {
    const spare = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(spec.wheelRadius * 0.9, spec.wheelRadius * 0.9, 0.24, 16)),
      tireMat,
    );
    spare.rotation.x = Math.PI / 2;
    spare.position.set(spec.id === 'lc_2007_gxr' ? 0.24 : 0, chassisY + lowerH * 0.72, L * 0.5 + 0.12);
    bodyGroup.add(spare);

    // Hard spare cover rim
    const cover = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(spec.wheelRadius * 0.72, spec.wheelRadius * 0.72, 0.26, 16)),
      paintMat,
    );
    cover.rotation.x = Math.PI / 2;
    cover.position.copy(spare.position);
    bodyGroup.add(cover);

    // Roof rails
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.06, 0.07, cabLen * 0.78)),
        chromeMat,
      );
      rail.position.set(side * (W * 0.36), H + 0.04, cabZ + 0.06);
      bodyGroup.add(rail);
    }
  }

  // Authentic yellow rooftop Taxi sign (`تاكسي`)
  if (spec.vehicleClass === 'taxi') {
    const signBox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.56, 0.22, 0.2)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: textures.taxiSign,
          emissive: 0xffc633,
          emissiveIntensity: 0.45,
          roughness: 0.3,
        }),
      ),
    );
    signBox.position.set(0, H + 0.11, -0.05);
    bodyGroup.add(signBox);
  }

  // Articulated Front Doors (open with O key)
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(-W * 0.5 - 0.01, chassisY + lowerH * 0.52, -L * 0.12);
  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(W * 0.5 + 0.01, chassisY + lowerH * 0.52, -L * 0.12);
  if (isHero) {
    const doorGeo = trackGeo(new THREE.BoxGeometry(0.05, lowerH * 0.76, 1.02));
    const leftDoor = new THREE.Mesh(doorGeo, paintMat);
    leftDoor.position.set(0, 0, 0.51);
    leftDoorPivot.add(leftDoor);
    const rightDoor = new THREE.Mesh(doorGeo, paintMat);
    rightDoor.position.set(0, 0, 0.51);
    rightDoorPivot.add(rightDoor);

    // Door handles
    const handleGeo = trackGeo(new THREE.BoxGeometry(0.07, 0.05, 0.16));
    const lh = new THREE.Mesh(handleGeo, chromeMat);
    lh.position.set(-0.02, 0.12, 0.85);
    leftDoorPivot.add(lh);
    const rh = new THREE.Mesh(handleGeo, chromeMat);
    rh.position.set(0.02, 0.12, 0.85);
    rightDoorPivot.add(rh);

    // Side mirrors
    const mirrorGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.12, 0.12));
    const lm = new THREE.Mesh(mirrorGeo, paintMat);
    lm.position.set(-0.12, lowerH * 0.42, 0.12);
    leftDoorPivot.add(lm);
    const rm = new THREE.Mesh(mirrorGeo, paintMat);
    rm.position.set(0.12, lowerH * 0.42, 0.12);
    rightDoorPivot.add(rm);
  }
  bodyGroup.add(leftDoorPivot, rightDoorPivot);

  // Front chrome grille & bumpers
  const frontZ = -L * 0.5;
  const grille = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W * 0.56, lowerH * 0.42, 0.08)),
    chromeMat,
  );
  grille.position.set(0, chassisY + lowerH * 0.62, frontZ - 0.01);
  bodyGroup.add(grille);

  const frontBumper = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W * 1.02, 0.24, 0.2)),
    spec.id === 'lc_2007_gxr' || spec.vehicleClass === 'suv' ? paintMat : trimDarkMat,
  );
  frontBumper.position.set(0, chassisY + 0.18, frontZ - 0.02);
  bodyGroup.add(frontBumper);

  const rearBumper = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W * 1.02, 0.24, 0.18)),
    trimDarkMat,
  );
  rearBumper.position.set(0, chassisY + 0.18, L * 0.5 + 0.02);
  bodyGroup.add(rearBumper);

  // License plates (`YEMEN · إب`)
  const plateGeo = trackGeo(new THREE.PlaneGeometry(0.46, 0.17));
  const plateMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.licensePlate, roughness: 0.4 }));
  const fPlate = new THREE.Mesh(plateGeo, plateMat);
  fPlate.rotation.y = Math.PI;
  fPlate.position.set(0, chassisY + 0.2, frontZ - 0.13);
  bodyGroup.add(fPlate);
  const rPlate = new THREE.Mesh(plateGeo, plateMat);
  rPlate.position.set(0, chassisY + 0.22, L * 0.5 + 0.12);
  bodyGroup.add(rPlate);

  // Exhaust pipe
  const exhaust = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.35, 8)),
    chromeMat,
  );
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(-W * 0.32, chassisY + 0.04, L * 0.5 + 0.06);
  bodyGroup.add(exhaust);

  // Headlights, Brake Lights, and Turn Signals
  const headGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.18, 0.07));
  const tailGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.20, 0.07));
  const sigGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.14, 0.08));

  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(headGeo, headlightMat);
    hl.position.set(side * (W * 0.37), chassisY + lowerH * 0.66, frontZ - 0.02);
    bodyGroup.add(hl);

    const bl = new THREE.Mesh(tailGeo, brakeLightMat);
    bl.position.set(side * (W * 0.37), chassisY + lowerH * 0.68, L * 0.5 + 0.02);
    bodyGroup.add(bl);

    const sigF = new THREE.Mesh(sigGeo, side < 0 ? leftSigMat : rightSigMat);
    sigF.position.set(side * (W * 0.45), chassisY + lowerH * 0.52, frontZ - 0.02);
    bodyGroup.add(sigF);

    const sigR = new THREE.Mesh(sigGeo, side < 0 ? leftSigMat : rightSigMat);
    sigR.position.set(side * (W * 0.45), chassisY + lowerH * 0.52, L * 0.5 + 0.02);
    bodyGroup.add(sigR);
  }

  // Full Interior Cockpit (Dashboard + Gauges + Animated Needles + Dome Light + Steering Wheel + Seats)
  const steeringWheel = new THREE.Group();
  let rpmNeedle: THREE.Object3D | null = null;
  let speedNeedle: THREE.Object3D | null = null;
  let interiorLight: THREE.PointLight | null = null;
  if (isHero) {
    const dashZ = cabZ - cabLen * 0.34;
    const dash = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(W * 0.84, 0.32, 0.42)),
      interiorMat,
    );
    dash.position.set(0, cabTopY - 0.02, dashZ);
    bodyGroup.add(dash);

    const cluster = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.42, 0.15)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: textures.dashboard,
          emissive: 0x3b4840,
          emissiveMap: textures.dashboard,
          emissiveIntensity: 0.9,
          roughness: 0.25,
        }),
      ),
    );
    cluster.position.set(-0.34, cabTopY + 0.12, dashZ + 0.215);
    bodyGroup.add(cluster);

    // Animated RPM & Speed needles mounted slightly in front of gauge dials
    const needleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff5a2c,
        emissive: 0xff4218,
        emissiveIntensity: 1.6,
        roughness: 0.2,
      }),
    );
    const needleBarGeo = trackGeo(new THREE.BoxGeometry(0.006, 0.042, 0.004));
    const rpmPivot = new THREE.Group();
    rpmPivot.position.set(-0.445, cabTopY + 0.118, dashZ + 0.222);
    const rpmBar = new THREE.Mesh(needleBarGeo, needleMat);
    rpmBar.position.y = 0.018;
    rpmPivot.add(rpmBar);
    bodyGroup.add(rpmPivot);
    rpmNeedle = rpmPivot;

    const spdPivot = new THREE.Group();
    spdPivot.position.set(-0.235, cabTopY + 0.118, dashZ + 0.222);
    const spdBar = new THREE.Mesh(needleBarGeo, needleMat);
    spdBar.position.y = 0.018;
    spdPivot.add(spdBar);
    bodyGroup.add(spdPivot);
    speedNeedle = spdPivot;

    // Warm interior dome / dashboard glow light (activated at night & cockpit view)
    interiorLight = new THREE.PointLight(0xffcf88, 0, 2.8, 1.8);
    interiorLight.position.set(-0.1, cabTopY + cabH * 0.72, cabZ - 0.15);
    bodyGroup.add(interiorLight);

    // Steering wheel positioned on left-hand drive side (Yemen drives on the right!)
    steeringWheel.position.set(-0.34, cabTopY + 0.02, dashZ + 0.31);
    steeringWheel.rotation.x = -0.45;
    const wheelRim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.145, 0.02, 10, 22)),
      trimDarkMat,
    );
    const wheelHub = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.036, 12)),
      trimDarkMat,
    );
    wheelHub.rotation.x = Math.PI / 2;
    const spoke = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.26, 0.026, 0.022)),
      chromeMat,
    );
    steeringWheel.add(wheelRim, wheelHub, spoke);
    bodyGroup.add(steeringWheel);

    // Front seats
    const seatGeo = trackGeo(new THREE.BoxGeometry(0.48, 0.56, 0.14));
    for (const sx of [-0.36, 0.36]) {
      const seat = new THREE.Mesh(seatGeo, interiorMat);
      seat.position.set(sx, cabTopY + 0.04, cabZ + 0.25);
      seat.rotation.x = -0.15;
      bodyGroup.add(seat);
    }
  }

  // Wheels (steering pivots for front pair + spinning meshes for all 4)
  const makeWheel = (): { pivot: THREE.Group; spin: THREE.Group } => {
    const pivot = new THREE.Group();
    const spin = new THREE.Group();
    pivot.add(spin);

    const tireW = spec.vehicleClass === 'truck' ? 0.34 : 0.26;
    const tire = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, tireW, 18)),
      tireMat,
    );
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = isHero;
    spin.add(tire);

    const rim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(spec.wheelRadius * 0.62, spec.wheelRadius * 0.62, tireW + 0.02, 12)),
      rimMat,
    );
    rim.rotation.z = Math.PI / 2;
    spin.add(rim);

    // Alloy spoke bar so wheel rotation reads clearly
    const bar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(tireW + 0.04, spec.wheelRadius * 1.15, 0.07)),
      trimDarkMat,
    );
    spin.add(bar);

    return { pivot, spin };
  };

  const trackHalfX = W * 0.49;
  const frontAxleZ = -spec.wheelBase * 0.5;
  const rearAxleZ = spec.wheelBase * 0.5;

  const wFL = makeWheel();
  wFL.pivot.position.set(-trackHalfX, wheelY, frontAxleZ);
  const wFR = makeWheel();
  wFR.pivot.position.set(trackHalfX, wheelY, frontAxleZ);
  const wRL = makeWheel();
  wRL.pivot.position.set(-trackHalfX, wheelY, rearAxleZ);
  const wRR = makeWheel();
  wRR.pivot.position.set(trackHalfX, wheelY, rearAxleZ);

  root.add(wFL.pivot, wFR.pivot, wRL.pivot, wRR.pivot);

  return {
    root,
    bodyGroup,
    paintMaterials: [paintMat],
    wheelPivots: { fl: wFL.pivot, fr: wFR.pivot, rl: wRL.pivot, rr: wRR.pivot },
    wheelSpinMeshes: [wFL.spin, wFR.spin, wRL.spin, wRR.spin],
    steeringWheel,
    leftDoorPivot,
    rightDoorPivot,
    headlightMats: [headlightMat],
    brakeLightMats: [brakeLightMat],
    leftSignalMats: [leftSigMat],
    rightSignalMats: [rightSigMat],
    rpmNeedle,
    speedNeedle,
    interiorLight,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

/** Composite Yemeni street motorcycle + rider rig for urban Ibb traffic */
export function buildMotorcycleModel(paintHex: string, textures: TextureLibrary): BuiltVehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const tm = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const paintMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintHex),
      metalness: 0.45,
      roughness: 0.26,
      clearcoat: 0.9,
    }),
  );
  const darkMat = tm(new THREE.MeshStandardMaterial({ color: 0x1e2125, roughness: 0.72, metalness: 0.3 }));
  const chromeMat = tm(new THREE.MeshStandardMaterial({ color: 0xd0d5dc, metalness: 0.9, roughness: 0.2 }));
  const riderMat = tm(new THREE.MeshStandardMaterial({ color: 0x354354, roughness: 0.86 }));
  const helmetMat = tm(new THREE.MeshStandardMaterial({ color: 0xf1f0eb, roughness: 0.3, metalness: 0.2 }));
  const headlightMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xfff2c2,
      emissiveIntensity: 0.6,
      roughness: 0.15,
    }),
  );
  const brakeLightMat = tm(
    new THREE.MeshStandardMaterial({
      color: 0x8f1a1a,
      emissive: 0xff2216,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    }),
  );

  // Contact shadow
  const shadow = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(1.1, 2.35)),
    tm(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      }),
    ),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Wheels
  const wheelGeo = tg(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 14));
  const rimGeo = tg(new THREE.CylinderGeometry(0.2, 0.2, 0.13, 10));
  const fPivot = new THREE.Group();
  const fSpin = new THREE.Group();
  fPivot.position.set(0, 0.32, -0.72);
  const ft = new THREE.Mesh(wheelGeo, darkMat);
  ft.rotation.z = Math.PI / 2;
  const fr = new THREE.Mesh(rimGeo, chromeMat);
  fr.rotation.z = Math.PI / 2;
  fSpin.add(ft, fr);
  fPivot.add(fSpin);

  const rPivot = new THREE.Group();
  const rSpin = new THREE.Group();
  rPivot.position.set(0, 0.32, 0.68);
  const rt = new THREE.Mesh(wheelGeo, darkMat);
  rt.rotation.z = Math.PI / 2;
  const rr = new THREE.Mesh(rimGeo, chromeMat);
  rr.rotation.z = Math.PI / 2;
  rSpin.add(rt, rr);
  rPivot.add(rSpin);
  root.add(fPivot, rPivot);

  // Frame, fuel tank, seat, handlebars & lights
  const frame = new THREE.Mesh(tg(new THREE.BoxGeometry(0.22, 0.36, 1.38)), darkMat);
  frame.position.set(0, 0.54, 0.02);
  const tank = new THREE.Mesh(tg(new THREE.BoxGeometry(0.3, 0.24, 0.58)), paintMat);
  tank.position.set(0, 0.8, -0.22);
  const seat = new THREE.Mesh(tg(new THREE.BoxGeometry(0.26, 0.12, 0.68)), darkMat);
  seat.position.set(0, 0.72, 0.32);
  const handlebar = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 8)), chromeMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 1.0, -0.5);
  const fork = new THREE.Mesh(tg(new THREE.BoxGeometry(0.18, 0.68, 0.08)), chromeMat);
  fork.position.set(0, 0.68, -0.6);
  fork.rotation.x = 0.28;
  const hl = new THREE.Mesh(tg(new THREE.BoxGeometry(0.16, 0.14, 0.08)), headlightMat);
  hl.position.set(0, 0.88, -0.74);
  const tl = new THREE.Mesh(tg(new THREE.BoxGeometry(0.14, 0.09, 0.06)), brakeLightMat);
  tl.position.set(0, 0.76, 0.86);
  const exhaust = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.036, 0.04, 0.75, 8)), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.18, 0.38, 0.5);

  // Seated rider silhouette
  const torso = new THREE.Mesh(tg(new THREE.BoxGeometry(0.34, 0.52, 0.24)), riderMat);
  torso.position.set(0, 1.12, 0.16);
  torso.rotation.x = -0.28;
  const helmet = new THREE.Mesh(tg(new THREE.SphereGeometry(0.15, 10, 10)), helmetMat);
  helmet.position.set(0, 1.5, 0.04);

  bodyGroup.add(frame, tank, seat, handlebar, fork, hl, tl, exhaust, torso, helmet);

  const emptyPivot = new THREE.Group();
  return {
    root,
    bodyGroup,
    paintMaterials: [paintMat],
    wheelPivots: { fl: fPivot, fr: emptyPivot, rl: rPivot, rr: emptyPivot },
    wheelSpinMeshes: [fSpin, rSpin],
    steeringWheel: emptyPivot,
    leftDoorPivot: emptyPivot,
    rightDoorPivot: emptyPivot,
    headlightMats: [headlightMat],
    brakeLightMats: [brakeLightMat],
    leftSignalMats: [],
    rightSignalMats: [],
    rpmNeedle: null,
    speedNeedle: null,
    interiorLight: null,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
