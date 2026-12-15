"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";

type UserRole = "ADMIN" | "CASHIER" | "EMPLOYEE" | "INSTRUCTOR" | "MEMBER";

type SidebarProps = {
  fullName: string;
  role: UserRole;
};

type NavigationItem = {
  label: string;
  href: string;
  icon: string;
  children?: {
    label: string;
    href: string;
  }[];
};

const navigation: Record<UserRole, NavigationItem[]> = {
  MEMBER: [
    { label: "Dashboard", href: "/member/dashboard", icon: "⌂" },
    { label: "Membership", href: "/member/membership", icon: "◇" },
    { label: "Classes", href: "/member/classes", icon: "▦" },
    {
      label: "Personal Training",
      href: "/member/personal-training",
      icon: "◎",
    },
  ],

  ADMIN: [
    { label: "Dashboard", href: "/admin/dashboard", icon: "⌂" },
    {
      label: "People",
      href: "/admin/people",
      icon: "♙",
      children: [
        { label: "Members", href: "/admin/people/members" },
        { label: "Employees", href: "/admin/people/employees" },
        {
          label: "Specialties",
          href: "/admin/people/specialties",
        },
      ],
    },
    { label: "Membership", href: "/admin/membership", icon: "◇" },
    {
      label: "Classes",
      href: "/admin/classes",
      icon: "▦",
      children: [
        { label: "Class Management", href: "/admin/classes/management" },
        { label: "Class Bookings", href: "/admin/classes/bookings" },
      ],
    },
    { label: "Facilities", href: "/admin/facilities", icon: "⌂" },
    { label: "Products", href: "/admin/products", icon: "◇" },
    { label: "Transactions", href: "/admin/transactions", icon: "▤" },
  ],

  CASHIER: [
    { label: "Dashboard", href: "/cashier/dashboard", icon: "⌂" },
    { label: "Transactions", href: "/cashier/transactions", icon: "▤" },
  ],

  EMPLOYEE: [{ label: "Dashboard", href: "/employee/dashboard", icon: "⌂" }],

  INSTRUCTOR: [
    { label: "Dashboard", href: "/instructor/dashboard", icon: "⌂" },
    { label: "My Classes", href: "/instructor/classes", icon: "▦" },
  ],
};

export default function Sidebar({ fullName, role }: SidebarProps) {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [expandedMenus, setExpandedMenus] = useState<string[]>([]);

  const pathname = usePathname();
  const router = useRouter();

  const roleLabel = role.charAt(0) + role.slice(1).toLowerCase();

  function toggleMenu(label: string) {
    setExpandedMenus((previous) =>
      previous.includes(label)
        ? previous.filter((item) => item !== label)
        : [...previous, label],
    );
  }

  async function handleLogout() {
    try {
      setLoggingOut(true);

      const response = await fetch("/api/logout", {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error("Unable to log out.");
      }

      router.replace("/login");
      router.refresh();
    } catch (error) {
      console.error(error);
      alert("Something went wrong while logging out. Please try again.");
      setLoggingOut(false);
    }
  }

  const initials = fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <aside className="flex h-screen w-72 shrink-0 flex-col bg-[#3D0066] text-white">
      {/* Logo */}
      <div className="flex h-28 items-center justify-center border-b border-white/15 bg-[#F7F5F9] px-6 py-5">
        <Image
          src="/body-eloquence-large-logo.png"
          alt="Body Eloquence"
          width={1000}
          height={350}
          priority
          className="h-auto w-full max-w-[210px] object-contain"
        />
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-3 overflow-y-auto px-4 py-7">
        <p className="mb-5 px-3 text-xs font-semibold uppercase tracking-widest text-purple-300">
          {roleLabel} Portal
        </p>

        {navigation[role].map((item) => {
          const hasChildren = Boolean(item.children?.length);

          const isActive =
            pathname === item.href ||
            pathname.startsWith(`${item.href}/`) ||
            Boolean(
              item.children?.some(
                (child) =>
                  pathname === child.href ||
                  pathname.startsWith(`${child.href}/`),
              ),
            );

          const isExpanded = expandedMenus.includes(item.label) || isActive;

          if (!hasChildren) {
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-4 rounded-xl px-4 py-3.5 text-sm font-medium transition ${
                  isActive
                    ? "bg-[#FFD500] text-[#3D0066] shadow-md"
                    : "text-purple-100 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="w-5 text-center text-lg">{item.icon}</span>
                {item.label}
              </Link>
            );
          }

          return (
            <div key={item.href}>
              {/* Parent menu */}
              <button
                type="button"
                onClick={() => toggleMenu(item.label)}
                aria-expanded={isExpanded}
                className={`flex w-full items-center gap-4 rounded-xl px-4 py-3.5 text-left text-sm font-medium transition ${
                  isActive
                    ? "bg-white/10 text-white"
                    : "text-purple-100 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="w-5 text-center text-lg">{item.icon}</span>

                <span className="flex-1">{item.label}</span>

                <span className="text-xs transition-transform">
                  {isExpanded ? "⌄" : "›"}
                </span>
              </button>

              {/* Submenu */}
              {isExpanded && (
                <div className="ml-6 mt-3 space-y-2 border-l-2 border-white/20 py-1 pl-4">
                  {item.children?.map((child) => {
                    const childActive =
                      pathname === child.href ||
                      pathname.startsWith(`${child.href}/`);

                    return (
                      <Link
                        key={child.href}
                        href={child.href}
                        className={`flex items-center rounded-lg px-4 py-3 text-sm transition ${
                          childActive
                            ? "bg-[#FFD500] font-semibold text-[#3D0066] shadow-sm"
                            : "text-purple-200 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        {child.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Profile dropdown */}
      <div className="relative border-t border-white/15 p-4">
        {profileMenuOpen && (
          <div className="absolute bottom-full left-4 right-4 mb-3 overflow-hidden rounded-xl border border-gray-100 bg-white py-2 text-gray-800 shadow-xl">
            <div className="mx-3 border-t border-gray-100" />

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-red-600 transition hover:bg-red-50 disabled:opacity-50"
            >
              <span className="text-lg">↪</span>
              {loggingOut ? "Logging out..." : "Logout"}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setProfileMenuOpen((open) => !open)}
          aria-expanded={profileMenuOpen}
          className="flex w-full items-center gap-3 rounded-xl p-3 text-left transition hover:bg-white/10"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFD500] font-bold text-[#3D0066]">
            {initials || "U"}
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{fullName}</p>
            <p className="text-xs text-purple-200">{roleLabel}</p>
          </div>

          <span className="text-sm text-purple-200">
            {profileMenuOpen ? "⌄" : "⌃"}
          </span>
        </button>
      </div>
    </aside>
  );
}
