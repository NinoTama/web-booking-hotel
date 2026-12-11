"use client";

import { X } from "lucide-react";
import { formatDate, formatRupiah } from "@/lib/api-client";
import type { Booking } from "@/lib/types";

export function ETicketModal({
  booking,
  onClose,
}: {
  booking: Booking;
  onClose: () => void;
}) {
  const nights = Math.max(
    1,
    (Date.parse(`${booking.checkOut}T00:00:00.000Z`) -
      Date.parse(`${booking.checkIn}T00:00:00.000Z`)) /
      86_400_000,
  );
  const subtotal = Number(booking.pricePerNight ?? booking.totalPrice) * nights;
  const discount = Number(booking.discountAmount ?? 0);
  const tax = Math.max(0, booking.totalPrice - (subtotal - discount));

  return (
    <div className="proof-modal-backdrop ticket-backdrop" onClick={onClose} role="presentation">
      <section
        aria-labelledby="ticket-title"
        aria-modal="true"
        className="ticket-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="ticket-actions no-print">
          <button aria-label="Tutup e-ticket" className="icon-button" onClick={onClose} type="button">
            <X size={18} />
          </button>
        </div>
        <article className="ticket-print-content">
          <header className="ticket-brand">
            <span className="eyebrow">Hospitality, with a little poetry</span>
            <h1>La Vie de Laufey</h1>
            <p>E-Ticket &amp; Invoice Pembayaran</p>
          </header>
          <div className="ticket-paid-stamp">LUNAS — TERVERIFIKASI</div>
          <div className="ticket-booking-code">
            <span>Kode Booking</span>
            <strong>{booking.bookingCode}</strong>
          </div>
          <div className="ticket-details-grid">
            <div><span>Nama tamu</span><strong>{booking.guestName ?? "Tamu La Vie de Laufey"}</strong></div>
            <div><span>Hotel</span><strong>{booking.hotelName} · {booking.city}</strong></div>
            <div><span>Tipe kamar</span><strong>{booking.roomType}</strong></div>
            <div><span>Nomor kamar</span><strong>{booking.roomNumber ?? "Ditetapkan saat check-in"}</strong></div>
            <div><span>Check-in</span><strong>{formatDate(booking.checkIn)}</strong></div>
            <div><span>Check-out</span><strong>{formatDate(booking.checkOut)}</strong></div>
          </div>
          <section className="ticket-price-details">
            <h2>Rincian pembayaran</h2>
            <div><span>{formatRupiah(Number(booking.pricePerNight ?? 0))} × {nights} malam</span><strong>{formatRupiah(subtotal)}</strong></div>
            {discount > 0 ? <div><span>Diskon{booking.promoCode ? ` · ${booking.promoCode}` : ""}</span><strong>−{formatRupiah(discount)}</strong></div> : null}
            <div><span>Pajak &amp; layanan</span><strong>{formatRupiah(tax)}</strong></div>
            <div className="ticket-total"><span>Total dibayar</span><strong>{formatRupiah(booking.totalPrice)}</strong></div>
          </section>
          <p className="ticket-verification-note">
            Pembayaran telah dikonfirmasi. Simpan e-ticket ini sebagai referensi reservasi Anda.
          </p>
        </article>
        <div className="ticket-actions ticket-actions-bottom no-print">
          <button className="button" onClick={() => window.print()} type="button">Cetak / Simpan PDF</button>
          <button className="button button-muted" onClick={onClose} type="button">Tutup</button>
        </div>
      </section>
    </div>
  );
}
