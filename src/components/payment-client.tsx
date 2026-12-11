"use client";

import Link from "next/link";
import Script from "next/script";
import { useCallback, useEffect, useState } from "react";
import { Check, Clock3, LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { PublicShell } from "@/components/public-shell";
import { ApiError, apiRequest, formatDate, formatRupiah } from "@/lib/api-client";

interface PaymentBooking {
  bookingCode: string;
  hotelName: string;
  city: string;
  roomType: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  totalPrice: number;
  status: string;
  paymentExpiresAt: number | null;
}

interface PaymentResponse {
  booking: PaymentBooking;
}

function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

export function PaymentClient({ bookingCode }: { bookingCode: string }) {
  const router = useRouter();
  const [booking, setBooking] = useState<PaymentBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [creatingPayment, setCreatingPayment] = useState(false);
  const [snapReady, setSnapReady] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadPayment = useCallback(async () => {
    try {
      const response = await apiRequest<PaymentResponse>(
        `/api/bookings/${encodeURIComponent(bookingCode)}/payment`,
      );
      setBooking(response.booking);
      setRemainingSeconds(
        response.booking.status === "pending"
          ? Math.max(0, Math.ceil(((response.booking.paymentExpiresAt ?? 0) - Date.now()) / 1000))
          : null,
      );
      setError("");
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        router.replace(`/login?callbackUrl=${encodeURIComponent(`/payment/${bookingCode}`)}`);
        return;
      }
      setError(requestError instanceof Error ? requestError.message : "Informasi pembayaran belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, [bookingCode, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadPayment(), 0);
    return () => window.clearTimeout(timer);
  }, [loadPayment]);

  useEffect(() => {
    if (!booking || booking.status !== "pending") return;
    const expiresAt = booking.paymentExpiresAt ?? 0;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setRemainingSeconds(remaining);
      if (remaining === 0) {
        window.clearInterval(timer);
        void loadPayment();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [booking, loadPayment]);

  const expired =
    booking?.status === "cancelled" ||
    (booking?.status === "pending" && remainingSeconds === 0);

  async function verifyPayment(orderId: string) {
    const result = await apiRequest<{
      success: boolean;
      transaction_status: string;
      booking_status: string;
    }>("/api/payments/verify", {
      method: "POST",
      body: JSON.stringify({ booking_code: bookingCode, order_id: orderId }),
    });
    if (result.booking_status === "confirmed" || result.success) {
      setNotice("Pembayaran berhasil dikonfirmasi.");
      router.push("/my-bookings?payment=success");
      return;
    }
    setNotice(`Status pembayaran: ${result.transaction_status}. Kami akan memperbarui pesanan setelah pembayaran dikonfirmasi.`);
    await loadPayment();
  }

  async function startPayment() {
    if (!booking || booking.status !== "pending" || expired || creatingPayment) return;
    if (!window.snap) {
      setError("Halaman pembayaran Midtrans belum siap. Muat ulang halaman lalu coba kembali.");
      return;
    }
    setCreatingPayment(true);
    setError("");
    setNotice("");
    try {
      const payment = await apiRequest<{ token: string; order_id: string }>(
        "/api/payments/create-snap",
        {
          method: "POST",
          body: JSON.stringify({ booking_code: booking.bookingCode }),
        },
      );
      window.snap.pay(payment.token, {
        onSuccess: () => {
          void verifyPayment(payment.order_id).catch((requestError: unknown) => {
            setError(requestError instanceof Error ? requestError.message : "Pembayaran berhasil, tetapi status belum dapat diverifikasi.");
          });
        },
        onPending: () => {
          setNotice("Pembayaran sedang diproses. Status pesanan akan diperbarui otomatis.");
        },
        onError: () => {
          setError("Pembayaran belum berhasil. Silakan coba kembali atau pilih metode lain.");
        },
        onClose: () => {
          setNotice("Jendela pembayaran ditutup. Anda dapat melanjutkan pembayaran selama waktu masih tersedia.");
        },
      });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Transaksi pembayaran belum dapat dibuat.");
    } finally {
      setCreatingPayment(false);
    }
  }

  return (
    <PublicShell>
      {process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ? (
        <Script
          data-client-key={process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY}
          onError={() => setError("Script pembayaran Midtrans tidak dapat dimuat.")}
          onReady={() => setSnapReady(true)}
          src="https://app.sandbox.midtrans.com/snap/snap.js"
          strategy="afterInteractive"
        />
      ) : null}
      <section className="payment-page">
        <div className="page-wrap">
          <div className="page-heading">
            <span className="eyebrow">Pembayaran aman · Midtrans Sandbox</span>
            <h1>Selesaikan pembayaran.</h1>
            <p>Pilih metode pembayaran yang tersedia melalui jendela Midtrans.</p>
          </div>
          {loading ? <div className="loading-state">Memuat detail pembayaran...</div> : null}
          {error && !booking ? (
            <div className="notice-card">
              <p className="error-inline">{error}</p>
              <Link className="button" href="/my-bookings">Kembali ke pesanan saya</Link>
            </div>
          ) : null}
          {error && booking ? <p className="form-error" role="alert">{error}</p> : null}
          {booking ? (
            <div className="payment-grid">
              <section className="payment-card">
                <div className="payment-total">
                  <div>
                    <span className="eyebrow">Total tagihan · pajak termasuk</span>
                    <strong>{formatRupiah(booking.totalPrice)}</strong>
                  </div>
                  {booking.status === "pending" ? (
                    <span className={`payment-countdown${expired ? " is-expired" : ""}`}>
                      <Clock3 size={15} />
                      {expired
                        ? "Waktu habis"
                        : remainingSeconds === null
                          ? "Menyiapkan timer..."
                          : formatCountdown(remainingSeconds)}
                    </span>
                  ) : null}
                </div>
                <div className="payment-reservation">
                  <strong>{booking.bookingCode} · {booking.hotelName}</strong>
                  <span>{booking.roomType} · {booking.city}</span>
                  <span>{formatDate(booking.checkIn)} — {formatDate(booking.checkOut)} · {booking.guestCount} tamu</span>
                </div>

                {notice ? <p className="form-success" role="status">{notice}</p> : null}
                {expired ? (
                  <div className="payment-expired">
                    <strong>Waktu pembayaran telah berakhir.</strong>
                    <p>Reservasi ini tidak dapat dibayar lagi. Silakan buat reservasi baru.</p>
                    <Link className="button button-muted" href="/search">Cari hotel</Link>
                  </div>
                ) : booking.status === "pending" ? (
                  <div className="payment-upload-form">
                    <h2>Pembayaran melalui Midtrans</h2>
                    <p>Pembayaran sandbox untuk pengujian. Pilih kartu, Virtual Account, QRIS, atau metode yang tersedia.</p>
                    {!process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ? (
                      <p className="form-error" role="alert">NEXT_PUBLIC_MIDTRANS_CLIENT_KEY belum dikonfigurasi.</p>
                    ) : null}
                    <button
                      className="button full-width"
                      disabled={
                        creatingPayment ||
                        !snapReady ||
                        remainingSeconds === 0 ||
                        !process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY
                      }
                      onClick={() => void startPayment()}
                      type="button"
                    >
                      <LockKeyhole size={15} />
                      {creatingPayment
                        ? "Menyiapkan pembayaran..."
                        : !process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY
                          ? "Midtrans belum dikonfigurasi"
                          : !snapReady
                          ? "Memuat Midtrans..."
                          : "Bayar Sekarang via Midtrans"}
                    </button>
                  </div>
                ) : (
                  <div className="payment-uploaded">
                    <Check size={17} />
                    <div>
                      <strong>Status: {booking.status}</strong>
                      <span>Reservasi ini tidak lagi menunggu pembayaran.</span>
                    </div>
                  </div>
                )}
              </section>
              <aside className="payment-aside">
                <div className="payment-note">
                  <span className="payment-note-icon"><Clock3 size={18} /></span>
                  <h2>Bayar dalam 15 menit</h2>
                  <p>Pembayaran dibuka melalui Midtrans Sandbox. Pesanan akan dikonfirmasi setelah transaksi berhasil.</p>
                </div>
                <Link className="back-link" href="/my-bookings">Lihat semua pesanan</Link>
              </aside>
            </div>
          ) : null}
        </div>
      </section>
    </PublicShell>
  );
}
