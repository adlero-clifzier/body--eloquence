import { NextRequest, NextResponse } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

type ProductRow = RowDataPacket & {
  product_ID: string;
  stock_quantity: number;
};

type RouteContext = {
  params: Promise<{
    productId: string;
  }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const connection = await pool.getConnection();

  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 403 });
    }

    const { productId } = await context.params;

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        productId,
      )
    ) {
      return NextResponse.json(
        { message: "Invalid product ID." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const quantity = body.quantity;

    if (
      typeof quantity !== "number" ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0
    ) {
      return NextResponse.json(
        { message: "Inventory quantity must be a positive integer." },
        { status: 400 },
      );
    }

    await connection.beginTransaction();

    const [products] = await connection.execute<ProductRow[]>(
      `
      SELECT
        p.product_ID,
        p.stock_quantity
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

    const currentStock = products[0].stock_quantity;

    if (
      !Number.isSafeInteger(currentStock) ||
      currentStock + quantity > 2147483647
    ) {
      await connection.rollback();

      return NextResponse.json(
        { message: "The resulting inventory exceeds the supported limit." },
        { status: 400 },
      );
    }

    await connection.execute<ResultSetHeader>(
      `
      UPDATE Product
      SET stock_quantity = stock_quantity + ?
      WHERE product_ID = ?
      `,
      [quantity, productId],
    );

    await connection.commit();

    return NextResponse.json({
      message: "Inventory added successfully.",
      previousStock: currentStock,
      addedQuantity: quantity,
      newStock: currentStock + quantity,
    });
  } catch (error) {
    await connection.rollback();

    console.error("Product inventory POST error:", error);

    return NextResponse.json(
      { message: "Failed to add inventory." },
      { status: 500 },
    );
  } finally {
    connection.release();
  }
}
