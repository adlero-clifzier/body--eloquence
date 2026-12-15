import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import Sidebar from "@/components/dashboard/Sidebar";

export default async function MemberLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  if (session.role !== "EMPLOYEE") {
    redirect("/login");
  }

  return (
    <div className="flex min-h-screen bg-[#F7F5F9]">
      <Sidebar fullName={session.fullName} role={session.role} />

      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
