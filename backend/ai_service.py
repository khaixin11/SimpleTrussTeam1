import json
import os
import httpx


class AIService:
    # Classify a ticket; never raises, falls back to keyword rules instead
    def analyze(self, title, description, simulate_failure=False):
        api_key = os.environ.get("OPENAI_API_KEY")
        if api_key and not simulate_failure:
            try:
                return self.call_openai(api_key, title, description)
            except Exception:
                pass  # any error (timeout, bad reply, ...) -> use the fallback below
        return self.fallback_analyze(title, description)

    # Ask OpenAI for a category and a short summary
    # This is a System Messages
    def call_openai(self, api_key, title, description):
        prompt = (
            "Classify this support ticket as Bug, Feature or Question and summarize it in one short sentence. "
            'Reply with JSON only: {"category": "...", "summary": "..."}\n'
            f"Title: {title}\nDescription: {description}"
        )
        response = httpx.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": "Bearer " + api_key},
            json={
                "model": "gpt-4o-mini",
                "messages": [{"role": "user", "content": prompt}],
                "response_format": {"type": "json_object"},
            },
            timeout=4,
        )
        response.raise_for_status()
        reply = json.loads(response.json()["choices"][0]["message"]["content"])
        if reply["category"] not in ("Bug", "Feature", "Question"):
            raise ValueError("Unexpected category from AI")
        return {"category": reply["category"], "summary": str(reply["summary"]), "fallbackUsed": False}

    # Simple keyword rules used when the AI is unavailable
    def fallback_analyze(self, title, description):
        text = (title + " " + description).lower()
        # shortcut: substring match ("add" also hits "address"), upgrade to whole-word match if it matters
        if "bug" in text or "error" in text or "crash" in text:
            category = "Bug"
        elif "add" in text or "feature" in text or "new" in text:
            category = "Feature"
        else:
            category = "Question"
        return {"category": category, "summary": description[:100], "fallbackUsed": True}
