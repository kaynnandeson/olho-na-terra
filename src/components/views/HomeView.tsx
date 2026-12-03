"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Beef,
  CheckCircle2,
  CloudRain,
  Droplets,
  MapPin,
  ShieldCheck,
  Sprout,
  Tractor,
} from "lucide-react";
import { VoiceInputButton } from "@/components/VoiceInputButton";
import { useApp } from "@/context/AppContext";
import {
  calculatePropertyArea,
  computeRegrowthStatus,
  formatDateBr,
  parseRainVoiceText,
  todayIso,
} from "@/lib/domain-rules";

export function HomeView() {
  const { state, setActiveTab, addRainRecord, can, notify } = useApp();
  const activeSectors = state.sectors.filter((s) => !s.archived);
  const activeAnimals = state.animals.filter((a) => !a.archived);

  const [sectorId, setSectorId] = useState<string>(activeSectors[0]?.id ?? "");
  const [mmInput, setMmInput] = useState<string>("");
  const [voiceNote, setVoiceNote] = useState<string>("");

  const area = state.property
    ? calculatePropertyArea(
        state.property.frenteM,
        state.property.fundoM,
        state.property.lateralEsquerdaM,
        state.property.lateralDireitaM
      )
    : { areaM2: 0, hectares: 0 };

  const currentMonthPrefix = todayIso().slice(0, 7);
  const monthRainRecords = state.rainRecords.filter((r) =>
    r.date.startsWith(currentMonthPrefix)
  );
  const totalRainDisplay =
    monthRainRecords.length > 0
      ? monthRainRecords.reduce((acc, r) => acc + r.mm, 0)
      : state.rainRecords.reduce((acc, r) => acc + r.mm, 0);

  const lastRain = state.rainRecords[0];

  // Dynamic Alerts & Attention (RF-32, RF-25, RF-26)
  const alerts: { id: string; text: string; targetTab: "mapa" | "solo" | "rebanho" }[] = [];
  for (const w of state.waterSources) {
    if (w.levelStatus === "Baixo" || w.levelStatus === "Seco") {
      alerts.push({
        id: `alert-w-${w.id}`,
        text: `${w.nome}: nível ${w.levelStatus} (${w.levelPercent}%)`,
        targetTab: "mapa",
      });
    }
  }
  for (const f of state.fences) {
    if (f.condition !== "Bom") {
      alerts.push({
        id: `alert-f-${f.id}`,
        text: `${f.label}: ${f.condition === "Crítico" ? "reparo urgente" : "revisão necessária"}`,
        targetTab: "mapa",
      });
    }
  }
  for (const s of activeSectors) {
    const regrowth = computeRegrowthStatus(s);
    if (regrowth?.inRest) {
      alerts.push({
        id: `alert-r-${s.id}`,
        text: `${s.nome}: em rebrote (${regrowth.remainingDays} dias restantes)`,
        targetTab: "solo",
      });
    }
  }

  const plantedSectors = activeSectors.filter((s) => s.soilState === "Plantada");
  const gradedSectors = activeSectors.filter((s) => s.soilState === "Gradeada");

  const handleQuickRainSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenId = sectorId || activeSectors[0]?.id || "";
    const mm = Number(mmInput.replace(",", "."));
    const res = addRainRecord(chosenId, todayIso(), mm, voiceNote);
    if (res.ok) {
      setMmInput("");
      setVoiceNote("");
    } else {
      notify("error", res.message);
    }
  };

  const handleVoiceRain = (transcript: string) => {
    const parsed = parseRainVoiceText(transcript, activeSectors);
    if (parsed.mm) setMmInput(String(parsed.mm));
    if (parsed.sectorId) setSectorId(parsed.sectorId);
    setVoiceNote(parsed.note);
    notify("info", `Voz aplicada: "${transcript}"`);
  };

  return (
    <div className="space-y-4">
      {/* Hero Summary Card (matches Screenshot 1) */}
      <section className="ot-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {state.property
                ? `${state.property.nome} • ${state.property.municipio}/${state.property.uf}`
                : "Propriedade ainda não cadastrada"}
            </h1>
            <div className="ot-muted mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm sm:text-base">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-emerald-400" />
                {area.hectares.toFixed(2).replace(".", ",")} ha • {activeSectors.length} piquetes
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Beef className="h-4 w-4 text-emerald-400" />
                {activeAnimals.length} animais / lotes
              </span>
              {!state.isOnline && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
                  Salvo localmente (Offline)
                </span>
              )}
            </div>
          </div>

          {/* Local Pluviometer / Offline-First Status Box (no external weather API per scope) */}
          <div className="ot-surface flex items-center justify-between gap-4 rounded-xl px-4 py-3 md:min-w-[260px]">
            <div>
              <p className="ot-muted text-xs font-medium">
                {state.property ? `${state.property.municipio}, ${state.property.uf}` : "Pluviômetro Local"}
              </p>
              <p className="mt-0.5 text-2xl font-bold">
                {lastRain ? `${lastRain.mm} mm` : "0 mm"}
              </p>
              <p className="ot-muted text-xs">
                {lastRain
                  ? `Última chuva: ${lastRain.sectorNameSnapshot} (${formatDateBr(lastRain.date)})`
                  : "Sem registros de chuva"}
              </p>
            </div>
            <CloudRain className="h-9 w-9 shrink-0 text-emerald-400" />
          </div>
        </div>
      </section>

      {/* 4 Quick Shortcuts (RNF-05, RNF-09) */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => setActiveTab("chuvas")}
          className="ot-card flex min-h-[60px] items-center gap-3 rounded-2xl px-4 py-3 text-left font-semibold transition hover:border-emerald-400/60"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <CloudRain className="h-5 w-5" />
          </span>
          <span className="text-base">Registrar Chuva</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("solo")}
          className="ot-card flex min-h-[60px] items-center gap-3 rounded-2xl px-4 py-3 text-left font-semibold transition hover:border-emerald-400/60"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Sprout className="h-5 w-5" />
          </span>
          <span className="text-base">Manejo de Solo</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("rebanho")}
          className="ot-card flex min-h-[60px] items-center gap-3 rounded-2xl px-4 py-3 text-left font-semibold transition hover:border-emerald-400/60"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Tractor className="h-5 w-5" />
          </span>
          <span className="text-base">Movimentar Rebanho</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("mapa")}
          className="ot-card flex min-h-[60px] items-center gap-3 rounded-2xl px-4 py-3 text-left font-semibold transition hover:border-emerald-400/60"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
            <Droplets className="h-5 w-5" />
          </span>
          <span className="text-base">Fontes de Água</span>
        </button>
      </section>

      {/* Middle 2 Columns: Chuva Rápida + Alertas & Atenção */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chuva Rápida */}
        <div className="ot-card rounded-2xl p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CloudRain className="h-5 w-5 text-sky-400" />
              <h2 className="text-lg font-bold">Chuva Rápida</h2>
            </div>
            <span className="ot-muted text-xs">Registro em ≤ 3 toques</span>
          </div>

          <form onSubmit={handleQuickRainSubmit} className="space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_160px_auto]">
              <select
                value={sectorId || activeSectors[0]?.id || ""}
                onChange={(e) => setSectorId(e.target.value)}
                aria-label="Selecionar setor da chuva"
                className="ot-input rounded-xl px-3 text-base"
              >
                {activeSectors.length === 0 ? (
                  <option value="">Cadastre um setor no Mapa 2D</option>
                ) : (
                  activeSectors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))
                )}
              </select>

              <input
                type="number"
                step="0.1"
                min="0.1"
                value={mmInput}
                onChange={(e) => setMmInput(e.target.value)}
                placeholder="Milímetros - mm"
                aria-label="Volume em milímetros"
                className="ot-input rounded-xl px-3 text-base"
              />

              <VoiceInputButton
                label="Falar"
                samplePhrases={[
                  "22 mm no Piquete 1 hoje de manhã",
                  "35 milímetros em Roça Nova",
                  "14 mm no Piquete 2",
                ]}
                onTranscript={handleVoiceRain}
              />
            </div>

            {voiceNote && (
              <p className="ot-muted text-xs">Observação ditada: {voiceNote}</p>
            )}

            <button
              type="submit"
              disabled={!can("record_rain") || activeSectors.length === 0}
              className="ot-hero-cta w-full rounded-xl px-4 py-3 text-base font-bold transition disabled:cursor-not-allowed disabled:opacity-50"
            >
              {can("record_rain")
                ? "Salvar chuva de hoje"
                : "Somente leitura para este perfil"}
            </button>
          </form>
        </div>

        {/* Alertas & Atenção */}
        <div className="ot-card rounded-2xl p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-rose-400" />
            <h2 className="text-lg font-bold">Alertas &amp; Atenção</h2>
          </div>

          {alerts.length === 0 ? (
            <div className="ot-surface flex items-center gap-2.5 rounded-xl p-3 text-sm text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>Nenhum alerta crítico no momento. Propriedade em conformidade.</span>
            </div>
          ) : (
            <ul className="space-y-2">
              {alerts.slice(0, 4).map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => setActiveTab(a.targetTab)}
                    className="ot-surface flex min-h-[48px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm sm:text-base transition hover:border-amber-400/60"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    <span className="flex-1">{a.text}</span>
                    <span className="ot-muted text-xs">Ver →</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Bottom 3 Summary Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => setActiveTab("chuvas")}
          className="ot-card rounded-2xl p-4 text-left transition hover:border-emerald-400/50"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-sky-400">
            <CloudRain className="h-4 w-4" />
            <span>Total Chuva do período</span>
          </div>
          <p className="mt-2 text-3xl font-bold">{totalRainDisplay.toFixed(0)} mm</p>
          <p className="ot-muted mt-1 text-xs">
            {state.rainRecords.length} registro(s) salvo(s) localmente
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("solo")}
          className="ot-card rounded-2xl p-4 text-left transition hover:border-emerald-400/50"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
            <Sprout className="h-4 w-4" />
            <span>Solo</span>
          </div>
          <p className="mt-2 text-base font-semibold">
            {plantedSectors.length > 0
              ? `${plantedSectors.map((s) => s.nome).join(" & ")} Plantado(s)`
              : "Nenhuma área plantada"}
          </p>
          <p className="ot-muted mt-1 text-sm">
            {gradedSectors.length > 0
              ? `${gradedSectors.map((s) => s.nome).join(", ")} Gradeada(s)`
              : `${activeSectors.length} setores acompanhados`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("rebanho")}
          className="ot-card rounded-2xl p-4 text-left transition hover:border-emerald-400/50"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
            <Beef className="h-4 w-4" />
            <span>Rebanho</span>
          </div>
          <p className="mt-2 text-2xl font-bold">{activeAnimals.length} animais/lotes</p>
          <p className="ot-muted mt-1 text-xs truncate">
            ({activeAnimals
              .slice(0, 3)
              .map((a) => `${a.species} ${a.identifier}`)
              .join(", ")}
            {activeAnimals.length > 3 ? ", etc." : ""})
          </p>
        </button>
      </section>

      {/* Offline Integrity Footer */}
      <div className="ot-surface flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 text-emerald-300">
          <ShieldCheck className="h-4 w-4" />
          Persistência Offline-First ativa (IndexedDB + LocalStorage)
        </span>
        <span className="ot-muted">
          Perfil ativo: {state.users.find((u) => u.id === state.activeUserId)?.name}
        </span>
      </div>
    </div>
  );
}
