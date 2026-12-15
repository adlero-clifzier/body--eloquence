import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket, ResultSetHeader } from "mysql2";
import { randomUUID } from "crypto";

import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

interface SpecialtyRow extends RowDataPacket {
  specialty_ID: string;
  specialty_name: string;
}

interface SpecialtyRequest {
  specialtyId?: string;
  specialtyName?: string;
}

// ============================================================
// GET: Retrieve all specialties
// ============================================================

export async function GET() {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const [specialties] = await pool.execute<SpecialtyRow[]>(
      `
        SELECT
          specialty_ID,
          specialty_name
        FROM Specialty
        ORDER BY specialty_name ASC
      `,
    );

    return NextResponse.json(specialties);
  } catch (error) {
    console.error("GET /api/specialties error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve specialties." },
      { status: 500 },
    );
  }
}

// ============================================================
// POST: Create a specialty
// ============================================================

export async function POST(request: NextRequest) {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const body: Partial<SpecialtyRequest> = await request.json();

    const specialtyName = body.specialtyName?.trim();

    if (!specialtyName) {
      return NextResponse.json(
        { message: "Specialty name is required." },
        { status: 400 },
      );
    }

    if (specialtyName.length > 100) {
      return NextResponse.json(
        { message: "Specialty name cannot exceed 100 characters." },
        { status: 400 },
      );
    }

    const specialtyId = randomUUID();

    await pool.execute<ResultSetHeader>(
      `
        INSERT INTO Specialty (
          specialty_ID,
          specialty_name
        )
        VALUES (?, ?)
      `,
      [specialtyId, specialtyName],
    );

    return NextResponse.json(
      {
        message: "Specialty created successfully.",
        specialtyId,
        specialtyName,
      },
      { status: 201 },
    );
  } catch (error) {
    const mysqlError = error as { code?: string };

    if (mysqlError.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { message: "This specialty already exists." },
        { status: 409 },
      );
    }

    console.error("POST /api/specialties error:", error);

    return NextResponse.json(
      { message: "Failed to create specialty." },
      { status: 500 },
    );
  }
}

// ============================================================
// PATCH: Rename a specialty
// ============================================================

export async function PATCH(request: NextRequest) {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const body: Partial<SpecialtyRequest> = await request.json();

    const specialtyId = body.specialtyId;
    const specialtyName = body.specialtyName?.trim();

    if (!specialtyId || !specialtyName) {
      return NextResponse.json(
        {
          message: "Specialty ID and name are required.",
        },
        { status: 400 },
      );
    }

    if (specialtyName.length > 100) {
      return NextResponse.json(
        {
          message: "Specialty name cannot exceed 100 characters.",
        },
        { status: 400 },
      );
    }

    const [result] = await pool.execute<ResultSetHeader>(
      `
        UPDATE Specialty
        SET specialty_name = ?
        WHERE specialty_ID = ?
      `,
      [specialtyName, specialtyId],
    );

    if (result.affectedRows === 0) {
      const [existing] = await pool.execute<SpecialtyRow[]>(
        `
          SELECT specialty_ID, specialty_name
          FROM Specialty
          WHERE specialty_ID = ?
          LIMIT 1
        `,
        [specialtyId],
      );

      if (existing.length === 0) {
        return NextResponse.json(
          { message: "Specialty not found." },
          { status: 404 },
        );
      }
    }

    return NextResponse.json({
      message: "Specialty updated successfully.",
    });
  } catch (error) {
    const mysqlError = error as { code?: string };

    if (mysqlError.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { message: "This specialty name already exists." },
        { status: 409 },
      );
    }

    console.error("PATCH /api/specialties error:", error);

    return NextResponse.json(
      { message: "Failed to update specialty." },
      { status: 500 },
    );
  }
}

// ============================================================
// DELETE: Delete a specialty
// ============================================================

export async function DELETE(request: NextRequest) {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const body: Partial<SpecialtyRequest> = await request.json();

    if (!body.specialtyId) {
      return NextResponse.json(
        { message: "Specialty ID is required." },
        { status: 400 },
      );
    }

    const [result] = await pool.execute<ResultSetHeader>(
      `
        DELETE FROM Specialty
        WHERE specialty_ID = ?
      `,
      [body.specialtyId],
    );

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { message: "Specialty not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      message: "Specialty deleted successfully.",
    });
  } catch (error) {
    console.error("DELETE /api/specialties error:", error);

    return NextResponse.json(
      { message: "Failed to delete specialty." },
      { status: 500 },
    );
  }
}
