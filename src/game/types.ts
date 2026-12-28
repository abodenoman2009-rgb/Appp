export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type RoadSurface =
  | 'asphalt'
  | 'damaged_asphalt'
  | 'wet_asphalt'
  | 'gravel'
  | 'mud';

export type WeatherMode = 'clear' | 'mist' | 'rain';

export type TimeOfDayPreset = 'morning' | 'day' | 'sunset' | 'night';

export type CameraMode =
  | 'chase'
  | 'cockpit'
  | 'hood'
  | 'passenger'
  | 'orbit'
  | 'drone';

export type TransmissionMode = 'auto' | 'manual';

export type GameModeId =
  | 'free_roam'
  | 'career'
  | 'taxi'
  | 'delivery'
  | 'highway'
  | 'parking'
  | 'mountain'
  | 'offroad'
  | 'traffic';

export type VehicleClass =
  | 'suv'
  | 'pickup'
  | 'sedan'
  | 'taxi'
  | 'bus'
  | 'truck';

export type EngineSoundProfile = 'v8' | 'inline6' | 'diesel' | 'inline4' | 'heavy_diesel';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface AppSettings {
  graphicsQuality: GraphicsQuality;
  volume: number; // 0..1
  cameraShake: boolean;
  trafficDensity: 'low' | 'normal' | 'dense';
}

export interface VehicleSpec {
  id: string;
  name: string;
  arabicName: string;
  brand: string;
  vehicleClass: VehicleClass;
  engineProfile: EngineSoundProfile;
  year: number;
  massKg: number;
  length: number;
  width: number;
  height: number;
  wheelBase: number;
  wheelRadius: number;
  groundClearance: number;
  maxPowerHp: number;
  peakTorqueNm: number;
  peakTorqueRpm: number;
  redlineRpm: number;
  idleRpm: number;
  gearRatios: number[];
  reverseRatio: number;
  finalDrive: number;
  maxSteerRad: number;
  maxSpeedKmh: number;
  brakeForceN: number;
  dragCoeff: number;
  rollingResistance: number;
  fuelCapacityL: number;
  fuelBurnRate: number;
  offRoadGripBonus: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  is4WD: boolean;
  defaultColor: string;
  paintOptions: string[];
  accentColor: string;
  description: string;
}

export interface Vec2 {
  x: number;
  z: number;
}

export interface RoadNode {
  x: number;
  z: number;
  y?: number;
}

export interface RoadDefinition {
  id: string;
  name: string;
  arabicName: string;
  districtId: DistrictId;
  width: number;
  surface: Exclude<RoadSurface, 'wet_asphalt'>;
  hasMedian?: boolean;
  hasSidewalk?: boolean;
  hasGuardrail?: boolean;
  isLoop?: boolean;
  speedLimitKmh: number;
  points: RoadNode[];
}

export type DistrictId =
  | 'city_center'
  | 'taiz_street'
  | 'ring_road'
  | 'al_mashannah'
  | 'al_dhihar'
  | 'al_udayn'
  | 'yarim_road'
  | 'jiblah'
  | 'badan'
  | 'al_makhadir';

export interface DistrictInfo {
  id: DistrictId;
  name: string;
  arabicName: string;
  center: Vec2;
  spawnYaw: number;
  realElevationM: number;
  lat: number;
  lon: number;
  description: string;
}

export interface LandmarkPoint {
  id: string;
  name: string;
  arabicName: string;
  districtId: DistrictId;
  x: number;
  z: number;
  radius: number;
  kind: 'mosque' | 'market' | 'roundabout' | 'viewpoint' | 'parking' | 'village' | 'fuel';
}

export interface PlayerInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (left) .. 1 (right)
  handbrake: boolean;
  clutch: number; // 0..1
  shiftUp: boolean;
  shiftDown: boolean;
  horn: boolean;
}

export interface VehiclePhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number; // radians, 0 = facing -Z (North)
  speedMs: number;
  forwardSpeedMs: number;
  lateralSpeedMs: number;
  steerAngle: number;
  rpm: number;
  gear: number; // -1 = R, 0 = N, 1..5
  wheelSpin: number;
  pitch: number; // radians (nose up/down)
  roll: number; // radians (lean left/right)
  suspensionOffset: number;
  suspensionVel: number;
  slopePitch: number;
  slopeRoll: number;
  fuelL: number;
  engineTempC: number;
  brakeTempC: number;
  damage: number; // 0..100
  absActive: boolean;
  tcsActive: boolean;
  surface: RoadSurface;
  shiftCooldown: number;
}

export interface MissionWaypoint {
  x: number;
  z: number;
  radius: number;
  label: string;
  arabicLabel: string;
}

export interface MissionDefinition {
  id: string;
  mode: GameModeId;
  title: string;
  arabicTitle: string;
  description: string;
  rewardYer: number;
  timeLimitS: number;
  recommendedVehicleId?: string;
  waypoints: MissionWaypoint[];
  requireLowDamage?: boolean;
  targetHeadingRad?: number;
  spawnPos?: { x: number; z: number; yaw: number };
}

export interface ActiveMissionState {
  mission: MissionDefinition;
  waypointIndex: number;
  elapsedS: number;
  distanceToTargetM: number;
  comfortPct: number;
  completed: boolean;
  failed: boolean;
  failReason?: string;
  earnedYer: number;
}

export interface HudSnapshot {
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number;
  transmission: TransmissionMode;
  fuelPct: number;
  engineTempC: number;
  brakeTempC: number;
  damagePct: number;
  absActive: boolean;
  tcsActive: boolean;
  headlightsOn: boolean;
  leftSignal: boolean;
  rightSignal: boolean;
  hazardLights: boolean;
  doorsOpen: boolean;
  handbrake: boolean;
  surface: RoadSurface;
  elevationM: number;
  district: DistrictInfo;
  x: number;
  z: number;
  yaw: number;
  lat: number;
  lon: number;
  cameraMode: CameraMode;
  weather: WeatherMode;
  timeOfDay: TimeOfDayPreset;
  vehicleId: string;
  gameMode: GameModeId;
  cashYer: number;
  activeMission: ActiveMissionState | null;
  trafficPositions: Array<{ x: number; z: number; yaw: number; color: string }>;
  muted: boolean;
  speedLimitKmh: number;
  fps: number;
}

export interface SavedProgress {
  cashYer: number;
  completedMissions: string[];
  selectedVehicleId: string;
  paintByVehicle: Record<string, string>;
  transmission: TransmissionMode;
  bestTimes: Record<string, number>;
  savedAt?: string;
  lastPosition?: { x: number; z: number; yaw: number };
  settings?: AppSettings;
}
