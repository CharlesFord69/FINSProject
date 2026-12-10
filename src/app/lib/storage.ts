import { Cage, WaterQuality, FishHealth, FeedingRecord, Production, Alert, Province, Municipality, Farm, FishSpecies, User, RestockHistory, HarvestHistory } from '../types';
import {
  createUserRecord, updateUserRecord, deleteUserRecord, deleteFishSpeciesRecord,
  deleteFarmRecord, deleteCageRecord,
  syncProvinces, syncMunicipalities, syncFarms, syncFishSpecies,
  syncCages, syncWaterQuality, syncFishHealth, syncFeeding, syncProduction,
  syncAlerts, syncRestockHistory, syncHarvestHistory,
} from './db';

const STORAGE_KEYS = {
  CAGES: 'aqua_cages',
  WATER_QUALITY: 'aqua_water_quality',
  FISH_HEALTH: 'aqua_fish_health',
  FEEDING: 'aqua_feeding',
  PRODUCTION: 'aqua_production',
  ALERTS: 'aqua_alerts',
  PROVINCES: 'aqua_provinces',
  MUNICIPALITIES: 'aqua_municipalities',
  FARMS: 'aqua_farms',
  FISH_SPECIES: 'aqua_fish_species',
  USERS: 'aqua_users',
  RESTOCK_HISTORY: 'aqua_restock_history',
  HARVEST_HISTORY: 'aqua_harvest_history',
  CURRENT_USER: 'aqua_current_user',
};

// Generic storage functions
function loadFromStorage<T>(key: string, defaultValue: T[] = []): T[] {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : defaultValue;
  } catch (error) {
    console.error(`Error loading ${key}:`, error);
    return defaultValue;
  }
}

function saveToStorage<T>(key: string, data: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (error) {
    console.error(`Error saving ${key}:`, error);
  }
}

// Province operations
export const loadProvinces = (): Province[] => loadFromStorage<Province>(STORAGE_KEYS.PROVINCES, getInitialProvinces());
export const saveProvinces = (provinces: Province[]): void => { saveToStorage(STORAGE_KEYS.PROVINCES, provinces); syncProvinces(provinces).catch(console.warn); };

export const getProvinceById = (id: string): Province | null => {
  return loadProvinces().find((p) => p.id === id) || null;
};

// Municipality operations
export const loadMunicipalities = (): Municipality[] => loadFromStorage<Municipality>(STORAGE_KEYS.MUNICIPALITIES, getInitialMunicipalities());
export const saveMunicipalities = (municipalities: Municipality[]): void => { saveToStorage(STORAGE_KEYS.MUNICIPALITIES, municipalities); syncMunicipalities(municipalities).catch(console.warn); };

export const getMunicipalitiesByProvince = (provinceId: string): Municipality[] => {
  return loadMunicipalities().filter((m) => m.provinceId === provinceId);
};

export const getMunicipalityById = (id: string): Municipality | null => {
  return loadMunicipalities().find((m) => m.id === id) || null;
};

// Farm operations
export const loadFarms = (): Farm[] => loadFromStorage<Farm>(STORAGE_KEYS.FARMS, getInitialFarms());
export const saveFarms = (farms: Farm[]): void => { saveToStorage(STORAGE_KEYS.FARMS, farms); syncFarms(farms).catch(console.warn); };

export const getFarmsByMunicipality = (municipalityId: string): Farm[] => {
  return loadFarms().filter((f) => f.municipalityId === municipalityId);
};

export const getFarmById = (id: string): Farm | null => {
  return loadFarms().find((f) => f.id === id) || null;
};

const MUNICIPALITY_ASSIGNMENT_PREFIX = 'municipality:';
const PROVINCE_ASSIGNMENT_PREFIX = 'province:';

export const getMunicipalityAssignmentToken = (
  municipalityId: string,
): string => `${MUNICIPALITY_ASSIGNMENT_PREFIX}${municipalityId}`;

export const getProvinceAssignmentToken = (
  provinceId: string,
): string => `${PROVINCE_ASSIGNMENT_PREFIX}${provinceId}`;

export const getAssignedProvinceIds = (
  user: User,
  farms: Farm[] = loadFarms(),
  municipalities: Municipality[] = loadMunicipalities(),
): string[] => {
  if (user.role === 'admin') {
    return loadProvinces().map((province) => province.id);
  }

  const municipalityIds = new Set([
    ...user.assignedFarmIds
      .filter((id) => id.startsWith(MUNICIPALITY_ASSIGNMENT_PREFIX))
      .map((id) => id.slice(MUNICIPALITY_ASSIGNMENT_PREFIX.length)),
    ...farms
      .filter((farm) => user.assignedFarmIds.includes(farm.id))
      .map((farm) => farm.municipalityId),
  ]);

  return [
    ...new Set([
      ...user.assignedFarmIds
        .filter((id) => id.startsWith(PROVINCE_ASSIGNMENT_PREFIX))
        .map((id) => id.slice(PROVINCE_ASSIGNMENT_PREFIX.length)),
      ...municipalities
        .filter((municipality) => municipalityIds.has(municipality.id))
        .map((municipality) => municipality.provinceId),
    ]),
  ];
};

export const getAssignedMunicipalityIds = (
  user: User,
  farms: Farm[] = loadFarms(),
): string[] => {
  if (user.role === 'admin') {
    return [...new Set(farms.map((farm) => farm.municipalityId))];
  }

  const assignedProvinceIds = user.assignedFarmIds
    .filter((id) => id.startsWith(PROVINCE_ASSIGNMENT_PREFIX))
    .map((id) => id.slice(PROVINCE_ASSIGNMENT_PREFIX.length));

  return [
    ...new Set(
      [
        ...loadMunicipalities()
          .filter((municipality) =>
            assignedProvinceIds.includes(municipality.provinceId),
          )
          .map((municipality) => municipality.id),
        ...user.assignedFarmIds
          .filter((id) => id.startsWith(MUNICIPALITY_ASSIGNMENT_PREFIX))
          .map((id) => id.slice(MUNICIPALITY_ASSIGNMENT_PREFIX.length)),
        ...farms
          .filter((farm) => user.assignedFarmIds.includes(farm.id))
          .map((farm) => farm.municipalityId),
      ].filter(Boolean),
    ),
  ];
};

export const canManageFarm = (
  user: User | null,
  farm: Farm | null,
  farms: Farm[] = loadFarms(),
): boolean => {
  if (!user || !farm) return false;
  if (user.role === 'admin') return true;

  return getAssignedMunicipalityIds(user, farms).includes(farm.municipalityId);
};

export const addFarm = (farm: Omit<Farm, 'id'>): string => {
  const farms = loadFarms();
  const id = crypto.randomUUID();
  const newFarm: Farm = { ...farm, id };
  farms.push(newFarm);
  saveFarms(farms);
  return id;
};

export const updateFarm = (id: string, updates: Partial<Farm>): Farm | null => {
  const farms = loadFarms();
  const index = farms.findIndex((f) => f.id === id);
  if (index === -1) return null;
  farms[index] = { ...farms[index], ...updates };
  saveFarms(farms);
  return farms[index];
};

export const deleteFarm = async (id: string): Promise<boolean> => {
  const farms = loadFarms();
  const filtered = farms.filter((f) => f.id !== id);
  if (filtered.length === farms.length) return false;

  await deleteFarmRecord(id);
  const cageIds = new Set(
    loadCages()
      .filter((cage) => cage.farmId === id)
      .map((cage) => cage.id),
  );
  saveToStorage(
    STORAGE_KEYS.CAGES,
    loadCages().filter((cage) => !cageIds.has(cage.id)),
  );
  saveToStorage(
    STORAGE_KEYS.WATER_QUALITY,
    loadWaterQuality().filter((record) => !cageIds.has(record.cageId)),
  );
  saveToStorage(
    STORAGE_KEYS.FISH_HEALTH,
    loadFishHealth().filter((record) => !cageIds.has(record.cageId)),
  );
  saveToStorage(
    STORAGE_KEYS.FEEDING,
    loadFeeding().filter((record) => !cageIds.has(record.cageId)),
  );
  saveToStorage(
    STORAGE_KEYS.PRODUCTION,
    loadProduction().filter((record) => !cageIds.has(record.cageId)),
  );
  saveToStorage(
    STORAGE_KEYS.ALERTS,
    loadAlerts().filter((record) => !cageIds.has(record.cageId)),
  );
  saveToStorage(
    STORAGE_KEYS.RESTOCK_HISTORY,
    loadRestockHistory().filter((record) => !cageIds.has(record.cageId)),
  );
  saveToStorage(
    STORAGE_KEYS.HARVEST_HISTORY,
    loadHarvestHistory().filter(
      (record) => record.farmId !== id && !cageIds.has(record.cageId),
    ),
  );
  saveToStorage(STORAGE_KEYS.FARMS, filtered);
  return true;
};

// Fish Species operations
export const loadFishSpecies = (): FishSpecies[] => loadFromStorage<FishSpecies>(STORAGE_KEYS.FISH_SPECIES, getInitialFishSpecies());
export const saveFishSpecies = (species: FishSpecies[]): void => { saveToStorage(STORAGE_KEYS.FISH_SPECIES, species); syncFishSpecies(species).catch(console.warn); };

export const getFishSpeciesById = (id: string): FishSpecies | null => {
  return loadFishSpecies().find((s) => s.id === id) || null;
};

export const addFishSpecies = (species: Omit<FishSpecies, 'id' | 'createdAt'>): FishSpecies => {
  const newSpecies: FishSpecies = {
    ...species,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  const allSpecies = loadFishSpecies();
  allSpecies.push(newSpecies);
  saveFishSpecies(allSpecies);
  return newSpecies;
};

export const updateFishSpecies = (id: string, updates: Partial<FishSpecies>): FishSpecies | null => {
  const allSpecies = loadFishSpecies();
  const index = allSpecies.findIndex((s) => s.id === id);
  if (index === -1) return null;
  
  allSpecies[index] = { ...allSpecies[index], ...updates };
  saveFishSpecies(allSpecies);
  return allSpecies[index];
};

export const deleteFishSpecies = async (id: string): Promise<boolean> => {
  const allSpecies = loadFishSpecies();
  const filtered = allSpecies.filter((s) => s.id !== id);
  if (filtered.length === allSpecies.length) return false;

  await deleteFishSpeciesRecord(id);
  saveToStorage(STORAGE_KEYS.FISH_SPECIES, filtered);
  return true;
};

// Cage operations
export const loadCages = (): Cage[] => loadFromStorage<Cage>(STORAGE_KEYS.CAGES, getInitialCages());
export const saveCages = (cages: Cage[]): void => { saveToStorage(STORAGE_KEYS.CAGES, cages); syncCages(cages).catch(console.warn); };

export const addCage = (cage: Omit<Cage, 'id'>): Cage => {
  const cages = loadCages();
  const newCage: Cage = { ...cage, id: crypto.randomUUID() };
  cages.push(newCage);
  saveCages(cages);
  return newCage;
};

export const updateCage = (id: string, updates: Partial<Cage>): Cage | null => {
  const cages = loadCages();
  const index = cages.findIndex((c) => c.id === id);
  if (index === -1) return null;
  cages[index] = { ...cages[index], ...updates };
  saveCages(cages);
  return cages[index];
};

export const getCageById = (id: string): Cage | null => {
  return loadCages().find((c) => c.id === id) || null;
};

export const getCagesByFarm = (farmId: string): Cage[] => {
  return loadCages().filter((c) => c.farmId === farmId);
};

export const deleteCage = async (id: string): Promise<boolean> => {
  const cages = loadCages();
  const filtered = cages.filter((c) => c.id !== id);
  if (filtered.length === cages.length) return false;

  await deleteCageRecord(id);
  saveToStorage(STORAGE_KEYS.CAGES, filtered);
  saveToStorage(
    STORAGE_KEYS.WATER_QUALITY,
    loadWaterQuality().filter((record) => record.cageId !== id),
  );
  saveToStorage(
    STORAGE_KEYS.FISH_HEALTH,
    loadFishHealth().filter((record) => record.cageId !== id),
  );
  saveToStorage(
    STORAGE_KEYS.FEEDING,
    loadFeeding().filter((record) => record.cageId !== id),
  );
  saveToStorage(
    STORAGE_KEYS.PRODUCTION,
    loadProduction().filter((record) => record.cageId !== id),
  );
  saveToStorage(
    STORAGE_KEYS.ALERTS,
    loadAlerts().filter((record) => record.cageId !== id),
  );
  saveToStorage(
    STORAGE_KEYS.RESTOCK_HISTORY,
    loadRestockHistory().filter((record) => record.cageId !== id),
  );
  saveToStorage(
    STORAGE_KEYS.HARVEST_HISTORY,
    loadHarvestHistory().filter((record) => record.cageId !== id),
  );
  return true;
};

// Water Quality operations
export const loadWaterQuality = (): WaterQuality[] => loadFromStorage<WaterQuality>(STORAGE_KEYS.WATER_QUALITY, getInitialWaterQuality());
export const saveWaterQuality = (data: WaterQuality[]): void => { saveToStorage(STORAGE_KEYS.WATER_QUALITY, data); syncWaterQuality(data).catch(console.warn); };

export const addWaterQuality = (record: Omit<WaterQuality, 'id'>): WaterQuality => {
  const records = loadWaterQuality();
  const newRecord: WaterQuality = { ...record, id: crypto.randomUUID() };
  records.push(newRecord);
  saveWaterQuality(records);
  return newRecord;
};

export const getWaterQualityByCage = (cageId: string): WaterQuality[] => {
  return loadWaterQuality()
    .filter((wq) => wq.cageId === cageId)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
};

// Fish Health operations
export const loadFishHealth = (): FishHealth[] => loadFromStorage<FishHealth>(STORAGE_KEYS.FISH_HEALTH, getInitialFishHealth());
export const saveFishHealth = (data: FishHealth[]): void => { saveToStorage(STORAGE_KEYS.FISH_HEALTH, data); syncFishHealth(data).catch(console.warn); };

export const addFishHealth = (record: Omit<FishHealth, 'id'>): FishHealth => {
  const records = loadFishHealth();
  const newRecord: FishHealth = { ...record, id: crypto.randomUUID() };
  records.push(newRecord);
  saveFishHealth(records);
  return newRecord;
};

export const getFishHealthByCage = (cageId: string): FishHealth[] => {
  return loadFishHealth()
    .filter((fh) => fh.cageId === cageId)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
};

// Feeding operations
export const loadFeeding = (): FeedingRecord[] => loadFromStorage<FeedingRecord>(STORAGE_KEYS.FEEDING, getInitialFeeding());
export const saveFeeding = (data: FeedingRecord[]): void => { saveToStorage(STORAGE_KEYS.FEEDING, data); syncFeeding(data).catch(console.warn); };

export const addFeeding = (record: Omit<FeedingRecord, 'id'>): FeedingRecord => {
  const records = loadFeeding();
  const newRecord: FeedingRecord = { ...record, id: crypto.randomUUID() };
  records.push(newRecord);
  saveFeeding(records);
  return newRecord;
};

export const getFeedingByCage = (cageId: string): FeedingRecord[] => {
  return loadFeeding()
    .filter((f) => f.cageId === cageId)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
};

// Production operations
export const loadProduction = (): Production[] => loadFromStorage<Production>(STORAGE_KEYS.PRODUCTION, getInitialProduction());
export const saveProduction = (data: Production[]): void => { saveToStorage(STORAGE_KEYS.PRODUCTION, data); syncProduction(data).catch(console.warn); };

export const addProduction = (record: Omit<Production, 'id'>): Production => {
  const records = loadProduction();
  const newRecord: Production = { ...record, id: crypto.randomUUID() };
  records.push(newRecord);
  saveProduction(records);
  return newRecord;
};

export const getProductionByCage = (cageId: string): Production[] => {
  return loadProduction()
    .filter((p) => p.cageId === cageId)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
};

// Alert operations
export const loadAlerts = (): Alert[] => loadFromStorage<Alert>(STORAGE_KEYS.ALERTS, []);
export const saveAlerts = (alerts: Alert[]): void => {
  saveToStorage(STORAGE_KEYS.ALERTS, alerts);
  syncAlerts(alerts).catch(console.warn);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('fins:alerts-changed'));
  }
};

export const addAlert = (alert: Omit<Alert, 'id'>): Alert => {
  const alerts = loadAlerts();
  const newAlert: Alert = { ...alert, id: crypto.randomUUID() };
  alerts.push(newAlert);
  saveAlerts(alerts);
  return newAlert;
};

export const updateAlert = (id: string, updates: Partial<Alert>): Alert | null => {
  const alerts = loadAlerts();
  const index = alerts.findIndex((a) => a.id === id);
  if (index === -1) return null;
  alerts[index] = { ...alerts[index], ...updates };
  saveAlerts(alerts);
  return alerts[index];
};

export const getActiveAlerts = (): Alert[] => {
  return loadAlerts()
    .filter((a) => a.status === 'active')
    .sort((a, b) => {
      const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      return severityOrder[a.severity] - severityOrder[b.severity];
    });
};

// Initial data generators (exported for DB seeding)
export function getInitialProvinces(): Province[] {
  return [
    {
      id: 'prov-1',
      name: 'Batanes',
      region: 'Cagayan Valley (Region II)',
    },
    {
      id: 'prov-2',
      name: 'Cagayan',
      region: 'Cagayan Valley (Region II)',
    },
    {
      id: 'prov-3',
      name: 'Isabela',
      region: 'Cagayan Valley (Region II)',
    },
    {
      id: 'prov-4',
      name: 'Nueva Vizcaya',
      region: 'Cagayan Valley (Region II)',
    },
    {
      id: 'prov-5',
      name: 'Quirino',
      region: 'Cagayan Valley (Region II)',
    },
  ];
}

export function getInitialMunicipalities(): Municipality[] {
  const municipalities: Municipality[] = [];
  
  // Batanes municipalities
  ['Basco', 'Itbayat', 'Ivana', 'Mahatao', 'Sabtang', 'Uyugan'].forEach((name, index) => {
    municipalities.push({
      id: `mun-prov1-${index + 1}`,
      name,
      provinceId: 'prov-1',
    });
  });
  
  // Cagayan municipalities
  ['Tuguegarao City', 'Aparri', 'Gonzaga', 'Santa Ana', 'Buguey', 'Lal-lo'].forEach((name, index) => {
    municipalities.push({
      id: `mun-prov2-${index + 1}`,
      name,
      provinceId: 'prov-2',
    });
  });
  
  // Isabela municipalities
  ['Ilagan City', 'Santiago City', 'Cauayan City', 'Cabagan', 'Tumauini', 'Palanan'].forEach((name, index) => {
    municipalities.push({
      id: `mun-prov3-${index + 1}`,
      name,
      provinceId: 'prov-3',
    });
  });
  
  // Nueva Vizcaya municipalities
  ['Bayombong', 'Bambang', 'Dupax del Sur', 'Solano', 'Kayapa', 'Aritao'].forEach((name, index) => {
    municipalities.push({
      id: `mun-prov4-${index + 1}`,
      name,
      provinceId: 'prov-4',
    });
  });
  
  // Quirino municipalities
  ['Cabarroguis', 'Diffun', 'Maddela', 'Saguday', 'Aglipay', 'Nagtipunan'].forEach((name, index) => {
    municipalities.push({
      id: `mun-prov5-${index + 1}`,
      name,
      provinceId: 'prov-5',
    });
  });
  
  return municipalities;
}

export function getInitialFarms(): Farm[] {
  const farms: Farm[] = [];
  const municipalities = getInitialMunicipalities();
  
  municipalities.forEach((municipality, munIndex) => {
    for (let i = 1; i <= 3; i++) {
      farms.push({
        id: `farm-${municipality.id}-${i}`,
        name: `${municipality.name} Fish Farm ${i}`,
        municipalityId: municipality.id,
        location: `Barangay ${i}, ${municipality.name}`,
        area: Math.round((5 + Math.random() * 20) * 10000),
        established: `20${15 + Math.floor(Math.random() * 8)}-${String(Math.floor(Math.random() * 12) + 1).padStart(2, '0')}-15`,
        manager: ['Juan Dela Cruz', 'Maria Santos', 'Pedro Reyes', 'Ana Garcia', 'Jose Fernandez'][munIndex % 5],
      });
    }
  });
  
  return farms;
}

function getInitialCages(): Cage[] {
  return [];
}

function getInitialWaterQuality(): WaterQuality[] {
  return [];
}

function getInitialFishHealth(): FishHealth[] {
  return [];
}

function getInitialFeeding(): FeedingRecord[] {
  return [];
}

function getInitialProduction(): Production[] {
  return [];
}

export function getInitialFishSpecies(): FishSpecies[] {
  return [
    {
      id: 'species-1',
      name: 'Nile Tilapia',
      waterType: 'freshwater',
      mortalityRate: 15,
      maxGrowth: 4,
      priceLevels: [25, 35, 50, 75],
      notes: 'Popular freshwater species, fast growing and adaptable',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'species-2',
      name: 'Milkfish (Bangus)',
      waterType: 'brackish',
      mortalityRate: 12,
      maxGrowth: 5,
      priceLevels: [30, 45, 65, 90, 120],
      notes: 'National fish of the Philippines, thrives in brackish water',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'species-3',
      name: 'Grouper (Lapu-lapu)',
      waterType: 'brackish',
      mortalityRate: 18,
      maxGrowth: 5,
      priceLevels: [50, 80, 120, 180, 250],
      notes: 'Premium species, requires careful monitoring',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'species-4',
      name: 'Asian Sea Bass (Barramundi)',
      waterType: 'brackish',
      mortalityRate: 14,
      maxGrowth: 4,
      priceLevels: [40, 65, 95, 135],
      notes: 'Euryhaline species, tolerates varying salinity',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'species-5',
      name: 'African Catfish',
      waterType: 'freshwater',
      mortalityRate: 10,
      maxGrowth: 3,
      priceLevels: [20, 35, 55],
      notes: 'Hardy species, good for beginners',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'species-6',
      name: 'Common Carp',
      waterType: 'freshwater',
      mortalityRate: 13,
      maxGrowth: 4,
      priceLevels: [22, 38, 58, 85],
      notes: 'Adaptable to various conditions',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'species-7',
      name: 'Red Snapper',
      waterType: 'brackish',
      mortalityRate: 16,
      maxGrowth: 5,
      priceLevels: [45, 75, 115, 165, 230],
      notes: 'High-value species for commercial farming',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'species-8',
      name: 'Silver Pompano',
      waterType: 'brackish',
      mortalityRate: 11,
      maxGrowth: 3,
      priceLevels: [35, 60, 95],
      notes: 'Fast growing, good market demand',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'species-9',
      name: 'Giant Freshwater Prawn',
      waterType: 'freshwater',
      mortalityRate: 20,
      maxGrowth: 4,
      priceLevels: [40, 70, 110, 160],
      notes: 'Requires careful water quality management',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'species-10',
      name: 'Mud Crab',
      waterType: 'brackish',
      mortalityRate: 22,
      maxGrowth: 3,
      priceLevels: [50, 85, 130],
      notes: 'High mortality but excellent market price',
      createdAt: new Date().toISOString(),
    },
  ];
}

// User operations
export const loadUsers = (): User[] => loadFromStorage<User>(STORAGE_KEYS.USERS, getInitialUsers());

export const getUserById = (id: string): User | null => {
  return loadUsers().find((u) => u.id === id) || null;
};

export const getUserByUsername = (username: string): User | null => {
  return loadUsers().find((u) => u.username === username) || null;
};

export const addUser = async (user: Omit<User, 'id' | 'createdAt'>): Promise<User> => {
  const users = loadUsers();
  const actor = getCurrentUser();
  if (!actor) throw new Error('Your session is no longer valid');
  const newUser: User = {
    ...user,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  await createUserRecord(newUser, actor);
  users.push(newUser);
  saveToStorage(STORAGE_KEYS.USERS, users);
  return newUser;
};

export const updateUser = async (id: string, updates: Partial<User>): Promise<User | null> => {
  const users = loadUsers();
  const index = users.findIndex((u) => u.id === id);
  if (index === -1) return null;

  const currentUser = getCurrentUser();
  if (!currentUser) throw new Error('Your session is no longer valid');
  const updatedUser = { ...users[index], ...updates };
  await updateUserRecord(updatedUser, currentUser);
  users[index] = updatedUser;
  saveToStorage(STORAGE_KEYS.USERS, users);

  if (currentUser?.id === id) {
    setCurrentUser(users[index]);
  }

  return users[index];
};

export const deleteUser = async (id: string): Promise<boolean> => {
  const users = loadUsers();
  const user = users.find((candidate) => candidate.id === id);
  if (!user || user.role === 'admin') return false;
  const actor = getCurrentUser();
  if (!actor) throw new Error('Your session is no longer valid');

  await deleteUserRecord(user, actor);
  const filtered = users.filter((u) => u.id !== id);

  saveToStorage(STORAGE_KEYS.USERS, filtered);
  return true;
};

// Current user session
export const getCurrentUser = (): User | null => {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
};

export const setCurrentUser = (user: User | null): void => {
  if (user) {
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));
  } else {
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
  }
};

export const logout = (): void => {
  setCurrentUser(null);
};

// Restock History operations
export const loadRestockHistory = (): RestockHistory[] => loadFromStorage<RestockHistory>(STORAGE_KEYS.RESTOCK_HISTORY, []);
export const saveRestockHistory = (history: RestockHistory[]): void => { saveToStorage(STORAGE_KEYS.RESTOCK_HISTORY, history); syncRestockHistory(history).catch(console.warn); };

export const loadHarvestHistory = (): HarvestHistory[] => loadFromStorage<HarvestHistory>(STORAGE_KEYS.HARVEST_HISTORY, []);
export const saveHarvestHistory = (history: HarvestHistory[]): void => { saveToStorage(STORAGE_KEYS.HARVEST_HISTORY, history); syncHarvestHistory(history).catch(console.warn); };

export const addHarvestRecord = (record: Omit<HarvestHistory, 'id' | 'timestamp'>): HarvestHistory => {
  const history = loadHarvestHistory();
  const newRecord: HarvestHistory = {
    ...record,
    id: Date.now().toString(),
    timestamp: new Date().toISOString(),
  };
  history.push(newRecord);
  saveHarvestHistory(history);
  return newRecord;
};

export const addRestockHistory = (record: Omit<RestockHistory, 'id'>): RestockHistory => {
  const history = loadRestockHistory();
  const newRecord: RestockHistory = { ...record, id: crypto.randomUUID() };
  history.push(newRecord);
  saveRestockHistory(history);
  return newRecord;
};

export const getRestockHistoryByCage = (cageId: string): RestockHistory[] => {
  return loadRestockHistory()
    .filter((h) => h.cageId === cageId)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
};

function getInitialUsers(): User[] {
  // Accounts are seeded from Supabase on startup via db.ts initFromCloud().
  // Return empty here so no temp credentials exist locally.
  return [];
}
