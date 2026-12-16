import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Globe from "../components/Globe";
import { Badge, Card, Empty, ErrorNote, Progress, Skeleton, Stat, STATUS_TONE, formatDate, useApiGet } from "../components/ui";
import type { Dashboard as DashboardData } from "../types";

function Ring({ value }: { value: number }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, value)) / 100) * circumference;
  return (
    <svg width="132" height="132" viewBox="0 0 132 132" role="img" aria-label={`Readiness ${Math.round(value)} percent`}>
      <circle cx="66" cy="66" r={radius} fill="none" stroke="#e3e9f3" strokeWidth="10" />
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
          <stop offset="0%" stopColor="#635BFF" />
          <stop offset="100%" stopColor="#14B8A6" />
        </linearGradient>
      </defs>
      <text x="66" y="64" textAnchor="middle" fill="#14213D" fontSize="30" fontWeight="800">{Math.round(value)}</text>
      <text x="66" y="84" textAnchor="middle" fill="#526078" fontSize="10" letterSpacing="1.4">READINESS</text>
    </svg>
  );
}

export default function Dashboard() {
  const { data, error, loading } = useApiGet<DashboardData>("/students/me/dashboard");
  const navigate = useNavigate();
  const [entering, setEntering] = useState(false);

  useEffect(() => {
    if (!entering) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => navigate("/studio"), reduced ? 80 : 640);
    return () => window.clearTimeout(timer);
  }, [entering, navigate]);

  if (loading) {
    return (
      <div className="stack">
        <Skeleton height={320} />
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
      {entering && (
        <div className="studio-portal" role="status" aria-live="assertive">
          <span>Entering your workspace</span>
        </div>
      )}

      <section className="route-hero" aria-label="Your route">
        <div className="route-hero-copy">
          <div className="eyebrow">Semester {data.student.semester} · {data.student.department ?? "Department not set"}</div>
          <h1 style={{ fontSize: "clamp(2.1rem, 3.6vw, 3.1rem)", letterSpacing: "-0.04em", fontWeight: 500, lineHeight: 1.02 }}>
            {data.student.name.split(" ")[0]}, this is your <em>route.</em>
          </h1>
          <p className="lede" style={{ marginTop: 12 }}>
            {readiness
              ? `Target role: ${readiness.role_title}. You cover ${Math.round(readiness.readiness)}% of its required competencies with evidence.`
              : "Choose a target role to see readiness, gaps and a roadmap."}
          </p>
          <div className="row" style={{ marginTop: 18 }}>
            <Link to="/roadmap" className="btn btn-primary">Open roadmap</Link>
            <Link to="/tutor" className="btn btn-ghost">Ask the study companion</Link>
          </div>
          {readiness && (
            <div className="row" style={{ marginTop: 22, gap: 16 }}>
              <Ring value={readiness.readiness} />
              <div style={{ maxWidth: 240 }}>
                <div className="stat-label">Career readiness</div>
                <div style={{ fontSize: "var(--text-sm)", color: "var(--ink-2)", marginTop: 4 }}>
                  Weighted coverage of {readiness.skills.length} required competencies for {readiness.role_title}.
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="route-hero-visual">
          <Globe
            caption="Enter COMPASS Studio"
            hint="Step into your 3D workspace"
            ariaLabel="Interactive globe. Drag to rotate, or press Enter to open COMPASS Studio."
            onEnter={() => setEntering(true)}
          />
        </div>
      </section>

      <section className="grid cols-4">
        <Stat label="Evidenced skills" value={data.skills.tracked} hint={`${data.skills.verified} verified or demonstrated`} />
        <Stat label="Evidence records" value={data.skills.evidence} hint="Projects, reviews, verified skills" />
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
            <Empty title="Nothing urgent">Keep verifying skills with projects and faculty reviews.</Empty>
          ) : (
            <div className="list">
              {data.next_actions.map((action, index) => (
                <div className="list-item" key={`${action.kind}-${index}`}>
                  <div>
                    <div style={{ fontWeight: 650, color: "var(--ink)" }}>{action.title}</div>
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
            <Empty title="Not enough history yet">Submit a project or add a verified skill to start the timeline.</Empty>
          ) : (
            <div style={{ height: 200 }} aria-hidden="true">
              <ResponsiveContainer>
                <LineChart data={data.progress} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid stroke="#e8eef7" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#526078" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#526078" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #e1e7f0", fontSize: 12 }} />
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

      <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{data.note}</p>
    </div>
  );
}
