import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api";
import { Badge, Card, ErrorNote, Modal, Progress, Skeleton, useApiGet } from "../components/ui";
import { useAuth } from "../stores/auth";
import type { CareerRoleSummary, RoleMatch } from "../types";

interface MatchesResponse {
  target_role_id: number | null;
  matches: RoleMatch[];
  note: string;
}

interface RoleDetail extends CareerRoleSummary {
  responsibilities: string[];
  project_ideas: string[];
  interview_topics: string[];
  related_concepts: string[];
  source_note: string | null;
  skills: { slug: string; name: string; category: string; weight: number; required_level: number; core: boolean }[];
}

export default function Careers() {
  const matches = useApiGet<MatchesResponse>("/careers/matches");
  const roles = useApiGet<CareerRoleSummary[]>("/catalog/roles");
  const user = useAuth((state) => state.user);
  const [detail, setDetail] = useState<RoleDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [selected, setSelected] = useState<number | null>(null);

  async function setTarget(roleId: number) {
    setError(null);
    try {
      await api.patch("/students/me/profile", { target_role_id: roleId });
      setSelected(roleId);
      matches.reload();
      if (user) useAuth.setState({ user: { ...user } });
    } catch (cause) {
      setError(cause);
    }
  }

  async function openRole(slug: string) {
    try {
      setDetail(await api.get<RoleDetail>(`/catalog/roles/${slug}`));
    } catch (cause) {
      setError(cause);
    }
  }

  const targetId = selected ?? matches.data?.target_role_id ?? null;
  const rolesBySlug = new Map((roles.data ?? []).map((role) => [role.slug, role]));

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Career intelligence</div>
          <h1>Roles your evidence already supports</h1>
          <p className="lede">
            Readiness is weighted competency coverage from verified records. It is a measure of what you have shown, not a
            probability of being hired.
          </p>
        </div>
        <Link to="/gaps" className="btn btn-ghost">See the gaps</Link>
      </div>

      <ErrorNote error={error} />

      {matches.loading && <div className="grid cols-3"><Skeleton height={150} /><Skeleton height={150} /><Skeleton height={150} /></div>}

      <div className="grid cols-3">
        {(matches.data?.matches ?? []).map((match) => (
          <Card key={match.role_slug}>
            <div className="spread" style={{ marginBottom: 8 }}>
              <Badge tone={match.readiness >= 60 ? "mint" : match.readiness >= 30 ? "sun" : "coral"}>{Math.round(match.readiness)}%</Badge>
              {targetId !== null && matches.data?.matches.find((item) => item.role_slug === match.role_slug)?.role_title && (
                <span style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>
                  {match.counts.verified} verified · {match.counts.unknown} unknown
                </span>
              )}
            </div>
            <h3>{match.role_title}</h3>
            <div style={{ margin: "10px 0" }}>
              <Progress value={match.readiness} />
            </div>
            <div className="row">
              <button className="btn btn-ghost btn-sm" onClick={() => void openRole(match.role_slug)}>Details</button>
              {rolesBySlug.get(match.role_slug) && targetId !== rolesBySlug.get(match.role_slug)?.id && (
                <button className="btn btn-primary btn-sm" onClick={() => void setTarget(rolesBySlug.get(match.role_slug)!.id)}>
                  Set as target
                </button>
              )}
            </div>
          </Card>
        ))}
      </div>

      <Card>
        <div className="card-head">
          <div>
            <h2>Choose a target role</h2>
            <p className="lede" style={{ fontSize: "var(--text-sm)", margin: 0 }}>You can change this at any time. Your evidence history is kept.</p>
          </div>
        </div>
        <div className="grid cols-3">
          {(roles.data ?? []).map((role) => (
            <button
              key={role.slug}
              className={`card tight ${targetId === role.id ? "target-active" : ""}`}
              style={{ textAlign: "left", cursor: "pointer", borderColor: targetId === role.id ? "var(--violet)" : undefined, boxShadow: "none" }}
              onClick={() => void setTarget(role.id)}
            >
              <div className="spread">
                <strong style={{ fontSize: "var(--text-sm)" }}>{role.title}</strong>
                {targetId === role.id ? <Badge tone="violet">Target</Badge> : <Badge tone="neutral">{role.skill_count} skills</Badge>}
              </div>
              <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)", margin: "6px 0 0" }}>{role.description.slice(0, 110)}…</p>
            </button>
          ))}
        </div>
      </Card>

      <Modal open={detail !== null} onClose={() => setDetail(null)} title={detail?.title ?? "Role"}>
        {detail && (
          <div className="stack">
            <p style={{ color: "var(--muted)" }}>{detail.description}</p>
            {detail.typical_tools && (
              <div className="row">{detail.typical_tools.map((tool) => <Badge key={tool} tone="neutral">{tool}</Badge>)}</div>
            )}
            <div>
              <h3>Required competencies</h3>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Skill</th><th>Weight</th><th>Level</th><th>Core</th></tr></thead>
                  <tbody>
                    {detail.skills.map((skill) => (
                      <tr key={skill.slug}>
                        <td>{skill.name}</td>
                        <td>{skill.weight.toFixed(2)}</td>
                        <td>{skill.required_level}</td>
                        <td>{skill.core ? "Yes" : "Optional"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="grid cols-2">
              <div>
                <h3>Projects that prove this role</h3>
                <ul style={{ paddingLeft: 18, color: "var(--muted)", fontSize: "var(--text-sm)" }}>
                  {detail.project_ideas.map((idea) => <li key={idea}>{idea}</li>)}
                </ul>
              </div>
              <div>
                <h3>Interview topics</h3>
                <ul style={{ paddingLeft: 18, color: "var(--muted)", fontSize: "var(--text-sm)" }}>
                  {detail.interview_topics.map((topic) => <li key={topic}>{topic}</li>)}
                </ul>
              </div>
            </div>
            {detail.source_note && <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{detail.source_note}</p>}
            <Link to="/roadmap" className="btn btn-primary">Build the roadmap</Link>
          </div>
        )}
      </Modal>
    </div>
  );
}
