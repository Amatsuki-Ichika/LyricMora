import { useApp } from "@/store";
import { actions } from "@/app/controller";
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
          <AlertDialogTitle>清空当前工程？</AlertDialogTitle>
        </AlertDialogHeader>
        <div className="px-5 py-4">
          <AlertDialogDescription>
            将清空歌词、音频与本地缓存。音频会被移除，歌词清空后仍可用 Ctrl+Z 找回。
          </AlertDialogDescription>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction onClick={actions.confirmClear}>清空工程</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
