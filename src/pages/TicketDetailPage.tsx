import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getTicketById, getUsers, updateTicket } from "../api/ticketApi";
import { AiResultBadge, StatusBadge } from "../components/Badges";
import type { Ticket, TicketStatus, User } from "../types/ticket";

const STATUS_OPTIONS: TicketStatus[] = ["Open", "In Progress", "Completed"];

export function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) {
      setLoadError("Missing ticket ID.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const [ticketData, usersData] = await Promise.all([
        getTicketById(id),
        getUsers(),
      ]);
      setTicket(ticketData);
      setUsers(usersData);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load ticket details."
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleStatusChange(nextStatus: TicketStatus) {
    if (!ticket || nextStatus === ticket.status) return;
    setSaving(true);
    setUpdateError(null);
    try {
      const updated = await updateTicket(ticket.id, { status: nextStatus });
      setTicket(updated);
    } catch (err) {
      setUpdateError(
        err instanceof Error ? err.message : "Failed to update status."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleAssigneeChange(nextAssigneeId: string) {
    if (!ticket) return;
    const currentId = ticket.assignee?.id ?? "";
    if (nextAssigneeId === currentId) return;

    setSaving(true);
    setUpdateError(null);
    try {
      const updated = await updateTicket(ticket.id, {
        assigneeId: nextAssigneeId,
      });
      setTicket(updated);
    } catch (err) {
      setUpdateError(
        err instanceof Error ? err.message : "Failed to update assignee."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section>
      <Link to="/" className="back-link">
        &larr; Back to Tickets
      </Link>

      {loading ? (
        <div className="card state-box">
          <p>Loading ticket details...</p>
        </div>
      ) : loadError ? (
        <div className="alert alert-error" role="alert">
          <span>{loadError}</span>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void loadData()}
          >
            Retry
          </button>
        </div>
      ) : ticket ? (
        <>
          {updateError && (
            <div className="alert alert-error" role="alert">
              <span>{updateError}</span>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setUpdateError(null)}
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="detail-grid">
            <div className="card detail-card">
              <div className="detail-meta-row">
                <span className="ticket-id-sub">{ticket.id}</span>
                <StatusBadge status={ticket.status} />
                <AiResultBadge aiResult={ticket.aiResult} />
              </div>

              <h1 className="detail-title">{ticket.title}</h1>
              <p className="detail-description">{ticket.description}</p>
            </div>

            <aside className="card detail-card">
              <h2 className="sidebar-title">Ticket Controls</h2>

              <div className="form-group">
                <label htmlFor="detail-status" className="form-label">
                  Status
                </label>
                <select
                  id="detail-status"
                  className="form-control"
                  value={ticket.status}
                  onChange={(e) =>
                    void handleStatusChange(e.target.value as TicketStatus)
                  }
                  disabled={saving}
                >
                  {STATUS_OPTIONS.map((statusOption) => (
                    <option key={statusOption} value={statusOption}>
                      {statusOption}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="detail-assignee" className="form-label">
                  Assignee
                </label>
                <select
                  id="detail-assignee"
                  className="form-control"
                  value={ticket.assignee?.id ?? ""}
                  onChange={(e) => void handleAssigneeChange(e.target.value)}
                  disabled={saving}
                >
                  <option value="">Unassigned</option>
                  {users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name}
                    </option>
                  ))}
                </select>
              </div>

              {saving && <p className="saving-hint">Saving changes...</p>}
            </aside>
          </div>
        </>
      ) : null}
    </section>
  );
}
