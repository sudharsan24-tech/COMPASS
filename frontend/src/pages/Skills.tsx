import { useState } from "react";
import { api } from "../services/api";
import { Badge, Card, Empty, ErrorNote, Field, Modal, Progress, Skeleton, STATUS_TONE, formatDate, useApiGet } from "../components/ui";
import type { SkillState } from "../types";

interface CatalogSkill {
  id: number;
  slug: string;
  name: string;
  category: string;
  description: string | null;
}

interface Evidence {
  id: number;
  skill: string;
  slug: string;
  source_type: string;
  source_ref: string;
  level: number;
  confidence: number;
  verified: boolean;
  created_at: string | null;
  note: string | null;
}

interface Project {
  id: number;
  title: string;
  description: string;
  github_url: string | null;
  status: string;
  score: number | null;
  skill_slugs: string[];
}

export default function Skills() {
  const mine = useApiGet<SkillState[]>("/skills/me");
  const evidence = useApiGet<Evidence[]>("/skills/me/evidence");
  const projects = useApiGet<Project[]>("/projects/me");
  const catalog = useApiGet<CatalogSkill[]>("/catalog/skills");
  const [error, setError] = useState<unknown>(null);
  const [search, setSearch] = useState("");
  const [projectOpen, setProjectOpen] = useState(false);
  const [project, setProject] = useState({ title: "", description: "", github_url: "", skill_slugs: [] as string[], busy: false });

  async function selfReport(slug: string) {
    setError(null);
    try {
      await api.post("/skills/me/self-report", { skill_slug: slug });
      mine.reload();
      evidence.reload();
    } catch (cause) {
      setError(cause);
    }
  }

  async function submitProject() {
    setProject((state) => ({ ...state, busy: true }));
    setError(null);
    try {
      await api.post("/projects", {
        title: project.title,
        description: project.description,
        github_url: project.github_url || null,
        skill_slugs: project.skill_slugs,
        tech_tags: [],
      });
      setProject({ title: "", description: "", github_url: "", skill_slugs: [], busy: false });
      setProjectOpen(false);
      projects.reload();
    } catch (cause) {
      setError(cause);
      setProject((state) => ({ ...state, busy: false }));
    }
  }

  const filteredCatalog = (catalog.data ?? []).filter((skill) =>
    `${skill.name} ${skill.category}`.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="page-head">
        <div>
          <div className="eyebrow">Skill intelligence</div>
          <h1>Evidence decides your level</h1>
          <p className="lede">
            A subject completion does not raise a skill. Only recorded evidence does, and each record keeps its source,
            confidence and date.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setProjectOpen(true)}>Submit a project</button>
      </div>

      <ErrorNote error={error} />

      <div className="grid cols-2">
        <Card>
          <div className="card-head"><h2>My skill profile</h2><button className="btn btn-quiet btn-sm" onClick={mine.reload}>Refresh</button></div>
          {mine.loading && <Skeleton height={160} />}
          {mine.data && mine.data.length === 0 && <Empty title="No skills recorded">Self-report a skill below, then verify it with a reviewed project.</Empty>}
          <div className="stack">
            {(mine.data ?? []).map((skill) => (
              <div key={skill.slug}>
                <div className="spread" style={{ marginBottom: 4 }}>
                  <div>
                    <span style={{ fontWeight: 600 }}>{skill.name}</span>
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--muted)", marginLeft: 8 }}>{skill.category}</span>
                  </div>
                  <div className="row">
                    <Badge tone={STATUS_TONE[skill.status] ?? "neutral"}>{skill.status.replace(/_/g, " ")}</Badge>
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>Level {skill.level}/4</span>
                  </div>
                </div>
                <Progress value={(skill.level / 4) * 100} label={`Confidence ${Math.round(skill.confidence * 100)}% · ${skill.evidence_count} evidence record(s)`} />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2>Recorded evidence</h2>
          <p className="lede" style={{ fontSize: "var(--text-sm)" }}>Provenance for every level you hold.</p>
          {evidence.loading && <Skeleton height={140} />}
          <div className="list" style={{ maxHeight: 400, overflowY: "auto" }}>
            {(evidence.data ?? []).map((item) => (
              <div className="list-item" key={item.id}>
                <div>
                  <div style={{ fontWeight: 600 }}>{item.skill} <span style={{ color: "var(--muted)", fontWeight: 400 }}>level {item.level}</span></div>
                  <div className="meta">{item.source_ref}</div>
                  <div className="meta">{item.source_type} · confidence {Math.round(item.confidence * 100)}% · {formatDate(item.created_at)}</div>
                </div>
                {item.verified ? <Badge tone="mint">Verified</Badge> : <Badge tone="neutral">Recorded</Badge>}
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <div className="card-head">
          <div>
            <h2>Add a skill to your profile</h2>
            <p className="lede" style={{ fontSize: "var(--text-sm)", margin: 0 }}>A self report is recorded as weak evidence. It caps coverage until you verify it.</p>
          </div>
          <input className="input" style={{ maxWidth: 260 }} placeholder="Search skills" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search skills" />
        </div>
        <div className="grid cols-3">
          {filteredCatalog.slice(0, 12).map((skill) => (
            <div key={skill.slug} className="card tight" style={{ boxShadow: "none" }}>
              <div className="spread">
                <strong style={{ fontSize: "var(--text-sm)" }}>{skill.name}</strong>
                <Badge tone="neutral">{skill.category}</Badge>
              </div>
              <p style={{ fontSize: "var(--text-xs)", color: "var(--muted)", minHeight: 34, margin: "6px 0" }}>{skill.description}</p>
              <button className="btn btn-ghost btn-sm" onClick={() => void selfReport(skill.slug)}>I am learning this</button>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="card-head"><h2>Projects</h2><Badge tone="violet">{projects.data?.length ?? 0}</Badge></div>
        {projects.loading && <Skeleton height={100} />}
        {projects.data && projects.data.length === 0 && (
          <Empty title="No projects yet">A reviewed project is the strongest evidence you can add.</Empty>
        )}
        <div className="list">
          {(projects.data ?? []).map((item) => (
            <div className="list-item" key={item.id}>
              <div>
                <div style={{ fontWeight: 650 }}>{item.title}</div>
                <div className="meta">{item.description.slice(0, 160)}</div>
                <div className="row" style={{ marginTop: 4 }}>
                  {item.skill_slugs.map((slug) => <Badge key={slug} tone="violet">{slug}</Badge>)}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <Badge tone={item.status === "reviewed" ? "mint" : item.status === "rejected" ? "coral" : "sun"}>{item.status}</Badge>
                {item.score !== null && <div style={{ fontSize: "var(--text-xs)", color: "var(--muted)" }}>{item.score}%</div>}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Modal open={projectOpen} onClose={() => setProjectOpen(false)} title="Submit a project for review">
        <div className="stack">
          <div className="callout">A faculty reviewer scores your project against a rubric. Only a reviewed project becomes verified evidence.</div>
          <Field label="Title" htmlFor="p-title">
            <input id="p-title" className="input" value={project.title} onChange={(event) => setProject((state) => ({ ...state, title: event.target.value }))} />
          </Field>
          <Field label="Description" htmlFor="p-desc" hint="State the problem, what you built and one measured result.">
            <textarea id="p-desc" className="textarea" value={project.description} onChange={(event) => setProject((state) => ({ ...state, description: event.target.value }))} />
          </Field>
          <Field label="Repository URL" htmlFor="p-url">
            <input id="p-url" className="input" value={project.github_url} onChange={(event) => setProject((state) => ({ ...state, github_url: event.target.value }))} placeholder="https://github.com/..." />
          </Field>
          <Field label="Skills to evidence" htmlFor="p-skills" hint="Select only skills the project actually demonstrates.">
            <select
              id="p-skills"
              className="select"
              multiple
              size={6}
              value={project.skill_slugs}
              onChange={(event) => setProject((state) => ({ ...state, skill_slugs: Array.from(event.target.selectedOptions).map((option) => option.value) }))}
            >
              {(catalog.data ?? []).map((skill) => <option key={skill.slug} value={skill.slug}>{skill.name}</option>)}
            </select>
          </Field>
          <button className="btn btn-primary" disabled={project.busy || project.title.length < 3 || project.description.length < 10} onClick={() => void submitProject()}>
            {project.busy ? "Submitting" : "Submit for review"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
