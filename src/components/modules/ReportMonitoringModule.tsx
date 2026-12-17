"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  Calendar as CalendarIcon,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  Loader2,
} from "lucide-react";
import { gasFetch } from "@/lib/client-cache";
import { exportToExcel, exportToPdf } from "@/lib/export-utils";
import {
  PhotoTargetCount,
  ShiftBadge,
  StatusBadge,
  normalizeNikClient,
  normalizeTargetPhotosClient,
} from "@/components/ui/Badge";
import { DownloadZipModal } from "@/components/DownloadZipModal";
import { SyncDriveButton } from "@/components/SyncDriveButton";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  MasterDataResponse,
  MonitoringData,
  SessionUser,
} from "@/types/prms";

export function ReportMonitoringModule({
  user,
  masterData,
  refreshToken,
  onOpenReportDetail,
  onDataChanged,
}: {
  user: SessionUser;
  masterData: MasterDataResponse;
  refreshToken: number;
  onOpenReportDetail: (reportId: string) => void;
  onDataChanged?: () => void;
}) {
  const { showToast } = useToast();
  const [selectedDate, setSelectedDate] = useState(masterData.today);
  const [selectedMonth, setSelectedMonth] = useState(
    masterData.today.substring(0, 7)
  );
  const [departmentId, setDepartmentId] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [glId, setGlId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<MonitoringData | null>(null);
  const [zipOpen, setZipOpen] = useState(false);

  const fetchMonitoring = useCallback(
    async (force = false) => {
      setLoading(true);
      try {
        const res = await gasFetch<MonitoringData>(
          "getMonitoringData",
          {
            date: selectedDate,
            month: selectedMonth,
            departmentId,
            shiftId,
            glId,
            status: statusFilter,
          },
          {
            cacheKey: `monitoring:${user.userId}:${selectedDate}:${selectedMonth}:${departmentId}:${shiftId}:${glId}:${statusFilter}`,
            forceRefresh: force,
          }
        );
        setData(res);
      } catch (err) {
        showToast(
          "error",
          "Gagal memuat Monitoring",
          err instanceof Error ? err.message : "Terjadi kesalahan"
        );
      } finally {
        setLoading(false);
      }
    },
    [
      selectedDate,
      selectedMonth,
      departmentId,
      shiftId,
      glId,
      statusFilter,
      user.userId,
      showToast,
    ]
  );

  useEffect(() => {
    fetchMonitoring(refreshToken > 0);
  }, [fetchMonitoring, refreshToken]);

  // Kalender bulan terpilih
  const calendarDays = useMemo(() => {
    const [yStr, mStr] = selectedMonth.split("-");
    const year = Number(yStr);
    const monthIdx = Number(mStr) - 1;
    const firstDay = new Date(year, monthIdx, 1).getDay(); // 0=Sun
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

    const cells: Array<{ day: number | null; dateStr: string }> = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push({ day: null, dateStr: "" });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dd = String(d).padStart(2, "0");
      cells.push({ day: d, dateStr: `${selectedMonth}-${dd}` });
    }
    return cells;
  }, [selectedMonth]);

  const handleExportExcel = () => {
    if (!data || data.rows.length === 0) {
      showToast("warning", "Tidak ada data", "Tabel monitoring kosong.");
      return;
    }
    const excelRows = data.rows.map((r) => ({
      No: r.no,
      "Group Leader": r.glName,
      "Employee ID": r.employeeId,
      Department: r.departmentName,
      Area: r.areaName,
      Shift: r.shiftName,
      Tanggal: r.reportDate,
      Status: r.status,
      "Jumlah Foto": r.photoCount,
      "Target Foto": normalizeTargetPhotosClient(r.targetPhotos, 1),
      "Waktu Upload": r.uploadedAt || "-",
    }));
    exportToExcel(
      `PRMS_Monitoring_${selectedDate}`,
      "Monitoring Harian",
      excelRows
    );
    showToast("success", "Export Excel Berhasil", "File .xlsx berhasil diunduh.");
  };

  const handleExportPdf = () => {
    if (!data || data.rows.length === 0) {
      showToast("warning", "Tidak ada data", "Tabel monitoring kosong.");
      return;
    }
    exportToPdf(
      `PRMS_Monitoring_${selectedDate}`,
      "Laporan Monitoring Upload Harian",
      `Tanggal: ${selectedDate}`,
      ["No", "Group Leader", "Department", "Area", "Shift", "Status", "Foto / Target", "Waktu Upload"],
      data.rows.map((r) => [
        r.no,
        r.glName,
        r.departmentName,
        r.areaName,
        r.shiftName,
        r.status,
        `${r.photoCount} / ${normalizeTargetPhotosClient(r.targetPhotos, 1)}`,
        r.uploadedAt || "-",
      ])
    );
    showToast("success", "Export PDF Berhasil", "File .pdf berhasil diunduh.");
  };

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="mes-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
            <Filter className="h-4 w-4 text-blue-400" />
            Filter Monitoring & Kalender
          </h2>
          <div className="flex flex-wrap gap-2">
            {(user.role === "ADMIN" || user.role === "MANAGEMENT") && (
              <button
                type="button"
                onClick={() => setZipOpen(true)}
                className="mes-btn-secondary py-2 text-xs"
              >
                <Archive className="h-3.5 w-3.5 text-blue-400" />
                Unduh ZIP
              </button>
            )}
            {user.role === "ADMIN" && (
              <SyncDriveButton
                onSynced={() => {
                  fetchMonitoring(true);
                  onDataChanged?.();
                }}
              />
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              className="mes-btn-emerald py-2 text-xs"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="mes-btn-primary py-2 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Export PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              Bulan & Tahun
            </label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                const m = e.target.value;
                setSelectedMonth(m);
                setSelectedDate(`${m}-01`);
              }}
              className="mes-input py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              Tanggal Laporan
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                if (e.target.value) {
                  setSelectedMonth(e.target.value.substring(0, 7));
                }
              }}
              className="mes-input py-2 text-xs"
            />
          </div>
          {user.role !== "GROUP LEADER" && (
            <>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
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
                <label className="mb-1 block text-[11px] text-slate-400">
                  Shift
                </label>
                <select
                  value={shiftId}
                  onChange={(e) => setShiftId(e.target.value)}
                  className="mes-input py-2 text-xs"
                >
                  <option value="">Semua Shift</option>
                  {masterData.shifts.map((s) => (
                    <option key={s.shiftId} value={s.shiftId}>
                      {s.shiftName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  Group Leader
                </label>
                <select
                  value={glId}
                  onChange={(e) => setGlId(e.target.value)}
                  className="mes-input py-2 text-xs"
                >
                  <option value="">Semua GL</option>
                  {masterData.groupLeaders.map((g) => (
                    <option key={g.glId} value={g.glId}>
                      {g.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              Status Upload
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="mes-input py-2 text-xs"
            >
              <option value="">Semua Status</option>
              <option value="DONE">Hijau (Sudah Upload)</option>
              <option value="PENDING">Merah (Belum Upload)</option>
              <option value="OFF">Libur / Off</option>
            </select>
          </div>
        </div>
      </div>

      {/* Calendar + Daily Monitoring Table */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Calendar View */}
        <div className="mes-card p-5">
          <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-white">
            <CalendarIcon className="h-4 w-4 text-blue-400" />
            Kalender Monitoring ({selectedMonth})
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Klik tanggal untuk melihat detail status upload hari tersebut
          </p>

          <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-400">
            <span>Min</span>
            <span>Sen</span>
            <span>Sel</span>
            <span>Rab</span>
            <span>Kam</span>
            <span>Jum</span>
            <span>Sab</span>
          </div>

          <div className="mt-2 grid grid-cols-7 gap-1.5">
            {calendarDays.map((cell, idx) => {
              if (!cell.day) {
                return <div key={`empty-${idx}`} className="h-12" />;
              }
              const info = data?.calendarSummary?.[cell.dateStr];
              const isSelected = cell.dateStr === selectedDate;
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  className={`flex h-12 flex-col items-center justify-center rounded-lg border text-xs transition ${
                    isSelected
                      ? "border-blue-400 bg-blue-600/30 font-bold text-white ring-1 ring-blue-400"
                      : info?.isHoliday
                      ? "border-slate-700 bg-slate-800/50 text-slate-500"
                      : "border-industrial-border bg-industrial-surface/80 text-slate-200 hover:border-blue-500/50"
                  }`}
                >
                  <span>{cell.day}</span>
                  {info && !info.isHoliday && info.uploadedCount > 0 && (
                    <span className="mt-0.5 rounded bg-emerald-500/20 px-1 text-[9px] text-emerald-300">
                      {info.uploadedCount}/{info.totalGLs}
                    </span>
                  )}
                  {info?.isHoliday && (
                    <span className="mt-0.5 text-[9px] text-amber-400">Libur</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Daily Table */}
        <div className="mes-card p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Tabel Monitoring Harian — {selectedDate}
              </h3>
              <p className="text-xs text-slate-400">
                Data aktual langsung dari Data Base & Drive
              </p>
            </div>
            {loading && <Loader2 className="h-5 w-5 animate-spin text-blue-400" />}
          </div>

          <div className="mes-table-wrap">
            <table className="mes-table">
              <thead>
                <tr>
                  <th>No</th>
                  <th>Group Leader</th>
                  <th>Area</th>
                  <th>Shift</th>
                  <th>Status</th>
                  <th>Foto / Target</th>
                  <th>Waktu Upload</th>
                  <th className="text-right">Detail</th>
                </tr>
              </thead>
              <tbody>
                {!data || data.rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      Tidak ada data yang cocok dengan filter.
                    </td>
                  </tr>
                ) : (
                  data.rows.map((row) => (
                    <tr key={row.glId}>
                      <td className="text-slate-400">{row.no}</td>
                      <td>
                        <div className="font-semibold text-white">{row.glName}</div>
                        <div className="text-[11px] text-slate-400">
                          {normalizeNikClient(row.employeeId)}
                        </div>
                      </td>
                      <td>{row.areaName}</td>
                      <td>
                        <ShiftBadge
                          shiftCode={row.shiftCode}
                          shiftName={row.shiftName}
                        />
                      </td>
                      <td>
                        <StatusBadge status={row.status} />
                      </td>
                      <td>
                        <PhotoTargetCount
                          photoCount={row.photoCount}
                          targetPhotos={row.targetPhotos}
                        />
                      </td>
                      <td className="whitespace-nowrap text-xs">
                        {row.uploadedAt || "-"}
                      </td>
                      <td className="text-right">
                        {row.reportIds.length > 0 ? (
                          <div className="flex flex-wrap justify-end gap-1">
                            {row.reportIds.map((rid) => (
                              <button
                                key={rid}
                                type="button"
                                onClick={() => onOpenReportDetail(rid)}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-500/40 bg-blue-500/15 px-2.5 py-1 text-[11px] font-medium text-blue-300 hover:bg-blue-600 hover:text-white"
                              >
                                <Eye className="h-3 w-3" />
                                View Detail
                              </button>
                            ))}
                          </div>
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

      <DownloadZipModal
        open={zipOpen}
        onClose={() => setZipOpen(false)}
        groupLeaders={masterData.groupLeaders}
        defaultDate={selectedDate}
        defaultGlId={glId}
      />
    </div>
  );
}
