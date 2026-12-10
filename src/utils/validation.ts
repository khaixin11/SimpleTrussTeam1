const EMAIL_LOCAL_PATTERN = /^[a-z0-9]+$/;
const EMAIL_DOMAIN_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/;

export function validateFullName(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return "Full name is required.";
  }
  if (/\d/.test(trimmed)) {
    return "Full name cannot contain numbers.";
  }
  if (!/\p{L}/u.test(trimmed)) {
    return "Full name must contain letters.";
  }
  if (!/^[\p{L}\s'-]+$/u.test(trimmed)) {
    return "Full name can only contain letters, spaces, hyphens, or apostrophes.";
  }
  return null;
}

export function validateRegistrationEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return "Email is required.";
  }
  if (/\s/.test(trimmed)) {
    return "Email cannot contain spaces.";
  }
  if (/[A-Z]/.test(trimmed)) {
    return "Email must contain only lowercase characters.";
  }
  const parts = trimmed.split("@");
  if (parts.length !== 2) {
    return "Please enter a valid email address.";
  }
  const [local, domain] = parts;
  if (!local || !EMAIL_LOCAL_PATTERN.test(local)) {
    return "Email cannot contain special characters (such as '.') before '@'.";
  }
  if (!EMAIL_DOMAIN_PATTERN.test(domain)) {
    return "Please enter a valid lowercase email domain (e.g. user@example.com).";
  }
  return null;
}

export interface PasswordChecks {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

export function getPasswordChecks(value: string): PasswordChecks {
  return {
    minLength: value.length >= 8,
    hasUpper: /[A-Z]/.test(value),
    hasLower: /[a-z]/.test(value),
    hasNumber: /\d/.test(value),
    hasSpecial: /[^A-Za-z0-9\s]/.test(value),
  };
}

export function validateStrongPassword(value: string): string | null {
  if (!value) {
    return "Password is required.";
  }
  const checks = getPasswordChecks(value);
  const missing: string[] = [];
  if (!checks.minLength) missing.push("at least 8 characters");
  if (!checks.hasUpper) missing.push("an uppercase letter (A-Z)");
  if (!checks.hasLower) missing.push("a lowercase letter (a-z)");
  if (!checks.hasNumber) missing.push("a number (0-9)");
  if (!checks.hasSpecial) missing.push("a special character (e.g. !@#$%^&*)");
  if (missing.length > 0) {
    return `Password must include ${missing.join(", ")}.`;
  }
  return null;
}
