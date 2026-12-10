import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";
import {
  apiChangePassword,
  apiLogin,
  apiLogout,
  apiRegister,
  apiUpdateProfile,
  getToken,
} from "../api/authApi";
import { MOCK_USERS, USE_MOCK } from "../api/ticketApi";
import type { Role, User } from "../types/ticket";
import {
  validateFullName,
  validateRegistrationEmail,
  validateStrongPassword,
} from "../utils/validation";

const SESSION_KEY = "ai_service_desk_user";
const ACCOUNTS_KEY = "ai_service_desk_accounts";

interface SignUpInput {
  name: string;
  email: string;
  password: string;
}

interface UpdateProfileInput {
  name?: string;
  email?: string;
  department?: string;
  avatarUrl?: string;
  phone?: string;
  jobTitle?: string;
  bio?: string;
  currentPassword?: string; // with newPassword: change the password (the real backend checks the current one)
  newPassword?: string;
}

interface AuthContextValue {
  user: User | null;
  login: (email: string, password: string) => Promise<User>;
  loginDemo: (role: Role) => Promise<User>;
  signup: (input: SignUpInput) => Promise<User>;
  updateProfile: (input: UpdateProfileInput) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readStoredUser(): User | null {
  // With the real backend, a saved user without a login token is a leftover from demo mode: not logged in
  if (!USE_MOCK && !getToken()) return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as User;
    if (
      parsed &&
      typeof parsed.id === "string" &&
      typeof parsed.name === "string" &&
      (parsed.role === "user" || parsed.role === "admin")
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function readAccounts(): User[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const custom = raw ? (JSON.parse(raw) as User[]) : [];
    return [...MOCK_USERS, ...custom];
  } catch {
    return [...MOCK_USERS];
  }
}

function formatNameFromEmail(email: string): string {
  const localPart = email.split("@")[0] || "User";
  return localPart
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function getHomePathForRole(role: Role): string {
  return role === "admin" ? "/admin/tickets" : "/user/home";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => readStoredUser());

  function persistSession(nextUser: User) {
    setUser(nextUser);
    localStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));
  }

  async function login(email: string, password: string): Promise<User> {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password.trim()) {
      throw new Error("Please enter both email and password.");
    }

    if (!USE_MOCK) {
      const signedIn = await apiLogin(trimmedEmail, password); // the real backend checks the password
      persistSession(signedIn);
      return signedIn;
    }

    await new Promise((resolve) => setTimeout(resolve, 240));

    if (trimmedEmail.toLowerCase() === "admin@simpletruss.com") {
      if (password !== "admin123") {
        throw new Error("Invalid admin password.");
      }
      const adminUser =
        MOCK_USERS.find((u) => u.email === "admin@simpletruss.com") ??
        MOCK_USERS[2];
      persistSession(adminUser);
      return adminUser;
    }

    const accounts = readAccounts().filter((acc) => acc.role === "user");
    const matched = accounts.find(
      (acc) => acc.email.toLowerCase() === trimmedEmail.toLowerCase()
    );

    const authenticatedUser: User = matched ?? {
      id: `u-${Date.now()}`,
      name: formatNameFromEmail(trimmedEmail),
      email: trimmedEmail,
      role: "user",
      department: "General",
    };

    persistSession(authenticatedUser);
    return authenticatedUser;
  }

  async function loginDemo(role: Role): Promise<User> {
    if (!USE_MOCK) {
      throw new Error(
        "Demo accounts only work with mock data. Please log in with a real account."
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 180));
    const demoUser =
      MOCK_USERS.find((u) => u.role === role) ?? MOCK_USERS[0];
    persistSession(demoUser);
    return demoUser;
  }

  async function signup(input: SignUpInput): Promise<User> {
    const nameError = validateFullName(input.name);
    if (nameError) throw new Error(nameError);
    const emailError = validateRegistrationEmail(input.email);
    if (emailError) throw new Error(emailError);
    const passwordError = validateStrongPassword(input.password);
    if (passwordError) throw new Error(passwordError);

    if (!USE_MOCK) {
      const created = await apiRegister(
        input.name.trim(),
        input.email.trim(),
        input.password
      ); // saved in the database
      persistSession(created);
      return created;
    }

    await new Promise((resolve) => setTimeout(resolve, 260));
    const accounts = readAccounts();
    const exists = accounts.some(
      (acc) => acc.email.toLowerCase() === input.email.trim().toLowerCase()
    );
    if (exists) {
      throw new Error("An account with this email already exists.");
    }

    const newUser: User = {
      id: `u-${Date.now()}`,
      name: input.name.trim(),
      email: input.email.trim(),
      role: "user",
      department: "General",
    };

    try {
      const raw = localStorage.getItem(ACCOUNTS_KEY);
      const custom = raw ? (JSON.parse(raw) as User[]) : [];
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([...custom, newUser]));
    } catch {
      // Ignore storage errors for custom account list
    }

    persistSession(newUser);
    return newUser;
  }

  async function updateProfile(input: UpdateProfileInput): Promise<User> {
    if (!user) {
      throw new Error("Not authenticated.");
    }

    if (input.name !== undefined) {
      const nameError = validateFullName(input.name);
      if (nameError) throw new Error(nameError);
    }
    if (input.newPassword) {
      const passwordError = validateStrongPassword(input.newPassword);
      if (passwordError) throw new Error(passwordError);
    }

    if (!USE_MOCK) {
      const { currentPassword, newPassword, ...fields } = input;
      if (newPassword) {
        await apiChangePassword(currentPassword ?? "", newPassword); // first, so a wrong password saves nothing
      }
      const saved =
        Object.keys(fields).length > 0 ? await apiUpdateProfile(fields) : user;
      persistSession(saved);
      return saved;
    }

    await new Promise((resolve) => setTimeout(resolve, 200));

    const updated: User = {
      ...user,
      name: input.name !== undefined ? input.name.trim() : user.name,
      email: input.email !== undefined ? input.email.trim() : user.email,
      department:
        input.department !== undefined
          ? input.department.trim() || undefined
          : user.department,
      avatarUrl:
        input.avatarUrl !== undefined
          ? input.avatarUrl || undefined
          : user.avatarUrl,
      phone:
        input.phone !== undefined ? input.phone.trim() || undefined : user.phone,
      jobTitle:
        input.jobTitle !== undefined
          ? input.jobTitle.trim() || undefined
          : user.jobTitle,
      bio: input.bio !== undefined ? input.bio.trim() || undefined : user.bio,
    };

    persistSession(updated);
    return updated;
  }

  function logout() {
    if (!USE_MOCK) {
      apiLogout();
    }
    setUser(null);
    localStorage.removeItem(SESSION_KEY);
  }

  return (
    <AuthContext.Provider
      value={{ user, login, loginDemo, signup, updateProfile, logout }}
    >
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
