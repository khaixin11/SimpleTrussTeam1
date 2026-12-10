from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from views import AuthView, LoginRequest, RegisterRequest, UserView

# Reads "Authorization: Bearer <token>" and adds the Authorize button to /docs
bearer = HTTPBearer(auto_error=False)


class AuthController:
    def __init__(self, auth_service):
        self.service = auth_service
        self.router = APIRouter(prefix="/auth")
        self.router.add_api_route("/register", self.register, methods=["POST"], response_model=AuthView, status_code=201)
        self.router.add_api_route("/login", self.login, methods=["POST"], response_model=AuthView)
        self.router.add_api_route("/logout", self.logout, methods=["POST"], status_code=204)
        self.router.add_api_route("/me", self.me, methods=["GET"], response_model=UserView)

    # The logged-in user for this request, or 401. TicketController uses it to protect its routes;
    # it also leaves the user in request.state.user so those routes know who is asking.
    def current_user(self, request: Request, credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer)):
        token = credentials.credentials if credentials else ""
        try:
            request.state.user = self.service.get_user_from_token(token)
        except KeyError as error:
            raise HTTPException(status_code=401, detail=error.args[0])
        return request.state.user

    # POST /auth/register -> 409 if the email already exists
    def register(self, data: RegisterRequest):
        try:
            return self.service.register(data.name, data.email, data.password)
        except ValueError as error:
            raise HTTPException(status_code=409, detail=str(error))

    # POST /auth/login -> 401 if email or password is wrong
    def login(self, data: LoginRequest):
        try:
            return self.service.login(data.email, data.password)
        except ValueError as error:
            raise HTTPException(status_code=401, detail=str(error))

    # POST /auth/logout -> the token stops working (204 even if it was already unknown)
    def logout(self, credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer)):
        if credentials:
            self.service.logout(credentials.credentials)

    # GET /auth/me -> the logged-in user, or 401
    def me(self, request: Request, credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer)):
        return self.current_user(request, credentials).to_private_dict()
