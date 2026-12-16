import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge, Card, Empty, ErrorNote, Progress, Skeleton, STATUS_TONE, useApiGet } from "../components/ui";
import type { Dashboard, Readiness } from "../types";

export default function Analytics() {
  const dashboard = useApiGet<Dashboard>("/students/me/dashboard");
  const matches = useApiGet<{ matches: (Readiness & { role_title: string })[] }>("/careers/matches");

  if (dashboard.loading) return <div className="stack"><Skeleton height={140} /><Skeleton height={300} /></div>;
  if (dashboard.error) return <ErrorNote error={dashboard.error} />;
  if (!dashboard.data) return <Empty title="No analytics">Complete your profile first.</Empty>;

  const data = dashboard.data;
  const readiness = data.readiness;
  const skillData = (readiness?.skills ?? []).slice(0, 9).map((skill) => ({
    name: skill.name.length > 14 ? `${skill.name.slice(0, 13)}…` : skill.name,
    coverage: Math.round(skill.coverage * 100),
    classification: skill.classification,
  }));
  const roleData = (matches.data?.matches ?? []).slice(0, 6).map((match) => ({
    role: match.role_title.length > 16 ? `${match.role_title.slice(0, 15)}…` : match.role_title,
    readiness: Math.round(match.readiness),
  }));

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Readiness analytics</div>
          <h1>What the data says about your preparation</h1>
          <p className="lede">Every value below is computed from stored records. Nothing is a decorative percentage.</p>
        </div>
        <Link to="/roadmap" className="btn btn-ghost">Roadmap</Link>
      </div>

      <div className="grid cols-4">
        <div className="stat"><div className="stat-label">Readiness</div><div className="stat-value">{readiness ? `${Math.round(readiness.readiness)}%` : "—"}</div><div className="stat-hint">{readiness?.role_title ?? "No target role"}</div></div>
        <div className="stat"><div className="stat-label">Evidence</div><div className="stat-value">{data.skills.evidence}</div><div className="stat-hint">{data.skills.verified} verified skills</div></div>
        <div className="stat"><div className="stat-label">Projects</div><div className="stat-value">{data.projects.reviewed}<span style={{ fontSize: "1rem", color: "var(--muted)" }}> / {data.projects.count}</span></div><div className="stat-hint">Reviewed of submitted</div></div>
        <div className="stat"><div className="stat-label">Interviews</div><div className="stat-value">{data.interviews.length}</div><div className="stat-hint">Practice sessions</div></div>
      </div>

      <div className="grid cols-2">
        <Card>
          <div className="card-head"><h2>Coverage of required skills</h2><Badge tone="violet">{readiness?.role_title ?? "No role"}</Badge></div>
          {skillData.length === 0 ? (
            <Empty title="No required skills to plot">Choose a target role with configured skills.</Empty>
          ) : (
            <>
              <div style={{ height: 280 }} aria-hidden="true">
                <ResponsiveContainer>
                  <BarChart data={skillData} layout="vertical" margin={{ left: 12, right: 12 }}>
                    <CartesianGrid stroke="#eef1fb" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: "#5b6480" }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: "#5b6480" }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} formatter={(value: number) => [`${value}%`, "Coverage"]} />
                    <Bar dataKey="coverage" radius={[0, 6, 6, 0]}>
                      {skillData.map((entry) => (
                        <Cell key={entry.name} fill={entry.classification === "verified" ? "#14b8a0" : entry.classification === "partially_demonstrated" ? "#FFD54A" : "#FF804A"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <details>
                <summary style={{ fontSize: "var(--text-xs)", color: "var(--muted)", cursor: "pointer" }}>Text version of the chart</summary>
                <ul style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>
                  {skillData.map((entry) => <li key={entry.name}>{entry.name}: {entry.coverage}% ({entry.classification.replace(/_/g, " ")})</li>)}
                </ul>
              </details>
            </>
          )}
        </Card>

        <Card>
          <div className="card-head"><h2>Readiness across roles</h2><Badge tone="mint">Top 6</Badge></div>
          <div style={{ height: 280 }} aria-hidden="true">
            <ResponsiveContainer>
              <RadarChart data={roleData} outerRadius="72%">
                <PolarGrid stroke="#e4e8f5" />
                <PolarAngleAxis dataKey="role" tick={{ fontSize: 10, fill: "#5b6480" }} />
                <Radar dataKey="readiness" stroke="#635BFF" fill="#635BFF" fillOpacity={0.28} />
                <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} formatter={(value: number) => [`${value}%`, "Readiness"]} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>
            A radar makes relative strengths visible. The same numbers appear as bars on each role page.
          </p>
        </Card>
      </div>

      <Card>
        <h2>Skill status distribution</h2>
        <div className="stack" style={{ marginTop: 10 }}>
          {Object.entries(data.skills.by_status).map(([status, count]) => (
            <div key={status}>
              <div className="spread" style={{ marginBottom: 3 }}>
                <span style={{ fontSize: "var(--text-sm)" }}><Badge tone={STATUS_TONE[status] ?? "neutral"}>{status.replace(/_/g, " ")}</Badge></span>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{count} skills</span>
              </div>
              <Progress value={(count / Math.max(Object.values(data.skills.by_status).reduce((a, b) => a + b, 0), 1)) * 100} />
            </div>
          ))}
        </div>
      </Card>

      <div className="grid cols-2">
        <Card>
          <h2>Interview practice</h2>
          {data.interviews.length === 0 && <p style={{ fontSize: "var(--text-sm)", color: "var(--muted)", marginTop: 8 }}>No completed mock interview yet.</p>}
          <div className="list">
            {data.interviews.slice(0, 5).map((session) => (
              <div className="list-item" key={session.id}>
                <div>Session {session.id} <span className="meta">{session.mode}</span></div>
                <Badge tone={(session.score ?? 0) >= 70 ? "mint" : "sun"}>{session.score ?? 0}%</Badge>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h2>Resume and applications</h2>
          <div className="stack">
            <div className="spread"><span>Resume completeness</span><strong>{data.resume.completeness !== null ? `${Math.round(data.resume.completeness)}%` : "No resume"}</strong></div>
            <Progress value={data.resume.completeness ?? 0} />
            <div className="spread"><span>ATS readiness</span><strong>{data.resume.ats_score !== null ? data.resume.ats_score : "—"}</strong></div>
            <Progress value={data.resume.ats_score ?? 0} />
            <div className="spread"><span>Tracked applications</span><strong>{data.applications}</strong></div>
            <div className="spread"><span>Reviewed projects</span><strong>{data.projects.reviewed} of {data.projects.count}</strong></div>
          </div>
        </Card>
      </div>

      <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{data.note}</p>
    </div>
  );
}
