"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Facility = {
  facility_ID: string;
  facility_name: string;
  capacity: number;
};

type ModalMode = "add" | "edit" | "delete" | null;

export default function FacilitiesPage() {
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [selectedFacility, setSelectedFacility] = useState<Facility | null>(
    null,
  );

  const [facilityName, setFacilityName] = useState("");
  const [capacity, setCapacity] = useState("");
  const [saving, setSaving] = useState(false);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState({
    top: 0,
    left: 0,
  });

  const menuButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Fetch facilities
  const fetchFacilities = useCallback(async () => {
    try {
      const response = await fetch("/api/facilities");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to retrieve facilities.");
      }

      setFacilities(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to retrieve facilities.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    async function loadFacilities() {
      try {
        const response = await fetch("/api/facilities");
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to retrieve facilities.");
        }

        setFacilities(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to retrieve facilities.",
        );
      } finally {
        setLoading(false);
      }
    }

    void loadFacilities();
  }, []);

  // Close action menu when clicking outside or pressing Escape
  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as HTMLElement;

      if (
        !target.closest("[data-facility-menu]") &&
        !target.closest("[data-facility-menu-trigger]")
      ) {
        setOpenMenuId(null);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenMenuId(null);
        setModalMode(null);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  // Filter facilities
  const filteredFacilities = facilities.filter((facility) =>
    facility.facility_name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  // Open Add modal
  function openAddModal() {
    setSelectedFacility(null);
    setFacilityName("");
    setCapacity("");
    setError("");
    setSuccess("");
    setModalMode("add");
  }

  // Open Edit modal
  function openEditModal(facility: Facility) {
    setSelectedFacility(facility);
    setFacilityName(facility.facility_name);
    setError("");
    setSuccess("");
    setOpenMenuId(null);
    setModalMode("edit");
  }

  // Open Delete modal
  function openDeleteModal(facility: Facility) {
    setSelectedFacility(facility);
    setError("");
    setSuccess("");
    setOpenMenuId(null);
    setModalMode("delete");
  }

  // Close modal
  function closeModal() {
    if (saving) return;

    setModalMode(null);
    setSelectedFacility(null);
    setError("");
  }

  // Toggle floating action menu
  function toggleMenu(facilityId: string) {
    if (openMenuId === facilityId) {
      setOpenMenuId(null);
      return;
    }

    const button = menuButtonRefs.current[facilityId];

    if (!button) return;

    const rect = button.getBoundingClientRect();
    const menuWidth = 176;
    const menuHeight = 104;

    setMenuPosition({
      top: Math.min(rect.bottom + 6, window.innerHeight - menuHeight - 12),
      left: Math.max(
        12,
        Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12),
      ),
    });

    setOpenMenuId(facilityId);
  }

  // Create or update facility
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!facilityName.trim()) {
      setError("Facility name is required.");
      return;
    }

    if (modalMode === "add") {
      const parsedCapacity = Number(capacity);

      if (!Number.isInteger(parsedCapacity) || parsedCapacity <= 0) {
        setError("Capacity must be a positive integer.");
        return;
      }
    }

    try {
      setSaving(true);
      setError("");

      const isEditing = modalMode === "edit";

      const response = await fetch("/api/facilities", {
        method: isEditing ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          isEditing
            ? {
                facilityId: selectedFacility?.facility_ID,
                facilityName: facilityName.trim(),
              }
            : {
                facilityName: facilityName.trim(),
                capacity: Number(capacity),
              },
        ),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to save facility.");
      }

      setModalMode(null);
      setSelectedFacility(null);
      setFacilityName("");
      setCapacity("");

      setSuccess(
        isEditing
          ? "Facility name updated successfully."
          : "Facility created successfully.",
      );

      await fetchFacilities();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save facility.");
    } finally {
      setSaving(false);
    }
  }

  // Permanently delete facility
  async function handleDelete() {
    if (!selectedFacility) return;

    try {
      setSaving(true);
      setError("");

      const response = await fetch("/api/facilities", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          facilityId: selectedFacility.facility_ID,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to delete facility.");
      }

      setModalMode(null);
      setSelectedFacility(null);

      setSuccess(
        "Facility and its associated classes and bookings were deleted.",
      );

      await fetchFacilities();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete facility.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5F9] p-6 md:p-8">
      <div className="mx-auto max-w-7xl space-y-7">
        {/* Page Heading */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-[#3D0066]">
              Facility Management
            </h1>

            <p className="mt-2 text-sm text-gray-500">
              Manage your gym facilities and their capacities.
            </p>
          </div>

          <button
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#510087] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#3D0066]"
          >
            <span className="text-lg leading-none">+</span>
            Add Facility
          </button>
        </div>

        {/* Success Message */}
        {success && (
          <div className="flex items-center justify-between rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            <span>{success}</span>

            <button
              onClick={() => setSuccess("")}
              className="ml-3 font-bold"
              aria-label="Dismiss message"
            >
              ×
            </button>
          </div>
        )}

        {/* Error Message */}
        {error && !modalMode && (
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>

            <button
              onClick={() => setError("")}
              className="ml-3 font-bold"
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        {/* Search and Summary */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
              ⌕
            </span>

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search facilities..."
              className="h-12 w-full rounded-xl border border-gray-200 bg-[#FAF9FC] pl-11 pr-4 text-sm text-gray-800 outline-none transition focus:border-[#510087] focus:ring-2 focus:ring-[#510087]/10"
            />
          </div>

          <div className="flex items-center gap-2 text-sm text-gray-500">
            <span className="font-semibold text-[#510087]">
              {facilities.length}
            </span>
            {facilities.length === 1 ? "facility" : "facilities"} registered
          </div>
        </div>

        {/* Facilities Table */}
        <div className="overflow-visible rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="border-b border-gray-100 px-6 py-5">
            <h2 className="font-bold text-[#3D0066]">All Facilities</h2>

            <p className="mt-1 text-xs text-gray-500">
              View and manage registered gym facilities.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left">
              <thead className="bg-[#FAF9FC]">
                <tr className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                  <th className="px-6 py-4">Facility Name</th>

                  <th className="px-6 py-4">Capacity</th>

                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-6 py-16 text-center text-sm text-gray-500"
                    >
                      Loading facilities...
                    </td>
                  </tr>
                ) : filteredFacilities.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-6 py-16 text-center">
                      <p className="font-semibold text-gray-700">
                        {search
                          ? "No matching facilities found."
                          : "No facilities registered yet."}
                      </p>

                      <p className="mt-1 text-sm text-gray-400">
                        {search
                          ? "Try a different search term."
                          : "Add your first facility to get started."}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredFacilities.map((facility) => (
                    <tr
                      key={facility.facility_ID}
                      className="transition hover:bg-[#FAF9FC]"
                    >
                      <td className="px-6 py-5">
                        <span className="font-semibold text-gray-800">
                          {facility.facility_name}
                        </span>
                      </td>

                      <td className="px-6 py-5">
                        <span className="inline-flex rounded-full bg-[#F3E9FA] px-3 py-1.5 text-sm font-semibold text-[#510087]">
                          {facility.capacity} people
                        </span>
                      </td>

                      <td className="px-6 py-5 text-right">
                        <button
                          ref={(element) => {
                            menuButtonRefs.current[facility.facility_ID] =
                              element;
                          }}
                          data-facility-menu-trigger
                          onClick={() => toggleMenu(facility.facility_ID)}
                          className="rounded-lg px-3 py-2 text-xl font-bold leading-none text-gray-500 transition hover:bg-gray-100 hover:text-[#510087]"
                          aria-label={`Actions for ${facility.facility_name}`}
                        >
                          ⋮
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {!loading && (
            <div className="border-t border-gray-100 px-6 py-4 text-xs text-gray-400">
              Showing {filteredFacilities.length} of {facilities.length}{" "}
              facilities
            </div>
          )}
        </div>
      </div>

      {/* Floating Action Menu */}
      {openMenuId &&
        createPortal(
          <div
            data-facility-menu
            className="fixed z-[100] w-44 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-xl"
            style={{
              top: menuPosition.top,
              left: menuPosition.left,
            }}
          >
            <button
              onClick={() => {
                const facility = facilities.find(
                  (item) => item.facility_ID === openMenuId,
                );

                if (facility) openEditModal(facility);
              }}
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-gray-700 transition hover:bg-purple-50 hover:text-[#510087]"
            >
              <span>✎</span>
              Edit Name
            </button>

            <button
              onClick={() => {
                const facility = facilities.find(
                  (item) => item.facility_ID === openMenuId,
                );

                if (facility) openDeleteModal(facility);
              }}
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-red-600 transition hover:bg-red-50"
            >
              <span>⌫</span>
              Delete Facility
            </button>
          </div>,
          document.body,
        )}

      {/* Add / Edit Modal */}
      {(modalMode === "add" || modalMode === "edit") && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-[#3D0066]">
                {modalMode === "add" ? "Add New Facility" : "Edit Facility"}
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                {modalMode === "add"
                  ? "Enter the details of the new facility."
                  : "Update the facility name. Capacity cannot be changed."}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label
                  htmlFor="facilityName"
                  className="mb-2 block text-sm font-semibold text-gray-700"
                >
                  Facility Name
                </label>

                <input
                  id="facilityName"
                  type="text"
                  maxLength={150}
                  required
                  autoFocus
                  value={facilityName}
                  onChange={(event) => setFacilityName(event.target.value)}
                  placeholder="e.g. Main Gym"
                  className="h-12 w-full rounded-xl border border-gray-200 px-4 text-sm text-gray-800 outline-none transition focus:border-[#510087] focus:ring-2 focus:ring-[#510087]/10"
                />
              </div>

              {modalMode === "add" ? (
                <div>
                  <label
                    htmlFor="capacity"
                    className="mb-2 block text-sm font-semibold text-gray-700"
                  >
                    Capacity
                  </label>

                  <input
                    id="capacity"
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={capacity}
                    onChange={(event) => setCapacity(event.target.value)}
                    placeholder="e.g. 40"
                    className="h-12 w-full rounded-xl border border-gray-200 px-4 text-sm text-gray-800 outline-none transition focus:border-[#510087] focus:ring-2 focus:ring-[#510087]/10"
                  />

                  <p className="mt-2 text-xs text-gray-400">
                    Capacity must be a positive whole number.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl bg-[#F7F5F9] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                    Fixed Capacity
                  </p>

                  <p className="mt-1 font-semibold text-[#510087]">
                    {selectedFacility?.capacity} people
                  </p>
                </div>
              )}

              {error && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
                  {error}
                </p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="h-12 flex-1 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="h-12 flex-1 rounded-xl bg-[#510087] text-sm font-semibold text-white transition hover:bg-[#3D0066] disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : modalMode === "add"
                      ? "Create Facility"
                      : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {modalMode === "delete" && selectedFacility && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-xl text-red-600">
              !
            </div>

            <h2 className="text-xl font-bold text-gray-900">
              Delete Facility?
            </h2>

            <p className="mt-2 text-sm leading-6 text-gray-500">
              You are about to permanently delete{" "}
              <strong className="text-gray-800">
                {selectedFacility.facility_name}
              </strong>
              .
            </p>

            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-semibold text-red-700">
                This action cannot be undone.
              </p>

              <p className="mt-2 text-sm leading-5 text-red-600">
                All classes associated with this facility and their associated
                bookings will also be permanently deleted.
              </p>
            </div>

            {error && (
              <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
                {error}
              </p>
            )}

            <div className="mt-6 flex gap-3">
              <button
                onClick={closeModal}
                disabled={saving}
                className="h-12 flex-1 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                onClick={handleDelete}
                disabled={saving}
                className="h-12 flex-1 rounded-xl bg-red-600 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
              >
                {saving ? "Deleting..." : "Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
