import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

/**
 * "Exit NFL Game Center?" confirmation. Shown when the user taps the back arrow
 * on the NFL hub. Mirrors the Nexus/RuneDelve exit pattern so leaving
 * the standalone module always feels deliberate.
 */
export function PickemExitDialog({
  open, onOpenChange, onCancelFocus, onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCancelFocus: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        className="nfl-command-dialog"
        onCloseAutoFocus={event => { event.preventDefault(); onCancelFocus(); }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="nfl-dialog-title text-lg font-black tracking-tight">
            Exit NFL Game Center?
          </AlertDialogTitle>
          <AlertDialogDescription className="nfl-dialog-description text-sm">
            Return to the Compete tab.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="nfl-dialog-cancel">
            Stay in Game Center
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="nfl-dialog-action font-extrabold"
          >
            Return to Compete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
