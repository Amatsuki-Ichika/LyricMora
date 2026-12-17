import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11.5px] font-medium leading-none",
  {
    variants: {
      variant: {
        default: "border-border bg-panel-2 text-text-soft",
        accent: "border-accent-border bg-accent-soft text-accent",
        amber: "border-amber/40 bg-amber-soft text-amber",
        danger: "border-danger/40 bg-danger-soft text-danger",
        outline: "border-border bg-transparent text-muted"
      }
    },
    defaultVariants: { variant: "default" }
  }
);

export function Badge({
  className,
  variant,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}
