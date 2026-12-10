from typing import List, Optional
from urllib.parse import quote
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from views import AuditAction, AuditLogView, RoleUpdateRequest, Status, TicketCreateRequest, TicketUpdateRequest, TicketView, UserView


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
        self.router.add_api_route("/tickets/{ticket_id}", self.delete_ticket, methods=["DELETE"], status_code=204, dependencies=needs_login)
        self.router.add_api_route("/audit-logs", self.list_audit_logs, methods=["GET"], response_model=List[AuditLogView], dependencies=needs_login)
        # No login needed here: the signed link (made only for tickets you may see) is the permission
        self.router.add_api_route("/attachments/{attachment_id}/download", self.download_attachment, methods=["GET"])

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

    # GET /audit-logs?action=CREATED (an Admin sees all system activity; a Client sees only activity for their own account/tickets)
    def list_audit_logs(self, request: Request, action: Optional[AuditAction] = None):
        return [entry.to_dict() for entry in self.service.list_audit_logs(request.state.user, action)]

    # GET /tickets?status=Open (an Admin gets every ticket, a Client only their own)
    def list_tickets(self, request: Request, status: Optional[Status] = None):
        return [t.to_dict() for t in self.service.list_tickets(request.state.user, status)]

    # POST /tickets?simulate_ai_failure=true -> 404 if assigneeId is unknown, 400 if the attached file is broken or over 5 MB
    def create_ticket(self, data: TicketCreateRequest, request: Request, simulate_ai_failure: bool = False):
        try:
            return self.service.create_ticket(data, request.state.user, simulate_ai_failure).to_dict()
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error))
        except KeyError as error:
            raise HTTPException(status_code=404, detail=error.args[0])

    # GET /attachments/{attachment_id}/download?expires=...&sig=... -> the file (403 for a bad or expired link)
    # Always sent as a plain download, so a file that looks like a web page can never run in the browser.
    def download_attachment(self, attachment_id: str, expires: int, sig: str):
        try:
            file = self.service.read_attachment(attachment_id, expires, sig)
        except PermissionError as error:
            raise HTTPException(status_code=403, detail=str(error))
        except KeyError as error:
            raise HTTPException(status_code=404, detail=error.args[0])
        ascii_name = file["filename"].encode("ascii", "replace").decode().replace('"', "'")
        return Response(
            content=file["data"],
            media_type="application/octet-stream",
            headers={
                "Content-Disposition": f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(file['filename'])}",
                "X-Content-Type-Options": "nosniff",
            },
        )

    # GET /tickets/{ticket_id} -> 404 if missing (or if it is another Client's ticket)
    def get_ticket(self, ticket_id: str, request: Request):
        try:
            return self.service.get_ticket(ticket_id, request.state.user).to_dict()
        except KeyError as error:
            raise HTTPException(status_code=404, detail=error.args[0])

    # DELETE /tickets/{ticket_id} -> 204; 404 if not found (or not yours), 403 if a Client's ticket is no longer Open
    def delete_ticket(self, ticket_id: str, request: Request):
        try:
            self.service.delete_ticket(ticket_id, request.state.user)
        except PermissionError as error:
            raise HTTPException(status_code=403, detail=str(error))
        except KeyError as error:
            raise HTTPException(status_code=404, detail=error.args[0])

    # PATCH /tickets/{ticket_id} -> 403 for a Client changing anything but closing their own ticket, 400 for a bad status move, 404 for unknown ticket/user
    def update_ticket(self, ticket_id: str, data: TicketUpdateRequest, request: Request):
        try:
            return self.service.update_ticket(ticket_id, data, request.state.user).to_dict()
        except PermissionError as error:
            raise HTTPException(status_code=403, detail=str(error))
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error))
        except KeyError as error:
            raise HTTPException(status_code=404, detail=error.args[0])
