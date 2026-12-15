"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type BookingStatus = "PENDING" | "CONFIRMED" | "DECLINED";

interface InstructorSchedule {
  day_of_week: number;
  start_time: string;
  end_time: string;
}

interface Instructor {
  person_ID: string;
  full_name: string;
  schedules: InstructorSchedule[];
}

interface PTBooking {
  PT_booking_ID: string;
  instructor_ID: string;
  instructor_name: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  booking_status: BookingStatus;
}

function getErrorMessage(data: unknown, fallback: string): string {
  if (
    typeof data === "object" &&
    data !== null &&
    "message" in data &&
    typeof data.message === "string"
  ) {
    return data.message;
  }

  return fallback;
}

function getLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDate(date: string): string {
  return new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString("en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatTime(time: string): string {
  const [hours, minutes] = time.slice(0, 5).split(":").map(Number);
  const date = new Date();

  date.setHours(hours, minutes, 0, 0);

  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function getStatusStyle(status: BookingStatus): string {
  switch (status) {
    case "PENDING":
      return "bg-yellow-100 text-yellow-800";
    case "CONFIRMED":
      return "bg-green-100 text-green-800";
    case "DECLINED":
      return "bg-red-100 text-red-800";
  }
}

export default function PTBookingsPage() {
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [bookings, setBookings] = useState<PTBooking[]>([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [instructorId, setInstructorId] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");

  const fetchData = useCallback(async () => {
    try {
      const [instructorResponse, bookingResponse] = await Promise.all([
        fetch("/api/instructors/available"),
        fetch("/api/pt-bookings"),
      ]);

      const [instructorData, bookingData] = await Promise.all([
        instructorResponse.json(),
        bookingResponse.json(),
      ]);

      if (!instructorResponse.ok) {
        throw new Error(
          getErrorMessage(instructorData, "Failed to retrieve instructors."),
        );
      }

      if (!bookingResponse.ok) {
        throw new Error(
          getErrorMessage(bookingData, "Failed to retrieve PT bookings."),
        );
      }

      if (!Array.isArray(instructorData.instructors)) {
        throw new Error("Unexpected instructor API response.");
      }

      if (!Array.isArray(bookingData.bookings)) {
        throw new Error("Unexpected booking API response.");
      }

      setInstructors(instructorData.instructors);
      setBookings(bookingData.bookings);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading PT bookings.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;

    async function loadData() {
      try {
        const [instructorResponse, bookingResponse] = await Promise.all([
          fetch("/api/instructors/available"),
          fetch("/api/pt-bookings"),
        ]);

        const [instructorData, bookingData] = await Promise.all([
          instructorResponse.json(),
          bookingResponse.json(),
        ]);

        if (!instructorResponse.ok) {
          throw new Error(
            getErrorMessage(instructorData, "Failed to retrieve instructors."),
          );
        }

        if (!bookingResponse.ok) {
          throw new Error(
            getErrorMessage(bookingData, "Failed to retrieve PT bookings."),
          );
        }

        if (
          !Array.isArray(instructorData.instructors) ||
          !Array.isArray(bookingData.bookings)
        ) {
          throw new Error("One of the APIs returned an unexpected response.");
        }

        if (!ignore) {
          setInstructors(instructorData.instructors);
          setBookings(bookingData.bookings);
          setError("");
        }
      } catch (err) {
        if (!ignore) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong while loading PT bookings.",
          );
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      ignore = true;
    };
  }, []);

  const selectedInstructor = useMemo(
    () => instructors.find((item) => item.person_ID === instructorId),
    [instructors, instructorId],
  );

  const selectedDayOfWeek = date
    ? new Date(`${date}T00:00:00`).getDay() === 0
      ? 7
      : new Date(`${date}T00:00:00`).getDay()
    : null;

  const selectedDaySchedules =
    selectedInstructor && selectedDayOfWeek
      ? selectedInstructor.schedules.filter(
          (schedule) => schedule.day_of_week === selectedDayOfWeek,
        )
      : [];

  async function handleBooking(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccessMessage("");

    if (!instructorId || !date || !startTime) {
      setError("Please complete all booking fields.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/pt-bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          instructorId,
          date,
          startTime,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(data, "Failed to submit your PT booking."),
        );
      }

      setSuccessMessage(
        data.message ||
          "Your PT booking request has been submitted successfully.",
      );

      setInstructorId("");
      setDate("");
      setStartTime("");

      await fetchData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while submitting your booking.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F5F9] p-6">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-[#3D0066]">
            Book a Personal Trainer
          </h1>

          <p className="mt-2 text-gray-500">
            Choose an instructor and schedule your personal training session.
          </p>
        </div>

        {/* Notifications */}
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
            Loading instructors and bookings...
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-5">
            {/* Booking Form */}
            <section className="rounded-2xl bg-white p-6 shadow-sm lg:col-span-2">
              <h2 className="mb-2 text-lg font-bold text-[#3D0066]">
                New PT Booking
              </h2>

              <p className="mb-6 text-sm text-gray-500">
                Each personal training session lasts one hour.
              </p>

              {instructors.length === 0 ? (
                <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">
                  There are currently no active instructors available.
                </p>
              ) : (
                <form onSubmit={handleBooking} className="space-y-5">
                  {/* Instructor */}
                  <div>
                    <label
                      htmlFor="instructor"
                      className="mb-2 block text-sm font-semibold text-gray-800"
                    >
                      Select Instructor
                    </label>

                    <select
                      id="instructor"
                      required
                      value={instructorId}
                      onChange={(event) => {
                        setInstructorId(event.target.value);
                        setDate("");
                        setStartTime("");
                      }}
                      className="h-12 w-full rounded-xl border border-gray-300 bg-white px-4 text-gray-800 outline-none focus:border-[#510087] focus:ring-1 focus:ring-[#510087]"
                    >
                      <option value="">Choose an instructor</option>

                      {instructors.map((instructor) => (
                        <option
                          key={instructor.person_ID}
                          value={instructor.person_ID}
                        >
                          {instructor.full_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Date */}
                  <div>
                    <label
                      htmlFor="booking-date"
                      className="mb-2 block text-sm font-semibold text-gray-800"
                    >
                      Select Date
                    </label>

                    <input
                      id="booking-date"
                      type="date"
                      required
                      min={getLocalDateString(new Date())}
                      value={date}
                      onChange={(event) => {
                        setDate(event.target.value);
                        setStartTime("");
                      }}
                      disabled={!instructorId}
                      className="h-12 w-full rounded-xl border border-gray-300 bg-white px-4 text-gray-800 outline-none focus:border-[#510087] focus:ring-1 focus:ring-[#510087] disabled:bg-gray-100"
                    />
                  </div>

                  {/* Instructor Schedule */}
                  {date && (
                    <div className="rounded-xl bg-purple-50 p-4">
                      <p className="mb-2 text-sm font-semibold text-[#3D0066]">
                        Instructor{"'"}s Working Hours
                      </p>

                      {selectedDaySchedules.length > 0 ? (
                        <div className="space-y-2">
                          {selectedDaySchedules.map((schedule, index) => (
                            <p key={index} className="text-sm text-gray-700">
                              {formatTime(schedule.start_time)} –{" "}
                              {formatTime(schedule.end_time)}
                            </p>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-gray-600">
                          This instructor has no working schedule on the
                          selected day.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Start Time */}
                  <div>
                    <label
                      htmlFor="start-time"
                      className="mb-2 block text-sm font-semibold text-gray-800"
                    >
                      Session Start Time
                    </label>

                    <input
                      id="start-time"
                      type="time"
                      required
                      value={startTime}
                      onChange={(event) => setStartTime(event.target.value)}
                      disabled={selectedDaySchedules.length === 0}
                      className="h-12 w-full rounded-xl border border-gray-300 bg-white px-4 text-gray-800 outline-none focus:border-[#510087] focus:ring-1 focus:ring-[#510087] disabled:bg-gray-100"
                    />

                    <p className="mt-2 text-xs text-gray-500">
                      Choose a start time that allows the full one-hour session
                      to fit within the instructor{"'"}s working hours.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      !instructorId ||
                      !date ||
                      !startTime ||
                      selectedDaySchedules.length === 0
                    }
                    className="w-full rounded-xl bg-[#3D0066] px-4 py-3 font-semibold text-white transition hover:bg-[#510087] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting ? "Submitting..." : "Request PT Session"}
                  </button>
                </form>
              )}
            </section>

            {/* Existing Bookings */}
            <section className="lg:col-span-3">
              <div className="mb-5">
                <h2 className="text-lg font-bold text-[#3D0066]">
                  My PT Bookings
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  View the status of your personal training requests.
                </p>
              </div>

              {bookings.length === 0 ? (
                <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
                  <h3 className="font-semibold text-[#3D0066]">
                    No PT Bookings Yet
                  </h3>

                  <p className="mt-2 text-sm text-gray-500">
                    Your personal training bookings will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {bookings.map((booking) => (
                    <div
                      key={booking.PT_booking_ID}
                      className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm"
                    >
                      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                        <h3 className="text-lg font-bold text-[#3D0066]">
                          {booking.instructor_name}
                        </h3>

                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(
                            booking.booking_status,
                          )}`}
                        >
                          {booking.booking_status}
                        </span>
                      </div>

                      <div className="space-y-2 text-sm text-gray-600">
                        <p>
                          <span className="font-semibold text-gray-800">
                            Date:
                          </span>{" "}
                          {formatDate(booking.booking_date)}
                        </p>

                        <p>
                          <span className="font-semibold text-gray-800">
                            Time:
                          </span>{" "}
                          {formatTime(booking.start_time)} –{" "}
                          {formatTime(booking.end_time)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
