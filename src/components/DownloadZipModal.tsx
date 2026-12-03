"use client";

import React, { useEffect, useState } from "react";
import { Archive, Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { normalizeNikClient } from "@/components/ui/Badge";
import { gasFetch } from "@/lib/client-cache";
import { useToast } from "@/components/ui/ToastProvider";
import type { DownloadZipResponse, GroupLeader } from "@/types/prms";

export function DownloadZipModal({
  open,
  onClose,
  groupLeaders,
  defaultDate,
  defaultGlId = "",
}: {
  open: boolean;
  onClose: () => void;
  groupLeaders: GroupLeader[];
  defaultDate: string;
  defaultGlId?: string;
}) {
  const { showToast } = useToast();
  const activeGLs = groupLeaders.filter((g) => g.isActive);

  const [mode, setMode] = useState<"gl_all" | "gl_date">("gl_all");
  const [glId, setGlId] = useState(defaultGlId || activeGLs[0]?.glId || "");
  const [month, setMonth] = useState("");
  const [reportDate, setReportDate] = useState(defaultDate);
  const [submitting, setSubmitting] = useState(false);
  const [resultInfo, setResultInfo] = useState<{
    fileName: string;
    totalFiles: number;
    mbStr: string;
    downloadUrl?: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setGlId((prev) => defaultGlId || prev || activeGLs[0]?.glId || "");
      setReportDate(defaultDate);
      setResultInfo(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultGlId, defaultDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!glId) {
      showToast("warning", "Pilih Group Leader", "Silakan pilih Group Leader terlebih dahulu.");
      return;
    }
    setSubmitting(true);
    setResultInfo(null);
    try {
      const res = await gasFetch<DownloadZipResponse>("downloadGlUploadsZip", {
        mode,
        glId,
        reportDate,
        month,
      });
      const mbStr = `${(res.totalBytes / (1024 * 1024)).toFixed(2)} MB`;

      if (res.delivery === "base64" && res.base64) {
        const binStr = atob(res.base64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) {
          bytes[i] = binStr.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: "application/zip" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = res.fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 10000);

        setResultInfo({
          fileName: res.fileName,
          totalFiles: res.totalFiles,
          mbStr,
        });
        showToast("success", "Unduh ZIP Berhasil", `${res.totalFiles} foto dikemas ke ${res.fileName}`);
      } else if (res.downloadUrl) {
        setResultInfo({
          fileName: res.fileName,
          totalFiles: res.totalFiles,
          mbStr,
          downloadUrl: res.downloadUrl,
        });
        window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
        showToast("info", "Siap Diunduh via Drive", "Klik tautan unduhan yang tersedia.");
      }
    } catch (err) {
      showToast(
        "error",
        "Gagal Mengunduh ZIP",
        err instanceof Error ? err.message : "Terjadi kesalahan saat mengemas ZIP."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Unduh Hasil Upload Group Leader"
      subtitle="Departemen Welding Plant 2 • Format Arsip .zip"
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-slate-300">
          Pilih mode pengunduhan arsip foto (.zip) untuk dipindahkan ke PC kantor. Struktur
          folder tanggal di dalam ZIP tetap terjaga rapi.
        </p>

        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-300">
            Pilih Mode Unduh *
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-industrial-border bg-industrial-surface p-3 text-xs text-white">
              <input
                type="radio"
                name="zip-mode"
                value="gl_all"
                checked={mode === "gl_all"}
                onChange={() => setMode("gl_all")}
              />
              <span>
                <strong>Unduh GL</strong> (Semua / Per Bulan)
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-industrial-border bg-industrial-surface p-3 text-xs text-white">
              <input
                type="radio"
                name="zip-mode"
                value="gl_date"
                checked={mode === "gl_date"}
                onChange={() => setMode("gl_date")}
              />
              <span>
                <strong>Unduh GL Berdasarkan Tanggal</strong>
              </span>
            </label>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs text-slate-300">
            Group Leader Welding Plant 2 *
          </label>
          <select
            value={glId}
            onChange={(e) => setGlId(e.target.value)}
            className="mes-input text-xs"
            required
          >
            {activeGLs.length === 0 ? (
              <option value="">Belum ada Group Leader aktif</option>
            ) : (
              activeGLs.map((g) => (
                <option key={g.glId} value={g.glId}>
                  {g.fullName} ({normalizeNikClient(g.employeeId)})
                </option>
              ))
            )}
          </select>
        </div>

        {mode === "gl_all" ? (
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              Filter Bulan (Opsional — kosongkan untuk unduh semua)
            </label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="mes-input text-xs"
            />
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              Tanggal Laporan Spesifik *
            </label>
            <input
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="mes-input text-xs"
              required
            />
          </div>
        )}

        {resultInfo && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
            {resultInfo.downloadUrl ? (
              <>
                <p>
                  <strong>
                    File ZIP Besar ({resultInfo.totalFiles} foto, {resultInfo.mbStr}):
                  </strong>
                </p>
                <a
                  href={resultInfo.downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mes-btn-primary mt-2 inline-flex py-1.5 text-xs"
                >
                  Klik di sini untuk Unduh {resultInfo.fileName}
                </a>
              </>
            ) : (
              <p>
                <strong>Berhasil!</strong> File <code>{resultInfo.fileName}</code> (
                {resultInfo.totalFiles} foto, {resultInfo.mbStr}) sudah diunduh ke folder
                Downloads PC Anda.
              </p>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-industrial-border pt-4">
          <button type="button" onClick={onClose} className="mes-btn-secondary py-2 text-xs">
            Tutup
          </button>
          <button
            type="submit"
            disabled={submitting || activeGLs.length === 0}
            className="mes-btn-emerald py-2 text-xs"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Archive className="h-3.5 w-3.5" />
            )}
            {submitting ? "Mengemas foto ke ZIP..." : "Unduh ZIP Sekarang"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
