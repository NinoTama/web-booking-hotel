"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Script from "next/script";
import { X } from "lucide-react";
import { ApiError, apiRequest, formatRupiah } from "@/lib/api-client";
import type { HotelDetail, HotelSummary, RoomType } from "@/lib/types";

interface WalkInBookingResult {
  booking: {
    bookingCode: string;
  };
}

type WalkInPaymentMethod = "CASH" | "EDC_CARD" | "MIDTRANS";

function localDate(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function ModalFrame({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div className="proof-modal-backdrop" onClick={onClose} role="presentation">
      <section
        aria-labelledby="front-desk-modal-title"
        aria-modal="true"
        className="proof-modal front-desk-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="proof-modal-heading">
          <div>
            <span className="eyebrow">Resepsionis · Front desk</span>
            <h2 id="front-desk-modal-title">{title}</h2>
          </div>
          <button aria-label="Tutup" className="icon-button" onClick={onClose} type="button">
            <X size={18} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function WalkInModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (bookingCode: string, closeModal?: boolean) => void;
}) {
  const [hotels, setHotels] = useState<HotelSummary[]>([]);
  const [hotelId, setHotelId] = useState("");
  const [rooms, setRooms] = useState<RoomType[]>([]);
  const [roomsHotelId, setRoomsHotelId] = useState("");
  const [roomTypeId, setRoomTypeId] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestCount, setGuestCount] = useState(1);
  const [checkIn, setCheckIn] = useState(localDate());
  const [checkOut, setCheckOut] = useState(localDate(1));
  const [paymentMethod, setPaymentMethod] = useState<WalkInPaymentMethod>("CASH");
  const [loadingHotels, setLoadingHotels] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [paymentNotice, setPaymentNotice] = useState("");
  const [snapReady, setSnapReady] = useState(false);
  const [createdBookingCode, setCreatedBookingCode] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest<{ hotels: HotelSummary[] }>("/api/hotels")
      .then(({ hotels: result }) => {
        if (active) setHotels(result);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error ? requestError.message : "Daftar hotel belum dapat dimuat.",
          );
        }
      })
      .finally(() => {
        if (active) setLoadingHotels(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!hotelId) return;
    apiRequest<{ hotel: HotelDetail }>(`/api/hotels/${encodeURIComponent(hotelId)}`)
      .then(({ hotel }) => {
        if (active) {
          setRooms(hotel.roomTypes);
          setRoomsHotelId(hotelId);
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error ? requestError.message : "Tipe kamar belum dapat dimuat.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [hotelId]);

  const selectedRoom =
    roomsHotelId === hotelId ? rooms.find((room) => String(room.id) === roomTypeId) : undefined;
  const stayNights =
    checkIn && checkOut && checkOut > checkIn
      ? (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) /
        86_400_000
      : 0;
  const estimatedTotal = selectedRoom
    ? Math.round(selectedRoom.pricePerNight * stayNights * 1.11)
    : 0;

  async function openMidtransPopup(bookingCode: string) {
    if (!window.snap) {
      throw new Error("Popup Midtrans belum siap. Tunggu beberapa saat lalu coba kembali.");
    }
    const payment = await apiRequest<{ token: string; order_id: string }>(
      "/api/payments/create-snap",
      {
        method: "POST",
        body: JSON.stringify({ booking_code: bookingCode }),
      },
    );
    window.snap.pay(payment.token, {
      onSuccess: () => {
        void apiRequest<{
          success: boolean;
          booking_status: string;
        }>("/api/payments/verify", {
          method: "POST",
          body: JSON.stringify({
            booking_code: bookingCode,
            order_id: payment.order_id,
          }),
        })
          .then((result) => {
            if (result.success || result.booking_status === "confirmed") {
              onCreated(bookingCode);
            } else {
              setError("Pembayaran belum terkonfirmasi. Silakan muat ulang daftar reservasi.");
              onCreated(bookingCode, false);
            }
          })
          .catch((requestError: unknown) => {
            setError(
              requestError instanceof Error
                ? requestError.message
                : "Pembayaran berhasil, tetapi statusnya belum dapat diverifikasi.",
            );
            onCreated(bookingCode, false);
          });
      },
      onPending: () => {
        setPaymentNotice("Pembayaran menunggu proses QRIS/Virtual Account. Booking tetap berstatus PENDING.");
      },
      onError: () => {
        setError("Pembayaran belum berhasil. Anda dapat mencoba kembali melalui tombol Midtrans.");
      },
      onClose: () => {
        setPaymentNotice("Popup pembayaran ditutup. Anda dapat membukanya kembali selama belum kedaluwarsa.");
      },
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createdBookingCode && paymentMethod === "MIDTRANS") {
      setSubmitting(true);
      setError("");
      try {
        await openMidtransPopup(createdBookingCode);
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : "Popup Midtrans belum dapat dibuka.");
      } finally {
        setSubmitting(false);
      }
      return;
    }
    if (!selectedRoom || guestCount > selectedRoom.capacity) {
      setError("Pilih tipe kamar dan jumlah tamu sesuai kapasitas.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const result = await apiRequest<WalkInBookingResult>("/api/admin/bookings/walk-in", {
        method: "POST",
        body: JSON.stringify({
          hotelId: Number(hotelId),
          roomTypeId: selectedRoom.id,
          guestName,
          guestPhone,
          guestCount,
          checkIn,
          checkOut,
          paymentMethod,
        }),
      });
      if (paymentMethod !== "MIDTRANS") {
        onCreated(result.booking.bookingCode);
        return;
      }
      setCreatedBookingCode(result.booking.bookingCode);
      onCreated(result.booking.bookingCode, false);
      await openMidtransPopup(result.booking.bookingCode);
    } catch (requestError) {
      setError(
        requestError instanceof ApiError || requestError instanceof Error
          ? requestError.message
          : "Pesanan walk-in belum dapat disimpan.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
    {paymentMethod === "MIDTRANS" && process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ? (
      <Script
        data-client-key={process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY}
        onError={() => setError("Script pembayaran Midtrans tidak dapat dimuat.")}
        onReady={() => setSnapReady(true)}
        src="https://app.sandbox.midtrans.com/snap/snap.js"
        strategy="afterInteractive"
      />
    ) : null}
    <ModalFrame onClose={onClose} title="Pesanan Walk-In">
      <form className="front-desk-form" onSubmit={(event) => void submit(event)}>
        <div className="front-desk-form-grid">
          <div className="form-field">
            <label htmlFor="walkin-guest-name">Nama tamu</label>
            <input
              autoComplete="name"
              id="walkin-guest-name"
              maxLength={100}
              onChange={(event) => setGuestName(event.target.value)}
              required
              value={guestName}
            />
          </div>
          <div className="form-field">
            <label htmlFor="walkin-guest-phone">Nomor telepon</label>
            <input
              autoComplete="tel"
              id="walkin-guest-phone"
              maxLength={30}
              onChange={(event) => setGuestPhone(event.target.value)}
              type="tel"
              value={guestPhone}
            />
          </div>
        </div>
        <div className="form-field">
          <label htmlFor="walkin-hotel">Hotel</label>
          <select
            id="walkin-hotel"
            onChange={(event) => {
              setHotelId(event.target.value);
              setRoomTypeId("");
              setRoomsHotelId("");
            }}
            required
            value={hotelId}
          >
            <option value="">{loadingHotels ? "Memuat hotel..." : "Pilih hotel"}</option>
            {hotels.map((hotel) => (
              <option key={hotel.id} value={hotel.id}>{hotel.name} · {hotel.city}</option>
            ))}
          </select>
        </div>
        <div className="front-desk-form-grid">
          <div className="form-field">
            <label htmlFor="walkin-room-type">Tipe kamar</label>
            <select
              id="walkin-room-type"
              onChange={(event) => setRoomTypeId(event.target.value)}
              required
              value={roomTypeId}
            >
              <option value="">Pilih tipe kamar</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name} · {formatRupiah(room.pricePerNight)}/malam · maks. {room.capacity}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="walkin-guests">Jumlah tamu</label>
            <select
              id="walkin-guests"
              onChange={(event) => setGuestCount(Number(event.target.value))}
              value={guestCount}
            >
              {Array.from({ length: selectedRoom?.capacity ?? 1 }, (_, index) => index + 1).map((count) => (
                <option key={count} value={count}>{count} tamu</option>
              ))}
            </select>
          </div>
        </div>
        <div className="front-desk-form-grid">
          <div className="form-field">
            <label htmlFor="walkin-check-in">Check-in</label>
            <input
              id="walkin-check-in"
              min={localDate()}
              onChange={(event) => setCheckIn(event.target.value)}
              required
              type="date"
              value={checkIn}
            />
          </div>
          <div className="form-field">
            <label htmlFor="walkin-check-out">Check-out</label>
            <input
              id="walkin-check-out"
              min={checkIn || localDate()}
              onChange={(event) => setCheckOut(event.target.value)}
              required
              type="date"
              value={checkOut}
            />
          </div>
        </div>
        <div className="front-desk-form-grid">
          <div className="form-field">
            <label htmlFor="walkin-payment-method">Metode pembayaran</label>
            <select
              disabled={Boolean(createdBookingCode)}
              id="walkin-payment-method"
              onChange={(event) => {
                setPaymentMethod(event.target.value as WalkInPaymentMethod);
                setError("");
                setPaymentNotice("");
              }}
              value={paymentMethod}
            >
              <option value="CASH">Tunai (lunas di tempat)</option>
              <option value="EDC_CARD">EDC Kasir (lunas di tempat)</option>
              <option value="MIDTRANS">Midtrans (QRIS / Virtual Account)</option>
            </select>
          </div>
          <div className="walkin-total">
            <small>Estimasi total · termasuk pajak 11%</small>
            <strong>{formatRupiah(estimatedTotal)}</strong>
          </div>
        </div>
        {paymentMethod === "MIDTRANS" && !process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ? (
          <p className="form-error">NEXT_PUBLIC_MIDTRANS_CLIENT_KEY belum dikonfigurasi.</p>
        ) : null}
        {paymentMethod === "MIDTRANS" && process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY && !snapReady ? (
          <p className="secure-note">Menyiapkan popup pembayaran Midtrans...</p>
        ) : null}
        {paymentNotice ? <p className="form-success" role="status">{paymentNotice}</p> : null}
        {error ? <p className="form-error">{error}</p> : null}
        <div className="front-desk-modal-actions">
          <button className="button button-muted" onClick={onClose} type="button">Batal</button>
          <button
            className="button"
            disabled={
              submitting ||
              loadingHotels ||
              !selectedRoom ||
              stayNights < 1 ||
              (paymentMethod === "MIDTRANS" &&
                (!snapReady || !process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY))
            }
            type="submit"
          >
            {submitting
              ? "Memproses..."
              : createdBookingCode
                ? "Buka kembali pembayaran Midtrans"
                : paymentMethod === "MIDTRANS"
                  ? "Simpan & Bayar via Midtrans"
                  : "Simpan pesanan"}
          </button>
        </div>
      </form>
    </ModalFrame>
    </>
  );
}

export function CheckInModal({
  bookingCode,
  guestName,
  hotelId,
  roomTypeId,
  onClose,
  onConfirm,
}: {
  bookingCode: string;
  guestName: string;
  hotelId: number;
  roomTypeId: number;
  onClose: () => void;
  onConfirm: (guestIdNumber: string, roomNumber: string) => Promise<boolean>;
}) {
  const [guestIdNumber, setGuestIdNumber] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [roomsRefreshKey, setRoomsRefreshKey] = useState(0);
  const [roomResult, setRoomResult] = useState<{
    key: string;
    rooms: { roomNumber: string; isAvailable: boolean; status?: string }[];
  } | null>(null);
  const [roomError, setRoomError] = useState<{ key: string; message: string } | null>(null);
  const roomQueryKey = `${hotelId}:${roomTypeId}:${roomsRefreshKey}`;

  useEffect(() => {
    let active = true;
    apiRequest<{ rooms: { roomNumber: string; isAvailable: boolean; status?: string }[] }>(
      `/api/admin/available-rooms?hotelId=${hotelId}&roomTypeId=${roomTypeId}`,
    )
      .then(({ rooms }) => {
        if (active) {
          setRoomResult({ key: roomQueryKey, rooms });
          setRoomError(null);
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setRoomError({
            key: roomQueryKey,
            message: requestError instanceof Error ? requestError.message : "Daftar nomor kamar belum dapat dimuat.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [hotelId, roomQueryKey, roomTypeId]);

  const rooms = roomResult?.key === roomQueryKey ? roomResult.rooms : [];
  const loadingRooms =
    roomResult?.key !== roomQueryKey && roomError?.key !== roomQueryKey;
  const roomsError = roomError?.key === roomQueryKey ? roomError.message : "";

  const canSubmit =
    /^\d{5,16}$/.test(guestIdNumber.trim()) &&
    rooms.some((room) => room.roomNumber === roomNumber && room.isAvailable) &&
    !loadingRooms;

  return (
    <ModalFrame onClose={onClose} title="Verifikasi Check-In">
      <form
        className="front-desk-form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!canSubmit || submitting) return;
          setSubmitting(true);
          setSubmitError("");
          try {
            const success = await onConfirm(guestIdNumber.trim(), roomNumber);
            if (!success) {
              setSubmitError("Check-in belum berhasil. Periksa kembali kamar yang dipilih.");
              setRoomNumber("");
              setRoomsRefreshKey((current) => current + 1);
            }
          } finally {
            setSubmitting(false);
          }
        }}
      >
        <p className="checkin-guest-summary">
          {guestName} <span>·</span> {bookingCode}
        </p>
        <div className="form-field">
          <label htmlFor="checkin-guest-id">No. KTP/SIM</label>
          <input
            autoComplete="off"
            id="checkin-guest-id"
            inputMode="numeric"
            maxLength={16}
            minLength={5}
            onChange={(event) =>
              setGuestIdNumber(event.target.value.replace(/\D/g, "").slice(0, 16))
            }
            pattern="[0-9]{5,16}"
            placeholder="5-16 digit angka"
            required
            type="text"
            value={guestIdNumber}
          />
        </div>
        <div className="form-field">
          <span id="checkin-room-number-label">Nomor kamar</span>
          {loadingRooms ? <p className="secure-note">Memuat daftar nomor kamar...</p> : null}
          {roomsError ? <p className="form-error" role="alert">{roomsError}</p> : null}
          {!loadingRooms && !roomsError && rooms.length === 0 ? (
            <p className="secure-note">Tidak ada nomor kamar untuk tipe kamar ini.</p>
          ) : null}
          {rooms.length > 0 ? (
            <div aria-labelledby="checkin-room-number-label" className="room-choice-grid" role="radiogroup">
              {rooms.map((room) => (
                <button
                  aria-checked={roomNumber === room.roomNumber}
                  className={[
                    "room-choice",
                    room.isAvailable ? "available" : "unavailable",
                    roomNumber === room.roomNumber ? "selected" : "",
                  ].filter(Boolean).join(" ")}
                  disabled={!room.isAvailable || submitting}
                  key={room.roomNumber}
                  onClick={() => {
                    setRoomNumber(room.roomNumber);
                    setSubmitError("");
                  }}
                  role="radio"
                  type="button"
                >
                  <strong>{room.roomNumber}</strong>
                  <span>{room.isAvailable ? roomNumber === room.roomNumber ? "Dipilih" : "Tersedia" : room.status === "DIRTY" ? "Perlu dibersihkan" : room.status === "MAINTENANCE" ? "Maintenance" : "Terisi"}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <p className="secure-note">Data identitas disimpan pada reservasi untuk catatan operasional.</p>
        {submitError ? <p className="form-error" role="alert">{submitError}</p> : null}
        <div className="front-desk-modal-actions">
          <button className="button button-muted" onClick={onClose} type="button">Batal</button>
          <button className="button" disabled={!canSubmit || submitting} type="submit">
            {submitting ? "Memverifikasi..." : "Verifikasi &amp; Check-In"}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}
