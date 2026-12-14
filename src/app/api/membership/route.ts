import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import pool from "@/lib/db";

interface MembershipRow extends RowDataPacket {
  product_ID: string;
  product_name: string;
  price: number;
  stock_quantity: number;
  duration: number;
}

export async function GET() {
  try {
    const [memberships] = await pool.execute<MembershipRow[]>(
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
      ORDER BY p.price ASC
      `,
    );

    return NextResponse.json(memberships);
  } catch (error: unknown) {
    console.error("Membership API error:", error);

    return NextResponse.json(
      {
        message: "Unable to retrieve membership plans.",
        details:
          process.env.NODE_ENV === "development" && error instanceof Error
            ? error.message
            : undefined,
      },
      { status: 500 },
    );
  }
}
