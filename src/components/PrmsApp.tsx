"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { AppShell, type MenuKey } from "@/components/AppShell";
import { LoginView } from "@/components/LoginView";
import { ReportDetailModal } from "@/components/ReportDetailModal";
import { Modal } from "@/components/ui/Modal";
import { DashboardModule } from "@/components/modules/DashboardModule";
import { UploadReportModule } from "@/components/modules/UploadReportModule";
import { ReportMonitoringModule } from "@/components/modules/ReportMonitoringModule";
import { GroupLeaderModule } from "@/components/modules/GroupLeaderModule";
import { ReportHistoryModule } from "@/components/modules/ReportHistoryModule";
import { ComplianceAnalyticsModule } from "@/components/modules/ComplianceAnalyticsModule";
import { UserManagementModule } from "@/components/modules/UserManagementModule";
import { SettingsModule } from "@/components/modules/SettingsModule";
import { gasFetch, invalidateCache } from "@/lib/client-cache";
import { useToast } from "@/components/ui/ToastProvider";
import type {
  MasterDataResponse,
  NotificationItem,
  SessionUser,
  SettingsTab,
} from "@/types/prms";

const PUBLIC_GL_USER: SessionUser = {
  userId: "PUBLIC-GL",
  email: "",
  fullName: "Group Leader",
  role: "PUBLIC_GL",
  glId: "",
  isActive: true,
};

export function PrmsApp({
  initialUser,
}: {
  initialUser: SessionUser | null;
}) {
  const { showToast } = useToast();
  const [user, setUser] = useState<SessionUser>(initialUser || PUBLIC_GL_USER);
  const [activeMenu, setActiveMenu] = useState<MenuKey>(
    initialUser ? "dashboard" : "upload"
  );
  const [activeSettingsTab, setActiveSettingsTab] = useState<SettingsTab>("gl");
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [masterData, setMasterData] = useState<MasterDataResponse | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingMaster, setLoadingMaster] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [detailReportId, setDetailReportId] = useState<string | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  const loadMasterAndNotifications = useCallback(
    async (currentUser: SessionUser, force = false) => {
      setLoadingMaster(true);
      setConfigError(null);
      try {
        const [masterRes, notifRes] = await Promise.all([
          gasFetch<MasterDataResponse>(
            "getMasterData",
            force ? { forceRefresh: true } : {},
            {
              cacheKey: `master:${currentUser.userId}`,
              forceRefresh: force,
            }
          ),
          gasFetch<{ notifications: NotificationItem[] }>(
            "getNotifications",
            { limit: 15 },
            {
              cacheKey: `notifs:${currentUser.userId}`,
              forceRefresh: force,
            }
          ),
        ]);
        setMasterData(masterRes);
        setNotifications(notifRes.notifications || []);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Gagal memuat data sistem.";
        setConfigError(msg);
      } finally {
        setLoadingMaster(false);
      }
    },
    []
  );

  useEffect(() => {
    loadMasterAndNotifications(user, false);
  }, [user, loadMasterAndNotifications]);

  // Listen 401 unauthorized event
  useEffect(() => {
    const onUnauth = () => {
      invalidateCache();
      setUser(PUBLIC_GL_USER);
      setActiveMenu("upload");
      setLoginModalOpen(true);
      showToast("warning", "Sesi Berakhir", "Silakan Login Admin kembali.");
    };
    window.addEventListener("prms:unauthorized", onUnauth);
    return () => window.removeEventListener("prms:unauthorized", onUnauth);
  }, [showToast]);

  const handleManualRefresh = () => {
    invalidateCache();
    setRefreshToken((n) => n + 1);
    loadMasterAndNotifications(user, true);
  };

  const handleMarkAllRead = async () => {
    if (user.role === "PUBLIC_GL") return;
    try {
      await gasFetch("markNotificationRead", { markAll: true });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {}
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    invalidateCache();
    setUser(PUBLIC_GL_USER);
    setActiveMenu("upload");
    setRefreshToken((n) => n + 1);
  };

  return (
    <AppShell
      user={user}
      activeMenu={activeMenu}
      activeSettingsTab={activeSettingsTab}
      onSelectMenu={setActiveMenu}
      onSelectSettingsTab={setActiveSettingsTab}
      onRefresh={handleManualRefresh}
      refreshing={loadingMaster}
      notifications={notifications}
      onMarkAllRead={handleMarkAllRead}
      onOpenLogin={() => setLoginModalOpen(true)}
      onLogout={handleLogout}
    >
      {configError ? (
        <div className="mes-card mx-auto max-w-2xl border-red-500/40 p-6">
          <h3 className="font-display text-base font-semibold text-red-300">
            Koneksi Backend Google Apps Script Memerlukan Perhatian
          </h3>
          <p className="mt-2 text-sm text-slate-300">{configError}</p>
          <button
            type="button"
            onClick={handleManualRefresh}
            className="mes-btn-primary mt-4 text-xs"
          >
            Coba Hubungkan Ulang
          </button>
        </div>
      ) : !masterData ? (
        <div className="flex flex-col items-center justify-center py-24 text-slate-400">
          <Loader2 className="h-9 w-9 animate-spin text-blue-500" />
          <p className="mt-3 text-sm">Memuat konfigurasi sistem PRMS...</p>
        </div>
      ) : (
        <>
          {activeMenu === "dashboard" && (
            <DashboardModule
              user={user}
              masterData={masterData}
              refreshToken={refreshToken}
              onOpenReportDetail={setDetailReportId}
              onNavigateUpload={() => setActiveMenu("upload")}
            />
          )}

          {activeMenu === "upload" && user.role !== "MANAGEMENT" && (
            <UploadReportModule
              user={user}
              masterData={masterData}
              onUploadComplete={() => {
                setRefreshToken((n) => n + 1);
                setActiveMenu("dashboard");
              }}
            />
          )}

          {activeMenu === "monitoring" && (
            <ReportMonitoringModule
              user={user}
              masterData={masterData}
              refreshToken={refreshToken}
              onOpenReportDetail={setDetailReportId}
              onDataChanged={handleManualRefresh}
            />
          )}

          {activeMenu === "group-leaders" && user.role === "ADMIN" && (
            <GroupLeaderModule
              masterData={masterData}
              onDataChanged={handleManualRefresh}
            />
          )}

          {activeMenu === "history" && (
            <ReportHistoryModule
              user={user}
              masterData={masterData}
              refreshToken={refreshToken}
              onOpenReportDetail={setDetailReportId}
              onDataChanged={handleManualRefresh}
            />
          )}

          {activeMenu === "analytics" && (
            <ComplianceAnalyticsModule
              user={user}
              masterData={masterData}
              refreshToken={refreshToken}
            />
          )}

          {activeMenu === "users" && user.role === "ADMIN" && (
            <UserManagementModule
              masterData={masterData}
              onDataChanged={handleManualRefresh}
            />
          )}

          {activeMenu === "settings" && user.role === "ADMIN" && (
            <SettingsModule
              masterData={masterData}
              onDataChanged={handleManualRefresh}
              activeTab={activeSettingsTab}
              onTabChange={setActiveSettingsTab}
            />
          )}
        </>
      )}

      <ReportDetailModal
        reportId={detailReportId}
        userRole={user.role}
        onClose={() => setDetailReportId(null)}
        onDeleted={handleManualRefresh}
      />

      <Modal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        title="Login Admin / Management"
        subtitle="Masuk untuk membuka menu manajemen & pengaturan sistem"
        maxWidthClass="max-w-md"
      >
        <LoginView
          compact
          onLoginSuccess={(loggedUser) => {
            invalidateCache();
            setUser(loggedUser);
            setLoginModalOpen(false);
            setActiveMenu("dashboard");
            setRefreshToken((n) => n + 1);
          }}
        />
      </Modal>
    </AppShell>
  );
}
