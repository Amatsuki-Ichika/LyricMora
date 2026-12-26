import { useApp } from "@/store";
import { actions } from "@/app/controller";
import { useT } from "@/lib/useT";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "../ui/alert-dialog";

export function ClearConfirmDialog() {
  const open = useApp((s) => s.clearConfirm);
  const t = useT();
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) actions.cancelClear();
      }}
    >
      <AlertDialogContent
        onCloseAutoFocus={(e) => {
          const trigger = document.getElementById("btn-export");
          if (trigger) {
            e.preventDefault();
            trigger.focus({ preventScroll: true });
          }
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Clear the current project?")}</AlertDialogTitle>
        </AlertDialogHeader>
        <div className="px-5 py-4">
          <AlertDialogDescription>
            {t("This removes the lyrics, audio and local cache. Audio is deleted; cleared lyrics can still be recovered with Ctrl+Z.")}
          </AlertDialogDescription>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={actions.confirmClear}>{t("Clear project")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
