import json
import os
import sqlite3
from models import AuditLog, Ticket, User

# The database is one file next to this code (the repo's .gitignore already skips db.sqlite3)
DEFAULT_DB = os.path.join(os.path.dirname(__file__), "db.sqlite3")


class TicketRepository:
    # Local fallback database. postgres_repository.py has the same methods for Supabase.
    def __init__(self, db_path=None):
        self.db_path = db_path or os.environ.get("SERVICE_DESK_DB", DEFAULT_DB)
        # Three plain tables. users = everyone who registered, sessions = who is logged in, tickets = the requests.
        # The database itself enforces the rules: one account per email (any letter case), only the
        # 2 roles, only the 3 statuses, and ids that point at real users.
        self.execute("""CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE COLLATE NOCASE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'Client' CHECK (role IN ('Admin', 'Client')),
            department TEXT,
            phone TEXT,
            job_title TEXT,
            bio TEXT,
            avatar_url TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')))""")
        self.execute("""CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id),
            expires_at TEXT NOT NULL)""")
        self.execute("""CREATE TABLE IF NOT EXISTS tickets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Others',
            status TEXT NOT NULL CHECK (status IN ('Open', 'In Progress', 'Completed', 'Closed')),
            created_by INTEGER NOT NULL REFERENCES users(id),
            assignee_id INTEGER REFERENCES users(id),
            ai_result TEXT NOT NULL,
            created_at TEXT NOT NULL)""")
        # Files attached to tickets; the file itself is stored in the data column
        self.execute("""CREATE TABLE IF NOT EXISTS attachments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
            filename TEXT NOT NULL,
            content_type TEXT NOT NULL,
            size INTEGER NOT NULL,
            data BLOB NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')))""")
        # Audit log of ticket activity; kept even if a ticket is deleted so history is never lost
        self.execute("""CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticket_id TEXT NOT NULL,
            ticket_title TEXT NOT NULL,
            ticket_owner_id INTEGER REFERENCES users(id),
            action TEXT NOT NULL CHECK (action IN ('CREATED', 'STATUS_CHANGED', 'ASSIGNED', 'CLOSED', 'AI_TRIAGED', 'DELETED')),
            actor_id INTEGER REFERENCES users(id),
            actor_name TEXT NOT NULL,
            actor_role TEXT NOT NULL CHECK (actor_role IN ('admin', 'user')),
            details TEXT NOT NULL,
            created_at TEXT NOT NULL)""")
        self.execute("CREATE INDEX IF NOT EXISTS audit_logs_owner_idx ON audit_logs (ticket_owner_id)")
        self.execute("CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON audit_logs (actor_id)")

    # Open a connection with foreign keys on (SQLite ignores them unless this is set every time)
    def connect(self):
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    # Run a SELECT and return all rows (a fresh connection each time is thread-safe and simple)
    def query(self, sql, params=()):
        conn = self.connect()
        try:
            return conn.execute(sql, params).fetchall()
        finally:
            conn.close()

    # Run an INSERT / UPDATE / DELETE / CREATE, save it, and return the new row id
    def execute(self, sql, params=()):
        conn = self.connect()
        try:
            cursor = conn.execute(sql, params)
            conn.commit()
            return cursor.lastrowid
        finally:
            conn.close()

    # Turn a users row into a User object (ids are strings in the API)
    def row_to_user(self, row):
        user = User(str(row["id"]), row["name"], row["role"], row["email"], row["password_hash"])
        user.department, user.phone, user.job_title = row["department"], row["phone"], row["job_title"]
        user.bio, user.avatar_url = row["bio"], row["avatar_url"]
        return user

    # Turn a tickets row into a Ticket object, including its assignee
    def row_to_ticket(self, row):
        ticket = Ticket(str(row["id"]), row["title"], row["description"], self.get_user(row["assignee_id"]), json.loads(row["ai_result"]), str(row["created_by"]), row["category"])
        ticket.creator = self.get_user(row["created_by"])
        ticket.status = row["status"]
        ticket.created_at = row["created_at"]
        return ticket

    # Turn an audit_logs row into an AuditLog object
    def row_to_audit_log(self, row):
        return AuditLog(
            id=str(row["id"]),
            ticket_id=row["ticket_id"],
            ticket_title=row["ticket_title"],
            action=row["action"],
            actor_name=row["actor_name"],
            actor_role=row["actor_role"],
            details=row["details"],
            ticket_owner_id=row["ticket_owner_id"],
            actor_id=row["actor_id"],
            timestamp=row["created_at"],
        )

    # Return every user
    def get_all_users(self):
        return [self.row_to_user(row) for row in self.query("SELECT * FROM users ORDER BY id")]

    # Return one user, or None if the id is unknown
    def get_user(self, id):
        rows = self.query("SELECT * FROM users WHERE id = ?", (id,))
        return self.row_to_user(rows[0]) if rows else None

    # Return the user with this email (any letter case), or None
    def get_user_by_email(self, email):
        rows = self.query("SELECT * FROM users WHERE email = ?", (email,))
        return self.row_to_user(rows[0]) if rows else None

    # Insert a new user and give it the id the database chose; ValueError if the email is taken
    def save_user(self, user):
        try:
            new_id = self.execute(
                "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)",
                (user.name, user.email, user.password_hash, user.role),
            )
        except sqlite3.IntegrityError:
            raise ValueError("Email is already registered")
        user.id = str(new_id)

    # Change a user's role ("Admin" or "Client")
    def update_user_role(self, user_id, role):
        self.execute("UPDATE users SET role = ? WHERE id = ?", (role, user_id))

    # Save a user's name, email and profile details; ValueError if the new email belongs to someone else
    def update_user_profile(self, user):
        try:
            self.execute(
                "UPDATE users SET name = ?, email = ?, department = ?, phone = ?, job_title = ?, bio = ?, avatar_url = ? WHERE id = ?",
                (user.name, user.email, user.department, user.phone, user.job_title, user.bio, user.avatar_url, user.id),
            )
        except sqlite3.IntegrityError:
            raise ValueError("Email is already registered")

    # Save a new password hash for a user
    def update_user_password(self, user_id, password_hash):
        self.execute("UPDATE users SET password_hash = ? WHERE id = ?", (password_hash, user_id))

    # Insert a new ticket (id is None) or update an existing one
    def save_ticket(self, ticket):
        assignee_id = ticket.assignee.id if ticket.assignee else None
        ai_json = json.dumps(ticket.ai_result)
        if ticket.id is None:
            new_id = self.execute(
                "INSERT INTO tickets (title, description, category, status, created_by, assignee_id, ai_result, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (ticket.title, ticket.description, ticket.category, ticket.status, ticket.created_by, assignee_id, ai_json, ticket.created_at),
            )
            ticket.id = str(new_id)
        else:
            self.execute(
                "UPDATE tickets SET status = ?, assignee_id = ?, ai_result = ? WHERE id = ?",
                (ticket.status, assignee_id, ai_json, ticket.id),
            )

    # Fill in ticket.attachments (name, type, size; not the file bytes) for these tickets with one query
    def attach_files(self, tickets):
        if tickets:
            marks = ", ".join("?" for _ in tickets)
            rows = self.query(f"SELECT id, ticket_id, filename, content_type, size FROM attachments WHERE ticket_id IN ({marks}) ORDER BY id", [t.id for t in tickets])
            by_id = {t.id: t for t in tickets}
            for row in rows:
                by_id[str(row["ticket_id"])].attachments.append({"id": str(row["id"]), "name": row["filename"], "type": row["content_type"], "size": row["size"]})
        return tickets

    # Return one ticket, or None if the id is unknown
    def get_ticket(self, id):
        rows = self.query("SELECT * FROM tickets WHERE id = ?", (id,))
        return self.attach_files([self.row_to_ticket(rows[0])])[0] if rows else None

    # Return tickets newest first: every ticket, or only the ones opened by this user id
    def get_all_tickets(self, created_by=None):
        if created_by is None:
            rows = self.query("SELECT * FROM tickets ORDER BY id DESC")
        else:
            rows = self.query("SELECT * FROM tickets WHERE created_by = ? ORDER BY id DESC", (created_by,))
        return self.attach_files([self.row_to_ticket(row) for row in rows])

    # Delete a ticket (its files go with it)
    def delete_ticket(self, id):
        self.execute("DELETE FROM tickets WHERE id = ?", (id,))

    # Store a file for a ticket and return its id
    def save_attachment(self, ticket_id, filename, content_type, data):
        return self.execute(
            "INSERT INTO attachments (ticket_id, filename, content_type, size, data) VALUES (?, ?, ?, ?, ?)",
            (ticket_id, filename, content_type, len(data), data),
        )

    # Return one stored file (with its bytes) as a dict, or None if the id is unknown
    def get_attachment(self, id):
        rows = self.query("SELECT * FROM attachments WHERE id = ?", (id,))
        if not rows:
            return None
        row = rows[0]
        return {"id": str(row["id"]), "ticket_id": str(row["ticket_id"]), "filename": row["filename"], "content_type": row["content_type"], "data": row["data"]}

    # Remember a login for a user; it stops working after `lifetime` (SQLite time modifier)
    def save_token(self, token, user_id, lifetime="+7 days"):
        self.execute("DELETE FROM sessions WHERE expires_at <= datetime('now')")  # tidy up old logins
        self.execute("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', ?))", (token, user_id, lifetime))

    # Forget a login (logout)
    def delete_token(self, token):
        self.execute("DELETE FROM sessions WHERE token = ?", (token,))

    # Log a user out everywhere except the login with this token (used after a password change)
    def delete_other_tokens(self, user_id, keep_token):
        self.execute("DELETE FROM sessions WHERE user_id = ? AND token <> ?", (user_id, keep_token))

    # Return the user a still-valid login belongs to, or None
    def get_user_by_token(self, token):
        rows = self.query("SELECT user_id FROM sessions WHERE token = ? AND expires_at > datetime('now')", (token,))
        return self.get_user(rows[0]["user_id"]) if rows else None

    # Store one audit log entry and give it its id
    def save_audit_log(self, entry):
        new_id = self.execute(
            """INSERT INTO audit_logs
                (ticket_id, ticket_title, ticket_owner_id, action, actor_id, actor_name, actor_role, details, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                entry.ticket_id,
                entry.ticket_title,
                entry.ticket_owner_id,
                entry.action,
                entry.actor_id,
                entry.actor_name,
                entry.actor_role,
                entry.details,
                entry.timestamp,
            ),
        )
        entry.id = str(new_id)
        return entry

    # Number of audit log entries stored (used once to backfill pre-existing tickets)
    def count_audit_logs(self):
        return self.query("SELECT COUNT(*) AS count FROM audit_logs")[0]["count"]

    # Return audit logs newest first: all entries for an Admin (user_id=None), or only entries for this Client's tickets/actions
    def get_audit_logs(self, user_id=None):
        if user_id is None:
            rows = self.query("SELECT * FROM audit_logs ORDER BY id DESC")
        else:
            rows = self.query(
                "SELECT * FROM audit_logs WHERE ticket_owner_id = ? OR actor_id = ? ORDER BY id DESC",
                (user_id, user_id),
            )
        return [self.row_to_audit_log(row) for row in rows]
