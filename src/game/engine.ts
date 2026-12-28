import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { VehicleAudioEngine } from './audio';
import {
  getDistrictAt,
  getElevationMeters,
  getTerrainHeight,
  querySurface,
  worldToGeo,
} from './mapData';
import { getMissionByMode } from './missions';
import { createInitialVehicleState, stepVehiclePhysics } from './physics';
import { createTextureLibrary, type TextureLibrary } from './textures';
import { TrafficSystem } from './traffic';
import type {
  ActiveMissionState,
  AppSettings,
  CameraMode,
  GameModeId,
  GameScreenState,
  HudSnapshot,
  MissionDefinition,
  PlayerInput,
  TimeOfDayPreset,
  TransmissionMode,
  VehiclePhysicsState,
  VehicleSpec,
  WeatherMode,
} from './types';
import { buildVehicleModel, type BuiltVehicleRig } from './vehicleBuilder';
import { getVehicleById } from './vehicles';
import { buildIbbWorld, updateTrafficLights, type BuiltWorld } from './worldBuilder';
import type { ReconstructedBuilding } from './buildingTypes';

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _desiredCam = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _camPosSmoothed = new THREE.Vector3();
const _camLookSmoothed = new THREE.Vector3();

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMissionEnd: (state: ActiveMissionState) => void;
  onTogglePause: () => void;
  onOpenGarage: () => void;
  onOpenMap: () => void;
}

export class IbbDriveEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: TextureLibrary;
  private world: BuiltWorld;
  private traffic: TrafficSystem;
  private audio = new VehicleAudioEngine();

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private headlightSpot: THREE.SpotLight;
  private headlightTarget = new THREE.Object3D();

  // Rain streaks
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;

  // Player vehicle
  private spec: VehicleSpec;
  private paintHex: string;
  private playerRig: BuiltVehicleRig;
  private physics: VehiclePhysicsState;

  // Settings & toggles
  private screenState: GameScreenState = 'title';
  private transmission: TransmissionMode = 'auto';
  private cameraMode: CameraMode = 'chase';
  private weather: WeatherMode = 'clear';
  private timeOfDay: TimeOfDayPreset = 'day';
  private gameMode: GameModeId = 'free_roam';
  private headlightsOn = false;
  private leftSignal = false;
  private rightSignal = false;
  private hazardLights = false;
  private doorsOpen = false;
  private cashYer = 15000;
  private activeMission: ActiveMissionState | null = null;

  // Input
  private keys = new Set<string>();
  private touchInput: Partial<PlayerInput> = {};
  private shiftUpPending = false;
  private shiftDownPending = false;
  private orbitYaw = 0.6;
  private orbitPitch = 0.25;
  private orbitDist = 11.5;
  private pointerDown = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Timing & pacing
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private hudTimer = 0;
  private titleTime = 0;
  private signalTimer = 0;
  private lastBlinkOn = false;
  private worldTime = 0;
  private doorAngle = 0;
  private cameraShake = 0;
  private cameraShakeEnabled = true;
  private prevGpShiftUp = false;
  private prevGpShiftDown = false;
  private prevGpCam = false;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialVehicleId: string,
    initialPaint: string | undefined,
    initialTransmission: TransmissionMode,
    initialCashYer: number,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.transmission = initialTransmission;
    this.cashYer = initialCashYer;

    // Detect software WebGL (SwiftShader / llvmpipe / WARP) from GPU renderer string
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // WebGL context safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xbed2dc, 0.00145);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0x9dc2dc);

    // Studio PBR reflection environment on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.15, 2200);

    // Balanced warm/cool outdoor highland lighting rig (1 shadow caster)
    this.hemiLight = new THREE.HemisphereLight(0xbde0f7, 0x455c37, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
    this.sunLight.position.set(140, 190, 95);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    const d = 80;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 420;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Headlight spot beam for night/rain
    this.headlightSpot = new THREE.SpotLight(0xfff0c8, 0, 95, Math.PI / 5, 0.55, 1.5);
    this.scene.add(this.headlightSpot);
    this.scene.add(this.headlightTarget);
    this.headlightSpot.target = this.headlightTarget;

    // Build procedural textures & Ibb open world
    this.textures = createTextureLibrary(this.renderer.capabilities.getMaxAnisotropy());
    this.world = buildIbbWorld(this.textures);
    this.scene.add(this.world.group);

    // Build AI traffic
    this.traffic = new TrafficSystem(this.textures, this.world.group);

    // Build rain particle streak system (hidden unless raining)
    const rainCount = 420;
    this.rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 70;
      const ry = Math.random() * 34;
      const rz = (Math.random() - 0.5) * 70;
      this.rainPositions[i * 6 + 0] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx;
      this.rainPositions[i * 6 + 4] = ry - 1.6;
      this.rainPositions[i * 6 + 5] = rz + 0.3;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xd9e8f2,
      transparent: true,
      opacity: 0.45,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

    // Spawn hero vehicle at Taiz Street gateway facing south along open avenue
    this.spec = getVehicleById(initialVehicleId);
    this.paintHex = initialPaint ?? this.spec.defaultColor;
    this.physics = createInitialVehicleState(this.spec, 3.2, 48, Math.PI);
    this.playerRig = buildVehicleModel(this.spec, this.paintHex, this.textures, true);
    this.scene.add(this.playerRig.root);
    this.syncVehicleMesh(0);

    // Initial title camera placement framing hero Land Cruiser + Taiz Street + green mountains
    _camPosSmoothed.set(16, 6.2, 62);
    _camLookSmoothed.set(0, 2.2, 34);
    this.camera.position.copy(_camPosSmoothed);
    this.camera.lookAt(_camLookSmoothed);

    this.applyEnvironment();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: true });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.lastTimeMs = performance.now();
    this.emitHud();
    this.scheduleNextFrame();
  }

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 6);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private handleResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w < 10 || h < 10) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private handleWindowBlur = () => {
    this.keys.clear();
  };

  private handleVisibility = () => {
    if (document.hidden) {
      this.keys.clear();
    }
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (this.cameraMode === 'orbit' || this.cameraMode === 'drone') {
      this.pointerDown = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.pointerDown) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.orbitYaw -= dx * 0.007;
    this.orbitPitch = Math.max(0.08, Math.min(1.15, this.orbitPitch + dy * 0.005));
  };

  private handlePointerUp = () => {
    this.pointerDown = false;
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.cameraMode === 'orbit' || this.cameraMode === 'drone') {
      this.orbitDist = Math.max(5.5, Math.min(48, this.orbitDist + e.deltaY * 0.015));
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    this.audio.unlock();
    const code = e.code;

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (this.screenState === 'title') {
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (!e.repeat) this.callbacks.onTogglePause();
      return;
    }

    if (this.screenState !== 'playing') return;

    this.keys.add(code);

    if (!e.repeat) {
      if (code === 'KeyE') this.shiftUpPending = true;
      if (code === 'KeyQ') this.shiftDownPending = true;
      if (code === 'KeyC') this.cycleCamera();
      if (code === 'KeyL') this.toggleHeadlights();
      if (code === 'KeyZ') this.toggleLeftSignal();
      if (code === 'KeyX') this.toggleRightSignal();
      if (code === 'KeyO') this.toggleDoors();
      if (code === 'KeyM') this.toggleMute();
      if (code === 'KeyR') this.resetVehicleOnRoad();
      if (code === 'KeyG') this.callbacks.onOpenGarage();
      if (code === 'KeyV') this.callbacks.onOpenMap();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  // Public API for React shell
  setScreenState(state: GameScreenState) {
    const prev = this.screenState;
    this.screenState = state;
    document.body.dataset.state = state;
    if (state === 'playing') {
      this.keys.clear();
      this.lastTimeMs = performance.now();
      if (prev === 'title') {
        const p = this.physics;
        const fwdX = -Math.sin(p.yaw);
        const fwdZ = -Math.cos(p.yaw);
        const dist = this.spec.vehicleClass === 'truck' ? 11.8 : 8.6;
        const heightOff = this.spec.vehicleClass === 'truck' ? 4.8 : 3.45;
        _camPosSmoothed.set(p.x - fwdX * dist, p.y + heightOff, p.z - fwdZ * dist);
        _camLookSmoothed.set(p.x + fwdX * 8, p.y + 1.55, p.z + fwdZ * 8);
        this.camera.position.copy(_camPosSmoothed);
        this.camera.lookAt(_camLookSmoothed);
        this.renderer.render(this.scene, this.camera);
      }
    }
    this.emitHud();
  }

  setTouchInput(partial: Partial<PlayerInput>) {
    this.audio.unlock();
    this.touchInput = { ...this.touchInput, ...partial };
  }

  selectVehicle(vehicleId: string, paintHex?: string) {
    const newSpec = getVehicleById(vehicleId);
    const color = paintHex ?? newSpec.defaultColor;
    const prevX = this.physics.x;
    const prevZ = this.physics.z;
    const prevYaw = this.physics.yaw;

    this.scene.remove(this.playerRig.root);
    this.playerRig.dispose();

    this.spec = newSpec;
    this.paintHex = color;
    this.playerRig = buildVehicleModel(this.spec, this.paintHex, this.textures, true);
    this.scene.add(this.playerRig.root);

    this.physics = createInitialVehicleState(this.spec, prevX, prevZ, prevYaw);
    this.syncVehicleMesh(0);
    this.emitHud();
  }

  setPaint(hex: string) {
    this.paintHex = hex;
    for (const pm of this.playerRig.paintMaterials) {
      pm.color.set(hex);
    }
    this.emitHud();
  }

  setTransmission(mode: TransmissionMode) {
    this.transmission = mode;
    this.emitHud();
  }

  setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    this.emitHud();
  }

  cycleCamera() {
    const order: CameraMode[] = ['chase', 'cockpit', 'hood', 'passenger', 'orbit', 'drone'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.emitHud();
  }

  setWeather(mode: WeatherMode) {
    this.weather = mode;
    this.applyEnvironment();
    this.emitHud();
  }

  setTimeOfDay(preset: TimeOfDayPreset) {
    this.timeOfDay = preset;
    if (preset === 'night') {
      this.headlightsOn = true;
    }
    this.applyEnvironment();
    this.emitHud();
  }

  toggleHeadlights() {
    this.headlightsOn = !this.headlightsOn;
    this.emitHud();
  }

  toggleLeftSignal() {
    this.leftSignal = !this.leftSignal;
    if (this.leftSignal) this.rightSignal = false;
    this.emitHud();
  }

  toggleRightSignal() {
    this.rightSignal = !this.rightSignal;
    if (this.rightSignal) this.leftSignal = false;
    this.emitHud();
  }

  toggleHazards() {
    this.hazardLights = !this.hazardLights;
    this.emitHud();
  }

  toggleDoors() {
    this.doorsOpen = !this.doorsOpen;
    this.emitHud();
  }

  toggleMute() {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  teleportTo(x: number, z: number, yaw = Math.PI) {
    this.physics = createInitialVehicleState(this.spec, x, z, yaw);
    this.syncVehicleMesh(0);
    // Snap camera right behind vehicle on teleport
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    _camPosSmoothed.set(x - fwdX * 9.5, this.physics.y + 4.4, z - fwdZ * 9.5);
    _camLookSmoothed.set(x + fwdX * 6, this.physics.y + 1.5, z + fwdZ * 6);
    this.emitHud();
  }

  resetVehicleOnRoad() {
    this.physics.vx = 0;
    this.physics.vz = 0;
    this.physics.damage = Math.max(0, this.physics.damage - 25);
    this.physics.fuelL = Math.max(this.physics.fuelL, this.spec.fuelCapacityL * 0.4);
    this.physics.engineTempC = 86;
    this.physics.brakeTempC = 42;
    this.physics.y = getTerrainHeight(this.physics.x, this.physics.z);
    this.emitHud();
  }

  startMode(mode: GameModeId, customMission?: MissionDefinition) {
    this.gameMode = mode;
    const mission = customMission ?? getMissionByMode(mode);
    if (mission) {
      this.activeMission = {
        mission,
        waypointIndex: 0,
        elapsedS: 0,
        distanceToTargetM: 0,
        comfortPct: 100,
        completed: false,
        failed: false,
        earnedYer: 0,
      };
      if (mission.spawnPos) {
        this.teleportTo(mission.spawnPos.x, mission.spawnPos.z, mission.spawnPos.yaw);
      }
      this.updateMissionBeacon();
    } else {
      this.activeMission = null;
      this.world.missionBeacon.visible = false;
    }
    this.emitHud();
  }

  addCash(amount: number) {
    this.cashYer += amount;
    this.emitHud();
  }

  applySettings(settings: AppSettings) {
    this.audio.setVolume(settings.volume);
    this.cameraShakeEnabled = settings.cameraShake;
    this.traffic.setDensity(settings.trafficDensity);
    if (!this.isSoftwareGl) {
      const targetRatio =
        settings.graphicsQuality === 'low'
          ? 1
          : settings.graphicsQuality === 'medium'
            ? Math.min(window.devicePixelRatio, 1.5)
            : Math.min(window.devicePixelRatio, 2);
      this.renderer.setPixelRatio(targetRatio);
      const shadows = settings.graphicsQuality !== 'low';
      this.renderer.shadowMap.enabled = shadows;
      this.sunLight.castShadow = shadows;
    }
    this.handleResize();
  }

  getSaveSnapshot(): { x: number; z: number; yaw: number; cashYer: number } {
    return {
      x: this.physics.x,
      z: this.physics.z,
      yaw: this.physics.yaw,
      cashYer: this.cashYer,
    };
  }

  getBuildings(): ReconstructedBuilding[] {
    return this.world.buildings;
  }

  rebuildBuildings(next: ReconstructedBuilding[]) {
    this.world.rebuildBuildings(next);
    this.applyEnvironment();
    this.renderer.render(this.scene, this.camera);
  }

  private updateMissionBeacon() {
    if (!this.activeMission || this.activeMission.completed || this.activeMission.failed) {
      this.world.missionBeacon.visible = false;
      return;
    }
    const wp = this.activeMission.mission.waypoints[this.activeMission.waypointIndex];
    if (!wp) {
      this.world.missionBeacon.visible = false;
      return;
    }
    this.world.missionBeacon.visible = true;
    this.world.missionBeacon.position.set(wp.x, getTerrainHeight(wp.x, wp.z), wp.z);
  }

  private applyEnvironment() {
    const isRain = this.weather === 'rain';
    const isMist = this.weather === 'mist';
    this.rainLines.visible = isRain;

    let skyHex = 0x6ea6d6;
    let fogHex = 0xa9c9d9;
    let sunHex = 0xfff0cf;
    let sunInt = 1.95;
    let hemiSky = 0xa6d2f0;
    let hemiGround = 0x354d2b;
    let hemiInt = 0.56;
    let sunPos: [number, number, number] = [140, 180, 95];
    let exposure = 0.96;
    let bulbGlow = 0.1;

    if (this.timeOfDay === 'morning') {
      skyHex = 0xb9d2dc;
      fogHex = 0xc9d9d5;
      sunHex = 0xffdfc0;
      sunInt = 1.65;
      hemiSky = 0xc6dde8;
      hemiInt = 0.65;
      sunPos = [190, 88, -60];
      exposure = 0.95;
    } else if (this.timeOfDay === 'sunset') {
      skyHex = 0xb87654;
      fogHex = 0xc48b6c;
      sunHex = 0xff9a52;
      sunInt = 1.85;
      hemiSky = 0x8e7ea3;
      hemiGround = 0x332d20;
      hemiInt = 0.55;
      sunPos = [-210, 56, 70];
      exposure = 0.96;
      bulbGlow = 0.95;
    } else if (this.timeOfDay === 'night') {
      skyHex = 0x0c1420;
      fogHex = 0x0e1824;
      sunHex = 0x6f8fb8;
      sunInt = 0.42;
      hemiSky = 0x1e304a;
      hemiGround = 0x101812;
      hemiInt = 0.48;
      sunPos = [-90, 140, -110];
      exposure = 0.92;
      bulbGlow = 2.8;
    }

    if (isRain) {
      skyHex = this.timeOfDay === 'night' ? 0x080e16 : 0x526570;
      fogHex = this.timeOfDay === 'night' ? 0x0a111a : 0x657880;
      sunInt *= 0.58;
    } else if (isMist) {
      fogHex = this.timeOfDay === 'night' ? 0x182530 : 0xc0d1cc;
    }

    this.scene.background = new THREE.Color(skyHex);
    this.fog.color.setHex(fogHex);
    this.fog.density = isMist ? 0.0044 : isRain ? 0.0029 : this.timeOfDay === 'night' ? 0.0022 : 0.00105;
    this.sunLight.color.setHex(sunHex);
    this.sunLight.intensity = sunInt;
    this.sunLight.position.set(sunPos[0], sunPos[1], sunPos[2]);
    this.hemiLight.color.setHex(hemiSky);
    this.hemiLight.groundColor.setHex(hemiGround);
    this.hemiLight.intensity = hemiInt;
    this.renderer.toneMappingExposure = exposure;

    // Wet asphalt sheen during highland rain!
    for (let i = 0; i < this.world.roadMaterials.length; i++) {
      const m = this.world.roadMaterials[i];
      if (i < 2) {
        m.roughness = isRain ? 0.24 : 0.86;
        m.metalness = isRain ? 0.32 : 0.04;
      }
    }

    // Streetlight & shop sign night glow
    for (const bm of this.world.streetlightBulbMats) {
      bm.emissiveIntensity = bulbGlow;
    }
    for (const wm of this.world.windowGlowMats) {
      wm.emissiveIntensity = this.timeOfDay === 'night' ? 1.35 : this.timeOfDay === 'sunset' ? 0.65 : 0.18;
    }
  }

  private readInput(): PlayerInput {
    let throttle = Math.max(
      this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0,
      this.touchInput.throttle ?? 0,
    );
    let brake = Math.max(
      this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0,
      this.touchInput.brake ?? 0,
    );
    let steer = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer += 1;
    if (this.touchInput.steer) steer = this.touchInput.steer;

    let handbrake = this.keys.has('Space') || Boolean(this.touchInput.handbrake);
    let horn = this.keys.has('KeyH') || Boolean(this.touchInput.horn);
    let shiftUp = this.shiftUpPending;
    let shiftDown = this.shiftDownPending;
    this.shiftUpPending = false;
    this.shiftDownPending = false;

    // Standard Gamepad API polling (Xbox / PlayStation / USB steering wheels)
    const pads = navigator.getGamepads?.();
    const gp = pads ? Array.from(pads).find((p) => p && p.connected) : null;
    if (gp) {
      const dead = 0.14;
      const ax0 = gp.axes[0] ?? 0;
      if (Math.abs(ax0) > dead) {
        steer = Math.max(-1, Math.min(1, ax0));
      }
      const rt = gp.buttons[7]?.value ?? 0;
      const lt = gp.buttons[6]?.value ?? 0;
      if (rt > 0.05) throttle = Math.max(throttle, rt);
      if (lt > 0.05) brake = Math.max(brake, lt);
      if (gp.buttons[0]?.pressed) handbrake = true;
      if (gp.buttons[1]?.pressed) horn = true;

      const gpUp = Boolean(gp.buttons[5]?.pressed);
      const gpDown = Boolean(gp.buttons[4]?.pressed);
      const gpCam = Boolean(gp.buttons[3]?.pressed);
      if (gpUp && !this.prevGpShiftUp) shiftUp = true;
      if (gpDown && !this.prevGpShiftDown) shiftDown = true;
      if (gpCam && !this.prevGpCam && this.screenState === 'playing') this.cycleCamera();
      this.prevGpShiftUp = gpUp;
      this.prevGpShiftDown = gpDown;
      this.prevGpCam = gpCam;
    }

    return {
      throttle,
      brake,
      steer,
      handbrake,
      clutch: this.keys.has('ShiftLeft') ? 1 : 0,
      shiftUp,
      shiftDown,
      horn,
    };
  }

  private syncVehicleMesh(dt: number) {
    const p = this.physics;
    this.playerRig.root.position.set(p.x, p.y, p.z);
    // Align chassis with road slope pitch/roll + yaw
    this.playerRig.root.rotation.order = 'YXZ';
    this.playerRig.root.rotation.y = p.yaw;
    this.playerRig.root.rotation.x = p.slopePitch;
    this.playerRig.root.rotation.z = p.slopeRoll;

    // Inner body group carries suspension dive/squat/roll/bump
    this.playerRig.bodyGroup.position.y = p.suspensionOffset;
    this.playerRig.bodyGroup.rotation.x = p.pitch;
    this.playerRig.bodyGroup.rotation.z = p.roll;

    // Steer front wheels + spin all 4
    this.playerRig.wheelPivots.fl.rotation.y = p.steerAngle;
    this.playerRig.wheelPivots.fr.rotation.y = p.steerAngle;
    for (const w of this.playerRig.wheelSpinMeshes) {
      w.rotation.x = -p.wheelSpin;
    }

    // Animated cockpit steering wheel & live analog gauge needles
    this.playerRig.steeringWheel.rotation.z = p.steerAngle * 2.8;
    if (this.playerRig.rpmNeedle) {
      const rpmNorm = Math.max(0, Math.min(1, p.rpm / this.spec.redlineRpm));
      this.playerRig.rpmNeedle.rotation.z = 2.1 - rpmNorm * 4.2;
    }
    if (this.playerRig.speedNeedle) {
      const spdNorm = Math.max(0, Math.min(1, (p.speedMs * 3.6) / 200));
      this.playerRig.speedNeedle.rotation.z = 2.1 - spdNorm * 4.2;
    }
    if (this.playerRig.interiorLight) {
      const nightOrCockpit = this.timeOfDay === 'night' || this.timeOfDay === 'sunset';
      this.playerRig.interiorLight.intensity =
        nightOrCockpit ? (this.cameraMode === 'cockpit' ? 1.8 : 0.9) : this.cameraMode === 'cockpit' ? 0.35 : 0;
    }

    // Articulated doors smooth open/close
    const targetDoor = this.doorsOpen ? 0.92 : 0;
    this.doorAngle += (targetDoor - this.doorAngle) * Math.min(1, dt * 6);
    this.playerRig.leftDoorPivot.rotation.y = -this.doorAngle;
    this.playerRig.rightDoorPivot.rotation.y = this.doorAngle;

    // Headlight & brake light emissive feedback
    const lightsActive = this.headlightsOn || this.timeOfDay === 'night' || this.weather === 'rain';
    for (const hm of this.playerRig.headlightMats) {
      hm.emissiveIntensity = lightsActive ? 3.2 : 0.4;
    }
    const braking = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.keys.has('Space') || (this.touchInput.brake ?? 0) > 0.1;
    for (const bm of this.playerRig.brakeLightMats) {
      bm.emissiveIntensity = braking ? 3.5 : lightsActive ? 1.1 : 0.3;
    }

    // Blinking turn signals + audible dashboard relay click
    this.signalTimer += dt;
    const blinkOn = Math.floor(this.signalTimer * 2.2) % 2 === 0;
    const anySignal = this.leftSignal || this.rightSignal || this.hazardLights;
    if (anySignal && blinkOn !== this.lastBlinkOn && this.screenState === 'playing') {
      this.audio.playSignalTick(blinkOn);
    }
    this.lastBlinkOn = blinkOn;
    for (const ls of this.playerRig.leftSignalMats) {
      ls.emissiveIntensity = (this.leftSignal || this.hazardLights) && blinkOn ? 3.4 : 0;
    }
    for (const rs of this.playerRig.rightSignalMats) {
      rs.emissiveIntensity = (this.rightSignal || this.hazardLights) && blinkOn ? 3.4 : 0;
    }

    // Move headlight spotlight with hero vehicle
    const fwdX = -Math.sin(p.yaw);
    const fwdZ = -Math.cos(p.yaw);
    this.headlightSpot.position.set(p.x + fwdX * 2.0, p.y + 1.3, p.z + fwdZ * 2.0);
    this.headlightTarget.position.set(p.x + fwdX * 26, p.y + 0.1, p.z + fwdZ * 26);
    this.headlightSpot.intensity = lightsActive ? (this.timeOfDay === 'night' ? 85 : 22) : 0;

    // Keep shadow camera centered around player for crisp shadows everywhere in Ibb
    if (!this.isSoftwareGl) {
      this.sunLight.target.position.set(p.x, p.y, p.z);
    }
  }

  private updateCamera(dt: number) {
    const p = this.physics;
    const fwdX = -Math.sin(p.yaw);
    const fwdZ = -Math.cos(p.yaw);
    const rightX = Math.cos(p.yaw);
    const rightZ = -Math.sin(p.yaw);

    if (this.screenState === 'title') {
      this.titleTime += dt;
      const angle = this.titleTime * 0.16 + 0.55;
      const r = 13.5;
      _desiredCam.set(p.x + Math.sin(angle) * r, p.y + 4.8 + Math.sin(this.titleTime * 0.35) * 0.8, p.z + Math.cos(angle) * r);
      _desiredLook.set(p.x, p.y + 1.8, p.z - 8);
      _camPosSmoothed.lerp(_desiredCam, 1 - Math.exp(-3 * dt));
      _camLookSmoothed.lerp(_desiredLook, 1 - Math.exp(-3 * dt));
      this.camera.position.copy(_camPosSmoothed);
      this.camera.lookAt(_camLookSmoothed);
      this.camera.fov = 56;
      this.camera.updateProjectionMatrix();
      return;
    }

    const speedKmh = p.speedMs * 3.6;
    const targetFov =
      this.cameraMode === 'cockpit'
        ? 68
        : this.cameraMode === 'hood'
          ? 64
          : Math.min(72, 58 + speedKmh * 0.085);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 5);
    this.camera.updateProjectionMatrix();

    const shake = this.cameraShakeEnabled ? this.cameraShake * this.cameraShake * 0.35 : 0;
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.4);
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    if (this.cameraMode === 'cockpit') {
      const eyeY = p.y + this.spec.height * 0.78 + p.suspensionOffset;
      _desiredCam.set(p.x - rightX * 0.34 - fwdX * 0.24, eyeY, p.z - rightZ * 0.34 - fwdZ * 0.24);
      _desiredLook.set(p.x + fwdX * 26 - rightX * 0.22, eyeY - 0.55 + Math.sin(p.slopePitch) * 20, p.z + fwdZ * 26 - rightZ * 0.22);
      this.camera.position.set(_desiredCam.x + sx, _desiredCam.y + sy, _desiredCam.z);
      this.camera.lookAt(_desiredLook);
      return;
    }

    if (this.cameraMode === 'hood') {
      const hy = p.y + this.spec.height * 0.58 + p.suspensionOffset;
      _desiredCam.set(p.x + fwdX * (this.spec.length * 0.22), hy, p.z + fwdZ * (this.spec.length * 0.22));
      _desiredLook.set(p.x + fwdX * 28, hy - 0.2 + Math.sin(p.slopePitch) * 24, p.z + fwdZ * 28);
      this.camera.position.set(_desiredCam.x + sx, _desiredCam.y + sy, _desiredCam.z);
      this.camera.lookAt(_desiredLook);
      return;
    }

    if (this.cameraMode === 'passenger') {
      const py = p.y + this.spec.height * 0.7 + p.suspensionOffset;
      _desiredCam.set(p.x + rightX * 0.42 - fwdX * 0.22, py, p.z + rightZ * 0.42 - fwdZ * 0.22);
      _desiredLook.set(p.x + fwdX * 18 - rightX * 1.2, py - 0.35 + Math.sin(p.slopePitch) * 16, p.z + fwdZ * 18 - rightZ * 1.2);
      this.camera.position.set(_desiredCam.x + sx, _desiredCam.y + sy, _desiredCam.z);
      this.camera.lookAt(_desiredLook);
      return;
    }

    if (this.cameraMode === 'orbit') {
      const ox = p.x + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      const oy = Math.max(getTerrainHeight(ox, p.z + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist) + 1.2, p.y + Math.sin(this.orbitPitch) * this.orbitDist + 1.2);
      const oz = p.z + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      _camPosSmoothed.lerp(_vecA.set(ox, oy, oz), 1 - Math.exp(-8 * dt));
      _camLookSmoothed.lerp(_vecB.set(p.x, p.y + 1.2, p.z), 1 - Math.exp(-8 * dt));
      this.camera.position.copy(_camPosSmoothed);
      this.camera.lookAt(_camLookSmoothed);
      return;
    }

    if (this.cameraMode === 'drone') {
      const h = Math.max(22, this.orbitDist * 1.3);
      const ox = p.x + Math.sin(this.orbitYaw) * (this.orbitDist * 1.4);
      const oz = p.z + Math.cos(this.orbitYaw) * (this.orbitDist * 1.4);
      _camPosSmoothed.lerp(_vecA.set(ox, p.y + h, oz), 1 - Math.exp(-5 * dt));
      _camLookSmoothed.lerp(_vecB.set(p.x, p.y + 1.0, p.z), 1 - Math.exp(-5 * dt));
      this.camera.position.copy(_camPosSmoothed);
      this.camera.lookAt(_camLookSmoothed);
      return;
    }

    // Default Third-Person Chase Camera with exponential damping & terrain clearance
    const dist = this.spec.vehicleClass === 'truck' ? 11.8 : 8.6;
    const heightOff = this.spec.vehicleClass === 'truck' ? 4.8 : 3.45;
    _desiredCam.set(p.x - fwdX * dist, p.y + heightOff, p.z - fwdZ * dist);
    const groundAtCam = getTerrainHeight(_desiredCam.x, _desiredCam.z);
    if (_desiredCam.y < groundAtCam + 1.5) _desiredCam.y = groundAtCam + 1.5;

    _desiredLook.set(p.x + fwdX * 8, p.y + 1.55, p.z + fwdZ * 8);
    const damp = 1 - Math.exp(-6.5 * dt);
    _camPosSmoothed.lerp(_desiredCam, damp);
    _camLookSmoothed.lerp(_desiredLook, 1 - Math.exp(-9 * dt));
    this.camera.position.set(_camPosSmoothed.x + sx, _camPosSmoothed.y + sy, _camPosSmoothed.z);
    this.camera.lookAt(_camLookSmoothed);
  }

  private updateRain(dt: number) {
    if (this.weather !== 'rain') return;
    const pos = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
    const arr = this.rainPositions;
    const px = this.physics.x;
    const py = this.physics.y;
    const pz = this.physics.z;
    for (let i = 0; i < arr.length; i += 6) {
      arr[i + 1] -= 38 * dt;
      arr[i + 4] -= 38 * dt;
      if (arr[i + 1] < -2) {
        const rx = (Math.random() - 0.5) * 70;
        const ry = 22 + Math.random() * 14;
        const rz = (Math.random() - 0.5) * 70;
        arr[i] = rx;
        arr[i + 1] = ry;
        arr[i + 2] = rz;
        arr[i + 3] = rx;
        arr[i + 4] = ry - 1.7;
        arr[i + 5] = rz + 0.35;
      }
    }
    this.rainLines.position.set(px, py, pz);
    pos.needsUpdate = true;
  }

  private updatePedestrians(dt: number) {
    for (const ped of this.world.pedestrians) {
      ped.t += ped.dir * ped.speed * dt;
      if (ped.t >= 1) {
        ped.t = 1;
        ped.dir = -1;
      } else if (ped.t <= 0) {
        ped.t = 0;
        ped.dir = 1;
      }
      const x = ped.ax + (ped.bx - ped.ax) * ped.t;
      const z = ped.az + (ped.bz - ped.az) * ped.t;
      ped.mesh.position.set(x, getTerrainHeight(x, z), z);
    }
  }

  private updateMission(dt: number, impactSeverity: number) {
    const am = this.activeMission;
    if (!am || am.completed || am.failed) return;

    am.elapsedS += dt;
    if (impactSeverity > 0.1) {
      am.comfortPct = Math.max(0, am.comfortPct - impactSeverity * 22);
    }

    const wp = am.mission.waypoints[am.waypointIndex];
    if (!wp) return;

    const dist = Math.hypot(this.physics.x - wp.x, this.physics.z - wp.z);
    am.distanceToTargetM = dist;

    // Beacon subtle bobbing spin
    this.world.missionBeacon.rotation.y += dt * 1.4;

    const isParking = am.mission.mode === 'parking';
    const reached =
      dist <= wp.radius && (!isParking || this.physics.speedMs < 1.2);

    if (reached) {
      if (am.waypointIndex < am.mission.waypoints.length - 1) {
        am.waypointIndex++;
        this.audio.playChime(true);
        this.updateMissionBeacon();
      } else {
        am.completed = true;
        const timeBonus = Math.max(0, Math.round((am.mission.timeLimitS - am.elapsedS) * 45));
        const comfortBonus = Math.round((am.comfortPct / 100) * 1500);
        am.earnedYer = am.mission.rewardYer + timeBonus + comfortBonus;
        this.cashYer += am.earnedYer;
        this.world.missionBeacon.visible = false;
        this.audio.playChime(true);
        this.callbacks.onMissionEnd({ ...am });
      }
    } else if (am.elapsedS >= am.mission.timeLimitS) {
      am.failed = true;
      am.failReason = 'Time expired';
      this.world.missionBeacon.visible = false;
      this.audio.playChime(false);
      this.callbacks.onMissionEnd({ ...am });
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimeMs) / 1000);
    this.lastTimeMs = now;
    const dt = Math.min(rawDt, 0.05);

    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    const input = this.readInput();
    const isPlaying = this.screenState === 'playing';

    if (isPlaying) {
      const res = stepVehiclePhysics(
        this.physics,
        this.spec,
        input,
        this.transmission,
        this.weather,
        dt,
        this.world.obstacles,
      );

      // Traffic collision check
      const tHit = this.traffic.resolvePlayerCollision(this.physics.x, this.physics.z, this.spec.width * 0.55);
      if (tHit) {
        this.physics.x += tHit.nx * tHit.push;
        this.physics.z += tHit.nz * tHit.push;
        this.physics.vx *= 0.65;
        this.physics.vz *= 0.65;
        res.impactSeverity = Math.max(res.impactSeverity, 0.35);
      }

      if (res.didShift) this.audio.playShift();
      if (res.impactSeverity > 0.08) {
        this.cameraShake = Math.min(1, this.cameraShake + res.impactSeverity * 0.85);
        this.audio.playImpact(res.impactSeverity);
      }

      // Automatic refuel when parked/slow inside either Ibb Fuel Station
      for (const fs of this.world.fuelStations) {
        if (
          Math.hypot(this.physics.x - fs.x, this.physics.z - fs.z) < fs.radius &&
          this.physics.speedMs < 3.5
        ) {
          this.physics.fuelL = Math.min(this.spec.fuelCapacityL, this.physics.fuelL + dt * 28);
          this.physics.damage = Math.max(0, this.physics.damage - dt * 6);
        }
      }

      this.updateMission(dt, res.impactSeverity);
    }

    const simDt = this.screenState === 'paused' ? 0 : dt;
    this.worldTime += simDt;
    updateTrafficLights(this.world.trafficLights, this.worldTime);
    this.world.cloudGroup.rotation.y += simDt * 0.004;

    const lightsActive = this.headlightsOn || this.timeOfDay === 'night' || this.weather === 'rain';
    this.traffic.update(simDt, this.physics.x, this.physics.z, lightsActive, this.world.trafficLights);
    this.updatePedestrians(simDt);
    this.updateRain(simDt);
    this.syncVehicleMesh(dt);
    this.updateCamera(dt);

    this.audio.update(
      this.physics.rpm,
      this.spec.redlineRpm,
      isPlaying ? input.throttle : 0,
      this.spec.engineProfile,
      this.weather === 'rain',
      isPlaying && input.horn,
      this.screenState !== 'playing',
    );

    this.renderer.render(this.scene, this.camera);

    this.hudTimer += rawDt;
    if (this.hudTimer >= 0.1) {
      this.hudTimer = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  private emitHud() {
    const p = this.physics;
    const surf = querySurface(p.x, p.z);
    const geo = worldToGeo(p.x, p.z);
    this.callbacks.onHudUpdate({
      speedKmh: Math.round(p.speedMs * 3.6),
      rpm: Math.round(p.rpm),
      redlineRpm: this.spec.redlineRpm,
      gear: p.gear,
      transmission: this.transmission,
      fuelPct: Math.round((p.fuelL / this.spec.fuelCapacityL) * 100),
      engineTempC: Math.round(p.engineTempC),
      brakeTempC: Math.round(p.brakeTempC),
      damagePct: Math.round(p.damage),
      absActive: p.absActive,
      tcsActive: p.tcsActive,
      headlightsOn: this.headlightsOn || this.timeOfDay === 'night',
      leftSignal: this.leftSignal,
      rightSignal: this.rightSignal,
      hazardLights: this.hazardLights,
      doorsOpen: this.doorsOpen,
      handbrake: this.keys.has('Space') || Boolean(this.touchInput.handbrake),
      surface: p.surface,
      elevationM: getElevationMeters(p.y),
      district: getDistrictAt(p.x, p.z),
      x: p.x,
      z: p.z,
      yaw: p.yaw,
      lat: geo.lat,
      lon: geo.lon,
      cameraMode: this.cameraMode,
      weather: this.weather,
      timeOfDay: this.timeOfDay,
      vehicleId: this.spec.id,
      gameMode: this.gameMode,
      cashYer: this.cashYer,
      activeMission: this.activeMission ? { ...this.activeMission } : null,
      trafficPositions: this.traffic.getPositions(),
      muted: this.audio.isMuted(),
      speedLimitKmh: surf.road?.speedLimitKmh ?? 50,
      fps: this.currentFps,
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);

    this.audio.dispose();
    this.playerRig.dispose();
    this.traffic.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
