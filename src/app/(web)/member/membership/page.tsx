"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface MembershipPlan {
  product_ID: string;
  product_name: string;
  price: number;
  stock_quantity: number;
  duration: number;
}

interface MembershipPurchase {
  product_ID: string;
  product_name: string;
  price: number;
  duration: number;
  purchased_at: string;
}

function calculateExpiryDate(purchasedAt: string, duration: number): Date {
  const expiryDate = new Date(purchasedAt.replace(" ", "T"));
  const originalDay = expiryDate.getDate();

  expiryDate.setDate(1);
  expiryDate.setMonth(expiryDate.getMonth() + duration);

  const lastDayOfMonth = new Date(
    expiryDate.getFullYear(),
    expiryDate.getMonth() + 1,
    0,
  ).getDate();

  expiryDate.setDate(Math.min(originalDay, lastDayOfMonth));

  return expiryDate;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatPrice(price: number): string {
  return `Rp ${price.toLocaleString("id-ID")}`;
}

export default function MembershipPage() {
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [purchases, setPurchases] = useState<MembershipPurchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPlan, setSelectedPlan] = useState<MembershipPlan | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [upgradeError, setUpgradeError] = useState("");

  const dialogRef = useRef<HTMLDialogElement>(null);

  const fetchMembershipData = useCallback(async () => {
    const response = await fetch("/api/membership");

    if (!response.ok) {
      throw new Error("Unable to retrieve membership information.");
    }

    const data = await response.json();

    setPlans(data.memberships);
    setPurchases(data.purchases);
  }, []);

  useEffect(() => {
    async function loadMembershipData() {
      try {
        await fetchMembershipData();
      } catch (error: unknown) {
        setError(
          error instanceof Error ? error.message : "Something went wrong.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadMembershipData();
  }, [fetchMembershipData]);

  function openConfirmation(plan: MembershipPlan) {
    setSelectedPlan(plan);
    setUpgradeError("");
    setSuccessMessage("");
    dialogRef.current?.showModal();
  }

  function closeConfirmation() {
    if (submitting) return;

    dialogRef.current?.close();
    setSelectedPlan(null);
    setUpgradeError("");
  }

  async function confirmUpgrade() {
    if (!selectedPlan || submitting) return;

    setSubmitting(true);
    setUpgradeError("");
    setSuccessMessage("");

    try {
      const response = await fetch("/api/membership", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          product_ID: selectedPlan.product_ID,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to upgrade membership.");
      }

      await fetchMembershipData();

      dialogRef.current?.close();
      setSelectedPlan(null);
      setSuccessMessage(
        `${data.membership.product_name} membership purchased successfully!`,
      );
    } catch (error: unknown) {
      setUpgradeError(
        error instanceof Error ? error.message : "Something went wrong.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#F7F5F9] px-6 py-8 lg:px-10">
        <p className="text-gray-500">Loading membership plans...</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-[#F7F5F9] px-6 py-8 lg:px-10">
        <div className="rounded-xl bg-white p-6 shadow-sm">
          <p className="text-red-600">{error}</p>
        </div>
      </main>
    );
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const activePurchases = purchases
    .map((purchase) => ({
      ...purchase,
      price: Number(purchase.price),
      expirationDate: calculateExpiryDate(
        purchase.purchased_at,
        purchase.duration,
      ),
    }))
    .filter((purchase) => {
      const expiryDate = new Date(purchase.expirationDate);
      expiryDate.setHours(0, 0, 0, 0);

      return expiryDate >= today;
    });

  const currentMembership =
    activePurchases.sort((a, b) => b.price - a.price)[0] ?? null;

  const currentPrice = currentMembership?.price ?? 0;

  return (
    <main className="min-h-screen bg-[#F7F5F9] px-6 py-8 lg:px-10">
      <div className="w-full">
        {/* Page Header */}
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-[#3D0066]">
            Membership Plans
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            Explore our membership plans and upgrade your fitness experience.
          </p>
        </header>

        {/* Success Message */}
        {successMessage && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-700"
          >
            {successMessage}
          </div>
        )}

        {/* Current Membership */}
        <section>
          <div className="relative min-h-[150px] rounded-xl border border-purple-100 bg-white p-6 shadow-sm">
            <div className="pr-24">
              <p className="text-sm font-medium text-gray-500">
                Your Current Membership
              </p>

              {currentMembership ? (
                <>
                  <h2 className="mt-2 text-xl font-bold text-[#3D0066]">
                    {currentMembership.product_name}
                  </h2>

                  <p className="mt-2 text-sm text-gray-600">
                    Expires on{" "}
                    <span className="font-semibold text-gray-900">
                      {formatDate(currentMembership.expirationDate)}
                    </span>
                  </p>
                </>
              ) : (
                <p className="mt-2 text-gray-600">
                  You currently have no active membership.
                </p>
              )}
            </div>

            {currentMembership && (
              <span className="absolute right-6 top-6 rounded-full bg-green-100 px-4 py-2 text-sm font-semibold text-green-700">
                Active
              </span>
            )}
          </div>
        </section>

        {/* Available Plans */}
        <section className="mt-10">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-[#3D0066]">
              Available Plans
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Choose a higher-tier membership to upgrade your experience.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => {
              const planPrice = Number(plan.price);

              const isCurrentTier =
                currentMembership !== null && planPrice === currentPrice;

              const isBelowCurrentTier =
                currentMembership !== null && planPrice < currentPrice;

              const isSoldOut = Number(plan.stock_quantity) <= 0;

              const isUnavailable =
                isCurrentTier || isBelowCurrentTier || isSoldOut;

              let status = "Available for Upgrade";

              if (isCurrentTier) {
                status = "Current Membership";
              } else if (isBelowCurrentTier) {
                status = "Below Your Current Tier";
              } else if (isSoldOut) {
                status = "Sold Out";
              }

              return (
                <article
                  key={plan.product_ID}
                  className={`flex min-h-[225px] flex-col rounded-xl border bg-white p-6 shadow-sm transition ${
                    isUnavailable
                      ? "border-gray-200 opacity-50"
                      : "border-purple-200 hover:-translate-y-1 hover:border-[#510087] hover:shadow-md"
                  }`}
                >
                  <div>
                    <h3 className="text-xl font-bold text-[#3D0066]">
                      {plan.product_name}
                    </h3>

                    <p className="mt-3 text-3xl font-bold text-gray-900">
                      {formatPrice(planPrice)}
                    </p>

                    <p className="mt-3 text-sm text-gray-500">
                      {plan.duration} months
                    </p>

                    <p className="mt-2 text-sm text-gray-500">
                      {plan.stock_quantity} remaining
                    </p>
                  </div>

                  <div className="mt-auto pt-6">
                    {isUnavailable ? (
                      <span className="inline-block rounded-full bg-gray-100 px-3 py-2 text-xs font-semibold text-gray-500">
                        {status}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openConfirmation(plan)}
                        className="w-full rounded-lg bg-[#510087] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#3D0066] focus:outline-none focus:ring-2 focus:ring-[#510087] focus:ring-offset-2"
                      >
                        Upgrade Membership
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>

      {/* Upgrade Confirmation Dialog */}
      <dialog
        ref={dialogRef}
        onCancel={(event) => {
          if (submitting) {
            event.preventDefault();
          }
        }}
        onClose={() => {
          if (!submitting) {
            setSelectedPlan(null);
            setUpgradeError("");
          }
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-0 shadow-xl backdrop:bg-black/50"
      >
        {selectedPlan && (
          <div className="p-6">
            <h2 className="text-xl font-bold text-[#3D0066]">
              Confirm Membership Upgrade
            </h2>

            <p className="mt-3 text-sm text-gray-600">
              Are you sure you want to purchase this membership?
            </p>

            <div className="mt-5 rounded-xl bg-[#F7F5F9] p-4">
              <h3 className="font-bold text-[#3D0066]">
                {selectedPlan.product_name}
              </h3>

              <p className="mt-2 text-2xl font-bold text-gray-900">
                {formatPrice(Number(selectedPlan.price))}
              </p>

              <p className="mt-1 text-sm text-gray-500">
                {selectedPlan.duration} months
              </p>
            </div>

            <div className="mt-4 rounded-lg border border-yellow-200 bg-yellow-50 p-3">
              <p className="text-sm text-yellow-800">
                Your new membership will start from its purchase date and
                receive its own full duration. It will not extend your existing
                membership.
              </p>
            </div>

            {upgradeError && (
              <p role="alert" className="mt-4 text-sm text-red-600">
                {upgradeError}
              </p>
            )}

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={closeConfirmation}
                disabled={submitting}
                className="flex-1 rounded-lg border border-gray-300 px-4 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={confirmUpgrade}
                disabled={submitting}
                className="flex-1 rounded-lg bg-[#510087] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#3D0066] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? "Processing..." : "Confirm Purchase"}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </main>
  );
}
