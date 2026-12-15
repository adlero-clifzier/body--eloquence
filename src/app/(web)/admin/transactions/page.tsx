"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

interface TransactionItem {
  product_ID: string;
  product_name: string;
  quantity: number;
  unit_price: string | number;
  subtotal: number;
}

interface Transaction {
  transaction_ID: string;
  person_ID: string;
  member_name: string;
  amount_paid: number;
  created_at: string;
  items: TransactionItem[];
}

const COLORS = {
  title: "#3D0066",
  purple: "#510087",
  background: "#F7F5F9",
  border: "#E9E1EF",
};

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(date: string) {
  if (!date) return "-";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;

  return parsed.toLocaleString("en-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selectedTransaction, setSelectedTransaction] =
    useState<Transaction | null>(null);

  const fetchTransactions = useCallback(async () => {
    try {
      const response = await fetch("/api/admin-transactions", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to retrieve transactions.");
      }

      setTransactions(data.transactions ?? []);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while retrieving transactions.",
      );
    }
  }, []);

  // Initial fetch: asynchronous callbacks keep state updates out of
  // the synchronous execution path of the effect.
  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/admin-transactions", {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || "Failed to retrieve transactions.");
        }
        return data;
      })
      .then((data) => {
        setTransactions(data.transactions ?? []);
        setError("");
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong while retrieving transactions.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchTransactions();
    } finally {
      setRefreshing(false);
    }
  };

  const filteredTransactions = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return transactions;

    return transactions.filter((transaction) => {
      const matchesMember = transaction.member_name
        ?.toLowerCase()
        .includes(keyword);
      const matchesTransactionId = transaction.transaction_ID
        .toLowerCase()
        .includes(keyword);
      const matchesProduct = transaction.items.some((item) =>
        item.product_name.toLowerCase().includes(keyword),
      );

      return matchesMember || matchesTransactionId || matchesProduct;
    });
  }, [transactions, search]);

  const totalRevenue = useMemo(
    () =>
      transactions.reduce(
        (total, transaction) => total + Number(transaction.amount_paid),
        0,
      ),
    [transactions],
  );

  const totalItems = useMemo(
    () =>
      transactions.reduce(
        (total, transaction) =>
          total +
          transaction.items.reduce(
            (itemTotal, item) => itemTotal + Number(item.quantity),
            0,
          ),
        0,
      ),
    [transactions],
  );

  const averageTransaction =
    transactions.length > 0 ? totalRevenue / transactions.length : 0;

  return (
    <main
      className="min-h-screen p-5 md:p-8"
      style={{ backgroundColor: COLORS.background }}
    >
      <div className="mx-auto max-w-7xl space-y-7">
        <div>
          <p
            className="mb-2 text-xs font-bold tracking-[0.18em]"
            style={{ color: COLORS.purple }}
          >
            ADMINISTRATION
          </p>
          <h1
            className="text-2xl font-bold md:text-3xl"
            style={{ color: COLORS.title }}
          >
            Transactions
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Monitor member purchases and review transaction details.
          </p>
        </div>

        {error && (
          <div
            className="flex items-start justify-between gap-3 rounded-xl border p-4 text-sm"
            style={{
              borderColor: "#F3CACA",
              backgroundColor: "#FFF1F1",
              color: "#B42318",
            }}
          >
            <span>{error}</span>
            <button
              onClick={() => setError("")}
              className="font-bold"
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div
            className="rounded-2xl border bg-white p-5 shadow-sm"
            style={{ borderColor: COLORS.border }}
          >
            <p className="text-xs font-medium text-gray-500">
              Total Transactions
            </p>
            <p
              className="mt-2 text-2xl font-bold"
              style={{ color: COLORS.purple }}
            >
              {loading ? "—" : transactions.length}
            </p>
          </div>

          <div
            className="rounded-2xl border bg-white p-5 shadow-sm"
            style={{ borderColor: COLORS.border }}
          >
            <p className="text-xs font-medium text-gray-500">
              Total Recorded Revenue
            </p>
            <p className="mt-2 text-2xl font-bold" style={{ color: "#247A42" }}>
              {loading ? "—" : formatCurrency(totalRevenue)}
            </p>
          </div>

          <div
            className="rounded-2xl border bg-white p-5 shadow-sm"
            style={{ borderColor: COLORS.border }}
          >
            <p className="text-xs font-medium text-gray-500">
              Average Transaction
            </p>
            <p
              className="mt-2 text-2xl font-bold"
              style={{ color: COLORS.title }}
            >
              {loading ? "—" : formatCurrency(averageTransaction)}
            </p>
          </div>
        </div>

        <section
          className="overflow-hidden rounded-2xl border bg-white shadow-sm"
          style={{ borderColor: COLORS.border }}
        >
          <div
            className="flex flex-col justify-between gap-4 border-b p-5 md:flex-row md:items-center"
            style={{ borderColor: COLORS.border }}
          >
            <div>
              <h2 className="text-lg font-bold" style={{ color: COLORS.title }}>
                Transaction Directory
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                View all recorded member purchases.
              </p>
            </div>

            <button
              onClick={handleRefresh}
              disabled={refreshing || loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition hover:bg-purple-50 disabled:cursor-not-allowed disabled:opacity-50"
              style={{ borderColor: COLORS.border, color: COLORS.purple }}
            >
              <span className={refreshing ? "animate-spin" : ""}>↻</span>
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          <div className="border-b p-5" style={{ borderColor: COLORS.border }}>
            <div className="relative w-full lg:max-w-md">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                ⌕
              </span>
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search member, transaction ID, product..."
                className="w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-purple-500 focus:ring-2 focus:ring-purple-100"
                style={{ borderColor: COLORS.border }}
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead style={{ backgroundColor: "#FBF9FC" }}>
                <tr
                  className="border-b text-xs uppercase tracking-wide text-gray-500"
                  style={{ borderColor: COLORS.border }}
                >
                  <th className="px-5 py-4 font-semibold">Transaction ID</th>
                  <th className="px-5 py-4 font-semibold">Member</th>
                  <th className="px-5 py-4 font-semibold">Items</th>
                  <th className="px-5 py-4 font-semibold">Amount Paid</th>
                  <th className="px-5 py-4 font-semibold">Date</th>
                  <th className="px-5 py-4 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-16 text-center text-gray-400"
                    >
                      Loading transactions...
                    </td>
                  </tr>
                ) : filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-16 text-center">
                      <div className="text-3xl">🧾</div>
                      <p className="mt-3 font-semibold text-gray-700">
                        No transactions found
                      </p>
                      <p className="mt-1 text-xs text-gray-400">
                        Try changing your search.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((transaction) => (
                    <tr
                      key={transaction.transaction_ID}
                      className="border-b transition hover:bg-purple-50/40"
                      style={{ borderColor: "#F0EBF3" }}
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-800">
                          {transaction.transaction_ID.slice(0, 8)}...
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          {transaction.transaction_ID}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-800">
                          {transaction.member_name}
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          {transaction.person_ID}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-700">
                          {transaction.items.length} product
                          {transaction.items.length === 1 ? "" : "s"}
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          {transaction.items.reduce(
                            (total, item) => total + Number(item.quantity),
                            0,
                          )}{" "}
                          total units
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="font-bold text-gray-800">
                          {formatCurrency(Number(transaction.amount_paid))}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {formatDate(transaction.created_at)}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <button
                          onClick={() => setSelectedTransaction(transaction)}
                          className="rounded-lg px-3 py-2 text-xs font-semibold transition hover:bg-purple-100"
                          style={{
                            backgroundColor: "#F4ECF9",
                            color: COLORS.purple,
                          }}
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {!loading && (
            <div
              className="flex flex-col justify-between gap-2 border-t px-5 py-4 text-xs text-gray-500 sm:flex-row sm:items-center"
              style={{ borderColor: COLORS.border }}
            >
              <span>
                Showing {filteredTransactions.length} of {transactions.length}{" "}
                transactions
              </span>
              <span>{totalItems} total units purchased</span>
            </div>
          )}
        </section>
      </div>

      {selectedTransaction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSelectedTransaction(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div
              className="flex items-center justify-between border-b p-5"
              style={{ borderColor: COLORS.border }}
            >
              <div>
                <p
                  className="text-xs font-bold tracking-wide"
                  style={{ color: COLORS.purple }}
                >
                  TRANSACTION DETAILS
                </p>
                <h2
                  className="mt-1 text-xl font-bold"
                  style={{ color: COLORS.title }}
                >
                  Purchase Summary
                </h2>
              </div>
              <button
                onClick={() => setSelectedTransaction(null)}
                className="rounded-lg px-3 py-2 text-xl text-gray-400 hover:bg-gray-100"
                aria-label="Close transaction details"
              >
                ×
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-gray-400">Transaction ID</p>
                  <p className="mt-1 break-all text-sm font-semibold text-gray-800">
                    {selectedTransaction.transaction_ID}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Transaction Date</p>
                  <p className="mt-1 text-sm font-semibold text-gray-800">
                    {formatDate(selectedTransaction.created_at)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Member</p>
                  <p className="mt-1 text-sm font-semibold text-gray-800">
                    {selectedTransaction.member_name}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Member ID</p>
                  <p className="mt-1 break-all text-sm font-semibold text-gray-800">
                    {selectedTransaction.person_ID}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="mb-3 font-bold" style={{ color: COLORS.title }}>
                  Purchased Items
                </h3>
                <div
                  className="overflow-hidden rounded-xl border"
                  style={{ borderColor: COLORS.border }}
                >
                  <table className="w-full text-left text-sm">
                    <thead style={{ backgroundColor: "#FBF9FC" }}>
                      <tr className="text-xs text-gray-500">
                        <th className="px-4 py-3 font-semibold">Product</th>
                        <th className="px-4 py-3 text-center font-semibold">
                          Qty
                        </th>
                        <th className="px-4 py-3 text-right font-semibold">
                          Unit Price
                        </th>
                        <th className="px-4 py-3 text-right font-semibold">
                          Subtotal
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedTransaction.items.map((item) => (
                        <tr
                          key={item.product_ID}
                          className="border-t"
                          style={{ borderColor: COLORS.border }}
                        >
                          <td className="px-4 py-3 font-medium text-gray-700">
                            {item.product_name}
                          </td>
                          <td className="px-4 py-3 text-center text-gray-600">
                            {item.quantity}
                          </td>
                          <td className="px-4 py-3 text-right text-gray-600">
                            {formatCurrency(Number(item.unit_price))}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-gray-800">
                            {formatCurrency(item.subtotal)}
                          </td>
                        </tr>
                      ))}
                      {selectedTransaction.items.length === 0 && (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-4 py-8 text-center text-gray-400"
                          >
                            No purchased items found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div
                className="flex items-center justify-between rounded-xl p-4"
                style={{ backgroundColor: "#F4ECF9" }}
              >
                <span className="font-semibold text-gray-700">
                  Total Amount Paid
                </span>
                <span
                  className="text-xl font-bold"
                  style={{ color: COLORS.purple }}
                >
                  {formatCurrency(Number(selectedTransaction.amount_paid))}
                </span>
              </div>
            </div>

            <div
              className="flex justify-end border-t p-5"
              style={{ borderColor: COLORS.border }}
            >
              <button
                onClick={() => setSelectedTransaction(null)}
                className="rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
                style={{ backgroundColor: COLORS.purple }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
