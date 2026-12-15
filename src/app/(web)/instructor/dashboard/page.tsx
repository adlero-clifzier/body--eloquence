"use client";

import Link from "next/link";

const COLORS = {
  purple: "#510087",
  deepPurple: "#3D0066",
  yellow: "#FDC500",
  background: "#F7F5F9",
};

export default function InstructorDashboardPage() {
  return (
    <main
      className="min-h-screen p-5 md:p-8"
      style={{ backgroundColor: COLORS.background }}
    >
      <div className="mx-auto max-w-7xl">
        {/* Page Heading */}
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
          Instructor Dashboard
        </h1>

        <p className="mt-2 text-sm text-gray-500">
          Manage your personal training sessions.
        </p>

        {/* Dashboard Options */}
        <section className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <Link
            href="/instructor/classes"
            className="group rounded-2xl border bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
            style={{ borderColor: "#E9E1EF" }}
          >
            <div
              className="flex h-14 w-14 items-center justify-center rounded-xl text-2xl"
              style={{
                backgroundColor: "#F4ECF9",
                color: COLORS.purple,
              }}
            >
              ◷
            </div>

            <h2
              className="mt-5 text-lg font-bold"
              style={{ color: COLORS.deepPurple }}
            >
              PT Bookings
            </h2>

            <p className="mt-2 text-sm leading-6 text-gray-500">
              Review personal training requests and manage pending bookings.
            </p>

            <div
              className="mt-6 flex items-center gap-2 text-sm font-semibold"
              style={{ color: COLORS.purple }}
            >
              Open bookings
              <span className="transition group-hover:translate-x-1">→</span>
            </div>

            <div
              className="mt-5 h-1 w-12 rounded-full"
              style={{ backgroundColor: COLORS.yellow }}
            />
          </Link>
        </section>
      </div>
    </main>
  );
}
