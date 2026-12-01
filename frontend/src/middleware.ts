import { NextResponse } from "next/server";

/**
 * Auth tokens are stored client-side in localStorage and attached as Bearer headers.
 * AuthProvider and protected pages handle client-side session validation and redirects.
 */
export function middleware() {
  return NextResponse.next();
}

export const config = {
  matcher: [],
};
