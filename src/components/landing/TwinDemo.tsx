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

// The boat is drawn as a general arrangement in profile, bow to the right.
// Its shell, rudder, keel fin and engine pod are the owner's NB-60 design
// (university thesis, GA drawing 5 of 9), scaled to the demo boat: transom at
// x 70, stem at x 920, waterline at y 268, keel bulb at the seed's draft of
// 4.2 m (y 381). No lifelines. The interior is laid out for this hull around
// the demo's five spaces. The rig is taller than the frame, so the mast and
// stays run off the top, as on a sheet that crops the rig.
const WL = 268;

// The keel bolts, in the boat drawing's units (viewBox 1000 × 420): the point
// the camera zooms on and the cursor clicks.
const BOLTS = { x: 460, y: 295 };
const ZOOM = 2.2;

// Sheer and hull: near-straight sheer, vertical transom, plumb stem, shallow
// canoe body.
type Pt = [number, number];
const HULL = "M70,192 C400,190 700,187 920,182 L919,250 C912,266 890,276 848,281 "
  + "C760,288 620,294 503,294 C400,294 250,284 70,268 Z";

// The rig: the masthead is far above the frame, so each stay is the line to it,
// cut at the top edge.
const MAST_X = 500;
const MASTHEAD: Pt = [MAST_X, -896];
const toMasthead = (x: number, y: number) => {
  const xAtTop = x + (MASTHEAD[0] - x) * (y / (y - MASTHEAD[1]));
  return { x1: x, y1: y, x2: xAtTop, y2: 0 };
};

// The demo boat's other ten parts (migration 049), where they sit, as
// [x, y]; the keel bolts are the eleventh and are drawn on their own. Keep
// this in step with the seed: the panel says "11 parts".
const PART_MARKERS: Array<[number, number]> = [
  [366, 268], // Main engine
  [328, 224], // Exhaust elbow
  [341, 309], // Propeller shaft line (in the pod)
  [322, 309], // Cutless bearing
  [460, 335], // Keel
  [MAST_X, 90], // Mast and standing rigging
  [514, 186], // Starboard cap shroud chainplate
  [600, 278], // House battery bank
  [376, 291], // Engine raw-water seacock
  [414, 292], // Galley sink seacock
];

// The demo boat's five spaces (migration 049), labelled where they are.
const SPACES: Array<{ x: number; y: number; name: string }> = [
  { x: 115, y: 230, name: "Lazarette" },
  { x: 362, y: 239, name: "Engine room" },
  { x: 250, y: 212, name: "Saloon" },
  { x: 460, y: 280, name: "Keel sump" },
  { x: 840, y: 172, name: "Deck" },
];

// Line weights, heaviest first: hull, structure, gear, joinery, thin lines.
const W = { hull: 1.7, heavy: 1.25, gear: 1, joinery: 0.75, fine: 0.55 };

// Text that stays legible over lines: a paper halo behind the glyphs.
const halo = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" as const, strokeLinejoin: "round" as const };

// ─── The boat ────────────────────────────────────────────────────────────────

// What you see of the boat from outside: coachroof, doghouse, sprit, hull.
const Outside = ({ open }: { open: boolean }) => (
  <g>
    {/* Antifouling below the waterline and the boot top, on the closed hull. */}
    <g clipPath="url(#twin-hull)" className="twin-fade" style={{ opacity: open ? 0 : 1 }}>
      <rect x="0" y={WL} width="1000" height="40" style={{ fill: MARK, fillOpacity: 0.09 }} />
      <line x1="0" y1={WL - 4} x2="1000" y2={WL - 4} style={line(SOFT, W.joinery)} />
      {/* Cove stripe, under the sheer. */}
      <path d="M78,200 C400,198 700,195 912,190" style={line(SOFT, W.fine)} />
    </g>

    {/* Coachroof, from the cockpit forward, with its three side windows. */}
    <path d="M160,190 L350,173 L768,173 L774,182" style={line(INK, W.heavy, PAPER)} />
    <g className="twin-fade" style={{ opacity: open ? 0.25 : 1 }}>
      {[238, 275, 313].map((x) => (
        <rect key={x} x={x} y="179" width="23" height="6" rx="1.5" style={line(INK, W.joinery, "hsl(var(--ink) / 0.14)")} />
      ))}
    </g>
    {/* Doghouse over the companionway, swept forward to the mast. */}
    <path d="M349,173 L349,143 C420,144 510,152 578,170 L578,173" style={line(INK, W.heavy, PAPER)} />
    <path d="M357,150 L357,166 L540,166 C500,158 430,151 357,150 Z" style={line(SOFT, W.joinery, "hsl(var(--ink) / 0.1)")} />

    {/* Toe rail and foredeck hatches. No lifelines. */}
    <path d="M70,189 C400,187 700,184 920,179" style={line(SOFT, W.fine)} />
    <rect x="796" y="178.5" width="24" height="3" style={line(INK, W.joinery, PAPER)} />
    <rect x="852" y="177" width="16" height="3" style={line(INK, W.joinery, PAPER)} />

    {/* Bowsprit, and the anchor in its recess at the stem. */}
    <path d="M920,186 L986,189 L922,218 Z" style={line(INK, W.heavy, PAPER)} />
    <g style={line(INK, W.joinery)}>
      <path d="M894,206 L914,220 M906,214 L900,224 M896,220 Q900,228 908,224" />
    </g>
  </g>
);

// The rig, cut by the top of the frame.
const Rig = ({ open }: { open: boolean }) => (
  <g className="twin-fade" style={{ opacity: open ? 0.45 : 1 }}>
    {/* Forestay to the stem, backstay to the transom, shrouds to the chainplates. */}
    <line {...toMasthead(920, 182)} style={line(INK, W.joinery)} />
    <line {...toMasthead(74, 191)} style={line(INK, W.joinery)} />
    <line {...toMasthead(514, 187)} style={line(SOFT, W.fine)} />
    <line x1="530" y1="187" x2="510" y2="0" style={line(SOFT, W.fine)} />
    <line x1="478" y1="188" x2="492" y2="0" style={line(SOFT, W.fine)} />

    {/* Mast, stepped through the coachroof; boom over the cockpit. */}
    <path d={`M${MAST_X - 5},0 L${MAST_X + 5},0 L${MAST_X + 5},173 L${MAST_X - 5},173 Z`} style={line(INK, W.heavy, PAPER)} />
    <path d="M495,118 L118,123 Q114,126 118,129 L495,127 Z" style={line(INK, W.heavy, PAPER)} />
    <line x1="495" y1="122.5" x2="128" y2="126" style={line(SOFT, W.fine)} />
    <line x1="496" y1="160" x2="456" y2="127" style={line(INK, W.joinery)} />
    <path d="M136,129 L132,191 L144,129 M124,191 L142,191" style={line(SOFT, W.fine)} />
  </g>
);

// Inside the hull: bulkheads, soles, machinery, joinery. Clipped to the hull.
const Inside = ({ open }: { open: boolean }) => (
  <g clipPath="url(#twin-hull)" className="twin-fade" style={{ opacity: open ? 1 : 0 }}>
    {/* Watertight bulkheads (heavier) and joinery bulkheads. */}
    {[160, 488, 759].map((x) => <line key={x} x1={x} y1="170" x2={x} y2="300" style={line(INK, W.gear)} />)}
    {[324, 395, 626, 675].map((x) => <line key={x} x1={x} y1="175" x2={x} y2="266" style={line(SOFT, W.joinery)} />)}

    {/* Soles: main sole from saloon to forward cabin; forepeak a step up. */}
    <line x1="160" y1="266" x2="759" y2="266" style={line(INK, W.gear)} />
    <line x1="759" y1="255" x2="910" y2="255" style={line(SOFT, W.joinery)} />

    {/* Lazarette: the tender, stowed; the rudder stock. */}
    <rect x="76" y="239" width="80" height="18" rx="9" style={line(INK, W.joinery, PAPER)} />
    <path d="M86,248 L146,248 M100,239 L100,257 M126,239 L126,257" style={line(SOFT, W.fine)} />
    <line x1="99" y1="272" x2="99" y2="259" style={line(INK, W.gear)} strokeDasharray="4 3" />

    {/* Saloon: settee with lockers under, cushions, a shelf above. */}
    <path d="M172,266 L172,224 Q172,221 175,221 L181,221 L181,238 L318,238 L318,266" style={line(INK, W.joinery, PAPER)} />
    <rect x="181" y="232" width="137" height="6" style={line(SOFT, W.fine, "url(#twin-hatch)")} />
    {[208, 236, 264, 292].map((x) => <line key={x} x1={x} y1="238" x2={x} y2="266" style={line(SOFT, W.fine)} />)}
    <line x1="166" y1="218" x2="318" y2="218" style={line(SOFT, W.joinery)} strokeDasharray="2 2" />

    {/* Engine room: the engine on its pod, exhaust, and the companionway over it. */}
    <g style={line(INK, W.gear, "hsl(var(--paper-2))")}>
      <rect x="338" y="252" width="50" height="32" rx="2" />
      <rect x="344" y="245" width="40" height="7" rx="2" />
      <rect x="326" y="266" width="12" height="22" rx="1" />
    </g>
    {[350, 362, 374].map((x) => <line key={x} x1={x} y1="256" x2={x} y2="280" style={line(SOFT, W.fine)} />)}
    <line x1="330" y1="288" x2="392" y2="288" style={line(INK, W.gear)} />
    <path d="M340,245 L340,238 Q340,233 334,233 L328,233 L328,222" style={line(INK, W.gear)} />
    <path d="M376,293 L376,286 M371,289 L381,283 M371,283 L381,289" style={line(INK, W.joinery)} />
    <path d="M347,176 L404,266" style={line(INK, W.joinery)} />
    {[190, 204, 218, 232, 246].map((y, k) => (
      <line key={y} x1={356 + k * 8.9} y1={y} x2={368 + k * 8.9} y2={y} style={line(INK, W.joinery)} />
    ))}

    {/* Galley: counter, sink, oven, cupboards; a shelf above. */}
    <path d="M398,227 L486,227 M398,227 L398,266 M432,227 L432,266 M462,227 L462,266" style={line(INK, W.joinery)} />
    <path d="M406,227 L406,231 L420,231 L420,227" style={line(INK, W.joinery)} />
    <rect x="436" y="234" width="22" height="22" rx="1" style={line(INK, W.joinery)} />
    <line x1="440" y1="240" x2="454" y2="240" style={line(SOFT, W.fine)} />
    <line x1="400" y1="192" x2="484" y2="192" style={line(SOFT, W.joinery)} />
    <line x1="414" y1="231" x2="414" y2="291" style={line(SOFT, W.fine)} strokeDasharray="3 3" />

    {/* Under the galley sole: the keel sump and its floor. */}
    <line x1="430" y1="284" x2="490" y2="284" style={line(INK, W.gear)} />

    {/* The keel-stepped mast, down to the hull. */}
    <g style={line(SOFT, W.joinery)} strokeDasharray="4 3">
      <line x1={MAST_X - 5} y1="176" x2={MAST_X - 5} y2="294" />
      <line x1={MAST_X + 5} y1="176" x2={MAST_X + 5} y2="294" />
    </g>

    {/* Guest cabin: berth with drawers, lockers above. Battery bank under the sole. */}
    <rect x="512" y="243" width="104" height="8" rx="2" style={line(INK, W.joinery, PAPER)} />
    <path d="M512,251 L512,266 M616,251 L616,266" style={line(INK, W.joinery)} />
    {[530, 572].map((x) => <rect key={x} x={x} y="255" width="24" height="6" rx="1" style={line(SOFT, W.joinery)} />)}
    {[540, 580].map((x) => <rect key={x} x={x} y="180" width="34" height="9" rx="2" style={line(SOFT, W.joinery)} />)}
    <rect x="584" y="270" width="32" height="16" style={line(INK, W.joinery, "hsl(var(--paper-2))")} />
    {[592, 600, 608].map((x) => <line key={x} x1={x} y1="270" x2={x} y2="286" style={line(SOFT, W.fine)} />)}

    {/* Head: mirror, basin, WC. */}
    <rect x="640" y="198" width="14" height="18" style={line(SOFT, W.joinery)} />
    <path d="M638,232 Q647,242 656,232 Z M647,238 L647,266" style={line(INK, W.joinery)} />
    <path d="M660,266 L660,256 L672,256 Q674,262 670,266" style={line(INK, W.joinery)} />

    {/* Forward cabin: wardrobe. Forepeak: sail locker and ladder to the hatch. */}
    <path d="M716,226 L756,226 L756,266 M716,226 L716,266 M736,226 L736,266" style={line(INK, W.joinery)} />
    <path d="M839,184 L839,255" style={line(INK, W.joinery)} />
    {[194, 206, 218, 230, 242].map((y) => <line key={y} x1="833" y1={y} x2="845" y2={y} style={line(INK, W.joinery)} />)}
  </g>
);

// Keel fin and bulb, rudder at the transom, and the engine's pod drive.
const Appendages = () => (
  <g>
    <path d="M435,293 L484,293 L484,366 L435,366 Z" style={line(INK, W.hull, PAPER)} />
    <path d="M400,372 C420,364 470,363 508,364 C526,365 530,379 508,381 C470,383 420,380 400,372 Z" style={line(INK, W.hull, PAPER)} />
    <line x1="408" y1="372.5" x2="520" y2="372.5" style={line(SOFT, W.fine)} strokeDasharray="10 3 2 3" />
    <path d="M84,271 L114,273 C113,300 112,325 108,335 C104,341 96,341 92,335 C88,318 86,295 84,271 Z" style={line(INK, W.hull, PAPER)} />
    <line x1="99" y1="272" x2="99" y2="336" style={line(SOFT, W.fine)} strokeDasharray="6 3" />
    {/* Pod: leg under the engine's gearbox, lower unit, propeller aft. */}
    <path d="M327,288 L340,288 L339,305 L328,305 Z" style={line(INK, W.gear, PAPER)} />
    <path d="M322,305 L346,305 Q352,309 346,313 L322,313 Z" style={line(INK, W.gear, PAPER)} />
    <ellipse cx="318" cy="309" rx="2.4" ry="9" style={line(INK, W.gear, PAPER)} />
  </g>
);

// Waterline, dimensions and the sheet's own notes. The words hide on phones,
// where they would be too small to read (twin-space-label, landing.css).
const Notes = ({ selected }: { selected: boolean }) => (
  // The words fade while zoomed on the part, where they would come up large.
  <g className="mono twin-fade" style={{ fill: SOFT, fontSize: 10, fillOpacity: selected ? 0 : 1 }}>
    <line x1="20" y1={WL} x2="980" y2={WL} style={line(SOFT, W.fine)} strokeDasharray="14 4 2 4" />
    <text x="22" y={WL - 5} className="twin-space-label">DWL</text>
    {/* LOA, under the boat. */}
    <g style={line(SOFT, W.fine)}>
      <line x1="70" y1="404" x2="920" y2="404" />
      <line x1="70" y1="398" x2="70" y2="410" />
      <line x1="920" y1="398" x2="920" y2="410" />
      <line x1="70" y1="272" x2="70" y2="398" strokeDasharray="2 4" />
      <line x1="920" y1="256" x2="920" y2="398" strokeDasharray="2 4" />
    </g>
    <text x="250" y="399" textAnchor="middle" className="twin-space-label">LOA 32.40 M</text>
    {/* Draft, at the bow. */}
    <g style={line(SOFT, W.fine)}>
      <line x1="972" y1={WL} x2="972" y2="381" />
      <line x1="966" y1="381" x2="978" y2="381" />
      <line x1="532" y1="381" x2="964" y2="381" strokeDasharray="2 4" />
    </g>
    <text x="964" y="330" textAnchor="end" className="twin-space-label">T 4.20 M</text>
    <text x="130" y="336" className="twin-space-label">PROFILE · GENERAL ARRANGEMENT</text>
  </g>
);

const Boat = ({ open, selected, hover, boltsRef }: {
  open: boolean;
  selected: boolean;
  hover: boolean;
  boltsRef: RefObject<SVGGElement>;
}) => (
  <svg viewBox="0 0 1000 420" className="twin-svg block h-full w-full" role="img"
    aria-label="General arrangement of a 32 metre sailing yacht in profile, opened to show its spaces and parts">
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
      <Notes selected={selected} />
      <Rig open={open} />
      <Appendages />

      {/* The hull skin: opaque when closed, a ghost when open. */}
      <path d={HULL} className="twin-fade" style={{ fill: PAPER, fillOpacity: open ? 0.04 : 1, stroke: "none" }} />
      <Inside open={open} />
      <Outside open={open} />
      <path d={HULL} style={line(INK, W.hull)} />

      {/* Space names, outside the hull's clip: the deck is above it. */}
      <g className="twin-fade" style={{ opacity: open ? 1 : 0 }}>
        {SPACES.map((s) => (
          <text key={s.name} x={s.x} y={s.y} textAnchor="middle"
            className="mono twin-space-label twin-fade" style={{ fill: SOFT, fontSize: 12, ...halo, opacity: hover ? 0 : 1 }}>
            {s.name.toUpperCase()}
          </text>
        ))}
      </g>

      {/* Parts, coming in one after another. */}
      {PART_MARKERS.map(([x, y], i) => (
        <g key={i} className="twin-pop" style={{ opacity: open ? 1 : 0, transitionDelay: open ? `${600 + i * 70}ms` : "0ms" }}>
          <circle cx={x} cy={y} r="4.5" style={line(INK, W.gear, PAPER)} />
          <circle cx={x} cy={y} r="1.3" style={{ fill: INK }} />
        </g>
      ))}

      {/* The keel bolts: the part this demo opens. As on DWG-104: bolt 1 at
          FR 16, then four pairs 350 mm apart (bolts 4/5 at FR 17), seen side-on,
          so each pair shows as two close lines. */}
      <g ref={boltsRef} className="twin-fade" style={{ opacity: open ? 1 : 0 }}>
        {[-700, -350, 0, 350, 700].map((X, i) => {
          const x = BOLTS.x + X * 0.025;
          const red = selected || hover;
          return (
            <g key={X}>
              {(i === 0 ? [0] : [-0.9, 0.9]).map((d) => (
                <line key={d} x1={x + d} y1="286" x2={x + d} y2="306" style={line(red ? MARK : INK, red ? 1.3 : 0.9)} />
              ))}
              <rect x={x - 2.2} y="284" width="4.4" height="2" style={line(red ? MARK : INK, W.fine, PAPER)} />
            </g>
          );
        })}
        <rect x="432" y="278" width="56" height="33" rx="2" className="twin-fade"
          style={{ ...line(MARK, 1.2), opacity: hover || selected ? 1 : 0 }} strokeDasharray="4 3" />
      </g>
    </g>

    {/* The section line that sweeps the hull as it opens. */}
    {open && <line key="scan" x1="960" y1="150" x2="960" y2="410" className="twin-scan" style={line(MARK, 1.4)} />}

    {/* Hover label, outside the zoom so it keeps its size. */}
    <g className="twin-fade" style={{ opacity: hover && !selected ? 1 : 0 }}>
      <rect x={BOLTS.x - 74} y="232" width="148" height="28" rx="2" style={line(INK, 1, INK)} />
      <text x={BOLTS.x} y="251" textAnchor="middle" className="mono" style={{ fill: PAPER, fontSize: 13 }}>
        Keel bolts (9)
      </text>
    </g>
  </svg>
);

// ─── The drawing ─────────────────────────────────────────────────────────────

// DWG-104 at a glance, in the same layout as the PDF: section A-A along the
// port bolt row (shell, keel bearer, floors at FR 16-18, the top plate and
// keel head cut, the fin to a break), section B-B at FR 17, the plan on the
// top plate with its nine holes, and the title block. The design is the
// PDF's (scripts/make-demo-drawing.py): a 1750 × 390 × 80 top plate, nine
// M42 bolts tapped into it, bolt 1 on the centreline at FR 16 and four pairs
// 130 mm either side, 350 mm apart; the pairs at FR 17 and FR 18 go through
// the floors, the others through the bearers. Real mm here, scaled to the
// sheet's units.
const K = 0.26; // sheet units per mm
const STATIONS = [-700, -350, 0, 350, 700]; // mm from FR 17, + forward
const PAIR = ["1", "2 / 3", "4 / 5", "6 / 7", "8 / 9"];
const ON_FLOOR = new Set([-700, 0, 700]);
const hx = (X: number) => 300 + X * K; // section A-A and the plan
const hy = (wl: number) => 58 + (-510 - wl) * K; // level, mm from the DWL
const bbx = (Y: number) => 800 + Y * K; // section B-B, port to the right
const PLAN_Y = 322;

// Half-width of the top plate at station X (mm): body, rounded ends, bosses
// of radius 65 round each pair.
const plateHalf = (X: number) => {
  const body = X < -810 ? 110 + Math.sqrt(Math.max(0, 1600 - (X + 810) ** 2))
    : X <= 700 ? 150 : 150 * Math.sqrt(Math.max(0, 1 - ((X - 700) / 200) ** 2));
  const boss = Math.max(0, ...STATIONS.slice(1).filter((s) => Math.abs(X - s) < 65)
    .map((s) => 130 + Math.sqrt(65 ** 2 - (X - s) ** 2)));
  return Math.max(body, boss);
};
// Half-thickness of the fin's root section (chord 1570, 170 thick).
const foilHalf = (X: number) => {
  const xi = Math.min(1, Math.max(0, (820 - X) / 1570));
  return 5 * 170 * (0.2969 * Math.sqrt(xi) - 0.126 * xi - 0.3516 * xi ** 2 + 0.2843 * xi ** 3 - 0.1036 * xi ** 4);
};
const outline = (half: (X: number) => number, from: number, to: number, y0: number) => {
  const xs = Array.from({ length: 141 }, (_, i) => from + ((to - from) * i) / 140);
  const top = xs.map((X) => `${hx(X).toFixed(1)},${(y0 - half(X) * K).toFixed(1)}`);
  const bottom = xs.slice().reverse().map((X) => `${hx(X).toFixed(1)},${(y0 + half(X) * K).toFixed(1)}`);
  return `M${top.join(" L")} L${bottom.join(" L")} Z`;
};
const PLATE_PLAN = outline(plateHalf, -850, 900, PLAN_Y);
const FOIL_PLAN = outline(foilHalf, -750, 820, PLAN_Y);

// A bolt seen side-on: shank from its tapped end, backing plate, spherical
// washer and nut on `base` (a level, mm), thread past the nut.
const BoltSide = ({ x, base, dashed }: { x: number; base: number; dashed?: boolean }) => {
  const y0 = hy(base);
  const parts: Array<[number, number]> = [[20, 60], [15, 42], [34, 37.5]]; // height, half-width
  let y = y0;
  const dash = dashed ? "4 3" : undefined;
  return (
    <g strokeDasharray={dash}>
      <rect x={x - 21 * K} y={y0 - (95 + 26) * K} width={42 * K} height={hy(-1080) - y0 + (95 + 26) * K}
        style={line(MARK, 1.3, dashed ? "none" : PAPER)} />
      {parts.map(([h, w], i) => {
        y -= h * K;
        return <rect key={i} x={x - w * K} y={y} width={2 * w * K} height={h * K} style={line(MARK, 1.2, dashed ? "none" : PAPER)} />;
      })}
    </g>
  );
};

const Drawing = () => {
  const floorTop = hy(-605), bearerTop = hy(-710), skin = hy(-960), plateTop = hy(-990), plateBot = hy(-1070);
  const brk = hy(-1300);
  const hullOut = (Y: number) => -990 + Math.max(0, Math.abs(Y) - 230) * 0.25; // 14° deadrise
  const shellB = [-480, -230, 230, 480];
  const label = { fill: SOFT, fontSize: 10 };
  return (
    <svg viewBox="0 0 1000 420" className="twin-svg block h-full w-full" role="img"
      aria-label="Drawing DWG-104, keel attachment, revision D, with the nine keel bolts marked">
      <defs>
        <pattern id="twin-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" style={line(SOFT, 0.6)} />
        </pattern>
      </defs>
      <rect x="8" y="8" width="984" height="404" style={line(INK, 1.2)} />
      <rect x="16" y="16" width="968" height="388" style={line(SOFT, 0.6)} />
      <text x="34" y="34" className="mono" style={{ fill: INK, fontSize: 11, fontWeight: 600 }}>SECTION A-A · PORT BOLT ROW</text>
      <text x="640" y="34" className="mono" style={{ fill: INK, fontSize: 11, fontWeight: 600 }}>SECTION B-B · FR 17</text>

      {/* Section A-A. Frames, shell, bearer and floors. */}
      {STATIONS.filter((X) => ON_FLOOR.has(X)).map((X) => (
        <line key={X} x1={hx(X)} y1="44" x2={hx(X)} y2="382" style={line(RULE, 0.8)} strokeDasharray="8 3 2 3" />
      ))}
      <rect x="40" y={skin} width="535" height={plateTop - skin} style={line(INK, 1.4, "url(#twin-hatch)")} />
      <path d={`M${hx(-1000)},${skin} L${hx(-1000)},${hy(-920)} L${hx(-850)},${bearerTop} L${hx(900)},${bearerTop} L${hx(970)},${hy(-920)} L${hx(970)},${skin}`}
        style={line(INK, 1, "hsl(var(--paper-2))")} />
      {[-700, 0, 700].map((X) => (
        <rect key={X} x={hx(X) - 60 * K} y={floorTop} width={120 * K} height={skin - floorTop} style={line(INK, 1.1, "url(#twin-hatch)")} />
      ))}

      {/* Top plate and keel head, cast as one (cut, hatched); the fin beyond. */}
      <path d={`M${hx(-850)},${plateTop} L${hx(900)},${plateTop} L${hx(900)},${plateBot} L${hx(760)},${plateBot} L${hx(700)},${hy(-1150)} L${hx(-680)},${hy(-1150)} L${hx(-745)},${plateBot} L${hx(-850)},${plateBot} Z`}
        style={line(INK, 1.5, "url(#twin-hatch)")} />
      <path d={`M${hx(-750)},${plateBot} L${hx(-740)},${brk} M${hx(820)},${plateBot} L${hx(790)},${brk} M${hx(-760)},${brk} L250,${brk} L255,${brk - 9} L262,${brk + 9} L267,${brk} L${hx(800)},${brk}`}
        style={line(INK, 1.4)} />

      {/* The bolts: 2, 4, 6, 8 cut; bolt 1 on the centreline, in front of the cut, dashed. */}
      {STATIONS.map((X, i) => (
        <g key={X}>
          <BoltSide x={hx(X)} base={ON_FLOOR.has(X) ? -605 : -710} dashed={i === 0} />
          <text x={hx(X)} y={hy(ON_FLOOR.has(X) ? -605 : -710) - 35} textAnchor="middle" className="mono" style={{ ...label, fill: MARK }}>{PAIR[i]}</text>
        </g>
      ))}

      {/* Section B-B: shell with deadrise, floor FR 17, the casting, bolts 4 and 5. */}
      <path d={`M${shellB.map((Y) => `${bbx(Y)},${hy(hullOut(Y))}`).join(" L")} L${shellB.slice().reverse().map((Y) => `${bbx(Y)},${hy(hullOut(Y) + 30)}`).join(" L")} Z`}
        style={line(INK, 1.3, "url(#twin-hatch)")} />
      <path d={`M${shellB.map((Y) => `${bbx(Y)},${hy(hullOut(Y) + 30)}`).join(" L")} L${bbx(480)},${floorTop} L${bbx(-480)},${floorTop} Z`}
        style={line(INK, 1, "hsl(var(--paper-2))")} />
      <path d={`M${bbx(-195)},${plateTop} L${bbx(195)},${plateTop} L${bbx(195)},${plateBot} Q${bbx(75)},${hy(-1075)} ${bbx(73)},${hy(-1290)} L${bbx(70)},${brk} L${bbx(-70)},${brk} L${bbx(-73)},${hy(-1290)} Q${bbx(-75)},${hy(-1075)} ${bbx(-195)},${plateBot} Z`}
        style={line(INK, 1.5, "url(#twin-hatch)")} />
      <line x1="800" y1="44" x2="800" y2={brk + 8} style={line(SOFT, 0.7)} strokeDasharray="8 3 2 3" />
      {[130, -130].map((Y) => <BoltSide key={Y} x={bbx(Y)} base={-605} />)}
      <text x={bbx(130)} y={floorTop - 35} textAnchor="middle" className="mono" style={{ ...label, fill: MARK }}>4</text>
      <text x={bbx(-130)} y={floorTop - 35} textAnchor="middle" className="mono" style={{ ...label, fill: MARK }}>5</text>
      <text x={bbx(480)} y="56" textAnchor="end" className="mono" style={label}>PORT</text>
      <text x={bbx(-480)} y="56" className="mono" style={label}>STBD</text>
      <text x={bbx(200)} y={hy(-850)} className="mono" style={label}>FLOOR FR 17</text>

      {/* Plan on the top plate: outline with bosses, fin root dashed, nine holes. */}
      <path d={PLATE_PLAN} style={line(INK, 1.4, "hsl(var(--paper-2))")} />
      <path d={FOIL_PLAN} style={line(SOFT, 0.8)} strokeDasharray="5 3" />
      <line x1={hx(-880)} y1={PLAN_Y} x2={hx(930)} y2={PLAN_Y} style={line(SOFT, 0.6)} strokeDasharray="12 3 2 3" />
      {STATIONS.flatMap((X, i) => (i === 0 ? [[X, 0]] : [[X, 130], [X, -130]])).map(([X, Y]) => (
        <circle key={`${X},${Y}`} cx={hx(X)} cy={PLAN_Y - Y * K} r={21 * K} style={line(MARK, 1.3, PAPER)} />
      ))}
      {[[16, -700], [17, 0], [18, 700]].map(([f, X]) => (
        <text key={f} x={hx(X)} y="388" textAnchor="middle" className="mono" style={label}>FR {f}</text>
      ))}

      {/* Dimensions: plate length and bolt pitch; bolt rows across. */}
      <g style={line(SOFT, 0.8)}>
        <line x1={hx(-850)} y1="398" x2={hx(900)} y2="398" />
        <line x1={hx(-850)} y1="392" x2={hx(-850)} y2="404" />
        <line x1={hx(900)} y1="392" x2={hx(900)} y2="404" />
        <line x1={bbx(-130)} y1="36" x2={bbx(130)} y2="36" />
      </g>
      <text x="391" y="394" textAnchor="middle" className="mono" style={label}>1750 TOP PLATE</text>
      <text x="800" y="33" textAnchor="middle" className="mono" style={label}>260</text>
      <text x="582" y={plateTop + 3} className="mono" style={label}>−990 WL</text>

      {/* The marking: the part's box, its name, and the finding on bolt 4. */}
      <rect x={hx(-700) - 24} y="36" width={hx(700) - hx(-700) + 48} height={hy(-1090) - 36 + 10} rx="3" className="twin-pulse"
        style={line(MARK, 1.6)} strokeDasharray="7 4" />
      <line x1={hx(700) + 24} y1="200" x2="640" y2="292" style={line(MARK, 1.2)} />
      <rect x="640" y="276" width="168" height="40" style={line(MARK, 1.2, PAPER)} />
      <text x="650" y="292" className="mono" style={{ fill: MARK, fontSize: 11 }}>PART · SAFETY-CRITICAL</text>
      <text x="650" y="308" className="mono" style={{ fill: MARK, fontSize: 12, fontWeight: 600 }}>KEEL BOLTS (9)</text>
      <circle cx={hx(0)} cy={hy(-560)} r="17" style={line(MARK, 1.6)} />
      <line x1={hx(0) + 12} y1={hy(-560) - 12} x2="330" y2="30" style={line(MARK, 1.2)} />
      <text x="334" y="30" className="mono" style={{ fill: MARK, fontSize: 11 }}>NCR-2026-001 · BOLT #4, FR 17</text>

      {/* Revision triangle */}
      <path d="M590,352 L606,380 L574,380 Z" style={line(INK, 1.2)} />
      <text x="590" y="376" textAnchor="middle" className="mono" style={{ fill: INK, fontSize: 12 }}>D</text>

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
        <text x="910" y="370" className="mono" style={{ fill: INK, fontSize: 12 }}>1:10</text>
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
    <p className="soft mb-4 text-[13px]">Keel · keel sump, frames 16–18</p>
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
    <p className="soft mb-4 text-[13px]">Keel attachment · sheet 1 of 1 · 1:10</p>
    <Row k="Marked" delay={150}>
      <span className="mark">Keel bolts (9)</span> · frames 16–18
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
  // Reduced motion is read after mount, not during render: the page is
  // prerendered without a window, and the first client render must match that
  // markup to hydrate. The first animation step waits for `visible`, which is
  // also set in an effect, so nothing moves before this runs.
  const [reduced, setReduced] = useState(false);
  const [i, setI] = useState(0);
  const [held, setHeld] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setReduced(true);
    setI(at("part"));
    setHeld(true);
  }, []);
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
