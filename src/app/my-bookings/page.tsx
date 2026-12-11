"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, CalendarDays, MapPin } from "lucide-react";
import { PublicShell } from "@/components/public-shell";
import { ReviewModal } from "@/components/review-modal";
import { ETicketModal } from "@/components/e-ticket-modal";
import { ApiError, apiRequest, formatDate, formatRupiah } from "@/lib/api-client";
import type { Booking } from "@/lib/types";

interface BookingListResponse {
  bookings: Booking[];
  page: number;
  pageSize: number;
}

const statusNames: Record<string, string> = {
  pending: "Menunggu konfirmasi",
  confirmed: "Terkonfirmasi",
  checked_in: "Sedang menginap",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [requiresLogin, setRequiresLogin] = useState(false);
  const [canceling, setCanceling] = useState("");
  const [reviewingBooking, setReviewingBooking] = useState<Booking | null>(null);
  const [paymentNotice, setPaymentNotice] = useState("");
  const [ticketBooking, setTicketBooking] = useState<Booking | null>(null);

  const loadBookings = useCallback(async () => {
    try {
      const result = await apiRequest<BookingListResponse>("/api/bookings");
      setBookings(result.bookings);
      setRequiresLogin(false);
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        setRequiresLogin(true);
      } else {
        setError(requestError instanceof Error ? requestError.message : "Pesanan belum dapat dimuat.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (new URLSearchParams(window.location.search).get("payment") === "success") {
        setPaymentNotice("Pembayaran berhasil dikonfirmasi. Reservasi Anda telah diperbarui.");
      }
      void loadBookings();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadBookings]);

  async function cancelBooking(bookingCode: string) {
    setCanceling(bookingCode);
    setError("");
    setLoading(true);
    try {
      await apiRequest(`/api/bookings/${encodeURIComponent(bookingCode)}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "cancel" }),
      });
      await loadBookings();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Pesanan belum dapat dibatalkan.");
    } finally {
      setCanceling("");
    }
  }

  return (
    <PublicShell>
      <section className="bookings-page">
        <div className="page-wrap">
          <div className="page-heading">
            <span className="eyebrow">Perjalanan Anda</span>
            <h1>Pesanan saya.</h1>
            <p>Semua reservasi La Vie de Laufey tersimpan di satu tempat.</p>
          </div>
          {paymentNotice ? <p className="form-success" role="status">{paymentNotice}</p> : null}
          {loading ? <div className="loading-state">Memuat daftar reservasi...</div> : null}
          {error ? <p className="error-inline">{error}</p> : null}
          {!loading && requiresLogin ? (
            <div className="notice-card">
              <h2>Masuk untuk melihat pesanan.</h2>
              <p>Reservasi Anda hanya dapat dilihat setelah masuk ke akun.</p>
              <Link className="button" href="/login?callbackUrl=%2Fmy-bookings">Masuk ke akun <ArrowRight size={15} /></Link>
            </div>
          ) : null}
          {!loading && !requiresLogin && !error && bookings.length === 0 ? (
            <div className="empty-state">
              <CalendarDays size={28} />
              <h2>Belum ada perjalanan.</h2>
              <p>Temukan ruang yang terasa seperti rumah dan mulai rencanakan perjalanan Anda.</p>
              <Link className="button" href="/search">Jelajahi hotel <ArrowRight size={15} /></Link>
            </div>
          ) : null}
          {!loading && bookings.length > 0 ? (
            <div className="booking-list">
              {bookings.map((booking) => (
                <article className="booking-card" key={booking.bookingCode}>
                  <div>
                    <span className="booking-code">{booking.bookingCode}</span>
                    <h3>{booking.hotelName}</h3>
                    <p><MapPin size={13} /> {booking.city} · {booking.roomType}</p>
                    <p><CalendarDays size={13} /> {formatDate(booking.checkIn)} — {formatDate(booking.checkOut)} · {booking.guestCount} tamu</p>
                  </div>
                  <div className="booking-card-side">
                    <strong>{formatRupiah(booking.totalPrice)}</strong>
                    <span className={`status-pill status-${booking.status}`}>{statusNames[booking.status] ?? booking.status}</span>
                    {["confirmed", "checked_in", "completed"].includes(booking.status) ? (
                      <button className="table-action" onClick={() => setTicketBooking(booking)} type="button">
                        Cetak E-Ticket
                      </button>
                    ) : null}
                    {booking.status === "completed" ? (
                      booking.reviewId ? (
                        <span className="review-status"><span aria-hidden="true">★</span> Diulas · {booking.reviewRating}/5</span>
                      ) : (
                        <button className="table-action" onClick={() => setReviewingBooking(booking)} type="button">
                          Beri Ulasan
                        </button>
                      )
                    ) : null}
                    {booking.status === "pending" ? (
                      <Link
                        className="payment-resume-link"
                        href={`/payment/${encodeURIComponent(booking.bookingCode)}`}
                      >
                        Bayar Sekarang via Midtrans
                      </Link>
                    ) : null}
                    {["pending", "confirmed"].includes(booking.status) ? (
                      <button
                        className="cancel-link"
                        disabled={canceling === booking.bookingCode}
                        onClick={() => void cancelBooking(booking.bookingCode)}
                        type="button"
                      >
                        {canceling === booking.bookingCode ? "Membatalkan..." : "Batalkan"}
                      </button>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          ) : null}
        </div>
      </section>
      {reviewingBooking ? (
        <ReviewModal
          booking={reviewingBooking}
          onClose={() => setReviewingBooking(null)}
          onSubmitted={(review) => {
            setBookings((current) =>
              current.map((booking) =>
                booking.bookingCode === reviewingBooking.bookingCode
                  ? { ...booking, reviewId: review.id, reviewRating: review.rating }
                  : booking,
              ),
            );
            setReviewingBooking(null);
          }}
        />
      ) : null}
      {ticketBooking ? (
        <ETicketModal booking={ticketBooking} onClose={() => setTicketBooking(null)} />
      ) : null}
    </PublicShell>
  );
}
