"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";
import { createPortal } from "react-dom";

type Product = {
  product_ID: string;
  product_name: string;
  price: string | number;
  stock_quantity: number;
  created_at: string;
  is_active: number;
};

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";
type ApiResponse = { message?: string };

type ProductForm = {
  productName: string;
  price: string;
  stockQuantity: string;
};

type MenuPosition = { top: number; right: number };

const initialForm: ProductForm = {
  productName: "",
  price: "",
  stockQuantity: "0",
};

const inputClass =
  "h-[46px] w-full rounded-xl border border-gray-200 bg-white px-4 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#5C0099] focus:ring-2 focus:ring-[#5C0099]/10";
const labelClass = "mb-2 block text-sm font-medium text-gray-700";

const currencyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [form, setForm] = useState<ProductForm>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState("");

  const [inventoryProduct, setInventoryProduct] = useState<Product | null>(
    null,
  );
  const [inventoryQuantity, setInventoryQuantity] = useState("");
  const [inventorySubmitting, setInventorySubmitting] = useState(false);
  const [inventoryError, setInventoryError] = useState("");

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let ignore = false;

    async function loadProducts() {
      try {
        const response = await fetch("/api/products");
        const data = await response.json();
        if (!response.ok) {
          throw new Error(
            (data as ApiResponse).message || "Unable to retrieve products.",
          );
        }
        if (!ignore) {
          setProducts(data as Product[]);
          setError("");
        }
      } catch (err) {
        console.error(err);
        if (!ignore)
          setError(
            err instanceof Error ? err.message : "Failed to load products.",
          );
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadProducts();
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(event: globalThis.MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
        setMenuPosition(null);
      }
    }
    function handleScroll() {
      setOpenMenuId(null);
      setMenuPosition(null);
    }

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, []);

  async function fetchProducts() {
    try {
      setLoading(true);
      setError("");
      const response = await fetch("/api/products");
      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          (data as ApiResponse).message || "Unable to retrieve products.",
        );
      }
      setProducts(data as Product[]);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Failed to load products.");
    } finally {
      setLoading(false);
    }
  }

  const filteredProducts = useMemo(() => {
    const normalizedSearch = search.toLowerCase().trim();
    return products.filter((product) => {
      const matchesSearch = product.product_name
        .toLowerCase()
        .includes(normalizedSearch);
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && Number(product.is_active) === 1) ||
        (statusFilter === "INACTIVE" && Number(product.is_active) === 0);
      return matchesSearch && matchesStatus;
    });
  }, [products, search, statusFilter]);

  function toggleActionMenu(
    event: MouseEvent<HTMLButtonElement>,
    productId: string,
  ) {
    if (openMenuId === productId) {
      setOpenMenuId(null);
      setMenuPosition(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    setMenuPosition({
      top: rect.bottom + 8,
      right: window.innerWidth - rect.right,
    });
    setOpenMenuId(productId);
  }

  const selectedProduct = products.find(
    (product) => product.product_ID === openMenuId,
  );

  async function handleAddProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const price = Number(form.price);
    const stockQuantity = Number(form.stockQuantity);
    if (!form.productName.trim()) {
      setFormError("Product name is required.");
      return;
    }
    if (!form.price.trim() || !Number.isFinite(price) || price < 0) {
      setFormError("Enter a valid non-negative price.");
      return;
    }
    if (!Number.isSafeInteger(stockQuantity) || stockQuantity < 0) {
      setFormError("Initial stock must be a non-negative whole number.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productName: form.productName.trim(),
          price,
          stockQuantity,
        }),
      });
      const result: ApiResponse = await response.json();
      if (!response.ok)
        throw new Error(result.message || "Failed to create product.");

      setIsAddModalOpen(false);
      setForm(initialForm);
      await fetchProducts();
    } catch (err) {
      console.error(err);
      setFormError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function openEditModal(product: Product) {
    setOpenMenuId(null);
    setMenuPosition(null);
    setEditingProduct(product);
    setEditName(product.product_name);
    setEditPrice(String(product.price));
    setEditError("");
  }

  async function handleEditProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingProduct) return;

    const price = Number(editPrice);
    if (!editName.trim()) {
      setEditError("Product name is required.");
      return;
    }
    if (!editPrice.trim() || !Number.isFinite(price) || price < 0) {
      setEditError("Enter a valid non-negative price.");
      return;
    }

    setEditSubmitting(true);
    setEditError("");
    try {
      const response = await fetch("/api/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: editingProduct.product_ID,
          productName: editName.trim(),
          price,
        }),
      });
      const result: ApiResponse = await response.json();
      if (!response.ok)
        throw new Error(result.message || "Failed to update product.");

      setProducts((previous) =>
        previous.map((product) =>
          product.product_ID === editingProduct.product_ID
            ? { ...product, product_name: editName.trim(), price }
            : product,
        ),
      );
      setEditingProduct(null);
    } catch (err) {
      console.error(err);
      setEditError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setEditSubmitting(false);
    }
  }

  function openInventoryModal(product: Product) {
    setOpenMenuId(null);
    setMenuPosition(null);
    setInventoryProduct(product);
    setInventoryQuantity("");
    setInventoryError("");
  }

  async function handleAddInventory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!inventoryProduct) return;

    const quantity = Number(inventoryQuantity);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      setInventoryError("Enter a positive whole number.");
      return;
    }

    setInventorySubmitting(true);
    setInventoryError("");
    try {
      const response = await fetch(
        `/api/inventory/${inventoryProduct.product_ID}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ quantity }),
        },
      );
      const result: ApiResponse = await response.json();
      if (!response.ok)
        throw new Error(result.message || "Failed to add inventory.");

      setInventoryProduct(null);
      setInventoryQuantity("");
      await fetchProducts();
    } catch (err) {
      console.error(err);
      setInventoryError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setInventorySubmitting(false);
    }
  }

  async function toggleProductStatus(product: Product) {
    const nextStatus = Number(product.is_active) !== 1;
    const confirmed = window.confirm(
      `Are you sure you want to ${nextStatus ? "activate" : "deactivate"} "${product.product_name}"?`,
    );
    setOpenMenuId(null);
    setMenuPosition(null);
    if (!confirmed) return;

    try {
      setUpdatingId(product.product_ID);
      const response = await fetch("/api/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.product_ID,
          isActive: nextStatus,
        }),
      });
      const result: ApiResponse = await response.json();
      if (!response.ok)
        throw new Error(result.message || "Unable to update product status.");

      setProducts((previous) =>
        previous.map((item) =>
          item.product_ID === product.product_ID
            ? { ...item, is_active: nextStatus ? 1 : 0 }
            : item,
        ),
      );
    } catch (err) {
      console.error(err);
      window.alert(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5F9] px-6 py-8 md:px-10">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold text-[#3D0066]">Products</h1>
            <p className="mt-2 text-sm text-gray-500">
              Manage gym products and inventory.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setForm(initialForm);
              setFormError("");
              setIsAddModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#510087] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#3D0066]"
          >
            <span className="text-lg leading-none">+</span>
            Add Product
          </button>
        </div>

        <div className="mb-6 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <svg
              className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m16 16 4 4" />
            </svg>
            <input
              type="text"
              placeholder="Search by product name..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className={`${inputClass} pl-12`}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as StatusFilter)
            }
            className={`${inputClass} appearance-none sm:w-48`}
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>

        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
            <h2 className="font-semibold text-[#3D0066]">Product Directory</h2>
            <span className="text-sm text-gray-500">
              {filteredProducts.length}{" "}
              {filteredProducts.length === 1 ? "product" : "products"}
            </span>
          </div>

          {loading ? (
            <div className="px-6 py-16 text-center text-sm text-gray-500">
              Loading products...
            </div>
          ) : error ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm text-red-600">{error}</p>
              <button
                type="button"
                onClick={fetchProducts}
                className="mt-4 rounded-xl bg-[#510087] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#3D0066]"
              >
                Try Again
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-gray-500">
              No products found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-gray-100 bg-[#FAF9FB] text-xs uppercase tracking-wide text-gray-500">
                    <th className="px-6 py-4 font-semibold">Product Name</th>
                    <th className="px-6 py-4 font-semibold">Price</th>
                    <th className="px-6 py-4 font-semibold">Inventory</th>
                    <th className="px-6 py-4 font-semibold">Status</th>
                    <th className="w-14 px-4 py-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredProducts.map((product) => (
                    <tr
                      key={product.product_ID}
                      className="transition hover:bg-purple-50/40"
                    >
                      <td className="whitespace-nowrap px-6 py-5">
                        <span className="font-medium text-gray-800">
                          {product.product_name}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-6 py-5 text-sm text-gray-700">
                        {currencyFormatter.format(Number(product.price))}
                      </td>
                      <td className="whitespace-nowrap px-6 py-5 text-sm text-gray-700">
                        {Number(product.stock_quantity).toLocaleString("id-ID")}
                      </td>
                      <td className="whitespace-nowrap px-6 py-5">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            Number(product.is_active) === 1
                              ? "bg-green-100 text-green-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {Number(product.is_active) === 1
                            ? "Active"
                            : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-5 text-center">
                        <button
                          type="button"
                          aria-label={`Actions for ${product.product_name}`}
                          aria-expanded={openMenuId === product.product_ID}
                          onClick={(event) =>
                            toggleActionMenu(event, product.product_ID)
                          }
                          disabled={updatingId === product.product_ID}
                          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition ${
                            openMenuId === product.product_ID
                              ? "bg-purple-100 text-[#510087]"
                              : "text-gray-500 hover:bg-purple-50 hover:text-[#510087]"
                          } disabled:opacity-50`}
                        >
                          {updatingId === product.product_ID ? (
                            <span className="text-xs">...</span>
                          ) : (
                            <svg
                              width="20"
                              height="20"
                              viewBox="0 0 24 24"
                              fill="currentColor"
                              aria-hidden="true"
                            >
                              <circle cx="12" cy="5" r="1.8" />
                              <circle cx="12" cy="12" r="1.8" />
                              <circle cx="12" cy="19" r="1.8" />
                            </svg>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {openMenuId &&
        menuPosition &&
        selectedProduct &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              top: menuPosition.top,
              right: menuPosition.right,
              zIndex: 9999,
            }}
            className="w-52 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-xl"
          >
            <button
              type="button"
              onClick={() => openEditModal(selectedProduct)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-gray-700 transition hover:bg-purple-50 hover:text-[#510087]"
            >
              Edit Product
            </button>
            <button
              type="button"
              onClick={() => openInventoryModal(selectedProduct)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-gray-700 transition hover:bg-purple-50 hover:text-[#510087]"
            >
              Add Inventory
            </button>
            <button
              type="button"
              onClick={() => toggleProductStatus(selectedProduct)}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition hover:bg-gray-50 ${
                Number(selectedProduct.is_active) === 1
                  ? "text-red-600"
                  : "text-[#510087]"
              }`}
            >
              {Number(selectedProduct.is_active) === 1
                ? "Deactivate Product"
                : "Activate Product"}
            </button>
          </div>,
          document.body,
        )}

      {isAddModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !submitting)
                setIsAddModalOpen(false);
            }}
          >
            <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
                <div>
                  <h2 className="text-xl font-bold text-[#3D0066]">
                    Add Product
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Enter the product details and initial stock.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  disabled={submitting}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 disabled:opacity-50"
                  aria-label="Close dialog"
                >
                  ✕
                </button>
              </div>
              <form onSubmit={handleAddProduct}>
                <div className="space-y-5 p-6">
                  <div>
                    <label className={labelClass}>Product Name *</label>
                    <input
                      required
                      maxLength={150}
                      value={form.productName}
                      onChange={(event) =>
                        setForm({ ...form, productName: event.target.value })
                      }
                      placeholder="e.g. Whey Protein"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Price (IDR) *</label>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.price}
                      onChange={(event) =>
                        setForm({ ...form, price: event.target.value })
                      }
                      placeholder="450000"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Initial Stock *</label>
                    <input
                      required
                      type="number"
                      min="0"
                      step="1"
                      value={form.stockQuantity}
                      onChange={(event) =>
                        setForm({ ...form, stockQuantity: event.target.value })
                      }
                      placeholder="0"
                      className={inputClass}
                    />
                    <p className="mt-2 text-xs text-gray-500">
                      You can add more stock later. Stock cannot be reduced.
                    </p>
                  </div>
                  {formError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                      {formError}
                    </div>
                  )}
                </div>
                <div className="flex flex-col-reverse justify-end gap-3 border-t border-gray-100 px-6 py-5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    disabled={submitting}
                    className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-[#510087] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#3D0066] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? "Creating..." : "Create Product"}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {editingProduct &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/50 p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !editSubmitting)
                setEditingProduct(null);
            }}
          >
            <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
                <div>
                  <h2 className="text-xl font-bold text-[#3D0066]">
                    Edit Product
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Update the product name or price.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  disabled={editSubmitting}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 disabled:opacity-50"
                  aria-label="Close dialog"
                >
                  ✕
                </button>
              </div>
              <form onSubmit={handleEditProduct}>
                <div className="space-y-5 p-6">
                  <div>
                    <label className={labelClass}>Product Name *</label>
                    <input
                      required
                      maxLength={150}
                      value={editName}
                      onChange={(event) => setEditName(event.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Price (IDR) *</label>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={editPrice}
                      onChange={(event) => setEditPrice(event.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
                    Current inventory:{" "}
                    <strong>
                      {Number(editingProduct.stock_quantity).toLocaleString(
                        "id-ID",
                      )}
                    </strong>
                    . Inventory is managed separately and cannot be reduced.
                  </div>
                  {editError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                      {editError}
                    </div>
                  )}
                </div>
                <div className="flex flex-col-reverse justify-end gap-3 border-t border-gray-100 px-6 py-5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    disabled={editSubmitting}
                    className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={editSubmitting}
                    className="rounded-xl bg-[#510087] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#3D0066] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {editSubmitting ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {inventoryProduct &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[10002] flex items-center justify-center bg-black/50 p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !inventorySubmitting)
                setInventoryProduct(null);
            }}
          >
            <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
                <div>
                  <h2 className="text-xl font-bold text-[#3D0066]">
                    Add Inventory
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    {inventoryProduct.product_name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInventoryProduct(null)}
                  disabled={inventorySubmitting}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 disabled:opacity-50"
                  aria-label="Close dialog"
                >
                  ✕
                </button>
              </div>
              <form onSubmit={handleAddInventory}>
                <div className="space-y-5 p-6">
                  <div className="rounded-xl bg-purple-50 px-4 py-3 text-sm text-[#510087]">
                    Current stock:{" "}
                    <strong>
                      {Number(inventoryProduct.stock_quantity).toLocaleString(
                        "id-ID",
                      )}
                    </strong>
                  </div>
                  <div>
                    <label className={labelClass}>Quantity to Add *</label>
                    <input
                      required
                      type="number"
                      min="1"
                      step="1"
                      value={inventoryQuantity}
                      onChange={(event) =>
                        setInventoryQuantity(event.target.value)
                      }
                      placeholder="Enter quantity"
                      className={inputClass}
                    />
                  </div>
                  {inventoryQuantity &&
                    Number.isSafeInteger(Number(inventoryQuantity)) &&
                    Number(inventoryQuantity) > 0 && (
                      <p className="text-xs text-gray-500">
                        New stock will be{" "}
                        {(
                          Number(inventoryProduct.stock_quantity) +
                          Number(inventoryQuantity)
                        ).toLocaleString("id-ID")}
                        .
                      </p>
                    )}
                  {inventoryError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                      {inventoryError}
                    </div>
                  )}
                </div>
                <div className="flex flex-col-reverse justify-end gap-3 border-t border-gray-100 px-6 py-5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setInventoryProduct(null)}
                    disabled={inventorySubmitting}
                    className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={inventorySubmitting}
                    className="rounded-xl bg-[#510087] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#3D0066] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {inventorySubmitting ? "Adding..." : "Add Inventory"}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
