import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-[13px] font-medium select-none outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-1 focus-visible:ring-offset-bg disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary: "bg-accent text-on-accent hover:bg-accent-hover data-[state=on]:bg-accent-pressed",
        secondary:
          "border border-border bg-panel text-text-soft hover:border-border-control hover:bg-panel-2 hover:text-text-strong",
        outline:
          "border border-border bg-transparent text-text-soft hover:border-border-control hover:bg-white/5 hover:text-text-strong",
        ghost: "text-muted hover:bg-white/5 hover:text-text-strong",
        subtle: "text-muted hover:bg-white/5 hover:text-text-strong",
        danger: "border border-danger/35 bg-danger-soft text-danger hover:border-danger/60",
        "danger-ghost": "text-muted hover:bg-danger-soft hover:text-danger",
        link: "h-auto px-0 py-0 text-accent underline-offset-4 hover:underline"
      },
      size: {
        sm: "h-7 rounded-sm px-2.5 text-[12.5px]",
        md: "h-8 px-3",
        lg: "h-9 px-4 text-[13.5px]",
        icon: "size-8 p-0",
        "icon-sm": "size-7 rounded-sm p-0",
        "icon-xs": "size-6 rounded-sm p-0",
        play: "size-10 rounded-full p-0"
      }
    },
    defaultVariants: {
      variant: "secondary",
      size: "md"
    }
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild = false, type, ...props },
  ref
) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      ref={ref}
      data-slot="button"
      type={asChild ? undefined : type ?? "button"}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
});
