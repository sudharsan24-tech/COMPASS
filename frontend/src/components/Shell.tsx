import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../stores/auth";
import { Badge } from "./ui";

interface NavItem {
  to: string;
  label: string;
  group: string;
}

const STUDENT_NAV: NavItem[] = [
  { to: "/", label: "Dashboard", group: "Journey" },
  { to: "/curriculum", label: "Curriculum", group: "Journey" },
  { to: "/tutor", label: "Study companion", group: "Journey" },
  { to: "/assess", label: "Assessments", group: "Journey" },
  { to: "/skills", label: "Skills and evidence", group: "Journey" },
  { to: "/careers", label: "Career roles", group: "Career" },
  { to: "/gaps", label: "Skill gaps", group: "Career" },
  { to: "/roadmap", label: "Roadmap", group: "Career" },
  { to: "/opportunities", label: "Opportunities", group: "Career" },
  { to: "/resume", label: "Resume", group: "Readiness" },
  { to: "/interview", label: "Interviews", group: "Readiness" },
  { to: "/analytics", label: "Analytics", group: "Readiness" },
  { to: "/profile", label: "Profile", group: "Readiness" },
];

const FACULTY_NAV: NavItem[] = [
  { to: "/faculty", label: "Department insight", group: "Institution" },
  { to: "/faculty/curriculum", label: "Curriculum studio", group: "Institution" },
  { to: "/faculty/reviews", label: "Project reviews", group: "Institution" },
];

const PLACEMENT_NAV: NavItem[] = [
  { to: "/placement", label: "Placement drives", group: "Placement" },
  { to: "/placement/new", label: "New drive", group: "Placement" },
];

export function navForRole(role: string | undefined): NavItem[] {
  if (role === "faculty") return FACULTY_NAV;
  if (role === "placement") return PLACEMENT_NAV;
  return STUDENT_NAV;
}

function BrandMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.2" stroke="white" strokeWidth="1.7" opacity="0.85" />
      <path d="M15.8 8.2 13 13l-4.8 2.8L11 11z" fill="white" />
    </svg>
  );
}

export default function Shell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const items = navForRole(user?.role);

  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  const groups = Array.from(new Set(items.map((item) => item.group)));

  return (
    <div className="shell">
      <aside className={`sidebar${open ? " open" : ""}`} aria-label="Primary">
        <Link to="/" className="brand" style={{ textDecoration: "none" }}>
          <span className="brand-mark"><BrandMark /></span>
          <span>
            <span className="brand-name">COMPASS</span>
            <div className="brand-tag">From education to industry</div>
          </span>
        </Link>

        <nav>
          {groups.map((group) => (
            <div key={group}>
              <div className="nav-group-label">{group}</div>
              {items
                .filter((item) => item.group === group)
                .map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === "/"}
                    className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
                  >
                    <span className="dot" aria-hidden="true" />
                    {item.label}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>

        {user?.role === "student" && (
          <Link to="/studio" className="btn btn-primary" style={{ marginTop: "auto" }}>
            Enter COMPASS Studio
          </Link>
        )}

        <div style={{ fontSize: "var(--text-xs)", color: "var(--muted)", padding: "4px 8px" }}>
          Signed in as
          <div style={{ color: "var(--navy)", fontWeight: 700, fontSize: "var(--text-sm)" }}>{user?.full_name}</div>
          <Badge tone={user?.role === "student" ? "violet" : user?.role === "faculty" ? "mint" : "coral"}>
            {user?.role === "placement" ? "Placement officer" : user?.role}
          </Badge>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="btn btn-ghost btn-sm mobile-nav" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
            Menu
          </button>
          <div>
            <div style={{ fontSize: "0.68rem", letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--muted)" }}>
              COMPASS
            </div>
            <div style={{ fontWeight: 700, color: "var(--navy)", lineHeight: 1.1 }}>
              {user?.role === "faculty" ? "Institutional intelligence" : user?.role === "placement" ? "Campus placements" : "Student workspace"}
            </div>
          </div>
          <div className="spacer" />
          {user?.is_demo && <Badge tone="sun">Demo account</Badge>}
          {user?.role === "student" && (
            <Link to="/studio" className="btn btn-ghost btn-sm">
              Studio
            </Link>
          )}
          <button
            className="btn btn-quiet"
            onClick={() => {
              logout();
              navigate("/login");
            }}
          >
            Sign out
          </button>
        </header>
        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
