export type TicketStatus = "Open" | "In Progress" | "Completed";

export interface User {
  id: string;
  name: string;
  email?: string;
  role?: string;
}

export interface Ticket {
  id: string;
  title: string;
  description: string;
  status: TicketStatus;
  assignee: User | null;
  aiResult: string;
}

export interface CreateTicketPayload {
  title: string;
  description: string;
  assigneeId?: string;
}

export interface UpdateTicketPayload {
  status?: TicketStatus;
  assigneeId?: string;
}
