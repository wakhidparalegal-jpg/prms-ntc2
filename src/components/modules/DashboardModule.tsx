"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  Loader2,
  Percent,
  TrendingUp,
  Users,
} from "lucide-react";
import { gasFetch } from "@/lib/client-cache";
import { exportToExcel } from "@/lib/export-utils";
import {
  normalizeNikClient,
  ShiftBadge,
  StatusBadge,
} from "@/components/ui/Badge";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  DashboardData,
  MasterDataResponse,
  MonthlyMatrixRow,
  SessionUser,
} from "@/types/prms";

type MatrixFilterMode = "all" | "missed" | "late" | "perfect";

export function DashboardModule({
  user,
  masterData,
  refreshToken,
  onOpenReportDetail,
  onNavigateUpload,
}: {
  user: SessionUser;
  masterData: MasterDataResponse;
  refreshToken: number;
  onOpenReportDetail: (reportId: string) => void;
  onNavigateUpload: () => void;
}) {
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState("");
  const [matrixMonth, setMatrixMonth] = useState(
    () => (masterData.today || "").substring(0, 7)
  );
  const [matrixShiftId, setMatrixShiftId] = useState("");
  const [matrixMode, setMatrixMode] = useState<MatrixFilterMode>("all");
  const [matrixSearch, setMatrixSearch] = useState("");

  const loadDashboard = useCallback(
    async (force = false) => {
      try {
        const payload: Record<string, unknown> = {};
        if (selectedDate) payload.date = selectedDate;
        if (matrixMonth) payload.matrixMonth = matrixMonth;

        const res = await gasFetch<DashboardData>("getDashboardData", payload, {
          cacheKey: `dashboard:${user.userId}:${selectedDate || "today"}:${matrixMonth || "cur"}`,
          forceRefresh: force,
        });
        setData(res);
      } catch (err) {
        showToast(
          "error",
          "Gagal memuat Dashboard",
          err instanceof Error ? err.message : "Error koneksi"
        );
      } finally {
        setLoading(false);
      }
    },
    [selectedDate, matrixMonth, user.userId, showToast]
  );

  useEffect(() => {
    loadDashboard(refreshToken > 0);
  }, [loadDashboard, refreshToken]);

  // Real-time auto-refresh polling setiap 45 detik
  useEffect(() => {
    const id = setInterval(() => {
      loadDashboard(true);
    }, 45000);
    return () => clearInterval(id);
  }, [loadDashboard]);

  const activeShifts = useMemo(
    () => masterData.shifts.filter((s) => s.isActive),
    [masterData.shifts]
  );

  const matrix = data?.monthlyUploadMatrix;
  const filteredMatrixRows = useMemo<MonthlyMatrixRow[]>(() => {
    if (!matrix?.rows) return [];
    const q = matrixSearch.trim().toLowerCase();
    return matrix.rows.filter((r) => {
      if (matrixShiftId && r.shiftId !== matrixShiftId) return false;
      if (matrixMode === "missed" && r.missedDays <= 0) return false;
      if (matrixMode === "late" && r.lateDays <= 0) return false;
      if (
        matrixMode === "perfect" &&
        (r.requiredDays === 0 || r.missedDays > 0)
      ) {
        return false;
      }
      if (q) {
        const nik = normalizeNikClient(r.employeeId).toLowerCase();
        const hay = `${r.glName} ${nik} ${r.employeeId} ${r.areaName} ${r.shiftName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [matrix, matrixShiftId, matrixMode, matrixSearch]);

  const handleExportMatrixExcel = () => {
    if (!matrix || !matrix.days || !matrix.rows) return;
    const exportRows = filteredMatrixRows.map((r) => {
      const obj: Record<string, string | number> = {
        NIK: normalizeNikClient(r.employeeId),
        "Group Leader": r.glName,
        Shift: r.shiftName,
        Area: r.areaName,
      };
      matrix.days.forEach((dm, i) => {
        const colName = `${dm.num < 10 ? `0${dm.num}` : dm.num} (${dm.day})`;
        const c = r.cells?.[i] || { s: "F" as const };
        if (c.s === "D") obj[colName] = `UPLOAD (${c.p || 0})`;
        else if (c.s === "L") obj[colName] = `TERLAMBAT (${c.p || 0})`;
        else if (c.s === "P") obj[colName] = "PARSIAL (0)";
        else if (c.s === "X") obj[colName] = "TIDAK UPLOAD";
        else if (c.s === "O") obj[colName] = "LIBUR";
        else obj[colName] = "-";
      });
      obj["Total Upload"] = r.uploadedDays;
      obj["Hari Wajib"] = r.requiredDays;
      obj["Tidak Upload"] = r.missedDays;
      obj["Kepatuhan (%)"] = r.compliancePct;
      return obj;
    });
    exportToExcel(
      `PRMS_Kepatuhan_Upload_${matrix.month}`,
      `Matriks ${matrix.month}`,
      exportRows
    );
    showToast(
      "success",
      "Export Excel Berhasil",
      "Matriks kepatuhan bulanan berhasil diunduh."
    );
  };

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-slate-400">
        <Loader2 className="h-9 w-9 animate-spin text-blue-500" />
        <p className="mt-3 text-sm">Memuat telemetry produksi real-time...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mes-card p-8 text-center">
        <p className="text-sm text-red-300">
          Data dashboard tidak dapat dimuat. Periksa koneksi Google Apps Script.
        </p>
      </div>
    );
  }

  const { summary, charts, statusRows } = data;
  const totalGlCount = matrix?.rows?.length || 0;
  const missedGlCount =
    matrix?.rows?.filter((r) => r.missedDays > 0).length || 0;
  const perfectGlCount =
    matrix?.rows?.filter((r) => r.requiredDays > 0 && r.missedDays === 0)
      .length || 0;

  const cards = [
    {
      label: "Total Group Leader",
      value: summary.totalGroupLeaders,
      icon: Users,
      accent: "text-blue-400 bg-blue-500/15",
      sub: "GL aktif terjadwal",
    },
    {
      label: "Sudah Upload Hari Ini",
      value: summary.uploadedToday,
      icon: CheckCircle2,
      accent: "text-emerald-400 bg-emerald-500/15",
      sub: `${summary.lateOrPartialToday} terlambat/parsial`,
    },
    {
      label: "Belum Upload Hari Ini",
      value: summary.pendingToday,
      icon: AlertCircle,
      accent: "text-red-400 bg-red-500/15",
      sub: "Status PENDING",
    },
    {
      label: "Total Foto Hari Ini",
      value: summary.photosToday,
      icon: Camera,
      accent: "text-cyan-400 bg-cyan-500/15",
      sub: "Tersimpan di Data Base",
    },
    {
      label: "Compliance Hari Ini",
      value: `${summary.dailyCompliancePct}%`,
      icon: Percent,
      accent: "text-emerald-400 bg-emerald-500/15",
      sub: `Tanggal ${data.targetDate}`,
    },
    {
      label: "Rata-Rata Bulanan",
      value: `${summary.monthlyAverageCompliancePct}%`,
      icon: TrendingUp,
      accent: "text-blue-400 bg-blue-500/15",
      sub: "Berbasis hari kerja",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Action & Date Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-400">
            Update server terakhir:{" "}
            <span className="font-medium text-slate-200">{data.serverTime}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={selectedDate || data.targetDate}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedDate(val);
              if (val) setMatrixMonth(val.substring(0, 7));
            }}
            className="mes-input w-auto py-2 text-xs"
          />
          {user.role !== "MANAGEMENT" && (
            <button
              type="button"
              onClick={onNavigateUpload}
              className="mes-btn-primary py-2 text-xs"
            >
              + Upload Laporan Baru
            </button>
          )}
        </div>
      </div>

      {/* 6 Summary Cards in Responsive 2-3-6 Grid */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="mes-card-interactive p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                  {c.label}
                </p>
                <div className={`rounded-lg p-1.5 ${c.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2.5 font-display text-2xl font-bold text-white">
                {c.value}
              </p>
              <p className="mt-1 truncate text-[11px] text-slate-400">{c.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Charts Row 1: Daily Compliance + Monthly Compliance */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="mes-card min-w-0 p-5">
          <h3 className="font-display text-sm font-semibold text-white">
            Daily Upload Compliance (14 Hari Terakhir)
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Persentase kepatuhan upload berdasarkan hari kerja wajib
          </p>
          <div className="mt-4 w-full" style={{ height: 250 }}>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={charts.dailyCompliance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2D4A" />
                <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0D1322",
                    borderColor: "#1E2D4A",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="compliancePct"
                  name="Compliance (%)"
                  fill="#2563EB"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="mes-card min-w-0 p-5">
          <h3 className="font-display text-sm font-semibold text-white">
            Monthly Upload Compliance (6 Bulan Terakhir)
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Rata-rata kepatuhan bulanan seluruh Group Leader
          </p>
          <div className="mt-4 w-full" style={{ height: 250 }}>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={charts.monthlyCompliance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2D4A" />
                <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0D1322",
                    borderColor: "#1E2D4A",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="compliancePct"
                  name="Avg Compliance (%)"
                  fill="#10B981"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Daily Upload Trend + Pie Breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="mes-card min-w-0 p-5">
          <h3 className="font-display text-sm font-semibold text-white">
            Tren Upload Laporan &amp; Foto Harian
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">14 hari terakhir</p>
          <div className="mt-4 w-full" style={{ height: 250 }}>
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={charts.dailyCompliance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2D4A" />
                <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0D1322",
                    borderColor: "#1E2D4A",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Line
                  type="monotone"
                  dataKey="reportsCount"
                  name="Laporan"
                  stroke="#3B82F6"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="photosCount"
                  name="Foto"
                  stroke="#10B981"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="mes-card min-w-0 p-5">
          <h3 className="font-display text-sm font-semibold text-white">
            GL Sudah vs Belum Upload
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Tanggal {data.targetDate}
          </p>
          <div className="mt-4 w-full" style={{ height: 250 }}>
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={charts.uploadBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={4}
                >
                  {charts.uploadBreakdown.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0D1322",
                    borderColor: "#1E2D4A",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Full-Width Matriks Kepatuhan Upload Gambar per Tanggal (1 Bulan) */}
      <div className="mes-card space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Kepatuhan Upload Gambar Laporan Produksi per Tanggal (1 Bulan)
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Ketahuan langsung siapa yang upload dan siapa yang tidak upload per
              tanggal. Klik sel hijau/kuning untuk melihat foto laporan.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportMatrixExcel}
            disabled={!matrix?.days?.length}
            className="mes-btn-emerald px-3 py-1.5 text-xs"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Excel Matriks
          </button>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              Bulan Matriks
            </label>
            <input
              type="month"
              value={matrixMonth || matrix?.month || ""}
              onChange={(e) => {
                if (e.target.value) setMatrixMonth(e.target.value);
              }}
              className="mes-input py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              Filter Shift
            </label>
            <select
              value={matrixShiftId}
              onChange={(e) => setMatrixShiftId(e.target.value)}
              className="mes-input py-1.5 text-xs"
            >
              <option value="">Semua Shift</option>
              {activeShifts.map((s) => (
                <option key={s.shiftId} value={s.shiftId}>
                  {s.shiftName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              Filter Kepatuhan
            </label>
            <select
              value={matrixMode}
              onChange={(e) =>
                setMatrixMode(e.target.value as MatrixFilterMode)
              }
              className="mes-input py-1.5 text-xs"
            >
              <option value="all">Semua Group Leader</option>
              <option value="missed">Pernah Tidak Upload</option>
              <option value="late">Ada Upload Terlambat</option>
              <option value="perfect">100% Patuh Upload</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              Cari Nama / NIK GL
            </label>
            <input
              type="search"
              value={matrixSearch}
              onChange={(e) => setMatrixSearch(e.target.value)}
              placeholder="Ketik nama atau NIK..."
              className="mes-input py-1.5 text-xs"
            />
          </div>
        </div>

        {/* Legend & Summary Badges */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-industrial-border py-2.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-3 text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="mx-cell mx-done h-5 w-5 text-[10px]">2</span>
              Upload Tepat Waktu (jml foto)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="mx-cell mx-late h-5 w-5 text-[10px]">1</span>
              Upload Terlambat
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="mx-cell mx-miss h-5 w-5 text-[10px]">✕</span>
              Tidak Upload
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="mx-cell mx-off h-5 w-5 text-[10px]">-</span>
              Libur / Off
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="mx-cell mx-future h-5 w-5 text-[10px]">·</span>
              Belum Berjalan
            </span>
          </div>

          {matrix && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-blue-500/40 bg-blue-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-blue-300">
                Total GL: {totalGlCount}
              </span>
              <span className="rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-red-300">
                Ada Tidak Upload: {missedGlCount} GL
              </span>
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                100% Patuh: {perfectGlCount} GL
              </span>
              <span className="rounded-full border border-slate-600/50 bg-slate-700/30 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300">
                Ditampilkan: {filteredMatrixRows.length} GL
              </span>
            </div>
          )}
        </div>

        {/* Matrix Scroll Table */}
        {!matrix?.days?.length ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Memuat matriks kepatuhan bulanan...
          </div>
        ) : (
          <div className="matrix-scroll-wrap">
            <table className="matrix-table">
              <thead>
                <tr>
                  <th className="matrix-sticky-col">Group Leader</th>
                  {matrix.days.map((dm) => {
                    const isFocus =
                      dm.d === matrix.today || dm.d === data.targetDate;
                    const thCls = isFocus
                      ? "matrix-col-today"
                      : dm.hol
                        ? "text-amber-300/80"
                        : "";
                    return (
                      <th
                        key={dm.d}
                        className={thCls}
                        title={`${dm.d} (${dm.day})${dm.hol ? " - Libur" : ""}`}
                      >
                        <div className="text-[11px] leading-tight">
                          {dm.num < 10 ? `0${dm.num}` : dm.num}
                        </div>
                        <div className="text-[9px] font-normal opacity-75">
                          {dm.day}
                        </div>
                      </th>
                    );
                  })}
                  <th className="px-2.5 text-[10px]">Upload</th>
                  <th className="px-2.5 text-[10px]">Tidak</th>
                  <th className="px-2.5 text-[10px]">Patuh</th>
                </tr>
              </thead>
              <tbody>
                {filteredMatrixRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={matrix.days.length + 4}
                      className="py-8 text-center text-xs text-slate-400"
                    >
                      Tidak ada Group Leader yang cocok dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredMatrixRows.map((r) => {
                    const pctCls =
                      r.compliancePct >= 95
                        ? "text-emerald-400"
                        : r.compliancePct >= 80
                          ? "text-amber-300"
                          : "text-red-400";
                    return (
                      <tr key={r.glId}>
                        <td className="matrix-sticky-col">
                          <div
                            className="truncate text-xs font-semibold text-white"
                            title={r.glName}
                          >
                            {r.glName}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-400">
                            <span>{normalizeNikClient(r.employeeId)}</span>
                            <ShiftBadge
                              shiftCode={r.shiftCode}
                              shiftName={r.shiftName}
                            />
                          </div>
                        </td>

                        {matrix.days.map((dayInfo, cIdx) => {
                          const cell = r.cells?.[cIdx] || { s: "F" as const };
                          let cls = "mx-future";
                          let txt = "·";
                          let statusText = "Belum Berjalan";

                          if (cell.s === "D") {
                            cls = "mx-done";
                            txt = cell.p ? String(cell.p) : "✓";
                            statusText = `Sudah Upload (${cell.p || 0} foto${cell.t ? `, jam ${cell.t}` : ""})`;
                          } else if (cell.s === "L") {
                            cls = "mx-late";
                            txt = cell.p ? String(cell.p) : "!";
                            statusText = `Upload Terlambat (${cell.p || 0} foto${cell.t ? `, jam ${cell.t}` : ""})`;
                          } else if (cell.s === "P") {
                            cls = "mx-late";
                            txt = "!";
                            statusText = "Laporan Parsial (0 foto)";
                          } else if (cell.s === "X") {
                            cls = "mx-miss";
                            txt = "✕";
                            statusText = "TIDAK UPLOAD";
                          } else if (cell.s === "O") {
                            cls = "mx-off";
                            txt = "-";
                            statusText = dayInfo.hol
                              ? "Hari Libur"
                              : "Jadwal Off";
                          }

                          const tip = `${r.glName} | ${dayInfo.d} (${dayInfo.day}) | ${statusText}`;
                          return (
                            <td key={dayInfo.d}>
                              {cell.r ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    cell.r && onOpenReportDetail(cell.r)
                                  }
                                  className={`mx-cell mx-cell-btn ${cls}`}
                                  title={`${tip} - Klik lihat foto`}
                                >
                                  {txt}
                                </button>
                              ) : (
                                <span className={`mx-cell ${cls}`} title={tip}>
                                  {txt}
                                </span>
                              )}
                            </td>
                          );
                        })}

                        <td className="whitespace-nowrap px-2 font-semibold text-emerald-400">
                          {r.uploadedDays}/{r.requiredDays}
                        </td>
                        <td
                          className={`whitespace-nowrap px-2 font-bold ${
                            r.missedDays > 0 ? "text-red-400" : "text-slate-500"
                          }`}
                        >
                          {r.missedDays}
                        </td>
                        <td
                          className={`whitespace-nowrap px-2 font-display font-bold ${pctCls}`}
                        >
                          {Number(r.compliancePct).toFixed(0)}%
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td className="matrix-sticky-col text-slate-300">
                    Total Upload Harian
                  </td>
                  {matrix.days.map((dMeta, fIdx) => {
                    let colUploaded = 0;
                    let colRequired = 0;
                    for (const fr of filteredMatrixRows) {
                      const fCell = fr.cells?.[fIdx];
                      if (!fCell) continue;
                      if (fCell.s === "D" || fCell.s === "L") {
                        colUploaded++;
                        colRequired++;
                      } else if (fCell.s === "X" || fCell.s === "P") {
                        colRequired++;
                      }
                    }
                    if (dMeta.fut && colUploaded === 0) {
                      return (
                        <td key={dMeta.d} className="text-slate-600">
                          ·
                        </td>
                      );
                    }
                    if (colRequired === 0 && colUploaded === 0) {
                      return (
                        <td key={dMeta.d} className="text-slate-500">
                          -
                        </td>
                      );
                    }
                    const allOk = colUploaded >= colRequired && colRequired > 0;
                    return (
                      <td
                        key={dMeta.d}
                        className={
                          allOk
                            ? "text-emerald-400"
                            : colUploaded === 0
                              ? "text-red-400"
                              : "text-amber-300"
                        }
                      >
                        {colUploaded}/{colRequired}
                      </td>
                    );
                  })}
                  <td colSpan={3} className="px-2 text-right text-slate-400">
                    Bulan {matrix.month}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Status Monitoring Table */}
      <div className="mes-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Status Monitoring Group Leader
            </h3>
            <p className="text-xs text-slate-400">
              Hijau = Sudah Upload • Kuning = Terlambat/Sebagian • Merah = Belum
              Upload
            </p>
          </div>
        </div>

        <div className="mes-table-wrap">
          <table className="mes-table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Group Leader</th>
                <th>Department / Area</th>
                <th>Tanggal Laporan</th>
                <th>Upload Status</th>
                <th>Jumlah Foto</th>
                <th>Upload Time</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {statusRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Belum ada data Group Leader aktif.
                  </td>
                </tr>
              ) : (
                statusRows.map((row) => (
                  <tr key={row.glId}>
                    <td className="font-medium text-slate-400">{row.no}</td>
                    <td>
                      <div className="font-semibold text-white">
                        {row.glName}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                        <span>{normalizeNikClient(row.employeeId)}</span>
                        <ShiftBadge
                          shiftCode={row.shiftCode}
                          shiftName={row.shiftName}
                        />
                      </div>
                    </td>
                    <td>
                      <div>{row.departmentName}</div>
                      <div className="text-[11px] text-slate-400">
                        {row.areaName}
                      </div>
                    </td>
                    <td className="whitespace-nowrap">{row.reportDate}</td>
                    <td>
                      <StatusBadge status={row.status} />
                    </td>
                    <td>
                      <span className="font-semibold text-white">
                        {row.photoCount}
                      </span>{" "}
                      foto
                    </td>
                    <td className="whitespace-nowrap">{row.uploadTime}</td>
                    <td className="text-right">
                      {row.reportId ? (
                        <button
                          type="button"
                          onClick={() => onOpenReportDetail(row.reportId)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/15 px-3 py-1.5 text-xs font-medium text-blue-300 transition hover:bg-blue-600 hover:text-white"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Detail
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
