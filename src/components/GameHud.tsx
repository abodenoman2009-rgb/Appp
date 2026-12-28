import {
  Camera,
  Car,
  CloudRain,
  Compass,
  DoorOpen,
  Lightbulb,
  Map,
  Pause,
  RotateCcw,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DISTRICTS, ROADS } from '../game/mapData';
import { formatYer } from '../game/missions';
import type {
  CameraMode,
  HudSnapshot,
  TimeOfDayPreset,
  WeatherMode,
} from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onCycleCamera: () => void;
  onCycleWeather: () => void;
  onCycleTime: () => void;
  onToggleLights: () => void;
  onToggleLeftSignal: () => void;
  onToggleRightSignal: () => void;
  onToggleDoors: () => void;
  onToggleMute: () => void;
  onOpenGarage: () => void;
  onOpenMap: () => void;
  onPause: () => void;
  onReset: () => void;
  onToggleTransmission: () => void;
  onTouchControl: (partial: { throttle?: number; brake?: number; steer?: number; handbrake?: boolean; horn?: boolean }) => void;
}

const SURFACE_LABELS: Record<string, string> = {
  asphalt: 'Asphalt',
  damaged_asphalt: 'Damaged Asphalt',
  wet_asphalt: 'Wet Asphalt',
  gravel: 'Gravel Track',
  mud: 'Mud / Farm Soil',
};

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  cockpit: 'Cockpit',
  hood: 'Hood',
  passenger: 'Passenger',
  orbit: 'Orbit',
  drone: 'Drone',
};

const WEATHER_LABELS: Record<WeatherMode, string> = {
  clear: 'Clear',
  mist: 'Mountain Mist',
  rain: 'Highland Rain',
};

const TIME_LABELS: Record<TimeOfDayPreset, string> = {
  morning: 'Morning',
  day: 'Day',
  sunset: 'Sunset',
  night: 'Night',
};

export function GameHud({
  hud,
  onCycleCamera,
  onCycleWeather,
  onCycleTime,
  onToggleLights,
  onToggleLeftSignal,
  onToggleRightSignal,
  onToggleDoors,
  onToggleMute,
  onOpenGarage,
  onOpenMap,
  onPause,
  onReset,
  onToggleTransmission,
  onTouchControl,
}: GameHudProps) {
  const gearLabel =
    hud.gear === -1 ? 'R' : hud.gear === 0 ? 'N' : hud.transmission === 'auto' ? `D${hud.gear}` : `${hud.gear}`;

  // RPM arc geometry
  const rpmRatio = Math.max(0, Math.min(1, hud.rpm / Math.max(1000, hud.redlineRpm)));
  const arcLen = 141.37; // semi-circle r=45

  // Real projected minimap coordinates around player
  const mapViewRadius = 290;
  const mapSize = 142;
  const activeWp = hud.activeMission?.mission.waypoints[hud.activeMission.waypointIndex];

  const toMinimap = (wx: number, wz: number) => {
    const sx = ((wx - hud.x) / (mapViewRadius * 2)) * mapSize + mapSize / 2;
    const sy = ((wz - hud.z) / (mapViewRadius * 2)) * mapSize + mapSize / 2;
    return `${sx.toFixed(1)},${sy.toFixed(1)}`;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 md:p-5">
      {/* Top Row: Minimap + District Info (Left) | Utility Controls (Right) */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          {/* Minimap + Current District */}
          <div className="flex items-start gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMap();
              }}
              aria-label="Open Ibb Map"
              className="pointer-events-auto relative h-[116px] w-[116px] shrink-0 overflow-hidden rounded-lg border border-[#d9aa4e]/40 bg-[#131e17]/90 shadow-lg md:h-[142px] md:w-[142px]"
            >
              <svg viewBox={`0 0 ${mapSize} ${mapSize}`} className="h-full w-full">
                {/* Road network projected live from mapData.ts */}
                {ROADS.map((road) => {
                  const pts = road.points.map((p) => toMinimap(p.x, p.z)).join(' ');
                  const stroke =
                    road.surface === 'gravel'
                      ? '#9e845c'
                      : road.surface === 'mud'
                        ? '#73573d'
                        : '#d5d2c8';
                  const sw = road.id === 'taiz_street' || road.id === 'ring_road' ? 3.2 : 2.1;
                  return road.isLoop ? (
                    <polygon
                      key={road.id}
                      points={pts}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={sw}
                      strokeOpacity="0.88"
                    />
                  ) : (
                    <polyline
                      key={road.id}
                      points={pts}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={sw}
                      strokeOpacity="0.88"
                    />
                  );
                })}
                {/* District label dots */}
                {DISTRICTS.map((d) => {
                  const [dx, dy] = toMinimap(d.center.x, d.center.z).split(',').map(Number);
                  if (dx < 6 || dx > mapSize - 6 || dy < 6 || dy > mapSize - 6) return null;
                  return (
                    <circle key={d.id} cx={dx} cy={dy} r="2.2" fill="#5fb48a" />
                  );
                })}
                {/* Traffic blips */}
                {hud.trafficPositions.map((t, i) => {
                  const [tx, ty] = toMinimap(t.x, t.z).split(',').map(Number);
                  if (tx < 0 || tx > mapSize || ty < 0 || ty > mapSize) return null;
                  return <circle key={i} cx={tx} cy={ty} r="1.9" fill="#f1c12c" opacity="0.8" />;
                })}
                {/* Active Mission Waypoint */}
                {activeWp && (() => {
                  const [wx, wy] = toMinimap(activeWp.x, activeWp.z).split(',').map(Number);
                  const cx = Math.max(8, Math.min(mapSize - 8, wx));
                  const cy = Math.max(8, Math.min(mapSize - 8, wy));
                  return (
                    <g>
                      <circle cx={cx} cy={cy} r="5.5" fill="none" stroke="#f4c44e" strokeWidth="2" />
                      <circle cx={cx} cy={cy} r="2.2" fill="#f4c44e" />
                    </g>
                  );
                })()}
                {/* Player heading chevron at center */}
                <g
                  transform={`translate(${mapSize / 2}, ${mapSize / 2}) rotate(${(-hud.yaw * 180) / Math.PI})`}
                >
                  <polygon points="0,-7 4.5,5.5 0,2.5 -4.5,5.5" fill="#d9aa4e" stroke="#111" strokeWidth="0.9" />
                </g>
              </svg>
              <span className="absolute right-1.5 bottom-1 font-mono-num text-[9px] text-[#d9d2bf]/80">
                N ↑
              </span>
            </button>

            <div className="rounded-lg border border-white/12 bg-[#131e17]/82 px-3 py-2 shadow-md">
              <div className="font-arabic text-base font-bold leading-tight text-[#f1cb73]">
                {hud.district.arabicName}
              </div>
              <div className="text-xs font-semibold text-[#f3f1ea]">
                {hud.district.name}
              </div>
              <div className="mt-1 flex items-center gap-1.5 font-mono-num text-[11px] text-[#cfd4cb]">
                <span>{hud.elevationM} m</span>
                <span aria-hidden="true">·</span>
                <span>{SURFACE_LABELS[hud.surface] ?? hud.surface}</span>
              </div>
              <div className="mt-0.5 font-mono-num text-[10px] text-[#d9aa4e]">
                {formatYer(hud.cashYer)}
              </div>
            </div>
          </div>

          {/* Active Mission Tracker */}
          {hud.activeMission && !hud.activeMission.completed && !hud.activeMission.failed && activeWp && (
            <div className="max-w-xs rounded-lg border border-[#d9aa4e]/45 bg-[#131e17]/88 px-3 py-2 shadow-md">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#f1cb73]">
                <span className="font-semibold">{hud.activeMission.mission.title}</span>
                <span className="font-mono-num">
                  {Math.max(0, Math.round(hud.activeMission.mission.timeLimitS - hud.activeMission.elapsedS))}s
                </span>
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-[#f3f1ea]">
                <span className="truncate">{activeWp.label}</span>
                <span className="font-mono-num text-[#d9aa4e]">
                  {Math.round(hud.activeMission.distanceToTargetM)} m
                </span>
              </div>
              <div className="mt-1 text-[10px] text-[#c7cec2]">
                Stop {hud.activeMission.waypointIndex + 1}/{hud.activeMission.mission.waypoints.length}
                <span className="mx-1.5">·</span>
                Reward {formatYer(hud.activeMission.mission.rewardYer)}
              </div>
            </div>
          )}
        </div>

        {/* Top-Right Compact Utility Controls */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onCycleCamera(); }}
            title={`Camera: ${CAMERA_LABELS[hud.cameraMode]} (C)`}
            aria-label={`Cycle camera (${CAMERA_LABELS[hud.cameraMode]})`}
            className="flex h-9 items-center gap-1.5 rounded-md border border-white/15 bg-[#131e17]/85 px-2.5 text-xs font-medium text-[#f3f1ea] hover:bg-[#1f3026]"
          >
            <Camera className="h-3.5 w-3.5 text-[#d9aa4e]" />
            <span className="hidden sm:inline">{CAMERA_LABELS[hud.cameraMode]}</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onCycleWeather(); }}
            title={`Weather: ${WEATHER_LABELS[hud.weather]}`}
            aria-label={`Cycle weather (${WEATHER_LABELS[hud.weather]})`}
            className="flex h-9 items-center gap-1.5 rounded-md border border-white/15 bg-[#131e17]/85 px-2.5 text-xs font-medium text-[#f3f1ea] hover:bg-[#1f3026]"
          >
            <CloudRain className="h-3.5 w-3.5 text-[#9bc6db]" />
            <span className="hidden md:inline">{WEATHER_LABELS[hud.weather]}</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onCycleTime(); }}
            title={`Time: ${TIME_LABELS[hud.timeOfDay]}`}
            aria-label={`Cycle time of day (${TIME_LABELS[hud.timeOfDay]})`}
            className="flex h-9 items-center gap-1.5 rounded-md border border-white/15 bg-[#131e17]/85 px-2.5 text-xs font-medium text-[#f3f1ea] hover:bg-[#1f3026]"
          >
            <Sun className="h-3.5 w-3.5 text-[#f1c12c]" />
            <span className="hidden md:inline">{TIME_LABELS[hud.timeOfDay]}</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onOpenGarage(); }}
            title="Garage (G)"
            aria-label="Open garage"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#131e17]/85 text-[#f3f1ea] hover:bg-[#1f3026]"
          >
            <Car className="h-4 w-4 text-[#d9aa4e]" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onOpenMap(); }}
            title="Map (V)"
            aria-label="Open world map"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#131e17]/85 text-[#f3f1ea] hover:bg-[#1f3026]"
          >
            <Map className="h-4 w-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onReset(); }}
            title="Reset vehicle (R)"
            aria-label="Reset vehicle"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#131e17]/85 text-[#f3f1ea] hover:bg-[#1f3026]"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onToggleMute(); }}
            title="Mute audio (M)"
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#131e17]/85 text-[#f3f1ea] hover:bg-[#1f3026]"
          >
            {hud.muted ? <VolumeX className="h-4 w-4 text-[#d97762]" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onPause(); }}
            title="Pause (P / Esc)"
            aria-label="Pause game"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#131e17]/85 text-[#f3f1ea] hover:bg-[#1f3026]"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom Row: Vehicle Quick Controls (Left) + Instrument Cluster (Right) */}
      <div className="flex items-end justify-between gap-3">
        {/* Bottom-Left: Touch Driving Controls (mobile) + Car Functions */}
        <div className="flex flex-col gap-2">
          {/* Desktop Compact Quick Toggles */}
          <div className="pointer-events-auto hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onToggleLights(); }}
              aria-label="Toggle headlights"
              className={`flex h-8 items-center gap-1 rounded-md border px-2 text-[11px] font-medium ${
                hud.headlightsOn
                  ? 'border-[#d9aa4e] bg-[#d9aa4e]/25 text-[#f6d983]'
                  : 'border-white/15 bg-[#131e17]/82 text-[#d9d6cc]'
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span>Lights</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onToggleLeftSignal(); }}
              aria-label="Toggle left turn signal"
              className={`h-8 rounded-md border px-2 text-[11px] font-semibold ${
                hud.leftSignal ? 'border-[#f1c12c] bg-[#f1c12c]/25 text-[#f6d983]' : 'border-white/15 bg-[#131e17]/82 text-[#d9d6cc]'
              }`}
            >
              ←
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onToggleRightSignal(); }}
              aria-label="Toggle right turn signal"
              className={`h-8 rounded-md border px-2 text-[11px] font-semibold ${
                hud.rightSignal ? 'border-[#f1c12c] bg-[#f1c12c]/25 text-[#f6d983]' : 'border-white/15 bg-[#131e17]/82 text-[#d9d6cc]'
              }`}
            >
              →
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onToggleDoors(); }}
              aria-label="Toggle doors"
              className={`flex h-8 items-center gap-1 rounded-md border px-2 text-[11px] font-medium ${
                hud.doorsOpen
                  ? 'border-[#d9aa4e] bg-[#d9aa4e]/25 text-[#f6d983]'
                  : 'border-white/15 bg-[#131e17]/82 text-[#d9d6cc]'
              }`}
            >
              <DoorOpen className="h-3.5 w-3.5" />
              <span>Doors</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); onToggleTransmission(); }}
              aria-label="Switch automatic or manual transmission"
              className="h-8 rounded-md border border-white/15 bg-[#131e17]/82 px-2 text-[11px] font-semibold text-[#f3f1ea] hover:bg-[#1f3026]"
            >
              {hud.transmission === 'auto' ? 'Auto' : 'Manual'}
            </button>
          </div>

          {/* Mobile Steering Touch Pad */}
          <div className="pointer-events-auto flex items-center gap-2 sm:hidden">
            <button
              type="button"
              aria-label="Steer left"
              onPointerDown={() => onTouchControl({ steer: -1 })}
              onPointerUp={() => onTouchControl({ steer: 0 })}
              onPointerLeave={() => onTouchControl({ steer: 0 })}
              onPointerCancel={() => onTouchControl({ steer: 0 })}
              className="flex h-12 w-12 items-center justify-center rounded-lg border border-white/25 bg-[#131e17]/88 text-lg font-bold text-[#f3f1ea] active:bg-[#d9aa4e] active:text-[#121814]"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Steer right"
              onPointerDown={() => onTouchControl({ steer: 1 })}
              onPointerUp={() => onTouchControl({ steer: 0 })}
              onPointerLeave={() => onTouchControl({ steer: 0 })}
              onPointerCancel={() => onTouchControl({ steer: 0 })}
              className="flex h-12 w-12 items-center justify-center rounded-lg border border-white/25 bg-[#131e17]/88 text-lg font-bold text-[#f3f1ea] active:bg-[#d9aa4e] active:text-[#121814]"
            >
              ›
            </button>
          </div>
        </div>

        {/* Bottom-Right: Automotive Instrument Cluster + Mobile Pedals */}
        <div className="flex items-end gap-2">
          {/* Mobile Pedals */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:hidden">
            <button
              type="button"
              aria-label="Brake pedal"
              onPointerDown={() => onTouchControl({ brake: 1 })}
              onPointerUp={() => onTouchControl({ brake: 0 })}
              onPointerLeave={() => onTouchControl({ brake: 0 })}
              onPointerCancel={() => onTouchControl({ brake: 0 })}
              className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#d96250]/50 bg-[#131e17]/88 text-xs font-bold text-[#f2aba0] active:bg-[#c94a38] active:text-white"
            >
              BRK
            </button>
            <button
              type="button"
              aria-label="Gas pedal"
              onPointerDown={() => onTouchControl({ throttle: 1 })}
              onPointerUp={() => onTouchControl({ throttle: 0 })}
              onPointerLeave={() => onTouchControl({ throttle: 0 })}
              onPointerCancel={() => onTouchControl({ throttle: 0 })}
              className="flex h-14 w-12 items-center justify-center rounded-lg border border-[#d9aa4e]/60 bg-[#131e17]/88 text-xs font-bold text-[#f6d983] active:bg-[#d9aa4e] active:text-[#121814]"
            >
              GAS
            </button>
          </div>

          {/* World-Matched Automotive Cluster */}
          <div className="min-w-[218px] rounded-xl border border-[#d9aa4e]/35 bg-[#121914]/92 px-4 py-2.5 shadow-lg">
            <div className="flex items-end justify-between gap-3">
              {/* RPM Semi-Circle Gauge */}
              <div className="relative h-[58px] w-[112px]">
                <svg viewBox="0 0 110 62" className="h-full w-full">
                  <path
                    d="M 10 56 A 45 45 0 0 1 100 56"
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="7"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 10 56 A 45 45 0 0 1 100 56"
                    fill="none"
                    stroke={rpmRatio > 0.85 ? '#d9534f' : '#d9aa4e'}
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={arcLen}
                    strokeDashoffset={arcLen * (1 - rpmRatio)}
                  />
                </svg>
                <div className="absolute inset-x-0 bottom-0 flex items-baseline justify-center gap-1">
                  <span className="font-display text-4xl font-bold leading-none tabular-nums text-[#f6f3ea]">
                    {hud.speedKmh}
                  </span>
                  <span className="text-[10px] font-semibold text-[#c7cec2]">KM/H</span>
                </div>
              </div>

              {/* Gear & Limit */}
              <div className="flex flex-col items-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-md border border-[#d9aa4e]/45 bg-[#1d2b22] font-display text-2xl font-bold text-[#f1cb73]">
                  {gearLabel}
                </div>
                <span className="mt-1 font-mono-num text-[10px] text-[#c7cec2]">
                  MAX {hud.speedLimitKmh}
                </span>
              </div>
            </div>

            {/* Compact Fuel / Engine Temp / Damage / Safety Bars */}
            <div className="mt-2.5 grid grid-cols-3 gap-3 border-t border-white/10 pt-2 text-[10px]">
              <div>
                <div className="flex items-center justify-between gap-1 font-mono-num text-[#d8d5c9]">
                  <span>Fuel</span>
                  <span>{hud.fuelPct}%</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-sm bg-white/10">
                  <div
                    className={`h-full ${hud.fuelPct < 20 ? 'bg-[#d9534f]' : 'bg-[#d9aa4e]'}`}
                    style={{ width: `${Math.max(0, Math.min(100, hud.fuelPct))}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-1 font-mono-num text-[#d8d5c9]">
                  <span>Temp</span>
                  <span>{hud.engineTempC}°</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-sm bg-white/10">
                  <div
                    className={`h-full ${hud.engineTempC > 106 ? 'bg-[#d9534f]' : 'bg-[#3e946e]'}`}
                    style={{ width: `${Math.max(10, Math.min(100, ((hud.engineTempC - 60) / 65) * 100))}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-1 font-mono-num text-[#d8d5c9]">
                  <span>Hull</span>
                  <span>{Math.max(0, 100 - hud.damagePct)}%</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-sm bg-white/10">
                  <div
                    className={`h-full ${hud.damagePct > 55 ? 'bg-[#d9534f]' : 'bg-[#94b8c7]'}`}
                    style={{ width: `${Math.max(0, 100 - hud.damagePct)}%` }}
                  />
                </div>
              </div>
            </div>

            {(hud.absActive || hud.tcsActive || hud.handbrake || hud.brakeTempC > 360) && (
              <div className="mt-1.5 flex items-center gap-2 font-mono-num text-[10px] font-bold">
                {hud.absActive && <span className="text-[#f1c12c]">ABS</span>}
                {hud.tcsActive && <span className="text-[#f1c12c]">TCS</span>}
                {hud.handbrake && <span className="text-[#e06354]">PARK</span>}
                {hud.brakeTempC > 360 && (
                  <span className="text-[#ff6a4d]">BRK HOT {hud.brakeTempC}°</span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Compass line hidden marker for accessible test queries */}
      <div className="sr-only" data-testid="hud-telemetry">
        <Compass />
        {hud.district.name} | {hud.speedKmh} km/h | {hud.elevationM} m | {hud.surface}
      </div>
    </div>
  );
}
