import { Link } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge, Card, Empty, ErrorNote, Progress, Skeleton, Stat, STATUS_TONE, formatDate, useApiGet } from "../components/ui";
import type { Dashboard as DashboardData } from "../types";

function Ring({ value }: { value: number }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, value)) / 100) * circumference;
  return (
    <svg width="132" height="132" viewBox="0 0 132 132" role="img" aria-label={`Readiness ${value} percent`}>
      <circle cx="66" cy="66" r={radius} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="10" />
      <circle
        cx="66"
        cy="66"
        r={radius}
        fill="none"
        stroke="url(#ringGradient)"
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 66 66)"
      />
      <defs>
        <linearGradient id="ringGradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFD54A" />
          <stop offset="100%" stopColor="#20CDB0" />
        </linearGradient>
      </defs>
      <text x="66" y="64" textAnchor="middle" fill="#fff" fontSize="30" fontWeight="800">{Math.round(value)}</text>
      <text x="66" y="84" textAnchor="middle" fill="rgba(255,255,255,0.7)" fontSize="10" letterSpacing="1.4">READINESS</text>
    </svg>
  );
}

export default function Dashboard() {
  const { data, error, loading } = useApiGet<DashboardData>("/students/me/dashboard");

  if (loading) {
    return (
      <div className="stack">
        <Skeleton height={180} />
        <div className="grid cols-4"><Skeleton /><Skeleton /><Skeleton /><Skeleton /></div>
        <Skeleton height={220} />
      </div>
    );
  }
  if (error) return <ErrorNote error={error} />;
  if (!data) return <Empty title="No dashboard yet">Complete your profile to start.</Empty>;

  const readiness = data.readiness;

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <section className="hero">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 24 }}>
          <div style={{ flex: "1 1 380px" }}>
            <div className="eyebrow" style={{ color: "#FFD54A" }}>Semester {data.student.semester} · {data.student.department ?? "Department not set"}</div>
            <h1>{data.student.name.split(" ")[0]}, this is your route.</h1>
            <p>
              {readiness
                ? `Target role: ${readiness.role_title}. You cover ${Math.round(readiness.readiness)}% of its required competencies with evidence.`
                : "Choose a target role to see readiness, gaps and a roadmap."}
            </p>
            <div className="row" style={{ marginTop: 16 }}>
              <Link to="/roadmap" className="btn btn-coral">Open roadmap</Link>
              <Link to="/tutor" className="btn" style={{ background: "rgba(255,255,255,0.14)", color: "#fff" }}>Ask the study companion</Link>
            </div>
          </div>
          {readiness && <div style={{ display: "grid", placeItems: "center" }}><Ring value={readiness.readiness} /></div>}
        </div>
      </section>

      <section className="grid cols-4">
        <Stat label="Evidenced skills" value={data.skills.tracked} hint={`${data.skills.verified} verified or demonstrated`} />
        <Stat label="Evidence records" value={data.skills.evidence} hint="Assessments, projects, reviews" />
        <Stat label="Resume score" value={data.resume.ats_score !== null ? `${data.resume.ats_score}` : "—"} hint={data.resume.pending_suggestions ? `${data.resume.pending_suggestions} suggestion(s) to review` : "No pending suggestions"} />
        <Stat label="Applications" value={data.applications} hint="Tracked in COMPASS" />
      </section>

      <div className="grid cols-2">
        <Card>
          <div className="card-head">
            <div>
              <h2>Next moves</h2>
              <p className="lede" style={{ fontSize: "var(--text-sm)", margin: 0 }}>Prioritised from your evidence and your target role.</p>
            </div>
          </div>
          {data.next_actions.length === 0 ? (
            <Empty title="Nothing urgent">Keep verifying skills with projects and assessments.</Empty>
          ) : (
            <div className="list">
              {data.next_actions.map((action, index) => (
                <div className="list-item" key={`${action.kind}-${index}`}>
                  <div>
                    <div style={{ fontWeight: 650, color: "var(--navy)" }}>{action.title}</div>
                    <div className="meta">{action.detail}</div>
                  </div>
                  <Link to={action.link} className="btn btn-ghost btn-sm">Open</Link>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="card-head">
            <h2>Priority gaps</h2>
            <Link to="/gaps" className="btn btn-quiet btn-sm">All gaps</Link>
          </div>
          {data.priority_gaps.length === 0 ? (
            <Empty title="No gaps recorded">Set a target role to calculate gaps.</Empty>
          ) : (
            <div className="stack">
              {data.priority_gaps.map((gap) => (
                <div key={gap.slug}>
                  <div className="spread" style={{ marginBottom: 4 }}>
                    <span style={{ fontWeight: 600 }}>{gap.name}</span>
                    <Badge tone={STATUS_TONE[gap.classification] ?? "neutral"}>{gap.classification.replace(/_/g, " ")}</Badge>
                  </div>
                  <Progress value={(gap.student_level / Math.max(gap.required_level, 1)) * 100} label={`Level ${gap.student_level} of ${gap.required_level}`} />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid cols-2">
        <Card>
          <div className="card-head">
            <div>
              <h2>Evidence over time</h2>
              <p className="lede" style={{ fontSize: "var(--text-sm)", margin: 0 }}>Each point is a recorded competency event.</p>
            </div>
            <Badge tone="violet">{data.skills.evidence} total</Badge>
          </div>
          {data.progress.length < 2 ? (
            <Empty title="Not enough history yet">Complete an assessment to start the timeline.</Empty>
          ) : (
            <div style={{ height: 200 }} aria-hidden="true">
              <ResponsiveContainer>
                <LineChart data={data.progress} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid stroke="#eef1fb" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#5b6480" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#5b6480" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e4e8f5", fontSize: 12 }} />
                  <Line type="monotone" dataKey="evidence" stroke="#635BFF" strokeWidth={2.5} dot={{ r: 3, fill: "#635BFF" }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          <details style={{ marginTop: 8 }}>
            <summary style={{ fontSize: "var(--text-xs)", color: "var(--muted)", cursor: "pointer" }}>Text version of the chart</summary>
            <ul style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>
              {data.progress.map((point) => <li key={point.month}>{point.month}: {point.evidence} evidence record(s)</li>)}
            </ul>
          </details>
        </Card>

        <Card>
          <div className="card-head">
            <h2>Deadlines and notices</h2>
            <Link to="/opportunities" className="btn btn-quiet btn-sm">Opportunities</Link>
          </div>
          {data.upcoming_deadlines.length === 0 && data.notifications.length === 0 ? (
            <Empty title="No deadlines">Published deadlines appear here.</Empty>
          ) : (
            <div className="list">
              {data.upcoming_deadlines.map((item) => (
                <div className="list-item" key={item.id}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{item.company} — {item.title}</div>
                    <div className="meta">Application closes {formatDate(item.deadline)}</div>
                  </div>
                  <Link to={`/opportunities/${item.id}`} className="btn btn-ghost btn-sm">View</Link>
                </div>
              ))}
              {data.notifications.slice(0, 3).map((note) => (
                <div className="list-item" key={`n-${note.id}`}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{note.title}</div>
                    <div className="meta">{note.body}</div>
                  </div>
                  {!note.read && <Badge tone="violet">New</Badge>}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card>
        <div className="spread" style={{ flexWrap: "wrap" }}>
          <div>
            <h2>Your space is ready</h2>
            <p className="lede" style={{ margin: 0 }}>COMPASS Studio is an optional 3D workspace over the same data. Every object opens a real module.</p>
          </div>
          <Link to="/studio" className="btn btn-primary">Enter COMPASS Studio</Link>
        </div>
      </Card>

      <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{data.note}</p>
    </div>
  );
}
