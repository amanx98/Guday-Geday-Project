const USER_KEY = "kn_user_id";

/** Stable per-browser id, standing in for real auth until Supabase is wired. */
export function getUserId(): string {
  if (typeof window === "undefined") return "user_demo";
  let id = window.localStorage.getItem(USER_KEY);
  if (!id) {
    id = `user_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(USER_KEY, id);
  }
  return id;
}

async function unwrap<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  if (!response.ok) {
    const message =
      typeof payload.error === "string"
        ? payload.error
        : `Request failed with ${response.status}`;
    throw new Error(message);
  }
  return payload as T;
}

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(path, {
    headers: { "x-kn-user": getUserId() },
    cache: "no-store",
  });
  return unwrap<T>(response);
}

export async function apiSend<T>(
  path: string,
  method: "POST" | "PATCH",
  body: unknown
): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-kn-user": getUserId(),
    },
    body: JSON.stringify(body),
  });
  return unwrap<T>(response);
}

export async function apiUpload<T>(
  path: string,
  method: "POST" | "PATCH",
  form: FormData
): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: { "x-kn-user": getUserId() },
    body: form,
  });
  return unwrap<T>(response);
}
