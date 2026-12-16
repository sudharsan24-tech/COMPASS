"""MiniLM embedding service.

The model is loaded once per worker process from the local directory with
`local_files_only=True`. Text is embedded in batches and cached by hash so
repeated requests do not recompute.
"""

from __future__ import annotations

import hashlib
import logging
import threading
from collections import OrderedDict
from typing import Iterable, List, Optional, Sequence

import numpy as np

from ..core.config import settings

logger = logging.getLogger("compass.embeddings")

DIMENSION = 384


class EmbeddingService:
    """Thread-safe lazy wrapper around a sentence-transformers model."""

    def __init__(self, model_dir: Optional[str] = None) -> None:
        self._model_dir = model_dir or str(settings.minilm_dir)
        self._model = None
        self._lock = threading.Lock()
        self._cache: "OrderedDict[str, np.ndarray]" = OrderedDict()
        self._cache_limit = 4096
        self._load_error: Optional[str] = None

    # -- lifecycle --------------------------------------------------------
    @property
    def available(self) -> bool:
        return self._load() is not None

    def _load(self):
        if self._model is not None:
            return self._model
        with self._lock:
            if self._model is not None:
                return self._model
            try:
                from sentence_transformers import SentenceTransformer

                logger.info("Loading MiniLM from %s", self._model_dir)
                self._model = SentenceTransformer(
                    self._model_dir, device=settings.embedding_device, local_files_only=True
                )
                self._load_error = None
            except Exception as exc:  # pragma: no cover - depends on local files
                self._load_error = f"{type(exc).__name__}: {exc}"
                logger.error("MiniLM unavailable: %s", self._load_error)
                self._model = None
            return self._model

    @property
    def load_error(self) -> Optional[str]:
        return self._load_error

    # -- encoding ---------------------------------------------------------
    @staticmethod
    def _key(text: str) -> str:
        return hashlib.sha1(text.encode("utf-8")).hexdigest()

    def _cache_get(self, key: str) -> Optional[np.ndarray]:
        vector = self._cache.get(key)
        if vector is not None:
            self._cache.move_to_end(key)
        return vector

    def _cache_put(self, key: str, vector: np.ndarray) -> None:
        self._cache[key] = vector
        if len(self._cache) > self._cache_limit:
            self._cache.popitem(last=False)

    def embed(self, text: str) -> Optional[List[float]]:
        model = self._load()
        if model is None or not text or not text.strip():
            return None
        key = self._key(text)
        cached = self._cache_get(key)
        if cached is not None:
            return cached.tolist()
        vector = model.encode(
            [text], batch_size=settings.embedding_batch_size, normalize_embeddings=True, convert_to_numpy=True
        )[0].astype(np.float32)
        self._cache_put(key, vector)
        return vector.tolist()

    def embed_many(self, texts: Sequence[str]) -> List[Optional[List[float]]]:
        model = self._load()
        if model is None:
            return [None for _ in texts]
        results: List[Optional[List[float]]] = [None] * len(texts)
        pending: List[int] = []
        keys: List[str] = []
        for index, text in enumerate(texts):
            if not text or not text.strip():
                continue
            key = self._key(text)
            keys.append(key)
            cached = self._cache_get(key)
            if cached is not None:
                results[index] = cached.tolist()
            else:
                pending.append(index)
        if pending:
            vectors = model.encode(
                [texts[i] for i in pending],
                batch_size=settings.embedding_batch_size,
                normalize_embeddings=True,
                convert_to_numpy=True,
                show_progress_bar=False,
            )
            for position, index in enumerate(pending):
                vector = vectors[position].astype(np.float32)
                results[index] = vector.tolist()
                self._cache_put(self._key(texts[index]), vector)
        return results

    def warm(self) -> bool:
        return bool(self.embed("compass warmup"))


def cosine(a: Sequence[float], b: Sequence[float]) -> float:
    va = np.asarray(a, dtype=np.float32)
    vb = np.asarray(b, dtype=np.float32)
    if va.size == 0 or vb.size == 0 or va.size != vb.size:
        return 0.0
    na = float(np.linalg.norm(va))
    nb = float(np.linalg.norm(vb))
    if na == 0 or nb == 0:
        return 0.0
    return float(np.dot(va, vb) / (na * nb))


def best_match(query: Sequence[float], candidates: Iterable[Sequence[float]]) -> float:
    return max((cosine(query, candidate) for candidate in candidates), default=0.0)


service = EmbeddingService()
