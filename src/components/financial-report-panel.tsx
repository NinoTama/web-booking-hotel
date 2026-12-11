"use client";

import { useState } from "react";
import { Download, Search } from "lucide-react";
import { apiRequest, formatDate, formatRupiah } from "@/lib/api-client";
import type { HotelSummary } from "@/lib/types";

interface FinancialReportRow {
  bookingCode: string;
  guestName: string;
  hotelName: string;
  roomType: string;
  roomNumber: string | null;
  createdAt: string;
  checkIn: string;
  checkOut: string;
  paymentMethod: string;
  totalPrice: number;
  status: string;
}

interface MonthlyRevenue {
  month: string;
  revenue: number;
}

function today(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function firstDayOfMonth(): string {
  return `${today().slice(0, 7)}-01`;
}

function csvCell(value: string | number): string {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function chartMonths(
  revenue: MonthlyRevenue[],
  startDate: string,
  endDate: string,
): MonthlyRevenue[] {
  const revenueByMonth = new Map(revenue.map((item) => [item.month, Number(item.revenue)]));
  const end = new Date(`${endDate.slice(0, 7)}-01T00:00:00.000Z`);
  const requestedStart = new Date(`${startDate.slice(0, 7)}-01T00:00:00.000Z`);
  const latestStart = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1));
  const cursor = requestedStart < latestStart ? latestStart : requestedStart;
  const months: MonthlyRevenue[] = [];
  while (cursor <= end) {
    const key = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, "0")}`;
    months.push({ month: key, revenue: revenueByMonth.get(key) ?? 0 });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

export function FinancialReportPanel({ hotels }: { hotels: HotelSummary[] }) {
  const [hotelId, setHotelId] = useState("");
  const [startDate, setStartDate] = useState(firstDayOfMonth);
  const [endDate, setEndDate] = useState(today);
  const [rows, setRows] = useState<FinancialReportRow[]>([]);
  const [monthlyRevenue, setMonthlyRevenue] = useState<MonthlyRevenue[]>([]);
  const [occupancyRate, setOccupancyRate] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadReport(download: boolean) {
    if (!startDate || !endDate || startDate > endDate) {
      setError("Rentang tanggal tidak valid.");
      return;
    }
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ startDate, endDate });
    if (hotelId) params.set("hotelId", hotelId);
    try {
      const result = await apiRequest<{
        rows: FinancialReportRow[];
        monthlyRevenue: MonthlyRevenue[];
        occupancyRate: number;
      }>(`/api/reports?${params}`);
      setRows(result.rows);
      setMonthlyRevenue(result.monthlyRevenue);
      setOccupancyRate(result.occupancyRate);
      setHasLoaded(true);
      if (download) {
        const headers = [
          "Kode booking",
          "Nama tamu",
          "Cabang",
          "Tipe kamar",
          "Nomor kamar",
          "Tanggal booking",
          "Check-in",
          "Check-out",
          "Metode bayar",
          "Status",
          "Total harga",
        ];
        const content = [
          headers,
          ...result.rows.map((row) => [
            row.bookingCode,
            row.guestName,
            row.hotelName,
            row.roomType,
            row.roomNumber ?? "",
            row.createdAt,
            row.checkIn,
            row.checkOut,
            row.paymentMethod,
            row.status,
            row.totalPrice,
          ]),
        ]
          .map((line) => line.map(csvCell).join(","))
          .join("\r\n");
        const blob = new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `laporan-lavie-${startDate}-${endDate}.csv`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Laporan belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="dashboard-panel financial-report-panel">
      <div className="dashboard-panel-heading">
        <h2>Laporan transaksi</h2>
        <span>Booking terkonfirmasi dan selesai</span>
      </div>
      <div className="report-filters">
        <label className="form-field">
          <span>Cabang hotel</span>
          <select onChange={(event) => setHotelId(event.target.value)} value={hotelId}>
            <option value="">Semua cabang</option>
            {hotels.map((hotel) => <option key={hotel.id} value={hotel.id}>{hotel.name} · {hotel.city}</option>)}
          </select>
        </label>
        <label className="form-field">
          <span>Dari tanggal</span>
          <input onChange={(event) => setStartDate(event.target.value)} type="date" value={startDate} />
        </label>
        <label className="form-field">
          <span>Sampai tanggal</span>
          <input onChange={(event) => setEndDate(event.target.value)} type="date" value={endDate} />
        </label>
        <button className="button button-muted" disabled={loading} onClick={() => void loadReport(false)} type="button">
          <Search size={15} /> {loading ? "Memuat..." : "Tampilkan"}
        </button>
        <button className="button" disabled={loading} onClick={() => void loadReport(true)} type="button">
          <Download size={15} /> Export Laporan (.CSV)
        </button>
      </div>
      {error ? <p className="error-inline" role="alert">{error}</p> : null}
      {hasLoaded ? (
        <>
          <div className="report-chart-grid">
            <section aria-label="Grafik tren pendapatan bulanan" className="report-chart-card">
              <div className="report-chart-heading">
                <h3>Tren Pendapatan Bulanan</h3>
                <span>12 bulan terakhir dalam rentang filter</span>
              </div>
              <RevenueChart data={chartMonths(monthlyRevenue, startDate, endDate)} />
            </section>
            <section aria-label="Grafik tingkat okupansi kamar" className="report-chart-card occupancy-chart-card">
              <div className="report-chart-heading">
                <h3>Tingkat Okupansi Kamar</h3>
                <span>Berdasarkan malam kamar terpesan dalam rentang tanggal</span>
              </div>
              <OccupancyChart value={occupancyRate} />
            </section>
          </div>
          <p className="report-result-count">{rows.length} transaksi ditemukan.</p>
          {rows.length ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Kode / Tamu</th><th>Cabang / Kamar</th><th>Tanggal</th><th>Status</th><th>Metode bayar</th><th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.bookingCode}>
                      <td><strong>{row.bookingCode}</strong><br />{row.guestName}</td>
                      <td>{row.hotelName}<br /><small>{row.roomType}{row.roomNumber ? ` · ${row.roomNumber}` : ""}</small></td>
                      <td>Booking {formatDate(row.createdAt)}<br /><small>{formatDate(row.checkIn)} — {formatDate(row.checkOut)}</small></td>
                      <td><span className="status-pill">{row.status}</span></td>
                      <td>{row.paymentMethod}</td>
                      <td>{formatRupiah(row.totalPrice)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="empty-copy">Tidak ada transaksi pada filter ini.</p>}
        </>
      ) : null}
    </section>
  );
}

function RevenueChart({ data }: { data: MonthlyRevenue[] }) {
  const maxRevenue = Math.max(1, ...data.map((item) => Number(item.revenue)));
  const chartWidth = 640;
  const chartHeight = 210;
  const top = 14;
  const bottom = 42;
  const chartAreaHeight = chartHeight - top - bottom;
  const slot = data.length ? chartWidth / data.length : chartWidth;
  const barWidth = Math.min(34, slot * 0.58);

  return data.length ? (
    <svg aria-label="Grafik batang pendapatan bulanan" className="revenue-chart-svg" role="img" viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
      {[0, 1, 2, 3].map((line) => {
        const y = top + (chartAreaHeight / 3) * line;
        return <line className="chart-grid-line" key={line} x1="0" x2={chartWidth} y1={y} y2={y} />;
      })}
      {data.map((item, index) => {
        const height = (Number(item.revenue) / maxRevenue) * chartAreaHeight;
        const x = slot * index + (slot - barWidth) / 2;
        const y = top + chartAreaHeight - height;
        const monthLabel = new Intl.DateTimeFormat("id-ID", { month: "short" }).format(
          new Date(`${item.month}-01T00:00:00.000Z`),
        );
        return (
          <g key={item.month}>
            <rect className="chart-revenue-bar" height={Math.max(1, height)} rx="3" width={barWidth} x={x} y={y}>
              <title>{item.month}: {formatRupiah(item.revenue)}</title>
            </rect>
            <text className="chart-month-label" textAnchor="middle" x={x + barWidth / 2} y={chartHeight - 14}>
              {monthLabel} {item.month.slice(2)}
            </text>
          </g>
        );
      })}
    </svg>
  ) : <p className="empty-copy">Belum ada data pendapatan pada rentang ini.</p>;
}

function OccupancyChart({ value }: { value: number }) {
  const boundedValue = Math.min(100, Math.max(0, value));
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const filled = (boundedValue / 100) * circumference;
  return (
    <div className="occupancy-chart">
      <svg aria-label={`Okupansi ${boundedValue.toFixed(1)} persen`} role="img" viewBox="0 0 140 140">
        <circle className="occupancy-track" cx="70" cy="70" r={radius} />
        <circle
          className="occupancy-value"
          cx="70"
          cy="70"
          r={radius}
          strokeDasharray={`${filled} ${circumference}`}
          transform="rotate(-90 70 70)"
        />
        <text className="occupancy-number" textAnchor="middle" x="70" y="67">{boundedValue.toFixed(1)}%</text>
        <text className="occupancy-caption" textAnchor="middle" x="70" y="86">rata-rata</text>
      </svg>
    </div>
  );
}
