"use client";

import React, { useEffect, useState } from "react";
import {
  Archive,
  BarChart3,
  Bell,
  Building2,
  CalendarCheck,
  CalendarOff,
  CheckCheck,
  ChevronDown,
  Clock,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Shield,
  ShieldAlert,
  UploadCloud,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import type { NotificationItem, SessionUser, SettingsTab } from "@/types/prms";

export type MenuKey =
  | "dashboard"
  | "upload"
  | "monitoring"
  | "group-leaders"
  | "history"
  | "analytics"
  | "users"
  | "settings";

interface NavItem {
  key: MenuKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Array<SessionUser["role"]>;
}

export const NAV_ITEMS: NavItem[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    roles: ["ADMIN", "MANAGEMENT", "GROUP LEADER", "PUBLIC_GL"],
  },
  {
    key: "upload",
    label: "Upload Production Report",
    icon: UploadCloud,
    roles: ["ADMIN", "GROUP LEADER", "PUBLIC_GL"],
  },
  {
    key: "monitoring",
    label: "Report Monitoring",
    icon: CalendarCheck,
    roles: ["ADMIN", "MANAGEMENT", "GROUP LEADER", "PUBLIC_GL"],
  },
  {
    key: "group-leaders",
    label: "Group Leader Management",
    icon: Users,
    roles: ["ADMIN"],
  },
  {
    key: "history",
    label: "Report History",
    icon: Archive,
    roles: ["ADMIN", "MANAGEMENT", "GROUP LEADER", "PUBLIC_GL"],
  },
  {
    key: "analytics",
    label: "Compliance Analytics",
    icon: BarChart3,
    roles: ["ADMIN", "MANAGEMENT", "GROUP LEADER", "PUBLIC_GL"],
  },
  {
    key: "users",
    label: "User Management",
    icon: UserCog,
    roles: ["ADMIN"],
  },
  {
    key: "settings",
    label: "Settings",
    icon: Settings,
    roles: ["ADMIN"],
  },
];

export const SETTINGS_SUB_ITEMS: Array<{
  id: SettingsTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "gl", label: "Group Leader", icon: Users },
  { id: "shifts", label: "Deadline & Shift", icon: Clock },
  { id: "holidays", label: "Kalender Libur & Jadwal", icon: CalendarOff },
  { id: "org", label: "Department & Area", icon: Building2 },
  { id: "audit", label: "Audit Logs", icon: ShieldAlert },
];

export function AppShell({
  user,
  activeMenu,
  activeSettingsTab,
  onSelectMenu,
  onSelectSettingsTab,
  onRefresh,
  refreshing,
  notifications,
  onMarkAllRead,
  onOpenLogin,
  onLogout,
  children,
}: {
  user: SessionUser;
  activeMenu: MenuKey;
  activeSettingsTab?: SettingsTab;
  onSelectMenu: (key: MenuKey) => void;
  onSelectSettingsTab?: (tab: SettingsTab) => void;
  onRefresh: () => void;
  refreshing: boolean;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onOpenLogin?: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsSubOpen, setSettingsSubOpen] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);
  const [clockStr, setClockStr] = useState("");

  useEffect(() => {
    const updateClock = () => {
      try {
        const str = new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }).format(new Date());
        setClockStr(`${str} WIB`);
      } catch {
        setClockStr(new Date().toLocaleTimeString());
      }
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSidebarOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const visibleItems = NAV_ITEMS.filter((item) =>
    item.roles.includes(user.role)
  );
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const activeNav =
    visibleItems.find((i) => i.key === activeMenu) || visibleItems[0];

  const handleSelect = (key: MenuKey) => {
    onSelectMenu(key);
    setSidebarOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-industrial-bg text-slate-100">
      {/* Backdrop untuk Drawer HP & Tablet (< 1024px) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar (Slide-Over di HP/Tablet, Statis di Desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-[#1e2d4a] bg-[#0d1322] transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-start justify-between gap-2 border-b border-[#1e2d4a] px-5 py-4">
          <div className="min-w-0 flex-1">
            <BrandLogo size="md" />
            <p className="mt-2 truncate font-display text-xs font-bold tracking-wider text-white">
              PRMS WELDING PLANT 2
            </p>
            <p className="truncate text-[10px] text-slate-400">
              Dept. Welding Plant 2
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = item.key === activeMenu;
            if (item.key === "settings") {
              return (
                <div key={item.key}>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeMenu === "settings") {
                        setSettingsSubOpen((v) => !v);
                      } else {
                        setSettingsSubOpen(true);
                        handleSelect("settings");
                      }
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all duration-200 ${
                      active
                        ? "bg-blue-600 text-white shadow-glow"
                        : "text-slate-300 hover:bg-industrial-elevated hover:text-white"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                        settingsSubOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {settingsSubOpen && (
                    <div className="ml-3.5 mt-1 space-y-0.5 border-l border-[#1e2d4a] pl-3">
                      {SETTINGS_SUB_ITEMS.map((sub) => {
                        const SubIcon = sub.icon;
                        const subActive =
                          activeMenu === "settings" && activeSettingsTab === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              onSelectSettingsTab?.(sub.id);
                              handleSelect("settings");
                            }}
                            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${
                              subActive
                                ? "border border-blue-500/40 bg-blue-600/20 text-blue-300"
                                : "text-slate-400 hover:bg-industrial-elevated hover:text-slate-100"
                            }`}
                          >
                            <SubIcon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{sub.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelect(item.key)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all duration-200 ${
                  active
                    ? "bg-blue-600 text-white shadow-glow"
                    : "text-slate-300 hover:bg-industrial-elevated hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Footer Card */}
        <div className="border-t border-industrial-border p-3.5">
          <div className="rounded-xl border border-industrial-border bg-industrial-card p-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                <Shield className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">
                  {user.fullName}
                </p>
                <p className="truncate text-[11px] text-blue-400">
                  {user.role === "PUBLIC_GL" ? "Akses Langsung GL" : user.role}
                </p>
              </div>
            </div>
            {user.role === "PUBLIC_GL" ? (
              <button
                type="button"
                onClick={() => {
                  setSidebarOpen(false);
                  onOpenLogin?.();
                }}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-blue-500/40 bg-blue-600/15 px-3 py-2 text-xs font-medium text-blue-300 transition hover:bg-blue-600 hover:text-white"
              >
                <LogIn className="h-3.5 w-3.5" />
                Login Admin
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSidebarOpen(false);
                  onLogout();
                }}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-industrial-border bg-industrial-surface px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-red-500/50 hover:bg-red-950/30 hover:text-red-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout Admin
              </button>
            )}
          </div>
          <p className="mt-2.5 text-center text-[11px] text-slate-500">
            Developed by : Wakhid K
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-industrial-border bg-industrial-surface/90 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-industrial-border bg-industrial-elevated p-2 text-slate-200 transition hover:border-blue-500/50 hover:text-white lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-4 w-4" />
            </button>
            <BrandLogo size="sm" className="lg:hidden" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                <h1 className="truncate font-display text-base font-semibold text-white sm:text-lg">
                  {activeNav?.label}
                </h1>
              </div>
              <p className="text-[11px] text-slate-400">
                {clockStr || "Asia/Jakarta"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="mes-btn-secondary px-3 py-2 text-xs"
              title="Sinkronisasi data terbaru dari Data Base"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-blue-400" : ""}`}
              />
              <span className="hidden sm:inline">Refresh Data</span>
            </button>

            {/* Notifications Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-lg border border-industrial-border bg-industrial-elevated p-2 text-slate-300 transition hover:border-blue-500/50 hover:text-white"
                aria-label="Notifikasi"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-industrial-border bg-industrial-card shadow-2xl sm:w-96">
                  <div className="flex items-center justify-between border-b border-industrial-border px-4 py-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                      Notifikasi Sistem ({unreadCount} belum dibaca)
                    </span>
                    {unreadCount > 0 && user.role !== "PUBLIC_GL" && (
                      <button
                        type="button"
                        onClick={onMarkAllRead}
                        className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Tandai semua dibaca
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 divide-y divide-industrial-border/60 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="p-5 text-center text-xs text-slate-400">
                        Tidak ada notifikasi saat ini.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.notificationId}
                          className={`p-3.5 text-xs ${
                            n.isRead ? "opacity-70" : "bg-blue-950/20"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">
                              {n.title}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {n.relatedDate}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-300">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {user.role === "PUBLIC_GL" ? (
              <button
                type="button"
                onClick={onOpenLogin}
                className="mes-btn-primary px-3 py-2 text-xs"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Login Admin</span>
              </button>
            ) : (
              <div className="hidden items-center gap-2 rounded-lg border border-industrial-border bg-industrial-card px-3 py-1.5 sm:flex">
                <span className="text-xs font-medium text-white">
                  {user.fullName}
                </span>
                <span className="rounded bg-blue-600/20 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300">
                  {user.role}
                </span>
              </div>
            )}
          </div>
        </header>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
