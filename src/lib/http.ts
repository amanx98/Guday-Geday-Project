import { MissingCredentialsError } from "./config";

export function json(data: unknown, status = 200): Response {
  return Response.json(data as Record<string, unknown>, { status });
}

export function badRequest(message: string): Response {
  return json({ error: message }, 400);
}

export function notFound(message = "Not found"): Response {
  return json({ error: message }, 404);
}

/**
 * Wraps a route handler so an integration failure returns a readable message
 * instead of an opaque 500 — during a demo the difference matters.
 */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof MissingCredentialsError) {
      return json({ error: error.message, kind: "missing_credentials" }, 503);
    }
    const message =
      error instanceof Error ? error.message : "Unexpected server error";
    console.error("[guday-geday]", error);
    return json({ error: message }, 500);
  }
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const ALLOWED_UPLOAD_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
];
