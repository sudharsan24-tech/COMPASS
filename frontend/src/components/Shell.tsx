import { useEffect, useRef, useState } from "react";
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
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.2" stroke="white" strokeWidth="1.7" opacity="0.85" />
      <path d="M15.8 8.2 13 13l-4.8 2.8L11 11z" fill="white" />
    </svg>
  );
}

function matchesRoute(pathname: string, to: string): boolean {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(`${to}/`);
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

export default function Shell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const items = navForRole(user?.role);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const buttonsRef = useRef<Record<string, HTMLButtonElement | null>>({});

  const groups = Array.from(new Set(items.map((item) => item.group)));
  const activeItem = items
    .filter((item) => matchesRoute(location.pathname, item.to))
    .sort((a, b) => b.to.length - a.to.length)[0];
  const activeGroup = activeItem?.group ?? null;
  const homePath = user?.role === "faculty" ? "/faculty" : user?.role === "placement" ? "/placement" : "/";
  const roleLabel =
    user?.role === "faculty" ? "Institutional intelligence" : user?.role === "placement" ? "Campus placements" : "Student workspace";

  useEffect(() => {
    setOpenGroup(null);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  // Close on outside click, or on Escape (focus returns to the open heading).
  useEffect(() => {
    if (!openGroup) return;
    const group = openGroup;
    const onPointerDown = (event: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) setOpenGroup(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenGroup(null);
        buttonsRef.current[group]?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openGroup]);

  function openAndFocusFirst(group: string) {
    setOpenGroup(group);
    const id = `nav-menu-${slug(group)}`;
    window.requestAnimationFrame(() => {
      navRef.current?.querySelector<HTMLElement>(`#${id} .nav-menu-item`)?.focus();
    });
  }

  function onMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const menu = event.currentTarget;
    const links = Array.from(menu.querySelectorAll<HTMLElement>(".nav-menu-item"));
    const index = links.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      links[(index + 1) % links.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      links[(index - 1 + links.length) % links.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      links[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      links[links.length - 1]?.focus();
    }
  }

  return (
    <div className="shell">
      <header className="topnav">
        <div className="topnav-inner">
          <Link to={homePath} className="brand topnav-brand" aria-label="COMPASS home">
            <span className="brand-mark">
              <BrandMark />
            </span>
            <span className="brand-text">
              <span className="brand-name">COMPASS</span>
              <span className="brand-tag">From education to industry</span>
            </span>
          </Link>

          <div ref={navRef} className="topnav-nav-wrap">
            <nav className="topnav-nav" aria-label="Primary">
              {groups.map((group) => {
                const isOpen = openGroup === group;
                const menuId = `nav-menu-${slug(group)}`;
                const groupItems = items.filter((item) => item.group === group);
                return (
                  <div key={group} className={`nav-cat${isOpen ? " open" : ""}${activeGroup === group ? " current" : ""}`}>
                    <button
                      type="button"
                      ref={(el) => {
                        buttonsRef.current[group] = el;
                      }}
                      className="nav-cat-btn"
                      aria-expanded={isOpen}
                      aria-controls={menuId}
                      aria-haspopup="true"
                      onClick={() => setOpenGroup(isOpen ? null : group)}
                      onKeyDown={(event) => {
                        if (event.key === "ArrowDown") {
                          event.preventDefault();
                          openAndFocusFirst(group);
                        }
                      }}
                    >
                      {group}
                      <svg className="chev" width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                        <path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                    {isOpen && (
                      <div className="nav-menu" id={menuId} role="group" aria-label={`${group} modules`} onKeyDown={onMenuKeyDown}>
                        {groupItems.map((item) => (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            end={item.to === "/"}
                            className={({ isActive }) => `nav-menu-item${isActive ? " active" : ""}`}
                            onClick={() => setOpenGroup(null)}
                          >
                            <span className="dot" aria-hidden="true" />
                            <span>{item.label}</span>
                          </NavLink>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>

          <div className="topnav-actions">
            {user?.is_demo && <Badge tone="sun">Demo account</Badge>}
            <div className="topnav-user">
              <span className="topnav-user-name">{user?.full_name}</span>
              <span className="topnav-user-role">{roleLabel}</span>
            </div>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                logout();
                navigate("/login");
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  );
}
