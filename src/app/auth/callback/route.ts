import { type EmailOtpType } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { getSafeRedirectPath } from "@/lib/validations/auth";
import { createClient } from "@/utils/supabase/server";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

function getRedirectOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocalEnv = process.env.NODE_ENV === "development";

  if (!isLocalEnv && forwardedHost) {
    const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https";
    return `${forwardedProto}://${forwardedHost}`;
  }

  return request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const typeParam = searchParams.get("type");
  const authError = searchParams.get("error");
  const nextPath = getSafeRedirectPath(searchParams.get("next"), "/today");
  const origin = getRedirectOrigin(request);

  if (authError) {
    const errorUrl = new URL("/login", origin);
    errorUrl.searchParams.set("error", "verification_failed");
    return NextResponse.redirect(errorUrl);
  }

  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const successUrl = new URL(nextPath, origin);
      successUrl.searchParams.set("verified", "1");
      return NextResponse.redirect(successUrl);
    }
  } else if (
    tokenHash &&
    typeParam &&
    ALLOWED_OTP_TYPES.has(typeParam as EmailOtpType)
  ) {
    const { error } = await supabase.auth.verifyOtp({
      type: typeParam as EmailOtpType,
      token_hash: tokenHash,
    });
    if (!error) {
      const successUrl = new URL(nextPath, origin);
      successUrl.searchParams.set("verified", "1");
      return NextResponse.redirect(successUrl);
    }
  }

  const errorUrl = new URL("/login", origin);
  errorUrl.searchParams.set("error", "verification_failed");
  return NextResponse.redirect(errorUrl);
}
