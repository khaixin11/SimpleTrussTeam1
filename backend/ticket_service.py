from models import Ticket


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
        return tickets

    # One ticket this user may see, or KeyError (a Client asking for someone else's ticket just gets "not found")
    def get_ticket(self, ticket_id, user):
        ticket = self.repo.get_ticket(ticket_id)
        if ticket is None or not (user.is_admin() or ticket.created_by == user.id):
            raise KeyError("Ticket not found")
        return ticket

    # The user for an id; None for "" or no id (= nobody), KeyError if the id is unknown
    def find_user(self, user_id):
        if not user_id:
            return None
        user = self.repo.get_user(user_id)
        if user is None:
            raise KeyError("User not found")
        return user

    # Make a new Open ticket owned by `user` and attach the AI result. Only an Admin can pick an assignee.
    def create_ticket(self, data, user, simulate_ai_failure=False):
        assignee = self.find_user(data.assigneeId) if user.is_admin() else None
        ticket = Ticket(None, data.title, data.description, assignee=assignee, created_by=user.id, category=data.category)  # the database gives it an id
        ticket.creator = user
        ticket.ai_result = self.ai.analyze(data.title, data.description, simulate_ai_failure)
        self.repo.save_ticket(ticket)
        return ticket

    # Admin only: change status and/or assignee ("" unassigns).
    # PermissionError for a Client, KeyError if ticket or user is missing, ValueError if the move is not allowed.
    def update_ticket(self, ticket_id, data, user):
        if not user.is_admin():
            raise PermissionError("Only an Admin can change a ticket")
        ticket = self.get_ticket(ticket_id, user)
        assignee = self.find_user(data.assigneeId)
        if data.status is not None:
            ticket.change_status(data.status)  # may raise ValueError, before we touch the assignee
        if data.assigneeId is not None:
            ticket.assignee = assignee
        self.repo.save_ticket(ticket)
        return ticket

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
