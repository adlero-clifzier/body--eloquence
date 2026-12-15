import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import type { PoolConnection } from "mysql2/promise";

import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

// ============================================================
// TYPES
// ============================================================

interface RouteContext {
  params: Promise<{
    personId: string;
  }>;
}

interface ScheduleRow extends RowDataPacket {
  person_ID: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
}

interface EmployeeRow extends RowDataPacket {
  person_ID: string;
}

interface ScheduleRequest {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

interface UpdateScheduleRequest extends ScheduleRequest {
  originalDayOfWeek: number;
  originalStartTime: string;
}

interface DeleteScheduleRequest {
  dayOfWeek: number;
  startTime: string;
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function isValidDay(day: number): boolean {
  return Number.isInteger(day) && day >= 1 && day <= 7;
}

function isValidTime(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time);
}

function normalizeTime(time: string): string {
  return time.length === 5 ? `${time}:00` : time;
}

function validateSchedule(body: Partial<ScheduleRequest>): string | null {
  if (
    body.dayOfWeek === undefined ||
    body.startTime === undefined ||
    body.endTime === undefined
  ) {
    return "Day, start time, and end time are required.";
  }

  if (!isValidDay(body.dayOfWeek)) {
    return "Day of week must be between 1 and 7.";
  }

  if (
    typeof body.startTime !== "string" ||
    typeof body.endTime !== "string" ||
    !isValidTime(body.startTime) ||
    !isValidTime(body.endTime)
  ) {
    return "Please provide valid start and end times.";
  }

  if (normalizeTime(body.startTime) >= normalizeTime(body.endTime)) {
    return "End time must be later than start time.";
  }

  return null;
}

async function getEmployee(
  connection: PoolConnection,
  personId: string,
): Promise<boolean> {
  const [employees] = await connection.execute<EmployeeRow[]>(
    `
      SELECT person_ID
      FROM Employee
      WHERE person_ID = ?
      FOR UPDATE
    `,
    [personId],
  );

  return employees.length > 0;
}

// ============================================================
// GET: RETRIEVE EMPLOYEE SCHEDULE
// ============================================================

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { personId } = await context.params;

    const [employees] = await pool.execute<EmployeeRow[]>(
      `
        SELECT person_ID
        FROM Employee
        WHERE person_ID = ?
        LIMIT 1
      `,
      [personId],
    );

    if (employees.length === 0) {
      return NextResponse.json(
        { message: "Employee not found." },
        { status: 404 },
      );
    }

    const [schedule] = await pool.execute<ScheduleRow[]>(
      `
        SELECT
          person_ID,
          day_of_week,
          TIME_FORMAT(start_time, '%H:%i:%s') AS start_time,
          TIME_FORMAT(end_time, '%H:%i:%s') AS end_time
        FROM EmployeeSchedule
        WHERE person_ID = ?
        ORDER BY day_of_week ASC, start_time ASC
      `,
      [personId],
    );

    return NextResponse.json(schedule);
  } catch (error) {
    console.error("GET /api/schedules/[personId] error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve employee schedule." },
      { status: 500 },
    );
  }
}

// ============================================================
// POST: ADD A SCHEDULE SLOT
// ============================================================

export async function POST(request: NextRequest, context: RouteContext) {
  let connection: PoolConnection | undefined;

  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { personId } = await context.params;

    const body: Partial<ScheduleRequest> = await request.json();

    const validationError = validateSchedule(body);

    if (validationError) {
      return NextResponse.json({ message: validationError }, { status: 400 });
    }

    // Validation guarantees these values exist.
    const dayOfWeek = body.dayOfWeek!;
    const startTime = normalizeTime(body.startTime!);
    const endTime = normalizeTime(body.endTime!);

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const employeeExists = await getEmployee(connection, personId);

    if (!employeeExists) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Employee not found." },
        { status: 404 },
      );
    }

    // Check for overlapping schedules on the same day.

    const [overlappingSchedules] = await connection.execute<ScheduleRow[]>(
      `
          SELECT
            person_ID,
            day_of_week,
            start_time,
            end_time
          FROM EmployeeSchedule
          WHERE person_ID = ?
            AND day_of_week = ?
            AND start_time < ?
            AND end_time > ?
        `,
      [personId, dayOfWeek, endTime, startTime],
    );

    if (overlappingSchedules.length > 0) {
      await connection.rollback();

      return NextResponse.json(
        {
          message: "This schedule overlaps with an existing time slot.",
        },
        { status: 409 },
      );
    }

    await connection.execute<ResultSetHeader>(
      `
        INSERT INTO EmployeeSchedule (
          person_ID,
          day_of_week,
          start_time,
          end_time
        )
        VALUES (?, ?, ?, ?)
      `,
      [personId, dayOfWeek, startTime, endTime],
    );

    await connection.commit();

    return NextResponse.json(
      { message: "Schedule added successfully." },
      { status: 201 },
    );
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Schedule rollback error:", rollbackError);
      }
    }

    console.error("POST /api/schedules/[personId] error:", error);

    const dbError = error as { code?: string };

    if (dbError.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { message: "This schedule slot already exists." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { message: "Failed to add employee schedule." },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}

// ============================================================
// PATCH: UPDATE A SCHEDULE SLOT
// ============================================================

export async function PATCH(request: NextRequest, context: RouteContext) {
  let connection: PoolConnection | undefined;

  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { personId } = await context.params;

    const body: Partial<UpdateScheduleRequest> = await request.json();

    if (
      body.originalDayOfWeek === undefined ||
      typeof body.originalStartTime !== "string" ||
      !isValidDay(body.originalDayOfWeek) ||
      !isValidTime(body.originalStartTime)
    ) {
      return NextResponse.json(
        { message: "Original schedule identifier is invalid." },
        { status: 400 },
      );
    }

    const validationError = validateSchedule(body);

    if (validationError) {
      return NextResponse.json({ message: validationError }, { status: 400 });
    }

    const originalDayOfWeek = body.originalDayOfWeek;
    const originalStartTime = normalizeTime(body.originalStartTime);

    const dayOfWeek = body.dayOfWeek!;
    const startTime = normalizeTime(body.startTime!);
    const endTime = normalizeTime(body.endTime!);

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const employeeExists = await getEmployee(connection, personId);

    if (!employeeExists) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Employee not found." },
        { status: 404 },
      );
    }

    // Confirm that the original slot exists.

    const [existingSchedules] = await connection.execute<ScheduleRow[]>(
      `
          SELECT
            person_ID,
            day_of_week,
            start_time,
            end_time
          FROM EmployeeSchedule
          WHERE person_ID = ?
            AND day_of_week = ?
            AND start_time = ?
          FOR UPDATE
        `,
      [personId, originalDayOfWeek, originalStartTime],
    );

    if (existingSchedules.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Schedule slot not found." },
        { status: 404 },
      );
    }

    // Check overlap, excluding the slot being edited.

    const [overlappingSchedules] = await connection.execute<ScheduleRow[]>(
      `
          SELECT
            person_ID,
            day_of_week,
            start_time,
            end_time
          FROM EmployeeSchedule
          WHERE person_ID = ?
            AND day_of_week = ?
            AND start_time < ?
            AND end_time > ?
            AND NOT (
              day_of_week = ?
              AND start_time = ?
            )
        `,
      [
        personId,
        dayOfWeek,
        endTime,
        startTime,
        originalDayOfWeek,
        originalStartTime,
      ],
    );

    if (overlappingSchedules.length > 0) {
      await connection.rollback();

      return NextResponse.json(
        {
          message: "This schedule overlaps with an existing time slot.",
        },
        { status: 409 },
      );
    }

    await connection.execute<ResultSetHeader>(
      `
        UPDATE EmployeeSchedule
        SET
          day_of_week = ?,
          start_time = ?,
          end_time = ?
        WHERE person_ID = ?
          AND day_of_week = ?
          AND start_time = ?
      `,
      [
        dayOfWeek,
        startTime,
        endTime,
        personId,
        originalDayOfWeek,
        originalStartTime,
      ],
    );

    await connection.commit();

    return NextResponse.json({
      message: "Schedule updated successfully.",
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Schedule rollback error:", rollbackError);
      }
    }

    console.error("PATCH /api/schedules/[personId] error:", error);

    const dbError = error as { code?: string };

    if (dbError.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { message: "This schedule slot already exists." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { message: "Failed to update employee schedule." },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}

// ============================================================
// DELETE: REMOVE A SCHEDULE SLOT
// ============================================================

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { personId } = await context.params;

    const body: Partial<DeleteScheduleRequest> = await request.json();

    if (
      body.dayOfWeek === undefined ||
      !isValidDay(body.dayOfWeek) ||
      typeof body.startTime !== "string" ||
      !isValidTime(body.startTime)
    ) {
      return NextResponse.json(
        { message: "A valid day and start time are required." },
        { status: 400 },
      );
    }

    const dayOfWeek = body.dayOfWeek;
    const startTime = normalizeTime(body.startTime);

    const [result] = await pool.execute<ResultSetHeader>(
      `
        DELETE FROM EmployeeSchedule
        WHERE person_ID = ?
          AND day_of_week = ?
          AND start_time = ?
      `,
      [personId, dayOfWeek, startTime],
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Schedule slot not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      message: "Schedule deleted successfully.",
    });
  } catch (error) {
    console.error("DELETE /api/schedules/[personId] error:", error);

    return NextResponse.json(
      { message: "Failed to delete employee schedule." },
      { status: 500 },
    );
  }
}
