import type { TicketStatus } from "../types/ticket";

export function StatusBadge({ status }: { status: TicketStatus }) {
  const classMap: Record<TicketStatus, string> = {
    Open: "badge badge-open",
    "In Progress": "badge badge-in-progress",
    Completed: "badge badge-completed",
  };

  return <span className={classMap[status]}>{status}</span>;
}

export function AiResultBadge({ aiResult }: { aiResult: string }) {
  const isFallback =
    aiResult.toLowerCase().includes("unavailable") ||
    aiResult.toLowerCase().includes("unclassified");

  return (
    <span className={isFallback ? "badge badge-ai-fallback" : "badge badge-ai"}>
      {aiResult}
    </span>
  );
}
