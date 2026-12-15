import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

type RouteContext = {
  class_ID: string;
  instructor_ID: string;
  facility_ID: string;
  class_name: string;
  class_size: number;
  date: string;
  start_time: string;
  end_time: string;
  created_at: string;
};

type InstructorRow = RowDataPacket & {
  person_ID: string;
};

type FacilityRow = RowDataPacket & {
  facility_ID: string;
  capacity: number;
};

type ScheduleRow = RowDataPacket & {
  start_time: string;
  end_time: string;
};

type ClassConflictRow = RowDataPacket & {
  class_ID: string;
};

type BookingConflictRow = RowDataPacket & {
  PT_booking_ID: string;
};

type ExistingClassRow = RowDataPacket & {
  class_ID: string;
};

type ClassInput = {
  instructorId: string;
  facilityId: string;
  className: string;
  classSize: number;
  date: string;
  startTime: string;
  endTime: string;
};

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
  if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value)) {
    return null;
  }

  return value.length === 5 ? `${value}:00` : value;
}

function isValidUUID(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function parseClassInput(body: Record<string, unknown>): ClassInput | null {
  const instructorId = body.instructorId;
  const facilityId = body.facilityId;
  const className = body.className;
  const classSize = body.classSize;
  const date = body.date;
  const startTime = body.startTime;
  const endTime = body.endTime;

  if (
    typeof instructorId !== "string" ||
    !isValidUUID(instructorId) ||
    typeof facilityId !== "string" ||
    !isValidUUID(facilityId) ||
    typeof className !== "string" ||
    !className.trim() ||
    className.trim().length > 150 ||
    typeof classSize !== "number" ||
    !Number.isInteger(classSize) ||
    classSize <= 0 ||
    typeof date !== "string" ||
    !isValidDate(date) ||
    typeof startTime !== "string" ||
    typeof endTime !== "string"
  ) {
    return null;
  }

  const normalizedStart = normalizeTime(startTime);
  const normalizedEnd = normalizeTime(endTime);

  if (!normalizedStart || !normalizedEnd || normalizedEnd <= normalizedStart) {
    return null;
  }

  return {
    instructorId,
    facilityId,
    className: className.trim(),
    classSize,
    date,
    startTime: normalizedStart,
    endTime: normalizedEnd,
  };
}

async function validateClass(
  connection: Awaited<ReturnType<typeof pool.getConnection>>,
  input: ClassInput,
  excludedClassId?: string,
): Promise<string | null> {
  // 1. Confirm that the instructor exists and is active.
  // Locking the instructor row also serializes class creation
  // for the same instructor.
  const [instructors] = await connection.execute<InstructorRow[]>(
    `SELECT i.person_ID
     FROM Instructor i
     INNER JOIN Person p ON p.person_ID = i.person_ID
     WHERE i.person_ID = ?
       AND p.is_active = 1
     FOR UPDATE`,
    [input.instructorId],
  );

  if (instructors.length === 0) {
    return "The selected instructor does not exist or is inactive.";
  }

  // 2. Confirm that the facility exists and lock its row.
  const [facilities] = await connection.execute<FacilityRow[]>(
    `SELECT facility_ID, capacity
     FROM Facility
     WHERE facility_ID = ?
     FOR UPDATE`,
    [input.facilityId],
  );

  if (facilities.length === 0) {
    return "The selected facility does not exist.";
  }

  // Class size must be STRICTLY smaller than facility capacity.
  if (input.classSize >= Number(facilities[0].capacity)) {
    return `Class size must be smaller than the facility capacity (${facilities[0].capacity}).`;
  }

  // 3. Check whether the instructor has a schedule on this weekday.
  // MySQL WEEKDAY(): Monday = 0, Sunday = 6.
  const [schedules] = await connection.execute<ScheduleRow[]>(
    `SELECT start_time, end_time
     FROM EmployeeSchedule
     WHERE person_ID = ?
       AND day_of_week = (WEEKDAY(?) + 1)
     FOR UPDATE`,
    [input.instructorId, input.date],
  );

  const fitsSchedule = schedules.some((schedule) => {
    const scheduleStart = String(schedule.start_time);
    const scheduleEnd = String(schedule.end_time);

    return input.startTime >= scheduleStart && input.endTime <= scheduleEnd;
  });

  if (!fitsSchedule) {
    return "The instructor is not scheduled to work at this time. The class must fit entirely within one of their schedule slots.";
  }

  // 4. Check for overlapping PT bookings.
  // All booking statuses are considered.
  const [ptConflicts] = await connection.execute<BookingConflictRow[]>(
    `SELECT PT_booking_ID
     FROM PTBooking
     WHERE instructor_ID = ?
       AND booking_date = ?
       AND start_time < ?
       AND end_time > ?
     LIMIT 1`,
    [input.instructorId, input.date, input.endTime, input.startTime],
  );

  if (ptConflicts.length > 0) {
    return "The instructor already has a PT booking during this time.";
  }

  // 5. Check for overlapping classes assigned to the instructor.
  const [instructorConflicts] = await connection.execute<ClassConflictRow[]>(
    `SELECT class_ID
     FROM Class
     WHERE instructor_ID = ?
       AND date = ?
       AND start_time < ?
       AND end_time > ?
       AND class_ID <> ?
     LIMIT 1`,
    [
      input.instructorId,
      input.date,
      input.endTime,
      input.startTime,
      excludedClassId ?? "",
    ],
  );

  if (instructorConflicts.length > 0) {
    return "The instructor already has another class during this time.";
  }

  // 6. Check for overlapping classes in the same facility.
  const [facilityConflicts] = await connection.execute<ClassConflictRow[]>(
    `SELECT class_ID
     FROM Class
     WHERE facility_ID = ?
       AND date = ?
       AND start_time < ?
       AND end_time > ?
       AND class_ID <> ?
     LIMIT 1`,
    [
      input.facilityId,
      input.date,
      input.endTime,
      input.startTime,
      excludedClassId ?? "",
    ],
  );

  if (facilityConflicts.length > 0) {
    return "The facility is already occupied by another class during this time.";
  }

  return null;
}

// GET /api/classes

// GET /api/classes
export async function GET() {
  const session = await getSession();

  if (!session || !["ADMIN", "MEMBER"].includes(session.role)) {
    return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
  }

  try {
    // ========================================================
    // MEMBER: RETRIEVE UPCOMING CLASSES
    // ========================================================

    if (session.role === "MEMBER") {
      const [classes] = await pool.execute<RowDataPacket[]>(
        `
          SELECT
            c.class_ID,
            c.instructor_ID,
            c.facility_ID,
            c.class_name,
            c.class_size,
            DATE_FORMAT(c.date, '%Y-%m-%d') AS date,
            TIME_FORMAT(c.start_time, '%H:%i:%s') AS start_time,
            TIME_FORMAT(c.end_time, '%H:%i:%s') AS end_time,
            p.full_name AS instructor_name,
            f.facility_name,

            (
              SELECT COUNT(*)
              FROM ClassBooking cb
              WHERE cb.class_ID = c.class_ID
                AND cb.booking_status IN ('PENDING', 'CONFIRMED')
            ) AS booking_count,

            (
              c.class_size - (
                SELECT COUNT(*)
                FROM ClassBooking cb
                WHERE cb.class_ID = c.class_ID
                  AND cb.booking_status IN ('PENDING', 'CONFIRMED')
              )
            ) AS available_seats,

            member_booking.booking_status AS member_booking_status

          FROM Class c

          INNER JOIN Instructor i
            ON i.person_ID = c.instructor_ID

          INNER JOIN Person p
            ON p.person_ID = i.person_ID

          INNER JOIN Facility f
            ON f.facility_ID = c.facility_ID

          LEFT JOIN ClassBooking member_booking
            ON member_booking.class_ID = c.class_ID
            AND member_booking.member_ID = ?

          WHERE
            c.date > CURRENT_DATE()
            OR (
              c.date = CURRENT_DATE()
              AND c.start_time > CURRENT_TIME()
            )

          ORDER BY c.date ASC, c.start_time ASC
        `,
        [session.personId],
      );

      return NextResponse.json(classes, { status: 200 });
    }

    // ========================================================
    // ADMIN: RETRIEVE ALL CLASSES
    // Existing admin response is preserved.
    // ========================================================

    const [classes] = await pool.execute<RowDataPacket[]>(
      `SELECT
          c.class_ID,
          c.instructor_ID,
          c.facility_ID,
          c.class_name,
          c.class_size,
          DATE_FORMAT(c.date, '%Y-%m-%d') AS date,
          TIME_FORMAT(c.start_time, '%H:%i:%s') AS start_time,
          TIME_FORMAT(c.end_time, '%H:%i:%s') AS end_time,
          c.created_at,
          p.full_name AS instructor_name,
          f.facility_name,
          f.capacity AS facility_capacity,
          (
            SELECT COUNT(*)
            FROM ClassBooking cb
            WHERE cb.class_ID = c.class_ID
          ) AS booking_count
       FROM Class c
       INNER JOIN Instructor i ON i.person_ID = c.instructor_ID
       INNER JOIN Person p ON p.person_ID = i.person_ID
       INNER JOIN Facility f ON f.facility_ID = c.facility_ID
       ORDER BY c.date DESC, c.start_time ASC`,
    );

    return NextResponse.json(classes, { status: 200 });
  } catch (error) {
    console.error("GET /api/classes error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve classes." },
      { status: 500 },
    );
  }
}

// POST /api/classes
export async function POST(request: NextRequest) {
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

  const input = parseClassInput(body);

  if (!input) {
    return NextResponse.json(
      { message: "Please provide valid class details." },
      { status: 400 },
    );
  }

  let connection: Awaited<ReturnType<typeof pool.getConnection>> | undefined;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const validationError = await validateClass(connection, input);

    if (validationError) {
      await connection.rollback();

      return NextResponse.json({ message: validationError }, { status: 409 });
    }

    const classId = randomUUID();

    await connection.execute<ResultSetHeader>(
      `INSERT INTO Class (
          class_ID,
          instructor_ID,
          facility_ID,
          class_name,
          class_size,
          date,
          start_time,
          end_time
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        classId,
        input.instructorId,
        input.facilityId,
        input.className,
        input.classSize,
        input.date,
        input.startTime,
        input.endTime,
      ],
    );

    await connection.commit();

    return NextResponse.json(
      {
        message: "Class created successfully.",
        classId,
      },
      { status: 201 },
    );
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("POST /api/classes error:", error);

    return NextResponse.json(
      { message: "Failed to create class." },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}

// PATCH /api/classes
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

  const classId = body.classId;

  if (typeof classId !== "string" || !isValidUUID(classId)) {
    return NextResponse.json(
      { message: "A valid class ID is required." },
      { status: 400 },
    );
  }

  const input = parseClassInput(body);

  if (!input) {
    return NextResponse.json(
      { message: "Please provide valid class details." },
      { status: 400 },
    );
  }

  let connection: Awaited<ReturnType<typeof pool.getConnection>> | undefined;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [existingClasses] = await connection.execute<ExistingClassRow[]>(
      `SELECT class_ID
       FROM Class
       WHERE class_ID = ?
       FOR UPDATE`,
      [classId],
    );

    if (existingClasses.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Class not found." },
        { status: 404 },
      );
    }

    const validationError = await validateClass(connection, input, classId);

    if (validationError) {
      await connection.rollback();

      return NextResponse.json({ message: validationError }, { status: 409 });
    }

    await connection.execute<ResultSetHeader>(
      `UPDATE Class
       SET
          instructor_ID = ?,
          facility_ID = ?,
          class_name = ?,
          class_size = ?,
          date = ?,
          start_time = ?,
          end_time = ?
       WHERE class_ID = ?`,
      [
        input.instructorId,
        input.facilityId,
        input.className,
        input.classSize,
        input.date,
        input.startTime,
        input.endTime,
        classId,
      ],
    );

    await connection.commit();

    return NextResponse.json({
      message: "Class updated successfully.",
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("PATCH /api/classes error:", error);

    return NextResponse.json(
      { message: "Failed to update class." },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}

// DELETE /api/classes
export async function DELETE(request: NextRequest) {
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

    const [existingClasses] = await connection.execute<ExistingClassRow[]>(
      `SELECT class_ID
       FROM Class
       WHERE class_ID = ?
       FOR UPDATE`,
      [classId],
    );

    if (existingClasses.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Class not found." },
        { status: 404 },
      );
    }

    // Explicitly remove bookings first. This works whether the
    // ClassBooking foreign key uses CASCADE or RESTRICT.
    await connection.execute<ResultSetHeader>(
      `DELETE FROM ClassBooking
       WHERE class_ID = ?`,
      [classId],
    );

    await connection.execute<ResultSetHeader>(
      `DELETE FROM Class
       WHERE class_ID = ?`,
      [classId],
    );

    await connection.commit();

    return NextResponse.json({
      message: "Class and its bookings deleted successfully.",
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("DELETE /api/classes error:", error);

    return NextResponse.json(
      { message: "Failed to delete class." },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}
