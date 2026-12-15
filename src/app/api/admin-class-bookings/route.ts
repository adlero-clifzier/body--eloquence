import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket, ResultSetHeader } from "mysql2";

import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

// ============================================================
// TYPES
// ============================================================

type BookingStatus = "PENDING" | "CONFIRMED" | "DECLINED";

interface AdminBookingRow extends RowDataPacket {
  class_booking_ID: string;
  class_ID: string;
  member_ID: string;
  member_name: string;
  class_name: string;
  instructor_name: string;
  facility_name: string;
  date: string;
  start_time: string;
  end_time: string;
  booking_status: BookingStatus;
  class_size: number;
  booking_count: number;
  created_at: string;
}

interface BookingLockRow extends RowDataPacket {
  class_booking_ID: string;
  class_ID: string;
  booking_status: BookingStatus;
}

interface ClassCapacityRow extends RowDataPacket {
  class_size: number;
  booking_count: number;
}

// ============================================================
// GET: RETRIEVE ALL CLASS BOOKINGS
// ============================================================

export async function GET() {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const [bookings] = await pool.execute<AdminBookingRow[]>(
      `
        SELECT
          cb.class_booking_ID,
          cb.class_ID,
          cb.member_ID,
          member_person.full_name AS member_name,
          c.class_name,
          instructor_person.full_name AS instructor_name,
          f.facility_name,
          DATE_FORMAT(c.date, '%Y-%m-%d') AS date,
          TIME_FORMAT(c.start_time, '%H:%i:%s') AS start_time,
          TIME_FORMAT(c.end_time, '%H:%i:%s') AS end_time,
          cb.booking_status,
          c.class_size,
          (
            SELECT COUNT(*)
            FROM ClassBooking cb_count
            WHERE cb_count.class_ID = c.class_ID
              AND cb_count.booking_status IN ('PENDING', 'CONFIRMED')
          ) AS booking_count,
          cb.created_at
        FROM ClassBooking cb
        INNER JOIN Member m
          ON cb.member_ID = m.person_ID
        INNER JOIN Person member_person
          ON m.person_ID = member_person.person_ID
        INNER JOIN Class c
          ON cb.class_ID = c.class_ID
        INNER JOIN Instructor i
          ON c.instructor_ID = i.person_ID
        INNER JOIN Person instructor_person
          ON i.person_ID = instructor_person.person_ID
        INNER JOIN Facility f
          ON c.facility_ID = f.facility_ID
        ORDER BY
          CASE cb.booking_status
            WHEN 'PENDING' THEN 1
            WHEN 'CONFIRMED' THEN 2
            WHEN 'DECLINED' THEN 3
          END,
          c.date ASC,
          c.start_time ASC,
          cb.created_at DESC
      `,
    );

    return NextResponse.json({ bookings }, { status: 200 });
  } catch (error) {
    console.error("GET /api/admin/class-bookings error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve class bookings." },
      { status: 500 },
    );
  }
}

// ============================================================
// PATCH: APPROVE OR DECLINE A CLASS BOOKING
// ============================================================

export async function PATCH(request: NextRequest) {
  const session = await getSession();

  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
  }

  let body: Record<string, unknown>;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  }

  const bookingId = body.bookingId;
  const bookingStatus = body.bookingStatus;

  if (
    typeof bookingId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      bookingId,
    )
  ) {
    return NextResponse.json(
      { message: "A valid booking ID is required." },
      { status: 400 },
    );
  }

  if (bookingStatus !== "CONFIRMED" && bookingStatus !== "DECLINED") {
    return NextResponse.json(
      { message: "A valid booking status is required." },
      { status: 400 },
    );
  }

  let connection: Awaited<ReturnType<typeof pool.getConnection>> | undefined;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // 1. Lock the booking.
    const [bookings] = await connection.execute<BookingLockRow[]>(
      `
        SELECT
          class_booking_ID,
          class_ID,
          booking_status
        FROM ClassBooking
        WHERE class_booking_ID = ?
        FOR UPDATE
      `,
      [bookingId],
    );

    if (bookings.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Class booking not found." },
        { status: 404 },
      );
    }

    const booking = bookings[0];

    // 2. Only pending bookings can be processed.
    if (booking.booking_status !== "PENDING") {
      await connection.rollback();

      return NextResponse.json(
        {
          message: `This booking has already been ${booking.booking_status.toLowerCase()}.`,
        },
        { status: 409 },
      );
    }

    // 3. Check capacity before confirming.
    if (bookingStatus === "CONFIRMED") {
      const [classes] = await connection.execute<ClassCapacityRow[]>(
        `
          SELECT
            c.class_size,
            (
              SELECT COUNT(*)
              FROM ClassBooking cb
              WHERE cb.class_ID = c.class_ID
                AND cb.booking_status IN ('PENDING', 'CONFIRMED')
            ) AS booking_count
          FROM Class c
          WHERE c.class_ID = ?
          FOR UPDATE
        `,
        [booking.class_ID],
      );

      if (classes.length === 0) {
        await connection.rollback();

        return NextResponse.json(
          { message: "Class not found." },
          { status: 404 },
        );
      }

      const classCapacity = Number(classes[0].class_size);
      const bookingCount = Number(classes[0].booking_count);

      // Pending bookings already reserve seats.
      // Approval does not consume an additional seat.
      if (bookingCount > classCapacity) {
        await connection.rollback();

        return NextResponse.json(
          {
            message:
              "Cannot approve this booking because the class has exceeded its capacity.",
          },
          { status: 409 },
        );
      }
    }

    // 4. Update the booking status.
    await connection.execute<ResultSetHeader>(
      `
        UPDATE ClassBooking
        SET booking_status = ?
        WHERE class_booking_ID = ?
      `,
      [bookingStatus, bookingId],
    );

    await connection.commit();

    return NextResponse.json(
      {
        message:
          bookingStatus === "CONFIRMED"
            ? "Class booking approved successfully."
            : "Class booking declined successfully.",
        bookingId,
        bookingStatus,
      },
      { status: 200 },
    );
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("PATCH /api/admin/class-bookings error:", error);

    return NextResponse.json(
      { message: "Failed to update class booking." },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}
