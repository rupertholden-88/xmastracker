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
      return <Lightbulb className={className} strokeWidth={1.75} />;
    case "bought":
      return <ShoppingBag className={className} strokeWidth={1.75} />;
    case "arrived":
      return <Package className={className} strokeWidth={1.75} />;
    case "wrapped":
      return <PackageCheck className={className} strokeWidth={1.75} />;
  }
}

export function statusChipClasses(status: GiftStatus): string {
  switch (status) {
    case "idea":
      return "bg-[var(--surface)] text-[var(--muted)] border-[var(--border-strong)]";
    case "bought":
      return "bg-[var(--surface)] text-[var(--warning)] border-[var(--warning)]";
    case "arrived":
      return "bg-[var(--surface)] text-[var(--link)] border-[var(--link)]";
    case "wrapped":
      return "bg-[var(--surface)] text-[var(--success)] border-[var(--success)]";
  }
}

export function progressBarColor(ratio: number): string {
  if (ratio > 1) return "bg-[var(--danger)]";
  if (ratio >= 0.85) return "bg-[var(--warning)]";
  return "bg-[var(--success)]";
}
