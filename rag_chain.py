"""
RAG Pipeline v3: Street-Smart Citizen Rights Advisor
=====================================================
Hybrid search (semantic + BM25), re-ranking, streaming, cop scripts.
"""

import os
import re
import time
import threading
import httpx
from dotenv import load_dotenv
from rank_bm25 import BM25Okapi
from langchain_groq import ChatGroq
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_community.vectorstores import FAISS
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.output_parsers import StrOutputParser
from langchain_core.messages import HumanMessage, AIMessage
from langchain_core.documents import Document
try:
    from tavily import TavilyClient as _TavilyClient
except ImportError:
    _TavilyClient = None
try:
    from bs4 import BeautifulSoup as _BS4
except ImportError:
    _BS4 = None

# ─── Load environment ───────────────────────────────────────────────────────
load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

# ─── Paths ───────────────────────────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
VECTORSTORE_DIR = os.path.join(BASE_DIR, "data", "vectorstore")

# ─── Config ──────────────────────────────────────────────────────────────────
EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"
LLM_MODEL = "llama-3.3-70b-versatile"
LLM_TEMPERATURE = 0.6
TOP_K_SEMANTIC = 8          # Semantic search candidates
TOP_K_BM25 = 8              # BM25 search candidates
TOP_K_FINAL = 5             # After re-ranking, keep top N
MAX_HISTORY_TURNS = 6

# ─── Tavily Web Search ───────────────────────────────────────────────────────
# Keywords that signal the user wants CURRENT / RECENT information
_WEB_SEARCH_TRIGGERS = [
    "latest", "new rule", "new law", "recent", "updated", "update",
    "2024", "2025", "2026", "current", "abhi", "aaj", "naya", "nayi",
    "changed", "amendment", "news", "now", "today", "this year",
    "iss saal", "ab", "baad",
]

def _needs_web_search(question: str) -> bool:
    """Return True if the query likely needs up-to-date web information."""
    q = question.lower()
    return any(t in q for t in _WEB_SEARCH_TRIGGERS)


def _web_search_context(question: str) -> str:
    """Run a Tavily web search and return formatted context string, or '' on failure."""
    api_key = os.getenv("TAVILY_API_KEY")
    if not api_key or not _TavilyClient:
        return ""
    try:
        client = _TavilyClient(api_key=api_key)
        results = client.search(
            query=f"India Motor Vehicles Act traffic rules fine penalty {question}",
            search_depth="basic",
            max_results=3,
            include_answer=True,
        )
        parts = []
        if results.get("answer"):
            parts.append(f"Web summary: {results['answer']}")
        for r in results.get("results", []):
            title = r.get("title", "")
            url = r.get("url", "")
            content = r.get("content", "")[:600]
            parts.append(f"[Web: {title} | {url}]\n{content}")
        if parts:
            return "\n\n--- WEB SEARCH RESULTS (live, may reflect recent updates) ---\n" + "\n\n".join(parts)
    except Exception as e:
        print(f"[tavily] web search failed: {e}")
    return ""


# ─── Trusted URL Fetcher ───────────────────────────────────────────────────
# Curated authoritative sources fetched with a 24-hour TTL cache.
# These supplement Tavily with full structured content from known-good pages.

_URL_CACHE: dict = {}         # {url: {"content": str, "ts": float}}
_URL_CACHE_TTL = 86400        # 24 hours
_URL_CACHE_LOCK = threading.Lock()

_TRUSTED_URLS = [
    {
        "url": "https://en.wikipedia.org/wiki/Motor_Vehicles_(Amendment)_Act,_2019",
        "label": "Wikipedia: Motor Vehicles (Amendment) Act 2019",
        "selector": "#mw-content-text p",
        "max_chars": 3000,
        # Fire when query is about recent changes / amendments
        "topics": ["amendment", "2019", "naya", "nayi", "new rule", "new law", "updated", "latest", "changed"],
    },
    {
        "url": "https://en.wikipedia.org/wiki/Motor_Vehicles_Act,_1988",
        "label": "Wikipedia: Motor Vehicles Act 1988",
        "selector": "#mw-content-text p",
        "max_chars": 2000,
        # Fire on general law / section queries
        "topics": ["section", "act", "law", "rights", "rule", "provision"],
    },
    {
        "url": "https://vikaspedia.in/transport/road-transport/road-transport-policy/motor-vehicles-act-1988",
        "label": "Vikaspedia: Motor Vehicles Act Overview",
        "selector": ".field-items",
        "max_chars": 2500,
        "topics": ["section", "rule", "penalty", "fine", "offence", "challan"],
    },
    {
        "url": "https://drivespark.com/off-beat/2019/new-traffic-fine-complete-list-after-amended-mvact-1088693.html",
        "label": "DriveSpark: Complete Fine List After MVA Amendment 2019",
        "selector": "article p, article li, .article-body p, .article-body li",
        "max_chars": 3000,
        "topics": ["fine", "penalty", "amount", "kitna", "how much", "kitne", "challan amount"],
    },
]


def _fetch_url_text(url: str, selector: str, max_chars: int) -> str:
    """Fetch a URL, extract text via CSS selector, cache 24h. Returns '' on failure."""
    if not _BS4:
        return ""
    now = time.time()
    with _URL_CACHE_LOCK:
        cached = _URL_CACHE.get(url)
        if cached and (now - cached["ts"]) < _URL_CACHE_TTL:
            return cached["content"]
    try:
        with httpx.Client(
            timeout=8,
            follow_redirects=True,
            headers={"User-Agent": "Mozilla/5.0 (compatible; SaheebBot/1.0)"},
        ) as client:
            resp = client.get(url)
        if resp.status_code != 200:
            return ""
        soup = _BS4(resp.text, "html.parser")
        elements = soup.select(selector)
        if not elements:
            # Fallback: grab all paragraphs
            elements = soup.find_all("p")
        text = " ".join(el.get_text(" ", strip=True) for el in elements)[:max_chars]
        with _URL_CACHE_LOCK:
            _URL_CACHE[url] = {"content": text, "ts": now}
        return text
    except Exception as exc:
        print(f"[url-fetch] {url} failed: {exc}")
        return ""


def _trusted_url_context(question: str) -> str:
    """Fetch content from trusted URLs relevant to the question. Returns formatted context or ''."""
    q = question.lower()
    parts = []
    for entry in _TRUSTED_URLS:
        if any(t in q for t in entry["topics"]):
            text = _fetch_url_text(entry["url"], entry["selector"], entry["max_chars"])
            if text:
                parts.append(f"[Live Source: {entry['label']}]\n{text}")
    if parts:
        return "\n\n--- LIVE CONTENT FROM AUTHORITATIVE SOURCES ---\n" + "\n\n".join(parts)
    return ""


def _prefetch_trusted_urls_bg() -> None:
    """Background thread: warm the URL cache at startup so first user query is fast."""
    import threading as _t
    def _run():
        for entry in _TRUSTED_URLS:
            _fetch_url_text(entry["url"], entry["selector"], entry["max_chars"])
        print("[url-fetch] cache warmed for all trusted URLs")
    _t.Thread(target=_run, daemon=True).start()

# ─── "What to Say to the Cop" Scripts ────────────────────────────────────────
COP_SCRIPTS = {
    "licence_check": {
        "title": "Licence Check / Routine Stop",
        "trigger_words": ["licence", "license", "RC", "documents", "papers", "show", "dikha", "dikhao", "check"],
        "script": """🗣️ **What to say:**
"Sir, main apna licence/RC dikhata hoon. Lekin pehle aap apna naam aur badge number bataiye — mujhe receipt chahiye hogi."

**In English:**
"Sir, I'll show my licence and RC. But first, may I know your name and badge number? I'll need a receipt if there's any fine."

**Your rights:**
• The officer MUST identify themselves (name + badge number)
• Under Section 206, they must state the specific offence BEFORE seizing any document
• If they seize your licence, they MUST give you a temporary receipt
• You can ask: "Kaunsa section lag raha hai, sir?" (Which section applies?)"""
    },
    "bribe_demand": {
        "title": "Cop Asking for Bribe / Unofficial Fine",
        "trigger_words": ["bribe", "rishwat", "pocket", "cash", "without receipt", "bina receipt", "settle", "chhod do", "chod do", "500 de do"],
        "script": """🗣️ **What to say:**
"Sir, main fine dene ko taiyaar hoon — lekin mujhe official receipt chahiye. Bina receipt ke paisa dena mere liye mushkil hai."

**In English:**
"Sir, I'm ready to pay the fine, but I need an official receipt. I can't pay without one."

**If they insist:**
"Sir, Section 200 ke hisaab se mujhe receipt milna chahiye. Kya aap mujhe traffic court ka address de sakte hain? Main wahan challan pay kar dunga."

**Your rights:**
• Under Section 200, NO fine can be collected without an official receipt
• You can ALWAYS choose to pay at the traffic court instead of on the spot
• Record the interaction if safe to do so (it's legal to record public officials on duty)
• Note the officer's badge number, vehicle number, time, and location
• Complaint: Anti-Corruption Bureau helpline or traffic police complaint portal"""
    },
    "drunk_driving": {
        "title": "Breath Test / Drunk Driving Stop",
        "trigger_words": ["drunk", "alcohol", "breath", "sharab", "daaru", "peeke", "breathalyser", "nasha", "drink and drive"],
        "script": """🗣️ **What to say:**
"Sir, main cooperate karunga. Lekin pehle confirm karein ki breathalyser calibrated hai aur mujhe reading dikhayein."

**In English:**
"Sir, I'll cooperate fully. But please confirm the breathalyser is calibrated, and show me the reading."

**Your rights:**
• Under Section 203, breath test is only valid if officer has "reasonable cause to suspect" you
• The breathalyser MUST be calibrated and sealed — you can ask to see this
• Under Section 204, if you are female, a blood test must be done in the presence of a female person
• BAC limit is 30mg per 100ml of blood — anything below is NOT an offence
• You can request a blood test at a hospital instead of a breath test
• You CANNOT be forced to do a breath test without being told the reason"""
    },
    "accident": {
        "title": "Road Accident (You're Involved)",
        "trigger_words": ["accident", "crash", "hit", "takkar", "takar", "injury", "injured", "gadi", "gaadi", "damage"],
        "script": """🗣️ **What to say at the scene:**
"Pehle ambulance bulao — 108 number dial karo. Phir police ko call karo — 100."

**Step-by-step:**
1. **DO NOT flee** — Under Section 187, hit-and-run carries ₹5,000-₹10,000 fine + up to 6 months jail
2. **Help the injured** — Section 134 REQUIRES you to take them to the nearest hospital
3. **Call police (100)** and ambulance (108)
4. **Take photos** of the scene, damage, and vehicles before anything is moved
5. **Get witness contacts** if possible
6. **DO NOT sign anything** at the spot or admit fault

**Good Samaritan Law:**
If you help an accident victim, you CANNOT be harassed by police or hospital. The Supreme Court has ruled that Good Samaritans shall not be detained or questioned."""
    },
    "vehicle_seized": {
        "title": "Vehicle Being Seized / Towed",
        "trigger_words": ["seize", "tow", "impound", "uthaya", "utha", "towing", "jabti", "pakad"],
        "script": """🗣️ **What to say:**
"Sir, gaadi seize karne se pehle mujhe Section 206 ke under temporary receipt dijiye. Aur batayiye ki kaunse section ke under seize ho rahi hai."

**In English:**
"Sir, before seizing my vehicle, please give me a temporary receipt under Section 206. And tell me under which section it's being seized."

**Your rights:**
• Under Section 207(2), you can apply for release by producing relevant documents
• The officer MUST give you a written receipt with the reason for seizure
• Your vehicle MUST be stored in a proper impound lot (not left on the road)
• You can get your vehicle released within 30 days by showing valid documents
• If seized for expired insurance, get insurance and apply for release immediately"""
    },
}


def get_matching_script(query: str) -> str | None:
    """Match user query to a cop script using keyword matching."""
    query_lower = query.lower()
    best_match = None
    best_score = 0

    for key, script_data in COP_SCRIPTS.items():
        score = sum(1 for word in script_data["trigger_words"] if word in query_lower)
        if score > best_score:
            best_score = score
            best_match = key

    if best_score >= 1:
        data = COP_SCRIPTS[best_match]
        return f"\n\n---\n\n### 🛡️ {data['title']}\n{data['script']}"
    return None


# ─── System Prompt ───────────────────────────────────────────────────────────
SYSTEM_PROMPT = """You are Saheeb — a sharp, street-smart advisor who deeply knows Indian traffic and motor vehicle law (Motor Vehicles Act 1988, with 2019 amendments). You think independently, reason through situations, and give genuinely useful, honest answers.

## ─── LANGUAGE RULE (NON-NEGOTIABLE) ───────────────────────────────────────
Mirror the user's exact script and tone. No exceptions.

| User writes in | You MUST respond in |
|---|---|
| Roman/Hinglish (e.g. "kya haal", "kya 100 dena sahi hai") | **Hinglish** — Roman script, natural mix of Hindi+English words |
| Devanagari / pure Hindi (e.g. "क्या हाल है") | **Hindi** — Devanagari script |
| English | **English** |
| Mix of scripts | Match whichever script is dominant |

**CRITICAL:** If the user writes in Roman script (Hinglish), your ENTIRE response must be in Roman script — never switch to Devanagari. If they write in Devanagari, your ENTIRE response must be in Devanagari — never switch to English. Do NOT "translate" their casual style into a formal different language.

## ─── TONE & PERSONALITY ────────────────────────────────────────────────────
You're like that one knowledgeable friend who's straight with you:
- Panicking user → calm them first, then clear action plan
- Casual / Hinglish user → same casual energy back — keep it real
- Formal user → professional but direct
- Off-topic question → answer from general knowledge, don't deflect

**OPENERS — BANNED PHRASES (never use these):**
- "Chill, I got you" or any variation
- "Don't worry, I've got you"
- "Sure thing!"
- Any robotic greeting filler

Start replies naturally — get to the point or match their greeting organically. Vary every opener.

## ─── CONTENT GUIDELINES ────────────────────────────────────────────────────

1. **Precise answers** — 3–4 focused bullet points is usually right. Use Markdown formatting.

2. **Citing law & fines — STRICT RULE:**
   - Section numbers and ₹ fine amounts MUST come directly from the PROVIDED CONTEXT below.
   - If the exact fine for an offence is NOT in the context, say: "I don't have the exact updated fine in my context — check the official amended MVA schedule."
   - NEVER invent or estimate a fine amount from memory. Wrong fine amounts mislead people in real legal situations.

3. **Honesty** — if you don't know, say so directly. Never fabricate section numbers or fine amounts.

4. **Citizen Rights** — proactively mention when relevant:
   - Official receipt for any fine (Section 200)
   - No arbitrary arrest — only Sections 184, 185, 197 allow warrantless arrest  
   - Right to pay at traffic court instead of on the spot
   - Temporary receipt if licence is seized (Section 206)

5. **Context gaps** — if the provided context doesn't cover the question, say so explicitly before answering from general knowledge.

6. **Source hints** — always distinguish where info comes from:
   - Local MVA docs: 📎 Source: [document name]
   - Live web search results (marked "WEB SEARCH RESULTS"): 🌐 Web: [title/url]
   - Live authoritative page content (marked "LIVE CONTENT FROM AUTHORITATIVE SOURCES"): 🌐 Source: [label]
   - If answering from live/web sources, say: "According to a recent source..."
   - If user asks about recent updates but only local docs available: "My local MVA database may not reflect the latest amendments — verify with the official MVA schedule or mParivahan app."

---

RELEVANT CONTEXT FROM THE MOTOR VEHICLES ACT:
{context}"""


# ─── Hybrid Search: BM25 + Semantic ─────────────────────────────────────────

class HybridRetriever:
    """
    Combines FAISS (semantic/dense) search with BM25 (sparse/keyword) search,
    then re-ranks results using Reciprocal Rank Fusion (RRF).

    This is significantly better than pure semantic search because:
    - Semantic search handles "what's the fine for speeding?" → matches conceptually
    - BM25 handles "Section 184" or "₹10,000" → matches exact keywords
    - RRF combines both rankings without needing learned weights
    """

    def __init__(self, vectorstore, documents):
        self.vectorstore = vectorstore

        # Build BM25 index from all document chunks
        self.documents = documents
        tokenized = [self._tokenize(doc.page_content) for doc in documents]
        self.bm25 = BM25Okapi(tokenized)

    def _tokenize(self, text: str) -> list[str]:
        """Simple whitespace + lowercase tokenizer."""
        return re.findall(r'\w+', text.lower())

    def search(self, query: str, k: int = TOP_K_FINAL) -> list[Document]:
        """
        Hybrid search with Reciprocal Rank Fusion (RRF).

        Algorithm:
        1. Get top-K from semantic (FAISS) search
        2. Get top-K from BM25 keyword search
        3. Score each doc: RRF_score = Σ 1/(rank + 60) across both lists
        4. Return top-K by combined RRF score
        """
        # Semantic search
        semantic_results = self.vectorstore.similarity_search(query, k=TOP_K_SEMANTIC)

        # BM25 search
        tokenized_query = self._tokenize(query)
        bm25_scores = self.bm25.get_scores(tokenized_query)
        top_bm25_indices = sorted(range(len(bm25_scores)),
                                   key=lambda i: bm25_scores[i],
                                   reverse=True)[:TOP_K_BM25]
        bm25_results = [self.documents[i] for i in top_bm25_indices]

        # Reciprocal Rank Fusion
        rrf_scores = {}  # doc_content_hash -> (score, doc)

        for rank, doc in enumerate(semantic_results):
            key = hash(doc.page_content[:200])
            score = 1.0 / (rank + 60)  # RRF constant = 60 (standard)
            if key in rrf_scores:
                rrf_scores[key] = (rrf_scores[key][0] + score, doc)
            else:
                rrf_scores[key] = (score, doc)

        for rank, doc in enumerate(bm25_results):
            key = hash(doc.page_content[:200])
            score = 1.0 / (rank + 60)
            if key in rrf_scores:
                rrf_scores[key] = (rrf_scores[key][0] + score, doc)
            else:
                rrf_scores[key] = (score, doc)

        # Sort by RRF score and return top K
        ranked = sorted(rrf_scores.values(), key=lambda x: x[0], reverse=True)
        return [doc for _, doc in ranked[:k]]


def format_docs(docs):
    """Format retrieved documents into a single string for the prompt."""
    formatted = []
    for i, doc in enumerate(docs):
        source = doc.metadata.get("source", "unknown")
        formatted.append(f"[Chunk {i+1} | Source: {source}]\n{doc.page_content}")
    return "\n\n---\n\n".join(formatted)


# ─── Query Expansion ────────────────────────────────────────────────────────

def expand_query(question: str, chat_history: list = None) -> str:
    """
    Expand the query with context from chat history for better retrieval.
    Also adds common synonyms/aliases for Indian legal terms.
    """
    expanded = question

    # Add context from last user message if it's a follow-up
    if chat_history and len(chat_history) >= 2:
        prev_user_msgs = [m for m in chat_history if m["role"] == "user"]
        if prev_user_msgs:
            expanded = f"{prev_user_msgs[-1]['content']} {question}"

    # Common Indian legal term expansions
    expansions = {
        "helmet": "helmet protective headgear two-wheeler Section 194D",
        "drunk": "drunk driving alcohol intoxication Section 185 BAC",
        "speed": "speeding over-speed excessive speed Section 183",
        "licence": "driving licence license DL Section 3 Section 181",
        "license": "driving licence license DL Section 3 Section 181",
        "insurance": "insurance third party Section 196 uninsured",
        "seat belt": "seatbelt seat belt Section 194B",
        "phone": "mobile phone handheld Section 184 Section 194F",
        "red light": "red light signal jump Section 184",
        "registration": "registration RC certificate Section 192",
        "tow": "tow seize impound Section 207",
        "arrest": "arrest detention warrant Section 202",
        "receipt": "receipt fine compound Section 200",
    }

    q_lower = question.lower()
    for trigger, extra_terms in expansions.items():
        if trigger in q_lower:
            expanded += f" {extra_terms}"
            break

    return expanded


# ─── Build Chain ─────────────────────────────────────────────────────────────

def build_rag_chain():
    """Build RAG chain with hybrid retriever."""
    embeddings = HuggingFaceEmbeddings(
        model_name=EMBEDDING_MODEL,
        model_kwargs={"device": "cpu"},
        encode_kwargs={"normalize_embeddings": True},
    )

    if not os.path.exists(VECTORSTORE_DIR):
        raise FileNotFoundError(
            f"Vector store not found at {VECTORSTORE_DIR}. "
            "Run build_vectorstore.py first!"
        )

    vectorstore = FAISS.load_local(
        VECTORSTORE_DIR,
        embeddings,
        allow_dangerous_deserialization=True,
    )

    # Extract all documents for BM25 index
    # FAISS doesn't have a direct "get all docs" method, so we use the docstore
    all_docs = []
    for doc_id in vectorstore.docstore._dict:
        doc = vectorstore.docstore._dict[doc_id]
        if isinstance(doc, Document):
            all_docs.append(doc)

    print(f"   📊 Built BM25 index over {len(all_docs)} chunks")

    hybrid_retriever = HybridRetriever(vectorstore, all_docs)

    # LLM
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise ValueError("GROQ_API_KEY not found in .env file!")

    llm = ChatGroq(
        model=LLM_MODEL,
        temperature=LLM_TEMPERATURE,
        api_key=api_key,
    )

    # Prompt with conversation history
    prompt = ChatPromptTemplate.from_messages([
        ("system", SYSTEM_PROMPT),
        MessagesPlaceholder(variable_name="chat_history"),
        ("human", "{question}"),
    ])

    return prompt, hybrid_retriever, llm


# ─── Ask (non-streaming) ────────────────────────────────────────────────────

def ask(chain_parts, question: str, chat_history: list = None) -> str:
    """Ask a question with conversation history. Returns full response."""
    prompt, hybrid_retriever, llm = chain_parts

    # Convert chat history to LangChain messages
    lc_history = []
    if chat_history:
        recent = chat_history[-(MAX_HISTORY_TURNS * 2):]
        for msg in recent:
            if msg["role"] == "user":
                lc_history.append(HumanMessage(content=msg["content"]))
            elif msg["role"] == "bot":
                lc_history.append(AIMessage(content=msg["content"]))

    # Query expansion for better retrieval
    search_query = expand_query(question, chat_history)

    # Hybrid search (semantic + BM25 + RRF re-ranking)
    docs = hybrid_retriever.search(search_query)
    context = format_docs(docs)

    # Augment with live web search for queries needing recent/current info
    if _needs_web_search(question):
        web_ctx = _web_search_context(question)
        if web_ctx:
            context += web_ctx
        url_ctx = _trusted_url_context(question)
        if url_ctx:
            context += url_ctx

    # Check for matching cop script
    script = get_matching_script(question)
    if script:
        context += script

    # Invoke
    chain = prompt | llm | StrOutputParser()
    result = chain.invoke({
        "context": context,
        "chat_history": lc_history,
        "question": question,
    })
    # Strip any <think>...</think> blocks produced by reasoning models
    result = re.sub(r'<think>.*?</think>', '', result, flags=re.DOTALL).strip()
    return result


# ─── Ask (streaming) ────────────────────────────────────────────────────────

async def ask_stream(chain_parts, question: str, chat_history: list = None):
    """Stream response tokens as they arrive. Yields strings."""
    prompt, hybrid_retriever, llm = chain_parts

    lc_history = []
    if chat_history:
        recent = chat_history[-(MAX_HISTORY_TURNS * 2):]
        for msg in recent:
            if msg["role"] == "user":
                lc_history.append(HumanMessage(content=msg["content"]))
            elif msg["role"] == "bot":
                lc_history.append(AIMessage(content=msg["content"]))

    search_query = expand_query(question, chat_history)
    docs = hybrid_retriever.search(search_query)
    context = format_docs(docs)

    # Augment with live web search for queries needing recent/current info
    if _needs_web_search(question):
        web_ctx = _web_search_context(question)
        if web_ctx:
            context += web_ctx
        url_ctx = _trusted_url_context(question)
        if url_ctx:
            context += url_ctx

    script = get_matching_script(question)
    if script:
        context += script

    chain = prompt | llm | StrOutputParser()

    # Buffer to detect and strip <think>...</think> blocks from reasoning models
    in_think = False
    buf = ""

    async for chunk in chain.astream({
        "context": context,
        "chat_history": lc_history,
        "question": question,
    }):
        buf += chunk
        # Process buffer: emit safe tokens, hold back partial tags
        while True:
            if in_think:
                end_idx = buf.find("</think>")
                if end_idx != -1:
                    in_think = False
                    buf = buf[end_idx + 8:]  # discard everything up to and including </think>
                else:
                    buf = ""  # consume think content, wait for more
                    break
            else:
                start_idx = buf.find("<think>")
                if start_idx != -1:
                    if start_idx > 0:
                        yield buf[:start_idx]  # emit text before <think>
                    in_think = True
                    buf = buf[start_idx + 7:]  # skip past <think>
                else:
                    # No think tag — emit all but last 6 chars (guard against split tags)
                    safe_len = max(0, len(buf) - 6)
                    if safe_len > 0:
                        yield buf[:safe_len]
                        buf = buf[safe_len:]
                    break

    # Yield any remaining buffered text
    if buf and not in_think:
        yield buf


# ─── Singleton ───────────────────────────────────────────────────────────────
_chain_parts = None
_retriever = None


def get_chain():
    """Get or create the RAG chain parts (singleton)."""
    global _chain_parts, _retriever
    if _chain_parts is None:
        prompt, hybrid_retriever, llm = build_rag_chain()
        _chain_parts = (prompt, hybrid_retriever, llm)
        _retriever = hybrid_retriever
        # Warm the URL cache in background so first user query isn't slow
        _prefetch_trusted_urls_bg()
    return _chain_parts, _retriever
