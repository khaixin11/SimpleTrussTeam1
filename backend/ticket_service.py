import base64
import binascii
import hashlib
import hmac
import secrets
import time
from models import Ticket

MAX_FILE_BYTES = 5 * 1024 * 1024  # biggest file allowed on a ticket
LINK_LIFETIME = 3600  # a download link works for one hour
LINK_SECRET = secrets.token_bytes(32)  # signs download links; new each time the server starts, which is fine for 1-hour links


class TicketService:
    def __init__(self, repo, ai_service):
        self.repo = repo
        self.ai = ai_service

    # All users (for the assignee dropdown)
    def list_users(self):
        return self.repo.get_all_users()

    # The tickets this user may see (an Admin sees all, a Client only their own), optionally filtered by status
    def list_tickets(self, user, status=None):
        tickets = self.repo.get_all_tickets(None if user.is_admin() else user.id)
        if status:
            tickets = [t for t in tickets if t.status == status]
        return self.add_links(tickets)

    # One ticket this user may see, or KeyError (a Client asking for someone else's ticket just gets "not found")
    def get_ticket(self, ticket_id, user):
        ticket = self.repo.get_ticket(ticket_id)
        if ticket is None or not (user.is_admin() or ticket.created_by == user.id):
            raise KeyError("Ticket not found")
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
    # Only an Admin can pick an assignee. ValueError if the file is not valid or is over 5 MB.
    def create_ticket(self, data, user, simulate_ai_failure=False):
        assignee = self.find_user(data.assigneeId) if user.is_admin() else None
        file_bytes = self.decode_file(data.attachment)  # checked first, so a bad file never leaves a half-made ticket
        ticket = Ticket(None, data.title, data.description, assignee=assignee, created_by=user.id, category=data.category)  # the database gives it an id
        ticket.creator = user
        ticket.ai_result = self.ai.analyze(data.title, data.description, simulate_ai_failure)
        self.repo.save_ticket(ticket)
        if file_bytes is not None:
            name = self.clean_filename(data.attachment.filename)
            file_id = self.repo.save_attachment(ticket.id, name, data.attachment.contentType, file_bytes)
            ticket.attachments = [{"id": str(file_id), "name": name, "type": data.attachment.contentType, "size": len(file_bytes)}]
        return self.add_links([ticket])[0]

    # Change status and/or assignee ("" unassigns). An Admin can change any ticket; a Client can only close their own.
    # PermissionError for any other Client change, KeyError if ticket or user is missing, ValueError if the move is not allowed.
    def update_ticket(self, ticket_id, data, user):
        ticket = self.get_ticket(ticket_id, user)  # a Client gets "not found" for other people's tickets
        if not user.is_admin() and not (data.status == "Closed" and data.assigneeId is None):
            raise PermissionError("Only an Admin can change a ticket (you can close your own tickets)")
        assignee = self.find_user(data.assigneeId)
        if data.status is not None:
            ticket.change_status(data.status)  # may raise ValueError, before we touch the assignee
        if data.assigneeId is not None:
            ticket.assignee = assignee
        self.repo.save_ticket(ticket)
        return ticket

    # Delete a ticket and its files. An Admin can delete any ticket; a Client only their own, and only while it is still Open.
    # KeyError if the ticket is not found (or is someone else's), PermissionError if a Client's ticket is already being handled.
    def delete_ticket(self, ticket_id, user):
        ticket = self.get_ticket(ticket_id, user)
        if not user.is_admin() and ticket.status != "Open":
            raise PermissionError("You can only delete your own tickets while they are still Open")
        self.repo.delete_ticket(ticket.id)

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
