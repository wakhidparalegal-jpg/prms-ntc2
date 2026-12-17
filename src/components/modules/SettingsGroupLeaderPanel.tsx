"use client";

import React, { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  Download,
  Edit3,
  Loader2,
  Plus,
  Power,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  ShiftBadge,
  normalizeNikClient,
  normalizeTargetPhotosClient,
} from "@/components/ui/Badge";
import { gasFetch, invalidateCache } from "@/lib/client-cache";
import { exportToExcel } from "@/lib/export-utils";
import { useToast } from "@/components/ui/ToastProvider";
import type { GroupLeader, MasterDataResponse, Shift } from "@/types/prms";

interface ExcelPreviewRow {
  rowNum: number;
  nik: string;
  fullName: string;
  rawShift: string;
  shiftObj: Shift | null;
  rawTarget: string;
  hasExplicitTarget: boolean;
  targetPhotos: number | null;
  action: "TAMBAH" | "UBAH" | "SAMA" | "ERROR";
  note: string;
}

interface ExcelPreviewState {
  fileName: string;
  rows: ExcelPreviewRow[];
  createCount: number;
  updateCount: number;
  sameCount: number;
  errorCount: number;
}

function resolveClientShift(rawShift: string, shifts: Shift[]): Shift | null {
  const val = String(rawShift || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
  if (!val) return null;
  for (const s of shifts) {
    const sId = String(s.shiftId || "").trim().toUpperCase();
    const sCode = String(s.shiftCode || "").trim().toUpperCase();
    const sName = String(s.shiftName || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, " ");
    if (val === sId || val === sCode || val === sName) return s;
    if (
      (val === "SHIFT BLUE" || val === "BLUE") &&
      (sCode === "BLUE" || sName.includes("BLUE"))
    ) {
      return s;
    }
    if (
      (val === "SHIFT RED" || val === "RED") &&
      (sCode === "RED" || sName.includes("RED"))
    ) {
      return s;
    }
  }
  return null;
}

export function SettingsGroupLeaderPanel({
  masterData,
  onDataChanged,
}: {
  masterData: MasterDataResponse;
  onDataChanged: () => void;
}) {
  const { showToast, confirmAction } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState("");
  const [shiftFilter, setShiftFilter] = useState("");
  const [excelPreview, setExcelPreview] = useState<ExcelPreviewState | null>(
    null
  );
  const [applyingImport, setApplyingImport] = useState(false);

  // Add/Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GroupLeader | null>(null);
  const [formNik, setFormNik] = useState("");
  const [formName, setFormName] = useState("");
  const [formShiftId, setFormShiftId] = useState("");
  const [formTargetPhotos, setFormTargetPhotos] = useState("1");
  const [savingForm, setSavingForm] = useState(false);

  const activeShifts = useMemo(
    () => masterData.shifts.filter((s) => s.isActive),
    [masterData.shifts]
  );

  const shiftMap = useMemo(() => {
    const m: Record<string, Shift> = {};
    masterData.shifts.forEach((s) => (m[s.shiftId] = s));
    return m;
  }, [masterData.shifts]);

  const allGLs = masterData.groupLeaders;
  const activeGLs = useMemo(() => allGLs.filter((g) => g.isActive), [allGLs]);

  const blueCount = useMemo(
    () =>
      activeGLs.filter((g) => {
        const s = shiftMap[g.shiftId];
        return (
          s &&
          (String(s.shiftCode).toUpperCase() === "BLUE" ||
            String(s.shiftName).toUpperCase().includes("BLUE"))
        );
      }).length,
    [activeGLs, shiftMap]
  );

  const redCount = useMemo(
    () =>
      activeGLs.filter((g) => {
        const s = shiftMap[g.shiftId];
        return (
          s &&
          (String(s.shiftCode).toUpperCase() === "RED" ||
            String(s.shiftName).toUpperCase().includes("RED"))
        );
      }).length,
    [activeGLs, shiftMap]
  );

  const filteredGLs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allGLs.filter((g) => {
      if (shiftFilter && g.shiftId !== shiftFilter) return false;
      const nikText = normalizeNikClient(g.employeeId);
      if (q && !`${nikText} ${g.fullName}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allGLs, shiftFilter, search]);

  const handleDownloadTemplate = () => {
    const rowsToExport: Record<string, string | number>[] =
      allGLs.length > 0
        ? allGLs.map((g) => {
            const s = shiftMap[g.shiftId];
            const sVal = s
              ? String(s.shiftCode || "").toUpperCase() || s.shiftName
              : "BLUE";
            return {
              NIK: normalizeNikClient(g.employeeId),
              NAMA: g.fullName,
              SHIFT: sVal,
              "TARGET FOTO": normalizeTargetPhotosClient(g.targetPhotos, 1),
            };
          })
        : [
            { NIK: "00544", NAMA: "Sutrisno", SHIFT: "RED", "TARGET FOTO": 3 },
            {
              NIK: "04536",
              NAMA: "M. Hendrawan",
              SHIFT: "BLUE",
              "TARGET FOTO": 3,
            },
          ];
    exportToExcel(
      "Master_Group_Leader_NIK_NAMA_SHIFT",
      "GroupLeader",
      rowsToExport
    );
    showToast(
      "success",
      "Export Excel Berhasil",
      "Master_Group_Leader_NIK_NAMA_SHIFT.xlsx diunduh."
    );
  };

  const handleExcelFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(new Uint8Array(buf), { type: "array" });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) throw new Error("File Excel tidak memiliki sheet.");

      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        wb.Sheets[firstSheet],
        { defval: "", raw: false }
      );
      if (!rawJson.length) {
        throw new Error("Sheet Excel kosong (tidak ada baris data).");
      }

      const existingByNik: Record<string, GroupLeader> = {};
      allGLs.forEach((g) => {
        const k = normalizeNikClient(g.employeeId).toLowerCase();
        if (k && !existingByNik[k]) existingByNik[k] = g;
      });

      const seenNiks = new Set<string>();
      const parsedRows: ExcelPreviewRow[] = [];
      let createCount = 0;
      let updateCount = 0;
      let sameCount = 0;
      let errorCount = 0;

      rawJson.forEach((rowObj, idx) => {
        const normMap: Record<string, unknown> = {};
        Object.keys(rowObj).forEach((key) => {
          const cleanKey = String(key || "")
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "");
          normMap[cleanKey] = rowObj[key];
        });

        const rawNik = String(
          normMap.NIK ??
            normMap.EMPLOYEEID ??
            normMap.IDKARYAWAN ??
            normMap.NOINDUK ??
            ""
        ).trim();
        const nik = rawNik ? normalizeNikClient(rawNik) : "";
        const fullName = String(
          normMap.NAMA ??
            normMap.NAMAGROUPLEADER ??
            normMap.NAMAGL ??
            normMap.FULLNAME ??
            normMap.NAME ??
            ""
        ).trim();
        const rawShift = String(
          normMap.SHIFT ??
            normMap.SHIFTREDBLUE ??
            normMap.KODESHIFT ??
            normMap.SHIFTNAME ??
            ""
        ).trim();
        const rawTargetVal =
          normMap.TARGETFOTO ??
          normMap.TARGETPHOTOS ??
          normMap.TARGET ??
          normMap.JMLFOTO ??
          normMap.JUMLAHFOTO ??
          "";
        const rawTarget = String(rawTargetVal).trim();
        const hasExplicitTarget = rawTarget !== "";
        const parsedTarget = hasExplicitTarget ? parseInt(rawTarget, 10) : null;

        if (!nik && !fullName && !rawShift && !rawTarget) return;

        const shiftObj = resolveClientShift(rawShift, activeShifts);
        const rowNum = idx + 2;
        let action: ExcelPreviewRow["action"] = "TAMBAH";
        let note = "Group Leader baru akan ditambahkan";

        if (!nik || nik === "-") {
          action = "ERROR";
          note = "Kolom NIK kosong";
        } else if (!fullName) {
          action = "ERROR";
          note = "Kolom NAMA kosong";
        } else if (!shiftObj) {
          action = "ERROR";
          note = "Shift tidak valid (gunakan RED atau BLUE)";
        } else if (
          hasExplicitTarget &&
          (parsedTarget === null || Number.isNaN(parsedTarget) || parsedTarget < 1)
        ) {
          action = "ERROR";
          note = "Target Foto harus angka minimal 1";
        } else if (seenNiks.has(nik.toLowerCase())) {
          action = "ERROR";
          note = "NIK duplikat di dalam file Excel";
        } else {
          seenNiks.add(nik.toLowerCase());
          const cur = existingByNik[nik.toLowerCase()];
          if (cur) {
            const diffParts: string[] = [];
            if (String(cur.fullName || "").trim() !== fullName) {
              diffParts.push(`Nama: ${cur.fullName} -> ${fullName}`);
            }
            if (String(cur.shiftId || "").trim() !== shiftObj.shiftId) {
              const oldShift = shiftMap[cur.shiftId];
              diffParts.push(
                `Shift: ${oldShift ? oldShift.shiftCode : "-"} -> ${shiftObj.shiftCode}`
              );
            }
            const curTarget = normalizeTargetPhotosClient(cur.targetPhotos, 1);
            if (
              hasExplicitTarget &&
              parsedTarget !== null &&
              parsedTarget !== curTarget
            ) {
              diffParts.push(`Target: ${curTarget} -> ${parsedTarget} foto`);
            }
            if (
              diffParts.length > 0 ||
              normalizeNikClient(cur.employeeId) !== nik
            ) {
              action = "UBAH";
              note = diffParts.length
                ? diffParts.join(" | ")
                : "Format NIK diperbarui";
            } else {
              action = "SAMA";
              note = "Tidak ada perubahan";
            }
          }
        }

        if (action === "TAMBAH") createCount++;
        else if (action === "UBAH") updateCount++;
        else if (action === "ERROR") errorCount++;
        else sameCount++;

        parsedRows.push({
          rowNum,
          nik,
          fullName,
          rawShift,
          shiftObj,
          rawTarget,
          hasExplicitTarget,
          targetPhotos:
            parsedTarget !== null && !Number.isNaN(parsedTarget) && parsedTarget >= 1
              ? parsedTarget
              : null,
          action,
          note,
        });
      });

      if (!parsedRows.length) {
        throw new Error(
          "Tidak ditemukan kolom NIK, NAMA, dan SHIFT yang valid."
        );
      }

      setExcelPreview({
        fileName: file.name,
        rows: parsedRows,
        createCount,
        updateCount,
        sameCount,
        errorCount,
      });
    } catch (err) {
      showToast(
        "error",
        "Gagal Membaca Excel",
        err instanceof Error ? err.message : "Format file tidak didukung."
      );
    }
  };

  const handleApplyImport = async () => {
    if (!excelPreview || excelPreview.errorCount > 0) return;
    const payloadItems = excelPreview.rows
      .filter((r) => (r.action === "TAMBAH" || r.action === "UBAH") && r.shiftObj)
      .map((r) => ({
        nik: r.nik,
        fullName: r.fullName,
        shift: r.shiftObj!.shiftId,
        ...(r.hasExplicitTarget && r.targetPhotos
          ? { targetPhotos: r.targetPhotos }
          : {}),
      }));

    if (!payloadItems.length) {
      showToast(
        "info",
        "Tidak Ada Perubahan",
        "Semua data sudah sama dengan database."
      );
      return;
    }

    setApplyingImport(true);
    try {
      await gasFetch("bulkUpsertGroupLeaders", { items: payloadItems });
      invalidateCache(["master", "dashboard", "monitoring", "analytics"]);
      showToast(
        "success",
        "Import Excel Diproses",
        `${payloadItems.length} data Group Leader diterapkan.`
      );
      setExcelPreview(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      onDataChanged();
    } catch (err) {
      showToast(
        "error",
        "Gagal Import Excel",
        err instanceof Error ? err.message : "Error"
      );
    } finally {
      setApplyingImport(false);
    }
  };

  const openModalForm = (gl: GroupLeader | null) => {
    setEditing(gl);
    setFormNik(gl ? normalizeNikClient(gl.employeeId) : "");
    setFormName(gl ? gl.fullName : "");
    setFormShiftId(gl ? gl.shiftId : activeShifts[0]?.shiftId || "");
    setFormTargetPhotos(String(normalizeTargetPhotosClient(gl?.targetPhotos, 1)));
    setModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const nik = normalizeNikClient(formNik);
    if (!nik || nik === "-" || !formName.trim() || !formShiftId) {
      showToast(
        "error",
        "Data Belum Lengkap",
        "NIK (5 digit), Nama Group Leader, dan Shift wajib diisi."
      );
      return;
    }

    const defDept =
      masterData.departments.find((d) => d.isActive)?.departmentId || "DEPT-01";
    const defArea =
      masterData.areas.find((a) => a.isActive)?.areaId || "AREA-01";

    setSavingForm(true);
    try {
      await gasFetch("crudGroupLeader", {
        op: editing ? "update" : "create",
        data: {
          glId: editing?.glId || "",
          employeeId: nik,
          fullName: formName.trim(),
          departmentId: editing ? editing.departmentId : defDept,
          areaId: editing ? editing.areaId : defArea,
          shiftId: formShiftId,
          targetPhotos: normalizeTargetPhotosClient(formTargetPhotos, 1),
          email: editing ? editing.email : "",
          requiredDays: editing
            ? editing.requiredDays
            : "MON,TUE,WED,THU,FRI",
          isActive: editing ? editing.isActive : true,
        },
      });
      invalidateCache(["master", "dashboard", "monitoring", "analytics"]);
      showToast(
        "success",
        "Tersimpan",
        "Data Group Leader & Shift berhasil diperbarui."
      );
      setModalOpen(false);
      onDataChanged();
    } catch (err) {
      showToast(
        "error",
        "Gagal Menyimpan",
        err instanceof Error ? err.message : "Error"
      );
    } finally {
      setSavingForm(false);
    }
  };

  const handleToggle = async (gl: GroupLeader) => {
    const ok = await confirmAction({
      title: "Ubah Status Group Leader?",
      message: `Status aktif ${gl.fullName} (${normalizeNikClient(gl.employeeId)}) akan diubah.`,
      confirmText: "Ya, Ubah",
      danger: true,
    });
    if (!ok) return;
    try {
      await gasFetch("crudGroupLeader", { op: "toggle", data: { glId: gl.glId } });
      invalidateCache(["master", "dashboard", "monitoring", "analytics"]);
      showToast("success", "Status Diubah", "Data Group Leader diperbarui.");
      onDataChanged();
    } catch (err) {
      showToast(
        "error",
        "Gagal Mengubah Status",
        err instanceof Error ? err.message : "Error"
      );
    }
  };

  const handleDelete = async (gl: GroupLeader) => {
    const label = `${gl.fullName} (${normalizeNikClient(gl.employeeId)})`;
    const ok = await confirmAction({
      title: "Hapus Permanen Group Leader?",
      message: `Data "${label}" akan dihapus permanen dari database jika belum memiliki riwayat laporan atau akun user terkait.`,
      confirmText: "Ya, Hapus Permanen",
      danger: true,
    });
    if (!ok) return;
    try {
      await gasFetch("crudGroupLeader", { op: "delete", data: { glId: gl.glId } });
      invalidateCache(["master", "dashboard", "monitoring", "analytics"]);
      showToast(
        "success",
        "Data Dihapus",
        "Group Leader berhasil dihapus permanen."
      );
      onDataChanged();
    } catch (err) {
      showToast(
        "error",
        "Tidak Dapat Menghapus GL",
        err instanceof Error ? err.message : "Error"
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="mes-card p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">
            Total GL Aktif
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-white">
            {activeGLs.length}
          </p>
          <p className="text-[11px] text-slate-400">
            Dari {allGLs.length} terdaftar
          </p>
        </div>
        <div className="mes-card p-4">
          <p className="text-[11px] uppercase tracking-wider text-blue-300">
            Shift BLUE
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-blue-400">
            {blueCount}
          </p>
          <p className="text-[11px] text-slate-400">Group Leader aktif</p>
        </div>
        <div className="mes-card p-4">
          <p className="text-[11px] uppercase tracking-wider text-red-300">
            Shift RED
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-red-400">
            {redCount}
          </p>
          <p className="text-[11px] text-slate-400">Group Leader aktif</p>
        </div>
      </div>

      {/* Upload Excel Section */}
      <div className="mes-card space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Upload Excel Group Leader (NIK, NAMA, SHIFT, TARGET FOTO)
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Gunakan kolom <code className="text-blue-400">NIK</code>,{" "}
              <code className="text-blue-400">NAMA</code>,{" "}
              <code className="text-blue-400">SHIFT</code> (
              <code className="text-red-300">RED</code> /{" "}
              <code className="text-blue-300">BLUE</code>), dan opsional{" "}
              <code className="text-emerald-300">TARGET FOTO</code> (default 1).
              NIK yang sudah ada otomatis diperbarui; NIK baru akan ditambahkan.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="mes-btn-secondary py-2 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Download Excel Data GL
            </button>
            <label className="mes-btn-primary cursor-pointer py-2 text-xs">
              <Upload className="h-3.5 w-3.5" />
              <span>Pilih File Excel (.xlsx)</span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleExcelFileChange}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {/* Excel Preview */}
        {excelPreview && (
          <div className="space-y-3 rounded-xl border border-industrial-border bg-industrial-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <span className="font-semibold text-white">
                  Pratinjau File:{" "}
                </span>
                <span className="text-blue-400">{excelPreview.fileName}</span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-300">
                  Tambah: {excelPreview.createCount}
                </span>
                <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 font-semibold text-amber-300">
                  Ubah: {excelPreview.updateCount}
                </span>
                <span className="rounded-full border border-slate-600/50 bg-slate-700/30 px-2.5 py-0.5 font-semibold text-slate-300">
                  Sama: {excelPreview.sameCount}
                </span>
                {excelPreview.errorCount > 0 && (
                  <span className="rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 font-semibold text-red-300">
                    Error: {excelPreview.errorCount}
                  </span>
                )}
              </div>
            </div>

            <div className="mes-table-wrap max-h-72 overflow-y-auto">
              <table className="mes-table">
                <thead>
                  <tr>
                    <th>Baris</th>
                    <th>NIK</th>
                    <th>NAMA</th>
                    <th>SHIFT</th>
                    <th>TARGET FOTO</th>
                    <th>Status</th>
                    <th>Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {excelPreview.rows.map((r) => (
                    <tr key={`${r.rowNum}-${r.nik}`}>
                      <td className="text-slate-400">{r.rowNum}</td>
                      <td className="font-semibold text-blue-400">
                        {r.nik || "-"}
                      </td>
                      <td className="text-white">{r.fullName || "-"}</td>
                      <td>
                        {r.shiftObj ? (
                          <ShiftBadge
                            shiftCode={r.shiftObj.shiftCode}
                            shiftName={r.shiftObj.shiftName}
                          />
                        ) : (
                          <span className="text-red-300">
                            {r.rawShift || "-"}
                          </span>
                        )}
                      </td>
                      <td className="text-xs text-slate-200">
                        {r.hasExplicitTarget ? (
                          r.targetPhotos ? (
                            `${r.targetPhotos} Foto`
                          ) : (
                            <span className="text-red-300">
                              {r.rawTarget || "-"}
                            </span>
                          )
                        ) : (
                          <span className="text-slate-400">Default/Tetap</span>
                        )}
                      </td>
                      <td>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            r.action === "TAMBAH"
                              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                              : r.action === "UBAH"
                                ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                                : r.action === "ERROR"
                                  ? "border-red-500/40 bg-red-500/15 text-red-300"
                                  : "border-slate-600/50 bg-slate-700/30 text-slate-300"
                          }`}
                        >
                          {r.action}
                        </span>
                      </td>
                      <td
                        className={`text-xs ${
                          r.action === "ERROR"
                            ? "text-red-300"
                            : "text-slate-300"
                        }`}
                      >
                        {r.note}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {excelPreview.errorCount > 0 && (
              <p className="text-xs text-red-300">
                Perbaiki baris yang bertanda ERROR di file Excel Anda sebelum
                menyimpan.
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setExcelPreview(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="mes-btn-secondary py-1.5 text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  applyingImport ||
                  excelPreview.errorCount > 0 ||
                  excelPreview.createCount + excelPreview.updateCount === 0
                }
                onClick={handleApplyImport}
                className="mes-btn-emerald py-1.5 text-xs"
              >
                {applyingImport && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Simpan Perubahan ke Database
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Table Section */}
      <div className="mes-card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap gap-2.5">
            <div className="relative min-w-[200px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari NIK atau Nama GL..."
                className="mes-input py-1.5 pl-8 text-xs"
              />
            </div>
            <select
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
              className="mes-input w-auto py-1.5 text-xs"
            >
              <option value="">Semua Shift</option>
              {activeShifts.map((s) => (
                <option key={s.shiftId} value={s.shiftId}>
                  {s.shiftName} ({s.shiftCode})
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => openModalForm(null)}
            className="mes-btn-emerald py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Group Leader
          </button>
        </div>

        <div className="mes-table-wrap">
          <table className="mes-table">
            <thead>
              <tr>
                <th>NIK</th>
                <th>Nama Group Leader</th>
                <th>Shift (RED/BLUE)</th>
                <th>Target Foto</th>
                <th>Status</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredGLs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Tidak ada data Group Leader yang sesuai.
                  </td>
                </tr>
              ) : (
                filteredGLs.map((gl) => {
                  const sObj = shiftMap[gl.shiftId];
                  const targetPhotos = normalizeTargetPhotosClient(
                    gl.targetPhotos,
                    1
                  );
                  return (
                    <tr key={gl.glId}>
                      <td className="whitespace-nowrap font-semibold text-blue-400">
                        {normalizeNikClient(gl.employeeId)}
                      </td>
                      <td className="font-semibold text-white">
                        {gl.fullName}
                      </td>
                      <td>
                        <ShiftBadge
                          shiftCode={sObj?.shiftCode}
                          shiftName={sObj?.shiftName}
                        />
                      </td>
                      <td>
                        <span className="inline-flex whitespace-nowrap rounded-full border border-blue-500/40 bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-blue-300">
                          {targetPhotos} Foto/Hari
                        </span>
                      </td>
                      <td>
                        {gl.isActive ? (
                          <span className="inline-flex rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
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
                            onClick={() => openModalForm(gl)}
                            className="mes-btn-secondary px-2.5 py-1 text-xs"
                          >
                            <Edit3 className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggle(gl)}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                              gl.isActive
                                ? "border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                                : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-600 hover:text-white"
                            }`}
                          >
                            <Power className="mr-1 inline h-3 w-3" />
                            {gl.isActive ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(gl)}
                            className="mes-btn-danger px-2.5 py-1 text-xs"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Ringkas Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? `Edit Group Leader (${normalizeNikClient(editing.employeeId)})`
            : "Tambah Group Leader Baru"
        }
        subtitle="Data NIK (5 digit), Nama, Shift (RED / BLUE), dan Target Foto"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveForm} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              NIK (5 Digit) *
            </label>
            <input
              type="text"
              value={formNik}
              onChange={(e) => setFormNik(e.target.value)}
              placeholder="Contoh: 00544"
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
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="Contoh: Budi Santoso"
              className="mes-input"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              Shift (RED / BLUE) *
            </label>
            <select
              value={formShiftId}
              onChange={(e) => setFormShiftId(e.target.value)}
              className="mes-input"
            >
              {activeShifts.map((s) => (
                <option key={s.shiftId} value={s.shiftId}>
                  {s.shiftCode} — {s.shiftName}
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
              value={formTargetPhotos}
              onChange={(e) => setFormTargetPhotos(e.target.value)}
              placeholder="Contoh: 5"
              className="mes-input"
              required
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Jumlah foto laporan produksi yang harus diupload per hari kerja.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="mes-btn-secondary py-2 text-xs"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingForm}
              className="mes-btn-primary py-2 text-xs"
            >
              {savingForm && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Simpan Data GL
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
