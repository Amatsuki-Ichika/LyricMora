import * as React from "react";
import * as TogglePrimitive from "@radix-ui/react-toggle";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const toggleVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm text-[13px] font-medium text-muted outline-none transition-colors select-none hover:bg-white/5 hover:text-text-strong focus-visible:ring-2 focus-visible:ring-accent/60 disabled:pointer-events-none disabled:opacity-40 data-[state=on]:bg-accent-soft data-[state=on]:text-accent data-[state=on]:hover:bg-accent-soft [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      size: {
        sm: "h-7 px-2 text-[12.5px]",
        md: "h-8 px-2.5",
        icon: "size-7 p-0",
        "icon-sm": "size-7 rounded-sm p-0"
      }
    },
    defaultVariants: { size: "sm" }
  }
);

export interface ToggleProps
  extends React.ComponentPropsWithoutRef<typeof TogglePrimitive.Root>,
    VariantProps<typeof toggleVariants> {}

export const Toggle = React.forwardRef<React.ComponentRef<typeof TogglePrimitive.Root>, ToggleProps>(
  function Toggle({ className, size, pressed, ...props }, ref) {
    return (
      <TogglePrimitive.Root
        ref={ref}
        data-slot="toggle"
        pressed={pressed}
        aria-pressed={pressed}
        className={cn(toggleVariants({ size }), className)}
        {...props}
      />
    );
  }
);
