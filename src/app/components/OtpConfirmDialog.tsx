import { useState } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { Label } from "./ui/label";
import { MessageSquare, CheckCircle, XCircle } from "lucide-react";

interface OtpConfirmDialogProps {
  open: boolean;
  phone: string;
  dataType: string;
  farmName: string;
  expectedOtp: string;
  onConfirmed: () => void;
  onCancel: () => void;
}

export function OtpConfirmDialog({
  open, phone, dataType, farmName, expectedOtp, onConfirmed, onCancel,
}: OtpConfirmDialogProps) {
  const [entered, setEntered] = useState("");
  const [error, setError] = useState(false);

  const maskedPhone = phone.length > 4
    ? phone.slice(0, -4).replace(/\d/g, "*") + phone.slice(-4)
    : phone;

  const handleVerify = () => {
    if (entered.trim() === expectedOtp) {
      setEntered("");
      setError(false);
      onConfirmed();
    } else {
      setError(true);
    }
  };

  const handleCancel = () => {
    setEntered("");
    setError(false);
    onCancel();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleCancel(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-blue-600" />
            Owner Confirmation Required
          </DialogTitle>
          <DialogDescription>
            An SMS with a 6-digit confirmation code has been sent to the farm owner at{" "}
            <span className="font-medium text-foreground">{maskedPhone}</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-sm text-blue-800">
            <p className="font-medium">{dataType} data recorded for:</p>
            <p className="text-blue-700">{farmName}</p>
            <p className="mt-1 text-xs text-blue-600">
              Ask the farm owner to check their SMS and share the code with you to confirm the data is correct.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label>Enter confirmation code from owner</Label>
            <Input
              placeholder="6-digit code"
              maxLength={6}
              value={entered}
              onChange={(e) => {
                setEntered(e.target.value.replace(/\D/g, ""));
                setError(false);
              }}
              onKeyDown={(e) => { if (e.key === "Enter") handleVerify(); }}
              className={error ? "border-red-500 focus-visible:ring-red-500" : ""}
            />
            {error && (
              <p className="flex items-center gap-1 text-xs text-red-600">
                <XCircle className="h-3 w-3" /> Incorrect code. Ask the owner to resend or try again.
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={handleCancel}>Cancel</Button>
          <Button onClick={handleVerify} disabled={entered.length !== 6} className="gap-1">
            <CheckCircle className="h-4 w-4" /> Confirm & Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
