import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

/**
 * "Leave the Draft Arena?" confirmation. Mirrors the Pick'em / Nexus exit
 * pattern so stepping out of the standalone Draft shell is deliberate.
 */
export function DraftArenaExitDialog({
  open, onOpenChange, onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="da-arena-dialog da-exit-dialog !overflow-y-auto border-gold/30">
        <AlertDialogHeader>
          <AlertDialogTitle className="da-exit-title text-lg font-black tracking-tight">
            Leave the Draft Arena?
          </AlertDialogTitle>
          <AlertDialogDescription className="da-exit-description text-sm">
            Your draft keeps running. You can return from Compete.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:space-x-0">
          <AlertDialogCancel className="da-exit-cancel mt-0 h-auto min-h-11 whitespace-normal">
            Stay in the Arena
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="da-exit-action h-auto min-h-11 whitespace-normal font-extrabold"
          >
            Exit
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
