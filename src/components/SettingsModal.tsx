import { Gamepad2, HardDriveDownload, Save, Volume2, X } from 'lucide-react';
import type { AppSettings, GraphicsQuality } from '../game/types';

interface SettingsModalProps {
  settings: AppSettings;
  savedAt?: string;
  saveStatus: string | null;
  onChange: (next: AppSettings) => void;
  onSaveGame: () => void;
  onLoadGame: () => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: Array<{ id: GraphicsQuality; label: string; hint: string }> = [
  { id: 'low', label: 'Low', hint: '1x scale, no shadows' },
  { id: 'medium', label: 'Medium', hint: 'Balanced 1.5x, shadows' },
  { id: 'high', label: 'High', hint: 'Full resolution & shadows' },
];

const DENSITY_OPTIONS: Array<{ id: AppSettings['trafficDensity']; label: string }> = [
  { id: 'low', label: 'Light' },
  { id: 'normal', label: 'Normal' },
  { id: 'dense', label: 'Rush Hour' },
];

const CONTROLS = [
  ['W / S · ↑ / ↓', 'Throttle / Brake & Reverse'],
  ['A / D · ← / →', 'Steer Left / Right'],
  ['Space', 'Handbrake / Drift'],
  ['E / Q', 'Shift Up / Down (Manual)'],
  ['Left Shift', 'Clutch Pedal (Manual)'],
  ['C / L / H', 'Camera / Headlights / Horn'],
  ['Z / X / O', 'Left / Right Signal / Doors'],
  ['G / V / R', 'Garage / Map / Reset on Road'],
  ['Gamepad', 'Left Stick Steer · RT/LT Gas/Brake · LB/RB Shift · A Handbrake'],
];

export function SettingsModal({
  settings,
  savedAt,
  saveStatus,
  onChange,
  onSaveGame,
  onLoadGame,
  onClose,
}: SettingsModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[#d9aa4e]/45 bg-[#141d17] p-6 text-[#f3f1ea] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-wide">
              Settings · <span className="font-arabic text-[#f1cb73]">الإعدادات</span>
            </h2>
            <p className="text-xs text-[#c7cec2]">
              Graphics, audio, traffic density, controls, and local save slots.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#1c2820] hover:bg-[#27382d]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Graphics Quality */}
        <div className="mt-4">
          <div className="mb-1.5 text-xs font-semibold text-[#d9aa4e]">Graphics Quality</div>
          <div className="grid grid-cols-3 gap-2">
            {QUALITY_OPTIONS.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => onChange({ ...settings, graphicsQuality: q.id })}
                className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                  settings.graphicsQuality === q.id
                    ? 'border-[#d9aa4e] bg-[#d9aa4e]/20 text-[#f6d983]'
                    : 'border-white/12 bg-[#1a261e] text-[#e5e2d8] hover:bg-[#233228]'
                }`}
              >
                <div className="font-bold">{q.label}</div>
                <div className="text-[10px] text-[#bfc6ba]">{q.hint}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Audio Volume */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[#d9aa4e]">
              <Volume2 className="h-3.5 w-3.5" />
              Master Volume
            </span>
            <span className="font-mono-num text-[#f3f1ea]">
              {Math.round(settings.volume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(settings.volume * 100)}
            onChange={(e) => onChange({ ...settings, volume: Number(e.target.value) / 100 })}
            aria-label="Master audio volume"
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#d9aa4e]"
          />
        </div>

        {/* Traffic Density & Camera Shake */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 text-xs font-semibold text-[#d9aa4e]">Traffic Density</div>
            <div className="grid grid-cols-3 gap-1.5">
              {DENSITY_OPTIONS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onChange({ ...settings, trafficDensity: d.id })}
                  className={`rounded-md border px-2 py-2 text-xs font-semibold ${
                    settings.trafficDensity === d.id
                      ? 'border-[#d9aa4e] bg-[#d9aa4e]/20 text-[#f6d983]'
                      : 'border-white/12 bg-[#1a261e] text-[#e5e2d8] hover:bg-[#233228]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-semibold text-[#d9aa4e]">Camera Feedback</div>
            <button
              type="button"
              onClick={() => onChange({ ...settings, cameraShake: !settings.cameraShake })}
              className={`w-full rounded-md border px-3 py-2 text-xs font-semibold ${
                settings.cameraShake
                  ? 'border-[#d9aa4e] bg-[#d9aa4e]/20 text-[#f6d983]'
                  : 'border-white/12 bg-[#1a261e] text-[#bfc6ba]'
              }`}
            >
              Impact Shake: {settings.cameraShake ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Manual Save / Load Game */}
        <div className="mt-5 rounded-lg border border-white/12 bg-[#1a261e] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#f3f1ea]">Local Save Data</div>
              <div className="text-[11px] text-[#bfc6ba]">
                {savedAt
                  ? `Last saved: ${new Date(savedAt).toLocaleString()}`
                  : 'Saved automatically in browser storage.'}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onSaveGame}
                className="flex items-center gap-1.5 rounded-md bg-[#d9aa4e] px-3 py-1.5 text-xs font-bold text-[#121814] hover:bg-[#e7be68]"
              >
                <Save className="h-3.5 w-3.5" />
                Save Game
              </button>
              <button
                type="button"
                onClick={onLoadGame}
                className="flex items-center gap-1.5 rounded-md border border-white/20 px-3 py-1.5 text-xs font-semibold hover:bg-white/5"
              >
                <HardDriveDownload className="h-3.5 w-3.5" />
                Load Game
              </button>
            </div>
          </div>
          {saveStatus && (
            <div className="mt-2 font-mono-num text-[11px] text-[#7ed69f]">{saveStatus}</div>
          )}
        </div>

        {/* Controls & Gamepad Reference */}
        <div className="mt-5">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#d9aa4e]">
            <Gamepad2 className="h-3.5 w-3.5" />
            Controls &amp; Gamepad
          </div>
          <div className="grid grid-cols-1 gap-1 text-[11px]">
            {CONTROLS.map(([key, desc]) => (
              <div
                key={key}
                className="flex items-center justify-between gap-3 rounded bg-[#18231c] px-2.5 py-1.5"
              >
                <span className="font-mono-num font-semibold text-[#f1cb73]">{key}</span>
                <span className="text-right text-[#d5d8cf]">{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
