"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";
import { createPortal } from "react-dom";

type Instructor = {
  person_ID: string;
  full_name: string;
  role: string;
  is_active: number | boolean;
};

type Facility = {
  facility_ID: string;
  facility_name: string;
  capacity: number;
};

type ClassRecord = {
  class_ID: string;
  instructor_ID: string;
  facility_ID: string;
  class_name: string;
  class_size: number;
  date: string;
  start_time: string;
  end_time: string;
  created_at: string;
  instructor_name: string;
  facility_name: string;
  facility_capacity: number;
  booking_count: number;
};

type ClassForm = {
  instructorId: string;
  facilityId: string;
  className: string;
  classSize: string;
  date: string;
  startTime: string;
  endTime: string;
};

type MenuPosition = {
  top: number;
  left: number;
};

const emptyForm: ClassForm = {
  instructorId: "",
  facilityId: "",
  className: "",
  classSize: "",
  date: "",
  startTime: "",
  endTime: "",
};

function formatDate(value: string): string {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTime(value: string): string {
  if (!value) return "—";
  const [hours, minutes] = value.slice(0, 5).split(":").map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatCreatedAt(value: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getErrorMessage(data: unknown, fallback: string): string {
  if (
    typeof data === "object" &&
    data !== null &&
    "message" in data &&
    typeof data.message === "string"
  ) {
    return data.message;
  }
  return fallback;
}

export default function ClassManagementPage() {
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [search, setSearch] = useState("");
  const [instructorFilter, setInstructorFilter] = useState("ALL");
  const [facilityFilter, setFacilityFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRecord | null>(null);
  const [form, setForm] = useState<ClassForm>(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const activeInstructors = useMemo(
    () =>
      instructors.filter(
        (instructor) =>
          instructor.role === "INSTRUCTOR" &&
          Number(instructor.is_active) === 1,
      ),
    [instructors],
  );

  const fetchData = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setPageError("");

    try {
      const [classResponse, instructorResponse, facilityResponse] =
        await Promise.all([
          fetch("/api/classes"),
          fetch("/api/employees"),
          fetch("/api/facilities"),
        ]);

      const [classData, instructorData, facilityData] = await Promise.all([
        classResponse.json(),
        instructorResponse.json(),
        facilityResponse.json(),
      ]);

      if (!classResponse.ok) {
        throw new Error(getErrorMessage(classData, "Failed to load classes."));
      }
      if (!instructorResponse.ok) {
        throw new Error(
          getErrorMessage(instructorData, "Failed to load instructors."),
        );
      }
      if (!facilityResponse.ok) {
        throw new Error(
          getErrorMessage(facilityData, "Failed to load facilities."),
        );
      }

      if (!Array.isArray(classData)) {
        throw new Error("The classes API returned an unexpected response.");
      }
      if (!Array.isArray(instructorData)) {
        throw new Error("The employees API returned an unexpected response.");
      }
      if (!Array.isArray(facilityData)) {
        throw new Error("The facilities API returned an unexpected response.");
      }

      setClasses(classData);
      setInstructors(instructorData);
      setFacilities(facilityData);
    } catch (error) {
      setPageError(
        error instanceof Error ? error.message : "Something went wrong.",
      );
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [classResponse, instructorResponse, facilityResponse] =
          await Promise.all([
            fetch("/api/classes"),
            fetch("/api/employees"),
            fetch("/api/facilities"),
          ]);

        const [classData, instructorData, facilityData] = await Promise.all([
          classResponse.json(),
          instructorResponse.json(),
          facilityResponse.json(),
        ]);

        if (!classResponse.ok) {
          throw new Error(
            getErrorMessage(classData, "Failed to load classes."),
          );
        }
        if (!instructorResponse.ok) {
          throw new Error(
            getErrorMessage(instructorData, "Failed to load instructors."),
          );
        }
        if (!facilityResponse.ok) {
          throw new Error(
            getErrorMessage(facilityData, "Failed to load facilities."),
          );
        }

        if (
          !Array.isArray(classData) ||
          !Array.isArray(instructorData) ||
          !Array.isArray(facilityData)
        ) {
          throw new Error("One of the APIs returned an unexpected response.");
        }

        if (!cancelled) {
          setClasses(classData);
          setInstructors(instructorData);
          setFacilities(facilityData);
        }
      } catch (error) {
        if (!cancelled) {
          setPageError(
            error instanceof Error ? error.message : "Something went wrong.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredClasses = useMemo(() => {
    const query = search.trim().toLowerCase();

    return classes.filter((item) => {
      const matchesSearch =
        !query ||
        item.class_name.toLowerCase().includes(query) ||
        item.instructor_name.toLowerCase().includes(query) ||
        item.facility_name.toLowerCase().includes(query);

      const matchesInstructor =
        instructorFilter === "ALL" || item.instructor_ID === instructorFilter;

      const matchesFacility =
        facilityFilter === "ALL" || item.facility_ID === facilityFilter;

      const matchesDate = !dateFilter || item.date.slice(0, 10) === dateFilter;

      return (
        matchesSearch && matchesInstructor && matchesFacility && matchesDate
      );
    });
  }, [classes, search, instructorFilter, facilityFilter, dateFilter]);

  function openAddModal() {
    setEditingClass(null);
    setForm(emptyForm);
    setFormError("");
    setModalOpen(true);
    setOpenMenuId(null);
  }

  function openEditModal(item: ClassRecord) {
    setEditingClass(item);
    setForm({
      instructorId: item.instructor_ID,
      facilityId: item.facility_ID,
      className: item.class_name,
      classSize: String(item.class_size),
      date: item.date.slice(0, 10),
      startTime: item.start_time.slice(0, 5),
      endTime: item.end_time.slice(0, 5),
    });
    setFormError("");
    setModalOpen(true);
    setOpenMenuId(null);
  }

  function closeModal() {
    if (saving) return;
    setModalOpen(false);
    setEditingClass(null);
    setForm(emptyForm);
    setFormError("");
  }

  function updateForm<K extends keyof ClassForm>(key: K, value: ClassForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const classSize = Number(form.classSize);

    if (!form.instructorId || !form.facilityId) {
      setFormError("Please select an instructor and facility.");
      return;
    }
    if (!form.className.trim()) {
      setFormError("Please enter a class name.");
      return;
    }
    if (!Number.isInteger(classSize) || classSize <= 0) {
      setFormError("Class size must be a positive whole number.");
      return;
    }
    if (!form.date || !form.startTime || !form.endTime) {
      setFormError("Please complete the date and time fields.");
      return;
    }
    if (form.endTime <= form.startTime) {
      setFormError("End time must be later than start time.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        instructorId: form.instructorId,
        facilityId: form.facilityId,
        className: form.className.trim(),
        classSize,
        date: form.date,
        startTime: form.startTime,
        endTime: form.endTime,
      };

      const response = await fetch("/api/classes", {
        method: editingClass ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingClass
            ? { classId: editingClass.class_ID, ...payload }
            : payload,
        ),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(
            data,
            editingClass
              ? "Failed to update class."
              : "Failed to create class.",
          ),
        );
      }

      setModalOpen(false);
      setEditingClass(null);
      setForm(emptyForm);
      await fetchData(false);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Something went wrong.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: ClassRecord) {
    setOpenMenuId(null);

    const confirmed = window.confirm(
      `Delete "${item.class_name}"?\n\nThis will permanently delete the class and all ${item.booking_count} associated booking(s). This action cannot be undone.`,
    );

    if (!confirmed) return;

    try {
      const response = await fetch("/api/classes", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classId: item.class_ID }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(getErrorMessage(data, "Failed to delete class."));
      }

      await fetchData(false);
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Something went wrong.",
      );
    }
  }

  function toggleMenu(event: MouseEvent<HTMLButtonElement>, classId: string) {
    event.stopPropagation();

    if (openMenuId === classId) {
      setOpenMenuId(null);
      setMenuPosition(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const menuWidth = 176;
    const menuHeight = 112;

    setMenuPosition({
      top: Math.min(rect.bottom + 6, window.innerHeight - menuHeight - 12),
      left: Math.max(12, rect.right - menuWidth),
    });
    setOpenMenuId(classId);
  }

  useEffect(() => {
    if (!openMenuId) return;

    function handleOutsideClick(event: globalThis.MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
    }

    function handleScroll() {
      setOpenMenuId(null);
    }

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("scroll", handleScroll, true);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [openMenuId]);

  const selectedFacility = facilities.find(
    (facility) => facility.facility_ID === form.facilityId,
  );

  return (
    <div className="min-h-screen bg-[#F7F5F9] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="mb-1 text-sm font-semibold text-[#7A5A91]">
              ADMINISTRATION
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#3D0066]">
              Class Management
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Create, organize, and manage gym classes.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#510087] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#3D0066]"
          >
            <span className="text-lg leading-none">+</span>
            Add Class
          </button>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-3 rounded-2xl border border-[#E9E1EF] bg-white p-4 shadow-sm md:grid-cols-2 xl:grid-cols-[minmax(220px,1.5fr)_1fr_1fr_1fr]">
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-[#8C7899]">
              ⌕
            </span>
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search class, instructor, facility..."
              className="h-12 w-full rounded-xl border border-[#E6DFEA] bg-[#FCFAFD] pl-11 pr-4 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#8A42B5] focus:ring-2 focus:ring-[#510087]/10"
            />
          </div>

          <select
            value={instructorFilter}
            onChange={(event) => setInstructorFilter(event.target.value)}
            className="h-12 rounded-xl border border-[#E6DFEA] bg-[#FCFAFD] px-4 text-sm text-gray-700 outline-none focus:border-[#8A42B5]"
          >
            <option value="ALL">All instructors</option>
            {instructors
              .filter((instructor) => instructor.role === "INSTRUCTOR")
              .map((instructor) => (
                <option key={instructor.person_ID} value={instructor.person_ID}>
                  {instructor.full_name}
                </option>
              ))}
          </select>

          <select
            value={facilityFilter}
            onChange={(event) => setFacilityFilter(event.target.value)}
            className="h-12 rounded-xl border border-[#E6DFEA] bg-[#FCFAFD] px-4 text-sm text-gray-700 outline-none focus:border-[#8A42B5]"
          >
            <option value="ALL">All facilities</option>
            {facilities.map((facility) => (
              <option key={facility.facility_ID} value={facility.facility_ID}>
                {facility.facility_name}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(event) => setDateFilter(event.target.value)}
            aria-label="Filter by date"
            className="h-12 rounded-xl border border-[#E6DFEA] bg-[#FCFAFD] px-4 text-sm text-gray-700 outline-none focus:border-[#8A42B5]"
          />
        </div>

        {pageError && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{pageError}</span>
            <button
              type="button"
              onClick={() => void fetchData()}
              className="shrink-0 font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-[#E9E1EF] bg-white shadow-sm">
          <div className="flex flex-col gap-1 border-b border-[#EEE8F2] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-bold text-[#3D0066]">Class Directory</h2>
              <p className="text-xs text-gray-500">
                {filteredClasses.length}{" "}
                {filteredClasses.length === 1 ? "class" : "classes"} found
              </p>
            </div>
            <button
              type="button"
              onClick={() => void fetchData()}
              className="self-start rounded-lg px-3 py-2 text-sm font-semibold text-[#510087] transition hover:bg-[#F7F1FB] sm:self-auto"
            >
              ↻ Refresh
            </button>
          </div>

          {loading ? (
            <div className="px-6 py-16 text-center text-sm text-gray-500">
              Loading classes...
            </div>
          ) : filteredClasses.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#F4ECF9] text-2xl text-[#510087]">
                ▦
              </div>
              <p className="font-semibold text-[#3D0066]">No classes found</p>
              <p className="mt-1 text-sm text-gray-500">
                Try changing your search or filters, or create a new class.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] border-collapse text-left">
                <thead>
                  <tr className="bg-[#FBF9FC] text-xs uppercase tracking-wide text-[#806D8D]">
                    <th className="px-5 py-4 font-semibold">Class</th>
                    <th className="px-5 py-4 font-semibold">Instructor</th>
                    <th className="px-5 py-4 font-semibold">Facility</th>
                    <th className="px-5 py-4 font-semibold">Date & Time</th>
                    <th className="px-5 py-4 text-center font-semibold">
                      Class Size
                    </th>
                    <th className="px-5 py-4 text-center font-semibold">
                      Bookings
                    </th>
                    <th className="px-5 py-4 text-center font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClasses.map((item) => (
                    <tr
                      key={item.class_ID}
                      className="border-t border-[#F0EBF3] transition hover:bg-[#FDFBFE]"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-800">
                          {item.class_name}
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          Created {formatCreatedAt(item.created_at)}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-700">
                        {item.instructor_name}
                      </td>
                      <td className="px-5 py-4">
                        <p className="text-sm font-medium text-gray-700">
                          {item.facility_name}
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          Capacity: {item.facility_capacity}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="text-sm font-medium text-gray-700">
                          {formatDate(item.date)}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {formatTime(item.start_time)} –{" "}
                          {formatTime(item.end_time)}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-center text-sm text-gray-700">
                        {item.class_size}
                      </td>
                      <td className="px-5 py-4 text-center">
                        <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-[#F4ECF9] px-2.5 py-1 text-xs font-bold text-[#510087]">
                          {item.booking_count}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-center">
                        <button
                          type="button"
                          aria-label={`Actions for ${item.class_name}`}
                          onClick={(event) => toggleMenu(event, item.class_ID)}
                          className="rounded-lg px-3 py-2 text-xl leading-none text-gray-500 transition hover:bg-[#F4ECF9] hover:text-[#510087]"
                        >
                          ⋮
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

      {openMenuId &&
        menuPosition &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              top: menuPosition.top,
              left: menuPosition.left,
              width: 176,
              zIndex: 1000,
            }}
            className="overflow-hidden rounded-xl border border-[#E9E1EF] bg-white py-1 shadow-xl"
          >
            <button
              type="button"
              onClick={() => {
                const selected = classes.find(
                  (item) => item.class_ID === openMenuId,
                );
                if (selected) openEditModal(selected);
              }}
              className="w-full px-4 py-3 text-left text-sm font-medium text-gray-700 transition hover:bg-[#F7F1FB] hover:text-[#510087]"
            >
              Edit Class
            </button>
            <button
              type="button"
              onClick={() => {
                const selected = classes.find(
                  (item) => item.class_ID === openMenuId,
                );
                if (selected) void handleDelete(selected);
              }}
              className="w-full px-4 py-3 text-left text-sm font-medium text-red-600 transition hover:bg-red-50"
            >
              Delete Class
            </button>
          </div>,
          document.body,
        )}

      {modalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[1100] flex items-center justify-center overflow-y-auto bg-black/40 p-4">
            <div className="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
              <div className="flex items-start justify-between border-b border-[#EEE8F2] px-6 py-5">
                <div>
                  <h2 className="text-xl font-bold text-[#3D0066]">
                    {editingClass ? "Edit Class" : "Add New Class"}
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Enter the class details below.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  aria-label="Close modal"
                  className="rounded-lg px-2 py-1 text-2xl leading-none text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
                >
                  ×
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5 px-6 py-6">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-gray-700">
                    Class Name
                  </label>
                  <input
                    type="text"
                    maxLength={150}
                    value={form.className}
                    onChange={(event) =>
                      updateForm("className", event.target.value)
                    }
                    placeholder="e.g. Morning Yoga"
                    required
                    className="h-12 w-full rounded-xl border border-[#E6DFEA] px-4 text-sm text-gray-800 outline-none focus:border-[#8A42B5] focus:ring-2 focus:ring-[#510087]/10"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-gray-700">
                      Instructor
                    </label>
                    <select
                      value={form.instructorId}
                      onChange={(event) =>
                        updateForm("instructorId", event.target.value)
                      }
                      required
                      className="h-12 w-full rounded-xl border border-[#E6DFEA] bg-white px-4 text-sm text-gray-700 outline-none focus:border-[#8A42B5]"
                    >
                      <option value="">Select instructor</option>
                      {activeInstructors.map((instructor) => (
                        <option
                          key={instructor.person_ID}
                          value={instructor.person_ID}
                        >
                          {instructor.full_name}
                        </option>
                      ))}
                    </select>
                    {activeInstructors.length === 0 && (
                      <p className="mt-1 text-xs text-amber-700">
                        No active instructors are currently available.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-gray-700">
                      Facility
                    </label>
                    <select
                      value={form.facilityId}
                      onChange={(event) =>
                        updateForm("facilityId", event.target.value)
                      }
                      required
                      className="h-12 w-full rounded-xl border border-[#E6DFEA] bg-white px-4 text-sm text-gray-700 outline-none focus:border-[#8A42B5]"
                    >
                      <option value="">Select facility</option>
                      {facilities.map((facility) => (
                        <option
                          key={facility.facility_ID}
                          value={facility.facility_ID}
                        >
                          {facility.facility_name} (Capacity:{" "}
                          {facility.capacity})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-gray-700">
                      Class Size
                    </label>
                    <input
                      type="number"
                      min="1"
                      max={
                        selectedFacility
                          ? Math.max(1, Number(selectedFacility.capacity) - 1)
                          : undefined
                      }
                      step="1"
                      value={form.classSize}
                      onChange={(event) =>
                        updateForm("classSize", event.target.value)
                      }
                      placeholder="e.g. 15"
                      required
                      className="h-12 w-full rounded-xl border border-[#E6DFEA] px-4 text-sm text-gray-800 outline-none focus:border-[#8A42B5]"
                    />
                    {selectedFacility && (
                      <p className="mt-1 text-xs text-gray-500">
                        Must be less than {selectedFacility.capacity}.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-gray-700">
                      Date
                    </label>
                    <input
                      type="date"
                      value={form.date}
                      onChange={(event) =>
                        updateForm("date", event.target.value)
                      }
                      required
                      className="h-12 w-full rounded-xl border border-[#E6DFEA] px-4 text-sm text-gray-700 outline-none focus:border-[#8A42B5]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-gray-700">
                      Start Time
                    </label>
                    <input
                      required
                      type="time"
                      value={form.startTime}
                      onChange={(event) =>
                        updateForm("startTime", event.target.value)
                      }
                      className="h-12 w-full rounded-xl border border-[#E6DFEA] bg-white px-4 text-sm text-gray-700 outline-none focus:border-[#8A42B5] [color-scheme:light]"
                    />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-gray-700">
                      End Time
                    </label>
                    <input
                      required
                      type="time"
                      value={form.endTime}
                      onChange={(event) =>
                        updateForm("endTime", event.target.value)
                      }
                      className="h-12 w-full rounded-xl border border-[#E6DFEA] bg-white px-4 text-sm text-gray-700 outline-none focus:border-[#8A42B5] [color-scheme:light]"
                    />
                  </div>
                </div>

                {formError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {formError}
                  </div>
                )}

                <div className="flex flex-col-reverse gap-3 border-t border-[#EEE8F2] pt-5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                    className="h-11 rounded-xl border border-[#E1D8E8] px-5 text-sm font-semibold text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-11 rounded-xl bg-[#510087] px-6 text-sm font-semibold text-white transition hover:bg-[#3D0066] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving
                      ? "Saving..."
                      : editingClass
                        ? "Save Changes"
                        : "Create Class"}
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
