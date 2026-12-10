"""RAG help-article suggestion service for POST /ai/suggest ("look it up first, then answer").

1. CHUNKING  : cut each help article into small pieces (chunks)
2. KEYWORD   : find chunks that share the same words (BM25 scoring)
3. SEMANTIC  : find chunks with the same MEANING (Gemini embeddings + cosine similarity)
4. HYBRID    : combine both rankings (Reciprocal Rank Fusion)
5. GENERATE  : Gemini writes a suggested fix using ONLY the chunks we found

Fallbacks: semantic fails -> keyword only; Gemini answer fails -> show the best chunk as-is;
nothing relevant -> "No suggestion" (we never make things up).
"""
import logging
import math
import os
import re
from collections import Counter

# Use the same certificates Windows trusts (fixes SSL errors from antivirus / school Wi-Fi)
try:
    import truststore
    truststore.inject_into_ssl()
except ImportError:
    pass

try:
    from google import genai
    from google.genai import types
except ImportError:
    genai = None
    types = None

log = logging.getLogger(__name__)

TIMEOUT_SECONDS = 10
TOP_K = 3                 # how many chunks we give to Gemini
MIN_SIMILARITY = 0.60     # semantic score needed to count as "relevant" (0 = unrelated, 1 = same meaning)
MAX_CHUNK_CHARS = 400     # chunk size
GEMINI_FALLBACK_MODELS = ("gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-flash-lite")

# ---------------------------------------------------------------------------
# The knowledge base: our "open book". Add or edit articles here.
# ---------------------------------------------------------------------------
KNOWLEDGE_BASE = [
    {"id": "KB-1", "title": "VPN keeps disconnecting",
     "text": "If the company VPN disconnects often, first check your home Wi-Fi is stable by opening any website.\n\n"
             "Open the VPN app, sign out, then sign in again with your company email. "
             "If it still drops, restart your laptop and connect to the VPN before opening other apps.\n\n"
             "If the VPN shows error 809 or 812, your router may block VPN traffic. Try a phone hotspot and report the error code to IT."},
    {"id": "KB-2", "title": "Reset your password",
     "text": "Go to the login page and click 'Forgot password'. Enter your company email and follow the link we send you. The link expires after 30 minutes.\n\n"
             "A new password needs at least 10 characters, one number and one symbol. You cannot reuse your last 3 passwords.\n\n"
             "If your account is locked after 5 wrong tries, wait 15 minutes or ask IT to unlock it."},
    {"id": "KB-3", "title": "Printer not printing",
     "text": "Check the printer is switched on and shows no red light. Make sure you picked the right printer, for example 'Office-Floor2'.\n\n"
             "Open 'Printers & scanners' in Windows settings, select the printer and click 'Open print queue'. Cancel stuck jobs and print again.\n\n"
             "If the printer says paper jam, open the front tray and gently remove the paper. Never pull paper out from the back."},
    {"id": "KB-4", "title": "Laptop is slow or restarts by itself",
     "text": "Save your work and restart the laptop at least once a week. Close browser tabs you are not using.\n\n"
             "If the laptop restarts on its own, it may be installing Windows updates. Open Settings > Windows Update and let all updates finish.\n\n"
             "If it restarts many times a day or feels very hot, stop using it and create a ticket so IT can check the hardware."},
    {"id": "KB-5", "title": "Set up company email on your phone",
     "text": "Install the Outlook app from the App Store or Google Play. Open it and add your company email address.\n\n"
             "You will be asked to approve the sign-in with the Authenticator app. Approve it, then wait a few minutes for your inbox to load."},
    {"id": "KB-6", "title": "Request new software",
     "text": "You cannot install software yourself on company laptops. Create a ticket with the software name, version and why you need it.\n\n"
             "Free tools that are on the approved list are usually installed within 1 working day. Paid software needs your manager's approval first."},
    {"id": "KB-7", "title": "Office Wi-Fi not connecting",
     "text": "Connect to the network called 'Company-Staff', not 'Company-Guest'. Sign in with your company email and password.\n\n"
             "If it says 'cannot connect', click 'Forget this network' and connect again. Turn Wi-Fi off and on, or restart your laptop."},
    {"id": "KB-8", "title": "Get access to a shared folder or system",
     "text": "Access to shared folders and internal systems must be approved by the folder owner or your manager.\n\n"
             "Create a ticket that says which folder or system you need, what access you need (read or edit) and who approved it."},
]


# ---------------------------------------------------------------------------
# 1. CHUNKING
# ---------------------------------------------------------------------------
def chunk_article(article):
    """Split an article by paragraph; split long paragraphs by sentence."""
    chunks = []
    for paragraph in article["text"].split("\n\n"):
        paragraph = paragraph.strip()
        current = ""
        for sentence in re.split(r"(?<=[.!?])\s+", paragraph):
            if current and len(current) + len(sentence) > MAX_CHUNK_CHARS:
                chunks.append(current.strip())
                current = ""
            current += sentence + " "
        if current.strip():
            chunks.append(current.strip())
    return [{"articleId": article["id"], "title": article["title"], "text": c} for c in chunks]


CHUNKS = [chunk for article in KNOWLEDGE_BASE for chunk in chunk_article(article)]


# ---------------------------------------------------------------------------
# 2. KEYWORD SEARCH (BM25: the classic search-engine formula)
# ---------------------------------------------------------------------------
STOPWORDS = set("a an the is are am to of in on for and or my i it its me we you your our can cannot "
                "do does how what why when where with at by be this that not no from get got t s please help need".split())


def tokenize(text):
    return [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOPWORDS]


CHUNK_TOKENS = [tokenize(c["title"] + " " + c["text"]) for c in CHUNKS]
AVG_LEN = sum(len(t) for t in CHUNK_TOKENS) / len(CHUNK_TOKENS)
DOC_FREQ = Counter(word for tokens in CHUNK_TOKENS for word in set(tokens))


def keyword_scores(query, k1=1.5, b=0.75):
    """Higher score = more of the query's words, especially rare words."""
    words = tokenize(query)
    n = len(CHUNKS)
    scores = []
    for tokens in CHUNK_TOKENS:
        counts = Counter(tokens)
        score = 0.0
        for w in words:
            if w not in counts:
                continue
            idf = math.log(1 + (n - DOC_FREQ[w] + 0.5) / (DOC_FREQ[w] + 0.5))  # rare words count more
            tf = counts[w]
            score += idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * len(tokens) / AVG_LEN))
        scores.append(score)
    return scores


# ---------------------------------------------------------------------------
# 3. SEMANTIC SEARCH (embeddings = meaning turned into numbers)
# ---------------------------------------------------------------------------
_chunk_vectors = None  # we embed the chunks once, then remember them


def gemini_client():
    if genai is None or types is None:
        raise RuntimeError("google-genai package is not installed")
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("no GEMINI_API_KEY set")
    return genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=TIMEOUT_SECONDS * 1000))


def embed(texts, task_type):
    client = gemini_client()  # keep it in a variable, or Python closes it too early
    result = client.models.embed_content(
        model=os.environ.get("GEMINI_EMBED_MODEL", "gemini-embedding-001"),
        contents=texts,
        config=types.EmbedContentConfig(task_type=task_type),
    )
    return [e.values for e in result.embeddings]


def cosine(a, b):
    """1.0 = same direction (same meaning), 0 = unrelated."""
    dot = sum(x * y for x, y in zip(a, b))
    return dot / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)) or 1)


def semantic_scores(query):
    global _chunk_vectors
    if _chunk_vectors is None:
        _chunk_vectors = embed([c["title"] + ": " + c["text"] for c in CHUNKS], "RETRIEVAL_DOCUMENT")
    query_vector = embed([query], "RETRIEVAL_QUERY")[0]
    return [cosine(query_vector, v) for v in _chunk_vectors]


# ---------------------------------------------------------------------------
# 4. HYBRID SEARCH (Reciprocal Rank Fusion: being near the top of EITHER list helps)
# ---------------------------------------------------------------------------
def rank(scores, keep):
    order = sorted((i for i in range(len(scores)) if keep(scores[i])), key=lambda i: -scores[i])
    return {chunk_index: position for position, chunk_index in enumerate(order)}


def search(query):
    """Returns (top chunks, search mode used, fallback reason or None)."""
    kw = keyword_scores(query)
    kw_rank = rank(kw, keep=lambda s: s > 0)
    mode, reason, sem_rank = "hybrid", None, {}
    try:
        sem = semantic_scores(query)
        sem_rank = rank(sem, keep=lambda s: s >= MIN_SIMILARITY)
    except Exception as e:  # no key, no internet, quota, ... -> keyword only
        log.warning("Semantic search unavailable (%s), using keyword search only", e)
        mode, reason = "keyword", f"semantic search unavailable: {str(e)[:80]}"

    fused = Counter()
    for ranking in (kw_rank, sem_rank):
        for chunk_index, position in ranking.items():
            fused[chunk_index] += 1 / (60 + position)
    top = [CHUNKS[i] for i, _ in fused.most_common(TOP_K)]
    return top, mode, reason


# ---------------------------------------------------------------------------
# 5. GENERATE + the function the rest of the app calls
# ---------------------------------------------------------------------------
PROMPT = (
    "You are an IT help desk assistant. Using ONLY the help articles below, "
    "give the user 2-4 short steps to try. Mention the article ID you used, e.g. (KB-1). "
    "If the articles do not answer the problem, reply exactly: NO_ANSWER"
)


def _candidate_models():
    configured = (os.environ.get("GEMINI_MODEL") or "").strip()
    models = []
    if configured:
        models.append(configured)
    for model in GEMINI_FALLBACK_MODELS:
        if model not in models:
            models.append(model)
    return models


def suggest_solution(title, description):
    question = f"{title}\n{description}".strip()
    chunks, mode, reason = search(question)
    sources = []  # one entry per article, so the same article is not listed twice
    for c in chunks:
        if c["articleId"] not in [s["articleId"] for s in sources]:
            sources.append({"articleId": c["articleId"], "title": c["title"], "snippet": c["text"][:150]})

    if not chunks:
        return {"suggestion": None, "sources": [], "searchMode": mode,
                "answerSource": "none", "fallbackReason": reason or "no matching help article"}

    context = "\n\n".join(f"[{c['articleId']}] {c['title']}: {c['text']}" for c in chunks)
    last_error = None
    try:
        client = gemini_client()
        answer = ""
        for model_name in _candidate_models():
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=f"Help articles:\n{context}\n\nUser problem:\n{question}",
                    config=types.GenerateContentConfig(system_instruction=PROMPT),
                )
                answer = (response.text or "").strip()
                if answer:
                    break
            except Exception as model_err:
                last_error = model_err
                log.warning("Suggest model %s failed (%s); trying fallback", model_name, model_err)

        if not answer:
            raise last_error or ValueError("empty answer")
        if "NO_ANSWER" in answer:
            return {"suggestion": None, "sources": sources, "searchMode": mode,
                    "answerSource": "none", "fallbackReason": "articles found but none answer this problem"}
        return {"suggestion": answer, "sources": sources, "searchMode": mode,
                "answerSource": "gemini", "fallbackReason": reason}
    except Exception as e:  # Gemini failed -> show the best chunk as it is
        log.warning("Gemini answer unavailable (%s), showing top article", e)
        best = chunks[0]
        return {"suggestion": f"{best['text']} (from {best['articleId']}: {best['title']})",
                "sources": sources, "searchMode": mode, "answerSource": "retrieval",
                "fallbackReason": f"AI answer unavailable: {str(e)[:80]}"}
