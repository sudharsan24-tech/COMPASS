# Algorithms in industry systems

Source: https://en.wikipedia.org/wiki/Dijkstra%27s_algorithm
Licence: COMPASS original summary (CC BY 4.0), derived from public algorithm references
Note: Authored for COMPASS. No proprietary system details are described.

## Why algorithmic choices matter

Production systems choose data structures and algorithms to meet latency, memory and cost budgets. The academic question "what is the complexity" becomes "what happens at ten times the data".

## Shortest path in routing and logistics

Dijkstra's algorithm finds the shortest path from one node to all others when edge weights are non-negative. It grows a settled set from the source and always expands the pending node with the smallest known distance, usually with a min-heap.

Where it appears:
- Road routing and delivery sequencing.
- Network packet routing protocols.
- Game pathfinding on weighted grids.
- Dependency and cost minimisation problems.

Bellman-Ford handles negative weights and can detect negative cycles, at higher cost. Real routing services add constraints that plain Dijkstra does not model: turn restrictions, traffic over time, vehicle size and live updates. Those services use variants or preprocessing rather than textbook Dijkstra.

## Complexity in practice

A hash map gives expected constant time lookup, but a bad hash function or a high load factor turns it into linear scans. A balanced tree gives logarithmic operations with ordered traversal. Choosing between them depends on whether ordering matters and how the data grows.

## What to build to demonstrate the skill

Build a small route planner over a public OpenStreetMap extract or a synthetic graph, compare Dijkstra with breadth first search on unweighted edges, and report measured runtimes for three graph sizes. Publish the code, the measurement table and a short explanation of the trade-offs.

Numbers you measure are evidence. A claim such as "optimised by 10x" without a measurement is not.
