"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { ApiError, apiRequest } from "@/lib/api-client";
import type { AppUser } from "@/lib/types";

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);

  useEffect(() => {
    let active = true;
    void apiRequest<{ user: AppUser }>("/api/auth/me")
      .then(({ user: currentUser }) => {
        if (active) setUser(currentUser);
      })
      .catch((requestError: unknown) => {
        if (
          active &&
          requestError instanceof ApiError &&
          requestError.status !== 401
        ) {
          console.error("[site-header.session]", requestError);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link className="brand-lockup" href="/" onClick={() => setMenuOpen(false)}>
          <span className="brand-mark">LV</span>
          <span className="brand-name">
            <strong>La Vie de Laufey</strong>
            <small>Hotels &amp; private stays</small>
          </span>
        </Link>
        <button
          aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
          aria-expanded={menuOpen}
          className="mobile-menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
          type="button"
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
        <nav className={`main-nav${menuOpen ? " is-open" : ""}`}>
          <Link href="/search" onClick={() => setMenuOpen(false)}>Temukan hotel</Link>
          <Link href="/my-bookings" onClick={() => setMenuOpen(false)}>Pesanan saya</Link>
          <Link
            className="nav-sign-in"
            href={user && user.role !== "guest" ? "/dashboard" : user ? "/account" : "/login"}
            onClick={() => setMenuOpen(false)}
          >
            {user ? (user.role === "guest" ? "Akun saya" : "Portal") : "Masuk"}
          </Link>
        </nav>
      </div>
    </header>
  );
}
