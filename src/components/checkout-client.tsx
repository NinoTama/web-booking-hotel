"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, LockKeyhole, Tag } from "lucide-react";
import { PublicShell } from "@/components/public-shell";
import { ApiError, apiRequest, formatDate, formatRupiah } from "@/lib/api-client";
import type { HotelDetail, RoomType } from "@/lib/types";

interface CheckoutSelection {
  hotelId: string;
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  guestCount: string;
}

interface CheckoutResult {
  booking: {
    bookingCode: string;
    totalPrice: number;
  };
}

interface AppliedPromo {
  code: string;
  fingerprint: string;
  pricing: {
    subtotal: number;
    discountAmount: number;
    tax: number;
    total: number;
  };
}

export function CheckoutClient({ selection }: { selection: CheckoutSelection }) {
  const router = useRouter();
  const [hotel, setHotel] = useState<HotelDetail | null>(null);
  const [room, setRoom] = useState<RoomType | null>(null);
  const [checkIn, setCheckIn] = useState(selection.checkIn);
  const [checkOut, setCheckOut] = useState(selection.checkOut);
  const [guestCount, setGuestCount] = useState(Number(selection.guestCount) || 1);
  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<AppliedPromo | null>(null);
  const [promoMessage, setPromoMessage] = useState("");
  const [promoError, setPromoError] = useState("");
  const [validatingPromo, setValidatingPromo] = useState(false);
  const promoValidationRequest = useRef(0);
  const [loading, setLoading] = useState(Boolean(selection.hotelId));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [requiresLogin, setRequiresLogin] = useState(false);

  useEffect(() => {
    let active = true;
    if (!selection.hotelId) {
      return;
    }
    apiRequest<{ hotel: HotelDetail }>(`/api/hotels/${encodeURIComponent(selection.hotelId)}`)
      .then(({ hotel: result }) => {
        if (!active) return;
        setHotel(result);
        const selectedRoom = result.roomTypes.find(
          (item) => String(item.id) === selection.roomTypeId,
        );
        if (!selectedRoom) {
          setError("Tipe kamar tidak ditemukan. Silakan pilih kamar kembali.");
          return;
        }
        setRoom(selectedRoom);
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Detail kamar tidak dapat dimuat.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selection.hotelId, selection.roomTypeId]);

  const nights = useMemo(() => {
    const start = Date.parse(`${checkIn}T00:00:00.000Z`);
    const end = Date.parse(`${checkOut}T00:00:00.000Z`);
    return start && end > start ? (end - start) / 86_400_000 : 0;
  }, [checkIn, checkOut]);
  const subtotal = room ? room.pricePerNight * nights : 0;
  const pricingFingerprint = `${selection.hotelId}:${room?.id ?? ""}:${checkIn}:${checkOut}`;
  const activePromo =
    appliedPromo?.fingerprint === pricingFingerprint ? appliedPromo : null;
  const discount = activePromo?.pricing.discountAmount ?? 0;
  const tax = activePromo?.pricing.tax ?? Math.round((subtotal - discount) * 0.11);
  const total = activePromo?.pricing.total ?? Math.round(subtotal - discount + tax);
  const loginReturn = `/checkout?${new URLSearchParams({
    hotelId: selection.hotelId,
    roomTypeId: selection.roomTypeId,
    checkIn,
    checkOut,
    guestCount: String(guestCount),
  }).toString()}`;

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setRequiresLogin(false);
    if (!room || nights < 1 || guestCount < 1 || guestCount > room.capacity) {
      setError("Periksa kembali tanggal menginap dan jumlah tamu.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await apiRequest<CheckoutResult>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          hotelId: Number(selection.hotelId),
          roomTypeId: room.id,
          checkIn,
          checkOut,
          guestCount,
          promoCode: activePromo?.code ?? null,
        }),
      });
      router.push(`/payment/${encodeURIComponent(result.booking.bookingCode)}`);
    } catch (requestError) {
      setRequiresLogin(requestError instanceof ApiError && requestError.status === 401);
      setError(requestError instanceof Error ? requestError.message : "Reservasi belum dapat diproses.");
    } finally {
      setSubmitting(false);
    }
  }

  async function applyPromo() {
    const requestId = ++promoValidationRequest.current;
    setPromoError("");
    setPromoMessage("");
    setAppliedPromo(null);
    const code = promoCode.trim().toUpperCase();
    if (!code || !room || !nights) {
      setPromoError("Isi kode promo setelah memilih tanggal menginap yang valid.");
      return;
    }
    setValidatingPromo(true);
    try {
      const result = await apiRequest<{
        promo: { code: string };
        pricing: AppliedPromo["pricing"];
      }>("/api/promos/validate", {
        method: "POST",
        body: JSON.stringify({
          code,
          hotelId: Number(selection.hotelId),
          roomTypeId: room.id,
          checkIn,
          checkOut,
        }),
      });
      if (requestId !== promoValidationRequest.current) return;
      setAppliedPromo({
        code: result.promo.code,
        pricing: result.pricing,
        fingerprint: pricingFingerprint,
      });
      setPromoMessage(`Kode ${result.promo.code} berhasil diterapkan.`);
    } catch (requestError) {
      if (requestId === promoValidationRequest.current) {
        setPromoError(requestError instanceof Error ? requestError.message : "Kode promo tidak dapat diterapkan.");
      }
    } finally {
      if (requestId === promoValidationRequest.current) setValidatingPromo(false);
    }
  }

  function invalidatePromo() {
    promoValidationRequest.current += 1;
    setValidatingPromo(false);
    setAppliedPromo(null);
    setPromoMessage("");
    setPromoError("");
  }

  return (
    <PublicShell>
      <section className="checkout-page">
        <div className="page-wrap">
          <div className="page-heading">
            <Link className="back-link" href={hotel ? `/hotels/${hotel.id}` : "/search"}>
              <ArrowLeft size={15} /> Kembali ke detail kamar
            </Link>
            <span className="eyebrow">Satu langkah lagi</span>
            <h1>Konfirmasi pengalaman Anda.</h1>
          </div>
          {loading ? <div className="loading-state">Menyiapkan ringkasan reservasi...</div> : null}
          {!selection.hotelId ? (
            <p className="error-inline">Pilih hotel dan kamar sebelum melanjutkan.</p>
          ) : null}
          {!loading && room && hotel ? (
            <div className="checkout-grid">
              <form className="panel" onSubmit={submitBooking}>
                <h2>Detail menginap</h2>
                <div className="form-grid">
                  <div className="form-field">
                    <label htmlFor="checkout-arrival">Check-in</label>
                      <input id="checkout-arrival" onChange={(event) => { setCheckIn(event.target.value); invalidatePromo(); }} required type="date" value={checkIn} />
                  </div>
                  <div className="form-field">
                    <label htmlFor="checkout-departure">Check-out</label>
                    <input id="checkout-departure" onChange={(event) => { setCheckOut(event.target.value); invalidatePromo(); }} required type="date" value={checkOut} />
                  </div>
                </div>
                <div className="form-field">
                  <label htmlFor="checkout-guests">Jumlah tamu</label>
                  <select id="checkout-guests" onChange={(event) => setGuestCount(Number(event.target.value))} value={guestCount}>
                    {Array.from({ length: room.capacity }, (_, index) => index + 1).map((count) => (
                      <option key={count} value={count}>{count} tamu</option>
                    ))}
                  </select>
                </div>
                <div className="form-field promo-input">
                  <label htmlFor="checkout-promo"><Tag size={14} /> Punya Kode Promo?</label>
                  <div className="promo-apply-row">
                    <input id="checkout-promo" onChange={(event) => { setPromoCode(event.target.value); invalidatePromo(); }} placeholder="Masukkan kode promo" value={promoCode} />
                    <button className="button button-muted" disabled={!promoCode.trim() || !nights || validatingPromo} onClick={() => void applyPromo()} type="button">{validatingPromo ? "Memeriksa..." : "Terapkan"}</button>
                  </div>
                  {promoMessage ? <small className="promo-applied" role="status">{promoMessage}</small> : null}
                  {promoError ? <small className="promo-error" role="alert">{promoError}</small> : null}
                </div>
                {error ? (
                  <div className="form-error">
                    {error}
                          {requiresLogin ? (
                      <Link href={`/login?callbackUrl=${encodeURIComponent(loginReturn)}`}> Masuk untuk melanjutkan.</Link>
                    ) : null}
                  </div>
                ) : null}
                <button className="button full-width" disabled={submitting || nights < 1} type="submit">
                  <LockKeyhole size={15} />
                  {submitting ? "Memproses reservasi..." : "Confirm Booking"}
                </button>
                <p className="secure-note">Dengan melanjutkan, reservasi akan dibuat dengan status menunggu konfirmasi.</p>
              </form>

              <aside className="summary-card checkout-summary">
                <h2>Ringkasan pilihan</h2>
                <div className="summary-photo">
                  <Image alt={room.name} fill priority sizes="(max-width: 700px) 100vw, 350px" src={room.imageUrl} />
                </div>
                <div className="summary-hotel">
                  <strong>{hotel.name}</strong>
                  <span>{room.name} · {room.capacity} tamu</span>
                </div>
                <div className="summary-line"><span>Check-in</span><strong>{checkIn ? formatDate(checkIn) : "—"}</strong></div>
                <div className="summary-line"><span>Check-out</span><strong>{checkOut ? formatDate(checkOut) : "—"}</strong></div>
                <div className="summary-line"><span>{formatRupiah(room.pricePerNight)} × {nights} malam</span><strong>{formatRupiah(subtotal)}</strong></div>
                {discount > 0 ? <div className="summary-line promo-line"><span>Diskon {activePromo?.code}</span><strong>−{formatRupiah(discount)}</strong></div> : null}
                <div className="summary-line"><span>Pajak 11%</span><strong>{formatRupiah(tax)}</strong></div>
                <div className="summary-line total"><span>Total</span><strong>{formatRupiah(total)}</strong></div>
                <p className="summary-note">Harga akhir dihitung ulang oleh server saat reservasi dibuat.</p>
              </aside>
            </div>
          ) : null}
          {!loading && !room && error ? <p className="error-inline">{error}</p> : null}
        </div>
      </section>
    </PublicShell>
  );
}
