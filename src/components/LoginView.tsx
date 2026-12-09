"use client";

import React, { useState } from "react";
import {
  Activity,
  Eye,
  EyeOff,
  Factory,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import { BrandLogo } from "@/components/BrandLogo";
import type { SessionUser } from "@/types/prms";

export function LoginView({
  onLoginSuccess,
  compact = false,
}: {
  onLoginSuccess: (user: SessionUser) => void;
  compact?: boolean;
}) {
  const { showToast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!email.trim() || !password) {
      setErrorMsg("User dan password wajib diisi.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        user?: SessionUser;
        error?: string;
      };

      if (!data.ok || !data.user) {
        setErrorMsg(data.error || "Login gagal. Periksa kredensial Anda.");
        return;
      }

      showToast("success", "Login Berhasil", `Selamat datang, ${data.user.fullName}`);
      onLoginSuccess(data.user);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal terhubung ke server."
      );
    } finally {
      setLoading(false);
    }
  };

  const formContent = (
    <>
      {!compact && (
        <>
          <h2 className="font-display text-xl font-semibold text-white">
            Masuk ke Sistem PRMS
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Gunakan akun user atau email yang terdaftar oleh Administrator pabrik.
          </p>
        </>
      )}

      {errorMsg && (
        <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className={compact ? "space-y-4" : "mt-6 space-y-4"}>
        <div>
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300">
            User / Email Pengguna
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ADMIN atau admin@prms.id"
              className="mes-input pl-10"
              autoComplete="username"
              required
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300">
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type={showPass ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password"
              className="mes-input pl-10 pr-10"
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              className="absolute right-3 top-2.5 rounded p-1 text-slate-400 hover:text-white"
              aria-label="Toggle password visibility"
            >
              {showPass ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mes-btn-primary mt-2 w-full py-3"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Memverifikasi Sesi...
            </>
          ) : (
            "Login ke Dashboard"
          )}
        </button>
      </form>

      <div className="mt-5 rounded-xl border border-industrial-border bg-industrial-surface/80 p-3.5 text-xs leading-relaxed text-slate-400">
        <p className="font-semibold text-slate-200">
          Lupa Akun atau Password?
        </p>
        <p className="mt-1">
          Buka Google Sheets tab <code className="text-blue-400">Users</code>:
          nama akun tersimpan di kolom <code className="text-slate-200">Email</code>.
          Untuk reset password, isi password baru (min. 6 karakter) di kolom{" "}
          <code className="text-blue-400">ResetPassword</code> lalu login
          dengan password baru tersebut (kolom otomatis dibersihkan kembali
          setelah login berhasil).
        </p>
      </div>
    </>
  );

  if (compact) {
    return <div>{formContent}</div>;
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-industrial-bg px-4 py-10">
      {/* Subtle MES Industrial Grid Backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "radial-gradient(#2563eb 1px, transparent 1px), linear-gradient(to right, rgba(30,45,74,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,45,74,0.35) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
        }}
      />

      <div className="relative z-10 grid w-full max-w-4xl overflow-hidden rounded-2xl border border-industrial-border bg-industrial-card/95 shadow-2xl lg:grid-cols-5">
        {/* Left Brand Panel */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-slate-950 via-[#0d172e] to-blue-950/70 p-7 lg:col-span-2">
          <div>
            <BrandLogo size="md" />
            <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-blue-400">
              <Factory className="h-4 w-4" />
              <span className="font-display text-xs font-bold tracking-widest">
                PRMS WELDING PLANT 2
              </span>
            </div>

            <h1 className="mt-5 font-display text-2xl font-bold leading-tight text-white">
              PRODUCTION REPORT MONITORING SYSTEM
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Platform terpadu untuk pelaporan foto aktivitas produksi Group
              Leader, pengarsipan otomatis ke cloud storage, dan pemantauan
              kepatuhan harian secara real-time.
            </p>
          </div>

          <div className="mt-8 space-y-3 border-t border-slate-800 pt-5 text-xs text-slate-400">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>Role-Based Access Control (Admin, Management, GL)</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Activity className="h-4 w-4 text-blue-400" />
              <span>Sinkronisasi Google Sheets & Google Drive Storage</span>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="p-7 sm:p-9 lg:col-span-3">{formContent}</div>
      </div>
    </div>
  );
}
