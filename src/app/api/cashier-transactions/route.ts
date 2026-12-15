import { NextRequest, NextResponse } from "next/server";
import { RowDataPacket, ResultSetHeader, PoolConnection } from "mysql2/promise";
import { randomUUID } from "crypto";
import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

interface ProductRow extends RowDataPacket {
  product_ID: string;
  product_name: string;
  price: number;
  stock_quantity: number;
}

interface MemberRow extends RowDataPacket {
  person_ID: string;
  full_name: string;
  email: string;
}

interface TransactionRow extends RowDataPacket {
  transaction_ID: string;
  person_ID: string;
  member_name: string;
  amount_paid: number;
  created_at: Date;
}

interface TransactionItemRow extends RowDataPacket {
  transaction_ID: string;
  product_ID: string;
  product_name: string;
  quantity: number;
  unit_price: number;
}

interface TransactionInput {
  productId: string;
  quantity: number;
}

interface TransactionBody {
  memberId: string;
  items: TransactionInput[];
}

// GET: Retrieve products, members, and transaction history
export async function GET() {
  try {
    const session = await getSession();

    if (!session || session.role !== "CASHIER") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const [products] = await pool.execute<ProductRow[]>(`
  SELECT
    p.product_ID,
    p.product_name,
    p.price,
    p.stock_quantity
  FROM Product p
  WHERE p.is_active = 1
    AND NOT EXISTS (
      SELECT 1
      FROM Membership m
      WHERE m.product_ID = p.product_ID
    )
  ORDER BY p.product_name ASC
`);

    const [members] = await pool.execute<MemberRow[]>(`
      SELECT
        p.person_ID,
        p.full_name,
        p.email
      FROM Person p
      INNER JOIN Member m
        ON m.person_ID = p.person_ID
      WHERE p.is_active = 1
      ORDER BY p.full_name ASC
    `);

    const [transactions] = await pool.execute<TransactionRow[]>(`
      SELECT
        t.transaction_ID,
        t.person_ID,
        p.full_name AS member_name,
        t.amount_paid,
        t.created_at
      FROM \`Transaction\` t
      INNER JOIN Member m
        ON m.person_ID = t.person_ID
      INNER JOIN Person p
        ON p.person_ID = m.person_ID
      ORDER BY t.created_at DESC
      LIMIT 50
    `);

    let items: TransactionItemRow[] = [];

    if (transactions.length > 0) {
      const transactionIds = transactions.map(
        (transaction) => transaction.transaction_ID,
      );

      const placeholders = transactionIds.map(() => "?").join(",");

      const [transactionItems] = await pool.execute<TransactionItemRow[]>(
        `
          SELECT
            ti.transaction_ID,
            ti.product_ID,
            pr.product_name,
            ti.quantity,
            ti.unit_price
          FROM TransactionItem ti
          INNER JOIN Product pr
            ON pr.product_ID = ti.product_ID
          WHERE ti.transaction_ID IN (${placeholders})
        `,
        transactionIds,
      );

      items = transactionItems;
    }

    const formattedTransactions = transactions.map((transaction) => ({
      ...transaction,
      items: items.filter(
        (item) => item.transaction_ID === transaction.transaction_ID,
      ),
    }));

    return NextResponse.json({
      products,
      members,
      transactions: formattedTransactions,
    });
  } catch (error) {
    console.error("Cashier transactions GET error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve transaction data." },
      { status: 500 },
    );
  }
}

// POST: Complete a transaction
export async function POST(request: NextRequest) {
  let connection: PoolConnection | undefined;

  try {
    const session = await getSession();

    if (!session || session.role !== "CASHIER") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const body = (await request.json()) as TransactionBody;

    const memberId = body.memberId;
    const inputItems = body.items;

    if (!memberId || !Array.isArray(inputItems) || inputItems.length === 0) {
      return NextResponse.json(
        { message: "Please select a member and add products." },
        { status: 400 },
      );
    }

    // Validate and combine duplicate products
    const quantities = new Map<string, number>();

    for (const item of inputItems) {
      if (
        !item.productId ||
        !Number.isInteger(item.quantity) ||
        item.quantity <= 0
      ) {
        return NextResponse.json(
          { message: "Invalid product or quantity." },
          { status: 400 },
        );
      }

      quantities.set(
        item.productId,
        (quantities.get(item.productId) ?? 0) + item.quantity,
      );
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Check that the selected member exists and is active
    const [memberRows] = await connection.execute<MemberRow[]>(
      `
        SELECT p.person_ID, p.full_name, p.email
        FROM Person p
        INNER JOIN Member m
          ON m.person_ID = p.person_ID
        WHERE p.person_ID = ?
          AND p.is_active = 1
        FOR UPDATE
      `,
      [memberId],
    );

    if (memberRows.length === 0) {
      await connection.rollback();

      return NextResponse.json(
        { message: "The selected member does not exist or is inactive." },
        { status: 400 },
      );
    }

    // Lock the selected products to prevent simultaneous stock deductions
    const productIds = Array.from(quantities.keys());
    const placeholders = productIds.map(() => "?").join(",");

    const [productRows] = await connection.execute<ProductRow[]>(
      `
    SELECT
      p.product_ID,
      p.product_name,
      p.price,
      p.stock_quantity
    FROM Product p
    WHERE p.product_ID IN (${placeholders})
      AND p.is_active = 1
      AND NOT EXISTS (
        SELECT 1
        FROM Membership m
        WHERE m.product_ID = p.product_ID
      )
    FOR UPDATE
  `,
      productIds,
    );

    if (productRows.length !== productIds.length) {
      await connection.rollback();

      return NextResponse.json(
        { message: "One or more products are unavailable." },
        { status: 400 },
      );
    }

    // Calculate total and validate stock
    let totalCents = 0;

    for (const product of productRows) {
      const quantity = quantities.get(product.product_ID)!;

      if (product.stock_quantity < quantity) {
        await connection.rollback();

        return NextResponse.json(
          {
            message: `Insufficient stock for ${product.product_name}. Available stock: ${product.stock_quantity}.`,
          },
          { status: 400 },
        );
      }

      const priceCents = Math.round(Number(product.price) * 100);

      totalCents += priceCents * quantity;
    }

    const amountPaid = totalCents / 100;
    const transactionId = randomUUID();

    // Create the transaction record
    await connection.execute<ResultSetHeader>(
      `
        INSERT INTO \`Transaction\`
          (transaction_ID, person_ID, amount_paid)
        VALUES (?, ?, ?)
      `,
      [transactionId, memberId, amountPaid],
    );

    // Insert transaction items and deduct stock
    for (const product of productRows) {
      const quantity = quantities.get(product.product_ID)!;

      await connection.execute<ResultSetHeader>(
        `
          INSERT INTO TransactionItem
            (transaction_ID, product_ID, quantity, unit_price)
          VALUES (?, ?, ?, ?)
        `,
        [transactionId, product.product_ID, quantity, product.price],
      );

      await connection.execute<ResultSetHeader>(
        `
          UPDATE Product
          SET stock_quantity = stock_quantity - ?
          WHERE product_ID = ?
        `,
        [quantity, product.product_ID],
      );
    }

    await connection.commit();

    return NextResponse.json(
      {
        message: "Transaction completed successfully.",
        transactionId,
        amountPaid,
      },
      { status: 201 },
    );
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("Cashier transaction POST error:", error);

    return NextResponse.json(
      { message: "Failed to complete transaction." },
      { status: 500 },
    );
  } finally {
    connection?.release();
  }
}
