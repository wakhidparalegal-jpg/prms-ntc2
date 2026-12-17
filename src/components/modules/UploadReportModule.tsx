"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FolderOpen,
  ImagePlus,
  Loader2,
  RefreshCw,
  SwitchCamera,
  Trash2,
  UploadCloud,
  Video,
} from "lucide-react";
import { gasFetch, invalidateCache } from "@/lib/client-cache";
import { Modal } from "@/components/ui/Modal";
import { normalizeTargetPhotosClient } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  MasterDataResponse,
  SessionUser,
} from "@/types/prms";

const MAX_FILE_BYTES = 1 * 1024 * 1024;
const STANDARD_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ACCEPTED_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

interface QueuedPhoto {
  id: string;
  file: File;
  previewUrl: string;
  status: "queued" | "uploading" | "done" | "error";
  errorMsg?: string;
}

function buildCameraFileName(ext = ".jpg"): string {
  const now = new Date();
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const rand = Math.floor(100 + Math.random() * 900);
  return `KAMERA_${stamp}_${rand}${ext}`;
}

function resolveUploadFileName(
  origName: string,
  outExt: string,
  fromCamera: boolean
): string {
  const rawName = (origName || "").trim();
  if (
    fromCamera &&
    (!rawName || /^(image|photo|capture|camera|img)(\.[^.]+)?$/i.test(rawName))
  ) {
    return buildCameraFileName(outExt);
  }
  const baseName = (rawName || "photo").replace(/\.[^.]+$/, "");
  return `${baseName}${outExt}`;
}

function isSupportedImageFile(file: File, fromCamera: boolean): boolean {
  const mime = (file.type || "").toLowerCase();
  if (ACCEPTED_MIMES.has(mime)) return true;
  if (mime.startsWith("image/")) return true;
  if (fromCamera && mime === "") return true;
  if (
    !mime &&
    /\.(jpe?g|png|webp|heic|heif|bmp|gif)$/i.test(file.name || "")
  ) {
    return true;
  }
  return false;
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
  maxBytes: number,
  fromCamera = false
): Promise<{ file: File; compressed: boolean; originalSize: number }> {
  const rawMime = (file.type || "").toLowerCase();
  const normMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  const isStdMime = STANDARD_MIMES.has(normMime);

  if (file.size <= maxBytes && isStdMime) {
    const stdExt =
      normMime === "image/webp"
        ? ".webp"
        : normMime === "image/png"
          ? ".png"
          : ".jpg";
    const cleanName = resolveUploadFileName(file.name, stdExt, fromCamera);
    if (normMime !== rawMime || cleanName !== file.name) {
      return Promise.resolve({
        file: new File([file], cleanName, {
          type: normMime,
          lastModified: file.lastModified || Date.now(),
        }),
        compressed: false,
        originalSize: file.size,
      });
    }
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
        const outMime = normMime === "image/webp" ? "image/webp" : "image/jpeg";
        const outExt = outMime === "image/webp" ? ".webp" : ".jpg";
        const outName = resolveUploadFileName(file.name, outExt, fromCamera);

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas tidak tersedia untuk kompresi gambar."));
          return;
        }
        const baseScale = Math.min(1, 1920 / Math.max(origW, origH));
        const attempts = [
          ...(!isStdMime && file.size <= maxBytes
            ? [{ scale: baseScale, q: 0.92 }]
            : []),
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
                compressed: file.size > maxBytes,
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
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [liveCameraOpen, setLiveCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [capturedInSession, setCapturedInSession] = useState(0);

  const isLockedGL = user.role === "GROUP LEADER" && Boolean(user.glId);
  const activeGLs = useMemo(
    () => masterData.groupLeaders.filter((g) => g.isActive),
    [masterData.groupLeaders]
  );
  const activeShifts = useMemo(
    () => masterData.shifts.filter((s) => s.isActive),
    [masterData.shifts]
  );

  const defaultGL = isLockedGL
    ? activeGLs.find((g) => g.glId === user.glId) || null
    : null;

  const [reportDate, setReportDate] = useState("");
  const [glId, setGlId] = useState(defaultGL?.glId || "");
  const [photos, setPhotos] = useState<QueuedPhoto[]>([]);
  const [processingCount, setProcessingCount] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [isInAppWebview, setIsInAppWebview] = useState(false);

  useEffect(() => {
    setIsInAppWebview(
      /WhatsApp|FBAN|FBAV|Instagram|Line\/|Telegram/i.test(
        navigator.userAgent || ""
      )
    );
  }, []);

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

  // Grouping GL by active shifts (Shift Blue / Shift Red)
  const groupedGLs = useMemo(() => {
    const usedIds = new Set<string>();
    const groups = activeShifts
      .map((s) => {
        const list = activeGLs.filter((g) => {
          if (g.shiftId === s.shiftId) {
            usedIds.add(g.glId);
            return true;
          }
          return false;
        });
        return { label: s.shiftName, items: list };
      })
      .filter((gr) => gr.items.length > 0);

    const others = activeGLs.filter((g) => !usedIds.has(g.glId));
    if (others.length > 0) {
      groups.push({ label: "Lainnya", items: others });
    }
    return groups;
  }, [activeGLs, activeShifts]);

  // Cek duplikasi laporan di backend secara real-time saat GL/Tanggal berubah
  useEffect(() => {
    if (!glId || !reportDate) {
      setExistingBanner({ exists: false });
      return;
    }
    let cancelled = false;
    gasFetch<{
      exists: boolean;
      report?: { reportId: string; photoCount: number };
    }>("checkExistingReport", { glId, reportDate })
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
  }, [glId, reportDate]);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startLiveCamera = useCallback(
    async (mode: "environment" | "user") => {
      stopCameraStream();
      setCameraError("");
      setCameraStarting(true);
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error(
            "Browser ini tidak mendukung akses Kamera Live. Gunakan tombol 'Ambil Foto (Kamera HP)'."
          );
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Izin kamera ditolak atau kamera tidak tersedia.";
        setCameraError(msg);
      } finally {
        setCameraStarting(false);
      }
    },
    [stopCameraStream]
  );

  useEffect(() => {
    if (liveCameraOpen) {
      setCapturedInSession(0);
      startLiveCamera(facingMode);
    } else {
      stopCameraStream();
    }
    return () => stopCameraStream();
  }, [liveCameraOpen, facingMode, startLiveCamera, stopCameraStream]);

  // Bersihkan ObjectURL saat unmount
  useEffect(() => {
    return () => {
      stopCameraStream();
      photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const prepareSingleImage = async (
    file: File,
    fromCamera: boolean
  ): Promise<File | null> => {
    if (!isSupportedImageFile(file, fromCamera)) {
      showToast(
        "warning",
        "Format Tidak Didukung",
        `${file.name} ditolak. Gunakan JPG, JPEG, PNG, atau WEBP.`
      );
      return null;
    }
    try {
      const res = await compressImageToMaxBytes(file, MAX_FILE_BYTES, fromCamera);
      if (res.compressed) {
        showToast(
          "info",
          "Foto Dikompresi <= 1 MB",
          `${res.file.name} (${(res.originalSize / (1024 * 1024)).toFixed(2)} MB -> ${Math.round(res.file.size / 1024)} KB)`
        );
      }
      return res.file;
    } catch (err) {
      showToast(
        "warning",
        "Gagal Memproses Foto",
        err instanceof Error
          ? err.message
          : `${file.name} melebihi batas maksimal 1 MB.`
      );
      return null;
    }
  };

  const addFiles = async (fileList: FileList | null, fromCamera = false) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setProcessingCount((c) => c + files.length);
    for (const file of files) {
      try {
        const processed = await prepareSingleImage(file, fromCamera);
        if (processed) {
          setPhotos((prev) => [
            ...prev,
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              file: processed,
              previewUrl: URL.createObjectURL(processed),
              status: "queued",
            },
          ]);
        }
      } finally {
        setProcessingCount((c) => Math.max(0, c - 1));
      }
    }
  };

  const handleCaptureLivePhoto = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      showToast("warning", "Kamera Belum Siap", "Tunggu tampilan kamera muncul.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const rawBlob = await new Promise<Blob | null>((res) =>
      canvas.toBlob((b) => res(b), "image/jpeg", 0.9)
    );
    if (!rawBlob) {
      showToast("error", "Gagal Mengambil Gambar", "Silakan coba jepret ulang.");
      return;
    }
    const rawFile = new File([rawBlob], buildCameraFileName(".jpg"), {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
    const processed = await prepareSingleImage(rawFile, true);
    if (!processed) return;

    setPhotos((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file: processed,
        previewUrl: URL.createObjectURL(processed),
        status: "queued",
      },
    ]);
    setCapturedInSession((n) => n + 1);
    showToast(
      "success",
      "Foto Ditambahkan",
      `${processed.name} (${Math.round(processed.size / 1024)} KB) masuk ke antrean.`
    );
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const clearAllPhotos = () => {
    setPhotos((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      return [];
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

    const processed = await prepareSingleImage(file, false);
    if (!processed) return;

    setPhotos((prev) =>
      prev.map((p) => {
        if (p.id !== targetId) return p;
        URL.revokeObjectURL(p.previewUrl);
        return {
          ...p,
          file: processed,
          previewUrl: URL.createObjectURL(processed),
          status: "queued",
          errorMsg: undefined,
        };
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!reportDate || !glId) {
      showToast(
        "error",
        "Data Belum Lengkap",
        "Pilih Tanggal Laporan dan Nama Group Leader."
      );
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
      label: "Menyiapkan header laporan di Data Base...",
    });

    try {
      const reportRes = await gasFetch<{
        reportId: string;
        isFollowUp: boolean;
        status: string;
      }>("createOrAppendReport", {
        glId,
        reportDate,
      });

      const reportId = reportRes.reportId;
      let successCount = 0;

      for (let i = 0; i < photos.length; i++) {
        const item = photos[i];
        setProgressInfo({
          current: i,
          total: photos.length,
          label: `Mengunggah foto ${i + 1} dari ${photos.length} (${item.file.name})...`,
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
        setReportDate("");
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
  const pct =
    progressInfo.total > 0
      ? Math.round((progressInfo.current / progressInfo.total) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {isInAppWebview && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div>
            <p className="font-semibold text-amber-300">
              Terdeteksi Browser Bawaan Aplikasi (WhatsApp/MedSos)
            </p>
            <p className="mt-0.5">
              Agar bisa menandai banyak foto sekaligus di galeri dan membuka kamera dengan lancar, ketuk menu titik tiga di pojok kanan atas lalu pilih{" "}
              <strong>Buka di Chrome / Safari</strong>.
            </p>
          </div>
        </div>
      )}

      {existingBanner.exists && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div>
            <p className="font-semibold text-amber-300">
              Pencegahan Duplikasi Aktif — Mode Foto Susulan
            </p>
            <p className="mt-0.5">
              Laporan untuk tanggal ini sudah tercatat (ID:{" "}
              <strong>{existingBanner.reportId}</strong>,{" "}
              {existingBanner.photoCount} foto). Foto baru akan otomatis
              ditambahkan sebagai <strong>foto susulan</strong>.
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
            Foto diarsipkan ke Data Base:{" "}
            <code className="text-blue-400">
              PRODUCTION_REPORTS/{selectedGLObj?.glCode || "GL_XXX_NAMA"}/TAHUN/BULAN/TANGGAL/IMG_XXX.jpg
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
            <p className="mt-1.5 text-[11px] leading-relaxed text-amber-300/90">
              Pastikan pilih tanggal, bulan, tahun sesuai dengan Foto laporan produksi yang akan di UPLOAD
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300">
              Nama Group Leader *
            </label>
            <select
              value={glId}
              onChange={(e) => setGlId(e.target.value)}
              disabled={isLockedGL}
              className="mes-input"
              required
            >
              {!isLockedGL && (
                <option value="">-- Pilih Nama Group Leader --</option>
              )}
              {groupedGLs.map((grp) => (
                <optgroup key={grp.label} label={grp.label}>
                  {grp.items.map((g) => (
                    <option key={g.glId} value={g.glId}>
                      {g.fullName} ({g.employeeId})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] leading-relaxed text-amber-300/90">
              Pilih Group Leader sesuai dengan Foto Laporan Produksi yang akan di Upload
            </p>
          </div>
        </div>

        {selectedGLObj && (() => {
          const target = normalizeTargetPhotosClient(selectedGLObj.targetPhotos, 1);
          const uploadedExisting = reportDate ? existingBanner.photoCount || 0 : 0;
          const totalAfter = uploadedExisting + photos.length;
          const remaining = Math.max(0, target - totalAfter);

          return (
            <div className="rounded-xl border border-blue-500/30 bg-blue-950/20 px-4 py-3 text-xs">
              {!reportDate ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-200">
                    Target Upload{" "}
                    <strong className="text-white">{selectedGLObj.fullName}</strong>:{" "}
                    <strong className="text-blue-400">{target} foto / hari</strong>
                  </span>
                  {photos.length > 0 ? (
                    <span className="text-slate-300">
                      Antrean saat ini:{" "}
                      <strong className="text-cyan-300">{photos.length} foto</strong>
                    </span>
                  ) : (
                    <span className="text-slate-400">
                      Pilih tanggal laporan untuk melihat progres hari tersebut
                    </span>
                  )}
                </div>
              ) : remaining === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-emerald-300">
                    <strong>Target Tercapai:</strong> {totalAfter} / {target} foto
                    untuk {selectedGLObj.fullName} ({reportDate}).
                  </span>
                  <span className="text-[11px] text-emerald-200/80">
                    Terunggah: {uploadedExisting} • Antrean: {photos.length}
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-200">
                    Target Upload{" "}
                    <strong className="text-white">{selectedGLObj.fullName}</strong>:{" "}
                    <strong className="text-blue-400">{target} foto/hari</strong> •
                    Terunggah:{" "}
                    <strong className="text-white">{uploadedExisting}</strong>
                    {photos.length > 0 && (
                      <>
                        {" "}
                        • Antrean:{" "}
                        <strong className="text-cyan-300">{photos.length}</strong>
                      </>
                    )}
                  </span>
                  <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                    Kurang {remaining} foto dari target
                  </span>
                </div>
              )}
            </div>
          );
        })()}

        {/* Dropzone & Camera Controls */}
        <div>
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300">
            Upload Foto / Gambar (Kamera HP, Kamera Live, atau Galeri, Maks 1 MB/Foto) *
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
              addFiles(e.dataTransfer.files, false);
            }}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-7 text-center transition-all ${
              dragActive
                ? "border-blue-400 bg-blue-500/10"
                : "border-industrial-border bg-industrial-surface/60"
            }`}
          >
            <div className="rounded-2xl bg-blue-600/15 p-3 text-blue-400">
              <Camera className="h-7 w-7" />
            </div>
            <p className="mt-3 text-sm font-semibold text-white">
              Ambil foto langsung dengan kamera HP atau pilih dari galeri
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Otomatis dikompresi maksimal 1 MB/foto &amp; bebas blokir iframe
            </p>

            {/* Direct Gesture Labels + Live Camera Button */}
            <div className="mt-5 flex w-full max-w-xl flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:justify-center">
              <label className="mes-btn-primary relative w-full cursor-pointer overflow-hidden px-4 py-2.5 sm:w-auto">
                <Camera className="h-4 w-4 shrink-0" />
                <span>Ambil Foto (Kamera HP)</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  onChange={(e) => {
                    addFiles(e.target.files, true);
                    e.target.value = "";
                  }}
                />
              </label>

              <button
                type="button"
                onClick={() => setLiveCameraOpen(true)}
                className="mes-btn-secondary w-full border-blue-500/40 px-4 py-2.5 text-blue-200 hover:border-blue-400 sm:w-auto"
              >
                <Video className="h-4 w-4 shrink-0 text-blue-400" />
                <span>Kamera Live (Web)</span>
              </button>

              <label className="mes-btn-secondary relative w-full cursor-pointer overflow-hidden px-4 py-2.5 sm:w-auto">
                <ImagePlus className="h-4 w-4 shrink-0 text-blue-400" />
                <span>Pilih dari Galeri / File</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  onChange={(e) => {
                    addFiles(e.target.files, false);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            <p className="mt-3 text-[11px] text-slate-500">
              Di HP, ketuk &amp; tandai beberapa foto sekaligus di galeri (gunakan Chrome / Safari). Di PC/Laptop bisa Ctrl+Klik atau drag &amp; drop ke area ini.
            </p>

            <input
              ref={replaceInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleReplaceFile}
            />
          </div>

          {/* Queue Summary + Preview Grid */}
          {(photos.length > 0 || processingCount > 0) && (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-industrial-border bg-industrial-surface/70 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-slate-200">
                  <span className="font-semibold text-white">
                    Antrean Foto ({photos.length} foto siap upload)
                  </span>
                  {processingCount > 0 && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-medium text-blue-300">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Memproses {processingCount} foto...
                    </span>
                  )}
                </div>
                {!submitting && photos.length > 1 && (
                  <button
                    type="button"
                    onClick={clearAllPhotos}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-300 transition hover:bg-red-600 hover:text-white"
                  >
                    <Trash2 className="h-3 w-3" />
                    Hapus Semua
                  </button>
                )}
              </div>

              {photos.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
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
          )}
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
            <span>Waktu upload &amp; metadata dicatat otomatis oleh server</span>
          </div>

          <button
            type="submit"
            disabled={submitting || processingCount > 0}
            className="mes-btn-emerald px-6 py-3 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Menyimpan ke Data Base...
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

      {/* Live Web Camera Modal (getUserMedia) */}
      <Modal
        open={liveCameraOpen}
        onClose={() => setLiveCameraOpen(false)}
        title="Kamera Langsung (Live Capture)"
        subtitle={`Foto terjepret di sesi ini: ${capturedInSession} foto`}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          {cameraError ? (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-200">
              <p className="font-semibold text-red-300">
                Kamera Tidak Dapat Diakses
              </p>
              <p className="mt-1">{cameraError}</p>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-xl border border-industrial-border bg-black">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="max-h-[60vh] w-full object-contain"
              />
              {cameraStarting && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 text-xs text-slate-300">
                  <Loader2 className="h-7 w-7 animate-spin text-blue-400" />
                  <span className="mt-2">Menghubungkan ke kamera...</span>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() =>
                setFacingMode((m) =>
                  m === "environment" ? "user" : "environment"
                )
              }
              className="mes-btn-secondary px-3.5 py-2.5 text-xs"
            >
              <SwitchCamera className="h-4 w-4 text-blue-400" />
              Ganti Kamera ({facingMode === "environment" ? "Belakang" : "Depan"})
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLiveCameraOpen(false)}
                className="mes-btn-secondary px-4 py-2.5 text-xs"
              >
                Selesai ({photos.length})
              </button>
              <button
                type="button"
                disabled={Boolean(cameraError) || cameraStarting}
                onClick={handleCaptureLivePhoto}
                className="mes-btn-emerald px-5 py-2.5 text-xs"
              >
                <Camera className="h-4 w-4" />
                Jepret Foto
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
