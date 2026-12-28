import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  MapPin,
  RotateCcw,
  Save,
  Upload,
  X,
} from 'lucide-react';
import {
  SAMPLE_OSM_GEOJSON,
  analyzeBuildingVerification,
  exportReconstructionManifest,
  importOsmGeoJson,
} from '../game/buildingRegistry';
import type {
  BuildingRoofType,
  BuildingStyle,
  ReconstructedBuilding,
  VerificationStatus,
} from '../game/buildingTypes';
import { DISTRICTS } from '../game/mapData';
import type { DistrictId } from '../game/types';

interface ReconstructionModalProps {
  buildings: ReconstructedBuilding[];
  onUpdateBuilding: (updated: ReconstructedBuilding) => void;
  onImportBuildings: (imported: ReconstructedBuilding[]) => void;
  onResetCatalog: () => void;
  onTeleportToBuilding: (b: ReconstructedBuilding) => void;
  onClose: () => void;
}

type TabId = 'survey' | 'import' | 'verify';

const STYLE_OPTIONS: Array<{ id: BuildingStyle; label: string }> = [
  { id: 'yemeni_tower_dark', label: 'Basalt Stone Tower' },
  { id: 'yemeni_tower_warm', label: 'Warm Stone Tower' },
  { id: 'old_stone_white', label: 'Old City White Plaster' },
  { id: 'modern_concrete', label: 'Modern Concrete' },
  { id: 'commercial_glass', label: 'Commercial Glass' },
  { id: 'hotel', label: 'Hotel Tower' },
  { id: 'hospital', label: 'Hospital Campus' },
  { id: 'school', label: 'University / School' },
  { id: 'government', label: 'Government Complex' },
  { id: 'market_arcade', label: 'Market Arcade' },
];

const ROOF_OPTIONS: Array<{ id: BuildingRoofType; label: string }> = [
  { id: 'flat_parapet', label: 'Flat Parapet' },
  { id: 'stairwell_tower', label: 'Stairwell Tower' },
  { id: 'terraced', label: 'Terraced' },
  { id: 'corrugated_market', label: 'Corrugated Market' },
];

export function ReconstructionModal({
  buildings,
  onUpdateBuilding,
  onImportBuildings,
  onResetCatalog,
  onTeleportToBuilding,
  onClose,
}: ReconstructionModalProps) {
  const [tab, setTab] = useState<TabId>('survey');
  const [districtFilter, setDistrictFilter] = useState<DistrictId | 'all'>('taiz_street');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(
    buildings.find((b) => b.id === 'lm_al_manar_hotel')?.id ?? buildings[0]?.id ?? '',
  );
  const [editDraft, setEditDraft] = useState<ReconstructedBuilding | null>(() => {
    const found = buildings.find((b) => b.id === 'lm_al_manar_hotel') ?? buildings[0];
    return found ? { ...found } : null;
  });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [geoJsonText, setGeoJsonText] = useState(SAMPLE_OSM_GEOJSON);
  const [importReport, setImportReport] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return buildings.filter((b) => {
      if (districtFilter !== 'all' && b.districtId !== districtFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.arabicName.includes(q) ||
        b.id.toLowerCase().includes(q)
      );
    });
  }, [buildings, districtFilter, search]);

  const audit = useMemo(() => analyzeBuildingVerification(buildings), [buildings]);

  const selectBuilding = (b: ReconstructedBuilding) => {
    setSelectedId(b.id);
    setEditDraft({ ...b });
    setStatusMsg(null);
  };

  const handleSaveEdit = () => {
    if (!editDraft) return;
    const floorH = editDraft.style === 'commercial_glass' || editDraft.style === 'hotel' ? 3.6 : 3.3;
    const updated: ReconstructedBuilding = {
      ...editDraft,
      heightM: Number((editDraft.floors * floorH).toFixed(1)),
      source: editDraft.source === 'osm_geojson' ? 'osm_geojson' : 'manual_override',
    };
    onUpdateBuilding(updated);
    setEditDraft(updated);
    setStatusMsg(`Updated "${updated.name}" live in 3D scene and saved locally.`);
  };

  const handleImportGeoJson = () => {
    const res = importOsmGeoJson(geoJsonText);
    if (res.buildings.length === 0) {
      setImportReport(res.warnings.join(' ') || 'No valid building polygons found.');
      return;
    }
    onImportBuildings(res.buildings);
    setImportReport(
      `Imported ${res.buildings.length} georeferenced building footprint(s) into Ibb (skipped ${res.skipped}).`,
    );
    const first = res.buildings[0];
    setSelectedId(first.id);
    setEditDraft({ ...first });
  };

  const handleExportManifest = () => {
    const json = exportReconstructionManifest(buildings);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ibb_building_reconstruction_manifest.json';
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg(`Exported ${buildings.length} georeferenced buildings (Three.js + UE5 transforms).`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setGeoJsonText(String(reader.result ?? ''));
      setImportReport(`Loaded "${file.name}". Click Import Footprints to extrude in 3D.`);
    };
    reader.readAsText(file);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Building Reconstruction System"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-3 md:p-6"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#d9aa4e]/45 bg-[#141d17] text-[#f3f1ea] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-2xl font-bold tracking-wide md:text-3xl">
              <Building2 className="h-6 w-6 text-[#d9aa4e]" />
              <span>Building Reconstruction</span>
              <span className="font-arabic text-xl text-[#f1cb73]">إعادة بناء إب</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#c7cec2]">
              {buildings.length} georeferenced buildings across 10 Ibb districts · Real footprint extrusion &amp; OSM/GeoJSON pipeline.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reconstruction panel"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/15 bg-[#1c2820] hover:bg-[#27382d]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-white/10 bg-[#101813] px-5 py-2.5">
          {([
            ['survey', 'Survey & Edit'],
            ['import', 'Import OSM / GeoJSON'],
            ['verify', `Verify & Export (${audit.diffs.length})`],
          ] as Array<[TabId, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === id
                  ? 'border-[#d9aa4e] bg-[#d9aa4e]/20 text-[#f6d983]'
                  : 'border-white/12 bg-[#1a261e] text-[#d5d8cf] hover:bg-[#233228]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'survey' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              {/* Left list */}
              <div className="flex flex-col gap-2 md:col-span-5">
                <div className="flex gap-2">
                  <select
                    aria-label="Filter by district"
                    value={districtFilter}
                    onChange={(e) => setDistrictFilter(e.target.value as DistrictId | 'all')}
                    className="w-1/2 rounded-md border border-white/15 bg-[#1a261e] px-2 py-1.5 text-xs text-[#f3f1ea]"
                  >
                    <option value="all">All Districts ({buildings.length})</option>
                    {DISTRICTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search building..."
                    className="w-1/2 rounded-md border border-white/15 bg-[#1a261e] px-2.5 py-1.5 text-xs text-[#f3f1ea] placeholder-[#8e988c]"
                  />
                </div>
                <div className="max-h-[380px] space-y-1.5 overflow-y-auto pr-1">
                  {filtered.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => selectBuilding(b)}
                      className={`w-full rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                        selectedId === b.id
                          ? 'border-[#d9aa4e] bg-[#d9aa4e]/18'
                          : 'border-white/10 bg-[#18231c] hover:bg-[#223027]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-[#f3f1ea]">{b.name}</span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            b.verificationStatus === 'verified'
                              ? 'bg-[#2a6b48] text-[#dff7e8]'
                              : b.verificationStatus === 'needs_review'
                                ? 'bg-[#8a5e1e] text-[#fff0cc]'
                                : 'bg-white/10 text-[#cfd4cb]'
                          }`}
                        >
                          {b.verificationStatus === 'needs_review' ? 'review' : b.verificationStatus}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#bfc6ba]">
                        <span className="font-arabic text-[#f1cb73]">{b.arabicName}</span>
                        <span className="font-mono-num">
                          {b.floors}F · {b.heightM}m · {b.shape}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Right editor */}
              <div className="rounded-lg border border-white/12 bg-[#18231c] p-4 md:col-span-7">
                {editDraft ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-2">
                      <div>
                        <div className="text-base font-bold text-[#f6f3ea]">{editDraft.name}</div>
                        <div className="font-mono-num text-[11px] text-[#b9c2b5]">
                          {editDraft.lat.toFixed(5)}°N, {editDraft.lon.toFixed(5)}°E · ({editDraft.x}m, {editDraft.z}m)
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onTeleportToBuilding(editDraft)}
                        className="flex items-center gap-1.5 rounded-md border border-[#d9aa4e]/50 bg-[#d9aa4e]/15 px-3 py-1.5 text-xs font-semibold text-[#f6d983] hover:bg-[#d9aa4e]/25"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        Drive Here
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <label className="block">
                        <span className="mb-1 block text-[#bfc6ba]">Floors</span>
                        <input
                          type="number"
                          min={1}
                          max={16}
                          value={editDraft.floors}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              floors: Math.max(1, Math.min(16, Number(e.target.value) || 1)),
                            })
                          }
                          className="w-full rounded border border-white/15 bg-[#121a15] px-2.5 py-1.5 text-[#f3f1ea]"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[#bfc6ba]">Orientation (deg)</span>
                        <input
                          type="number"
                          min={-180}
                          max={180}
                          value={Math.round((editDraft.orientationRad * 180) / Math.PI)}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              orientationRad: ((Number(e.target.value) || 0) * Math.PI) / 180,
                            })
                          }
                          className="w-full rounded border border-white/15 bg-[#121a15] px-2.5 py-1.5 text-[#f3f1ea]"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[#bfc6ba]">Architectural Style</span>
                        <select
                          value={editDraft.style}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, style: e.target.value as BuildingStyle })
                          }
                          className="w-full rounded border border-white/15 bg-[#121a15] px-2 py-1.5 text-[#f3f1ea]"
                        >
                          {STYLE_OPTIONS.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[#bfc6ba]">Roof Type</span>
                        <select
                          value={editDraft.roofType}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, roofType: e.target.value as BuildingRoofType })
                          }
                          className="w-full rounded border border-white/15 bg-[#121a15] px-2 py-1.5 text-[#f3f1ea]"
                        >
                          {ROOF_OPTIONS.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[#bfc6ba]">Arabic Shop Sign</span>
                        <input
                          type="text"
                          value={editDraft.shopSignArabic ?? ''}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, shopSignArabic: e.target.value || undefined })
                          }
                          placeholder="e.g. صيدلية الشفاء"
                          className="w-full rounded border border-white/15 bg-[#121a15] px-2.5 py-1.5 font-arabic text-[#f3f1ea]"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[#bfc6ba]">Reference Status</span>
                        <select
                          value={editDraft.verificationStatus}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              verificationStatus: e.target.value as VerificationStatus,
                            })
                          }
                          className="w-full rounded border border-white/15 bg-[#121a15] px-2 py-1.5 text-[#f3f1ea]"
                        >
                          <option value="verified">Verified (reference checked)</option>
                          <option value="estimated">Estimated</option>
                          <option value="needs_review">Needs Review</option>
                        </select>
                      </label>
                    </div>

                    <div className="flex flex-wrap gap-3 pt-1 text-xs text-[#d5d8cf]">
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={editDraft.hasGroundShops}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, hasGroundShops: e.target.checked })
                          }
                          className="accent-[#d9aa4e]"
                        />
                        Ground Shops
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={editDraft.hasStairTower}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, hasStairTower: e.target.checked })
                          }
                          className="accent-[#d9aa4e]"
                        />
                        Stair Tower
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={editDraft.hasSolarPanel}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, hasSolarPanel: e.target.checked })
                          }
                          className="accent-[#d9aa4e]"
                        />
                        Solar Panels
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={editDraft.hasWaterTank}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, hasWaterTank: e.target.checked })
                          }
                          className="accent-[#d9aa4e]"
                        />
                        Water Tank
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                      <button
                        type="button"
                        onClick={onResetCatalog}
                        className="flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-1.5 text-xs text-[#cfd4cb] hover:bg-white/5"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset Defaults
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveEdit}
                        className="flex items-center gap-1.5 rounded-md bg-[#d9aa4e] px-4 py-2 text-xs font-bold text-[#121814] hover:bg-[#e7be68]"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Apply Live in 3D
                      </button>
                    </div>

                    {statusMsg && (
                      <div className="font-mono-num text-[11px] text-[#7ed69f]">{statusMsg}</div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-[#bfc6ba]">Select a building from the list to inspect or edit.</div>
                )}
              </div>
            </div>
          )}

          {tab === 'import' && (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-[#cfd4cb]">
                Import permitted <strong>OpenStreetMap / GeoJSON</strong> Polygon or MultiPolygon building footprints (anchored to Ibb origin 13.9667°N, 44.1833°E).
                The pipeline converts coordinates to meters, extrudes actual building outlines via Three.js <code className="text-[#f1cb73]">ExtrudeGeometry</code>, attaches sloped stone foundations, and flags them for street-level verification.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-white/20 bg-[#1a261e] px-3 py-1.5 text-xs font-semibold hover:bg-[#233228]">
                  <Upload className="h-3.5 w-3.5 text-[#d9aa4e]" />
                  Upload .geojson / .json
                  <input type="file" accept=".geojson,.json" onChange={handleFileUpload} className="hidden" />
                </label>
                <button
                  type="button"
                  onClick={() => setGeoJsonText(SAMPLE_OSM_GEOJSON)}
                  className="rounded-md border border-white/15 px-3 py-1.5 text-xs text-[#cfd4cb] hover:bg-white/5"
                >
                  Load Taiz St Sample
                </button>
                <button
                  type="button"
                  onClick={handleImportGeoJson}
                  className="ml-auto rounded-md bg-[#d9aa4e] px-4 py-1.5 text-xs font-bold text-[#121814] hover:bg-[#e7be68]"
                >
                  Import &amp; Extrude into Ibb
                </button>
              </div>
              <textarea
                value={geoJsonText}
                onChange={(e) => setGeoJsonText(e.target.value)}
                rows={12}
                aria-label="GeoJSON building footprints input"
                className="w-full rounded-lg border border-white/15 bg-[#0e1511] p-3 font-mono-num text-[11px] text-[#dfe5dc]"
              />
              {importReport && (
                <div className="rounded-md border border-[#3e946e]/50 bg-[#172820] px-3 py-2 text-xs text-[#8fe0ac]">
                  {importReport}
                </div>
              )}
            </div>
          )}

          {tab === 'verify' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/12 bg-[#1a261e] p-3">
                <div className="text-xs text-[#cfd4cb]">
                  <strong>Reference Licensing:</strong> Google Maps &amp; Google Earth are strictly visual reference tools only. No proprietary meshes or satellite tiles are scraped or redistributed.
                </div>
                <button
                  type="button"
                  onClick={handleExportManifest}
                  className="flex shrink-0 items-center gap-1.5 rounded-md bg-[#d9aa4e] px-3.5 py-2 text-xs font-bold text-[#121814] hover:bg-[#e7be68]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export UE5 / JSON Manifest
                </button>
              </div>

              {/* Per-district coverage table */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
                {audit.byDistrict.map((d) => {
                  const info = DISTRICTS.find((x) => x.id === d.districtId);
                  return (
                    <div key={d.districtId} className="rounded-md border border-white/10 bg-[#18231c] p-2.5 text-[11px]">
                      <div className="font-semibold text-[#f3f1ea]">{info?.name ?? d.districtId}</div>
                      <div className="mt-1 font-mono-num text-[#d9aa4e]">{d.total} buildings</div>
                      <div className="font-mono-num text-[10px] text-[#9fb0a4]">
                        {d.verified} ver · {d.estimated} est · {d.osmImported} osm
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* QA Diff List */}
              <div>
                <div className="mb-2 text-xs font-semibold text-[#d9aa4e]">
                  Reference Comparison &amp; Terrain QA Notes ({audit.diffs.length})
                </div>
                <div className="max-h-[220px] space-y-1.5 overflow-y-auto pr-1">
                  {audit.diffs.slice(0, 40).map((diff, i) => (
                    <div
                      key={`${diff.buildingId}_${i}`}
                      className="flex items-start gap-2 rounded border border-white/10 bg-[#18231c] px-3 py-2 text-[11px]"
                    >
                      {diff.severity === 'error' ? (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#e06354]" />
                      ) : diff.severity === 'warning' ? (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f1c12c]" />
                      ) : (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5fb48a]" />
                      )}
                      <div>
                        <span className="font-semibold text-[#f3f1ea]">{diff.buildingName}</span>
                        <span className="mx-1.5 text-[#7c887e]">·</span>
                        <span className="text-[#cfd4cb]">{diff.message}</span>
                      </div>
                    </div>
                  ))}
                  {audit.diffs.length === 0 && (
                    <div className="rounded border border-[#3e946e]/40 bg-[#16271f] p-3 text-xs text-[#8fe0ac]">
                      Zero road-overlap or unverified footprint issues detected across Ibb.
                    </div>
                  )}
                </div>
              </div>
              {statusMsg && (
                <div className="font-mono-num text-[11px] text-[#7ed69f]">{statusMsg}</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
