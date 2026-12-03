"""
Shared text normalization and validation helpers for RIDSS schemas.
Mirrors frontend Zod validation primitives cleanly.
"""
import re
from typing import Optional

_CONTROL_CHAR_RE = re.compile(r"[\x00-\x1f\x7f]")


def normalize_and_validate_text(
    value: Optional[str],
    *,
    field_label: str,
    min_len: int = 1,
    max_len: int = 500,
    required: bool = True,
) -> Optional[str]:
    """Trim whitespace, reject control characters, and enforce length limits."""
    if value is None:
        if required:
            raise ValueError(f"{field_label} is required.")
        return None

    cleaned = value.strip()
    if _CONTROL_CHAR_RE.search(cleaned):
        raise ValueError(f"{field_label} cannot contain control characters.")

    if not cleaned:
        if required:
            raise ValueError(f"{field_label} is required.")
        return None

    if len(cleaned) < min_len:
        raise ValueError(f"{field_label} must be at least {min_len} characters.")
    if len(cleaned) > max_len:
        raise ValueError(f"{field_label} cannot exceed {max_len} characters.")
    return cleaned
