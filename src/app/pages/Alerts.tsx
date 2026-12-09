import { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { loadAlerts, updateAlert, loadCages, getCurrentUser, loadFarms, loadFishSpecies, getAssignedMunicipalityIds } from '../lib/storage';
import { Alert, Cage, Farm, FishSpecies } from '../types';
import { AlertTriangle, CheckCircle, Info } from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '../components/ui/tooltip';
import { toast } from 'sonner';
import { formatSquareMeters } from '../lib/units';

const isValidationRequest = (alert: Alert): boolean =>
  ['culture_unit_validation', 'restock_validation'].includes(
    alert.parameter || '',
  );

export function Alerts() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [cages, setCages] = useState<Cage[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [fishSpecies, setFishSpecies] = useState<FishSpecies[]>([]);
  const currentUser = getCurrentUser();

  useEffect(() => {
    loadAlertsData();
    setCages(loadCages());
    setFarms(loadFarms());
    setFishSpecies(loadFishSpecies());
  }, []);

  const loadAlertsData = () => {
    const allAlerts = loadAlerts();
    const allCages = loadCages();
    const allFarms = loadFarms();

    // Create alerts for calamity-affected farms
    const calamityAlerts: Alert[] = [];
    allFarms.forEach(farm => {
      if (farm.calamityStatus?.isAffected) {
        // Get all cages in this farm
        const farmCages = allCages.filter(cage => cage.farmId === farm.id);

        farmCages.forEach(cage => {
          // Create a calamity alert for each cage in the affected farm
          calamityAlerts.push({
            id: `calamity-${farm.id}-${cage.id}`,
            cageId: cage.id,
            cageName: cage.name,
            type: 'system',
            severity: 'critical',
            title: 'Calamity Affected',
            message: `${farm.calamityStatus.calamityType || 'Calamity'}: ${farm.calamityStatus.description || 'This cage is in a calamity-affected farm'}`,
            parameter: 'Calamity Type',
            value: farm.calamityStatus.calamityType || 'Unknown',
            threshold: 'N/A',
            timestamp: farm.calamityStatus.dateReported || new Date().toISOString(),
            status: 'active',
          });
        });
      }
    });

    // Combine regular alerts with calamity alerts
    const combinedAlerts = [...allAlerts, ...calamityAlerts];

    // Filter alerts based on user role
    if (currentUser && currentUser.role !== 'admin') {
      const assignedMunicipalityIds = getAssignedMunicipalityIds(currentUser, allFarms);
      const visibleFarmIds = allFarms
        .filter(farm => assignedMunicipalityIds.includes(farm.municipalityId))
        .map(farm => farm.id);
      const userCages = allCages.filter(cage => visibleFarmIds.includes(cage.farmId));
      const userCageIds = new Set(userCages.map(c => c.id));
      setAlerts(
        combinedAlerts.filter(
          (alert) =>
            userCageIds.has(alert.cageId) &&
            !isValidationRequest(alert)
        )
      );
    } else {
      // Admins see all alerts
      setAlerts(
        combinedAlerts.filter(
          (alert) => !isValidationRequest(alert)
        )
      );
    }
  };

  const getCageName = (cageId: string): string => {
    const cage = cages.find(c => c.id === cageId);
    return cage?.name || 'Unknown Cage';
  };

  const filteredAlerts = [...alerts].sort((a, b) => {
    // Sort by severity first
    const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    const severityDiff = severityOrder[a.severity] - severityOrder[b.severity];
    if (severityDiff !== 0) return severityDiff;

    // Then by timestamp (newest first)
    return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
  });

  const handleResolve = (alertId: string) => {
    // Encoders resolve operational alerts; Validators handle review requests.
    if (currentUser?.role !== 'encoder') {
      toast.error('Only Encoders can resolve operational alerts');
      return;
    }
    // Don't allow resolving calamity alerts (they're virtual)
    if (alertId.startsWith('calamity-')) {
      toast.error('Calamity alerts can only be resolved by updating the farm calamity status');
      return;
    }
    const alert = alerts.find((item) => item.id === alertId);
    if (alert && isValidationRequest(alert)) {
      toast.error('Validation requests must be reviewed by a Validator');
      return;
    }
    updateAlert(alertId, {
      status: 'resolved',
      resolvedBy: currentUser?.username || 'Current User',
      resolvedAt: new Date().toISOString(),
    });
    loadAlertsData();
    toast.success('Alert resolved');
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'destructive';
      case 'high':
        return 'default';
      case 'medium':
        return 'secondary';
      default:
        return 'outline';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'water_quality':
        return '💧';
      case 'health':
        return '🏥';
      case 'feeding':
        return '🍽️';
      case 'production':
        return '📊';
      default:
        return '⚠️';
    }
  };

  const stats = {
    total: alerts.length,
  };

  if (currentUser?.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-[#f8fcff]">
      <div className="bg-gradient-to-r from-[#2f7fd5] via-[#126ed0] to-[#0463ca] text-white border-b border-[#d7b75f]/60 [&_p]:text-white/85 [&_a]:text-white/90 py-8 px-4">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-4xl mb-2">Alert Management</h1>
          <p className="text-brand-800">Monitor and manage system alerts</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-1 gap-6 mb-8 max-w-xs">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center gap-1.5">
                <CardTitle className="text-sm">Total Alerts</CardTitle>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="right">
                    Total active alerts including water quality, fish health, and calamity events
                  </TooltipContent>
                </Tooltip>
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl">{stats.total}</div>
            </CardContent>
          </Card>
        </div>

        {/* Alerts Table */}
        <Card>
          <CardHeader>
            <CardTitle>Alerts</CardTitle>
          </CardHeader>
          <CardContent>
            {filteredAlerts.length === 0 ? (
              <div className="py-12 text-center">
                <AlertTriangle className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">No alerts found matching your criteria</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-3 px-4 font-semibold">Owner</th>
                      <th className="text-left py-3 px-4 font-semibold">Owner's ID</th>
                      <th className="text-left py-3 px-4 font-semibold">Culture Unit</th>
                      <th className="text-left py-3 px-4 font-semibold">
                        <Tooltip>
                          <TooltipTrigger className="flex items-center gap-1 cursor-help">
                            Calamity Type <Info className="h-3 w-3 text-muted-foreground" />
                          </TooltipTrigger>
                          <TooltipContent>Type of calamity event affecting this culture unit (e.g. flood, storm)</TooltipContent>
                        </Tooltip>
                      </th>
                      <th className="text-left py-3 px-4 font-semibold">
                        <Tooltip>
                          <TooltipTrigger className="flex items-center gap-1 cursor-help">
                            Area (sqm) <Info className="h-3 w-3 text-muted-foreground" />
                          </TooltipTrigger>
                          <TooltipContent>Total farm area in square meters</TooltipContent>
                        </Tooltip>
                      </th>
                      <th className="text-left py-3 px-4 font-semibold">Species</th>
                      <th className="text-left py-3 px-4 font-semibold">
                        <Tooltip>
                          <TooltipTrigger className="flex items-center gap-1 cursor-help">
                            # of Fingerlings Affected <Info className="h-3 w-3 text-muted-foreground" />
                          </TooltipTrigger>
                          <TooltipContent>Current live fish count at the time of the calamity event</TooltipContent>
                        </Tooltip>
                      </th>
                      <th className="text-left py-3 px-4 font-semibold">
                        <Tooltip>
                          <TooltipTrigger className="flex items-center gap-1 cursor-help">
                            Price Damage <Info className="h-3 w-3 text-muted-foreground" />
                          </TooltipTrigger>
                          <TooltipContent>Estimated monetary value of fish lost, calculated from stocking age × market price per species</TooltipContent>
                        </Tooltip>
                      </th>
                      <th className="text-left py-3 px-4 font-semibold">Remarks</th>
                      <th className="text-left py-3 px-4 font-semibold">
                        <Tooltip>
                          <TooltipTrigger className="flex items-center gap-1 cursor-help">
                            Actions <Info className="h-3 w-3 text-muted-foreground" />
                          </TooltipTrigger>
                          <TooltipContent>Encoders can resolve operational alerts after taking corrective action</TooltipContent>
                        </Tooltip>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAlerts.map((alert) => {
                      const cage = cages.find(c => c.id === alert.cageId);
                      const farm = cage ? farms.find(f => f.id === cage.farmId) : null;
                      const ownerName = farm?.manager || 'Unknown';
                      const ownerId = farm?.ownerId || `OID-${farm?.id.slice(0, 8)}`;
                      const farmArea = farm?.area || 0;
                      const species = cage?.species || 'Unknown';
                      const fingerlings = cage?.currentPopulation || 0;
                      const status = cage?.status || 'inactive';

                      // Calculate price damage
                      let priceDamage = 0;
                      if (cage?.stockingDate) {
                        const speciesData = cage.species ? fishSpecies.find(s => s.name.toLowerCase() === cage.species!.toLowerCase()) : undefined;
                        if (speciesData?.priceLevels && speciesData.priceLevels.length > 0) {
                          const stockingDate = new Date(cage.stockingDate);
                          const currentDate = new Date();
                          const monthsDiff = Math.floor((currentDate.getTime() - stockingDate.getTime()) / (1000 * 60 * 60 * 24 * 30));
                          const monthIndex = Math.min(Math.max(monthsDiff, 0), speciesData.priceLevels.length - 1);
                          const pricePerFingerling = speciesData.priceLevels[monthIndex] || 0;
                          priceDamage = fingerlings * pricePerFingerling;
                        }
                      }

                      return (
                        <tr
                          key={alert.id}
                          className={`border-b hover:bg-[#f8fcff] ${
                            alert.severity === 'critical'
                              ? 'bg-rose-50'
                              : alert.severity === 'high'
                              ? 'bg-orange-50'
                              : ''
                          }`}
                        >
                          <td className="py-3 px-4">{ownerName}</td>
                          <td className="py-3 px-4">
                            <span className="text-sm text-gray-600">{ownerId}</span>
                          </td>
                          <td className="py-3 px-4">
                            <div>
                              <div className="font-medium">{alert.cageName || getCageName(alert.cageId)}</div>
                              <div className="text-xs text-muted-foreground">{alert.title}</div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            {alert.id.startsWith('calamity-') ? (
                              <span className="text-rose-600 font-medium">{farm?.calamityStatus?.calamityType || 'Unknown'}</span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {formatSquareMeters(farmArea)}
                          </td>
                          <td className="py-3 px-4">{species}</td>
                          <td className="py-3 px-4">{fingerlings.toLocaleString()}</td>
                          <td className="py-3 px-4">
                            {priceDamage > 0 ? (
                              <span className="font-medium text-rose-600">₱{priceDamage.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              variant={
                                status === 'active'
                                  ? 'default'
                                  : status === 'maintenance'
                                  ? 'secondary'
                                  : 'outline'
                              }
                            >
                              {status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex gap-2">
                              {alert.status === 'active' &&
                                !isValidationRequest(alert) &&
                                !alert.id.startsWith('calamity-') &&
                                currentUser?.role === 'encoder' && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      size="sm"
                                      variant="default"
                                      onClick={() => handleResolve(alert.id)}
                                    >
                                      <CheckCircle className="w-3 h-3 mr-1" />
                                      Resolve
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Mark this alert as resolved after taking corrective action</TooltipContent>
                                </Tooltip>
                              )}
                              {cages.find(c => c.id === alert.cageId) && (
                                alert.id.startsWith('calamity-') ? (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Link to={`/farms/farm/${cages.find(c => c.id === alert.cageId)?.farmId}`}>
                                        <Button variant="outline" size="sm">View Farm</Button>
                                      </Link>
                                    </TooltipTrigger>
                                    <TooltipContent>Go to the farm detail page to update calamity status</TooltipContent>
                                  </Tooltip>
                                ) : (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Link to={`/cages/${alert.cageId}`}>
                                        <Button variant="outline" size="sm">View</Button>
                                      </Link>
                                    </TooltipTrigger>
                                    <TooltipContent>Open the culture unit detail page</TooltipContent>
                                  </Tooltip>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
