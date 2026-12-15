"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { type AuthActionState, signInAction } from "@/app/actions/auth";

const initialState: AuthActionState = {
  status: "idle",
};

type LoginFormProps = {
  nextPath?: string;
  bannerError?: string;
  bannerInfo?: string;
};

export function LoginForm({
  nextPath,
  bannerError,
  bannerInfo,
}: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(
    signInAction,
    initialState
  );
  const [email, setEmail] = useState("");

  const displayError =
    state.status === "error" && state.message ? state.message : bannerError;

  return (
    <form action={formAction} noValidate className="space-y-5">
      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}

      {bannerInfo && state.status === "idle" ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          {bannerInfo}
        </div>
      ) : null}

      {displayError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          {displayError}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="email"
          className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
        >
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={isPending}
          placeholder="you@example.com"
          aria-invalid={Boolean(state.fieldErrors?.email)}
          aria-describedby={
            state.fieldErrors?.email ? "login-email-error" : undefined
          }
          className="block w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-300 dark:focus:ring-zinc-100/10"
        />
        {state.fieldErrors?.email ? (
          <p
            id="login-email-error"
            className="text-xs text-red-600 dark:text-red-400"
          >
            {state.fieldErrors.email}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="password"
          className="block text-sm font-medium text-zinc-800 dark:text-zinc-200"
        >
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={isPending}
          placeholder="Enter your password"
          aria-invalid={Boolean(state.fieldErrors?.password)}
          aria-describedby={
            state.fieldErrors?.password ? "login-password-error" : undefined
          }
          className="block w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700/80 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-zinc-300 dark:focus:ring-zinc-100/10"
        />
        {state.fieldErrors?.password ? (
          <p
            id="login-password-error"
            className="text-xs text-red-600 dark:text-red-400"
          >
            {state.fieldErrors.password}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-all hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-900/20 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-65 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 dark:focus:ring-zinc-100/20 dark:focus:ring-offset-zinc-900"
      >
        {isPending ? (
          <>
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
            />
            Signing in…
          </>
        ) : (
          "Sign in"
        )}
      </button>

      <p className="pt-1 text-center text-sm text-zinc-600 dark:text-zinc-400">
        New to MyPilot?{" "}
        <Link
          href="/signup"
          className="font-medium text-zinc-950 underline-offset-4 hover:underline dark:text-zinc-100"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}
