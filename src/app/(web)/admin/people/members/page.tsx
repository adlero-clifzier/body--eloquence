"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Member = {
  person_ID: string;
  full_name: string;
  email: string;
  is_active: number;
  membership_tier: string | null;
};

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

type ApiResponse = {
  message?: string;
};

type MenuPosition = {
  top: number;
  right: number;
};

export default function MembersPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);

  // Initial member loading
  useEffect(() => {
    let ignore = false;

    fetch("/api/members")
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Unable to retrieve members.");
        }

        return (await response.json()) as Member[];
      })
      .then((data) => {
        if (ignore) return;

        setMembers(data);
        setError("");
      })
      .catch((err: unknown) => {
        if (ignore) return;

        console.error(err);
        setError("Failed to load members. Please try again.");
      })
      .finally(() => {
        if (!ignore) {
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, []);

  // Close the menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;

      if (menuRef.current && !menuRef.current.contains(target)) {
        setOpenMenuId(null);
        setMenuPosition(null);
      }
    }

    function handleScroll() {
      setOpenMenuId(null);
      setMenuPosition(null);
    }

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("scroll", handleScroll, true);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, []);

  // Retry loading members
  async function fetchMembers() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/members");

      if (!response.ok) {
        throw new Error("Unable to retrieve members.");
      }

      const data: Member[] = await response.json();

      setMembers(data);
    } catch (err) {
      console.error(err);
      setError("Failed to load members. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  // Search and status filtering
  const filteredMembers = useMemo(() => {
    return members.filter((member) => {
      const normalizedSearch = search.toLowerCase().trim();

      const matchesSearch =
        member.full_name.toLowerCase().includes(normalizedSearch) ||
        member.email.toLowerCase().includes(normalizedSearch);

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && member.is_active === 1) ||
        (statusFilter === "INACTIVE" && member.is_active === 0);

      return matchesSearch && matchesStatus;
    });
  }, [members, search, statusFilter]);

  // Open or close the action menu
  function toggleActionMenu(
    event: React.MouseEvent<HTMLButtonElement>,
    personId: string,
  ) {
    if (openMenuId === personId) {
      setOpenMenuId(null);
      setMenuPosition(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();

    setMenuPosition({
      top: rect.bottom + 8,
      right: window.innerWidth - rect.right,
    });

    setOpenMenuId(personId);
  }

  // Activate or deactivate member
  async function toggleMemberStatus(member: Member) {
    const nextStatus = member.is_active !== 1;

    const confirmed = window.confirm(
      `Are you sure you want to ${
        nextStatus ? "activate" : "deactivate"
      } ${member.full_name}?`,
    );

    setOpenMenuId(null);
    setMenuPosition(null);

    if (!confirmed) return;

    try {
      setUpdatingId(member.person_ID);

      const response = await fetch("/api/members", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          personId: member.person_ID,
          isActive: nextStatus,
        }),
      });

      const result: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to update member.");
      }

      setMembers((previous) =>
        previous.map((item) =>
          item.person_ID === member.person_ID
            ? {
                ...item,
                is_active: nextStatus ? 1 : 0,
              }
            : item,
        ),
      );
    } catch (err) {
      console.error(err);

      window.alert(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setUpdatingId(null);
    }
  }

  const selectedMember = members.find(
    (member) => member.person_ID === openMenuId,
  );

  return (
    <div className="min-h-screen bg-[#F7F5F9] px-6 py-8 md:px-10">
      <div className="mx-auto max-w-7xl">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-[#3D0066]">Members</h1>

          <p className="mt-2 text-sm text-gray-500">
            View and manage registered gym members.
          </p>
        </div>

        {/* Search and Filters */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row">
          {/* Search */}
          <div className="relative flex-1">
            <svg
              className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m16 16 4 4" />
            </svg>

            <input
              type="text"
              placeholder="Search by member name or email..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white py-3 pl-12 pr-4 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#5C0099] focus:ring-2 focus:ring-[#5C0099]/10"
            />
          </div>

          {/* Status Filter */}
          <div className="relative w-full sm:w-44">
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as StatusFilter)
              }
              className="w-full appearance-none rounded-xl border border-gray-200 bg-white px-4 py-3 pr-10 text-sm text-gray-700 outline-none transition focus:border-[#5C0099] focus:ring-2 focus:ring-[#5C0099]/10"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>

            <svg
              className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-500"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m7 10 5-5 5 5" />
              <path d="m7 14 5 5 5-5" />
            </svg>
          </div>
        </div>

        {/* Members Table */}
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
            <h2 className="font-semibold text-[#3D0066]">Member Directory</h2>

            <span className="text-sm text-gray-500">
              {filteredMembers.length}{" "}
              {filteredMembers.length === 1 ? "member" : "members"}
            </span>
          </div>

          {loading ? (
            <div className="px-6 py-16 text-center text-sm text-gray-500">
              Loading members...
            </div>
          ) : error ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm text-red-600">{error}</p>

              <button
                type="button"
                onClick={fetchMembers}
                className="mt-4 rounded-xl bg-[#510087] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#3D0066]"
              >
                Try Again
              </button>
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-gray-500">
              No members found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-gray-100 bg-[#FAF9FB] text-xs uppercase tracking-wide text-gray-500">
                    <th className="px-6 py-4 font-semibold">Member Name</th>

                    <th className="px-6 py-4 font-semibold">Email</th>

                    <th className="px-6 py-4 font-semibold">Membership Tier</th>

                    <th className="px-6 py-4 font-semibold">Status</th>

                    <th className="w-14 px-4 py-4" />
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredMembers.map((member) => (
                    <tr
                      key={member.person_ID}
                      className="transition hover:bg-purple-50/40"
                    >
                      <td className="whitespace-nowrap px-6 py-5">
                        <span className="font-medium text-gray-800">
                          {member.full_name}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-6 py-5 text-sm text-gray-600">
                        {member.email}
                      </td>

                      <td className="whitespace-nowrap px-6 py-5">
                        <span className="text-sm font-medium text-[#510087]">
                          {member.membership_tier ?? "No Active Membership"}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-6 py-5">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            member.is_active === 1
                              ? "bg-green-100 text-green-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {member.is_active === 1 ? "Active" : "Inactive"}
                        </span>
                      </td>

                      {/* Action Menu Trigger */}
                      <td className="px-4 py-5 text-center">
                        <button
                          type="button"
                          aria-label={`Actions for ${member.full_name}`}
                          aria-expanded={openMenuId === member.person_ID}
                          onClick={(event) =>
                            toggleActionMenu(event, member.person_ID)
                          }
                          disabled={updatingId === member.person_ID}
                          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition ${
                            openMenuId === member.person_ID
                              ? "bg-purple-100 text-[#510087]"
                              : "text-gray-500 hover:bg-purple-50 hover:text-[#510087]"
                          } disabled:opacity-50`}
                        >
                          {updatingId === member.person_ID ? (
                            <span className="text-xs">...</span>
                          ) : (
                            <svg
                              width="20"
                              height="20"
                              viewBox="0 0 24 24"
                              fill="currentColor"
                              aria-hidden="true"
                            >
                              <circle cx="12" cy="5" r="1.8" />
                              <circle cx="12" cy="12" r="1.8" />
                              <circle cx="12" cy="19" r="1.8" />
                            </svg>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Portal Action Menu */}
      {openMenuId &&
        menuPosition &&
        selectedMember &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              top: menuPosition.top,
              right: menuPosition.right,
              zIndex: 9999,
            }}
            className="w-52 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-xl"
          >
            <button
              type="button"
              onClick={() => toggleMemberStatus(selectedMember)}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition hover:bg-gray-50 ${
                selectedMember.is_active === 1
                  ? "text-red-600"
                  : "text-[#510087]"
              }`}
            >
              {selectedMember.is_active === 1 ? (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M8 12h8" />
                </svg>
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 8v8M8 12h8" />
                </svg>
              )}

              {selectedMember.is_active === 1
                ? "Deactivate Member"
                : "Activate Member"}
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}
