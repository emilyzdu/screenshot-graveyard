"""Deterministic hiding of credential values in AI-written text (Phase 5A.2c).

Defense in depth behind the prompts' no-secrets rule. It is applied to
AI-generated descriptive text (the Epitaph's text, visible facts and guessed
purpose; action-plan rationales and clarification questions) before it is
stored, and again when stored AI text is served.

It only recognises:

* a value right after an explicit credential label ("password", "API key",
  "verification code", "recovery codes", "access token", ...), when the value
  is quoted, or follows ":", "=", "is" or "was" and looks like a secret (it
  contains a digit or a symbol, or is a long unbroken string); codes must
  contain a digit;
* a few unmistakable credential formats (``sk-`` style API keys, GitHub, AWS,
  Google, Slack and Stripe secret keys, JSON Web Tokens, ``Bearer`` tokens and
  PEM private-key blocks).

The label is kept and only the value is replaced, so the context stays
readable ("password: [credential hidden]"). :func:`contains_credential` is the
same check without rewriting, used to block external payloads. Ordinary numbers, dates, times,
formulas and addresses have no credential label and are left alone.

This is NOT a secret detector: an unlabelled password, or a format not listed
here, passes through. The prompts remain the first line of defense, and
nothing here changes the original screenshot.
"""
from __future__ import annotations

import re

HIDDEN = "[credential hidden]"

# Labels whose value is a word-like secret.
_SECRET_LABELS = (
    r"pass(?:word|wd|phrase)",
    r"api[ _-]?key",
    r"secret(?:[ _-]key)?",
    r"client[ _-]secret",
    r"(?:access|refresh|auth(?:orization)?|bearer|session|id)[ _-]token",
    r"session[ _-](?:id|key|cookie)",
    r"private[ _-]key",
    r"token",
)
# Labels whose value is a code (must contain a digit).
_CODE_LABELS = (
    r"pin(?:[ _-]code)?",
    r"passcode",
    r"one[ -]time[ -](?:pass)?(?:code|word)",
    r"otp",
    r"(?:verification|security|login|sign[ -]in|auth(?:entication)?|2fa|mfa|confirmation|access)[ -]code",
    r"(?:recovery|backup)[ -](?:codes?|keys?)",
)

_QUOTED = r"""(?:"[^"\n]{1,200}"|'[^'\n]{1,200}'|“[^”\n]{1,200}”|‘[^’\n]{1,200}’|`[^`\n]{1,200}`)"""
_SEP = r"""\s*(?:\(s\))?\s*(?:[:=]|\bis\b|\bwas\b)\s*"""
# An unquoted secret: no whitespace; a digit or symbol, or at least 12 characters.
# A function call ("get_token()") is code, not a value.
_NOT_A_CALL = r"""(?![^\s,;\]]*\()"""
_SECRET_WORD = _NOT_A_CALL + r"""(?=[^\s,;)\]]*(?:[0-9!@#$%^&*+=/~_.-]|[^\s,;)\]]{12}))[^\s,;)\]]{4,200}"""
# A code: letters/digits with optional hyphen groups, at least 4 long, at least one digit.
_CODE = r"""(?=[A-Za-z0-9-]{4,})(?=[A-Za-z0-9-]*\d)[A-Za-z0-9]{1,12}(?:-[A-Za-z0-9]{1,12}){0,3}\b"""

# After a bare space (no ":" or "is"), only a word with a digit or a strong
# symbol counts, so prose such as "password manager" or "reset-link" is kept.
_SPACED_SECRET_WORD = _NOT_A_CALL + r"""(?=[^\s,;)\]]*[0-9!@#$%^&*+=~])[^\s,;)\]]{4,200}"""
_LABELLED_SECRET = re.compile(
    rf"""(?P<label>\b(?:{'|'.join(_SECRET_LABELS)})\b)"""
    rf"""(?P<gap>(?:{_SEP})|\s+)(?P<value>{_QUOTED})"""
    rf"""|(?P<label2>\b(?:{'|'.join(_SECRET_LABELS)})\b)(?P<gap2>{_SEP})(?P<value2>{_SECRET_WORD})"""
    rf"""|(?P<label3>\b(?:{'|'.join(_SECRET_LABELS)})\b)(?P<gap3>\s+)(?P<value3>{_SPACED_SECRET_WORD})""",
    re.IGNORECASE,
)
# Digits shown in space-separated groups ("739 204"), only right after a code label.
_GROUPED_DIGITS = r"""\d{2,4}(?: \d{2,4}){1,3}\b"""
# Code mode: only quoted values after a label ("password = 'x'"), never an
# unquoted word, so identifiers and expressions in source code are kept.
_LABELLED_QUOTED = re.compile(
    rf"""(?P<label>\b(?:{'|'.join(_SECRET_LABELS + _CODE_LABELS)})\b)(?P<gap>{_SEP}|\s+)(?P<value>{_QUOTED})""",
    re.IGNORECASE,
)
_LABELLED_CODE = re.compile(
    rf"""(?P<label>\b(?:{'|'.join(_CODE_LABELS)})\b)(?P<gap>{_SEP}|\s+)"""
    rf"""(?P<value>{_QUOTED}|{_GROUPED_DIGITS}|{_CODE}(?:[\s,;]+{_CODE})*)""",
    re.IGNORECASE,
)
_FORMATS = re.compile(
    r"""-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|\Z)"""
    r"""|\bsk-(?:proj-|live-|test-|ant-)?[A-Za-z0-9_-]{16,}"""
    r"""|\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}"""
    r"""|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{20,}"""
    r"""|\bAKIA[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_-]{35}"""
    r"""|\bxox[abprs]-[A-Za-z0-9-]{10,}"""
    r"""|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}"""
    r"""|(?<=\bBearer )[A-Za-z0-9._~+/=-]{16,}""",
)


def _keep_label(match: re.Match[str]) -> str:
    for n in ("", "2", "3"):
        if match.group("label" + n) is not None:
            return match.group("label" + n) + match.group("gap" + n) + HIDDEN
    return HIDDEN  # pragma: no cover - one alternative always matches


def redact_secrets(text: str | None, *, code: bool = False) -> str | None:
    """Return ``text`` with recognisable credential values replaced by HIDDEN.

    ``code=True`` (source code shown in a screenshot) hides only the known
    formats and quoted values after a label, keeping identifiers and calls.
    """
    if not text:
        return text
    out = _FORMATS.sub(HIDDEN, text)
    keep = lambda m: m.group("label") + m.group("gap") + HIDDEN  # noqa: E731
    if code:
        return _LABELLED_QUOTED.sub(keep, out)
    out = _LABELLED_CODE.sub(keep, out)
    out = _LABELLED_SECRET.sub(_keep_label, out)
    return out


def contains_credential(text: str | None) -> bool:
    """True when ``text`` holds a value :func:`redact_secrets` would hide.

    Used to BLOCK, never to rewrite: text a person wrote, or an already
    reviewed payload, is refused rather than silently changed.
    """
    return bool(text) and redact_secrets(text) != text
