export interface Province {
  id: string;
  name: string;
  region: string;
}

export interface Municipality {
  id: string;
  name: string;
  provinceId: string;
}

export interface User {
  id: string;
  username: string;
  password: string; // In production, this would be hashed
  role: 'admin' | 'encoder' | 'validator';
  assignedFarmIds: string[]; // For users, which farms they can access
  twoFactorSecret?: string;
  twoFactorEnabled: boolean;
  createdAt: string;
  lastLogin?: string;
}

export interface Farm {
  id: string;
  name: string;
  municipalityId: string;
  location: string;
  area: number;
  established: string;
  manager: string;
  ownerId?: string;
  ownerPhone?: string;
  pin?: string;
  calamityStatus?: {
    isAffected: boolean;
    calamityType?: string;
    dateReported?: string;
    description?: string;
    updatedBy?: string;
    resolutionStatus?: string; // pending, restocked, recovering, resolved
    resolutionNotes?: string;
    resolvedDate?: string;
    photos?: string[]; // base64 encoded photos
  };
}

export interface Cage {
  id: string;
  name: string;
  type: 'cage' | 'pond';
  farmId: string;
  capacity: number;
  dimensions: {
    length: number;
    width: number;
  };
  // Input fields (optional, filled via "Input" feature)
  waterType?: 'brackish' | 'freshwater';
  species?: string;
  speciesId?: string;
  currentPopulation?: number;
  estimatedLivestockCount?: number; // Estimated number considering mortality rate
  stockingDate?: string; // When livestock was put into the cage/pond
  harvestDate?: string; // When it will be harvested
  status?: 'active' | 'maintenance' | 'inactive';
  // Legacy fields
  installDate?: string;
  currentPH?: number; // Current pH level of the water
  location?: string;
  lastUpdated?: string;
}

export interface WaterQuality {
  id: string;
  cageId: string;
  timestamp: string;
  temperature: number;
  ph: number;
  dissolvedOxygen: number;
  salinity: number;
  ammonia: number;
  turbidity: number;
  recordedBy: string;
}

export interface FishHealth {
  id: string;
  cageId: string;
  timestamp: string;
  observationType: 'routine' | 'investigation' | 'emergency';
  healthStatus: 'excellent' | 'good' | 'fair' | 'poor' | 'critical';
  mortalityCount: number;
  diseaseObserved: string;
  behaviorNotes: string;
  actionTaken: string;
  recordedBy: string;
}

export interface FeedingRecord {
  id: string;
  cageId: string;
  timestamp: string;
  feedType: string;
  quantityKg: number;
  feedingMethod: 'manual' | 'automatic';
  feedingDuration: number;
  feedConversionRate: number;
  notes: string;
  recordedBy: string;
}

export interface Production {
  id: string;
  cageId: string;
  timestamp: string;
  measurementType: 'sampling' | 'harvest' | 'transfer';
  sampleSize: number;
  averageWeight: number;
  totalBiomass: number;
  growthRate: number;
  survivalRate: number;
  notes: string;
  recordedBy: string;
}

export interface Alert {
  id: string;
  cageId: string;
  cageName?: string;
  type: 'water_quality' | 'fish_health' | 'feeding' | 'system';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  message: string;
  parameter?: string;
  value?: string;
  threshold?: string;
  timestamp: string;
  status: 'active' | 'acknowledged' | 'resolved';
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface FishSpecies {
  id: string;
  name: string;
  waterType: 'brackish' | 'freshwater';
  mortalityRate: number; // percentage
  maxGrowth: number; // 1 to 5 months
  priceLevels?: number[]; // price per month (based on maxGrowth)
  notes?: string;
  createdAt: string;
}

export interface RestockHistory {
  id: string;
  cageId: string;
  timestamp: string;
  reason: 'harvest' | 'calamity' | 'mortality' | 'other';
  reasonDetails?: string;
  previousPopulation: number;
  newPopulation: number;
  newStockingDate: string;
  newHarvestDate?: string;
  recordedBy: string;
}

export interface HarvestHistory {
  id: string;
  cageId: string;
  cageName: string;
  farmId: string;
  farmName: string;
  species: string;
  harvestedQuantity: number;
  stockingDate?: string;
  harvestDate: string;
  waterType?: 'brackish' | 'freshwater';
  recordedBy: string;
  timestamp: string;
}

export interface WaterQualityThreshold {
  parameter: string;
  min?: number;
  max?: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
}

export const waterQualityThresholds: WaterQualityThreshold[] = [
  {
    parameter: 'temperature',
    min: 18,
    max: 32,
    severity: 'high',
    message: 'Temperature outside optimal range',
  },
  {
    parameter: 'ph',
    min: 6.5,
    max: 9.0,
    severity: 'high',
    message: 'pH level outside safe range',
  },
  {
    parameter: 'dissolvedOxygen',
    min: 5.0,
    severity: 'critical',
    message: 'Dissolved oxygen critically low',
  },
  {
    parameter: 'ammonia',
    max: 0.5,
    severity: 'high',
    message: 'Ammonia levels elevated',
  },
  {
    parameter: 'turbidity',
    max: 30,
    severity: 'medium',
    message: 'High turbidity detected',
  },
];
