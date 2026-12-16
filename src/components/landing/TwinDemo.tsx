import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { FileText } from "lucide-react";

// The hero's demonstration: what a digital twin is, shown rather than said.
//
// One loop, about 16 seconds: the boat in profile opens up into its spaces and
// parts; a cursor clicks the keel bolts and their card comes up (finding,
// change order, work, class, drawing); the cursor opens the drawing, which
// comes up with the bolts marked and the revision in the title block.
//
// It is drawn in code (SVG and HTML), not a video: sharp at every size, a few
// kilobytes instead of megabytes, and the words can be edited here. The boat,
// part and numbers are the ones in the live demo (migration 049, S/Y Tessera),
// so "Try the live demo" opens the same boat. The drawing is the demo's too:
// DWG-104 rev D (public/demo-files, migration 052), so its sheet, scale,
// revisions and the frame of the finding here must match that PDF.
//
// Plays only while on screen; the step buttons under it take over and hold.
// With reduced motion it shows the part card and does not animate.

type Step = "closed" | "open" | "hover" | "part" | "toDrawing" | "drawing";

// How long each step holds before the next one, in milliseconds.
const SCRIPT: Array<{ step: Step; ms: number }> = [
  { step: "closed", ms: 1400 },
  { step: "open", ms: 2800 },
  { step: "hover", ms: 1300 },
  { step: "part", ms: 3800 },
  { step: "toDrawing", ms: 1100 },
  { step: "drawing", ms: 5600 },
];
const at = (s: Step) => SCRIPT.findIndex((x) => x.step === s);

// The three things a visitor should take away, in order. Each button jumps to
// the step that shows it.
const CHAPTERS: Array<{ n: string; label: string; text: string; step: Step }> = [
  { n: "1", label: "The boat", text: "The whole boat, part by part, each in the space it sits in.", step: "open" },
  { n: "2", label: "A part", text: "Click a part: its findings, costs, decisions and work on one card.", step: "part" },
  { n: "3", label: "Its drawing", text: "Open its drawing, with the part marked and the revision it was checked against.", step: "drawing" },
];
const chapterOf = (i: number) => (i >= at("drawing") ? 2 : i >= at("hover") ? 1 : 0);

// Drawing colours: the landing palette, so light and dark both work.
const INK = "hsl(var(--ink))";
const SOFT = "hsl(var(--ink-soft))";
const RULE = "hsl(var(--rule))";
const MARK = "hsl(var(--mark))";
const PAPER = "hsl(var(--paper))";
const line = (stroke = INK, width = 1.2, fill = "none") => ({ stroke, strokeWidth: width, fill });

// The keel bolts, in the boat drawing's units (viewBox 1000 × 420): the point
// the camera zooms on and the cursor clicks.
const BOLTS = { x: 546, y: 298 };
const ZOOM = 2.2;

// The hull in profile: sheer, plumb bow, canoe body, raked transom.
const HULL = "M95,206 Q520,214 948,190 L952,250 Q952,294 880,299 C760,307 420,307 300,299 C220,293 150,278 112,252 Z";

// The demo boat's other ten parts (migration 049), where they sit, as
// [x, y]; the keel bolts are the eleventh and are drawn on their own. Keep
// this in step with the seed: the panel says "11 parts".
const PART_MARKERS: Array<[number, number]> = [
  [410, 252], // Main engine
  [448, 242], // Exhaust elbow
  [370, 281], // Propeller shaft line
  [335, 298], // Cutless bearing
  [548, 352], // Keel
  [610, 150], // Mast and standing rigging
  [626, 199], // Starboard cap shroud chainplate
  [655, 243], // House battery bank
  [420, 298], // Engine raw-water seacock
  [680, 300], // Galley sink seacock
];

// The demo boat's five spaces (migration 049), labelled where they are.
const SPACES: Array<{ x: number; y: number; name: string }> = [
  { x: 142, y: 226, name: "Lazarette" },
  { x: 390, y: 226, name: "Engine room" },
  { x: 578, y: 226, name: "Saloon" },
  { x: 548, y: 277, name: "Keel sump" },
  { x: 820, y: 176, name: "Deck" },
];

// ─── The boat ────────────────────────────────────────────────────────────────

const Boat = ({ open, selected, hover, boltsRef }: {
  open: boolean;
  selected: boolean;
  hover: boolean;
  boltsRef: RefObject<SVGGElement>;
}) => (
  <svg viewBox="0 0 1000 420" className="twin-svg block h-full w-full" role="img"
    aria-label="Profile of a 32 metre sailing yacht, opened to show its spaces and parts">
    <defs>
      <clipPath id="twin-hull"><path d={HULL} /></clipPath>
      <pattern id="twin-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" style={line(RULE, 1)} />
      </pattern>
    </defs>

    {/* Everything zooms together, about the bolts, so they stay under the cursor. */}
    <g className="twin-zoom" style={{
      transform: selected ? `scale(${ZOOM})` : "none",
      transformOrigin: `${BOLTS.x}px ${BOLTS.y}px`,
    }}>
      {/* Waterline */}
      <line x1="20" y1="262" x2="980" y2="262" style={line(RULE, 1)} strokeDasharray="6 5" />

      {/* Rig */}
      <g style={{ opacity: open ? 0.5 : 1 }} className="twin-fade">
        <line x1="610" y1="183" x2="610" y2="6" style={line(INK, 2.2)} />
        <line x1="610" y1="166" x2="352" y2="174" style={line(INK, 1.8)} />
        <line x1="610" y1="10" x2="944" y2="190" style={line(SOFT, 0.8)} />
        <line x1="610" y1="10" x2="100" y2="205" style={line(SOFT, 0.8)} />
        <path d="M470,208 L500,183 L702,181 L726,204" style={line(INK, 1.2, PAPER)} />
      </g>

      {/* Inside the hull: bulkheads, sole, spaces, machinery. */}
      <g clipPath="url(#twin-hull)" className="twin-fade" style={{ opacity: open ? 1 : 0 }}>
        {[185, 325, 456, 700, 845].map((x) => (
          <line key={x} x1={x} y1="195" x2={x} y2="312" style={line(SOFT, 1)} />
        ))}
        <line x1="185" y1="258" x2="845" y2="258" style={line(SOFT, 1)} />
        <rect x="378" y="234" width="64" height="34" rx="2" style={line(INK, 1.2, "hsl(var(--paper-2))")} />
        <line x1="378" y1="246" x2="442" y2="246" style={line(SOFT, 0.8)} />
        <line x1="390" y1="272" x2="272" y2="322" style={line(INK, 1.6)} />
        <rect x="608" y="262" width="84" height="26" style={line(SOFT, 1, "url(#twin-hatch)")} />
        <rect x="712" y="262" width="110" height="24" style={line(SOFT, 1, "url(#twin-hatch)")} />
        <rect x="640" y="236" width="30" height="14" style={line(SOFT, 1)} />
        <line x1="610" y1="200" x2="610" y2="296" style={line(SOFT, 1)} strokeDasharray="4 3" />
        <rect x="560" y="240" width="62" height="6" style={line(SOFT, 0.8)} />
        <path d="M200,232 A17,17 0 0 1 234,232" style={line(SOFT, 1)} />
      </g>
      {/* Space names, outside the hull's clip: the deck is above it. */}
      <g className="twin-fade" style={{ opacity: open ? 1 : 0 }}>
        {SPACES.map((s) => (
          <text key={s.name} x={s.x} y={s.y} textAnchor="middle"
            className="mono twin-space-label twin-fade" style={{ fill: SOFT, fontSize: 13, opacity: hover ? 0 : 1 }}>
            {s.name.toUpperCase()}
          </text>
        ))}
      </g>

      {/* The hull skin: opaque when closed, a ghost when open. */}
      <path d={HULL} className="twin-fade" style={{ fill: PAPER, fillOpacity: open ? 0.06 : 1, stroke: "none" }} />
      <path d={HULL} clipPath="url(#twin-hull)" className="twin-fade"
        style={{ fill: "none", stroke: RULE, strokeWidth: 1, opacity: open ? 0 : 1 }}
        transform="translate(0,4)" />
      <path d="M100,262 L956,262 L952,250 Q952,294 880,299 C760,307 420,307 300,299 C220,293 150,278 112,262 Z"
        className="twin-fade" style={{ fill: MARK, fillOpacity: open ? 0 : 0.1, stroke: "none" }} />
      <path d={HULL} style={line(INK, 1.6)} />

      {/* Appendages: keel and bulb, rudder, shaft bracket and propeller. */}
      <path d="M500,304 L590,304 L566,388 L528,388 Z" style={line(INK, 1.4, PAPER)} />
      <ellipse cx="548" cy="392" rx="62" ry="12" style={line(INK, 1.4, PAPER)} />
      <path d="M196,286 L238,292 L228,378 L206,376 Z" style={line(INK, 1.4, PAPER)} />
      <line x1="217" y1="288" x2="217" y2="232" style={line(INK, 1.2)} className="twin-fade" opacity={open ? 1 : 0} />
      <line x1="326" y1="301" x2="272" y2="322" style={line(INK, 1.6)} />
      <line x1="300" y1="300" x2="292" y2="315" style={line(INK, 1.6)} />
      <ellipse cx="268" cy="324" rx="4" ry="15" style={line(INK, 1.2, PAPER)} />

      {/* Parts, coming in one after another. */}
      {PART_MARKERS.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="4" className="twin-pop"
          style={{ ...line(INK, 1.2, PAPER), opacity: open ? 1 : 0, transitionDelay: open ? `${600 + i * 70}ms` : "0ms" }} />
      ))}

      {/* The keel bolts: the part this demo opens. */}
      <g ref={boltsRef} className="twin-fade" style={{ opacity: open ? 1 : 0 }}>
        {Array.from({ length: 9 }, (_, i) => {
          const x = 510 + i * 9;
          const red = selected || hover;
          return (
            <g key={i}>
              <line x1={x} y1="286" x2={x} y2="318" style={line(red ? MARK : INK, red ? 2 : 1.4)} />
              <rect x={x - 3} y="283" width="6" height="3" style={line(red ? MARK : INK, 1, PAPER)} />
            </g>
          );
        })}
        <rect x="502" y="279" width="88" height="44" rx="2" className="twin-fade"
          style={{ ...line(MARK, 1.2), opacity: hover || selected ? 1 : 0 }} strokeDasharray="4 3" />
      </g>
    </g>

    {/* The section line that sweeps the hull as it opens. */}
    {open && <line key="scan" x1="960" y1="150" x2="960" y2="410" className="twin-scan" style={line(MARK, 1.4)} />}

    {/* Hover label, outside the zoom so it keeps its size. */}
    <g className="twin-fade" style={{ opacity: hover && !selected ? 1 : 0 }}>
      <rect x={BOLTS.x - 74} y="236" width="148" height="28" rx="2" style={line(INK, 1, INK)} />
      <text x={BOLTS.x} y="255" textAnchor="middle" className="mono" style={{ fill: PAPER, fontSize: 13 }}>
        Keel bolts (9)
      </text>
    </g>
  </svg>
);

// ─── The drawing ─────────────────────────────────────────────────────────────

// A section through the keel attachment: floors at frames 14 to 22, the keel
// flange, nine bolts with backing plates, the bolts marked, and a title block.
const Drawing = () => {
  const frames = Array.from({ length: 9 }, (_, i) => 14 + i);
  const fx = (i: number) => 150 + i * 72;
  return (
    <svg viewBox="0 0 1000 420" className="twin-svg block h-full w-full" role="img"
      aria-label="Drawing DWG-104, keel attachment, revision D, with the nine keel bolts marked">
      <rect x="8" y="8" width="984" height="404" style={line(INK, 1.2)} />
      <rect x="16" y="16" width="968" height="388" style={line(SOFT, 0.6)} />

      {/* Hull bottom, floors and keel flange */}
      <line x1="60" y1="150" x2="900" y2="150" style={line(INK, 1.6)} />
      <line x1="60" y1="160" x2="900" y2="160" style={line(INK, 1)} />
      {frames.map((f, i) => (
        <g key={f}>
          <rect x={fx(i) - 10} y="96" width="20" height="54" style={line(SOFT, 1, "hsl(var(--paper-2))")} />
          <text x={fx(i)} y="86" textAnchor="middle" className="mono" style={{ fill: SOFT, fontSize: 12 }}>FR {f}</text>
        </g>
      ))}
      <path d="M90,160 L870,160 L840,250 L120,250 Z" style={line(INK, 1.4)} />
      <line x1="80" y1="205" x2="880" y2="205" style={line(SOFT, 0.8)} strokeDasharray="14 4 2 4" />
      <text x="26" y="209" className="mono" style={{ fill: SOFT, fontSize: 11 }}>KEEL ℄</text>

      {/* The bolts: through floor, hull and flange, with nuts and plates. */}
      {frames.map((f, i) => {
        const x = fx(i);
        return (
          <g key={f}>
            <line x1={x} y1="100" x2={x} y2="236" style={line(MARK, 2.2)} />
            <rect x={x - 14} y="92" width="28" height="6" style={line(MARK, 1.2, PAPER)} />
            <rect x={x - 8} y="236" width="16" height="7" style={line(MARK, 1.2, PAPER)} />
          </g>
        );
      })}

      {/* The marking: the part's box, its name, and the finding on bolt 4. */}
      <rect x="118" y="70" width="634" height="186" rx="3" className="twin-pulse" style={line(MARK, 1.6)} strokeDasharray="7 4" />
      <line x1="752" y1="120" x2="800" y2="86" style={line(MARK, 1.2)} />
      <rect x="800" y="66" width="168" height="40" style={line(MARK, 1.2, PAPER)} />
      <text x="810" y="82" className="mono" style={{ fill: MARK, fontSize: 11 }}>PART · SAFETY-CRITICAL</text>
      <text x="810" y="98" className="mono" style={{ fill: MARK, fontSize: 12, fontWeight: 600 }}>KEEL BOLTS (9)</text>
      <circle cx={fx(3)} cy="190" r="18" style={line(MARK, 1.6)} />
      <line x1={fx(3) + 13} y1="203" x2={fx(3) + 60} y2="290" style={line(MARK, 1.2)} />
      <text x={fx(3) + 64} y="298" className="mono" style={{ fill: MARK, fontSize: 12 }}>NCR-2026-001 · BOLT #4, FR 17</text>

      {/* Dimensions */}
      <line x1={fx(0)} y1="276" x2={fx(8)} y2="276" style={line(SOFT, 0.8)} />
      <line x1={fx(0)} y1="268" x2={fx(0)} y2="284" style={line(SOFT, 0.8)} />
      <line x1={fx(8)} y1="268" x2={fx(8)} y2="284" style={line(SOFT, 0.8)} />
      <text x={(fx(0) + fx(8)) / 2} y="270" textAnchor="middle" className="mono" style={{ fill: SOFT, fontSize: 11 }}>8 × 600 = 4800</text>
      <text x="60" y="320" className="mono" style={{ fill: SOFT, fontSize: 11 }}>316L · SEE TABLE 2</text>

      {/* Revision triangle */}
      <path d="M470,300 L486,328 L454,328 Z" style={line(INK, 1.2)} />
      <text x="470" y="324" textAnchor="middle" className="mono" style={{ fill: INK, fontSize: 12 }}>D</text>

      {/* Title block */}
      <g>
        <rect x="620" y="330" width="364" height="74" style={line(INK, 1.2, PAPER)} />
        <line x1="620" y1="352" x2="984" y2="352" style={line(INK, 0.8)} />
        <line x1="620" y1="378" x2="984" y2="378" style={line(INK, 0.8)} />
        <line x1="800" y1="352" x2="800" y2="404" style={line(INK, 0.8)} />
        <line x1="900" y1="352" x2="900" y2="404" style={line(INK, 0.8)} />
        <text x="630" y="346" className="mono" style={{ fill: INK, fontSize: 12, fontWeight: 600 }}>S/Y TESSERA · KEEL ATTACHMENT</text>
        <text x="630" y="370" className="mono" style={{ fill: INK, fontSize: 12 }}>DWG-104</text>
        <text x="810" y="370" className="mono" style={{ fill: INK, fontSize: 12 }}>REV D</text>
        <text x="910" y="370" className="mono" style={{ fill: INK, fontSize: 12 }}>1:25</text>
        <text x="630" y="396" className="mono" style={{ fill: SOFT, fontSize: 11 }}>03.03.2025 · APPROVED</text>
        <text x="810" y="396" className="mono" style={{ fill: SOFT, fontSize: 11 }}>SHEET 1/1</text>
        <text x="910" y="396" className="mono" style={{ fill: SOFT, fontSize: 11 }}>A3</text>
      </g>
    </svg>
  );
};

// ─── The side panel ──────────────────────────────────────────────────────────

const Row = ({ k, children, delay }: { k: string; children: ReactNode; delay: number }) => (
  <div className="twin-row grid grid-cols-[72px_1fr] gap-3 border-t rule py-2.5" style={{ animationDelay: `${delay}ms` }}>
    <span className="label pt-0.5 text-[10px]">{k}</span>
    <div className="text-[13px] leading-snug">{children}</div>
  </div>
);

const Tag = ({ tone, children }: { tone: "mark" | "ink" | "soft"; children: ReactNode }) => (
  <span className={`mono ml-1.5 inline-block rounded-sm border px-1.5 py-px align-middle text-[10px] uppercase tracking-wider ${
    tone === "mark" ? "mark border-[hsl(var(--mark)/0.45)]" : tone === "ink" ? "ink border-[hsl(var(--ink)/0.4)]" : "soft rule"
  }`}>{children}</span>
);

const VesselPanel = () => (
  <div key="vessel" className="twin-panel">
    <p className="label mb-2 text-[10px]">Digital twin</p>
    <p className="serif mb-1 text-2xl font-semibold">S/Y Tessera</p>
    <p className="soft mb-6 text-[13px]">32.4 m sloop · BV class · built 2011</p>
    <dl className="grid grid-cols-2 border-l border-t rule">
      {/* The live demo's counts (migration 049): keep in step with the seed. */}
      {[["11", "parts"], ["5", "spaces"], ["12", "work packages"], ["4", "open findings"]].map(([n, k]) => (
        <div key={k} className="border-b border-r rule p-3">
          <dt className="label text-[9px]">{k}</dt>
          <dd className="serif text-xl font-semibold">{n}</dd>
        </div>
      ))}
    </dl>
    <p className="soft mt-6 text-[13px]">Every part sits where it is on board. Click one to open it.</p>
  </div>
);

const PartPanel = ({ dwgRef, active }: { dwgRef: RefObject<HTMLDivElement>; active: boolean }) => (
  <div key="part" className="twin-panel">
    <div className="mb-1 flex items-baseline justify-between gap-3">
      <p className="label text-[10px]">Part · safety-critical</p>
    </div>
    <p className="serif mb-1 text-2xl font-semibold">Keel bolts (9)</p>
    <p className="soft mb-4 text-[13px]">Keel · keel sump, frames 14–22</p>
    <Row k="Finding" delay={150}>
      NCR-2026-001 · Bolt #4 corroded beyond section limit <Tag tone="mark">High</Tag>
    </Row>
    <Row k="Change" delay={300}>
      CO-2026-002 · Renew all 9 bolts · <b>+€14,800 · +4 days</b> <Tag tone="ink">Awaiting owner</Tag>
    </Row>
    <Row k="Work" delay={450}>
      WP-STRUCT-001 · Withdraw, inspect, renew
    </Row>
    <Row k="Class" delay={600}>
      BV to witness · intermediate survey in 44 days
    </Row>
    <div ref={dwgRef} className="twin-row border-t rule pt-2.5" style={{ animationDelay: "750ms" }}>
      <div className={`flex items-center gap-2 rounded-sm border px-2.5 py-2 text-[13px] transition-colors ${
        active ? "border-[hsl(var(--ink))] bg-[hsl(var(--ink)/0.06)]" : "rule"
      }`}>
        <FileText className="h-4 w-4 shrink-0" />
        <span className="flex-1">DWG-104 · Keel attachment</span>
        <span className="mono soft text-[10px]">REV D</span>
      </div>
    </div>
  </div>
);

const DrawingPanel = () => (
  <div key="drawing" className="twin-panel">
    <p className="label mb-1 text-[10px]">Drawing · opened on the part</p>
    <p className="serif mb-1 text-2xl font-semibold">DWG-104</p>
    <p className="soft mb-4 text-[13px]">Keel attachment · sheet 1 of 1 · 1:25</p>
    <Row k="Marked" delay={150}>
      <span className="mark">Keel bolts (9)</span> · frames 14–22
    </Row>
    <Row k="Rev D" delay={300}>
      03 Mar 2025 · bolts and plates to 316L, Table 2 added <Tag tone="soft">Current</Tag>
    </Row>
    <Row k="Rev C" delay={450}>
      18 Jan 2019 · backing plates enlarged
    </Row>
    <Row k="Linked" delay={600}>
      NCR-2026-001 at frame 17, bolt #4
    </Row>
  </div>
);

// ─── The stage ───────────────────────────────────────────────────────────────

const TwinDemo = () => {
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [i, setI] = useState(reduced ? at("part") : 0);
  const [held, setHeld] = useState(reduced);
  const [visible, setVisible] = useState(false);
  const [clicks, setClicks] = useState(0);
  const [cursor, setCursor] = useState<{ x: number; y: number; show: boolean } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const boltsRef = useRef<SVGGElement>(null);
  const dwgRef = useRef<HTMLDivElement>(null);

  const step = SCRIPT[i].step;
  const open = i >= at("open");
  const hover = i >= at("hover");
  const selected = i >= at("part") && i < at("drawing");
  const drawing = i >= at("drawing");

  // Play only while the stage is on screen and the tab is in front.
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    let onScreen = false;
    const update = () => setVisible(onScreen && !document.hidden);
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; update(); }, { threshold: 0.25 });
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", update); };
  }, []);

  // Advance one step at a time; stops while held or off screen, and resumes
  // from the same step.
  useEffect(() => {
    if (held || !visible) return;
    const t = setTimeout(() => setI((n) => (n + 1) % SCRIPT.length), SCRIPT[i].ms);
    return () => clearTimeout(t);
  }, [i, held, visible]);

  // A click lands when the part opens and when the drawing opens.
  useEffect(() => {
    if (!held && (step === "part" || step === "drawing")) setClicks((c) => c + 1);
  }, [step, held]);

  // Where the cursor should be: over the bolts, then over the drawing link.
  // Measured from the page, so it follows the layout at every width.
  const place = useCallback(() => {
    const stage = stageRef.current?.getBoundingClientRect();
    if (!stage) return;
    // No target: the cursor fades out where it is.
    const hide = () => setCursor((c) => (c ? { ...c, show: false } : null));
    if (held) return hide();
    const target =
      step === "hover" || step === "part" ? boltsRef.current
      : step === "toDrawing" || step === "drawing" ? dwgRef.current
      : null;
    if (!target) return hide();
    const r = target.getBoundingClientRect();
    // On the drawing link, aim at its left half, where the name is.
    const x = step === "toDrawing" || step === "drawing" ? r.left + Math.min(r.width * 0.3, 90) : r.left + r.width / 2;
    setCursor({ x: x - stage.left, y: r.top + r.height / 2 - stage.top, show: true });
  }, [step, held]);

  useLayoutEffect(() => {
    // Wait a frame so the card's rows exist before the cursor aims at one.
    const id = requestAnimationFrame(place);
    window.addEventListener("resize", place);
    return () => { cancelAnimationFrame(id); window.removeEventListener("resize", place); };
  }, [place]);

  const chapter = chapterOf(i);

  return (
    <figure className="m-0">
      <div ref={stageRef} className="relative overflow-hidden rounded-sm border rule bg-paper shadow-[0_30px_80px_-40px_hsl(var(--ink)/0.45)]">
        {/* Window bar: where in the app we are. */}
        <div className="flex items-center justify-between gap-3 border-b rule px-4 py-2.5">
          <p className="mono truncate text-[11px]">
            <span className="font-semibold">YAM</span>
            <span className="soft"> / S/Y Tessera / </span>
            <span>{drawing ? "Drawings / DWG-104 rev D" : selected ? "Model / Keel bolts (9)" : "Model"}</span>
          </p>
          <span className="label shrink-0 text-[9px]">Illustration</span>
        </div>

        <div className="grid md:grid-cols-[minmax(0,1fr)_320px]">
          {/* The boat, and the drawing that opens over it. */}
          <div className="drafting relative aspect-[1000/420] border-b rule md:border-b-0 md:border-r">
            <div className="absolute inset-0 p-2 sm:p-4">
              <Boat open={open} selected={selected} hover={hover} boltsRef={boltsRef} />
            </div>
            <div className={`twin-sheet absolute inset-0 bg-paper p-2 sm:p-4 ${drawing ? "is-open" : ""}`} aria-hidden={!drawing}>
              <Drawing />
            </div>
          </div>

          {/* The card for whatever is selected. */}
          <div className="min-h-[300px] p-5 sm:p-6">
            {drawing ? <DrawingPanel /> : i >= at("part") ? <PartPanel dwgRef={dwgRef} active={step === "toDrawing"} /> : <VesselPanel />}
          </div>
        </div>

        {/* The cursor, and the ring where it clicks. */}
        {cursor && (
          <div className="twin-cursor pointer-events-none absolute left-0 top-0 z-10"
            style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)`, opacity: cursor.show ? 1 : 0 }} aria-hidden>
            {clicks > 0 && <span key={clicks} className="twin-click" />}
            <svg width="22" height="22" viewBox="0 0 22 22" className="-ml-[3px] -mt-[2px] drop-shadow">
              <path d="M3 2 L3 18 L7.5 14 L10.5 20.5 L13.5 19 L10.5 12.8 L16.5 12.8 Z"
                style={{ fill: INK, stroke: PAPER, strokeWidth: 1.4, strokeLinejoin: "round" }} />
            </svg>
          </div>
        )}
      </div>

      {/* What the visitor is looking at, and a way to step through it. */}
      <figcaption className="mt-4 grid gap-2 sm:grid-cols-3">
        {CHAPTERS.map((c, n) => (
          <button key={c.n} type="button"
            onClick={() => { setHeld(true); setI(at(c.step)); }}
            className={`group border-t-2 pt-3 text-left transition-colors ${
              n === chapter ? "border-[hsl(var(--mark))]" : "border-[hsl(var(--rule))] hover:border-[hsl(var(--ink-soft))]"
            }`}
            aria-pressed={held && n === chapter}>
            <span className="label text-[10px]">
              <span className={n === chapter ? "mark" : ""}>{c.n}</span> · {c.label}
            </span>
            <span className={`mt-1 block text-[13px] leading-snug transition-opacity ${n === chapter ? "ink" : "soft"}`}>{c.text}</span>
          </button>
        ))}
      </figcaption>
      {held && !reduced && (
        <button type="button" onClick={() => { setHeld(false); setI(0); }} className="label mt-3 text-[10px] underline-offset-4 hover:underline">
          ↻ Play again
        </button>
      )}
    </figure>
  );
};

export default TwinDemo;
