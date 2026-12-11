"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { HotelCard } from "@/components/hotel-card";
import { PublicShell } from "@/components/public-shell";
import { apiRequest } from "@/lib/api-client";
import type { HotelSummary } from "@/lib/types";

export function SearchHotels({
  initialCity,
  initialQuery,
}: {
  initialCity: string;
  initialQuery: string;
}) {
  const [city, setCity] = useState(initialCity);
  const [query, setQuery] = useState(initialQuery);
  const [hotels, setHotels] = useState<HotelSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadHotels = useCallback(async (destination: string, searchTerm: string) => {
    const params = new URLSearchParams();
    if (destination) params.set("city", destination);
    if (searchTerm) params.set("q", searchTerm);
    try {
      const result = await apiRequest<{ hotels: HotelSummary[] }>(
        `/api/hotels${params.size ? `?${params.toString()}` : ""}`,
      );
      setHotels(result.hotels);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Hotel belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadHotels(initialCity, initialQuery);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialCity, initialQuery, loadHotels]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (city) params.set("city", city);
    if (query.trim()) params.set("q", query.trim());
    window.history.replaceState(null, "", `/search${params.size ? `?${params}` : ""}`);
    setLoading(true);
    setError("");
    void loadHotels(city, query.trim());
  }

  return (
    <PublicShell>
      <section className="search-page">
        <div className="page-wrap">
          <div className="page-heading">
            <span className="eyebrow">Jelajahi koleksi kami</span>
            <h1>Temukan tempat untuk singgah.</h1>
            <p>Delapan alamat pilihan, masing-masing dengan cerita dan suasananya sendiri.</p>
          </div>
          <form className="results-toolbar" onSubmit={handleSubmit}>
            <div className="search-field">
              <label htmlFor="search-city">Kota tujuan</label>
              <select id="search-city" onChange={(event) => setCity(event.target.value)} value={city}>
                <option value="">Semua kota</option>
                <option value="Jakarta">Jakarta</option>
                <option value="Bandung">Bandung</option>
                <option value="Bali">Bali</option>
                <option value="Yogyakarta">Yogyakarta</option>
              </select>
            </div>
            <div className="search-field">
              <label htmlFor="search-query">Kata kunci</label>
              <input
                id="search-query"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Nama hotel, area, atau suasana"
                value={query}
              />
            </div>
            <button className="button" type="submit"><Search size={16} /> Cari</button>
          </form>

          <div className="results-caption">
            <span>{loading ? "Memuat pilihan..." : `${hotels.length} hotel ditemukan`}</span>
            <span>Indonesia · La Vie de Laufey</span>
          </div>
          {error ? <p className="error-inline">{error}</p> : null}
          {!loading && !error && hotels.length === 0 ? (
            <div className="empty-state">
              <h2>Belum ada tempat yang cocok.</h2>
              <p>Coba ubah kota atau kata kunci pencarian Anda.</p>
            </div>
          ) : null}
          {loading ? (
            <div className="loading-state">Menyiapkan pilihan hotel...</div>
          ) : (
            <div className="search-results">
              {hotels.map((hotel) => <HotelCard hotel={hotel} key={hotel.id} />)}
            </div>
          )}
        </div>
      </section>
    </PublicShell>
  );
}
