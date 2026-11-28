"""Read-only scope checks for the exact pinned tool and connected account."""

from dataclasses import dataclass


@dataclass(frozen=True)
class ScopeCheck:
    status: str
    reason: str | None = None

    @property
    def ok(self) -> bool:
        return self.status == "satisfied"


def check_scopes(
    requirements: tuple[frozenset[str], ...] | None, granted: frozenset[str] | None,
) -> ScopeCheck:
    if requirements is None:
        return ScopeCheck("unverifiable", "the tool's scope requirements could not be verified")
    if granted is None:
        return ScopeCheck("unverifiable", "the app did not report which permissions were granted")
    if any(not (group & granted) for group in requirements):
        return ScopeCheck("missing")
    return ScopeCheck("satisfied")


def describe(check: ScopeCheck, app_label: str) -> str:
    # The app label and reason are local constants. Never echo reported scopes.
    if check.status == "missing":
        return f"Nothing was sent. Reconnect {app_label} with an authorization configuration that grants the required permissions."
    return f"Nothing was sent: {check.reason} for {app_label}. Verify the authorization configuration or reconnect the account."
