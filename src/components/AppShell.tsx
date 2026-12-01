"use client";

import React, { useEffect, useState } from "react";
import {
  Archive,
  BarChart3,
  Bell,
  CalendarCheck,
  CheckCheck,
  Factory,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Shield,
  UploadCloud,
  UserCog,
  Users,
  X,
} from "lucide-react";
import type { NotificationItem, SessionUser } from "@/types/prms";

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
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Array<SessionUser["role"]>;
}

export const NAV_ITEMS: NavItem[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    shortLabel: "Dashboard",
    icon: LayoutDashboard,
    roles: ["ADMIN", "MANAGEMENT", "GROUP LEADER"],
  },
  {
    key: "upload",
    label: "Upload Production Report",
    shortLabel: "Upload",
    icon: UploadCloud,
    roles: ["ADMIN", "GROUP LEADER"],
  },
  {
    key: "monitoring",
    label: "Report Monitoring",
    shortLabel: "Monitoring",
    icon: CalendarCheck,
    roles: ["ADMIN", "MANAGEMENT", "GROUP LEADER"],
  },
  {
    key: "group-leaders",
    label: "Group Leader Management",
    shortLabel: "GL Master",
    icon: Users,
    roles: ["ADMIN"],
  },
  {
    key: "history",
    label: "Report History",
    shortLabel: "History",
    icon: Archive,
    roles: ["ADMIN", "MANAGEMENT", "GROUP LEADER"],
  },
  {
    key: "analytics",
    label: "Compliance Analytics",
    shortLabel: "Analytics",
    icon: BarChart3,
    roles: ["ADMIN", "MANAGEMENT", "GROUP LEADER"],
  },
  {
    key: "users",
    label: "User Management",
    shortLabel: "Users",
    icon: UserCog,
    roles: ["ADMIN"],
  },
  {
    key: "settings",
    label: "Settings",
    shortLabel: "Settings",
    icon: Settings,
    roles: ["ADMIN"],
  },
];

export function AppShell({
  user,
  activeMenu,
  onSelectMenu,
  onRefresh,
  refreshing,
  notifications,
  onMarkAllRead,
  onLogout,
  children,
}: {
  user: SessionUser;
  activeMenu: MenuKey;
  onSelectMenu: (key: MenuKey) => void;
  onRefresh: () => void;
  refreshing: boolean;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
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

  const visibleItems = NAV_ITEMS.filter((item) =>
    item.roles.includes(user.role)
  );
  const primaryMobileItems = visibleItems.slice(0, 4);
  const overflowMobileItems = visibleItems.slice(4);
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const activeNav = visibleItems.find((i) => i.key === activeMenu) || visibleItems[0];

  return (
    <div className="flex min-h-screen bg-industrial-bg text-slate-100">
      {/* Desktop / Tablet Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-industrial-border bg-industrial-surface lg:flex">
        <div className="flex items-center gap-3 border-b border-industrial-border px-5 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400 ring-1 ring-blue-500/40">
            <Factory className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold tracking-wider text-white">
              PRMS ENTERPRISE
            </p>
            <p className="truncate text-[11px] text-slate-400">
              Production Monitoring
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = item.key === activeMenu;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectMenu(item.key)}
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
                <p className="truncate text-[11px] text-blue-400">{user.role}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-industrial-border bg-industrial-surface px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-red-500/50 hover:bg-red-950/30 hover:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-industrial-border bg-industrial-surface/90 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              <h1 className="truncate font-display text-base font-semibold text-white sm:text-lg">
                {activeNav?.label}
              </h1>
            </div>
            <p className="text-[11px] text-slate-400">{clockStr || "Asia/Jakarta"}</p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="mes-btn-secondary px-3 py-2 text-xs"
              title="Sinkronisasi data terbaru dari Google Sheets"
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
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onMarkAllRead();
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Tandai semua dibaca
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-industrial-border/60">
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

            <div className="hidden items-center gap-2 rounded-lg border border-industrial-border bg-industrial-card px-3 py-1.5 sm:flex">
              <span className="text-xs font-medium text-white">{user.fullName}</span>
              <span className="rounded bg-blue-600/20 px-1.5 py-0.5 text-[10px] font-semibold text-blue-300">
                {user.role}
              </span>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navbar + Overflow "Lainnya" Button */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-industrial-border bg-industrial-surface/95 backdrop-blur-md lg:hidden">
        <div className="grid grid-cols-5">
          {primaryMobileItems.map((item) => {
            const Icon = item.icon;
            const active = item.key === activeMenu;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  onSelectMenu(item.key);
                  setMobileMoreOpen(false);
                }}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-medium transition ${
                  active ? "text-blue-400" : "text-slate-400 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate px-1">{item.shortLabel}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMoreOpen((v) => !v)}
            className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-medium transition ${
              mobileMoreOpen ||
              overflowMobileItems.some((i) => i.key === activeMenu)
                ? "text-blue-400"
                : "text-slate-400 hover:text-white"
            }`}
          >
            {mobileMoreOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
            <span>Lainnya</span>
          </button>
        </div>
      </nav>

      {/* Mobile Overflow Drawer */}
      {mobileMoreOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="absolute bottom-16 left-3 right-3 rounded-2xl border border-industrial-border bg-industrial-card p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-industrial-border pb-2.5">
              <div>
                <p className="text-sm font-semibold text-white">{user.fullName}</p>
                <p className="text-[11px] text-blue-400">{user.role}</p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {overflowMobileItems.map((item) => {
                const Icon = item.icon;
                const active = item.key === activeMenu;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      onSelectMenu(item.key);
                      setMobileMoreOpen(false);
                    }}
                    className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs font-medium ${
                      active
                        ? "border-blue-500 bg-blue-600/20 text-white"
                        : "border-industrial-border bg-industrial-surface text-slate-300"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-blue-400" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
