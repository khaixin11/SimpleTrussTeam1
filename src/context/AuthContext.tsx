import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";
import type { User } from "../types/ticket";

const STORAGE_KEY = "ai_service_desk_user";

export const DEMO_USERS: User[] = [
  { id: "u-1", name: "Alice Chen", email: "alice@servicedesk.ai", role: "Support Lead" },
  { id: "u-2", name: "Marcus Vance", email: "marcus@servicedesk.ai", role: "Systems Engineer" },
  { id: "u-3", name: "Priya Nair", email: "priya@servicedesk.ai", role: "IT Specialist" },
];

interface AuthContextValue {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  loginDemo: (demoUser?: User) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as User;
    return parsed && typeof parsed.id === "string" && typeof parsed.name === "string"
      ? parsed
      : null;
  } catch {
    return null;
  }
}

function formatNameFromEmail(email: string): string {
  const localPart = email.split("@")[0] || "Agent";
  return localPart
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => readStoredUser());

  function persistUser(nextUser: User) {
    setUser(nextUser);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextUser));
  }

  async function login(email: string, password: string): Promise<void> {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password.trim()) {
      throw new Error("Please enter both email and password.");
    }

    await new Promise((resolve) => setTimeout(resolve, 250));

    const matched = DEMO_USERS.find(
      (u) => u.email?.toLowerCase() === trimmedEmail.toLowerCase()
    );

    const authenticatedUser: User = matched ?? {
      id: `u-${Date.now()}`,
      name: formatNameFromEmail(trimmedEmail),
      email: trimmedEmail,
      role: "Service Desk Agent",
    };

    persistUser(authenticatedUser);
  }

  async function loginDemo(demoUser: User = DEMO_USERS[0]): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 180));
    persistUser(demoUser);
  }

  function logout() {
    setUser(null);
    localStorage.removeItem(STORAGE_KEY);
  }

  return (
    <AuthContext.Provider value={{ user, login, loginDemo, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
