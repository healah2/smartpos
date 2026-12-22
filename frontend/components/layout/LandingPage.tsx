"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, LogIn, Shield } from "lucide-react";

interface Registration {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

type RegistrationStatus = {
  type: "idle" | "loading" | "success" | "error";
  message: string;
};

const initialRegistration: Registration = {
  fullName: "",
  email: "",
  password: "",
  confirmPassword: "",
};

export default function LandingPage() {
  const [registration, setRegistration] = useState(initialRegistration);
  const [status, setStatus] = useState<RegistrationStatus>({
    type: "idle",
    message: "",
  });

  const handleRegistration = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (registration.password !== registration.confirmPassword) {
      setStatus({ type: "error", message: "Passwords do not match." });
      return;
    }

    setStatus({ type: "loading", message: "Creating account..." });

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: registration.fullName,
          email: registration.email,
          password: registration.password,
        }),
      });
      const data: { error?: string; message?: string } = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to create the admin account.");
      }

      setStatus({
        type: "success",
        message: data.message || "Administrator account created successfully.",
      });
      setRegistration(initialRegistration);
    } catch (error) {
      setStatus({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Unable to connect to the registration service.",
      });
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10">
      <section className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl md:grid-cols-[1fr_1.15fr]">
        <div className="flex flex-col justify-center bg-[#162852] p-8 text-white sm:p-10">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-white/10">
            <Shield className="h-7 w-7" />
          </div>
          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-blue-200">
            Get started
          </p>
          <h1 className="mb-3 text-3xl font-bold">
            Create the administrator account
          </h1>
          <p className="mb-6 text-blue-100">
            Set up the first administrator to configure stores, users, products,
            and sales.
          </p>
          <Link
            href="/login"
            className="flex w-fit items-center gap-2 rounded-lg border border-white/25 px-5 py-3 font-semibold text-white transition hover:bg-white/10"
          >
            <LogIn className="h-5 w-5" />
            Login if you already have an account
          </Link>
        </div>

        <form onSubmit={handleRegistration} className="p-6 sm:p-10">
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-gray-700 sm:col-span-2">
              Full name
              <input
                required
                autoComplete="name"
                type="text"
                value={registration.fullName}
                onChange={(event) =>
                  setRegistration({ ...registration, fullName: event.target.value })
                }
                className="mt-2 w-full rounded-lg border border-gray-300 px-4 py-3 text-base font-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                placeholder="Enter full name"
              />
            </label>

            <label className="text-sm font-semibold text-gray-700 sm:col-span-2">
              Email address
              <input
                required
                autoComplete="email"
                type="email"
                value={registration.email}
                onChange={(event) =>
                  setRegistration({ ...registration, email: event.target.value })
                }
                className="mt-2 w-full rounded-lg border border-gray-300 px-4 py-3 text-base font-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                placeholder="admin@example.com"
              />
            </label>

            <label className="text-sm font-semibold text-gray-700">
              Password
              <input
                required
                autoComplete="new-password"
                minLength={8}
                type="password"
                value={registration.password}
                onChange={(event) =>
                  setRegistration({ ...registration, password: event.target.value })
                }
                className="mt-2 w-full rounded-lg border border-gray-300 px-4 py-3 text-base font-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                placeholder="Minimum 8 characters"
              />
            </label>

            <label className="text-sm font-semibold text-gray-700">
              Confirm password
              <input
                required
                autoComplete="new-password"
                minLength={8}
                type="password"
                value={registration.confirmPassword}
                onChange={(event) =>
                  setRegistration({
                    ...registration,
                    confirmPassword: event.target.value,
                  })
                }
                className="mt-2 w-full rounded-lg border border-gray-300 px-4 py-3 text-base font-normal outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                placeholder="Repeat password"
              />
            </label>
          </div>

          {status.message && (
            <div
              role="status"
              className={`mt-4 rounded-lg border px-4 py-3 text-sm ${
                status.type === "success"
                  ? "border-green-200 bg-green-50 text-green-700"
                  : status.type === "error"
                    ? "border-red-200 bg-red-50 text-red-700"
                    : "border-blue-200 bg-blue-50 text-blue-700"
              }`}
            >
              {status.message}
            </div>
          )}

          <button
            type="submit"
            disabled={status.type === "loading"}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3.5 font-semibold text-white shadow-md transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {status.type === "loading"
              ? "Creating account..."
              : "Create admin account"}
            <ArrowRight className="h-5 w-5" />
          </button>
        </form>
      </section>
    </main>
  );
}
