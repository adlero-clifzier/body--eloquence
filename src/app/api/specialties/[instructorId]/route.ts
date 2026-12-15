import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket, ResultSetHeader } from "mysql2";

import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

interface SpecialtyRow extends RowDataPacket {
  specialty_ID: string;
  specialty_name: string;
}

interface InstructorRow extends RowDataPacket {
  person_ID: string;
}

interface SpecialtyRequest {
  specialtyId: string;
}

type RouteContext = {
  params: Promise<{
    instructorId: string;
  }>;
};

// ============================================================
// GET: Retrieve an instructor's assigned specialties
// ============================================================

export async function GET(_request: NextRequest, { params }: RouteContext) {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { instructorId } = await params;

    // Verify instructor exists
    const [instructors] = await pool.execute<InstructorRow[]>(
      `
        SELECT person_ID
        FROM Instructor
        WHERE person_ID = ?
        LIMIT 1
      `,
      [instructorId],
    );

    if (instructors.length === 0) {
      return NextResponse.json(
        { message: "Instructor not found." },
        { status: 404 },
      );
    }

    // Retrieve assigned specialties
    const [specialties] = await pool.execute<SpecialtyRow[]>(
      `
        SELECT
          s.specialty_ID,
          s.specialty_name

        FROM InstructorSpecialty ins

        INNER JOIN Specialty s
          ON ins.specialty_ID = s.specialty_ID

        WHERE ins.person_ID = ?

        ORDER BY s.specialty_name ASC
      `,
      [instructorId],
    );

    return NextResponse.json(specialties);
  } catch (error) {
    console.error("GET /api/specialties/[instructorId] error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve instructor specialties." },
      { status: 500 },
    );
  }
}

// ============================================================
// POST: Assign a specialty to an instructor
// ============================================================

export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { instructorId } = await params;

    const body: Partial<SpecialtyRequest> = await request.json();

    if (!body.specialtyId) {
      return NextResponse.json(
        { message: "Specialty ID is required." },
        { status: 400 },
      );
    }

    // Verify instructor exists
    const [instructors] = await pool.execute<InstructorRow[]>(
      `
        SELECT person_ID
        FROM Instructor
        WHERE person_ID = ?
        LIMIT 1
      `,
      [instructorId],
    );

    if (instructors.length === 0) {
      return NextResponse.json(
        { message: "Instructor not found." },
        { status: 404 },
      );
    }

    // Verify specialty exists
    const [specialties] = await pool.execute<SpecialtyRow[]>(
      `
        SELECT specialty_ID, specialty_name
        FROM Specialty
        WHERE specialty_ID = ?
        LIMIT 1
      `,
      [body.specialtyId],
    );

    if (specialties.length === 0) {
      return NextResponse.json(
        { message: "Specialty not found." },
        { status: 404 },
      );
    }

    // Create instructor-specialty relationship
    await pool.execute<ResultSetHeader>(
      `
        INSERT INTO InstructorSpecialty (
          person_ID,
          specialty_ID
        )
        VALUES (?, ?)
      `,
      [instructorId, body.specialtyId],
    );

    return NextResponse.json(
      { message: "Specialty assigned successfully." },
      { status: 201 },
    );
  } catch (error) {
    const mysqlError = error as { code?: string };

    if (mysqlError.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        {
          message: "This instructor already has this specialty.",
        },
        { status: 409 },
      );
    }

    console.error("POST /api/specialties/[instructorId] error:", error);

    return NextResponse.json(
      { message: "Failed to assign specialty." },
      { status: 500 },
    );
  }
}

// ============================================================
// DELETE: Remove a specialty assignment
// ============================================================

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { instructorId } = await params;

    const body: Partial<SpecialtyRequest> = await request.json();

    if (!body.specialtyId) {
      return NextResponse.json(
        { message: "Specialty ID is required." },
        { status: 400 },
      );
    }

    // Remove only the instructor-specialty relationship.
    // The actual Specialty and Instructor records remain.
    const [result] = await pool.execute<ResultSetHeader>(
      `
        DELETE FROM InstructorSpecialty
        WHERE person_ID = ?
          AND specialty_ID = ?
      `,
      [instructorId, body.specialtyId],
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Specialty assignment not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      message: "Specialty removed successfully.",
    });
  } catch (error) {
    console.error("DELETE /api/specialties/[instructorId] error:", error);

    return NextResponse.json(
      { message: "Failed to remove specialty." },
      { status: 500 },
    );
  }
}
