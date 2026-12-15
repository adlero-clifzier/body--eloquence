"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";

type Specialty = {
  specialty_ID: string;
  specialty_name: string;
};

type ApiResponse = {
  message?: string;
};

export default function SpecialtiesPage() {
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSpecialty, setEditingSpecialty] = useState<Specialty | null>(
    null,
  );

  const [specialtyName, setSpecialtyName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const inputClass =
    "h-[46px] w-full rounded-xl border border-gray-200 bg-white px-4 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#5C0099] focus:ring-2 focus:ring-[#5C0099]/10";

  async function fetchSpecialties() {
    try {
      setError("");

      const response = await fetch("/api/specialties");
      const data: Specialty[] | ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(
          (data as ApiResponse).message || "Failed to retrieve specialties.",
        );
      }

      setSpecialties(data as Specialty[]);
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error ? err.message : "Failed to retrieve specialties.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    async function loadSpecialties() {
      await fetchSpecialties();
    }

    loadSpecialties();
  }, []);

  const filteredSpecialties = useMemo(() => {
    const normalizedSearch = search.toLowerCase().trim();

    return specialties.filter((specialty) =>
      specialty.specialty_name.toLowerCase().includes(normalizedSearch),
    );
  }, [specialties, search]);

  function openAddModal() {
    setEditingSpecialty(null);
    setSpecialtyName("");
    setFormError("");
    setIsModalOpen(true);
  }

  function openEditModal(specialty: Specialty) {
    setEditingSpecialty(specialty);
    setSpecialtyName(specialty.specialty_name);
    setFormError("");
    setIsModalOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = specialtyName.trim();

    if (!trimmedName) {
      setFormError("Specialty name is required.");
      return;
    }

    if (trimmedName.length > 100) {
      setFormError("Specialty name cannot exceed 100 characters.");
      return;
    }

    setSubmitting(true);
    setFormError("");

    try {
      const isEditing = editingSpecialty !== null;

      const response = await fetch("/api/specialties", {
        method: isEditing ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          isEditing
            ? {
                specialtyId: editingSpecialty.specialty_ID,
                specialtyName: trimmedName,
              }
            : {
                specialtyName: trimmedName,
              },
        ),
      });

      const result: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to save specialty.");
      }

      setIsModalOpen(false);
      setSpecialtyName("");
      setEditingSpecialty(null);

      await fetchSpecialties();
    } catch (err) {
      console.error(err);

      setFormError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(specialty: Specialty) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${specialty.specialty_name}"?\n\nThis will also remove this specialty from all assigned instructors.`,
    );

    if (!confirmed) return;

    try {
      const response = await fetch("/api/specialties", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          specialtyId: specialty.specialty_ID,
        }),
      });

      const result: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to delete specialty.");
      }

      setSpecialties((previous) =>
        previous.filter((item) => item.specialty_ID !== specialty.specialty_ID),
      );
    } catch (err) {
      console.error(err);

      window.alert(
        err instanceof Error ? err.message : "Failed to delete specialty.",
      );
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5F9] px-6 py-8 md:px-10">
      <div className="mx-auto max-w-7xl">
        {/* Page Header */}
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold text-[#3D0066]">
              Specialty Management
            </h1>

            <p className="mt-2 text-sm text-gray-500">
              Manage the specialties available for gym instructors.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#510087] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#3D0066]"
          >
            <span className="text-lg leading-none">+</span>
            Add Specialty
          </button>
        </div>

        {/* Specialty Summary */}
        <div className="mb-6 rounded-2xl border border-purple-100 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-100 text-[#510087]">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m12 3 2.5 5.1 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8L12 3Z" />
              </svg>
            </div>

            <div>
              <p className="text-sm text-gray-500">
                Total Available Specialties
              </p>
              <p className="text-2xl font-bold text-[#3D0066]">
                {specialties.length}
              </p>
            </div>
          </div>
        </div>

        {/* Search */}
        <div className="mb-6">
          <div className="relative">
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
              placeholder="Search specialties..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className={`${inputClass} pl-12`}
            />
          </div>
        </div>

        {/* Specialty Table */}
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
            <h2 className="font-semibold text-[#3D0066]">
              Available Specialties
            </h2>

            <span className="text-sm text-gray-500">
              {filteredSpecialties.length}{" "}
              {filteredSpecialties.length === 1 ? "specialty" : "specialties"}
            </span>
          </div>

          {loading ? (
            <div className="px-6 py-16 text-center text-sm text-gray-500">
              Loading specialties...
            </div>
          ) : error ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm text-red-600">{error}</p>

              <button
                type="button"
                onClick={fetchSpecialties}
                className="mt-4 rounded-xl bg-[#510087] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#3D0066]"
              >
                Try Again
              </button>
            </div>
          ) : filteredSpecialties.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-medium text-gray-600">
                {search
                  ? "No matching specialties found."
                  : "No specialties have been created yet."}
              </p>

              {!search && (
                <p className="mt-1 text-xs text-gray-400">
                  Add your first specialty to get started.
                </p>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-gray-100 bg-[#FAF9FB] text-xs uppercase tracking-wide text-gray-500">
                    <th className="px-6 py-4 font-semibold">Specialty Name</th>

                    <th className="w-40 px-6 py-4 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredSpecialties.map((specialty) => (
                    <tr
                      key={specialty.specialty_ID}
                      className="transition hover:bg-purple-50/40"
                    >
                      <td className="px-6 py-5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-100 text-[#510087]">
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
                              <path d="m12 3 2.5 5.1 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8L12 3Z" />
                            </svg>
                          </div>

                          <span className="text-sm font-medium text-gray-800">
                            {specialty.specialty_name}
                          </span>
                        </div>
                      </td>

                      <td className="px-6 py-5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(specialty)}
                            className="rounded-lg p-2 text-gray-500 transition hover:bg-purple-100 hover:text-[#510087]"
                            aria-label={`Edit ${specialty.specialty_name}`}
                            title="Edit specialty"
                          >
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
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
                            </svg>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(specialty)}
                            className="rounded-lg p-2 text-gray-500 transition hover:bg-red-50 hover:text-red-600"
                            aria-label={`Delete ${specialty.specialty_name}`}
                            title="Delete specialty"
                          >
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
                              <path d="M3 6h18" />
                              <path d="M8 6V4h8v2" />
                              <path d="m19 6-1 14H6L5 6" />
                              <path d="M10 11v5M14 11v5" />
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Specialty Modal */}
      {isModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setIsModalOpen(false);
              }
            }}
          >
            <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
                <div>
                  <h2 className="text-xl font-bold text-[#3D0066]">
                    {editingSpecialty ? "Edit Specialty" : "Add Specialty"}
                  </h2>

                  <p className="mt-1 text-sm text-gray-500">
                    {editingSpecialty
                      ? "Update the specialty name."
                      : "Create a new instructor specialty."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100"
                  aria-label="Close dialog"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSubmit}>
                <div className="space-y-2 p-6">
                  <label
                    htmlFor="specialtyName"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Specialty Name *
                  </label>

                  <input
                    id="specialtyName"
                    required
                    maxLength={100}
                    autoFocus
                    type="text"
                    value={specialtyName}
                    onChange={(event) => setSpecialtyName(event.target.value)}
                    placeholder="e.g. Weight Training"
                    className={inputClass}
                  />

                  {formError && (
                    <p className="pt-1 text-sm text-red-600">{formError}</p>
                  )}
                </div>

                <div className="flex flex-col-reverse justify-end gap-3 border-t border-gray-100 px-6 py-5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    disabled={submitting}
                    className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-[#510087] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#3D0066] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting
                      ? "Saving..."
                      : editingSpecialty
                        ? "Save Changes"
                        : "Create Specialty"}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
