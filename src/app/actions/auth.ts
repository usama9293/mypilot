"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  extractFieldErrors,
  getSafeRedirectPath,
  loginSchema,
  signupSchema,
} from "@/lib/validations/auth";
import { createClient } from "@/utils/supabase/server";

export type AuthActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  email?: string;
};

async function getSiteOrigin(): Promise<string> {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configuredUrl) {
    return configuredUrl.replace(/\/+$/, "");
  }

  const headerList = await headers();
  const origin = headerList.get("origin");
  if (origin) {
    return origin.replace(/\/+$/, "");
  }

  const forwardedHost = headerList.get("x-forwarded-host");
  const host = forwardedHost ?? headerList.get("host");
  if (host) {
    const proto =
      headerList.get("x-forwarded-proto") ??
      (host.startsWith("localhost") || host.startsWith("127.0.0.1")
        ? "http"
        : "https");
    return `${proto}://${host}`;
  }

  return "http://localhost:3000";
}

export async function signInAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = loginSchema.safeParse({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error.issues),
    };
  }

  const nextPath = getSafeRedirectPath(
    typeof formData.get("next") === "string"
      ? (formData.get("next") as string)
      : null,
    "/today"
  );

  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    const lower = error.message.toLowerCase();
    if (lower.includes("email not confirmed")) {
      return {
        status: "error",
        message:
          "Your email address is not verified yet. Please check your inbox for the confirmation link.",
      };
    }

    if (lower.includes("invalid login credentials")) {
      return {
        status: "error",
        message: "Invalid email or password. Please try again.",
      };
    }

    return {
      status: "error",
      message: error.message || "Unable to sign in. Please try again.",
    };
  }

  revalidatePath("/", "layout");
  redirect(nextPath);
}

export async function signUpAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = signupSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Please review the highlighted fields.",
      fieldErrors: extractFieldErrors(parsed.error.issues),
    };
  }

  const origin = await getSiteOrigin();
  const emailRedirectTo = `${origin}/auth/callback?next=/today`;

  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo,
      data: {
        full_name: parsed.data.name,
        name: parsed.data.name,
      },
    },
  });

  if (error) {
    return {
      status: "error",
      message: error.message || "Unable to create your account. Please try again.",
    };
  }

  if (data.session) {
    revalidatePath("/", "layout");
    redirect("/today");
  }

  return {
    status: "success",
    email: parsed.data.email,
    message:
      "Check your inbox to verify your email address. Once confirmed, you'll be signed in to MyPilot automatically.",
  };
}

export async function signOutAction(): Promise<void> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  await supabase.auth.signOut();

  revalidatePath("/", "layout");
  redirect("/login");
}
