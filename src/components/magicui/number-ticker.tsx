import { useEffect, useRef, useState, type ComponentPropsWithoutRef } from "react";
import { useInView, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { cn } from "@/lib/utils";

interface NumberTickerProps extends ComponentPropsWithoutRef<"span"> {
  value: number;
  startValue?: number;
  direction?: "up" | "down";
  delay?: number;
  decimalPlaces?: number;
}

/**
 * Magic UI NumberTicker, adapted for the Signal Desk palette and reduced-motion.
 * The displayed text lives in React state (not direct DOM writes) so unrelated
 * re-renders cannot reset the number mid-count.
 */
export function NumberTicker({
  value,
  startValue = 0,
  direction = "up",
  delay = 0,
  className,
  decimalPlaces = 0,
  ...props
}: NumberTickerProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const format = (n: number) =>
    Intl.NumberFormat("en-US", {
      minimumFractionDigits: decimalPlaces,
      maximumFractionDigits: decimalPlaces
    }).format(Number(n.toFixed(decimalPlaces)));
  const [display, setDisplay] = useState(direction === "down" ? value : startValue);
  const motionValue = useMotionValue(direction === "down" ? value : startValue);
  const springValue = useSpring(motionValue, { damping: 28, stiffness: 320, mass: 0.6 });
  const isInView = useInView(ref, { once: true, margin: "0px" });

  useEffect(() => {
    if (reduce) {
      motionValue.set(value);
      setDisplay(value);
      return;
    }
    if (!isInView) return;
    const timer = setTimeout(() => {
      motionValue.set(direction === "down" ? startValue : value);
    }, delay * 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motionValue, isInView, delay, value, direction, startValue, reduce]);

  useEffect(() => {
    if (reduce) return;
    return springValue.on("change", (latest) => {
      setDisplay(Number(latest.toFixed(decimalPlaces)));
    });
  }, [springValue, decimalPlaces, reduce]);

  return (
    <span
      ref={ref}
      className={cn("inline-block tabular-nums tracking-normal text-text-strong", className)}
      {...props}
    >
      {format(display)}
    </span>
  );
}
