import { useState, useEffect } from "react"
import { Link, useNavigate } from "react-router"
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card"
import { Badge } from "../components/ui/badge"
import { Button } from "../components/ui/button"
import { Input } from "../components/ui/input"
import { Label } from "../components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../components/ui/alert-dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select"
import {
  getCurrentUser,
  loadFarms,
  getCagesByFarm,
  addFarm,
  updateFarm,
  deleteFarm,
  updateUser,
  loadMunicipalities,
  loadProvinces,
  getAssignedMunicipalityIds,
  getMunicipalityAssignmentToken,
} from "../lib/storage"
import { Farm, Municipality, Province } from "../types"
import {
  Warehouse,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  AlertCircle,
  CheckCircle,
  Lock,
} from "lucide-react"
import { toast } from "sonner"
import { OtpConfirmDialog } from "../components/OtpConfirmDialog"
import { generateOTP, sendOwnerConfirmationSMS } from "../lib/sms"

const emptyForm = {
  name: "",
  location: "",
  width: "",
  length: "",
  manager: "",
  ownerId: "",
  ownerPhone: "",
  pin: "",
  municipalityId: "",
}

const maskOwnerPhone = (value: string | number | null | undefined) => {
  const phone = String(value ?? "")

  if (!phone) return ""
  if (phone.length <= 4) return "*".repeat(phone.length)

  return `${phone.slice(0, 2)}${"*".repeat(phone.length - 4)}${phone.slice(-2)}`
}

export function MyFarms() {
  const navigate = useNavigate()
  const [farms, setFarms] = useState<Farm[]>([])
  const [municipalities, setMunicipalities] = useState<Municipality[]>([])
  const [provinces, setProvinces] = useState<Province[]>([])

  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingFarm, setEditingFarm] = useState<Farm | null>(null)
  const [deletingFarm, setDeletingFarm] = useState<Farm | null>(null)
  const [formData, setFormData] = useState({ ...emptyForm })
  const [formStep, setFormStep] = useState<1 | 2>(1)

  const [otpOpen, setOtpOpen] = useState(false)
  const [otpCode, setOtpCode] = useState("")
  const [otpExpiresAt, setOtpExpiresAt] = useState(0)
  const [otpDataType, setOtpDataType] = useState("PIN Change")
  const [pendingOtpSave, setPendingOtpSave] = useState<(() => void) | null>(
    null,
  )

  const loadData = () => {
    const currentUser = getCurrentUser()
    if (currentUser && currentUser.role === "user") {
      const allFarms = loadFarms()
      const assignedMunicipalityIds = getAssignedMunicipalityIds(
        currentUser,
        allFarms,
      )
      const myFarms = allFarms.filter((farm) =>
        assignedMunicipalityIds.includes(farm.municipalityId),
      )
      setFarms(myFarms)
    }
  }

  useEffect(() => {
    loadData()
    setMunicipalities(loadMunicipalities())
    setProvinces(loadProvinces())
  }, [])

  const getProvinceName = (municipalityId: string) => {
    const mun = municipalities.find((m) => m.id === municipalityId)
    if (!mun) return ""
    const prov = provinces.find((p) => p.id === mun.provinceId)
    return prov ? `${mun.name}, ${prov.name}` : mun.name
  }

  const openAdd = () => {
    const currentUser = getCurrentUser()
    const assignedMunicipalityIds = currentUser
      ? getAssignedMunicipalityIds(currentUser)
      : []

    if (assignedMunicipalityIds.length === 0) {
      toast.error("No municipality has been assigned to your account")
      return
    }

    setEditingFarm(null)
    setFormData({
      ...emptyForm,
      municipalityId:
        assignedMunicipalityIds.length === 1 ? assignedMunicipalityIds[0] : "",
    })
    setFormStep(1)
    setIsFormOpen(true)
  }

  const openEdit = (farm: Farm, e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const sqm = farm.area
    // Reconstruct rough width/length as square root (stored as area)
    const side = Math.sqrt(sqm).toFixed(1)
    setEditingFarm(farm)
    setFormStep(1)
    setFormData({
      name: farm.name,
      location: farm.location,
      width: side,
      length: side,
      manager: farm.manager,
      ownerId: farm.ownerId || "",
      ownerPhone: farm.ownerPhone || "",
      pin: farm.pin || "",
      municipalityId: farm.municipalityId,
    })
    setIsFormOpen(true)
  }

  const handleCloseForm = () => {
    setIsFormOpen(false)
    setTimeout(() => {
      setEditingFarm(null)
      setFormData({ ...emptyForm })
      setFormStep(1)
    }, 200)
  }

  const doSaveFarm = (
    name: string,
    location: string,
    areaSqm: number,
    manager: string,
    municipalityId: string,
  ) => {
    if (editingFarm) {
      updateFarm(editingFarm.id, {
        name,
        location,
        area: areaSqm,
        manager,
        ownerId: formData.ownerId || undefined,
        ownerPhone: formData.ownerPhone || undefined,
        pin: formData.pin || undefined,
        municipalityId,
      })
      toast.success(`${name} updated successfully`)
      loadData()
      handleCloseForm()
    }
  }

  const doAddFarm = (
    name: string,
    location: string,
    areaSqm: number,
    manager: string,
    municipalityId: string,
  ) => {
    const currentUser = getCurrentUser()
    if (!currentUser || currentUser.role !== "user") {
      toast.error("Your session is no longer valid. Please sign in again.")
      return
    }

    const newFarmId = addFarm({
      name,
      municipalityId,
      location,
      area: areaSqm,
      established: new Date().toISOString(),
      manager,
      ownerId: formData.ownerId || undefined,
      ownerPhone: formData.ownerPhone,
      pin: formData.pin || undefined,
    })

    updateUser(currentUser.id, {
      assignedFarmIds: [...currentUser.assignedFarmIds, newFarmId],
    })

    toast.success(`${name} added successfully`)
    loadData()
    handleCloseForm()
    navigate(`/farms/farm/${newFarmId}`)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const { name, location, width, length, manager, municipalityId } = formData
    const currentUser = getCurrentUser()
    const assignedMunicipalityIds = currentUser
      ? getAssignedMunicipalityIds(currentUser)
      : []

    if (
      !name ||
      !location ||
      !width ||
      !length ||
      !manager ||
      !municipalityId
    ) {
      toast.error("Please fill in all required fields")
      return
    }

    if (
      !currentUser ||
      currentUser.role !== "user" ||
      !assignedMunicipalityIds.includes(municipalityId)
    ) {
      toast.error("You can only manage farms in your assigned municipality")
      return
    }

    const areaSqm = Math.round(parseFloat(width) * parseFloat(length))

    if (formStep === 1) {
      setFormStep(2)
      return
    }

    if (editingFarm) {
      const pinChanged = formData.pin !== (editingFarm.pin ?? "")
      const ownerPhone = formData.ownerPhone || editingFarm.ownerPhone

      if (pinChanged && ownerPhone) {
        const otp = generateOTP()
        const toastId = toast.loading(
          "Sending confirmation SMS to the farm owner…",
        )
        const result = await sendOwnerConfirmationSMS(
          ownerPhone,
          otp,
          "PIN Change",
          name,
        )
        toast.dismiss(toastId)
        if (!result.success) {
          toast.error(
            `SMS could not be sent: ${result.error ?? "unknown error"}. The PIN was not changed.`,
          )
          return
        }
        setOtpCode(otp)
        setOtpExpiresAt(Date.now() + 10 * 60 * 1000)
        setOtpDataType("PIN Change")
        setPendingOtpSave(
          () => () =>
            doSaveFarm(name, location, areaSqm, manager, municipalityId),
        )
        setOtpOpen(true)
        toast.success(
          result.status === "sent"
            ? "SMS sent to the farm owner. Ask them for the confirmation code."
            : "SMS accepted by UniSMS and queued for delivery. Keep this window open while the owner waits for the code.",
        )
        return
      }

      doSaveFarm(name, location, areaSqm, manager, municipalityId)
    } else {
      if (!formData.ownerPhone) {
        toast.error("Owner's phone number is required for OTP confirmation")
        return
      }

      const otp = generateOTP()
      const toastId = toast.loading(
        "Sending registration OTP to the farm owner…",
      )
      const result = await sendOwnerConfirmationSMS(
        formData.ownerPhone,
        otp,
        "Farm Registration",
        name,
      )
      toast.dismiss(toastId)

      if (!result.success) {
        toast.error(
          `SMS could not be sent: ${result.error ?? "unknown error"}. The farm was not added.`,
        )
        return
      }

      setOtpCode(otp)
      setOtpExpiresAt(Date.now() + 10 * 60 * 1000)
      setOtpDataType("Farm Registration")
      setPendingOtpSave(
        () => () =>
          doAddFarm(name, location, areaSqm, manager, municipalityId),
      )
      setOtpOpen(true)
      toast.success(
        result.status === "sent"
          ? "Registration OTP sent to the farm owner."
          : "Registration OTP accepted by UniSMS and queued for delivery.",
      )
    }
  }

  const handleDelete = () => {
    if (!deletingFarm) return
    const currentUser = getCurrentUser()

    deleteFarm(deletingFarm.id)

    // Remove farm from user's assigned list
    if (currentUser) {
      const municipalityAssignment = getMunicipalityAssignmentToken(
        deletingFarm.municipalityId,
      )
      updateUser(currentUser.id, {
        assignedFarmIds: [
          ...new Set([
            ...currentUser.assignedFarmIds.filter(
              (id) => id !== deletingFarm.id,
            ),
            municipalityAssignment,
          ]),
        ],
      })
    }

    toast.success(`${deletingFarm.name} deleted`)
    setDeletingFarm(null)
    loadData()
  }

  const computedArea =
    formData.width && formData.length
      ? Math.round(parseFloat(formData.width) * parseFloat(formData.length))
      : null

  return (
    <div className="bg-gray-50 min-h-screen">
      <div className="bg-blue-600 text-white py-8 px-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-4xl mb-2">My Farms</h1>
            <p className="text-blue-100">Farms assigned to you</p>
          </div>
          <Button
            onClick={openAdd}
            size="lg"
            className="bg-white text-blue-600 hover:bg-blue-50"
          >
            <Plus className="h-5 w-5 mr-2" />
            Add Farm
          </Button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {farms.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {farms.map((farm) => {
              const cageCount = getCagesByFarm(farm.id).length
              const isCalamity = farm.calamityStatus?.isAffected
              const resolution = farm.calamityStatus?.resolutionStatus

              return (
                <div key={farm.id} className="relative group">
                  <Link to={`/farms/farm/${farm.id}`}>
                    <Card
                      className={`hover:shadow-lg transition-shadow cursor-pointer h-full ${
                        isCalamity && !resolution ? "border-red-300" : ""
                      }`}
                    >
                      <CardHeader>
                        <CardTitle className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Warehouse className="h-5 w-5 text-orange-500" />
                            <span className="truncate">{farm.name}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            {isCalamity &&
                              (resolution === "resolved" ? (
                                <CheckCircle className="h-4 w-4 text-green-500" />
                              ) : (
                                <AlertCircle
                                  className={`h-4 w-4 ${
                                    resolution === "restocked"
                                      ? "text-blue-500"
                                      : "text-red-500"
                                  }`}
                                />
                              ))}
                            <ChevronRight className="h-5 w-5 text-gray-400" />
                          </div>
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        <p className="text-sm text-gray-600">{farm.location}</p>
                        <p className="text-xs text-gray-400">
                          {getProvinceName(farm.municipalityId)}
                        </p>
                        <div className="flex gap-2 flex-wrap">
                          <Badge variant="outline">
                            Area:{" "}
                            {Math.round(
                              farm.area > 1000 ? farm.area : farm.area * 10000,
                            ).toLocaleString()}{" "}
                            sqm
                          </Badge>
                          <Badge variant="secondary">
                            {cageCount} Culture Units
                          </Badge>
                          {isCalamity && (
                            <Badge
                              variant={
                                resolution === "resolved"
                                  ? "default"
                                  : resolution === "restocked"
                                    ? "secondary"
                                    : "destructive"
                              }
                            >
                              {resolution ?? "Calamity"}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-gray-500">
                          Owner: {farm.manager}
                        </p>
                        {farm.ownerId && (
                          <p className="text-xs text-gray-400">
                            ID: {farm.ownerId}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  </Link>

                  {/* Edit / Delete actions */}
                  <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                    <Button
                      size="icon"
                      variant="secondary"
                      className="h-7 w-7 shadow"
                      onClick={(e) => openEdit(farm, e)}
                      title="Edit farm"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="destructive"
                      className="h-7 w-7 shadow"
                      onClick={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        setDeletingFarm(farm)
                      }}
                      title="Delete farm"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <Card>
            <CardContent className="py-12 text-center text-gray-500">
              No farms yet. Click <strong>Add Farm</strong> to register your
              first farm.
            </CardContent>
          </Card>
        )}
      </div>

      {/* Add / Edit Dialog */}
      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => !open && handleCloseForm()}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingFarm ? "Edit Farm" : "Add New Farm"}
            </DialogTitle>
            <DialogDescription>
              {formStep === 1
                ? `Enter the ${
                    editingFarm ? "updated " : ""
                  }farm and owner details, then confirm to continue.`
                : `${
                    editingFarm ? "Update" : "Add"
                  } the owner's identification, contact number, and farm PIN.`}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit}>
            <div className="mt-4 flex items-center gap-3">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${
                  formStep === 1
                    ? "bg-blue-600 text-white"
                    : "bg-blue-100 text-blue-700"
                }`}
              >
                1
              </div>
              <div
                className={`h-0.5 flex-1 ${
                  formStep === 2 ? "bg-blue-600" : "bg-slate-200"
                }`}
              />
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${
                  formStep === 2
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                2
              </div>
            </div>
            <div className="grid gap-4 py-4">
              {formStep === 1 && (
                <>
                  <div>
                    <Label htmlFor="mun">
                      Municipality <span className="text-red-500">*</span>
                    </Label>
                    <Select
                      value={formData.municipalityId}
                      onValueChange={(val) =>
                        setFormData({ ...formData, municipalityId: val })
                      }
                      disabled={
                        !!editingFarm ||
                        (getCurrentUser()
                          ? getAssignedMunicipalityIds(getCurrentUser()!)
                              .length === 1
                          : true)
                      }
                    >
                      <SelectTrigger id="mun">
                        <SelectValue placeholder="Select municipality" />
                      </SelectTrigger>
                      <SelectContent className="max-h-60">
                        {provinces.map((prov) => {
                          const currentUser = getCurrentUser()
                          const assignedMunicipalityIds = currentUser
                            ? getAssignedMunicipalityIds(currentUser)
                            : []
                          const muns = municipalities.filter(
                            (m) =>
                              m.provinceId === prov.id &&
                              assignedMunicipalityIds.includes(m.id),
                          )
                          return muns.map((mun) => (
                            <SelectItem key={mun.id} value={mun.id}>
                              {mun.name} — {prov.name}
                            </SelectItem>
                          ))
                        })}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="fname">
                      Farm Name <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="fname"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                      placeholder="e.g., Coastal Aqua Farm"
                      required
                    />
                  </div>

                  <div>
                    <Label htmlFor="location">
                      Location <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="location"
                      value={formData.location}
                      onChange={(e) =>
                        setFormData({ ...formData, location: e.target.value })
                      }
                      placeholder="e.g., Barangay San Juan"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="width">
                        Width (m) <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        id="width"
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={formData.width}
                        onChange={(e) =>
                          setFormData({ ...formData, width: e.target.value })
                        }
                        placeholder="e.g., 50"
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="length">
                        Length (m) <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        id="length"
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={formData.length}
                        onChange={(e) =>
                          setFormData({ ...formData, length: e.target.value })
                        }
                        placeholder="e.g., 100"
                        required
                      />
                    </div>
                  </div>

                  {computedArea !== null && !isNaN(computedArea) && (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                      <p className="text-sm text-blue-900">
                        <span className="font-semibold">Total Area: </span>
                        {computedArea.toLocaleString()} sqm
                      </p>
                    </div>
                  )}

                  <div>
                    <Label htmlFor="manager">
                      Owner <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="manager"
                      value={formData.manager}
                      onChange={(e) =>
                        setFormData({ ...formData, manager: e.target.value })
                      }
                      placeholder="e.g., Juan dela Cruz"
                      required
                    />
                  </div>
                </>
              )}

              {formStep === 2 && (
                <>
                  <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
                    <p className="text-sm font-semibold text-blue-950">
                      {formData.name}
                    </p>
                    <p className="mt-1 text-xs text-blue-800">
                      {getProvinceName(formData.municipalityId)}
                      {formData.location ? ` · ${formData.location}` : ""}
                    </p>
                    <p className="mt-1 text-xs text-blue-700">
                      Owner: {formData.manager} · Area:{" "}
                      {computedArea?.toLocaleString()} sqm
                    </p>
                  </div>
                  <div>
                    <Label htmlFor="ownerId">Owner's ID</Label>
                    <Input
                      id="ownerId"
                      value={formData.ownerId}
                      onChange={(e) =>
                        setFormData({ ...formData, ownerId: e.target.value })
                      }
                      placeholder="e.g., ID-12345"
                    />
                  </div>

                  <div>
                    <Label htmlFor="ownerPhone">
                      Owner's Phone Number{" "}
                      {!editingFarm && <span className="text-red-500">*</span>}{" "}
                      <span className="text-xs text-muted-foreground">
                        {editingFarm
                          ? "(locked for security)"
                          : "(OTP verification required)"}
                      </span>
                    </Label>
                    <div className="relative">
                      <Input
                        id="ownerPhone"
                        value={
                          editingFarm
                            ? maskOwnerPhone(formData.ownerPhone)
                            : formData.ownerPhone
                        }
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            ownerPhone: e.target.value,
                          })
                        }
                        readOnly={!!editingFarm}
                        aria-readonly={!!editingFarm}
                        className={
                          editingFarm
                            ? "cursor-not-allowed bg-slate-100 pr-10 text-slate-500"
                            : undefined
                        }
                        placeholder="e.g., 09171234567"
                        required={!editingFarm}
                      />
                      {editingFarm && (
                        <Lock
                          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="pin">
                      Farm PIN{" "}
                      <span className="text-xs text-muted-foreground">
                        (For Data Confirmation)
                      </span>
                    </Label>
                    <Input
                      id="pin"
                      type="password"
                      value={formData.pin}
                      onChange={(e) =>
                        setFormData({ ...formData, pin: e.target.value })
                      }
                      placeholder="Enter PIN"
                    />
                  </div>
                </>
              )}
            </div>

            <DialogFooter>
              {formStep === 2 ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setFormStep(1)}
                  >
                    <ChevronLeft className="mr-2 h-4 w-4" />
                    Back
                  </Button>
                  <Button type="submit">
                    {editingFarm ? "Save Changes" : "Add Farm"}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCloseForm}
                  >
                    Cancel
                  </Button>
                  <Button type="submit">
                    Confirm Details
                    <ChevronRight className="ml-2 h-4 w-4" />
                  </Button>
                </>
              )}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* PIN Change OTP Confirmation */}
      <OtpConfirmDialog
        open={otpOpen}
        phone={formData.ownerPhone || editingFarm?.ownerPhone || ""}
        dataType={otpDataType}
        farmName={formData.name}
        expectedOtp={otpCode}
        expiresAt={otpExpiresAt}
        onConfirmed={() => {
          setOtpOpen(false)
          if (pendingOtpSave) pendingOtpSave()
          setPendingOtpSave(null)
        }}
        onCancel={() => {
          setOtpOpen(false)
          setPendingOtpSave(null)
          toast.info(
            otpDataType === "Farm Registration"
              ? "Farm registration cancelled."
              : "PIN change cancelled.",
          )
        }}
      />

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deletingFarm}
        onOpenChange={(open) => !open && setDeletingFarm(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Farm</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete{" "}
              <strong>{deletingFarm?.name}</strong>? This action cannot be
              undone and will remove all associated data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
