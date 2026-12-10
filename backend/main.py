from contextlib import asynccontextmanager
import os
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from repository import TicketRepository
from postgres_repository import PostgresRepository
from ai_service import AIService
from ticket_service import TicketService
from auth_service import AuthService
from auth_controller import AuthController
from controller import TicketController
from ai_controller import AIController

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))  # reads backend/.env if it exists (DATABASE_URL, ADMIN_EMAIL, ...)

# Supabase (Postgres) when DATABASE_URL is set, otherwise a local SQLite file so the app runs anywhere
database_url = os.environ.get("DATABASE_URL")
repo = PostgresRepository(database_url) if database_url else TicketRepository()
print("Database:", "Supabase (Postgres)" if database_url else "local SQLite file (set DATABASE_URL in backend/.env for Supabase)")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    # Close Postgres pool cleanly on shutdown / --reload so uvicorn never hangs on background pool threads
    if hasattr(repo, "close"):
        repo.close()


app = FastAPI(title="AI Service Desk Mini System", lifespan=lifespan)

# Let any frontend (any origin) call this API
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

# Wire the layers together: database -> services -> controllers
auth_service = AuthService(repo)
print(auth_service.create_admin_if_missing(os.environ.get("ADMIN_EMAIL"), os.environ.get("ADMIN_PASSWORD")))
ticket_service = TicketService(repo, AIService())
auth_controller = AuthController(auth_service)
controller = TicketController(ticket_service, auth_controller.current_user)

app.include_router(controller.router)
app.include_router(auth_controller.router)
app.include_router(AIController().router)
