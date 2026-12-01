"use client";

import React, { useEffect, useState } from "react";
import {
  Calendar,
  Clock,
  Download,
  ExternalLink,
  FolderTree,
  Loader2,
  Maximize2,
  Trash2,
  User,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/Badge";
import { gasFetch, invalidateCache } from "@/lib/client-cache";
import { useToast } from "@/components/ui/ToastProvider";
import type { ReportImage, ReportStatus, UserRole } from "@/types/prms";

interface ReportDetailPayload {
  reportId: string;
  glId: string;
  glName: string;
  glCode: string;
  employeeId: string;
  departmentName: string;
  areaName: string;
  shiftName: string;
  reportDate: string;
  category: string;
  description: string;
  status: ReportStatus;
  photoCount: number;
  createdAt: string;
  uploadedAt: string;
}

export function ReportDetailModal({
  reportId,
  userRole,
  onClose,
  onDeleted,
}: {
  reportId: string | null;
  userRole: UserRole;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const { showToast, confirmAction } = useToast();
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [detail, setDetail] = useState<ReportDetailPayload | null>(null);
  const [images, setImages] = useState<ReportImage[]>([]);
  const [zoomImage, setZoomImage] = useState<ReportImage | null>(null);

  useEffect(() => {
    if (!reportId) {
      setDetail(null);
      setImages([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    gasFetch<{ report: ReportDetailPayload; images: ReportImage[] }>(
      "getReportDetail",
      { reportId }
    )
      .then((res) => {
        if (!cancelled) {
          setDetail(res.report);
          setImages(res.images || []);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          showToast(
            "error",
            "Gagal memuat detail",
            err instanceof Error ? err.message : "Error tidak diketahui"
          );
          onClose();
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reportId, showToast, onClose]);

  const handleDelete = async () => {
    if (!detail) return;
    const confirmed = await confirmAction({
      title: "Hapus Laporan Produksi?",
      message: `Laporan ${detail.reportId} (${detail.glName} - ${detail.reportDate}) dan ${images.length} foto di Google Drive akan dihapus.`,
      confirmText: "Ya, Hapus Permanen",
      danger: true,
    });
    if (!confirmed) return;

    setDeleting(true);
    try {
      await gasFetch("deleteReport", { reportId: detail.reportId });
      invalidateCache(["dashboard", "monitoring", "history", "analytics"]);
      showToast("success", "Laporan Dihapus", `${detail.reportId} berhasil dihapus.`);
      onClose();
      onDeleted?.();
    } catch (err) {
      showToast(
        "error",
        "Gagal Menghapus",
        err instanceof Error ? err.message : "Operasi gagal"
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Modal
        open={Boolean(reportId)}
        onClose={onClose}
        title={detail ? `Detail Laporan ${detail.reportId}` : "Memuat Detail Laporan..."}
        subtitle={
          detail
            ? `${detail.glName} (${detail.employeeId}) • ${detail.areaName} • ${detail.shiftName}`
            : undefined
        }
        maxWidthClass="max-w-4xl"
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center py-14 text-slate-400">
            <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
            <p className="mt-3 text-sm">Mengambil metadata & foto dari cloud storage...</p>
          </div>
        ) : detail ? (
          <div className="space-y-5">
            {/* Metadata Grid */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-industrial-border bg-industrial-surface/80 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">
                  Group Leader
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-white">
                  <User className="h-3.5 w-3.5 text-blue-400" />
                  {detail.glName}
                </p>
                <p className="text-xs text-slate-400">{detail.glCode}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">
                  Tanggal & Shift
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-white">
                  <Calendar className="h-3.5 w-3.5 text-blue-400" />
                  {detail.reportDate}
                </p>
                <p className="text-xs text-slate-400">
                  {detail.shiftName} • {detail.areaName}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">
                  Kategori & Status
                </p>
                <p className="mt-1 text-sm font-semibold text-white">
                  {detail.category}
                </p>
                <div className="mt-1">
                  <StatusBadge status={detail.status} />
                </div>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">
                  Waktu Upload
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-white">
                  <Clock className="h-3.5 w-3.5 text-emerald-400" />
                  {detail.uploadedAt || "-"}
                </p>
                <p className="text-xs text-slate-400">{images.length} Foto Tersimpan</p>
              </div>
            </div>

            {/* Description */}
            <div className="rounded-xl border border-industrial-border bg-industrial-surface/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Keterangan Aktivitas Produksi
              </p>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                {detail.description}
              </p>
            </div>

            {/* Gallery */}
            <div>
              <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                <FolderTree className="h-4 w-4 text-blue-400" />
                Dokumentasi Foto ({images.length})
              </h4>

              {images.length === 0 ? (
                <div className="rounded-xl border border-dashed border-industrial-border p-8 text-center text-sm text-slate-400">
                  Belum ada file foto yang terlampir pada laporan ini.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {images.map((img) => {
                    const src = `/api/image/${encodeURIComponent(img.driveFileId)}`;
                    const dlSrc = `${src}?download=1`;
                    return (
                      <div
                        key={img.imageId}
                        className="group overflow-hidden rounded-xl border border-industrial-border bg-industrial-surface"
                      >
                        <div className="relative aspect-video overflow-hidden bg-slate-950">
                          <img
                            src={src}
                            alt={img.fileName}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <button
                            type="button"
                            onClick={() => setZoomImage(img)}
                            className="absolute right-2 top-2 rounded-lg bg-black/70 p-1.5 text-white opacity-90 transition hover:bg-blue-600"
                            title="Perbesar foto"
                          >
                            <Maximize2 className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="p-3">
                          <p className="truncate text-xs font-semibold text-white">
                            {img.fileName}
                          </p>
                          <p
                            className="mt-0.5 truncate text-[11px] text-slate-400"
                            title={img.storagePath}
                          >
                            {img.storagePath}
                          </p>
                          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                            <span>{(img.fileSize / 1024).toFixed(0)} KB</span>
                            <div className="flex items-center gap-2">
                              <a
                                href={src}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Buka
                              </a>
                              <a
                                href={dlSrc}
                                className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Unduh
                              </a>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer Action */}
            {userRole === "ADMIN" && (
              <div className="flex justify-end border-t border-industrial-border pt-4">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="mes-btn-danger"
                >
                  {deleting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Hapus Laporan
                </button>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Lightbox Zoom */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
          onClick={() => setZoomImage(null)}
        >
          <div
            className="max-h-[92vh] max-w-5xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={`/api/image/${encodeURIComponent(zoomImage.driveFileId)}`}
              alt={zoomImage.fileName}
              className="max-h-[78vh] w-auto rounded-xl object-contain"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-slate-300">
              <span>{zoomImage.storagePath}</span>
              <div className="flex gap-2">
                <a
                  href={`/api/image/${encodeURIComponent(zoomImage.driveFileId)}?download=1`}
                  className="mes-btn-emerald py-1.5 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setZoomImage(null)}
                  className="mes-btn-secondary py-1.5 text-xs"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
