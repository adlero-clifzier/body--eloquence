import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";

import type { RowDataPacket, ResultSetHeader } from "mysql2";

import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

// ============================================================
// TYPES
// ============================================================

type BookingStatus = "PENDING" | "CONFIRMED" | "DECLINED";

interface ClassBookingRow extends RowDataPacket {
  class_booking_ID: string;
  class_ID: string;
  class_name: string;
  instructor_name: string;
  facility_name: string;
  date: string;
  start_time: string;
  end_time: string;
  booking_status: BookingStatus;
}

interface MemberRow extends RowDataPacket {
  person_ID: string;
}

interface ClassRow extends RowDataPacket {
  class_ID: string;
  class_size: number;
  date: string;
  start_time: string;
  end_time: string;
}

interface ExistingBookingRow extends RowDataPacket {
  class_booking_ID: string;
  booking_status: BookingStatus;
}

interface CountRow extends RowDataPacket {
  booking_count: number;
}

interface ConflictRow extends RowDataPacket {
  conflict_ID: string;
}

// ============================================================
// HELPERS
// ============================================================

function isValidUUID(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

// ============================================================
// GET: RETRIEVE THE MEMBER'S CLASS BOOKINGS
// ============================================================

export async function GET() {
  try {
    const session = await getSession();

    if (!session || session.role !== "MEMBER") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const [bookings] = await pool.execute<ClassBookingRow[]>(
      `
        SELECT
          cb.class_booking_ID,
          cb.class_ID,
          c.class_name,
          p.full_name AS instructor_name,
          f.facility_name,
          DATE_FORMAT(c.date, '%Y-%m-%d') AS date,
          TIME_FORMAT(c.start_time, '%H:%i:%s') AS start_time,
          TIME_FORMAT(c.end_time, '%H:%i:%s') AS end_time,
          cb.booking_status
        FROM ClassBooking cb
        INNER JOIN Class c
          ON cb.class_ID = c.class_ID
        INNER JOIN Instructor i
          ON c.instructor_ID = i.person_ID
        INNER JOIN Person p
          ON i.person_ID = p.person_ID
        INNER JOIN Facility f
          ON c.facility_ID = f.facility_ID
        WHERE cb.member_ID = ?
        ORDER BY
          c.date DESC,
          c.start_time DESC
      `,
      [session.personId],
    );

    return NextResponse.json({ bookings }, { status: 200 });
  } catch (error) {
    console.error("GET /api/class-bookings error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve class bookings." },
      { status: 500 },
    );
  }
}

// ============================================================
// POST: BOOK A CLASS
// ============================================================

export async function POST(request: NextRequest) {
  const session = await getSession();

  if (!session || session.role !== "MEMBER") {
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

  const classId = body.classId;

  if (typeof classId !== "string" || !isValidUUID(classId)) {
    return NextResponse.json(
      { message: "A valid class ID is required." },
      { status: 400 },
    );
  }

  let connection: Awaited<ReturnType<typeof pool.getConnection>> | undefined;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // 1. Lock the member record.
    // This serializes booking requests made by the same member.
    const [members] = await connection.execute<MemberRow[]>(
      `
        SELECT person_ID
        FROM Member
        WHERE person_ID = ?
        FOR UPDATE
      `,
      [session.personId],
    );

    if (members.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Member account not found." },
        { status: 404 },
      );
    }

    // 2. Lock the selected class.
    // This serializes capacity checks for the same class.
    const [classes] = await connection.execute<ClassRow[]>(
      `
        SELECT
          class_ID,
          class_size,
          DATE_FORMAT(date, '%Y-%m-%d') AS date,
          TIME_FORMAT(start_time, '%H:%i:%s') AS start_time,
          TIME_FORMAT(end_time, '%H:%i:%s') AS end_time
        FROM Class
        WHERE class_ID = ?
        FOR UPDATE
      `,
      [classId],
    );

    if (classes.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Class not found." },
        { status: 404 },
      );
    }

    const selectedClass = classes[0];

    // 3. Do not allow booking a class that has already started.
    const [upcomingCheck] = await connection.execute<RowDataPacket[]>(
      `
        SELECT class_ID
        FROM Class
        WHERE class_ID = ?
          AND (
            date > CURRENT_DATE()
            OR (
              date = CURRENT_DATE()
              AND start_time > CURRENT_TIME()
            )
          )
      `,
      [classId],
    );

    if (upcomingCheck.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        {
          message:
            "This class has already started or is no longer available for booking.",
        },
        { status: 409 },
      );
    }

    // 4. Check whether the member has already booked this class.
    const [existingBookings] = await connection.execute<ExistingBookingRow[]>(
      `
          SELECT
            class_booking_ID,
            booking_status
          FROM ClassBooking
          WHERE member_ID = ?
            AND class_ID = ?
          FOR UPDATE
        `,
      [session.personId, classId],
    );

    const existingBooking = existingBookings[0];

    if (existingBooking && existingBooking.booking_status !== "DECLINED") {
      await connection.rollback();

      return NextResponse.json(
        { message: "You have already booked this class." },
        { status: 409 },
      );
    }

    // 5. Check class capacity.
    // PENDING and CONFIRMED bookings both reserve seats.
    // DECLINED bookings do not reserve seats.
    const [counts] = await connection.execute<CountRow[]>(
      `
        SELECT COUNT(*) AS booking_count
        FROM ClassBooking
        WHERE class_ID = ?
          AND booking_status IN ('PENDING', 'CONFIRMED')
      `,
      [classId],
    );

    const bookingCount = Number(counts[0].booking_count);

    if (bookingCount >= Number(selectedClass.class_size)) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Sorry, this class is already full." },
        { status: 409 },
      );
    }

    // 6. Check for overlapping PT bookings.
    const [ptConflicts] = await connection.execute<ConflictRow[]>(
      `
        SELECT PT_booking_ID AS conflict_ID
        FROM PTBooking
        WHERE member_ID = ?
          AND booking_date = ?
          AND booking_status IN ('PENDING', 'CONFIRMED')
          AND start_time < ?
          AND end_time > ?
        LIMIT 1
      `,
      [
        session.personId,
        selectedClass.date,
        selectedClass.end_time,
        selectedClass.start_time,
      ],
    );

    if (ptConflicts.length > 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "This class overlaps with one of your PT bookings." },
        { status: 409 },
      );
    }

    // 7. Check for overlapping bookings in other classes.
    const [classConflicts] = await connection.execute<ConflictRow[]>(
      `
          SELECT cb.class_booking_ID AS conflict_ID
          FROM ClassBooking cb
          INNER JOIN Class c
            ON cb.class_ID = c.class_ID
          WHERE cb.member_ID = ?
            AND cb.booking_status IN ('PENDING', 'CONFIRMED')
            AND c.date = ?
            AND c.start_time < ?
            AND c.end_time > ?
            AND c.class_ID <> ?
          LIMIT 1
        `,
      [
        session.personId,
        selectedClass.date,
        selectedClass.end_time,
        selectedClass.start_time,
        classId,
      ],
    );

    if (classConflicts.length > 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "This class overlaps with another class you have booked." },
        { status: 409 },
      );
    }

    // 8. Rebook a previously declined class.
    // The existing row is reused because of the UNIQUE constraint
    // on (member_ID, class_ID).
    if (existingBooking) {
      await connection.execute<ResultSetHeader>(
        `
          UPDATE ClassBooking
          SET booking_status = 'PENDING'
          WHERE class_booking_ID = ?
        `,
        [existingBooking.class_booking_ID],
      );

      await connection.commit();

      return NextResponse.json(
        {
          message:
            "Class rebooked successfully. Your booking is pending approval.",
          bookingStatus: "PENDING",
        },
        { status: 200 },
      );
    }

    // 9. Create a new booking.
    const bookingId = randomUUID();

    await connection.execute<ResultSetHeader>(
      `
        INSERT INTO ClassBooking (
          class_booking_ID,
          member_ID,
          class_ID,
          booking_status
        )
        VALUES (?, ?, ?, 'PENDING')
      `,
      [bookingId, session.personId, classId],
    );

    await connection.commit();

    return NextResponse.json(
      {
        message: "Class booked successfully. Your booking is pending approval.",
        bookingId,
        bookingStatus: "PENDING",
      },
      { status: 201 },
    );
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("POST /api/class-bookings error:", error);

    return NextResponse.json(
      { message: "Failed to book class." },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}
