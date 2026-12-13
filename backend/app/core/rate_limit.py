import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict
from fastapi import HTTPException, status


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding window rate limiter for auth protection."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    def check_and_record(
        self,
        bucket: str,
        identifier: str,
        max_attempts: int,
        window_seconds: int,
        error_message: str = "Too many requests. Please wait before trying again.",
    ) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        key = f"{bucket}:{identifier}"

        with self._lock:
            queue = self._hits[key]
            while queue and queue[0] <= cutoff:
                queue.popleft()

            if len(queue) >= max_attempts:
                retry_after = max(1, int(queue[0] + window_seconds - now))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail={
                        "error": {
                            "code": "RATE_LIMITED",
                            "message": f"{error_message} Retry in {retry_after}s.",
                            "retry_after_seconds": retry_after,
                        }
                    },
                    headers={"Retry-After": str(retry_after)},
                )

            queue.append(now)

    def clear(self) -> None:
        with self._lock:
            self._hits.clear()


auth_rate_limiter = SlidingWindowRateLimiter()
