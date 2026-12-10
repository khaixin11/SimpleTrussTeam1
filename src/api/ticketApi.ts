import type {
  AIChatResponse,
  Attachment,
  AuditAction,
  AuditLogEntry,
  ChatHistoryItem,
  CreateTicketPayload,
  Role,
  Ticket,
  TicketReply,
  TicketStatus,
  UpdateTicketPayload,
  User,
} from "../types/ticket";
import { ApiError } from "./apiError";
import { clearSession, getToken } from "./authApi";

const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const MAX_FILE_BYTES = 5 * 1024 * 1024; // same 5 MB limit enforced by the backend

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () =>
      reject(new ApiError(400, "The attached file could not be read."));
    reader.readAsDataURL(file);
  });
}

function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function fetchBackend(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  try {
    return await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: {
        ...authHeaders(),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      503,
      "Cannot reach the backend server. Please make sure the FastAPI server is running."
    );
  }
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
      } else if (
        errorBody &&
        Array.isArray(errorBody.detail) &&
        errorBody.detail.length > 0 &&
        typeof errorBody.detail[0]?.msg === "string"
      ) {
        message = errorBody.detail[0].msg.replace(/^Value error,\s*/i, "");
      } else if (errorBody && typeof errorBody.message === "string") {
        message = errorBody.message;
      }
    } catch {
      if (response.statusText) {
        message = `${response.status} ${response.statusText}`;
      }
    }
    throw new ApiError(response.status, message);
  }
  return (await response.json()) as T;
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

function mapBackendReply(raw: unknown): TicketReply {
  const data = (raw ?? {}) as Record<string, unknown>;
  const rawRole = String(
    data.authorRole ?? data.author_role ?? ""
  ).toLowerCase();
  return {
    id: String(data.id ?? ""),
    ticketId: String(data.ticketId ?? data.ticket_id ?? ""),
    authorId: data.authorId ? String(data.authorId) : undefined,
    authorName: String(data.authorName ?? data.author_name ?? "Unknown"),
    authorRole: rawRole === "admin" ? "admin" : "user",
    message: String(data.message ?? ""),
    createdAt: String(
      data.createdAt ?? data.created_at ?? new Date().toISOString()
    ),
  };
}

export async function getAuditLogs(): Promise<AuditLogEntry[]> {
  const response = await fetchBackend("/audit-logs");
  const data = await handleResponse<unknown[]>(response);
  return data.map(mapBackendAuditLog);
}

export async function getUsers(): Promise<User[]> {
  const response = await fetchBackend("/users");
  const data = await handleResponse<unknown[]>(response);
  return data.map(mapBackendUser);
}

export async function getTickets(): Promise<Ticket[]> {
  const response = await fetchBackend("/tickets");
  const data = await handleResponse<unknown[]>(response);
  return data.map(mapBackendTicket);
}

export async function getTicketById(id: string): Promise<Ticket> {
  const response = await fetchBackend(`/tickets/${encodeURIComponent(id)}`);
  const data = await handleResponse<unknown>(response);
  return mapBackendTicket(data);
}

export async function createTicket(
  payload: CreateTicketPayload
): Promise<Ticket> {
  let attachment:
    | { filename: string; contentType: string; data: string }
    | undefined;
  if (payload.file) {
    if (payload.file.size > MAX_FILE_BYTES) {
      throw new ApiError(
        400,
        "The attached file is too big (the limit is 5 MB)."
      );
    }
    attachment = {
      filename: payload.file.name,
      contentType: payload.file.type || "application/octet-stream",
      data: await fileToBase64(payload.file),
    };
  }

  const response = await fetchBackend("/tickets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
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
  const response = await fetchBackend(`/tickets/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    await handleResponse<unknown>(response);
  }
}

export async function updateTicket(
  id: string,
  payload: UpdateTicketPayload
): Promise<Ticket> {
  const response = await fetchBackend(`/tickets/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await handleResponse<unknown>(response);
  return mapBackendTicket(data);
}

export async function getTicketReplies(
  ticketId: string
): Promise<TicketReply[]> {
  const response = await fetchBackend(
    `/tickets/${encodeURIComponent(ticketId)}/replies`
  );
  const data = await handleResponse<unknown[]>(response);
  return data.map(mapBackendReply);
}

export async function createTicketReply(
  ticketId: string,
  message: string
): Promise<TicketReply> {
  const response = await fetchBackend(
    `/tickets/${encodeURIComponent(ticketId)}/replies`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: message.trim() }),
    }
  );
  const data = await handleResponse<unknown>(response);
  return mapBackendReply(data);
}

export async function sendAiChat(
  message: string,
  history: ChatHistoryItem[]
): Promise<AIChatResponse> {
  const response = await fetchBackend("/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: message.trim(),
      history: history.slice(-6),
      searchMode: "hybrid",
    }),
  });
  return handleResponse<AIChatResponse>(response);
}
