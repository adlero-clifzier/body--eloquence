import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export default async function DashboardPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  return (
    <main className="min-h-screen bg-[#F7F5F9] p-6">
      <div className="mx-auto max-w-6xl">
        <p className="text-sm font-medium text-[#510087]">EMPLOYEE PORTAL</p>

        <h1 className="mt-2 text-2xl font-bold text-[#3D0066]">
          Hi, {session.fullName}!
        </h1>

        <p className="mt-2 text-gray-500">
          Welcome to Body Eloquence. Hope you have a great day!
        </p>
      </div>
    </main>
  );
}
