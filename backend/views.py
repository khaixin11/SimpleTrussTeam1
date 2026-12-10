import re
from typing import List, Literal, Optional
from pydantic import BaseModel, Field, field_validator

EMAIL_LOCAL_PATTERN = re.compile(r"^[a-z0-9]+$")
EMAIL_DOMAIN_PATTERN = re.compile(r"^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$")


def validate_full_name(value: str) -> str:
    trimmed = value.strip()
    if not trimmed:
        raise ValueError("Full name is required.")
    if any(ch.isdigit() for ch in trimmed):
        raise ValueError("Full name cannot contain numbers.")
    if not any(ch.isalpha() for ch in trimmed):
        raise ValueError("Full name must contain letters.")
    if not all(ch.isalpha() or ch in (" ", "-", "'") for ch in trimmed):
        raise ValueError("Full name can only contain letters, spaces, hyphens, or apostrophes.")
    return trimmed


def validate_registration_email(value: str) -> str:
    trimmed = value.strip()
    if not trimmed:
        raise ValueError("Email is required.")
    if any(ch.isspace() for ch in trimmed):
        raise ValueError("Email cannot contain spaces.")
    if any(ch.isupper() for ch in trimmed):
        raise ValueError("Email must contain only lowercase characters.")
    if trimmed.count("@") != 1:
        raise ValueError("Please enter a valid email address.")
    local, domain = trimmed.split("@", 1)
    if not local or not EMAIL_LOCAL_PATTERN.fullmatch(local):
        raise ValueError("Email cannot contain special characters (such as '.') before '@'.")
    if not EMAIL_DOMAIN_PATTERN.fullmatch(domain):
        raise ValueError("Please enter a valid lowercase email domain (e.g. user@example.com).")
    return trimmed


def validate_strong_password(value: str) -> str:
    missing = []
    if len(value) < 8:
        missing.append("at least 8 characters")
    if not any(ch.isupper() for ch in value):
        missing.append("an uppercase letter (A-Z)")
    if not any(ch.islower() for ch in value):
        missing.append("a lowercase letter (a-z)")
    if not any(ch.isdigit() for ch in value):
        missing.append("a number (0-9)")
    if not re.search(r"[^A-Za-z0-9\s]", value):
        missing.append("a special character (e.g. !@#$%^&*)")
    if missing:
        raise ValueError("Password must include " + ", ".join(missing) + ".")
    return value

# Only these status values are accepted; anything else gets a 422
Status = Literal["Open", "In Progress", "Completed", "Closed"]

# The two roles: Admin = system super admin, Client = normal user
Role = Literal["Admin", "Client"]

# Actions recorded in the audit log
AuditAction = Literal["CREATED", "STATUS_CHANGED", "ASSIGNED", "CLOSED", "AI_TRIAGED", "DELETED", "REPLIED"]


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
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("name")
    @classmethod
    def check_name(cls, value: str) -> str:
        return validate_full_name(value)

    @field_validator("email")
    @classmethod
    def check_email(cls, value: str) -> str:
        return validate_registration_email(value)

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        return validate_strong_password(value)


# JSON the "Edit Profile" page sends. Only the fields that are sent change; an empty text clears an optional field.
class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    email: Optional[str] = Field(default=None, max_length=254)
    department: Optional[str] = Field(default=None, max_length=100)
    phone: Optional[str] = Field(default=None, max_length=40)
    jobTitle: Optional[str] = Field(default=None, max_length=100)
    bio: Optional[str] = Field(default=None, max_length=1000)
    avatarUrl: Optional[str] = Field(default=None, max_length=700_000)  # a small picture as a data URL (about 500 KB at most)

    @field_validator("name")
    @classmethod
    def check_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return validate_full_name(value)


# JSON for changing your own password
class PasswordChangeRequest(BaseModel):
    currentPassword: str
    newPassword: str = Field(min_length=1, max_length=128)

    @field_validator("newPassword")
    @classmethod
    def check_new_password(cls, value: str) -> str:
        return validate_strong_password(value)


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
    source: Optional[str] = None
    fallbackReason: Optional[str] = None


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


# JSON the client sends to post a reply on a ticket
class TicketReplyCreateRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)


# JSON shape of a reply on a ticket
class TicketReplyView(BaseModel):
    id: str
    ticketId: str
    authorId: Optional[str] = None
    authorName: str
    authorRole: Literal["admin", "user"]
    message: str
    createdAt: str


SearchMode = Literal["hybrid"]


class ChatHistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class AIChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: List[ChatHistoryItem] = []
    searchMode: SearchMode = "hybrid"


class RAGChunkView(BaseModel):
    chunkId: str
    sourceType: Literal["ticket", "knowledge"]
    sourceId: str
    title: str
    category: str
    chunkIndex: int
    snippet: str
    score: float
    keywordScore: float
    semanticScore: float


class AIChatResponse(BaseModel):
    reply: str
    sources: List[RAGChunkView]
    searchMode: SearchMode
    aiSource: Literal["gemini", "rag-fallback", "rbac-guardrail"]
    embeddingMode: Literal["gemini", "local-semantic", "none"]
    chunkCount: int
    guardrailTriggered: bool = False
    fallbackReason: Optional[str] = None


class AISearchResponse(BaseModel):
    query: str
    searchMode: SearchMode
    embeddingMode: Literal["gemini", "local-semantic"]
    chunkCount: int
    results: List[RAGChunkView]
