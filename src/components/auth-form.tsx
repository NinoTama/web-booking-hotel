"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Sparkles } from "lucide-react";
import { PublicShell } from "@/components/public-shell";
import { apiRequest } from "@/lib/api-client";
import type { AppUser } from "@/lib/types";

type AuthMode = "login" | "register";

const demoAccounts = [
  { role: "Admin", email: "admin@laviedelaufey.com" },
  { role: "Manager", email: "manager@laviedelaufey.com" },
  { role: "Petugas", email: "petugas@laviedelaufey.com" },
  { role: "Guest", email: "guest@laviedelaufey.com" },
];

export function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function chooseDemo(address: string) {
    setEmail(address);
    setPassword("password123");
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const path = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const result = await apiRequest<{ user: AppUser }>(path, {
        method: "POST",
        body: JSON.stringify(
          mode === "login" ? { email, password } : { name, email, password },
        ),
      });

      const requestedPath = new URLSearchParams(window.location.search).get("callbackUrl");
      const safeRequestedPath =
        requestedPath?.startsWith("/") && !requestedPath.startsWith("//")
          ? requestedPath
          : null;
      const destination =
        safeRequestedPath ??
        (result.user.role === "guest" ? "/my-bookings" : "/dashboard");
      router.replace(destination);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Akun belum dapat diproses.");
    } finally {
      setSubmitting(false);
    }
  }

  const isLogin = mode === "login";

  return (
    <PublicShell>
      <section className="auth-page">
        <div className="auth-layout">
          <aside className="auth-aside">
            <Image
              alt="Ruang santai hangat di hotel La Vie de Laufey"
              fill
              priority
              sizes="(max-width: 700px) 100vw, 40vw"
              src="https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1200&q=85"
            />
            <div className="auth-aside-copy">
              <span className="eyebrow">La Vie de Laufey</span>
              <h2>Selamat datang kembali.</h2>
              <p>Tempat istimewa selalu terasa lebih dekat saat Anda bersama kami.</p>
            </div>
          </aside>
          <div className="auth-card">
            <div className="auth-heading">
              <span className="eyebrow">{isLogin ? "Akun Laufey Anda" : "Mulai perjalanan Anda"}</span>
              <h1>{isLogin ? "Masuk dengan hangat." : "Buat akun baru."}</h1>
              <p>
                {isLogin
                  ? "Masuk untuk mengelola reservasi dan melihat detail perjalanan."
                  : "Daftar sebagai tamu untuk menyimpan dan mengelola reservasi Anda."}
              </p>
            </div>

            {isLogin ? (
              <div className="demo-box">
                <div className="demo-box-heading"><Sparkles size={14} /> Coba akun demo · password123</div>
                <div className="demo-buttons">
                  {demoAccounts.map((account) => (
                    <button
                      className={`demo-button${email === account.email ? " is-selected" : ""}`}
                      key={account.email}
                      onClick={() => chooseDemo(account.email)}
                      type="button"
                    >
                      <strong>{account.role}</strong>
                      <span>{account.email}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <form onSubmit={submit}>
              {!isLogin ? (
                <div className="form-field">
                  <label htmlFor="auth-name">Nama lengkap</label>
                  <input autoComplete="name" id="auth-name" maxLength={100} onChange={(event) => setName(event.target.value)} required value={name} />
                </div>
              ) : null}
              <div className="form-field">
                <label htmlFor="auth-email">Alamat email</label>
                <input
                  autoComplete="email"
                  id="auth-email"
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />
              </div>
              <div className="form-field">
                <label htmlFor="auth-password">Password</label>
                <input
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  id="auth-password"
                  minLength={8}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  type="password"
                  value={password}
                />
                {!isLogin ? <small>Minimal 8 karakter.</small> : null}
              </div>
              {error ? <div aria-live="polite" className="form-error">{error}</div> : null}
              <button className="button full-width" disabled={submitting} type="submit">
                <KeyRound size={15} />
                {submitting ? "Mohon tunggu..." : isLogin ? "Masuk ke akun" : "Buat akun"}
              </button>
            </form>

            <p className="auth-switch">
              {isLogin ? "Belum memiliki akun?" : "Sudah memiliki akun?"}{" "}
              <Link href={isLogin ? "/register" : "/login"}>{isLogin ? "Daftar sebagai tamu" : "Masuk"}</Link>
            </p>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
