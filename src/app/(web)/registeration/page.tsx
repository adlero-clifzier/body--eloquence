"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

type Membership = {
  product_ID: string;
  product_name: string;
  price: number | string;
  stock_quantity: number;
  duration: number;
};

type RegisterForm = {
  full_name: string;
  email: string;
  sex: "Male" | "Female";
  date_of_birth: string;
  password: string;
  product_ID: string;
};

type FieldErrors = Partial<Record<keyof RegisterForm, string>>;

type RegisterResponse = {
  message?: string;
  person_ID?: string;
  errors?: FieldErrors;
};

function ErrorMessage({ message }: { message?: string }) {
  if (!message) return null;

  return (
    <p className="mt-1 text-sm text-red-600" role="alert">
      {message}
    </p>
  );
}

export default function RegisterPage() {
  const router = useRouter();

  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [loadingMemberships, setLoadingMemberships] = useState(true);
  const [membershipLoadError, setMembershipLoadError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [generalError, setGeneralError] = useState("");

  const [form, setForm] = useState<RegisterForm>({
    full_name: "",
    email: "",
    sex: "Male",
    date_of_birth: "",
    password: "",
    product_ID: "",
  });

  // Retrieve membership plans.
  useEffect(() => {
    async function fetchMemberships() {
      try {
        const response = await fetch("/api/membership");

        if (!response.ok) {
          throw new Error("Unable to retrieve membership plans.");
        }

        const data: Membership[] = await response.json();
        setMemberships(data);
      } catch (error) {
        setMembershipLoadError(
          error instanceof Error
            ? error.message
            : "Something went wrong while loading memberships.",
        );
      } finally {
        setLoadingMemberships(false);
      }
    }

    fetchMemberships();
  }, []);

  // Handle input changes.
  function handleChange(field: keyof RegisterForm, value: string) {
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

    if (!form.full_name.trim()) {
      errors.full_name = "Please enter your full name.";
    } else if (form.full_name.trim().length > 150) {
      errors.full_name = "Name cannot exceed 150 characters.";
    }

    const normalizedEmail = form.email.trim();

    if (!normalizedEmail) {
      errors.email = "Please enter your email address.";
    } else if (
      normalizedEmail.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      errors.email = "Please enter a valid email address.";
    }

    if (!form.date_of_birth) {
      errors.date_of_birth = "Please enter your date of birth.";
    } else if (form.date_of_birth > new Date().toISOString().slice(0, 10)) {
      errors.date_of_birth = "Date of birth cannot be in the future.";
    }

    if (!form.password) {
      errors.password = "Please enter a password.";
    } else if (form.password.length < 8 || form.password.length > 72) {
      errors.password = "Password must be between 8 and 72 characters.";
    }

    if (!form.product_ID) {
      errors.product_ID = "Please select a membership plan.";
    }

    setFieldErrors(errors);

    return Object.keys(errors).length === 0;
  }

  // Submit registration.
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setFieldErrors({});
    setGeneralError("");

    if (!validateForm()) return;

    setSubmitting(true);

    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          full_name: form.full_name.trim(),
          email: form.email.trim().toLowerCase(),
        }),
      });

      const data: RegisterResponse = await response.json();

      if (!response.ok) {
        if (data.errors) {
          setFieldErrors(data.errors);
        } else {
          setGeneralError(
            data.message || "Registration failed. Please try again.",
          );
        }

        return;
      }

      alert(
        `Registration successful!\n\nYour Person ID is: ${data.person_ID}\n\nPlease save this ID for future reference.`,
      );

      router.push("/dashboard");
      router.refresh();
    } catch {
      setGeneralError("Unable to connect to the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const availableMemberships = memberships.filter(
    (membership) => membership.stock_quantity > 0,
  );

  // Shared input styling.
  const inputClass = (field: keyof RegisterForm) =>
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

          <h1 className="text-3xl font-bold text-gray-900">
            Create Your Account
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            Begin your fitness journey with Body Eloquence. Register and choose
            your membership plan.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-8 p-6 sm:p-10"
          noValidate
        >
          {/* Personal Information */}
          <section className="space-y-4">
            <h2 className="border-b-2 border-[#FDC500] pb-2 text-lg font-bold text-[#3D0066]">
              Personal Information
            </h2>

            {/* Full Name */}
            <div>
              <label
                htmlFor="full_name"
                className="mb-1 block text-sm font-medium text-gray-700"
              >
                Full Name
              </label>

              <input
                id="full_name"
                type="text"
                maxLength={150}
                value={form.full_name}
                onChange={(event) =>
                  handleChange("full_name", event.target.value)
                }
                placeholder="Enter your full name"
                aria-invalid={Boolean(fieldErrors.full_name)}
                className={inputClass("full_name")}
              />

              <ErrorMessage message={fieldErrors.full_name} />
            </div>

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

              <p className="mt-1 text-xs text-gray-500">
                You will use this email address to log in.
              </p>
            </div>

            {/* Sex and Date of Birth */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sex"
                  className="mb-1 block text-sm font-medium text-gray-700"
                >
                  Sex
                </label>

                <select
                  id="sex"
                  value={form.sex}
                  onChange={(event) =>
                    handleChange("sex", event.target.value as "Male" | "Female")
                  }
                  aria-invalid={Boolean(fieldErrors.sex)}
                  className={inputClass("sex")}
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>

                <ErrorMessage message={fieldErrors.sex} />
              </div>

              <div>
                <label
                  htmlFor="date_of_birth"
                  className="mb-1 block text-sm font-medium text-gray-700"
                >
                  Date of Birth
                </label>

                <input
                  id="date_of_birth"
                  type="date"
                  value={form.date_of_birth}
                  onChange={(event) =>
                    handleChange("date_of_birth", event.target.value)
                  }
                  aria-invalid={Boolean(fieldErrors.date_of_birth)}
                  className={inputClass("date_of_birth")}
                />

                <ErrorMessage message={fieldErrors.date_of_birth} />
              </div>
            </div>
          </section>

          {/* Account Information */}
          <section className="space-y-4">
            <h2 className="border-b-2 border-[#FDC500] pb-2 text-lg font-bold text-[#3D0066]">
              Account Information
            </h2>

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
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                value={form.password}
                onChange={(event) =>
                  handleChange("password", event.target.value)
                }
                placeholder="At least 8 characters"
                aria-invalid={Boolean(fieldErrors.password)}
                className={inputClass("password")}
              />

              <ErrorMessage message={fieldErrors.password} />

              <p className="mt-1 text-xs text-gray-500">
                Your password will be securely hashed before storage.
              </p>
            </div>
          </section>

          {/* Membership Selection */}
          <section className="space-y-4">
            <div>
              <h2 className="border-b-2 border-[#FDC500] pb-2 text-lg font-bold text-[#3D0066]">
                Choose Your Membership
              </h2>

              <p className="mt-2 text-sm text-gray-500">
                Select a membership plan to complete your registration.
              </p>
            </div>

            {loadingMemberships ? (
              <p className="text-sm text-gray-500">
                Loading membership plans...
              </p>
            ) : membershipLoadError ? (
              <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
                {membershipLoadError}
              </div>
            ) : memberships.length === 0 ? (
              <div className="rounded-lg bg-yellow-50 p-4 text-sm text-yellow-800">
                No membership plans have been added yet. Please contact the
                administrator.
              </div>
            ) : (
              <div className="space-y-3">
                {memberships.map((membership) => {
                  const soldOut = membership.stock_quantity <= 0;
                  const selected = form.product_ID === membership.product_ID;

                  return (
                    <label
                      key={membership.product_ID}
                      className={`flex items-center justify-between gap-4 rounded-lg border p-4 transition ${
                        soldOut
                          ? "cursor-not-allowed bg-gray-100 opacity-50"
                          : selected
                            ? "cursor-pointer border-[#5C0099] bg-purple-50 ring-1 ring-[#5C0099]"
                            : "cursor-pointer border-gray-200 hover:border-[#5C0099]"
                      }`}
                    >
                      <div className="min-w-0">
                        <h3 className="font-semibold text-gray-900">
                          {membership.product_name}
                        </h3>

                        <p className="mt-1 text-sm text-gray-600">
                          {membership.duration} month(s)
                        </p>

                        <p className="mt-1 text-sm font-bold text-[#3D0066]">
                          Rp {Number(membership.price).toLocaleString("id-ID")}
                        </p>

                        <p
                          className={`mt-1 text-xs font-medium ${
                            soldOut ? "text-red-600" : "text-green-700"
                          }`}
                        >
                          {soldOut
                            ? "Sold Out"
                            : `${membership.stock_quantity} quota remaining`}
                        </p>
                      </div>

                      <input
                        type="radio"
                        name="membership"
                        disabled={soldOut}
                        checked={selected}
                        onChange={() =>
                          handleChange("product_ID", membership.product_ID)
                        }
                        className="h-5 w-5 accent-[#5C0099]"
                      />
                    </label>
                  );
                })}
              </div>
            )}

            <ErrorMessage message={fieldErrors.product_ID} />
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
            disabled={
              submitting ||
              loadingMemberships ||
              Boolean(membershipLoadError) ||
              availableMemberships.length === 0
            }
            className="w-full rounded-lg bg-[#510087] px-4 py-3 font-semibold text-white transition hover:bg-[#3D0066] focus:outline-none focus:ring-2 focus:ring-[#FDC500] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Creating Account..." : "Register"}
          </button>

          {/* Login Link */}
          <p className="text-center text-sm text-gray-500">
            Already have an account?{" "}
            <a
              href="/login"
              className="font-semibold text-[#5C0099] underline decoration-[#FDC500] decoration-2 underline-offset-4 hover:text-[#3D0066]"
            >
              Login here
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
