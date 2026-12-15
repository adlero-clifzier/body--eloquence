import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import CurrentMembership from "@/components/dashboard/CurrentMembership";

export default async function DashboardPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  return (
    <main className="min-h-screen bg-[#F7F5F9] p-6">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-2xl font-bold text-[#3D0066]">
          Welcome back, {session.fullName}!
        </h1>

        <p className="mt-2 text-gray-500">
          Here{"'"}s an overview of your membership.
        </p>

        <div className="mt-8">
          <CurrentMembership personId={session.personId} />
        </div>
      </div>
    </main>
  );
}
