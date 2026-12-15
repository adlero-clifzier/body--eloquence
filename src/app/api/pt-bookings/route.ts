import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";

import type { RowDataPacket, ResultSetHeader } from "mysql2";

import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

type BookingStatus = "PENDING" | "CONFIRMED" | "DECLINED";

interface PTBookingRow extends RowDataPacket {
  PT_booking_ID: string;
  instructor_ID: string;
  instructor_name: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  booking_status: BookingStatus;
}

interface MemberRow extends RowDataPacket {
  person_ID: string;
}

interface InstructorRow extends RowDataPacket {
  person_ID: string;
}

interface ScheduleRow extends RowDataPacket {
  start_time: string;
  end_time: string;
}

interface ConflictRow extends RowDataPacket {
  conflict_ID: string;
}

function isValidUUID(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function normalizeTime(value: string): string | null {
  if (!/^\d{2}:\d{2}$/.test(value)) {
    return null;
  }

  const [hours, minutes] = value.split(":").map(Number);

  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }

  return `${value}:00`;
}

// ============================================================
// GET: RETRIEVE THE MEMBER'S PT BOOKINGS
// ============================================================

export async function GET() {
  try {
    const session = await getSession();

    if (!session || session.role !== "MEMBER") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const [bookings] = await pool.execute<PTBookingRow[]>(
      `
        SELECT
          pt.PT_booking_ID,
          pt.instructor_ID,
          p.full_name AS instructor_name,
          DATE_FORMAT(pt.booking_date, '%Y-%m-%d') AS booking_date,
          TIME_FORMAT(pt.start_time, '%H:%i:%s') AS start_time,
          TIME_FORMAT(pt.end_time, '%H:%i:%s') AS end_time,
          pt.booking_status
        FROM PTBooking pt
        INNER JOIN Instructor i
          ON pt.instructor_ID = i.person_ID
        INNER JOIN Person p
          ON i.person_ID = p.person_ID
        WHERE pt.member_ID = ?
        ORDER BY
          pt.booking_date ASC,
          pt.start_time ASC
      `,
      [session.personId],
    );

    return NextResponse.json({ bookings }, { status: 200 });
  } catch (error) {
    console.error("GET /api/pt-bookings error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve PT bookings." },
      { status: 500 },
    );
  }
}

// ============================================================
// POST: BOOK A PERSONAL TRAINING SESSION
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

  const instructorId = body.instructorId;
  const date = body.date;
  const rawStartTime = body.startTime;

  if (
    typeof instructorId !== "string" ||
    !isValidUUID(instructorId) ||
    typeof date !== "string" ||
    !isValidDate(date) ||
    typeof rawStartTime !== "string"
  ) {
    return NextResponse.json(
      { message: "Please provide valid instructor, date, and start time." },
      { status: 400 },
    );
  }

  const startTime = normalizeTime(rawStartTime);

  if (!startTime) {
    return NextResponse.json(
      { message: "Please provide a valid start time in HH:mm format." },
      { status: 400 },
    );
  }

  // Every PT session lasts exactly one hour.
  const [hours, minutes] = startTime.split(":").map(Number);
  const totalMinutes = hours * 60 + minutes + 60;

  if (totalMinutes > 24 * 60) {
    return NextResponse.json(
      { message: "The PT session must finish before midnight." },
      { status: 400 },
    );
  }

  const endHours = Math.floor(totalMinutes / 60);
  const endMinutes = totalMinutes % 60;

  const endTime = `${String(endHours).padStart(2, "0")}:${String(
    endMinutes,
  ).padStart(2, "0")}:00`;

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

    // 2. Lock the instructor record and confirm they are active.
    // This also serializes PT bookings and class creation
    // involving the same instructor.
    const [instructors] = await connection.execute<InstructorRow[]>(
      `
        SELECT i.person_ID
        FROM Instructor i
        INNER JOIN Person p
          ON p.person_ID = i.person_ID
        WHERE i.person_ID = ?
          AND p.is_active = 1
        FOR UPDATE
      `,
      [instructorId],
    );

    if (instructors.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "The selected instructor does not exist or is inactive." },
        { status: 404 },
      );
    }

    // 3. Prevent booking sessions that have already started.
    const [upcomingCheck] = await connection.execute<RowDataPacket[]>(
      `
        SELECT ? AS booking_date
        WHERE
          ? > CURRENT_DATE()
          OR (
            ? = CURRENT_DATE()
            AND ? > CURRENT_TIME()
          )
      `,
      [date, date, date, startTime],
    );

    if (upcomingCheck.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "You cannot book a PT session in the past." },
        { status: 409 },
      );
    }

    // 4. Check whether the instructor is scheduled
    // for the entire one-hour session.
    const [schedules] = await connection.execute<ScheduleRow[]>(
      `
        SELECT
          TIME_FORMAT(start_time, '%H:%i:%s') AS start_time,
          TIME_FORMAT(end_time, '%H:%i:%s') AS end_time
        FROM EmployeeSchedule
        WHERE person_ID = ?
          AND day_of_week = (WEEKDAY(?) + 1)
        FOR UPDATE
      `,
      [instructorId, date],
    );

    const fitsSchedule = schedules.some((schedule) => {
      return startTime >= schedule.start_time && endTime <= schedule.end_time;
    });

    if (!fitsSchedule) {
      await connection.rollback();

      return NextResponse.json(
        {
          message:
            "The instructor is not scheduled to work for the entire selected session.",
        },
        { status: 409 },
      );
    }

    // 5. Check for overlapping PT bookings for the instructor.
    // PENDING and CONFIRMED bookings reserve the time.
    // DECLINED bookings do not.
    const [instructorPTConflicts] = await connection.execute<ConflictRow[]>(
      `
          SELECT PT_booking_ID AS conflict_ID
          FROM PTBooking
          WHERE instructor_ID = ?
            AND booking_date = ?
            AND booking_status IN ('PENDING', 'CONFIRMED')
            AND start_time < ?
            AND end_time > ?
          LIMIT 1
        `,
      [instructorId, date, endTime, startTime],
    );

    if (instructorPTConflicts.length > 0) {
      await connection.rollback();

      return NextResponse.json(
        {
          message: "The instructor already has a PT booking during this time.",
        },
        { status: 409 },
      );
    }

    // 6. Check for overlapping classes assigned to the instructor.
    const [instructorClassConflicts] = await connection.execute<ConflictRow[]>(
      `
          SELECT class_ID AS conflict_ID
          FROM Class
          WHERE instructor_ID = ?
            AND date = ?
            AND start_time < ?
            AND end_time > ?
          LIMIT 1
        `,
      [instructorId, date, endTime, startTime],
    );

    if (instructorClassConflicts.length > 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "The instructor has a class during this time." },
        { status: 409 },
      );
    }

    // 7. Check whether the member has another overlapping PT booking.
    const [memberPTConflicts] = await connection.execute<ConflictRow[]>(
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
      [session.personId, date, endTime, startTime],
    );

    if (memberPTConflicts.length > 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "This session overlaps with one of your PT bookings." },
        { status: 409 },
      );
    }

    // 8. Check whether the member has booked an overlapping class.
    const [memberClassConflicts] = await connection.execute<ConflictRow[]>(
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
          LIMIT 1
        `,
      [session.personId, date, endTime, startTime],
    );

    if (memberClassConflicts.length > 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "This session overlaps with a class you have booked." },
        { status: 409 },
      );
    }

    // 9. Create a new PT booking.
    // A previous DECLINED booking is retained as history.
    const bookingId = randomUUID();

    await connection.execute<ResultSetHeader>(
      `
        INSERT INTO PTBooking (
          PT_booking_ID,
          member_ID,
          instructor_ID,
          booking_date,
          start_time,
          end_time,
          booking_status
        )
        VALUES (?, ?, ?, ?, ?, ?, 'PENDING')
      `,
      [bookingId, session.personId, instructorId, date, startTime, endTime],
    );

    await connection.commit();

    return NextResponse.json(
      {
        message:
          "PT session booked successfully. Your booking is pending approval.",
        bookingId,
        bookingStatus: "PENDING",
        date,
        startTime,
        endTime,
      },
      { status: 201 },
    );
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("POST /api/pt-bookings error:", error);

    return NextResponse.json(
      { message: "Failed to book PT session." },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}
