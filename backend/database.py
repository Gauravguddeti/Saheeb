"""
database.py — SQLite persistence layer for Saheeb
===================================================
Schema:
  users             — registered accounts
  conversations     — chat sessions (per user)
  messages          — individual messages within a conversation
  challan_audits    — saved challan OCR audit results (per user)
"""

import sqlite3
import os
import json
from datetime import datetime, timezone

# ─── Path ────────────────────────────────────────────────────────────────────
DB_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data", "saheeb.db"
)


# ─── Connection helper ────────────────────────────────────────────────────────
def get_db() -> sqlite3.Connection:
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ─── Schema Init ─────────────────────────────────────────────────────────────
SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    email         TEXT UNIQUE NOT NULL,
    name          TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversations (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL,
    title      TEXT NOT NULL DEFAULT 'New Chat',
    preview    TEXT DEFAULT '',
    pinned     INTEGER DEFAULT 0,
    folder     TEXT DEFAULT 'General',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS messages (
    id              TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role            TEXT NOT NULL,
    content         TEXT NOT NULL,
    attachments     TEXT DEFAULT '[]',
    created_at      TEXT NOT NULL,
    FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS challan_audits (
    id              TEXT PRIMARY KEY,
    user_id         TEXT NOT NULL,
    image_filename  TEXT,
    extracted_data  TEXT DEFAULT '{}',
    audit_result    TEXT DEFAULT '{}',
    is_valid        INTEGER,
    charged_fine    TEXT,
    legal_fine      TEXT,
    verdict         TEXT DEFAULT '',
    advice_text     TEXT DEFAULT '',
    created_at      TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
"""


def init_db():
    conn = get_db()
    conn.executescript(SCHEMA)
    conn.commit()
    conn.close()
    print(f"[DB] SQLite ready at {DB_PATH}")


# ─── User CRUD ───────────────────────────────────────────────────────────────
def create_user(user_id: str, email: str, name: str, password_hash: str) -> dict:
    conn = get_db()
    try:
        ts = now_iso()
        conn.execute(
            "INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?,?,?,?,?)",
            (user_id, email.lower().strip(), name.strip(), password_hash, ts)
        )
        conn.commit()
        return {"id": user_id, "email": email.lower().strip(), "name": name.strip(), "created_at": ts}
    finally:
        conn.close()


def get_user_by_email(email: str) -> dict | None:
    conn = get_db()
    try:
        row = conn.execute(
            "SELECT * FROM users WHERE email = ?", (email.lower().strip(),)
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def get_user_by_id(user_id: str) -> dict | None:
    conn = get_db()
    try:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


# ─── Conversation CRUD ────────────────────────────────────────────────────────
def list_conversations(user_id: str) -> list[dict]:
    conn = get_db()
    try:
        rows = conn.execute(
            "SELECT * FROM conversations WHERE user_id = ? ORDER BY updated_at DESC",
            (user_id,)
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def create_conversation(conv_id: str, user_id: str, title: str = "New Chat", folder: str = "General") -> dict:
    conn = get_db()
    try:
        ts = now_iso()
        conn.execute(
            "INSERT INTO conversations (id, user_id, title, preview, pinned, folder, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
            (conv_id, user_id, title, "", 0, folder, ts, ts)
        )
        conn.commit()
        return dict(conn.execute("SELECT * FROM conversations WHERE id = ?", (conv_id,)).fetchone())
    finally:
        conn.close()


def get_conversation(conv_id: str, user_id: str) -> dict | None:
    conn = get_db()
    try:
        row = conn.execute(
            "SELECT * FROM conversations WHERE id = ? AND user_id = ?", (conv_id, user_id)
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def update_conversation(conv_id: str, user_id: str, **kwargs) -> bool:
    """Update arbitrary fields on a conversation. Allowed: title, preview, pinned, folder."""
    allowed = {"title", "preview", "pinned", "folder"}
    updates = {k: v for k, v in kwargs.items() if k in allowed}
    if not updates:
        return False
    conn = get_db()
    try:
        updates["updated_at"] = now_iso()
        set_clause = ", ".join(f"{k} = ?" for k in updates)
        values = list(updates.values()) + [conv_id, user_id]
        conn.execute(
            f"UPDATE conversations SET {set_clause} WHERE id = ? AND user_id = ?",
            values
        )
        conn.commit()
        return True
    finally:
        conn.close()


def delete_conversation(conv_id: str, user_id: str) -> bool:
    conn = get_db()
    try:
        cur = conn.execute(
            "DELETE FROM conversations WHERE id = ? AND user_id = ?", (conv_id, user_id)
        )
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


# ─── Message CRUD ─────────────────────────────────────────────────────────────
def list_messages(conv_id: str) -> list[dict]:
    conn = get_db()
    try:
        rows = conn.execute(
            "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
            (conv_id,)
        ).fetchall()
        result = []
        for r in rows:
            d = dict(r)
            try:
                d["attachments"] = json.loads(d.get("attachments") or "[]")
            except Exception:
                d["attachments"] = []
            result.append(d)
        return result
    finally:
        conn.close()


def save_message(msg_id: str, conv_id: str, role: str, content: str, attachments: list = None) -> dict:
    conn = get_db()
    try:
        ts = now_iso()
        atts = json.dumps(attachments or [])
        conn.execute(
            "INSERT INTO messages (id, conversation_id, role, content, attachments, created_at) VALUES (?,?,?,?,?,?)",
            (msg_id, conv_id, role, content, atts, ts)
        )
        # Update conversation preview + updated_at
        preview = content[:100].replace("\n", " ")
        conn.execute(
            "UPDATE conversations SET preview = ?, updated_at = ? WHERE id = ?",
            (preview, ts, conv_id)
        )
        conn.commit()
        return {"id": msg_id, "conversation_id": conv_id, "role": role, "content": content, "attachments": attachments or [], "created_at": ts}
    finally:
        conn.close()


def update_conversation_title(conv_id: str, title: str):
    """Update conversation title (called after first message)."""
    conn = get_db()
    try:
        conn.execute("UPDATE conversations SET title = ? WHERE id = ?", (title, conv_id))
        conn.commit()
    finally:
        conn.close()


# ─── Challan Audit CRUD ───────────────────────────────────────────────────────
def save_challan_audit(
    audit_id: str, user_id: str, extracted_data: dict, audit_result: dict,
    is_valid: bool | None, charged_fine: str, legal_fine: str,
    verdict: str, advice_text: str, image_filename: str = None
) -> dict:
    conn = get_db()
    try:
        ts = now_iso()
        conn.execute(
            """INSERT INTO challan_audits
               (id, user_id, image_filename, extracted_data, audit_result,
                is_valid, charged_fine, legal_fine, verdict, advice_text, created_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
            (
                audit_id, user_id, image_filename,
                json.dumps(extracted_data), json.dumps(audit_result),
                1 if is_valid else (0 if is_valid is False else None),
                charged_fine, legal_fine, verdict, advice_text, ts
            )
        )
        conn.commit()
        return _challan_row_to_dict(conn.execute(
            "SELECT * FROM challan_audits WHERE id = ?", (audit_id,)
        ).fetchone())
    finally:
        conn.close()


def list_challan_audits(user_id: str) -> list[dict]:
    conn = get_db()
    try:
        rows = conn.execute(
            "SELECT * FROM challan_audits WHERE user_id = ? ORDER BY created_at DESC",
            (user_id,)
        ).fetchall()
        return [_challan_row_to_dict(r) for r in rows]
    finally:
        conn.close()


def delete_challan_audit(audit_id: str, user_id: str) -> bool:
    conn = get_db()
    try:
        cur = conn.execute(
            "DELETE FROM challan_audits WHERE id = ? AND user_id = ?", (audit_id, user_id)
        )
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def _challan_row_to_dict(row) -> dict:
    if row is None:
        return {}
    d = dict(row)
    for field in ("extracted_data", "audit_result"):
        try:
            d[field] = json.loads(d.get(field) or "{}")
        except Exception:
            d[field] = {}
    d["is_valid"] = bool(d["is_valid"]) if d["is_valid"] is not None else None
    return d
