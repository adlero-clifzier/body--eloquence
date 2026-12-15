"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type BookingStatus = "PENDING" | "CONFIRMED" | "DECLINED";

interface ClassBooking {
  class_booking_ID: string;
  class_ID: string;
  member_ID: string;
  member_name: string;
  class_name: string;
  instructor_name: string;
  facility_name: string;
  date: string;
  start_time: string;
  end_time: string;
  booking_status: BookingStatus;
  class_size: number;
  booking_count: number;
  created_at: string;
}

type StatusFilter = "ALL" | BookingStatus;

const COLORS = {
  title: "#3D0066",
  purple: "#510087",
  background: "#F7F5F9",
  border: "#E9E1EF",
};

function formatDate(date: string) {
  if (!date) return "-";

  const parsed = new Date(`${date}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) return date;

  return parsed.toLocaleDateString("en-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTime(time: string) {
  if (!time) return "-";

  const [hours, minutes] = time.split(":");
  const date = new Date();

  date.setHours(Number(hours), Number(minutes), 0, 0);

  return date.toLocaleTimeString("en-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatStatus(status: BookingStatus) {
  switch (status) {
    case "PENDING":
      return {
        label: "Pending",
        background: "#FFF5DF",
        color: "#A56800",
      };

    case "CONFIRMED":
      return {
        label: "Confirmed",
        background: "#E7F6EC",
        color: "#247A42",
      };

    case "DECLINED":
      return {
        label: "Declined",
        background: "#FDECEC",
        color: "#B42318",
      };
  }
}

export default function ClassBookingsPage() {
  const [bookings, setBookings] = useState<ClassBooking[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // ============================================================
  // FETCH BOOKINGS
  // ============================================================

  const fetchBookings = useCallback(async () => {
    try {
      const response = await fetch("/api/admin-class-bookings", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to retrieve bookings.");
      }

      setBookings(data.bookings ?? []);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while retrieving bookings.",
      );
    }
  }, []);

  // Initial fetch: keep state updates inside asynchronous callbacks.
  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/admin-class-bookings", {
      method: "GET",
      cache: "no-store",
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
        setBookings(data.bookings ?? []);
        setError("");
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong while retrieving bookings.",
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

  const handleRefresh = async () => {
    setRefreshing(true);

    try {
      await fetchBookings();
    } finally {
      setRefreshing(false);
    }
  };

  // ============================================================
  // UPDATE BOOKING STATUS
  // ============================================================

  const updateBookingStatus = async (
    bookingId: string,
    bookingStatus: "CONFIRMED" | "DECLINED",
  ) => {
    const action = bookingStatus === "CONFIRMED" ? "approve" : "decline";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} this class booking?`,
    );

    if (!confirmed) return;

    setProcessingId(bookingId);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin-class-bookings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          bookingId,
          bookingStatus,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || `Failed to ${action} booking.`);
      }

      setSuccess(data.message || `Booking ${action}d successfully.`);

      await fetchBookings();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Something went wrong while trying to ${action} this booking.`,
      );
    } finally {
      setProcessingId(null);
    }
  };

  // ============================================================
  // FILTER BOOKINGS
  // ============================================================

  const filteredBookings = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return bookings.filter((booking) => {
      const matchesStatus =
        statusFilter === "ALL" || booking.booking_status === statusFilter;

      const matchesSearch =
        !keyword ||
        [
          booking.member_name,
          booking.class_name,
          booking.instructor_name,
          booking.facility_name,
        ].some((value) => value?.toLowerCase().includes(keyword));

      return matchesStatus && matchesSearch;
    });
  }, [bookings, search, statusFilter]);

  // ============================================================
  // BOOKING COUNTS
  // ============================================================

  const counts = useMemo(() => {
    return {
      all: bookings.length,
      pending: bookings.filter(
        (booking) => booking.booking_status === "PENDING",
      ).length,
      confirmed: bookings.filter(
        (booking) => booking.booking_status === "CONFIRMED",
      ).length,
      declined: bookings.filter(
        (booking) => booking.booking_status === "DECLINED",
      ).length,
    };
  }, [bookings]);

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <main
      className="min-h-screen p-5 md:p-8"
      style={{ backgroundColor: COLORS.background }}
    >
      <div className="mx-auto max-w-7xl space-y-7">
        {/* PAGE HEADER */}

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
            Class Bookings
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            Review and manage member bookings for your scheduled classes.
          </p>
        </div>

        {/* NOTIFICATIONS */}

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

        {success && (
          <div
            className="flex items-start justify-between gap-3 rounded-xl border p-4 text-sm"
            style={{
              borderColor: "#BDE5C8",
              backgroundColor: "#EFFAF2",
              color: "#247A42",
            }}
          >
            <span>{success}</span>

            <button
              onClick={() => setSuccess("")}
              className="font-bold"
              aria-label="Dismiss success"
            >
              ×
            </button>
          </div>
        )}

        {/* SUMMARY CARDS */}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: "Total Bookings",
              value: counts.all,
              color: "#510087",
            },
            {
              label: "Pending",
              value: counts.pending,
              color: "#A56800",
            },
            {
              label: "Confirmed",
              value: counts.confirmed,
              color: "#247A42",
            },
            {
              label: "Declined",
              value: counts.declined,
              color: "#B42318",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border bg-white p-4 shadow-sm"
              style={{ borderColor: COLORS.border }}
            >
              <p className="text-xs font-medium text-gray-500">{item.label}</p>

              <p
                className="mt-2 text-2xl font-bold"
                style={{ color: item.color }}
              >
                {loading ? "—" : item.value}
              </p>
            </div>
          ))}
        </div>

        {/* BOOKING DIRECTORY */}

        <section
          className="overflow-hidden rounded-2xl border bg-white shadow-sm"
          style={{ borderColor: COLORS.border }}
        >
          {/* DIRECTORY HEADER */}

          <div
            className="flex flex-col justify-between gap-4 border-b p-5 md:flex-row md:items-center"
            style={{ borderColor: COLORS.border }}
          >
            <div>
              <h2 className="text-lg font-bold" style={{ color: COLORS.title }}>
                Booking Directory
              </h2>

              <p className="mt-1 text-xs text-gray-500">
                View and manage all member class reservations.
              </p>
            </div>

            <button
              onClick={handleRefresh}
              disabled={refreshing || loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition hover:bg-purple-50 disabled:cursor-not-allowed disabled:opacity-50"
              style={{
                borderColor: COLORS.border,
                color: COLORS.purple,
              }}
            >
              <span className={refreshing ? "animate-spin" : ""}>↻</span>

              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {/* SEARCH AND FILTERS */}

          <div
            className="flex flex-col gap-3 border-b p-5 lg:flex-row lg:items-center lg:justify-between"
            style={{ borderColor: COLORS.border }}
          >
            <div className="relative w-full lg:max-w-md">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                ⌕
              </span>

              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search member, class, instructor..."
                className="w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-purple-500 focus:ring-2 focus:ring-purple-100"
                style={{ borderColor: COLORS.border }}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["ALL", "All"],
                  ["PENDING", "Pending"],
                  ["CONFIRMED", "Confirmed"],
                  ["DECLINED", "Declined"],
                ] as [StatusFilter, string][]
              ).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setStatusFilter(value)}
                  className="rounded-lg px-3 py-2 text-xs font-semibold transition"
                  style={{
                    backgroundColor:
                      statusFilter === value ? COLORS.purple : "#F4ECF9",
                    color: statusFilter === value ? "#FFFFFF" : COLORS.purple,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* BOOKINGS TABLE */}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead style={{ backgroundColor: "#FBF9FC" }}>
                <tr
                  className="border-b text-xs uppercase tracking-wide text-gray-500"
                  style={{ borderColor: COLORS.border }}
                >
                  <th className="px-5 py-4 font-semibold">Member</th>

                  <th className="px-5 py-4 font-semibold">Class</th>

                  <th className="px-5 py-4 font-semibold">Instructor</th>

                  <th className="px-5 py-4 font-semibold">Date & Time</th>

                  <th className="px-5 py-4 font-semibold">Bookings</th>

                  <th className="px-5 py-4 font-semibold">Status</th>

                  <th className="px-5 py-4 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-16 text-center text-gray-400"
                    >
                      Loading class bookings...
                    </td>
                  </tr>
                ) : filteredBookings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <div className="text-3xl">📋</div>

                      <p className="mt-3 font-semibold text-gray-700">
                        No bookings found
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        Try changing your search or status filter.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredBookings.map((booking) => {
                    const status = formatStatus(booking.booking_status);

                    const isProcessing =
                      processingId === booking.class_booking_ID;

                    return (
                      <tr
                        key={booking.class_booking_ID}
                        className="border-b transition hover:bg-purple-50/40"
                        style={{ borderColor: "#F0EBF3" }}
                      >
                        {/* MEMBER */}

                        <td className="px-5 py-4">
                          <p className="font-semibold text-gray-800">
                            {booking.member_name}
                          </p>

                          <p className="mt-1 text-xs text-gray-400">
                            {booking.member_ID}
                          </p>
                        </td>

                        {/* CLASS */}

                        <td className="px-5 py-4">
                          <p className="font-semibold text-gray-800">
                            {booking.class_name}
                          </p>

                          <p className="mt-1 text-xs text-gray-400">
                            {booking.facility_name}
                          </p>
                        </td>

                        {/* INSTRUCTOR */}

                        <td className="px-5 py-4 text-gray-600">
                          {booking.instructor_name}
                        </td>

                        {/* DATE AND TIME */}

                        <td className="px-5 py-4">
                          <p className="font-medium text-gray-700">
                            {formatDate(booking.date)}
                          </p>

                          <p className="mt-1 text-xs text-gray-400">
                            {formatTime(booking.start_time)} –{" "}
                            {formatTime(booking.end_time)}
                          </p>
                        </td>

                        {/* CAPACITY */}

                        <td className="px-5 py-4">
                          <span className="font-semibold text-gray-700">
                            {booking.booking_count}
                          </span>

                          <span className="text-gray-400">
                            {" "}
                            / {booking.class_size}
                          </span>
                        </td>

                        {/* STATUS */}

                        <td className="px-5 py-4">
                          <span
                            className="inline-flex rounded-full px-3 py-1 text-xs font-semibold"
                            style={{
                              backgroundColor: status.background,
                              color: status.color,
                            }}
                          >
                            {status.label}
                          </span>
                        </td>

                        {/* ACTIONS */}

                        <td className="px-5 py-4">
                          {booking.booking_status === "PENDING" ? (
                            <div className="flex justify-end gap-2">
                              <button
                                onClick={() =>
                                  updateBookingStatus(
                                    booking.class_booking_ID,
                                    "CONFIRMED",
                                  )
                                }
                                disabled={isProcessing}
                                className="rounded-lg px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                                style={{
                                  backgroundColor: "#247A42",
                                }}
                              >
                                {isProcessing ? "..." : "Approve"}
                              </button>

                              <button
                                onClick={() =>
                                  updateBookingStatus(
                                    booking.class_booking_ID,
                                    "DECLINED",
                                  )
                                }
                                disabled={isProcessing}
                                className="rounded-lg border px-3 py-2 text-xs font-semibold transition hover:bg-red-50 disabled:opacity-50"
                                style={{
                                  borderColor: "#F0CACA",
                                  color: "#B42318",
                                }}
                              >
                                Decline
                              </button>
                            </div>
                          ) : (
                            <div className="text-right text-xs text-gray-400">
                              No actions available
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* TABLE FOOTER */}

          {!loading && (
            <div
              className="flex flex-col justify-between gap-2 border-t px-5 py-4 text-xs text-gray-500 sm:flex-row sm:items-center"
              style={{ borderColor: COLORS.border }}
            >
              <span>
                Showing {filteredBookings.length} of {bookings.length} bookings
              </span>

              <span>
                {counts.pending} booking
                {counts.pending === 1 ? "" : "s"} awaiting approval
              </span>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
