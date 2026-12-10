from typing import Literal, Optional
from pydantic import BaseModel, Field

# Only these three status values are accepted; anything else gets a 422
Status = Literal["Open", "In Progress", "Completed"]

# The two roles: Admin = system super admin, Client = normal user
Role = Literal["Admin", "Client"]


# JSON the client sends to create a ticket
class TicketCreateRequest(BaseModel):
    title: str = Field(min_length=1)
    description: str = Field(min_length=1)
    category: str = Field(default="Others", min_length=1, max_length=60)  # picked on the create form
    assigneeId: Optional[str] = None  # only an Admin's choice is used


# JSON the client sends to update a ticket (both fields optional; "" = unassign)
class TicketUpdateRequest(BaseModel):
    status: Optional[Status] = None
    assigneeId: Optional[str] = None


# JSON shape of a user (email is filled in only for your own login / register / me replies)
class UserView(BaseModel):
    id: str
    name: str
    role: str
    email: Optional[str] = None


# JSON an Admin sends to change someone's role
class RoleUpdateRequest(BaseModel):
    role: Role


# JSON the client sends to register (everyone who registers starts as a Client)
class RegisterRequest(BaseModel):
    name: str = Field(min_length=1)
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=6)


# JSON the client sends to log in
class LoginRequest(BaseModel):
    email: str
    password: str


# JSON sent back after register / login: the token to keep, plus the user
class AuthView(BaseModel):
    token: str
    user: UserView


# JSON shape of the AI result
class AIResultView(BaseModel):
    category: str
    summary: str
    fallbackUsed: bool


# JSON shape of a ticket
class TicketView(BaseModel):
    id: str
    title: str
    description: str
    category: str = "Others"
    status: Status
    createdBy: Optional[UserView] = None
    assignee: Optional[UserView] = None
    aiResult: Optional[AIResultView] = None
    createdAt: str
