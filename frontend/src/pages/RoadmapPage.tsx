import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ReactFlow, { Background, Controls, Handle, Position, type Edge, type Node, type NodeProps } from "reactflow";
import "reactflow/dist/style.css";
import { Badge, Card, Empty, ErrorNote, Skeleton, STATUS_TONE, useApiGet } from "../components/ui";
import type { Roadmap, RoadmapNode } from "../types";

const NODE_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  completed: { bg: "#e2fbf6", border: "#14b8a0", text: "#0b6b5f" },
  in_progress: { bg: "#ecebff", border: "#635bff", text: "#4b44d6" },
  recommended: { bg: "#fff8dc", border: "#e2b800", text: "#7a5a00" },
  blocked: { bg: "#eef1fb", border: "#c9d1e8", text: "#5b6480" },
};

function SkillNode({ data }: NodeProps<{ node: RoadmapNode }>) {
  const colours = NODE_COLORS[data.node.status] ?? NODE_COLORS.blocked;
  return (
    <div
      style={{
        background: colours.bg,
        border: `1.5px solid ${colours.border}`,
        color: colours.text,
        borderRadius: 12,
        padding: "9px 12px",
        minWidth: 156,
        boxShadow: "0 6px 16px rgba(23,37,84,0.08)",
        fontSize: 12,
        fontWeight: 650,
      }}
    >
      <Handle type="target" position={Position.Left} style={{ background: colours.border, width: 6, height: 6 }} />
      <div>{data.node.name}</div>
      <div style={{ fontSize: 10, fontWeight: 500, opacity: 0.75, marginTop: 2 }}>
        {Math.round(data.node.coverage * 100)}% coverage · {data.node.status.replace("_", " ")}
      </div>
      <Handle type="source" position={Position.Right} style={{ background: colours.border, width: 6, height: 6 }} />
    </div>
  );
}

const nodeTypes = { skill: SkillNode };

export default function RoadmapPage() {
  const { data, error, loading } = useApiGet<Roadmap>("/careers/roadmap");
  const [chosen, setChosen] = useState<RoadmapNode | null>(null);

  const { nodes, edges } = useMemo(() => {
    if (!data) return { nodes: [] as Node[], edges: [] as Edge[] };
    const byDepth = new Map<number, RoadmapNode[]>();
    for (const node of data.nodes) {
      const list = byDepth.get(node.depth) ?? [];
      list.push(node);
      byDepth.set(node.depth, list);
    }
    const flowNodes: Node[] = [];
    for (const [depth, list] of byDepth) {
      list.forEach((node, index) => {
        flowNodes.push({
          id: node.slug,
          type: "skill",
          position: { x: depth * 230, y: index * 92 + depth * 12 },
          data: { node },
        });
      });
    }
    const flowEdges: Edge[] = data.edges.map((edge) => ({
      id: `${edge.from}-${edge.to}`,
      source: edge.from,
      target: edge.to,
      animated: data.nodes.find((node) => node.slug === edge.to)?.status === "recommended",
      style: { stroke: "#c9d1e8", strokeWidth: 1.5 },
    }));
    return { nodes: flowNodes, edges: flowEdges };
  }, [data]);

  useEffect(() => {
    if (data && data.nodes.length && !chosen) setChosen(data.nodes[0]);
  }, [data, chosen]);

  if (loading) return <div className="stack"><Skeleton height={140} /><Skeleton height={420} /></div>;
  if (error) return <ErrorNote error={error} />;
  if (!data) return <Empty title="No roadmap">Set a target role to generate a roadmap.</Empty>;

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Personal roadmap · {data.role.title}</div>
          <h1>Your prerequisite path</h1>
          <p className="lede">
            Generated from your evidence and the skill prerequisite graph. Completed nodes are met by verified records.
            Blocked nodes wait on a prerequisite.
          </p>
        </div>
        <div className="row">
          <Badge tone="violet">{Math.round(data.readiness)}% readiness</Badge>
          <Link to="/gaps" className="btn btn-ghost">Gap detail</Link>
        </div>
      </div>

      {data.cycles.length > 0 && <div className="callout warn">A prerequisite cycle was detected in the skill graph. Ask an administrator to fix the skill data.</div>}

      <div className="grid" style={{ gridTemplateColumns: "minmax(0, 1fr) 320px", alignItems: "start" }}>
        <Card className="flush" style={{ height: 560 }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            proOptions={{ hideAttribution: false }}
            onNodeClick={(_, node) => {
              const found = data.nodes.find((item) => item.slug === node.id);
              if (found) setChosen(found);
            }}
            onPaneClick={() => setChosen(null)}
          >
            <Background color="#dfe4f3" gap={22} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </Card>

        <div className="stack">
          <Card tight>
            <h3>Next recommended</h3>
            {data.next.length === 0 ? <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)" }}>No unblocked gap remains.</p> : (
              <ol style={{ paddingLeft: 18, color: "var(--muted)", fontSize: "var(--text-sm)" }}>
                {data.next.map((slug) => (
                  <li key={slug}>{data.nodes.find((node) => node.slug === slug)?.name ?? slug}</li>
                ))}
              </ol>
            )}
          </Card>

          <Card tight>
            {chosen ? (
              <div className="stack">
                <div className="spread">
                  <h3>{chosen.name}</h3>
                  <Badge tone={STATUS_TONE[chosen.status] ?? "neutral"}>{chosen.status.replace("_", " ")}</Badge>
                </div>
                <div style={{ fontSize: "var(--text-sm)", color: "var(--muted)" }}>
                  Coverage {Math.round(chosen.coverage * 100)}% · weight {chosen.weight.toFixed(2)} · depth {chosen.depth}
                </div>
                {chosen.prerequisites.length > 0 && (
                  <div>
                    <div className="stat-label">Prerequisites</div>
                    <div className="row">{chosen.prerequisites.map((slug) => <Badge key={slug} tone="neutral">{slug}</Badge>)}</div>
                  </div>
                )}
                {chosen.unlocks.length > 0 && (
                  <div>
                    <div className="stat-label">Unlocks</div>
                    <div className="row">{chosen.unlocks.map((slug) => <Badge key={slug} tone="violet">{slug}</Badge>)}</div>
                  </div>
                )}
                <div className="row">
                  <Link to="/assess" className="btn btn-primary btn-sm">Verify this skill</Link>
                  <Link to="/tutor" className="btn btn-ghost btn-sm">Study it</Link>
                </div>
              </div>
            ) : (
              <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)" }}>Select a node to see its prerequisites and what it unlocks.</p>
            )}
          </Card>

          <Card tight>
            <div className="row">
              <Badge tone="mint">completed {data.completed.length}</Badge>
              <Badge tone="violet">recommended {data.nodes.filter((node) => node.status === "recommended").length}</Badge>
              <Badge tone="neutral">blocked {data.blocked.length}</Badge>
            </div>
          </Card>
        </div>
      </div>

      <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{data.note}</p>
    </div>
  );
}
