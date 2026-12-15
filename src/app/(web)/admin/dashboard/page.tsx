import Link from "next/link";
import { getSession } from "@/lib/auth";

const dashboardMenus = [
  {
    title: "People Management",
    description: "Manage gym members, employees, and instructors.",
    href: "/admin/people/members",
    icon: "♙",
  },
  {
    title: "Membership",
    description: "Manage membership plans, pricing, and availability.",
    href: "/admin/membership",
    icon: "◇",
  },
  {
    title: "Class Management",
    description: "Create classes, assign instructors, and manage schedules.",
    href: "/admin/classes/management",
    icon: "▦",
  },
  {
    title: "Class Bookings",
    description: "Review and manage member class bookings.",
    href: "/admin/classes/bookings",
    icon: "▤",
  },
  {
    title: "Facilities",
    description: "Manage the gym's available facilities.",
    href: "/admin/facilities",
    icon: "⌂",
  },
  {
    title: "Products",
    description: "Manage products and their availability.",
    href: "/admin/products",
    icon: "◇",
  },
  {
    title: "Transactions",
    description: "View and manage recorded transactions.",
    href: "/admin/transactions",
    icon: "▤",
  },
];

export default async function DashboardPage() {
  const session = await getSession();

  return (
    <main className="min-h-screen bg-[#F7F5F9] px-6 py-8 lg:px-10">
      <div className="mx-auto max-w-7xl">
        {/* Welcome Header */}
        <header>
          <p className="text-sm font-medium text-[#510087]">
            ADMINISTRATOR PORTAL
          </p>

          <h1 className="mt-2 text-3xl font-bold text-[#3D0066]">
            Welcome back, {session?.fullName}!
          </h1>

          <p className="mt-2 text-gray-500">
            Manage your gym operations from one place.
          </p>
        </header>

        {/* Dashboard Overview */}
        <section className="mt-10">
          <h2 className="text-xl font-bold text-[#3D0066]">
            Administrative Overview
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Select an area below to manage your gym operations.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {dashboardMenus.map((menu) => (
              <Link
                key={menu.title}
                href={menu.href}
                className="group rounded-xl border border-purple-100 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-[#510087] hover:shadow-md"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-100 text-2xl text-[#510087] transition group-hover:bg-[#510087] group-hover:text-white">
                  {menu.icon}
                </div>

                <h3 className="mt-5 text-lg font-bold text-[#3D0066]">
                  {menu.title}
                </h3>

                <p className="mt-2 text-sm leading-relaxed text-gray-500">
                  {menu.description}
                </p>

                <p className="mt-5 text-sm font-semibold text-[#510087]">
                  Manage section →
                </p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
