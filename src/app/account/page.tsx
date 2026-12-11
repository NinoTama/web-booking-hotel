"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, LayoutDashboard, LogOut, UserRound } from "lucide-react";
import { PublicShell } from "@/components/public-shell";
import { ApiError, apiRequest } from "@/lib/api-client";
import type { AppUser } from "@/lib/types";

const roleLabels: Record<AppUser["role"], string> = {
  admin: "Administrator",
  manager: "Hotel Manager",
  staff: "Petugas Front Desk",
  guest: "Tamu",
};

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest<{ user: AppUser }>("/api/auth/me")
      .then(({ user: currentUser }) => {
        if (active) setUser(currentUser);
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        if (requestError instanceof ApiError && requestError.status === 401) {
          router.replace("/login?callbackUrl=%2Faccount");
          return;
        }
        setError(
          requestError instanceof Error ? requestError.message : "Informasi akun belum dapat dimuat.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function logout() {
    setLoggingOut(true);
    setError("");
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
      router.replace("/login");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Tidak dapat keluar dari akun.");
      setLoggingOut(false);
    }
  }

  return (
    <PublicShell>
      <section className="account-page">
        <div className="page-wrap">
          <div className="page-heading">
            <span className="eyebrow">Ruang pribadi Anda</span>
            <h1>Akun saya.</h1>
            <p>Kelola akses akun dan lanjutkan perjalanan bersama La Vie de Laufey.</p>
          </div>
          {loading ? <div className="loading-state">Memuat informasi akun...</div> : null}
          {error ? <p className="error-inline">{error}</p> : null}
          {user ? (
            <div className="account-layout">
              <section className="account-profile-card">
                <span className="account-avatar"><UserRound size={23} /></span>
                <span className="eyebrow">Profil akun</span>
                <h2>{roleLabels[user.role]}</h2>
                <p>{user.email}</p>
                <div className="account-id">ID akun · {user.id}</div>
                <button
                  className="button button-muted"
                  disabled={loggingOut}
                  onClick={() => void logout()}
                  type="button"
                >
                  <LogOut size={15} /> {loggingOut ? "Keluar..." : "Keluar dari akun"}
                </button>
              </section>
              <section aria-label="Navigasi akun" className="account-links">
                <Link className="account-link-card" href="/my-bookings">
                  <span><CalendarDays size={18} /></span>
                  <div>
                    <strong>Pesanan saya</strong>
                    <small>Lihat dan kelola reservasi Anda.</small>
                  </div>
                  <ArrowRight size={16} />
                </Link>
                {user.role !== "guest" ? (
                  <Link className="account-link-card" href="/dashboard">
                    <span><LayoutDashboard size={18} /></span>
                    <div>
                      <strong>Portal operasional</strong>
                      <small>Buka dashboard sesuai peran Anda.</small>
                    </div>
                    <ArrowRight size={16} />
                  </Link>
                ) : null}
              </section>
            </div>
          ) : null}
        </div>
      </section>
    </PublicShell>
  );
}
