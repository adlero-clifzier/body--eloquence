import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

const dashboardMenus = [
  {
    title: "Transactions",
    description: "View and manage recorded gym transactions.",
    href: "/cashier/transactions",
    icon: "▤",
  },
];

export default async function DashboardPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  return (
    <main className="min-h-screen bg-[#F7F5F9] px-6 py-8 lg:px-10">
      <div className="mx-auto max-w-7xl">
        {/* Welcome Header */}
        <header>
          <p className="text-sm font-medium text-[#510087]">CASHIER PORTAL</p>

          <h1 className="mt-2 text-3xl font-bold text-[#3D0066]">
            Welcome back, {session.fullName}!
          </h1>

          <p className="mt-2 text-gray-500">
            Manage gym transactions and payments from one place.
          </p>
        </header>

        {/* Dashboard Overview */}
        <section className="mt-10">
          <h2 className="text-xl font-bold text-[#3D0066]">Cashier Overview</h2>

          <p className="mt-1 text-sm text-gray-500">
            Select an area below to manage your responsibilities.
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
