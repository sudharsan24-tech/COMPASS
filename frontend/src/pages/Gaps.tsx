import { Link } from "react-router-dom";
import { Badge, Card, Empty, ErrorNote, Progress, Skeleton, STATUS_TONE, useApiGet } from "../components/ui";
import type { Gap } from "../types";

interface GapResponse {
  role_slug: string;
  role_title: string;
  readiness: number;
  counts: Record<string, number>;
  total_gaps: number;
  gaps: Gap[];
  note: string;
}

export default function Gaps() {
  const { data, error, loading } = useApiGet<GapResponse>("/careers/gaps");

  if (loading) return <div className="stack"><Skeleton height={120} /><Skeleton height={300} /></div>;
  if (error) return <ErrorNote error={error} />;
  if (!data) return <Empty title="No gap analysis">Set a target role first.</Empty>;

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Skill gap analysis</div>
          <h1>{data.role_title}</h1>
          <p className="lede">
            Priority combines the skill weight in the role, how much coverage is missing, and how many other required
            skills that gap unlocks through prerequisites.
          </p>
        </div>
        <div className="row">
          <Badge tone="violet">{Math.round(data.readiness)}% readiness</Badge>
          <Link to="/roadmap" className="btn btn-ghost">Roadmap</Link>
        </div>
      </div>

      <div className="grid cols-4">
        <div className="stat"><div className="stat-label">Verified</div><div className="stat-value">{data.counts.verified ?? 0}</div></div>
        <div className="stat"><div className="stat-label">Partial</div><div className="stat-value">{data.counts.partially_demonstrated ?? 0}</div></div>
        <div className="stat"><div className="stat-label">Missing</div><div className="stat-value">{data.counts.missing ?? 0}</div></div>
        <div className="stat"><div className="stat-label">No evidence</div><div className="stat-value">{data.counts.unknown ?? 0}</div></div>
      </div>

      {data.gaps.length === 0 ? (
        <Card><Empty title="No gaps recorded">Every required skill has full evidence. Add a stretch role to keep growing.</Empty></Card>
      ) : (
        <div className="stack">
          {data.gaps.map((gap, index) => (
            <Card key={gap.slug}>
              <div className="spread" style={{ alignItems: "flex-start", flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 320px" }}>
                  <div className="row">
                    <Badge tone="neutral">#{index + 1}</Badge>
                    <h3>{gap.name}</h3>
                    <Badge tone={STATUS_TONE[gap.classification] ?? "neutral"}>{gap.classification.replace(/_/g, " ")}</Badge>
                  </div>
                  <div style={{ marginTop: 10, maxWidth: 420 }}>
                    <Progress value={(gap.student_level / Math.max(gap.required_level, 1)) * 100} label={`Level ${gap.student_level} of ${gap.required_level} required`} />
                  </div>
                  {gap.unlocks.length > 0 && (
                    <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)", marginTop: 8 }}>
                      Unlocks: {gap.unlocks.join(", ")}
                    </p>
                  )}
                </div>
                <div style={{ textAlign: "right", minWidth: 220 }}>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>Priority score</div>
                  <div style={{ fontWeight: 800, fontSize: "1.4rem", color: "var(--navy)" }}>{gap.priority.toFixed(2)}</div>
                  {gap.resource && (
                    <a className="btn btn-ghost btn-sm" href={gap.resource.url} target="_blank" rel="noreferrer" style={{ marginTop: 6 }}>
                      {gap.resource.cost === "free" ? "Free resource" : gap.resource.cost}
                    </a>
                  )}
                  <Link to={`/tutor?concept=`} className="btn btn-quiet btn-sm">Ask the tutor</Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{data.note}</p>
    </div>
  );
}
