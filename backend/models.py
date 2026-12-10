from datetime import datetime, timezone


class User:
    # role is "Admin" (system super admin) or "Client" (normal user)
    def __init__(self, id, name, role, email=None, password_hash=None):
        self.id = id  # None until the repository saves a new user
        self.name = name
        self.role = role
        self.email = email
        self.password_hash = password_hash
        # Optional profile details (the "Edit Profile" page); None until the user fills them in
        self.department = None
        self.phone = None
        self.job_title = None
        self.bio = None
        self.avatar_url = None

    # True for the system super admin
    def is_admin(self):
        return self.role == "Admin"

    # Turn the user into a plain dict for JSON (never includes the password or the email)
    def to_dict(self):
        return {"id": self.id, "name": self.name, "role": self.role}

    # Same, plus the email and profile details. Only used for the user's own login / register / me replies.
    def to_private_dict(self):
        return {
            **self.to_dict(),
            "email": self.email,
            "department": self.department,
            "phone": self.phone,
            "jobTitle": self.job_title,
            "bio": self.bio,
            "avatarUrl": self.avatar_url,
        }


class Ticket:
    # Which statuses a ticket may move to from each status
    ALLOWED_MOVES = {
        "Open": ["In Progress", "Closed"],
        "In Progress": ["Completed", "Open", "Closed"],
        "Completed": [],  # finished: cannot be changed
        "Closed": [],  # closed (by the requester or an Admin): cannot be changed
    }

    def __init__(self, id, title, description, assignee=None, ai_result=None, created_by=None, category="Others"):
        self.id = id  # None until the repository saves a new ticket
        self.title = title
        self.description = description
        self.category = category  # chosen on the create form, e.g. "Network & Wi-Fi"
        self.status = "Open"
        self.assignee = assignee  # a User object or None
        self.ai_result = ai_result  # a dict from AIService
        self.created_by = created_by  # id of the user who opened the ticket
        self.creator = None  # the same person as a User object (the repository fills it in)
        self.attachments = []  # files on this ticket: dicts with id, name, type, size, url (never the file bytes)
        self.created_at = datetime.now(timezone.utc).isoformat()  # always UTC, so every database stores the same moment

    # Change status only if the rules allow it, otherwise raise ValueError
    def change_status(self, new_status):
        if new_status not in self.ALLOWED_MOVES[self.status]:
            raise ValueError(f"Cannot change status from {self.status} to {new_status}")
        self.status = new_status

    # Turn the ticket into a plain dict for JSON (camelCase keys for the frontend)
    def to_dict(self):
        return {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "category": self.category,
            "status": self.status,
            "createdBy": self.creator.to_dict() if self.creator else None,
            "assignee": self.assignee.to_dict() if self.assignee else None,
            "attachments": self.attachments,
            "aiResult": self.ai_result,
            "createdAt": self.created_at,
        }


class AuditLog:
    # One recorded event on a ticket (created, AI triaged, assigned, status changed, closed, or deleted)
    def __init__(
        self,
        id,
        ticket_id,
        ticket_title,
        action,
        actor_name,
        actor_role,
        details,
        ticket_owner_id=None,
        actor_id=None,
        timestamp=None,
    ):
        self.id = id  # None until the repository saves it
        self.ticket_id = str(ticket_id)
        self.ticket_title = ticket_title
        self.ticket_owner_id = str(ticket_owner_id) if ticket_owner_id is not None else None
        self.action = action
        self.actor_id = str(actor_id) if actor_id is not None else None
        self.actor_name = actor_name
        self.actor_role = "admin" if str(actor_role).lower() == "admin" else "user"
        self.details = details
        self.timestamp = timestamp or datetime.now(timezone.utc).isoformat()

    # Turn the audit log entry into a plain dict for JSON (camelCase keys for the frontend)
    def to_dict(self):
        return {
            "id": self.id,
            "ticketId": self.ticket_id,
            "ticketTitle": self.ticket_title,
            "action": self.action,
            "actorName": self.actor_name,
            "actorRole": self.actor_role,
            "details": self.details,
            "timestamp": self.timestamp,
        }


class TicketReply:
    # One message/reply posted on a ticket by an Admin, assignee, or submitter
    def __init__(self, id, ticket_id, author_id, author_name, author_role, message, created_at=None):
        self.id = id  # None until the repository saves it
        self.ticket_id = str(ticket_id)
        self.author_id = str(author_id) if author_id is not None else None
        self.author_name = author_name
        self.author_role = "admin" if str(author_role).lower() == "admin" else "user"
        self.message = message
        self.created_at = created_at or datetime.now(timezone.utc).isoformat()

    def to_dict(self):
        return {
            "id": self.id,
            "ticketId": self.ticket_id,
            "authorId": self.author_id,
            "authorName": self.author_name,
            "authorRole": self.author_role,
            "message": self.message,
            "createdAt": self.created_at,
        }
