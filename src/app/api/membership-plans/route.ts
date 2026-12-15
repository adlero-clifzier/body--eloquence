import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

interface MembershipPlanRow extends RowDataPacket {
  product_ID: string;
  product_name: string;
  price: string;
  stock_quantity: number;
  created_at: string;
  is_active: number;
  duration: number;
}

type PatchBody = {
  productId?: unknown;
  productName?: unknown;
  price?: unknown;
  addQuota?: unknown;
  isActive?: unknown;
};

function isValidPrice(value: unknown): value is string | number {
  if (typeof value !== "string" && typeof value !== "number") {
    return false;
  }

  const normalized = String(value).trim();

  return (
    /^\d{1,10}(\.\d{1,2})?$/.test(normalized) &&
    Number(normalized) <= 9999999999.99
  );
}

function isValidInteger(value: unknown, minimum: number): value is number {
  return (
    typeof value === "number" && Number.isSafeInteger(value) && value >= minimum
  );
}

async function requireAdmin() {
  const session = await getSession();

  if (!session) {
    return {
      session: null,
      response: NextResponse.json(
        { message: "Please log in to continue." },
        { status: 401 },
      ),
    };
  }

  if (session.role !== "ADMIN") {
    return {
      session: null,
      response: NextResponse.json(
        { message: "You are not authorized to manage membership plans." },
        { status: 403 },
      ),
    };
  }

  return { session, response: null };
}

// GET: Retrieve all membership plans, including inactive plans.
export async function GET() {
  try {
    const { response } = await requireAdmin();
    if (response) return response;

    const [plans] = await pool.execute<MembershipPlanRow[]>(
      `
      SELECT
        p.product_ID,
        p.product_name,
        p.price,
        p.stock_quantity,
        p.created_at,
        p.is_active,
        m.duration
      FROM Product p
      INNER JOIN Membership m
        ON p.product_ID = m.product_ID
      ORDER BY p.created_at DESC, p.product_name ASC
      `,
    );

    return NextResponse.json(plans);
  } catch (error: unknown) {
    console.error("Membership plans GET error:", error);

    return NextResponse.json(
      { message: "Unable to retrieve membership plans." },
      { status: 500 },
    );
  }
}

// POST: Create a Product and its Membership subclass.
export async function POST(request: NextRequest) {
  let connection: Awaited<ReturnType<typeof pool.getConnection>> | undefined;

  try {
    const { response } = await requireAdmin();
    if (response) return response;

    const body = (await request.json()) as {
      productName?: unknown;
      price?: unknown;
      duration?: unknown;
      stockQuantity?: unknown;
    };

    if (
      typeof body.productName !== "string" ||
      !body.productName.trim() ||
      body.productName.trim().length > 150
    ) {
      return NextResponse.json(
        {
          message:
            "Membership title is required and must not exceed 150 characters.",
        },
        { status: 400 },
      );
    }

    if (!isValidPrice(body.price)) {
      return NextResponse.json(
        {
          message: "Please enter a valid price with up to two decimal places.",
        },
        { status: 400 },
      );
    }

    if (!isValidInteger(body.duration, 1)) {
      return NextResponse.json(
        { message: "Duration must be a positive whole number of months." },
        { status: 400 },
      );
    }

    if (!isValidInteger(body.stockQuantity, 0)) {
      return NextResponse.json(
        { message: "Initial quota must be a non-negative whole number." },
        { status: 400 },
      );
    }

    const productID = randomUUID();

    connection = await pool.getConnection();
    await connection.beginTransaction();

    await connection.execute<ResultSetHeader>(
      `
      INSERT INTO Product (
        product_ID,
        product_name,
        price,
        stock_quantity
      )
      VALUES (?, ?, ?, ?)
      `,
      [
        productID,
        body.productName.trim(),
        String(body.price),
        body.stockQuantity,
      ],
    );

    await connection.execute<ResultSetHeader>(
      `
      INSERT INTO Membership (
        product_ID,
        duration
      )
      VALUES (?, ?)
      `,
      [productID, body.duration],
    );

    await connection.commit();

    return NextResponse.json(
      {
        message: "Membership plan created successfully.",
        productId: productID,
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error(
          "Membership plan creation rollback error:",
          rollbackError,
        );
      }
    }

    console.error("Membership plans POST error:", error);

    return NextResponse.json(
      { message: "Unable to create membership plan." },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}

// PATCH: Update title/price, add quota, or change active status.
export async function PATCH(request: NextRequest) {
  let connection: Awaited<ReturnType<typeof pool.getConnection>> | undefined;

  try {
    const { response } = await requireAdmin();
    if (response) return response;

    const body = (await request.json()) as PatchBody;

    if (typeof body.productId !== "string" || !body.productId.trim()) {
      return NextResponse.json(
        { message: "A valid product ID is required." },
        { status: 400 },
      );
    }

    const hasDetailsUpdate =
      body.productName !== undefined || body.price !== undefined;
    const hasQuotaUpdate = body.addQuota !== undefined;
    const hasStatusUpdate = body.isActive !== undefined;

    const operationCount = [
      hasDetailsUpdate,
      hasQuotaUpdate,
      hasStatusUpdate,
    ].filter(Boolean).length;

    if (operationCount !== 1) {
      return NextResponse.json(
        { message: "Please submit exactly one type of update at a time." },
        { status: 400 },
      );
    }

    if (
      hasDetailsUpdate &&
      Object.keys(body).some(
        (key) => !["productId", "productName", "price"].includes(key),
      )
    ) {
      return NextResponse.json(
        { message: "Only the membership title and price can be edited here." },
        { status: 400 },
      );
    }

    if (
      hasQuotaUpdate &&
      Object.keys(body).some((key) => !["productId", "addQuota"].includes(key))
    ) {
      return NextResponse.json(
        { message: "Quota can only be increased using addQuota." },
        { status: 400 },
      );
    }

    if (
      hasStatusUpdate &&
      Object.keys(body).some((key) => !["productId", "isActive"].includes(key))
    ) {
      return NextResponse.json(
        { message: "Only the active status can be changed in this operation." },
        { status: 400 },
      );
    }

    if (
      hasDetailsUpdate &&
      body.productName !== undefined &&
      (typeof body.productName !== "string" ||
        !body.productName.trim() ||
        body.productName.trim().length > 150)
    ) {
      return NextResponse.json(
        { message: "Membership title must be between 1 and 150 characters." },
        { status: 400 },
      );
    }

    if (
      hasDetailsUpdate &&
      body.price !== undefined &&
      !isValidPrice(body.price)
    ) {
      return NextResponse.json(
        {
          message: "Please enter a valid price with up to two decimal places.",
        },
        { status: 400 },
      );
    }

    if (hasQuotaUpdate && !isValidInteger(body.addQuota, 1)) {
      return NextResponse.json(
        { message: "Additional quota must be a positive whole number." },
        { status: 400 },
      );
    }

    if (hasStatusUpdate && typeof body.isActive !== "boolean") {
      return NextResponse.json(
        { message: "Active status must be true or false." },
        { status: 400 },
      );
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [plans] = await connection.execute<MembershipPlanRow[]>(
      `
      SELECT
        p.product_ID,
        p.product_name,
        p.price,
        p.stock_quantity,
        p.created_at,
        p.is_active,
        m.duration
      FROM Product p
      INNER JOIN Membership m
        ON p.product_ID = m.product_ID
      WHERE p.product_ID = ?
      FOR UPDATE
      `,
      [body.productId.trim()],
    );

    if (plans.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Membership plan not found." },
        { status: 404 },
      );
    }

    if (hasDetailsUpdate) {
      const current = plans[0];

      await connection.execute<ResultSetHeader>(
        `
        UPDATE Product
        SET
          product_name = ?,
          price = ?
        WHERE product_ID = ?
        `,
        [
          body.productName !== undefined
            ? (body.productName as string).trim()
            : current.product_name,
          body.price !== undefined ? String(body.price) : String(current.price),
          body.productId.trim(),
        ],
      );
    }

    if (hasQuotaUpdate) {
      const additionalQuota = body.addQuota as number;

      await connection.execute<ResultSetHeader>(
        `
    UPDATE Product
    SET stock_quantity = stock_quantity + ?
    WHERE product_ID = ?
    `,
        [additionalQuota, body.productId.trim()],
      );
    }

    if (hasStatusUpdate) {
      await connection.execute<ResultSetHeader>(
        `
        UPDATE Product
        SET is_active = ?
        WHERE product_ID = ?
        `,
        [body.isActive ? 1 : 0, body.productId.trim()],
      );
    }

    await connection.commit();

    return NextResponse.json({
      message: "Membership plan updated successfully.",
    });
  } catch (error: unknown) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Membership plan update rollback error:", rollbackError);
      }
    }

    console.error("Membership plans PATCH error:", error);

    return NextResponse.json(
      { message: "Unable to update membership plan." },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}
