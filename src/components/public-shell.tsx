import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";

export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main className="public-main">{children}</main>
      <footer className="site-footer">
        <div className="footer-inner">
          <div>
            <Link className="footer-brand" href="/">La Vie de Laufey</Link>
            <p>Tempat pulang yang terasa istimewa.</p>
          </div>
          <div className="footer-links">
            <Link href="/search">Jelajahi hotel</Link>
            <Link href="/my-bookings">Pesanan saya</Link>
            <Link href="/login">Masuk</Link>
          </div>
          <small>© {new Date().getFullYear()} La Vie de Laufey</small>
        </div>
      </footer>
    </>
  );
}
