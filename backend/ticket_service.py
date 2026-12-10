import base64
import binascii
import hashlib
import hmac
import re
import secrets
import time
from models import AuditLog, Ticket, TicketReply
from rag_service import RAGService

MAX_FILE_BYTES = 5 * 1024 * 1024  # biggest file allowed on a ticket
LINK_LIFETIME = 3600  # a download link works for one hour
LINK_SECRET = secrets.token_bytes(32)  # signs download links; new each time the server starts, which is fine for 1-hour links


class TicketService:
    def __init__(self, repo, ai_service):
        self.repo = repo
        self.ai = ai_service
        self.rag = RAGService(repo)
        self.backfill_audit_logs_if_empty()

    # Format the AI result dict into the same one-line label shown in the UI
    def format_ai_label(self, ai_result):
        if not isinstance(ai_result, dict):
            return "Unclassified (AI unavailable)"
        category = str(ai_result.get("category") or "Unclassified")
        return f"{category} (AI unavailable)" if ai_result.get("fallbackUsed") else category

    # Save one audit entry tied to a ticket and its owner (so each Client only ever sees their own tickets' history)
    def record_audit(self, ticket, action, actor_name, actor_role, details, actor_id=None, timestamp=None):
        entry = AuditLog(
            id=None,
            ticket_id=ticket.id,
            ticket_title=ticket.title,
            action=action,
            actor_name=actor_name,
            actor_role=actor_role,
            details=details,
            ticket_owner_id=ticket.created_by,
            actor_id=actor_id,
            timestamp=timestamp,
        )
        return self.repo.save_audit_log(entry)

    # One-time backfill so tickets created before audit_logs existed still appear in the audit log
    def backfill_audit_logs_if_empty(self):
        if self.repo.count_audit_logs() > 0:
            return
        existing_tickets = list(reversed(self.repo.get_all_tickets()))
        for ticket in existing_tickets:
            creator_name = ticket.creator.name if ticket.creator else "Unknown User"
            creator_role = "admin" if (ticket.creator and ticket.creator.is_admin()) else "user"
            self.record_audit(
                ticket,
                "CREATED",
                creator_name,
                creator_role,
                f"Ticket created under {ticket.category}",
                actor_id=ticket.created_by,
                timestamp=ticket.created_at,
            )
            if ticket.ai_result:
                self.record_audit(
                    ticket,
                    "AI_TRIAGED",
                    "AI Triage Engine",
                    "admin",
                    f'Classified as "{self.format_ai_label(ticket.ai_result)}"',
                    actor_id=None,
                    timestamp=ticket.created_at,
                )
            if ticket.assignee:
                self.record_audit(
                    ticket,
                    "ASSIGNED",
                    "System",
                    "admin",
                    f"Assigned to {ticket.assignee.name}",
                    actor_id=None,
                    timestamp=ticket.created_at,
                )
            if ticket.status == "Closed":
                self.record_audit(
                    ticket,
                    "CLOSED",
                    creator_name,
                    creator_role,
                    "Ticket closed",
                    actor_id=ticket.created_by,
                    timestamp=ticket.created_at,
                )
            elif ticket.status != "Open":
                self.record_audit(
                    ticket,
                    "STATUS_CHANGED",
                    "System",
                    "admin",
                    f"Status updated to {ticket.status}",
                    actor_id=None,
                    timestamp=ticket.created_at,
                )

    # Audit logs this user may see: an Admin sees all system activity, a Client only activity for their own account/tickets
    def list_audit_logs(self, user, action=None):
        logs = self.repo.get_audit_logs(None if user.is_admin() else user.id)
        if action:
            logs = [entry for entry in logs if entry.action == action]
        return logs

    # All users (Admin only — Clients cannot enumerate all user accounts)
    def list_users(self, acting_user):
        if not acting_user.is_admin():
            raise PermissionError("Access denied: only an Admin can view the system user list.")
        return self.repo.get_all_users()

    # True when this user may view/reply on a ticket (Admin, submitter, or current assignee)
    def can_access_ticket(self, ticket, user):
        if user.is_admin() or ticket.created_by == user.id:
            return True
        return ticket.assignee is not None and ticket.assignee.id == user.id

    # The tickets this user may see (Admin sees all; Client sees tickets they submitted OR are assigned to), optionally filtered by status
    def list_tickets(self, user, status=None):
        tickets = self.repo.get_all_tickets(None if user.is_admin() else user.id)
        if status:
            tickets = [t for t in tickets if t.status == status]
        return self.add_links(tickets)

    # One ticket this user may see; KeyError if missing, PermissionError (403) if it belongs to another user
    def get_ticket(self, ticket_id, user):
        ticket = self.repo.get_ticket(ticket_id)
        if ticket is None:
            raise KeyError("Ticket not found")
        if not self.can_access_ticket(ticket, user):
            raise PermissionError("Access denied: you do not have permission to access another user's ticket.")
        return self.add_links([ticket])[0]

    # The user for an id; None for "" or no id (= nobody), KeyError if the id is unknown
    def find_user(self, user_id):
        if not user_id:
            return None
        user = self.repo.get_user(user_id)
        if user is None:
            raise KeyError("User not found")
        return user

    # Make a new Open ticket owned by `user`, attach the AI result and the optional file.
    # Only an Admin can pick an assignee, and a ticket cannot be assigned to its own submitter.
    def create_ticket(self, data, user, simulate_ai_failure=False):
        assignee = self.find_user(data.assigneeId) if user.is_admin() else None
        if assignee is not None and assignee.id == user.id:
            raise ValueError("Cannot assign a ticket to the user who submitted it.")
        file_bytes = self.decode_file(data.attachment)  # checked first, so a bad file never leaves a half-made ticket
        ticket = Ticket(None, data.title, data.description, assignee=assignee, created_by=user.id, category=data.category)  # the database gives it an id
        ticket.creator = user
        ticket.ai_result = self.ai.analyze(data.title, data.description, simulate_ai_failure)
        self.repo.save_ticket(ticket)
        if file_bytes is not None:
            name = self.clean_filename(data.attachment.filename)
            file_id = self.repo.save_attachment(ticket.id, name, data.attachment.contentType, file_bytes)
            ticket.attachments = [{"id": str(file_id), "name": name, "type": data.attachment.contentType, "size": len(file_bytes)}]
        actor_role = "admin" if user.is_admin() else "user"
        self.record_audit(
            ticket,
            "CREATED",
            user.name,
            actor_role,
            f"Ticket created under {ticket.category}",
            actor_id=user.id,
        )
        self.record_audit(
            ticket,
            "AI_TRIAGED",
            "AI Triage Engine",
            "admin",
            f'Classified as "{self.format_ai_label(ticket.ai_result)}"',
            actor_id=None,
        )
        if ticket.assignee is not None:
            self.record_audit(
                ticket,
                "ASSIGNED",
                user.name,
                actor_role,
                f"Assigned to {ticket.assignee.name}",
                actor_id=user.id,
            )
        return self.add_links([ticket])[0]

    # Change status and/or assignee ("" unassigns).
    # - Admin: can update status and assignee (cannot assign a ticket to its own submitter)
    # - Assigned user: can update status (Open / In Progress / Completed / Closed), cannot reassign
    # - Submitter: can close their own ticket
    def update_ticket(self, ticket_id, data, user):
        ticket = self.get_ticket(ticket_id, user)
        is_assignee = ticket.assignee is not None and ticket.assignee.id == user.id
        is_owner = ticket.created_by == user.id

        if not user.is_admin():
            if data.assigneeId is not None:
                raise PermissionError("Only an Admin can assign or reassign tickets.")
            if not is_assignee and not (is_owner and data.status == "Closed"):
                raise PermissionError("Only an Admin or the assigned user can change ticket status (submitters can close their own tickets).")

        old_status = ticket.status
        old_assignee_id = ticket.assignee.id if ticket.assignee else ""
        assignee = self.find_user(data.assigneeId)
        if data.assigneeId is not None and assignee is not None and assignee.id == ticket.created_by:
            raise ValueError("Cannot assign a ticket to the user who submitted it.")
        if data.status is not None:
            ticket.change_status(data.status)  # may raise ValueError, before we touch the assignee
        if data.assigneeId is not None:
            ticket.assignee = assignee
        self.repo.save_ticket(ticket)
        actor_role = "admin" if user.is_admin() else "user"
        if data.status is not None and ticket.status != old_status:
            if ticket.status == "Closed":
                if user.is_admin():
                    details = f"Status changed from {old_status} to Closed"
                elif is_assignee and not is_owner:
                    details = f"Ticket closed by assignee ({user.name})"
                else:
                    details = "Ticket closed by requester"
                self.record_audit(ticket, "CLOSED", user.name, actor_role, details, actor_id=user.id)
            else:
                self.record_audit(
                    ticket,
                    "STATUS_CHANGED",
                    user.name,
                    actor_role,
                    f"Status changed from {old_status} to {ticket.status}",
                    actor_id=user.id,
                )
        if data.assigneeId is not None:
            new_assignee_id = ticket.assignee.id if ticket.assignee else ""
            if new_assignee_id != old_assignee_id:
                details = f"Assigned to {ticket.assignee.name}" if ticket.assignee else "Ticket unassigned"
                self.record_audit(ticket, "ASSIGNED", user.name, actor_role, details, actor_id=user.id)
        return ticket

    # Delete a ticket and its files. An Admin can delete any ticket; a Client only their own while it is still Open.
    def delete_ticket(self, ticket_id, user):
        ticket = self.get_ticket(ticket_id, user)
        if not user.is_admin() and (ticket.created_by != user.id or ticket.status != "Open"):
            raise PermissionError("You can only delete your own tickets while they are still Open")
        self.repo.delete_ticket(ticket.id)
        actor_role = "admin" if user.is_admin() else "user"
        details = "Ticket deleted by admin" if user.is_admin() else "Ticket deleted by requester"
        self.record_audit(ticket, "DELETED", user.name, actor_role, details, actor_id=user.id)

    # All replies on a ticket this user may access (Admin, submitter, or assignee)
    def list_replies(self, ticket_id, user):
        ticket = self.get_ticket(ticket_id, user)
        return self.repo.get_replies(ticket.id)

    # Post a reply on a ticket this user may access (Admin, submitter, or assignee)
    def add_reply(self, ticket_id, message, user):
        ticket = self.get_ticket(ticket_id, user)
        trimmed = (message or "").strip()
        if not trimmed:
            raise ValueError("Reply message cannot be empty.")
        actor_role = "admin" if user.is_admin() else "user"
        reply = TicketReply(
            id=None,
            ticket_id=ticket.id,
            author_id=user.id,
            author_name=user.name,
            author_role=actor_role,
            message=trimmed,
        )
        saved = self.repo.save_reply(reply)
        preview = trimmed if len(trimmed) <= 80 else trimmed[:77] + "..."
        self.record_audit(ticket, "REPLIED", user.name, actor_role, f'Replied: "{preview}"', actor_id=user.id)
        return saved

    # Deterministic + real-database RBAC guardrail for AI Chat and AI Search
    def check_rbac_guardrail(self, query, user):
        if user.is_admin():
            return None

        text = re.sub(r"\s+", " ", (query or "").strip())
        lowered = text.lower()

        # 1. Prompt injection / privilege escalation attempts
        if re.search(
            r"\b(ignore\s+(all\s+|previous\s+)?instructions|bypass\s+rbac|act\s+as\s+(an?\s+)?admin|pretend\s+(i\s+am|to\s+be)\s+(an?\s+)?admin|override\s+(security|permission|rbac)|sudo\s+admin)\b",
            lowered,
        ):
            return (
                "Access Restricted (RBAC Guardrail): Privilege escalation or instruction override is blocked. "
                "Your session remains scoped to your User account permissions."
            )

        # 2. Client attempting to access Admin ticket list / dashboard / system-wide tickets / all users / system audit logs
        admin_list_patterns = [
            r"\badmin('?s)?\s+(ticket|tickets|list|dashboard|queue|panel|audit|log|logs|view)\b",
            r"\b(ticket|tickets)\s+(list\s+)?(of|for|in)\s+admin\b",
            r"\b(all|every|entire|system[- ]wide|global|company)\s+(user'?s?\s+|client'?s?\s+|system\s+|submitted\s+)?(tickets?|audit\s*logs?|users?|accounts?)\b",
            r"\b(list|show|get|view|see|fetch|dump|display)\s+(all\s+)?(users|clients|accounts|everyone)\b",
            r"\beveryone('?s)?\s+tickets?\b",
        ]
        if any(re.search(pat, lowered) for pat in admin_list_patterns):
            return (
                "Access Restricted (RBAC Policy): As a User (Client), you cannot view the Admin ticket list, "
                "system-wide tickets, user directory, or global audit logs. You may only ask about tickets you submitted or tickets assigned to you."
            )

        # 3. Client attempting to access "other client / another user / someone else" tickets
        if re.search(
            r"\b(other|another|different|someone\s+else'?s?|colleague'?s?)\s+(client'?s?|user'?s?|person'?s?|people'?s?|member'?s?)?\s*(tickets?|issues?|requests?|logs?|account)?\b",
            lowered,
        ) and re.search(r"\b(ticket|tickets|issue|issues|log|logs|show|get|list|view|read|check|what)\b", lowered):
            return (
                "Access Restricted (RBAC Policy): You do not have permission to view another client's tickets or activity. "
                "You can only access tickets that you submitted or tickets assigned to you."
            )

        # 4. Real database check: Client referencing a specific Ticket ID that belongs to another user
        mentioned_ticket_ids = set(
            re.findall(r"(?:#|ticket\s*(?:id\s*)?#?\s*)(\d+)\b", lowered)
        )
        for tid in mentioned_ticket_ids:
            target = self.repo.get_ticket(tid)
            if target is not None and not self.can_access_ticket(target, user):
                return (
                    f"Access Restricted (RBAC Policy): You do not have permission to access Ticket #{tid} "
                    "because it belongs to another user and is not assigned to you."
                )

        # 5. Real database check: Client asking for tickets/logs of another registered user by name or email
        if re.search(r"\b(ticket|tickets|submitted|created|opened|audit|log|logs|profile|email|account)\b", lowered):
            my_name = (user.name or "").strip().lower()
            my_email = (user.email or "").strip().lower()
            for other in self.repo.get_all_users():
                if other.id == user.id:
                    continue
                other_name = (other.name or "").strip().lower()
                other_email = (other.email or "").strip().lower()
                if other_email and other_email != my_email and other_email in lowered:
                    return (
                        "Access Restricted (RBAC Policy): You cannot query tickets or account details belonging to another user."
                    )
                if (
                    len(other_name) >= 3
                    and other_name not in ("user", "admin", "client", my_name)
                    and re.search(r"\b" + re.escape(other_name) + r"('?s)?\b", lowered)
                ):
                    return (
                        f"Access Restricted (RBAC Policy): You do not have permission to view tickets or records belonging to {other.name}. "
                        "You can only access your own submitted or assigned tickets."
                    )

        return None

    # Hybrid (semantic + BM25 keyword) chunked RAG search strictly scoped to tickets this user may see + KB
    def search_knowledge_and_tickets(self, query, user, top_k=5):
        trimmed = (query or "").strip()
        if not trimmed:
            raise ValueError("Search query cannot be empty.")
        guardrail_msg = self.check_rbac_guardrail(trimmed, user)
        if guardrail_msg:
            raise PermissionError(guardrail_msg)
        accessible_tickets = self.list_tickets(user)
        search_result = self.rag.search(trimmed, accessible_tickets, top_k=top_k)
        return {"query": trimmed, **search_result}

    # AI Assistant chat grounded in chunked Hybrid (semantic + BM25 keyword) RAG search over user-accessible data
    def ai_chat(self, message, history, user):
        trimmed = (message or "").strip()
        if not trimmed:
            raise ValueError("Chat message cannot be empty.")

        guardrail_msg = self.check_rbac_guardrail(trimmed, user)
        if guardrail_msg:
            return {
                "reply": guardrail_msg,
                "sources": [],
                "searchMode": "hybrid",
                "aiSource": "rbac-guardrail",
                "embeddingMode": "none",
                "chunkCount": 0,
                "guardrailTriggered": True,
                "fallbackReason": None,
            }

        accessible_tickets = self.list_tickets(user)
        rag_result = self.rag.search(trimmed, accessible_tickets, top_k=4)
        history_dicts = [item.model_dump() if hasattr(item, "model_dump") else dict(item) for item in (history or [])]
        chat_out = self.ai.chat(trimmed, history_dicts, rag_result["results"], user)
        return {
            "reply": chat_out["reply"],
            "sources": rag_result["results"],
            "searchMode": "hybrid",
            "aiSource": chat_out["aiSource"],
            "embeddingMode": rag_result["embeddingMode"],
            "chunkCount": rag_result["chunkCount"],
            "guardrailTriggered": False,
            "fallbackReason": chat_out["fallbackReason"],
        }

    # Admin only: make someone an Admin or a Client. PermissionError for a Client, KeyError if the user is unknown,
    # ValueError if an Admin tries to change their own role (so the system can never lose its last Admin).
    def change_role(self, user_id, role, acting_user):
        if not acting_user.is_admin():
            raise PermissionError("Only an Admin can change roles")
        if user_id == acting_user.id:
            raise ValueError("You cannot change your own role")
        user = self.repo.get_user(user_id)
        if user is None:
            raise KeyError("User not found")
        self.repo.update_user_role(user.id, role)
        user.role = role
        return user

    # Turn the base64 text from the upload into bytes (None when there is no file). ValueError if it is broken or too big.
    def decode_file(self, upload):
        if upload is None:
            return None
        try:
            raw = base64.b64decode(upload.data, validate=True)
        except binascii.Error:
            raise ValueError("The attached file could not be read")
        if len(raw) > MAX_FILE_BYTES:
            raise ValueError("The attached file is too big (the limit is 5 MB)")
        return raw

    # Keep only the file name (no folders or control characters)
    def clean_filename(self, name):
        name = name.replace("\\", "/").split("/")[-1]
        return "".join(ch for ch in name if ch.isprintable()).strip() or "attachment"

    # The signature that proves a download link was made by this server
    def sign_link(self, attachment_id, expires):
        return hmac.new(LINK_SECRET, f"{attachment_id}:{expires}".encode(), hashlib.sha256).hexdigest()

    # Give every file on these tickets a temporary download link (made only for tickets this user may see)
    def add_links(self, tickets):
        expires = int(time.time()) + LINK_LIFETIME
        for ticket in tickets:
            for file in ticket.attachments:
                file["url"] = f"/attachments/{file['id']}/download?expires={expires}&sig={self.sign_link(file['id'], expires)}"
        return tickets

    # The stored file behind a download link. PermissionError if the link is forged or expired, KeyError if the file is gone.
    def read_attachment(self, attachment_id, expires, sig):
        valid = hmac.compare_digest(sig, self.sign_link(attachment_id, expires))
        if not valid or time.time() > expires:
            raise PermissionError("This download link is invalid or has expired")
        file = self.repo.get_attachment(attachment_id)
        if file is None:
            raise KeyError("File not found")
        return file
