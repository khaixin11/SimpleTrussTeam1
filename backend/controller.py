from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from views import RoleUpdateRequest, Status, TicketCreateRequest, TicketUpdateRequest, TicketView, UserView


class TicketController:
    def __init__(self, ticket_service, login_check):
        self.service = ticket_service
        self.router = APIRouter()
        # Routes with this answer 401 unless a valid token is sent; login_check also leaves the user in request.state.user
        needs_login = [Depends(login_check)]
        # Register each URL and the method that handles it
        self.router.add_api_route("/health", self.health, methods=["GET"])
        self.router.add_api_route("/users", self.list_users, methods=["GET"], response_model=List[UserView], dependencies=needs_login)
        self.router.add_api_route("/users/{user_id}/role", self.change_role, methods=["PATCH"], response_model=UserView, dependencies=needs_login)
        self.router.add_api_route("/tickets", self.list_tickets, methods=["GET"], response_model=List[TicketView], dependencies=needs_login)
        self.router.add_api_route("/tickets", self.create_ticket, methods=["POST"], response_model=TicketView, status_code=201, dependencies=needs_login)
        self.router.add_api_route("/tickets/{ticket_id}", self.get_ticket, methods=["GET"], response_model=TicketView, dependencies=needs_login)
        self.router.add_api_route("/tickets/{ticket_id}", self.update_ticket, methods=["PATCH"], response_model=TicketView, dependencies=needs_login)

    # Simple "is the server alive" check
    def health(self):
        return {"status": "ok"}

    # GET /users (names and roles only)
    def list_users(self):
        return [u.to_dict() for u in self.service.list_users()]

    # PATCH /users/{user_id}/role (Admin only) -> 403 for a Client, 400 for your own role, 404 for an unknown user
    def change_role(self, user_id: str, data: RoleUpdateRequest, request: Request):
        try:
            return self.service.change_role(user_id, data.role, request.state.user).to_dict()
        except PermissionError as error:
            raise HTTPException(status_code=403, detail=str(error))
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error))
        except KeyError as error:
            raise HTTPException(status_code=404, detail=error.args[0])

    # GET /tickets?status=Open (an Admin gets every ticket, a Client only their own)
    def list_tickets(self, request: Request, status: Optional[Status] = None):
        return [t.to_dict() for t in self.service.list_tickets(request.state.user, status)]

    # POST /tickets?simulate_ai_failure=true -> 404 if assigneeId is unknown
    def create_ticket(self, data: TicketCreateRequest, request: Request, simulate_ai_failure: bool = False):
        try:
            return self.service.create_ticket(data, request.state.user, simulate_ai_failure).to_dict()
        except KeyError as error:
            raise HTTPException(status_code=404, detail=error.args[0])

    # GET /tickets/{ticket_id} -> 404 if missing (or if it is another Client's ticket)
    def get_ticket(self, ticket_id: str, request: Request):
        try:
            return self.service.get_ticket(ticket_id, request.state.user).to_dict()
        except KeyError as error:
            raise HTTPException(status_code=404, detail=error.args[0])

    # PATCH /tickets/{ticket_id} (Admin only) -> 403 for a Client, 400 for a bad status move, 404 for unknown ticket/user
    def update_ticket(self, ticket_id: str, data: TicketUpdateRequest, request: Request):
        try:
            return self.service.update_ticket(ticket_id, data, request.state.user).to_dict()
        except PermissionError as error:
            raise HTTPException(status_code=403, detail=str(error))
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error))
        except KeyError as error:
            raise HTTPException(status_code=404, detail=error.args[0])
