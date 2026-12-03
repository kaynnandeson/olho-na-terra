import type {
  AnimalOrLot,
  CropType,
  PropertyData,
  Sector,
  SoilState,
  UserRole,
} from "@/types/domain";

export const SOIL_STATES: SoilState[] = [
  "Mata Nativa",
  "Desmatada/Limpa",
  "Gradeada",
  "Plantada",
  "Pós-colheita",
];

export const NEXT_SOIL_STATE: Record<SoilState, SoilState> = {
  "Mata Nativa": "Desmatada/Limpa",
  "Desmatada/Limpa": "Gradeada",
  Gradeada: "Plantada",
  Plantada: "Pós-colheita",
  "Pós-colheita": "Gradeada",
};

export interface CropCycleConfig {
  label: CropType;
  cycleDays: number;
  marginDays: number;
  isAnnual: boolean;
  isPasture: boolean;
  description: string;
}

export const CROP_CONFIGS: Record<CropType, CropCycleConfig> = {
  Milho: {
    label: "Milho",
    cycleDays: 95,
    marginDays: 10,
    isAnnual: true,
    isPasture: false,
    description: "Ciclo anual regional (~95 dias), encerra em pousio/novo preparo.",
  },
  "Feijão-caupi": {
    label: "Feijão-caupi",
    cycleDays: 70,
    marginDays: 7,
    isAnnual: true,
    isPasture: false,
    description: "Feijão de corda do semiárido (~70 dias), encerra em pousio/novo preparo.",
  },
  "Palma forrageira": {
    label: "Palma forrageira",
    cycleDays: 210,
    marginDays: 21,
    isAnnual: false,
    isPasture: true,
    description: "Reserva forrageira perene (~210 dias para corte, com rebrote).",
  },
  Capim: {
    label: "Capim",
    cycleDays: 35,
    marginDays: 7,
    isAnnual: false,
    isPasture: true,
    description: "Pastagem regional com descanso/rebrote obrigatório de 35 dias.",
  },
  Outra: {
    label: "Outra",
    cycleDays: 90,
    marginDays: 9,
    isAnnual: true,
    isPasture: false,
    description: "Cultura personalizada com estimativa ajustável manualmente.",
  },
};

export const REGROWTH_STANDARD_DAYS = 35;
export const REGROWTH_MARGIN_DAYS = 7;

/**
 * RN-08 / RF-04: Cálculo de área em hectares pela média dos lados opostos.
 */
export function calculatePropertyArea(
  frenteM: number,
  fundoM: number,
  lateralEsquerdaM: number,
  lateralDireitaM: number
): { areaM2: number; hectares: number } {
  if (
    frenteM <= 0 ||
    fundoM <= 0 ||
    lateralEsquerdaM <= 0 ||
    lateralDireitaM <= 0 ||
    Number.isNaN(frenteM) ||
    Number.isNaN(fundoM) ||
    Number.isNaN(lateralEsquerdaM) ||
    Number.isNaN(lateralDireitaM)
  ) {
    return { areaM2: 0, hectares: 0 };
  }
  const avgWidth = (frenteM + fundoM) / 2;
  const avgHeight = (lateralEsquerdaM + lateralDireitaM) / 2;
  const areaM2 = avgWidth * avgHeight;
  const hectares = areaM2 / 10000;
  return { areaM2, hectares };
}

export function calculateSectorAreaHa(
  sector: Sector,
  property: PropertyData | null
): number {
  if (!property) return 0;
  const { hectares } = calculatePropertyArea(
    property.frenteM,
    property.fundoM,
    property.lateralEsquerdaM,
    property.lateralDireitaM
  );
  const fraction = (sector.w * sector.h) / (1000 * 1000);
  return Math.max(0.01, Number((hectares * fraction).toFixed(2)));
}

/**
 * RF-27 / RN-05: Verifica se dois setores compartilham cerca/borda em comum.
 */
export function areSectorsAdjacent(a: Sector, b: Sector): boolean {
  if (a.id === b.id) return true;
  const tol = 4;
  const minOverlap = 10;

  const sharesVerticalEdge =
    (Math.abs(a.x + a.w - b.x) <= tol || Math.abs(b.x + b.w - a.x) <= tol) &&
    Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > minOverlap;

  const sharesHorizontalEdge =
    (Math.abs(a.y + a.h - b.y) <= tol || Math.abs(b.y + b.h - a.y) <= tol) &&
    Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > minOverlap;

  return sharesVerticalEdge || sharesHorizontalEdge;
}

/**
 * RF-27 / RN-05: Valida se todos os setores selecionados formam um grupo vizinho conexo.
 */
export function validateConnectedSectors(selected: Sector[]): {
  valid: boolean;
  reason?: string;
} {
  if (selected.length <= 1) return { valid: true };
  const visited = new Set<string>([selected[0].id]);
  const queue: Sector[] = [selected[0]];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const candidate of selected) {
      if (!visited.has(candidate.id) && areSectorsAdjacent(current, candidate)) {
        visited.add(candidate.id);
        queue.push(candidate);
      }
    }
  }

  if (visited.size === selected.length) {
    return { valid: true };
  }

  const disconnected = selected
    .filter((s) => !visited.has(s.id))
    .map((s) => s.nome)
    .join(", ");

  return {
    valid: false,
    reason: `RN-05 / RF-27: Os setores selecionados não são vizinhos (não compartilham cerca em comum). Desconectado: ${disconnected}.`,
  };
}

export function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}

export function diffDaysBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T12:00:00`).getTime();
  const b = new Date(`${toIso}T12:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function formatDateBr(isoDate?: string): string {
  if (!isoDate) return "—";
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export interface HarvestProjection {
  autoDate: string;
  effectiveDate: string;
  isManual: boolean;
  marginDays: number;
  windowStart: string;
  windowEnd: string;
  daysRemaining: number;
  cycleDays: number;
}

/**
 * RF-21 / RNF-10: Projeção automática com margem de ±7 dias / até 10% + suporte a ajuste manual.
 */
export function computeHarvestProjection(sector: Sector): HarvestProjection | null {
  if (!sector.crop || !sector.plantingDate) return null;
  const cfg = CROP_CONFIGS[sector.crop] ?? CROP_CONFIGS.Outra;
  const autoDate = addDaysIso(sector.plantingDate, cfg.cycleDays);
  const effectiveDate = sector.manualHarvestDate || autoDate;
  const isManual = Boolean(sector.manualHarvestDate);
  const marginDays = Math.max(7, Math.round(cfg.cycleDays * 0.1));
  const windowStart = addDaysIso(effectiveDate, -marginDays);
  const windowEnd = addDaysIso(effectiveDate, marginDays);
  const daysRemaining = diffDaysBetween(todayIso(), effectiveDate);

  return {
    autoDate,
    effectiveDate,
    isManual,
    marginDays,
    windowStart,
    windowEnd,
    daysRemaining,
    cycleDays: cfg.cycleDays,
  };
}

export interface RegrowthStatus {
  startDate: string;
  targetDays: number;
  elapsedDays: number;
  remainingDays: number;
  releaseDate: string;
  windowStart: string;
  windowEnd: string;
  inRest: boolean;
  progressPercent: number;
}

/**
 * RF-26 / RN-07: Controle de descanso e rebrote de pastagens (+35 dias, margem ±7 dias).
 */
export function computeRegrowthStatus(sector: Sector): RegrowthStatus | null {
  if (!sector.regrowthStartDate) return null;
  const targetDays = sector.regrowthDays ?? REGROWTH_STANDARD_DAYS;
  const elapsedDays = Math.max(0, diffDaysBetween(sector.regrowthStartDate, todayIso()));
  const remainingDays = Math.max(0, targetDays - elapsedDays);
  const releaseDate = addDaysIso(sector.regrowthStartDate, targetDays);
  const windowStart = addDaysIso(releaseDate, -REGROWTH_MARGIN_DAYS);
  const windowEnd = addDaysIso(releaseDate, REGROWTH_MARGIN_DAYS);
  const progressPercent = Math.min(100, Math.round((elapsedDays / targetDays) * 100));

  return {
    startDate: sector.regrowthStartDate,
    targetDays,
    elapsedDays,
    remainingDays,
    releaseDate,
    windowStart,
    windowEnd,
    inRest: remainingDays > 0,
    progressPercent,
  };
}

/**
 * RN-01 / RN-F02: Garante unicidade do identificador entre animais/lotes ativos.
 */
export function isIdentifierUnique(
  identifier: string,
  animals: AnimalOrLot[],
  ignoreId?: string
): boolean {
  const normalized = identifier.trim().toLowerCase();
  if (!normalized) return false;
  return !animals.some(
    (a) =>
      !a.archived &&
      a.id !== ignoreId &&
      a.identifier.trim().toLowerCase() === normalized
  );
}

export type PermissionAction =
  | "edit_property"
  | "edit_sectors"
  | "edit_fences"
  | "edit_water"
  | "record_rain"
  | "manage_animals"
  | "delete_animals"
  | "move_animals"
  | "record_vaccine"
  | "record_technical_note"
  | "edit_soil"
  | "generate_report"
  | "manage_permissions"
  | "manage_team"
  | "manage_lgpd";

export const ROLE_LABELS: Record<UserRole, string> = {
  proprietario: "Proprietário",
  operador: "Trabalhador Rural",
  herdeiro: "Herdeiro",
  tecnico: "Técnico",
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  proprietario: "Administrador total: altera propriedade, permissões, equipe e LGPD.",
  operador: "Operador de campo: registra chuvas, solo, cercas, água e movimenta lotes.",
  herdeiro: "Leitor/Colaborador: acompanha mapa, rebanho, chuvas e exporta relatórios.",
  tecnico: "Veterinário/Agrônomo: consulta tudo e registra recomendações técnicas e sanidade.",
};

const ROLE_PERMISSION_MATRIX: Record<UserRole, Set<PermissionAction>> = {
  proprietario: new Set<PermissionAction>([
    "edit_property",
    "edit_sectors",
    "edit_fences",
    "edit_water",
    "record_rain",
    "manage_animals",
    "delete_animals",
    "move_animals",
    "record_vaccine",
    "record_technical_note",
    "edit_soil",
    "generate_report",
    "manage_permissions",
    "manage_team",
    "manage_lgpd",
  ]),
  operador: new Set<PermissionAction>([
    "edit_water",
    "edit_fences",
    "record_rain",
    "manage_animals",
    "move_animals",
    "record_vaccine",
    "edit_soil",
    "generate_report",
  ]),
  herdeiro: new Set<PermissionAction>(["generate_report"]),
  tecnico: new Set<PermissionAction>([
    "record_vaccine",
    "record_technical_note",
    "generate_report",
  ]),
};

export function canUserPerform(role: UserRole, action: PermissionAction): boolean {
  return ROLE_PERMISSION_MATRIX[role]?.has(action) ?? false;
}

export function getDeniedReason(role: UserRole, action: PermissionAction): string {
  const label = ROLE_LABELS[role];
  if (action === "manage_permissions" || action === "manage_team") {
    return `RN-08 / RNF-12: Apenas o Proprietário pode alterar permissões ou gerenciar equipe (perfil atual: ${label}).`;
  }
  if (action === "delete_animals" || action === "edit_property" || action === "edit_sectors") {
    return `RNF-12: O perfil ${label} não possui permissão para alterar estrutura da propriedade ou excluir registros.`;
  }
  return `RNF-12: Ação bloqueada para o perfil ${label}. Solicite acesso ao Proprietário.`;
}

/**
 * Hash determinístico síncrono (FNV-1a estendido) para verificação offline imediata de PIN/credencial.
 */
export function hashPinSync(pin: string): string {
  const clean = pin.trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}-${(h2 >>> 0)
    .toString(16)
    .padStart(8, "0")}`;
}

/**
 * RF-31 / RNF-13: Extrai campos estruturados a partir de comando de voz em PT-BR.
 */
export function parseRainVoiceText(
  text: string,
  sectors: Sector[]
): { mm?: number; sectorId?: string; note: string } {
  const lower = text.toLowerCase();
  const mmMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:mm|mil[ií]metros?)?/);
  const mm = mmMatch ? Number(mmMatch[1].replace(",", ".")) : undefined;
  const foundSector = sectors.find((s) => lower.includes(s.nome.toLowerCase()));
  return {
    mm: mm && mm > 0 ? mm : undefined,
    sectorId: foundSector?.id,
    note: text.trim(),
  };
}

export function parseAnimalVoiceText(text: string): {
  identifier?: string;
  species?: "Bovino" | "Ovino" | "Caprino" | "Equino";
  breed?: string;
  note: string;
} {
  const lower = text.toLowerCase();
  let species: "Bovino" | "Ovino" | "Caprino" | "Equino" | undefined;
  if (lower.includes("bovin") || lower.includes("vaca") || lower.includes("boi")) {
    species = "Bovino";
  } else if (lower.includes("caprin") || lower.includes("cabra") || lower.includes("bode")) {
    species = "Caprino";
  } else if (lower.includes("ovin") || lower.includes("ovelha") || lower.includes("carneiro")) {
    species = "Ovino";
  } else if (lower.includes("equin") || lower.includes("cavalo") || lower.includes("égua")) {
    species = "Equino";
  }

  const idMatch = text.match(/\b([A-Za-z]{1,5}-?\d{1,5}|\d{3,6})\b/);
  const breedCandidates = ["Nelore", "Boer", "Mestiço", "Santa Inês", "Pardo-Sertanejo", "Quarto de Milha"];
  const breed = breedCandidates.find((b) => lower.includes(b.toLowerCase()));

  return {
    identifier: idMatch ? idMatch[1].toUpperCase() : undefined,
    species,
    breed,
    note: text.trim(),
  };
}
