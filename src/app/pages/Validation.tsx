import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { CheckCircle, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  getAssignedMunicipalityIds,
  addRestockHistory,
  getCurrentUser,
  loadAlerts,
  loadCages,
  loadFarms,
  updateAlert,
  updateCage,
} from '../lib/storage';
import { Alert, Cage, Farm, RestockHistory } from '../types';

interface ValidationData extends Partial<Cage> {
  farmId?: string;
  farmName?: string;
  submittedBy?: string;
  pieces?: number;
  previousPopulation?: number;
  newPopulation?: number;
  newStockingDate?: string;
  newHarvestDate?: string;
  reason?: RestockHistory['reason'];
  reasonDetails?: string;
}

type ReviewFilter = 'all' | 'pending' | 'approved' | 'rejected';

const getReviewCategory = (alert: Alert): Exclude<ReviewFilter, 'all'> => {
  if (alert.status === 'active') return 'pending';
  if (alert.threshold?.startsWith('Approved')) return 'approved';
  return 'rejected';
};

export function Validation() {
  const currentUser = getCurrentUser();
  const [submissions, setSubmissions] = useState<Alert[]>([]);
  const [cages, setCages] = useState<Cage[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [rejectionTarget, setRejectionTarget] = useState<Alert | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const loadData = () => {
    const allFarms = loadFarms();
    const allCages = loadCages();
    const assignedMunicipalityIds = currentUser
      ? getAssignedMunicipalityIds(currentUser, allFarms)
      : [];
    const visibleFarmIds = allFarms
      .filter((farm) => assignedMunicipalityIds.includes(farm.municipalityId))
      .map((farm) => farm.id);
    const visibleCageIds = new Set(
      allCages
        .filter((cage) => visibleFarmIds.includes(cage.farmId))
        .map((cage) => cage.id)
    );

    setFarms(allFarms);
    setCages(allCages);
    setSubmissions(
      loadAlerts()
        .filter(
          (alert) =>
            ['culture_unit_validation', 'restock_validation'].includes(
              alert.parameter || '',
            ) &&
            visibleCageIds.has(alert.cageId)
        )
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        )
    );
  };

  useEffect(() => {
    loadData();
  }, []);

  const getValidationData = (alert: Alert): ValidationData | null => {
    if (!alert.value) return null;
    try {
      return JSON.parse(alert.value) as ValidationData;
    } catch {
      return null;
    }
  };

  const handleValidation = (
    alert: Alert,
    approved: boolean,
    rejectionReasonValue = '',
  ) => {
    const proposedData = getValidationData(alert);
    const cage = cages.find((item) => item.id === alert.cageId);
    const isRestock = alert.parameter === 'restock_validation';
    if (!proposedData || !cage || currentUser?.role !== 'validator') {
      toast.error('The submitted data is incomplete or no longer available');
      return;
    }
    if (
      isRestock &&
      (proposedData.newPopulation === undefined ||
        !proposedData.newStockingDate ||
        !proposedData.speciesId ||
        !proposedData.species ||
        !proposedData.reason)
    ) {
      toast.error('The submitted restock data is incomplete');
      return;
    }

    let reviewNote = 'Approved';
    if (!approved) {
      if (!rejectionReasonValue.trim()) {
        toast.error('Please provide a rejection reason');
        return;
      }
      reviewNote = `Rejected: ${rejectionReasonValue.trim()}`;
    }

    if (approved) {
      if (isRestock) {
        addRestockHistory({
          cageId: cage.id,
          timestamp: new Date().toISOString(),
          reason: proposedData.reason!,
          reasonDetails: proposedData.reasonDetails,
          previousPopulation: cage.currentPopulation ?? 0,
          newPopulation: proposedData.newPopulation!,
          newStockingDate: proposedData.newStockingDate!,
          newHarvestDate: proposedData.newHarvestDate,
          recordedBy: proposedData.submittedBy || 'Unknown',
        });
        updateCage(alert.cageId, {
          speciesId: proposedData.speciesId,
          species: proposedData.species,
          waterType: proposedData.waterType,
          currentPopulation: proposedData.newPopulation,
          stockingDate: proposedData.newStockingDate,
          harvestDate: proposedData.newHarvestDate,
          status: 'active',
        });
      } else {
        updateCage(alert.cageId, {
          waterType: proposedData.waterType,
          species: proposedData.species,
          currentPopulation: proposedData.currentPopulation,
          stockingDate: proposedData.stockingDate,
          harvestDate: proposedData.harvestDate,
          status: proposedData.status,
        });
      }
    }

    updateAlert(alert.id, {
      status: 'resolved',
      resolvedBy: currentUser.username,
      resolvedAt: new Date().toISOString(),
      threshold: reviewNote,
    });
    loadData();
    if (!approved) {
      setRejectionTarget(null);
      setRejectionReason('');
    }
    toast.success(
      approved
        ? isRestock
          ? 'Restock approved and applied'
          : 'Culture-unit data approved and applied'
        : isRestock
          ? 'Restock returned to the Encoder'
          : 'Culture-unit data returned to the Encoder'
    );
  };

  const filteredSubmissions =
    reviewFilter === 'all'
      ? submissions
      : submissions.filter(
          (submission) => getReviewCategory(submission) === reviewFilter,
        );

  if (currentUser?.role !== 'validator') {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-[#f8fcff]">
      <div className="bg-gradient-to-r from-[#2f7fd5] via-[#126ed0] to-[#0463ca] text-white border-b border-[#d7b75f]/60 [&_p]:text-white/85 [&_a]:text-white/90 py-8 px-4">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-4xl mb-2">Data Validation</h1>
          <p className="text-brand-800">
            Review culture-unit data and restocks submitted by Encoders
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        <Card className="mb-8 max-w-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Validation Submissions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl">{submissions.length}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>Encoder Submissions for Review</CardTitle>
            <div className="w-full sm:w-52">
              <Select
                value={reviewFilter}
                onValueChange={(value) =>
                  setReviewFilter(value as ReviewFilter)
                }
              >
                <SelectTrigger aria-label="Filter by review status">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {filteredSubmissions.length === 0 ? (
              <div className="py-12 text-center">
                <CheckCircle className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">
                  {reviewFilter === 'all'
                    ? 'No Encoder submissions are available'
                    : `No ${reviewFilter} submissions found`}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-3 px-4 font-semibold">Farm</th>
                      <th className="text-left py-3 px-4 font-semibold">Culture Unit</th>
                      <th className="text-left py-3 px-4 font-semibold">Submission</th>
                      <th className="text-left py-3 px-4 font-semibold">Details</th>
                      <th className="text-left py-3 px-4 font-semibold">Submitted By</th>
                      <th className="text-left py-3 px-4 font-semibold">Water Type</th>
                      <th className="text-left py-3 px-4 font-semibold">Species</th>
                      <th className="text-left py-3 px-4 font-semibold">Population</th>
                      <th className="text-left py-3 px-4 font-semibold">Stocking Date</th>
                      <th className="text-left py-3 px-4 font-semibold">Harvest Date</th>
                      <th className="text-left py-3 px-4 font-semibold">Review Status</th>
                      <th className="text-left py-3 px-4 font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSubmissions.map((alert) => {
                      const proposedData = getValidationData(alert);
                      const cage = cages.find((item) => item.id === alert.cageId);
                      const farm = cage
                        ? farms.find((item) => item.id === cage.farmId)
                        : null;
                      const reviewStatus =
                        alert.status === 'active'
                          ? 'Pending'
                          : alert.threshold || 'Reviewed';
                      const isRestock =
                        alert.parameter === 'restock_validation';
                      const submittedPopulation = isRestock
                        ? proposedData?.newPopulation
                        : proposedData?.pieces ??
                          proposedData?.currentPopulation;

                      return (
                        <tr key={alert.id} className="border-b hover:bg-[#f8fcff]">
                          <td className="py-3 px-4">
                            {proposedData?.farmName || farm?.name || 'Unknown'}
                          </td>
                          <td className="py-3 px-4 font-medium">
                            {alert.cageName || cage?.name || 'Unknown'}
                          </td>
                          <td className="py-3 px-4">
                            <Badge variant="outline">
                              {isRestock ? 'Restock' : 'Culture Unit Data'}
                            </Badge>
                          </td>
                          <td className="py-3 px-4">
                            {isRestock ? (
                              <div>
                                <p className="font-medium capitalize">
                                  {proposedData?.reason || 'Restock'}
                                </p>
                                {proposedData?.reasonDetails && (
                                  <p className="text-xs text-gray-500">
                                    {proposedData.reasonDetails}
                                  </p>
                                )}
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {proposedData?.submittedBy || 'Unknown'}
                          </td>
                          <td className="py-3 px-4 capitalize">
                            {proposedData?.waterType || cage?.waterType || '—'}
                          </td>
                          <td className="py-3 px-4">
                            {proposedData?.species || cage?.species || '—'}
                          </td>
                          <td className="py-3 px-4">
                            {submittedPopulation === undefined
                              ? '—'
                              : submittedPopulation.toLocaleString()}
                          </td>
                          <td className="py-3 px-4">
                            {(isRestock
                              ? proposedData?.newStockingDate
                              : proposedData?.stockingDate) || '—'}
                          </td>
                          <td className="py-3 px-4">
                            {(isRestock
                              ? proposedData?.newHarvestDate
                              : proposedData?.harvestDate) || '—'}
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              variant={
                                alert.status === 'active'
                                  ? 'secondary'
                                  : reviewStatus.startsWith('Approved')
                                  ? 'default'
                                  : 'destructive'
                              }
                            >
                              {reviewStatus}
                            </Badge>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex gap-2">
                              {alert.status === 'active' && (
                                <>
                                  <Button
                                    size="sm"
                                    onClick={() => handleValidation(alert, true)}
                                  >
                                    <CheckCircle className="w-3 h-3 mr-1" />
                                    Approve
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => {
                                      setRejectionTarget(alert);
                                      setRejectionReason('');
                                    }}
                                  >
                                    <XCircle className="w-3 h-3 mr-1" />
                                    Reject
                                  </Button>
                                </>
                              )}
                              {cage && (
                                <Link to={`/cages/${alert.cageId}`}>
                                  <Button variant="outline" size="sm">View</Button>
                                </Link>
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

      <Dialog
        open={Boolean(rejectionTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRejectionTarget(null);
            setRejectionReason('');
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Why is this data being rejected?</DialogTitle>
            <DialogDescription>
              Provide a reason so the Encoder knows what needs to be corrected.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="rejection-reason">
              Rejection Reason <span className="text-rose-500">*</span>
            </Label>
            <Textarea
              id="rejection-reason"
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              placeholder="Enter the reason for rejecting this submission..."
              rows={4}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRejectionTarget(null);
                setRejectionReason('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (rejectionTarget) {
                  handleValidation(
                    rejectionTarget,
                    false,
                    rejectionReason,
                  );
                }
              }}
            >
              Reject Submission
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
