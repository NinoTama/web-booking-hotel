"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Tag } from "lucide-react";
import { apiRequest, formatDate, formatRupiah } from "@/lib/api-client";

interface Promo {
  id: number;
  code: string;
  description: string;
  discountType: "PERCENT" | "FIXED";
  discountValue: number;
  startsAt: string;
  endsAt: string;
  maxUses: number | null;
  usesCount: number;
  isActive: number;
}

function localDate(daysFromNow = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function PromoCodePanel() {
  const [promos, setPromos] = useState<Promo[]>([]);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<Promo["discountType"]>("PERCENT");
  const [discountValue, setDiscountValue] = useState("10");
  const [maxUses, setMaxUses] = useState("");
  const [startsAt, setStartsAt] = useState(localDate());
  const [endsAt, setEndsAt] = useState(`${new Date().getFullYear() + 1}-12-31`);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadPromos = useCallback(async () => {
    try {
      const result = await apiRequest<{ promos: Promo[] }>("/api/promos");
      setPromos(result.promos);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Kode promo belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPromos();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadPromos]);

  async function createPromo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await apiRequest("/api/promos", {
        method: "POST",
        body: JSON.stringify({
          code,
          description,
          discountType,
          discountValue: Number(discountValue),
          startsAt,
          endsAt,
          maxUses: maxUses ? Number(maxUses) : null,
        }),
      });
      setCode("");
      setDescription("");
      setMaxUses("");
      setNotice("Kode promo berhasil dibuat.");
      await loadPromos();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Kode promo belum dapat disimpan.");
    } finally {
      setSaving(false);
    }
  }

  async function updatePromo(promo: Promo, changes: { isActive: boolean } | null) {
    setError("");
    setNotice("");
    try {
      if (changes) {
        await apiRequest(`/api/promos/${promo.id}`, {
          method: "PATCH",
          body: JSON.stringify(changes),
        });
      } else {
        await apiRequest(`/api/promos/${promo.id}`, { method: "DELETE" });
      }
      setNotice(changes ? "Status promo diperbarui." : "Kode promo dinonaktifkan.");
      await loadPromos();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Status promo belum dapat diperbarui.");
    }
  }

  return (
    <section className="dashboard-panel promo-admin-panel">
      <div className="dashboard-panel-heading">
        <h2><Tag size={17} /> Kode Promo</h2>
        <span>Kelola diskon, kuota, dan masa berlaku</span>
      </div>
      <form className="promo-admin-form" onSubmit={(event) => void createPromo(event)}>
        <label className="form-field">
          <span>Kode unik</span>
          <input maxLength={40} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="LAUFEY10" required value={code} />
        </label>
        <label className="form-field">
          <span>Deskripsi</span>
          <input maxLength={255} onChange={(event) => setDescription(event.target.value)} placeholder="Diskon untuk tamu" value={description} />
        </label>
        <label className="form-field">
          <span>Tipe diskon</span>
          <select onChange={(event) => setDiscountType(event.target.value as Promo["discountType"])} value={discountType}>
            <option value="PERCENT">Persentase (%)</option>
            <option value="FIXED">Nominal (Rp)</option>
          </select>
        </label>
        <label className="form-field">
          <span>Nilai diskon</span>
          <input min="0.01" max={discountType === "PERCENT" ? "100" : undefined} onChange={(event) => setDiscountValue(event.target.value)} required step="0.01" type="number" value={discountValue} />
        </label>
        <label className="form-field">
          <span>Kuota penggunaan</span>
          <input min="1" onChange={(event) => setMaxUses(event.target.value)} placeholder="Tanpa batas" type="number" value={maxUses} />
        </label>
        <label className="form-field">
          <span>Berlaku mulai</span>
          <input onChange={(event) => setStartsAt(event.target.value)} required type="date" value={startsAt} />
        </label>
        <label className="form-field">
          <span>Berlaku sampai</span>
          <input onChange={(event) => setEndsAt(event.target.value)} required type="date" value={endsAt} />
        </label>
        <button className="button" disabled={saving} type="submit">
          <Plus size={15} /> {saving ? "Menyimpan..." : "Buat Kode Promo"}
        </button>
      </form>
      {error ? <p className="error-inline" role="alert">{error}</p> : null}
      {notice ? <p className="form-success" role="status">{notice}</p> : null}
      {loading ? <p className="empty-copy">Memuat daftar kode promo...</p> : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>Kode</th><th>Diskon</th><th>Periode</th><th>Penggunaan</th><th>Status</th><th>Aksi</th></tr>
            </thead>
            <tbody>
              {promos.map((promo) => (
                <tr key={promo.id}>
                  <td><strong>{promo.code}</strong><br /><small>{promo.description || "—"}</small></td>
                  <td>{promo.discountType === "PERCENT" ? `${promo.discountValue}%` : formatRupiah(promo.discountValue)}</td>
                  <td>{formatDate(promo.startsAt)} — {formatDate(promo.endsAt)}</td>
                  <td>{promo.usesCount}{promo.maxUses === null ? " / ∞" : ` / ${promo.maxUses}`}</td>
                  <td><span className={`status-pill ${promo.isActive ? "status-confirmed" : "status-cancelled"}`}>{promo.isActive ? "Aktif" : "Nonaktif"}</span></td>
                  <td className="promo-actions">
                    <button className="table-action" onClick={() => void updatePromo(promo, { isActive: !promo.isActive })} type="button">
                      {promo.isActive ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                    {promo.isActive ? (
                      <button className="cancel-link" onClick={() => void updatePromo(promo, null)} type="button">Hapus</button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!promos.length ? <p className="empty-copy">Belum ada kode promo. Buat promo pertama di atas.</p> : null}
        </div>
      )}
    </section>
  );
}
