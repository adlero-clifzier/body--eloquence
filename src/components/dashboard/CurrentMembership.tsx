"use client";

import { useEffect, useState } from "react";

interface MembershipPurchase {
  product_ID: string;
  product_name: string;
  price: number;
  duration: number;
  purchased_at: string;
}

interface CurrentMembershipProps {
  personId: string;
}

interface CurrentMembershipData {
  expirationDate: Date;
  productName: string;
  price: number;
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

export default function CurrentMembership({
  personId,
}: CurrentMembershipProps) {
  const [membership, setMembership] = useState<CurrentMembershipData | null>(
    null,
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchMembership() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `/api/membership?personId=${encodeURIComponent(personId)}`,
        );

        if (!response.ok) {
          throw new Error("Unable to retrieve your membership.");
        }

        const data = await response.json();

        const purchases: MembershipPurchase[] = data.purchases;

        // Calculate the expiration date of every purchase.
        const activeMemberships = purchases
          .map((purchase) => ({
            productName: purchase.product_name,
            price: Number(purchase.price),
            expirationDate: calculateExpiryDate(
              purchase.purchased_at,
              purchase.duration,
            ),
          }))
          .filter((purchase) => {
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const expiryDate = new Date(purchase.expirationDate);
            expiryDate.setHours(0, 0, 0, 0);

            return expiryDate >= today;
          });

        // Find the highest-priced membership that has not expired.
        activeMemberships.sort((a, b) => b.price - a.price);

        setMembership(activeMemberships[0] ?? null);
      } catch (error: unknown) {
        setError(
          error instanceof Error ? error.message : "Something went wrong.",
        );
      } finally {
        setLoading(false);
      }
    }

    fetchMembership();
  }, [personId]);

  if (loading) {
    return (
      <div className="rounded-xl bg-white p-6 shadow-sm">
        <p className="text-gray-500">Loading membership...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#3D0066]">
          Membership Status
        </h2>
        <p className="mt-3 text-sm text-red-600">{error}</p>
      </div>
    );
  }

  if (!membership) {
    return (
      <div className="rounded-xl bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#3D0066]">
          Membership Status
        </h2>
        <p className="mt-2 text-gray-500">
          You currently have no active membership.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#3D0066]">
            Membership Status
          </h2>

          <p className="mt-2 text-sm text-gray-500">Expiration Date</p>

          <p className="mt-1 text-lg font-semibold text-gray-900">
            {formatDate(membership.expirationDate)}
          </p>
        </div>

        <span className="rounded-full bg-green-100 px-4 py-2 text-sm font-medium text-green-700">
          Active
        </span>
      </div>
    </div>
  );
}
