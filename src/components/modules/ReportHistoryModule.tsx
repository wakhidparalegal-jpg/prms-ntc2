"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  Search,
} from "lucide-react";
import { gasFetch } from "@/lib/client-cache";
import { exportToExcel, exportToPdf } from "@/lib/export-utils";
import { StatusBadge, normalizeNikClient } from "@/components/ui/Badge";
import { DownloadZipModal } from "@/components/DownloadZipModal";
import { SyncDriveButton } from "@/components/SyncDriveButton";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  MasterDataResponse,
  ReportHistoryResponse,
  SessionUser,
} from "@/types/prms";

export function ReportHistoryModule({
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
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [areaId, setAreaId] = useState("");
  const [page, setPage] = useState(1);
  const [zipOpen, setZipOpen] = useState(false);

  const [data, setData] = useState<ReportHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadHistory = useCallback(
    async (force = false) => {
      setLoading(true);
      try {
        const res = await gasFetch<ReportHistoryResponse>(
          "getReportHistory",
          {
            search,
            date: dateFilter,
            month: monthFilter,
            year: yearFilter,
            shiftId,
            areaId,
            page,
            limit: 12,
          },
          {
            cacheKey: `history:${user.userId}:${search}:${dateFilter}:${monthFilter}:${yearFilter}:${shiftId}:${areaId}:${page}`,
            forceRefresh: force,
          }
        );
        setData(res);
      } catch (err) {
        showToast(
          "error",
          "Gagal memuat Report History",
          err instanceof Error ? err.message : "Error"
        );
      } finally {
        setLoading(false);
      }
    },
    [
      search,
      dateFilter,
      monthFilter,
      yearFilter,
      shiftId,
      areaId,
      page,
      user.userId,
      showToast,
    ]
  );

  useEffect(() => {
    loadHistory(refreshToken > 0);
  }, [loadHistory, refreshToken]);

  const handleExportExcel = () => {
    if (!data || data.items.length === 0) return;
    exportToExcel(
      `PRMS_Report_History_Page_${data.page}`,
      "Report History",
      data.items.map((r) => ({
        "Report ID": r.reportId,
        Tanggal: r.reportDate,
        "Group Leader": r.glName,
        Area: r.areaName,
        Shift: r.shiftName,
        Kategori: r.category,
        Status: r.status,
        "Jumlah Foto": r.photoCount,
        "Waktu Upload": r.uploadedAt,
        Keterangan: r.description,
      }))
    );
    showToast("success", "Export Excel Berhasil", "Arsip laporan diunduh.");
  };

  const handleExportPdf = () => {
    if (!data || data.items.length === 0) return;
    exportToPdf(
      `PRMS_Report_History_Page_${data.page}`,
      "Arsip Laporan Produksi (Report History)",
      `Total Data Terfilter: ${data.total}`,
      ["Report ID", "Tanggal", "GL", "Area", "Shift", "Kategori", "Status", "Foto", "Waktu Upload"],
      data.items.map((r) => [
        r.reportId,
        r.reportDate,
        r.glName,
        r.areaName,
        r.shiftName,
        r.category,
        r.status,
        r.photoCount,
        r.uploadedAt,
      ])
    );
    showToast("success", "Export PDF Berhasil", "Arsip PDF diunduh.");
  };

  return (
    <div className="space-y-6">
      {/* Search & Filter Panel (Backend-Filtered) */}
      <div className="mes-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama GL, Report ID, atau keterangan..."
              className="mes-input py-2 pl-9 text-xs"
            />
          </div>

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
                  loadHistory(true);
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

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              Tanggal Spesifik
            </label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setPage(1);
              }}
              className="mes-input py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              Bulan
            </label>
            <select
              value={monthFilter}
              onChange={(e) => {
                setMonthFilter(e.target.value);
                setPage(1);
              }}
              className="mes-input py-2 text-xs"
            >
              <option value="">Semua Bulan</option>
              {[
                "01",
                "02",
                "03",
                "04",
                "05",
                "06",
                "07",
                "08",
                "09",
                "10",
                "11",
                "12",
              ].map((m) => (
                <option key={m} value={m}>
                  Bulan {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Tahun</label>
            <input
              type="number"
              placeholder="2026"
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setPage(1);
              }}
              className="mes-input py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Shift</label>
            <select
              value={shiftId}
              onChange={(e) => {
                setShiftId(e.target.value);
                setPage(1);
              }}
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
              Area Produksi
            </label>
            <select
              value={areaId}
              onChange={(e) => {
                setAreaId(e.target.value);
                setPage(1);
              }}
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
        </div>
      </div>

      {/* Results */}
      <div className="mes-card p-5">
        {loading && !data ? (
          <div className="flex justify-center py-14">
            <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
          </div>
        ) : !data || data.items.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-400">
            Belum ada arsip laporan yang sesuai dengan pencarian/filter.
          </p>
        ) : (
          <>
            <div className="mes-table-wrap">
              <table className="mes-table">
                <thead>
                  <tr>
                    <th>Report ID & Tanggal</th>
                    <th>Group Leader</th>
                    <th>Area / Shift</th>
                    <th>Kategori</th>
                    <th>Status</th>
                    <th>Preview Foto</th>
                    <th className="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.reportId}>
                      <td>
                        <div className="font-semibold text-blue-400">
                          {item.reportId}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.reportDate} • {item.uploadedAt.substring(11, 16)}
                        </div>
                      </td>
                      <td>
                        <div className="font-semibold text-white">
                          {item.glName}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {normalizeNikClient(item.employeeId)}
                        </div>
                      </td>
                      <td>
                        <div>{item.areaName}</div>
                        <div className="text-[11px] text-slate-400">
                          {item.shiftName}
                        </div>
                      </td>
                      <td>{item.category}</td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          {item.images.slice(0, 3).map((img) => (
                            <img
                              key={img.imageId}
                              src={`/api/image/${encodeURIComponent(img.driveFileId)}`}
                              alt={img.fileName}
                              onClick={() => onOpenReportDetail(item.reportId)}
                              className="h-10 w-10 cursor-pointer rounded-lg border border-industrial-border object-cover hover:border-blue-400"
                            />
                          ))}
                          {item.photoCount > 3 && (
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                              +{item.photoCount - 3}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenReportDetail(item.reportId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-500/40 bg-blue-500/15 px-2.5 py-1.5 text-xs font-medium text-blue-300 hover:bg-blue-600 hover:text-white"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Detail
                          </button>
                          {item.images[0] && (
                            <a
                              href={`/api/image/${encodeURIComponent(
                                item.images[0].driveFileId
                              )}?download=1`}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-600 hover:text-white"
                              title="Download foto pertama"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
              <span>
                Menampilkan halaman {data.page} dari {data.totalPages} (Total{" "}
                {data.total} laporan)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="mes-btn-secondary px-3 py-1.5 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={data.page >= data.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="mes-btn-secondary px-3 py-1.5 text-xs"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <DownloadZipModal
        open={zipOpen}
        onClose={() => setZipOpen(false)}
        groupLeaders={masterData.groupLeaders}
        defaultDate={dateFilter || masterData.today}
      />
    </div>
  );
}
