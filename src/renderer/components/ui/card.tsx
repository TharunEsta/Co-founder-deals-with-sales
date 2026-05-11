import type { PropsWithChildren } from "react";
import { cn } from "../../lib/cn";

interface CardProps extends PropsWithChildren {
  className?: string;
}

export function Card({ className, children }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-3xl border border-white/8 bg-panel/85 shadow-panel backdrop-blur-xl",
        className
      )}
    >
      {children}
    </div>
  );
}

