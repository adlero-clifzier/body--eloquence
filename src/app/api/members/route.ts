import { NextRequest, NextResponse } from "next/server";
import { RowDataPacket, ResultSetHeader } from "mysql2";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

type EmployeeRole = "ADMIN" | "CASHIER" | "EMPLOYEE";

interface EmployeeRow extends RowDataPacket {
  person_ID: string;
  full_name: string;
  email: string;
  role: "ADMIN" | "CASHIER" | "EMPLOYEE" | "INSTRUCTOR";
  salary: string;
  is_active: number;
  is_self: number;
}

interface CreateEmployeeRequest {
  fullName: string;
  email: string;
  sex: "Male" | "Female";
  dateOfBirth: string;
  password: string;
  role: EmployeeRole;
  salary: number;
  isInstructor?: boolean;
}

export async function GET() {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const [employees] = await pool.execute<EmployeeRow[]>(
      `
        SELECT
          p.person_ID,
          p.full_name,
          p.email,
          CASE
            WHEN i.person_ID IS NOT NULL THEN 'INSTRUCTOR'
            ELSE e.role
          END AS role,
          e.salary,
          p.is_active,
          CASE
            WHEN p.person_ID = ? THEN 1
            ELSE 0
          END AS is_self
        FROM Person p
        INNER JOIN Employee e
          ON p.person_ID = e.person_ID
        LEFT JOIN Instructor i
          ON e.person_ID = i.person_ID
        ORDER BY p.full_name ASC
      `,
      [session.personId],
    );

    return NextResponse.json(employees);
  } catch (error) {
    console.error("GET /api/employees:", error);

    return NextResponse.json(
      { message: "Failed to retrieve employees." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  let connection;

  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const body: Partial<CreateEmployeeRequest> = await request.json();

    const fullName = body.fullName?.trim();
    const email = body.email?.trim().toLowerCase();
    const sex = body.sex;
    const dateOfBirth = body.dateOfBirth;
    const password = body.password;
    const role = body.role;
    const salary = body.salary;
    const isInstructor = body.isInstructor === true;

    if (
      !fullName ||
      !email ||
      !sex ||
      !dateOfBirth ||
      !password ||
      !role ||
      typeof salary !== "number"
    ) {
      return NextResponse.json(
        { message: "Please complete all required fields." },
        { status: 400 },
      );
    }

    if (!["Male", "Female"].includes(sex)) {
      return NextResponse.json(
        { message: "Invalid sex value." },
        { status: 400 },
      );
    }

    if (!["ADMIN", "CASHIER", "EMPLOYEE"].includes(role)) {
      return NextResponse.json(
        { message: "Invalid employee role." },
        { status: 400 },
      );
    }

    if (!Number.isFinite(salary) || salary < 0) {
      return NextResponse.json(
        { message: "Salary must be a valid non-negative number." },
        { status: 400 },
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { message: "Password must contain at least 8 characters." },
        { status: 400 },
      );
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(email)) {
      return NextResponse.json(
        { message: "Please enter a valid email address." },
        { status: 400 },
      );
    }

    const personId = randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [existing] = await connection.execute<RowDataPacket[]>(
      "SELECT person_ID FROM Person WHERE email = ? LIMIT 1",
      [email],
    );

    if (existing.length > 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "An account with this email already exists." },
        { status: 409 },
      );
    }

    await connection.execute(
      `INSERT INTO Person (
        person_ID,
        full_name,
        email,
        sex,
        date_of_birth,
        password,
        joined_at,
        is_active
      ) VALUES (?, ?, ?, ?, ?, ?, NOW(), 1)`,
      [personId, fullName, email, sex, dateOfBirth, passwordHash],
    );

    await connection.execute(
      `INSERT INTO Employee (
        person_ID,
        role,
        salary
      ) VALUES (?, ?, ?)`,
      [personId, role, salary],
    );

    if (isInstructor) {
      await connection.execute(
        "INSERT INTO Instructor (person_ID) VALUES (?)",
        [personId],
      );
    }

    await connection.commit();

    return NextResponse.json(
      { message: "Employee created successfully." },
      { status: 201 },
    );
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("POST /api/employees:", error);

    return NextResponse.json(
      { message: "Failed to create employee." },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const body: {
      personId?: string;
      isActive?: boolean;
    } = await request.json();

    if (
      typeof body.personId !== "string" ||
      body.personId.trim() === "" ||
      typeof body.isActive !== "boolean"
    ) {
      return NextResponse.json(
        { message: "Invalid request data." },
        { status: 400 },
      );
    }

    // Prevent the logged-in administrator from deactivating themselves.
    if (body.personId === session.personId && body.isActive === false) {
      return NextResponse.json(
        { message: "You cannot deactivate your own account." },
        { status: 403 },
      );
    }

    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE Person
       SET is_active = ?
       WHERE person_ID = ?
         AND EXISTS (
           SELECT 1
           FROM Employee
           WHERE Employee.person_ID = Person.person_ID
         )`,
      [body.isActive ? 1 : 0, body.personId],
    );

    if (result.affectedRows === 0) {
      const [existing] = await pool.execute<RowDataPacket[]>(
        `SELECT person_ID, is_active
         FROM Person
         WHERE person_ID = ?
           AND EXISTS (
             SELECT 1
             FROM Employee
             WHERE Employee.person_ID = Person.person_ID
           )`,
        [body.personId],
      );

      if (existing.length === 0) {
        return NextResponse.json(
          { message: "Employee not found." },
          { status: 404 },
        );
      }
    }

    return NextResponse.json({
      message: "Employee status updated successfully.",
    });
  } catch (error) {
    console.error("PATCH /api/employees:", error);

    return NextResponse.json(
      { message: "Failed to update employee status." },
      { status: 500 },
    );
  }
}
