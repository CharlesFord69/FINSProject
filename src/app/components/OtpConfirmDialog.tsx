import { useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "./ui/dialog"
import { Input } from "./ui/input"
import { Button } from "./ui/button"
import { Label } from "./ui/label"
import { MessageSquare, CheckCircle, XCircle } from "lucide-react"

interface OtpConfirmDialogProps {
  open: boolean
  phone: string
  dataType: string
  farmName: string
  expectedOtp: string
  expiresAt: number
  onConfirmed: () => void
  onCancel: () => void
}

export function OtpConfirmDialog({
  open,
  phone,
  dataType,
  farmName,
  expectedOtp,
  expiresAt,
  onConfirmed,
  onCancel,
}: OtpConfirmDialogProps) {
  const [entered, setEntered] = useState("")
  const [error, setError] = useState("")
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (!open) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [open])

  const remainingSeconds = Math.max(0, Math.ceil((expiresAt - now) / 1000))
  const expired = remainingSeconds === 0
  const remainingLabel = `${Math.floor(remainingSeconds / 60)}:${String(
    remainingSeconds % 60,
  ).padStart(2, "0")}`

  const maskedPhone =
    phone.length > 4
      ? phone.slice(0, -4).replace(/\d/g, "*") + phone.slice(-4)
      : phone

  const handleVerify = () => {
    if (Date.now() >= expiresAt) {
      setError(
        "This confirmation code has expired. Cancel and request a new code.",
      )
      return
    }
    if (entered.trim() === expectedOtp) {
      setEntered("")
      setError("")
      onConfirmed()
    } else {
      setError("Incorrect code. Ask the owner to check the SMS and try again.")
    }
  }

  const handleCancel = () => {
    setEntered("")
    setError("")
    onCancel()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) handleCancel()
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-brand-600" />
            Owner Confirmation Required
          </DialogTitle>
          <DialogDescription>
            An SMS with a 6-digit confirmation code has been sent to the farm
            owner at{" "}
            <span className="font-medium text-foreground">{maskedPhone}</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="rounded-lg bg-brand-50 border border-brand-200 p-3 text-sm text-brand-800">
            <p className="font-medium">{dataType} request for:</p>
            <p className="text-brand-700">{farmName}</p>
            <p className="mt-1 text-xs text-brand-600">
              Ask the farm owner to check their SMS and share the code with you
              to confirm the data is correct.
            </p>
            <p
              className={`mt-2 text-xs font-medium ${
                expired ? "text-rose-600" : "text-brand-700"
              }`}
            >
              {expired ? "Code expired" : `Code expires in ${remainingLabel}`}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label>Enter confirmation code from owner</Label>
            <Input
              placeholder="6-digit code"
              maxLength={6}
              value={entered}
              onChange={(e) => {
                setEntered(e.target.value.replace(/\D/g, ""))
                setError("")
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleVerify()
              }}
              className={
                error ? "border-rose-500 focus-visible:ring-rose-500" : ""
              }
            />
            {error && (
              <p className="flex items-center gap-1 text-xs text-rose-600">
                <XCircle className="h-3 w-3" /> {error}
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={handleCancel}>
            Cancel
          </Button>
          <Button
            onClick={handleVerify}
            disabled={expired || entered.length !== 6}
            className="gap-1"
          >
            <CheckCircle className="h-4 w-4" /> Confirm & Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
