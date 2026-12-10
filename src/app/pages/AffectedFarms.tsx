import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router";
import {
  ArrowLeft,
  BarChart3,
  Building2,
  CheckCircle,
  ChevronRight,
  Fish,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { CalamitySummaryDialog } from "../components/CalamitySummaryDialog";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import {
  CALAMITY_ALERT_PARAMETER,
  parseCalamityReport,
  serializeCalamityReport,
} from "../lib/calamity";
import {
  getAssignedMunicipalityIds,
  getCurrentUser,
  loadAlerts,
  loadCages,
  loadFarms,
  updateAlert,
} from "../lib/storage";
import type { Alert, Cage, Farm } from "../types";

export function AffectedFarms() {
  const currentUser = getCurrentUser();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [cages, setCages] = useState<Cage[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState<string | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [rejectionTarget, setRejectionTarget] = useState<Alert | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const loadData = () => {
    const allFarms = loadFarms();
    const allCages = loadCages();
    const assignedMunicipalities = currentUser
      ? getAssignedMunicipalityIds(currentUser, allFarms)
      : [];
    const visibleFarms = allFarms.filter((farm) =>
      assignedMunicipalities.includes(farm.municipalityId),
    );
    const visibleFarmIds = new Set(visibleFarms.map((farm) => farm.id));
    const visibleCages = allCages.filter((cage) =>
      visibleFarmIds.has(cage.farmId),
    );
    const visibleCageIds = new Set(visibleCages.map((cage) => cage.id));
    const calamityAlerts = loadAlerts().filter(
      (alert) =>
        alert.parameter === CALAMITY_ALERT_PARAMETER &&
        visibleCageIds.has(alert.cageId) &&
        parseCalamityReport(alert)?.validationStatus !== "rejected",
    );
    setFarms(visibleFarms);
    setCages(visibleCages);
    setAlerts(calamityAlerts);
  };

  useEffect(() => {
    loadData();
  }, []);

  const affectedFarmIds = useMemo(
    () =>
      new Set(
        alerts
          .map((alert) => cages.find((cage) => cage.id === alert.cageId)?.farmId)
          .filter((farmId): farmId is string => Boolean(farmId)),
      ),
    [alerts, cages],
  );
  const affectedFarms = farms.filter((farm) => affectedFarmIds.has(farm.id));
  const selectedFarm = farms.find((farm) => farm.id === selectedFarmId);
  const selectedCages = cages.filter((cage) => cage.farmId === selectedFarmId);
  const selectedCageIds = new Set(selectedCages.map((cage) => cage.id));
  const selectedAlerts = alerts.filter((alert) =>
    selectedCageIds.has(alert.cageId),
  );

  const reviewReport = (
    alert: Alert,
    approved: boolean,
    notes = "",
  ) => {
    const report = parseCalamityReport(alert);
    if (!report || currentUser?.role !== "validator") {
      toast.error("This calamity report is no longer available");
      return;
    }
    const reviewedAt = new Date().toISOString();
    updateAlert(alert.id, {
      message: serializeCalamityReport({
        ...report,
        validationStatus: approved ? "approved" : "rejected",
        validatedBy: currentUser.username,
        validatedAt: reviewedAt,
        validationNotes: notes.trim() || undefined,
      }),
      status: approved ? "active" : "resolved",
      resolvedBy: approved ? undefined : currentUser.username,
      resolvedAt: approved ? undefined : reviewedAt,
    });
    toast.success(
      approved ? "Calamity report approved" : "Calamity report rejected",
    );
    setRejectionTarget(null);
    setRejectionReason("");
    loadData();
  };

  if (currentUser?.role !== "validator") {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-[#f8fcff]">
      <div className="border-b border-[#d7b75f]/60 bg-gradient-to-r from-[#2f7fd5] via-[#126ed0] to-[#0463ca] px-4 py-8 text-white">
        <div className="mx-auto max-w-7xl">
          <div>
            <h1 className="text-4xl">Affected Farms</h1>
            <p className="mt-2 text-white/85">
              Validate culture-unit calamity reports in your assigned province
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8">
        {selectedFarm ? (
          <>
            <div className="mb-6 flex items-center justify-between gap-4">
              <div>
                <Button
                  variant="ghost"
                  className="mb-2 px-0"
                  onClick={() => setSelectedFarmId(null)}
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to affected farms
                </Button>
                <h2 className="text-2xl font-semibold">{selectedFarm.name}</h2>
                <p className="text-sm text-muted-foreground">
                  {selectedAlerts.length} affected culture unit(s)
                </p>
              </div>
              <Button
                onClick={() => setSummaryOpen(true)}
                className="border border-[#c6a448] bg-[#e8c66a] text-[#3f3212] hover:bg-[#dfb94f]"
              >
                <BarChart3 className="mr-2 h-4 w-4" />
                Summary
              </Button>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {selectedAlerts.map((alert) => {
                const cage = cages.find((item) => item.id === alert.cageId);
                const report = parseCalamityReport(alert);
                if (!cage || !report) return null;
                const validationStatus = report.validationStatus ?? "pending";
                const estimatedDead = Math.round(
                  (cage.currentPopulation ?? 0) *
                    (report.damagePercentage / 100),
                );
                return (
                  <Card key={alert.id}>
                    <CardHeader>
                      <div className="flex items-start justify-between gap-3">
                        <CardTitle className="flex items-center gap-2">
                          <Fish className="h-5 w-5 text-[#0463ca]" />
                          {cage.name}
                        </CardTitle>
                        <Badge
                          variant={
                            validationStatus === "approved"
                              ? "secondary"
                              : "destructive"
                          }
                        >
                          {validationStatus}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        <div>
                          <p className="text-muted-foreground">Species</p>
                          <p className="font-medium">
                            {cage.species || "Unassigned"}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Damage</p>
                          <p className="font-medium text-rose-700">
                            {report.damagePercentage}%
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Calamity</p>
                          <p className="font-medium">{report.calamityType}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">
                            Estimated dead fish
                          </p>
                          <p className="font-medium">
                            {estimatedDead.toLocaleString()}
                          </p>
                        </div>
                      </div>
                      {report.description && (
                        <p className="rounded-lg bg-slate-50 p-3 text-sm">
                          {report.description}
                        </p>
                      )}
                      {report.photos.length > 0 && (
                        <div className="grid grid-cols-3 gap-2">
                          {report.photos.map((photo, index) => (
                            <img
                              key={index}
                              src={photo}
                              alt={`${cage.name} evidence ${index + 1}`}
                              className="h-24 w-full rounded-md border object-cover"
                            />
                          ))}
                        </div>
                      )}
                      {validationStatus === "pending" && (
                        <div className="flex gap-2 border-t pt-4">
                          <Button
                            className="flex-1"
                            onClick={() => reviewReport(alert, true)}
                          >
                            <CheckCircle className="mr-2 h-4 w-4" />
                            Approve
                          </Button>
                          <Button
                            className="flex-1"
                            variant="destructive"
                            onClick={() => setRejectionTarget(alert)}
                          >
                            <XCircle className="mr-2 h-4 w-4" />
                            Reject
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </>
        ) : affectedFarms.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {affectedFarms.map((farm) => {
              const farmCageIds = new Set(
                cages
                  .filter((cage) => cage.farmId === farm.id)
                  .map((cage) => cage.id),
              );
              const farmAlerts = alerts.filter((alert) =>
                farmCageIds.has(alert.cageId),
              );
              const pending = farmAlerts.filter(
                (alert) =>
                  (parseCalamityReport(alert)?.validationStatus ?? "pending") ===
                  "pending",
              ).length;
              return (
                <button
                  key={farm.id}
                  type="button"
                  className="text-left"
                  onClick={() => setSelectedFarmId(farm.id)}
                >
                  <Card className="h-full transition-shadow hover:shadow-lg">
                    <CardHeader>
                      <CardTitle className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2">
                          <Building2 className="h-5 w-5 text-[#0463ca]" />
                          {farm.name}
                        </span>
                        <ChevronRight className="h-5 w-5 text-slate-400" />
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground">
                        {farm.location}
                      </p>
                      <div className="mt-4 flex gap-2">
                        <Badge variant="destructive">
                          {farmAlerts.length} affected
                        </Badge>
                        {pending > 0 && (
                          <Badge variant="secondary">{pending} pending</Badge>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </button>
              );
            })}
          </div>
        ) : (
          <Card>
            <CardContent className="py-14 text-center text-muted-foreground">
              No affected farms are currently awaiting review.
            </CardContent>
          </Card>
        )}
      </div>

      <CalamitySummaryDialog
        open={summaryOpen}
        onOpenChange={setSummaryOpen}
        cages={selectedFarm ? selectedCages : cages}
        alerts={selectedFarm ? selectedAlerts : alerts}
        title={
          selectedFarm
            ? `${selectedFarm.name} — Dead Fish Summary`
            : "Dead Fish Summary by Species"
        }
      />

      <Dialog
        open={Boolean(rejectionTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRejectionTarget(null);
            setRejectionReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Calamity Report</DialogTitle>
            <DialogDescription>
              Explain what the Encoder must correct before resubmitting.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="calamityRejectionReason">Rejection reason</Label>
            <Textarea
              id="calamityRejectionReason"
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              placeholder="Enter a clear reason"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRejectionTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (!rejectionReason.trim()) {
                  toast.error("Please provide a rejection reason");
                  return;
                }
                if (rejectionTarget) {
                  reviewReport(rejectionTarget, false, rejectionReason);
                }
              }}
            >
              Reject Report
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
