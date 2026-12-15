import { NextRequest, NextResponse } from "next/server";

import type { RowDataPacket, ResultSetHeader } from "mysql2";

import type { PoolConnection } from "mysql2/promise";

import bcrypt from "bcryptjs";

import { randomUUID } from "crypto";

import pool from "@/lib/db";

import { getSession } from "@/lib/auth";

// ============================================================

// TYPES

// ============================================================

type EmployeeRole = "ADMIN" | "CASHIER" | "EMPLOYEE" | "INSTRUCTOR";

type DatabaseEmployeeRole = "ADMIN" | "CASHIER" | "EMPLOYEE";

interface EmployeeRow extends RowDataPacket {
  person_ID: string;

  full_name: string;

  email: string;

  role: EmployeeRole;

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
}

interface UpdateEmployeeRequest {
  personId: string;

  isActive?: boolean;

  salary?: number;
}

interface ExistingPersonRow extends RowDataPacket {
  person_ID: string;
}

interface EmployeeStatusRow extends RowDataPacket {
  person_ID: string;
  is_active: number;
  instructor_ID: string | null;
}

// ============================================================

// HELPER FUNCTIONS

// ============================================================

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const [year, month, day] = date.split("-").map(Number);

  const parsedDate = new Date(year, month - 1, day);

  return (
    parsedDate.getFullYear() === year &&
    parsedDate.getMonth() === month - 1 &&
    parsedDate.getDate() === day
  );
}

function getLocalDateString(): string {
  const today = new Date();

  const year = today.getFullYear();

  const month = String(today.getMonth() + 1).padStart(2, "0");

  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// ============================================================

// GET: RETRIEVE ALL EMPLOYEES

// ============================================================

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
    console.error("GET /api/employees error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve employees." },

      { status: 500 },
    );
  }
}

// ============================================================

// POST: CREATE A NEW EMPLOYEE

// ============================================================

export async function POST(request: NextRequest) {
  let connection: PoolConnection | undefined;

  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const body: Partial<CreateEmployeeRequest> = await request.json();

    // Validate required fields

    if (
      !body.fullName?.trim() ||
      !body.email?.trim() ||
      !body.sex ||
      !body.dateOfBirth ||
      !body.password ||
      !body.role ||
      body.salary === undefined ||
      body.salary === null
    ) {
      return NextResponse.json(
        { message: "Please complete all required fields." },

        { status: 400 },
      );
    }

    const fullName = body.fullName.trim();

    const email = body.email.trim().toLowerCase();

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { message: "Please enter a valid email address." },

        { status: 400 },
      );
    }

    if (body.sex !== "Male" && body.sex !== "Female") {
      return NextResponse.json(
        { message: "Invalid sex value." },

        { status: 400 },
      );
    }

    // Date validation

    if (!isValidDate(body.dateOfBirth)) {
      return NextResponse.json(
        { message: "Please enter a valid date of birth." },

        { status: 400 },
      );
    }

    const today = getLocalDateString();

    if (body.dateOfBirth > today) {
      return NextResponse.json(
        { message: "Date of birth cannot be in the future." },

        { status: 400 },
      );
    }

    if (body.password.length < 8) {
      return NextResponse.json(
        {
          message: "Password must contain at least 8 characters.",
        },

        { status: 400 },
      );
    }

    const validRoles: EmployeeRole[] = [
      "ADMIN",

      "CASHIER",

      "EMPLOYEE",

      "INSTRUCTOR",
    ];

    if (!validRoles.includes(body.role)) {
      return NextResponse.json(
        { message: "Invalid employee role." },

        { status: 400 },
      );
    }

    const salary = Number(body.salary);

    if (!Number.isFinite(salary) || salary < 0) {
      return NextResponse.json(
        {
          message: "Salary must be a valid non-negative number.",
        },

        { status: 400 },
      );
    }

    // Prepare employee data

    const personId = randomUUID();

    const passwordHash = await bcrypt.hash(body.password, 10);

    // Instructor is stored as Employee with role EMPLOYEE,

    // and receives a separate Instructor subtype record.

    const employeeRole: DatabaseEmployeeRole =
      body.role === "INSTRUCTOR" ? "EMPLOYEE" : body.role;

    // Start database transaction

    connection = await pool.getConnection();

    await connection.beginTransaction();

    // Check whether email already exists

    const [existingPeople] = await connection.execute<ExistingPersonRow[]>(
      `

          SELECT person_ID

          FROM Person

          WHERE email = ?

          LIMIT 1

        `,

      [email],
    );

    if (existingPeople.length > 0) {
      await connection.rollback();

      return NextResponse.json(
        {
          message: "An account with this email already exists.",
        },

        { status: 409 },
      );
    }

    // Insert Person

    await connection.execute<ResultSetHeader>(
      `

        INSERT INTO Person (

          person_ID,

          full_name,

          email,

          sex,

          date_of_birth,

          password,

          joined_at,

          is_active

        )

        VALUES (?, ?, ?, ?, ?, ?, NOW(), 1)

      `,

      [personId, fullName, email, body.sex, body.dateOfBirth, passwordHash],
    );

    // Insert Employee

    await connection.execute<ResultSetHeader>(
      `

        INSERT INTO Employee (

          person_ID,

          role,

          salary

        )

        VALUES (?, ?, ?)

      `,

      [personId, employeeRole, salary],
    );

    // Insert Instructor subtype when applicable

    if (body.role === "INSTRUCTOR") {
      await connection.execute<ResultSetHeader>(
        `

          INSERT INTO Instructor (

            person_ID

          )

          VALUES (?)

        `,

        [personId],
      );
    }

    // Commit database transaction

    await connection.commit();

    return NextResponse.json(
      {
        message: "Employee created successfully.",

        personId,

        role: body.role,
      },

      { status: 201 },
    );
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Employee creation rollback error:", rollbackError);
      }
    }

    console.error("POST /api/employees error:", error);

    return NextResponse.json(
      { message: "Failed to create employee." },

      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}

// ============================================================

// PATCH: UPDATE EMPLOYEE STATUS OR SALARY

// ============================================================

export async function PATCH(request: NextRequest) {
  let connection: PoolConnection | undefined;

  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const body: Partial<UpdateEmployeeRequest> = await request.json();

    if (!body.personId) {
      return NextResponse.json(
        { message: "Employee ID is required." },
        { status: 400 },
      );
    }

    // --------------------------------------------------------
    // UPDATE EMPLOYEE STATUS
    // --------------------------------------------------------

    if (typeof body.isActive === "boolean") {
      if (body.personId === session.personId && body.isActive === false) {
        return NextResponse.json(
          { message: "You cannot deactivate your own account." },
          { status: 403 },
        );
      }

      connection = await pool.getConnection();
      await connection.beginTransaction();

      // Lock the employee and check whether this employee is an instructor.
      const [employees] = await connection.execute<EmployeeStatusRow[]>(
        `
          SELECT
            p.person_ID,
            p.is_active,
            i.person_ID AS instructor_ID
          FROM Person p
          INNER JOIN Employee e
            ON e.person_ID = p.person_ID
          LEFT JOIN Instructor i
            ON i.person_ID = e.person_ID
          WHERE p.person_ID = ?
          LIMIT 1
          FOR UPDATE
        `,
        [body.personId],
      );

      if (employees.length === 0) {
        await connection.rollback();
        return NextResponse.json(
          { message: "Employee not found." },
          { status: 404 },
        );
      }

      const employee = employees[0];
      const isInstructor = employee.instructor_ID !== null;
      const wasActive = Number(employee.is_active) === 1;

      // Clean up only when an active instructor is actually deactivated.
      if (wasActive && body.isActive === false && isInstructor) {
        await connection.execute<ResultSetHeader>(
          `
            DELETE FROM PTBooking
            WHERE instructor_ID = ?
          `,
          [body.personId],
        );

        // ClassBooking rows are removed by the Class -> ClassBooking cascade.
        await connection.execute<ResultSetHeader>(
          `
            DELETE FROM Class
            WHERE instructor_ID = ?
          `,
          [body.personId],
        );
      }

      await connection.execute<ResultSetHeader>(
        `
          UPDATE Person
          SET is_active = ?
          WHERE person_ID = ?
        `,
        [body.isActive ? 1 : 0, body.personId],
      );

      await connection.commit();

      return NextResponse.json({
        message: `Employee ${
          body.isActive ? "activated" : "deactivated"
        } successfully.`,
      });
    }

    // --------------------------------------------------------
    // UPDATE EMPLOYEE SALARY
    // --------------------------------------------------------

    if (body.salary !== undefined) {
      const salary = Number(body.salary);

      if (!Number.isFinite(salary) || salary < 0) {
        return NextResponse.json(
          {
            message: "Salary must be a valid non-negative number.",
          },
          { status: 400 },
        );
      }

      const [result] = await pool.execute<ResultSetHeader>(
        `
          UPDATE Employee
          SET salary = ?
          WHERE person_ID = ?
        `,
        [salary, body.personId],
      );

      if (result.affectedRows === 0) {
        const [existingEmployees] = await pool.execute<ExistingPersonRow[]>(
          `
            SELECT person_ID
            FROM Employee
            WHERE person_ID = ?
            LIMIT 1
          `,
          [body.personId],
        );

        if (existingEmployees.length === 0) {
          return NextResponse.json(
            { message: "Employee not found." },
            { status: 404 },
          );
        }
      }

      return NextResponse.json({
        message: "Employee salary updated successfully.",
        salary,
      });
    }

    return NextResponse.json(
      { message: "Please provide a valid update." },
      { status: 400 },
    );
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Employee update rollback error:", rollbackError);
      }
    }

    console.error("PATCH /api/employees error:", error);

    return NextResponse.json(
      { message: "Failed to update employee." },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}
