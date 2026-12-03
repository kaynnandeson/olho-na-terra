"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Beef,
  ChevronDown,
  CloudRain,
  Home,
  KeyRound,
  Lock,
  Map as MapIcon,
  RefreshCw,
  ShieldCheck,
  Sprout,
  Sun,
  Moon,
  Users,
  Wifi,
  WifiOff,
  X,
  CheckCircle2,
  AlertTriangle,
  Info,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { formatDateBr, ROLE_LABELS } from "@/lib/domain-rules";
import type { NavTab } from "@/types/domain";

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "inicio", label: "Início", icon: Home },
  { id: "mapa", label: "Mapa 2D", icon: MapIcon },
  { id: "rebanho", label: "Rebanho", icon: Beef },
  { id: "solo", label: "Solo e Culturas", icon: Sprout },
  { id: "chuvas", label: "Chuvas", icon: CloudRain },
  { id: "relatorios", label: "Relatórios", icon: BarChart3 },
  { id: "equipe", label: "Equipe / Configurações", icon: Users },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    state,
    activeTab,
    setActiveTab,
    activeUser,
    toggleOnline,
    triggerSync,
    toggleSunlightMode,
    authenticateAndSwitchUser,
    toasts,
    dismissToast,
  } = useApp();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [selectedCode, setSelectedCode] = useState(activeUser.credentialCode);
  const [pinInput, setPinInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle("sunlight-mode", state.sunlightMode);
  }, [state.sunlightMode]);

  const pendingSyncCount = state.syncQueue.filter((q) => !q.synced).length;
  const propLabel = state.property
    ? `${state.property.nome}, ${state.property.municipio}/${state.property.uf}`
    : "Sem propriedade cadastrada";

  const handleOpenAuth = () => {
    setSelectedCode(activeUser.credentialCode);
    setPinInput("");
    setAuthError(null);
    setAuthModalOpen(true);
  };

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = authenticateAndSwitchUser(selectedCode, pinInput);
    if (!res.ok) {
      setAuthError(res.message);
      return;
    }
    setAuthError(null);
    setAuthModalOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar */}
      <header className="no-print ot-sidebar sticky top-0 z-30 border-b px-3 py-2.5 sm:px-5">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5">
          {/* Brand + Online/Offline Switch */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveTab("inicio")}
              className="flex min-h-[48px] items-center gap-2.5 text-left"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600/25 border border-emerald-500/40">
                <Sprout className="h-6 w-6 text-emerald-400" />
              </span>
              <span className="text-xl font-bold tracking-tight">Olho na Terra</span>
            </button>

            <button
              type="button"
              onClick={() => toggleOnline()}
              className={`inline-flex min-h-[48px] items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${
                state.isOnline
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : "border-amber-500/50 bg-amber-500/20 text-amber-200"
              }`}
              title="Alternar simulador Online / Offline (RNF-01, RNF-02)"
            >
              {state.isOnline ? (
                <>
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <Wifi className="h-4 w-4" />
                  <span>Online</span>
                </>
              ) : (
                <>
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <WifiOff className="h-4 w-4" />
                  <span>Offline (Local)</span>
                </>
              )}
            </button>
          </div>

          {/* Right Controls: Sunlight contrast toggle + Sync status + Authenticated Profile */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleSunlightMode}
              className="ot-btn-secondary inline-flex min-h-[48px] items-center gap-2 rounded-xl px-3 text-sm font-medium"
              title="Alternar Modo Sol Forte / Campo Noturno (RNF-07)"
            >
              {state.sunlightMode ? (
                <>
                  <Moon className="h-4 w-4" />
                  <span className="hidden md:inline">Modo Escuro</span>
                </>
              ) : (
                <>
                  <Sun className="h-4 w-4 text-amber-300" />
                  <span className="hidden md:inline">Modo Sol</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={triggerSync}
              className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl border px-3 py-1.5 text-xs sm:text-sm font-medium transition ${
                pendingSyncCount > 0 || !state.isOnline
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                  : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
              }`}
              title="Status de sincronização e criptografia HTTPS/TLS (RNF-02, RNF-14)"
            >
              {pendingSyncCount > 0 ? (
                <>
                  <RefreshCw className="h-4 w-4" />
                  <span>{pendingSyncCount} pendente(s) • Salvo offline</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>{state.syncSuccessRate}% Sincronizado • TLS Seguro</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenAuth}
              className="ot-btn-secondary inline-flex min-h-[48px] items-center gap-2.5 rounded-xl px-3.5 py-1.5 text-left"
              title="Autenticar ou trocar usuário por credenciais (RF-30 / RNF-12)"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600/30 text-sm font-bold text-emerald-300">
                {activeUser.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="leading-tight">
                <span className="block text-sm font-semibold">
                  {activeUser.name} - {ROLE_LABELS[activeUser.role]}
                </span>
                <span className="ot-muted hidden sm:block text-xs">{propLabel}</span>
              </span>
              <ChevronDown className="ot-muted h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Body: Left Sidebar + Content */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col lg:flex-row">
        <aside className="no-print ot-sidebar w-full border-b lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r p-2.5 lg:p-3">
          <nav
            aria-label="Navegação principal"
            className="flex gap-1.5 overflow-x-auto lg:flex-col"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex min-h-[48px] shrink-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm sm:text-base font-medium transition ${
                    isActive
                      ? "border border-emerald-400/60 bg-emerald-500/20 text-emerald-200 shadow-sm"
                      : "ot-muted border border-transparent hover:bg-emerald-500/10 hover:text-current"
                  }`}
                >
                  <Icon className={`h-5 w-5 shrink-0 ${isActive ? "text-emerald-400" : ""}`} />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Discrete Offline & Last Sync Footer on Desktop Sidebar */}
          <div className="ot-card mt-4 hidden rounded-xl p-3 text-xs lg:block">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-400">
              <Lock className="h-3.5 w-3.5" />
              <span>PWA Offline-First</span>
            </div>
            <p className="ot-muted mt-1">
              Última sinc.: {formatDateBr(state.lastSyncAt)}{" "}
              {state.lastSyncAt.slice(11, 16)}
            </p>
            <p className="ot-muted mt-0.5">
              Fila local: {pendingSyncCount} pendente(s)
            </p>
          </div>
        </aside>

        <main className="flex-1 p-3 sm:p-5 lg:p-6 overflow-x-hidden">{children}</main>
      </div>

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="no-print fixed bottom-4 right-4 z-50 flex max-w-md flex-col gap-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-xl ${
                t.kind === "error"
                  ? "border-rose-500/60 bg-rose-950/95 text-rose-100"
                  : t.kind === "success"
                  ? "border-emerald-500/60 bg-emerald-950/95 text-emerald-100"
                  : "border-amber-500/60 bg-amber-950/95 text-amber-100"
              }`}
            >
              {t.kind === "error" ? (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              ) : t.kind === "success" ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              ) : (
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              )}
              <span className="flex-1">{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="p-1 opacity-75 hover:opacity-100"
                aria-label="Fechar aviso"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Credential Authentication Modal (RF-30, RNF-12) */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="ot-card w-full max-w-lg rounded-2xl p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-emerald-400" />
                <h2 className="text-lg font-bold">Autenticação por Perfil (RNF-12)</h2>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="ot-btn-secondary flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl"
                aria-label="Fechar autenticação"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="ot-muted mb-4 text-sm">
              A troca de perfil exige autenticação por credencial e PIN para garantir 100% de controle de acesso conforme o papel na propriedade.
            </p>

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-sm font-semibold">Usuário / Perfil</label>
                <select
                  value={selectedCode}
                  onChange={(e) => {
                    setSelectedCode(e.target.value);
                    setAuthError(null);
                  }}
                  className="ot-input w-full rounded-xl px-3 text-base"
                >
                  {state.users
                    .filter((u) => u.active)
                    .map((u) => (
                      <option key={u.id} value={u.credentialCode}>
                        {u.name} — {ROLE_LABELS[u.role]} (usuário: {u.credentialCode})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold">PIN de Acesso</label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  className="ot-input w-full rounded-xl px-3 text-base"
                  placeholder="Digite o PIN do perfil"
                  required
                />
              </div>

              {authError && (
                <div className="rounded-xl border border-rose-500/50 bg-rose-500/15 p-3 text-sm text-rose-200">
                  {authError}
                </div>
              )}

              <div className="ot-surface rounded-xl p-3 text-xs">
                <p className="mb-1.5 font-semibold text-emerald-300">
                  Credenciais de demonstração (toque para preencher e testar):
                </p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {state.users
                    .filter((u) => u.active)
                    .map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          setSelectedCode(u.credentialCode);
                          setPinInput(u.demoPinHint);
                          setAuthError(null);
                        }}
                        className="ot-btn-secondary flex min-h-[48px] items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs"
                      >
                        <span className="font-semibold">{ROLE_LABELS[u.role]}</span>
                        <span className="ot-muted">
                          {u.credentialCode} / PIN {u.demoPinHint}
                        </span>
                      </button>
                    ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(false)}
                  className="ot-btn-secondary rounded-xl px-4 font-semibold"
                >
                  Cancelar
                </button>
                <button type="submit" className="ot-btn-primary rounded-xl px-5 font-semibold">
                  Autenticar e Entrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
