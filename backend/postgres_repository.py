from psycopg import errors
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool
from models import AuditLog, Ticket, TicketReply, User

# A ticket joined with its assignee (u) and the person who opened it (c), so one query returns everything
TICKET_SELECT = """SELECT t.*, u.name AS u_name, u.role AS u_role, u.email AS u_email, u.password_hash AS u_hash,
    c.name AS c_name, c.role AS c_role
    FROM tickets t LEFT JOIN users u ON u.id = t.assignee_id LEFT JOIN users c ON c.id = t.created_by"""


class PostgresRepository:
    # Persistence layer backed by Supabase (Postgres)
    def __init__(self, database_url, schema=None):
        options = f"-c search_path={schema}" if schema else None  # only the tests use their own schema
        # prepare_threshold=None keeps it working with Supabase's pooler;
        # check_connection + TCP keepalives automatically recover when Supabase drops idle connections
        conn_kwargs = {
            "row_factory": dict_row,
            "prepare_threshold": None,
            "connect_timeout": 15,
            "keepalives": 1,
            "keepalives_idle": 30,
            "keepalives_interval": 10,
            "keepalives_count": 5,
        }
        if options:
            conn_kwargs["options"] = options
        self.pool = ConnectionPool(
            database_url,
            min_size=1,
            max_size=5,
            open=False,
            timeout=15,
            max_idle=300,
            max_lifetime=1800,
            reconnect_timeout=30,
            check=ConnectionPool.check_connection,
            kwargs=conn_kwargs,
        )
        self.pool.open(wait=True, timeout=20)  # fails fast with a clear error if the URL or password is wrong

        # Three plain tables. users = everyone who registered, sessions = who is logged in, tickets = the requests.
        # The database itself enforces the rules: one account per email (any letter case), only the
        # 2 roles, only the 3 statuses, and ids that point at real users.
        # Row level security is left off on purpose (this backend is the only thing that talks to these tables).
        self.execute("""CREATE TABLE IF NOT EXISTS users (
            id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'Client' CHECK (role IN ('Admin', 'Client')),
            department TEXT,
            phone TEXT,
            job_title TEXT,
            bio TEXT,
            avatar_url TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now())""")
        for column in ("department", "phone", "job_title", "bio", "avatar_url"):  # for users tables made before the profile details existed
            self.execute(f"ALTER TABLE users ADD COLUMN IF NOT EXISTS {column} TEXT")
        self.execute("CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower ON users (lower(email))")  # one account per email, any letter case
        self.execute("""CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id BIGINT NOT NULL REFERENCES users(id),
            expires_at TIMESTAMPTZ NOT NULL)""")
        self.execute("""CREATE TABLE IF NOT EXISTS tickets (
            id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Others',
            status TEXT NOT NULL CHECK (status IN ('Open', 'In Progress', 'Completed', 'Closed')),
            created_by BIGINT NOT NULL REFERENCES users(id),
            assignee_id BIGINT REFERENCES users(id),
            ai_result JSONB NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now())""")
        self.execute("ALTER TABLE tickets ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'Others'")  # for tickets tables made before category existed
        # for tickets tables made before the Closed status existed: swap the status rule for the new one
        self.execute("ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_status_check")
        self.execute("ALTER TABLE tickets ADD CONSTRAINT tickets_status_check CHECK (status IN ('Open', 'In Progress', 'Completed', 'Closed'))")
        # Files attached to tickets; the file itself is stored in the data column (deleted together with its ticket)
        self.execute("""CREATE TABLE IF NOT EXISTS attachments (
            id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            ticket_id BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
            filename TEXT NOT NULL,
            content_type TEXT NOT NULL,
            size INTEGER NOT NULL,
            data BYTEA NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now())""")
        # Audit log of ticket activity; kept even if a ticket is deleted so history is never lost
        self.execute("""CREATE TABLE IF NOT EXISTS audit_logs (
            id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            ticket_id TEXT NOT NULL,
            ticket_title TEXT NOT NULL,
            ticket_owner_id BIGINT REFERENCES users(id),
            action TEXT NOT NULL CHECK (action IN ('CREATED', 'STATUS_CHANGED', 'ASSIGNED', 'CLOSED', 'AI_TRIAGED', 'DELETED', 'REPLIED')),
            actor_id BIGINT REFERENCES users(id),
            actor_name TEXT NOT NULL,
            actor_role TEXT NOT NULL CHECK (actor_role IN ('admin', 'user')),
            details TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now())""")
        self.execute("ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_action_check")
        self.execute("ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_action_check CHECK (action IN ('CREATED', 'STATUS_CHANGED', 'ASSIGNED', 'CLOSED', 'AI_TRIAGED', 'DELETED', 'REPLIED'))")
        self.execute("CREATE INDEX IF NOT EXISTS audit_logs_owner_idx ON audit_logs (ticket_owner_id)")
        self.execute("CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON audit_logs (actor_id)")
        # Replies posted on tickets by admins, assignees, or submitters
        self.execute("""CREATE TABLE IF NOT EXISTS ticket_replies (
            id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            ticket_id BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
            author_id BIGINT NOT NULL REFERENCES users(id),
            author_name TEXT NOT NULL,
            author_role TEXT NOT NULL CHECK (author_role IN ('admin', 'user')),
            message TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now())""")
        self.execute("CREATE INDEX IF NOT EXISTS ticket_replies_ticket_idx ON ticket_replies (ticket_id)")
        # Chunked knowledge base entries (with cached semantic embeddings) for Hybrid RAG search & AI chat
        self.execute("""CREATE TABLE IF NOT EXISTS knowledge_chunks (
            id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            doc_id TEXT NOT NULL,
            title TEXT NOT NULL,
            category TEXT NOT NULL,
            chunk_index INTEGER NOT NULL,
            content TEXT NOT NULL,
            embedding JSONB,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now())""")
        self.execute("CREATE INDEX IF NOT EXISTS knowledge_chunks_doc_idx ON knowledge_chunks (doc_id)")

    # Close the connections (used by the tests)
    def close(self):
        self.pool.close()

    # Run a SELECT and return all rows as dicts
    def query(self, sql, params=()):
        with self.pool.connection() as conn:
            return conn.execute(sql, params).fetchall()

    # Run an INSERT / UPDATE / DELETE / CREATE; it is saved when the block ends
    def execute(self, sql, params=()):
        with self.pool.connection() as conn:
            conn.execute(sql, params)

    # Run an INSERT and return the id Postgres chose
    def insert(self, sql, params=()):
        with self.pool.connection() as conn:
            return conn.execute(sql + " RETURNING id", params).fetchone()["id"]

    # ids are plain numbers; text like "abc" can never match a row (and Postgres would raise an error)
    def valid_id(self, id):
        text = "" if id is None else str(id)
        return text.isascii() and text.isdigit() and len(text) <= 18

    # Turn a users row into a User object (ids are strings in the API)
    def row_to_user(self, row):
        user = User(str(row["id"]), row["name"], row["role"], row["email"], row["password_hash"])
        user.department, user.phone, user.job_title = row["department"], row["phone"], row["job_title"]
        user.bio, user.avatar_url = row["bio"], row["avatar_url"]
        return user

    # Turn a joined ticket row into a Ticket object, including its assignee
    def row_to_ticket(self, row):
        assignee = None
        if row["assignee_id"] is not None:
            assignee = User(str(row["assignee_id"]), row["u_name"], row["u_role"], row["u_email"], row["u_hash"])
        ticket = Ticket(str(row["id"]), row["title"], row["description"], assignee, row["ai_result"], str(row["created_by"]), row["category"])
        ticket.creator = User(str(row["created_by"]), row["c_name"], row["c_role"])
        ticket.status = row["status"]
        ticket.created_at = row["created_at"].isoformat()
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
            timestamp=row["created_at"].isoformat(),
        )

    # Return every user
    def get_all_users(self):
        return [self.row_to_user(row) for row in self.query("SELECT * FROM users ORDER BY id")]

    # Return one user, or None if the id is unknown
    def get_user(self, id):
        if not self.valid_id(id):
            return None
        rows = self.query("SELECT * FROM users WHERE id = %s", (id,))
        return self.row_to_user(rows[0]) if rows else None

    # Return the user with this email (any letter case), or None
    def get_user_by_email(self, email):
        rows = self.query("SELECT * FROM users WHERE lower(email) = lower(%s)", (email,))
        return self.row_to_user(rows[0]) if rows else None

    # Insert a new user and give it the id Postgres chose; ValueError if the email is taken
    def save_user(self, user):
        try:
            new_id = self.insert(
                "INSERT INTO users (name, email, password_hash, role) VALUES (%s, %s, %s, %s)",
                (user.name, user.email, user.password_hash, user.role),
            )
        except errors.UniqueViolation:
            raise ValueError("Email is already registered")
        user.id = str(new_id)

    # Change a user's role ("Admin" or "Client")
    def update_user_role(self, user_id, role):
        self.execute("UPDATE users SET role = %s WHERE id = %s", (role, user_id))

    # Save a user's name, email and profile details; ValueError if the new email belongs to someone else
    def update_user_profile(self, user):
        try:
            self.execute(
                "UPDATE users SET name = %s, email = %s, department = %s, phone = %s, job_title = %s, bio = %s, avatar_url = %s WHERE id = %s",
                (user.name, user.email, user.department, user.phone, user.job_title, user.bio, user.avatar_url, user.id),
            )
        except errors.UniqueViolation:
            raise ValueError("Email is already registered")

    # Save a new password hash for a user
    def update_user_password(self, user_id, password_hash):
        self.execute("UPDATE users SET password_hash = %s WHERE id = %s", (password_hash, user_id))

    # Insert a new ticket (id is None) or update an existing one
    def save_ticket(self, ticket):
        assignee_id = ticket.assignee.id if ticket.assignee else None
        if ticket.id is None:
            new_id = self.insert(
                "INSERT INTO tickets (title, description, category, status, created_by, assignee_id, ai_result, created_at) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
                (ticket.title, ticket.description, ticket.category, ticket.status, ticket.created_by, assignee_id, Jsonb(ticket.ai_result), ticket.created_at),
            )
            ticket.id = str(new_id)
        else:
            self.execute(
                "UPDATE tickets SET status = %s, assignee_id = %s, ai_result = %s WHERE id = %s",
                (ticket.status, assignee_id, Jsonb(ticket.ai_result), ticket.id),
            )

    # Fill in ticket.attachments (name, type, size; not the file bytes) for these tickets with one query
    def attach_files(self, tickets):
        if tickets:
            rows = self.query(
                "SELECT id, ticket_id, filename, content_type, size FROM attachments WHERE ticket_id = ANY(%s) ORDER BY id",
                ([int(t.id) for t in tickets],),
            )
            by_id = {t.id: t for t in tickets}
            for row in rows:
                by_id[str(row["ticket_id"])].attachments.append({"id": str(row["id"]), "name": row["filename"], "type": row["content_type"], "size": row["size"]})
        return tickets

    # Return one ticket, or None if the id is unknown
    def get_ticket(self, id):
        if not self.valid_id(id):
            return None
        rows = self.query(TICKET_SELECT + " WHERE t.id = %s", (id,))
        return self.attach_files([self.row_to_ticket(rows[0])])[0] if rows else None

    # Return tickets newest first: every ticket (user_id=None), or tickets submitted by OR assigned to this user
    def get_all_tickets(self, user_id=None):
        if user_id is None:
            rows = self.query(TICKET_SELECT + " ORDER BY t.id DESC")
        else:
            if not self.valid_id(user_id):
                return []
            rows = self.query(
                TICKET_SELECT + " WHERE t.created_by = %s OR t.assignee_id = %s ORDER BY t.id DESC",
                (user_id, user_id),
            )
        return self.attach_files([self.row_to_ticket(row) for row in rows])

    # Delete a ticket (its files go with it)
    def delete_ticket(self, id):
        if self.valid_id(id):
            self.execute("DELETE FROM tickets WHERE id = %s", (id,))

    # Store a file for a ticket and return its id
    def save_attachment(self, ticket_id, filename, content_type, data):
        return self.insert(
            "INSERT INTO attachments (ticket_id, filename, content_type, size, data) VALUES (%s, %s, %s, %s, %s)",
            (ticket_id, filename, content_type, len(data), data),
        )

    # Return one stored file (with its bytes) as a dict, or None if the id is unknown
    def get_attachment(self, id):
        if not self.valid_id(id):
            return None
        rows = self.query("SELECT * FROM attachments WHERE id = %s", (id,))
        if not rows:
            return None
        row = rows[0]
        return {"id": str(row["id"]), "ticket_id": str(row["ticket_id"]), "filename": row["filename"], "content_type": row["content_type"], "data": bytes(row["data"])}

    # Remember a login for a user; it stops working after `lifetime` (a Postgres interval like "+7 days")
    def save_token(self, token, user_id, lifetime="+7 days"):
        self.execute("DELETE FROM sessions WHERE expires_at <= now()")  # tidy up old logins
        self.execute("INSERT INTO sessions (token, user_id, expires_at) VALUES (%s, %s, now() + %s::interval)", (token, user_id, lifetime))

    # Forget a login (logout)
    def delete_token(self, token):
        self.execute("DELETE FROM sessions WHERE token = %s", (token,))

    # Log a user out everywhere except the login with this token (used after a password change)
    def delete_other_tokens(self, user_id, keep_token):
        self.execute("DELETE FROM sessions WHERE user_id = %s AND token <> %s", (user_id, keep_token))

    # Return the user a still-valid login belongs to, or None
    def get_user_by_token(self, token):
        rows = self.query(
            "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = %s AND s.expires_at > now()",
            (token,),
        )
        return self.row_to_user(rows[0]) if rows else None

    # Store one audit log entry and give it its id
    def save_audit_log(self, entry):
        owner_id = entry.ticket_owner_id if self.valid_id(entry.ticket_owner_id) else None
        actor_id = entry.actor_id if self.valid_id(entry.actor_id) else None
        new_id = self.insert(
            """INSERT INTO audit_logs
                (ticket_id, ticket_title, ticket_owner_id, action, actor_id, actor_name, actor_role, details, created_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)""",
            (
                entry.ticket_id,
                entry.ticket_title,
                owner_id,
                entry.action,
                actor_id,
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

    # Return audit logs newest first: all entries for an Admin (user_id=None), or entries for this user's own/assigned tickets
    def get_audit_logs(self, user_id=None):
        if user_id is None:
            rows = self.query("SELECT * FROM audit_logs ORDER BY id DESC")
        else:
            if not self.valid_id(user_id):
                return []
            rows = self.query(
                """SELECT * FROM audit_logs
                   WHERE ticket_owner_id = %s
                      OR actor_id = %s
                      OR ticket_id IN (SELECT CAST(id AS TEXT) FROM tickets WHERE assignee_id = %s)
                   ORDER BY id DESC""",
                (user_id, user_id, user_id),
            )
        return [self.row_to_audit_log(row) for row in rows]

    # Store one reply on a ticket and give it its id
    def save_reply(self, reply):
        new_id = self.insert(
            """INSERT INTO ticket_replies (ticket_id, author_id, author_name, author_role, message, created_at)
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (reply.ticket_id, reply.author_id, reply.author_name, reply.author_role, reply.message, reply.created_at),
        )
        reply.id = str(new_id)
        return reply

    # Return all replies on a ticket, oldest first (conversation order)
    def get_replies(self, ticket_id):
        if not self.valid_id(ticket_id):
            return []
        rows = self.query("SELECT * FROM ticket_replies WHERE ticket_id = %s ORDER BY id ASC", (ticket_id,))
        return [
            TicketReply(
                id=str(row["id"]),
                ticket_id=row["ticket_id"],
                author_id=row["author_id"],
                author_name=row["author_name"],
                author_role=row["author_role"],
                message=row["message"],
                created_at=row["created_at"].isoformat(),
            )
            for row in rows
        ]

    # Number of stored knowledge base chunks
    def count_knowledge_chunks(self):
        return self.query("SELECT COUNT(*) AS count FROM knowledge_chunks")[0]["count"]

    # Remove existing knowledge chunks so updated whole-word chunks replace old ones cleanly
    def clear_knowledge_chunks(self):
        self.execute("DELETE FROM knowledge_chunks")

    # Store one chunked knowledge base document segment
    def save_knowledge_chunk(self, doc_id, title, category, chunk_index, content, embedding=None):
        return self.insert(
            """INSERT INTO knowledge_chunks (doc_id, title, category, chunk_index, content, embedding)
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (doc_id, title, category, chunk_index, content, Jsonb(embedding) if embedding is not None else None),
        )

    # Update cached semantic embedding for an existing knowledge chunk
    def update_knowledge_chunk_embedding(self, chunk_id, embedding):
        if self.valid_id(chunk_id):
            self.execute(
                "UPDATE knowledge_chunks SET embedding = %s WHERE id = %s",
                (Jsonb(embedding), chunk_id),
            )

    # Return all stored knowledge base chunks
    def get_knowledge_chunks(self):
        rows = self.query("SELECT * FROM knowledge_chunks ORDER BY id ASC")
        return [
            {
                "id": str(row["id"]),
                "doc_id": row["doc_id"],
                "title": row["title"],
                "category": row["category"],
                "chunk_index": row["chunk_index"],
                "content": row["content"],
                "embedding": row["embedding"],
            }
            for row in rows
        ]
