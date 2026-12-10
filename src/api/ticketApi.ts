import type {
  Attachment,
  AuditAction,
  AuditLogEntry,
  CreateTicketPayload,
  Role,
  Ticket,
  TicketStatus,
  UpdateTicketPayload,
  User,
} from "../types/ticket";
import { clearSession, getToken } from "./authApi";

// Uses the real FastAPI backend (and Supabase/SQLite) by default.
// Start the UI with VITE_USE_MOCK=true to use built-in mock data instead.
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === "true";
const BASE_URL = "http://localhost:8000";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // same limit as the backend
const MOCK_TICKETS_KEY = "ai_service_desk_mock_tickets";
const MOCK_AUDIT_LOGS_KEY = "ai_service_desk_mock_audit_logs";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () =>
      reject(new Error("The attached file could not be read."));
    reader.readAsDataURL(file);
  });
}

function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export const MOCK_USERS: User[] = [
  {
    id: "u-1",
    name: "Jordan Lee",
    email: "jordan@company.com",
    role: "user",
    department: "Product Design",
  },
  {
    id: "u-2",
    name: "Maya Patel",
    email: "maya@company.com",
    role: "user",
    department: "Finance",
  },
  {
    id: "a-1",
    name: "SimpleTruss Admin",
    email: "admin@simpletruss.com",
    role: "admin",
    department: "IT Operations",
  },
  {
    id: "a-2",
    name: "Marcus Vance",
    email: "marcus@simpletruss.com",
    role: "admin",
    department: "Infrastructure",
  },
];

let mockTickets: Ticket[] = [
  {
    id: "TKT-101",
    title: "VPN disconnects every 15 minutes on macOS",
    description:
      "After updating to the latest macOS point release, the corporate WireGuard tunnel drops every 15 minutes and requires manual reconnection.",
    category: "Network & Wi-Fi",
    status: "Open",
    createdBy: MOCK_USERS[0],
    assignee: MOCK_USERS[2],
    aiResult: "Network & VPN • High Priority",
    attachments: [
      {
        name: "wireguard-diagnostic.log",
        url: "#",
        size: 14280,
        type: "text/plain",
      },
    ],
    createdAt: "2026-12-09T09:15:00Z",
  },
  {
    id: "TKT-102",
    title: "Request access to production analytics dashboard",
    description:
      "Need read-only permissions for the Q4 product telemetry workspace to prepare the weekly stakeholder report.",
    category: "Software & Accounts",
    status: "In Progress",
    createdBy: MOCK_USERS[0],
    assignee: MOCK_USERS[3],
    aiResult: "Access Request • Standard",
    createdAt: "2026-12-08T14:30:00Z",
  },
  {
    id: "TKT-103",
    title: "Laptop battery swelling on engineering loaner",
    description:
      "Trackpad is slightly raised on loaner MacBook #42. Device has been powered off and placed in safe storage.",
    category: "Hardware & Devices",
    status: "Completed",
    createdBy: MOCK_USERS[1],
    assignee: MOCK_USERS[2],
    aiResult: "Hardware Replacement • Urgent",
    createdAt: "2026-12-07T11:05:00Z",
  },
  {
    id: "TKT-104",
    title: "Intermittent 502 error on internal billing portal",
    description:
      "Finance team sees occasional 502 Bad Gateway responses when exporting monthly invoice PDFs.",
    category: "Bug Report",
    status: "Open",
    createdBy: MOCK_USERS[1],
    assignee: null,
    aiResult: "Unclassified (AI unavailable)",
    createdAt: "2026-12-10T08:40:00Z",
  },
  {
    id: "TKT-105",
    title: "Test ticket submitted by mistake",
    description: "Accidentally clicked submit while testing the portal.",
    category: "Others",
    status: "Closed",
    createdBy: MOCK_USERS[0],
    assignee: null,
    aiResult: "General Inquiry • Low Priority",
    createdAt: "2026-12-06T16:10:00Z",
  },
];

let mockAuditLogs: AuditLogEntry[] = [
  {
    id: "AUD-1001",
    ticketId: "TKT-101",
    ticketTitle: "VPN disconnects every 15 minutes on macOS",
    action: "CREATED",
    actorName: "Jordan Lee",
    actorRole: "user",
    details: "Ticket created under Network & Wi-Fi",
    timestamp: "2026-12-09T09:15:00Z",
  },
  {
    id: "AUD-1002",
    ticketId: "TKT-101",
    ticketTitle: "VPN disconnects every 15 minutes on macOS",
    action: "AI_TRIAGED",
    actorName: "AI Triage Engine",
    actorRole: "admin",
    details: 'Classified as "Network & VPN • High Priority"',
    timestamp: "2026-12-09T09:15:02Z",
  },
  {
    id: "AUD-1003",
    ticketId: "TKT-102",
    ticketTitle: "Request access to production analytics dashboard",
    action: "ASSIGNED",
    actorName: "SimpleTruss Admin",
    actorRole: "admin",
    details: "Assigned to Marcus Vance",
    timestamp: "2026-12-08T15:00:00Z",
  },
  {
    id: "AUD-1004",
    ticketId: "TKT-102",
    ticketTitle: "Request access to production analytics dashboard",
    action: "STATUS_CHANGED",
    actorName: "Marcus Vance",
    actorRole: "admin",
    details: "Status changed from Open to In Progress",
    timestamp: "2026-12-08T15:05:00Z",
  },
  {
    id: "AUD-1005",
    ticketId: "TKT-103",
    ticketTitle: "Laptop battery swelling on engineering loaner",
    action: "STATUS_CHANGED",
    actorName: "SimpleTruss Admin",
    actorRole: "admin",
    details: "Status changed from In Progress to Completed",
    timestamp: "2026-12-07T16:45:00Z",
  },
  {
    id: "AUD-1006",
    ticketId: "TKT-105",
    ticketTitle: "Test ticket submitted by mistake",
    action: "CLOSED",
    actorName: "Jordan Lee",
    actorRole: "user",
    details: "Ticket closed by requester",
    timestamp: "2026-12-06T16:12:00Z",
  },
];

function restoreMockState(): void {
  try {
    const savedTickets = localStorage.getItem(MOCK_TICKETS_KEY);
    const savedLogs = localStorage.getItem(MOCK_AUDIT_LOGS_KEY);
    if (savedTickets) {
      const parsed = JSON.parse(savedTickets) as unknown;
      if (Array.isArray(parsed)) mockTickets = parsed as Ticket[];
    }
    if (savedLogs) {
      const parsed = JSON.parse(savedLogs) as unknown;
      if (Array.isArray(parsed)) mockAuditLogs = parsed as AuditLogEntry[];
    }
  } catch {
    // Keep in-memory seed data if storage is unavailable
  }
}

function persistMockTickets(): void {
  try {
    localStorage.setItem(MOCK_TICKETS_KEY, JSON.stringify(mockTickets));
  } catch {
    // Ignore storage errors
  }
}

function persistMockAuditLogs(): void {
  try {
    localStorage.setItem(MOCK_AUDIT_LOGS_KEY, JSON.stringify(mockAuditLogs));
  } catch {
    // Ignore storage errors
  }
}

if (USE_MOCK) {
  restoreMockState();
}

function delay(ms = 220): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapBackendUser(raw: unknown): User {
  const data = (raw ?? {}) as Record<string, unknown>;
  const roleValue =
    String(data.role ?? "").toLowerCase() === "admin" ? "admin" : "user";
  return {
    id: String(data.id ?? data.user_id ?? ""),
    name: String(data.name ?? data.full_name ?? "Unknown User"),
    email: String(data.email ?? ""),
    role: roleValue as Role,
    department: data.department ? String(data.department) : undefined,
  };
}

function mapBackendAttachment(raw: unknown): Attachment {
  const data = (raw ?? {}) as Record<string, unknown>;
  const url = String(data.url ?? data.file_url ?? "#");
  return {
    name: String(data.name ?? data.filename ?? "attachment"),
    url: url.startsWith("/") ? `${BASE_URL}${url}` : url,
    size: typeof data.size === "number" ? data.size : undefined,
    type: data.type
      ? String(data.type)
      : data.content_type
      ? String(data.content_type)
      : undefined,
  };
}

function formatAiResult(value: unknown): string {
  if (value && typeof value === "object") {
    const ai = value as Record<string, unknown>;
    const category = String(ai.category ?? "Unclassified");
    return ai.fallbackUsed ? `${category} (AI unavailable)` : category;
  }
  return String(value ?? "Unclassified (AI unavailable)");
}

export function mapBackendTicket(raw: unknown): Ticket {
  const data = (raw ?? {}) as Record<string, unknown>;
  const rawAssignee = data.assignee ?? data.assigned_to ?? null;
  const rawCreatedBy = data.createdBy ?? data.created_by;
  const rawAttachments = Array.isArray(data.attachments)
    ? data.attachments.map(mapBackendAttachment)
    : undefined;

  return {
    id: String(data.id ?? data.ticket_id ?? ""),
    title: String(data.title ?? ""),
    description: String(data.description ?? ""),
    category: String(data.category ?? "Others"),
    status: (data.status as TicketStatus) ?? "Open",
    createdBy: mapBackendUser(rawCreatedBy),
    assignee: rawAssignee ? mapBackendUser(rawAssignee) : null,
    aiResult: formatAiResult(data.aiResult ?? data.ai_result),
    attachments: rawAttachments,
    createdAt: String(
      data.createdAt ?? data.created_at ?? new Date().toISOString()
    ),
  };
}

function classifyMockTicket(
  title: string,
  description: string,
  category?: string
): string {
  const text = `${title} ${description} ${category ?? ""}`.toLowerCase();
  if (
    text.includes("vpn") ||
    text.includes("wifi") ||
    text.includes("network")
  ) {
    return "Network & VPN • High Priority";
  }
  if (
    text.includes("hardware") ||
    text.includes("laptop") ||
    text.includes("battery")
  ) {
    return "Hardware Support • Standard";
  }
  if (
    text.includes("access") ||
    text.includes("account") ||
    text.includes("software")
  ) {
    return "Access & Software • Standard";
  }
  if (
    text.includes("bug") ||
    text.includes("error") ||
    text.includes("crash")
  ) {
    return "Application Bug • Medium Priority";
  }
  if (text.includes("feature")) {
    return "Feature Request • Low Priority";
  }
  return "General IT Inquiry • Standard";
}

function isValidMockTransition(from: TicketStatus, to: TicketStatus): boolean {
  if (from === to) return true;
  if (to === "Closed" && (from === "Open" || from === "In Progress"))
    return true;
  if (from === "Open" && to === "In Progress") return true;
  if (from === "In Progress" && (to === "Open" || to === "Completed"))
    return true;
  return false;
}

function readCurrentMockUser(): User {
  try {
    const raw = localStorage.getItem("ai_service_desk_user");
    if (raw) {
      return JSON.parse(raw) as User;
    }
  } catch {
    // Fallback to default mock user
  }
  return MOCK_USERS[0];
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    if (response.status === 401) {
      clearSession();
      window.location.assign("/login");
    }
    let message = `Request failed with status ${response.status}`;
    try {
      const errorBody = await response.json();
      if (errorBody && typeof errorBody.detail === "string") {
        message = errorBody.detail;
      } else if (errorBody && typeof errorBody.message === "string") {
        message = errorBody.message;
      }
    } catch {
      if (response.statusText) {
        message = `${response.status} ${response.statusText}`;
      }
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

function appendMockAuditLog(
  entry: Omit<AuditLogEntry, "id" | "timestamp">
): void {
  const newEntry: AuditLogEntry = {
    ...entry,
    id: `AUD-${1000 + mockAuditLogs.length + 1}`,
    timestamp: new Date().toISOString(),
  };
  mockAuditLogs = [newEntry, ...mockAuditLogs];
  persistMockAuditLogs();
}

export function mapBackendAuditLog(raw: unknown): AuditLogEntry {
  const data = (raw ?? {}) as Record<string, unknown>;
  const rawRole = String(data.actorRole ?? data.actor_role ?? "").toLowerCase();
  const actorRole: Role = rawRole === "admin" ? "admin" : "user";

  return {
    id: String(data.id ?? data.log_id ?? ""),
    ticketId: String(data.ticketId ?? data.ticket_id ?? ""),
    ticketTitle: String(data.ticketTitle ?? data.ticket_title ?? ""),
    action: (data.action as AuditAction) ?? "STATUS_CHANGED",
    actorName: String(data.actorName ?? data.actor_name ?? "System"),
    actorRole,
    details: String(data.details ?? ""),
    timestamp: String(
      data.timestamp ?? data.created_at ?? new Date().toISOString()
    ),
  };
}

export async function getAuditLogs(): Promise<AuditLogEntry[]> {
  if (USE_MOCK) {
    await delay(180);
    return mockAuditLogs.map((entry) => ({ ...entry }));
  }
  const response = await fetch(`${BASE_URL}/audit-logs`, {
    headers: authHeaders(),
  });
  const data = await handleResponse<unknown[]>(response);
  return data.map(mapBackendAuditLog);
}

export async function getUsers(): Promise<User[]> {
  if (USE_MOCK) {
    await delay(150);
    return [...MOCK_USERS];
  }
  const response = await fetch(`${BASE_URL}/users`, {
    headers: authHeaders(),
  });
  const data = await handleResponse<unknown[]>(response);
  return data.map(mapBackendUser);
}

export async function getTickets(): Promise<Ticket[]> {
  if (USE_MOCK) {
    await delay(220);
    return mockTickets.map((ticket) => ({ ...ticket }));
  }
  const response = await fetch(`${BASE_URL}/tickets`, {
    headers: authHeaders(),
  });
  const data = await handleResponse<unknown[]>(response);
  return data.map(mapBackendTicket);
}

export async function getTicketById(id: string): Promise<Ticket> {
  if (USE_MOCK) {
    await delay(180);
    const ticket = mockTickets.find((item) => item.id === id);
    if (!ticket) {
      throw new Error(`Ticket "${id}" not found.`);
    }
    return { ...ticket };
  }
  const response = await fetch(
    `${BASE_URL}/tickets/${encodeURIComponent(id)}`,
    { headers: authHeaders() }
  );
  const data = await handleResponse<unknown>(response);
  return mapBackendTicket(data);
}

export async function createTicket(
  payload: CreateTicketPayload
): Promise<Ticket> {
  if (USE_MOCK) {
    await delay(300);
    const attachments: Attachment[] | undefined = payload.file
      ? [
          {
            name: payload.file.name,
            url: URL.createObjectURL(payload.file),
            size: payload.file.size,
            type: payload.file.type,
          },
        ]
      : undefined;

    const newTicket: Ticket = {
      id: `TKT-${100 + mockTickets.length + 1}`,
      title: payload.title.trim(),
      description: payload.description.trim(),
      category: payload.category || "Others",
      status: "Open",
      createdBy: readCurrentMockUser(),
      assignee: null,
      aiResult: classifyMockTicket(
        payload.title,
        payload.description,
        payload.category
      ),
      attachments,
      createdAt: new Date().toISOString(),
    };

    mockTickets = [newTicket, ...mockTickets];
    persistMockTickets();
    const actor = newTicket.createdBy;
    appendMockAuditLog({
      ticketId: newTicket.id,
      ticketTitle: newTicket.title,
      action: "CREATED",
      actorName: actor.name,
      actorRole: actor.role,
      details: `Ticket created under ${newTicket.category}`,
    });
    appendMockAuditLog({
      ticketId: newTicket.id,
      ticketTitle: newTicket.title,
      action: "AI_TRIAGED",
      actorName: "AI Triage Engine",
      actorRole: "admin",
      details: `Classified as "${newTicket.aiResult}"`,
    });
    return { ...newTicket };
  }

  let attachment:
    | { filename: string; contentType: string; data: string }
    | undefined;
  if (payload.file) {
    if (payload.file.size > MAX_FILE_BYTES) {
      throw new Error("The attached file is too big (the limit is 5 MB).");
    }
    attachment = {
      filename: payload.file.name,
      contentType: payload.file.type || "application/octet-stream",
      data: await fileToBase64(payload.file),
    };
  }

  const response = await fetch(`${BASE_URL}/tickets`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({
      title: payload.title,
      description: payload.description,
      category: payload.category,
      attachment,
    }),
  });

  const data = await handleResponse<unknown>(response);
  return mapBackendTicket(data);
}

export async function deleteTicket(id: string): Promise<void> {
  if (USE_MOCK) {
    await delay(200);
    const target = mockTickets.find((item) => item.id === id);
    mockTickets = mockTickets.filter((item) => item.id !== id);
    persistMockTickets();
    if (target) {
      const actor = readCurrentMockUser();
      appendMockAuditLog({
        ticketId: target.id,
        ticketTitle: target.title,
        action: "DELETED",
        actorName: actor.name,
        actorRole: actor.role,
        details:
          actor.role === "admin"
            ? "Ticket deleted by admin"
            : "Ticket deleted by requester",
      });
    }
    return;
  }
  const response = await fetch(
    `${BASE_URL}/tickets/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: authHeaders(),
    }
  );
  if (!response.ok) {
    await handleResponse<unknown>(response);
  }
}

export async function updateTicket(
  id: string,
  payload: UpdateTicketPayload
): Promise<Ticket> {
  if (USE_MOCK) {
    await delay(220);
    const index = mockTickets.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new Error(`Ticket "${id}" not found.`);
    }

    const current = mockTickets[index];
    if (
      payload.status &&
      !isValidMockTransition(current.status, payload.status)
    ) {
      throw new Error(
        `Invalid status transition: cannot move from "${current.status}" to "${payload.status}".`
      );
    }

    let nextAssignee = current.assignee;
    if (payload.assigneeId !== undefined) {
      nextAssignee =
        payload.assigneeId === ""
          ? null
          : MOCK_USERS.find((user) => user.id === payload.assigneeId) ?? null;
    }

    const updated: Ticket = {
      ...current,
      status: payload.status ?? current.status,
      assignee: nextAssignee,
    };

    mockTickets = mockTickets.map((item) => (item.id === id ? updated : item));
    persistMockTickets();
    const actor = readCurrentMockUser();

    if (payload.status && payload.status !== current.status) {
      appendMockAuditLog({
        ticketId: updated.id,
        ticketTitle: updated.title,
        action: payload.status === "Closed" ? "CLOSED" : "STATUS_CHANGED",
        actorName: actor.name,
        actorRole: actor.role,
        details: `Status changed from ${current.status} to ${payload.status}`,
      });
    }

    if (
      payload.assigneeId !== undefined &&
      (current.assignee?.id ?? "") !== payload.assigneeId
    ) {
      appendMockAuditLog({
        ticketId: updated.id,
        ticketTitle: updated.title,
        action: "ASSIGNED",
        actorName: actor.name,
        actorRole: actor.role,
        details: updated.assignee
          ? `Assigned to ${updated.assignee.name}`
          : "Ticket unassigned",
      });
    }

    return { ...updated };
  }

  const response = await fetch(
    `${BASE_URL}/tickets/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify(payload),
    }
  );
  const data = await handleResponse<unknown>(response);
  return mapBackendTicket(data);
}
