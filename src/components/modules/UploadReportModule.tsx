"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FolderOpen,
  ImagePlus,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { gasFetch, invalidateCache } from "@/lib/client-cache";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  MasterDataResponse,
  ReportCategory,
  SessionUser,
} from "@/types/prms";

const MAX_FILE_BYTES = 1 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const CATEGORIES: ReportCategory[] = [
  "Progress Produksi",
  "Safety/5S",
  "Quality/Problem",
];

interface QueuedPhoto {
  id: string;
  file: File;
  previewUrl: string;
  status: "queued" | "uploading" | "done" | "error";
  errorMsg?: string;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function compressImageToMaxBytes(
  file: File,
  maxBytes: number
): Promise<{ file: File; compressed: boolean; originalSize: number }> {
  if (file.size <= maxBytes) {
    return Promise.resolve({ file, compressed: false, originalSize: file.size });
  }
  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        URL.revokeObjectURL(objUrl);
        const origW = img.naturalWidth || img.width;
        const origH = img.naturalHeight || img.height;
        if (!origW || !origH) {
          reject(new Error(`Dimensi gambar tidak valid: ${file.name}`));
          return;
        }
        const outMime =
          file.type.toLowerCase() === "image/webp" ? "image/webp" : "image/jpeg";
        const outExt = outMime === "image/webp" ? ".webp" : ".jpg";
        const outName = file.name.replace(/\.[^.]+$/, "") + outExt;

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas tidak tersedia untuk kompresi gambar."));
          return;
        }
        const baseScale = Math.min(1, 1920 / Math.max(origW, origH));
        const attempts = [
          { scale: baseScale, q: 0.85 },
          { scale: baseScale, q: 0.72 },
          { scale: baseScale, q: 0.58 },
          { scale: baseScale * 0.75, q: 0.65 },
          { scale: baseScale * 0.55, q: 0.6 },
          { scale: baseScale * 0.4, q: 0.5 },
        ];

        const encode = (scale: number, quality: number) =>
          new Promise<Blob | null>((resBlob) => {
            const w = Math.max(1, Math.round(origW * scale));
            const h = Math.max(1, Math.round(origH * scale));
            canvas.width = w;
            canvas.height = h;
            ctx.clearRect(0, 0, w, h);
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            canvas.toBlob((blob) => resBlob(blob), outMime, quality);
          });

        (async () => {
          for (const attempt of attempts) {
            const blob = await encode(attempt.scale, attempt.q);
            if (blob && blob.size <= maxBytes) {
              resolve({
                file: new File([blob], outName, {
                  type: outMime,
                  lastModified: Date.now(),
                }),
                compressed: true,
                originalSize: file.size,
              });
              return;
            }
          }
          reject(
            new Error(`${file.name} tetap melebihi batas 1 MB setelah dikompresi.`)
          );
        })().catch(reject);
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error(`Gagal membaca file ${file.name}`));
    };
    img.src = objUrl;
  });
}

export function UploadReportModule({
  user,
  masterData,
  onUploadComplete,
}: {
  user: SessionUser;
  masterData: MasterDataResponse;
  onUploadComplete: () => void;
}) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);

  const activeGLs = masterData.groupLeaders.filter((g) => g.isActive);
  const defaultGL =
    activeGLs.find((g) => g.glId === user.glId) || activeGLs[0] || null;

  const [reportDate, setReportDate] = useState(masterData.today);
  const [glId, setGlId] = useState(defaultGL?.glId || "");
  const [departmentId, setDepartmentId] = useState(
    defaultGL?.departmentId || masterData.departments[0]?.departmentId || ""
  );
  const [areaId, setAreaId] = useState(
    defaultGL?.areaId || masterData.areas[0]?.areaId || ""
  );
  const [shiftId, setShiftId] = useState(
    defaultGL?.shiftId || masterData.shifts[0]?.shiftId || ""
  );
  const [category, setCategory] = useState<ReportCategory>("Progress Produksi");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<QueuedPhoto[]>([]);
  const [dragActive, setDragActive] = useState(false);

  const [existingBanner, setExistingBanner] = useState<{
    exists: boolean;
    reportId?: string;
    photoCount?: number;
  }>({ exists: false });

  const [submitting, setSubmitting] = useState(false);
  const [progressInfo, setProgressInfo] = useState({
    current: 0,
    total: 0,
    label: "",
  });

  // Sync Dept/Area/Shift otomatis saat GL berubah
  useEffect(() => {
    const selectedGL = activeGLs.find((g) => g.glId === glId);
    if (selectedGL) {
      setDepartmentId(selectedGL.departmentId);
      setAreaId(selectedGL.areaId);
      setShiftId(selectedGL.shiftId);
    }
  }, [glId, activeGLs]);

  // Cek duplikasi laporan di backend secara real-time saat kunci berubah
  useEffect(() => {
    if (!glId || !reportDate || !shiftId || !category) return;
    let cancelled = false;
    gasFetch<{
      exists: boolean;
      report?: { reportId: string; photoCount: number };
    }>("checkExistingReport", { glId, reportDate, shiftId, category })
      .then((res) => {
        if (!cancelled) {
          setExistingBanner({
            exists: res.exists,
            reportId: res.report?.reportId,
            photoCount: res.report?.photoCount,
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [glId, reportDate, shiftId, category]);

  // Bersihkan ObjectURL saat unmount
  useEffect(() => {
    return () => {
      photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addFiles = async (fileList: FileList | null) => {
    if (!fileList) return;
    const validPhotos: QueuedPhoto[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      if (!ALLOWED_TYPES.has(f.type.toLowerCase())) {
        showToast(
          "warning",
          "Format Tidak Didukung",
          `${f.name} ditolak. Gunakan JPG, JPEG, PNG, atau WEBP.`
        );
        continue;
      }
      try {
        const res = await compressImageToMaxBytes(f, MAX_FILE_BYTES);
        if (res.compressed) {
          showToast(
            "info",
            "Foto Dikompresi <= 1 MB",
            `${res.file.name} (${(res.originalSize / (1024 * 1024)).toFixed(2)} MB -> ${Math.round(res.file.size / 1024)} KB)`
          );
        }
        validPhotos.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file: res.file,
          previewUrl: URL.createObjectURL(res.file),
          status: "queued",
        });
      } catch (err) {
        showToast(
          "warning",
          "Ukuran File Terlalu Besar",
          err instanceof Error ? err.message : `${f.name} melebihi batas maksimal 1 MB.`
        );
      }
    }
    if (validPhotos.length > 0) {
      setPhotos((prev) => [...prev, ...validPhotos]);
    }
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const triggerReplacePhoto = (id: string) => {
    setReplacingId(id);
    replaceInputRef.current?.click();
  };

  const handleReplaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const targetId = replacingId;
    setReplacingId(null);
    if (!file || !targetId) return;

    if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
      showToast("warning", "Format Tidak Didukung", "Gunakan JPG/PNG/WEBP.");
      return;
    }

    try {
      const res = await compressImageToMaxBytes(file, MAX_FILE_BYTES);
      if (res.compressed) {
        showToast(
          "info",
          "Foto Dikompresi <= 1 MB",
          `${res.file.name} (${(res.originalSize / (1024 * 1024)).toFixed(2)} MB -> ${Math.round(res.file.size / 1024)} KB)`
        );
      }
      setPhotos((prev) =>
        prev.map((p) => {
          if (p.id !== targetId) return p;
          URL.revokeObjectURL(p.previewUrl);
          return {
            ...p,
            file: res.file,
            previewUrl: URL.createObjectURL(res.file),
            status: "queued",
            errorMsg: undefined,
          };
        })
      );
    } catch (err) {
      showToast(
        "warning",
        "File Melebihi 1 MB",
        err instanceof Error ? err.message : "Pilih foto maksimal 1 MB."
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!reportDate || !glId || !departmentId || !areaId || !shiftId || !description.trim()) {
      showToast("error", "Form Belum Lengkap", "Seluruh kolom wajib harus diisi.");
      return;
    }
    if (photos.length === 0) {
      showToast("error", "Foto Belum Dipilih", "Unggah minimal 1 foto laporan.");
      return;
    }

    setSubmitting(true);
    setProgressInfo({
      current: 0,
      total: photos.length,
      label: "Menyiapkan header laporan di database...",
    });

    try {
      const reportRes = await gasFetch<{
        reportId: string;
        isFollowUp: boolean;
        status: string;
      }>("createOrAppendReport", {
        glId,
        departmentId,
        areaId,
        shiftId,
        reportDate,
        category,
        description: description.trim(),
      });

      const reportId = reportRes.reportId;
      let successCount = 0;

      for (let i = 0; i < photos.length; i++) {
        const item = photos[i];
        setProgressInfo({
          current: i,
          total: photos.length,
          label: `Mengunggah foto ${i + 1} dari ${photos.length} (${item.file.name}) ke Google Drive...`,
        });

        setPhotos((prev) =>
          prev.map((p) =>
            p.id === item.id ? { ...p, status: "uploading" } : p
          )
        );

        try {
          const base64Data = await fileToBase64(item.file);
          await gasFetch("uploadReportImage", {
            reportId,
            glId,
            reportDate,
            base64Data,
            mimeType: item.file.type || "image/jpeg",
            originalName: item.file.name,
          });

          successCount++;
          setPhotos((prev) =>
            prev.map((p) => (p.id === item.id ? { ...p, status: "done" } : p))
          );
        } catch (imgErr) {
          setPhotos((prev) =>
            prev.map((p) =>
              p.id === item.id
                ? {
                    ...p,
                    status: "error",
                    errorMsg:
                      imgErr instanceof Error ? imgErr.message : "Gagal upload",
                  }
                : p
            )
          );
        }
      }

      setProgressInfo({
        current: photos.length,
        total: photos.length,
        label: "Menyelesaikan sinkronisasi...",
      });

      invalidateCache(["dashboard", "monitoring", "history", "analytics"]);

      if (successCount === photos.length) {
        showToast(
          "success",
          reportRes.isFollowUp
            ? "Foto Susulan Tersimpan"
            : "Laporan Berhasil Diunggah",
          `${successCount} foto tersimpan untuk laporan ${reportId} (Status: ${reportRes.status}).`
        );
        photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
        setPhotos([]);
        setDescription("");
        onUploadComplete();
      } else {
        showToast(
          "warning",
          "Sebagian Foto Gagal",
          `${successCount} dari ${photos.length} foto berhasil diunggah.`
        );
      }
    } catch (err) {
      showToast(
        "error",
        "Gagal Mengunggah Laporan",
        err instanceof Error ? err.message : "Terjadi kesalahan saat upload"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectedGLObj = activeGLs.find((g) => g.glId === glId);
  const filteredAreas = masterData.areas.filter(
    (a) => a.isActive && (!departmentId || a.departmentId === departmentId)
  );
  const pct =
    progressInfo.total > 0
      ? Math.round((progressInfo.current / progressInfo.total) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {existingBanner.exists && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div>
            <p className="font-semibold text-amber-300">
              Pencegahan Duplikasi Aktif — Mode Foto Susulan
            </p>
            <p className="mt-0.5">
              Laporan untuk tanggal, shift, dan kategori ini sudah tercatat (ID:{" "}
              <strong>{existingBanner.reportId}</strong>,{" "}
              {existingBanner.photoCount} foto). Foto yang Anda kirim akan
              otomatis ditambahkan sebagai <strong>foto susulan</strong> di
              folder tanggal yang sama.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mes-card space-y-6 p-5 sm:p-7">
        <div className="border-b border-industrial-border pb-4">
          <h2 className="font-display text-lg font-semibold text-white">
            Formulir Upload Foto Aktivitas Produksi
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Foto disimpan langsung ke Google Drive dalam struktur folder{" "}
            <code className="text-blue-400">
              PRODUCTION_REPORTS/{selectedGLObj?.glCode || "GL_XXX"}/TAHUN/BULAN/TANGGAL/
            </code>
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300">
              Tanggal Laporan *
            </label>
            <input
              type="date"
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="mes-input"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300">
              Nama Group Leader *
            </label>
            <select
              value={glId}
              onChange={(e) => setGlId(e.target.value)}
              disabled={user.role === "GROUP LEADER"}
              className="mes-input"
              required
            >
              {activeGLs.map((g) => (
                <option key={g.glId} value={g.glId}>
                  {g.fullName} ({g.employeeId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300">
              Department *
            </label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              disabled={user.role === "GROUP LEADER"}
              className="mes-input"
              required
            >
              {masterData.departments
                .filter((d) => d.isActive)
                .map((d) => (
                  <option key={d.departmentId} value={d.departmentId}>
                    {d.name} ({d.code})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300">
              Production Area *
            </label>
            <select
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              disabled={user.role === "GROUP LEADER"}
              className="mes-input"
              required
            >
              {filteredAreas.map((a) => (
                <option key={a.areaId} value={a.areaId}>
                  {a.name} ({a.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300">
              Shift *
            </label>
            <select
              value={shiftId}
              onChange={(e) => setShiftId(e.target.value)}
              className="mes-input"
              required
            >
              {masterData.shifts
                .filter((s) => s.isActive)
                .map((s) => (
                  <option key={s.shiftId} value={s.shiftId}>
                    {s.shiftName} ({s.startTime} - {s.endTime} | Batas:{" "}
                    {s.deadlineTime})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300">
              Kategori Laporan *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ReportCategory)}
              className="mes-input"
              required
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Dropzone */}
        <div>
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300">
            Upload Foto / Gambar (Multiple, Maks 1 MB/Foto, JPG/PNG/WEBP) *
          </label>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              addFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
              dragActive
                ? "border-blue-400 bg-blue-500/10"
                : "border-industrial-border bg-industrial-surface/60 hover:border-blue-500/60"
            }`}
          >
            <div className="rounded-2xl bg-blue-600/15 p-3.5 text-blue-400">
              <ImagePlus className="h-7 w-7" />
            </div>
            <p className="mt-3 text-sm font-semibold text-white">
              Klik untuk memilih foto atau drag & drop ke area ini
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Mendukung JPG, JPEG, PNG, WEBP (otomatis dikompresi maksimal 1 MB per file)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <input
              ref={replaceInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleReplaceFile}
            />
          </div>

          {/* Preview Grid */}
          {photos.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {photos.map((p, idx) => (
                <div
                  key={p.id}
                  className="overflow-hidden rounded-xl border border-industrial-border bg-industrial-surface"
                >
                  <div className="relative aspect-square bg-slate-950">
                    <img
                      src={p.previewUrl}
                      alt={p.file.name}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      #{idx + 1}
                    </span>
                    {p.status === "done" && (
                      <div className="absolute inset-0 flex items-center justify-center bg-emerald-950/60">
                        <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                      </div>
                    )}
                    {p.status === "uploading" && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                        <Loader2 className="h-7 w-7 animate-spin text-blue-400" />
                      </div>
                    )}
                  </div>
                  <div className="p-2.5">
                    <p className="truncate text-[11px] font-medium text-white">
                      {p.file.name}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {(p.file.size / 1024).toFixed(0)} KB
                    </p>
                    {!submitting && (
                      <div className="mt-2 flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => triggerReplacePhoto(p.id)}
                          className="flex flex-1 items-center justify-center gap-1 rounded border border-industrial-border bg-industrial-elevated py-1 text-[10px] text-slate-200 hover:border-blue-500"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Ganti
                        </button>
                        <button
                          type="button"
                          onClick={() => removePhoto(p.id)}
                          className="flex items-center justify-center rounded border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] text-red-300 hover:bg-red-600 hover:text-white"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Description */}
        <div>
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300">
            Keterangan / Description *
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jelaskan kondisi line produksi, target output, isu safety/5S, atau temuan kualitas..."
            className="mes-input"
            required
          />
        </div>

        {/* Upload Progress Bar */}
        {submitting && (
          <div className="rounded-xl border border-blue-500/40 bg-blue-950/25 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-blue-200">
                {progressInfo.label}
              </span>
              <span className="font-bold text-blue-400">{pct}%</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-500 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-industrial-border pt-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <FolderOpen className="h-4 w-4 text-blue-400" />
            <span>Waktu upload & metadata dicatat otomatis oleh server</span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mes-btn-emerald px-6 py-3"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Menyimpan ke Cloud Storage...
              </>
            ) : (
              <>
                <UploadCloud className="h-4 w-4" />
                {existingBanner.exists
                  ? "Simpan Foto Susulan"
                  : "Simpan & Upload Laporan"}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
