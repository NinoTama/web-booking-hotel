"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { ArrowRight, MapPin, Users } from "lucide-react";
import { PublicShell } from "@/components/public-shell";
import { apiRequest, formatDate } from "@/lib/api-client";
import type { HotelDetail } from "@/lib/types";
import { formatRupiah } from "@/lib/api-client";

function dateOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export default function HotelDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [hotel, setHotel] = useState<HotelDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [checkIn, setCheckIn] = useState(dateOffset(1));
  const [checkOut, setCheckOut] = useState(dateOffset(2));
  const [guestCount, setGuestCount] = useState(2);
  const [dateError, setDateError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest<{ hotel: HotelDetail }>(`/api/hotels/${encodeURIComponent(id)}`)
      .then(({ hotel: result }) => {
        if (active) setHotel(result);
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Hotel tidak dapat dimuat.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  function goToCheckout(event: FormEvent<HTMLFormElement>, roomTypeId: number) {
    event.preventDefault();
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setDateError("Tanggal check-out harus setelah tanggal check-in.");
      return;
    }
    setDateError("");
    const params = new URLSearchParams({
      hotelId: String(hotel?.id),
      roomTypeId: String(roomTypeId),
      checkIn,
      checkOut,
      guestCount: String(guestCount),
    });
    router.push(`/checkout?${params.toString()}`);
  }

  return (
    <PublicShell>
      {loading ? <div className="loading-state">Memuat detail hotel...</div> : null}
      {error ? <div className="page-wrap"><p className="error-inline">{error}</p></div> : null}
      {!loading && !error && hotel ? (
        <div className="hotel-detail-page">
          <section className="detail-hero">
            <Image alt={hotel.name} fill priority sizes="100vw" src={hotel.coverImageUrl} />
            <div className="detail-hero-shade" />
            <div className="detail-heading">
              <span className="eyebrow">La Vie de Laufey · {hotel.city}</span>
              <h1>{hotel.name}</h1>
              <p><MapPin size={16} /> {hotel.address}</p>
            </div>
          </section>
          <section className="page-wrap">
            <p className="detail-intro">{hotel.description}</p>
            <section aria-label="Ulasan tamu" className="hotel-reviews">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">Pengalaman para tamu</span>
                  <h2>Ulasan &amp; rating.</h2>
                </div>
                <p>
                  {hotel.reviewCount
                    ? `${hotel.averageRating?.toFixed(1)} / 5 · ${hotel.reviewCount} ulasan`
                    : "Belum ada ulasan untuk hotel ini."}
                </p>
              </div>
              {hotel.reviewCount ? (
                <div aria-label={`Rating rata-rata ${hotel.averageRating?.toFixed(1)} dari 5`} className="hotel-rating">
                  <span aria-hidden="true">{"★".repeat(Math.round(hotel.averageRating ?? 0))}</span>
                  <strong>{hotel.averageRating?.toFixed(1)}</strong>
                </div>
              ) : null}
              {hotel.reviews?.length ? (
                <div className="hotel-review-list">
                  {hotel.reviews.map((review) => (
                    <article className="hotel-review-card" key={review.id}>
                      <div className="hotel-review-meta">
                        <strong>{review.guestName}</strong>
                        <span>{formatDate(review.createdAt)}</span>
                      </div>
                      <span aria-label={`${review.rating} dari 5 bintang`} className="hotel-review-stars">
                        {"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}
                      </span>
                      <p>{review.comment}</p>
                    </article>
                  ))}
                </div>
              ) : null}
            </section>
            <div className="section-heading">
              <div>
                <span className="eyebrow">Kamar &amp; suite</span>
                <h2>Pilih ruang Anda.</h2>
              </div>
              <p>Harga terbaik tersedia untuk reservasi langsung melalui situs kami.</p>
            </div>
            <form className="stay-picker" onSubmit={(event) => event.preventDefault()}>
              <div className="form-field">
                <label htmlFor="detail-checkin">Check-in</label>
                <input id="detail-checkin" min={dateOffset(0)} onChange={(event) => setCheckIn(event.target.value)} type="date" value={checkIn} />
              </div>
              <div className="form-field">
                <label htmlFor="detail-checkout">Check-out</label>
                <input id="detail-checkout" min={checkIn || dateOffset(0)} onChange={(event) => setCheckOut(event.target.value)} type="date" value={checkOut} />
              </div>
              <div className="form-field">
                <label htmlFor="detail-guests">Tamu</label>
                <select id="detail-guests" onChange={(event) => setGuestCount(Number(event.target.value))} value={guestCount}>
                  {[1, 2, 3, 4, 5, 6].map((count) => <option key={count} value={count}>{count} tamu</option>)}
                </select>
              </div>
            </form>
            {dateError ? <p className="form-error">{dateError}</p> : null}
            <div className="room-list">
              {hotel.roomTypes.map((room) => (
                <article className="room-card" key={room.id}>
                  <div className="room-image">
                    <Image alt={room.name} fill sizes="(max-width: 700px) 100vw, 280px" src={room.imageUrl} />
                  </div>
                  <div className="room-info">
                    <h3>{room.name}</h3>
                    <p>{room.description}</p>
                    <div className="room-amenities">
                      <Users size={14} /> Hingga {room.capacity} tamu · {room.sizeSqm} m²
                      {room.amenities ? ` · ${room.amenities}` : ""}
                    </div>
                  </div>
                  <div className="room-booking">
                    <span><strong>{formatRupiah(room.pricePerNight)}</strong><small> / malam</small></span>
                    <form onSubmit={(event) => goToCheckout(event, room.id)}>
                      <button className="button" type="submit">Pilih kamar <ArrowRight size={15} /></button>
                    </form>
                  </div>
                </article>
              ))}
            </div>
            {hotel.roomTypes.length === 0 ? (
              <div className="empty-state"><h2>Kamar belum tersedia.</h2><p>Silakan cek kembali dalam waktu dekat.</p></div>
            ) : null}
            <p className="detail-back"><Link className="text-link" href="/search">← Kembali ke semua hotel</Link></p>
          </section>
        </div>
      ) : null}
    </PublicShell>
  );
}
