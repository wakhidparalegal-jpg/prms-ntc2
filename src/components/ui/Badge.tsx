"use client";

import React from "react";
import type { ComplianceRating, ReportStatus } from "@/types/prms";

export function StatusBadge({ status }: { status: ReportStatus }) {
  const normalized: "DONE" | "PENDING" | "OFF" =
    status === "LATE" ? "DONE" : status === "PARTIAL" ? "PENDING" : status;

  const config: Record<
    "DONE" | "PENDING" | "OFF",
    { label: string; dot: string; cls: string }
  > = {
    DONE: {
      label: "SUDAH UPLOAD",
      dot: "bg-emerald-400",
      cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
    },
    PENDING: {
      label: "BELUM UPLOAD",
      dot: "bg-red-400",
      cls: "border-red-500/40 bg-red-500/15 text-red-300",
    },
    OFF: {
      label: "LIBUR / OFF",
      dot: "bg-slate-400",
      cls: "border-slate-600/50 bg-slate-700/30 text-slate-300",
    },
  };

  const item = config[normalized] || config.PENDING;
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

export function normalizeTargetPhotosClient(
  val: unknown,
  fallback = 1
): number {
  const fb = Number.isFinite(fallback) && fallback >= 1 ? Math.floor(fallback) : 1;
  if (val === undefined || val === null || String(val).trim() === "") return fb;
  const n = parseInt(String(val).trim(), 10);
  if (Number.isNaN(n) || n < 1) return fb;
  return n;
}

export function PhotoTargetCount({
  photoCount,
  targetPhotos,
}: {
  photoCount?: number;
  targetPhotos?: number;
}) {
  const count = Number(photoCount || 0);
  const target = normalizeTargetPhotosClient(targetPhotos, 1);
  const cls =
    count >= target
      ? "text-emerald-400"
      : count > 0
        ? "text-amber-300"
        : "text-white";
  return (
    <span className="whitespace-nowrap">
      <span className={`font-semibold ${cls}`}>{count}</span>
      <span className="text-slate-400"> / {target} foto</span>
    </span>
  );
}

export function getComplianceColorClass(pct: number): string {
  if (pct >= 95) return "text-emerald-400";
  if (pct >= 80) return "text-blue-300";
  return "text-red-400";
}

export function getAchievementColorClass(pct: number): string {
  if (pct >= 100) return "text-emerald-400";
  if (pct >= 80) return "text-amber-300";
  return "text-red-400";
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
