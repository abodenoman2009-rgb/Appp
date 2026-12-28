import { CheckCircle2, Clock, Flag, X } from 'lucide-react';
import { MISSIONS, formatYer } from '../game/missions';
import { getVehicleById } from '../game/vehicles';
import type { MissionDefinition } from '../game/types';

interface MissionsModalProps {
  completedMissions: string[];
  onLaunchMission: (mission: MissionDefinition) => void;
  onClose: () => void;
}

export function MissionsModal({
  completedMissions,
  onLaunchMission,
  onClose,
}: MissionsModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Missions"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#d9aa4e]/45 bg-[#141d17] p-6 text-[#f3f1ea] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-wide">
              Missions · <span className="font-arabic text-[#f1cb73]">المهام والتحديات</span>
            </h2>
            <p className="text-xs text-[#c7cec2]">
              Completed {completedMissions.length} of {MISSIONS.length} routes across Ibb Governorate.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close missions"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#1c2820] hover:bg-[#27382d]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {MISSIONS.map((m) => {
            const done = completedMissions.includes(m.id);
            const recVehicle = m.recommendedVehicleId ? getVehicleById(m.recommendedVehicleId) : null;
            return (
              <div
                key={m.id}
                className={`flex flex-col justify-between rounded-lg border p-3.5 ${
                  done
                    ? 'border-[#3e946e]/60 bg-[#182920]'
                    : 'border-white/12 bg-[#1a261e]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-[#f6f3ea]">{m.title}</div>
                      <div className="font-arabic text-xs text-[#f1cb73]">{m.arabicTitle}</div>
                    </div>
                    {done ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-[#58c48d]" />
                    ) : (
                      <Flag className="h-4 w-4 shrink-0 text-[#d9aa4e]" />
                    )}
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#cfd4cb]">
                    {m.description}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                  <div className="flex flex-col text-[10px] text-[#bfc6ba]">
                    <span className="font-mono-num font-semibold text-[#f1c12c]">
                      {formatYer(m.rewardYer)}
                    </span>
                    <span className="flex items-center gap-1 font-mono-num">
                      <Clock className="h-3 w-3" />
                      {m.timeLimitS}s · {m.waypoints.length} stops
                    </span>
                    {recVehicle && (
                      <span className="truncate text-[#9fb0a4]">{recVehicle.name}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onLaunchMission(m)}
                    className="rounded-md bg-[#d9aa4e] px-3 py-1.5 text-xs font-bold text-[#121814] hover:bg-[#e7be68]"
                  >
                    {done ? 'Replay' : 'Drive'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
