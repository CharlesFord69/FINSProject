import { useState } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "./ui/dialog";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { Label } from "./ui/label";
import { Lock, XCircle } from "lucide-react";

interface PinConfirmDialogProps {
  open: boolean;
  farmName: string;
  onConfirmed: () => void;
  onCancel: () => void;
  verify: (pin: string) => boolean;
}

export function PinConfirmDialog({
  open, farmName, onConfirmed, onCancel, verify,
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
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-blue-600" />
            Farm PIN Required
          </DialogTitle>
          <DialogDescription>
            Enter the PIN for <span className="font-medium text-foreground">{farmName}</span> to proceed.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
            This farm is PIN-protected. The LGU staff must enter the correct Farm PIN before data can be saved.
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
              className={error ? "border-red-500 focus-visible:ring-red-500" : ""}
              autoFocus
            />
            {error && (
              <p className="flex items-center gap-1 text-xs text-red-600">
                <XCircle className="h-3 w-3" /> Incorrect PIN. Please try again.
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={handleCancel}>Cancel</Button>
          <Button onClick={handleVerify} disabled={entered.length === 0}>
            Confirm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
