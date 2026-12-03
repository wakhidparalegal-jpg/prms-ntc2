"use client";

import React from "react";
import type { ComplianceRating, ReportStatus } from "@/types/prms";

export function StatusBadge({ status }: { status: ReportStatus }) {
  const config: Record<
    ReportStatus,
    { label: string; dot: string; cls: string }
  > = {
    DONE: {
      label: "DONE",
      dot: "bg-emerald-400",
      cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
    },
    LATE: {
      label: "LATE",
      dot: "bg-amber-400",
      cls: "border-amber-500/40 bg-amber-500/15 text-amber-300",
    },
    PARTIAL: {
      label: "SEBAGIAN",
      dot: "bg-amber-400",
      cls: "border-amber-500/40 bg-amber-500/15 text-amber-300",
    },
    PENDING: {
      label: "PENDING",
      dot: "bg-red-400",
      cls: "border-red-500/40 bg-red-500/15 text-red-300",
    },
    OFF: {
      label: "LIBUR / OFF",
      dot: "bg-slate-400",
      cls: "border-slate-600/50 bg-slate-700/30 text-slate-300",
    },
  };

  const item = config[status] || config.PENDING;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${item.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} />
      {item.label}
    </span>
  );
}

export function RatingBadge({ rating }: { rating: ComplianceRating }) {
  const styles: Record<ComplianceRating, string> = {
    EXCELLENT: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
    GOOD: "border-blue-500/40 bg-blue-500/15 text-blue-300",
    WARNING: "border-amber-500/40 bg-amber-500/15 text-amber-300",
    POOR: "border-red-500/40 bg-red-500/15 text-red-300",
  };

  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${
        styles[rating] || styles.POOR
      }`}
    >
      {rating}
    </span>
  );
}

export function normalizeNikClient(val: string | number | undefined): string {
  const s = String(val ?? "").trim();
  if (!s) return "-";
  if (/^\d+$/.test(s) && s.length < 5) {
    return s.padStart(5, "0");
  }
  return s;
}

export function ShiftBadge({
  shiftCode,
  shiftName,
}: {
  shiftCode?: string;
  shiftName?: string;
}) {
  const raw = `${shiftCode || ""} ${shiftName || ""}`.toUpperCase();
  const isRed = raw.includes("RED") || raw.includes("MERAH");
  const isBlue = raw.includes("BLUE") || raw.includes("BIRU");
  const label = shiftName || shiftCode || "-";

  const cls = isRed
    ? "border-red-500/45 bg-red-500/15 text-red-300"
    : isBlue
      ? "border-blue-500/45 bg-blue-500/15 text-blue-300"
      : "border-slate-600/50 bg-slate-700/30 text-slate-300";

  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cls}`}
    >
      {label}
    </span>
  );
}
