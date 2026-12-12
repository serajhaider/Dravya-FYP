from collections import defaultdict, deque
from datetime import datetime, timezone
from threading import Lock
from fastapi import HTTPException, status


class SlidingWindowRateLimiter:
    """In-memory per-key sliding-window rate limiter for auth and AI endpoints."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, limit: int, window_seconds: int = 60) -> None:
        now = datetime.now(timezone.utc).timestamp()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Rate limit exceeded. Please wait briefly before trying again.",
                )
            bucket.append(now)


rate_limiter = SlidingWindowRateLimiter()
