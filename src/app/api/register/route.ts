import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import type { RowDataPacket } from "mysql2";
import pool from "@/lib/db";
import { createSession } from "@/lib/auth";

interface RegisterRequest {
  full_name: string;
  email: string;
  sex: "Male" | "Female";
  date_of_birth: string;
  password: string;
  product_ID: string;
}

interface MembershipRow extends RowDataPacket {
  product_ID: string;
  product_name: string;
  price: number;
  stock_quantity: number;
  duration: number;
}

type RegisterErrors = Partial<
  Record<
    "full_name" | "email" | "sex" | "date_of_birth" | "password" | "product_ID",
    string
  >
>;

export async function POST(request: NextRequest) {
  let connection: Awaited<ReturnType<typeof pool.getConnection>> | undefined;

  try {
    // 1. Read request body.
    const body = (await request.json()) as Partial<RegisterRequest>;

    const { full_name, email, sex, date_of_birth, password, product_ID } = body;

    // 2. Validate registration fields.
    const errors: RegisterErrors = {};

    if (typeof full_name !== "string" || !full_name.trim()) {
      errors.full_name = "Please enter your full name.";
    } else if (full_name.trim().length > 150) {
      errors.full_name = "Name cannot exceed 150 characters.";
    }

    if (typeof email !== "string" || !email.trim()) {
      errors.email = "Please enter your email address.";
    } else if (
      email.trim().length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      errors.email = "Please enter a valid email address.";
    }

    if (sex !== "Male" && sex !== "Female") {
      errors.sex = "Please select a valid option.";
    }

    if (
      typeof date_of_birth !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date_of_birth) ||
      Number.isNaN(Date.parse(`${date_of_birth}T00:00:00Z`)) ||
      new Date(`${date_of_birth}T00:00:00Z`).toISOString().slice(0, 10) !==
        date_of_birth
    ) {
      errors.date_of_birth = "Please enter a valid date of birth.";
    } else if (date_of_birth > new Date().toISOString().slice(0, 10)) {
      errors.date_of_birth = "Date of birth cannot be in the future.";
    }

    if (typeof password !== "string" || !password) {
      errors.password = "Please enter a password.";
    } else if (password.length < 8 || password.length > 72) {
      errors.password = "Password must be between 8 and 72 characters.";
    }

    if (typeof product_ID !== "string" || !product_ID) {
      errors.product_ID = "Please select a membership plan.";
    }

    if (Object.keys(errors).length > 0) {
      return NextResponse.json({ errors }, { status: 400 });
    }

    // 3. Store validated values.
    const validFullName = full_name as string;
    const validEmail = (email as string).trim().toLowerCase();
    const validSex = sex as "Male" | "Female";
    const validDateOfBirth = date_of_birth as string;
    const validPassword = password as string;
    const validProductID = product_ID as string;

    // 4. Prepare registration data.
    const person_ID = randomUUID();
    const transaction_ID = randomUUID();
    const hashedPassword = await bcrypt.hash(validPassword, 10);

    connection = await pool.getConnection();

    await connection.beginTransaction();

    // 5. Check whether the email is already registered.
    const [existingPeople] = await connection.execute<RowDataPacket[]>(
      `
      SELECT person_ID
      FROM Person
      WHERE email = ?
      `,
      [validEmail],
    );

    if (existingPeople.length > 0) {
      await connection.rollback();

      return NextResponse.json(
        {
          errors: {
            email: "This email address is already registered.",
          },
        },
        { status: 409 },
      );
    }

    // 6. Retrieve and lock the selected membership.
    const [products] = await connection.execute<MembershipRow[]>(
      `
      SELECT
        p.product_ID,
        p.product_name,
        p.price,
        p.stock_quantity,
        m.duration
      FROM Product p
      INNER JOIN Membership m
        ON p.product_ID = m.product_ID
      WHERE p.product_ID = ?
      FOR UPDATE
      `,
      [validProductID],
    );

    if (products.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        {
          errors: {
            product_ID: "Selected membership does not exist.",
          },
        },
        { status: 400 },
      );
    }

    const membership = products[0];

    if (membership.stock_quantity <= 0) {
      await connection.rollback();

      return NextResponse.json(
        {
          errors: {
            product_ID:
              "This membership is sold out. Please select another plan.",
          },
        },
        { status: 409 },
      );
    }

    // 7. Create Person.
    await connection.execute(
      `
      INSERT INTO Person (
        person_ID,
        full_name,
        email,
        sex,
        date_of_birth,
        password
      )
      VALUES (?, ?, ?, ?, ?, ?)
      `,
      [
        person_ID,
        validFullName.trim(),
        validEmail,
        validSex,
        validDateOfBirth,
        hashedPassword,
      ],
    );

    // 8. Create Member.
    await connection.execute(
      `
      INSERT INTO Member (person_ID)
      VALUES (?)
      `,
      [person_ID],
    );

    // 9. Create completed Transaction.
    // Transaction.person_ID now references Member.person_ID.
    await connection.execute(
      `
      INSERT INTO \`Transaction\` (
        transaction_ID,
        person_ID,
        amount_paid
      )
      VALUES (?, ?, ?)
      `,
      [transaction_ID, person_ID, membership.price],
    );

    // 10. Create TransactionItem.
    await connection.execute(
      `
      INSERT INTO TransactionItem (
        transaction_ID,
        product_ID,
        quantity,
        unit_price
      )
      VALUES (?, ?, 1, ?)
      `,
      [transaction_ID, validProductID, membership.price],
    );

    // 11. Reduce membership stock.
    await connection.execute(
      `
      UPDATE Product
      SET stock_quantity = stock_quantity - 1
      WHERE product_ID = ?
      `,
      [validProductID],
    );

    // 12. Commit database changes.
    await connection.commit();

    // 13. Create session.
    await createSession({
      personId: person_ID,
      fullName: validFullName.trim(),
      role: "MEMBER",
    });

    return NextResponse.json(
      {
        message: "Registration successful!",
        person_ID,
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Registration rollback error:", rollbackError);
      }
    }

    console.error("Registration error:", error);

    // Handle duplicate email in case two requests register simultaneously.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ER_DUP_ENTRY"
    ) {
      return NextResponse.json(
        {
          errors: {
            email: "This email address is already registered.",
          },
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        message: "Registration failed. Please try again.",
      },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}
