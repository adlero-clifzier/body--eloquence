import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

type ProductRow = RowDataPacket & {
  product_ID: string;
  product_name: string;
  price: string;
  stock_quantity: number;
  created_at: Date;
  is_active: number;
};

function isValidPrice(value: unknown): value is string | number {
  if (typeof value !== "string" && typeof value !== "number") {
    return false;
  }

  const price = String(value);

  if (!/^\d{1,10}(\.\d{1,2})?$/.test(price)) {
    return false;
  }

  return Number(price) >= 0;
}

function isValidPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

// GET: Retrieve all regular products, including inactive products.
export async function GET() {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 403 });
    }

    const [products] = await pool.execute<ProductRow[]>(
      `
      SELECT
        p.product_ID,
        p.product_name,
        p.price,
        p.stock_quantity,
        p.created_at,
        p.is_active
      FROM Product p
      WHERE NOT EXISTS (
        SELECT 1
        FROM Membership m
        WHERE m.product_ID = p.product_ID
      )
      ORDER BY p.created_at DESC
      `,
    );

    return NextResponse.json(products);
  } catch (error) {
    console.error("Products GET error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve products." },
      { status: 500 },
    );
  }
}

// POST: Create a new regular product.
export async function POST(request: NextRequest) {
  const connection = await pool.getConnection();

  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 403 });
    }

    const body = await request.json();

    const productName =
      typeof body.productName === "string" ? body.productName.trim() : "";

    const price = body.price;
    const stockQuantity = body.stockQuantity;

    if (!productName || productName.length > 150) {
      return NextResponse.json(
        {
          message:
            "Product name is required and must not exceed 150 characters.",
        },
        { status: 400 },
      );
    }

    if (!isValidPrice(price)) {
      return NextResponse.json(
        {
          message:
            "Price must be a non-negative number with up to two decimal places.",
        },
        { status: 400 },
      );
    }

    if (
      stockQuantity !== undefined &&
      (!Number.isSafeInteger(stockQuantity) || stockQuantity < 0)
    ) {
      return NextResponse.json(
        { message: "Initial inventory must be a non-negative integer." },
        { status: 400 },
      );
    }

    const initialStock = stockQuantity ?? 0;

    await connection.beginTransaction();

    const productId = randomUUID();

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
      [productId, productName, String(price), initialStock],
    );

    await connection.commit();

    return NextResponse.json(
      {
        message: "Product created successfully.",
        productId,
      },
      { status: 201 },
    );
  } catch (error) {
    await connection.rollback();

    console.error("Products POST error:", error);

    return NextResponse.json(
      { message: "Failed to create product." },
      { status: 500 },
    );
  } finally {
    connection.release();
  }
}

// PATCH: Edit product name, price, or active status.
// Inventory cannot be modified through this endpoint.
export async function PATCH(request: NextRequest) {
  const connection = await pool.getConnection();

  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 403 });
    }

    const body = await request.json();

    const { productId } = body;

    if (
      typeof productId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        productId,
      )
    ) {
      return NextResponse.json(
        { message: "Invalid product ID." },
        { status: 400 },
      );
    }

    const hasName = body.productName !== undefined;
    const hasPrice = body.price !== undefined;
    const hasStatus = body.isActive !== undefined;

    if (!hasName && !hasPrice && !hasStatus) {
      return NextResponse.json(
        { message: "No changes were provided." },
        { status: 400 },
      );
    }

    if (body.stockQuantity !== undefined || body.stock_quantity !== undefined) {
      return NextResponse.json(
        {
          message:
            "Inventory cannot be modified through this endpoint. Use the inventory endpoint instead.",
        },
        { status: 400 },
      );
    }

    if (
      hasName &&
      (typeof body.productName !== "string" ||
        !body.productName.trim() ||
        body.productName.trim().length > 150)
    ) {
      return NextResponse.json(
        {
          message:
            "Product name is required and must not exceed 150 characters.",
        },
        { status: 400 },
      );
    }

    if (hasPrice && !isValidPrice(body.price)) {
      return NextResponse.json(
        {
          message:
            "Price must be a non-negative number with up to two decimal places.",
        },
        { status: 400 },
      );
    }

    if (hasStatus && typeof body.isActive !== "boolean") {
      return NextResponse.json(
        { message: "Invalid active status." },
        { status: 400 },
      );
    }

    await connection.beginTransaction();

    const [products] = await connection.execute<ProductRow[]>(
      `
      SELECT
        p.product_ID,
        p.product_name,
        p.price,
        p.stock_quantity,
        p.created_at,
        p.is_active
      FROM Product p
      WHERE p.product_ID = ?
        AND NOT EXISTS (
          SELECT 1
          FROM Membership m
          WHERE m.product_ID = p.product_ID
        )
      FOR UPDATE
      `,
      [productId],
    );

    if (products.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Product not found." },
        { status: 404 },
      );
    }

    const updates: string[] = [];
    const values: (string | number)[] = [];

    if (hasName) {
      updates.push("product_name = ?");
      values.push(body.productName.trim());
    }

    if (hasPrice) {
      updates.push("price = ?");
      values.push(String(body.price));
    }

    if (hasStatus) {
      updates.push("is_active = ?");
      values.push(body.isActive ? 1 : 0);
    }

    await connection.execute<ResultSetHeader>(
      `
      UPDATE Product
      SET ${updates.join(", ")}
      WHERE product_ID = ?
      `,
      [...values, productId],
    );

    await connection.commit();

    return NextResponse.json({
      message: "Product updated successfully.",
    });
  } catch (error) {
    await connection.rollback();

    console.error("Products PATCH error:", error);

    return NextResponse.json(
      { message: "Failed to update product." },
      { status: 500 },
    );
  } finally {
    connection.release();
  }
}
