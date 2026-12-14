import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { RowDataPacket } from "mysql2";
import pool from "@/lib/db";
import { createSession } from "@/lib/auth";

interface LoginRequest {
  email: string;
  password: string;
}

interface LoginRow extends RowDataPacket {
  person_ID: string;
  full_name: string;
  email: string;
  password: string;
  is_active: number;
  member_ID: string | null;
  employee_role: "ADMIN" | "CASHIER" | "EMPLOYEE" | null;
  instructor_ID: string | null;
}

export async function POST(request: NextRequest) {
  try {
    const body: Partial<LoginRequest> = await request.json();

    const email = body.email?.trim().toLowerCase();
    const password = body.password;

    // Validate input
    if (!email || !password) {
      return NextResponse.json(
        { message: "Email and password are required." },
        { status: 400 },
      );
    }

    // Find account and determine its role
    const [rows] = await pool.execute<LoginRow[]>(
      `SELECT
          p.person_ID,
          p.full_name,
          p.email,
          p.password,
          p.is_active,
          m.person_ID AS member_ID,
          e.role AS employee_role,
          i.person_ID AS instructor_ID
       FROM Person p
       LEFT JOIN Member m
          ON p.person_ID = m.person_ID
       LEFT JOIN Employee e
          ON p.person_ID = e.person_ID
       LEFT JOIN Instructor i
          ON e.person_ID = i.person_ID
       WHERE p.email = ?
       LIMIT 1`,
      [email],
    );

    // Account does not exist
    if (rows.length === 0) {
      return NextResponse.json(
        { message: "Invalid email or password." },
        { status: 401 },
      );
    }

    const user = rows[0];

    // Check whether account is active
    if (!user.is_active) {
      return NextResponse.json(
        { message: "Your account has been deactivated." },
        { status: 403 },
      );
    }

    // Verify password
    const passwordMatches = await bcrypt.compare(password, user.password);

    if (!passwordMatches) {
      return NextResponse.json(
        { message: "Invalid email or password." },
        { status: 401 },
      );
    }

    // Determine account role
    type UserRole = "ADMIN" | "CASHIER" | "EMPLOYEE" | "INSTRUCTOR" | "MEMBER";

    let role: UserRole;

    if (user.member_ID) {
      role = "MEMBER";
    } else if (user.instructor_ID) {
      role = "INSTRUCTOR";
    } else if (user.employee_role) {
      role = user.employee_role;
    } else {
      return NextResponse.json(
        { message: "Unable to identify account role." },
        { status: 403 },
      );
    }

    // Create signed session
    await createSession({
      personId: user.person_ID,
      fullName: user.full_name,
      role,
    });

    return NextResponse.json({
      message: "Login successful.",
      user: {
        person_ID: user.person_ID,
        full_name: user.full_name,
        email: user.email,
        role,
      },
    });
  } catch (error) {
    console.error("Login error:", error);

    return NextResponse.json(
      { message: "An unexpected error occurred. Please try again." },
      { status: 500 },
    );
  }
}
