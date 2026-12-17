import { Toaster } from "sonner";
import { CircleCheck, Info, LoaderCircle, TriangleAlert } from "lucide-react";
import { useApp } from "@/store";

export function AppToaster() {
  const dialogOpen = useApp((s) => s.dialog !== null || s.clearConfirm);
  return (
    <Toaster
      position={dialogOpen ? "top-right" : "bottom-right"}
      theme="dark"
      richColors={false}
      closeButton={false}
      duration={2800}
      visibleToasts={1}
      gap={8}
      offset={dialogOpen ? { top: 68, right: 16 } : { bottom: 84, right: 16 }}
      mobileOffset={{ bottom: 76, top: 60, left: 12, right: 12 }}
      icons={{
        success: <CircleCheck className="size-4 text-success" aria-hidden="true" />,
        error: <TriangleAlert className="size-4 text-danger" aria-hidden="true" />,
        info: <Info className="size-4 text-muted" aria-hidden="true" />,
        warning: <TriangleAlert className="size-4 text-amber" aria-hidden="true" />,
        loading: <LoaderCircle className="size-4 animate-spin text-muted" aria-hidden="true" />
      }}
      toastOptions={{
        classNames: {
          toast:
            "lf-toast !font-sans !text-[13px] !rounded-md !border !border-border-strong !bg-panel-2 !text-text !shadow-float",
          title: "!font-sans",
          description: "!text-muted"
        }
      }}
    />
  );
}
