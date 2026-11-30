"""
接入展示
"""
from __future__ import annotations

import secrets
import time
from typing import Any
from urllib.parse import urlparse

from ..db import Db

NAME_MAX = 48
DESC_MAX = 120
URL_MAX = 512


class ShowcaseError(ValueError):
    def __init__(self, code: str, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _http_url(raw: str | None, field: str, required: bool) -> str | None:
    value = (raw or "").strip()
    if not value:
        if required:
            raise ShowcaseError("invalid_url", f"{field}不能为空")
        return None
    if len(value) > URL_MAX:
        raise ShowcaseError("invalid_url", f"{field}过长（上限 {URL_MAX} 字符）")
    parsed = urlparse(value)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ShowcaseError("invalid_url", f"{field}必须是 http(s) 绝对地址")
    return value


def public_view(row: Any) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "description": row["description"] or "",
        "url": row["url"],
        "favicon_url": row["favicon_url"] or None,
        "sort_order": int(row["sort_order"] or 0),
        "enabled": bool(row["enabled"]),
    }


def list_all(db: Db, include_disabled: bool = True) -> list[dict[str, Any]]:
    if include_disabled:
        rows = db.query(
            "SELECT * FROM showcase_sites ORDER BY sort_order ASC, created_at ASC")
    else:
        rows = db.query(
            "SELECT * FROM showcase_sites WHERE enabled = 1"
            " ORDER BY sort_order ASC, created_at ASC")
    return [public_view(row) for row in rows]


def find(db: Db, item_id: str) -> Any | None:
    return db.query_one("SELECT * FROM showcase_sites WHERE id = ?", (item_id,))


def create(db: Db, name: str, url: str, description: str = "",
           favicon_url: str | None = None,
           sort_order: int | None = None,
           enabled: bool = True) -> dict[str, Any]:
    name = (name or "").strip()
    if not name:
        raise ShowcaseError("invalid_name", "站点名称不能为空")
    if len(name) > NAME_MAX:
        raise ShowcaseError("invalid_name", f"站点名称过长（上限 {NAME_MAX} 字符）")
    description = (description or "").strip()
    if len(description) > DESC_MAX:
        raise ShowcaseError("invalid_description",
                            f"简介过长（上限 {DESC_MAX} 字符）")
    clean_url = _http_url(url, "站点链接", required=True)
    clean_icon = _http_url(favicon_url, "图标地址", required=False)

    now = time.time()
    if sort_order is None:
        row = db.query_one("SELECT MAX(sort_order) AS m FROM showcase_sites")
        sort_order = int(row["m"] or 0) + 10 if row else 0

    item_id = secrets.token_hex(8)
    db.execute(
        "INSERT INTO showcase_sites (id, name, description, url, favicon_url,"
        " sort_order, enabled, created_at, updated_at)"
        " VALUES (?,?,?,?,?,?,?,?,?)",
        (item_id, name, description, clean_url, clean_icon,
         int(sort_order), 1 if enabled else 0, now, now),
    )
    return public_view(find(db, item_id))


def update(db: Db, item_id: str, *, name: str | None = None,
           description: str | None = None, url: str | None = None,
           favicon_url: str | None = None, sort_order: int | None = None,
           enabled: bool | None = None) -> dict[str, Any]:
    row = find(db, item_id)
    if row is None:
        raise ShowcaseError("not_found", "条目不存在", 404)

    updates: dict[str, Any] = {}
    if name is not None:
        cleaned = name.strip()
        if not cleaned:
            raise ShowcaseError("invalid_name", "站点名称不能为空")
        if len(cleaned) > NAME_MAX:
            raise ShowcaseError("invalid_name",
                                f"站点名称过长（上限 {NAME_MAX} 字符）")
        updates["name"] = cleaned
    if description is not None:
        cleaned = description.strip()
        if len(cleaned) > DESC_MAX:
            raise ShowcaseError("invalid_description",
                                f"简介过长（上限 {DESC_MAX} 字符）")
        updates["description"] = cleaned
    if url is not None:
        updates["url"] = _http_url(url, "站点链接", required=True)
    if favicon_url is not None:
        updates["favicon_url"] = _http_url(favicon_url, "图标地址", required=False)
    if sort_order is not None:
        updates["sort_order"] = int(sort_order)
    if enabled is not None:
        updates["enabled"] = 1 if enabled else 0

    if updates:
        updates["updated_at"] = time.time()
        assignments = ", ".join(f"{key} = ?" for key in updates)
        db.execute(
            f"UPDATE showcase_sites SET {assignments} WHERE id = ?",
            (*updates.values(), item_id),
        )
    return public_view(find(db, item_id))


def delete(db: Db, item_id: str) -> None:
    if find(db, item_id) is None:
        raise ShowcaseError("not_found", "条目不存在", 404)
    db.execute("DELETE FROM showcase_sites WHERE id = ?", (item_id,))
