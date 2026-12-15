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

type MembershipPlan = {
  product_ID: string;
  product_name: string;
  price: string | number;
  stock_quantity: number;
  created_at: string;
  is_active: number;
  duration: number;
};

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";
type ModalType = "ADD" | "EDIT" | "QUOTA" | null;

type ApiResponse = {
  message?: string;
  productId?: string;
};

type MenuPosition = {
  top: number;
  right: number;
};

type MembershipForm = {
  productName: string;
  price: string;
  duration: string;
  stockQuantity: string;
};

const initialForm: MembershipForm = {
  productName: "",
  price: "",
  duration: "",
  stockQuantity: "0",
};

const inputClass =
  "h-[46px] w-full rounded-xl border border-gray-200 bg-white px-4 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#5C0099] focus:ring-2 focus:ring-[#5C0099]/10";

const labelClass = "mb-2 block text-sm font-medium text-gray-700";

const currencyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 2,
});

export default function MembershipPage() {
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalType, setModalType] = useState<ModalType>(null);
  const [selectedPlan, setSelectedPlan] = useState<MembershipPlan | null>(null);

  const [form, setForm] = useState<MembershipForm>(initialForm);
  const [additionalQuota, setAdditionalQuota] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);

  // ------------------------------------------------------------
  // Fetch membership plans
  // ------------------------------------------------------------

  async function fetchPlans() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/membership-plans");

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          (data as ApiResponse).message ||
            "Unable to retrieve membership plans.",
        );
      }

      if (!Array.isArray(data)) {
        throw new Error("Unexpected membership plan response.");
      }

      setPlans(data as MembershipPlan[]);
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error ? err.message : "Failed to load membership plans.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let ignore = false;

    async function loadInitialPlans() {
      try {
        const response = await fetch("/api/membership-plans");
        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            (data as ApiResponse).message ||
              "Unable to retrieve membership plans.",
          );
        }

        if (!Array.isArray(data)) {
          throw new Error("Unexpected membership plan response.");
        }

        if (!ignore) {
          setPlans(data as MembershipPlan[]);
          setError("");
        }
      } catch (err) {
        console.error(err);

        if (!ignore) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load membership plans.",
          );
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    void loadInitialPlans();

    return () => {
      ignore = true;
    };
  }, []);

  // ------------------------------------------------------------
  // Close floating action menu
  // ------------------------------------------------------------

  useEffect(() => {
    function handleClickOutside(event: globalThis.MouseEvent) {
      const target = event.target as Node;

      if (menuRef.current && !menuRef.current.contains(target)) {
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

  // ------------------------------------------------------------
  // Search and filter
  // ------------------------------------------------------------

  const filteredPlans = useMemo(() => {
    const normalizedSearch = search.toLowerCase().trim();

    return plans.filter((plan) => {
      const matchesSearch = plan.product_name
        .toLowerCase()
        .includes(normalizedSearch);

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && Number(plan.is_active) === 1) ||
        (statusFilter === "INACTIVE" && Number(plan.is_active) === 0);

      return matchesSearch && matchesStatus;
    });
  }, [plans, search, statusFilter]);

  const activeCount = plans.filter(
    (plan) => Number(plan.is_active) === 1,
  ).length;

  const inactiveCount = plans.length - activeCount;

  // ------------------------------------------------------------
  // Floating action menu
  // ------------------------------------------------------------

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

  // ------------------------------------------------------------
  // Open modals
  // ------------------------------------------------------------

  function openAddModal() {
    setSelectedPlan(null);
    setForm(initialForm);
    setFormError("");
    setModalType("ADD");
  }

  function openEditModal(plan: MembershipPlan) {
    setOpenMenuId(null);
    setMenuPosition(null);

    setSelectedPlan(plan);
    setForm({
      productName: plan.product_name,
      price: String(plan.price),
      duration: String(plan.duration),
      stockQuantity: String(plan.stock_quantity),
    });
    setFormError("");
    setModalType("EDIT");
  }

  function openQuotaModal(plan: MembershipPlan) {
    setOpenMenuId(null);
    setMenuPosition(null);

    setSelectedPlan(plan);
    setAdditionalQuota("");
    setFormError("");
    setModalType("QUOTA");
  }

  function closeModal() {
    if (submitting) return;

    setModalType(null);
    setSelectedPlan(null);
    setForm(initialForm);
    setAdditionalQuota("");
    setFormError("");
  }

  // ------------------------------------------------------------
  // Create membership plan
  // ------------------------------------------------------------

  async function handleCreatePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const price = Number(form.price);
    const duration = Number(form.duration);
    const stockQuantity = Number(form.stockQuantity);

    if (!form.productName.trim()) {
      setFormError("Please enter a membership title.");
      return;
    }

    if (
      !form.price.trim() ||
      !Number.isFinite(price) ||
      price < 0 ||
      !/^\d+(\.\d{1,2})?$/.test(form.price.trim())
    ) {
      setFormError("Please enter a valid price with up to two decimal places.");
      return;
    }

    if (!Number.isSafeInteger(duration) || duration <= 0) {
      setFormError("Duration must be a positive whole number of months.");
      return;
    }

    if (!Number.isSafeInteger(stockQuantity) || stockQuantity < 0) {
      setFormError("Initial quota must be a non-negative whole number.");
      return;
    }

    setSubmitting(true);
    setFormError("");

    try {
      const response = await fetch("/api/membership-plans", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          productName: form.productName.trim(),
          price: form.price.trim(),
          duration,
          stockQuantity,
        }),
      });

      const result: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to create membership plan.");
      }

      setModalType(null);
      setForm(initialForm);

      await fetchPlans();
    } catch (err) {
      console.error(err);

      setFormError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  // ------------------------------------------------------------
  // Edit membership title and price
  // ------------------------------------------------------------

  async function handleEditPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedPlan) return;

    const price = Number(form.price);

    if (!form.productName.trim()) {
      setFormError("Please enter a membership title.");
      return;
    }

    if (
      !form.price.trim() ||
      !Number.isFinite(price) ||
      price < 0 ||
      !/^\d+(\.\d{1,2})?$/.test(form.price.trim())
    ) {
      setFormError("Please enter a valid price with up to two decimal places.");
      return;
    }

    setSubmitting(true);
    setFormError("");

    try {
      const response = await fetch("/api/membership-plans", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          productId: selectedPlan.product_ID,
          productName: form.productName.trim(),
          price: form.price.trim(),
        }),
      });

      const result: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to update membership plan.");
      }

      setModalType(null);
      setSelectedPlan(null);

      await fetchPlans();
    } catch (err) {
      console.error(err);

      setFormError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  // ------------------------------------------------------------
  // Add membership quota
  // ------------------------------------------------------------

  async function handleAddQuota(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedPlan) return;

    const quota = Number(additionalQuota);

    if (!additionalQuota.trim() || !Number.isSafeInteger(quota) || quota <= 0) {
      setFormError("Additional quota must be a positive whole number.");
      return;
    }

    setSubmitting(true);
    setFormError("");

    try {
      const response = await fetch("/api/membership-plans", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          productId: selectedPlan.product_ID,
          addQuota: quota,
        }),
      });

      const result: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to add membership quota.");
      }

      setModalType(null);
      setSelectedPlan(null);
      setAdditionalQuota("");

      await fetchPlans();
    } catch (err) {
      console.error(err);

      setFormError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  // ------------------------------------------------------------
  // Activate / deactivate membership plan
  // ------------------------------------------------------------

  async function togglePlanStatus(plan: MembershipPlan) {
    const nextStatus = Number(plan.is_active) !== 1;

    const confirmed = window.confirm(
      `Are you sure you want to ${
        nextStatus ? "reactivate" : "deactivate"
      } "${plan.product_name}"?`,
    );

    setOpenMenuId(null);
    setMenuPosition(null);

    if (!confirmed) return;

    try {
      const response = await fetch("/api/membership-plans", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          productId: plan.product_ID,
          isActive: nextStatus,
        }),
      });

      const result: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Failed to update membership status.",
        );
      }

      setPlans((previous) =>
        previous.map((item) =>
          item.product_ID === plan.product_ID
            ? { ...item, is_active: nextStatus ? 1 : 0 }
            : item,
        ),
      );
    } catch (err) {
      console.error(err);

      window.alert(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    }
  }

  const selectedPlanForMenu = plans.find(
    (plan) => plan.product_ID === openMenuId,
  );

  // ------------------------------------------------------------
  // Render
  // ------------------------------------------------------------

  return (
    <div className="min-h-screen bg-[#F7F5F9] px-6 py-8 md:px-10">
      <div className="mx-auto max-w-7xl">
        {/* Page Header */}
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold text-[#3D0066]">
              Membership Management
            </h1>
            <p className="mt-2 text-sm text-gray-500">
              Create and manage gym membership plans.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#510087] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#3D0066]"
          >
            <span className="text-lg leading-none">+</span>
            Add Membership
          </button>
        </div>

        {/* Summary Cards */}
        <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-gray-500">Total Plans</p>
            <p className="mt-2 text-3xl font-bold text-[#3D0066]">
              {plans.length}
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-gray-500">Active Plans</p>
            <p className="mt-2 text-3xl font-bold text-green-600">
              {activeCount}
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-gray-500">Inactive Plans</p>
            <p className="mt-2 text-3xl font-bold text-gray-500">
              {inactiveCount}
            </p>
          </div>
        </div>

        {/* Search and Filters */}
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
              placeholder="Search membership plans..."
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

        {/* Membership Table */}
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
            <h2 className="font-semibold text-[#3D0066]">
              Membership Directory
            </h2>

            <span className="text-sm text-gray-500">
              {filteredPlans.length}{" "}
              {filteredPlans.length === 1 ? "plan" : "plans"}
            </span>
          </div>

          {loading ? (
            <div className="px-6 py-16 text-center text-sm text-gray-500">
              Loading membership plans...
            </div>
          ) : error ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm text-red-600">{error}</p>

              <button
                type="button"
                onClick={fetchPlans}
                className="mt-4 rounded-xl bg-[#510087] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#3D0066]"
              >
                Try Again
              </button>
            </div>
          ) : filteredPlans.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-medium text-gray-600">
                No membership plans found.
              </p>
              <p className="mt-1 text-xs text-gray-400">
                Try changing your search or filters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-gray-100 bg-[#FAF9FB] text-xs uppercase tracking-wide text-gray-500">
                    <th className="px-6 py-4 font-semibold">Plan Name</th>
                    <th className="px-6 py-4 font-semibold">Price</th>
                    <th className="px-6 py-4 font-semibold">Duration</th>
                    <th className="px-6 py-4 font-semibold">Available Quota</th>
                    <th className="px-6 py-4 font-semibold">Status</th>
                    <th className="w-14 px-4 py-4" />
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredPlans.map((plan) => (
                    <tr
                      key={plan.product_ID}
                      className="transition hover:bg-purple-50/40"
                    >
                      <td className="whitespace-nowrap px-6 py-5">
                        <span className="font-medium text-gray-800">
                          {plan.product_name}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-6 py-5 text-sm font-medium text-gray-700">
                        {currencyFormatter.format(Number(plan.price))}
                      </td>

                      <td className="whitespace-nowrap px-6 py-5 text-sm text-gray-600">
                        {plan.duration}{" "}
                        {plan.duration === 1 ? "month" : "months"}
                      </td>

                      <td className="whitespace-nowrap px-6 py-5 text-sm text-gray-700">
                        {Number(plan.stock_quantity).toLocaleString("id-ID")}
                      </td>

                      <td className="whitespace-nowrap px-6 py-5">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            Number(plan.is_active) === 1
                              ? "bg-green-100 text-green-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {Number(plan.is_active) === 1 ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="px-4 py-5 text-center">
                        <button
                          type="button"
                          aria-label={`Actions for ${plan.product_name}`}
                          aria-expanded={openMenuId === plan.product_ID}
                          onClick={(event) =>
                            toggleActionMenu(event, plan.product_ID)
                          }
                          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition ${
                            openMenuId === plan.product_ID
                              ? "bg-purple-100 text-[#510087]"
                              : "text-gray-500 hover:bg-purple-50 hover:text-[#510087]"
                          }`}
                        >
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

      {/* Floating Action Menu */}
      {openMenuId &&
        menuPosition &&
        selectedPlanForMenu &&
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
            className="w-56 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-xl"
          >
            <button
              type="button"
              onClick={() => openEditModal(selectedPlanForMenu)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-gray-700 transition hover:bg-purple-50 hover:text-[#510087]"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" />
              </svg>
              Edit Membership
            </button>

            <button
              type="button"
              onClick={() => openQuotaModal(selectedPlanForMenu)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-gray-700 transition hover:bg-purple-50 hover:text-[#510087]"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 5v14M5 12h14" />
                <rect x="3" y="3" width="18" height="18" rx="3" />
              </svg>
              Add Quota
            </button>

            <div className="my-1 border-t border-gray-100" />

            <button
              type="button"
              onClick={() => togglePlanStatus(selectedPlanForMenu)}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium transition hover:bg-gray-50 ${
                Number(selectedPlanForMenu.is_active) === 1
                  ? "text-red-600"
                  : "text-[#510087]"
              }`}
            >
              {Number(selectedPlanForMenu.is_active) === 1
                ? "Deactivate Membership"
                : "Reactivate Membership"}
            </button>
          </div>,
          document.body,
        )}

      {/* Add / Edit Membership Modal */}
      {(modalType === "ADD" || modalType === "EDIT") &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeModal();
              }
            }}
          >
            <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
                <div>
                  <h2 className="text-xl font-bold text-[#3D0066]">
                    {modalType === "ADD" ? "Add Membership" : "Edit Membership"}
                  </h2>

                  <p className="mt-1 text-sm text-gray-500">
                    {modalType === "ADD"
                      ? "Create a new gym membership plan."
                      : "Update the membership title and price."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 disabled:opacity-50"
                  aria-label="Close dialog"
                >
                  ✕
                </button>
              </div>

              <form
                onSubmit={
                  modalType === "ADD" ? handleCreatePlan : handleEditPlan
                }
              >
                <div className="space-y-5 p-6">
                  <div>
                    <label className={labelClass}>Membership Title *</label>
                    <input
                      required
                      type="text"
                      maxLength={150}
                      value={form.productName}
                      onChange={(event) =>
                        setForm((previous) => ({
                          ...previous,
                          productName: event.target.value,
                        }))
                      }
                      placeholder="e.g. Premium Membership"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Price (IDR) *</label>
                    <input
                      required
                      type="number"
                      min="0"
                      max="9999999999.99"
                      step="0.01"
                      value={form.price}
                      onChange={(event) =>
                        setForm((previous) => ({
                          ...previous,
                          price: event.target.value,
                        }))
                      }
                      placeholder="500000"
                      className={inputClass}
                    />

                    {form.price.trim() !== "" &&
                      Number.isFinite(Number(form.price)) &&
                      Number(form.price) >= 0 && (
                        <p className="mt-2 text-xs text-gray-500">
                          Preview:{" "}
                          {currencyFormatter.format(Number(form.price))}
                        </p>
                      )}
                  </div>

                  {modalType === "ADD" ? (
                    <>
                      <div>
                        <label className={labelClass}>
                          Duration (Months) *
                        </label>
                        <input
                          required
                          type="number"
                          min="1"
                          step="1"
                          value={form.duration}
                          onChange={(event) =>
                            setForm((previous) => ({
                              ...previous,
                              duration: event.target.value,
                            }))
                          }
                          placeholder="12"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Initial Quota *</label>
                        <input
                          required
                          type="number"
                          min="0"
                          step="1"
                          value={form.stockQuantity}
                          onChange={(event) =>
                            setForm((previous) => ({
                              ...previous,
                              stockQuantity: event.target.value,
                            }))
                          }
                          placeholder="100"
                          className={inputClass}
                        />
                        <p className="mt-2 text-xs text-gray-500">
                          Set the initial number of available memberships.
                        </p>
                      </div>
                    </>
                  ) : (
                    <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
                      <div className="flex justify-between gap-4 text-sm">
                        <span className="text-gray-500">Duration</span>
                        <span className="font-medium text-gray-800">
                          {selectedPlan?.duration}{" "}
                          {selectedPlan?.duration === 1 ? "month" : "months"}
                        </span>
                      </div>

                      <div className="mt-3 flex justify-between gap-4 text-sm">
                        <span className="text-gray-500">Available Quota</span>
                        <span className="font-medium text-gray-800">
                          {Number(
                            selectedPlan?.stock_quantity ?? 0,
                          ).toLocaleString("id-ID")}
                        </span>
                      </div>

                      <p className="mt-3 text-xs text-gray-500">
                        Duration and quota cannot be changed through this
                        editing form. Use Add Quota to increase availability.
                      </p>
                    </div>
                  )}

                  {formError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                      {formError}
                    </div>
                  )}
                </div>

                <div className="flex flex-col-reverse justify-end gap-3 border-t border-gray-100 px-6 py-5 sm:flex-row">
                  <button
                    type="button"
                    onClick={closeModal}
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
                    {submitting
                      ? "Saving..."
                      : modalType === "ADD"
                        ? "Create Membership"
                        : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {/* Add Quota Modal */}
      {modalType === "QUOTA" &&
        selectedPlan &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/50 p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeModal();
              }
            }}
          >
            <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
                <div>
                  <h2 className="text-xl font-bold text-[#3D0066]">
                    Add Membership Quota
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Increase the available membership slots.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 disabled:opacity-50"
                  aria-label="Close dialog"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleAddQuota}>
                <div className="space-y-5 p-6">
                  <div>
                    <p className="text-sm text-gray-500">Membership Plan</p>
                    <p className="mt-1 font-semibold text-gray-800">
                      {selectedPlan.product_name}
                    </p>
                  </div>

                  <div className="rounded-xl bg-purple-50 p-4">
                    <p className="text-xs font-medium text-purple-700">
                      Current Available Quota
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#3D0066]">
                      {Number(selectedPlan.stock_quantity).toLocaleString(
                        "id-ID",
                      )}
                    </p>
                  </div>

                  <div>
                    <label className={labelClass}>Additional Quota *</label>
                    <input
                      required
                      autoFocus
                      type="number"
                      min="1"
                      step="1"
                      value={additionalQuota}
                      onChange={(event) =>
                        setAdditionalQuota(event.target.value)
                      }
                      placeholder="e.g. 50"
                      className={inputClass}
                    />
                  </div>

                  {additionalQuota.trim() !== "" &&
                    Number.isSafeInteger(Number(additionalQuota)) &&
                    Number(additionalQuota) > 0 && (
                      <div className="rounded-xl border border-green-100 bg-green-50 p-4">
                        <p className="text-xs font-medium text-green-700">
                          New Available Quota
                        </p>
                        <p className="mt-1 text-2xl font-bold text-green-700">
                          {(
                            Number(selectedPlan.stock_quantity) +
                            Number(additionalQuota)
                          ).toLocaleString("id-ID")}
                        </p>
                        <p className="mt-1 text-xs text-green-700">
                          {Number(selectedPlan.stock_quantity).toLocaleString(
                            "id-ID",
                          )}{" "}
                          + {Number(additionalQuota).toLocaleString("id-ID")}{" "}
                          additional slots
                        </p>
                      </div>
                    )}

                  <p className="text-xs text-gray-500">
                    Quota can only be increased, never reduced.
                  </p>

                  {formError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                      {formError}
                    </div>
                  )}
                </div>

                <div className="flex flex-col-reverse justify-end gap-3 border-t border-gray-100 px-6 py-5 sm:flex-row">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={submitting}
                    className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      !additionalQuota.trim() ||
                      !Number.isSafeInteger(Number(additionalQuota)) ||
                      Number(additionalQuota) <= 0
                    }
                    className="rounded-xl bg-[#510087] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#3D0066] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? "Adding..." : "Add Quota"}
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
