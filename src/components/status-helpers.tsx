import {
  Lightbulb,
  Package,
  PackageCheck,
  ShoppingBag,
} from "lucide-react";
import type { GiftStatus } from "@/lib/types";

export function StatusIcon({
  status,
  className = "w-4 h-4",
}: {
  status: GiftStatus;
  className?: string;
}) {
  switch (status) {
    case "idea":
      return <Lightbulb className={className} strokeWidth={1.75} aria-hidden="true" />;
    case "bought":
      return <ShoppingBag className={className} strokeWidth={1.75} aria-hidden="true" />;
    case "arrived":
      return <Package className={className} strokeWidth={1.75} aria-hidden="true" />;
    case "wrapped":
      return <PackageCheck className={className} strokeWidth={1.75} aria-hidden="true" />;
  }
}

export function progressBarColor(ratio: number): string {
  if (ratio > 1) return "bg-[var(--danger)]";
  if (ratio >= 0.85) return "bg-[var(--warning)]";
  return "bg-[var(--success)]";
}
