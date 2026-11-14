"""
In-memory dual-key sliding-window rate limiter for RIDSS.
Thread-safe, zero external dependencies, 100% free.

Provides:
  1. Failed login lockout tracking (both by IP and by target email/username).
  2. Generic endpoint sliding-window rate limiting (e.g. telemetry & heavy exports).
"""
import threading
import time
from collections import defaultdict
from typing import Optional, Tuple


class SlidingWindowRateLimiter:
    """Thread-safe sliding-window rate limiter with automatic cleanup of expired hits."""

    def __init__(self):
        self._lock = threading.Lock()
        # map key -> list of float timestamps
        self._hits: defaultdict[str, list[float]] = defaultdict(list)
        # map key -> float timestamp until which key is locked
        self._cooldowns: dict[str, float] = {}

    def is_locked(self, key: str) -> Tuple[bool, int]:
        """Check if a key is under an active lockout. Returns (is_locked, retry_after_seconds)."""
        now = time.time()
        with self._lock:
            locked_until = self._cooldowns.get(key, 0.0)
            if locked_until > now:
                return True, max(1, int(locked_until - now))
            elif key in self._cooldowns:
                del self._cooldowns[key]
            return False, 0

    def record_failure(
        self,
        key: str,
        max_failures: int = 5,
        window_seconds: int = 60,
        lockout_seconds: int = 60,
    ) -> Tuple[bool, int]:
        """
        Record a failed attempt for `key`.
        If failures in `window_seconds` >= `max_failures`, sets a lockout for `lockout_seconds`.
        Returns (is_locked_now, retry_after_seconds).
        """
        now = time.time()
        with self._lock:
            # Clean old entries outside window
            cutoff = now - window_seconds
            timestamps = [t for t in self._hits[key] if t > cutoff]
            timestamps.append(now)
            self._hits[key] = timestamps

            if len(timestamps) >= max_failures:
                locked_until = now + lockout_seconds
                self._cooldowns[key] = locked_until
                self._hits[key] = []  # reset window once locked
                return True, lockout_seconds

            return False, 0

    def reset(self, key: str) -> None:
        """Reset failures and lockouts for a key upon successful authentication."""
        with self._lock:
            self._hits.pop(key, None)
            self._cooldowns.pop(key, None)

    def check_rate_limit(
        self,
        key: str,
        max_requests: int = 60,
        window_seconds: int = 60,
    ) -> Tuple[bool, int]:
        """
        Standard sliding-window check for general API endpoints.
        Returns (allowed, retry_after_seconds).
        If allowed is True, records the hit.
        If allowed is False, does not record hit and returns remaining window seconds.
        """
        now = time.time()
        with self._lock:
            cutoff = now - window_seconds
            timestamps = [t for t in self._hits[key] if t > cutoff]

            if len(timestamps) >= max_requests:
                oldest_hit = timestamps[0]
                retry_after = max(1, int((oldest_hit + window_seconds) - now))
                self._hits[key] = timestamps
                return False, retry_after

            timestamps.append(now)
            self._hits[key] = timestamps
            return True, 0


# Global singleton instances for RIDSS
auth_rate_limiter = SlidingWindowRateLimiter()
telemetry_rate_limiter = SlidingWindowRateLimiter()
