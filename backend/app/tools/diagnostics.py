"""Bounded diagnostic codes. Provider text and identifiers are never persisted."""

import re
from typing import Any

CATEGORIES = frozenset({
    "not_sent", "timeout", "connection_lost", "http_error",
    "tool_reported_failure", "malformed_response", "unexpected",
})

REASON_CODES = frozenset({
    # Google APIs
    "insufficientPermissions", "ACCESS_TOKEN_SCOPE_INSUFFICIENT", "PERMISSION_DENIED", "forbidden",
    "notFound", "NOT_FOUND", "invalid", "INVALID_ARGUMENT", "required", "badRequest", "FAILED_PRECONDITION",
    "UNAUTHENTICATED", "authError", "unauthorized", "invalid_grant", "invalid_token", "rateLimitExceeded",
    "userRateLimitExceeded", "quotaExceeded", "RESOURCE_EXHAUSTED", "backendError", "timeRangeEmpty",
    "duplicate", "conflict", "deleted", "invalidParameter", "requiredAccessLevel",
    # Notion
    "validation_error", "object_not_found", "restricted_resource", "conflict_error", "rate_limited",
    "unauthorized", "internal_server_error", "service_unavailable",
    # Composio (generic)
    "TOOL_EXECUTION_FAILED", "VALIDATION_ERROR", "CONNECTED_ACCOUNT_NOT_FOUND", "INVALID_ARGUMENTS",
})

_ERROR_CODES = frozenset({400, 401, 403, 404, 408, 409, 422, 429, 500, 502, 503, 504, 1803})
_ERROR_SLUGS = frozenset({"ToolRouter_ToolExecutionFailed", "Forbidden", "Unauthorized"})


def build_diagnostic(category: str, *, http_status: int | None = None, body: Any = None) -> dict[str, Any]:
    diagnostic: dict[str, Any] = {"category": category if category in CATEGORIES else "unexpected"}
    if type(http_status) is int and 100 <= http_status <= 599:
        diagnostic["http_status"] = http_status
    if not isinstance(body, dict):
        return diagnostic
    error = body.get("error")
    if isinstance(error, dict):
        code = error.get("code")
        if type(code) is int and code in _ERROR_CODES:
            diagnostic["error_code"] = code
        slug = error.get("slug")
        if isinstance(slug, str) and slug in _ERROR_SLUGS:
            diagnostic["error_slug"] = slug
        texts = [error.get("message"), error.get("suggested_fix")]
    else:
        texts = [error]
    # Keep only the recognized vocabulary, never its surrounding message.
    reasons = {word for text in texts if isinstance(text, str)
               for word in re.findall(r"[A-Za-z_]+", text[:4096]) if word in REASON_CODES}
    if reasons:
        diagnostic["reasons"] = sorted(reasons)[:5]
    return diagnostic
