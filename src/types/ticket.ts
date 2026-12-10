export type Role = "user" | "admin";

export type TicketStatus = "Open" | "In Progress" | "Completed" | "Closed";

export interface Attachment {
  name: string;
  url: string;
  size?: number;
  type?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  avatarUrl?: string;
  phone?: string;
  jobTitle?: string;
  department?: string;
  bio?: string;
}

export interface Ticket {
  id: string;
  title: string;
  description: string;
  category: string;
  status: TicketStatus;
  createdBy: User;
  assignee: User | null;
  aiResult: string;
  attachments?: Attachment[];
  createdAt: string;
}

export interface CreateTicketPayload {
  title: string;
  description: string;
  category: string;
  file?: File | null;
}

export type UpdateTicketPayload = {
  status?: TicketStatus;
  assigneeId?: string;
};

export type AuditAction =
  | "CREATED"
  | "STATUS_CHANGED"
  | "ASSIGNED"
  | "CLOSED"
  | "AI_TRIAGED"
  | "DELETED"
  | "REPLIED";

export interface AuditLogEntry {
  id: string;
  ticketId: string;
  ticketTitle: string;
  action: AuditAction;
  actorName: string;
  actorRole: Role;
  details: string;
  timestamp: string;
}

export interface TicketReply {
  id: string;
  ticketId: string;
  authorId?: string;
  authorName: string;
  authorRole: Role;
  message: string;
  createdAt: string;
}

export type SearchMode = "hybrid";

export interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface RAGChunk {
  chunkId: string;
  sourceType: "ticket" | "knowledge";
  sourceId: string;
  title: string;
  category: string;
  chunkIndex: number;
  snippet: string;
  score: number;
  keywordScore: number;
  semanticScore: number;
}

export interface AIChatResponse {
  reply: string;
  sources: RAGChunk[];
  searchMode: SearchMode;
  aiSource: "gemini" | "rag-fallback" | "rbac-guardrail";
  embeddingMode: "gemini" | "local-semantic" | "none";
  chunkCount: number;
  guardrailTriggered?: boolean;
  fallbackReason?: string | null;
}

export const ISSUE_CATEGORIES = [
  "Network & Wi-Fi",
  "Hardware & Devices",
  "Software & Accounts",
  "Bug Report",
  "Feature Request",
  "Others",
] as const;
