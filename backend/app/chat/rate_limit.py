"""An in-memory limit on chat turns, so a public deployment can't run up the LLM bill.

Login is not real yet, so turns are counted per client IP address, plus a total
for all clients as a backstop (an IP header can be forged). The app runs one
worker, so memory is a fine place to keep the counts.
"""

import math
import threading
import time
from collections import deque
from collections.abc import Callable

WINDOW_SECONDS = 3600.0


class RateLimiter:
    """Allows `per_client` turns per client and `total` turns overall in any hour."""

    def __init__(
        self,
        per_client: int,
        total: int,
        window: float = WINDOW_SECONDS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.per_client = per_client
        self.total = total
        self.window = window
        self._clock = clock
        self._lock = threading.Lock()  # sync routes run in a thread pool
        self._clients: dict[str, deque[float]] = {}
        self._all: deque[float] = deque()

    def acquire(self, client: str) -> float | None:
        """Records a turn and returns None, or returns the seconds to wait if over a limit."""
        with self._lock:
            now = self._clock()
            self._expire(now)
            mine = self._clients.setdefault(client, deque())
            full = [
                q
                for q, limit in ((mine, self.per_client), (self._all, self.total))
                if len(q) >= limit
            ]
            if full:
                return max(q[0] + self.window - now for q in full)
            mine.append(now)
            self._all.append(now)
            return None

    def _expire(self, now: float) -> None:
        cutoff = now - self.window
        while self._all and self._all[0] <= cutoff:
            self._all.popleft()
        for client in list(self._clients):
            turns = self._clients[client]
            while turns and turns[0] <= cutoff:
                turns.popleft()
            if not turns:
                del self._clients[client]


def retry_after(seconds: float) -> str:
    """A Retry-After header value: whole seconds, at least 1."""
    return str(max(1, math.ceil(seconds)))
