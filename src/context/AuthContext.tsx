import { createContext, useContext, useState, type ReactNode } from "react";
import { MOCK_USERS } from "../api/ticketApi";
import type { Role, User } from "../types/ticket";

const SESSION_KEY = "ai_service_desk_user";
const ACCOUNTS_KEY = "ai_service_desk_accounts";

interface StoredAccount extends User {
  password?: string;
}

interface SignUpInput {
  name: string;
  email: string;
  password: string;
}

interface UpdateProfileInput {
  name: string;
  email: string;
  avatarUrl?: string;
  phone?: string;
  jobTitle?: string;
  department?: string;
  bio?: string;
  newPassword?: string;
}

interface AuthContextValue {
  user: User | null;
  login: (email: string, password: string) => Promise<User>;
  signup: (input: SignUpInput) => Promise<User>;
  updateProfile: (input: UpdateProfileInput) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readStoredUser(): User | null {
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
  } catch {
    // Ignore invalid or unavailable local storage.
  }
  return null;
}

function readCustomAccounts(): StoredAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    return raw ? (JSON.parse(raw) as StoredAccount[]) : [];
  } catch {
    return [];
  }
}

function saveAccounts(accounts: StoredAccount[]) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Keep this mock portal usable when local storage is unavailable.
  }
}

export function getHomePathForRole(role: Role): string {
  return role === "admin" ? "/admin/tickets" : "/user/home";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => readStoredUser());

  function persistSession(nextUser: User) {
    setUser(nextUser);
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));
    } catch {
      // Keep the signed-in session in memory if storage is unavailable.
    }
  }

  async function login(email: string, password: string): Promise<User> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password.trim()) {
      throw new Error("Please enter both email and password.");
    }

    await new Promise((resolve) => setTimeout(resolve, 180));

    if (normalizedEmail === "admin@simpletruss.com") {
      if (password !== "admin123") throw new Error("Invalid email or password.");
      const defaultAdmin = MOCK_USERS.find(
        (account) => account.email === normalizedEmail
      )!;
      const storedAdmin = readCustomAccounts().find(
        (account) => account.email.toLowerCase() === normalizedEmail
      );
      const { password: _password, ...adminProfile } = storedAdmin ?? {};
      const admin: User = {
        ...defaultAdmin,
        ...adminProfile,
        role: "admin",
        email: defaultAdmin.email,
      };
      persistSession(admin);
      return admin;
    }

    const customAccount = readCustomAccounts().find(
      (candidate) => candidate.email.toLowerCase() === normalizedEmail
    );
    const builtInAccount = MOCK_USERS.find(
      (candidate) => candidate.email.toLowerCase() === normalizedEmail
    );
    const account: StoredAccount | undefined =
      customAccount ?? (builtInAccount ? { ...builtInAccount } : undefined);
    if (!account || account.role !== "user" || account.password !== password) {
      throw new Error("Invalid email or password.");
    }

    const { password: _password, ...authenticatedUser } = account;
    persistSession(authenticatedUser);
    return authenticatedUser;
  }

  async function signup(input: SignUpInput): Promise<User> {
    await new Promise((resolve) => setTimeout(resolve, 180));
    const email = input.email.trim().toLowerCase();
    if (email === "admin@simpletruss.com") {
      throw new Error("An account with this email already exists.");
    }
    const accounts = readCustomAccounts();
    if (accounts.some((account) => account.email.toLowerCase() === email)) {
      throw new Error("An account with this email already exists.");
    }

    const newUser: User = {
      id: `u-${Date.now()}`,
      name: input.name.trim(),
      email: input.email.trim(),
      role: "user",
    };
    saveAccounts([...accounts, { ...newUser, password: input.password }]);
    persistSession(newUser);
    return newUser;
  }

  async function updateProfile(input: UpdateProfileInput): Promise<User> {
    if (!user) throw new Error("Not authenticated.");
    await new Promise((resolve) => setTimeout(resolve, 160));

    const updated: User = {
      ...user,
      name: input.name.trim(),
      email: input.email.trim(),
      avatarUrl: input.avatarUrl || undefined,
      phone: input.phone?.trim() || undefined,
      jobTitle: input.jobTitle?.trim() || undefined,
      department: input.department?.trim() || undefined,
      bio: input.bio?.trim() || undefined,
    };

    const customAccounts = readCustomAccounts();
    const accounts = customAccounts.filter((account) => account.id !== user.id);
    const existing = customAccounts.find((account) => account.id === user.id);
    saveAccounts([
      ...accounts,
      {
        ...updated,
        password: input.newPassword || existing?.password,
      },
    ]);
    persistSession(updated);
    return updated;
  }

  function logout() {
    setUser(null);
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // In-memory sign-out still works if storage is unavailable.
    }
  }

  return (
    <AuthContext.Provider value={{ user, login, signup, updateProfile, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
}
