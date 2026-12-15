import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import type { RowDataPacket } from "mysql2";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

interface MembershipRow extends RowDataPacket {
  product_ID: string;
  product_name: string;
  price: number;
  stock_quantity: number;
  duration: number;
  is_active: number;
}

interface MembershipPurchaseRow extends RowDataPacket {
  product_ID: string;
  product_name: string;
  price: number;
  duration: number;
  purchased_at: string;
}

interface CurrentMembershipRow extends RowDataPacket {
  price: number;
}

// GET: Retrieve membership plans and purchase history.
export async function GET() {
  try {
    // 1. Retrieve only active membership plans.
    const [memberships] = await pool.execute<MembershipRow[]>(
      `
      SELECT
        p.product_ID,
        p.product_name,
        p.price,
        p.stock_quantity,
        m.duration,
        p.is_active
      FROM Product p
      INNER JOIN Membership m
        ON p.product_ID = m.product_ID
      WHERE p.is_active = 1
      ORDER BY p.price ASC
      `,
    );

    // 2. Retrieve the current session.
    const session = await getSession();

    // 3. Return only plans for unauthenticated visitors.
    if (!session || session.role !== "MEMBER") {
      return NextResponse.json(memberships);
    }

    // 4. Retrieve the member's complete membership purchase history.
    // Use TransactionItem.unit_price to preserve historical purchase prices.
    const [purchases] = await pool.execute<MembershipPurchaseRow[]>(
      `
      SELECT
        p.product_ID,
        p.product_name,
        ti.unit_price AS price,
        m.duration,
        DATE_FORMAT(t.created_at, '%Y-%m-%d %H:%i:%s') AS purchased_at
      FROM \`Transaction\` t
      INNER JOIN TransactionItem ti
        ON t.transaction_ID = ti.transaction_ID
      INNER JOIN Membership m
        ON ti.product_ID = m.product_ID
      INNER JOIN Product p
        ON m.product_ID = p.product_ID
      WHERE t.person_ID = ?
      ORDER BY t.created_at DESC
      `,
      [session.personId],
    );

    return NextResponse.json({
      memberships,
      purchases,
    });
  } catch (error: unknown) {
    console.error("Membership GET error:", error);

    return NextResponse.json(
      {
        message: "Unable to retrieve membership information.",
        details:
          process.env.NODE_ENV === "development" && error instanceof Error
            ? error.message
            : undefined,
      },
      { status: 500 },
    );
  }
}

// POST: Purchase or upgrade a membership.
export async function POST(request: NextRequest) {
  let connection: Awaited<ReturnType<typeof pool.getConnection>> | undefined;

  try {
    // 1. Verify the user's session.
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { message: "Please log in to upgrade your membership." },
        { status: 401 },
      );
    }

    if (session.role !== "MEMBER") {
      return NextResponse.json(
        { message: "Only members can purchase memberships." },
        { status: 403 },
      );
    }

    // 2. Validate the selected membership.
    const body = (await request.json()) as {
      product_ID?: unknown;
    };

    if (typeof body.product_ID !== "string" || !body.product_ID.trim()) {
      return NextResponse.json(
        { message: "Please select a valid membership plan." },
        { status: 400 },
      );
    }

    const productID = body.product_ID.trim();

    // 3. Start database transaction.
    connection = await pool.getConnection();

    await connection.beginTransaction();

    // 4. Lock the member record.
    // Prevents simultaneous purchases for the same member.
    const [members] = await connection.execute<RowDataPacket[]>(
      `
      SELECT person_ID
      FROM Member
      WHERE person_ID = ?
      FOR UPDATE
      `,
      [session.personId],
    );

    if (members.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Member account not found." },
        { status: 404 },
      );
    }

    // 5. Retrieve and lock the selected membership.
    const [products] = await connection.execute<MembershipRow[]>(
      `
      SELECT
        p.product_ID,
        p.product_name,
        p.price,
        p.stock_quantity,
        p.is_active,
        m.duration
      FROM Product p
      INNER JOIN Membership m
        ON p.product_ID = m.product_ID
      WHERE p.product_ID = ?
      FOR UPDATE
      `,
      [productID],
    );

    if (products.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "Selected membership does not exist." },
        { status: 404 },
      );
    }

    const membership = products[0];

    // 6. Check whether the membership is active.
    if (Number(membership.is_active) !== 1) {
      await connection.rollback();

      return NextResponse.json(
        {
          message: "This membership plan is no longer available for purchase.",
        },
        { status: 409 },
      );
    }

    // 7. Check membership stock.
    if (Number(membership.stock_quantity) <= 0) {
      await connection.rollback();

      return NextResponse.json(
        {
          message: "This membership is sold out. Please select another plan.",
        },
        { status: 409 },
      );
    }

    // 8. Find the highest-priced membership that has not expired.
    // Use the original transaction item price rather than the current
    // Product price, so historical tier calculations remain accurate.
    const [currentMemberships] = await connection.execute<
      CurrentMembershipRow[]
    >(
      `
      SELECT
        ti.unit_price AS price
      FROM \`Transaction\` t
      INNER JOIN TransactionItem ti
        ON t.transaction_ID = ti.transaction_ID
      INNER JOIN Membership m
        ON ti.product_ID = m.product_ID
      WHERE t.person_ID = ?
        AND DATE(
          DATE_ADD(t.created_at, INTERVAL m.duration MONTH)
        ) >= CURDATE()
      ORDER BY ti.unit_price DESC
      LIMIT 1
      `,
      [session.personId],
    );

    const currentMembership = currentMemberships[0] ?? null;

    // 9. Only allow purchases above the current membership tier.
    if (
      currentMembership &&
      Number(membership.price) <= Number(currentMembership.price)
    ) {
      await connection.rollback();

      return NextResponse.json(
        {
          message:
            "You can only upgrade to a membership with a higher price than your current tier.",
        },
        { status: 409 },
      );
    }

    // 10. Generate transaction ID.
    const transactionID = randomUUID();

    // 11. Create a completed transaction.
    await connection.execute(
      `
      INSERT INTO \`Transaction\` (
        transaction_ID,
        person_ID,
        amount_paid
      )
      VALUES (?, ?, ?)
      `,
      [transactionID, session.personId, membership.price],
    );

    // 12. Create transaction item.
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
      [transactionID, productID, membership.price],
    );

    // 13. Decrease membership stock.
    await connection.execute(
      `
      UPDATE Product
      SET stock_quantity = stock_quantity - 1
      WHERE product_ID = ?
      `,
      [productID],
    );

    // 14. Commit all database changes.
    await connection.commit();

    return NextResponse.json(
      {
        message: "Membership upgraded successfully!",
        transaction_ID: transactionID,
        membership: {
          product_ID: membership.product_ID,
          product_name: membership.product_name,
          price: Number(membership.price),
          duration: membership.duration,
        },
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Membership rollback error:", rollbackError);
      }
    }

    console.error("Membership POST error:", error);

    return NextResponse.json(
      {
        message: "Unable to upgrade membership. Please try again.",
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
