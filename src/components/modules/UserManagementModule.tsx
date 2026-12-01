"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Edit3,
  KeyRound,
  Loader2,
  Plus,
  Power,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { gasFetch, invalidateCache } from "@/lib/client-cache";
import { useToast } from "@/components/ui/ToastProvider";
import type { MasterDataResponse, UserAccount, UserRole } from "@/types/prms";

export function UserManagementModule({
  masterData,
  onDataChanged,
}: {
  masterData: MasterDataResponse;
  onDataChanged: () => void;
}) {
  const { showToast, confirmAction } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [resetModalUser, setResetModalUser] = useState<UserAccount | null>(null);
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<UserAccount | null>(null);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("GROUP LEADER");
  const [glId, setGlId] = useState(masterData.groupLeaders[0]?.glId || "");
  const [newPassword, setNewPassword] = useState("");

  const openCreate = () => {
    setEditing(null);
    setEmail("");
    setFullName("");
    setPassword("");
    setRole("GROUP LEADER");
    setGlId(masterData.groupLeaders[0]?.glId || "");
    setModalOpen(true);
  };

  const openEdit = (u: UserAccount) => {
    setEditing(u);
    setEmail(u.email);
    setFullName(u.fullName);
    setPassword("");
    setRole(u.role);
    setGlId(u.glId || masterData.groupLeaders[0]?.glId || "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await gasFetch("crudUser", {
        op: editing ? "update" : "create",
        data: {
          userId: editing?.userId,
          email: email.trim(),
          fullName: fullName.trim(),
          password,
          role,
          glId: role === "GROUP LEADER" ? glId : "",
        },
      });
      invalidateCache(["master"]);
      showToast(
        "success",
        editing ? "Akun Diperbarui" : "Akun Dibuat",
        `Akun ${email} berhasil disimpan.`
      );
      setModalOpen(false);
      onDataChanged();
    } catch (err) {
      showToast(
        "error",
        "Gagal Menyimpan Akun",
        err instanceof Error ? err.message : "Error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalUser) return;
    setSaving(true);
    try {
      await gasFetch("crudUser", {
        op: "resetPassword",
        data: { userId: resetModalUser.userId, password: newPassword },
      });
      showToast(
        "success",
        "Password Direset",
        `Password untuk ${resetModalUser.email} berhasil diubah.`
      );
      setResetModalUser(null);
      setNewPassword("");
    } catch (err) {
      showToast(
        "error",
        "Gagal Reset Password",
        err instanceof Error ? err.message : "Error"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (u: UserAccount) => {
    const ok = await confirmAction({
      title: u.isActive ? "Nonaktifkan User?" : "Aktifkan User?",
      message: `Akun ${u.email} (${u.role}) akan diubah status aktifnya.`,
      confirmText: u.isActive ? "Nonaktifkan" : "Aktifkan",
      danger: u.isActive,
    });
    if (!ok) return;

    try {
      await gasFetch("crudUser", { op: "toggle", data: { userId: u.userId } });
      invalidateCache(["master"]);
      showToast("success", "Status Diubah", `Status ${u.email} diperbarui.`);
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
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Manajemen Akun & Role Akses
          </h2>
          <p className="text-xs text-slate-400">
            Kelola akun ADMIN, MANAGEMENT, dan GROUP LEADER (password terenkripsi SHA-256 + salt)
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="mes-btn-primary py-2 text-xs"
        >
          <Plus className="h-4 w-4" />
          Tambah Akun User
        </button>
      </div>

      <div className="mes-card p-5">
        <div className="mes-table-wrap">
          <table className="mes-table">
            <thead>
              <tr>
                <th>User ID</th>
                <th>Nama & Email</th>
                <th>Role</th>
                <th>Tautan GL</th>
                <th>Login Terakhir</th>
                <th>Status</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {masterData.users.map((u) => {
                const gl = masterData.groupLeaders.find(
                  (g) => g.glId === u.glId
                );
                return (
                  <tr key={u.userId}>
                    <td className="font-semibold text-blue-400">{u.userId}</td>
                    <td>
                      <div className="font-semibold text-white">{u.fullName}</div>
                      <div className="text-[11px] text-slate-400">{u.email}</div>
                    </td>
                    <td>
                      <span className="rounded-md border border-blue-500/30 bg-blue-500/15 px-2 py-0.5 text-[11px] font-semibold text-blue-300">
                        {u.role}
                      </span>
                    </td>
                    <td>{gl ? `${gl.fullName} (${gl.glId})` : "-"}</td>
                    <td className="text-xs text-slate-400">
                      {u.lastLoginAt || "-"}
                    </td>
                    <td>
                      {u.isActive ? (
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
                          onClick={() => openEdit(u)}
                          className="rounded-lg border border-industrial-border bg-industrial-elevated p-2 text-slate-300 hover:border-blue-500 hover:text-white"
                          title="Edit User"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetModalUser(u);
                            setNewPassword("");
                          }}
                          className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-amber-300 hover:bg-amber-600 hover:text-white"
                          title="Reset Password"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(u)}
                          className={`rounded-lg border p-2 ${
                            u.isActive
                              ? "border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-600 hover:text-white"
                              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-600 hover:text-white"
                          }`}
                          title={u.isActive ? "Nonaktifkan" : "Aktifkan"}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit User Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Akun (${editing.userId})` : "Buat Akun Baru"}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              Nama Lengkap *
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mes-input"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">Email *</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mes-input"
              required
            />
          </div>
          {!editing && (
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Password Awal (Min. 6 Karakter) *
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                className="mes-input"
                required
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs text-slate-300">Role *</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="mes-input"
            >
              <option value="ADMIN">ADMIN (Full Access)</option>
              <option value="MANAGEMENT">MANAGEMENT (View & Download)</option>
              <option value="GROUP LEADER">
                GROUP LEADER (Upload & Laporan Sendiri)
              </option>
            </select>
          </div>
          {role === "GROUP LEADER" && (
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                Tautkan ke Group Leader *
              </label>
              <select
                value={glId}
                onChange={(e) => setGlId(e.target.value)}
                className="mes-input"
                required
              >
                {masterData.groupLeaders.map((g) => (
                  <option key={g.glId} value={g.glId}>
                    {g.fullName} ({g.employeeId})
                  </option>
                ))}
              </select>
            </div>
          )}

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
              Simpan Akun
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetModalUser)}
        onClose={() => setResetModalUser(null)}
        title={`Reset Password — ${resetModalUser?.email || ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              Password Baru (Min. 6 Karakter) *
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={6}
              className="mes-input"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetModalUser(null)}
              className="mes-btn-secondary"
            >
              Batal
            </button>
            <button type="submit" disabled={saving} className="mes-btn-primary">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Simpan Password Baru
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
