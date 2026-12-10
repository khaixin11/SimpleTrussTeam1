import type {
  CreateTicketPayload,
  Ticket,
  TicketStatus,
  UpdateTicketPayload,
  User,
} from "../types/ticket";

const USE_MOCK = true;
const BASE_URL = "http://localhost:8000";

const MOCK_USERS: User[] = [
  { id: "u-1", name: "Alice Chen", email: "alice@servicedesk.ai", role: "Support Lead" },
  { id: "u-2", name: "Marcus Vance", email: "marcus@servicedesk.ai", role: "Systems Engineer" },
  { id: "u-3", name: "Priya Nair", email: "priya@servicedesk.ai", role: "IT Specialist" },
  { id: "u-4", name: "Daniel Kim", email: "daniel@servicedesk.ai", role: "Security Ops" },
];

let mockTickets: Ticket[] = [
  {
    id: "t-101",
    title: "VPN disconnects every 15 minutes on macOS",
    description:
      "After updating to the latest macOS point release, the corporate WireGuard tunnel drops every 15 minutes and requires manual reconnection.",
    status: "Open",
    assignee: MOCK_USERS[0],
    aiResult: "Network & VPN • High Priority",
  },
  {
    id: "t-102",
    title: "Request access to production analytics dashboard",
    description:
      "Need read-only permissions for the Q4 product telemetry workspace to prepare the weekly stakeholder report.",
    status: "In Progress",
    assignee: MOCK_USERS[2],
    aiResult: "Access Request • Standard",
  },
  {
    id: "t-103",
    title: "Laptop battery swelling on engineering loaner",
    description:
      "Trackpad is slightly raised on loaner MacBook #42. Device has been powered off and placed in safe storage.",
    status: "Completed",
    assignee: MOCK_USERS[1],
    aiResult: "Hardware Replacement • Urgent",
  },
  {
    id: "t-104",
    title: "Intermittent 502 error on internal billing portal",
    description:
      "Finance team sees occasional 502 Bad Gateway responses when exporting monthly invoice PDFs.",
    status: "Open",
    assignee: null,
    aiResult: "Unclassified (AI unavailable)",
  },
];

function delay(ms = 250): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyMockTicket(title: string, description: string): string {
  const text = `${title} ${description}`.toLowerCase();
  if (text.includes("vpn") || text.includes("wifi") || text.includes("network")) {
    return "Network & VPN • Standard";
  }
  if (text.includes("access") || text.includes("permission") || text.includes("login")) {
    return "Access Request • Standard";
  }
  if (text.includes("laptop") || text.includes("hardware") || text.includes("monitor")) {
    return "Hardware Support • Standard";
  }
  if (text.includes("error") || text.includes("bug") || text.includes("crash")) {
    return "Application Issue • Medium Priority";
  }
  return "General IT Inquiry • Standard";
}

function isValidMockTransition(from: TicketStatus, to: TicketStatus): boolean {
  if (from === to) return true;
  if (from === "Open" && to === "In Progress") return true;
  if (from === "In Progress" && (to === "Open" || to === "Completed")) return true;
  return false;
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const errorBody = await response.json();
      if (errorBody && typeof errorBody.detail === "string") {
        message = errorBody.detail;
      } else if (errorBody && typeof errorBody.message === "string") {
        message = errorBody.message;
      }
    } catch {
      // Fallback to status text when body is not JSON
      if (response.statusText) {
        message = `${response.status} ${response.statusText}`;
      }
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export async function getUsers(): Promise<User[]> {
  if (USE_MOCK) {
    await delay(150);
    return [...MOCK_USERS];
  }
  const response = await fetch(`${BASE_URL}/users`);
  return handleResponse<User[]>(response);
}

export async function getTickets(): Promise<Ticket[]> {
  if (USE_MOCK) {
    await delay(250);
    return mockTickets.map((ticket) => ({ ...ticket }));
  }
  const response = await fetch(`${BASE_URL}/tickets`);
  return handleResponse<Ticket[]>(response);
}

export async function getTicketById(id: string): Promise<Ticket> {
  if (USE_MOCK) {
    await delay(200);
    const ticket = mockTickets.find((item) => item.id === id);
    if (!ticket) {
      throw new Error(`Ticket "${id}" not found.`);
    }
    return { ...ticket };
  }
  const response = await fetch(`${BASE_URL}/tickets/${encodeURIComponent(id)}`);
  return handleResponse<Ticket>(response);
}

export async function createTicket(payload: CreateTicketPayload): Promise<Ticket> {
  if (USE_MOCK) {
    await delay(350);
    const assignee = payload.assigneeId
      ? MOCK_USERS.find((user) => user.id === payload.assigneeId) ?? null
      : null;

    const newTicket: Ticket = {
      id: `t-${100 + mockTickets.length + 1}`,
      title: payload.title.trim(),
      description: payload.description.trim(),
      status: "Open",
      assignee,
      aiResult: classifyMockTicket(payload.title, payload.description),
    };

    mockTickets = [newTicket, ...mockTickets];
    return { ...newTicket };
  }

  const response = await fetch(`${BASE_URL}/tickets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<Ticket>(response);
}

export async function updateTicket(
  id: string,
  payload: UpdateTicketPayload
): Promise<Ticket> {
  if (USE_MOCK) {
    await delay(250);
    const index = mockTickets.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new Error(`Ticket "${id}" not found.`);
    }

    const current = mockTickets[index];
    if (payload.status && !isValidMockTransition(current.status, payload.status)) {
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
    return { ...updated };
  }

  const response = await fetch(`${BASE_URL}/tickets/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<Ticket>(response);
}
