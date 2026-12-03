"use client";

import React, { useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { gasFetch, invalidateCache } from "@/lib/client-cache";
import { useToast } from "@/components/ui/ToastProvider";
import type { SyncDriveResponse } from "@/types/prms";

export function SyncDriveButton({
  onSynced,
}: {
  onSynced?: () => void;
}) {
  const { showToast, confirmAction } = useToast();
  const [syncing, setSyncing] = useState(false);

  const handleSync = async () => {
    const ok = await confirmAction({
      title: "Sinkronkan Foto Google Drive?",
      message:
        "Sistem akan memeriksa seluruh catatan foto di Data Base dan menghapus baris foto/laporan yang file-nya sudah terhapus di Google Drive.",
      confirmText: "Sinkronkan Sekarang",
      danger: false,
    });
    if (!ok) return;

    setSyncing(true);
    showToast(
      "info",
      "Menyinkronkan Data Base...",
      "Memeriksa file Google Drive di latar belakang."
    );
    try {
      const res = await gasFetch<SyncDriveResponse>("syncDeletedDriveImages", {});
      if (typeof caches !== "undefined") {
        caches.delete("prms-img-v2").catch(() => {});
        caches.delete("prms-img-v1").catch(() => {});
      }
      invalidateCache(["dashboard", "monitoring", "history", "analytics", "detail", "audit"]);
      showToast(
        "success",
        "Sinkronisasi Drive Selesai",
        `Foto dibersihkan: ${res.removedImages || 0}, Laporan dihapus: ${res.removedReports || 0}, Diperbarui: ${res.updatedReports || 0}`
      );
      onSynced?.();
    } catch (err) {
      showToast(
        "error",
        "Gagal Sinkronisasi Drive",
        err instanceof Error ? err.message : "Terjadi kesalahan."
      );
    } finally {
      setSyncing(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleSync}
      disabled={syncing}
      className="mes-btn-secondary py-2 text-xs"
      title="Bersihkan catatan foto/laporan yang file Drive-nya sudah dihapus"
    >
      {syncing ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400" />
      ) : (
        <RefreshCw className="h-3.5 w-3.5 text-amber-400" />
      )}
      {syncing ? "Menyinkronkan..." : "Sinkronkan Foto Drive"}
    </button>
  );
}
