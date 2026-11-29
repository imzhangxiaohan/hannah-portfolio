"""个人成果网站：前台展示 + 后台管理 + REST API + SQLite 存储。"""
import json
import os
import sqlite3
from datetime import datetime

from flask import Flask, g, jsonify, render_template, request

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
DB_PATH = os.path.join(DATA_DIR, "site.db")
TOKEN = os.environ.get("SITE_ADMIN_TOKEN", "better-hannah-2026")

app = Flask(__name__)
os.makedirs(DATA_DIR, exist_ok=True)


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS posts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                week_start TEXT NOT NULL,
                week_end TEXT NOT NULL,
                title TEXT NOT NULL,
                summary TEXT NOT NULL DEFAULT '',
                highlights TEXT NOT NULL DEFAULT '[]',
                deliverables TEXT NOT NULL DEFAULT '[]',
                source TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE(week_start)
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
        """)
        conn.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
            ("site_name", "筱晗 · 成果档案"),
        )
        conn.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
            ("tagline", "WorkBuddy 协作成果与过程记录，每周自动同步"),
        )


init_db()


def check_token():
    return request.headers.get("X-Admin-Token") == TOKEN


def row_to_post(row):
    post = dict(row)
    post["highlights"] = json.loads(post.get("highlights") or "[]")
    post["deliverables"] = json.loads(post.get("deliverables") or "[]")
    return post


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/admin")
def admin():
    return render_template("admin.html")


@app.route("/api/posts")
def api_posts():
    rows = get_db().execute(
        "SELECT * FROM posts ORDER BY week_start DESC"
    ).fetchall()
    return jsonify([row_to_post(r) for r in rows])


@app.route("/api/posts", methods=["POST"])
def api_upsert_post():
    """新增或更新某周记录（以 week_start 为唯一键），供同步脚本与后台调用。"""
    if not check_token():
        return jsonify({"error": "unauthorized"}), 401
    data = request.get_json(silent=True) or {}
    week_start = (data.get("week_start") or "").strip()
    if not week_start:
        return jsonify({"error": "week_start is required"}), 400

    now = datetime.now().isoformat(timespec="seconds")
    payload = {
        "week_start": week_start,
        "week_end": (data.get("week_end") or "").strip() or week_start,
        "title": (data.get("title") or "").strip() or f"{week_start} 周报",
        "summary": (data.get("summary") or "").strip(),
        "highlights": json.dumps(data.get("highlights") or [], ensure_ascii=False),
        "deliverables": json.dumps(data.get("deliverables") or [], ensure_ascii=False),
        "source": (data.get("source") or "").strip(),
        "updated_at": now,
    }
    db = get_db()
    existing = db.execute(
        "SELECT id FROM posts WHERE week_start = ?", (week_start,)
    ).fetchone()
    if existing:
        assignments = ", ".join(f"{k} = ?" for k in payload)
        db.execute(
            f"UPDATE posts SET {assignments} WHERE id = ?",
            (*payload.values(), existing["id"]),
        )
        post_id = existing["id"]
    else:
        payload["created_at"] = now
        cols = ", ".join(payload)
        placeholders = ", ".join("?" for _ in payload)
        cur = db.execute(
            f"INSERT INTO posts ({cols}) VALUES ({placeholders})",
            tuple(payload.values()),
        )
        post_id = cur.lastrowid
    db.commit()
    row = db.execute("SELECT * FROM posts WHERE id = ?", (post_id,)).fetchone()
    return jsonify({"ok": True, "post": row_to_post(row)}), 201


@app.route("/api/posts/<int:post_id>", methods=["DELETE"])
def api_delete_post(post_id):
    if not check_token():
        return jsonify({"error": "unauthorized"}), 401
    db = get_db()
    db.execute("DELETE FROM posts WHERE id = ?", (post_id,))
    db.commit()
    return jsonify({"ok": True})


@app.route("/api/settings")
def api_settings():
    rows = get_db().execute("SELECT key, value FROM settings").fetchall()
    return jsonify({r["key"]: r["value"] for r in rows})


@app.route("/api/settings", methods=["POST"])
def api_update_settings():
    if not check_token():
        return jsonify({"error": "unauthorized"}), 401
    data = request.get_json(silent=True) or {}
    db = get_db()
    for key in ("site_name", "tagline"):
        if key in data:
            db.execute(
                "INSERT INTO settings (key, value) VALUES (?, ?) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (key, str(data[key]).strip()),
            )
    db.commit()
    return jsonify({"ok": True})


@app.route("/api/health")
def api_health():
    return jsonify({"ok": True, "time": datetime.now().isoformat(timespec="seconds")})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "3000"))
    app.run(host="0.0.0.0", port=port, debug=False)
