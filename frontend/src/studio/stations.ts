export type StationKind =
  | "computer"
  | "bookshelf"
  | "noticeboard"
  | "trophy"
  | "folder"
  | "bench"
  | "vision"
  | "phone"
  | "calendar"
  | "frame"
  | "showcase"
  | "progress";

export interface Station {
  slug: StationKind;
  label: string;
  feature: string;
  description: string;
  route: string;
  position: [number, number, number];
  focus: [number, number, number];
  colour: string;
}

export const STATIONS: Station[] = [
  {
    slug: "computer",
    label: "Study workstation",
    feature: "AI study companion",
    description: "Ask the local model about a concept, its industry use and what to build next. Answers cite retrieved sources.",
    route: "/tutor",
    position: [0, 1.06, -1.05],
    focus: [0, 1.35, 1.6],
    colour: "#635BFF",
  },
  {
    slug: "bookshelf",
    label: "Bookshelf",
    feature: "Curriculum",
    description: "Your subjects, units and concepts. Each concept links to the industry skills it builds.",
    route: "/curriculum",
    position: [-4.45, 0, -1.35],
    focus: [-2.2, 1.5, 0.7],
    colour: "#FF804A",
  },
  {
    slug: "noticeboard",
    label: "Notice board",
    feature: "Opportunities",
    description: "Live jobs from verified sources and campus drives, ranked with explained eligibility.",
    route: "/opportunities",
    position: [2.55, 2.35, -3.22],
    focus: [1.6, 1.8, -0.9],
    colour: "#20CDB0",
  },
  {
    slug: "trophy",
    label: "Trophy cabinet",
    feature: "Achievements",
    description: "Verified skills and milestones. The cabinet fills with evidence, not with decoration.",
    route: "/skills",
    position: [4.2, 0.93, -1.35],
    focus: [2.4, 1.5, 0.5],
    colour: "#FFD54A",
  },
  {
    slug: "folder",
    label: "Resume station",
    feature: "Living resume",
    description: "Evidence-backed resume lines. Each suggestion needs your approval before it changes.",
    route: "/resume",
    position: [0.78, 0.79, -0.66],
    focus: [1.2, 1.35, 1.5],
    colour: "#635BFF",
  },
  {
    slug: "bench",
    label: "Innovation bench",
    feature: "Practical assessments",
    description: "Quizzes, scenario questions and project submissions that become competency evidence.",
    route: "/assess",
    position: [3.15, 0.86, 1.25],
    focus: [1.9, 1.4, 3.0],
    colour: "#14B8A0",
  },
  {
    slug: "vision",
    label: "Career vision board",
    feature: "Roadmap and gaps",
    description: "The prerequisite graph from where you are to your target role. Generated from real evidence.",
    route: "/roadmap",
    position: [-4.78, 2.15, 0.9],
    focus: [-2.4, 1.7, 1.7],
    colour: "#FF804A",
  },
  {
    slug: "phone",
    label: "Interview line",
    feature: "Interview practice",
    description: "Role-based questions with rubric scoring and qualitative feedback.",
    route: "/interview",
    position: [0.72, 0.79, -0.78],
    focus: [1.6, 1.35, 1.4],
    colour: "#FFD54A",
  },
  {
    slug: "calendar",
    label: "Calendar",
    feature: "Deadlines",
    description: "Application deadlines, drive dates and assessment reminders.",
    route: "/opportunities",
    position: [1.15, 2.3, -3.22],
    focus: [0.7, 1.7, -0.9],
    colour: "#635BFF",
  },
  {
    slug: "frame",
    label: "Profile frame",
    feature: "Professional profile",
    description: "Your academic details and professional links. You control what is shared.",
    route: "/profile",
    position: [-1.15, 2.15, -3.22],
    focus: [-0.8, 1.7, -1.0],
    colour: "#20CDB0",
  },
  {
    slug: "showcase",
    label: "Project shelf",
    feature: "Portfolio evidence",
    description: "Submitted and reviewed projects. A reviewed project is the strongest evidence you can add.",
    route: "/skills",
    position: [3.75, 2.3, -3.22],
    focus: [2.0, 1.7, -0.8],
    colour: "#14B8A0",
  },
  {
    slug: "progress",
    label: "Progress display",
    feature: "Readiness analytics",
    description: "Coverage of required skills over time, from stored records only.",
    route: "/analytics",
    position: [-3.05, 2.2, -3.22],
    focus: [-1.6, 1.7, -1.0],
    colour: "#FF804A",
  },
];

export const STATION_BY_SLUG = new Map(STATIONS.map((station) => [station.slug, station]));
