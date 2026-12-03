"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  canUserPerform,
  getDeniedReason,
  hashPinSync,
  isIdentifierUnique,
  NEXT_SOIL_STATE,
  PermissionAction,
  REGROWTH_STANDARD_DAYS,
  todayIso,
  validateConnectedSectors,
} from "@/lib/domain-rules";
import { createSeedState } from "@/lib/seed-data";
import {
  clearAllPersistedState,
  estimateStateBytes,
  loadPersistedState,
  persistState,
} from "@/lib/storage";
import type {
  AnimalOrLot,
  AppDataState,
  CropType,
  FenceRecord,
  ManagementType,
  NavTab,
  PropertyData,
  RainRecord,
  SanitaryRecord,
  Sector,
  SoilState,
  SyncQueueItem,
  TeamUser,
  UserRole,
  WaterSource,
} from "@/types/domain";

export interface ActionResult {
  ok: boolean;
  message: string;
}

interface ToastMessage {
  id: string;
  kind: "success" | "error" | "info";
  text: string;
}

interface AppContextValue {
  state: AppDataState;
  hydrated: boolean;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  activeUser: TeamUser;
  can: (action: PermissionAction) => boolean;
  lastResponseMs: number;
  dataBytes: number;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (kind: ToastMessage["kind"], text: string) => void;

  // Conexão & Sincronização (RNF-01, RNF-02, RNF-09, RNF-14)
  toggleOnline: (online?: boolean) => void;
  triggerSync: () => void;
  toggleSunlightMode: () => void;

  // Autenticação & Equipe (RF-30, RN-08, RNF-12)
  authenticateAndSwitchUser: (credentialCode: string, pin: string) => ActionResult;
  createTeamUser: (name: string, role: UserRole, credentialCode: string, pin: string) => ActionResult;
  updateUserRole: (userId: string, newRole: UserRole) => ActionResult;
  deleteTeamUser: (userId: string) => ActionResult;

  // Propriedade & Mapa 2D (RF-01..RF-04, RF-06, RF-15, RF-24, RF-25, RF-32, RF-33, RN-04, RN-08)
  saveProperty: (data: Omit<PropertyData, "id" | "updatedAt">) => ActionResult;
  addSector: (nome: string) => ActionResult;
  splitSector: (sectorId: string, direction: "vertical" | "horizontal", nameA: string, nameB: string) => ActionResult;
  deleteOrArchiveSector: (sectorId: string, mode: "archive" | "delete") => ActionResult;
  upsertWaterSource: (source: Omit<WaterSource, "id" | "updatedAt"> & { id?: string }) => ActionResult;
  deleteWaterSource: (id: string) => ActionResult;
  addFenceRecord: (fence: Omit<FenceRecord, "id">) => ActionResult;

  // Chuvas (RF-05, RF-22, RN-02)
  addRainRecord: (sectorId: string, date: string, mm: number, note?: string) => ActionResult;

  // Rebanho & Sanidade (RF-08..RF-14, RF-27..RF-29, RN-01, RN-04, RN-05, RN-F01)
  saveAnimal: (
    payload: Omit<AnimalOrLot, "id" | "sanitaryHistory" | "archived"> & { id?: string }
  ) => ActionResult;
  archiveOrDeleteAnimal: (animalId: string, mode: "archive" | "delete") => ActionResult;
  addSanitaryRecord: (
    animalId: string,
    record: Omit<SanitaryRecord, "id" | "authorName" | "authorRole">
  ) => ActionResult;

  // Solo, Culturas, Pousio e Rebrote (RF-16..RF-23, RF-26, RN-03, RN-06, RN-07, RNF-10)
  advanceSoilState: (
    sectorId: string,
    options?: {
      crop?: CropType;
      cropCustomName?: string;
      plantingDate?: string;
      note?: string;
    }
  ) => ActionResult;
  updateManualHarvestDate: (sectorId: string, manualDate: string) => ActionResult;
  addGrowthRecord: (sectorId: string, date: string, heightCm: number, note: string) => ActionResult;
  addManagementRecord: (sectorId: string, date: string, type: ManagementType, note: string) => ActionResult;
  updateNextActivity: (sectorId: string, nextActivity: string, nextActivityDate: string) => ActionResult;
  startRegrowthPeriod: (sectorId: string, startDate: string, days?: number) => ActionResult;
  startFallowOrPrepare: (sectorId: string, action: "start_fallow" | "new_prep", date: string) => ActionResult;
  addSectorTechnicalNote: (sectorId: string, note: string) => ActionResult;

  // LGPD (RNF-14)
  updateLgpdConsent: (consentGiven: boolean) => void;
  requestLgpdDeletion: (reason: string) => ActionResult;
  executeLocalDataWipe: (restoreDemoSeed: boolean) => Promise<ActionResult>;
}

const AppContext = createContext<AppContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppDataState>(() => createSeedState());
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>("inicio");
  const [lastResponseMs, setLastResponseMs] = useState(8);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const syncingRef = useRef(false);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((kind: ToastMessage["kind"], text: string) => {
    const id = makeId("toast");
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  // Hydrate from IndexedDB / localStorage on mount
  useEffect(() => {
    let active = true;
    const t0 = performance.now();
    loadPersistedState().then((saved) => {
      if (!active) return;
      if (saved && Array.isArray(saved.users) && saved.users.length > 0) {
        setState(saved);
      }
      setLastResponseMs(Math.max(1, Math.round(performance.now() - t0)));
      setHydrated(true);
    });

    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // SW optional in dev
      });
    }

    return () => {
      active = false;
    };
  }, []);

  // Persist every state change locally (RNF-01, RNF-09)
  useEffect(() => {
    if (!hydrated) return;
    persistState(state);
  }, [state, hydrated]);

  // Real browser connectivity listener
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onOffline = () => {
      setState((prev) => ({ ...prev, isOnline: false }));
    };
    window.addEventListener("offline", onOffline);
    return () => window.removeEventListener("offline", onOffline);
  }, []);

  const activeUser = useMemo(() => {
    return (
      state.users.find((u) => u.id === state.activeUserId) ??
      state.users[0]
    );
  }, [state.users, state.activeUserId]);

  const can = useCallback(
    (action: PermissionAction) => canUserPerform(activeUser.role, action),
    [activeUser.role]
  );

  const runMutate = useCallback(
    (
      entity: string,
      action: string,
      summary: string,
      updater: (prev: AppDataState) => AppDataState
    ) => {
      const t0 = performance.now();
      setState((prev) => {
        const next = updater(prev);
        const nowIso = new Date().toISOString();
        const idempotencyKey = `${entity}:${action}:${summary}:${nowIso.slice(0, 16)}`;
        const alreadyQueued = next.syncQueue.some(
          (item) => item.idempotencyKey === idempotencyKey && !item.synced
        );

        let queue = next.syncQueue;
        if (!alreadyQueued) {
          const entry: SyncQueueItem = {
            id: makeId("sq"),
            idempotencyKey,
            entity,
            action,
            summary,
            timestamp: nowIso,
            synced: next.isOnline,
          };
          queue = [entry, ...next.syncQueue].slice(0, 40);
        }

        return {
          ...next,
          syncQueue: queue,
          lastSyncAt: next.isOnline ? nowIso : next.lastSyncAt,
          syncSuccessRate: next.isOnline ? 100 : next.syncSuccessRate,
        };
      });
      setLastResponseMs(Math.max(1, Math.round(performance.now() - t0)));
    },
    []
  );

  const requirePerm = useCallback(
    (action: PermissionAction): ActionResult | null => {
      if (!canUserPerform(activeUser.role, action)) {
        const msg = getDeniedReason(activeUser.role, action);
        notify("error", msg);
        return { ok: false, message: msg };
      }
      return null;
    },
    [activeUser.role, notify]
  );

  const triggerSync = useCallback(() => {
    if (syncingRef.current) return;
    if (!state.isOnline) {
      notify("info", "Modo Offline ativo: os registros permanecem salvos localmente até reconectar.");
      return;
    }
    syncingRef.current = true;
    const t0 = performance.now();
    setState((prev) => {
      // Deduplicate by idempotencyKey (RNF-02)
      const seen = new Set<string>();
      const deduped = prev.syncQueue.filter((item) => {
        if (seen.has(item.idempotencyKey)) return false;
        seen.add(item.idempotencyKey);
        return true;
      });
      return {
        ...prev,
        lastSyncAt: new Date().toISOString(),
        syncSuccessRate: 100,
        syncQueue: deduped.map((i) => ({ ...i, synced: true })),
      };
    });
    setLastResponseMs(Math.max(1, Math.round(performance.now() - t0)));
    notify("success", "Sincronização TLS segura concluída (100% sem duplicatas).");
    setTimeout(() => {
      syncingRef.current = false;
    }, 300);
  }, [notify, state.isOnline]);

  const toggleOnline = useCallback(
    (forceOnline?: boolean) => {
      setState((prev) => {
        const nextOnline = typeof forceOnline === "boolean" ? forceOnline : !prev.isOnline;
        const pendingCount = prev.syncQueue.filter((i) => !i.synced).length;
        const nowIso = new Date().toISOString();

        if (nextOnline) {
          // RNF-02: Auto sync with deduplication when returning Online
          const seen = new Set<string>();
          const deduped = prev.syncQueue.filter((item) => {
            if (seen.has(item.idempotencyKey)) return false;
            seen.add(item.idempotencyKey);
            return true;
          });
          setTimeout(() => {
            notify(
              "success",
              pendingCount > 0
                ? `Conexão restabelecida: ${pendingCount} registro(s) pendente(s) sincronizado(s) via HTTPS/TLS.`
                : "Modo Online ativo: conexão criptografada HTTPS/TLS."
            );
          }, 50);
          return {
            ...prev,
            isOnline: true,
            lastSyncAt: nowIso,
            syncSuccessRate: 100,
            syncQueue: deduped.map((i) => ({ ...i, synced: true })),
          };
        }

        setTimeout(() => {
          notify("info", "Modo Offline ativado: todas as operações continuam 100% locais.");
        }, 50);
        return { ...prev, isOnline: false };
      });
    },
    [notify]
  );

  const toggleSunlightMode = useCallback(() => {
    setState((prev) => ({ ...prev, sunlightMode: !prev.sunlightMode }));
  }, []);

  // Auth & Team (RF-30, RN-08, RNF-12)
  const authenticateAndSwitchUser = useCallback(
    (credentialCode: string, pin: string): ActionResult => {
      const code = credentialCode.trim().toLowerCase();
      const user = state.users.find(
        (u) => u.active && u.credentialCode.toLowerCase() === code
      );
      if (!user) {
        const msg = "Credencial não encontrada na equipe da propriedade.";
        notify("error", msg);
        return { ok: false, message: msg };
      }
      if (user.pinHash !== hashPinSync(pin)) {
        const msg = "PIN/senha incorreto. Acesso bloqueado (RNF-12).";
        notify("error", msg);
        return { ok: false, message: msg };
      }
      setState((prev) => ({ ...prev, activeUserId: user.id }));
      const msg = `Sessão autenticada: ${user.name} (${user.role}).`;
      notify("success", msg);
      return { ok: true, message: msg };
    },
    [notify, state.users]
  );

  const createTeamUser = useCallback(
    (name: string, role: UserRole, credentialCode: string, pin: string): ActionResult => {
      const denied = requirePerm("manage_team");
      if (denied) return denied;
      const cleanName = name.trim();
      const cleanCode = credentialCode.trim().toLowerCase();
      if (!cleanName || !cleanCode || pin.trim().length < 4) {
        return { ok: false, message: "RN-F02: Informe nome, código de acesso e PIN com 4+ dígitos." };
      }
      if (state.users.some((u) => u.credentialCode.toLowerCase() === cleanCode)) {
        return { ok: false, message: "Código de acesso já utilizado por outro membro." };
      }
      const newUser: TeamUser = {
        id: makeId("usr"),
        name: cleanName,
        role,
        credentialCode: cleanCode,
        pinHash: hashPinSync(pin),
        demoPinHint: pin.trim(),
        active: true,
        createdAt: todayIso(),
      };
      runMutate("equipe", "criar", `Novo usuário ${cleanName} (${role})`, (prev) => ({
        ...prev,
        users: [...prev.users, newUser],
      }));
      notify("success", `Membro ${cleanName} cadastrado com sucesso.`);
      return { ok: true, message: "Membro adicionado." };
    },
    [notify, requirePerm, runMutate, state.users]
  );

  const updateUserRole = useCallback(
    (userId: string, newRole: UserRole): ActionResult => {
      const denied = requirePerm("manage_permissions");
      if (denied) return denied;
      if (userId === activeUser.id && newRole !== "proprietario") {
        return { ok: false, message: "Não é possível rebaixar o próprio perfil de Proprietário ativo." };
      }
      runMutate("equipe", "permissao", `Perfil atualizado para ${newRole}`, (prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === userId ? { ...u, role: newRole } : u)),
      }));
      notify("success", "Permissão de perfil atualizada pelo Proprietário.");
      return { ok: true, message: "Permissão atualizada." };
    },
    [activeUser.id, notify, requirePerm, runMutate]
  );

  const deleteTeamUser = useCallback(
    (userId: string): ActionResult => {
      const denied = requirePerm("manage_team");
      if (denied) return denied;
      if (userId === activeUser.id) {
        return { ok: false, message: "Não é possível remover o usuário atualmente autenticado." };
      }
      runMutate("equipe", "remover", `Remoção controlada de membro ${userId}`, (prev) => ({
        ...prev,
        users: prev.users.filter((u) => u.id !== userId),
      }));
      notify("success", "Membro removido preservando a autoria nos registros históricos.");
      return { ok: true, message: "Membro removido." };
    },
    [activeUser.id, notify, requirePerm, runMutate]
  );

  // Property & Map 2D
  const saveProperty = useCallback(
    (data: Omit<PropertyData, "id" | "updatedAt">): ActionResult => {
      const denied = requirePerm("edit_property");
      if (denied) return denied;
      if (
        !data.nome.trim() ||
        !data.municipio.trim() ||
        data.frenteM <= 0 ||
        data.fundoM <= 0 ||
        data.lateralEsquerdaM <= 0 ||
        data.lateralDireitaM <= 0
      ) {
        return {
          ok: false,
          message: "RN-F02 / RF-03: Preencha nome, município e medidas lineares positivas (> 0 m).",
        };
      }
      runMutate("propriedade", "salvar", data.nome.trim(), (prev) => ({
        ...prev,
        property: {
          id: prev.property?.id ?? makeId("prop"),
          ...data,
          nome: data.nome.trim(),
          municipio: data.municipio.trim(),
          uf: data.uf.trim().toUpperCase(),
          responsavel: data.responsavel.trim(),
          updatedAt: new Date().toISOString(),
        },
      }));
      notify("success", "Dados e medidas da propriedade salvos com cálculo em hectares atualizado.");
      return { ok: true, message: "Propriedade salva." };
    },
    [notify, requirePerm, runMutate]
  );

  const addSector = useCallback(
    (nome: string): ActionResult => {
      const denied = requirePerm("edit_sectors");
      if (denied) return denied;
      const clean = nome.trim();
      if (!clean) {
        return { ok: false, message: "Informe o nome do novo setor/piquete." };
      }
      const activeSectors = state.sectors.filter((s) => !s.archived);
      if (activeSectors.some((s) => s.nome.toLowerCase() === clean.toLowerCase())) {
        return { ok: false, message: "Já existe um setor ativo com esse nome." };
      }
      // Divide the largest existing sector so the new sector stays cleanly inside the 2D perimeter
      const target = [...activeSectors].sort((a, b) => b.w * b.h - a.w * a.h)[0];
      const newId = makeId("sec");

      runMutate("setor", "criar", `Novo setor ${clean} (Mata Nativa)`, (prev) => {
        if (!target) {
          const fresh: Sector = {
            id: newId,
            nome: clean,
            x: 0,
            y: 0,
            w: 1000,
            h: 1000,
            soilState: "Mata Nativa",
            soilHistory: [],
            growthRecords: [],
            managementRecords: [],
            technicalNotes: [],
          };
          return { ...prev, sectors: [...prev.sectors, fresh] };
        }
        const splitVert = target.w >= target.h;
        const updatedTarget: Sector = splitVert
          ? { ...target, w: Math.floor(target.w / 2) }
          : { ...target, h: Math.floor(target.h / 2) };
        const added: Sector = {
          id: newId,
          nome: clean,
          x: splitVert ? target.x + Math.floor(target.w / 2) : target.x,
          y: splitVert ? target.y : target.y + Math.floor(target.h / 2),
          w: splitVert ? target.w - Math.floor(target.w / 2) : target.w,
          h: splitVert ? target.h : target.h - Math.floor(target.h / 2),
          soilState: "Mata Nativa",
          soilHistory: [],
          growthRecords: [],
          managementRecords: [],
          technicalNotes: [],
        };
        return {
          ...prev,
          sectors: prev.sectors.map((s) => (s.id === target.id ? updatedTarget : s)).concat(added),
        };
      });
      notify("success", `Setor "${clean}" criado em Mata Nativa (RN-06).`);
      return { ok: true, message: "Setor criado." };
    },
    [notify, requirePerm, runMutate, state.sectors]
  );

  const splitSector = useCallback(
    (
      sectorId: string,
      direction: "vertical" | "horizontal",
      nameA: string,
      nameB: string
    ): ActionResult => {
      const denied = requirePerm("edit_sectors");
      if (denied) return denied;
      const target = state.sectors.find((s) => s.id === sectorId && !s.archived);
      if (!target) return { ok: false, message: "Setor não encontrado." };
      if (target.w < 120 && direction === "vertical") {
        return { ok: false, message: "Largura mínima atingida para divisão vertical." };
      }
      if (target.h < 120 && direction === "horizontal") {
        return { ok: false, message: "Altura mínima atingida para divisão horizontal." };
      }

      const labelA = nameA.trim() || `${target.nome} A`;
      const labelB = nameB.trim() || `${target.nome} B`;
      const newId = makeId("sec");

      runMutate("setor", "dividir", `Divisão de ${target.nome} em ${labelA} e ${labelB}`, (prev) => {
        const partA: Sector =
          direction === "vertical"
            ? { ...target, nome: labelA, w: Math.floor(target.w / 2) }
            : { ...target, nome: labelA, h: Math.floor(target.h / 2) };

        const partB: Sector = {
          id: newId,
          nome: labelB,
          x: direction === "vertical" ? target.x + Math.floor(target.w / 2) : target.x,
          y: direction === "vertical" ? target.y : target.y + Math.floor(target.h / 2),
          w: direction === "vertical" ? target.w - Math.floor(target.w / 2) : target.w,
          h: direction === "vertical" ? target.h : target.h - Math.floor(target.h / 2),
          soilState: "Mata Nativa",
          soilHistory: [],
          growthRecords: [],
          managementRecords: [],
          technicalNotes: [],
        };

        return {
          ...prev,
          sectors: prev.sectors.map((s) => (s.id === sectorId ? partA : s)).concat(partB),
        };
      });

      notify("success", `Subdivisão concluída: ${labelA} + ${labelB} (novo setor em Mata Nativa).`);
      return { ok: true, message: "Setor dividido." };
    },
    [notify, requirePerm, runMutate, state.sectors]
  );

  const deleteOrArchiveSector = useCallback(
    (sectorId: string, mode: "archive" | "delete"): ActionResult => {
      const denied = requirePerm("edit_sectors");
      if (denied) return denied;
      const activeCount = state.sectors.filter((s) => !s.archived).length;
      if (activeCount <= 1) {
        return { ok: false, message: "A propriedade deve manter ao menos 1 setor ativo." };
      }

      runMutate("setor", mode, `Integridade setor ${sectorId} (${mode})`, (prev) => {
        const nextSectors =
          mode === "archive"
            ? prev.sectors.map((s) => (s.id === sectorId ? { ...s, archived: true } : s))
            : prev.sectors.filter((s) => s.id !== sectorId);

        // Preserve historical rain records (RN-04 / RN-F01 keep sectorNameSnapshot)
        // Unlink animals from removed/archived sector cleanly
        const nextAnimals = prev.animals.map((a) => {
          if (!a.sectorIds.includes(sectorId)) return a;
          const remaining = a.sectorIds.filter((id) => id !== sectorId);
          return {
            ...a,
            sectorIds: remaining,
            allocationType: remaining.length > 0 ? ("setores" as const) : ("sem_terreno" as const),
          };
        });

        return {
          ...prev,
          sectors: nextSectors,
          animals: nextAnimals,
        };
      });

      notify(
        "success",
        mode === "archive"
          ? "Setor arquivado preservando históricos de chuva e solo (RN-04)."
          : "Setor removido com preservação do histórico pluviométrico (RN-F01)."
      );
      return { ok: true, message: "Operação concluída." };
    },
    [notify, requirePerm, runMutate, state.sectors]
  );

  const upsertWaterSource = useCallback(
    (source: Omit<WaterSource, "id" | "updatedAt"> & { id?: string }): ActionResult => {
      const denied = requirePerm("edit_water");
      if (denied) return denied;
      if (!source.nome.trim()) {
        return { ok: false, message: "Informe o nome da fonte de água." };
      }
      const pct = Math.max(0, Math.min(100, Number(source.levelPercent)));
      runMutate("agua", source.id ? "editar" : "criar", source.nome.trim(), (prev) => {
        const entry: WaterSource = {
          id: source.id ?? makeId("wat"),
          nome: source.nome.trim(),
          type: source.type,
          x: Math.max(20, Math.min(980, source.x)),
          y: Math.max(20, Math.min(980, source.y)),
          sectorId: source.sectorId,
          levelStatus: source.levelStatus,
          levelPercent: pct,
          observation: source.observation.trim(),
          updatedAt: todayIso(),
        };
        const exists = prev.waterSources.some((w) => w.id === entry.id);
        return {
          ...prev,
          waterSources: exists
            ? prev.waterSources.map((w) => (w.id === entry.id ? entry : w))
            : [...prev.waterSources, entry],
        };
      });
      notify("success", `Fonte de água "${source.nome}" atualizada.`);
      return { ok: true, message: "Fonte de água salva." };
    },
    [notify, requirePerm, runMutate]
  );

  const deleteWaterSource = useCallback(
    (id: string): ActionResult => {
      const denied = requirePerm("edit_water");
      if (denied) return denied;
      runMutate("agua", "excluir", `Remoção fonte ${id}`, (prev) => ({
        ...prev,
        waterSources: prev.waterSources.filter((w) => w.id !== id),
      }));
      notify("success", "Fonte de água removida do mapa.");
      return { ok: true, message: "Removida." };
    },
    [notify, requirePerm, runMutate]
  );

  const addFenceRecord = useCallback(
    (fence: Omit<FenceRecord, "id">): ActionResult => {
      const denied = requirePerm("edit_fences");
      if (denied) return denied;
      if (!fence.label.trim() || !fence.material.trim() || fence.year < 1950) {
        return { ok: false, message: "RN-F02: Informe trecho da cerca, ano válido e material." };
      }
      runMutate("cerca", "registrar", fence.label.trim(), (prev) => ({
        ...prev,
        fences: [{ id: makeId("fnc"), ...fence }, ...prev.fences],
      }));
      notify("success", "Registro de manutenção de cerca salvo.");
      return { ok: true, message: "Cerca registrada." };
    },
    [notify, requirePerm, runMutate]
  );

  // Rain (RF-05, RN-02)
  const addRainRecord = useCallback(
    (sectorId: string, date: string, mm: number, note?: string): ActionResult => {
      const denied = requirePerm("record_rain");
      if (denied) return denied;
      const sector = state.sectors.find((s) => s.id === sectorId && !s.archived);
      if (!sector) {
        return { ok: false, message: "RN-02: Selecione um setor válido da propriedade." };
      }
      if (!date || Number.isNaN(new Date(`${date}T12:00:00`).getTime())) {
        return { ok: false, message: "RN-02: Informe uma data válida." };
      }
      if (!Number.isFinite(mm) || mm <= 0) {
        return { ok: false, message: "RN-02: O volume de chuva em mm deve ser maior que zero." };
      }
      const rec: RainRecord = {
        id: makeId("rn"),
        sectorId: sector.id,
        sectorNameSnapshot: sector.nome,
        date,
        mm: Number(mm.toFixed(1)),
        note: note?.trim() || undefined,
        createdBy: activeUser.name,
        createdAt: new Date().toISOString(),
      };
      runMutate("chuva", "registrar", `${rec.mm} mm em ${sector.nome}`, (prev) => ({
        ...prev,
        rainRecords: [rec, ...prev.rainRecords],
      }));
      notify("success", `Chuva de ${rec.mm} mm salva em ${sector.nome}.`);
      return { ok: true, message: "Chuva registrada." };
    },
    [activeUser.name, notify, requirePerm, runMutate, state.sectors]
  );

  // Livestock (RF-08..RF-14, RF-27..RF-29, RN-01, RN-04, RN-05)
  const saveAnimal = useCallback(
    (
      payload: Omit<AnimalOrLot, "id" | "sanitaryHistory" | "archived"> & { id?: string }
    ): ActionResult => {
      const isMoveOnly =
        Boolean(payload.id) && canUserPerform(activeUser.role, "move_animals");
      if (!canUserPerform(activeUser.role, "manage_animals") && !isMoveOnly) {
        const msg = getDeniedReason(activeUser.role, "manage_animals");
        notify("error", msg);
        return { ok: false, message: msg };
      }

      if (!payload.identifier.trim()) {
        return { ok: false, message: "RN-01: Informe brinco ou código identificador." };
      }
      if (!isIdentifierUnique(payload.identifier, state.animals, payload.id)) {
        return {
          ok: false,
          message: `RN-01: O identificador "${payload.identifier}" já está em uso por outro animal/lote ativo.`,
        };
      }
      if (payload.allocationType === "outros" && !payload.thirdPartyPastureDesc?.trim()) {
        return {
          ok: false,
          message: "RF-28: Informe a descrição do pasto de terceiros em 'Outros'.",
        };
      }

      if (payload.allocationType === "setores") {
        if (payload.sectorIds.length === 0) {
          return { ok: false, message: "Selecione ao menos um setor ou escolha Sem Terreno / Outros." };
        }
        const selected = state.sectors.filter(
          (s) => !s.archived && payload.sectorIds.includes(s.id)
        );
        const adj = validateConnectedSectors(selected);
        if (!adj.valid) {
          notify("error", adj.reason || "Setores não são vizinhos.");
          return { ok: false, message: adj.reason || "Setores não são vizinhos." };
        }
      }

      runMutate(
        "rebanho",
        payload.id ? "editar" : "criar",
        `${payload.identifier.trim().toUpperCase()} (${payload.species})`,
        (prev) => {
          const existing = payload.id
            ? prev.animals.find((a) => a.id === payload.id)
            : undefined;
          const record: AnimalOrLot = {
            id: existing?.id ?? makeId("an"),
            identifier: payload.identifier.trim().toUpperCase(),
            isLot: payload.isLot,
            quantity: payload.isLot ? Math.max(1, payload.quantity) : 1,
            species: payload.species,
            category: payload.category.trim() || (payload.isLot ? "Lote" : "Adulto"),
            breed: payload.breed.trim() || "Mestiço",
            birthDate: payload.birthDate || todayIso(),
            allocationType: payload.allocationType,
            sectorIds: payload.allocationType === "setores" ? payload.sectorIds : [],
            thirdPartyPastureDesc:
              payload.allocationType === "outros"
                ? payload.thirdPartyPastureDesc?.trim()
                : undefined,
            sanitaryHistory: existing?.sanitaryHistory ?? [],
            archived: false,
          };
          return {
            ...prev,
            animals: existing
              ? prev.animals.map((a) => (a.id === existing.id ? record : a))
              : [record, ...prev.animals],
          };
        }
      );

      notify("success", `Cadastro de ${payload.identifier.toUpperCase()} salvo.`);
      return { ok: true, message: "Animal/lote salvo." };
    },
    [activeUser.role, notify, runMutate, state.animals, state.sectors]
  );

  const archiveOrDeleteAnimal = useCallback(
    (animalId: string, mode: "archive" | "delete"): ActionResult => {
      const denied = requirePerm("delete_animals");
      if (denied) return denied;
      runMutate("rebanho", mode, `Registro ${animalId} (${mode})`, (prev) => ({
        ...prev,
        animals:
          mode === "archive"
            ? prev.animals.map((a) =>
                a.id === animalId
                  ? {
                      ...a,
                      archived: true,
                      archivedAt: new Date().toISOString(),
                      archiveReason: "Arquivado com preservação do histórico sanitário (RN-04)",
                    }
                  : a
              )
            : prev.animals.filter((a) => a.id !== animalId),
      }));
      notify(
        "success",
        mode === "archive"
          ? "Animal/lote arquivado com histórico sanitário preservado (RN-04)."
          : "Registro removido definitivamente após confirmação explícita."
      );
      return { ok: true, message: "Operação realizada." };
    },
    [notify, requirePerm, runMutate]
  );

  const addSanitaryRecord = useCallback(
    (
      animalId: string,
      record: Omit<SanitaryRecord, "id" | "authorName" | "authorRole">
    ): ActionResult => {
      const actionNeeded: PermissionAction =
        record.kind === "recomendacao_tecnica" || record.kind === "observacao"
          ? "record_technical_note"
          : "record_vaccine";

      // Allow operador to record routine vaccines/observations as well as tecnico/proprietario
      const allowed =
        canUserPerform(activeUser.role, actionNeeded) ||
        (activeUser.role === "operador" && record.kind !== "recomendacao_tecnica");

      if (!allowed) {
        const msg = getDeniedReason(activeUser.role, actionNeeded);
        notify("error", msg);
        return { ok: false, message: msg };
      }

      if (!record.title.trim() || !record.date) {
        return { ok: false, message: "RN-F02: Informe descrição/produto e data do registro." };
      }

      runMutate("sanidade", record.kind, `${record.title.trim()}`, (prev) => ({
        ...prev,
        animals: prev.animals.map((a) =>
          a.id === animalId
            ? {
                ...a,
                sanitaryHistory: [
                  {
                    id: makeId("san"),
                    ...record,
                    title: record.title.trim(),
                    doseOrNote: record.doseOrNote.trim(),
                    authorName: activeUser.name,
                    authorRole: activeUser.role,
                  },
                  ...a.sanitaryHistory,
                ],
              }
            : a
        ),
      }));
      notify("success", "Registro sanitário adicionado ao histórico cronológico.");
      return { ok: true, message: "Sanidade registrada." };
    },
    [activeUser.name, activeUser.role, notify, runMutate]
  );

  // Soil & Crops (RF-16..RF-23, RF-26, RN-03, RN-06, RN-07)
  const advanceSoilState = useCallback(
    (
      sectorId: string,
      options?: {
        crop?: CropType;
        cropCustomName?: string;
        plantingDate?: string;
        note?: string;
      }
    ): ActionResult => {
      const denied = requirePerm("edit_soil");
      if (denied) return denied;
      const sector = state.sectors.find((s) => s.id === sectorId && !s.archived);
      if (!sector) return { ok: false, message: "RN-03: Setor inválido." };

      const targetState: SoilState = NEXT_SOIL_STATE[sector.soilState];
      if (targetState === "Plantada") {
        if (!options?.crop || !options?.plantingDate) {
          return {
            ok: false,
            message: "RN-06 / RF-17: Cultura e data de plantio são obrigatórias ao entrar em Plantada.",
          };
        }
      }

      runMutate("solo", "avancar", `${sector.nome}: ${sector.soilState} -> ${targetState}`, (prev) => ({
        ...prev,
        sectors: prev.sectors.map((s) => {
          if (s.id !== sectorId) return s;
          const isPostHarvest = targetState === "Pós-colheita";
          const isAnnual =
            s.crop === "Milho" || s.crop === "Feijão-caupi" || s.crop === "Outra";
          const isPasture = s.crop === "Capim" || s.crop === "Palma forrageira";

          return {
            ...s,
            soilState: targetState,
            crop: targetState === "Plantada" ? options?.crop : targetState === "Gradeada" ? undefined : s.crop,
            cropCustomName:
              targetState === "Plantada"
                ? options?.cropCustomName?.trim()
                : targetState === "Gradeada"
                ? undefined
                : s.cropCustomName,
            plantingDate:
              targetState === "Plantada"
                ? options?.plantingDate
                : targetState === "Gradeada"
                ? undefined
                : s.plantingDate,
            manualHarvestDate: targetState === "Gradeada" ? undefined : s.manualHarvestDate,
            // RN-07: Culturas anuais entram em pousio após pós-colheita; pastagens iniciam rebrote
            fallowActive: isPostHarvest && isAnnual ? true : targetState === "Gradeada" ? false : s.fallowActive,
            fallowStartDate:
              isPostHarvest && isAnnual ? todayIso() : targetState === "Gradeada" ? undefined : s.fallowStartDate,
            regrowthStartDate:
              isPostHarvest && isPasture ? todayIso() : s.regrowthStartDate,
            regrowthDays: isPostHarvest && isPasture ? REGROWTH_STANDARD_DAYS : s.regrowthDays,
            soilHistory: [
              {
                id: makeId("sh"),
                date: todayIso(),
                fromState: s.soilState,
                toState: targetState,
                note:
                  options?.note?.trim() ||
                  (targetState === "Plantada"
                    ? `Plantio de ${options?.crop}`
                    : `Transição de estado para ${targetState}`),
                authorName: activeUser.name,
              },
              ...s.soilHistory,
            ],
          };
        }),
      }));

      notify("success", `${sector.nome} avançou para ${targetState}.`);
      return { ok: true, message: "Estado do solo atualizado." };
    },
    [activeUser.name, notify, requirePerm, runMutate, state.sectors]
  );

  const updateManualHarvestDate = useCallback(
    (sectorId: string, manualDate: string): ActionResult => {
      const denied = requirePerm("edit_soil");
      if (denied) return denied;
      runMutate("solo", "ajuste_colheita", `Ajuste manual de colheita em ${sectorId}`, (prev) => ({
        ...prev,
        sectors: prev.sectors.map((s) =>
          s.id === sectorId ? { ...s, manualHarvestDate: manualDate || undefined } : s
        ),
      }));
      notify("success", "Estimativa de colheita atualizada no cronograma da área.");
      return { ok: true, message: "Estimativa salva." };
    },
    [notify, requirePerm, runMutate]
  );

  const addGrowthRecord = useCallback(
    (sectorId: string, date: string, heightCm: number, note: string): ActionResult => {
      const denied = requirePerm("edit_soil");
      if (denied) return denied;
      if (!date || !Number.isFinite(heightCm) || heightCm <= 0) {
        return { ok: false, message: "RN-03 / RN-F02: Informe data válida e altura (cm) positiva." };
      }
      runMutate("solo", "crescimento", `Altura ${heightCm} cm em ${sectorId}`, (prev) => ({
        ...prev,
        sectors: prev.sectors.map((s) =>
          s.id === sectorId
            ? {
                ...s,
                growthRecords: [
                  {
                    id: makeId("gr"),
                    date,
                    heightCm,
                    note: note.trim(),
                    authorName: activeUser.name,
                  },
                  ...s.growthRecords,
                ],
              }
            : s
        ),
      }));
      notify("success", "Acompanhamento de crescimento registrado.");
      return { ok: true, message: "Crescimento salvo." };
    },
    [activeUser.name, notify, requirePerm, runMutate]
  );

  const addManagementRecord = useCallback(
    (sectorId: string, date: string, type: ManagementType, note: string): ActionResult => {
      const denied = requirePerm("edit_soil");
      if (denied) return denied;
      if (!date) return { ok: false, message: "RN-03: Informe uma data válida." };
      runMutate("solo", "manejo", `${type} em ${sectorId}`, (prev) => ({
        ...prev,
        sectors: prev.sectors.map((s) =>
          s.id === sectorId
            ? {
                ...s,
                managementRecords: [
                  {
                    id: makeId("mg"),
                    date,
                    type,
                    note: note.trim(),
                    authorName: activeUser.name,
                  },
                  ...s.managementRecords,
                ],
              }
            : s
        ),
      }));
      notify("success", `Manejo (${type}) registrado na área.`);
      return { ok: true, message: "Manejo salvo." };
    },
    [activeUser.name, notify, requirePerm, runMutate]
  );

  const updateNextActivity = useCallback(
    (sectorId: string, nextActivity: string, nextActivityDate: string): ActionResult => {
      const denied = requirePerm("edit_soil");
      if (denied) return denied;
      if (!nextActivity.trim()) {
        return { ok: false, message: "Descreva a próxima atividade planejada." };
      }
      runMutate("solo", "proxima_atividade", nextActivity.trim(), (prev) => ({
        ...prev,
        sectors: prev.sectors.map((s) =>
          s.id === sectorId
            ? { ...s, nextActivity: nextActivity.trim(), nextActivityDate }
            : s
        ),
      }));
      notify("success", "Próxima atividade planejada salva.");
      return { ok: true, message: "Atividade salva." };
    },
    [notify, requirePerm, runMutate]
  );

  const startRegrowthPeriod = useCallback(
    (sectorId: string, startDate: string, days = REGROWTH_STANDARD_DAYS): ActionResult => {
      const denied = requirePerm("edit_soil");
      if (denied) return denied;
      if (!startDate) return { ok: false, message: "Informe a data de saída do gado ou corte." };
      runMutate("solo", "rebrote", `Rebrote iniciado (${days}d) em ${sectorId}`, (prev) => ({
        ...prev,
        sectors: prev.sectors.map((s) =>
          s.id === sectorId
            ? { ...s, regrowthStartDate: startDate, regrowthDays: days }
            : s
        ),
      }));
      notify("success", `Período de descanso/rebrote (${days} dias) iniciado.`);
      return { ok: true, message: "Rebrote iniciado." };
    },
    [notify, requirePerm, runMutate]
  );

  const startFallowOrPrepare = useCallback(
    (sectorId: string, action: "start_fallow" | "new_prep", date: string): ActionResult => {
      const denied = requirePerm("edit_soil");
      if (denied) return denied;
      runMutate("solo", action, `${action} em ${sectorId}`, (prev) => ({
        ...prev,
        sectors: prev.sectors.map((s) => {
          if (s.id !== sectorId) return s;
          if (action === "start_fallow") {
            return {
              ...s,
              fallowActive: true,
              fallowStartDate: date || todayIso(),
              soilHistory: [
                {
                  id: makeId("sh"),
                  date: date || todayIso(),
                  fromState: s.soilState,
                  toState: s.soilState,
                  note: "Cultura anual encerrada: área colocada em pousio (RN-07)",
                  authorName: activeUser.name,
                },
                ...s.soilHistory,
              ],
            };
          }
          return {
            ...s,
            soilState: "Gradeada",
            crop: undefined,
            cropCustomName: undefined,
            plantingDate: undefined,
            manualHarvestDate: undefined,
            fallowActive: false,
            fallowStartDate: undefined,
            soilHistory: [
              {
                id: makeId("sh"),
                date: date || todayIso(),
                fromState: s.soilState,
                toState: "Gradeada",
                note: "Encerramento do pousio e novo preparo (Gradeada)",
                authorName: activeUser.name,
              },
              ...s.soilHistory,
            ],
          };
        }),
      }));
      notify(
        "success",
        action === "start_fallow"
          ? "Área colocada em pousio pós-colheita (RN-07)."
          : "Novo preparo iniciado: área retornou para Gradeada."
      );
      return { ok: true, message: "Ciclo atualizado." };
    },
    [activeUser.name, notify, requirePerm, runMutate]
  );

  const addSectorTechnicalNote = useCallback(
    (sectorId: string, note: string): ActionResult => {
      const denied = requirePerm("record_technical_note");
      if (denied) return denied;
      if (!note.trim()) return { ok: false, message: "Informe a recomendação técnica." };
      runMutate("solo", "nota_tecnica", `Recomendação técnica em ${sectorId}`, (prev) => ({
        ...prev,
        sectors: prev.sectors.map((s) =>
          s.id === sectorId
            ? {
                ...s,
                technicalNotes: [
                  {
                    id: makeId("tn"),
                    date: todayIso(),
                    authorName: activeUser.name,
                    authorRole: activeUser.role,
                    note: note.trim(),
                  },
                  ...s.technicalNotes,
                ],
              }
            : s
        ),
      }));
      notify("success", "Recomendação técnica registrada na área.");
      return { ok: true, message: "Recomendação salva." };
    },
    [activeUser.name, activeUser.role, notify, requirePerm, runMutate]
  );

  // LGPD (RNF-14)
  const updateLgpdConsent = useCallback(
    (consentGiven: boolean) => {
      runMutate("lgpd", "consentimento", `Consentimento LGPD: ${consentGiven}`, (prev) => ({
        ...prev,
        lgpd: {
          ...prev.lgpd,
          consentGiven,
          consentTimestamp: new Date().toISOString(),
        },
      }));
      notify("info", consentGiven ? "Consentimento LGPD confirmado." : "Consentimento LGPD revogado.");
    },
    [notify, runMutate]
  );

  const requestLgpdDeletion = useCallback(
    (reason: string): ActionResult => {
      runMutate("lgpd", "solicitacao_exclusao", "Pedido de exclusão LGPD", (prev) => ({
        ...prev,
        lgpd: {
          ...prev.lgpd,
          deletionRequested: true,
          deletionRequestDate: new Date().toISOString(),
          deletionRequestReason: reason.trim() || "Solicitação do titular dos dados",
        },
      }));
      notify("info", "Solicitação de exclusão LGPD registrada.");
      return { ok: true, message: "Solicitação registrada." };
    },
    [notify, runMutate]
  );

  const executeLocalDataWipe = useCallback(
    async (restoreDemoSeed: boolean): Promise<ActionResult> => {
      const denied = requirePerm("manage_lgpd");
      if (denied) return denied;
      await clearAllPersistedState();
      if (restoreDemoSeed) {
        const fresh = createSeedState();
        setState(fresh);
        await persistState(fresh);
        notify("success", "Dados locais restaurados para o cenário padrão.");
      } else {
        const blank: AppDataState = {
          ...createSeedState(),
          property: null,
          sectors: [],
          waterSources: [],
          fences: [],
          rainRecords: [],
          animals: [],
          syncQueue: [],
          lgpd: {
            consentGiven: false,
            consentTimestamp: new Date().toISOString(),
            deletionRequested: true,
            deletionRequestDate: new Date().toISOString(),
            deletionRequestReason: "Eliminação imediata executada (RNF-14)",
          },
        };
        setState(blank);
        await persistState(blank);
        notify("success", "Todos os dados operacionais locais foram eliminados (LGPD RNF-14).");
      }
      return { ok: true, message: "Eliminação concluída." };
    },
    [notify, requirePerm]
  );

  const dataBytes = useMemo(() => estimateStateBytes(state), [state]);

  const value: AppContextValue = {
    state,
    hydrated,
    activeTab,
    setActiveTab,
    activeUser,
    can,
    lastResponseMs,
    dataBytes,
    toasts,
    dismissToast,
    notify,
    toggleOnline,
    triggerSync,
    toggleSunlightMode,
    authenticateAndSwitchUser,
    createTeamUser,
    updateUserRole,
    deleteTeamUser,
    saveProperty,
    addSector,
    splitSector,
    deleteOrArchiveSector,
    upsertWaterSource,
    deleteWaterSource,
    addFenceRecord,
    addRainRecord,
    saveAnimal,
    archiveOrDeleteAnimal,
    addSanitaryRecord,
    advanceSoilState,
    updateManualHarvestDate,
    addGrowthRecord,
    addManagementRecord,
    updateNextActivity,
    startRegrowthPeriod,
    startFallowOrPrepare,
    addSectorTechnicalNote,
    updateLgpdConsent,
    requestLgpdDeletion,
    executeLocalDataWipe,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp deve ser usado dentro de AppProvider");
  return ctx;
}
