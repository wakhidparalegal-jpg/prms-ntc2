"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Power,
  Search,
  Trash2,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  ShiftBadge,
  normalizeNikClient,
  normalizeTargetPhotosClient,
} from "@/components/ui/Badge";
import { gasFetch, invalidateCache } from "@/lib/client-cache";
import { useToast } from "@/components/ui/ToastProvider";
import type { GroupLeader, MasterDataResponse, Shift } from "@/types/prms";

const DAYS = [
  { key: "MON", label: "Sen" },
  { key: "TUE", label: "Sel" },
  { key: "WED", label: "Rab" },
  { key: "THU", label: "Kam" },
  { key: "FRI", label: "Jum" },
  { key: "SAT", label: "Sab" },
  { key: "SUN", label: "Min" },
];

export function GroupLeaderModule({
  masterData,
  onDataChanged,
}: {
  masterData: MasterDataResponse;
  onDataChanged: () => void;
}) {
  const { showToast, confirmAction } = useToast();
  const [search, setSearch] = useState("");
  const [areaFilter, setAreaFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<GroupLeader | null>(null);
  const [employeeId, setEmployeeId] = useState("");
  const [fullName, setFullName] = useState("");
  const [departmentId, setDepartmentId] = useState(
    masterData.departments[0]?.departmentId || ""
  );
  const [areaId, setAreaId] = useState(masterData.areas[0]?.areaId || "");
  const [shiftId, setShiftId] = useState(masterData.shifts[0]?.shiftId || "");
  const [targetPhotos, setTargetPhotos] = useState("1");
  const [email, setEmail] = useState("");
  const [reqDays, setReqDays] = useState<string[]>([
    "MON",
    "TUE",
    "WED",
    "THU",
    "FRI",
  ]);
  const [isActive, setIsActive] = useState(true);

  const deptMap = useMemo(() => {
    const m: Record<string, string> = {};
    masterData.departments.forEach((d) => (m[d.departmentId] = d.name));
    return m;
  }, [masterData.departments]);

  const areaMap = useMemo(() => {
    const m: Record<string, string> = {};
    masterData.areas.forEach((a) => (m[a.areaId] = a.name));
    return m;
  }, [masterData.areas]);

  const shiftMap = useMemo(() => {
    const m: Record<string, Shift> = {};
    masterData.shifts.forEach((s) => (m[s.shiftId] = s));
    return m;
  }, [masterData.shifts]);

  const filteredGLs = useMemo(() => {
    return masterData.groupLeaders.filter((g) => {
      if (areaFilter && g.areaId !== areaFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${g.fullName} ${g.employeeId} ${g.email} ${g.glCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [masterData.groupLeaders, areaFilter, search]);

  const openCreate = () => {
    setEditing(null);
    setEmployeeId("");
    setFullName("");
    setDepartmentId(masterData.departments[0]?.departmentId || "");
    setAreaId(masterData.areas[0]?.areaId || "");
    setShiftId(masterData.shifts[0]?.shiftId || "");
    setTargetPhotos("1");
    setEmail("");
    setReqDays(["MON", "TUE", "WED", "THU", "FRI"]);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (gl: GroupLeader) => {
    setEditing(gl);
    setEmployeeId(gl.employeeId);
    setFullName(gl.fullName);
    setDepartmentId(gl.departmentId);
    setAreaId(gl.areaId);
    setShiftId(gl.shiftId);
    setTargetPhotos(String(normalizeTargetPhotosClient(gl.targetPhotos, 1)));
    setEmail(gl.email);
    setReqDays(
      gl.requiredDays
        ? gl.requiredDays.split(",").filter(Boolean)
        : ["MON", "TUE", "WED", "THU", "FRI"]
    );
    setIsActive(gl.isActive);
    setModalOpen(true);
  };

  const toggleDay = (dayKey: string) => {
    setReqDays((prev) =>
      prev.includes(dayKey) ? prev.filter((d) => d !== dayKey) : [...prev, dayKey]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNik = normalizeNikClient(employeeId);
    if (!cleanNik || cleanNik === "-" || !fullName.trim()) {
      showToast("error", "Data Belum Lengkap", "NIK / Employee ID dan Nama wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      await gasFetch("crudGroupLeader", {
        op: editing ? "update" : "create",
        data: {
          glId: editing?.glId,
          employeeId: cleanNik,
          fullName: fullName.trim(),
          departmentId,
          areaId,
          shiftId,
          targetPhotos: normalizeTargetPhotosClient(targetPhotos, 1),
          email: email.trim(),
          requiredDays: reqDays.join(","),
          isActive,
        },
      });
      invalidateCache(["master", "dashboard", "monitoring", "analytics"]);
      showToast(
        "success",
        editing ? "GL Diperbarui" : "GL Ditambahkan",
        `Data Group Leader ${fullName} tersimpan.`
      );
      setModalOpen(false);
      onDataChanged();
    } catch (err) {
      showToast(
        "error",
        "Gagal Menyimpan GL",
        err instanceof Error ? err.message : "Error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGL = async (gl: GroupLeader) => {
    const nikText = normalizeNikClient(gl.employeeId);
    const ok = await confirmAction({
      title: "Hapus Permanen Group Leader?",
      message: `Data "${gl.fullName} (${nikText})" akan dihapus permanen jika belum memiliki riwayat laporan produksi atau akun user terkait.`,
      confirmText: "Ya, Hapus Permanen",
      danger: true,
    });
    if (!ok) return;

    try {
      await gasFetch("crudGroupLeader", {
        op: "delete",
        data: { glId: gl.glId },
      });
      invalidateCache(["master", "dashboard", "monitoring", "analytics"]);
      showToast("success", "GL Dihapus", `Group Leader ${gl.fullName} dihapus permanen.`);
      onDataChanged();
    } catch (err) {
      showToast(
        "error",
        "Tidak Dapat Menghapus GL",
        err instanceof Error ? err.message : "Error"
      );
    }
  };

  const handleToggleStatus = async (gl: GroupLeader) => {
    const ok = await confirmAction({
      title: gl.isActive ? "Nonaktifkan Group Leader?" : "Aktifkan Group Leader?",
      message: `Group Leader ${gl.fullName} (${gl.employeeId}) akan diubah statusnya.`,
      confirmText: gl.isActive ? "Nonaktifkan" : "Aktifkan",
      danger: gl.isActive,
    });
    if (!ok) return;

    try {
      await gasFetch("crudGroupLeader", {
        op: "toggle",
        data: { glId: gl.glId },
      });
      invalidateCache(["master", "dashboard", "monitoring", "analytics"]);
      showToast("success", "Status Diubah", `Status ${gl.fullName} berhasil diperbarui.`);
      onDataChanged();
    } catch (err) {
      showToast(
        "error",
        "Gagal Mengubah Status",
        err instanceof Error ? err.message : "Error"
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="mes-card flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="flex flex-1 flex-wrap gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama GL, Employee ID, kode..."
              className="mes-input py-2 pl-9 text-xs"
            />
          </div>
          <select
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            className="mes-input w-auto py-2 text-xs"
          >
            <option value="">Semua Area Produksi</option>
            {masterData.areas.map((a) => (
              <option key={a.areaId} value={a.areaId}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="mes-btn-primary py-2 text-xs"
        >
          <Plus className="h-4 w-4" />
          Tambah Group Leader
        </button>
      </div>

      <div className="mes-card p-5">
        <div className="mes-table-wrap">
          <table className="mes-table">
            <thead>
              <tr>
                <th>Employee ID</th>
                <th>Nama Group Leader</th>
                <th>Department / Area</th>
                <th>Shift</th>
                <th>Target Foto</th>
                <th>Hari Wajib</th>
                <th>Status</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredGLs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Tidak ada data Group Leader.
                  </td>
                </tr>
              ) : (
                filteredGLs.map((gl) => (
                  <tr key={gl.glId}>
                    <td>
                      <div className="font-semibold text-blue-400">
                        {normalizeNikClient(gl.employeeId)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {gl.glCode}
                      </div>
                    </td>
                    <td>
                      <div className="font-semibold text-white">{gl.fullName}</div>
                      <div className="text-[11px] text-slate-400">{gl.email || "-"}</div>
                    </td>
                    <td>
                      <div>{deptMap[gl.departmentId] || "-"}</div>
                      <div className="text-[11px] text-slate-400">
                        {areaMap[gl.areaId] || "-"}
                      </div>
                    </td>
                    <td>
                      <ShiftBadge
                        shiftCode={shiftMap[gl.shiftId]?.shiftCode}
                        shiftName={shiftMap[gl.shiftId]?.shiftName}
                      />
                    </td>
                    <td>
                      <span className="inline-flex whitespace-nowrap rounded-full border border-blue-500/40 bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-blue-300">
                        {normalizeTargetPhotosClient(gl.targetPhotos, 1)} Foto/Hari
                      </span>
                    </td>
                    <td className="max-w-[160px] text-[11px] text-slate-300">
                      {gl.requiredDays}
                    </td>
                    <td>
                      {gl.isActive ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          AKTIF
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-300">
                          NONAKTIF
                        </span>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(gl)}
                          className="rounded-lg border border-industrial-border bg-industrial-elevated p-2 text-slate-300 hover:border-blue-500 hover:text-white"
                          title="Edit GL"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(gl)}
                          className={`rounded-lg border p-2 ${
                            gl.isActive
                              ? "border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-600 hover:text-white"
                              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-600 hover:text-white"
                          }`}
                          title={gl.isActive ? "Nonaktifkan" : "Aktifkan"}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteGL(gl)}
                          className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-red-300 hover:bg-red-600 hover:text-white"
                          title="Hapus Permanen GL"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Group Leader (${editing.glId})` : "Tambah Group Leader Baru"}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Employee ID *
              </label>
              <input
                type="text"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder="EMP-004"
                className="mes-input"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Nama Group Leader *
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nama lengkap"
                className="mes-input"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Department *
              </label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="mes-input"
              >
                {masterData.departments.map((d) => (
                  <option key={d.departmentId} value={d.departmentId}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Production Area *
              </label>
              <select
                value={areaId}
                onChange={(e) => setAreaId(e.target.value)}
                className="mes-input"
              >
                {masterData.areas
                  .filter((a) => !departmentId || a.departmentId === departmentId)
                  .map((a) => (
                    <option key={a.areaId} value={a.areaId}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Shift *</label>
              <select
                value={shiftId}
                onChange={(e) => setShiftId(e.target.value)}
                className="mes-input"
              >
                {masterData.shifts.map((s) => (
                  <option key={s.shiftId} value={s.shiftId}>
                    {s.shiftName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Target Foto per Hari *
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={targetPhotos}
                onChange={(e) => setTargetPhotos(e.target.value)}
                className="mes-input"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-slate-300">
                Email / Catatan (Opsional)
              </label>
              <input
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="gl@prms.id (opsional)"
                className="mes-input"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs text-slate-300">
              Jadwal Hari Wajib Upload
            </label>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((d) => {
                const checked = reqDays.includes(d.key);
                return (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => toggleDay(d.key)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      checked
                        ? "border-blue-500 bg-blue-600/25 text-white"
                        : "border-industrial-border bg-industrial-surface text-slate-400"
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="mes-btn-secondary"
            >
              Batal
            </button>
            <button type="submit" disabled={saving} className="mes-btn-primary">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Simpan Data GL
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
