"""Client for the local Ollama chat API.

Qwen3 can emit a `thinking` field and may still wrap reasoning in  thinking tags
even with `think: false`. This client separates reasoning from the final answer,
never returns reasoning to students, and keeps the final answer when the model
puts it after a closing tag.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from dataclasses import dataclass, field
from typing import AsyncIterator, Dict, List, Optional

import httpx

from ..core.config import settings

logger = logging.getLogger("compass.ollama")

THINK_OPEN = " thinking"
THINK_CLOSE = "</think>"


@dataclass
class ChatResult:
    content: str
    reasoning: str = ""
    model: str = ""
    latency_ms: int = 0
    prompt_tokens: int = 0
    completion_tokens: int = 0
    degraded: bool = False
    error: Optional[str] = None


@dataclass
class ChatMessage:
    role: str
    content: str


def _strip_thinking(raw: str) -> tuple[str, str]:
    """Return (answer, reasoning). Handles unterminated tags."""
    reasoning_parts: List[str] = []
    answer = raw
    # A stray closing tag means the model wrote reasoning without an opening
    # tag. Everything before the closing tag is reasoning.
    if THINK_CLOSE in answer and THINK_OPEN not in answer:
        head, _, tail = answer.partition(THINK_CLOSE)
        reasoning_parts.append(head)
        answer = tail
    while THINK_OPEN in answer:
        start = answer.find(THINK_OPEN)
        end = answer.find(THINK_CLOSE, start)
        if end == -1:
            reasoning_parts.append(answer[start + len(THINK_OPEN) :])
            answer = answer[:start]
            break
        reasoning_parts.append(answer[start + len(THINK_OPEN) : end])
        answer = answer[:start] + answer[end + len(THINK_CLOSE) :]
    return answer.strip(), "\n".join(part.strip() for part in reasoning_parts if part.strip())


# Qwen3 sometimes writes its plan as plain text with no tags. These patterns
# identify planning paragraphs that must never reach a student.
PLANNING_PATTERNS = [
    r"^we (are|need|must|have|should|will|can|do|don't|start|write|use|cite|can't)",
    r"^the (student|user|question|context|retrieved|answer|response|instructions?|reply|output)",
    r"^(let me|let's|i need to|i should|i will|i'll|i must|i have to|i can|first,|firstly|okay|alright|so,|now,|then,)",
    r"^(retrieved context|student context|context|question|task|instructions?)\b",
    r"^(to answer|in order to|step \d|draft|plan|analysis|reasoning|note that|note:)",
    r"^(we're|we are) given",
    r"^(the answer should|the response should|output should|but note|however, in this)",
    r"^(direct answer|practical next step|cited sources|answer sentence)",
    r"^(as a sentence|as a short|we can do|we could|we should)",
    r"^(for the analogy|i think|check if|finally, ensure|ensure it|make sure)",
    r"^(so the answer|structure the answer|the answer should|first sentence|then, general)",
    r"^(hmm|okay|well|right|alright)\b",
    r"^(i need to|i'm |i am |my system prompt)",
    r"^(however, note that|note that the context|the context provided)",
]
PLANNING_RE = re.compile("|".join(PLANNING_PATTERNS), re.IGNORECASE)
PLACEHOLDER_RE = re.compile(r"\[(?!S\d+\])[^\]\n]{0,80}\]")
META_LINE_RE = re.compile(
    r"(the instructions? (say|says)|we are to|we need to (write|answer|cite)|the reply should|this reply|our reply|the model should)",
    re.IGNORECASE,
)
FINAL_MARKERS = re.compile(
    r"^(final answer|answer|my answer|response)\s*[:\-]\s*", re.IGNORECASE | re.MULTILINE
)


def strip_reasoning(text: str) -> str:
    """Remove untagged reasoning from a model reply.

    Strategy: if a final-answer marker exists, keep everything after it. Then
    drop leading paragraphs that look like planning. If that would remove the
    whole reply, keep the original text so a legitimate answer is not lost.
    """
    if not text:
        return text
    marker = FINAL_MARKERS.search(text)
    if marker and marker.start() > 0:
        text = text[marker.end() :].strip()

    text = PLACEHOLDER_RE.sub("", text)
    paragraphs = [part.strip() for part in re.split(r"\n\s*\n", text) if part.strip()]
    kept: List[str] = []
    dropping = True
    for paragraph in paragraphs:
        first_line = paragraph.splitlines()[0].strip()
        looks_like_plan = bool(PLANNING_RE.match(first_line)) or bool(META_LINE_RE.search(paragraph))
        if dropping and (looks_like_plan or (first_line.endswith("?") and len(first_line) < 120)):
            continue
        if looks_like_plan and len(paragraph) < 400:
            continue
        dropping = False
        kept.append(paragraph)
    cleaned = "\n\n".join(kept).strip()
    return cleaned if cleaned else ""


class OllamaClient:
    def __init__(
        self,
        base_url: Optional[str] = None,
        model: Optional[str] = None,
        timeout: Optional[int] = None,
        max_concurrency: Optional[int] = None,
    ) -> None:
        self.base_url = (base_url or settings.ollama_base_url).rstrip("/")
        self.model = model or settings.ollama_model
        self.timeout = timeout or settings.ollama_timeout_seconds
        self._semaphore = asyncio.Semaphore(max_concurrency or settings.ollama_max_concurrency)

    @property
    def chat_url(self) -> str:
        return f"{self.base_url}/api/chat"

    async def health(self) -> Dict[str, object]:
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                response = await client.get(f"{self.base_url}/api/tags")
                response.raise_for_status()
                models = [item.get("name") for item in response.json().get("models", [])]
            return {"reachable": True, "model_present": self.model in models, "models": models}
        except Exception as exc:
            return {"reachable": False, "model_present": False, "error": f"{type(exc).__name__}: {exc}"}

    def _payload(self, messages: List[ChatMessage], temperature: float, json_mode: bool) -> Dict[str, object]:
        payload: Dict[str, object] = {
            "model": self.model,
            "messages": [{"role": m.role, "content": m.content} for m in messages],
            "stream": False,
            "think": False,
            "options": {"temperature": temperature, "num_ctx": 4096, "num_predict": 700},
        }
        if json_mode:
            payload["format"] = "json"
        return payload

    async def chat(
        self,
        messages: List[ChatMessage],
        temperature: float = 0.3,
        json_mode: bool = False,
        retries: int = 1,
    ) -> ChatResult:
        started = time.perf_counter()
        last_error = None
        for attempt in range(retries + 1):
            try:
                async with self._semaphore:
                    async with httpx.AsyncClient(timeout=self.timeout) as client:
                        response = await client.post(self.chat_url, json=self._payload(messages, temperature, json_mode))
                        response.raise_for_status()
                        data = response.json()
                raw = (data.get("message") or {}).get("content", "")
                extra_reasoning = (data.get("message") or {}).get("thinking") or ""
                answer, reasoning = _strip_thinking(raw)
                answer = strip_reasoning(answer)
                combined_reasoning = "\n".join(part for part in [extra_reasoning, reasoning] if part)
                if not answer:
                    # The reply was only reasoning. Never show it to a student.
                    return ChatResult(
                        content="",
                        reasoning=combined_reasoning,
                        model=self.model,
                        latency_ms=int((time.perf_counter() - started) * 1000),
                        degraded=True,
                        error="Model returned reasoning without a final answer",
                    )
                return ChatResult(
                    content=answer,
                    reasoning=combined_reasoning,
                    model=self.model,
                    latency_ms=int((time.perf_counter() - started) * 1000),
                    prompt_tokens=int(data.get("prompt_eval_count") or 0),
                    completion_tokens=int(data.get("eval_count") or 0),
                )
            except Exception as exc:
                last_error = f"{type(exc).__name__}: {exc}"
                logger.warning("Ollama chat attempt %s failed: %s", attempt + 1, last_error)
                if attempt < retries:
                    await asyncio.sleep(0.6 * (attempt + 1))
        return ChatResult(
            content="",
            model=self.model,
            latency_ms=int((time.perf_counter() - started) * 1000),
            degraded=True,
            error=last_error or "Ollama request failed",
        )

    async def stream_chat(
        self,
        messages: List[ChatMessage],
        temperature: float = 0.3,
    ) -> AsyncIterator[str]:
        payload = self._payload(messages, temperature, json_mode=False)
        payload["stream"] = True
        try:
            async with self._semaphore:
                async with httpx.AsyncClient(timeout=self.timeout) as client:
                    async with client.stream("POST", self.chat_url, json=payload) as response:
                        response.raise_for_status()
                        async for line in response.aiter_lines():
                            if not line.strip():
                                continue
                            try:
                                data = json.loads(line)
                            except json.JSONDecodeError:
                                continue
                            piece = (data.get("message") or {}).get("content", "")
                            if piece:
                                # Streaming shows a cleaned view: reasoning tags
                                # are removed on the client and never surfaced.
                                cleaned, _ = _strip_thinking(piece)
                                if cleaned:
                                    yield cleaned
        except Exception as exc:
            logger.warning("Ollama stream failed: %s", exc)
            yield ""

    async def generate_json(self, system: str, user: str, temperature: float = 0.1) -> Optional[dict]:
        result = await self.chat(
            [ChatMessage("system", system), ChatMessage("user", user)], temperature=temperature, json_mode=True
        )
        if not result.content:
            return None
        try:
            return json.loads(_extract_json(result.content))
        except json.JSONDecodeError:
            logger.warning("Model returned invalid JSON")
            return None


def _extract_json(text: str) -> str:
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        return text[start : end + 1]
    return text


client = OllamaClient()
