import { Car, Compass, Play } from 'lucide-react';
import type { GameModeId } from '../game/types';
import { GAME_MODES } from '../game/missions';
import { getVehicleById } from '../game/vehicles';

interface TitleScreenProps {
  selectedVehicleId: string;
  selectedMode: GameModeId;
  onStart: () => void;
  onOpenGarage: () => void;
  onSelectMode: (mode: GameModeId) => void;
}

export function TitleScreen({
  selectedVehicleId,
  selectedMode,
  onStart,
  onOpenGarage,
  onSelectMode,
}: TitleScreenProps) {
  const vehicle = getVehicleById(selectedVehicleId);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10">
      {/* Soft top-left edge scrim for crisp readability without covering the 3D scene */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-56"
        style={{
          background:
            'linear-gradient(to bottom, rgba(12,18,14,0.68) 0%, rgba(12,18,14,0.22) 60%, rgba(12,18,14,0) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44"
        style={{
          background:
            'linear-gradient(to top, rgba(12,18,14,0.78) 0%, rgba(12,18,14,0.28) 60%, rgba(12,18,14,0) 100%)',
        }}
      />

      {/* Asymmetric Top-Left Crest Lockup over calm sky negative space */}
      <div className="relative z-10 max-w-xl">
        <div className="flex items-center gap-3">
          <svg
            viewBox="0 0 56 56"
            width="52"
            height="52"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="3"
              y="3"
              width="50"
              height="50"
              rx="10"
              fill="#14221b"
              stroke="#d9aa4e"
              strokeWidth="2.5"
            />
            {/* Yemeni mountain arch + Qamariya motif */}
            <path
              d="M12 40 L21 25 L28 33 L36 20 L44 40 Z"
              fill="#2a7354"
              stroke="#f3f1ea"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M16 22 A12 12 0 0 1 40 22"
              fill="none"
              stroke="#d9aa4e"
              strokeWidth="2.2"
            />
            <path
              d="M10 42 H46"
              stroke="#d9aa4e"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
          <div>
            <h1 className="font-display hud-text-shadow text-5xl font-bold leading-none tracking-tight text-[#f6f3ea] md:text-6xl">
              IBB CITY DRIVE
            </h1>
            <div className="mt-1 flex items-center gap-2 text-sm text-[#e6dfc9] hud-text-shadow">
              <span className="font-arabic font-semibold text-[#f1cb73]">إب · اللواء الأخضر</span>
              <span aria-hidden="true">·</span>
              <span>Yemen Highland Driving Simulator</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Cluster (<= 3 primary actions, zero clutter) */}
      <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="pointer-events-auto flex flex-col gap-3">
          {/* Compact mode selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            {GAME_MODES.slice(0, 5).map((m) => {
              const active = selectedMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMode(m.id)}
                  className={`whitespace-nowrap px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#d9aa4e] text-[#121814]'
                      : 'bg-[#121a15]/80 text-[#e8e3d6] hover:bg-[#1e2c23]'
                  } rounded-md border border-white/15`}
                >
                  {m.name}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="flex items-center gap-2.5 rounded-md bg-[#d9aa4e] px-7 py-3 text-base font-bold text-[#121814] shadow-lg transition-colors hover:bg-[#e8be66] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6f3ea]"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>Start Driving</span>
            </button>
            <button
              type="button"
              onClick={onOpenGarage}
              className="flex items-center gap-2 rounded-md border border-white/25 bg-[#121a15]/85 px-5 py-3 text-sm font-semibold text-[#f3f1ea] transition-colors hover:bg-[#1d2b22]"
            >
              <Car className="h-4 w-4 text-[#d9aa4e]" />
              <span className="whitespace-nowrap">{vehicle.name}</span>
            </button>
          </div>
        </div>

        {/* Quiet flat borderless control hint along bottom safe margin */}
        <div className="hud-text-shadow flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#e6e1d4]/90">
          <Compass className="h-3.5 w-3.5 text-[#d9aa4e]" aria-hidden="true" />
          <span>WASD / Arrows Drive</span>
          <span aria-hidden="true">·</span>
          <span>Space Handbrake</span>
          <span aria-hidden="true">·</span>
          <span>C Camera</span>
          <span aria-hidden="true">·</span>
          <span>L Lights</span>
          <span aria-hidden="true">·</span>
          <span>H Horn</span>
          <span aria-hidden="true">·</span>
          <span>G Garage</span>
        </div>
      </div>
    </div>
  );
}
