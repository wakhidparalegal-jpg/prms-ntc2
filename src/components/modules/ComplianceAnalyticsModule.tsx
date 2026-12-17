"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  Camera,
  Download,
  FileSpreadsheet,
  Loader2,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { gasFetch } from "@/lib/client-cache";
import { exportToExcel, exportToPdf } from "@/lib/export-utils";
import {
  getAchievementColorClass,
  getComplianceColorClass,
  normalizeNikClient,
  normalizeTargetPhotosClient,
  RatingBadge,
  ShiftBadge,
} from "@/components/ui/Badge";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  ComplianceAnalyticsData,
  MasterDataResponse,
  SessionUser,
} from "@/types/prms";

export function ComplianceAnalyticsModule({
  user,
  masterData,
  refreshToken,
}: {
  user: SessionUser;
  masterData: MasterDataResponse;
  refreshToken: number;
}) {
  const { showToast } = useToast();
  const [month, setMonth] = useState(masterData.today.substring(0, 7));
  const [departmentId, setDepartmentId] = useState("");
  const [areaId, setAreaId] = useState("");
  const [data, setData] = useState<ComplianceAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(
    async (force = false) => {
      setLoading(true);
      try {
        const res = await gasFetch<ComplianceAnalyticsData>(
          "getComplianceAnalytics",
          { month, departmentId, areaId },
          {
            cacheKey: `analytics:${user.userId}:${month}:${departmentId}:${areaId}`,
            forceRefresh: force,
          }
        );
        setData(res);
      } catch (err) {
        showToast(
          "error",
          "Gagal memuat Compliance Analytics",
          err instanceof Error ? err.message : "Error"
        );
      } finally {
        setLoading(false);
      }
    },
    [month, departmentId, areaId, user.userId, showToast]
  );

  useEffect(() => {
    loadAnalytics(refreshToken > 0);
  }, [loadAnalytics, refreshToken]);

  const handleExportExcel = () => {
    if (!data || data.rankings.length === 0) return;
    exportToExcel(
      `PRMS_Compliance_${month}`,
      "Compliance Ranking",
      data.rankings.map((r) => ({
        Rank: r.rank,
        "Employee ID": r.employeeId,
        "Group Leader": r.glName,
        Department: r.departmentName,
        Area: r.areaName,
        Shift: r.shiftName,
        "Target/Hari": normalizeTargetPhotosClient(r.targetPhotos, 1),
        "Hari Wajib": r.requiredDays,
        "Hari Upload": r.uploadedDays,
        "Belum Upload": r.missedDays,
        "Compliance (%)": r.compliancePct,
        "Total Foto": Number(r.totalPhotos || 0),
        "Target Foto Periode": Number(r.targetTotalPhotos || 0),
        "Capaian (%)": Number(r.achievementPct || 0),
        Indikator: r.rating,
      }))
    );
    showToast("success", "Export Excel Berhasil", "Ranking compliance & capaian diunduh.");
  };

  const handleExportPdf = () => {
    if (!data || data.rankings.length === 0) return;
    exportToPdf(
      `PRMS_Compliance_${month}`,
      "Compliance & Achievement Report",
      `Periode: ${data.period.startDate} s/d ${data.period.endDate}`,
      [
        "Rank",
        "GL",
        "Area",
        "Wajib",
        "Upload",
        "Belum",
        "Kepatuhan %",
        "Foto/Target",
        "Capaian %",
        "Indikator",
      ],
      data.rankings.map((r) => [
        r.rank,
        r.glName,
        r.areaName,
        r.requiredDays,
        r.uploadedDays,
        r.missedDays,
        `${r.compliancePct}%`,
        `${Number(r.totalPhotos || 0)}/${Number(r.targetTotalPhotos || 0)}`,
        `${Number(r.achievementPct || 0).toFixed(1)}%`,
        r.rating,
      ])
    );
    showToast("success", "Export PDF Berhasil", "Laporan PDF diunduh.");
  };

  return (
    <div className="space-y-6">
      {/* Filter & Formula Header */}
      <div className="mes-card flex flex-wrap items-end justify-between gap-4 p-5">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Periode Bulan
            </label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="mes-input py-2 text-xs"
            />
          </div>
          {user.role !== "GROUP LEADER" && (
            <>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Department
                </label>
                <select
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="mes-input py-2 text-xs"
                >
                  <option value="">Semua Department</option>
                  {masterData.departments.map((d) => (
                    <option key={d.departmentId} value={d.departmentId}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Production Area
                </label>
                <select
                  value={areaId}
                  onChange={(e) => setAreaId(e.target.value)}
                  className="mes-input py-2 text-xs"
                >
                  <option value="">Semua Area</option>
                  {masterData.areas.map((a) => (
                    <option key={a.areaId} value={a.areaId}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="mes-btn-emerald py-2 text-xs"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="mes-btn-primary py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            PDF
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </div>
      ) : data ? (
        <>
          {/* Summary Grid */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <div className="mes-card p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Rata-Rata Kepatuhan</span>
                <Award className="h-4 w-4 text-blue-400" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-blue-400">
                {data.summary.averageCompliance.toFixed(2)}%
              </p>
              <p className="mt-1 truncate text-[11px] text-slate-400">
                {data.period.startDate} s/d {data.period.endDate}
              </p>
            </div>

            <div className="mes-card p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Rata-Rata Capaian Foto</span>
                <Camera className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-emerald-400">
                {Number(data.summary.averageAchievement || 0).toFixed(2)}%
              </p>
              <p className="mt-1 truncate text-[11px] text-slate-400">
                {Number(data.summary.totalPhotos || 0)} /{" "}
                {Number(data.summary.totalTargetPhotos || 0)} foto
              </p>
            </div>

            <div className="mes-card p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Kepatuhan Tertinggi</span>
                <TrendingUp className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-emerald-400">
                {data.summary.highest
                  ? `${data.summary.highest.compliancePct}%`
                  : "-"}
              </p>
              <p className="mt-1 truncate text-[11px] text-slate-300">
                {data.summary.highest?.glName || "-"}
              </p>
            </div>

            <div className="mes-card p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Capaian Tertinggi</span>
                <TrendingUp className="h-4 w-4 text-cyan-400" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-cyan-400">
                {data.summary.highestAchievement
                  ? `${Number(data.summary.highestAchievement.achievementPct || 0).toFixed(1)}%`
                  : "-"}
              </p>
              <p className="mt-1 truncate text-[11px] text-slate-300">
                {data.summary.highestAchievement?.glName || "-"}
              </p>
            </div>

            <div className="mes-card p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Kepatuhan Terendah</span>
                <TrendingDown className="h-4 w-4 text-red-400" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-red-400">
                {data.summary.lowest
                  ? `${data.summary.lowest.compliancePct}%`
                  : "-"}
              </p>
              <p className="mt-1 truncate text-[11px] text-slate-300">
                {data.summary.lowest?.glName || "-"}
              </p>
            </div>

            <div className="mes-card p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>GL Dievaluasi</span>
                <Users className="h-4 w-4 text-cyan-400" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-white">
                {data.summary.totalEvaluatedGLs}
              </p>
              <p className="mt-1 truncate text-[11px] text-slate-400">
                Kepatuhan &amp; Capaian
              </p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="mes-card min-w-0 p-5">
              <h3 className="font-display text-sm font-semibold text-white">
                Kepatuhan vs Capaian Foto per Group Leader
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Biru = Kepatuhan (%) • Hijau = Capaian Foto (%)
              </p>
              <div
                className="mt-4 overflow-y-auto pr-1"
                style={{ maxHeight: 360 }}
              >
                <div
                  className="w-full"
                  style={{ height: Math.max(250, data.rankings.length * 34) }}
                >
                  <ResponsiveContainer
                    width="100%"
                    height={Math.max(250, data.rankings.length * 34)}
                  >
                    <BarChart
                      data={data.rankings}
                      layout="vertical"
                      margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E2D4A" />
                      <XAxis
                        type="number"
                        domain={[0, "auto"]}
                        stroke="#94A3B8"
                        fontSize={11}
                      />
                      <YAxis
                        type="category"
                        dataKey="glName"
                        width={130}
                        stroke="#94A3B8"
                        fontSize={11}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0D1322",
                          borderColor: "#1E2D4A",
                          borderRadius: "10px",
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Bar
                        dataKey="compliancePct"
                        name="Kepatuhan (%)"
                        fill="#2563EB"
                        radius={[0, 4, 4, 0]}
                      />
                      <Bar
                        dataKey="achievementPct"
                        name="Capaian Foto (%)"
                        fill="#10B981"
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="mes-card min-w-0 p-5">
              <h3 className="font-display text-sm font-semibold text-white">
                Monthly & Daily Compliance Trend
              </h3>
              <div className="mt-4 w-full" style={{ height: 250 }}>
                <ResponsiveContainer width="100%" height={250}>
                  <LineChart data={data.dailyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E2D4A" />
                    <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0D1322",
                        borderColor: "#1E2D4A",
                        borderRadius: "10px",
                        fontSize: "12px",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="compliancePct"
                      name="Daily Compliance (%)"
                      stroke="#10B981"
                      strokeWidth={2.5}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Ranking Table */}
          <div className="mes-card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Ranking Kepatuhan &amp; Capaian Group Leader
                </h3>
                <p className="text-xs text-slate-400">
                  95–100% EXCELLENT • 90–94,99% GOOD • 80–89,99% WARNING • &lt;80% POOR
                </p>
              </div>
            </div>

            <div className="mes-table-wrap">
              <table className="mes-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Group Leader</th>
                    <th>Area / Shift</th>
                    <th>Hari Wajib</th>
                    <th>Hari Upload</th>
                    <th>Belum</th>
                    <th>Kepatuhan</th>
                    <th>Capaian Foto</th>
                    <th>Indikator</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rankings.map((r) => {
                    const rTarget = normalizeTargetPhotosClient(r.targetPhotos, 1);
                    const rPhotos = Number(r.totalPhotos || 0);
                    const rTargetTot = Number(
                      r.targetTotalPhotos ?? rTarget * Number(r.requiredDays || 0)
                    );
                    const rAch = Number(r.achievementPct || 0);
                    return (
                      <tr key={r.glId}>
                        <td className="font-bold text-blue-400">#{r.rank}</td>
                        <td>
                          <div className="font-semibold text-white">{r.glName}</div>
                          <div className="text-[11px] text-slate-400">
                            {normalizeNikClient(r.employeeId)} • Target {rTarget}/hr
                          </div>
                        </td>
                        <td>
                          <div>{r.areaName}</div>
                          <div className="mt-0.5">
                            <ShiftBadge
                              shiftCode={r.shiftCode}
                              shiftName={r.shiftName}
                            />
                          </div>
                        </td>
                        <td>{r.requiredDays} hari</td>
                        <td className="font-semibold text-emerald-400">
                          {r.uploadedDays} hari
                        </td>
                        <td
                          className={`font-semibold ${
                            r.missedDays > 0 ? "text-red-400" : "text-slate-400"
                          }`}
                        >
                          {r.missedDays} hari
                        </td>
                        <td
                          className={`font-display text-sm font-bold ${getComplianceColorClass(r.compliancePct)}`}
                        >
                          {r.compliancePct.toFixed(2)}%
                        </td>
                        <td className="whitespace-nowrap">
                          <div
                            className={`font-display text-sm font-bold ${getAchievementColorClass(rAch)}`}
                          >
                            {rAch.toFixed(1)}%
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {rPhotos}/{rTargetTot} foto
                          </div>
                        </td>
                        <td>
                          <RatingBadge rating={r.rating} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
