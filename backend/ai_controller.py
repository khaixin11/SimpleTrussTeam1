from typing import Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from rag_service import suggest_solution


class SuggestRequest(BaseModel):
    title: Optional[str] = ""
    description: str


class AIController:
    def __init__(self):
        self.router = APIRouter()
        self.router.add_api_route("/ai/suggest", self.suggest, methods=["POST"])

    # POST /ai/suggest {"title": "...", "description": "..."} -> suggested fix + the help articles it used
    def suggest(self, data: SuggestRequest):
        text = (data.title or "").strip() + (data.description or "").strip()
        if not text:
            raise HTTPException(status_code=400, detail="Field 'description' is required and cannot be empty.")
        if len(text) > 5000:
            raise HTTPException(status_code=400, detail="Text is too long (max 5000 characters).")
        return suggest_solution(data.title or "", data.description)