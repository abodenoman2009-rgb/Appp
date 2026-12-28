import { Building2, Car, Flag, Play, RotateCcw, Settings, Trophy } from 'lucide-react';
import { GAME_MODES, formatYer } from '../game/missions';
import type { ActiveMissionState, GameModeId, GameScreenState } from '../game/types';

interface PauseModalProps {
  screenState: GameScreenState;
  missionResult: ActiveMissionState | null;
  currentMode: GameModeId;
  onResume: () => void;
  onRestart: () => void;
  onSelectMode: (mode: GameModeId) => void;
  onOpenGarage: () => void;
  onOpenMissions: () => void;
  onOpenReconstruction: () => void;
  onOpenSettings: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({
  screenState,
  missionResult,
  currentMode,
  onResume,
  onRestart,
  onSelectMode,
  onOpenGarage,
  onOpenMissions,
  onOpenReconstruction,
  onOpenSettings,
  onReturnTitle,
}: PauseModalProps) {
  const isEnd = screenState === 'gameover' && missionResult !== null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEnd ? 'Mission Result' : 'Paused'}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#d9aa4e]/45 bg-[#141d17] p-6 text-[#f3f1ea] shadow-2xl">
        {isEnd && missionResult ? (
          <>
            <div className="flex items-center gap-3">
              <Trophy
                className={`h-8 w-8 ${missionResult.completed ? 'text-[#f1c12c]' : 'text-[#d96250]'}`}
              />
              <div>
                <h2 className="font-display text-3xl font-bold">
                  {missionResult.completed ? 'Mission Complete' : 'Mission Failed'}
                </h2>
                <div className="font-arabic text-sm text-[#f1cb73]">
                  {missionResult.mission.arabicTitle}
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3">
              <div className="rounded-lg border border-white/10 bg-[#1a261e] p-3">
                <div className="text-[11px] text-[#b7c0b3]">Time</div>
                <div className="font-mono-num text-lg font-semibold">
                  {Math.round(missionResult.elapsedS)}s
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#1a261e] p-3">
                <div className="text-[11px] text-[#b7c0b3]">Comfort</div>
                <div className="font-mono-num text-lg font-semibold">
                  {Math.round(missionResult.comfortPct)}%
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#1a261e] p-3">
                <div className="text-[11px] text-[#b7c0b3]">Reward</div>
                <div className="font-mono-num text-lg font-semibold text-[#f1c12c]">
                  {missionResult.completed ? formatYer(missionResult.earnedYer) : '0 YER'}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="flex flex-1 items-center justify-center gap-2 rounded-md bg-[#d9aa4e] px-5 py-2.5 text-sm font-bold text-[#121814] hover:bg-[#e7be68]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Drive Again</span>
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="rounded-md border border-white/20 px-4 py-2.5 text-sm font-semibold hover:bg-white/5"
              >
                Title
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="font-display text-3xl font-bold tracking-wide">
              Paused · <span className="font-arabic text-[#f1cb73]">إيقاف مؤقت</span>
            </h2>
            <p className="mt-1 text-xs text-[#c7cec2]">
              Switch gameplay mode, customize your vehicle, or resume exploring Ibb.
            </p>

            {/* All 9 real gameplay modes */}
            <div className="mt-4">
              <div className="mb-2 text-xs font-semibold text-[#cfd4cb]">Gameplay Mode</div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {GAME_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMode(m.id)}
                    className={`rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
                      currentMode === m.id
                        ? 'border-[#d9aa4e] bg-[#d9aa4e]/20 text-[#f6d983]'
                        : 'border-white/10 bg-[#1a261e] text-[#e5e2d8] hover:bg-[#233228]'
                    }`}
                  >
                    <div className="font-semibold">{m.name}</div>
                    <div className="font-arabic text-[10px] text-[#c7c0ae]">{m.arabicName}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onResume}
                className="flex flex-1 items-center justify-center gap-2 rounded-md bg-[#d9aa4e] px-5 py-2.5 text-sm font-bold text-[#121814] hover:bg-[#e7be68]"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={onOpenGarage}
                className="flex items-center gap-1.5 rounded-md border border-white/20 px-3.5 py-2.5 text-sm font-semibold hover:bg-white/5"
              >
                <Car className="h-4 w-4 text-[#d9aa4e]" />
                <span>Garage</span>
              </button>
              <button
                type="button"
                onClick={onOpenMissions}
                className="flex items-center gap-1.5 rounded-md border border-white/20 px-3.5 py-2.5 text-sm font-semibold hover:bg-white/5"
              >
                <Flag className="h-4 w-4 text-[#d9aa4e]" />
                <span>Missions</span>
              </button>
              <button
                type="button"
                onClick={onOpenReconstruction}
                className="flex items-center gap-1.5 rounded-md border border-white/20 px-3.5 py-2.5 text-sm font-semibold hover:bg-white/5"
              >
                <Building2 className="h-4 w-4 text-[#d9aa4e]" />
                <span>Buildings</span>
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="flex items-center gap-1.5 rounded-md border border-white/20 px-3.5 py-2.5 text-sm font-semibold hover:bg-white/5"
              >
                <Settings className="h-4 w-4 text-[#d9aa4e]" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="flex items-center gap-1.5 rounded-md border border-white/20 px-3.5 py-2.5 text-sm font-semibold hover:bg-white/5"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="rounded-md border border-white/20 px-3.5 py-2.5 text-sm font-semibold hover:bg-white/5"
              >
                Title
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
