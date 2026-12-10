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
import type { Role, User } from "../types/ticket";
import {
  validateFullName,
  validateRegistrationEmail,
  validateStrongPassword,
} from "../utils/validation";

const SESSION_KEY = "ai_service_desk_user";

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
  currentPassword?: string;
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
  if (!getToken()) return null;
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
    const signedIn = await apiLogin(trimmedEmail, password);
    persistSession(signedIn);
    return signedIn;
  }

  async function signup(input: SignUpInput): Promise<User> {
    const nameError = validateFullName(input.name);
    if (nameError) throw new Error(nameError);
    const emailError = validateRegistrationEmail(input.email);
    if (emailError) throw new Error(emailError);
    const passwordError = validateStrongPassword(input.password);
    if (passwordError) throw new Error(passwordError);

    const created = await apiRegister(
      input.name.trim(),
      input.email.trim(),
      input.password
    );
    persistSession(created);
    return created;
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

    const { currentPassword, newPassword, ...fields } = input;
    if (newPassword) {
      await apiChangePassword(currentPassword ?? "", newPassword);
    }
    const saved =
      Object.keys(fields).length > 0 ? await apiUpdateProfile(fields) : user;
    persistSession(saved);
    return saved;
  }

  function logout() {
    apiLogout();
    setUser(null);
    localStorage.removeItem(SESSION_KEY);
  }

  return (
    <AuthContext.Provider value={{ user, login, signup, updateProfile, logout }}>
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
