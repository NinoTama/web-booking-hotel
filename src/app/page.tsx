"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Compass, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { HotelCard } from "@/components/hotel-card";
import { PublicShell } from "@/components/public-shell";
import { apiRequest } from "@/lib/api-client";
import type { HotelSummary } from "@/lib/types";

export default function HomePage() {
  const [hotels, setHotels] = useState<HotelSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest<{ hotels: HotelSummary[] }>("/api/hotels")
      .then(({ hotels: results }) => {
        if (active) setHotels(results.slice(0, 3));
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Hotel belum dapat dimuat.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PublicShell>
      <section className="hero">
        <Image
          alt="Hotel bergaya klasik modern dengan suasana hangat"
          className="hero-image"
          fill
          priority
          sizes="100vw"
          src="https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=2200&q=90"
        />
        <div className="hero-shade" />
        <div className="hero-content">
          <span className="eyebrow">Hospitality, with a little poetry</span>
          <h1>Ruang untuk<br />merasa di rumah.</h1>
          <p>
            Singgah sejenak di tempat yang menyatukan keanggunan klasik,
            kenyamanan modern, dan keramahan yang tulus.
          </p>
          <div className="hero-actions">
            <Link className="button button-light" href="/search">
              Temukan tempat menginap <ArrowRight size={16} />
            </Link>
            <a className="button button-outline" href="#pilihan">
              Cerita kami
            </a>
          </div>
        </div>
      </section>

      <form action="/search" className="search-strip" method="get">
        <div className="search-field">
          <label htmlFor="home-city">Destinasi</label>
          <select defaultValue="" id="home-city" name="city">
            <option value="">Semua kota</option>
            <option value="Jakarta">Jakarta</option>
            <option value="Bandung">Bandung</option>
            <option value="Bali">Bali</option>
            <option value="Yogyakarta">Yogyakarta</option>
          </select>
        </div>
        <div className="search-field">
          <label htmlFor="home-query">Nama hotel atau suasana</label>
          <input id="home-query" name="q" placeholder="Contoh: Ubud, heritage..." />
        </div>
        <button className="button" type="submit">
          <Compass size={16} /> Cari hotel
        </button>
      </form>

      <section className="section" id="pilihan">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Pilihan Laufey</span>
            <h2>Singgah yang berkesan.</h2>
          </div>
          <p>
            Setiap alamat punya karakternya sendiri, dirawat dengan detail
            hangat dan pelayanan yang terasa personal.
          </p>
        </div>
        {loading ? (
          <div className="loading-state">Menemukan tempat terbaik untuk Anda...</div>
        ) : error ? (
          <p className="error-inline">{error}</p>
        ) : (
          <div className="hotel-grid">
            {hotels.map((hotel) => <HotelCard hotel={hotel} key={hotel.id} />)}
          </div>
        )}
        <div className="section-cta">
          <Link className="text-link" href="/search">Jelajahi semua hotel <ArrowUpRight size={16} /></Link>
        </div>
      </section>

      <section className="experience-band">
        <div className="experience-inner">
          <div className="experience-copy">
            <span className="eyebrow">The Laufey feeling</span>
            <h2>Keanggunan yang terasa dekat.</h2>
            <p>
              Dari detail yang dipilih dengan cermat hingga sapaan yang
              mengingat nama Anda, kami percaya kemewahan sejati ada pada rasa
              nyaman yang sederhana.
            </p>
            <Link className="text-link" href="/search">Temukan kisah Anda <ArrowRight size={16} /></Link>
          </div>
          <div className="experience-photo">
            <Image
              alt="Kamar elegan dengan pencahayaan hangat"
              fill
              sizes="(max-width: 700px) 100vw, 50vw"
              src="https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1400&q=85"
            />
          </div>
        </div>
      </section>

      <section className="promise-row">
        <div><ShieldCheck size={19} /><span>Reservasi aman dan mudah</span></div>
        <div><Compass size={19} /><span>Empat destinasi istimewa</span></div>
        <div><ArrowRight size={19} /><span>Keramahan khas La Vie</span></div>
      </section>
    </PublicShell>
  );
}
