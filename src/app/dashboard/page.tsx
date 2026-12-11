"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  BedDouble,
  CalendarDays,
  CalendarCheck,
  ChartNoAxesCombined,
  FileSpreadsheet,
  Hotel as HotelIcon,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Tag,
  Users,
  UserRoundPlus,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ApiError, apiRequest, formatDate, formatRupiah } from "@/lib/api-client";
import { CheckInModal, WalkInModal } from "@/components/front-desk-modals";
import { FinancialReportPanel } from "@/components/financial-report-panel";
import { RoomRackPanel } from "@/components/room-rack-panel";
import { PromoCodePanel } from "@/components/promo-code-panel";
import type { AppRole, AppUser, Booking, HotelSummary } from "@/lib/types";

type DashboardView = "overview" | "bookings" | "hotels" | "reports" | "room-rack" | "promos";
type DashboardMetrics = {
  hotelCount?: number;
  activeBookings?: number;
  arrivalsToday?: number;
  grossRevenue?: number;
  userCount?: number;
  scheduledCheckIns?: number;
  scheduledCheckOuts?: number;
  currentlyStaying?: number;
};

type BookingFilter = "all" | "check-in" | "check-out";

interface MenuItem {
  id: DashboardView;
  label: string;
  icon: LucideIcon;
}

const roleTitles: Record<Exclude<AppRole, "guest">, string> = {
  admin: "Administrator",
  manager: "Hotel Manager",
  staff: "Petugas Front Desk",
};

const roleMenus: Record<Exclude<AppRole, "guest">, MenuItem[]> = {
  admin: [
    { id: "overview", label: "Ringkasan", icon: LayoutDashboard },
    { id: "bookings", label: "Reservasi", icon: CalendarCheck },
    { id: "hotels", label: "Hotel & kamar", icon: HotelIcon },
    { id: "reports", label: "Laporan keuangan", icon: FileSpreadsheet },
    { id: "room-rack", label: "Status kamar", icon: BedDouble },
    { id: "promos", label: "Kode Promo", icon: Tag },
  ],
  manager: [
    { id: "overview", label: "Ringkasan", icon: LayoutDashboard },
    { id: "bookings", label: "Reservasi", icon: CalendarCheck },
    { id: "reports", label: "Laporan keuangan", icon: FileSpreadsheet },
    { id: "promos", label: "Kode Promo", icon: Tag },
  ],
  staff: [
    { id: "overview", label: "Hari ini", icon: LayoutDashboard },
    { id: "bookings", label: "Meja depan", icon: BedDouble },
    { id: "room-rack", label: "Status kamar", icon: BedDouble },
  ],
};

const statusNames: Record<string, string> = {
  pending: "Menunggu",
  confirmed: "Terkonfirmasi",
  checked_in: "Check-in",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

function actionsFor(role: Exclude<AppRole, "guest">, status: string): string[] {
  if (role === "admin") {
    if (status === "pending") return ["confirmed", "cancelled"];
    if (status === "confirmed") return ["checked_in", "cancelled"];
    if (status === "checked_in") return ["completed"];
  }
  if (role === "manager") {
    if (status === "pending") return ["confirmed", "cancelled"];
    if (status === "confirmed") return ["checked_in", "cancelled"];
    if (status === "checked_in") return ["completed"];
  }
  if (role === "staff") {
    if (status === "pending") return ["confirmed"];
    if (status === "confirmed") return ["checked_in"];
    if (status === "checked_in") return ["completed"];
  }
  return [];
}

function actionLabel(status: string): string {
  const labels: Record<string, string> = {
    confirmed: "Konfirmasi",
    cancelled: "Batalkan",
    checked_in: "Check-in",
    completed: "Selesaikan",
  };
  return labels[status] ?? statusNames[status] ?? status;
}

function currentDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AppUser | null>(null);
  const [role, setRole] = useState<Exclude<AppRole, "guest"> | null>(null);
  const [view, setView] = useState<DashboardView>("overview");
  const [metrics, setMetrics] = useState<DashboardMetrics>({});
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [hotels, setHotels] = useState<HotelSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [checkInBooking, setCheckInBooking] = useState<Booking | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [bookingFilter, setBookingFilter] = useState<BookingFilter>("all");

  const loadData = useCallback(async (knownRole?: Exclude<AppRole, "guest">) => {
    try {
      const session = await apiRequest<{ user: AppUser }>("/api/auth/me");
      const currentRole = knownRole ?? session.user.role;
      if (currentRole === "guest") {
        router.replace("/my-bookings");
        return;
      }
      if (currentRole !== "admin" && currentRole !== "manager" && currentRole !== "staff") {
        throw new Error("Peran akun tidak dikenali.");
      }
      setUser(session.user);
      setRole(currentRole);

      const bookingsPath =
        currentRole === "admin"
          ? "/api/admin/bookings?pageSize=100"
          : currentRole === "manager"
          ? "/api/manager/bookings?pageSize=100"
          : `/api/petugas/bookings?date=${currentDate()}&filter=all&pageSize=100`;

      if (currentRole === "admin") {
        const [dashboard, bookingResult, hotelResult] = await Promise.all([
          apiRequest<{ dashboard: DashboardMetrics }>(`/api/admin/dashboard?date=${currentDate()}`),
          apiRequest<{ bookings: Booking[] }>(bookingsPath),
          apiRequest<{ hotels: HotelSummary[] }>("/api/admin/hotels"),
        ]);
        setMetrics(dashboard.dashboard);
        setBookings(bookingResult.bookings);
        setHotels(hotelResult.hotels);
      } else if (currentRole === "manager") {
        const [dashboard, bookingResult, hotelResult] = await Promise.all([
          apiRequest<{ dashboard: DashboardMetrics }>(`/api/manager/dashboard?date=${currentDate()}`),
          apiRequest<{ bookings: Booking[] }>(bookingsPath),
          apiRequest<{ hotels: HotelSummary[] }>("/api/hotels"),
        ]);
        setMetrics(dashboard.dashboard);
        setBookings(bookingResult.bookings);
        setHotels(hotelResult.hotels);
      } else {
        const [bookingResult, hotelResult] = await Promise.all([
          apiRequest<{ bookings: Booking[]; summary: DashboardMetrics }>(bookingsPath),
          apiRequest<{ hotels: HotelSummary[] }>("/api/hotels"),
        ]);
        setBookings(bookingResult.bookings);
        setMetrics(bookingResult.summary);
        setHotels(hotelResult.hotels);
      }
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        router.replace("/login?callbackUrl=%2Fdashboard");
      } else {
        setError(requestError instanceof Error ? requestError.message : "Data portal belum dapat dimuat.");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const menu = role ? roleMenus[role] : [];
  const visibleBookings = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("id-ID");
    return bookings.filter((booking) => {
      if (bookingFilter === "check-in" && !(booking.checkIn === currentDate() && booking.status === "confirmed")) {
        return false;
      }
      if (bookingFilter === "check-out" && !(booking.checkOut === currentDate() && booking.status === "checked_in")) {
        return false;
      }
      return (
        !query ||
        booking.bookingCode.toLocaleLowerCase("id-ID").includes(query) ||
        (booking.guestName ?? "").toLocaleLowerCase("id-ID").includes(query)
      );
    });
  }, [bookings, bookingFilter, searchQuery]);

  async function updateStatus(
    booking: Booking,
    status: string,
    checkInDetails?: { guestIdNumber: string; roomNumber: string },
  ) {
    if (!role) return false;
    setUpdating(booking.bookingCode);
    setError("");
    const endpointRole = role === "staff" ? "petugas" : role;
    try {
      await apiRequest(`/api/${endpointRole}/bookings/${encodeURIComponent(booking.bookingCode)}`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          ...(checkInDetails
            ? {
                guest_id_number: checkInDetails.guestIdNumber,
                room_number: checkInDetails.roomNumber,
              }
            : {}),
        }),
      });
      await loadData(role);
      return true;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Status reservasi belum dapat diperbarui.");
      return false;
    } finally {
      setUpdating("");
    }
  }

  async function logout() {
    setLoggingOut(true);
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
      router.replace("/login");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Tidak dapat keluar dari akun.");
      setLoggingOut(false);
    }
  }

  function refreshData() {
    setLoading(true);
    setError("");
    void loadData(role ?? undefined);
  }

  if (!role || !user) {
    return <main className="loading-state dashboard-loading">Memuat portal La Vie de Laufey...</main>;
  }

  const title =
    view === "overview"
      ? role === "staff" ? "Operasional hari ini" : "Ringkasan operasional"
      : view === "hotels" ? "Koleksi hotel"
      : view === "reports" ? "Laporan keuangan"
      : view === "room-rack" ? "Status kamar"
      : view === "promos" ? "Kode Promo"
      : role === "staff" ? "Daftar kedatangan & keberangkatan" : "Reservasi";

  function handleWalkInCreated(bookingCode: string, closeModal = true) {
    if (!role) return;
    if (closeModal) setWalkInOpen(false);
    setBookingFilter("all");
    setSearchQuery(bookingCode);
    setView("bookings");
    setLoading(true);
    void loadData(role);
  }

  return (
    <main className="dashboard-layout">
      <aside className="dashboard-sidebar">
        <Link className="dashboard-brand" href="/">
          La Vie de Laufey
          <small>Hotel management</small>
        </Link>
        <span className="dashboard-role">{roleTitles[role]}</span>
        <nav aria-label="Navigasi portal" className="dashboard-nav">
          {menu.map((item) => {
            const Icon = item.icon;
            return (
              <button
                aria-current={view === item.id ? "page" : undefined}
                className={view === item.id ? "active" : ""}
                key={item.id}
                onClick={() => setView(item.id)}
                type="button"
              >
                <Icon size={16} /> {item.label}
              </button>
            );
          })}
        </nav>
        <div className="dashboard-sidebar-bottom">
          <Link href="/">Kembali ke situs <ArrowUpRight size={14} /></Link>
          <button disabled={loggingOut} onClick={() => void logout()} type="button">
            <LogOut size={14} /> {loggingOut ? "Keluar..." : "Keluar"}
          </button>
        </div>
      </aside>

      <section className="dashboard-main">
        <div className="dashboard-topbar">
          <p>La Vie de Laufey <span> / </span>{roleTitles[role]}</p>
          <div className="dashboard-profile">
            <span className="avatar">{(user.name ?? user.email).slice(0, 1).toUpperCase()}</span>
            <span>{user.name ?? user.email}<br /><small>{user.email}</small></span>
          </div>
        </div>

        <div className="dashboard-heading">
          <div>
            <span className="eyebrow">{new Intl.DateTimeFormat("id-ID", { dateStyle: "full" }).format(new Date())}</span>
            <h1>{title}</h1>
            <p>Selamat datang, {user.name ?? roleTitles[role]}.</p>
          </div>
          <div className="dashboard-heading-actions">
            <button className="button" onClick={() => setWalkInOpen(true)} type="button">
              <UserRoundPlus size={15} /> + Pesanan Walk-In
            </button>
            <button className="button button-muted refresh-button" disabled={loading} onClick={refreshData} type="button">
              <RefreshCw size={14} /> Muat ulang
            </button>
          </div>
        </div>

        {error ? <p className="error-inline">{error}</p> : null}
        {loading ? <div className="loading-state">Memperbarui informasi...</div> : null}
        {!loading ? (
          <div className="daily-metric-grid">
            <Metric
              label="Jadwal Check-In Hari Ini"
              value={metrics.scheduledCheckIns ?? bookings.filter(
                (booking) => booking.checkIn === currentDate() && booking.status === "confirmed",
              ).length}
              icon={CalendarCheck}
            />
            <Metric
              label="Jadwal Check-Out Hari Ini"
              value={metrics.scheduledCheckOuts ?? bookings.filter(
                (booking) => booking.checkOut === currentDate() && booking.status === "checked_in",
              ).length}
              icon={CalendarDays}
            />
            <Metric
              label="Tamu Sedang Menginap"
              value={metrics.currentlyStaying ?? bookings.filter((booking) => booking.status === "checked_in").length}
              icon={BedDouble}
            />
          </div>
        ) : null}
        {!loading && (view === "overview" || view === "bookings") ? (
          <div className="booking-toolbar">
            <label className="booking-search">
              <span className="visually-hidden">Cari kode booking atau nama tamu</span>
              <input
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Cari kode booking atau nama tamu..."
                type="search"
                value={searchQuery}
              />
            </label>
            <div aria-label="Filter reservasi" className="booking-filter-tabs" role="tablist">
              {([
                ["all", "Semua Pesanan"],
                ["check-in", "Check-In Hari Ini"],
                ["check-out", "Check-Out Hari Ini"],
              ] as const).map(([filter, label]) => (
                <button
                  aria-selected={bookingFilter === filter}
                  className={bookingFilter === filter ? "active" : ""}
                  key={filter}
                  onClick={() => setBookingFilter(filter)}
                  role="tab"
                  type="button"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {!loading && view === "overview" ? (
          <>
            <div className="metric-grid">
              {role === "admin" ? (
                <>
                  <Metric label="Hotel aktif" value={metrics.hotelCount ?? hotels.length} icon={HotelIcon} />
                  <Metric label="Reservasi aktif" value={metrics.activeBookings ?? bookings.length} icon={CalendarCheck} />
                  <Metric label="Tamu terdaftar" value={metrics.userCount ?? 0} icon={Users} />
                  <Metric label="Pendapatan kotor" value={formatRupiah(metrics.grossRevenue ?? 0)} icon={ChartNoAxesCombined} />
                </>
              ) : role === "manager" ? (
                <>
                  <Metric label="Reservasi aktif" value={metrics.activeBookings ?? 0} icon={CalendarCheck} />
                  <Metric label="Kedatangan hari ini" value={metrics.arrivalsToday ?? 0} icon={Users} />
                  <Metric label="Hotel dalam koleksi" value={metrics.hotelCount ?? 0} icon={HotelIcon} />
                  <Metric label="Pendapatan kotor" value={formatRupiah(metrics.grossRevenue ?? 0)} icon={ChartNoAxesCombined} />
                </>
              ) : (
                <>
                  <Metric label="Kedatangan hari ini" value={metrics.arrivalsToday ?? 0} icon={CalendarCheck} />
                  <Metric label="Reservasi meja depan" value={metrics.activeBookings ?? 0} icon={BedDouble} />
                </>
              )}
            </div>
            <BookingsPanel
              bookings={visibleBookings}
              loading={false}
              role={role}
              updating={updating}
              onUpdate={(booking, status) => void updateStatus(booking, status)}
              onCheckIn={setCheckInBooking}
            />
          </>
        ) : null}
        {!loading && view === "bookings" ? (
          <BookingsPanel
            bookings={visibleBookings}
            loading={false}
            role={role}
            updating={updating}
            onUpdate={(booking, status) => void updateStatus(booking, status)}
            onCheckIn={setCheckInBooking}
          />
        ) : null}
        {!loading && view === "hotels" && role === "admin" ? (
          <section className="dashboard-panel">
            <div className="dashboard-panel-heading">
              <h2>Hotel La Vie de Laufey</h2>
              <span>{hotels.length} properti</span>
            </div>
            <div className="dashboard-hotel-grid">
              {hotels.map((hotel) => (
                <article className="dashboard-hotel" key={hotel.id}>
                  <strong>{hotel.name}</strong>
                  <span>{hotel.city} · {hotel.district}</span>
                  <span>{hotel.address}</span>
                </article>
              ))}
            </div>
            {hotels.length === 0 ? <p className="empty-copy">Belum ada data hotel.</p> : null}
          </section>
        ) : null}
        {!loading && view === "reports" && (role === "admin" || role === "manager") ? (
          <FinancialReportPanel hotels={hotels} />
        ) : null}
        {!loading && view === "promos" && (role === "admin" || role === "manager") ? (
          <PromoCodePanel />
        ) : null}
        {!loading && view === "room-rack" && (role === "admin" || role === "staff") ? (
          <RoomRackPanel hotels={hotels} />
        ) : null}
      </section>
      {walkInOpen ? (
        <WalkInModal
          onClose={() => setWalkInOpen(false)}
          onCreated={handleWalkInCreated}
        />
      ) : null}
      {checkInBooking ? (
        <CheckInModal
          bookingCode={checkInBooking.bookingCode}
          guestName={checkInBooking.guestName ?? "Tamu"}
          hotelId={checkInBooking.hotelId}
          roomTypeId={checkInBooking.roomTypeId}
          onClose={() => setCheckInBooking(null)}
          onConfirm={(guestIdNumber, roomNumber) => {
            return updateStatus(checkInBooking, "checked_in", { guestIdNumber, roomNumber })
              .then((success) => {
                if (success) setCheckInBooking(null);
                return success;
              });
          }}
        />
      ) : null}
    </main>
  );
}

function Metric({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number | string;
  icon: LucideIcon;
}) {
  return (
    <article className="metric-card">
      <span><Icon size={14} /> {label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function BookingsPanel({
  bookings,
  loading,
  role,
  updating,
  onUpdate,
  onCheckIn,
}: {
  bookings: Booking[];
  loading: boolean;
  role: Exclude<AppRole, "guest">;
  updating: string;
  onUpdate: (booking: Booking, status: string) => void;
  onCheckIn: (booking: Booking) => void;
}) {
  return (
    <section className="dashboard-panel">
      <div className="dashboard-panel-heading">
        <h2>Reservasi</h2>
        <span>{bookings.length} data</span>
      </div>
      {loading ? <div className="loading-state">Memuat reservasi...</div> : null}
      {!loading && bookings.length === 0 ? <p className="empty-copy">Belum ada reservasi untuk ditampilkan.</p> : null}
      {!loading && bookings.length > 0 ? (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Kode / Tamu</th>
                <th>Hotel &amp; kamar</th>
                <th>Menginap</th>
                <th>Total</th>
                <th>Pembayaran</th>
                <th>Kamar / dilayani</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => (
                <tr key={booking.bookingCode}>
                  <td>
                    <strong>{booking.bookingCode}</strong>
                    <br />{booking.guestName ?? "Tamu"}
                    {booking.guestPhone ? <><br /><small>{booking.guestPhone}</small></> : null}
                    {booking.guestEmail ? <><br /><small>{booking.guestEmail}</small></> : null}
                  </td>
                  <td>{booking.hotelName}<br /><small>{booking.roomType} · {booking.city}</small></td>
                  <td>{formatDate(booking.checkIn)}<br /><small>s/d {formatDate(booking.checkOut)}</small></td>
                  <td>{formatRupiah(booking.totalPrice)}</td>
                  <td>
                    <span className="table-payment-label">
                      {booking.paymentMethod === "CASH"
                        ? "Walk-In · Tunai"
                        : booking.paymentMethod === "EDC_CARD"
                          ? "Walk-In · EDC"
                          : `Midtrans · ${booking.midtransTransactionStatus ?? "Menunggu"}`}
                    </span>
                    {booking.paymentExpired && booking.status === "pending" ? (
                      <small className="payment-expired-label">Pembayaran kedaluwarsa</small>
                    ) : null}
                  </td>
                  <td>
                    {booking.roomNumber ?? "—"}
                    <br />
                    <small>{booking.handledByName ? `Dilayani: ${booking.handledByName}` : "Belum dilayani"}</small>
                  </td>
                  <td><span className={`status-pill status-${booking.status}`}>{statusNames[booking.status] ?? booking.status}</span></td>
                  <td>
                    <div className="table-actions">
                      {actionsFor(role, booking.status).map((nextStatus) => (
                        <button
                          className="table-action"
                          disabled={
                            updating === booking.bookingCode ||
                            (nextStatus === "confirmed" &&
                              !booking.paymentProof &&
                              !["CASH", "EDC_CARD"].includes(booking.paymentMethod ?? "") &&
                              !["settlement", "capture"].includes(booking.midtransTransactionStatus ?? ""))
                          }
                          key={nextStatus}
                          onClick={() => nextStatus === "checked_in" ? onCheckIn(booking) : onUpdate(booking, nextStatus)}
                          type="button"
                        >
                          {updating === booking.bookingCode ? "..." : actionLabel(nextStatus)}
                        </button>
                      ))}
                      {actionsFor(role, booking.status).length === 0 ? <span>—</span> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
