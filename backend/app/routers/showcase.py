"""
接入展示
"""
from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from ..deps import api_error, client_ip, user_agent
from ..runtime import get as get_runtime
from ..services import showcase as showcase_service
from ..services import site
from .admin import _require_admin

router = APIRouter()


class ShowcaseBody(BaseModel):
    name: str = Field(min_length=1, max_length=showcase_service.NAME_MAX)
    url: str = Field(min_length=1)
    description: str = Field(default="", max_length=showcase_service.DESC_MAX)
    favicon_url: str | None = None
    sort_order: int | None = None
    enabled: bool = True


class ShowcasePatch(BaseModel):
    name: str | None = Field(default=None, max_length=showcase_service.NAME_MAX)
    url: str | None = None
    description: str | None = Field(
        default=None, max_length=showcase_service.DESC_MAX)
    favicon_url: str | None = None
    sort_order: int | None = None
    enabled: bool | None = None


def _enabled_flag() -> bool:
    runtime = get_runtime()
    return bool(site.get_value(runtime.db, runtime.settings, "showcase_enabled"))


@router.get("/api/showcase")
def public_showcase():
    runtime = get_runtime()
    enabled = _enabled_flag()
    items = showcase_service.list_all(runtime.db, include_disabled=False) if enabled else []
    return JSONResponse({"enabled": enabled, "items": items})


@router.get("/api/admin/showcase")
def admin_list(request: Request):
    _, error = _require_admin(request)
    if error:
        return error
    runtime = get_runtime()
    return JSONResponse({
        "enabled": _enabled_flag(),
        "items": showcase_service.list_all(runtime.db, include_disabled=True),
    })


@router.post("/api/admin/showcase")
def admin_create(body: ShowcaseBody, request: Request):
    runtime = get_runtime()
    user, error = _require_admin(request)
    if error:
        return error
    try:
        item = showcase_service.create(
            runtime.db, body.name, body.url, body.description,
            body.favicon_url, body.sort_order, body.enabled)
    except showcase_service.ShowcaseError as exc:
        return api_error(exc.status, exc.code, exc.message)
    runtime.db.audit("admin.showcase_create", user["user_id"],
                     client_ip(request), user_agent(request),
                     detail=item["name"])
    return JSONResponse({"item": item}, status_code=201)


@router.put("/api/admin/showcase/{item_id}")
def admin_update(item_id: str, body: ShowcasePatch, request: Request):
    runtime = get_runtime()
    user, error = _require_admin(request)
    if error:
        return error
    try:
        item = showcase_service.update(
            runtime.db, item_id,
            name=body.name, description=body.description, url=body.url,
            favicon_url=body.favicon_url, sort_order=body.sort_order,
            enabled=body.enabled)
    except showcase_service.ShowcaseError as exc:
        return api_error(exc.status, exc.code, exc.message)
    runtime.db.audit("admin.showcase_update", user["user_id"],
                     client_ip(request), user_agent(request),
                     detail=item["name"])
    return JSONResponse({"item": item})


@router.delete("/api/admin/showcase/{item_id}")
def admin_delete(item_id: str, request: Request):
    runtime = get_runtime()
    user, error = _require_admin(request)
    if error:
        return error
    try:
        showcase_service.delete(runtime.db, item_id)
    except showcase_service.ShowcaseError as exc:
        return api_error(exc.status, exc.code, exc.message)
    runtime.db.audit("admin.showcase_delete", user["user_id"],
                     client_ip(request), user_agent(request),
                     detail=item_id)
    return JSONResponse({"ok": True})
