import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createTicket, getUsers } from "../api/ticketApi";
import type { User } from "../types/ticket";

export function CreateTicketPage() {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadUsers() {
      try {
        const data = await getUsers();
        if (!cancelled) {
          setUsers(data);
        }
      } catch {
        // Assignee is optional; keep form usable even if user list fails
      } finally {
        if (!cancelled) {
          setUsersLoading(false);
        }
      }
    }
    void loadUsers();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !description.trim()) {
      setError("Title and description are required.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await createTicket({
        title: title.trim(),
        description: description.trim(),
        assigneeId: assigneeId || undefined,
      });
      navigate("/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create ticket."
      );
      setSubmitting(false);
    }
  }

  return (
    <section>
      <Link to="/" className="back-link">
        &larr; Back to Tickets
      </Link>

      <div className="page-header">
        <div>
          <h1 className="page-title">Create Ticket</h1>
          <p className="page-subtitle">
            Submit a new issue for automatic AI triage and assignment.
          </p>
        </div>
      </div>

      <div className="card form-card">
        {error && (
          <div className="alert alert-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="ticket-title" className="form-label">
              Title<span className="required-mark">*</span>
            </label>
            <input
              id="ticket-title"
              type="text"
              className="form-control"
              placeholder="e.g., Cannot connect to corporate VPN"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              disabled={submitting}
            />
          </div>

          <div className="form-group">
            <label htmlFor="ticket-description" className="form-label">
              Description<span className="required-mark">*</span>
            </label>
            <textarea
              id="ticket-description"
              className="form-control"
              placeholder="Describe the issue, steps to reproduce, and impact..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              disabled={submitting}
            />
          </div>

          <div className="form-group">
            <label htmlFor="ticket-assignee" className="form-label">
              Assignee (optional)
            </label>
            <select
              id="ticket-assignee"
              className="form-control"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              disabled={submitting || usersLoading}
            >
              <option value="">
                {usersLoading ? "Loading team members..." : "Unassigned"}
              </option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? "Creating Ticket..." : "Create Ticket"}
            </button>
            <Link to="/" className="btn btn-secondary">
              Cancel
            </Link>
          </div>
        </form>
      </div>
    </section>
  );
}
