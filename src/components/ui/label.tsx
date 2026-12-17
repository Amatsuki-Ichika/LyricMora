import * as React from "react";
import { cn } from "@/lib/utils";

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      data-slot="label"
      className={cn("block text-[12px] font-medium tracking-[0.02em] text-muted", className)}
      {...props}
    />
  );
}
