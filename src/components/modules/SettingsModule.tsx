"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  CalendarOff,
  Clock,
  Loader2,
  Plus,
  Save,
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
  SettingsTab,
  Shift,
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

  // Shift editing state
  const [shiftsDraft, setShiftsDraft] = useState<Shift[]>(masterData.shifts);
  const [savingShiftId, setSavingShiftId] = useState<string | null>(null);

  useEffect(() => {
    setShiftsDraft(masterData.shifts);
  }, [masterData.shifts]);

  // Holiday / custom schedule state
  const [schedDate, setSchedDate] = useState(masterData.today);
  const [schedType, setSchedType] = useState<"HOLIDAY" | "CUSTOM">("HOLIDAY");
  const [schedGlId, setSchedGlId] = useState("");
  const [schedWorking, setSchedWorking] = useState(false);
  const [schedDeadline, setSchedDeadline] = useState("");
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

  const handleSaveShift = async (shift: Shift) => {
    setSavingShiftId(shift.shiftId);
    try {
      await gasFetch("updateShift", {
        shiftId: shift.shiftId,
        shiftName: shift.shiftName,
        startTime: shift.startTime,
        endTime: shift.endTime,
        deadlineTime: shift.deadlineTime,
        graceMinutes: shift.graceMinutes,
        isActive: shift.isActive,
      });
      invalidateCache(["master", "dashboard", "monitoring", "analytics"]);
      showToast("success", "Shift Disimpan", `Batas waktu ${shift.shiftName} diperbarui.`);
      onDataChanged();
    } catch (err) {
      showToast(
        "error",
        "Gagal Menyimpan Shift",
        err instanceof Error ? err.message : "Error"
      );
    } finally {
      setSavingShiftId(null);
    }
  };

  const handleAddSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSched(true);
    try {
      await gasFetch("crudSchedule", {
        op: "create",
        data: {
          scheduleType: schedType,
          targetDate: schedDate,
          glId: schedType === "CUSTOM" ? schedGlId : "",
          isWorkingDay: schedType === "HOLIDAY" ? false : schedWorking,
          customDeadline: schedType === "CUSTOM" ? schedDeadline : "",
          notes: schedNotes.trim(),
        },
      });
      invalidateCache(["master", "dashboard", "monitoring", "analytics"]);
      showToast("success", "Jadwal Ditambahkan", "Kalender jadwal diperbarui.");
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
    { id: "shifts", label: "Deadline & Shift", icon: Clock },
    { id: "holidays", label: "Kalender Libur & Jadwal", icon: CalendarOff },
    { id: "org", label: "Department & Area", icon: Building2 },
    { id: "audit", label: "Audit Logs", icon: ShieldAlert },
  ];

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

      {/* Tab 1: Shifts & Deadlines */}
      {tab === "shifts" && (
        <div className="mes-card space-y-4 p-5">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Pengaturan Jam Kerja & Batas Waktu Upload per Shift
            </h3>
            <p className="text-xs text-slate-400">
              Laporan yang diunggah melewati Deadline + Grace Minutes akan
              otomatis berstatus LATE.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {shiftsDraft.map((s) => (
              <div
                key={s.shiftId}
                className="rounded-xl border border-industrial-border bg-industrial-surface p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold text-white">
                    {s.shiftName}
                  </span>
                  <span className="text-xs text-blue-400">{s.shiftId}</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Jam Mulai
                    </label>
                    <input
                      type="time"
                      value={s.startTime}
                      onChange={(e) =>
                        setShiftsDraft((prev) =>
                          prev.map((item) =>
                            item.shiftId === s.shiftId
                              ? { ...item, startTime: e.target.value }
                              : item
                          )
                        )
                      }
                      className="mes-input py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Jam Selesai
                    </label>
                    <input
                      type="time"
                      value={s.endTime}
                      onChange={(e) =>
                        setShiftsDraft((prev) =>
                          prev.map((item) =>
                            item.shiftId === s.shiftId
                              ? { ...item, endTime: e.target.value }
                              : item
                          )
                        )
                      }
                      className="mes-input py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Deadline Upload
                    </label>
                    <input
                      type="time"
                      value={s.deadlineTime}
                      onChange={(e) =>
                        setShiftsDraft((prev) =>
                          prev.map((item) =>
                            item.shiftId === s.shiftId
                              ? { ...item, deadlineTime: e.target.value }
                              : item
                          )
                        )
                      }
                      className="mes-input py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Toleransi (Menit)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={180}
                      value={s.graceMinutes}
                      onChange={(e) =>
                        setShiftsDraft((prev) =>
                          prev.map((item) =>
                            item.shiftId === s.shiftId
                              ? { ...item, graceMinutes: Number(e.target.value) }
                              : item
                          )
                        )
                      }
                      className="mes-input py-1.5 text-xs"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingShiftId === s.shiftId}
                  onClick={() => handleSaveShift(s)}
                  className="mes-btn-primary w-full py-2 text-xs"
                >
                  {savingShiftId === s.shiftId ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Simpan Pengaturan {s.shiftName}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Holiday & Custom Schedule */}
      {tab === "holidays" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleAddSchedule}
            className="mes-card space-y-4 p-5"
          >
            <h3 className="font-display text-sm font-semibold text-white">
              Tambah Hari Libur / Jadwal Khusus
            </h3>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Tipe</label>
              <select
                value={schedType}
                onChange={(e) =>
                  setSchedType(e.target.value as "HOLIDAY" | "CUSTOM")
                }
                className="mes-input text-xs"
              >
                <option value="HOLIDAY">Hari Libur Nasional / Pabrik</option>
                <option value="CUSTOM">Jadwal Khusus per Group Leader</option>
              </select>
            </div>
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
            {schedType === "CUSTOM" && (
              <>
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
                  Wajib Upload (Hari Kerja Tambahan / Lembur)
                </label>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Custom Deadline (Opsional)
                  </label>
                  <input
                    type="time"
                    value={schedDeadline}
                    onChange={(e) => setSchedDeadline(e.target.value)}
                    className="mes-input text-xs"
                  />
                </div>
              </>
            )}
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Keterangan
              </label>
              <input
                type="text"
                value={schedNotes}
                onChange={(e) => setSchedNotes(e.target.value)}
                placeholder="Misal: Libur Natal / Cuti Bersama"
                className="mes-input text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={savingSched}
              className="mes-btn-primary w-full py-2 text-xs"
            >
              {savingSched && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <Plus className="h-3.5 w-3.5" />
              Tambahkan ke Kalender
            </button>
          </form>

          <div className="mes-card p-5 lg:col-span-2">
            <h3 className="mb-3 font-display text-sm font-semibold text-white">
              Daftar Hari Libur & Override Jadwal
            </h3>
            <div className="mes-table-wrap">
              <table className="mes-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Tipe</th>
                    <th>GL</th>
                    <th>Status Kerja</th>
                    <th>Keterangan</th>
                    <th className="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {masterData.schedules.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        Belum ada hari libur atau jadwal khusus tercatat.
                      </td>
                    </tr>
                  ) : (
                    masterData.schedules.map((s) => (
                      <tr key={s.scheduleId}>
                        <td className="font-semibold text-white">
                          {s.targetDate}
                        </td>
                        <td>{s.scheduleType}</td>
                        <td>{s.glId || "Semua GL"}</td>
                        <td>
                          {s.isWorkingDay ? (
                            <span className="text-emerald-400">Wajib Upload</span>
                          ) : (
                            <span className="text-amber-300">Libur / Off</span>
                          )}
                        </td>
                        <td>{s.notes || "-"}</td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteSchedule(s.scheduleId)}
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
