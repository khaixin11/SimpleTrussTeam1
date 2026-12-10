import type { User } from "../types/ticket";
import { ApiError } from "./apiError";

const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const TOKEN_KEY = "ai_service_desk_token";
const SESSION_KEY = "ai_service_desk_user";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(SESSION_KEY);
}

// The backend's roles are "Admin" / "Client"; the UI uses "admin" / "user"
function toUser(raw: Record<string, unknown>): User {
  const text = (value: unknown) => (value ? String(value) : undefined);
  return {
    id: String(raw.id),
    name: String(raw.name),
    email: String(raw.email ?? ""),
    role: String(raw.role).toLowerCase() === "admin" ? "admin" : "user",
    department: text(raw.department),
    phone: text(raw.phone),
    jobTitle: text(raw.jobTitle),
    bio: text(raw.bio),
    avatarUrl: text(raw.avatarUrl),
  };
}

function extractErrorMessage(errorBody: unknown, fallback: string): string {
  if (errorBody && typeof errorBody === "object" && "detail" in errorBody) {
    const detail = (errorBody as { detail: unknown }).detail;
    if (typeof detail === "string" && detail.trim()) {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0] as { msg?: unknown };
      if (typeof first?.msg === "string" && first.msg.trim()) {
        return first.msg.replace(/^Value error,\s*/i, "");
      }
    }
  }
  return fallback;
}

async function post(path: string, body: object): Promise<User> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      503,
      "Cannot reach the server. Please verify the backend service is running."
    );
  }

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      extractErrorMessage(errorBody, "Please check the values you entered.")
    );
  }

  const data = (await response.json()) as {
    token: string;
    user: Record<string, unknown>;
  };
  localStorage.setItem(TOKEN_KEY, data.token);
  return toUser(data.user);
}

export function apiRegister(
  name: string,
  email: string,
  password: string
): Promise<User> {
  return post("/auth/register", { name, email, password });
}

export function apiLogin(email: string, password: string): Promise<User> {
  return post("/auth/login", { email, password });
}

async function authed(
  path: string,
  method: string,
  body: object
): Promise<Record<string, unknown> | null> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getToken()}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      503,
      "Cannot reach the server. Please verify the backend service is running."
    );
  }

  if (response.status === 401) {
    clearSession();
    window.location.assign("/login");
  }
  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      extractErrorMessage(errorBody, "Please check the values you entered.")
    );
  }
  return response.status === 204
    ? null
    : ((await response.json()) as Record<string, unknown>);
}

export async function apiUpdateProfile(
  fields: Partial<Omit<User, "id" | "role">>
): Promise<User> {
  return toUser((await authed("/auth/me", "PATCH", fields)) ?? {});
}

export async function apiChangePassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await authed("/auth/change-password", "POST", {
    currentPassword,
    newPassword,
  });
}

export function apiLogout(): void {
  const token = getToken();
  if (token) {
    fetch(`${BASE_URL}/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      keepalive: true,
    }).catch(() => {});
  }
  localStorage.removeItem(TOKEN_KEY);
}
