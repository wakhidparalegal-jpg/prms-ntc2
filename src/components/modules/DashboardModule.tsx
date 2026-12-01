"use client";

import React, { useCallback, useEffect, useState } from "react";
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
  Loader2,
  Percent,
  TrendingUp,
  Users,
} from "lucide-react";
import { gasFetch } from "@/lib/client-cache";
import { StatusBadge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/ToastProvider";
import type { DashboardData, SessionUser } from "@/types/prms";

export function DashboardModule({
  user,
  refreshToken,
  onOpenReportDetail,
  onNavigateUpload,
}: {
  user: SessionUser;
  refreshToken: number;
  onOpenReportDetail: (reportId: string) => void;
  onNavigateUpload: () => void;
}) {
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState("");

  const loadDashboard = useCallback(
    async (force = false) => {
      try {
        const res = await gasFetch<DashboardData>(
          "getDashboardData",
          selectedDate ? { date: selectedDate } : {},
          {
            cacheKey: `dashboard:${user.userId}:${selectedDate || "today"}`,
            forceRefresh: force,
          }
        );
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
    [selectedDate, user.userId, showToast]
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
      sub: "Tersimpan di Drive",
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
            onChange={(e) => setSelectedDate(e.target.value)}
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

      {/* 6 Summary Cards in Responsive 2-3-6 Grid (Anti-Stacking) */}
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
        <div className="mes-card p-5">
          <h3 className="font-display text-sm font-semibold text-white">
            Daily Upload Compliance (14 Hari Terakhir)
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Persentase kepatuhan upload berdasarkan hari kerja wajib
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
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

        <div className="mes-card p-5">
          <h3 className="font-display text-sm font-semibold text-white">
            Monthly Upload Compliance (6 Bulan Terakhir)
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Rata-rata kepatuhan bulanan seluruh Group Leader
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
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

      {/* Charts Row 2: GL Comparison + Daily Upload Trend + Pie Breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="mes-card p-5">
          <h3 className="font-display text-sm font-semibold text-white">
            Perbandingan Kepatuhan per GL
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">Bulan berjalan (%)</p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.glComparison} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#1E2D4A" />
                <XAxis type="number" domain={[0, 100]} stroke="#94A3B8" fontSize={11} />
                <YAxis
                  dataKey="glName"
                  type="category"
                  stroke="#94A3B8"
                  fontSize={11}
                  width={80}
                />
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
                  fill="#3B82F6"
                  radius={[0, 6, 6, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="mes-card p-5">
          <h3 className="font-display text-sm font-semibold text-white">
            Tren Upload Laporan & Foto Harian
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">14 hari terakhir</p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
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

        <div className="mes-card p-5">
          <h3 className="font-display text-sm font-semibold text-white">
            Rasio GL Sudah vs Belum Upload
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Tanggal {data.targetDate}
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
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
                      <div className="font-semibold text-white">{row.glName}</div>
                      <div className="text-[11px] text-slate-400">
                        {row.employeeId} • {row.shiftName}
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
