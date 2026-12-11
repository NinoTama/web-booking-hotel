import { NextResponse, type NextRequest } from "next/server";
import type { RowDataPacket } from "mysql2";
import {
  authorizeApiRequest,
  isValidIsoDate,
  parsePositiveInteger,
  serverError,
} from "@/lib/api";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

interface FinancialReportRow extends RowDataPacket {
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

interface MonthlyRevenueRow extends RowDataPacket {
  month: string;
  revenue: number;
}

interface OccupiedRoomNights extends RowDataPacket {
  bookedRoomNights: number;
}

interface RoomInventory extends RowDataPacket {
  roomCount: number;
}

export async function GET(request: NextRequest) {
  const auth = await authorizeApiRequest(request, ["admin", "manager"]);
  if ("response" in auth) return auth.response;

  const { searchParams } = request.nextUrl;
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");
  const hotelIdValue = searchParams.get("hotelId");
  const hotelId = hotelIdValue ? parsePositiveInteger(hotelIdValue) : null;
  if (
    !isValidIsoDate(startDate) ||
    !isValidIsoDate(endDate) ||
    startDate > endDate ||
    (hotelIdValue && !hotelId)
  ) {
    return NextResponse.json({ error: "Rentang tanggal atau cabang hotel tidak valid." }, { status: 400 });
  }

  const hotelCondition = hotelId ? "AND b.hotel_id = ?" : "";
  const parameters: (string | number)[] = [startDate, endDate];
  if (hotelId) parameters.push(hotelId);
  try {
    const [rows, monthlyRevenue, occupiedRows, inventoryRows] = await Promise.all([
      pool.execute<FinancialReportRow[]>(
      `SELECT b.booking_code AS bookingCode,
              COALESCE(b.walk_in_guest_name, u.name, 'Tamu') AS guestName,
              h.name AS hotelName, rt.name AS roomType, b.room_number AS roomNumber,
              DATE_FORMAT(b.created_at, '%Y-%m-%d') AS createdAt,
              DATE_FORMAT(b.check_in, '%Y-%m-%d') AS checkIn,
              DATE_FORMAT(b.check_out, '%Y-%m-%d') AS checkOut,
              CASE
                WHEN b.midtrans_order_id IS NOT NULL THEN 'MIDTRANS'
                WHEN b.payment_method IS NOT NULL THEN b.payment_method
                ELSE 'TRANSFER'
              END AS paymentMethod,
              b.total_price AS totalPrice, b.status AS status
       FROM bookings b
       LEFT JOIN users u ON u.id = b.user_id
       JOIN hotels h ON h.id = b.hotel_id
       JOIN room_types rt ON rt.id = b.room_type_id
       WHERE b.status IN ('confirmed', 'checked_in', 'completed')
         AND DATE(b.created_at) BETWEEN ? AND ? ${hotelCondition}
       ORDER BY b.created_at DESC`,
      parameters,
      ),
      pool.execute<MonthlyRevenueRow[]>(
        `SELECT DATE_FORMAT(b.created_at, '%Y-%m') AS month,
                COALESCE(SUM(b.total_price), 0) AS revenue
         FROM bookings b
         WHERE b.status IN ('confirmed', 'checked_in', 'completed')
           AND DATE(b.created_at) BETWEEN ? AND ? ${hotelCondition}
         GROUP BY DATE_FORMAT(b.created_at, '%Y-%m')
         ORDER BY month ASC`,
        parameters,
      ),
      pool.execute<OccupiedRoomNights[]>(
        `SELECT COALESCE(SUM(GREATEST(0,
                  DATEDIFF(LEAST(b.check_out, DATE_ADD(?, INTERVAL 1 DAY)),
                           GREATEST(b.check_in, ?)))), 0) AS bookedRoomNights
         FROM bookings b
         WHERE b.status IN ('confirmed', 'checked_in', 'completed')
           AND b.check_in < DATE_ADD(?, INTERVAL 1 DAY)
           AND b.check_out > ? ${hotelCondition}`,
        [endDate, startDate, endDate, startDate, ...(hotelId ? [hotelId] : [])],
      ),
      pool.execute<RoomInventory[]>(
        `SELECT COALESCE(SUM(available_rooms), 0) AS roomCount
         FROM room_types ${hotelId ? "WHERE hotel_id = ?" : ""}`,
        hotelId ? [hotelId] : [],
      ),
    ]);
    const days = Math.max(
      1,
      (Date.parse(`${endDate}T00:00:00.000Z`) -
        Date.parse(`${startDate}T00:00:00.000Z`)) /
        86_400_000 +
        1,
    );
    const possibleRoomNights = Number(inventoryRows[0][0]?.roomCount ?? 0) * days;
    const occupancyRate = possibleRoomNights
      ? Math.min(
          100,
          (Number(occupiedRows[0][0]?.bookedRoomNights ?? 0) / possibleRoomNights) * 100,
        )
      : 0;
    return NextResponse.json({
      rows: rows[0],
      totalRows: rows[0].length,
      monthlyRevenue: monthlyRevenue[0],
      occupancyRate,
    });
  } catch (error) {
    return serverError(error, "reports.financial");
  }
}
