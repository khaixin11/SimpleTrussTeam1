from contextlib import asynccontextmanager
import logging
import os
from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from postgres_repository import PostgresRepository
from ai_service import AIService
from ticket_service import TicketService
from auth_service import AuthService
from auth_controller import AuthController
from controller import TicketController
from ai_controller import AIController

log = logging.getLogger(__name__)

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"), override=True)  # reads backend/.env (DATABASE_URL, ADMIN_EMAIL, GEMINI_API_KEY, ...)

database_url = os.environ.get("DATABASE_URL")
if not database_url:
    raise RuntimeError(
        "DATABASE_URL is required in backend/.env to connect to Supabase (Postgres)."
    )

repo = PostgresRepository(database_url)
print("Database: Supabase (Postgres)")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    # Close Postgres pool cleanly on shutdown / --reload so uvicorn never hangs on background pool threads
    repo.close()


app = FastAPI(title="AI Service Desk Mini System", lifespan=lifespan)

# Let any frontend (any origin) call this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception):
    log.exception("Unhandled server error: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected internal server error occurred. Please try again later."},
    )


# Wire the layers together: Supabase Postgres -> services -> controllers
auth_service = AuthService(repo)
print(auth_service.create_admin_if_missing(os.environ.get("ADMIN_EMAIL"), os.environ.get("ADMIN_PASSWORD")))
ticket_service = TicketService(repo, AIService())
auth_controller = AuthController(auth_service)
controller = TicketController(ticket_service, auth_controller.current_user)

app.include_router(controller.router)
app.include_router(auth_controller.router)
app.include_router(AIController().router)
