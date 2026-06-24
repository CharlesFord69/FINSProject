import { WaterQuality, Alert, waterQualityThresholds, FishHealth } from '../types';
import { addAlert, getCageById } from './storage';

export function checkWaterQualityThresholds(wq: WaterQuality): Alert[] {
  const alerts: Alert[] = [];
  const cage = getCageById(wq.cageId);
  if (!cage) return alerts;

  waterQualityThresholds.forEach((threshold) => {
    const value = wq[threshold.parameter as keyof WaterQuality];
    if (typeof value !== 'number') return;

    let severity: 'low' | 'medium' | 'high' | 'critical' | null = null;
    let message = '';

    // Check critical thresholds first
    if (threshold.criticalMin !== undefined && value < threshold.criticalMin) {
      severity = 'critical';
      message = `CRITICAL: ${threshold.parameter} is critically low (${value.toFixed(2)}) - below ${threshold.criticalMin}`;
    } else if (threshold.criticalMax !== undefined && value > threshold.criticalMax) {
      severity = 'critical';
      message = `CRITICAL: ${threshold.parameter} is critically high (${value.toFixed(2)}) - above ${threshold.criticalMax}`;
    }
    // Check warning thresholds
    else if (threshold.min !== undefined && value < threshold.min) {
      severity = 'high';
      message = `WARNING: ${threshold.parameter} is low (${value.toFixed(2)}) - below recommended ${threshold.min}`;
    } else if (threshold.max !== undefined && value > threshold.max) {
      severity = 'high';
      message = `WARNING: ${threshold.parameter} is high (${value.toFixed(2)}) - above recommended ${threshold.max}`;
    }

    if (severity) {
      const alert = addAlert({
        cageId: wq.cageId,
        cageName: cage.name,
        timestamp: wq.timestamp,
        type: 'water_quality',
        severity,
        parameter: threshold.parameter,
        value: value,
        threshold: threshold.min || threshold.max || 0,
        message,
        status: 'active',
      });
      alerts.push(alert);
    }
  });

  return alerts;
}

export function checkFishHealthStatus(health: FishHealth): Alert[] {
  const alerts: Alert[] = [];
  const cage = getCageById(health.cageId);
  if (!cage) return alerts;

  // Check mortality rate
  const mortalityRate = (health.mortalityCount / cage.currentPopulation) * 100;
  if (mortalityRate > 0.5) {
    const alert = addAlert({
      cageId: health.cageId,
      cageName: cage.name,
      timestamp: health.timestamp,
      type: 'health',
      severity: mortalityRate > 1 ? 'critical' : 'high',
      parameter: 'mortality_rate',
      value: mortalityRate.toFixed(2),
      threshold: '0.5',
      message: `High mortality rate detected: ${mortalityRate.toFixed(2)}% (${health.mortalityCount} fish)`,
      status: 'active',
    });
    alerts.push(alert);
  }

  // Check health status
  if (health.healthStatus === 'poor' || health.healthStatus === 'critical') {
    const alert = addAlert({
      cageId: health.cageId,
      cageName: cage.name,
      timestamp: health.timestamp,
      type: 'health',
      severity: health.healthStatus === 'critical' ? 'critical' : 'high',
      parameter: 'health_status',
      value: health.healthStatus,
      threshold: 'good',
      message: `Fish health status is ${health.healthStatus.toUpperCase()}`,
      status: 'active',
    });
    alerts.push(alert);
  }

  // Check for disease
  if (health.diseaseObserved && health.diseaseObserved.toLowerCase() !== 'none') {
    const alert = addAlert({
      cageId: health.cageId,
      cageName: cage.name,
      timestamp: health.timestamp,
      type: 'health',
      severity: 'critical',
      parameter: 'disease',
      value: health.diseaseObserved,
      threshold: 'none',
      message: `Disease detected: ${health.diseaseObserved}`,
      status: 'active',
    });
    alerts.push(alert);
  }

  return alerts;
}

export function checkPopulationCapacity(cageId: string, currentPopulation: number): Alert | null {
  const cage = getCageById(cageId);
  if (!cage) return null;

  const utilizationRate = (currentPopulation / cage.capacity) * 100;

  if (utilizationRate > 95) {
    return addAlert({
      cageId: cage.id,
      cageName: cage.name,
      timestamp: new Date().toISOString(),
      type: 'production',
      severity: 'high',
      parameter: 'capacity',
      value: utilizationRate.toFixed(1),
      threshold: '90',
      message: `${cage.name} is at ${utilizationRate.toFixed(1)}% capacity - near maximum`,
      status: 'active',
    });
  }

  return null;
}
