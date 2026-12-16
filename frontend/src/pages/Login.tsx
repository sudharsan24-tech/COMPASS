import { useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import LumenScene from "../components/LumenScene";
import { ErrorNote, Field } from "../components/ui";
import { useAuth } from "../stores/auth";

const DEMOS = [
  { label: "Student", email: "student@compass.demo" },
  { label: "Faculty", email: "faculty@compass.demo" },
  { label: "Placement", email: "placement@compass.demo" },
];

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="9.2" stroke="white" strokeWidth="1.8" opacity="0.9" />
        <path d="M15.8 8.2 13 13l-4.8 2.8L11 11z" fill="white" />
      </svg>
    </span>
  );
}

export default function Login() {
  const login = useAuth((state) => state.login);
  const navigate = useNavigate();
  const location = useLocation();
  const emailRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLElement>(null);
  const [email, setEmail] = useState("student@compass.demo");
  const [password, setPassword] = useState("Compass@2026");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const expired = new URLSearchParams(location.search).get("expired");
  const from = (location.state as { from?: string } | null)?.from;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user = await login(email.trim(), password);
      const fallback = user.role === "faculty" ? "/faculty" : user.role === "placement" ? "/placement" : "/";
      const destination = from && user.role === "student" && from.startsWith("/") ? from : fallback;
      navigate(destination, { replace: true });
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  function requireSignIn(message: string) {
    setNotice(message);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => emailRef.current?.focus({ preventScroll: true }), 220);
  }

  return (
    <div className="login-page">
      <div className="grain" aria-hidden="true" />

      <header className="lumen-nav" aria-label="Primary">
        <a href="#top" className="brand" aria-label="COMPASS home">
          <BrandMark />
          COMPASS
        </a>
        <nav className="nav-links" aria-label="Sections">
          <a href="#journey">Journey</a>
          <a href="#signin">Sign in</a>
        </nav>
        <div className="nav-cta">
          <a href="#signin" className="link">
            Demo accounts
          </a>
          <a href="#signin" className="btn btn-primary btn-sm">
            Sign in
          </a>
        </div>
      </header>

      <main id="top" className="login-main">
        <div className="login-grid">
          <section className="login-copy" aria-label="COMPASS introduction">
            <span className="launch">
              <b>New</b>COMPASS Studio: your 3D workspace
            </span>
            <h1 className="landing-title">
              Your education has a <em>destination.</em>
            </h1>
            <p className="landing-sub">
              COMPASS links the subject you are studying to the skills the industry verifies, the roles those skills
              unlock, and the opportunities open to you now. Every value comes from stored evidence.
            </p>
            <div className="landing-ctas">
              <a href="#signin" className="btn btn-primary">
                Sign in
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M3 8h10M9 4l4 4-4 4" />
                </svg>
              </a>
              <a href="#signin" className="btn btn-ghost" onClick={() => setNotice(null)}>
                Explore demo accounts
              </a>
            </div>
            <div className="landing-proof">
              <div className="dots" aria-hidden="true">
                <span style={{ background: "var(--indigo)" }}>S</span>
                <span style={{ background: "var(--ember)" }}>F</span>
                <span style={{ background: "var(--teal)" }}>P</span>
              </div>
              <span>Student, faculty and placement officer workspaces. Demo password <strong>Compass@2026</strong>.</span>
            </div>

            <div className="login-stage-wrap">
              <LumenScene
                onActivate={() =>
                  requireSignIn("Sign in first. After sign in, the model on your home page opens COMPASS Studio.")
                }
                ariaLabel="Lumen 3D model. Move the cursor over it to stir the liquid chrome core. Sign in first to use it as the Studio entry."
              />
              <p className="login-stage-note">
                Lumen 3D model. Your cursor stirs the core, ring and particle halo. Sign in to open it as your Studio entry.
              </p>
            </div>
          </section>

          <aside className="auth-panel" id="signin" ref={formRef} aria-label="Sign in">
            <div className="auth-card">
              <div className="eyebrow">Sign in</div>
              <h2 style={{ marginBottom: 6 }}>
                Open your <em>workspace.</em>
              </h2>
              <p className="lede" style={{ fontSize: "var(--text-sm)" }}>
                Use a demonstration account or your registered account.
              </p>
              {(expired || notice) && (
                <div className="callout warn" style={{ marginBottom: 12 }} role="status">
                  {notice ?? "Your session expired. Sign in again."}
                </div>
              )}
              <form onSubmit={submit} className="stack">
                <Field label="Email" htmlFor="email">
                  <input
                    id="email"
                    ref={emailRef}
                    className="input"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </Field>
                <Field label="Password" htmlFor="password">
                  <input
                    id="password"
                    className="input"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    minLength={8}
                  />
                </Field>
                <ErrorNote error={error} />
                <button className="btn btn-primary" type="submit" disabled={busy}>
                  {busy ? "Signing in" : "Sign in"}
                </button>
              </form>
              <div style={{ marginTop: 16 }}>
                <div className="hint" style={{ marginBottom: 8, fontSize: "var(--text-xs)", color: "var(--muted)" }}>
                  Demo accounts, password Compass@2026
                </div>
                <div className="row">
                  {DEMOS.map((demo) => (
                    <button
                      key={demo.email}
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setEmail(demo.email);
                        setPassword("Compass@2026");
                        setNotice(null);
                      }}
                    >
                      {demo.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </div>

        <section className="telemetry" aria-label="Platform facts">
          <div>
            <span>
              <i className="live" aria-hidden="true" />
              Models running locally
            </span>
            <b>
              2<small>MiniLM · Qwen3</small>
            </b>
          </div>
          <div>
            <span>Career roles configured</span>
            <b>
              15<small>weighted</small>
            </b>
          </div>
          <div>
            <span>Live opportunities indexed</span>
            <b>
              900+<small>Greenhouse</small>
            </b>
          </div>
          <div>
            <span>Evidence rule</span>
            <b>
              Verified<small>never claimed</small>
            </b>
          </div>
        </section>

        <section id="journey" aria-label="How COMPASS works" style={{ marginTop: 56 }}>
          <div className="grid cols-3">
            <article className="card feature-card">
              <div className="eyebrow">01 · Evidence</div>
              <h3>Prove skills with real work</h3>
              <p className="lede" style={{ fontSize: "var(--text-sm)", margin: 0 }}>
                Projects, faculty rubric reviews, certifications and GitHub links become competency evidence. Self reports stay weak evidence.
              </p>
            </article>
            <article className="card feature-card">
              <div className="eyebrow">02 · Readiness</div>
              <h3>See the route to a role</h3>
              <p className="lede" style={{ fontSize: "var(--text-sm)", margin: 0 }}>
                Weighted skill gaps, a prerequisite roadmap and explainable readiness for 15 career roles, computed by deterministic rules.
              </p>
            </article>
            <article className="card feature-card">
              <div className="eyebrow">03 · Opportunity</div>
              <h3>Act on what is open now</h3>
              <p className="lede" style={{ fontSize: "var(--text-sm)", margin: 0 }}>
                Live Greenhouse listings and campus drives ranked with eligibility reasons, plus a resume that only changes when you approve it.
              </p>
            </article>
          </div>
        </section>

        <footer className="landing-footer">
          <div className="wordmark" aria-hidden="true">
            compass
          </div>
          <div className="landing-legal">
            <span>© 2026 COMPASS · Team Forward Praxis</span>
            <span>
              3D model integrated from the MIT-licensed Lumen template by Vantle. Interface adapted to the COMPASS design system.
            </span>
          </div>
        </footer>
      </main>
    </div>
  );
}
