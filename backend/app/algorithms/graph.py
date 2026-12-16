"""Skill prerequisite graph: cycle detection, topological order and roadmap
prioritisation."""

from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass, field
from typing import Dict, Iterable, List, Sequence, Set, Tuple


class CycleError(ValueError):
    pass


def detect_cycles(edges: Iterable[Tuple[str, str]]) -> List[List[str]]:
    """Return cycles in a directed graph.

    `edges` are (prerequisite, dependent) pairs. Uses an iterative depth first
    search with a recursion stack so large graphs cannot overflow Python's
    stack.
    """
    adjacency: Dict[str, List[str]] = defaultdict(list)
    nodes: Set[str] = set()
    for source, target in edges:
        adjacency[source].append(target)
        nodes.update((source, target))

    WHITE, GREY, BLACK = 0, 1, 2
    colour = {node: WHITE for node in nodes}
    cycles: List[List[str]] = []

    for start in nodes:
        if colour[start] != WHITE:
            continue
        stack: List[Tuple[str, int]] = [(start, 0)]
        path: List[str] = []
        while stack:
            node, index = stack.pop()
            if index == 0:
                colour[node] = GREY
                path.append(node)
            children = adjacency.get(node, [])
            if index < len(children):
                stack.append((node, index + 1))
                child = children[index]
                if colour.get(child) == WHITE:
                    stack.append((child, 0))
                elif colour.get(child) == GREY:
                    if child in path:
                        cycles.append(path[path.index(child) :] + [child])
            else:
                colour[node] = BLACK
                path.pop()
    return cycles


@dataclass
class RoadmapNode:
    slug: str
    name: str
    status: str  # completed | in_progress | recommended | blocked
    priority: float
    depth: int
    weight: float
    unlocks: List[str] = field(default_factory=list)
    prerequisites: List[str] = field(default_factory=list)
    coverage: float = 0.0


def topological_order(nodes: Sequence[str], prerequisites: Dict[str, List[str]]) -> List[str]:
    """Kahn's algorithm restricted to `nodes`, ignoring prerequisites outside
    the set. Raises CycleError when the subgraph is cyclic."""
    node_set = set(nodes)
    indegree = {node: 0 for node in nodes}
    children: Dict[str, List[str]] = defaultdict(list)
    for node in nodes:
        for prereq in prerequisites.get(node, []):
            if prereq in node_set:
                indegree[node] += 1
                children[prereq].append(node)
    queue = deque(sorted(node for node, degree in indegree.items() if degree == 0))
    order: List[str] = []
    while queue:
        node = queue.popleft()
        order.append(node)
        for child in sorted(children[node]):
            indegree[child] -= 1
            if indegree[child] == 0:
                queue.append(child)
    if len(order) != len(node_set):
        remaining = sorted(node_set - set(order))
        raise CycleError(f"Cycle detected among: {', '.join(remaining[:8])}")
    return order


def build_roadmap(
    required: Dict[str, Dict[str, object]],
    prerequisites: Dict[str, List[str]],
    prerequisites_of: Dict[str, List[str]],
    student_levels: Dict[str, int],
    top_n: int = 18,
) -> Dict[str, object]:
    """Build a prioritised roadmap.

    required: slug -> {name, weight, required_level, coverage}
    prerequisites: slug -> list of prerequisite slugs (inside or outside role)
    prerequisites_of: reverse index
    """
    slugs = list(required.keys())
    order = topological_order(slugs + _external_prereqs(slugs, prerequisites), prerequisites)

    depth_cache: Dict[str, int] = {}

    def depth_of(slug: str, trail: Set[str] | None = None) -> int:
        if slug in depth_cache:
            return depth_cache[slug]
        trail = set() if trail is None else trail
        if slug in trail:
            return 0
        trail.add(slug)
        prereqs = [p for p in prerequisites.get(slug, []) if p in required]
        depth = 0 if not prereqs else 1 + max(depth_of(p, trail) for p in prereqs)
        depth_cache[slug] = depth
        return depth

    nodes: List[RoadmapNode] = []
    for slug in slugs:
        info = required[slug]
        coverage = float(info.get("coverage", 0.0))
        weight = float(info.get("weight", 1.0))
        level = student_levels.get(slug, 0)
        required_level = int(info.get("required_level", 3))
        if coverage >= 0.999:
            status = "completed"
        elif level > 0:
            status = "in_progress"
        else:
            open_prereqs = [
                p for p in prerequisites.get(slug, []) if p in required and float(required[p].get("coverage", 0.0)) < 0.999
            ]
            status = "blocked" if open_prereqs else "recommended"
        priority = weight * (1 - coverage)
        nodes.append(
            RoadmapNode(
                slug=slug,
                name=str(info.get("name", slug)),
                status=status,
                priority=round(priority, 4),
                depth=depth_of(slug),
                weight=weight,
                unlocks=sorted(p for p in prerequisites_of.get(slug, []) if p in required),
                prerequisites=sorted(p for p in prerequisites.get(slug, []) if p in required),
                coverage=round(coverage, 3),
            )
        )

    # Recommended order: eligible nodes first, higher priority and shallower
    # depth first. Blocked nodes stay listed but are not suggested next.
    eligible = [node for node in nodes if node.status in ("recommended", "in_progress")]
    eligible.sort(key=lambda node: (-node.priority, node.depth, node.name))
    blocked = [node for node in nodes if node.status == "blocked"]
    completed = [node for node in nodes if node.status == "completed"]

    edge_pairs = [
        (prereq, node.slug)
        for node in nodes
        for prereq in node.prerequisites
        if prereq in required
    ]

    return {
        "order": order,
        "nodes": nodes[:top_n],
        "next": [node.slug for node in eligible[:5]],
        "blocked": [node.slug for node in blocked],
        "completed": [node.slug for node in completed],
        "edges": edge_pairs,
        "cycles": detect_cycles(edge_pairs),
    }


def _external_prereqs(slugs: List[str], prerequisites: Dict[str, List[str]]) -> List[str]:
    found: List[str] = []
    for slug in slugs:
        for prereq in prerequisites.get(slug, []):
            if prereq not in slugs and prereq not in found:
                found.append(prereq)
    # External prerequisites may have their own prerequisites; expand one level
    # more so the topological order is stable.
    extra: List[str] = []
    for slug in found:
        for prereq in prerequisites.get(slug, []):
            if prereq not in slugs and prereq not in found and prereq not in extra:
                extra.append(prereq)
    return found + extra
