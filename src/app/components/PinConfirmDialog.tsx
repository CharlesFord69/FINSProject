import { useState } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { Label } from "./ui/label";
import { Lock, XCircle, AlertTriangle } from "lucide-react";

interface PinConfirmDialogProps {
  open: boolean;
  farmName: string;
  hasPinConfigured: boolean;
  onConfirmed: () => void;
  onCancel: () => void;
  verify: (pin: string) => boolean;
}

export function PinConfirmDialog({
  open, farmName, hasPinConfigured, onConfirmed, onCancel, verify,
}: PinConfirmDialogProps) {
  const [entered, setEntered] = useState("");
  const [error, setError] = useState(false);

  const handleVerify = () => {
    if (verify(entered.trim())) {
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
      <DialogContent className="max-w-sm" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-brand-600" />
            Farm PIN Required
          </DialogTitle>
          <DialogDescription>
            Data entry for <span className="font-medium text-foreground">{farmName}</span> requires the Farm PIN.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          {!hasPinConfigured ? (
            <div className="rounded-lg bg-rose-50 border border-rose-300 p-4 text-sm text-rose-800 space-y-1">
              <p className="font-semibold flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" /> No PIN Configured
              </p>
              <p>
                This farm does not have a PIN set. An Encoder must go to{" "}
                <strong>My Farms → Edit</strong> and set a Farm PIN before data can be entered.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
                Enter the correct Farm PIN to proceed with saving this data.
              </div>
              <div className="space-y-1.5">
                <Label>Farm PIN</Label>
                <Input
                  type="password"
                  placeholder="Enter PIN"
                  value={entered}
                  onChange={(e) => {
                    setEntered(e.target.value);
                    setError(false);
                  }}
                  onKeyDown={(e) => { if (e.key === "Enter") handleVerify(); }}
                  className={error ? "border-rose-500 focus-visible:ring-rose-500" : ""}
                  autoFocus
                />
                {error && (
                  <p className="flex items-center gap-1 text-xs text-rose-600">
                    <XCircle className="h-3 w-3" /> Incorrect PIN. Please try again.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={handleCancel}>Cancel</Button>
          {hasPinConfigured && (
            <Button onClick={handleVerify} disabled={entered.length === 0}>
              Confirm
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
