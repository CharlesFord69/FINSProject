import { useState, useEffect, useCallback } from "react"
import { useNavigate, useSearchParams, Link } from "react-router"
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card"
import { Button } from "../components/ui/button"
import { Input } from "../components/ui/input"
import { Label } from "../components/ui/label"
import { Textarea } from "../components/ui/textarea"
import {
  loadCages,
  addWaterQuality,
  addFishHealth,
  addFeeding,
  addProduction,
  getFarmById,
} from "../lib/storage"
import { Cage } from "../types"
import {
  checkWaterQualityThresholds,
  checkFishHealthStatus,
} from "../lib/alertSystem"
import { OtpConfirmDialog } from "../components/OtpConfirmDialog"
import { PinConfirmDialog } from "../components/PinConfirmDialog"
import { generateOTP, sendOwnerConfirmationSMS } from "../lib/sms"
import { toast } from "sonner"
import { ArrowLeft } from "lucide-react"

export function DataEntry() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const dataType = searchParams.get("type") || "water-quality"
  const preselectedCageId = searchParams.get("cageId")

  const [cages, setCages] = useState<Cage[]>([])
  const [selectedCageId, setSelectedCageId] = useState(preselectedCageId || "")
  const [recordedBy, setRecordedBy] = useState("")

  // Water Quality state
  const [wqData, setWqData] = useState({
    temperature: "",
    ph: "",
    dissolvedOxygen: "",
    salinity: "",
    ammonia: "",
    turbidity: "",
  })

  // Fish Health state
  const [fhData, setFhData] = useState({
    observationType:
      "routine" as "routine" | "disease" | "mortality" | "behavior",
    healthStatus: "good" as "excellent" | "good" | "fair" | "poor" | "critical",
    mortalityCount: "",
    diseaseObserved: "",
    behaviorNotes: "",
    actionTaken: "",
  })

  // Feeding state
  const [feedData, setFeedData] = useState({
    feedType: "",
    quantityKg: "",
    feedingMethod: "manual" as "manual" | "automatic",
    feedingDuration: "",
    feedConversionRate: "",
    notes: "",
  })

  // Production state
  const [prodData, setProdData] = useState({
    measurementType: "sampling" as "sampling" | "harvest" | "stocking",
    sampleSize: "",
    averageWeight: "",
    totalBiomass: "",
    growthRate: "",
    survivalRate: "",
    notes: "",
  })

  // PIN state
  const [pinOpen, setPinOpen] = useState(false)
  const [pinFarmName, setPinFarmName] = useState("")
  const [pinHasPin, setPinHasPin] = useState(false)
  const [pinVerifyFn, setPinVerifyFn] = useState<((
    pin: string,
  ) => boolean) | null>(null)
  const [afterPinFn, setAfterPinFn] = useState<(() => void) | null>(null)

  // OTP state
  const [otpOpen, setOtpOpen] = useState(false)
  const [otpCode, setOtpCode] = useState("")
  const [otpFarmName, setOtpFarmName] = useState("")
  const [otpPhone, setOtpPhone] = useState("")
  const [otpDataType, setOtpDataType] = useState("")
  const [otpExpiresAt, setOtpExpiresAt] = useState(0)
  const [pendingSave, setPendingSave] = useState<(() => void) | null>(null)

  useEffect(() => {
    setCages(loadCages())
  }, [])

  useEffect(() => {
    if (preselectedCageId) {
      setSelectedCageId(preselectedCageId)
    }
  }, [preselectedCageId])

  const getFarmForSelectedCage = () => {
    const cage = loadCages().find((c) => c.id === selectedCageId)
    return cage ? getFarmById(cage.farmId) : null
  }

  const withOwnerConfirmation = useCallback(
    async (
      dataTypeLabel: string,
      saveFn: () => void,
      farm: ReturnType<typeof getFarmById>,
    ) => {
      if (!farm?.ownerPhone) {
        saveFn()
        return
      }

      const otp = generateOTP()
      toast.loading("Sending SMS to farm owner…")
      const result = await sendOwnerConfirmationSMS(
        farm.ownerPhone,
        otp,
        dataTypeLabel,
        farm.name,
      )
      toast.dismiss()

      if (!result.success) {
        toast.error(
          `Failed to send SMS: ${result.error ?? "unknown error"}. No data was saved.`,
        )
        return
      }

      toast.success(
        result.status === "sent"
          ? "SMS sent to farm owner. Ask them for the code."
          : "SMS accepted by UniSMS and queued for delivery. Keep this window open while the owner waits for the code.",
      )
      setOtpCode(otp)
      setOtpPhone(farm.ownerPhone)
      setOtpFarmName(farm.name)
      setOtpDataType(dataTypeLabel)
      setOtpExpiresAt(Date.now() + 10 * 60 * 1000)
      setPendingSave(() => saveFn)
      setOtpOpen(true)
    },
    [],
  )

  const withPinThenOtp = (dataTypeLabel: string, saveFn: () => void) => {
    const farm = getFarmForSelectedCage()
    const farmName = farm?.name ?? "this farm"
    const hasPin = !!farm?.pin

    setPinFarmName(farmName)
    setPinHasPin(hasPin)
    setPinVerifyFn(() => (entered: string) => hasPin && entered === farm!.pin)
    setAfterPinFn(
      hasPin
        ? () => () => withOwnerConfirmation(dataTypeLabel, saveFn, farm!)
        : null,
    )
    setPinOpen(true)
  }

  const handleOtpConfirmed = () => {
    setOtpOpen(false)
    if (pendingSave) {
      pendingSave()
      setPendingSave(null)
    }
  }

  const handleOtpCancel = () => {
    setOtpOpen(false)
    setPendingSave(null)
    toast.info("Data entry cancelled — owner did not confirm.")
  }

  const handleWaterQualitySubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCageId || !recordedBy) {
      toast.error("Please select a cage and enter your name")
      return
    }
    withPinThenOtp("Water Quality", () => {
      const record = addWaterQuality({
        cageId: selectedCageId,
        timestamp: new Date().toISOString(),
        temperature: parseFloat(wqData.temperature),
        ph: parseFloat(wqData.ph),
        dissolvedOxygen: parseFloat(wqData.dissolvedOxygen),
        salinity: parseFloat(wqData.salinity),
        ammonia: parseFloat(wqData.ammonia),
        turbidity: parseFloat(wqData.turbidity),
        recordedBy,
      })
      const alerts = checkWaterQualityThresholds(record)
      if (alerts.length > 0) {
        toast.warning(`${alerts.length} alert(s) generated from this reading`)
      } else {
        toast.success("Water quality record saved successfully")
      }
      navigate(`/cages/${selectedCageId}`)
    })
  }

  const handleFishHealthSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCageId || !recordedBy) {
      toast.error("Please select a cage and enter your name")
      return
    }
    withPinThenOtp("Fish Health", () => {
      const record = addFishHealth({
        cageId: selectedCageId,
        timestamp: new Date().toISOString(),
        observationType: fhData.observationType,
        healthStatus: fhData.healthStatus,
        mortalityCount: parseInt(fhData.mortalityCount) || 0,
        diseaseObserved: fhData.diseaseObserved,
        behaviorNotes: fhData.behaviorNotes,
        actionTaken: fhData.actionTaken,
        recordedBy,
      })
      const alerts = checkFishHealthStatus(record)
      if (alerts.length > 0) {
        toast.warning(
          `${alerts.length} alert(s) generated from this observation`,
        )
      } else {
        toast.success("Fish health observation saved successfully")
      }
      navigate(`/cages/${selectedCageId}`)
    })
  }

  const handleFeedingSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCageId || !recordedBy) {
      toast.error("Please select a cage and enter your name")
      return
    }
    withPinThenOtp("Feeding", () => {
      addFeeding({
        cageId: selectedCageId,
        timestamp: new Date().toISOString(),
        feedType: feedData.feedType,
        quantityKg: parseFloat(feedData.quantityKg),
        feedingMethod: feedData.feedingMethod,
        feedingDuration: parseFloat(feedData.feedingDuration),
        feedConversionRate: parseFloat(feedData.feedConversionRate),
        notes: feedData.notes,
        recordedBy,
      })
      toast.success("Feeding record saved successfully")
      navigate(`/cages/${selectedCageId}`)
    })
  }

  const handleProductionSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCageId || !recordedBy) {
      toast.error("Please select a cage and enter your name")
      return
    }
    withPinThenOtp("Production", () => {
      addProduction({
        cageId: selectedCageId,
        timestamp: new Date().toISOString(),
        measurementType: prodData.measurementType,
        sampleSize: parseInt(prodData.sampleSize),
        averageWeight: parseFloat(prodData.averageWeight),
        totalBiomass: parseFloat(prodData.totalBiomass),
        growthRate: parseFloat(prodData.growthRate),
        survivalRate: parseFloat(prodData.survivalRate),
        notes: prodData.notes,
        recordedBy,
      })
      toast.success("Production data saved successfully")
      navigate(`/cages/${selectedCageId}`)
    })
  }

  const getTitle = () => {
    switch (dataType) {
      case "water-quality":
        return "Record Water Quality"
      case "fish-health":
        return "Log Fish Health Observation"
      case "feeding":
        return "Record Feeding Session"
      case "production":
        return "Log Production Data"
      default:
        return "Data Entry"
    }
  }

  return (
    <>
      <PinConfirmDialog
        open={pinOpen}
        farmName={pinFarmName}
        hasPinConfigured={pinHasPin}
        verify={pinVerifyFn ?? (() => false)}
        onConfirmed={() => {
          setPinOpen(false)
          if (afterPinFn) afterPinFn()
          setAfterPinFn(null)
        }}
        onCancel={() => {
          setPinOpen(false)
          setAfterPinFn(null)
          toast.info("Data entry cancelled.")
        }}
      />
      <OtpConfirmDialog
        open={otpOpen}
        phone={otpPhone}
        dataType={otpDataType}
        farmName={otpFarmName}
        expectedOtp={otpCode}
        expiresAt={otpExpiresAt}
        onConfirmed={handleOtpConfirmed}
        onCancel={handleOtpCancel}
      />
      <div className="min-h-screen bg-gray-50">
        <div className="bg-blue-600 text-white py-6 px-4">
          <div className="max-w-3xl mx-auto">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-blue-100 hover:text-white mb-4"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Dashboard
            </Link>
            <h1 className="text-3xl">{getTitle()}</h1>
          </div>
        </div>

        <div className="max-w-3xl mx-auto px-4 py-8">
          <Card>
            <CardHeader>
              <CardTitle>Enter Data</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {/* Common fields */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="cage">Culture Unit *</Label>
                    <select
                      id="cage"
                      value={selectedCageId}
                      onChange={(e) => setSelectedCageId(e.target.value)}
                      className="w-full px-3 py-2 border rounded-md"
                      required
                    >
                      <option value="">Select a cage or pond</option>
                      {cages.map((cage) => (
                        <option key={cage.id} value={cage.id}>
                          {cage.name} - {cage.location}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="recordedBy">Recorded By *</Label>
                    <Input
                      id="recordedBy"
                      value={recordedBy}
                      onChange={(e) => setRecordedBy(e.target.value)}
                      placeholder="Your name"
                      required
                    />
                  </div>
                </div>

                {/* Water Quality Form */}
                {dataType === "water-quality" && (
                  <form
                    onSubmit={handleWaterQualitySubmit}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="temperature">Temperature (°C) *</Label>
                        <Input
                          id="temperature"
                          type="number"
                          step="0.1"
                          value={wqData.temperature}
                          onChange={(e) =>
                            setWqData({
                              ...wqData,
                              temperature: e.target.value,
                            })
                          }
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="ph">pH Level *</Label>
                        <Input
                          id="ph"
                          type="number"
                          step="0.1"
                          value={wqData.ph}
                          onChange={(e) =>
                            setWqData({ ...wqData, ph: e.target.value })
                          }
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="dissolvedOxygen">
                          Dissolved Oxygen (mg/L) *
                        </Label>
                        <Input
                          id="dissolvedOxygen"
                          type="number"
                          step="0.1"
                          value={wqData.dissolvedOxygen}
                          onChange={(e) =>
                            setWqData({
                              ...wqData,
                              dissolvedOxygen: e.target.value,
                            })
                          }
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="salinity">Salinity (ppt) *</Label>
                        <Input
                          id="salinity"
                          type="number"
                          step="0.1"
                          value={wqData.salinity}
                          onChange={(e) =>
                            setWqData({ ...wqData, salinity: e.target.value })
                          }
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="ammonia">Ammonia (mg/L) *</Label>
                        <Input
                          id="ammonia"
                          type="number"
                          step="0.01"
                          value={wqData.ammonia}
                          onChange={(e) =>
                            setWqData({ ...wqData, ammonia: e.target.value })
                          }
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="turbidity">Turbidity (NTU) *</Label>
                        <Input
                          id="turbidity"
                          type="number"
                          step="0.1"
                          value={wqData.turbidity}
                          onChange={(e) =>
                            setWqData({ ...wqData, turbidity: e.target.value })
                          }
                          required
                        />
                      </div>
                    </div>
                    <Button type="submit" className="w-full">
                      Save Water Quality Record
                    </Button>
                  </form>
                )}

                {/* Fish Health Form */}
                {dataType === "fish-health" && (
                  <form onSubmit={handleFishHealthSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="observationType">
                          Observation Type *
                        </Label>
                        <select
                          id="observationType"
                          value={fhData.observationType}
                          onChange={(e) =>
                            setFhData({
                              ...fhData,
                              observationType: e.target.value as any,
                            })
                          }
                          className="w-full px-3 py-2 border rounded-md"
                          required
                        >
                          <option value="routine">Routine</option>
                          <option value="disease">Disease</option>
                          <option value="mortality">Mortality</option>
                          <option value="behavior">Behavior</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="healthStatus">Health Status *</Label>
                        <select
                          id="healthStatus"
                          value={fhData.healthStatus}
                          onChange={(e) =>
                            setFhData({
                              ...fhData,
                              healthStatus: e.target.value as any,
                            })
                          }
                          className="w-full px-3 py-2 border rounded-md"
                          required
                        >
                          <option value="excellent">Excellent</option>
                          <option value="good">Good</option>
                          <option value="fair">Fair</option>
                          <option value="poor">Poor</option>
                          <option value="critical">Critical</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="mortalityCount">
                          Mortality Count *
                        </Label>
                        <Input
                          id="mortalityCount"
                          type="number"
                          value={fhData.mortalityCount}
                          onChange={(e) =>
                            setFhData({
                              ...fhData,
                              mortalityCount: e.target.value,
                            })
                          }
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="diseaseObserved">
                          Disease Observed
                        </Label>
                        <Input
                          id="diseaseObserved"
                          value={fhData.diseaseObserved}
                          onChange={(e) =>
                            setFhData({
                              ...fhData,
                              diseaseObserved: e.target.value,
                            })
                          }
                          placeholder="None, or specify disease"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="behaviorNotes">Behavior Notes</Label>
                      <Textarea
                        id="behaviorNotes"
                        value={fhData.behaviorNotes}
                        onChange={(e) =>
                          setFhData({
                            ...fhData,
                            behaviorNotes: e.target.value,
                          })
                        }
                        rows={3}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="actionTaken">Action Taken</Label>
                      <Textarea
                        id="actionTaken"
                        value={fhData.actionTaken}
                        onChange={(e) =>
                          setFhData({ ...fhData, actionTaken: e.target.value })
                        }
                        rows={3}
                      />
                    </div>
                    <Button type="submit" className="w-full">
                      Save Fish Health Observation
                    </Button>
                  </form>
                )}

                {/* Feeding Form */}
                {dataType === "feeding" && (
                  <form onSubmit={handleFeedingSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="feedType">Feed Type *</Label>
                        <Input
                          id="feedType"
                          value={feedData.feedType}
                          onChange={(e) =>
                            setFeedData({
                              ...feedData,
                              feedType: e.target.value,
                            })
                          }
                          placeholder="e.g., High Protein Pellets"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="quantityKg">Quantity (kg) *</Label>
                        <Input
                          id="quantityKg"
                          type="number"
                          step="0.1"
                          value={feedData.quantityKg}
                          onChange={(e) =>
                            setFeedData({
                              ...feedData,
                              quantityKg: e.target.value,
                            })
                          }
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="feedingMethod">Feeding Method *</Label>
                        <select
                          id="feedingMethod"
                          value={feedData.feedingMethod}
                          onChange={(e) =>
                            setFeedData({
                              ...feedData,
                              feedingMethod: e.target.value as any,
                            })
                          }
                          className="w-full px-3 py-2 border rounded-md"
                          required
                        >
                          <option value="manual">Manual</option>
                          <option value="automatic">Automatic</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="feedingDuration">
                          Duration (minutes) *
                        </Label>
                        <Input
                          id="feedingDuration"
                          type="number"
                          step="0.1"
                          value={feedData.feedingDuration}
                          onChange={(e) =>
                            setFeedData({
                              ...feedData,
                              feedingDuration: e.target.value,
                            })
                          }
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="feedConversionRate">
                          Feed Conversion Rate *
                        </Label>
                        <Input
                          id="feedConversionRate"
                          type="number"
                          step="0.01"
                          value={feedData.feedConversionRate}
                          onChange={(e) =>
                            setFeedData({
                              ...feedData,
                              feedConversionRate: e.target.value,
                            })
                          }
                          required
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="feedNotes">Notes</Label>
                      <Textarea
                        id="feedNotes"
                        value={feedData.notes}
                        onChange={(e) =>
                          setFeedData({ ...feedData, notes: e.target.value })
                        }
                        rows={3}
                      />
                    </div>
                    <Button type="submit" className="w-full">
                      Save Feeding Record
                    </Button>
                  </form>
                )}

                {/* Production Form */}
                {dataType === "production" && (
                  <form onSubmit={handleProductionSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="measurementType">
                          Measurement Type *
                        </Label>
                        <select
                          id="measurementType"
                          value={prodData.measurementType}
                          onChange={(e) =>
                            setProdData({
                              ...prodData,
                              measurementType: e.target.value as any,
                            })
                          }
                          className="w-full px-3 py-2 border rounded-md"
                          required
                        >
                          <option value="sampling">Sampling</option>
                          <option value="harvest">Harvest</option>
                          <option value="stocking">Stocking</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="sampleSize">
                          Sample Size (fish count) *
                        </Label>
                        <Input
                          id="sampleSize"
                          type="number"
                          value={prodData.sampleSize}
                          onChange={(e) =>
                            setProdData({
                              ...prodData,
                              sampleSize: e.target.value,
                            })
                          }
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="averageWeight">
                          Average Weight (g) *
                        </Label>
                        <Input
                          id="averageWeight"
                          type="number"
                          step="0.1"
                          value={prodData.averageWeight}
                          onChange={(e) =>
                            setProdData({
                              ...prodData,
                              averageWeight: e.target.value,
                            })
                          }
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="totalBiomass">
                          Total Biomass (kg) *
                        </Label>
                        <Input
                          id="totalBiomass"
                          type="number"
                          step="0.1"
                          value={prodData.totalBiomass}
                          onChange={(e) =>
                            setProdData({
                              ...prodData,
                              totalBiomass: e.target.value,
                            })
                          }
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="growthRate">
                          Growth Rate (g/day) *
                        </Label>
                        <Input
                          id="growthRate"
                          type="number"
                          step="0.1"
                          value={prodData.growthRate}
                          onChange={(e) =>
                            setProdData({
                              ...prodData,
                              growthRate: e.target.value,
                            })
                          }
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="survivalRate">
                          Survival Rate (%) *
                        </Label>
                        <Input
                          id="survivalRate"
                          type="number"
                          step="0.1"
                          min="0"
                          max="100"
                          value={prodData.survivalRate}
                          onChange={(e) =>
                            setProdData({
                              ...prodData,
                              survivalRate: e.target.value,
                            })
                          }
                          required
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="prodNotes">Notes</Label>
                      <Textarea
                        id="prodNotes"
                        value={prodData.notes}
                        onChange={(e) =>
                          setProdData({ ...prodData, notes: e.target.value })
                        }
                        rows={3}
                      />
                    </div>
                    <Button type="submit" className="w-full">
                      Save Production Data
                    </Button>
                  </form>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  )
}
