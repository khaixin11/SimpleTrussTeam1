import json
import logging
import os
import re

# Use the same security certificates Windows trusts (fixes SSL errors from antivirus / school Wi-Fi)
try:
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass

try:
    from google import genai
    from google.genai import errors, types
except ImportError:
    genai = None
    errors = None
    types = None

log = logging.getLogger(__name__)

CATEGORIES = ("Bug", "Feature", "Question")
TIMEOUT_SECONDS = 10
GEMINI_FALLBACK_MODELS = ("gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-flash-lite")

# Words that hint at each category (whole-word match, so "add" does not hit "address")
KEYWORDS = {
    "Bug": [
        "bug", "error", "crash", "crashes", "broken", "not working", "doesn't work",
        "does not work", "fail", "fails", "failed", "exception", "500", "502", "404",
        "freeze", "stuck", "wrong", "issue", "cannot", "can't", "unable", "blank",
        "restart", "slow", "on its own",
    ],
    "Feature": [
        "feature", "add", "would like", "please add", "request", "suggest",
        "improve", "improvement", "new", "support for", "enhancement", "wish",
        "could you add", "it would be nice", "option to", "allow", "can we have",
    ],
    "Question": [
        "how", "what", "why", "when", "where", "which", "who", "can i",
        "is it possible", "how do i", "how to", "question", "?",
    ],
}

PROMPT = (
    "You classify IT service desk tickets.\n"
    "Bug = something is broken or behaves wrongly.\n"
    "Feature = a request for something new or an improvement.\n"
    "Question = the user is asking how to do something or wants information.\n"
    'Reply with JSON only: {"category": "Bug" | "Feature" | "Question", "summary": "<one short sentence>"}\n'
)


class AIUnavailable(Exception):
    """Any reason we could not get a good answer from the AI."""


class AIService:
    # Classify a ticket; never raises, falls back to keyword rules instead.
    # Returns {"category", "summary", "fallbackUsed", "source", "fallbackReason"}
    def analyze(self, title, description, simulate_failure=False):
        if simulate_failure:
            return self.fallback_analyze(title, description, "simulated AI failure")
        try:
            return self.call_gemini(title, description)
        except AIUnavailable as e:
            log.warning("Gemini unavailable (%s), using keyword rules", e)
            return self.fallback_analyze(title, description, str(e))
        except Exception as e:  # safety net: the ticket must still be created
            log.exception("Unexpected AI error")
            return self.fallback_analyze(title, description, f"unexpected error: {type(e).__name__}")

    # Ask Google Gemini for a category and a short summary
    def call_gemini(self, title, description):
        if genai is None:
            raise AIUnavailable("google-genai package not installed")
        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key:
            raise AIUnavailable("no GEMINI_API_KEY set")

        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=TIMEOUT_SECONDS * 1000),  # give up after 10 s
        )
        preferred_model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
        models_to_try = [preferred_model] + [m for m in GEMINI_FALLBACK_MODELS if m != preferred_model]
        response = None
        last_error = None
        for model_name in models_to_try:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=f"Title: {title}\nDescription: {description}",
                    config=types.GenerateContentConfig(
                        system_instruction=PROMPT,
                        response_mime_type="application/json",
                    ),
                )
                break
            except errors.ClientError as e:  # 4xx = problem on our side
                if e.code == 404:
                    last_error = AIUnavailable(f"model {model_name} not found (404)")
                    continue
                if e.code == 429:
                    raise AIUnavailable("free quota used up (429), try again later")
                if e.code in (400, 401, 403):
                    raise AIUnavailable(f"API key or request rejected ({e.code})")
                raise AIUnavailable(f"Gemini client error {e.code}")
            except errors.ServerError as e:  # 5xx = problem on Google's side
                raise AIUnavailable(f"Gemini server error {e.code}")
            except Exception as e:  # no internet, timeout, ...
                raise AIUnavailable(f"cannot reach Gemini ({type(e).__name__})")
        if response is None:
            raise last_error or AIUnavailable("no compatible Gemini model available")

        # Never trust the AI blindly: check the reply before using it
        try:
            reply = json.loads(response.text or "")
            category = str(reply["category"]).strip().capitalize()
            summary = str(reply.get("summary", "")).strip() or description[:100]
        except (ValueError, KeyError, TypeError, AttributeError):
            raise AIUnavailable(f"unexpected AI answer: {(response.text or '')[:40]!r}")
        if category not in CATEGORIES:
            raise AIUnavailable(f"unexpected AI category: {category[:20]!r}")

        return {"category": category, "summary": summary, "fallbackUsed": False,
                "source": "gemini", "fallbackReason": None}

    # Keyword rules used when the AI is unavailable: the category with the most hits wins
    def fallback_analyze(self, title, description, reason=None):
        text = (title + " " + description).lower()
        scores = {cat: sum(self.count(text, w) for w in words) for cat, words in KEYWORDS.items()}
        best = max(scores, key=scores.get)
        category = best if scores[best] > 0 else "Question"
        return {"category": category, "summary": description[:100], "fallbackUsed": True,
                "source": "rules", "fallbackReason": reason}

    @staticmethod
    def count(text, phrase):
        if phrase == "?":
            return text.count("?")
        return len(re.findall(r"\b" + re.escape(phrase) + r"\b", text))

    # Grounded RAG chat using Gemini when GEMINI_API_KEY is set, with clean chunk-based fallback otherwise
    def chat(self, message, history, retrieved_chunks, user):
        context_lines = []
        for idx, chunk in enumerate(retrieved_chunks, start=1):
            tag = f"Ticket #{chunk['sourceId']}" if chunk["sourceType"] == "ticket" else chunk["title"]
            context_lines.append(f"[{idx}] {tag} (chunk {chunk['chunkIndex']}): {chunk['snippet']}")
        context_block = "\n".join(context_lines) if context_lines else "No matching tickets or knowledge chunks found."

        api_key = os.environ.get("GEMINI_API_KEY")
        if api_key and genai is not None:
            try:
                reply = self._call_gemini_chat(api_key, message, history, context_block, user)
                return {"reply": reply, "aiSource": "gemini", "fallbackReason": None}
            except AIUnavailable as exc:
                log.warning("Gemini chat unavailable (%s), using RAG summary fallback", exc)
                reason = str(exc)
            except Exception as exc:
                log.exception("Unexpected Gemini chat error")
                reason = f"unexpected error: {type(exc).__name__}"
        else:
            reason = "no GEMINI_API_KEY set" if not api_key else "google-genai package not installed"

        return {
            "reply": self._fallback_chat_reply(message, retrieved_chunks, user),
            "aiSource": "rag-fallback",
            "fallbackReason": reason,
        }

    def _call_gemini_chat(self, api_key, message, history, context_block, user):
        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=15 * 1000),
        )
        role_name = "Admin" if user.is_admin() else "Client (normal user)"
        rbac_rule = (
            "As an Admin, you may summarize any retrieved system tickets."
            if user.is_admin()
            else (
                "STRICT RBAC RULE: This user is a Client, NOT an Admin. "
                "They may ONLY know about tickets they submitted themselves or tickets assigned to them, plus general IT troubleshooting steps. "
                "If they ask about the Admin ticket list, all system tickets, system-wide audit logs, or any other user's tickets, "
                "politely refuse and state that Role-Based Access Control restricts access to their own submitted or assigned tickets."
            )
        )
        system_prompt = (
            "You are the AI Service Desk Assistant for SimpleTruss.\n"
            f"Current signed-in user: {user.name} (Role: {role_name}).\n"
            f"{rbac_rule}\n"
            "Formatting & quality rules:\n"
            "- Give a direct, concise, natural answer tailored strictly to the user's question.\n"
            "- NEVER repeat the same sentence, chunk, or unrelated topics.\n"
            "- Only mention retrieved context chunks that directly answer the user's question; ignore unrelated chunks.\n"
            "- Cite Ticket IDs (e.g. Ticket #5) when discussing specific tickets.\n\n"
            f"Retrieved Context:\n{context_block}"
        )
        transcript = []
        for turn in (history or [])[-6:]:
            role_label = "User" if turn.get("role") == "user" else "Assistant"
            transcript.append(f"{role_label}: {turn.get('content', '')}")
        transcript.append(f"User: {message}")
        prompt_text = "\n".join(transcript)

        preferred_model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
        models_to_try = [preferred_model] + [m for m in GEMINI_FALLBACK_MODELS if m != preferred_model]
        last_error = None
        for model_name in models_to_try:
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt_text,
                    config=types.GenerateContentConfig(system_instruction=system_prompt),
                )
                text = (response.text or "").strip()
                if text:
                    return text
                raise AIUnavailable("empty Gemini response")
            except errors.ClientError as e:
                if e.code == 404:
                    last_error = AIUnavailable(f"model {model_name} not found (404)")
                    continue
                if e.code == 429:
                    raise AIUnavailable("free quota used up (429)")
                raise AIUnavailable(f"Gemini client error {e.code}")
            except errors.ServerError as e:
                raise AIUnavailable(f"Gemini server error {e.code}")
            except AIUnavailable:
                raise
            except Exception as e:
                raise AIUnavailable(f"cannot reach Gemini ({type(e).__name__})")
        raise last_error or AIUnavailable("no compatible Gemini model available")

    def _fallback_chat_reply(self, message, retrieved_chunks, user):
        if not retrieved_chunks:
            return (
                f"Hi {user.name}, I couldn't find any matching tickets or IT guides for \"{message}\". "
                "Please describe your issue in more detail or submit a new support ticket so our team can assist you."
            )
        lines = []
        for chunk in retrieved_chunks[:3]:
            lines.append(f"• {chunk['title']}: {chunk['snippet']}")
        return "Here is the most relevant information found:\n\n" + "\n\n".join(lines)