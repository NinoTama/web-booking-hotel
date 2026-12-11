import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, MapPin, Star } from "lucide-react";
import type { HotelSummary } from "@/lib/types";
import { formatRupiah } from "@/lib/api-client";

export function HotelCard({ hotel }: { hotel: HotelSummary }) {
  return (
    <article className="hotel-card">
      <Link
        aria-label={`Lihat ${hotel.name}`}
        className="hotel-card-image"
        href={`/hotels/${hotel.id}`}
      >
        <Image
          alt={hotel.name}
          className="cover-image"
          fill
          sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 33vw"
          src={hotel.coverImageUrl}
        />
        <span className="image-label">La Vie signature</span>
      </Link>
      <div className="hotel-card-body">
        <div className="hotel-card-topline">
          <span className="eyebrow">{hotel.city}</span>
          <span className="rating"><Star size={14} fill="currentColor" /> {Number(hotel.starRating).toFixed(1)}</span>
        </div>
        <h3><Link href={`/hotels/${hotel.id}`}>{hotel.name}</Link></h3>
        <p className="hotel-location"><MapPin size={15} /> {hotel.district}</p>
        {hotel.reviewCount ? (
          <p className="hotel-review-summary">
            <Star aria-hidden="true" fill="currentColor" size={12} />
            {Number(hotel.averageRating ?? 0).toFixed(1)} · {hotel.reviewCount} ulasan tamu
          </p>
        ) : null}
        <div className="hotel-card-footer">
          <span className="price-label">
            Mulai dari
            <strong>{hotel.startingPrice ? formatRupiah(hotel.startingPrice) : "Hubungi kami"}</strong>
            <small> / malam</small>
          </span>
          <Link aria-label={`Pesan ${hotel.name}`} className="round-link" href={`/hotels/${hotel.id}`}>
            <ArrowUpRight size={19} />
          </Link>
        </div>
      </div>
    </article>
  );
}
