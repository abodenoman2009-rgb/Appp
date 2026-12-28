import { X } from 'lucide-react';
import { VEHICLES } from '../game/vehicles';
import type { TransmissionMode } from '../game/types';

interface GarageModalProps {
  selectedVehicleId: string;
  paintByVehicle: Record<string, string>;
  transmission: TransmissionMode;
  onSelectVehicle: (id: string, paint: string) => void;
  onSelectPaint: (vehicleId: string, hex: string) => void;
  onSetTransmission: (mode: TransmissionMode) => void;
  onClose: () => void;
}

export function GarageModal({
  selectedVehicleId,
  paintByVehicle,
  transmission,
  onSelectVehicle,
  onSelectPaint,
  onSetTransmission,
  onClose,
}: GarageModalProps) {
  const active = VEHICLES.find((v) => v.id === selectedVehicleId) ?? VEHICLES[0];
  const activePaint = paintByVehicle[active.id] ?? active.defaultColor;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ibb Garage"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#d9aa4e]/40 bg-[#141d17] text-[#f3f1ea] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-[#f6f3ea]">
              Garage · <span className="font-arabic text-[#f1cb73]">المرآب</span>
            </h2>
            <p className="text-xs text-[#c7cec2]">
              Select your Yemeni highland vehicle, exterior paint, and transmission.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close garage"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-white/5 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-12">
          {/* Vehicle list */}
          <div className="divide-y divide-white/8 border-b border-white/10 md:col-span-5 md:border-r md:border-b-0">
            {VEHICLES.map((v) => {
              const isSelected = v.id === selectedVehicleId;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelectVehicle(v.id, paintByVehicle[v.id] ?? v.defaultColor)}
                  className={`flex w-full items-center justify-between px-4 py-3 text-left transition-colors ${
                    isSelected ? 'bg-[#d9aa4e]/18 text-[#f6d983]' : 'hover:bg-white/5'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-[#f3f1ea]">{v.name}</div>
                    <div className="font-arabic text-xs text-[#c9c3b1]">{v.arabicName}</div>
                  </div>
                  <div className="text-right font-mono-num text-[11px] text-[#cfd4cb]">
                    <div>{v.maxPowerHp} HP</div>
                    <div>{v.is4WD ? '4WD' : '2WD'}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Vehicle Details */}
          <div className="flex flex-col justify-between gap-5 p-5 md:col-span-7">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-3xl font-bold text-[#f6f3ea]">
                  {active.name}
                </h3>
                <span className="font-mono-num text-xs text-[#d9aa4e]">{active.year}</span>
              </div>
              <div className="font-arabic text-base text-[#f1cb73]">{active.arabicName}</div>
              <p className="mt-2 text-sm leading-relaxed text-[#d4d8cf]">
                {active.description}
              </p>

              {/* Spec metrics */}
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Power', value: `${active.maxPowerHp} HP` },
                  { label: 'Torque', value: `${active.peakTorqueNm} Nm` },
                  { label: 'Top Speed', value: `${active.maxSpeedKmh} km/h` },
                  { label: 'Fuel Tank', value: `${active.fuelCapacityL} L` },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="rounded-lg border border-white/10 bg-[#1a261e] px-3 py-2"
                  >
                    <div className="text-[11px] text-[#b7c0b3]">{s.label}</div>
                    <div className="mt-0.5 font-mono-num text-sm font-semibold text-[#f3f1ea]">
                      {s.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Paint swatches */}
              <div className="mt-5">
                <div className="mb-2 text-xs font-semibold text-[#cfd4cb]">Exterior Paint</div>
                <div className="flex flex-wrap gap-2">
                  {active.paintOptions.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Select paint color ${hex}`}
                      onClick={() => onSelectPaint(active.id, hex)}
                      className={`h-8 w-8 rounded-full border-2 transition-transform ${
                        activePaint === hex ? 'scale-110 border-[#f6d983]' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              {/* Transmission Mode */}
              <div className="mt-5">
                <div className="mb-2 text-xs font-semibold text-[#cfd4cb]">
                  Transmission (Q/E to shift in Manual)
                </div>
                <div className="inline-flex rounded-md border border-white/15 bg-[#101812] p-1">
                  {(['auto', 'manual'] as TransmissionMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onSetTransmission(m)}
                      className={`rounded px-4 py-1.5 text-xs font-semibold transition-colors ${
                        transmission === m
                          ? 'bg-[#d9aa4e] text-[#121814]'
                          : 'text-[#d4d8cf] hover:text-white'
                      }`}
                    >
                      {m === 'auto' ? 'Automatic' : 'Manual'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md bg-[#d9aa4e] px-6 py-2.5 text-sm font-bold text-[#121814] hover:bg-[#e6bc64]"
              >
                Drive {active.name}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
