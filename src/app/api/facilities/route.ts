import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

interface FacilityRow extends RowDataPacket {
  facility_ID: string;
  facility_name: string;
  capacity: number;
}

interface FacilityRequestBody {
  facilityId?: unknown;
  facilityName?: unknown;
  capacity?: unknown;
}

async function requireAdmin() {
  const session = await getSession();

  if (!session) {
    return {
      authorized: false,
      response: NextResponse.json(
        { message: "Please log in to continue." },
        { status: 401 },
      ),
    };
  }

  if (session.role !== "ADMIN") {
    return {
      authorized: false,
      response: NextResponse.json(
        { message: "You are not authorized to manage facilities." },
        { status: 403 },
      ),
    };
  }

  return {
    authorized: true,
    response: null,
  };
}

// GET: Retrieve all facilities.
export async function GET() {
  try {
    const auth = await requireAdmin();

    if (!auth.authorized) {
      return auth.response;
    }

    const [facilities] = await pool.execute<FacilityRow[]>(
      `
      SELECT
        facility_ID,
        facility_name,
        capacity
      FROM Facility
      ORDER BY facility_name ASC
      `,
    );

    return NextResponse.json(facilities);
  } catch (error: unknown) {
    console.error("Facilities GET error:", error);

    return NextResponse.json(
      {
        message: "Unable to retrieve facilities.",
        details:
          process.env.NODE_ENV === "development" && error instanceof Error
            ? error.message
            : undefined,
      },
      { status: 500 },
    );
  }
}

// POST: Create a new facility.
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdmin();

    if (!auth.authorized) {
      return auth.response;
    }

    let body: FacilityRequestBody;

    try {
      body = (await request.json()) as FacilityRequestBody;
    } catch {
      return NextResponse.json(
        { message: "Invalid request body." },
        { status: 400 },
      );
    }

    if (typeof body.facilityName !== "string" || !body.facilityName.trim()) {
      return NextResponse.json(
        { message: "Facility name is required." },
        { status: 400 },
      );
    }

    const facilityName = body.facilityName.trim();

    if (facilityName.length > 150) {
      return NextResponse.json(
        { message: "Facility name cannot exceed 150 characters." },
        { status: 400 },
      );
    }

    if (
      typeof body.capacity !== "number" ||
      !Number.isInteger(body.capacity) ||
      body.capacity <= 0
    ) {
      return NextResponse.json(
        { message: "Capacity must be a positive integer." },
        { status: 400 },
      );
    }

    const facilityID = randomUUID();

    await pool.execute<ResultSetHeader>(
      `
      INSERT INTO Facility (
        facility_ID,
        facility_name,
        capacity
      )
      VALUES (?, ?, ?)
      `,
      [facilityID, facilityName, body.capacity],
    );

    return NextResponse.json(
      {
        message: "Facility created successfully.",
        facility: {
          facility_ID: facilityID,
          facility_name: facilityName,
          capacity: body.capacity,
        },
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    console.error("Facilities POST error:", error);

    return NextResponse.json(
      {
        message: "Unable to create facility.",
        details:
          process.env.NODE_ENV === "development" && error instanceof Error
            ? error.message
            : undefined,
      },
      { status: 500 },
    );
  }
}

// PATCH: Rename an existing facility.
// Capacity cannot be changed.
export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdmin();

    if (!auth.authorized) {
      return auth.response;
    }

    let body: FacilityRequestBody;

    try {
      body = (await request.json()) as FacilityRequestBody;
    } catch {
      return NextResponse.json(
        { message: "Invalid request body." },
        { status: 400 },
      );
    }

    if (typeof body.facilityId !== "string" || !body.facilityId.trim()) {
      return NextResponse.json(
        { message: "A valid facility ID is required." },
        { status: 400 },
      );
    }

    if (typeof body.facilityName !== "string" || !body.facilityName.trim()) {
      return NextResponse.json(
        { message: "Facility name is required." },
        { status: 400 },
      );
    }

    const facilityID = body.facilityId.trim();
    const facilityName = body.facilityName.trim();

    if (facilityName.length > 150) {
      return NextResponse.json(
        { message: "Facility name cannot exceed 150 characters." },
        { status: 400 },
      );
    }

    const [result] = await pool.execute<ResultSetHeader>(
      `
      UPDATE Facility
      SET facility_name = ?
      WHERE facility_ID = ?
      `,
      [facilityName, facilityID],
    );

    if (result.affectedRows === 0) {
      const [facilities] = await pool.execute<FacilityRow[]>(
        `
        SELECT facility_ID
        FROM Facility
        WHERE facility_ID = ?
        `,
        [facilityID],
      );

      if (facilities.length === 0) {
        return NextResponse.json(
          { message: "Facility not found." },
          { status: 404 },
        );
      }
    }

    return NextResponse.json({
      message: "Facility name updated successfully.",
    });
  } catch (error: unknown) {
    console.error("Facilities PATCH error:", error);

    return NextResponse.json(
      {
        message: "Unable to update facility.",
        details:
          process.env.NODE_ENV === "development" && error instanceof Error
            ? error.message
            : undefined,
      },
      { status: 500 },
    );
  }
}

// DELETE: Permanently delete a facility.
// Associated classes and their bookings are deleted through
// the ON DELETE CASCADE foreign keys.
export async function DELETE(request: NextRequest) {
  let connection: Awaited<ReturnType<typeof pool.getConnection>> | undefined;

  try {
    const auth = await requireAdmin();

    if (!auth.authorized) {
      return auth.response;
    }

    let body: FacilityRequestBody;

    try {
      body = (await request.json()) as FacilityRequestBody;
    } catch {
      return NextResponse.json(
        { message: "Invalid request body." },
        { status: 400 },
      );
    }

    if (typeof body.facilityId !== "string" || !body.facilityId.trim()) {
      return NextResponse.json(
        { message: "A valid facility ID is required." },
        { status: 400 },
      );
    }

    const facilityID = body.facilityId.trim();

    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Lock the facility record before deletion.
    const [facilities] = await connection.execute<FacilityRow[]>(
      `
      SELECT facility_ID, facility_name, capacity
      FROM Facility
      WHERE facility_ID = ?
      FOR UPDATE
      `,
      [facilityID],
    );

    if (facilities.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Facility not found." },
        { status: 404 },
      );
    }

    // Delete the facility.
    // MySQL cascades the deletion to associated classes and bookings.
    await connection.execute<ResultSetHeader>(
      `
      DELETE FROM Facility
      WHERE facility_ID = ?
      `,
      [facilityID],
    );

    await connection.commit();

    return NextResponse.json({
      message:
        "Facility deleted successfully, including its associated classes and bookings.",
      facility_ID: facilityID,
    });
  } catch (error: unknown) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Facility DELETE rollback error:", rollbackError);
      }
    }

    console.error("Facilities DELETE error:", error);

    return NextResponse.json(
      {
        message: "Unable to delete facility.",
        details:
          process.env.NODE_ENV === "development" && error instanceof Error
            ? error.message
            : undefined,
      },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}
