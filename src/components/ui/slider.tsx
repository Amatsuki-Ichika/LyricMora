import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

export interface SliderProps {
  id?: string;
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  className?: string;
  "aria-label": string;
  "aria-valuetext"?: string;
}

export function Slider({
  id,
  value,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  disabled,
  className,
  "aria-label": ariaLabel,
  "aria-valuetext": ariaValueText
}: SliderProps) {
  return (
    <SliderPrimitive.Root
      id={id}
      data-slot="slider"
      value={[value]}
      onValueChange={(next) => onValueChange(next[0])}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      className={cn(
        "relative flex h-6 w-full touch-none select-none items-center data-[disabled]:opacity-40",
        className
      )}
    >
      <SliderPrimitive.Track className="lf-slider-track">
        <SliderPrimitive.Range className="lf-slider-range" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        aria-label={ariaLabel}
        aria-valuetext={ariaValueText}
        className="lf-slider-thumb focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      />
    </SliderPrimitive.Root>
  );
}
