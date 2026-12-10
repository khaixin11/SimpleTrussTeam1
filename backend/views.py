from typing import List, Literal, Optional
from pydantic import BaseModel, Field

# Only these status values are accepted; anything else gets a 422
Status = Literal["Open", "In Progress", "Completed", "Closed"]

# The two roles: Admin = system super admin, Client = normal user
Role = Literal["Admin", "Client"]

# Actions recorded in the audit log
AuditAction = Literal["CREATED", "STATUS_CHANGED", "ASSIGNED", "CLOSED", "AI_TRIAGED", "DELETED"]


# A file sent along with a new ticket. The bytes travel as base64 text inside the JSON.
# The 7,000,000 character limit stops oversized uploads early; the exact 5 MB check happens in TicketService.
class AttachmentUpload(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    contentType: str = Field(default="application/octet-stream", max_length=100)
    data: str = Field(min_length=1, max_length=7_000_000)


# JSON the client sends to create a ticket
class TicketCreateRequest(BaseModel):
    title: str = Field(min_length=1)
    description: str = Field(min_length=1)
    category: str = Field(default="Others", min_length=1, max_length=60)  # picked on the create form
    assigneeId: Optional[str] = None  # only an Admin's choice is used
    attachment: Optional[AttachmentUpload] = None  # one optional file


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
    department: Optional[str] = None
    phone: Optional[str] = None
    jobTitle: Optional[str] = None
    bio: Optional[str] = None
    avatarUrl: Optional[str] = None


# JSON an Admin sends to change someone's role
class RoleUpdateRequest(BaseModel):
    role: Role


# JSON the client sends to register (everyone who registers starts as a Client)
class RegisterRequest(BaseModel):
    name: str = Field(min_length=1)
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=6)


# JSON the "Edit Profile" page sends. Only the fields that are sent change; an empty text clears an optional field.
class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    email: Optional[str] = Field(default=None, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    department: Optional[str] = Field(default=None, max_length=100)
    phone: Optional[str] = Field(default=None, max_length=40)
    jobTitle: Optional[str] = Field(default=None, max_length=100)
    bio: Optional[str] = Field(default=None, max_length=1000)
    avatarUrl: Optional[str] = Field(default=None, max_length=700_000)  # a small picture as a data URL (about 500 KB at most)


# JSON for changing your own password
class PasswordChangeRequest(BaseModel):
    currentPassword: str
    newPassword: str = Field(min_length=6)


# JSON the client sends to log in
class LoginRequest(BaseModel):
    email: str
    password: str


# JSON sent back after register / login: the token to keep, plus the user
class AuthView(BaseModel):
    token: str
    user: UserView


# JSON shape of a file on a ticket (the url is a temporary download link)
class AttachmentView(BaseModel):
    id: str
    name: str
    type: str
    size: int
    url: str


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
    attachments: List[AttachmentView] = []
    aiResult: Optional[AIResultView] = None
    createdAt: str


# JSON shape of an audit log entry
class AuditLogView(BaseModel):
    id: str
    ticketId: str
    ticketTitle: str
    action: AuditAction
    actorName: str
    actorRole: Literal["admin", "user"]
    details: str
    timestamp: str
