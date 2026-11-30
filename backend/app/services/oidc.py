"""本平台作为 OAuth2 / OIDC 授权服务器
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import time
from typing import Any

from ..db import Db
from ..security.passwords import verify_password

CODE_TTL = 60.0
ACCESS_TTL = 3600.0
REFRESH_TTL = 30 * 86400.0

# client_secret 的存储前缀
SECRET_PREFIX = "sha256:"

# 当前支持的全部 scope
# 新增时要同步 well-known 的 scopes_supported
SUPPORTED_SCOPES = ("openid", "profile", "email", "touchfish:bind")


SCOPE_DESCRIPTIONS: dict[str, str] = {
    "openid": "确认身份（唯一账户标识）",
    "profile": "读取用户名与昵称",
    "email": "读取邮箱地址与验证状态",
    "touchfish:bind": "读取绑定 TouchFish 服务器账号信息（只读）",
}


class OidcError(Exception):
    """端点层统一转 OAuth2 error 或 302"""

    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _sha256(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _secret_hash(secret: str) -> str:
    return SECRET_PREFIX + hashlib.sha256(secret.encode("utf-8")).hexdigest()


def redirect_list(raw: str | None) -> list[str]:
    return [line.strip() for line in (raw or "").splitlines() if line.strip()]


def scope_list(raw: str | None) -> list[str]:
    return [item for item in (raw or "").split() if item]


def normalize_scopes(requested: str | None, allowed: str | None) -> str:
    """
    检查 scope
    """
    allowed_set = set(scope_list(allowed)) or set(SUPPORTED_SCOPES)
    requested_list = scope_list(requested)
    if not requested_list:
        requested_list = [item for item in ("openid", "profile", "email")
                          if item in allowed_set]
    unknown = [item for item in requested_list if item not in SUPPORTED_SCOPES]
    if unknown:
        raise OidcError("invalid_scope", f"不支持的 scope: {', '.join(unknown)}")
    denied = [item for item in requested_list if item not in allowed_set]
    if denied:
        raise OidcError("invalid_scope",
                        f"该客户端未获授权使用: {', '.join(denied)}")
    return " ".join(dict.fromkeys(requested_list))  # 去重并保持顺序


_UNSET: Any = object()


def public_view(row: Any) -> dict[str, Any]:
    """管理端列表用"""
    keys = row.keys()
    return {
        "client_id": row["client_id"],
        "name": row["client_name"],
        "redirect_uris": redirect_list(row["redirect_uris"]),
        "scopes": scope_list(row["scopes"]),
        "is_public": row["secret_hash"] is None,
        "enabled": bool(row["enabled"]),
        "created_at": row["created_at"],
        # owner_id 为 None 表示系统
        "owner_id": row["owner_id"],
        "owner_username": (
            row["owner_username"] if "owner_username" in keys else None
        ),
        "is_official": bool(row["is_official"]) if "is_official" in keys else False,
    }


def find_client(db: Db, client_id: str) -> Any | None:
    return db.query_one(
        "SELECT * FROM oauth_clients WHERE client_id = ?", (client_id,))


def find_client_with_owner(db: Db, client_id: str) -> Any | None:
    return db.query_one(
        "SELECT c.*, u.username AS owner_username FROM oauth_clients c"
        " LEFT JOIN users u ON u.id = c.owner_id WHERE c.client_id = ?",
        (client_id,),
    )


def list_clients(db: Db, owner_id: str | None = None) -> list[dict[str, Any]]:
    """owner_id 为 None 时返回全部（管理员）"""
    select = (
        "SELECT c.*, u.username AS owner_username FROM oauth_clients c"
        " LEFT JOIN users u ON u.id = c.owner_id"
    )
    if owner_id is None:
        rows = db.query(f"{select} ORDER BY c.created_at DESC")
    else:
        rows = db.query(
            f"{select} WHERE c.owner_id = ? ORDER BY c.created_at DESC",
            (owner_id,))
    return [public_view(row) for row in rows]


def _validate_redirect_uris(uris: list[str]) -> None:
    if not uris:
        raise OidcError("invalid_redirect_uri", "至少需要一个回调地址")
    for uri in uris:
        if not (uri.startswith("http://") or uri.startswith("https://")):
            raise OidcError("invalid_redirect_uri",
                            f"回调地址必须是 http(s) 绝对地址：{uri}")
        if "#" in uri:
            raise OidcError("invalid_redirect_uri",
                            f"回调地址不能带 fragment：{uri}")


def create_client(db: Db, name: str, redirect_uris: list[str],
                  scopes: list[str], public: bool,
                  owner_id: str | None = None,
                  is_official: bool = False) -> tuple[dict[str, Any], str | None]:
    """返回 (client_view, 明文 secret)。公开客户端 secret 为 None

    `owner_id` 为 None 表示管理员创建
    """
    name = (name or "").strip()
    if not name:
        raise OidcError("invalid_client_name", "客户端名称不能为空")
    _validate_redirect_uris(redirect_uris)

    wanted = [item for item in scopes if item] or ["openid", "profile", "email"]
    unknown = [item for item in wanted if item not in SUPPORTED_SCOPES]
    if unknown:
        raise OidcError("invalid_scope", f"不支持的 scope: {', '.join(unknown)}")
    if "openid" not in wanted:
        wanted.insert(0, "openid")

    client_id = "tf_" + secrets.token_hex(8)
    secret = None if public else secrets.token_urlsafe(32)
    now = time.time()
    db.execute(
        "INSERT INTO oauth_clients (id, client_id, client_name, secret_hash,"
        " redirect_uris, scopes, owner_id, is_official, enabled, created_at, updated_at)"
        " VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        (secrets.token_hex(12), client_id, name,
         None if public else _secret_hash(secret or ""),
         "\n".join(redirect_uris), " ".join(dict.fromkeys(wanted)),
         owner_id, 1 if is_official else 0, 1, now, now),
    )
    row = find_client_with_owner(db, client_id)
    return public_view(row), secret


def update_client(db: Db, client_id: str, name: str | None = None,
                  redirect_uris: list[str] | None = None,
                  scopes: list[str] | None = None,
                  enabled: bool | None = None,
                  owner_id: Any = _UNSET,
                  is_official: bool | None = None) -> dict[str, Any]:
    row = find_client(db, client_id)
    if row is None:
        raise OidcError("client_not_found", "客户端不存在", 404)

    updates: dict[str, Any] = {}
    if name is not None:
        if not name.strip():
            raise OidcError("invalid_client_name", "客户端名称不能为空")
        updates["client_name"] = name.strip()
    if redirect_uris is not None:
        _validate_redirect_uris(redirect_uris)
        updates["redirect_uris"] = "\n".join(redirect_uris)
    if scopes is not None:
        unknown = [item for item in scopes if item not in SUPPORTED_SCOPES]
        if unknown:
            raise OidcError("invalid_scope", f"不支持的 scope: {', '.join(unknown)}")
        if "openid" not in scopes:
            scopes = ["openid", *scopes]
        updates["scopes"] = " ".join(dict.fromkeys(scopes))
    if enabled is not None:
        updates["enabled"] = 1 if enabled else 0
    if owner_id is not _UNSET:
        if owner_id is None:
            updates["owner_id"] = None  # 收回成系统应用
        else:
            exists = db.query_one("SELECT 1 AS ok FROM users WHERE id = ?",
                                  (owner_id,))
            if exists is None:
                raise OidcError("user_not_found", "目标用户不存在", 404)
            updates["owner_id"] = owner_id
    if is_official is not None:
        updates["is_official"] = 1 if is_official else 0

    if updates:
        updates["updated_at"] = time.time()
        assignments = ", ".join(f"{key} = ?" for key in updates)
        db.execute(f"UPDATE oauth_clients SET {assignments} WHERE client_id = ?",
                   (*updates.values(), client_id))
    return public_view(find_client_with_owner(db, client_id))


def rotate_secret(db: Db, client_id: str) -> str:
    row = find_client(db, client_id)
    if row is None:
        raise OidcError("client_not_found", "客户端不存在", 404)
    if row["secret_hash"] is None:
        raise OidcError("public_client", "公开客户端没有 secret，请改用 PKCE", 400)
    secret = secrets.token_urlsafe(32)
    db.execute(
        "UPDATE oauth_clients SET secret_hash = ?, updated_at = ? WHERE client_id = ?",
        (_secret_hash(secret), time.time(), client_id),
    )
    return secret


def delete_client(db: Db, client_id: str) -> None:
    row = find_client(db, client_id)
    if row is None:
        raise OidcError("client_not_found", "客户端不存在", 404)
    now = time.time()
    # 只停用不删即可保留审计线索
    db.execute("UPDATE oauth_access_tokens SET revoked_at = ?"
               " WHERE client_id = ? AND revoked_at IS NULL", (now, client_id))
    db.execute("UPDATE oauth_refresh_tokens SET revoked_at = ?"
               " WHERE client_id = ? AND revoked_at IS NULL", (now, client_id))
    db.execute("DELETE FROM oauth_codes WHERE client_id = ?", (client_id,))
    db.execute("DELETE FROM oauth_clients WHERE client_id = ?", (client_id,))


def verify_client_secret(db: Db, client_id: str, secret: str) -> bool:
    """confidential 客户端的凭据校验。公开客户端一律 False（只能走 PKCE）。"""
    row = find_client(db, client_id)
    if row is None or row["secret_hash"] is None:
        return False
    stored = str(row["secret_hash"])
    if stored.startswith(SECRET_PREFIX):
        expected = hashlib.sha256(secret.encode("utf-8")).hexdigest()
        return hmac.compare_digest(stored[len(SECRET_PREFIX):], expected)
    if not verify_password(stored, secret):
        return False
    try:
        db.execute(
            "UPDATE oauth_clients SET secret_hash = ?, updated_at = ? WHERE client_id = ?",
            (_secret_hash(secret), time.time(), client_id),
        )
    except Exception:  # noqa: BLE001
        pass
    return True


# ---------------------------------------------------------------- 授权请求

def check_authorize_request(db: Db, client_id: str, redirect_uri: str,
                            response_type: str, scope: str | None,
                            code_challenge: str | None,
                            code_challenge_method: str | None,
                            state: str | None, nonce: str | None) -> dict[str, Any]:
    """校验 /authorize 的参数。任何一项不合法都必须**在跳转之前**失败——
    否则会把错误发到未验证的 redirect_uri 上（开放重定向）。
    """
    row = find_client(db, client_id)
    if row is None or not row["enabled"]:
        raise OidcError("invalid_client", "未知或已停用的客户端", 400)
    if response_type != "code":
        raise OidcError("unsupported_response_type", "只支持 response_type=code")
    if not redirect_uri or redirect_uri not in redirect_list(row["redirect_uris"]):
        raise OidcError("invalid_redirect_uri",
                        "回调地址与注册值不一致（必须逐字符相同）")

    method = (code_challenge_method or "").upper() or None
    challenge = (code_challenge or "").strip() or None
    if challenge is not None and method != "S256":
        # 只支持 S256
        raise OidcError("invalid_request", "code_challenge_method 只支持 S256")
    if challenge is None and row["secret_hash"] is None:
        raise OidcError("invalid_request", "公开客户端必须使用 PKCE（code_challenge）")

    return {
        "client": row,
        "client_id": client_id,
        "client_name": row["client_name"],
        "redirect_uri": redirect_uri,
        "scope": normalize_scopes(scope, row["scopes"]),
        "state": state,
        "nonce": nonce,
        "code_challenge": challenge,
        "code_challenge_method": method,
    }


def issue_code(db: Db, request: dict[str, Any], user_id: str) -> str:
    code = secrets.token_urlsafe(32)
    now = time.time()
    db.execute(
        "INSERT INTO oauth_codes (code_hash, client_id, user_id, redirect_uri,"
        " scope, code_challenge, code_challenge_method, nonce, created_at, expires_at)"
        " VALUES (?,?,?,?,?,?,?,?,?,?)",
        (_sha256(code), request["client_id"], user_id, request["redirect_uri"],
         request["scope"], request["code_challenge"],
         request["code_challenge_method"], request["nonce"],
         now, now + CODE_TTL),
    )
    return code


def _verify_pkce(challenge: str, method: str | None, verifier: str | None) -> bool:
    if not verifier:
        return False
    if len(verifier) < 43 or len(verifier) > 128:
        return False
    if (method or "S256").upper() != "S256":
        return False
    try:
        digest = hashlib.sha256(verifier.encode("ascii")).digest()
    except UnicodeEncodeError:
        # 非 ASCII 的 verifier
        return False
    return secrets.compare_digest(_b64url(digest), challenge)


def redeem_code(db: Db, client_id: str, code: str, redirect_uri: str,
                verifier: str | None) -> dict[str, Any]:
    """兑换授权码。成功即标记已用（重放会被拒绝）。"""
    row = db.query_one(
        "SELECT * FROM oauth_codes WHERE code_hash = ?", (_sha256(code),))
    if row is None:
        raise OidcError("invalid_grant", "授权码无效")
    if row["consumed_at"] is not None:
        raise OidcError("invalid_grant", "授权码已被使用")
    if row["expires_at"] < time.time():
        raise OidcError("invalid_grant", "授权码已过期")
    if row["client_id"] != client_id:
        raise OidcError("invalid_grant", "授权码不属于该客户端")
    if row["redirect_uri"] != redirect_uri:
        raise OidcError("invalid_grant", "redirect_uri 与授权时不一致")
    if row["code_challenge"] is not None:
        if not _verify_pkce(row["code_challenge"], row["code_challenge_method"],
                            verifier):
            raise OidcError("invalid_grant", "code_verifier 校验失败")
    # 没有 challenge 说明是机密客户端
    # 此时 PKCE 是可选的

    consumed = db.execute(
        "UPDATE oauth_codes SET consumed_at = ? WHERE code_hash = ?"
        " AND consumed_at IS NULL", (time.time(), _sha256(code)))
    if consumed == 0:  # 并发下的双花
        raise OidcError("invalid_grant", "授权码已被使用")

    return {"user_id": row["user_id"], "scope": row["scope"],
            "nonce": row["nonce"]}


# ---------------------------------------------------------------- 令牌签发

def _claims_for_user(db: Db, user_id: str, scope: str) -> dict[str, Any]:
    row = db.query_one(
        "SELECT id, username, display_name, email, email_key, status"
        " FROM users WHERE id = ?",
        (user_id,),
    )
    if row is None:
        raise OidcError("invalid_grant", "账号已不存在")
    claims: dict[str, Any] = {"sub": row["id"]}
    scopes = set(scope_list(scope))
    if "profile" in scopes:
        claims["preferred_username"] = row["username"]
        claims["name"] = row["display_name"] or row["username"]
    if "email" in scopes and row["email"]:
        claims["email"] = row["email"]
        # email_key 在"注册但未验证"时也会写入
        claims["email_verified"] = bool(row["email_key"]) and row["status"] != "pending"
    return claims


def issue_tokens(db: Db, keystore: Any, settings: Any, client_id: str,
                 user_id: str, scope: str,
                 nonce: str | None = None) -> dict[str, Any]:
    now = time.time()
    scopes = set(scope_list(scope))

    access = secrets.token_urlsafe(32)
    db.execute(
        "INSERT INTO oauth_access_tokens (token_hash, client_id, user_id, scope,"
        " created_at, expires_at) VALUES (?,?,?,?,?,?)",
        (_sha256(access), client_id, user_id, scope, now, now + ACCESS_TTL),
    )

    refresh = secrets.token_urlsafe(32)
    db.execute(
        "INSERT INTO oauth_refresh_tokens (token_hash, client_id, user_id, scope,"
        " created_at, expires_at) VALUES (?,?,?,?,?,?)",
        (_sha256(refresh), client_id, user_id, scope, now, now + REFRESH_TTL),
    )

    result: dict[str, Any] = {
        "access_token": access,
        "token_type": "Bearer",
        "expires_in": int(ACCESS_TTL),
        "refresh_token": refresh,
        "scope": scope,
    }

    if "openid" in scopes:
        claims: dict[str, Any] = {
            "iss": settings.issuer,
            "aud": client_id,
            "iat": int(now),
            "nbf": int(now),
            "exp": int(now + ACCESS_TTL),
            "jti": secrets.token_hex(16),
            "token_use": "id",
            "auth_time": int(now),
            **_claims_for_user(db, user_id, scope),
        }
        if nonce:
            claims["nonce"] = nonce
        result["id_token"] = keystore.sign(claims)

    return result


def resolve_access(db: Db, token: str) -> dict[str, Any]:
    row = db.query_one(
        "SELECT * FROM oauth_access_tokens WHERE token_hash = ?", (_sha256(token),))
    if row is None or row["revoked_at"] is not None or row["expires_at"] < time.time():
        raise OidcError("invalid_token", "访问令牌无效或已过期", 401)
    return row


#: touchfish:bind
BINDING_CLAIM_FIELDS = (
    "instance_id", "instance_name", "instance_url",
    "tfv5_uid", "tfv5_username", "bound_at",
)


def _binding_claims(db: Db, user_id: str) -> list[dict[str, Any]]:
    rows = db.query(
        "SELECT c.instance_id, i.display_name AS instance_name,"
        " i.base_url AS instance_url, c.tfv5_uid, c.tfv5_username, c.bound_at"
        " FROM connections c JOIN tfv5_instances i ON i.id = c.instance_id"
        " WHERE c.user_id = ? ORDER BY c.bound_at",
        (user_id,),
    )
    return [{field: row[field] for field in BINDING_CLAIM_FIELDS} for row in rows]


def userinfo(db: Db, token: str) -> dict[str, Any]:
    row = resolve_access(db, token)
    claims = _claims_for_user(db, row["user_id"], row["scope"])
    scopes = scope_list(row["scope"])
    if "touchfish:bind" in scopes:
        # 只读
        claims["touchfish_bindings"] = _binding_claims(db, row["user_id"])
    return claims


def rotate_refresh(db: Db, keystore: Any, settings: Any, client_id: str,
                   refresh_token: str) -> dict[str, Any]:
    row = db.query_one(
        "SELECT * FROM oauth_refresh_tokens WHERE token_hash = ?",
        (_sha256(refresh_token),))
    if row is None or row["revoked_at"] is not None:
        raise OidcError("invalid_grant", "刷新令牌无效")
    if row["expires_at"] < time.time():
        raise OidcError("invalid_grant", "刷新令牌已过期")
    if row["client_id"] != client_id:
        raise OidcError("invalid_grant", "刷新令牌不属于该客户端")

    revoked = db.execute(
        "UPDATE oauth_refresh_tokens SET revoked_at = ? WHERE token_hash = ?"
        " AND revoked_at IS NULL", (time.time(), _sha256(refresh_token)))
    if revoked == 0:
        raise OidcError("invalid_grant", "刷新令牌已被使用")

    return issue_tokens(db, keystore, settings, client_id, row["user_id"],
                        row["scope"])
