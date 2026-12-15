"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type BookingStatus = "PENDING" | "CONFIRMED" | "DECLINED";
type BookingFilter = "ALL" | BookingStatus;

interface PTBooking {
  PT_booking_ID: string;
  member_ID: string;
  member_name: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  booking_status: BookingStatus;
  created_at: string;
}

const COLORS = {
  purple: "#510087",
  deepPurple: "#3D0066",
  yellow: "#FDC500",
  background: "#F7F5F9",
};

function formatDate(dateString: string) {
  const [year, month, day] = dateString.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatTime(timeString: string) {
  const [hours, minutes] = timeString.split(":").map(Number);

  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function StatusBadge({ status }: { status: BookingStatus }) {
  const styles: Record<BookingStatus, string> = {
    PENDING: "bg-amber-100 text-amber-700",
    CONFIRMED: "bg-green-100 text-green-700",
    DECLINED: "bg-red-100 text-red-700",
  };

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export default function InstructorPTBookingsPage() {
  const [bookings, setBookings] = useState<PTBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [filter, setFilter] = useState<BookingFilter>("ALL");
  const [processingId, setProcessingId] = useState<string | null>(null);

  // ============================================================
  // INITIAL DATA FETCH
  // Keep state updates inside Promise callbacks to avoid
  // React's set-state-in-effect lint error.
  // ============================================================

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/instructor-pt-bookings", {
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to retrieve bookings.");
        }

        return data;
      })
      .then((data) => {
        setBookings(data.bookings || []);
        setError("");
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;

        setError(
          err instanceof Error ? err.message : "Failed to retrieve bookings.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, []);

  // ============================================================
  // REFRESH BOOKINGS
  // ============================================================

  const fetchBookings = useCallback(async () => {
    try {
      setError("");

      const response = await fetch("/api/instructor-pt-bookings");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to retrieve bookings.");
      }

      setBookings(data.bookings || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to retrieve bookings.",
      );
    }
  }, []);

  // ============================================================
  // CONFIRM OR DECLINE BOOKING
  // ============================================================

  async function handleBookingAction(
    bookingId: string,
    action: "CONFIRM" | "DECLINE",
  ) {
    if (action === "DECLINE") {
      const confirmed = window.confirm(
        "Are you sure you want to decline this PT booking?",
      );

      if (!confirmed) return;
    }

    try {
      setProcessingId(bookingId);
      setActionError("");

      const response = await fetch("/api/instructor-pt-bookings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ptBookingId: bookingId,
          action,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to update booking.");
      }

      await fetchBookings();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Something went wrong while updating the booking.",
      );
    } finally {
      setProcessingId(null);
    }
  }

  // ============================================================
  // SUMMARY AND FILTERING
  // ============================================================

  const summary = useMemo(
    () => ({
      total: bookings.length,
      pending: bookings.filter((b) => b.booking_status === "PENDING").length,
      confirmed: bookings.filter((b) => b.booking_status === "CONFIRMED")
        .length,
      declined: bookings.filter((b) => b.booking_status === "DECLINED").length,
    }),
    [bookings],
  );

  const filteredBookings = useMemo(() => {
    if (filter === "ALL") return bookings;

    return bookings.filter((booking) => booking.booking_status === filter);
  }, [bookings, filter]);

  const summaryCards = [
    {
      label: "Total Bookings",
      value: summary.total,
      color: "text-gray-900",
    },
    {
      label: "Pending",
      value: summary.pending,
      color: "text-amber-600",
    },
    {
      label: "Confirmed",
      value: summary.confirmed,
      color: "text-green-600",
    },
    {
      label: "Declined",
      value: summary.declined,
      color: "text-red-600",
    },
  ];

  // ============================================================
  // PAGE
  // ============================================================

  return (
    <main
      className="min-h-screen p-5 md:p-8"
      style={{ backgroundColor: COLORS.background }}
    >
      <div className="mx-auto max-w-7xl">
        {/* Header */}
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p
              className="mb-2 text-xs font-bold tracking-[0.18em]"
              style={{ color: COLORS.purple }}
            >
              BODY ELOQUENCE
            </p>

            <h1
              className="text-2xl font-bold md:text-3xl"
              style={{ color: COLORS.deepPurple }}
            >
              PT Bookings
            </h1>

            <p className="mt-2 text-sm text-gray-500">
              Review and manage your personal training sessions.
            </p>
          </div>

          <button
            onClick={fetchBookings}
            disabled={loading}
            className="rounded-xl border border-purple-200 bg-white px-5 py-3 text-sm font-semibold text-purple-800 transition hover:bg-purple-50 disabled:opacity-50"
          >
            ↻ Refresh
          </button>
        </div>

        {/* Summary Cards */}
        <section className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {summaryCards.map((card) => (
            <div
              key={card.label}
              className="rounded-2xl border border-purple-100 bg-white p-5 shadow-sm"
            >
              <p className="text-sm font-medium text-gray-500">{card.label}</p>

              <p className={`mt-2 text-3xl font-bold ${card.color}`}>
                {card.value}
              </p>
            </div>
          ))}
        </section>

        {/* Error Messages */}
        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {actionError && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {actionError}
          </div>
        )}

        {/* Booking List */}
        <section className="overflow-hidden rounded-2xl border border-purple-100 bg-white shadow-sm">
          {/* Section Header */}
          <div className="flex flex-col justify-between gap-4 border-b border-gray-100 p-5 md:flex-row md:items-center">
            <div>
              <h2
                className="text-lg font-bold"
                style={{ color: COLORS.deepPurple }}
              >
                Booking Requests
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                View all personal training booking requests.
              </p>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap gap-2">
              {(
                ["ALL", "PENDING", "CONFIRMED", "DECLINED"] as BookingFilter[]
              ).map((option) => (
                <button
                  key={option}
                  onClick={() => setFilter(option)}
                  className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                    filter === option
                      ? "bg-purple-800 text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-purple-50"
                  }`}
                >
                  {option === "ALL" ? "All" : option}
                </button>
              ))}
            </div>
          </div>

          {/* Content */}
          {loading ? (
            <div className="p-12 text-center text-sm text-gray-500">
              Loading bookings...
            </div>
          ) : filteredBookings.length === 0 ? (
            <div className="p-12 text-center">
              <div className="mb-3 text-4xl">◷</div>

              <h3 className="font-semibold text-gray-800">No bookings found</h3>

              <p className="mt-1 text-sm text-gray-500">
                {filter === "ALL"
                  ? "You don't have any PT bookings yet."
                  : `There are no ${filter.toLowerCase()} bookings.`}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filteredBookings.map((booking) => (
                <article
                  key={booking.PT_booking_ID}
                  className="p-5 transition hover:bg-purple-50/30"
                >
                  <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
                    {/* Member and Booking Details */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <h3 className="text-base font-bold text-gray-900">
                          {booking.member_name}
                        </h3>

                        <StatusBadge status={booking.booking_status} />
                      </div>

                      <div className="mt-3 flex flex-col gap-2 text-sm text-gray-600 sm:flex-row sm:flex-wrap sm:gap-5">
                        <div className="flex items-center gap-2">
                          <span>📅</span>
                          <span>{formatDate(booking.booking_date)}</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span>🕒</span>
                          <span>
                            {formatTime(booking.start_time)} –{" "}
                            {formatTime(booking.end_time)}
                          </span>
                        </div>
                      </div>

                      <p className="mt-3 text-xs text-gray-400">
                        Booking ID: {booking.PT_booking_ID}
                      </p>
                    </div>

                    {/* Actions */}
                    {booking.booking_status === "PENDING" && (
                      <div className="flex shrink-0 gap-2">
                        <button
                          onClick={() =>
                            handleBookingAction(
                              booking.PT_booking_ID,
                              "CONFIRM",
                            )
                          }
                          disabled={processingId !== null}
                          className="rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {processingId === booking.PT_booking_ID
                            ? "Processing..."
                            : "Confirm"}
                        </button>

                        <button
                          onClick={() =>
                            handleBookingAction(
                              booking.PT_booking_ID,
                              "DECLINE",
                            )
                          }
                          disabled={processingId !== null}
                          className="rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Footer Note */}
        <p className="mt-5 text-xs text-gray-400">
          Only pending bookings can be confirmed or declined.
        </p>
      </div>
    </main>
  );
}
