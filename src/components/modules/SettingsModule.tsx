"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";
import { gasFetch, invalidateCache } from "@/lib/client-cache";
import { useToast } from "@/components/ui/ToastProvider";
import { SettingsGroupLeaderPanel } from "@/components/modules/SettingsGroupLeaderPanel";
import type {
  AuditLogItem,
  MasterDataResponse,
  ReportSchedule,
  SettingsTab,
} from "@/types/prms";

export function SettingsModule({
  masterData,
  onDataChanged,
  activeTab,
  onTabChange,
}: {
  masterData: MasterDataResponse;
  onDataChanged: () => void;
  activeTab?: SettingsTab;
  onTabChange?: (tab: SettingsTab) => void;
}) {
  const { showToast, confirmAction } = useToast();
  const [internalTab, setInternalTab] = useState<SettingsTab>("gl");
  const tab = activeTab ?? internalTab;
  const setTab = (next: SettingsTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };

  // Kalender Kerja & Libur state
  const defaultMonth = (masterData.today || "2026-12-01").substring(0, 7);
  const [calMonth, setCalMonth] = useState(defaultMonth);
  const [schedulesState, setSchedulesState] = useState<ReportSchedule[]>(
    masterData.schedules || []
  );
  const [quickNote, setQuickNote] = useState("");
  const [togglingDate, setTogglingDate] = useState<string | null>(null);

  useEffect(() => {
    setSchedulesState(masterData.schedules || []);
  }, [masterData.schedules]);

  // Custom per-GL schedule state (opsional)
  const [schedDate, setSchedDate] = useState(masterData.today);
  const [schedGlId, setSchedGlId] = useState("");
  const [schedWorking, setSchedWorking] = useState(false);
  const [schedNotes, setSchedNotes] = useState("");
  const [savingSched, setSavingSched] = useState(false);

  // Department & Area state
  const [deptCode, setDeptCode] = useState("");
  const [deptName, setDeptName] = useState("");
  const [areaDeptId, setAreaDeptId] = useState(
    masterData.departments[0]?.departmentId || ""
  );
  const [areaCode, setAreaCode] = useState("");
  const [areaName, setAreaName] = useState("");

  // Audit logs
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  const loadAuditLogs = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const res = await gasFetch<{ items: AuditLogItem[] }>("getAuditLogs", {
        page: 1,
        limit: 40,
      });
      setAuditLogs(res.items || []);
    } catch (err) {
      showToast(
        "error",
        "Gagal memuat Audit Logs",
        err instanceof Error ? err.message : "Error"
      );
    } finally {
      setLoadingAudit(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (tab === "audit") {
      loadAuditLogs();
    }
  }, [tab, loadAuditLogs]);

  const handleToggleCalendarDate = async (
    targetDate: string,
    nextWorking: boolean,
    noteOverride?: string
  ) => {
    const prevSnapshot = schedulesState;
    const [yStr, mStr, dStr] = targetDate.split("-");
    const jsDay = new Date(
      Number(yStr),
      Number(mStr) - 1,
      Number(dStr),
      12,
      0,
      0
    ).getDay();
    const defaultWorking = jsDay !== 0 && jsDay !== 6;
    const noteText = (noteOverride !== undefined ? noteOverride : quickNote).trim();

    // Optimistic update (0 ms)
    setSchedulesState((cur) => {
      const filtered = cur.filter(
        (s) => !(!s.glId && s.targetDate === targetDate)
      );
      if (nextWorking !== defaultWorking) {
        filtered.push({
          scheduleId: `TEMP-${Date.now()}`,
          scheduleType: nextWorking ? "WORKDAY" : "HOLIDAY",
          targetDate,
          glId: "",
          shiftId: "",
          isWorkingDay: nextWorking,
          customDeadline: "",
          notes: noteText,
        });
      }
      return filtered;
    });

    setTogglingDate(targetDate);
    try {
      const res = await gasFetch<{
        schedules?: ReportSchedule[];
      }>("crudSchedule", {
        op: "toggleDate",
        data: {
          targetDate,
          isWorkingDay: nextWorking,
          notes: noteText,
        },
      });
      if (res && Array.isArray(res.schedules)) {
        setSchedulesState(res.schedules);
      }
      invalidateCache(["master", "dashboard", "monitoring", "analytics"]);
      showToast(
        "success",
        `${targetDate} → ${nextWorking ? "Masuk Kerja" : "Libur"}`,
        noteText || "Kalender kerja diperbarui."
      );
      if (noteOverride === undefined && noteText) {
        setQuickNote("");
      }
      onDataChanged();
    } catch (err) {
      setSchedulesState(prevSnapshot);
      showToast(
        "error",
        "Gagal Memperbarui Tanggal",
        err instanceof Error ? err.message : "Error"
      );
    } finally {
      setTogglingDate(null);
    }
  };

  const handleAddCustomGlSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSched(true);
    try {
      await gasFetch("crudSchedule", {
        op: "create",
        data: {
          scheduleType: "CUSTOM",
          targetDate: schedDate,
          glId: schedGlId,
          isWorkingDay: schedWorking,
          customDeadline: "",
          notes: schedNotes.trim(),
        },
      });
      invalidateCache(["master", "dashboard", "monitoring", "analytics"]);
      showToast("success", "Jadwal Khusus Ditambahkan", "Kalender khusus GL diperbarui.");
      setSchedNotes("");
      onDataChanged();
    } catch (err) {
      showToast(
        "error",
        "Gagal Menambah Jadwal",
        err instanceof Error ? err.message : "Error"
      );
    } finally {
      setSavingSched(false);
    }
  };

  const handleDeleteSchedule = async (scheduleId: string) => {
    const ok = await confirmAction({
      title: "Hapus Entri Kalender?",
      message: "Entri hari libur / jadwal khusus ini akan dihapus.",
      confirmText: "Hapus",
      danger: true,
    });
    if (!ok) return;
    try {
      await gasFetch("crudSchedule", { op: "delete", data: { scheduleId } });
      invalidateCache(["master", "dashboard", "monitoring", "analytics"]);
      showToast("success", "Jadwal Dihapus", "Kalender telah diperbarui.");
      onDataChanged();
    } catch (err) {
      showToast(
        "error",
        "Gagal Menghapus",
        err instanceof Error ? err.message : "Error"
      );
    }
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await gasFetch("crudDepartment", {
        op: "create",
        data: { code: deptCode, name: deptName },
      });
      invalidateCache(["master"]);
      showToast("success", "Department Ditambahkan", deptName);
      setDeptCode("");
      setDeptName("");
      onDataChanged();
    } catch (err) {
      showToast("error", "Gagal", err instanceof Error ? err.message : "Error");
    }
  };

  const handleAddArea = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await gasFetch("crudArea", {
        op: "create",
        data: { departmentId: areaDeptId, code: areaCode, name: areaName },
      });
      invalidateCache(["master"]);
      showToast("success", "Area Ditambahkan", areaName);
      setAreaCode("");
      setAreaName("");
      onDataChanged();
    } catch (err) {
      showToast("error", "Gagal", err instanceof Error ? err.message : "Error");
    }
  };

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "gl", label: "Group Leader", icon: Users },
    { id: "holidays", label: "Kalender Kerja & Libur", icon: CalendarOff },
    { id: "org", label: "Department & Area", icon: Building2 },
    { id: "audit", label: "Audit Logs", icon: ShieldAlert },
  ];

  const calMeta = useMemo(() => {
    const safeMonth = /^\d{4}-\d{2}$/.test(calMonth) ? calMonth : defaultMonth;
    const [yStr, mStr] = safeMonth.split("-");
    const year = Number(yStr);
    const month = Number(mStr);
    const monthNames = [
      "Januari",
      "Februari",
      "Maret",
      "April",
      "Mei",
      "Juni",
      "Juli",
      "Agustus",
      "September",
      "Oktober",
      "November",
      "Desember",
    ];
    const monthLabel = `${monthNames[month - 1] || safeMonth} ${year}`;

    const globalMap: Record<string, ReportSchedule> = {};
    const customList: ReportSchedule[] = [];
    schedulesState.forEach((s) => {
      if (!s.glId) globalMap[s.targetDate] = s;
      else customList.push(s);
    });

    const firstJsDay = new Date(year, month - 1, 1, 12, 0, 0).getDay();
    const firstOffset = (firstJsDay + 6) % 7; // Senin=0 .. Minggu=6
    const daysInMonth = new Date(year, month, 0, 12, 0, 0).getDate();

    let workCount = 0;
    let holCount = 0;
    const overrides: Array<{
      date: string;
      isWorking: boolean;
      defaultWorking: boolean;
      notes: string;
    }> = [];

    const cells: Array<{
      key: string;
      day: number | null;
      dateStr: string;
      isWorking: boolean;
      defaultWorking: boolean;
      isOverride: boolean;
      notes: string;
      isToday: boolean;
    }> = [];

    for (let i = 0; i < firstOffset; i++) {
      cells.push({
        key: `empty-${i}`,
        day: null,
        dateStr: "",
        isWorking: false,
        defaultWorking: false,
        isOverride: false,
        notes: "",
        isToday: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dd = String(d).padStart(2, "0");
      const dateStr = `${safeMonth}-${dd}`;
      const jsDay = new Date(year, month - 1, d, 12, 0, 0).getDay();
      const defaultWorking = jsDay !== 0 && jsDay !== 6;
      const ov = globalMap[dateStr];
      const isWorking = ov ? Boolean(ov.isWorkingDay) : defaultWorking;
      const isOverride = Boolean(ov) && isWorking !== defaultWorking;

      if (isWorking) workCount++;
      else holCount++;
      if (isOverride) {
        overrides.push({
          date: dateStr,
          isWorking,
          defaultWorking,
          notes: ov?.notes || "",
        });
      }

      cells.push({
        key: dateStr,
        day: d,
        dateStr,
        isWorking,
        defaultWorking,
        isOverride,
        notes: ov?.notes || "",
        isToday: dateStr === masterData.today,
      });
    }

    return {
      safeMonth,
      year,
      month,
      monthLabel,
      cells,
      workCount,
      holCount,
      overrides,
      customList,
    };
  }, [calMonth, defaultMonth, schedulesState, masterData.today]);

  const glNameMap = useMemo(() => {
    const m: Record<string, string> = {};
    masterData.groupLeaders.forEach((g) => {
      m[g.glId] = g.fullName;
    });
    return m;
  }, [masterData.groupLeaders]);

  const shiftCalMonth = (delta: number) => {
    let ny = calMeta.year;
    let nm = calMeta.month + delta;
    if (nm < 1) {
      nm = 12;
      ny--;
    }
    if (nm > 12) {
      nm = 1;
      ny++;
    }
    setCalMonth(`${ny}-${String(nm).padStart(2, "0")}`);
  };

  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition ${
                active
                  ? "border-blue-500 bg-blue-600 text-white"
                  : "border-industrial-border bg-industrial-card text-slate-300 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab 0: Group Leader & Excel Import */}
      {tab === "gl" && (
        <SettingsGroupLeaderPanel
          masterData={masterData}
          onDataChanged={onDataChanged}
        />
      )}

      {/* Tab 1: Kalender Kerja & Libur (Tanggalan Interaktif) */}
      {tab === "holidays" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="mes-card space-y-4 p-5 xl:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-industrial-border pb-4">
                <div>
                  <h3 className="font-display text-base font-semibold text-white">
                    Kalender Kerja &amp; Libur — {calMeta.monthLabel}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Default: <strong>Senin–Jumat Masuk Kerja</strong>,{" "}
                    <strong>Sabtu &amp; Minggu Libur</strong>. Klik tanggal mana
                    saja untuk langsung menukar status{" "}
                    <strong>Masuk ↔ Libur</strong>.
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => shiftCalMonth(-1)}
                    className="mes-btn-secondary px-2.5 py-1.5 text-xs"
                    title="Bulan Sebelumnya"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <input
                    type="month"
                    value={calMeta.safeMonth}
                    onChange={(e) => {
                      if (e.target.value) setCalMonth(e.target.value);
                    }}
                    className="mes-input w-auto py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => shiftCalMonth(1)}
                    className="mes-btn-secondary px-2.5 py-1.5 text-xs"
                    title="Bulan Berikutnya"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalMonth(defaultMonth)}
                    className="mes-btn-secondary px-2.5 py-1.5 text-xs"
                  >
                    Bulan Ini
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded border border-emerald-500/50 bg-emerald-500/25" />
                    Masuk Kerja
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded border border-red-500/40 bg-slate-900" />
                    Libur
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                    Diubah Manual
                  </span>
                </div>
                <input
                  type="text"
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  placeholder="Catatan opsional sebelum klik tanggal (mis. Libur Natal / Lembur Sabtu)"
                  className="mes-input py-1.5 text-xs sm:max-w-xs"
                />
              </div>

              <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <span>Sen</span>
                <span>Sel</span>
                <span>Rab</span>
                <span>Kam</span>
                <span>Jum</span>
                <span className="text-red-300/80">Sab</span>
                <span className="text-red-300/80">Min</span>
              </div>

              <div className="grid grid-cols-7 gap-2">
                {calMeta.cells.map((cell) => {
                  if (!cell.day) {
                    return (
                      <div
                        key={cell.key}
                        className="min-h-[68px] rounded-xl border border-transparent bg-industrial-surface/30"
                      />
                    );
                  }
                  const cardCls = cell.isWorking
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-100 hover:border-emerald-400 hover:bg-emerald-500/25"
                    : "border-red-500/30 bg-slate-900/90 text-slate-300 hover:border-amber-400/70 hover:bg-slate-800";
                  return (
                    <button
                      key={cell.key}
                      type="button"
                      disabled={togglingDate === cell.dateStr}
                      onClick={() =>
                        handleToggleCalendarDate(cell.dateStr, !cell.isWorking)
                      }
                      title={`Klik untuk ubah ke ${
                        cell.isWorking ? "Libur" : "Masuk Kerja"
                      }`}
                      className={`flex min-h-[68px] flex-col items-start justify-between rounded-xl border p-2 text-left transition ${cardCls} ${
                        cell.isToday ? "ring-2 ring-blue-400" : ""
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="text-sm font-bold text-white">
                          {cell.day}
                        </span>
                        {cell.isOverride && (
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-amber-400"
                            title="Diubah manual dari aturan default"
                          />
                        )}
                      </div>
                      <div className="mt-1 flex w-full flex-col items-start">
                        {cell.isWorking ? (
                          <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                            Masuk
                          </span>
                        ) : (
                          <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">
                            Libur
                          </span>
                        )}
                        {cell.notes ? (
                          <span
                            className="mt-0.5 w-full truncate text-[9px] text-amber-300"
                            title={cell.notes}
                          >
                            {cell.notes}
                          </span>
                        ) : (
                          cell.isOverride && (
                            <span className="mt-0.5 text-[9px] text-amber-300">
                              Diubah
                            </span>
                          )
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              <div className="mes-card space-y-3 p-5">
                <h4 className="font-display text-sm font-semibold text-white">
                  Ringkasan {calMeta.monthLabel}
                </h4>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5">
                    <p className="text-[10px] uppercase text-emerald-300">
                      Masuk
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-white">
                      {calMeta.workCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-2.5">
                    <p className="text-[10px] uppercase text-red-300">Libur</p>
                    <p className="mt-0.5 text-lg font-bold text-white">
                      {calMeta.holCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5">
                    <p className="text-[10px] uppercase text-amber-300">
                      Diubah
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-white">
                      {calMeta.overrides.length}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mes-card space-y-3 p-5">
                <h4 className="font-display text-sm font-semibold text-white">
                  Daftar Perubahan Bulan Ini
                </h4>
                {calMeta.overrides.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-industrial-border p-4 text-center text-xs text-slate-400">
                    Belum ada perubahan manual di bulan ini. Semua tanggal
                    mengikuti aturan bawaan (Senin–Jumat Masuk, Sabtu–Minggu
                    Libur).
                  </p>
                ) : (
                  <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                    {calMeta.overrides.map((o) => (
                      <div
                        key={o.date}
                        className="flex items-center justify-between gap-2 rounded-lg border border-industrial-border bg-industrial-surface px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white">
                              {o.date}
                            </span>
                            {o.isWorking ? (
                              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                                Masuk Kerja
                              </span>
                            ) : (
                              <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-red-300">
                                Libur
                              </span>
                            )}
                          </div>
                          {o.notes && (
                            <p className="mt-0.5 truncate text-[11px] text-slate-400">
                              {o.notes}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleCalendarDate(
                              o.date,
                              o.defaultWorking,
                              ""
                            )
                          }
                          className="mes-btn-secondary shrink-0 px-2 py-1 text-[11px]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Reset
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <details className="mes-card p-5">
            <summary className="cursor-pointer font-display text-sm font-semibold text-white">
              Jadwal Khusus per Group Leader (Opsional — Izin / Lembur Individu)
            </summary>
            <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-3">
              <form
                onSubmit={handleAddCustomGlSchedule}
                className="space-y-3 rounded-xl border border-industrial-border bg-industrial-surface p-4"
              >
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Tanggal *
                  </label>
                  <input
                    type="date"
                    value={schedDate}
                    onChange={(e) => setSchedDate(e.target.value)}
                    className="mes-input text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Group Leader *
                  </label>
                  <select
                    value={schedGlId}
                    onChange={(e) => setSchedGlId(e.target.value)}
                    className="mes-input text-xs"
                    required
                  >
                    <option value="">Pilih GL</option>
                    {masterData.groupLeaders.map((g) => (
                      <option key={g.glId} value={g.glId}>
                        {g.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={schedWorking}
                    onChange={(e) => setSchedWorking(e.target.checked)}
                  />
                  Wajib Upload (Masuk Kerja / Lembur)
                </label>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Keterangan
                  </label>
                  <input
                    type="text"
                    value={schedNotes}
                    onChange={(e) => setSchedNotes(e.target.value)}
                    placeholder="Contoh: Lembur / Cuti"
                    className="mes-input text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingSched}
                  className="mes-btn-primary w-full py-2 text-xs"
                >
                  {savingSched && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <Plus className="h-3.5 w-3.5" />
                  Simpan Jadwal Khusus GL
                </button>
              </form>

              <div className="lg:col-span-2">
                <div className="mes-table-wrap">
                  <table className="mes-table">
                    <thead>
                      <tr>
                        <th>Tanggal</th>
                        <th>GL</th>
                        <th>Status Kerja</th>
                        <th>Keterangan</th>
                        <th className="text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {calMeta.customList.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="py-6 text-center text-xs text-slate-400"
                          >
                            Belum ada jadwal khusus per Group Leader.
                          </td>
                        </tr>
                      ) : (
                        calMeta.customList.map((s) => (
                          <tr key={s.scheduleId}>
                            <td className="font-semibold text-white">
                              {s.targetDate}
                            </td>
                            <td>{glNameMap[s.glId] || s.glId}</td>
                            <td>
                              {s.isWorkingDay ? (
                                <span className="text-emerald-400">
                                  Wajib Upload
                                </span>
                              ) : (
                                <span className="text-red-300">
                                  Libur / Izin
                                </span>
                              )}
                            </td>
                            <td>{s.notes || "-"}</td>
                            <td className="text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteSchedule(s.scheduleId)
                                }
                                className="rounded p-1.5 text-red-400 hover:bg-red-500/15"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </details>
        </div>
      )}

      {/* Tab 3: Departments & Areas */}
      {tab === "org" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="mes-card space-y-4 p-5">
            <h3 className="font-display text-sm font-semibold text-white">
              Master Departments
            </h3>
            <form onSubmit={handleAddDepartment} className="flex gap-2">
              <input
                type="text"
                placeholder="Kode (PROD)"
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                className="mes-input w-28 py-2 text-xs"
                required
              />
              <input
                type="text"
                placeholder="Nama Department"
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                className="mes-input flex-1 py-2 text-xs"
                required
              />
              <button type="submit" className="mes-btn-primary py-2 text-xs">
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
            <div className="space-y-2">
              {masterData.departments.map((d) => (
                <div
                  key={d.departmentId}
                  className="flex items-center justify-between rounded-lg border border-industrial-border bg-industrial-surface px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-white">{d.name}</span>{" "}
                    <span className="text-blue-400">({d.code})</span>
                  </div>
                  <span className="text-emerald-400">
                    {d.isActive ? "Aktif" : "Nonaktif"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mes-card space-y-4 p-5">
            <h3 className="font-display text-sm font-semibold text-white">
              Master Production Areas
            </h3>
            <form onSubmit={handleAddArea} className="flex flex-wrap gap-2">
              <select
                value={areaDeptId}
                onChange={(e) => setAreaDeptId(e.target.value)}
                className="mes-input w-full py-2 text-xs sm:w-auto"
              >
                {masterData.departments.map((d) => (
                  <option key={d.departmentId} value={d.departmentId}>
                    {d.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Kode (WLD)"
                value={areaCode}
                onChange={(e) => setAreaCode(e.target.value)}
                className="mes-input w-24 py-2 text-xs"
                required
              />
              <input
                type="text"
                placeholder="Nama Area"
                value={areaName}
                onChange={(e) => setAreaName(e.target.value)}
                className="mes-input flex-1 py-2 text-xs"
                required
              />
              <button type="submit" className="mes-btn-primary py-2 text-xs">
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
            <div className="space-y-2">
              {masterData.areas.map((a) => (
                <div
                  key={a.areaId}
                  className="flex items-center justify-between rounded-lg border border-industrial-border bg-industrial-surface px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-white">{a.name}</span>{" "}
                    <span className="text-blue-400">({a.code})</span>
                  </div>
                  <span className="text-slate-400">{a.departmentId}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Audit Logs */}
      {tab === "audit" && (
        <div className="mes-card p-5">
          <h3 className="mb-3 font-display text-sm font-semibold text-white">
            Audit Trail Aktivitas Sistem
          </h3>
          {loadingAudit ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
            </div>
          ) : (
            <div className="mes-table-wrap">
              <table className="mes-table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>User</th>
                    <th>Aksi</th>
                    <th>Modul / Target</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.auditId}>
                      <td className="whitespace-nowrap text-xs">
                        {log.createdAt}
                      </td>
                      <td>
                        <div className="font-medium text-white">
                          {log.userEmail}
                        </div>
                        <div className="text-[10px] text-blue-400">
                          {log.userRole}
                        </div>
                      </td>
                      <td className="font-semibold text-emerald-300">
                        {log.action}
                      </td>
                      <td>
                        <div>{log.targetModule}</div>
                        <div className="text-[10px] text-slate-400">
                          {log.targetId}
                        </div>
                      </td>
                      <td className="text-xs text-slate-300">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
