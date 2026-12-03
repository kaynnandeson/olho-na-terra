"use client";

import React, { useState } from "react";
import {
  Archive,
  Droplets,
  Edit3,
  Fence,
  Maximize2,
  Plus,
  Scissors,
  ShieldAlert,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  calculatePropertyArea,
  calculateSectorAreaHa,
  formatDateBr,
  todayIso,
} from "@/lib/domain-rules";
import type { Sector, SoilState, WaterLevelStatus, WaterSource, WaterSourceType } from "@/types/domain";

const SOIL_FILL: Record<SoilState, string> = {
  "Mata Nativa": "#146c38",
  "Desmatada/Limpa": "#5d6d3b",
  Gradeada: "#7a5e41",
  Plantada: "#557d1f",
  "Pós-colheita": "#8b6d28",
};

export function Map2DView() {
  const {
    state,
    can,
    notify,
    saveProperty,
    addSector,
    splitSector,
    deleteOrArchiveSector,
    upsertWaterSource,
    deleteWaterSource,
    addFenceRecord,
  } = useApp();

  const activeSectors = state.sectors.filter((s) => !s.archived);
  const activeAnimals = state.animals.filter((a) => !a.archived);

  const [zoom, setZoom] = useState(1);
  const [selectedSectorId, setSelectedSectorId] = useState<string>(activeSectors[0]?.id ?? "");
  const [markWaterMode, setMarkWaterMode] = useState(false);

  // Modals
  const [propModalOpen, setPropModalOpen] = useState(false);
  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [addSectorModalOpen, setAddSectorModalOpen] = useState(false);
  const [waterModalOpen, setWaterModalOpen] = useState(false);
  const [fenceModalOpen, setFenceModalOpen] = useState(false);
  const [deleteSectorTarget, setDeleteSectorTarget] = useState<Sector | null>(null);

  // Property form state
  const [propForm, setPropForm] = useState({
    nome: state.property?.nome ?? "",
    municipio: state.property?.municipio ?? "",
    uf: state.property?.uf ?? "CE",
    matriculaCar: state.property?.matriculaCar ?? "",
    responsavel: state.property?.responsavel ?? "",
    frenteM: String(state.property?.frenteM ?? 480),
    fundoM: String(state.property?.fundoM ?? 500),
    lateralEsquerdaM: String(state.property?.lateralEsquerdaM ?? 485),
    lateralDireitaM: String(state.property?.lateralDireitaM ?? 486),
  });

  // Split form state
  const [splitDir, setSplitDir] = useState<"vertical" | "horizontal">("vertical");
  const [splitNameA, setSplitNameA] = useState("");
  const [splitNameB, setSplitNameB] = useState("");
  const [newSectorName, setNewSectorName] = useState("");

  // Water form state
  const [editingWater, setEditingWater] = useState<Partial<WaterSource> | null>(null);

  // Fence form state
  const [fenceForm, setFenceForm] = useState({
    label: "",
    sectorId: activeSectors[0]?.id ?? "",
    year: String(new Date().getFullYear()),
    material: "Arame Farpado",
    condition: "Bom" as "Bom" | "Atenção" | "Crítico",
    lastMaintenanceDate: todayIso(),
    observation: "",
  });

  const selectedSector =
    activeSectors.find((s) => s.id === selectedSectorId) ?? activeSectors[0] ?? null;

  const propArea = state.property
    ? calculatePropertyArea(
        state.property.frenteM,
        state.property.fundoM,
        state.property.lateralEsquerdaM,
        state.property.lateralDireitaM
      )
    : { areaM2: 0, hectares: 0 };

  // Compute metric axis dimensions
  const widthM = state.property
    ? Math.round((state.property.frenteM + state.property.fundoM) / 2)
    : 500;
  const heightM = state.property
    ? Math.round((state.property.lateralEsquerdaM + state.property.lateralDireitaM) / 2)
    : 500;

  const svgViewW = 760;
  const svgViewH = 440;
  const padLeft = 56;
  const padTop = 28;
  const mapW = 650;
  const mapH = 365;

  // Build 100m grid ticks (RF-24)
  const xTicks: number[] = [];
  for (let m = 0; m <= widthM; m += 100) xTicks.push(m);
  if (xTicks[xTicks.length - 1] !== widthM) xTicks.push(widthM);

  const yTicks: number[] = [];
  for (let m = 0; m <= heightM; m += 100) yTicks.push(m);
  if (yTicks[yTicks.length - 1] !== heightM) yTicks.push(heightM);

  const handleSvgMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!markWaterMode) return;
    if (!can("edit_water")) {
      notify("error", "Seu perfil não tem permissão para marcar fontes de água.");
      setMarkWaterMode(false);
      return;
    }
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * svgViewW;
    const relY = ((e.clientY - rect.top) / rect.height) * svgViewH;
    const normX = Math.max(30, Math.min(970, Math.round(((relX - padLeft) / mapW) * 1000)));
    const normY = Math.max(30, Math.min(970, Math.round(((relY - padTop) / mapH) * 1000)));
    const hitSector = activeSectors.find(
      (s) => normX >= s.x && normX <= s.x + s.w && normY >= s.y && normY <= s.y + s.h
    );

    setEditingWater({
      nome: "Novo Ponto de Água",
      type: "Poço",
      x: normX,
      y: normY,
      sectorId: hitSector?.id,
      levelStatus: "Cheio",
      levelPercent: 85,
      observation: "",
    });
    setMarkWaterMode(false);
    setWaterModalOpen(true);
  };

  const openSplitModal = (dir: "vertical" | "horizontal") => {
    if (!selectedSector) return;
    setSplitDir(dir);
    setSplitNameA(`${selectedSector.nome} A`);
    setSplitNameB(`${selectedSector.nome} B`);
    setSplitModalOpen(true);
  };

  const previewPropCalc = calculatePropertyArea(
    Number(propForm.frenteM),
    Number(propForm.fundoM),
    Number(propForm.lateralEsquerdaM),
    Number(propForm.lateralDireitaM)
  );

  const sectorAnimals = selectedSector
    ? activeAnimals.filter((a) => a.sectorIds.includes(selectedSector.id))
    : [];

  const sectorFences = selectedSector
    ? state.fences.filter((f) => f.sectorId === selectedSector.id)
    : [];

  const sectorWaters = selectedSector
    ? state.waterSources.filter((w) => w.sectorId === selectedSector.id)
    : [];

  const sectorRainCount = selectedSector
    ? state.rainRecords.filter((r) => r.sectorId === selectedSector.id).length
    : 0;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            Mapa 2D - {state.property?.nome ?? "Propriedade"}
          </h1>
          <p className="ot-muted text-sm">
            Representação proporcional com cerca perimetral, guias métricos a cada 100 m e pontos de água.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setPropForm({
              nome: state.property?.nome ?? "",
              municipio: state.property?.municipio ?? "",
              uf: state.property?.uf ?? "CE",
              matriculaCar: state.property?.matriculaCar ?? "",
              responsavel: state.property?.responsavel ?? "",
              frenteM: String(state.property?.frenteM ?? 480),
              fundoM: String(state.property?.fundoM ?? 500),
              lateralEsquerdaM: String(state.property?.lateralEsquerdaM ?? 485),
              lateralDireitaM: String(state.property?.lateralDireitaM ?? 486),
            });
            setPropModalOpen(true);
          }}
          className="ot-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 font-semibold"
        >
          <Edit3 className="h-4 w-4 text-emerald-400" />
          <span>Dados &amp; Medidas da Propriedade</span>
        </button>
      </div>

      {/* Toolbar (matches Screenshot 3) */}
      <div className="ot-card flex flex-wrap items-center gap-2 rounded-2xl p-3">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(1))))}
          className="ot-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium"
        >
          <ZoomIn className="h-4 w-4" />
          <span>Zoom +</span>
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.2).toFixed(1))))}
          className="ot-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium"
        >
          <ZoomOut className="h-4 w-4" />
          <span>Zoom -</span>
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          className="ot-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium"
        >
          <Maximize2 className="h-4 w-4" />
          <span>Ajustar Tela ({Math.round(zoom * 100)}%)</span>
        </button>

        <button
          type="button"
          onClick={() => openSplitModal("vertical")}
          disabled={!selectedSector || !can("edit_sectors")}
          className="ot-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium disabled:opacity-50"
        >
          <Scissors className="h-4 w-4 text-emerald-400" />
          <span>Dividir Piquete</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!can("edit_water")) {
              notify("error", "Seu perfil não pode marcar pontos de água.");
              return;
            }
            setMarkWaterMode((v) => !v);
          }}
          className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition ${
            markWaterMode
              ? "border-sky-400 bg-sky-500/25 text-sky-200"
              : "ot-btn-secondary"
          }`}
        >
          <Droplets className="h-4 w-4 text-sky-400" />
          <span>{markWaterMode ? "Clique no mapa para marcar..." : "Marcar Ponto de Água"}</span>
        </button>

        <div className="ot-surface ml-auto flex items-center gap-3 rounded-xl px-3 py-2 text-xs">
          <span className="font-semibold">Legenda:</span>
          <span className="text-sky-300">💧 Água</span>
          <span className="text-amber-300">┼ Cerca</span>
          <span className="text-emerald-300">🌿 Uso do Solo</span>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="ot-surface flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl px-4 py-2.5 text-sm font-medium">
        <span>
          Área Total:{" "}
          <strong className="text-emerald-300">
            {propArea.hectares.toFixed(2).replace(".", ",")} ha
          </strong>{" "}
          ({Math.round(propArea.areaM2).toLocaleString("pt-BR")} m²)
        </span>
        <span className="ot-muted">|</span>
        <span>{activeSectors.length} Piquetes mapeados</span>
        <span className="ot-muted">|</span>
        <span className="ot-muted">Linhas de referência a cada 100 m (RF-24)</span>
      </div>

      {/* Map + Details Grid */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_340px]">
        {/* Interactive 2D SVG Map */}
        <div className="ot-card overflow-auto rounded-2xl p-3">
          <div
            style={{
              width: `${Math.round(zoom * 100)}%`,
              minWidth: "100%",
              transition: "width 150ms ease",
            }}
          >
            <svg
              viewBox={`0 0 ${svgViewW} ${svgViewH}`}
              onClick={handleSvgMapClick}
              className={`w-full select-none rounded-xl bg-[#0a1811] ${
                markWaterMode ? "cursor-crosshair" : "cursor-default"
              }`}
              role="img"
              aria-label="Mapa 2D proporcional da propriedade"
            >
              {/* Subdivisions / Piquetes */}
              {activeSectors.map((sec) => {
                const sx = padLeft + (sec.x / 1000) * mapW;
                const sy = padTop + (sec.y / 1000) * mapH;
                const sw = (sec.w / 1000) * mapW;
                const sh = (sec.h / 1000) * mapH;
                const isSelected = selectedSector?.id === sec.id;
                const secHa = calculateSectorAreaHa(sec, state.property);
                const animalsHere = activeAnimals.filter((a) => a.sectorIds.includes(sec.id));

                return (
                  <g
                    key={sec.id}
                    onClick={(e) => {
                      if (markWaterMode) return;
                      e.stopPropagation();
                      setSelectedSectorId(sec.id);
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x={sx}
                      y={sy}
                      width={sw}
                      height={sh}
                      fill={SOIL_FILL[sec.soilState]}
                      fillOpacity={0.85}
                      stroke={isSelected ? "#4ade80" : "#cbd5e1"}
                      strokeWidth={isSelected ? 3 : 1.5}
                      strokeDasharray={isSelected ? undefined : "6 4"}
                    />

                    {/* Sector label badge */}
                    <g transform={`translate(${sx + sw / 2}, ${sy + sh / 2})`}>
                      <rect
                        x={-78}
                        y={-22}
                        width={156}
                        height={44}
                        rx={8}
                        fill="#0b1811"
                        fillOpacity={0.78}
                        stroke={isSelected ? "#4ade80" : "#476b56"}
                        strokeWidth={1.2}
                      />
                      <text
                        textAnchor="middle"
                        y={-3}
                        fill="#f8fafc"
                        fontSize={13}
                        fontWeight="bold"
                      >
                        {sec.nome}
                      </text>
                      <text textAnchor="middle" y={14} fill="#cbd5e1" fontSize={10.5}>
                        {secHa.toFixed(1).replace(".", ",")} ha • {sec.soilState}
                        {sec.crop ? ` • ${sec.crop}` : ""}
                      </text>
                    </g>

                    {/* Animals visual indicator inside sector */}
                    {animalsHere.length > 0 && (
                      <g transform={`translate(${sx + 16}, ${sy + 24})`}>
                        <rect
                          x={0}
                          y={-14}
                          width={Math.min(sw - 28, 120)}
                          height={22}
                          rx={6}
                          fill="#1c1917"
                          fillOpacity={0.8}
                        />
                        <text x={8} y={1} fill="#fde68a" fontSize={10.5} fontWeight="bold">
                          🐄 {animalsHere.map((a) => a.identifier).join(", ").slice(0, 16)}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* 100m Metric Reference Grid Lines (RF-24) */}
              {xTicks.map((m) => {
                const gx = padLeft + (m / widthM) * mapW;
                return (
                  <g key={`xt-${m}`}>
                    <line
                      x1={gx}
                      y1={padTop}
                      x2={gx}
                      y2={padTop + mapH}
                      stroke="#ffffff"
                      strokeOpacity={0.14}
                      strokeWidth={1}
                    />
                    <text
                      x={gx}
                      y={padTop + mapH + 18}
                      textAnchor="middle"
                      fill="#9eb7a9"
                      fontSize={10.5}
                    >
                      {m}m
                    </text>
                  </g>
                );
              })}

              {yTicks.map((m) => {
                const gy = padTop + (m / heightM) * mapH;
                return (
                  <g key={`yt-${m}`}>
                    <line
                      x1={padLeft}
                      y1={gy}
                      x2={padLeft + mapW}
                      y2={gy}
                      stroke="#ffffff"
                      strokeOpacity={0.14}
                      strokeWidth={1}
                    />
                    <text
                      x={padLeft - 8}
                      y={gy + 4}
                      textAnchor="end"
                      fill="#9eb7a9"
                      fontSize={10.5}
                    >
                      {m}m
                    </text>
                  </g>
                );
              })}

              {/* Perimeter Fence (Cerca Perimetral RF-24) */}
              <rect
                x={padLeft}
                y={padTop}
                width={mapW}
                height={mapH}
                fill="none"
                stroke="#d6b88d"
                strokeWidth={3}
                strokeDasharray="10 6"
                pointerEvents="none"
              />

              {/* Water Source Markers (RF-06, RF-32, RF-33) */}
              {state.waterSources.map((w) => {
                const wx = padLeft + (w.x / 1000) * mapW;
                const wy = padTop + (w.y / 1000) * mapH;
                const isAlert = w.levelStatus === "Baixo" || w.levelStatus === "Seco";
                return (
                  <g
                    key={w.id}
                    transform={`translate(${wx}, ${wy})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingWater(w);
                      setWaterModalOpen(true);
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x={-48}
                      y={-15}
                      width={96}
                      height={28}
                      rx={8}
                      fill={isAlert ? "#7f1d1d" : "#0c4a6e"}
                      stroke={isAlert ? "#f87171" : "#38bdf8"}
                      strokeWidth={1.5}
                    />
                    <text
                      textAnchor="middle"
                      y={3}
                      fill="#ffffff"
                      fontSize={11}
                      fontWeight="bold"
                    >
                      💧 {w.nome} ({w.levelPercent}%)
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right Details Panel */}
        <aside className="space-y-4">
          <div className="ot-card rounded-2xl p-4">
            <h2 className="mb-3 text-lg font-bold">Detalhes do Piquete / Setor</h2>
            {selectedSector ? (
              <div className="ot-surface space-y-2.5 rounded-xl p-3.5 text-sm">
                <div className="flex items-center justify-between">
                  <strong className="text-lg">{selectedSector.nome}</strong>
                  <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                    {calculateSectorAreaHa(selectedSector, state.property)
                      .toFixed(2)
                      .replace(".", ",")}{" "}
                    ha
                  </span>
                </div>
                <p>
                  <span className="ot-muted">Uso do Solo:</span>{" "}
                  <strong>
                    {selectedSector.soilState}
                    {selectedSector.crop ? ` • ${selectedSector.crop}` : ""}
                  </strong>
                </p>
                <p>
                  <span className="ot-muted">Lotes alocados:</span>{" "}
                  {sectorAnimals.length > 0
                    ? sectorAnimals.map((a) => `${a.identifier} (${a.species})`).join(", ")
                    : "Nenhum lote no momento"}
                </p>
                <p>
                  <span className="ot-muted">Cercas vinculadas:</span>{" "}
                  {sectorFences.length > 0
                    ? sectorFences.map((f) => `${f.material} (${f.condition})`).join("; ")
                    : "Cerca perimetral padrão"}
                </p>
                <p>
                  <span className="ot-muted">Fontes de água:</span>{" "}
                  {sectorWaters.length > 0
                    ? sectorWaters.map((w) => `${w.nome} (${w.levelStatus})`).join(", ")
                    : "Sem fonte marcada neste setor"}
                </p>

                {can("edit_sectors") && activeSectors.length > 1 && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setDeleteSectorTarget(selectedSector)}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 text-sm font-semibold text-rose-200 hover:bg-rose-500/25"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Arquivar / Excluir Setor</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <p className="ot-muted text-sm">Selecione um piquete no mapa.</p>
            )}
          </div>

          {/* Water Sources List (RF-32, RF-33) */}
          <div className="ot-card rounded-2xl p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="font-bold">Fontes de Água ({state.waterSources.length})</h3>
              {can("edit_water") && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingWater({
                      nome: "",
                      type: "Cisterna",
                      x: 500,
                      y: 500,
                      sectorId: selectedSector?.id,
                      levelStatus: "Cheio",
                      levelPercent: 90,
                      observation: "",
                    });
                    setWaterModalOpen(true);
                  }}
                  className="text-xs font-semibold text-emerald-400 hover:underline"
                >
                  + Nova Fonte
                </button>
              )}
            </div>
            <div className="space-y-2">
              {state.waterSources.map((w) => {
                const isLow = w.levelStatus === "Baixo" || w.levelStatus === "Seco";
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      setEditingWater(w);
                      setWaterModalOpen(true);
                    }}
                    className="ot-surface flex min-h-[48px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition hover:border-sky-400/50"
                  >
                    <div>
                      <p className="font-semibold">
                        💧 {w.nome} ({w.type})
                      </p>
                      <p className="ot-muted text-xs line-clamp-1">{w.observation || "Sem obs."}</p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        isLow
                          ? "bg-rose-500/25 text-rose-200"
                          : "bg-sky-500/20 text-sky-200"
                      }`}
                    >
                      {w.levelStatus} ({w.levelPercent}%)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom Action Bar (matches Screenshot 3) */}
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => {
            setNewSectorName("");
            setAddSectorModalOpen(true);
          }}
          disabled={!can("edit_sectors")}
          className="ot-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 font-semibold disabled:opacity-50"
        >
          <Plus className="h-4 w-4 text-emerald-400" />
          <span>Adicionar Piquete</span>
        </button>

        <button
          type="button"
          onClick={() => openSplitModal("vertical")}
          disabled={!selectedSector || !can("edit_sectors")}
          className="ot-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 font-semibold disabled:opacity-50"
        >
          <Scissors className="h-4 w-4 text-emerald-400" />
          <span>Dividir Piquete (Esquerda | Direita)</span>
        </button>

        <button
          type="button"
          onClick={() => openSplitModal("horizontal")}
          disabled={!selectedSector || !can("edit_sectors")}
          className="ot-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 font-semibold disabled:opacity-50"
        >
          <Scissors className="h-4 w-4 text-emerald-400" />
          <span>Dividir Piquete (Topo | Base)</span>
        </button>

        <button
          type="button"
          onClick={() => setFenceModalOpen(true)}
          className="ot-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 font-semibold"
        >
          <Fence className="h-4 w-4 text-amber-300" />
          <span>Histórico de Cercas ({state.fences.length})</span>
        </button>
      </div>

      {/* Modal: Property Identification & Dimensions (RF-01, RF-03, RF-04, RN-08) */}
      {propModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="ot-card max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Cadastro e Medidas da Propriedade (RF-01 / RF-03)</h2>
              <button
                type="button"
                onClick={() => setPropModalOpen(false)}
                className="ot-btn-secondary flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = saveProperty({
                  nome: propForm.nome,
                  municipio: propForm.municipio,
                  uf: propForm.uf,
                  matriculaCar: propForm.matriculaCar,
                  responsavel: propForm.responsavel,
                  frenteM: Number(propForm.frenteM),
                  fundoM: Number(propForm.fundoM),
                  lateralEsquerdaM: Number(propForm.lateralEsquerdaM),
                  lateralDireitaM: Number(propForm.lateralDireitaM),
                });
                if (res.ok) setPropModalOpen(false);
                else notify("error", res.message);
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-sm font-semibold">Nome da Propriedade *</label>
                  <input
                    value={propForm.nome}
                    onChange={(e) => setPropForm({ ...propForm, nome: e.target.value })}
                    className="ot-input w-full rounded-xl px-3"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">Município *</label>
                  <input
                    value={propForm.municipio}
                    onChange={(e) => setPropForm({ ...propForm, municipio: e.target.value })}
                    className="ot-input w-full rounded-xl px-3"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">UF *</label>
                  <input
                    maxLength={2}
                    value={propForm.uf}
                    onChange={(e) => setPropForm({ ...propForm, uf: e.target.value })}
                    className="ot-input w-full rounded-xl px-3 uppercase"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">Responsável *</label>
                  <input
                    value={propForm.responsavel}
                    onChange={(e) => setPropForm({ ...propForm, responsavel: e.target.value })}
                    className="ot-input w-full rounded-xl px-3"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">Matrícula / CAR (opcional)</label>
                  <input
                    value={propForm.matriculaCar}
                    onChange={(e) => setPropForm({ ...propForm, matriculaCar: e.target.value })}
                    className="ot-input w-full rounded-xl px-3"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">Frente (m) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.1"
                    value={propForm.frenteM}
                    onChange={(e) => setPropForm({ ...propForm, frenteM: e.target.value })}
                    className="ot-input w-full rounded-xl px-3"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">Fundo (m) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.1"
                    value={propForm.fundoM}
                    onChange={(e) => setPropForm({ ...propForm, fundoM: e.target.value })}
                    className="ot-input w-full rounded-xl px-3"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">Lateral Esquerda (m) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.1"
                    value={propForm.lateralEsquerdaM}
                    onChange={(e) => setPropForm({ ...propForm, lateralEsquerdaM: e.target.value })}
                    className="ot-input w-full rounded-xl px-3"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">Lateral Direita (m) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.1"
                    value={propForm.lateralDireitaM}
                    onChange={(e) => setPropForm({ ...propForm, lateralDireitaM: e.target.value })}
                    className="ot-input w-full rounded-xl px-3"
                    required
                  />
                </div>
              </div>

              <div className="ot-surface rounded-xl p-3 text-sm">
                <p className="font-semibold text-emerald-300">
                  Prévia RN-08 (Média dos lados opostos):{" "}
                  {previewPropCalc.hectares.toFixed(2).replace(".", ",")} ha (
                  {Math.round(previewPropCalc.areaM2).toLocaleString("pt-BR")} m²)
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPropModalOpen(false)}
                  className="ot-btn-secondary rounded-xl px-4 font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!can("edit_property")}
                  className="ot-btn-primary rounded-xl px-5 font-semibold disabled:opacity-50"
                >
                  Salvar Propriedade
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Sector (RF-15 / RN-06) */}
      {addSectorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="ot-card w-full max-w-md rounded-2xl p-5">
            <h2 className="mb-2 text-lg font-bold">Adicionar Novo Piquete / Setor</h2>
            <p className="ot-muted mb-3 text-sm">
              Por regra de negócio (RN-06), toda área nova inicia obrigatoriamente em <strong>Mata Nativa</strong>.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = addSector(newSectorName);
                if (res.ok) setAddSectorModalOpen(false);
                else notify("error", res.message);
              }}
              className="space-y-3"
            >
              <input
                value={newSectorName}
                onChange={(e) => setNewSectorName(e.target.value)}
                placeholder="Ex.: Piquete 3 ou Roça do Açude"
                className="ot-input w-full rounded-xl px-3"
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddSectorModalOpen(false)}
                  className="ot-btn-secondary rounded-xl px-4 font-semibold"
                >
                  Cancelar
                </button>
                <button type="submit" className="ot-btn-primary rounded-xl px-5 font-semibold">
                  Criar Setor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Split Sector (RF-15) */}
      {splitModalOpen && selectedSector && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="ot-card w-full max-w-md rounded-2xl p-5">
            <h2 className="mb-2 text-lg font-bold">
              Dividir &ldquo;{selectedSector.nome}&rdquo; (
              {splitDir === "vertical" ? "Esquerda | Direita" : "Topo | Base"})
            </h2>
            <p className="ot-muted mb-3 text-sm">
              As duas subdivisões continuarão compartilhando cerca para validação de vizinhança (RN-05).
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = splitSector(selectedSector.id, splitDir, splitNameA, splitNameB);
                if (res.ok) setSplitModalOpen(false);
                else notify("error", res.message);
              }}
              className="space-y-3"
            >
              <div>
                <label className="mb-1 block text-sm font-semibold">Nome da Parte 1</label>
                <input
                  value={splitNameA}
                  onChange={(e) => setSplitNameA(e.target.value)}
                  className="ot-input w-full rounded-xl px-3"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold">Nome da Parte 2 (inicia em Mata Nativa)</label>
                <input
                  value={splitNameB}
                  onChange={(e) => setSplitNameB(e.target.value)}
                  className="ot-input w-full rounded-xl px-3"
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSplitModalOpen(false)}
                  className="ot-btn-secondary rounded-xl px-4 font-semibold"
                >
                  Cancelar
                </button>
                <button type="submit" className="ot-btn-primary rounded-xl px-5 font-semibold">
                  Confirmar Divisão
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Sector Referential Integrity Delete/Archive (RN-04, RN-F01) */}
      {deleteSectorTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="ot-card w-full max-w-lg rounded-2xl p-5">
            <div className="mb-3 flex items-center gap-2 text-amber-300">
              <ShieldAlert className="h-6 w-6" />
              <h2 className="text-lg font-bold">Política de Integridade (RN-04 / RN-F01)</h2>
            </div>
            <p className="mb-3 text-sm">
              O setor <strong>{deleteSectorTarget.nome}</strong> possui{" "}
              <strong>{sectorRainCount}</strong> registro(s) de chuva e{" "}
              <strong>{deleteSectorTarget.soilHistory.length}</strong> registro(s) de solo associados.
              Para evitar perda silenciosa de históricos, escolha uma ação explícita:
            </p>
            <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeleteSectorTarget(null)}
                className="ot-btn-secondary rounded-xl px-4 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteOrArchiveSector(deleteSectorTarget.id, "archive");
                  setDeleteSectorTarget(null);
                }}
                className="ot-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-4 font-semibold"
              >
                <Archive className="h-4 w-4" />
                <span>Arquivar Setor (Preserva Tudo)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteOrArchiveSector(deleteSectorTarget.id, "delete");
                  setDeleteSectorTarget(null);
                }}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 font-semibold text-white hover:bg-rose-700"
              >
                <Trash2 className="h-4 w-4" />
                <span>Excluir (Manter Chuva)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Water Source Create/Edit (RF-06, RF-32, RF-33) */}
      {waterModalOpen && editingWater && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="ot-card w-full max-w-md rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">Fonte de Água (RF-06 / RF-33)</h2>
              <button
                type="button"
                onClick={() => setWaterModalOpen(false)}
                className="ot-btn-secondary flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = upsertWaterSource({
                  id: editingWater.id,
                  nome: editingWater.nome ?? "",
                  type: (editingWater.type as WaterSourceType) ?? "Poço",
                  x: editingWater.x ?? 500,
                  y: editingWater.y ?? 500,
                  sectorId: editingWater.sectorId,
                  levelStatus: (editingWater.levelStatus as WaterLevelStatus) ?? "Cheio",
                  levelPercent: Number(editingWater.levelPercent ?? 50),
                  observation: editingWater.observation ?? "",
                });
                if (res.ok) setWaterModalOpen(false);
                else notify("error", res.message);
              }}
              className="space-y-3"
            >
              <div>
                <label className="mb-1 block text-sm font-semibold">Nome *</label>
                <input
                  value={editingWater.nome ?? ""}
                  onChange={(e) => setEditingWater({ ...editingWater, nome: e.target.value })}
                  className="ot-input w-full rounded-xl px-3"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-semibold">Tipo</label>
                  <select
                    value={editingWater.type ?? "Poço"}
                    onChange={(e) =>
                      setEditingWater({ ...editingWater, type: e.target.value as WaterSourceType })
                    }
                    className="ot-input w-full rounded-xl px-3"
                  >
                    <option value="Poço">Poço</option>
                    <option value="Açude">Açude</option>
                    <option value="Cisterna">Cisterna</option>
                    <option value="Reservatório">Reservatório</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">Status</label>
                  <select
                    value={editingWater.levelStatus ?? "Cheio"}
                    onChange={(e) =>
                      setEditingWater({
                        ...editingWater,
                        levelStatus: e.target.value as WaterLevelStatus,
                      })
                    }
                    className="ot-input w-full rounded-xl px-3"
                  >
                    <option value="Cheio">Cheio</option>
                    <option value="Médio">Médio</option>
                    <option value="Baixo">Baixo</option>
                    <option value="Seco">Seco</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold">
                  Nível Atual: {editingWater.levelPercent ?? 50}%
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={editingWater.levelPercent ?? 50}
                  onChange={(e) =>
                    setEditingWater({
                      ...editingWater,
                      levelPercent: Number(e.target.value),
                    })
                  }
                  className="w-full accent-emerald-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold">Observações</label>
                <textarea
                  rows={2}
                  value={editingWater.observation ?? ""}
                  onChange={(e) =>
                    setEditingWater({ ...editingWater, observation: e.target.value })
                  }
                  className="ot-input w-full rounded-xl p-3"
                />
              </div>
              <div className="flex flex-wrap justify-between gap-2 pt-2">
                {editingWater.id && can("edit_water") && (
                  <button
                    type="button"
                    onClick={() => {
                      deleteWaterSource(editingWater.id!);
                      setWaterModalOpen(false);
                    }}
                    className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-sm font-semibold text-white"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Excluir</span>
                  </button>
                )}
                <div className="ml-auto flex gap-2">
                  <button
                    type="button"
                    onClick={() => setWaterModalOpen(false)}
                    className="ot-btn-secondary rounded-xl px-4 font-semibold"
                  >
                    Fechar
                  </button>
                  <button
                    type="submit"
                    disabled={!can("edit_water")}
                    className="ot-btn-primary rounded-xl px-5 font-semibold disabled:opacity-50"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Fence History & Maintenance (RF-25) */}
      {fenceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="ot-card max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Histórico Estrutural e Manutenção de Cercas (RF-25)</h2>
              <button
                type="button"
                onClick={() => setFenceModalOpen(false)}
                className="ot-btn-secondary flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {can("edit_fences") && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const res = addFenceRecord({
                    label: fenceForm.label,
                    sectorId: fenceForm.sectorId || undefined,
                    year: Number(fenceForm.year),
                    material: fenceForm.material,
                    condition: fenceForm.condition,
                    lastMaintenanceDate: fenceForm.lastMaintenanceDate,
                    observation: fenceForm.observation,
                  });
                  if (res.ok) {
                    setFenceForm({ ...fenceForm, label: "", observation: "" });
                  } else {
                    notify("error", res.message);
                  }
                }}
                className="ot-surface mb-4 space-y-3 rounded-xl p-3.5"
              >
                <p className="text-sm font-bold">Registrar Cerca / Manutenção</p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    value={fenceForm.label}
                    onChange={(e) => setFenceForm({ ...fenceForm, label: e.target.value })}
                    placeholder="Trecho (ex.: Cerca Sul Piquete 1)"
                    className="ot-input rounded-xl px-3"
                    required
                  />
                  <select
                    value={fenceForm.sectorId}
                    onChange={(e) => setFenceForm({ ...fenceForm, sectorId: e.target.value })}
                    className="ot-input rounded-xl px-3"
                  >
                    {activeSectors.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1960"
                    max="2030"
                    value={fenceForm.year}
                    onChange={(e) => setFenceForm({ ...fenceForm, year: e.target.value })}
                    placeholder="Ano construção"
                    className="ot-input rounded-xl px-3"
                    required
                  />
                  <input
                    value={fenceForm.material}
                    onChange={(e) => setFenceForm({ ...fenceForm, material: e.target.value })}
                    placeholder="Material (Arame farpado, estaca...)"
                    className="ot-input rounded-xl px-3"
                    required
                  />
                  <select
                    value={fenceForm.condition}
                    onChange={(e) =>
                      setFenceForm({
                        ...fenceForm,
                        condition: e.target.value as "Bom" | "Atenção" | "Crítico",
                      })
                    }
                    className="ot-input rounded-xl px-3"
                  >
                    <option value="Bom">Estado: Bom</option>
                    <option value="Atenção">Estado: Atenção</option>
                    <option value="Crítico">Estado: Crítico</option>
                  </select>
                  <input
                    type="date"
                    value={fenceForm.lastMaintenanceDate}
                    onChange={(e) =>
                      setFenceForm({ ...fenceForm, lastMaintenanceDate: e.target.value })
                    }
                    className="ot-input rounded-xl px-3"
                    required
                  />
                </div>
                <input
                  value={fenceForm.observation}
                  onChange={(e) => setFenceForm({ ...fenceForm, observation: e.target.value })}
                  placeholder="Observação de manutenção"
                  className="ot-input w-full rounded-xl px-3"
                />
                <button type="submit" className="ot-btn-primary rounded-xl px-4 font-semibold">
                  Salvar Registro de Cerca
                </button>
              </form>
            )}

            <div className="space-y-2.5">
              {state.fences.map((f) => (
                <div key={f.id} className="ot-surface rounded-xl p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>{f.label}</strong>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        f.condition === "Bom"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-500/20 text-amber-200"
                      }`}
                    >
                      {f.condition} • Ano {f.year}
                    </span>
                  </div>
                  <p className="ot-muted mt-1 text-xs">
                    Material: {f.material} | Última revisão: {formatDateBr(f.lastMaintenanceDate)}
                  </p>
                  {f.observation && <p className="mt-1 text-xs">{f.observation}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
