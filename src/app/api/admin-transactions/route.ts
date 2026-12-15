import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";

import pool from "@/lib/db";
import { getSession } from "@/lib/auth";

interface TransactionRow extends RowDataPacket {
  transaction_ID: string;
  person_ID: string;
  member_name: string;
  amount_paid: string;
  created_at: string;
}

interface TransactionItemRow extends RowDataPacket {
  transaction_ID: string;
  product_ID: string;
  product_name: string;
  quantity: number;
  unit_price: string;
}

export async function GET() {
  try {
    const session = await getSession();

    if (!session || session.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    // Retrieve all transactions and their members.
    const [transactions] = await pool.execute<TransactionRow[]>(
      `
        SELECT
          t.transaction_ID,
          t.person_ID,
          p.full_name AS member_name,
          t.amount_paid,
          t.created_at

        FROM \`Transaction\` t

        INNER JOIN Member m
          ON t.person_ID = m.person_ID

        INNER JOIN Person p
          ON m.person_ID = p.person_ID

        ORDER BY t.created_at DESC
      `,
    );

    // Retrieve all purchased items.
    const [items] = await pool.execute<TransactionItemRow[]>(
      `
        SELECT
          ti.transaction_ID,
          ti.product_ID,
          pr.product_name,
          ti.quantity,
          ti.unit_price

        FROM TransactionItem ti

        INNER JOIN Product pr
          ON ti.product_ID = pr.product_ID

        ORDER BY pr.product_name ASC
      `,
    );

    // Group purchased items under their respective transactions.
    const itemsByTransaction = new Map<
      string,
      {
        product_ID: string;
        product_name: string;
        quantity: number;
        unit_price: string;
        subtotal: number;
      }[]
    >();

    for (const item of items) {
      const transactionItems =
        itemsByTransaction.get(item.transaction_ID) ?? [];

      transactionItems.push({
        product_ID: item.product_ID,
        product_name: item.product_name,
        quantity: item.quantity,
        unit_price: item.unit_price,
        subtotal: Number(item.unit_price) * Number(item.quantity),
      });

      itemsByTransaction.set(item.transaction_ID, transactionItems);
    }

    const result = transactions.map((transaction) => ({
      ...transaction,
      amount_paid: Number(transaction.amount_paid),
      items: itemsByTransaction.get(transaction.transaction_ID) ?? [],
    }));

    return NextResponse.json({
      transactions: result,
    });
  } catch (error) {
    console.error("GET /api/admin-transactions error:", error);

    return NextResponse.json(
      { message: "Failed to retrieve transactions." },
      { status: 500 },
    );
  }
}
