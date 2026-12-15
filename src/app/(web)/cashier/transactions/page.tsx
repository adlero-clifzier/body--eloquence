"use client";

import { Fragment, useEffect, useMemo, useState } from "react";

interface Product {
  product_ID: string;
  product_name: string;
  price: number;
  stock_quantity: number;
}

interface Member {
  person_ID: string;
  full_name: string;
  email: string;
}

interface TransactionItem {
  transaction_ID: string;
  product_ID: string;
  product_name: string;
  quantity: number;
  unit_price: number;
}

interface Transaction {
  transaction_ID: string;
  person_ID: string;
  member_name: string;
  amount_paid: number;
  created_at: string;
  items: TransactionItem[];
}

interface CartItem {
  product: Product;
  quantity: number;
}

interface ApiData {
  products: Product[];
  members: Member[];
  transactions: Transaction[];
}

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);

const formatDate = (date: string) =>
  new Date(date).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });

export default function CashierTransactionsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedMember, setSelectedMember] = useState("");

  const [productSearch, setProductSearch] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [historySearch, setHistorySearch] = useState("");

  const [activeTab, setActiveTab] = useState<"NEW" | "HISTORY">("NEW");
  const [expandedTransaction, setExpandedTransaction] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Initial fetch
  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/cashier-transactions", {
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load data.");
        }

        return data as ApiData;
      })
      .then((data) => {
        setProducts(data.products);
        setMembers(data.members);
        setTransactions(data.transactions);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;

        setError(err instanceof Error ? err.message : "Failed to load data.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  // Refresh data
  async function refreshData() {
    setRefreshing(true);

    try {
      const response = await fetch("/api/cashier-transactions");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to refresh data.");
      }

      setProducts(data.products);
      setMembers(data.members);
      setTransactions(data.transactions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to refresh data.");
    } finally {
      setRefreshing(false);
    }
  }

  // Search products
  const filteredProducts = useMemo(
    () =>
      products.filter((product) =>
        product.product_name
          .toLowerCase()
          .includes(productSearch.toLowerCase()),
      ),
    [products, productSearch],
  );

  // Search members
  const filteredMembers = useMemo(
    () =>
      members.filter(
        (member) =>
          member.full_name.toLowerCase().includes(memberSearch.toLowerCase()) ||
          member.email.toLowerCase().includes(memberSearch.toLowerCase()),
      ),
    [members, memberSearch],
  );

  // Search transaction history
  const filteredTransactions = useMemo(() => {
    const search = historySearch.toLowerCase();

    return transactions.filter(
      (transaction) =>
        transaction.member_name.toLowerCase().includes(search) ||
        transaction.transaction_ID.toLowerCase().includes(search) ||
        transaction.items.some((item) =>
          item.product_name.toLowerCase().includes(search),
        ),
    );
  }, [transactions, historySearch]);

  // Cart calculations
  const total = cart.reduce(
    (sum, item) => sum + Number(item.product.price) * item.quantity,
    0,
  );

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  // Add product
  function addToCart(product: Product) {
    setError("");
    setSuccess("");

    const existing = cart.find(
      (item) => item.product.product_ID === product.product_ID,
    );

    if (product.stock_quantity <= 0) {
      setError(`${product.product_name} is out of stock.`);
      return;
    }

    if (existing && existing.quantity >= product.stock_quantity) {
      setError(`Only ${product.stock_quantity} units are available.`);
      return;
    }

    setCart((previous) => {
      if (existing) {
        return previous.map((item) =>
          item.product.product_ID === product.product_ID
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }

      return [...previous, { product, quantity: 1 }];
    });
  }

  // Change quantity
  function changeQuantity(productId: string, amount: number) {
    const item = cart.find(
      (cartItem) => cartItem.product.product_ID === productId,
    );

    if (!item) return;

    const newQuantity = item.quantity + amount;

    if (newQuantity > item.product.stock_quantity) {
      setError(`Only ${item.product.stock_quantity} units are available.`);
      return;
    }

    setError("");

    setCart((previous) =>
      previous
        .map((cartItem) =>
          cartItem.product.product_ID === productId
            ? { ...cartItem, quantity: newQuantity }
            : cartItem,
        )
        .filter((cartItem) => cartItem.quantity > 0),
    );
  }

  // Remove product
  function removeFromCart(productId: string) {
    setCart((previous) =>
      previous.filter((item) => item.product.product_ID !== productId),
    );
  }

  // Complete transaction
  async function completeTransaction() {
    setError("");
    setSuccess("");

    if (!selectedMember) {
      setError("Please select a member.");
      return;
    }

    if (cart.length === 0) {
      setError("Please add at least one product.");
      return;
    }

    if (
      !window.confirm(`Complete this transaction for ${formatCurrency(total)}?`)
    ) {
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/cashier-transactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          memberId: selectedMember,
          items: cart.map((item) => ({
            productId: item.product.product_ID,
            quantity: item.quantity,
          })),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Transaction failed.");
      }

      setSuccess(
        `Transaction completed successfully! Total: ${formatCurrency(data.amountPaid)}`,
      );

      setCart([]);
      setSelectedMember("");
      setMemberSearch("");
      setProductSearch("");
      setActiveTab("HISTORY");

      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Transaction failed.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-purple-100 border-t-[#510087]" />
          <p className="mt-4 text-sm font-medium text-gray-500">
            Loading transaction data...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen space-y-7 p-5 sm:p-8 lg:p-10">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-purple-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#510087]">
              Cashier Portal
            </span>
          </div>

          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#3D0066] sm:text-4xl">
            Transactions
          </h1>

          <p className="mt-2 text-sm text-gray-500 sm:text-base">
            Manage purchases, process payments, and review transaction records.
          </p>
        </div>

        <div className="flex gap-3">
          <div className="rounded-xl border border-purple-100 bg-white px-5 py-3 shadow-sm">
            <p className="text-xs font-medium text-gray-500">
              Products Available
            </p>
            <p className="mt-1 text-2xl font-bold text-[#510087]">
              {products.length}
            </p>
          </div>

          <div className="rounded-xl border border-purple-100 bg-white px-5 py-3 shadow-sm">
            <p className="text-xs font-medium text-gray-500">Transactions</p>
            <p className="mt-1 text-2xl font-bold text-[#510087]">
              {transactions.length}
            </p>
          </div>
        </div>
      </div>

      {/* ALERTS */}
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
          <span>{error}</span>
          <button
            onClick={() => setError("")}
            className="font-bold hover:text-red-900"
          >
            ✕
          </button>
        </div>
      )}

      {success && (
        <div className="flex items-center justify-between rounded-xl border border-green-200 bg-green-50 px-5 py-4 text-sm text-green-700">
          <span>{success}</span>
          <button
            onClick={() => setSuccess("")}
            className="font-bold hover:text-green-900"
          >
            ✕
          </button>
        </div>
      )}

      {/* NAVIGATION */}
      <div className="flex gap-2 border-b border-gray-200">
        <button
          onClick={() => setActiveTab("NEW")}
          className={`relative px-5 py-4 text-sm font-semibold transition ${
            activeTab === "NEW"
              ? "text-[#510087]"
              : "text-gray-500 hover:text-[#510087]"
          }`}
        >
          New Transaction
          {activeTab === "NEW" && (
            <span className="absolute bottom-0 left-0 h-[3px] w-full rounded-t-full bg-[#510087]" />
          )}
        </button>

        <button
          onClick={() => setActiveTab("HISTORY")}
          className={`relative px-5 py-4 text-sm font-semibold transition ${
            activeTab === "HISTORY"
              ? "text-[#510087]"
              : "text-gray-500 hover:text-[#510087]"
          }`}
        >
          Transaction History
          {activeTab === "HISTORY" && (
            <span className="absolute bottom-0 left-0 h-[3px] w-full rounded-t-full bg-[#510087]" />
          )}
        </button>
      </div>

      {/* NEW TRANSACTION */}
      {activeTab === "NEW" && (
        <div className="grid grid-cols-1 items-start gap-7 2xl:grid-cols-[minmax(0,1.7fr)_minmax(380px,0.85fr)]">
          {/* PRODUCT CATALOGUE */}
          <section className="min-w-0 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-[#3D0066]">
                  Product Catalogue
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Select products to add to the shopping cart.
                </p>
              </div>

              <span className="rounded-full bg-purple-100 px-3 py-1.5 text-xs font-bold text-[#510087]">
                {filteredProducts.length} products
              </span>
            </div>

            {/* SEARCH */}
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg text-gray-400">
                ⌕
              </span>

              <input
                type="text"
                placeholder="Search products by name..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="w-full rounded-xl border border-gray-200 bg-white py-3.5 pl-11 pr-4 text-sm text-gray-800 shadow-sm outline-none transition placeholder:text-gray-400 focus:border-[#510087] focus:ring-2 focus:ring-purple-100"
              />
            </div>

            {/* PRODUCTS */}
            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center">
                <div className="text-4xl">📦</div>
                <h3 className="mt-4 font-bold text-gray-700">
                  No products found
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  Try searching with a different product name.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {filteredProducts.map((product) => {
                  const inCart = cart.find(
                    (item) => item.product.product_ID === product.product_ID,
                  );

                  const unavailable = product.stock_quantity <= 0;

                  return (
                    <div
                      key={product.product_ID}
                      className="group flex min-h-[205px] flex-col justify-between rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-purple-200 hover:shadow-lg"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-50 text-xl text-[#510087]">
                            ◈
                          </div>

                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              unavailable
                                ? "bg-red-50 text-red-600"
                                : product.stock_quantity <= 5
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-green-50 text-green-700"
                            }`}
                          >
                            {unavailable
                              ? "Out of stock"
                              : product.stock_quantity <= 5
                                ? "Low stock"
                                : "In stock"}
                          </span>
                        </div>

                        <h3 className="mt-4 line-clamp-2 min-h-12 text-base font-bold leading-6 text-gray-800">
                          {product.product_name}
                        </h3>

                        <p className="mt-2 text-xl font-extrabold text-[#510087]">
                          {formatCurrency(Number(product.price))}
                        </p>

                        <p className="mt-1 text-xs text-gray-400">
                          {product.stock_quantity} units available
                        </p>
                      </div>

                      <button
                        onClick={() => addToCart(product)}
                        disabled={unavailable}
                        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#510087] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#3D0066] disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400"
                      >
                        <span>+</span>
                        {inCart
                          ? `Add another (${inCart.quantity})`
                          : "Add to cart"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* CHECKOUT PANEL */}
          <aside className="min-w-0 2xl:sticky 2xl:top-6">
            <div className="overflow-visible rounded-2xl border border-gray-200 bg-white shadow-sm">
              {/* CART HEADER */}
              <div className="flex items-center justify-between rounded-t-2xl border-b border-gray-100 bg-[#3D0066] px-6 py-5">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    Current Order
                  </h2>
                  <p className="mt-1 text-xs text-purple-200">
                    Review your items before checkout.
                  </p>
                </div>

                <div className="flex h-11 min-w-11 items-center justify-center rounded-full bg-[#FDC500] px-3 text-sm font-extrabold text-[#3D0066]">
                  {totalItems}
                </div>
              </div>

              <div className="space-y-6 p-6">
                {/* MEMBER */}
                <div className="space-y-2">
                  <label className="text-sm font-bold text-gray-700">
                    Customer / Member
                  </label>

                  <input
                    type="text"
                    placeholder="Search by name or email..."
                    value={memberSearch}
                    onChange={(e) => {
                      setMemberSearch(e.target.value);
                      setSelectedMember("");
                    }}
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm outline-none transition focus:border-[#510087] focus:bg-white focus:ring-2 focus:ring-purple-100"
                  />

                  {memberSearch && !selectedMember && (
                    <div className="max-h-48 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
                      {filteredMembers.length === 0 ? (
                        <p className="p-4 text-sm text-gray-500">
                          No matching members.
                        </p>
                      ) : (
                        filteredMembers.map((member) => (
                          <button
                            key={member.person_ID}
                            onClick={() => {
                              setSelectedMember(member.person_ID);
                              setMemberSearch(member.full_name);
                            }}
                            className="flex w-full flex-col border-b border-gray-100 px-4 py-3 text-left transition last:border-0 hover:bg-purple-50"
                          >
                            <span className="text-sm font-semibold text-gray-800">
                              {member.full_name}
                            </span>
                            <span className="mt-0.5 text-xs text-gray-400">
                              {member.email}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  {selectedMember && (
                    <div className="flex items-center justify-between rounded-xl border border-purple-100 bg-purple-50 p-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wide text-purple-500">
                          Selected member
                        </p>
                        <p className="mt-1 text-sm font-bold text-[#3D0066]">
                          {
                            members.find(
                              (member) => member.person_ID === selectedMember,
                            )?.full_name
                          }
                        </p>
                      </div>

                      <button
                        onClick={() => {
                          setSelectedMember("");
                          setMemberSearch("");
                        }}
                        className="rounded-lg px-3 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-50"
                      >
                        Change
                      </button>
                    </div>
                  )}
                </div>

                {/* ORDER ITEMS */}
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-gray-700">
                      Order Items
                    </h3>
                    <span className="text-xs text-gray-400">
                      {cart.length} products
                    </span>
                  </div>

                  {cart.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-9 text-center">
                      <div className="text-3xl text-gray-300">🛒</div>
                      <p className="mt-3 text-sm font-semibold text-gray-600">
                        Your cart is empty
                      </p>
                      <p className="mt-1 text-xs text-gray-400">
                        Select products from the catalogue.
                      </p>
                    </div>
                  ) : (
                    <div className="max-h-[400px] space-y-4 overflow-y-auto pr-1">
                      {cart.map((item) => (
                        <div
                          key={item.product.product_ID}
                          className="border-b border-gray-100 pb-4 last:border-0"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-gray-800">
                                {item.product.product_name}
                              </p>
                              <p className="mt-1 text-xs text-gray-400">
                                {formatCurrency(Number(item.product.price))} per
                                unit
                              </p>
                            </div>

                            <button
                              onClick={() =>
                                removeFromCart(item.product.product_ID)
                              }
                              className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-red-500 transition hover:bg-red-50"
                            >
                              Remove
                            </button>
                          </div>

                          <div className="mt-3 flex items-center justify-between">
                            <div className="flex items-center rounded-lg border border-gray-200">
                              <button
                                onClick={() =>
                                  changeQuantity(item.product.product_ID, -1)
                                }
                                className="flex h-8 w-9 items-center justify-center rounded-l-lg text-gray-600 transition hover:bg-gray-100"
                              >
                                −
                              </button>

                              <span className="min-w-9 text-center text-sm font-bold text-gray-800">
                                {item.quantity}
                              </span>

                              <button
                                onClick={() =>
                                  changeQuantity(item.product.product_ID, 1)
                                }
                                disabled={
                                  item.quantity >= item.product.stock_quantity
                                }
                                className="flex h-8 w-9 items-center justify-center rounded-r-lg text-gray-600 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30"
                              >
                                +
                              </button>
                            </div>

                            <p className="text-sm font-bold text-[#510087]">
                              {formatCurrency(
                                Number(item.product.price) * item.quantity,
                              )}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* TOTAL */}
                <div className="space-y-3 border-t border-dashed border-gray-200 pt-5">
                  <div className="flex justify-between text-sm text-gray-500">
                    <span>Total items</span>
                    <span className="font-semibold text-gray-700">
                      {totalItems}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-base font-bold text-gray-800">
                      Total Amount
                    </span>
                    <span className="text-2xl font-extrabold text-[#3D0066]">
                      {formatCurrency(total)}
                    </span>
                  </div>
                </div>

                {/* CHECKOUT */}
                <button
                  onClick={completeTransaction}
                  disabled={submitting || cart.length === 0 || !selectedMember}
                  className="w-full rounded-xl bg-[#FDC500] px-5 py-4 text-sm font-extrabold text-[#3D0066] shadow-sm transition hover:bg-[#FFD500] hover:shadow-md disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400"
                >
                  {submitting
                    ? "Processing transaction..."
                    : "Complete Transaction →"}
                </button>

                <button
                  onClick={() => {
                    setCart([]);
                    setError("");
                    setSuccess("");
                  }}
                  disabled={cart.length === 0 || submitting}
                  className="w-full rounded-xl border border-gray-200 bg-white px-5 py-3 text-sm font-semibold text-gray-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Clear Cart
                </button>

                <p className="text-center text-[11px] leading-relaxed text-gray-400">
                  Please verify the selected member and order items before
                  completing the transaction.
                </p>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* TRANSACTION HISTORY */}
      {activeTab === "HISTORY" && (
        <section className="space-y-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-bold text-[#3D0066]">
                Transaction History
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Review previously recorded customer purchases.
              </p>
            </div>

            <button
              onClick={refreshData}
              disabled={refreshing}
              className="rounded-xl border border-purple-200 bg-white px-5 py-3 text-sm font-bold text-[#510087] shadow-sm transition hover:bg-purple-50 disabled:opacity-50"
            >
              {refreshing ? "Refreshing..." : "↻ Refresh"}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Recorded Transactions</p>
              <p className="mt-2 text-3xl font-extrabold text-[#3D0066]">
                {transactions.length}
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Total Recorded Revenue</p>
              <p className="mt-2 text-2xl font-extrabold text-[#3D0066]">
                {formatCurrency(
                  transactions.reduce(
                    (sum, transaction) => sum + Number(transaction.amount_paid),
                    0,
                  ),
                )}
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Average Transaction</p>
              <p className="mt-2 text-2xl font-extrabold text-[#3D0066]">
                {formatCurrency(
                  transactions.length
                    ? transactions.reduce(
                        (sum, transaction) =>
                          sum + Number(transaction.amount_paid),
                        0,
                      ) / transactions.length
                    : 0,
                )}
              </p>
            </div>
          </div>

          <input
            type="text"
            placeholder="Search by member, transaction ID, or product..."
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            className="w-full rounded-xl border border-gray-200 bg-white px-5 py-3.5 text-sm shadow-sm outline-none transition focus:border-[#510087] focus:ring-2 focus:ring-purple-100"
          />

          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#3D0066] text-xs uppercase tracking-wide text-white">
                  <tr>
                    <th className="px-6 py-4">Transaction ID</th>
                    <th className="px-6 py-4">Member</th>
                    <th className="px-6 py-4">Date</th>
                    <th className="px-6 py-4">Items</th>
                    <th className="px-6 py-4">Amount Paid</th>
                    <th className="px-6 py-4">Details</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-6 py-16 text-center text-gray-400"
                      >
                        No transactions found.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((transaction) => (
                      <Fragment key={transaction.transaction_ID}>
                        <tr className="border-b border-gray-100 transition hover:bg-purple-50/40">
                          <td className="max-w-40 truncate px-6 py-5 font-mono text-xs text-gray-500">
                            {transaction.transaction_ID}
                          </td>

                          <td className="px-6 py-5 font-semibold text-gray-800">
                            {transaction.member_name}
                          </td>

                          <td className="whitespace-nowrap px-6 py-5 text-gray-500">
                            {formatDate(transaction.created_at)}
                          </td>

                          <td className="px-6 py-5 text-gray-600">
                            {transaction.items.reduce(
                              (sum, item) => sum + item.quantity,
                              0,
                            )}
                          </td>

                          <td className="whitespace-nowrap px-6 py-5 font-bold text-[#510087]">
                            {formatCurrency(Number(transaction.amount_paid))}
                          </td>

                          <td className="px-6 py-5">
                            <button
                              onClick={() =>
                                setExpandedTransaction(
                                  expandedTransaction ===
                                    transaction.transaction_ID
                                    ? ""
                                    : transaction.transaction_ID,
                                )
                              }
                              className="rounded-lg bg-purple-50 px-3 py-2 text-xs font-bold text-[#510087] transition hover:bg-purple-100"
                            >
                              {expandedTransaction ===
                              transaction.transaction_ID
                                ? "Hide details"
                                : "View details"}
                            </button>
                          </td>
                        </tr>

                        {expandedTransaction === transaction.transaction_ID && (
                          <tr className="bg-purple-50/50">
                            <td colSpan={6} className="px-6 py-6">
                              <h3 className="mb-4 font-bold text-[#3D0066]">
                                Transaction Details
                              </h3>

                              <div className="overflow-x-auto rounded-xl border border-purple-100 bg-white">
                                <table className="w-full text-sm">
                                  <thead className="bg-purple-50 text-left text-xs uppercase text-gray-500">
                                    <tr>
                                      <th className="px-5 py-3">Product</th>
                                      <th className="px-5 py-3">Quantity</th>
                                      <th className="px-5 py-3">Unit Price</th>
                                      <th className="px-5 py-3">Subtotal</th>
                                    </tr>
                                  </thead>

                                  <tbody>
                                    {transaction.items.map((item) => (
                                      <tr
                                        key={item.product_ID}
                                        className="border-t border-gray-100"
                                      >
                                        <td className="px-5 py-4 font-semibold text-gray-700">
                                          {item.product_name}
                                        </td>

                                        <td className="px-5 py-4">
                                          {item.quantity}
                                        </td>

                                        <td className="px-5 py-4">
                                          {formatCurrency(
                                            Number(item.unit_price),
                                          )}
                                        </td>

                                        <td className="px-5 py-4 font-bold text-[#510087]">
                                          {formatCurrency(
                                            Number(item.unit_price) *
                                              item.quantity,
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
