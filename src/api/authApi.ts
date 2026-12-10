import type { User } from "../types/ticket";

// Talks to the backend's /auth routes. Only used when the app runs against the real backend (USE_MOCK is false).
const BASE_URL = "http://localhost:8000";
const TOKEN_KEY = "ai_service_desk_token";
const SESSION_KEY = "ai_service_desk_user"; // the same key AuthContext saves the user under

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

// Forget the saved login (token and user)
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

async function post(path: string, body: object): Promise<User> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Cannot reach the server. Is the backend running?");
  }

  if (!response.ok) {
    // 401 and 409 send a text "detail"; 422 (bad input) sends a list, so use our own text
    const errorBody = await response.json().catch(() => null);
    if (typeof errorBody?.detail === "string") {
      throw new Error(errorBody.detail);
    }
    throw new Error("Please enter a valid email and a password of at least 6 characters.");
  }

  const data = (await response.json()) as { token: string; user: Record<string, unknown> };
  localStorage.setItem(TOKEN_KEY, data.token);
  return toUser(data.user);
}

export function apiRegister(name: string, email: string, password: string): Promise<User> {
  return post("/auth/register", { name, email, password });
}

export function apiLogin(email: string, password: string): Promise<User> {
  return post("/auth/login", { email, password });
}

// A logged-in call to an /auth route. Returns the JSON reply, or null when the backend answers 204 (no content).
async function authed(path: string, method: string, body: object): Promise<Record<string, unknown> | null> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Cannot reach the server. Is the backend running?");
  }

  if (response.status === 401) {
    // The login expired: forget it and go back to the login page
    clearSession();
    window.location.assign("/login");
  }
  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(typeof errorBody?.detail === "string" ? errorBody.detail : "Please check the values you entered.");
  }
  return response.status === 204 ? null : ((await response.json()) as Record<string, unknown>);
}

// Save the Edit Profile form (only the fields you pass change; an empty text clears an optional field)
export async function apiUpdateProfile(fields: Partial<Omit<User, "id" | "role">>): Promise<User> {
  return toUser((await authed("/auth/me", "PATCH", fields)) ?? {});
}

// Change your password (the backend checks the current one)
export async function apiChangePassword(currentPassword: string, newPassword: string): Promise<void> {
  await authed("/auth/change-password", "POST", { currentPassword, newPassword });
}

// Tell the backend to forget the token, then clear it here (the browser logs out even if the call fails)
export function apiLogout(): void {
  const token = getToken();
  if (token) {
    fetch(`${BASE_URL}/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      keepalive: true, // lets the request finish even if the page changes right after logout
    }).catch(() => {});
  }
  localStorage.removeItem(TOKEN_KEY);
}
