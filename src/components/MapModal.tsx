import { MapPin, X } from 'lucide-react';
import { DISTRICTS, ROADS } from '../game/mapData';
import type { DistrictInfo, HudSnapshot } from '../game/types';

interface MapModalProps {
  hud: HudSnapshot;
  onTeleport: (district: DistrictInfo) => void;
  onClose: () => void;
}

export function MapModal({ hud, onTeleport, onClose }: MapModalProps) {
  const size = 560;
  const extent = 680;
  const toSvg = (x: number, z: number) => ({
    x: (x / (extent * 2)) * size + size / 2,
    y: (z / (extent * 2)) * size + size / 2,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ibb Governorate Map"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#d9aa4e]/40 bg-[#141d17] text-[#f3f1ea] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide">
              Ibb Governorate Map · <span className="font-arabic text-[#f1cb73]">خريطة إب</span>
            </h2>
            <p className="text-xs text-[#c7cec2]">
              Select any district to travel instantly across real-world anchored roads.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-white/5 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-12">
          {/* Interactive SVG Map */}
          <div className="flex items-center justify-center bg-[#0f1712] p-4 md:col-span-7">
            <svg
              viewBox={`0 0 ${size} ${size}`}
              className="h-auto w-full max-w-[460px] rounded-lg border border-white/10 bg-[#18241c]"
            >
              {/* Subtle highland elevation rings */}
              <circle cx={size / 2} cy={size / 2} r={115} fill="#213126" opacity="0.7" />
              <circle cx={size / 2 + 120} cy={size / 2 - 20} r={95} fill="#27402c" opacity="0.6" />
              <circle cx={size / 2 - 140} cy={size / 2 + 150} r={80} fill="#26382b" opacity="0.6" />

              {ROADS.map((road) => {
                const pts = road.points
                  .map((p) => {
                    const s = toSvg(p.x, p.z);
                    return `${s.x.toFixed(1)},${s.y.toFixed(1)}`;
                  })
                  .join(' ');
                const stroke =
                  road.surface === 'gravel'
                    ? '#ab8d5d'
                    : road.surface === 'mud'
                      ? '#805d3f'
                      : '#e3ded0';
                const sw = road.id === 'taiz_street' || road.id === 'ring_road' ? 4.4 : 2.8;
                return road.isLoop ? (
                  <polygon key={road.id} points={pts} fill="none" stroke={stroke} strokeWidth={sw} />
                ) : (
                  <polyline key={road.id} points={pts} fill="none" stroke={stroke} strokeWidth={sw} />
                );
              })}

              {DISTRICTS.map((d) => {
                const pt = toSvg(d.center.x, d.center.z);
                const isHere = hud.district.id === d.id;
                return (
                  <g
                    key={d.id}
                    className="cursor-pointer"
                    onClick={() => onTeleport(d)}
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHere ? 8 : 5.5}
                      fill={isHere ? '#d9aa4e' : '#3a8c67'}
                      stroke="#111"
                      strokeWidth="1.5"
                    />
                    <text
                      x={pt.x}
                      y={pt.y - 10}
                      textAnchor="middle"
                      fill="#f3f1ea"
                      fontSize="10.5"
                      fontWeight="600"
                    >
                      {d.name}
                    </text>
                  </g>
                );
              })}

              {/* Player live position */}
              {(() => {
                const p = toSvg(hud.x, hud.z);
                return (
                  <g transform={`translate(${p.x}, ${p.y}) rotate(${(-hud.yaw * 180) / Math.PI})`}>
                    <polygon points="0,-9 6,7 0,3.5 -6,7" fill="#f1c12c" stroke="#000" strokeWidth="1.2" />
                  </g>
                );
              })()}
            </svg>
          </div>

          {/* District Quick Travel List */}
          <div className="divide-y divide-white/8 overflow-y-auto md:col-span-5">
            {DISTRICTS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onTeleport(d)}
                className="flex w-full items-start justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-white/5"
              >
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[#f3f1ea]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#d9aa4e]" />
                    <span>{d.name}</span>
                  </div>
                  <div className="font-arabic text-xs text-[#f1cb73]">{d.arabicName}</div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#c0c8bc]">{d.description}</p>
                </div>
                <span className="shrink-0 font-mono-num text-[11px] text-[#d9aa4e]">
                  {d.realElevationM} m
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
