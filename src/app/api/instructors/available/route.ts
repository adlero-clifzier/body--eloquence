import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";

import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

interface InstructorScheduleRow extends RowDataPacket {
  person_ID: string;
  full_name: string;
  day_of_week: number | null;
  start_time: string | null;
  end_time: string | null;
}

interface Instructor {
  person_ID: string;
  full_name: string;
  schedules: {
    day_of_week: number;
    start_time: string;
    end_time: string;
  }[];
}

export async function GET() {
  try {
    const session = await getSession();

    if (!session || session.role !== "MEMBER") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const [rows] = await pool.execute<InstructorScheduleRow[]>(
      `
        SELECT
          i.person_ID,
          p.full_name,
          es.day_of_week,
          TIME_FORMAT(es.start_time, '%H:%i:%s') AS start_time,
          TIME_FORMAT(es.end_time, '%H:%i:%s') AS end_time
        FROM Instructor i
        INNER JOIN Person p
          ON p.person_ID = i.person_ID
        LEFT JOIN EmployeeSchedule es
          ON es.person_ID = i.person_ID
        WHERE p.is_active = 1
        ORDER BY
          p.full_name ASC,
          es.day_of_week ASC,
          es.start_time ASC
      `,
    );

    const instructorMap = new Map<string, Instructor>();

    for (const row of rows) {
      if (!instructorMap.has(row.person_ID)) {
        instructorMap.set(row.person_ID, {
          person_ID: row.person_ID,
          full_name: row.full_name,
          schedules: [],
        });
      }

      if (
        row.day_of_week !== null &&
        row.start_time !== null &&
        row.end_time !== null
      ) {
        instructorMap.get(row.person_ID)!.schedules.push({
          day_of_week: row.day_of_week,
          start_time: row.start_time,
          end_time: row.end_time,
        });
      }
    }

    return NextResponse.json(
      { instructors: Array.from(instructorMap.values()) },
      { status: 200 },
    );
  } catch (error) {
    console.error("GET /api/instructors/available error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve available instructors." },
      { status: 500 },
    );
  }
}
