"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

type UserRole = "ADMIN" | "CASHIER" | "EMPLOYEE" | "INSTRUCTOR" | "MEMBER";

type LoginForm = {
  email: string;
  password: string;
};

type LoginResponse = {
  message?: string;
  user?: {
    person_ID: string;
    full_name: string;
    email: string;
    role: UserRole;
  };
};

type FieldErrors = Partial<Record<keyof LoginForm, string>>;

function ErrorMessage({ message }: { message?: string }) {
  if (!message) return null;

  return (
    <p className="mt-1 text-sm text-red-600" role="alert">
      {message}
    </p>
  );
}

export default function LoginPage() {
  const router = useRouter();

  const [form, setForm] = useState<LoginForm>({
    email: "",
    password: "",
  });

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [generalError, setGeneralError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Handle input changes.
  function handleChange(field: keyof LoginForm, value: string) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setFieldErrors((previous) => ({
      ...previous,
      [field]: "",
    }));

    setGeneralError("");
  }

  // Validate form.
  function validateForm(): boolean {
    const errors: FieldErrors = {};

    const normalizedEmail = form.email.trim();

    if (!normalizedEmail) {
      errors.email = "Please enter your email address.";
    } else if (
      normalizedEmail.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      errors.email = "Please enter a valid email address.";
    }

    if (!form.password) {
      errors.password = "Please enter your password.";
    }

    setFieldErrors(errors);

    return Object.keys(errors).length === 0;
  }

  // Redirect based on account role.
  function redirectByRole(role: UserRole) {
    const routes: Record<UserRole, string> = {
      MEMBER: "/dashboard",
      ADMIN: "/admin",
      CASHIER: "/cashier",
      EMPLOYEE: "/employee",
      INSTRUCTOR: "/instructor",
    };

    router.replace(routes[role]);
    router.refresh();
  }

  // Submit login.
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setFieldErrors({});
    setGeneralError("");

    if (!validateForm()) return;

    setSubmitting(true);

    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: form.email.trim().toLowerCase(),
          password: form.password,
        }),
      });

      const data: LoginResponse = await response.json();

      if (!response.ok) {
        setGeneralError(
          data.message || "Login failed. Please check your credentials.",
        );
        return;
      }

      if (!data.user) {
        setGeneralError("Unable to retrieve your account information.");
        return;
      }

      redirectByRole(data.user.role);
    } catch {
      setGeneralError("Unable to connect to the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  // Shared input styling.
  const inputClass = (field: keyof LoginForm) =>
    `h-12 w-full rounded-lg border bg-white px-4 text-base text-gray-900 placeholder:text-gray-400 outline-none transition focus:ring-2 ${
      fieldErrors[field]
        ? "border-red-500 focus:border-red-500 focus:ring-red-100"
        : "border-gray-300 focus:border-[#510087] focus:ring-[#510087]/15"
    }`;

  return (
    <main className="min-h-screen bg-[#F7F5F9] px-4 py-10">
      {/* Brand Logo */}
      <div className="mx-auto mb-6 flex max-w-2xl justify-center">
        <Image
          src="/body-eloquence-large-logo.png"
          alt="Body Eloquence"
          width={1000}
          height={350}
          priority
          className="h-auto w-80 object-contain"
        />
      </div>

      <div className="mx-auto w-full max-w-2xl overflow-hidden rounded-xl bg-white shadow-lg shadow-purple-950/5">
        {/* Header */}
        <div className="border-b border-gray-100 p-6 sm:p-10">
          <p className="mb-3 text-sm font-bold uppercase tracking-[0.18em] text-[#5C0099]">
            Body Eloquence
          </p>

          <h1 className="text-3xl font-bold text-gray-900">Welcome Back</h1>

          <p className="mt-2 text-sm text-gray-500">
            Log in to access your Body Eloquence account.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-8 p-6 sm:p-10"
          noValidate
        >
          {/* Account Information */}
          <section className="space-y-4">
            <h2 className="border-b-2 border-[#FDC500] pb-2 text-lg font-bold text-[#3D0066]">
              Account Information
            </h2>

            {/* Email */}
            <div>
              <label
                htmlFor="email"
                className="mb-1 block text-sm font-medium text-gray-700"
              >
                Email Address
              </label>

              <input
                id="email"
                type="email"
                maxLength={255}
                autoComplete="email"
                value={form.email}
                onChange={(event) => handleChange("email", event.target.value)}
                placeholder="Enter your email address"
                aria-invalid={Boolean(fieldErrors.email)}
                className={inputClass("email")}
              />

              <ErrorMessage message={fieldErrors.email} />
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="password"
                className="mb-1 block text-sm font-medium text-gray-700"
              >
                Password
              </label>

              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={form.password}
                onChange={(event) =>
                  handleChange("password", event.target.value)
                }
                placeholder="Enter your password"
                aria-invalid={Boolean(fieldErrors.password)}
                className={inputClass("password")}
              />

              <ErrorMessage message={fieldErrors.password} />
            </div>
          </section>

          {/* General Error */}
          {generalError && (
            <div
              className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
              role="alert"
            >
              {generalError}
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#510087] px-4 py-3 font-semibold text-white transition hover:bg-[#3D0066] focus:outline-none focus:ring-2 focus:ring-[#FDC500] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Logging In..." : "Login"}
          </button>

          {/* Registration Link */}
          <p className="text-center text-sm text-gray-500">
            No account yet?{" "}
            <a
              href="/registeration"
              className="font-semibold text-[#5C0099] underline decoration-[#FDC500] decoration-2 underline-offset-4 hover:text-[#3D0066]"
            >
              Register here
            </a>
          </p>
        </form>
      </div>

      <p className="mt-6 text-center text-xs text-gray-400">
        © {new Date().getFullYear()} Body Eloquence. All rights reserved.
      </p>
    </main>
  );
}
