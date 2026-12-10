import { projectId, publicAnonKey } from "../../../utils/supabase/info";
import type {
  User, Farm, Cage, FishSpecies, Province, Municipality,
  WaterQuality, FishHealth, FeedingRecord, Production,
  Alert, RestockHistory, HarvestHistory,
} from "../types";

// ---------------------------------------------------------------------------
// Init: load all tables → localStorage
// ---------------------------------------------------------------------------

export async function initFromDB(): Promise<void> {
  const tableNames = [
    "fins_users",
    "fins_provinces",
    "fins_municipalities",
    "fins_farms",
    "fins_fish_species",
    "fins_cages",
    "fins_water_quality",
    "fins_fish_health",
    "fins_feeding_records",
    "fins_production",
    "fins_alerts",
    "fins_restock_history",
    "fins_harvest_history",
  ];

  const results = await loadDatabaseRows(tableNames);

  const failures = results.flatMap((result, index) =>
    result.error ? [`${tableNames[index]}: ${result.error.message}`] : []
  );
  if (failures.length > 0) {
    throw new Error(`Could not load FINS data. ${failures.join("; ")}`);
  }

  const [
    { data: users },
    { data: provinces },
    { data: municipalities },
    { data: farms },
    { data: species },
    { data: cages },
    { data: waterQuality },
    { data: fishHealth },
    { data: feeding },
    { data: production },
    { data: alerts },
    { data: restock },
    { data: harvest },
  ] = results;

  // User accounts are administrator-managed and may intentionally be empty.
  const appUsers = (users ?? []).map(dbUserToApp);
  setLocal("aqua_users", appUsers);
  refreshCurrentUserCache(appUsers);

  setLocal("aqua_provinces", (provinces ?? []).map(dbProvinceToApp));
  setLocal("aqua_municipalities", (municipalities ?? []).map(dbMunicipalityToApp));
  setLocal("aqua_farms", (farms ?? []).map(dbFarmToApp));
  setLocal("aqua_fish_species", (species ?? []).map(dbSpeciesToApp));
  // Empty database tables must clear stale cache entries from earlier sessions.
  setLocal("aqua_cages", (cages ?? []).map(dbCageToApp));
  setLocal("aqua_water_quality", (waterQuality ?? []).map(dbWaterQualityToApp));
  setLocal("aqua_fish_health", (fishHealth ?? []).map(dbFishHealthToApp));
  setLocal("aqua_feeding", (feeding ?? []).map(dbFeedingToApp));
  setLocal("aqua_production", (production ?? []).map(dbProductionToApp));
  setLocal("aqua_alerts", (alerts ?? []).map(dbAlertToApp));
  setLocal("aqua_restock_history", (restock ?? []).map(dbRestockToApp));
  setLocal("aqua_harvest_history", (harvest ?? []).map(dbHarvestToApp));
}

const EDGE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-d79eeaf3`;
const EDGE_HEADERS = {
  "Content-Type": "application/json",
  Authorization: `Bearer ${publicAnonKey}`,
};

async function loadDatabaseRows(
  tableNames: string[],
): Promise<Array<{ data: any[] | null; error: { message: string } | null }>> {
  const storedActor = localStorage.getItem("aqua_current_user");
  if (!storedActor) {
    return tableNames.map(() => ({ data: [], error: null }));
  }

  try {
    const actor = JSON.parse(storedActor) as User;
    const response = await fetch(`${EDGE_URL}/data`, {
      method: "POST",
      headers: EDGE_HEADERS,
      body: JSON.stringify({
        actor: { id: actor.id, password: actor.password },
      }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success) {
      throw new Error(
        result?.error || `Could not load FINS data (HTTP ${response.status})`,
      );
    }
    return tableNames.map((table) => ({
      data: result.data?.[table] ?? [],
      error: null,
    }));
  } catch (error) {
    throw error instanceof Error ? error : new Error("Network error");
  }
}

function setLocal(key: string, data: unknown[]): void {
  try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* ignore */ }
}

function refreshCurrentUserCache(users: User[]): void {
  try {
    const stored = localStorage.getItem("aqua_current_user");
    if (!stored) return;

    const currentUser = JSON.parse(stored) as User;
    const freshUser = users.find((user) => user.id === currentUser.id);
    if (freshUser) {
      localStorage.setItem(
        "aqua_current_user",
        JSON.stringify({
          ...freshUser,
          password: freshUser.password || currentUser.password,
          lastLogin: currentUser.lastLogin ?? freshUser.lastLogin,
        }),
      );
    } else {
      localStorage.removeItem("aqua_current_user");
    }
  } catch {
    localStorage.removeItem("aqua_current_user");
  }
}

// ---------------------------------------------------------------------------
// Sync functions: app → Postgres
// ---------------------------------------------------------------------------

type UserMutationAction = "create" | "update" | "delete";

async function mutateUser(
  action: UserMutationAction,
  user: User,
  actor: User,
): Promise<void> {
  const response = await fetch(
    `${EDGE_URL}/users/mutate`,
    {
      method: "POST",
      headers: EDGE_HEADERS,
      body: JSON.stringify({
        action,
        actor: { id: actor.id, password: actor.password },
        logical_role: user.role,
        user: appUserToDb(user),
      }),
    },
  );
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(
      result?.error ||
        `Could not ${action} user (HTTP ${response.status})`,
    );
  }
}

export async function authenticateUser(
  username: string,
  password: string,
): Promise<User | null> {
  const response = await fetch(`${EDGE_URL}/users/authenticate`, {
    method: "POST",
    headers: EDGE_HEADERS,
    body: JSON.stringify({ username, password }),
  });
  const result = await response.json().catch(() => null);
  if (response.status === 401) return null;
  if (!response.ok || !result?.success) {
    throw new Error(
      result?.error ||
        `Could not authenticate user (HTTP ${response.status})`,
    );
  }
  return dbUserToApp(result.user);
}

export const createUserRecord = (user: User, actor: User): Promise<void> =>
  mutateUser("create", user, actor);

export const updateUserRecord = (user: User, actor: User): Promise<void> =>
  mutateUser("update", user, actor);

export const deleteUserRecord = (user: User, actor: User): Promise<void> =>
  mutateUser("delete", user, actor);

async function syncRecords(
  table: string,
  records: Record<string, unknown>[],
): Promise<void> {
  const storedActor = localStorage.getItem("aqua_current_user");
  if (!storedActor) throw new Error("Your session is no longer valid");
  const actor = JSON.parse(storedActor) as User;
  const response = await fetch(`${EDGE_URL}/data/upsert`, {
    method: "POST",
    headers: EDGE_HEADERS,
    body: JSON.stringify({
      table,
      records,
      actor: { id: actor.id, password: actor.password },
    }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(
      result?.error || `Could not save ${table} (HTTP ${response.status})`,
    );
  }
}

async function deleteRecord(table: string, id: string): Promise<void> {
  const storedActor = localStorage.getItem("aqua_current_user");
  if (!storedActor) throw new Error("Your session is no longer valid");
  const actor = JSON.parse(storedActor) as User;
  const response = await fetch(`${EDGE_URL}/data/delete`, {
    method: "POST",
    headers: EDGE_HEADERS,
    body: JSON.stringify({
      table,
      id,
      actor: { id: actor.id, password: actor.password },
    }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(
      result?.error || `Could not delete ${table} (HTTP ${response.status})`,
    );
  }
}

export const deleteFishSpeciesRecord = (id: string): Promise<void> =>
  deleteRecord("fins_fish_species", id);

export const deleteFarmRecord = (id: string): Promise<void> =>
  deleteRecord("fins_farms", id);

export const deleteCageRecord = (id: string): Promise<void> =>
  deleteRecord("fins_cages", id);

export async function syncProvinces(provinces: Province[]): Promise<void> {
  await syncRecords("fins_provinces", provinces.map(appProvinceToDb));
}

export async function syncMunicipalities(municipalities: Municipality[]): Promise<void> {
  await syncRecords("fins_municipalities", municipalities.map(appMunicipalityToDb));
}

export async function syncFarms(farms: Farm[]): Promise<void> {
  await syncRecords("fins_farms", farms.map(appFarmToDb));
}

export async function syncFishSpecies(species: FishSpecies[]): Promise<void> {
  await syncRecords("fins_fish_species", species.map(appSpeciesToDb));
}

export async function syncCages(cages: Cage[]): Promise<void> {
  await syncRecords("fins_cages", cages.map(appCageToDb));
}

export async function syncWaterQuality(records: WaterQuality[]): Promise<void> {
  await syncRecords("fins_water_quality", records.map(appWaterQualityToDb));
}

export async function syncFishHealth(records: FishHealth[]): Promise<void> {
  await syncRecords("fins_fish_health", records.map(appFishHealthToDb));
}

export async function syncFeeding(records: FeedingRecord[]): Promise<void> {
  await syncRecords("fins_feeding_records", records.map(appFeedingToDb));
}

export async function syncProduction(records: Production[]): Promise<void> {
  await syncRecords("fins_production", records.map(appProductionToDb));
}

export async function syncAlerts(alerts: Alert[]): Promise<void> {
  await syncRecords("fins_alerts", alerts.map(appAlertToDb));
}

export async function syncRestockHistory(records: RestockHistory[]): Promise<void> {
  await syncRecords("fins_restock_history", records.map(appRestockToDb));
}

export async function syncHarvestHistory(records: HarvestHistory[]): Promise<void> {
  await syncRecords("fins_harvest_history", records.map(appHarvestToDb));
}

// ---------------------------------------------------------------------------
// Mappers: app → DB
// ---------------------------------------------------------------------------

const appUserToDb = (u: User) => ({
  id: u.id,
  username: u.username,
  password: u.password,
  role: u.role === "admin" ? "admin" : "user",
  assigned_farm_ids: u.assignedFarmIds,
  two_factor_secret: u.twoFactorSecret ?? null,
  two_factor_enabled: u.twoFactorEnabled,
  created_at: u.createdAt,
  last_login: u.lastLogin ?? null,
});

const appProvinceToDb = (p: Province) => ({ id: p.id, name: p.name, region: p.region });

const appMunicipalityToDb = (m: Municipality) => ({
  id: m.id, name: m.name, province_id: m.provinceId,
});

const appFarmToDb = (f: Farm) => ({
  id: f.id,
  name: f.name,
  municipality_id: f.municipalityId,
  location: f.location ?? null,
  area: f.area ?? null,
  established: f.established ?? null,
  manager: f.manager ?? null,
  owner_id: f.ownerId ?? null,
  owner_phone: f.ownerPhone ?? null,
  pin: f.pin ?? null,
  calamity_status: f.calamityStatus ?? null,
});

const appSpeciesToDb = (s: FishSpecies) => ({
  id: s.id,
  name: s.name,
  water_type: s.waterType,
  mortality_rate: s.mortalityRate,
  max_growth: s.maxGrowth,
  price_levels: s.priceLevels ?? [],
  notes: s.notes ?? null,
  created_at: s.createdAt,
});

const appCageToDb = (c: Cage) => ({
  id: c.id,
  name: c.name,
  type: c.type,
  farm_id: c.farmId,
  capacity: c.capacity ?? null,
  dimensions: c.dimensions ?? null,
  water_type: c.waterType ?? null,
  species: c.species ?? null,
  species_id: c.speciesId ?? null,
  current_population: c.currentPopulation ?? null,
  stocking_date: c.stockingDate ?? null,
  harvest_date: c.harvestDate ?? null,
  status: c.status ?? "active",
  install_date: c.installDate ?? null,
  last_updated: c.lastUpdated ?? null,
});

const appWaterQualityToDb = (w: WaterQuality) => ({
  id: w.id, cage_id: w.cageId, timestamp: w.timestamp,
  temperature: w.temperature, ph: w.ph,
  dissolved_oxygen: w.dissolvedOxygen, salinity: w.salinity,
  ammonia: w.ammonia, turbidity: w.turbidity, recorded_by: w.recordedBy,
});

const appFishHealthToDb = (h: FishHealth) => ({
  id: h.id, cage_id: h.cageId, timestamp: h.timestamp,
  observation_type: h.observationType, health_status: h.healthStatus,
  mortality_count: h.mortalityCount, disease_observed: h.diseaseObserved,
  behavior_notes: h.behaviorNotes, action_taken: h.actionTaken,
  recorded_by: h.recordedBy,
});

const appFeedingToDb = (f: FeedingRecord) => ({
  id: f.id, cage_id: f.cageId, timestamp: f.timestamp,
  feed_type: f.feedType, quantity_kg: f.quantityKg,
  feeding_method: f.feedingMethod, feeding_duration: f.feedingDuration,
  feed_conversion_rate: f.feedConversionRate, notes: f.notes,
  recorded_by: f.recordedBy,
});

const appProductionToDb = (p: Production) => ({
  id: p.id, cage_id: p.cageId, timestamp: p.timestamp,
  measurement_type: p.measurementType, sample_size: p.sampleSize,
  average_weight: p.averageWeight, total_biomass: p.totalBiomass,
  growth_rate: p.growthRate, survival_rate: p.survivalRate,
  notes: p.notes, recorded_by: p.recordedBy,
});

const appAlertToDb = (a: Alert) => ({
  id: a.id, cage_id: a.cageId, cage_name: a.cageName ?? null,
  type: a.type, severity: a.severity, title: a.title, message: a.message,
  parameter: a.parameter ?? null, value: a.value ?? null,
  threshold: a.threshold ?? null, timestamp: a.timestamp, status: a.status,
  acknowledged_by: a.acknowledgedBy ?? null,
  acknowledged_at: a.acknowledgedAt ?? null,
  resolved_by: a.resolvedBy ?? null, resolved_at: a.resolvedAt ?? null,
});

const appRestockToDb = (r: RestockHistory) => ({
  id: r.id, cage_id: r.cageId, timestamp: r.timestamp,
  reason: r.reason, reason_details: r.reasonDetails ?? null,
  previous_population: r.previousPopulation, new_population: r.newPopulation,
  new_stocking_date: r.newStockingDate, new_harvest_date: r.newHarvestDate ?? null,
  recorded_by: r.recordedBy,
});

const appHarvestToDb = (h: HarvestHistory) => ({
  id: h.id, cage_id: h.cageId, cage_name: h.cageName,
  farm_id: h.farmId, farm_name: h.farmName, species: h.species,
  harvested_quantity: h.harvestedQuantity, stocking_date: h.stockingDate ?? null,
  harvest_date: h.harvestDate, water_type: h.waterType ?? null,
  recorded_by: h.recordedBy, timestamp: h.timestamp,
});

// ---------------------------------------------------------------------------
// Mappers: DB → app
// ---------------------------------------------------------------------------

const dbUserToApp = (r: any): User => ({
  id: r.id, username: r.username, password: r.password ?? "",
  role:
    r.role === "user"
      ? (r.assigned_farm_ids ?? []).some((id: string) =>
          id.startsWith("province:"),
        )
        ? "validator"
        : "encoder"
      : r.role,
  assignedFarmIds: r.assigned_farm_ids ?? [],
  twoFactorSecret: r.two_factor_secret ?? undefined,
  twoFactorEnabled: r.two_factor_enabled,
  createdAt: r.created_at, lastLogin: r.last_login ?? undefined,
});

const dbProvinceToApp = (r: any): Province => ({ id: r.id, name: r.name, region: r.region });

const dbMunicipalityToApp = (r: any): Municipality => ({
  id: r.id, name: r.name, provinceId: r.province_id,
});

const dbFarmToApp = (r: any): Farm => ({
  id: r.id, name: r.name, municipalityId: r.municipality_id,
  location: r.location, area: r.area, established: r.established,
  manager: r.manager, ownerId: r.owner_id ?? undefined,
  ownerPhone: r.owner_phone ?? undefined,
  pin: r.pin ?? undefined,
  calamityStatus: r.calamity_status ?? undefined,
});

const dbSpeciesToApp = (r: any): FishSpecies => ({
  id: r.id, name: r.name, waterType: r.water_type,
  mortalityRate: r.mortality_rate, maxGrowth: r.max_growth,
  priceLevels: r.price_levels ?? [], notes: r.notes ?? undefined,
  createdAt: r.created_at,
});

const dbCageToApp = (r: any): Cage => ({
  id: r.id, name: r.name, type: r.type, farmId: r.farm_id,
  capacity: r.capacity, dimensions: r.dimensions,
  waterType: r.water_type, species: r.species, speciesId: r.species_id,
  currentPopulation: r.current_population, stockingDate: r.stocking_date,
  harvestDate: r.harvest_date, status: r.status,
  installDate: r.install_date, lastUpdated: r.last_updated,
});

const dbWaterQualityToApp = (r: any): WaterQuality => ({
  id: r.id, cageId: r.cage_id, timestamp: r.timestamp,
  temperature: r.temperature, ph: r.ph, dissolvedOxygen: r.dissolved_oxygen,
  salinity: r.salinity, ammonia: r.ammonia, turbidity: r.turbidity,
  recordedBy: r.recorded_by,
});

const dbFishHealthToApp = (r: any): FishHealth => ({
  id: r.id, cageId: r.cage_id, timestamp: r.timestamp,
  observationType: r.observation_type, healthStatus: r.health_status,
  mortalityCount: r.mortality_count, diseaseObserved: r.disease_observed,
  behaviorNotes: r.behavior_notes, actionTaken: r.action_taken,
  recordedBy: r.recorded_by,
});

const dbFeedingToApp = (r: any): FeedingRecord => ({
  id: r.id, cageId: r.cage_id, timestamp: r.timestamp,
  feedType: r.feed_type, quantityKg: r.quantity_kg,
  feedingMethod: r.feeding_method, feedingDuration: r.feeding_duration,
  feedConversionRate: r.feed_conversion_rate, notes: r.notes,
  recordedBy: r.recorded_by,
});

const dbProductionToApp = (r: any): Production => ({
  id: r.id, cageId: r.cage_id, timestamp: r.timestamp,
  measurementType: r.measurement_type, sampleSize: r.sample_size,
  averageWeight: r.average_weight, totalBiomass: r.total_biomass,
  growthRate: r.growth_rate, survivalRate: r.survival_rate,
  notes: r.notes, recordedBy: r.recorded_by,
});

const dbAlertToApp = (r: any): Alert => ({
  id: r.id, cageId: r.cage_id, cageName: r.cage_name ?? undefined,
  type: r.type, severity: r.severity, title: r.title, message: r.message,
  parameter: r.parameter ?? undefined, value: r.value ?? undefined,
  threshold: r.threshold ?? undefined, timestamp: r.timestamp, status: r.status,
  acknowledgedBy: r.acknowledged_by ?? undefined,
  acknowledgedAt: r.acknowledged_at ?? undefined,
  resolvedBy: r.resolved_by ?? undefined, resolvedAt: r.resolved_at ?? undefined,
});

const dbRestockToApp = (r: any): RestockHistory => ({
  id: r.id, cageId: r.cage_id, timestamp: r.timestamp,
  reason: r.reason, reasonDetails: r.reason_details ?? undefined,
  previousPopulation: r.previous_population, newPopulation: r.new_population,
  newStockingDate: r.new_stocking_date, newHarvestDate: r.new_harvest_date ?? undefined,
  recordedBy: r.recorded_by,
});

const dbHarvestToApp = (r: any): HarvestHistory => ({
  id: r.id, cageId: r.cage_id, cageName: r.cage_name,
  farmId: r.farm_id, farmName: r.farm_name, species: r.species,
  harvestedQuantity: r.harvested_quantity, stockingDate: r.stocking_date ?? undefined,
  harvestDate: r.harvest_date, waterType: r.water_type ?? undefined,
  recordedBy: r.recorded_by, timestamp: r.timestamp,
});
