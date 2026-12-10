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
        try:
            response = client.models.generate_content(
                model=os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite"),
                contents=f"Title: {title}\nDescription: {description}",
                config=types.GenerateContentConfig(
                    system_instruction=PROMPT,
                    response_mime_type="application/json",
                ),
            )
        except errors.ClientError as e:  # 4xx = problem on our side
            if e.code == 429:
                raise AIUnavailable("free quota used up (429), try again later")
            if e.code in (400, 401, 403):
                raise AIUnavailable(f"API key or request rejected ({e.code})")
            raise AIUnavailable(f"Gemini client error {e.code}")
        except errors.ServerError as e:  # 5xx = problem on Google's side
            raise AIUnavailable(f"Gemini server error {e.code}")
        except Exception as e:  # no internet, timeout, ...
            raise AIUnavailable(f"cannot reach Gemini ({type(e).__name__})")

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