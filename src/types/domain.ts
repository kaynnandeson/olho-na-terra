export type UserRole = "proprietario" | "operador" | "herdeiro" | "tecnico";

export type SoilState =
  | "Mata Nativa"
  | "Desmatada/Limpa"
  | "Gradeada"
  | "Plantada"
  | "Pós-colheita";

export type CropType =
  | "Milho"
  | "Feijão-caupi"
  | "Palma forrageira"
  | "Capim"
  | "Outra";

export type WaterSourceType = "Poço" | "Açude" | "Cisterna" | "Reservatório";
export type WaterLevelStatus = "Cheio" | "Médio" | "Baixo" | "Seco";

export type SpeciesType = "Bovino" | "Ovino" | "Caprino" | "Equino";

export type ManagementType = "Fertilização" | "Irrigação" | "Pulverização";

export interface PropertyData {
  id: string;
  nome: string;
  municipio: string;
  uf: string;
  matriculaCar?: string;
  responsavel: string;
  frenteM: number;
  fundoM: number;
  lateralEsquerdaM: number;
  lateralDireitaM: number;
  updatedAt: string;
}

export interface SoilHistoryEntry {
  id: string;
  date: string;
  fromState: SoilState | null;
  toState: SoilState;
  note: string;
  authorName: string;
}

export interface GrowthRecord {
  id: string;
  date: string;
  heightCm: number;
  note: string;
  authorName: string;
}

export interface ManagementRecord {
  id: string;
  date: string;
  type: ManagementType;
  note: string;
  authorName: string;
}

export interface TechnicalNote {
  id: string;
  date: string;
  authorName: string;
  authorRole: UserRole;
  note: string;
}

export interface Sector {
  id: string;
  nome: string;
  /** Coordenadas normalizadas 0..1000 dentro do perímetro 2D */
  x: number;
  y: number;
  w: number;
  h: number;
  soilState: SoilState;
  crop?: CropType;
  cropCustomName?: string;
  plantingDate?: string;
  /** Ajuste manual da data estimada de colheita (RF-21 / CT-21) */
  manualHarvestDate?: string;
  /** Etapa explícita de pousio para culturas anuais após pós-colheita (RN-07) */
  fallowStartDate?: string;
  fallowActive?: boolean;
  /** Controle de descanso/rebrote de pastagem após saída do gado ou corte (RF-26 / RN-07) */
  regrowthStartDate?: string;
  regrowthDays?: number;
  nextActivity?: string;
  nextActivityDate?: string;
  soilHistory: SoilHistoryEntry[];
  growthRecords: GrowthRecord[];
  managementRecords: ManagementRecord[];
  technicalNotes: TechnicalNote[];
  archived?: boolean;
}

export interface WaterSource {
  id: string;
  nome: string;
  type: WaterSourceType;
  /** Coordenadas normalizadas 0..1000 */
  x: number;
  y: number;
  sectorId?: string;
  levelStatus: WaterLevelStatus;
  levelPercent: number;
  observation: string;
  updatedAt: string;
}

export interface FenceRecord {
  id: string;
  label: string;
  sectorId?: string;
  year: number;
  material: string;
  condition: "Bom" | "Atenção" | "Crítico";
  lastMaintenanceDate: string;
  observation: string;
}

export interface RainRecord {
  id: string;
  sectorId: string;
  sectorNameSnapshot: string;
  date: string;
  mm: number;
  note?: string;
  createdBy: string;
  createdAt: string;
}

export interface SanitaryRecord {
  id: string;
  kind: "vacina" | "medicacao" | "observacao" | "recomendacao_tecnica";
  title: string;
  date: string;
  doseOrNote: string;
  nextDueDate?: string;
  authorName: string;
  authorRole: UserRole;
}

export interface AnimalOrLot {
  id: string;
  identifier: string;
  isLot: boolean;
  quantity: number;
  species: SpeciesType;
  category: string;
  breed: string;
  birthDate: string;
  allocationType: "sem_terreno" | "setores" | "outros";
  sectorIds: string[];
  thirdPartyPastureDesc?: string;
  sanitaryHistory: SanitaryRecord[];
  archived?: boolean;
  archivedAt?: string;
  archiveReason?: string;
}

export interface TeamUser {
  id: string;
  name: string;
  role: UserRole;
  credentialCode: string;
  pinHash: string;
  /** Dica visual apenas para facilitar avaliação do protótipo */
  demoPinHint: string;
  active: boolean;
  createdAt: string;
}

export interface SyncQueueItem {
  id: string;
  idempotencyKey: string;
  entity: string;
  action: string;
  summary: string;
  timestamp: string;
  synced: boolean;
}

export interface LgpdState {
  consentGiven: boolean;
  consentTimestamp: string;
  deletionRequested: boolean;
  deletionRequestDate?: string;
  deletionRequestReason?: string;
}

export interface AppDataState {
  property: PropertyData | null;
  sectors: Sector[];
  waterSources: WaterSource[];
  fences: FenceRecord[];
  rainRecords: RainRecord[];
  animals: AnimalOrLot[];
  users: TeamUser[];
  activeUserId: string;
  isOnline: boolean;
  lastSyncAt: string;
  syncSuccessRate: number;
  syncQueue: SyncQueueItem[];
  lgpd: LgpdState;
  sunlightMode: boolean;
}

export type NavTab =
  | "inicio"
  | "mapa"
  | "rebanho"
  | "solo"
  | "chuvas"
  | "relatorios"
  | "equipe";
