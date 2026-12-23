import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "./auth";

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    details ? { error: message, details } : { error: message },
    { status }
  );
}

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return jsonError(err.message, err.status);
  }
  if (err instanceof ZodError) {
    return jsonError("VALIDATION_ERROR", 400, err.flatten().fieldErrors);
  }
  if (err instanceof Error) {
    if (err.message === "NOT_FOUND") return jsonError("NOT_FOUND", 404);
    if (err.message === "FORBIDDEN") return jsonError("FORBIDDEN", 403);
    if (err.message === "BLOCKED") return jsonError("USER_BLOCKED", 403);
    console.error("[API_ERROR]", err);
  } else {
    console.error("[API_ERROR]", err);
  }
  return jsonError("INTERNAL_SERVER_ERROR", 500);
}
