"use client";

import { useCallback, useEffect, useState } from "react";

type BookingStatus = "PENDING" | "CONFIRMED" | "DECLINED" | null;

interface ClassItem {
  class_ID: string;
  class_name: string;
  class_size: number;
  date: string;
  start_time: string;
  end_time: string;
  instructor_name: string;
  facility_name: string;
  booking_count: number;
  available_seats: number;
  member_booking_status: BookingStatus;
}

export default function MemberClassesPage() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState("");

  const fetchClasses = useCallback(async () => {
    try {
      const response = await fetch("/api/classes");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to retrieve classes.");
      }

      setClasses(Array.isArray(data) ? data : (data.classes ?? []));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading classes.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;

    async function loadClasses() {
      try {
        const response = await fetch("/api/classes");
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to retrieve classes.");
        }

        if (!ignore) {
          setClasses(Array.isArray(data) ? data : (data.classes ?? []));
          setError("");
        }
      } catch (err) {
        if (!ignore) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong while loading classes.",
          );
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadClasses();

    return () => {
      ignore = true;
    };
  }, []);

  async function handleBooking(classId: string) {
    try {
      setBookingId(classId);
      setError("");
      setSuccessMessage("");

      const response = await fetch("/api/class-bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ classId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to book this class.");
      }

      setSuccessMessage(
        data.message || "Your class booking request has been submitted.",
      );

      setTimeout(() => {
        setSuccessMessage("");
      }, 4000);

      await fetchClasses();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while booking this class.",
      );
    } finally {
      setBookingId(null);
    }
  }

  function formatDate(date: string) {
    return new Date(`${date}T00:00:00`).toLocaleDateString("en-US", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  function formatTime(time: string) {
    const [hours, minutes] = time.split(":");
    const date = new Date();
    date.setHours(Number(hours), Number(minutes), 0, 0);

    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  }

  function getStatusStyle(status: BookingStatus) {
    switch (status) {
      case "PENDING":
        return "bg-yellow-100 text-yellow-800";
      case "CONFIRMED":
        return "bg-green-100 text-green-800";
      case "DECLINED":
        return "bg-red-100 text-red-800";
      default:
        return "";
    }
  }

  function getBookingButton(item: ClassItem) {
    const isFull = item.available_seats <= 0;
    const isBooking = bookingId === item.class_ID;

    if (item.member_booking_status === "PENDING") {
      return (
        <button
          disabled
          className="w-full rounded-xl bg-yellow-100 px-4 py-3 font-semibold text-yellow-800"
        >
          Awaiting Approval
        </button>
      );
    }

    if (item.member_booking_status === "CONFIRMED") {
      return (
        <button
          disabled
          className="w-full rounded-xl bg-green-100 px-4 py-3 font-semibold text-green-800"
        >
          Already Booked
        </button>
      );
    }

    if (isFull) {
      return (
        <button
          disabled
          className="w-full cursor-not-allowed rounded-xl bg-gray-200 px-4 py-3 font-semibold text-gray-500"
        >
          Class Full
        </button>
      );
    }

    return (
      <button
        onClick={() => handleBooking(item.class_ID)}
        disabled={isBooking}
        className="w-full rounded-xl bg-[#3D0066] px-4 py-3 font-semibold text-white transition hover:bg-[#510087] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isBooking
          ? "Submitting..."
          : item.member_booking_status === "DECLINED"
            ? "Book Again"
            : "Book Class"}
      </button>
    );
  }

  return (
    <main className="min-h-screen bg-[#F7F5F9] p-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-[#3D0066]">Browse Classes</h1>
          <p className="mt-2 text-gray-500">
            Discover upcoming fitness classes and reserve your spot.
          </p>
        </div>

        {successMessage && (
          <div className="mb-6 rounded-xl border border-green-200 bg-green-50 p-4 text-green-800">
            {successMessage}
          </div>
        )}

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-16 text-center text-gray-500">
            Loading classes...
          </div>
        ) : classes.length === 0 ? (
          <div className="rounded-2xl bg-white p-12 text-center shadow-sm">
            <h2 className="text-lg font-semibold text-[#3D0066]">
              No Upcoming Classes
            </h2>
            <p className="mt-2 text-gray-500">
              There are currently no upcoming classes available.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {classes.map((item) => (
              <div
                key={item.class_ID}
                className="flex flex-col rounded-2xl border border-gray-100 bg-white p-6 shadow-sm"
              >
                <div className="mb-4 flex items-start justify-between gap-3">
                  <h2 className="text-xl font-bold text-[#3D0066]">
                    {item.class_name}
                  </h2>

                  {item.member_booking_status && (
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(
                        item.member_booking_status,
                      )}`}
                    >
                      {item.member_booking_status}
                    </span>
                  )}
                </div>

                <div className="mb-6 flex-1 space-y-3 text-sm text-gray-600">
                  <p>
                    <span className="font-semibold text-gray-800">
                      Instructor:
                    </span>{" "}
                    {item.instructor_name}
                  </p>

                  <p>
                    <span className="font-semibold text-gray-800">
                      Facility:
                    </span>{" "}
                    {item.facility_name}
                  </p>

                  <p>
                    <span className="font-semibold text-gray-800">Date:</span>{" "}
                    {formatDate(item.date)}
                  </p>

                  <p>
                    <span className="font-semibold text-gray-800">Time:</span>{" "}
                    {formatTime(item.start_time)} – {formatTime(item.end_time)}
                  </p>

                  <div className="border-t border-gray-100 pt-3">
                    <div className="mb-2 flex justify-between">
                      <span className="font-semibold text-gray-800">
                        Available Seats
                      </span>
                      <span
                        className={
                          item.available_seats > 0
                            ? "font-semibold text-green-700"
                            : "font-semibold text-red-600"
                        }
                      >
                        {item.available_seats} / {item.class_size}
                      </span>
                    </div>

                    <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full rounded-full bg-[#510087]"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              0,
                              ((item.class_size - item.available_seats) /
                                item.class_size) *
                                100,
                            ),
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {getBookingButton(item)}
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
