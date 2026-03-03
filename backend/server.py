"""
FastAPI Backend v2 — Street-Smart Citizen Rights RAG
=====================================================
Serves the RAG chain as a REST API with SSE streaming support.

Endpoints:
  POST /api/chat        - Full response (non-streaming)
  POST /api/chat/stream - Server-Sent Events streaming
  GET  /api/health      - Health check
  GET  /api/scripts     - List available cop scripts
"""

import os
import sys
import json
import re
import base64
import uuid

# Suppress TF noise
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"
os.environ["TF_ENABLE_ONEDNN_OPTS"] = "0"

import warnings
warnings.filterwarnings("ignore")

from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, EmailStr
from groq import Groq
import uvicorn

# Add project root to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Import local modules
try:
    from backend.database import (
        init_db, get_user_by_email, get_user_by_id, create_user,
        list_conversations, create_conversation, get_conversation,
        update_conversation, delete_conversation, list_messages, save_message,
        update_conversation_title, save_challan_audit, list_challan_audits,
        delete_challan_audit
    )
    from backend.auth_utils import hash_password, verify_password, create_token, decode_token
except ImportError:
    from database import (
        init_db, get_user_by_email, get_user_by_id, create_user,
        list_conversations, create_conversation, get_conversation,
        update_conversation, delete_conversation, list_messages, save_message,
        update_conversation_title, save_challan_audit, list_challan_audits,
        delete_challan_audit
    )
    from auth_utils import hash_password, verify_password, create_token, decode_token

# Add project root to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from rag_chain import get_chain, ask, ask_stream, COP_SCRIPTS

# ─── App ─────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="Street-Smart Citizen Rights RAG",
    description="Adaptive Indian traffic law advisor with hybrid search",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "http://127.0.0.1:5173", "http://localhost:5174"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Load RAG chain at startup ──────────────────────────────────────────────
chain_parts = None
retriever = None
groq_client = None

@app.on_event("startup")
async def startup():
    global chain_parts, retriever, groq_client
    # Init SQLite DB
    init_db()
    print("[startup] Loading RAG chain (v3 - hybrid search + BM25)...")
    chain_parts, retriever = get_chain()
    print("[startup] RAG chain ready!")
    groq_client = Groq(api_key=os.getenv("GROQ_API_KEY"))
    print("[startup] Groq client ready!")


# ─── Auth Dependency ─────────────────────────────────────────────────────────
def require_auth(authorization: str = Header(None)) -> dict:
    """FastAPI dependency: validates Bearer token and returns user dict."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")
    token = authorization.split(" ", 1)[1]
    payload = decode_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Token expired or invalid")
    user = get_user_by_id(payload["sub"])
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


def optional_auth(authorization: str = Header(None)) -> dict | None:
    """Optional auth — returns user dict or None."""
    if not authorization or not authorization.startswith("Bearer "):
        return None
    try:
        return require_auth(authorization)
    except HTTPException:
        return None


# ─── Models ──────────────────────────────────────────────────────────────────
class HistoryMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    message: str
    history: list[HistoryMessage] = []

class ChatResponse(BaseModel):
    response: str
    sources: list[str]


# ─── Auth Models ─────────────────────────────────────────────────────────────
class RegisterRequest(BaseModel):
    email: str
    name: str
    password: str

class LoginRequest(BaseModel):
    email: str
    password: str

class ConversationUpdateRequest(BaseModel):
    title: str | None = None
    pinned: bool | None = None
    folder: str | None = None


# ─── Auth Endpoints ───────────────────────────────────────────────────────────
@app.post("/api/auth/register")
def register(req: RegisterRequest):
    if not req.email or not req.name or not req.password:
        raise HTTPException(status_code=400, detail="All fields required")
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    existing = get_user_by_email(req.email)
    if existing:
        raise HTTPException(status_code=409, detail="Email already registered")
    user_id = str(uuid.uuid4())
    pw_hash = hash_password(req.password)
    user = create_user(user_id, req.email, req.name, pw_hash)
    token = create_token(user_id, user["email"])
    return {"token": token, "user": {"id": user["id"], "email": user["email"], "name": user["name"]}}


@app.post("/api/auth/login")
def login(req: LoginRequest):
    user = get_user_by_email(req.email)
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_token(user["id"], user["email"])
    return {"token": token, "user": {"id": user["id"], "email": user["email"], "name": user["name"]}}


@app.get("/api/auth/me")
def me(user: dict = Depends(require_auth)):
    return {"id": user["id"], "email": user["email"], "name": user["name"]}


# ─── Conversation Endpoints ───────────────────────────────────────────────────
@app.get("/api/conversations")
def get_conversations(user: dict = Depends(require_auth)):
    convs = list_conversations(user["id"])
    return convs


@app.post("/api/conversations")
def create_conv(user: dict = Depends(require_auth)):
    conv_id = str(uuid.uuid4())
    conv = create_conversation(conv_id, user["id"])
    return conv


@app.get("/api/conversations/{conv_id}")
def get_conv(conv_id: str, user: dict = Depends(require_auth)):
    conv = get_conversation(conv_id, user["id"])
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    messages = list_messages(conv_id)
    return {**conv, "messages": messages}


@app.patch("/api/conversations/{conv_id}")
def update_conv(conv_id: str, req: ConversationUpdateRequest, user: dict = Depends(require_auth)):
    conv = get_conversation(conv_id, user["id"])
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    kwargs = {}
    if req.title is not None:
        kwargs["title"] = req.title
    if req.pinned is not None:
        kwargs["pinned"] = 1 if req.pinned else 0
    if req.folder is not None:
        kwargs["folder"] = req.folder
    update_conversation(conv_id, user["id"], **kwargs)
    return {"ok": True}


@app.delete("/api/conversations/{conv_id}")
def delete_conv(conv_id: str, user: dict = Depends(require_auth)):
    ok = delete_conversation(conv_id, user["id"])
    if not ok:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return {"ok": True}


# ─── Per-conversation streaming chat ─────────────────────────────────────────
class ConvChatRequest(BaseModel):
    message: str
    conversation_id: str | None = None  # optional — already in URL path

@app.post("/api/conversations/{conv_id}/chat")
async def conv_chat(conv_id: str, req: ConvChatRequest, user: dict = Depends(require_auth)):
    """Authenticated streaming chat — persists messages to DB."""
    if not chain_parts:
        raise HTTPException(status_code=503, detail="RAG chain not loaded yet")
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    conv = get_conversation(conv_id, user["id"])
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    # Load full history for context
    history = list_messages(conv_id)
    chat_history = [{"role": m["role"], "content": m["content"]} for m in history]

    # Persist user message
    user_msg_id = str(uuid.uuid4())
    save_message(user_msg_id, conv_id, "user", req.message)

    # Auto-title on first message
    if len(history) == 0 and conv["title"] == "New Chat":
        short_title = req.message[:50].strip()
        if len(req.message) > 50:
            short_title += "..."
        update_conversation_title(conv_id, short_title)

    # Hybrid search for sources
    docs = retriever.search(req.message)
    sources = list(set(doc.metadata.get("source", "unknown") for doc in docs))

    full_response = ""

    async def event_generator():
        nonlocal full_response
        try:
            async for chunk in ask_stream(chain_parts, req.message, chat_history=chat_history):
                full_response += chunk
                yield f"data: {json.dumps({'type': 'token', 'content': chunk})}\n\n"

            # Persist bot response
            bot_msg_id = str(uuid.uuid4())
            save_message(bot_msg_id, conv_id, "assistant", full_response)

            yield f"data: {json.dumps({'type': 'sources', 'sources': sources})}\n\n"
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive", "X-Accel-Buffering": "no"},
    )


# ─── Challan Audit List Endpoints ─────────────────────────────────────────────
@app.get("/api/challans")
def get_challans(user: dict = Depends(require_auth)):
    return list_challan_audits(user["id"])


@app.delete("/api/challans/{audit_id}")
def delete_challan(audit_id: str, user: dict = Depends(require_auth)):
    ok = delete_challan_audit(audit_id, user["id"])
    if not ok:
        raise HTTPException(status_code=404, detail="Challan audit not found")
    return {"ok": True}


# ─── Endpoints ───────────────────────────────────────────────────────────────
@app.get("/api/health")
async def health():
    return {"status": "ok", "chain_loaded": chain_parts is not None, "version": "2.0.0"}


@app.post("/api/chat", response_model=ChatResponse)
async def chat_endpoint(req: ChatRequest):
    """Full response (non-streaming)."""
    if not chain_parts:
        raise HTTPException(status_code=503, detail="RAG chain not loaded yet")
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    try:
        history = [{"role": m.role, "content": m.content} for m in req.history]
        response_text = ask(chain_parts, req.message, chat_history=history)

        # Get sources from hybrid retriever
        docs = retriever.search(req.message)
        sources = list(set(doc.metadata.get("source", "unknown") for doc in docs))

        return ChatResponse(response=response_text, sources=sources)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/chat/stream")
async def chat_stream(req: ChatRequest):
    """SSE streaming response — sends tokens as they arrive."""
    if not chain_parts:
        raise HTTPException(status_code=503, detail="RAG chain not loaded yet")
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    history = [{"role": m.role, "content": m.content} for m in req.history]

    # Get sources upfront
    docs = retriever.search(req.message)
    sources = list(set(doc.metadata.get("source", "unknown") for doc in docs))

    async def event_generator():
        try:
            async for chunk in ask_stream(chain_parts, req.message, chat_history=history):
                # Send each token as an SSE data event
                yield f"data: {json.dumps({'type': 'token', 'content': chunk})}\n\n"

            # Send sources at the end
            yield f"data: {json.dumps({'type': 'sources', 'sources': sources})}\n\n"
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/api/scripts")
async def get_scripts():
    """List available cop scripts."""
    return {
        key: {"title": data["title"]}
        for key, data in COP_SCRIPTS.items()
    }


# ─── Phase 5 Models ───────────────────────────────────────────────────────────

class EncounterRequest(BaseModel):
    transcript_chunk: str

class EncounterResponse(BaseModel):
    alert: str | None
    is_safe: bool


# ─── Phase 5 Endpoint: Panic Mode — Live Encounter Analysis ─────────────────

ENCOUNTER_SYSTEM_PROMPT = """You are analyzing a live audio transcript of a traffic stop in India.
Extract any fines demanded or sections mentioned. Check against the provided MVA context.
If the cop is demanding a bribe, inflating a fine beyond legal limits, or seizing documents illegally,
reply ONLY with a short, punchy alert (under 15 words) starting with '🚨 ALERT:'.
If everything appears legal, reply with exactly the single word: SAFE
Do not say anything else. Your reply must be either 'SAFE' or start with '🚨 ALERT:'."""

@app.post("/api/analyze-encounter", response_model=EncounterResponse)
async def analyze_encounter(req: EncounterRequest):
    """Analyze a live transcript chunk for rights violations. Uses fast LLM."""
    if not chain_parts or not retriever:
        raise HTTPException(status_code=503, detail="RAG chain not loaded yet")
    if not req.transcript_chunk.strip():
        return EncounterResponse(alert=None, is_safe=True)

    try:
        # Retrieve relevant MVA context using the hybrid retriever
        docs = retriever.search(req.transcript_chunk, k=3)
        context_text = "\n\n---\n\n".join(
            f"[Source: {d.metadata.get('source', 'MVA')}]\n{d.page_content}"
            for d in docs
        )

        # Use a fast, cheap model for real-time analysis
        completion = groq_client.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=[
                {"role": "system", "content": ENCOUNTER_SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": (
                        f"RELEVANT MVA CONTEXT:\n{context_text}\n\n"
                        f"LIVE TRANSCRIPT:\n{req.transcript_chunk}"
                    ),
                },
            ],
            temperature=0.1,
            max_tokens=60,
        )

        raw = completion.choices[0].message.content.strip()

        if raw.upper() == "SAFE" or not raw.startswith("🚨"):
            return EncounterResponse(alert=None, is_safe=True)
        else:
            return EncounterResponse(alert=raw, is_safe=False)

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─── Phase 5 Endpoint: Challan OCR Audit ─────────────────────────────────────

def _extract_json(text: str) -> dict | None:
    """Robustly extract a JSON object from text that may have markdown fences."""
    # Remove markdown fences like ```json ... ``` or ``` ... ```
    text = re.sub(r"```(?:json)?\s*", "", text).strip().rstrip("`").strip()
    # Try to find first complete {...} block
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        text = text[start:end+1]
    try:
        return json.loads(text)
    except (json.JSONDecodeError, ValueError):
        return None


CLASSIFICATION_PROMPT = """Look at this image carefully and identify what type of document or content it contains.

Return ONLY valid JSON (no markdown, no explanation):
{
  "is_traffic_document": true or false,
  "document_type": "one of: challan_notice / payment_receipt / court_notice / rc_book / licence / insurance / general_image / other",
  "description": "1-2 sentences describing what you see"
}

document_type guide:
- "challan_notice": An unpaid/pending traffic fine or challan notice issued by police
- "payment_receipt": A receipt confirming that a challan or fine has already been PAID (shows 'Transaction Completed' or 'Payment Successful' etc.)
- "court_notice": A court summons or legal notice for a traffic violation
- "rc_book": Vehicle RC book or registration certificate
- "licence": Driving licence document
- "insurance": Vehicle insurance document
- "general_image": A regular photo, screenshot, or non-document image
- "other": Any other document not listed above"""

VISION_PROMPT = """You are a traffic challan (ticket) reader. Extract the following from this image.
Return ONLY valid JSON (no markdown, no explanation) with these exact keys:
{
  "sections": ["list of section numbers found, e.g. Section 184"],
  "offence": "brief description of the offence",
  "fine_amount": "fine amount as a string, e.g. ₹1000 or 'not specified'",
  "vehicle_number": "vehicle number if visible, else null",
  "date": "date on the challan if visible, else null"
}"""

AUDIT_SYSTEM_PROMPT = """You are an expert Indian traffic law auditor.

You are given:
1. Data extracted from a traffic challan/document via OCR
2. Relevant Motor Vehicles Act sections as context
3. The user's specific question about this document (if any)

RULES:
- The "legal_fine" must come ONLY from the provided MVA context — never invent or estimate it.
- If the context doesn't contain the exact fine for the offence, set "legal_fine" to "Not found in context".
- The "verdict" should address the user's question if one was asked.
- The "advice" should be practical and specific to the user's situation.

Respond ONLY with valid JSON (no markdown) with these exact keys:
{
  "legal_fine": "exact fine from MVA context, or 'Not found in context'",
  "is_valid": true or false (false if overcharged or wrong section cited; null if cannot determine),
  "verdict": "one sentence covering what was found AND addressing user's question if any",
  "advice": "one sentence on what the citizen should do next",
  "difference": "amount overcharged e.g. '₹4000', or '₹0 (correct)' or 'Cannot determine'"
}"""

@app.post("/api/audit-challan")
async def audit_challan(
    file: UploadFile = File(...),
    conv_id: str = Form(None),
    user_content: str = Form(None),
    image_thumbnail: str = Form(None),
    authorization: str = Header(None),
):
    """OCR + audit a challan image using Groq Vision + RAG."""
    if not chain_parts or not retriever or not groq_client:
        raise HTTPException(status_code=503, detail="Services not loaded yet")

    # Read and encode the image
    image_bytes = await file.read()
    if len(image_bytes) > 10 * 1024 * 1024:  # 10 MB limit
        raise HTTPException(status_code=413, detail="Image too large (max 10 MB)")

    content_type = file.content_type or "image/jpeg"
    b64_image = base64.b64encode(image_bytes).decode("utf-8")
    data_url = f"data:{content_type};base64,{b64_image}"

    # Resolve auth early so we can save messages on any code path
    user = optional_auth(authorization)
    _uc = user_content or "Please check this image."
    # Serialize user message content — embed thumbnail if provided so it persists on reload
    _user_msg_content = json.dumps({"text": _uc, "img": image_thumbnail}) if image_thumbnail else _uc

    def _save_msgs(bot_text: str):
        """Persist user + bot messages to the conversation if conv_id is provided."""
        if not user or not conv_id:
            return
        try:
            conv = get_conversation(conv_id, user["id"])
            if not conv:
                return
            save_message(str(uuid.uuid4()), conv_id, "user", _user_msg_content)
            save_message(str(uuid.uuid4()), conv_id, "assistant", bot_text)
            if conv["title"] == "New Chat":
                update_conversation_title(conv_id, "Challan Audit")
        except Exception as save_err:
            print(f"[audit] warning: failed to save messages: {save_err}")

    try:
        # ── Step 0: Classify the image ──────────────────────────────────────
        # First read the document and decide what it is before running any audit.
        classification = {"is_traffic_document": True, "document_type": "challan_notice", "description": ""}
        try:
            classify_resp = groq_client.chat.completions.create(
                model="meta-llama/llama-4-scout-17b-16e-instruct",
                messages=[
                    {
                        "role": "user",
                        "content": [
                            {"type": "image_url", "image_url": {"url": data_url}},
                            {"type": "text", "text": CLASSIFICATION_PROMPT},
                        ],
                    }
                ],
                temperature=0.1,
                max_tokens=200,
            )
            raw_classify = classify_resp.choices[0].message.content.strip()
            parsed_classify = _extract_json(raw_classify)
            if parsed_classify:
                classification = parsed_classify
        except Exception as classify_err:
            print(f"[classify] warning: {classify_err} — assuming challan")

        doc_type = classification.get("document_type", "other")
        description = classification.get("description", "")

        # Not a traffic document at all (e.g. a selfie, random photo)
        if not classification.get("is_traffic_document", True) or doc_type == "general_image":
            msg = f"That doesn't look like a traffic document. {description}".strip()
            _save_msgs(msg)
            return {
                "is_challan": False,
                "document_type": doc_type,
                "description": description,
                "message": msg,
            }

        # ── Payment receipt (challan already paid) ───────────────────────────
        if doc_type == "payment_receipt":
            receipt_data = {}
            try:
                receipt_resp = groq_client.chat.completions.create(
                    model="meta-llama/llama-4-scout-17b-16e-instruct",
                    messages=[
                        {
                            "role": "user",
                            "content": [
                                {"type": "image_url", "image_url": {"url": data_url}},
                                {"type": "text", "text": (
                                    "This is a challan payment receipt. Extract these fields and "
                                    "return ONLY valid JSON with no extra text:\n"
                                    '{"vehicle_number": "...", "transaction_date": "...", '
                                    '"total_amount_paid": "...", "challan_count": "...", '
                                    '"transaction_reference": "..."}'
                                )},
                            ],
                        }
                    ],
                    temperature=0.1,
                    max_tokens=200,
                )
                raw_receipt = receipt_resp.choices[0].message.content.strip()
                receipt_data = _extract_json(raw_receipt) or {}
            except Exception as receipt_err:
                print(f"[receipt] warning: {receipt_err}")

            receipt_result = {
                "is_challan": True,
                "is_payment_receipt": True,
                "document_type": "payment_receipt",
                "description": description,
                "receipt_data": receipt_data,
                "verdict": (
                    f"This is a challan payment receipt — the fine has already been paid. "
                    f"Total paid: {receipt_data.get('total_amount_paid', 'see receipt')}. "
                    f"Vehicle: {receipt_data.get('vehicle_number', 'N/A')}."
                ),
                "advice_text": "Keep this receipt as proof of payment. No further action is needed.",
                "is_valid": True,
                "charged_fine": receipt_data.get("total_amount_paid", "See receipt"),
                "legal_data": "N/A (paid)",
                "difference": "₹0 (paid)",
                "extracted_data": {
                    "sections": [],
                    "offence": "Traffic violations (paid)",
                    "fine_amount": receipt_data.get("total_amount_paid", "See receipt"),
                    "vehicle_number": receipt_data.get("vehicle_number"),
                    "date": receipt_data.get("transaction_date"),
                    "transaction_reference": receipt_data.get("transaction_reference"),
                    "challan_count": receipt_data.get("challan_count"),
                },
            }
            _save_msgs(f"__CHALLAN_AUDIT__{json.dumps(receipt_result)}")
            return receipt_result

        # ── Other traffic docs (RC, licence, insurance, court notice, etc.) ──
        if doc_type not in ("challan_notice", "court_notice"):
            doc_labels = {
                "rc_book": "Vehicle Registration Certificate (RC Book)",
                "licence": "Driving Licence",
                "insurance": "Vehicle Insurance Document",
                "other": "Traffic-related document",
            }
            readable = doc_labels.get(doc_type, doc_type.replace("_", " ").title())
            msg = f"This appears to be a {readable}."
            if description:
                msg += f" {description}"
            _save_msgs(msg)
            return {"is_challan": False, "document_type": doc_type, "description": description, "message": msg}

        # ── Step 1: OCR — extract structured data from the challan ──────────
        vision_resp = groq_client.chat.completions.create(
            model="meta-llama/llama-4-scout-17b-16e-instruct",
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "image_url", "image_url": {"url": data_url}},
                        {"type": "text", "text": VISION_PROMPT},
                    ],
                }
            ],
            temperature=0.1,
            max_tokens=400,
        )

        raw_extracted = vision_resp.choices[0].message.content.strip()
        extracted_data = _extract_json(raw_extracted) or {
            "sections": [],
            "offence": raw_extracted,
            "fine_amount": "not detected",
            "vehicle_number": None,
            "date": None,
        }

        # ── Step 2: Build search query from extracted data
        sections_text = " ".join(extracted_data.get("sections", []))
        offence_text = extracted_data.get("offence", "")
        search_query = f"{sections_text} {offence_text}".strip() or "traffic fine penalty"

        # Hybrid RAG search for relevant MVA context
        docs = retriever.search(search_query, k=4)
        context_text = "\n\n---\n\n".join(
            f"[Source: {d.metadata.get('source', 'MVA')}]\n{d.page_content}"
            for d in docs
        )

        # Step 3: Audit the challan against retrieved MVA context
        # Include the user's actual question so the verdict can address it directly
        user_question_block = ""
        if _uc and _uc not in ("Please check this image.", "Please audit this challan."):
            user_question_block = f"\n\nUSER'S QUESTION: {_uc}"

        audit_resp = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": AUDIT_SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": (
                        f"EXTRACTED CHALLAN DATA:\n{json.dumps(extracted_data, indent=2)}\n\n"
                        f"RELEVANT MVA CONTEXT:\n{context_text}"
                        f"{user_question_block}"
                    ),
                },
            ],
            temperature=0.2,
            max_tokens=400,
        )

        raw_audit = audit_resp.choices[0].message.content.strip()
        audit_result = _extract_json(raw_audit) or {
            "legal_fine": "Could not determine",
            "is_valid": None,
            "verdict": raw_audit,
            "advice": "Consult a legal aid clinic or traffic court for clarity.",
            "difference": "Unknown",
        }

        result = {
            "is_challan": True,
            "extracted_data": extracted_data,
            "legal_data": audit_result.get("legal_fine", "Unknown"),
            "is_valid": audit_result.get("is_valid", None),
            "verdict": audit_result.get("verdict", ""),
            "advice_text": audit_result.get("advice", ""),
            "difference": audit_result.get("difference", ""),
            "charged_fine": extracted_data.get("fine_amount", "Not detected"),
        }

        # Save to user's challan audit list if authenticated
        if user:
            audit_id = str(uuid.uuid4())
            save_challan_audit(
                audit_id=audit_id,
                user_id=user["id"],
                extracted_data=extracted_data,
                audit_result=audit_result,
                is_valid=audit_result.get("is_valid"),
                charged_fine=extracted_data.get("fine_amount", "Not detected"),
                legal_fine=audit_result.get("legal_fine", "Unknown"),
                verdict=audit_result.get("verdict", ""),
                advice_text=audit_result.get("advice", ""),
                image_filename=file.filename or "unknown",
            )
            result["audit_id"] = audit_id
            result["saved"] = True

        # Save both messages to the conversation so they persist on refresh
        _save_msgs(f"__CHALLAN_AUDIT__{json.dumps(result)}")

        return result

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))



if __name__ == "__main__":
    uvicorn.run(
        "server:app",
        host="0.0.0.0",
        port=8000,
        reload=False,
    )
