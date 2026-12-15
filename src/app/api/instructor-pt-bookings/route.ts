import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket, ResultSetHeader } from "mysql2";

import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

// ============================================================
// TYPES
// ============================================================

type BookingStatus = "PENDING" | "CONFIRMED" | "DECLINED";

type BookingAction = "CONFIRM" | "DECLINE";

interface PTBookingRow extends RowDataPacket {
  PT_booking_ID: string;
  member_ID: string;
  member_name: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  booking_status: BookingStatus;
  created_at: string;
}

// ============================================================
// GET: RETRIEVE THE INSTRUCTOR'S PT BOOKINGS
// ============================================================

export async function GET() {
  try {
    const session = await getSession();

    if (!session || session.role !== "INSTRUCTOR") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const [bookings] = await pool.execute<PTBookingRow[]>(
      `
        SELECT
          pt.PT_booking_ID,
          pt.member_ID,
          p.full_name AS member_name,
          DATE_FORMAT(pt.booking_date, '%Y-%m-%d') AS booking_date,
          TIME_FORMAT(pt.start_time, '%H:%i:%s') AS start_time,
          TIME_FORMAT(pt.end_time, '%H:%i:%s') AS end_time,
          pt.booking_status,
          DATE_FORMAT(pt.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
        FROM PTBooking pt
        INNER JOIN Member m
          ON pt.member_ID = m.person_ID
        INNER JOIN Person p
          ON m.person_ID = p.person_ID
        WHERE pt.instructor_ID = ?
        ORDER BY
          pt.booking_date ASC,
          pt.start_time ASC
      `,
      [session.personId],
    );

    return NextResponse.json({ bookings }, { status: 200 });
  } catch (error) {
    console.error("GET /api/instructor/pt-bookings error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve PT bookings." },
      { status: 500 },
    );
  }
}

// ============================================================
// PATCH: CONFIRM OR DECLINE A PT BOOKING
// ============================================================

export async function PATCH(request: NextRequest) {
  try {
    const session = await getSession();

    if (!session || session.role !== "INSTRUCTOR") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    let body: {
      ptBookingId?: unknown;
      action?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { message: "Invalid request body." },
        { status: 400 },
      );
    }

    const { ptBookingId, action } = body;

    if (
      typeof ptBookingId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        ptBookingId,
      )
    ) {
      return NextResponse.json(
        { message: "Invalid PT booking ID." },
        { status: 400 },
      );
    }

    if (action !== "CONFIRM" && action !== "DECLINE") {
      return NextResponse.json(
        { message: "Action must be CONFIRM or DECLINE." },
        { status: 400 },
      );
    }

    const newStatus: BookingStatus =
      action === "CONFIRM" ? "CONFIRMED" : "DECLINED";

    // Only update bookings that:
    // 1. Belong to the currently logged-in instructor.
    // 2. Are still pending.
    const [result] = await pool.execute<ResultSetHeader>(
      `
        UPDATE PTBooking
        SET booking_status = ?
        WHERE PT_booking_ID = ?
          AND instructor_ID = ?
          AND booking_status = 'PENDING'
      `,
      [newStatus, ptBookingId, session.personId],
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        {
          message:
            "Booking not found, does not belong to you, or is no longer pending.",
        },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        message: `PT booking successfully ${action.toLowerCase()}ed.`,
        bookingStatus: newStatus,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("PATCH /api/instructor/pt-bookings error:", error);

    return NextResponse.json(
      { message: "Failed to update PT booking." },
      { status: 500 },
    );
  }
}
