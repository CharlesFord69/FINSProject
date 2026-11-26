import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router';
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
  updateCage,
  addRestockHistory,
  getCurrentUser,
  getRestockHistoryByCage,
  getFarmById,
  canManageFarm,
} from '../lib/storage';
import { Cage, Alert, RestockHistory } from '../types';
import { ArrowLeft, AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { PinConfirmDialog } from '../components/PinConfirmDialog';

export function CageDetail() {
  const { id } = useParams<{ id: string }>();
  const [cage, setCage] = useState<Cage | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [restockHistory, setRestockHistory] = useState<RestockHistory[]>([]);
  const [isRestockDialogOpen, setIsRestockDialogOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinHasPin, setPinHasPin] = useState(false);
  const [pinVerifyFn, setPinVerifyFn] = useState<((pin: string) => boolean) | null>(null);
  const [afterPinFn, setAfterPinFn] = useState<(() => void) | null>(null);
  const [restockForm, setRestockForm] = useState({
    reason: 'harvest' as 'harvest' | 'calamity' | 'mortality' | 'other',
    reasonDetails: '',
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
        setAlerts(loadAlerts().filter((a) => a.cageId === id && a.status === 'active'));
        setRestockHistory(getRestockHistoryByCage(id));
      }
    }
  }, [id]);

  const withPinCheck = (saveFn: () => void) => {
    const farm = cage ? getFarmById(cage.farmId) : null;
    const hasPin = !!(farm?.pin);
    setPinHasPin(hasPin);
    setPinVerifyFn(() => (entered: string) => hasPin && entered === farm?.pin);
    setAfterPinFn(hasPin ? () => saveFn : null);
    setPinOpen(true);
  };

  const handleRestockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const currentUser = getCurrentUser();

    if (!cage || !restockForm.newPopulation) {
      toast.error('Please fill in all required fields');
      return;
    }

    withPinCheck(() => {
      const newPop = parseInt(restockForm.newPopulation);

      addRestockHistory({
        cageId: cage.id,
        timestamp: new Date().toISOString(),
        reason: restockForm.reason,
        reasonDetails: restockForm.reasonDetails,
        previousPopulation: cage.currentPopulation,
        newPopulation: newPop,
        newStockingDate: restockForm.newStockingDate,
        newHarvestDate: restockForm.newHarvestDate || undefined,
        recordedBy: currentUser?.username || 'Unknown',
      });

      updateCage(cage.id, {
        currentPopulation: newPop,
        stockingDate: restockForm.newStockingDate,
        harvestDate: restockForm.newHarvestDate || undefined,
      });

      const updatedCage = getCageById(cage.id);
      if (updatedCage) setCage(updatedCage);
      setRestockHistory(getRestockHistoryByCage(cage.id));
      toast.success('Culture unit restocked successfully');
      setIsRestockDialogOpen(false);
    });
  };

  if (!cage) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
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
    <PinConfirmDialog
      open={pinOpen}
      farmName={cage ? (getFarmById(cage.farmId)?.name ?? 'this farm') : 'this farm'}
      hasPinConfigured={pinHasPin}
      verify={pinVerifyFn ?? (() => false)}
      onConfirmed={() => {
        setPinOpen(false);
        if (afterPinFn) afterPinFn();
        setAfterPinFn(null);
      }}
      onCancel={() => {
        setPinOpen(false);
        setAfterPinFn(null);
        toast.info('Data entry cancelled.');
      }}
    />
    <div className="min-h-screen bg-gray-50">
      <div className="bg-blue-600 text-white py-6 px-4">
        <div className="max-w-7xl mx-auto">
          <Link to={`/farms/farm/${cage.farmId}`} className="inline-flex items-center gap-2 text-blue-100 hover:text-white mb-4">
            <ArrowLeft className="w-4 h-4" />
            Back to Farm
          </Link>
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl mb-2">{cage.name}</h1>
              <p className="text-blue-100">{cage.status === 'inactive' ? 'N/A' : (cage.species || 'Not assigned')}</p>
            </div>
            <div className="flex gap-2 items-center">
              {getCurrentUser()?.role === 'user' && (
                <Button
                  onClick={() => setIsRestockDialogOpen(true)}
                  size="lg"
                  variant="outline"
                  className="bg-white hover:bg-gray-50"
                >
                  <RefreshCw className="h-5 w-5 mr-2" />
                  Restock
                </Button>
              )}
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
                        utilizationRate > 90 ? 'bg-red-500' : utilizationRate > 75 ? 'bg-yellow-500' : 'bg-green-500'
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
                  <div key={history.id} className="p-4 bg-gray-50 rounded-lg border-l-4 border-blue-500">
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
                  Reason for Restock <span className="text-red-500">*</span>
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
                <Label htmlFor="newPopulation">
                  New Population Count <span className="text-red-500">*</span>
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
                  New Stocking Date <span className="text-red-500">*</span>
                </Label>
                <DatePicker
                  value={restockForm.newStockingDate}
                  onChange={(date) =>
                    setRestockForm({ ...restockForm, newStockingDate: date })
                  }
                  placeholder="Select stocking date"
                />
              </div>

              <div>
                <Label htmlFor="newHarvestDate">Expected Harvest Date</Label>
                <DatePicker
                  value={restockForm.newHarvestDate}
                  onChange={(date) =>
                    setRestockForm({ ...restockForm, newHarvestDate: date })
                  }
                  placeholder="Select harvest date"
                />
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
