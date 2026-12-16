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

export type Vec3 = [number, number, number];

export interface Station {
  /** Stable identifier. Stored in the database as `last_object`, so it must not change. */
  slug: StationKind;
  label: string;
  feature: string;
  description: string;
  route: string;
  colour: string;
  /** World-space origin of the interactive group. The object is modelled around this point. */
  position: Vec3;
  /** Local offset from `position` to the visible centre of the object (asymmetrical objects). */
  anchor: Vec3;
  /** Unit vector in world space pointing from the object toward the viewer's side (its front). */
  front: Vec3;
  /** Minimum camera distance from the anchor, metres. Framing distance is computed from the object bounds. */
  minDistance: number;
  /** Optional vertical bias added to the look-at point, metres. */
  lookLift?: number;
  /** Optional framing multiplier applied to the computed distance (1 = show full bounds). */
  zoom?: number;
}

/**
 * Centralised, typed station-focus configuration.
 *
 * Camera placement is derived from real world-space bounds:
 *   cameraGoal = worldCentre + front * distance(bounds, fov, aspect)
 * so the camera always arrives on the visible side of the object and looks
 * directly at it, regardless of room position or nesting.
 */
export const STATIONS: Station[] = [
  {
    slug: "computer",
    label: "Study workstation",
    feature: "AI study companion",
    description: "Ask the local model about a concept, its industry use and what to build next. Answers cite retrieved sources.",
    route: "/tutor",
    colour: "#635BFF",
    position: [-2.45, 1.38, -2.94],
    anchor: [0, 0.15, 0],
    front: [0, 0, 1],
    minDistance: 1.45,
    zoom: 0.68,
  },
  {
    slug: "folder",
    label: "Resume station",
    feature: "Living resume",
    description: "Evidence-backed resume lines. Each suggestion needs your approval before it changes.",
    route: "/resume",
    colour: "#635BFF",
    position: [-1.22, 0.81, -2.55],
    anchor: [0, 0, 0],
    front: [0, 0, 1],
    minDistance: 1.05,
  },
  {
    slug: "phone",
    label: "Interview line",
    feature: "Interview practice",
    description: "Role-based questions with rubric scoring and qualitative feedback.",
    route: "/interview",
    colour: "#F5B83D",
    position: [-0.58, 0.81, -2.28],
    anchor: [0, 0, 0],
    front: [0, 0, 1],
    minDistance: 1.0,
  },
  {
    slug: "bookshelf",
    label: "Floating bookshelf",
    feature: "Curriculum",
    description: "Your subjects, units and concepts. Each concept links to the industry skills it builds.",
    route: "/curriculum",
    colour: "#FF805D",
    position: [0.62, 2.02, -3.42],
    anchor: [0, 0.05, 0],
    front: [0, 0, 1],
    minDistance: 2.1,
  },
  {
    slug: "showcase",
    label: "Project shelf",
    feature: "Project showcase",
    description: "Submitted and reviewed projects. A reviewed project is the strongest evidence you can add.",
    route: "/skills",
    colour: "#14B8A6",
    position: [1.78, 1.55, -3.435],
    anchor: [0, 0, 0],
    front: [0, 0, 1],
    minDistance: 1.55,
  },
  {
    slug: "noticeboard",
    label: "Notice board",
    feature: "Opportunities",
    description: "Live jobs from verified sources and campus drives, ranked with explained eligibility.",
    route: "/opportunities",
    colour: "#14B8A6",
    position: [2.82, 2.18, -3.435],
    anchor: [0, 0, 0],
    front: [0, 0, 1],
    minDistance: 1.8,
  },
  {
    slug: "calendar",
    label: "Calendar",
    feature: "Deadlines",
    description: "Application deadlines, drive dates and interview reminders.",
    route: "/opportunities",
    colour: "#635BFF",
    position: [3.72, 1.48, -3.435],
    anchor: [0, 0, 0],
    front: [0, 0, 1],
    minDistance: 1.35,
  },
  {
    slug: "progress",
    label: "Progress display",
    feature: "Readiness analytics",
    description: "Coverage of required skills over time, from stored records only.",
    route: "/analytics",
    colour: "#FF805D",
    position: [4.5, 2.22, -3.435],
    anchor: [0, 0, 0],
    front: [0, 0, 1],
    minDistance: 1.45,
  },
  {
    slug: "vision",
    label: "Career vision board",
    feature: "Roadmap and gaps",
    description: "The prerequisite graph from where you are to your target role. Generated from real evidence.",
    route: "/roadmap",
    colour: "#FF805D",
    position: [5.13, 2.05, -2.35],
    anchor: [0, 0, 0],
    front: [-1, 0, 0],
    minDistance: 2.0,
  },
  {
    slug: "trophy",
    label: "Trophy cabinet",
    feature: "Achievements",
    description: "Verified skills and milestones. The cabinet fills with evidence, not with decoration.",
    route: "/skills",
    colour: "#F5B83D",
    position: [4.95, 1.18, -0.75],
    anchor: [0, 0, 0],
    front: [-1, 0, 0],
    minDistance: 2.0,
  },
  {
    slug: "frame",
    label: "Profile frame",
    feature: "Professional profile",
    description: "Your academic details and professional links. You control what is shared.",
    route: "/profile",
    colour: "#14B8A6",
    position: [-5.13, 1.92, 1.55],
    anchor: [0, 0, 0],
    front: [1, 0, 0],
    minDistance: 1.75,
  },
  {
    slug: "bench",
    label: "Project workbench",
    feature: "Projects and practical evidence",
    description: "Submit projects and repositories here. A faculty rubric review turns them into verified competency evidence.",
    route: "/skills",
    colour: "#14B8A6",
    position: [2.55, 0.92, 1.45],
    anchor: [0, 0, 0],
    front: [0, 0, 1],
    minDistance: 1.9,
  },
];

export const STATION_BY_SLUG = new Map(STATIONS.map((station) => [station.slug, station]));

/** Overview camera when no station is selected. */
export const ROOM_VIEW = {
  position: [1.15, 2.5, 6.35] as Vec3,
  lookAt: [-0.2, 1.45, -1.35] as Vec3,
};

export const ROOM_BOUNDS = {
  minX: -4.78,
  maxX: 4.78,
  minY: 0.38,
  maxY: 4.15,
  minZ: -3.05,
  maxZ: 6.6,
};
