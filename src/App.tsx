import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GarageModal } from './components/GarageModal';
import { MapModal } from './components/MapModal';
import { PauseModal } from './components/PauseModal';
import { TitleScreen } from './components/TitleScreen';
import { IbbDriveEngine } from './game/engine';
import { DISTRICTS } from './game/mapData';
import type {
  ActiveMissionState,
  DistrictInfo,
  GameModeId,
  GameScreenState,
  HudSnapshot,
  SavedProgress,
  TimeOfDayPreset,
  TransmissionMode,
  WeatherMode,
} from './game/types';

const STORAGE_KEY = 'ibb_city_drive_progress_v1';

const DEFAULT_PROGRESS: SavedProgress = {
  cashYer: 15000,
  completedMissions: [],
  selectedVehicleId: 'lc_2007_gxr',
  paintByVehicle: {},
  transmission: 'auto',
  bestTimes: {},
};

function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    return { ...DEFAULT_PROGRESS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

function saveProgress(p: SavedProgress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // Ignore storage quota errors
  }
}

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  rpm: 720,
  redlineRpm: 5400,
  gear: 1,
  transmission: 'auto',
  fuelPct: 100,
  engineTempC: 86,
  damagePct: 0,
  absActive: false,
  tcsActive: false,
  headlightsOn: false,
  leftSignal: false,
  rightSignal: false,
  hazardLights: false,
  doorsOpen: false,
  handbrake: false,
  surface: 'asphalt',
  elevationM: 2050,
  district: DISTRICTS[0],
  x: 3.2,
  z: 48,
  yaw: Math.PI,
  lat: 13.9667,
  lon: 44.1833,
  cameraMode: 'chase',
  weather: 'clear',
  timeOfDay: 'day',
  vehicleId: 'lc_2007_gxr',
  gameMode: 'free_roam',
  cashYer: 15000,
  activeMission: null,
  trafficPositions: [],
  muted: false,
  speedLimitKmh: 60,
  fps: 60,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<IbbDriveEngine | null>(null);
  const [progress, setProgress] = useState<SavedProgress>(() => loadProgress());
  const [screenState, setScreenState] = useState<GameScreenState>('title');
  const [selectedMode, setSelectedMode] = useState<GameModeId>('free_roam');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [garageOpen, setGarageOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [missionResult, setMissionResult] = useState<ActiveMissionState | null>(null);

  const screenStateRef = useRef<GameScreenState>('title');
  screenStateRef.current = screenState;

  const persistProgress = useCallback((updater: (prev: SavedProgress) => SavedProgress) => {
    setProgress((prev) => {
      const next = updater(prev);
      saveProgress(next);
      return next;
    });
  }, []);

  const handleTogglePause = useCallback(() => {
    setGarageOpen(false);
    setMapOpen(false);
    setScreenState((prev) => {
      if (prev === 'playing') {
        engineRef.current?.setScreenState('paused');
        return 'paused';
      }
      if (prev === 'paused') {
        engineRef.current?.setScreenState('playing');
        return 'playing';
      }
      return prev;
    });
  }, []);

  const handleOpenGarage = useCallback(() => {
    setMapOpen(false);
    setGarageOpen(true);
    if (screenStateRef.current === 'playing') {
      engineRef.current?.setScreenState('paused');
      setScreenState('paused');
    }
  }, []);

  const handleOpenMap = useCallback(() => {
    setGarageOpen(false);
    setMapOpen(true);
    if (screenStateRef.current === 'playing') {
      engineRef.current?.setScreenState('paused');
      setScreenState('paused');
    }
  }, []);

  // Mount Three.js engine ONCE in isolated container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initial = loadProgress();
    const engine = new IbbDriveEngine(
      mount,
      initial.selectedVehicleId,
      initial.paintByVehicle[initial.selectedVehicleId],
      initial.transmission,
      initial.cashYer,
      {
        onHudUpdate: (snap) => setHud(snap),
        onMissionEnd: (res) => {
          setMissionResult(res);
          setScreenState('gameover');
          engine.setScreenState('gameover');
          if (res.completed) {
            persistProgress((p) => ({
              ...p,
              cashYer: p.cashYer + res.earnedYer,
              completedMissions: p.completedMissions.includes(res.mission.id)
                ? p.completedMissions
                : [...p.completedMissions, res.mission.id],
            }));
          }
        },
        onTogglePause: handleTogglePause,
        onOpenGarage: handleOpenGarage,
        onOpenMap: handleOpenMap,
      },
    );
    engineRef.current = engine;

    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
    if (autostart) {
      setScreenState('playing');
      engine.setScreenState('playing');
    } else {
      document.body.dataset.state = 'title';
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setGarageOpen(false);
    setMapOpen(false);
    setMissionResult(null);
    setScreenState('playing');
    engineRef.current?.startMode(selectedMode);
    engineRef.current?.setScreenState('playing');
  }, [selectedMode]);

  // Enter / Space starts driving from Title Screen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (screenStateRef.current === 'title' && !garageOpen && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [garageOpen, handleStart]);

  const handleCloseModalToPlay = useCallback(() => {
    setGarageOpen(false);
    setMapOpen(false);
    if (screenStateRef.current === 'paused') {
      setScreenState('playing');
      engineRef.current?.setScreenState('playing');
    }
  }, []);

  const handleSelectVehicle = useCallback(
    (id: string, paint: string) => {
      engineRef.current?.selectVehicle(id, paint);
      persistProgress((p) => ({ ...p, selectedVehicleId: id }));
    },
    [persistProgress],
  );

  const handleSelectPaint = useCallback(
    (vehicleId: string, hex: string) => {
      engineRef.current?.setPaint(hex);
      persistProgress((p) => ({
        ...p,
        paintByVehicle: { ...p.paintByVehicle, [vehicleId]: hex },
      }));
    },
    [persistProgress],
  );

  const handleSetTransmission = useCallback(
    (mode: TransmissionMode) => {
      engineRef.current?.setTransmission(mode);
      persistProgress((p) => ({ ...p, transmission: mode }));
    },
    [persistProgress],
  );

  const handleCycleWeather = useCallback(() => {
    const order: WeatherMode[] = ['clear', 'mist', 'rain'];
    const next = order[(order.indexOf(hud.weather) + 1) % order.length];
    engineRef.current?.setWeather(next);
  }, [hud.weather]);

  const handleCycleTime = useCallback(() => {
    const order: TimeOfDayPreset[] = ['morning', 'day', 'sunset', 'night'];
    const next = order[(order.indexOf(hud.timeOfDay) + 1) % order.length];
    engineRef.current?.setTimeOfDay(next);
  }, [hud.timeOfDay]);

  const handleTeleport = useCallback((d: DistrictInfo) => {
    engineRef.current?.teleportTo(d.center.x, d.center.z, d.spawnYaw);
    setMapOpen(false);
    setScreenState('playing');
    engineRef.current?.setScreenState('playing');
  }, []);

  const handleSelectModeAndPlay = useCallback((mode: GameModeId) => {
    setSelectedMode(mode);
    setMissionResult(null);
    setScreenState('playing');
    engineRef.current?.startMode(mode);
    engineRef.current?.setScreenState('playing');
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#141c17]">
      {/* Dedicated WebGL canvas container (isolated sibling outside React HUD updates) */}
      <div
        ref={canvasMountRef}
        data-testid="ibb-canvas-mount"
        className="absolute inset-0 h-full w-full"
      />

      {screenState === 'title' && !garageOpen && (
        <TitleScreen
          selectedVehicleId={progress.selectedVehicleId}
          selectedMode={selectedMode}
          onStart={handleStart}
          onOpenGarage={handleOpenGarage}
          onSelectMode={setSelectedMode}
        />
      )}

      {screenState === 'playing' && !garageOpen && !mapOpen && (
        <GameHud
          hud={hud}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onCycleWeather={handleCycleWeather}
          onCycleTime={handleCycleTime}
          onToggleLights={() => engineRef.current?.toggleHeadlights()}
          onToggleLeftSignal={() => engineRef.current?.toggleLeftSignal()}
          onToggleRightSignal={() => engineRef.current?.toggleRightSignal()}
          onToggleDoors={() => engineRef.current?.toggleDoors()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onOpenGarage={handleOpenGarage}
          onOpenMap={handleOpenMap}
          onPause={handleTogglePause}
          onReset={() => engineRef.current?.resetVehicleOnRoad()}
          onToggleTransmission={() =>
            handleSetTransmission(hud.transmission === 'auto' ? 'manual' : 'auto')
          }
          onTouchControl={(partial) => engineRef.current?.setTouchInput(partial)}
        />
      )}

      {garageOpen && (
        <GarageModal
          selectedVehicleId={progress.selectedVehicleId}
          paintByVehicle={progress.paintByVehicle}
          transmission={progress.transmission}
          onSelectVehicle={handleSelectVehicle}
          onSelectPaint={handleSelectPaint}
          onSetTransmission={handleSetTransmission}
          onClose={handleCloseModalToPlay}
        />
      )}

      {mapOpen && (
        <MapModal
          hud={hud}
          onTeleport={handleTeleport}
          onClose={handleCloseModalToPlay}
        />
      )}

      {(screenState === 'paused' || screenState === 'gameover') && !garageOpen && !mapOpen && (
        <PauseModal
          screenState={screenState}
          missionResult={missionResult}
          currentMode={selectedMode}
          onResume={() => {
            setScreenState('playing');
            engineRef.current?.setScreenState('playing');
          }}
          onRestart={() => handleSelectModeAndPlay(selectedMode)}
          onSelectMode={handleSelectModeAndPlay}
          onOpenGarage={handleOpenGarage}
          onReturnTitle={() => {
            setMissionResult(null);
            setScreenState('title');
            engineRef.current?.setScreenState('title');
          }}
        />
      )}
    </div>
  );
}
