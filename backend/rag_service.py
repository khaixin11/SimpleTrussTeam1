import hashlib
import logging
import math
import os
import re
from collections import Counter

try:
    from google import genai
except ImportError:
    genai = None

log = logging.getLogger(__name__)

CHUNK_SIZE = 340
CHUNK_OVERLAP_WORDS = 8
LOCAL_VECTOR_DIM = 256
EMBEDDING_MODELS = ("gemini-embedding-001", "text-embedding-004")

STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "do", "for", "from",
    "has", "have", "i", "in", "is", "it", "me", "my", "of", "on", "or",
    "our", "so", "that", "the", "this", "to", "was", "we", "with", "you",
    "what", "can", "how", "show", "get", "list", "check", "current", "showing",
}

SEMANTIC_SYNONYMS = {
    "vpn": ["network", "wifi", "tunnel", "wireguard", "connection", "disconnect", "remote"],
    "wifi": ["network", "wireless", "internet", "vpn", "connection", "dns"],
    "network": ["wifi", "vpn", "internet", "connection", "connectivity", "dns"],
    "login": ["signin", "sign", "password", "auth", "account", "access", "locked"],
    "password": ["login", "reset", "auth", "credentials", "security", "account"],
    "crash": ["bug", "error", "freeze", "broken", "fail", "exception", "issue"],
    "error": ["bug", "crash", "fail", "broken", "issue", "500", "502", "404"],
    "laptop": ["hardware", "device", "battery", "monitor", "keyboard", "computer"],
    "hardware": ["laptop", "device", "monitor", "printer", "battery", "dock"],
    "status": ["open", "progress", "completed", "closed", "workflow", "transition"],
    "assign": ["assignee", "assigned", "task", "delegate", "reply", "owner"],
    "reply": ["comment", "message", "respond", "conversation", "update"],
    "feature": ["enhancement", "request", "add", "new", "improvement"],
}

DEFAULT_KNOWLEDGE_DOCS = [
    {
        "doc_id": "kb-network-vpn",
        "title": "Network, Wi-Fi & Corporate VPN Troubleshooting",
        "category": "Network & Wi-Fi",
        "content": (
            "If your corporate VPN or WireGuard tunnel disconnects repeatedly, first verify your local Wi-Fi signal "
            "and restart the VPN client. Flush your DNS cache or switch between office Wi-Fi and a mobile hotspot to isolate ISP issues. "
            "For persistent 15-minute drops after an OS update, attach diagnostic logs when opening a Network & Wi-Fi ticket so IT Operations can inspect tunnel keepalives."
        ),
    },
    {
        "doc_id": "kb-accounts-login",
        "title": "Account Sign-In, Passwords & Access Requests",
        "category": "Software & Accounts",
        "content": (
            "New accounts require a full name without numbers, a strictly lowercase email with no special characters such as '.' before '@', "
            "and a strong password of at least 8 characters containing uppercase, lowercase, numbers, and a special character. "
            "If you cannot log in, verify your email spelling or use Forgot Password. Logged-in users can update their password and profile details under Edit Profile."
        ),
    },
    {
        "doc_id": "kb-ticket-workflow",
        "title": "Ticket Lifecycle, Status Transitions & Assignments",
        "category": "Others",
        "content": (
            "Every newly submitted ticket starts in Open status and is automatically triaged by AI into Bug, Feature, or Question. "
            "Allowed transitions are Open to In Progress or Closed, and In Progress to Completed, Open, or Closed, while Completed and Closed are final. "
            "Admins can assign a ticket to another team member, never to the ticket's own submitter. Assigned users receive a popup notification and can reply, update status, or close the ticket."
        ),
    },
    {
        "doc_id": "kb-hardware-devices",
        "title": "Hardware, Laptop Battery & Peripheral Support",
        "category": "Hardware & Devices",
        "content": (
            "For physical hardware issues such as swelling laptop batteries, faulty monitors, docking stations, or printers, "
            "power off affected battery devices immediately and place them in a safe location. Submit a Hardware & Devices ticket "
            "with your device asset tag or a photo attachment up to 5 MB so Infrastructure can arrange a replacement loaner."
        ),
    },
    {
        "doc_id": "kb-bugs-features",
        "title": "Reporting Application Bugs & Requesting New Features",
        "category": "Bug Report",
        "content": (
            "When reporting an application crash, 500 or 502 gateway error, or unexpected UI issue, include exact reproduction steps, "
            "error messages, and screenshots in a Bug Report ticket. For new capabilities or workflow improvements, submit a Feature Request "
            "ticket describing the desired outcome. All ticket updates and replies are recorded automatically in the Audit Log."
        ),
    },
]


def chunk_text(
    text: str,
    chunk_size: int = CHUNK_SIZE,
    overlap_words: int = CHUNK_OVERLAP_WORDS,
) -> list[str]:
    """Split text into sentence- and whole-word-aligned overlapping chunks (never cuts mid-word)."""
    cleaned = re.sub(r"\s+", " ", (text or "").strip())
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [cleaned]

    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if s.strip()]
    chunks: list[str] = []
    current_sentences: list[str] = []

    for sentence in sentences:
        # Very long single sentence: split cleanly on whole-word boundaries with word overlap
        if len(sentence) > chunk_size:
            if current_sentences:
                chunks.append(" ".join(current_sentences))
                current_sentences = []
            words = sentence.split(" ")
            start = 0
            while start < len(words):
                buf: list[str] = []
                idx = start
                while idx < len(words):
                    cand = (" ".join(buf + [words[idx]])).strip()
                    if buf and len(cand) > chunk_size:
                        break
                    buf.append(words[idx])
                    idx += 1
                chunks.append(" ".join(buf))
                if idx >= len(words):
                    break
                start = max(start + 1, idx - overlap_words)
            continue

        candidate = " ".join(current_sentences + [sentence])
        if len(candidate) <= chunk_size:
            current_sentences.append(sentence)
        else:
            if current_sentences:
                prev_chunk = " ".join(current_sentences)
                chunks.append(prev_chunk)
                # Carry over the last complete sentence as overlap only when it fits cleanly as a full sentence
                carry = (
                    current_sentences[-1]
                    if len(current_sentences) >= 2 and len(current_sentences[-1]) <= 140
                    else ""
                )
                if carry and len(f"{carry} {sentence}") <= chunk_size:
                    current_sentences = [carry, sentence]
                else:
                    current_sentences = [sentence]
            else:
                current_sentences = [sentence]

    if current_sentences:
        chunks.append(" ".join(current_sentences))

    return chunks


def tokenize(text: str) -> list[str]:
    return [
        tok
        for tok in re.findall(r"[a-z0-9]+", (text or "").lower())
        if len(tok) > 1 and tok not in STOP_WORDS
    ]


def local_semantic_embed(text: str, dim: int = LOCAL_VECTOR_DIM) -> list[float]:
    vec = [0.0] * dim
    tokens = tokenize(text)
    expanded: list[tuple[str, float]] = []
    for tok in tokens:
        expanded.append((f"w:{tok}", 2.0))
        for syn in SEMANTIC_SYNONYMS.get(tok, ()):
            expanded.append((f"w:{syn}", 0.9))
        if len(tok) >= 3:
            for i in range(len(tok) - 2):
                expanded.append((f"g:{tok[i:i+3]}", 0.5))

    for feat, weight in expanded:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        idx = int.from_bytes(digest[:4], "little") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign * weight

    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [v / norm for v in vec]
    return vec


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return max(0.0, dot / (norm_a * norm_b))


class RAGService:
    """Hybrid RAG engine combining whole-word chunking, BM25 keyword search, and semantic vector search."""

    def __init__(self, repo):
        self.repo = repo
        self._embed_cache: dict[str, list[float]] = {}
        self.ensure_clean_knowledge_base()

    def ensure_clean_knowledge_base(self):
        existing = self.repo.get_knowledge_chunks()
        # Re-seed if empty OR if any legacy chunk had a mid-word character slice (starts lowercase)
        needs_reseed = len(existing) == 0 or any(
            row["content"] and row["content"][0].islower() for row in existing
        )
        if not needs_reseed:
            return
        if existing:
            self.repo.clear_knowledge_chunks()
        for doc in DEFAULT_KNOWLEDGE_DOCS:
            for idx, content in enumerate(chunk_text(doc["content"])):
                self.repo.save_knowledge_chunk(
                    doc_id=doc["doc_id"],
                    title=doc["title"],
                    category=doc["category"],
                    chunk_index=idx,
                    content=content,
                    embedding=None,
                )

    def _gemini_embed_batch(self, texts: list[str]) -> list[list[float]] | None:
        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key or genai is None or not texts:
            return None

        client = genai.Client(api_key=api_key)
        preferred = os.environ.get("GEMINI_EMBEDDING_MODEL")
        models_to_try = ([preferred] if preferred else []) + [
            m for m in EMBEDDING_MODELS if m != preferred
        ]

        for model_name in models_to_try:
            try:
                res = client.models.embed_content(model=model_name, contents=texts)
                vectors = [
                    list(e.values)
                    for e in (res.embeddings or [])
                    if getattr(e, "values", None)
                ]
                if len(vectors) == len(texts):
                    return vectors
            except Exception as exc:
                log.warning(
                    "Gemini embedding failed on %s (%s), trying fallback",
                    model_name,
                    type(exc).__name__,
                )
        return None

    def embed_texts(self, texts: list[str]) -> tuple[list[list[float]], str]:
        api_key = os.environ.get("GEMINI_API_KEY")
        if api_key and genai is not None:
            missing_idx = [i for i, t in enumerate(texts) if t not in self._embed_cache]
            if missing_idx:
                missing_texts = [texts[i] for i in missing_idx]
                batch_vecs = self._gemini_embed_batch(missing_texts)
                if batch_vecs is not None:
                    for idx, vec in zip(missing_idx, batch_vecs):
                        self._embed_cache[texts[idx]] = vec
                else:
                    return [local_semantic_embed(t) for t in texts], "local-semantic"
            return [self._embed_cache[t] for t in texts], "gemini"

        return [local_semantic_embed(t) for t in texts], "local-semantic"

    def build_corpus_chunks(self, tickets) -> list[dict]:
        corpus: list[dict] = []

        for row in self.repo.get_knowledge_chunks():
            corpus.append(
                {
                    "chunkId": f"kb:{row['doc_id']}#{row['chunk_index']}",
                    "sourceType": "knowledge",
                    "sourceId": row["doc_id"],
                    "title": row["title"],
                    "category": row["category"],
                    "chunkIndex": row["chunk_index"],
                    "content": row["content"],
                    "searchText": f"{row['title']} ({row['category']}): {row['content']}",
                }
            )

        for ticket in tickets:
            assignee_name = ticket.assignee.name if ticket.assignee else "Unassigned"
            creator_name = ticket.creator.name if ticket.creator else "Unknown"
            ai_cat = (
                ticket.ai_result.get("category", "Unclassified")
                if isinstance(ticket.ai_result, dict)
                else str(ticket.ai_result)
            )
            replies = self.repo.get_replies(ticket.id)
            reply_summary = (
                " Latest replies: "
                + " | ".join(f"{r.author_name}: {r.message}" for r in replies[-3:])
                if replies
                else ""
            )
            clean_doc = (
                f"Status: {ticket.status} | Category: {ticket.category} | AI Triage: {ai_cat} | "
                f"Submitted by: {creator_name} | Assignee: {assignee_name}. "
                f"Description: {ticket.description}.{reply_summary}"
            ).strip()

            for idx, piece in enumerate(chunk_text(clean_doc)):
                corpus.append(
                    {
                        "chunkId": f"ticket:{ticket.id}#{idx}",
                        "sourceType": "ticket",
                        "sourceId": str(ticket.id),
                        "title": f"Ticket #{ticket.id} — {ticket.title}",
                        "category": ticket.category,
                        "chunkIndex": idx,
                        "content": piece,
                        "searchText": f"Ticket #{ticket.id} {ticket.title} {piece}",
                    }
                )

        return corpus

    def bm25_scores(self, query: str, corpus: list[dict]) -> list[float]:
        query_tokens = tokenize(query)
        if not query_tokens or not corpus:
            return [0.0] * len(corpus)

        doc_tokens = [tokenize(item["searchText"]) for item in corpus]
        n_docs = len(corpus)
        avg_len = sum(len(t) for t in doc_tokens) / max(1, n_docs)
        df = Counter()
        for toks in doc_tokens:
            for tok in set(toks):
                df[tok] += 1

        k1, b = 1.5, 0.75
        raw_scores: list[float] = []
        lowered_query = query.strip().lower()

        for item, toks in zip(corpus, doc_tokens):
            tf = Counter(toks)
            doc_len = len(toks) or 1
            score = 0.0
            for q in query_tokens:
                freq = tf.get(q, 0)
                if freq == 0:
                    continue
                idf = math.log(1.0 + (n_docs - df[q] + 0.5) / (df[q] + 0.5))
                score += idf * (freq * (k1 + 1.0)) / (
                    freq + k1 * (1.0 - b + b * (doc_len / max(1.0, avg_len)))
                )
            if len(lowered_query) >= 4 and lowered_query in item["searchText"].lower():
                score += 1.5
            raw_scores.append(score)

        max_score = max(raw_scores) if raw_scores else 0.0
        if max_score <= 0:
            return [0.0] * len(corpus)
        return [round(s / max_score, 4) for s in raw_scores]

    def search(self, query: str, tickets, top_k: int = 4) -> dict:
        corpus = self.build_corpus_chunks(tickets)
        if not corpus:
            return {
                "results": [],
                "embeddingMode": "local-semantic",
                "chunkCount": 0,
                "searchMode": "hybrid",
            }

        lowered = query.lower()
        is_my_tickets_query = bool(
            re.search(
                r"\b(my\s+(open\s+|assigned\s+|submitted\s+)?tickets?|tickets?\s+assigned\s+to\s+me|open\s+tickets?)\b",
                lowered,
            )
        )

        kw_scores = self.bm25_scores(query, corpus)
        texts_to_embed = [query] + [item["searchText"] for item in corpus]
        vectors, embedding_mode = self.embed_texts(texts_to_embed)
        query_vec = vectors[0]
        doc_vecs = vectors[1:]
        sem_scores = [round(cosine_similarity(query_vec, dv), 4) for dv in doc_vecs]

        scored = []
        for item, kw, sem in zip(corpus, kw_scores, sem_scores):
            combined = round(0.6 * sem + 0.4 * kw, 4)

            if is_my_tickets_query and item["sourceType"] == "ticket":
                if "open" not in lowered or "Status: Open" in item["content"]:
                    combined = round(min(1.0, combined + 0.35), 4)

            scored.append(
                {
                    "chunkId": item["chunkId"],
                    "sourceType": item["sourceType"],
                    "sourceId": item["sourceId"],
                    "title": item["title"],
                    "category": item["category"],
                    "chunkIndex": item["chunkIndex"],
                    "snippet": item["content"],
                    "score": round(combined, 4),
                    "keywordScore": round(kw, 4),
                    "semanticScore": round(sem, 4),
                }
            )

        scored.sort(key=lambda r: r["score"], reverse=True)

        # Deduplicate by (sourceType, sourceId) so the same article or ticket never repeats twice!
        min_sem = 0.48 if embedding_mode == "gemini" else 0.18
        unique_results = []
        seen_sources: set[tuple[str, str]] = set()
        for entry in scored:
            src_key = (entry["sourceType"], entry["sourceId"])
            if src_key in seen_sources:
                continue
            if is_my_tickets_query and entry["sourceType"] != "ticket" and any(
                e["sourceType"] == "ticket" for e in scored
            ):
                continue
            is_relevant = (
                (is_my_tickets_query and entry["sourceType"] == "ticket")
                or entry["keywordScore"] >= 0.25
                or entry["semanticScore"] >= min_sem
            )
            if not is_relevant:
                continue
            seen_sources.add(src_key)
            unique_results.append(entry)
            if len(unique_results) >= top_k:
                break

        return {
            "results": unique_results,
            "embeddingMode": embedding_mode,
            "chunkCount": len(corpus),
            "searchMode": "hybrid",
        }


# Re-export help-article suggestion RAG helper for backend/ai_controller.py (POST /ai/suggest)
from suggest_service import KNOWLEDGE_BASE, suggest_solution  # noqa: E402, F401

