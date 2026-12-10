import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getTickets } from "../api/ticketApi";
import { AiResultBadge, StatusBadge } from "../components/Badges";
import type { Ticket } from "../types/ticket";

export function TicketListPage() {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getTickets();
      setTickets(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load tickets."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  return (
    <section>
      <div className="page-header">
        <div>
          <h1 className="page-title">Service Desk Tickets</h1>
          <p className="page-subtitle">
            Track incoming requests, AI triage results, and resolution status.
          </p>
        </div>
        <Link to="/create" className="btn btn-primary">
          + Create Ticket
        </Link>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void loadTickets()}
          >
            Retry
          </button>
        </div>
      )}

      <div className="card">
        {loading ? (
          <div className="state-box">
            <p>Loading tickets...</p>
          </div>
        ) : tickets.length === 0 && !error ? (
          <div className="state-box">
            <h3>No tickets found</h3>
            <p>Create your first service desk ticket to get started.</p>
            <Link to="/create" className="btn btn-primary">
              + Create Ticket
            </Link>
          </div>
        ) : tickets.length > 0 ? (
          <div className="table-wrapper">
            <table className="ticket-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Status</th>
                  <th>Assignee</th>
                  <th>AI Result</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((ticket) => (
                  <tr
                    key={ticket.id}
                    className="ticket-row"
                    onClick={() => navigate(`/tickets/${ticket.id}`)}
                  >
                    <td className="ticket-title-cell">
                      <Link
                        to={`/tickets/${ticket.id}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {ticket.title}
                      </Link>
                      <span className="ticket-id-sub">{ticket.id}</span>
                    </td>
                    <td>
                      <StatusBadge status={ticket.status} />
                    </td>
                    <td>
                      {ticket.assignee ? (
                        ticket.assignee.name
                      ) : (
                        <span className="unassigned-text">Unassigned</span>
                      )}
                    </td>
                    <td>
                      <AiResultBadge aiResult={ticket.aiResult} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </section>
  );
}
