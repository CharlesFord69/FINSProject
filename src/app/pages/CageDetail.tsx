import { useState, useEffect } from 'react';
import { useParams, Link, useSearchParams } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { DatePicker } from '../components/ui/date-picker';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import {
  getCageById,
  loadAlerts,
  addAlert,
  getCurrentUser,
  getRestockHistoryByCage,
  getFarmById,
  canManageFarm,
  loadFishSpecies,
  loadUsers,
  getAssignedMunicipalityIds,
} from '../lib/storage';
import { Cage, Alert, RestockHistory } from '../types';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

const calculateHarvestDate = (
  stockingDate: string,
  speciesId?: string,
  speciesName?: string,
): string => {
  if (!stockingDate || (!speciesId && !speciesName)) return '';

  const species = loadFishSpecies().find(
    (item) => item.id === speciesId || item.name === speciesName,
  );
  if (!species?.maxGrowth) return '';

  const harvestDate = new Date(stockingDate);
  harvestDate.setMonth(harvestDate.getMonth() + species.maxGrowth);
  return harvestDate.toISOString().split('T')[0];
};

export function CageDetail() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const shouldOpenRestock = searchParams.get('restock') === 'true';
  const [cage, setCage] = useState<Cage | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [restockHistory, setRestockHistory] = useState<RestockHistory[]>([]);
  const [isRestockDialogOpen, setIsRestockDialogOpen] = useState(false);
  const fishSpecies = loadFishSpecies();
  const [restockForm, setRestockForm] = useState({
    reason: 'harvest' as 'harvest' | 'calamity' | 'mortality' | 'other',
    reasonDetails: '',
    speciesId: '',
    newPopulation: '',
    newStockingDate: new Date().toISOString().split('T')[0],
    newHarvestDate: '',
  });

  useEffect(() => {
    if (id) {
      const cageData = getCageById(id);
      const farm = cageData ? getFarmById(cageData.farmId) : null;
      const accessibleCage = canManageFarm(getCurrentUser(), farm)
        ? cageData
        : null;
      setCage(accessibleCage);

      if (accessibleCage) {
        const selectedSpecies = loadFishSpecies().find(
          (species) =>
            species.id === accessibleCage.speciesId ||
            species.name === accessibleCage.species,
        );
        setAlerts(
          loadAlerts().filter(
            (alert) =>
              alert.cageId === id &&
              alert.status === 'active' &&
              !['culture_unit_validation', 'restock_validation'].includes(
                alert.parameter || '',
              ),
          ),
        );
        setRestockHistory(getRestockHistoryByCage(id));
        setRestockForm((previous) => ({
          ...previous,
          speciesId: selectedSpecies?.id || '',
          newHarvestDate: calculateHarvestDate(
            previous.newStockingDate,
            selectedSpecies?.id,
            selectedSpecies?.name,
          ),
        }));
        if (
          shouldOpenRestock &&
          getCurrentUser()?.role === 'encoder' &&
          (accessibleCage.species ||
            accessibleCage.stockingDate ||
            accessibleCage.currentPopulation !== undefined)
        ) {
          setIsRestockDialogOpen(true);
        }
      }
    }
  }, [id, shouldOpenRestock]);

  const handleRestockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const currentUser = getCurrentUser();

    if (currentUser?.role !== 'encoder') {
      toast.error('Only Encoders can submit restock data');
      return;
    }

    if (!cage || !restockForm.newPopulation || !restockForm.speciesId) {
      toast.error('Please fill in all required fields');
      return;
    }

    const newPop = parseInt(restockForm.newPopulation);
    const selectedSpecies = fishSpecies.find(
      (species) => species.id === restockForm.speciesId,
    );
    if (!selectedSpecies) {
      toast.error('Please select a valid species');
      return;
    }
    const farm = getFarmById(cage.farmId);
    if (!farm) {
      toast.error('The farm for this culture unit is no longer available');
      return;
    }

    const hasPendingValidation = loadAlerts().some(
      (alert) =>
        alert.cageId === cage.id &&
        alert.parameter === 'restock_validation' &&
        alert.status === 'active',
    );
    if (hasPendingValidation) {
      toast.error('This culture unit already has a restock awaiting validation');
      return;
    }

    const hasAssignedValidator = loadUsers().some(
      (user) =>
        user.role === 'validator' &&
        getAssignedMunicipalityIds(user).includes(farm.municipalityId),
    );
    if (!hasAssignedValidator) {
      toast.error('No Validator is assigned to this municipality');
      return;
    }

    addAlert({
      cageId: cage.id,
      cageName: cage.name,
      type: 'system',
      severity: 'medium',
      title: 'Restock Validation',
      message: 'You submitted restock data for validator review.',
      parameter: 'restock_validation',
      value: JSON.stringify({
        farmId: farm.id,
        farmName: farm.name,
        submittedBy: currentUser?.username || 'Unknown',
        speciesId: selectedSpecies.id,
        species: selectedSpecies.name,
        waterType: selectedSpecies.waterType,
        previousPopulation: cage.currentPopulation ?? 0,
        newPopulation: newPop,
        newStockingDate: restockForm.newStockingDate,
        newHarvestDate: restockForm.newHarvestDate || undefined,
        reason: restockForm.reason,
        reasonDetails: restockForm.reasonDetails,
      }),
      timestamp: new Date().toISOString(),
      status: 'active',
    });
    toast.success('Restock was sent to the Validator');
    setIsRestockDialogOpen(false);
  };

  const handleRestockStockingDateChange = (date: string) => {
    const selectedSpecies = fishSpecies.find(
      (species) => species.id === restockForm.speciesId,
    );
    setRestockForm((previous) => ({
      ...previous,
      newStockingDate: date,
      newHarvestDate: calculateHarvestDate(
        date,
        selectedSpecies?.id,
        selectedSpecies?.name,
      ),
    }));
  };

  const handleRestockSpeciesChange = (speciesId: string) => {
    const selectedSpecies = fishSpecies.find(
      (species) => species.id === speciesId,
    );
    setRestockForm((previous) => ({
      ...previous,
      speciesId,
      newHarvestDate: calculateHarvestDate(
        previous.newStockingDate,
        selectedSpecies?.id,
        selectedSpecies?.name,
      ),
    }));
  };

  if (!cage) {
    return (
      <div className="min-h-screen bg-[#f8fcff] flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-500 mb-4">Culture unit not found</p>
          <Link to={getCurrentUser()?.role === 'admin' ? '/farms' : '/my-farms'}>
            <Button variant="outline">Back to Farms</Button>
          </Link>
        </div>
      </div>
    );
  }

  const utilizationRate = ((cage.currentPopulation ?? 0) / cage.capacity) * 100;

  return (
    <>
    <div className="min-h-screen bg-[#f8fcff]">
      <div className="bg-gradient-to-r from-[#2f7fd5] via-[#126ed0] to-[#0463ca] text-white border-b border-[#d7b75f]/60 [&_p]:text-white/85 [&_a]:text-white/90 py-6 px-4">
        <div className="max-w-7xl mx-auto">
          <Link to={`/farms/farm/${cage.farmId}`} className="inline-flex items-center gap-2 text-brand-800 hover:text-brand-950 mb-4">
            <ArrowLeft className="w-4 h-4" />
            Back to Farm
          </Link>
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl mb-2">{cage.name}</h1>
              <p className="text-brand-800">{cage.status === 'inactive' ? 'N/A' : (cage.species || 'Not assigned')}</p>
            </div>
            <div className="flex gap-2 items-center">
              <Badge variant={cage.status === 'active' ? 'default' : 'secondary'} className="text-lg">
                {cage.status}
              </Badge>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Alerts */}
        {alerts.length > 0 && (
          <Card className="mb-6 border-orange-200 bg-orange-50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-orange-900">
                <AlertTriangle className="h-5 w-5" />
                Active Alerts ({alerts.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {alerts.map((alert) => (
                  <div key={alert.id} className="bg-white p-3 rounded-md">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant={alert.severity === 'critical' ? 'destructive' : 'secondary'}>
                        {alert.severity}
                      </Badge>
                      <span className="text-sm text-gray-500">
                        {new Date(alert.timestamp).toLocaleString('en-US')}
                      </span>
                    </div>
                    <p className="text-sm">{alert.message}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Overview Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Population</CardTitle>
            </CardHeader>
            <CardContent>
              {cage.status === 'inactive' ? (
                <p className="text-lg">N/A</p>
              ) : (
                <>
                  <p className="text-lg">{(cage.currentPopulation || 0).toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground">of {cage.capacity.toLocaleString()} capacity</p>
                  {cage.estimatedLivestockCount !== undefined && (
                    <p className="text-xs text-green-600 mt-1">
                      Est. harvest: {cage.estimatedLivestockCount.toLocaleString()}
                    </p>
                  )}
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Capacity Utilization</CardTitle>
            </CardHeader>
            <CardContent>
              {cage.status === 'inactive' ? (
                <p className="text-lg">N/A</p>
              ) : (
                <>
                  <p className="text-lg">{utilizationRate.toFixed(1)}%</p>
                  <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                    <div
                      className={`h-2 rounded-full ${
                        utilizationRate > 90 ? 'bg-rose-500' : utilizationRate > 75 ? 'bg-yellow-500' : 'bg-green-500'
                      }`}
                      style={{ width: `${Math.min(utilizationRate, 100)}%` }}
                    />
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Stocking & Harvest</CardTitle>
            </CardHeader>
            <CardContent>
              {cage.status === 'inactive' ? (
                <p className="text-xs text-gray-600">N/A</p>
              ) : (
                <>
                  {cage.stockingDate && (
                    <p className="text-xs text-gray-600">
                      Stocked: {new Date(cage.stockingDate).toLocaleDateString('en-US')}
                    </p>
                  )}
                  {cage.harvestDate && (
                    <p className="text-xs text-gray-600">
                      Harvest: {new Date(cage.harvestDate).toLocaleDateString('en-US')}
                    </p>
                  )}
                  {cage.currentPH !== undefined && (
                    <p className="text-xs text-gray-600 mt-2">pH: {cage.currentPH.toFixed(1)}</p>
                  )}
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Dimensions</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-lg">
                {cage.dimensions.length} × {cage.dimensions.width}m
              </p>
              <p className="text-xs text-muted-foreground">L × W</p>
            </CardContent>
          </Card>
        </div>

        {/* Restock History */}
        <Card>
          <CardHeader>
            <CardTitle>Restock History</CardTitle>
          </CardHeader>
          <CardContent>
            {restockHistory.length > 0 ? (
              <div className="space-y-4">
                {restockHistory.map((history) => (
                  <div key={history.id} className="p-4 bg-[#f8fcff] rounded-lg border-l-4 border-brand-500">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-sm text-gray-500">
                        {new Date(history.timestamp).toLocaleString('en-US')} - {history.recordedBy}
                      </p>
                      <Badge variant={
                        history.reason === 'harvest' ? 'default' :
                        history.reason === 'calamity' ? 'destructive' :
                        'secondary'
                      }>
                        {history.reason}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                      <div>
                        <span className="text-gray-600">Previous Population:</span>{' '}
                        {history.previousPopulation.toLocaleString()}
                      </div>
                      <div>
                        <span className="text-gray-600">New Population:</span>{' '}
                        {history.newPopulation.toLocaleString()}
                      </div>
                      <div>
                        <span className="text-gray-600">New Stocking Date:</span>{' '}
                        {new Date(history.newStockingDate).toLocaleDateString('en-US')}
                      </div>
                      {history.newHarvestDate && (
                        <div>
                          <span className="text-gray-600">New Harvest Date:</span>{' '}
                          {new Date(history.newHarvestDate).toLocaleDateString('en-US')}
                        </div>
                      )}
                      {history.reasonDetails && (
                        <div className="col-span-2 md:col-span-3">
                          <span className="text-gray-600">Details:</span> {history.reasonDetails}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-gray-500 py-8">
                No restock history yet. Click the "Restock" button to record the first restock.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Restock Dialog */}
      <Dialog open={isRestockDialogOpen} onOpenChange={setIsRestockDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Restock Culture Unit</DialogTitle>
            <DialogDescription>
              Record a restock event for {cage.name}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleRestockSubmit}>
            <div className="grid gap-4 py-4">
              <div>
                <Label htmlFor="reason">
                  Reason for Restock <span className="text-rose-500">*</span>
                </Label>
                <Select
                  value={restockForm.reason}
                  onValueChange={(value) =>
                    setRestockForm({ ...restockForm, reason: value as any })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="harvest">After Harvest</SelectItem>
                    <SelectItem value="calamity">Due to Calamity</SelectItem>
                    <SelectItem value="mortality">High Mortality</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="reasonDetails">Additional Details</Label>
                <Input
                  id="reasonDetails"
                  value={restockForm.reasonDetails}
                  onChange={(e) =>
                    setRestockForm({ ...restockForm, reasonDetails: e.target.value })
                  }
                  placeholder="Optional description"
                />
              </div>

              <div>
                <Label htmlFor="restockSpecies">
                  Species <span className="text-rose-500">*</span>
                </Label>
                <Select
                  value={restockForm.speciesId}
                  onValueChange={handleRestockSpeciesChange}
                >
                  <SelectTrigger id="restockSpecies">
                    <SelectValue placeholder="Select species" />
                  </SelectTrigger>
                  <SelectContent>
                    {fishSpecies.map((species) => (
                      <SelectItem key={species.id} value={species.id}>
                        {species.name} ({species.waterType})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="newPopulation">
                  New Population Count <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="newPopulation"
                  type="number"
                  value={restockForm.newPopulation}
                  onChange={(e) =>
                    setRestockForm({ ...restockForm, newPopulation: e.target.value })
                  }
                  placeholder="e.g., 50000"
                  required
                />
              </div>

              <div>
                <Label htmlFor="newStockingDate">
                  New Stocking Date <span className="text-rose-500">*</span>
                </Label>
                <DatePicker
                  value={restockForm.newStockingDate}
                  onChange={handleRestockStockingDateChange}
                  placeholder="Select stocking date"
                />
              </div>

              <div>
                <Label htmlFor="newHarvestDate">
                  Expected Harvest Date (Auto-calculated)
                </Label>
                <DatePicker
                  value={restockForm.newHarvestDate}
                  onChange={() => {}}
                  placeholder="Auto-calculated"
                  disabled
                  className="bg-[#f8fcff]"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Based on the species maximum growth period
                </p>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsRestockDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Record Restock</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
    </>
  );
}
