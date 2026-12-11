"use client";

import { useEffect, useState } from "react";
import { BedDouble } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import type { HotelSummary } from "@/lib/types";

interface RoomRackBooking {
  bookingCode: string;
  guestName: string;
  roomNumber: string | null;
  status: "confirmed" | "checked_in";
  checkIn: string;
  checkOut: string;
}

interface RackRoom {
  roomNumber: string;
  roomTypeId: number;
  roomTypeName: string;
  floor: number;
  state: "available" | "reserved" | "occupied" | "dirty" | "maintenance";
  booking?: RoomRackBooking;
  provisional?: boolean;
}

interface RoomTypeGroup {
  id: number;
  name: string;
  floor: number;
}

export function RoomRackPanel({ hotels }: { hotels: HotelSummary[] }) {
  const [hotelId, setHotelId] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [cleaningRoom, setCleaningRoom] = useState("");
  const [loadedResult, setLoadedResult] = useState<{
    hotelId: string;
    roomTypes: RoomTypeGroup[];
    rooms: RackRoom[];
    unassignedCount: number;
  } | null>(null);
  const [requestError, setRequestError] = useState<{ hotelId: string; message: string } | null>(null);
  const selectedHotelId = hotelId || (hotels[0] ? String(hotels[0].id) : "");

  useEffect(() => {
    if (!selectedHotelId) return;
    let active = true;
    apiRequest<{
      roomTypes: RoomTypeGroup[];
      rooms: RackRoom[];
      unassignedCount: number;
    }>(`/api/room-rack?hotelId=${encodeURIComponent(selectedHotelId)}`)
      .then((result) => {
        if (active) {
          setLoadedResult({ hotelId: selectedHotelId, ...result });
          setRequestError(null);
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setRequestError({
            hotelId: selectedHotelId,
            message: requestError instanceof Error ? requestError.message : "Status kamar belum dapat dimuat.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [selectedHotelId, refreshKey]);

  const loading = Boolean(selectedHotelId && loadedResult?.hotelId !== selectedHotelId && requestError?.hotelId !== selectedHotelId);
  const error = requestError?.hotelId === selectedHotelId ? requestError.message : "";

  const roomTypes = loadedResult?.hotelId === selectedHotelId ? loadedResult.roomTypes : [];
  const rackRooms = loadedResult?.hotelId === selectedHotelId ? loadedResult.rooms : [];
  const unassignedCount =
    loadedResult?.hotelId === selectedHotelId ? loadedResult.unassignedCount : 0;

  async function markClean(roomNumber: string) {
    setCleaningRoom(roomNumber);
    setRequestError(null);
    try {
      await apiRequest("/api/room-rack/clean", {
        method: "PATCH",
        body: JSON.stringify({ hotelId: Number(selectedHotelId), roomNumber }),
      });
      setRefreshKey((key) => key + 1);
    } catch (requestError) {
      setRequestError({
        hotelId: selectedHotelId,
        message: requestError instanceof Error ? requestError.message : "Status kamar belum dapat diperbarui.",
      });
    } finally {
      setCleaningRoom("");
    }
  }

  return (
    <section className="dashboard-panel room-rack-panel">
      <div className="dashboard-panel-heading">
        <h2>Status Kamar (Room Rack)</h2>
        <span>Operasional hari ini</span>
      </div>
      <label className="form-field room-rack-hotel-select">
        <span>Cabang hotel</span>
        <select onChange={(event) => setHotelId(event.target.value)} value={selectedHotelId}>
          <option value="">Pilih cabang</option>
          {hotels.map((hotel) => <option key={hotel.id} value={hotel.id}>{hotel.name} · {hotel.city}</option>)}
        </select>
      </label>
      {!hotels.length ? <p className="empty-copy">Daftar cabang belum tersedia untuk akun ini.</p> : null}
      {error ? <p className="error-inline" role="alert">{error}</p> : null}
      {loading ? <p className="empty-copy">Memuat status kamar...</p> : null}
      {!loading && selectedHotelId ? (
        <>
          <div aria-label="Legenda status kamar" className="room-rack-legend">
            <span><i className="rack-dot rack-dot-occupied" /> Terisi</span>
            <span><i className="rack-dot rack-dot-reserved" /> Dipesan</span>
            <span><i className="rack-dot rack-dot-available" /> Tersedia</span>
            <span><i className="rack-dot rack-dot-dirty" /> Perlu Dibersihkan</span>
          </div>
          {roomTypes.map((roomType) => (
            <section className="room-rack-floor" key={roomType.id}>
              <h3>Lantai {roomType.floor} · {roomType.name}</h3>
              <div className="room-rack-grid">
                {rackRooms
                  .filter((room) => room.roomTypeId === roomType.id)
                  .map((room) => (
                    <article className={`room-rack-room rack-${room.state}`} key={room.roomNumber}>
                      <strong><BedDouble size={17} /> {room.roomNumber}</strong>
                      <span>
                        {room.state === "occupied" ? "Terisi" : room.state === "reserved" ? "Dipesan" : room.state === "dirty" ? "Perlu Dibersihkan (DIRTY)" : room.state === "maintenance" ? "Maintenance" : "Tersedia"}
                      </span>
                      {room.booking ? (
                        <small>
                          {room.provisional ? "Alokasi visual sementara" : room.booking.guestName}
                          <br />{room.booking.bookingCode}
                        </small>
                      ) : null}
                      {room.state === "dirty" ? (
                        <button
                          className="room-clean-button"
                          disabled={cleaningRoom === room.roomNumber}
                          onClick={() => void markClean(room.roomNumber)}
                          type="button"
                        >
                          {cleaningRoom === room.roomNumber ? "Memperbarui..." : "Selesai Dibersihkan"}
                        </button>
                      ) : null}
                    </article>
                  ))}
              </div>
              {!rackRooms.some((room) => room.roomTypeId === roomType.id) ? (
                <p className="empty-copy">Belum ada kamar untuk tipe ini.</p>
              ) : null}
            </section>
          ))}
          {!roomTypes.length ? <p className="empty-copy">Belum ada tipe kamar di cabang ini.</p> : null}
          <p className="room-rack-note">
            Slot kuning tanpa nomor kamar adalah penanda visual sementara; nomor fisik belum dialokasikan ke reservasi.
          </p>
          {unassignedCount > 0 ? (
            <p className="form-error">{unassignedCount} jadwal check-in belum memiliki slot kamar yang tersedia di tampilan ini.</p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
