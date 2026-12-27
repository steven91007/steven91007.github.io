// The six rides of the home-page park (spec: docs/specs/3d-skill-park.md).
// One ride per skill group in profile.ts `skills`; evidence comes only from profile.ts `work` (public, confirmed numbers).
// Everything under `play` is a local, pre-written illustration: no model, company data or deployment is ever called.
import { skills, work } from './profile';

export type RideId = 'coaster' | 'racers' | 'wheel' | 'rapids' | 'tower' | 'carousel';
export type Stamp = 'ticket' | 'flag' | 'gondola' | 'boat' | 'gate' | 'horse';

export type Action = {
  id: string;
  label: string;
  /** a toggle changes the next run instead of running (Data Rapids › Model offline) */
  toggle?: boolean;
};

export type Result = {
  /** shown the moment the button is pressed: which route / station lights up */
  now: string;
  /** shown when the ride reaches the end (≤ 3 s) */
  done: string;
  /** label / value rows of the illustration */
  rows?: [string, string][];
  /** which `cases` entry the ticket shows after this result (multi-case tickets) */
  caseIndex?: number;
};

export type Case = {
  workId: string;     // profile.ts work id = /projects/ anchor
  text: string;       // what Amo did, from the public project text
  metric?: { value: string; measures: string };
};

export type Ride = {
  id: RideId;
  num: string;
  group: string;          // = skills[].group
  name: string;           // English ride name
  stamp: Stamp;
  stampLabel: string;
  examples: [string, string];   // two skill examples for the hover preview
  question: string;
  actions: Action[];
  results: Record<string, Result>;
  /** text in the status line before anything is pressed */
  idle: string;
  cases: Case[];
  extra?: { href: string; label: string }[];
  /** ride origin on the island, world units: [x, z] for the wide (≥ 960 px) and tall layouts */
  pos: { wide: [number, number]; tall: [number, number] };
  /** sign anchor above the ride, local [x, y, z]; `anchorTall` overrides it in the narrow (tall) layout */
  anchor: [number, number, number];
  anchorTall?: [number, number, number];
  /** footprint used for the hover outline and the click proxy, local [minX, minZ, maxX, maxZ] and height */
  foot: [number, number, number, number];
  height: number;
};

export const rides: Ride[] = [
  {
    id: 'coaster', num: '01', group: 'LLM & agents', name: 'Agent Coaster', stamp: 'ticket', stampLabel: 'Ticket',
    examples: ['LangGraph', 'tool calling'],
    question: 'Which tool should the agent call?',
    actions: [{ id: 'order', label: 'Look up order' }, { id: 'similar', label: 'Find similar mail' }],
    idle: '',
    results: {
      order: {
        now: 'To SQL Server…',
        done: 'SQL Server: exact lookup by order number.',
      },
      similar: {
        now: 'To Qdrant…',
        done: 'Qdrant: search by meaning.',
      },
    },
    cases: [{
      workId: 'procurement-mail',
      text: 'Tracks supplier deliveries with Outlook, SQL Server and Qdrant as tools.',
      metric: { value: '100+ users', measures: 'engineers and buyers' },
    }],
    extra: [{ href: '/projects/ai-powered-order-automation-platform/', label: 'Order agent replay ▶' }],
    pos: { wide: [-8.6, -3.6], tall: [-4.0, -0.6] },
    anchor: [0, 4.6, -1.6], foot: [-3.6, -2.5, 3.6, 3.5], height: 4.2,
  },
  {
    id: 'racers', num: '02', group: 'Evaluation', name: 'Replay Racers', stamp: 'flag', stampLabel: 'Checkered flag',
    examples: ['labelled test sets', 'regression replay'],
    question: '“We’ll confirm on Friday.” Confirmed or pending?',
    actions: [{ id: 'replay', label: 'Replay test' }],
    idle: '',
    results: {
      replay: {
        now: 'Same mail, two versions…',
        done: 'Regression caught before release.',
        rows: [['Expected', 'pending'], ['Version A', 'confirmed ✗'], ['Version B', 'pending ✓']],
      },
    },
    cases: [{
      workId: 'procurement-mail',
      text: 'Tested on 100 labelled supplier threads.',
      metric: { value: 'accuracy 89.5% → 99%', measures: 'delivery status, whole agent' },
    }],
    pos: { wide: [-8.2, 4.4], tall: [-4.0, 7.0] },
    anchor: [-3.2, 0.8, 0.2], anchorTall: [0, 2.2, 0], foot: [-3.9, -2.2, 3.9, 2.2], height: 1.6,
  },
  {
    id: 'wheel', num: '03', group: 'MLOps & LLMOps', name: 'Ops Wheel', stamp: 'gondola', stampLabel: 'Gondola',
    examples: ['MLflow', 'Langfuse'],
    question: 'Which record do you need?',
    actions: [{ id: 'model', label: 'Model version' }, { id: 'trace', label: 'Agent trace' }],
    idle: '',
    results: {
      model: {
        now: 'MLflow gondola incoming…',
        done: 'MLflow: version 7 in production, 6 archived.',
        caseIndex: 0,
      },
      trace: {
        now: 'Langfuse gondola incoming…',
        done: 'Langfuse: read → classify → look up → update.',
        caseIndex: 1,
      },
    },
    cases: [
      {
        workId: 'industrial-vision',
        text: 'Models versioned in MLflow, served on-prem with vLLM.',
        metric: { value: '3 s per image', measures: 'VLM inspection' },
      },
      {
        workId: 'procurement-mail',
        text: 'Every LLM call traced in self-hosted Langfuse.',
      },
    ],
    pos: { wide: [0, -4.6], tall: [-3.8, -8.2] },
    anchor: [0, 8.6, 0], foot: [-2.4, -1.4, 2.4, 1.6], height: 8,
  },
  {
    id: 'rapids', num: '04', group: 'Backend & data', name: 'Data Rapids', stamp: 'boat', stampLabel: 'Boat',
    examples: ['FastAPI', 'SQL Server'],
    question: 'What if the model goes offline?',
    actions: [{ id: 'send', label: 'Send request' }, { id: 'offline', label: 'Model offline', toggle: true }],
    idle: '',
    results: {
      send: {
        now: 'Through the FastAPI gate…',
        done: 'FastAPI → model → result.',
      },
      'send-offline': {
        now: 'Detour to the rule parser…',
        done: 'FastAPI → rule parser → result. Still answered.',
      },
    },
    cases: [{
      workId: 'production-ai',
      text: 'If the LLM is down, the rule parser takes over.',
      metric: { value: '~100 documents / month', measures: 'company-wide' },
    }],
    pos: { wide: [7.6, 4.4], tall: [3.6, -0.6] },
    anchor: [3.6, 0.8, 0.2], anchorTall: [0, 2.2, 0], foot: [-3.2, -2.3, 4.0, 2.3], height: 1.4,
  },
  {
    id: 'tower', num: '05', group: 'Delivery', name: 'Release Tower', stamp: 'gate', stampLabel: 'Gate',
    examples: ['Docker', 'GitLab CI/CD'],
    question: 'Who sends it to production?',
    actions: [{ id: 'approve', label: 'Approve release' }],
    idle: 'Awaiting approval',
    results: {
      approve: {
        now: 'Gate open…',
        done: 'In production, approved by a person.',
      },
    },
    cases: [{
      workId: 'production-ai',
      text: 'GitLab CI deploys to staging. A person approves production.',
      metric: { value: 'approval-gated releases', measures: 'every production release' },
    }],
    pos: { wide: [8.8, -3.8], tall: [4.0, -8.2] },
    anchor: [0, 8.2, 0], foot: [-1.6, -1.4, 1.6, 1.4], height: 7.6,
  },
  {
    id: 'carousel', num: '06', group: 'Computer vision', name: 'Vision Carousel', stamp: 'horse', stampLabel: 'Horse',
    examples: ['YOLO', 'OCR'],
    question: 'What is there, or what does it say?',
    actions: [{ id: 'detect', label: 'Detect objects' }, { id: 'read', label: 'Read text' }],
    idle: '',
    results: {
      detect: {
        now: 'Horse to the scan gate…',
        done: 'Detection: one horse, boxed.',
      },
      read: {
        now: 'Horse to the scan gate…',
        done: 'OCR: the ticket reads A06.',
      },
    },
    cases: [
      {
        workId: 'industrial-vision',
        text: 'YOLO and VLM inspection, people review the exceptions.',
        metric: { value: '10× inspection throughput', measures: 'whole workflow' },
      },
    ],
    extra: [{ href: '/projects/#document-qa', label: 'Document AI, phase 1 live: 30 → 5 min per review ↗' }],
    pos: { wide: [0, 1.9], tall: [4.2, 7.0] },
    anchor: [0, 4.6, 0], foot: [-2.5, -2.3, 2.5, 2.6], height: 4.2,
  },
];

export const skillItems = (group: string) => skills.find((s) => s.group === group)?.items ?? [];
export const workById = (id: string) => {
  const w = work.find((x) => x.id === id);
  if (!w) throw new Error(`rides.ts: unknown work id ${id}`);
  return w;
};
export const projectHref = (workId: string) => `/projects/#${workId}`;

/** Island size per layout, world units [width, depth]; the entrance sits on the front edge. */
export const island = { wide: { w: 30, d: 19, entrance: [0, 7.8] as [number, number] }, tall: { w: 17, d: 27, entrance: [0, 11.8] as [number, number] } };

// Fail the build early if the data drift apart.
for (const r of rides) {
  if (!skills.some((s) => s.group === r.group)) throw new Error(`rides.ts: ${r.id} uses unknown skill group ${r.group}`);
  r.cases.forEach((c) => workById(c.workId));
}
