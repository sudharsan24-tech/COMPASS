import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge, Card, Empty, ErrorNote, Progress, Skeleton, useApiGet } from "../components/ui";
import type { FacultyOverview } from "../types";

export default function Faculty() {
  const { data, error, loading } = useApiGet<FacultyOverview>("/faculty/overview");

  if (loading) return <div className="stack"><Skeleton height={140} /><Skeleton height={300} /></div>;
  if (error) return <ErrorNote error={error} />;
  if (!data) return null;

  if (data.suppressed) {
    return (
      <div className="stack">
        <div className="page-head">
          <div>
            <div className="eyebrow">Institutional intelligence</div>
            <h1>Aggregates protected</h1>
          </div>
        </div>
        <Card><Empty title={data.message ?? "Cohort too small"}>{data.cohort_size} student(s) in scope.</Empty></Card>
      </div>
    );
  }

  const skillChart = (data.skills ?? []).slice(0, 8).map((skill) => ({
    name: skill.name.length > 14 ? `${skill.name.slice(0, 13)}…` : skill.name,
    level: skill.mean_level,
  }));

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Institutional intelligence · {data.department ?? "All departments"}</div>
          <h1>Curriculum to industry alignment</h1>
          <p className="lede">
            Aggregated competency evidence for {data.cohort_size} students. Private conversations, resumes and individual
            records are excluded.
          </p>
        </div>
        <div className="row">
          <Link to="/faculty/curriculum" className="btn btn-ghost">Curriculum studio</Link>
          <Link to="/faculty/reviews" className="btn btn-primary">Project reviews</Link>
        </div>
      </div>

      <div className="grid cols-4">
        <div className="stat"><div className="stat-label">Cohort</div><div className="stat-value">{data.cohort_size}</div><div className="stat-hint">Students in scope</div></div>
        <div className="stat"><div className="stat-label">Evidence records</div><div className="stat-value">{data.evidence_stats?.records ?? 0}</div><div className="stat-hint">{data.evidence_stats?.verified ?? 0} faculty-verified</div></div>
        <div className="stat"><div className="stat-label">Skills tracked</div><div className="stat-value">{data.skills?.length ?? 0}</div><div className="stat-hint">With at least one record</div></div>
        <div className="stat"><div className="stat-label">Weakest area</div><div className="stat-value" style={{ fontSize: "1.1rem" }}>{data.weakest_skills?.[0]?.name ?? "—"}</div><div className="stat-hint">Lowest mean level</div></div>
      </div>

      <div className="grid cols-2">
        <Card>
          <div className="card-head"><h2>Mean competency level</h2><Badge tone="violet">0 to 4</Badge></div>
          {skillChart.length === 0 ? <Empty title="No competency records yet" /> : (
            <>
              <div style={{ height: 260 }} aria-hidden="true">
                <ResponsiveContainer>
                  <BarChart data={skillChart} margin={{ left: -18, right: 8 }}>
                    <CartesianGrid stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#4b5563" }} interval={0} angle={-18} textAnchor="end" height={54} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 4]} tick={{ fontSize: 11, fill: "#4b5563" }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                    <Bar dataKey="level" fill="#635bff" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <details>
                <summary style={{ fontSize: "var(--text-xs)", color: "var(--muted)", cursor: "pointer" }}>Text version of the chart</summary>
                <ul style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>
                  {skillChart.map((entry) => <li key={entry.name}>{entry.name}: mean level {entry.level}</li>)}
                </ul>
              </details>
            </>
          )}
        </Card>

        <Card>
          <div className="card-head"><h2>Role readiness</h2><Badge tone="mint">Mean across cohort</Badge></div>
          <div className="stack">
            {(data.role_readiness ?? []).slice(0, 8).map((role) => (
              <div key={role.role}>
                <div className="spread" style={{ fontSize: "var(--text-sm)" }}>
                  <span>{role.role}</span>
                  <span style={{ color: "var(--muted)" }}>{Math.round(role.mean_readiness)}% · {role.students_above_60} above 60%</span>
                </div>
                <Progress value={role.mean_readiness} />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid cols-2">
        <Card>
          <h2>Common gaps</h2>
          <p className="lede" style={{ fontSize: "var(--text-sm)" }}>Skills with the lowest mean level in this cohort. Use these to plan an intervention.</p>
          <div className="list">
            {(data.weakest_skills ?? []).map((skill) => (
              <div className="list-item" key={skill.slug}>
                <div>
                  <div style={{ fontWeight: 600 }}>{skill.name}</div>
                  <div className="meta">{skill.practising_students} students practising · {skill.verified_students} verified</div>
                </div>
                <Badge tone={skill.mean_level >= 3 ? "mint" : skill.mean_level >= 2 ? "sun" : "coral"}>level {skill.mean_level}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2>Subjects in scope</h2>
          <div className="list">
            {(data.subjects ?? []).map((subject) => (
              <div className="list-item" key={subject.subject}>
                <div>
                  <div style={{ fontWeight: 600 }}>{subject.subject}</div>
                  <div className="meta">Semester {subject.semester} · {subject.concepts} concepts</div>
                </div>
                <Badge tone={subject.verification === "faculty_reviewed" ? "mint" : "sun"}>{subject.verification}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{data.note}</p>
    </div>
  );
}
