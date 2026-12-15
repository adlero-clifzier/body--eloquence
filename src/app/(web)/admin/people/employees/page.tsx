"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";
import { createPortal } from "react-dom";

type EmployeeRole = "ADMIN" | "CASHIER" | "EMPLOYEE" | "INSTRUCTOR";
type RoleFilter = "ALL" | EmployeeRole;
type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

type Employee = {
  person_ID: string;
  full_name: string;
  email: string;
  role: EmployeeRole;
  salary: string;
  is_active: number;
  is_self: number;
};

type Specialty = {
  specialty_ID: string;
  specialty_name: string;
};

type EmployeeScheduleSlot = {
  person_ID: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
};

type ScheduleForm = {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
};

const weekDays = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 7, label: "Sunday" },
];

type EmployeeForm = {
  fullName: string;
  email: string;
  sex: "Male" | "Female";
  dateOfBirth: string;
  password: string;
  role: EmployeeRole;
  salary: string;
};

type MenuPosition = {
  top: number;
  right: number;
};

type ApiResponse = {
  message?: string;
};

const initialForm: EmployeeForm = {
  fullName: "",
  email: "",
  sex: "Male",
  dateOfBirth: "",
  password: "",
  role: "EMPLOYEE",
  salary: "",
};

const inputClass =
  "h-[46px] w-full rounded-xl border border-gray-200 bg-white px-4 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#5C0099] focus:ring-2 focus:ring-[#5C0099]/10";

const labelClass = "mb-2 block text-sm font-medium text-gray-700";

const currencyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [form, setForm] = useState<EmployeeForm>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<MenuPosition | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Salary management state
  const [salaryEmployee, setSalaryEmployee] = useState<Employee | null>(null);
  const [newSalary, setNewSalary] = useState("");
  const [salarySubmitting, setSalarySubmitting] = useState(false);
  const [salaryError, setSalaryError] = useState("");

  // Specialty management state
  const [specialtyInstructor, setSpecialtyInstructor] =
    useState<Employee | null>(null);

  const [allSpecialties, setAllSpecialties] = useState<Specialty[]>([]);
  const [assignedSpecialties, setAssignedSpecialties] = useState<Specialty[]>(
    [],
  );

  const [selectedSpecialtyId, setSelectedSpecialtyId] = useState("");
  const [specialtyLoading, setSpecialtyLoading] = useState(false);
  const [specialtyError, setSpecialtyError] = useState("");
  const [specialtyActionLoading, setSpecialtyActionLoading] = useState(false);

  // Employee schedule management state
  const [scheduleEmployee, setScheduleEmployee] = useState<Employee | null>(
    null,
  );
  const [employeeSchedule, setEmployeeSchedule] = useState<
    EmployeeScheduleSlot[]
  >([]);
  const [scheduleForm, setScheduleForm] = useState<ScheduleForm>({
    dayOfWeek: 1,
    startTime: "09:00",
    endTime: "17:00",
  });
  const [editingScheduleSlot, setEditingScheduleSlot] =
    useState<EmployeeScheduleSlot | null>(null);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleSubmitting, setScheduleSubmitting] = useState(false);
  const [scheduleError, setScheduleError] = useState("");

  // ------------------------------------------------------------
  // Load employees
  // ------------------------------------------------------------

  useEffect(() => {
    let ignore = false;

    async function loadEmployees() {
      try {
        const response = await fetch("/api/employees");

        if (!response.ok) {
          throw new Error("Unable to retrieve employees.");
        }

        const data: Employee[] = await response.json();

        if (!ignore) {
          setEmployees(data);
          setError("");
        }
      } catch (err) {
        console.error(err);

        if (!ignore) {
          setError("Failed to load employees. Please try again.");
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadEmployees();

    return () => {
      ignore = true;
    };
  }, []);

  // ------------------------------------------------------------
  // Close floating menu
  // ------------------------------------------------------------

  useEffect(() => {
    function handleClickOutside(event: globalThis.MouseEvent) {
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

  // ------------------------------------------------------------
  // Fetch employees
  // ------------------------------------------------------------

  async function fetchEmployees() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/employees");

      if (!response.ok) {
        throw new Error("Unable to retrieve employees.");
      }

      const data: Employee[] = await response.json();
      setEmployees(data);
    } catch (err) {
      console.error(err);
      setError("Failed to load employees. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  // ------------------------------------------------------------
  // Search and filter
  // ------------------------------------------------------------

  const filteredEmployees = useMemo(() => {
    return employees.filter((employee) => {
      const normalizedSearch = search.toLowerCase().trim();

      const matchesSearch =
        employee.full_name.toLowerCase().includes(normalizedSearch) ||
        employee.email.toLowerCase().includes(normalizedSearch);

      const matchesRole = roleFilter === "ALL" || employee.role === roleFilter;

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && employee.is_active === 1) ||
        (statusFilter === "INACTIVE" && employee.is_active === 0);

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [employees, search, roleFilter, statusFilter]);

  // ------------------------------------------------------------
  // Action menu
  // ------------------------------------------------------------

  function toggleActionMenu(
    event: MouseEvent<HTMLButtonElement>,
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

  // ------------------------------------------------------------
  // Activate / deactivate employee
  // ------------------------------------------------------------

  async function toggleEmployeeStatus(employee: Employee) {
    if (Number(employee.is_self) === 1 && employee.is_active === 1) {
      setOpenMenuId(null);
      setMenuPosition(null);
      window.alert("You cannot deactivate your own account.");
      return;
    }

    const nextStatus = employee.is_active !== 1;

    const confirmed = window.confirm(
      `Are you sure you want to ${
        nextStatus ? "activate" : "deactivate"
      } ${employee.full_name}?`,
    );

    setOpenMenuId(null);
    setMenuPosition(null);

    if (!confirmed) return;

    try {
      setUpdatingId(employee.person_ID);

      const response = await fetch("/api/employees", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          personId: employee.person_ID,
          isActive: nextStatus,
        }),
      });

      const result: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Unable to update employee.");
      }

      setEmployees((previous) =>
        previous.map((item) =>
          item.person_ID === employee.person_ID
            ? { ...item, is_active: nextStatus ? 1 : 0 }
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

  // ------------------------------------------------------------
  // Edit employee salary
  // ------------------------------------------------------------

  async function handleUpdateSalary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!salaryEmployee) return;

    const salary = Number(newSalary);

    if (!newSalary.trim() || !Number.isFinite(salary) || salary < 0) {
      setSalaryError("Please enter a valid non-negative salary.");
      return;
    }

    setSalarySubmitting(true);
    setSalaryError("");

    try {
      const response = await fetch("/api/employees", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          personId: salaryEmployee.person_ID,
          salary,
        }),
      });

      const result: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to update salary.");
      }

      setEmployees((previous) =>
        previous.map((employee) =>
          employee.person_ID === salaryEmployee.person_ID
            ? { ...employee, salary: String(salary) }
            : employee,
        ),
      );

      setSalaryEmployee(null);
      setNewSalary("");
    } catch (err) {
      console.error(err);

      setSalaryError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setSalarySubmitting(false);
    }
  }

  // ------------------------------------------------------------
  // Create employee
  // ------------------------------------------------------------

  async function handleAddEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setFormError("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/employees", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          salary: Number(form.salary),
        }),
      });

      const result: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to create employee.");
      }

      setIsAddModalOpen(false);
      setForm(initialForm);

      await fetchEmployees();
    } catch (err) {
      console.error(err);

      setFormError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  // ------------------------------------------------------------
  // Open specialty management modal
  // ------------------------------------------------------------

  async function openSpecialtyModal(employee: Employee) {
    setOpenMenuId(null);
    setMenuPosition(null);

    setSpecialtyInstructor(employee);
    setAssignedSpecialties([]);
    setAllSpecialties([]);
    setSelectedSpecialtyId("");
    setSpecialtyError("");
    setSpecialtyLoading(true);

    try {
      const [assignedResponse, allResponse] = await Promise.all([
        fetch(`/api/specialties/${employee.person_ID}`),
        fetch("/api/specialties"),
      ]);

      const assignedData: Specialty[] = await assignedResponse.json();
      const allData: Specialty[] = await allResponse.json();

      if (!assignedResponse.ok) {
        throw new Error(
          (assignedData as unknown as ApiResponse).message ||
            "Failed to retrieve instructor specialties.",
        );
      }

      if (!allResponse.ok) {
        throw new Error(
          (allData as unknown as ApiResponse).message ||
            "Failed to retrieve available specialties.",
        );
      }

      setAssignedSpecialties(assignedData);
      setAllSpecialties(allData);
    } catch (err) {
      console.error(err);

      setSpecialtyError(
        err instanceof Error ? err.message : "Failed to load specialties.",
      );
    } finally {
      setSpecialtyLoading(false);
    }
  }

  // ------------------------------------------------------------
  // Assign specialty
  // ------------------------------------------------------------

  async function handleAssignSpecialty() {
    if (!specialtyInstructor || !selectedSpecialtyId) return;

    setSpecialtyActionLoading(true);
    setSpecialtyError("");

    try {
      const response = await fetch(
        `/api/specialties/${specialtyInstructor.person_ID}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            specialtyId: selectedSpecialtyId,
          }),
        },
      );

      const result: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to assign specialty.");
      }

      const assigned = allSpecialties.find(
        (specialty) => specialty.specialty_ID === selectedSpecialtyId,
      );

      if (assigned) {
        setAssignedSpecialties((previous) =>
          [...previous, assigned].sort((a, b) =>
            a.specialty_name.localeCompare(b.specialty_name),
          ),
        );
      }

      setSelectedSpecialtyId("");
    } catch (err) {
      console.error(err);

      setSpecialtyError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setSpecialtyActionLoading(false);
    }
  }

  // ------------------------------------------------------------
  // Remove specialty assignment
  // ------------------------------------------------------------

  async function handleRemoveSpecialty(specialty: Specialty) {
    if (!specialtyInstructor) return;

    const confirmed = window.confirm(
      `Remove "${specialty.specialty_name}" from ${specialtyInstructor.full_name}?`,
    );

    if (!confirmed) return;

    setSpecialtyActionLoading(true);
    setSpecialtyError("");

    try {
      const response = await fetch(
        `/api/specialties/${specialtyInstructor.person_ID}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            specialtyId: specialty.specialty_ID,
          }),
        },
      );

      const result: ApiResponse = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to remove specialty.");
      }

      setAssignedSpecialties((previous) =>
        previous.filter((item) => item.specialty_ID !== specialty.specialty_ID),
      );
    } catch (err) {
      console.error(err);

      setSpecialtyError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setSpecialtyActionLoading(false);
    }
  }

  // ------------------------------------------------------------
  // Employee schedule management
  // ------------------------------------------------------------

  function normalizeTime(value: string) {
    return value.slice(0, 5);
  }

  async function openScheduleModal(employee: Employee) {
    setOpenMenuId(null);
    setMenuPosition(null);
    setScheduleEmployee(employee);
    setEmployeeSchedule([]);
    setEditingScheduleSlot(null);
    setScheduleForm({
      dayOfWeek: 1,
      startTime: "09:00",
      endTime: "17:00",
    });
    setScheduleError("");
    setScheduleLoading(true);

    try {
      const response = await fetch(`/api/schedules/${employee.person_ID}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          (data as ApiResponse).message ||
            "Failed to retrieve employee schedule.",
        );
      }

      setEmployeeSchedule(data as EmployeeScheduleSlot[]);
    } catch (err) {
      console.error(err);
      setScheduleError(
        err instanceof Error
          ? err.message
          : "Failed to load employee schedule.",
      );
    } finally {
      setScheduleLoading(false);
    }
  }

  function resetScheduleForm() {
    setEditingScheduleSlot(null);
    setScheduleForm({
      dayOfWeek: 1,
      startTime: "09:00",
      endTime: "17:00",
    });
  }

  function beginEditScheduleSlot(slot: EmployeeScheduleSlot) {
    setEditingScheduleSlot(slot);
    setScheduleForm({
      dayOfWeek: slot.day_of_week,
      startTime: normalizeTime(slot.start_time),
      endTime: normalizeTime(slot.end_time),
    });
    setScheduleError("");
  }

  async function handleSaveScheduleSlot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scheduleEmployee) return;

    if (scheduleForm.endTime <= scheduleForm.startTime) {
      setScheduleError("End time must be later than start time.");
      return;
    }

    setScheduleSubmitting(true);
    setScheduleError("");

    try {
      const isEditing = editingScheduleSlot !== null;
      const payload = isEditing
        ? {
            ...scheduleForm,
            originalDayOfWeek: editingScheduleSlot.day_of_week,
            originalStartTime: normalizeTime(editingScheduleSlot.start_time),
          }
        : scheduleForm;

      const response = await fetch(
        `/api/schedules/${scheduleEmployee.person_ID}`,
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          (result as ApiResponse).message || "Failed to save schedule slot.",
        );
      }

      const refreshedResponse = await fetch(
        `/api/schedules/${scheduleEmployee.person_ID}`,
      );
      const refreshedData = await refreshedResponse.json();

      if (!refreshedResponse.ok) {
        throw new Error(
          (refreshedData as ApiResponse).message ||
            "Schedule was saved, but could not be refreshed.",
        );
      }

      setEmployeeSchedule(refreshedData as EmployeeScheduleSlot[]);
      resetScheduleForm();
    } catch (err) {
      console.error(err);
      setScheduleError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setScheduleSubmitting(false);
    }
  }

  async function handleDeleteScheduleSlot(slot: EmployeeScheduleSlot) {
    if (!scheduleEmployee) return;

    const dayName =
      weekDays.find((day) => day.value === slot.day_of_week)?.label ??
      "selected day";

    const confirmed = window.confirm(
      `Delete the ${normalizeTime(slot.start_time)}–${normalizeTime(
        slot.end_time,
      )} schedule on ${dayName}?`,
    );

    if (!confirmed) return;

    setScheduleSubmitting(true);
    setScheduleError("");

    try {
      const response = await fetch(
        `/api/schedules/${scheduleEmployee.person_ID}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dayOfWeek: slot.day_of_week,
            startTime: normalizeTime(slot.start_time),
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          (result as ApiResponse).message || "Failed to delete schedule slot.",
        );
      }

      setEmployeeSchedule((previous) =>
        previous.filter(
          (item) =>
            !(
              item.day_of_week === slot.day_of_week &&
              normalizeTime(item.start_time) === normalizeTime(slot.start_time)
            ),
        ),
      );

      if (
        editingScheduleSlot &&
        editingScheduleSlot.day_of_week === slot.day_of_week &&
        normalizeTime(editingScheduleSlot.start_time) ===
          normalizeTime(slot.start_time)
      ) {
        resetScheduleForm();
      }
    } catch (err) {
      console.error(err);
      setScheduleError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setScheduleSubmitting(false);
    }
  }

  const scheduleByDay = weekDays.map((day) => ({
    ...day,
    slots: employeeSchedule
      .filter((slot) => slot.day_of_week === day.value)
      .sort((a, b) => a.start_time.localeCompare(b.start_time)),
  }));

  const availableSpecialties = allSpecialties.filter(
    (specialty) =>
      !assignedSpecialties.some(
        (assigned) => assigned.specialty_ID === specialty.specialty_ID,
      ),
  );

  const selectedEmployee = employees.find(
    (employee) => employee.person_ID === openMenuId,
  );

  return (
    <div className="min-h-screen bg-[#F7F5F9] px-6 py-8 md:px-10">
      <div className="mx-auto max-w-7xl">
        {/* Page Header */}
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold text-[#3D0066]">Employees</h1>
            <p className="mt-2 text-sm text-gray-500">
              View and manage gym employees.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setForm(initialForm);
              setFormError("");
              setIsAddModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#510087] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#3D0066]"
          >
            <span className="text-lg leading-none">+</span>
            Add Employee
          </button>
        </div>

        {/* Search and Filters */}
        <div className="mb-6 flex flex-col gap-3 lg:flex-row">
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
              placeholder="Search by employee name or email..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className={`${inputClass} pl-12`}
            />
          </div>

          <select
            value={roleFilter}
            onChange={(event) =>
              setRoleFilter(event.target.value as RoleFilter)
            }
            className={`${inputClass} appearance-none lg:w-48`}
          >
            <option value="ALL">All Roles</option>
            <option value="ADMIN">Admin</option>
            <option value="CASHIER">Cashier</option>
            <option value="EMPLOYEE">Employee</option>
            <option value="INSTRUCTOR">Instructor</option>
          </select>

          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as StatusFilter)
            }
            className={`${inputClass} appearance-none lg:w-44`}
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>

        {/* Employee Table */}
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
            <h2 className="font-semibold text-[#3D0066]">Employee Directory</h2>

            <span className="text-sm text-gray-500">
              {filteredEmployees.length}{" "}
              {filteredEmployees.length === 1 ? "employee" : "employees"}
            </span>
          </div>

          {loading ? (
            <div className="px-6 py-16 text-center text-sm text-gray-500">
              Loading employees...
            </div>
          ) : error ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm text-red-600">{error}</p>
              <button
                type="button"
                onClick={fetchEmployees}
                className="mt-4 rounded-xl bg-[#510087] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#3D0066]"
              >
                Try Again
              </button>
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-gray-500">
              No employees found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-gray-100 bg-[#FAF9FB] text-xs uppercase tracking-wide text-gray-500">
                    <th className="px-6 py-4 font-semibold">Employee Name</th>
                    <th className="px-6 py-4 font-semibold">Email</th>
                    <th className="px-6 py-4 font-semibold">Role</th>
                    <th className="px-6 py-4 font-semibold">Salary</th>
                    <th className="px-6 py-4 font-semibold">Status</th>
                    <th className="w-14 px-4 py-4" />
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredEmployees.map((employee) => (
                    <tr
                      key={employee.person_ID}
                      className="transition hover:bg-purple-50/40"
                    >
                      <td className="whitespace-nowrap px-6 py-5">
                        <span className="font-medium text-gray-800">
                          {employee.full_name}
                          {Number(employee.is_self) === 1 && (
                            <span className="ml-2 text-xs font-medium text-[#8B5AA8]">
                              (You)
                            </span>
                          )}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-6 py-5 text-sm text-gray-600">
                        {employee.email}
                      </td>

                      <td className="whitespace-nowrap px-6 py-5">
                        <span className="text-sm font-medium text-[#510087]">
                          {employee.role}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-6 py-5 text-sm text-gray-700">
                        {currencyFormatter.format(Number(employee.salary))}
                      </td>

                      <td className="whitespace-nowrap px-6 py-5">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            employee.is_active === 1
                              ? "bg-green-100 text-green-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {employee.is_active === 1 ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="px-4 py-5 text-center">
                        <button
                          type="button"
                          aria-label={`Actions for ${employee.full_name}`}
                          aria-expanded={openMenuId === employee.person_ID}
                          onClick={(event) =>
                            toggleActionMenu(event, employee.person_ID)
                          }
                          disabled={updatingId === employee.person_ID}
                          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition ${
                            openMenuId === employee.person_ID
                              ? "bg-purple-100 text-[#510087]"
                              : "text-gray-500 hover:bg-purple-50 hover:text-[#510087]"
                          } disabled:opacity-50`}
                        >
                          {updatingId === employee.person_ID ? (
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

      {/* Floating Action Menu */}
      {openMenuId &&
        menuPosition &&
        selectedEmployee &&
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
            className="w-56 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-xl"
          >
            {/* Edit Salary */}
            <button
              type="button"
              onClick={() => {
                setOpenMenuId(null);
                setMenuPosition(null);
                setSalaryEmployee(selectedEmployee);
                setNewSalary(String(selectedEmployee.salary));
                setSalaryError("");
              }}
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-gray-700 transition hover:bg-purple-50 hover:text-[#510087]"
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
                aria-hidden="true"
              >
                <path d="M12 2v20" />
                <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
              </svg>
              Edit Salary
            </button>

            <button
              type="button"
              onClick={() => openScheduleModal(selectedEmployee)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-gray-700 transition hover:bg-purple-50 hover:text-[#510087]"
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
                aria-hidden="true"
              >
                <rect x="3" y="4" width="18" height="17" rx="2" />
                <path d="M16 2v4M8 2v4M3 10h18" />
                <path d="m9 15 2 2 4-4" />
              </svg>
              Manage Schedule
            </button>

            {selectedEmployee.role === "INSTRUCTOR" && (
              <button
                type="button"
                onClick={() => openSpecialtyModal(selectedEmployee)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-[#510087] transition hover:bg-purple-50"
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
                  aria-hidden="true"
                >
                  <path d="m12 3 2.5 5.1 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8L12 3Z" />
                </svg>
                Manage Specialties
              </button>
            )}

            {Number(selectedEmployee.is_self) === 1 ? (
              <div className="px-4 py-3">
                <p className="text-sm font-medium text-[#3D0066]">
                  Your account
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  You cannot deactivate yourself.
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => toggleEmployeeStatus(selectedEmployee)}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition hover:bg-gray-50 ${
                  selectedEmployee.is_active === 1
                    ? "text-red-600"
                    : "text-[#510087]"
                }`}
              >
                {selectedEmployee.is_active === 1
                  ? "Deactivate Employee"
                  : "Activate Employee"}
              </button>
            )}
          </div>,
          document.body,
        )}

      {/* Add Employee Modal */}
      {isAddModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setIsAddModalOpen(false);
              }
            }}
          >
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
                <div>
                  <h2 className="text-xl font-bold text-[#3D0066]">
                    Add Employee
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Enter the employee&apos;s information below.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-gray-800"
                  aria-label="Close dialog"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleAddEmployee}>
                <div className="grid grid-cols-1 gap-5 p-6 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Full Name *</label>
                    <input
                      required
                      type="text"
                      value={form.fullName}
                      onChange={(event) =>
                        setForm({ ...form, fullName: event.target.value })
                      }
                      placeholder="Enter full name"
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass}>Email Address *</label>
                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={(event) =>
                        setForm({ ...form, email: event.target.value })
                      }
                      placeholder="employee@example.com"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Sex *</label>
                    <select
                      required
                      value={form.sex}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          sex: event.target.value as "Male" | "Female",
                        })
                      }
                      className={`${inputClass} appearance-none`}
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Date of Birth *</label>
                    <input
                      required
                      type="date"
                      value={form.dateOfBirth}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          dateOfBirth: event.target.value,
                        })
                      }
                      max={new Date().toISOString().split("T")[0]}
                      className={`${inputClass} [color-scheme:light]`}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass}>Initial Password *</label>
                    <input
                      required
                      type="password"
                      minLength={8}
                      value={form.password}
                      onChange={(event) =>
                        setForm({ ...form, password: event.target.value })
                      }
                      placeholder="At least 8 characters"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Employee Role *</label>
                    <select
                      required
                      value={form.role}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          role: event.target.value as EmployeeRole,
                        })
                      }
                      className={`${inputClass} appearance-none`}
                    >
                      <option value="EMPLOYEE">Employee</option>
                      <option value="ADMIN">Admin</option>
                      <option value="CASHIER">Cashier</option>
                      <option value="INSTRUCTOR">Instructor</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Monthly Salary (IDR) *</label>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.salary}
                      onChange={(event) =>
                        setForm({ ...form, salary: event.target.value })
                      }
                      placeholder="5000000"
                      className={inputClass}
                    />
                  </div>

                  {formError && (
                    <div className="sm:col-span-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                      {formError}
                    </div>
                  )}
                </div>

                <div className="flex flex-col-reverse justify-end gap-3 border-t border-gray-100 px-6 py-5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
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
                    {submitting ? "Creating..." : "Create Employee"}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {/* Edit Employee Salary Modal */}
      {salaryEmployee &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[10002] flex items-center justify-center bg-black/50 p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !salarySubmitting) {
                setSalaryEmployee(null);
              }
            }}
          >
            <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
                <div>
                  <h2 className="text-xl font-bold text-[#3D0066]">
                    Edit Salary
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Update the employee{"'"}s monthly salary.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSalaryEmployee(null)}
                  disabled={salarySubmitting}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 disabled:opacity-50"
                  aria-label="Close dialog"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleUpdateSalary}>
                <div className="space-y-5 p-6">
                  <div>
                    <p className="text-sm text-gray-500">Employee</p>
                    <p className="mt-1 font-semibold text-gray-800">
                      {salaryEmployee.full_name}
                    </p>
                  </div>

                  <div>
                    <label htmlFor="employeeSalary" className={labelClass}>
                      Monthly Salary (IDR) *
                    </label>

                    <input
                      id="employeeSalary"
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={newSalary}
                      onChange={(event) => setNewSalary(event.target.value)}
                      placeholder="5000000"
                      className={inputClass}
                    />

                    {newSalary !== "" &&
                      Number.isFinite(Number(newSalary)) &&
                      Number(newSalary) >= 0 && (
                        <p className="mt-2 text-xs text-gray-500">
                          Preview: {currencyFormatter.format(Number(newSalary))}
                        </p>
                      )}
                  </div>

                  {salaryError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                      {salaryError}
                    </div>
                  )}
                </div>

                <div className="flex flex-col-reverse justify-end gap-3 border-t border-gray-100 px-6 py-5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setSalaryEmployee(null)}
                    disabled={salarySubmitting}
                    className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={salarySubmitting}
                    className="rounded-xl bg-[#510087] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#3D0066] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {salarySubmitting ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {/* Manage Employee Schedule Modal */}
      {scheduleEmployee &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[10003] flex items-center justify-center bg-black/50 p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !scheduleSubmitting) {
                setScheduleEmployee(null);
                resetScheduleForm();
              }
            }}
          >
            <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
                <div>
                  <h2 className="text-xl font-bold text-[#3D0066]">
                    Manage Schedule
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Weekly working hours for {scheduleEmployee.full_name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (scheduleSubmitting) return;
                    setScheduleEmployee(null);
                    resetScheduleForm();
                  }}
                  disabled={scheduleSubmitting}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 disabled:opacity-50"
                  aria-label="Close dialog"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-6 p-6">
                {scheduleLoading ? (
                  <div className="py-10 text-center text-sm text-gray-500">
                    Loading weekly schedule...
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-gray-800">
                          Weekly Schedule
                        </h3>
                        <span className="text-xs text-gray-500">
                          {employeeSchedule.length} time{" "}
                          {employeeSchedule.length === 1 ? "slot" : "slots"}
                        </span>
                      </div>

                      <div className="space-y-3">
                        {scheduleByDay.map((day) => (
                          <div
                            key={day.value}
                            className="rounded-xl border border-gray-100 p-4"
                          >
                            <div className="mb-2 flex items-center justify-between">
                              <h4 className="text-sm font-semibold text-[#3D0066]">
                                {day.label}
                              </h4>
                              {day.slots.length === 0 && (
                                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-500">
                                  No schedule
                                </span>
                              )}
                            </div>

                            {day.slots.length > 0 && (
                              <div className="space-y-2">
                                {day.slots.map((slot) => (
                                  <div
                                    key={`${slot.day_of_week}-${slot.start_time}`}
                                    className={`flex flex-col justify-between gap-3 rounded-lg px-3 py-2.5 sm:flex-row sm:items-center ${
                                      editingScheduleSlot &&
                                      editingScheduleSlot.day_of_week ===
                                        slot.day_of_week &&
                                      normalizeTime(
                                        editingScheduleSlot.start_time,
                                      ) === normalizeTime(slot.start_time)
                                        ? "border border-[#5C0099]/30 bg-purple-50"
                                        : "bg-gray-50"
                                    }`}
                                  >
                                    <span className="text-sm font-medium text-gray-700">
                                      {normalizeTime(slot.start_time)} –{" "}
                                      {normalizeTime(slot.end_time)}
                                    </span>
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={scheduleSubmitting}
                                        onClick={() =>
                                          beginEditScheduleSlot(slot)
                                        }
                                        className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#510087] transition hover:bg-purple-100 disabled:opacity-50"
                                      >
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        disabled={scheduleSubmitting}
                                        onClick={() =>
                                          handleDeleteScheduleSlot(slot)
                                        }
                                        className="rounded-lg px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                                      >
                                        Delete
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <form
                      onSubmit={handleSaveScheduleSlot}
                      className="rounded-xl border border-purple-100 bg-purple-50/40 p-5"
                    >
                      <div className="mb-4">
                        <h3 className="text-sm font-semibold text-[#3D0066]">
                          {editingScheduleSlot
                            ? "Edit Time Slot"
                            : "Add Time Slot"}
                        </h3>
                        <p className="mt-1 text-xs text-gray-500">
                          Add multiple time slots to a day if needed. Adjacent
                          slots are allowed, but overlapping slots are not.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                          <label className={labelClass}>Day *</label>
                          <select
                            required
                            value={scheduleForm.dayOfWeek}
                            onChange={(event) =>
                              setScheduleForm((previous) => ({
                                ...previous,
                                dayOfWeek: Number(event.target.value),
                              }))
                            }
                            className={`${inputClass} appearance-none`}
                          >
                            {weekDays.map((day) => (
                              <option key={day.value} value={day.value}>
                                {day.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className={labelClass}>Start Time *</label>
                          <input
                            required
                            type="time"
                            value={scheduleForm.startTime}
                            onChange={(event) =>
                              setScheduleForm((previous) => ({
                                ...previous,
                                startTime: event.target.value,
                              }))
                            }
                            className={`${inputClass} [color-scheme:light]`}
                          />
                        </div>

                        <div>
                          <label className={labelClass}>End Time *</label>
                          <input
                            required
                            type="time"
                            value={scheduleForm.endTime}
                            onChange={(event) =>
                              setScheduleForm((previous) => ({
                                ...previous,
                                endTime: event.target.value,
                              }))
                            }
                            className={`${inputClass} [color-scheme:light]`}
                          />
                        </div>
                      </div>

                      <div className="mt-4 flex flex-col-reverse justify-end gap-3 sm:flex-row">
                        {editingScheduleSlot && (
                          <button
                            type="button"
                            disabled={scheduleSubmitting}
                            onClick={resetScheduleForm}
                            className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-medium text-gray-600 transition hover:bg-white disabled:opacity-50"
                          >
                            Cancel Edit
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={scheduleSubmitting}
                          className="rounded-xl bg-[#510087] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#3D0066] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {scheduleSubmitting
                            ? "Saving..."
                            : editingScheduleSlot
                              ? "Save Changes"
                              : "Add Time Slot"}
                        </button>
                      </div>
                    </form>
                  </>
                )}

                {scheduleError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                    {scheduleError}
                  </div>
                )}
              </div>

              <div className="flex justify-end border-t border-gray-100 px-6 py-5">
                <button
                  type="button"
                  onClick={() => {
                    if (scheduleSubmitting) return;
                    setScheduleEmployee(null);
                    resetScheduleForm();
                  }}
                  disabled={scheduleSubmitting}
                  className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Manage Instructor Specialties Modal */}
      {specialtyInstructor &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/50 p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setSpecialtyInstructor(null);
              }
            }}
          >
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
                <div>
                  <h2 className="text-xl font-bold text-[#3D0066]">
                    Manage Specialties
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    {specialtyInstructor.full_name}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSpecialtyInstructor(null)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100"
                  aria-label="Close dialog"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-6 p-6">
                {/* Assigned Specialties */}
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-gray-800">
                      Assigned Specialties
                    </h3>

                    <span className="text-xs text-gray-500">
                      {assignedSpecialties.length} assigned
                    </span>
                  </div>

                  {specialtyLoading ? (
                    <p className="py-6 text-center text-sm text-gray-500">
                      Loading specialties...
                    </p>
                  ) : assignedSpecialties.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-gray-300 px-4 py-8 text-center">
                      <p className="text-sm font-medium text-gray-600">
                        No specialties assigned yet.
                      </p>
                      <p className="mt-1 text-xs text-gray-400">
                        Add a specialty below.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {assignedSpecialties.map((specialty) => (
                        <div
                          key={specialty.specialty_ID}
                          className="flex items-center justify-between gap-3 rounded-xl border border-purple-100 bg-purple-50/50 px-4 py-3"
                        >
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

                          <button
                            type="button"
                            disabled={specialtyActionLoading}
                            onClick={() => handleRemoveSpecialty(specialty)}
                            className="rounded-lg p-2 text-gray-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                            aria-label={`Remove ${specialty.specialty_name}`}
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
                              <path d="M18 6 6 18M6 6l12 12" />
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Add Specialty */}
                {!specialtyLoading && (
                  <div>
                    <h3 className="mb-3 text-sm font-semibold text-gray-800">
                      Add a Specialty
                    </h3>

                    {availableSpecialties.length === 0 ? (
                      <div className="rounded-xl bg-gray-50 px-4 py-4 text-sm text-gray-500">
                        {allSpecialties.length === 0
                          ? "No specialties exist yet. Create one in Specialty Management first."
                          : "This instructor already has every available specialty."}
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3 sm:flex-row">
                        <select
                          value={selectedSpecialtyId}
                          onChange={(event) =>
                            setSelectedSpecialtyId(event.target.value)
                          }
                          className={`${inputClass} min-w-0 flex-1 appearance-none`}
                        >
                          <option value="">Select a specialty...</option>

                          {availableSpecialties.map((specialty) => (
                            <option
                              key={specialty.specialty_ID}
                              value={specialty.specialty_ID}
                            >
                              {specialty.specialty_name}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={handleAssignSpecialty}
                          disabled={
                            !selectedSpecialtyId || specialtyActionLoading
                          }
                          className="inline-flex h-[46px] items-center justify-center gap-2 rounded-xl bg-[#510087] px-5 text-sm font-semibold text-white transition hover:bg-[#3D0066] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <span className="text-lg leading-none">+</span>
                          Add
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Error */}
                {specialtyError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                    {specialtyError}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex justify-end border-t border-gray-100 px-6 py-5">
                <button
                  type="button"
                  onClick={() => setSpecialtyInstructor(null)}
                  className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-medium text-gray-600 transition hover:bg-gray-50"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
