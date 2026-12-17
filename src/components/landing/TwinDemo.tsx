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

// The boat is drawn as a general arrangement in profile, bow to the right, at
// true proportion: 26.5 units to the metre, from the demo boat's LOA (32.4 m)
// and draft (4.2 m) in the seed. Waterline at y 268, keel bulb at y 381. The
// rig is taller than the frame (about 44 m), so the mast and stays run off the
// top, as on a sheet that crops the rig.
const WL = 268;

// The keel bolts, in the boat drawing's units (viewBox 1000 × 420): the point
// the camera zooms on and the cursor clicks.
const BOLTS = { x: 586, y: 305 };
const ZOOM = 2.2;

// Sheer and hull. Reverse transom, near-plumb stem, canoe body, flat run aft.
type Pt = [number, number];
const SHEER: [Pt, Pt, Pt, Pt] = [[100, 214], [300, 212], [700, 208], [940, 198]];
const HULL = "M100,214 C300,212 700,208 940,198 L936,266 C932,292 880,305 800,308 "
  + "C640,313 420,313 300,303 C210,295 140,282 90,266 Z";

// Height of the sheer at x, read off its Bézier (x rises with t, so bisect).
const bez = (a: number, b: number, c: number, d: number, t: number) =>
  (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d;
const sheerY = (x: number) => {
  const [p0, p1, p2, p3] = SHEER;
  let lo = 0, hi = 1;
  for (let k = 0; k < 24; k++) {
    const mid = (lo + hi) / 2;
    if (bez(p0[0], p1[0], p2[0], p3[0], mid) < x) lo = mid; else hi = mid;
  }
  return bez(p0[1], p1[1], p2[1], p3[1], lo);
};

// Stanchions along the rail, 1.7 m apart; lifelines run through their tops.
const STANCHIONS = Array.from({ length: 18 }, (_, i) => 124 + i * 45.5);
const lifeline = (drop: number) =>
  "M" + [106, ...STANCHIONS, 930].map((x) => `${x},${(sheerY(x) - drop).toFixed(1)}`).join(" L");

// The rig: the masthead is far above the frame, so each stay is the line to it,
// cut at the top edge.
const MAST_X = 592;
const MASTHEAD: Pt = [MAST_X, -896];
const toMasthead = (x: number, y: number) => {
  const xAtTop = x + (MASTHEAD[0] - x) * (y / (y - MASTHEAD[1]));
  return { x1: x, y1: y, x2: xAtTop, y2: 0 };
};

// The demo boat's other ten parts (migration 049), where they sit, as
// [x, y]; the keel bolts are the eleventh and are drawn on their own. Keep
// this in step with the seed: the panel says "11 parts".
const PART_MARKERS: Array<[number, number]> = [
  [418, 276], // Main engine
  [394, 244], // Exhaust elbow
  [330, 297], // Propeller shaft line
  [307, 313], // Cutless bearing
  [582, 342], // Keel
  [MAST_X, 100], // Mast and standing rigging
  [604, 207], // Starboard cap shroud chainplate
  [682, 275], // House battery bank
  [425, 308], // Engine raw-water seacock
  [748, 307], // Galley sink seacock
];

// The demo boat's five spaces (migration 049), labelled where they are.
const SPACES: Array<{ x: number; y: number; name: string }> = [
  { x: 178, y: 246, name: "Lazarette" },
  { x: 365, y: 230, name: "Engine room" },
  { x: 630, y: 232, name: "Saloon" },
  { x: 586, y: 283, name: "Keel sump" },
  { x: 820, y: 178, name: "Deck" },
];

// Line weights, heaviest first: hull, structure, gear, joinery, thin lines.
const W = { hull: 1.7, heavy: 1.25, gear: 1, joinery: 0.75, fine: 0.55 };

// Text that stays legible over lines: a paper halo behind the glyphs.
const halo = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" as const, strokeLinejoin: "round" as const };

// ─── The boat ────────────────────────────────────────────────────────────────

// Below the waterline, and on deck: what you see of the boat from outside.
const Outside = ({ open }: { open: boolean }) => (
  <g>
    {/* Antifouling below the waterline and the boot top, on the closed hull. */}
    <g clipPath="url(#twin-hull)" className="twin-fade" style={{ opacity: open ? 0 : 1 }}>
      <rect x="0" y={WL} width="1000" height="60" style={{ fill: MARK, fillOpacity: 0.09 }} />
      <line x1="0" y1={WL - 4} x2="1000" y2={WL - 4} style={line(SOFT, W.joinery)} />
      {/* Cove stripe, under the sheer. */}
      <path d="M118,222 C300,220.5 700,216.5 926,207.5" style={line(SOFT, W.fine)} />
    </g>

    {/* Hull windows: the saloon's long lights and the cabins' ports. */}
    <g className="twin-fade" style={{ opacity: open ? 0.12 : 1 }}>
      <rect x="500" y="225" width="148" height="6" rx="3" style={line(INK, W.joinery, "hsl(var(--ink) / 0.14)")} />
      {[549, 599].map((x) => <line key={x} x1={x} y1="225" x2={x} y2="231" style={line(INK, W.fine)} />)}
      {[760, 812, 858].map((x) => <ellipse key={x} cx={x} cy="225" rx="6" ry="2.6" style={line(INK, W.joinery, "hsl(var(--ink) / 0.14)")} />)}
    </g>

    {/* Deckhouse, with its window band. */}
    <path d="M460,211 L478,191 L716,186 C738,187 756,196 772,205" style={line(INK, W.heavy, PAPER)} />
    <path d="M489,198 L497,192 L708,189.5 C722,190.5 734,194.5 744,199 Z" style={line(SOFT, W.joinery, "hsl(var(--ink) / 0.12)")} />
    {[560, 630, 690].map((x) => <line key={x} x1={x} y1="190.5" x2={x} y2="199" style={line(SOFT, W.fine)} />)}

    {/* Cockpit coaming and twin helms. */}
    <path d="M300,211 L300,203 L460,203" style={line(INK, W.gear)} />
    {[198, 212].map((x, k) => (
      <g key={x} style={{ opacity: k ? 0.5 : 1 }}>
        <line x1={x} y1="212" x2={x} y2="195" style={line(INK, W.gear)} />
        <ellipse cx={x} cy="193" rx="2.2" ry="13" style={line(INK, W.gear)} />
      </g>
    ))}

    {/* Toe rail, deck hatches, stanchions, lifelines, pulpit and pushpit. */}
    <path d="M100,211 C300,209 700,205 940,195" style={line(SOFT, W.fine)} />
    <rect x="818" y="199.5" width="26" height="3" style={line(INK, W.joinery, PAPER)} />
    <rect x="872" y="197" width="18" height="3" style={line(INK, W.joinery, PAPER)} />
    <g style={line(SOFT, W.fine)}>
      {STANCHIONS.map((x) => <line key={x} x1={x} y1={sheerY(x) - 2} x2={x} y2={sheerY(x) - 17} />)}
      <path d={lifeline(17)} />
      <path d={lifeline(9)} />
      <path d={`M106,${sheerY(106) - 17} L104,212`} />
      <path d={`M930,${sheerY(930) - 17} C936,${sheerY(930) - 17} 938,${sheerY(930) - 8} 938,198`} />
    </g>

    {/* Anchor on its roller at the stem. */}
    <g style={line(INK, W.joinery)}>
      <line x1="934" y1="204" x2="952" y2="204" />
      <line x1="950" y1="204" x2="950" y2="216" />
      <path d="M945,213 Q950,219 955,213" />
    </g>
  </g>
);

// The rig, cut by the top of the frame.
const Rig = ({ open }: { open: boolean }) => (
  <g className="twin-fade" style={{ opacity: open ? 0.45 : 1 }}>
    {/* Stays and shrouds. */}
    <line {...toMasthead(936, 197)} style={line(INK, W.joinery)} />
    <line {...toMasthead(106, 212)} style={line(INK, W.joinery)} />
    <rect x="113" y="176" width="3" height="16" transform="rotate(23 114 184)" style={line(INK, W.fine, PAPER)} />
    <line {...toMasthead(604, 207)} style={line(SOFT, W.fine)} />
    <line x1="618" y1="208" x2="602" y2="0" style={line(SOFT, W.fine)} />
    <line x1="568" y1="209" x2="584" y2="0" style={line(SOFT, W.fine)} />

    {/* Mast, through the deckhouse roof; boom with the main furled in it. */}
    <path d={`M${MAST_X - 5},0 L${MAST_X + 5},0 L${MAST_X + 5},187 L${MAST_X - 5},187 Z`} style={line(INK, W.heavy, PAPER)} />
    <path d="M587,139 L352,142 Q348,145 352,148 L587,147 Z" style={line(INK, W.heavy, PAPER)} />
    <line x1="587" y1="143" x2="362" y2="145" style={line(SOFT, W.fine)} />
    <line x1="588" y1="176" x2="546" y2="146" style={line(INK, W.joinery)} />
    <path d="M356,148 L352,203 L364,148 M344,203 L362,203" style={line(SOFT, W.fine)} />
  </g>
);

// Inside the hull: bulkheads, soles, machinery, joinery. Clipped to the hull.
const Inside = ({ open }: { open: boolean }) => (
  <g clipPath="url(#twin-hull)" className="twin-fade" style={{ opacity: open ? 1 : 0 }}>
    {/* Watertight bulkheads (heavier) and joinery bulkheads. */}
    {[275, 455, 880].map((x) => <line key={x} x1={x} y1="180" x2={x} y2="330" style={line(INK, W.gear)} />)}
    {[700, 790].map((x) => <line key={x} x1={x} y1="180" x2={x} y2="258" style={line(SOFT, W.joinery)} />)}

    {/* Soles: engine-room walkway, and the main sole from saloon to forepeak. */}
    <line x1="275" y1="294" x2="455" y2="294" style={line(SOFT, W.joinery)} />
    <line x1="455" y1="258" x2="880" y2="258" style={line(INK, W.gear)} />

    {/* Lazarette: a locker shelf, the rudder stock and its quadrant. */}
    <line x1="110" y1="258" x2="242" y2="258" style={line(SOFT, W.joinery)} />
    <line x1="263" y1="298" x2="259" y2="236" style={line(INK, W.gear)} strokeDasharray="5 3" />
    <path d="M249,242 A11,11 0 0 1 269,242 L259,236 Z" style={line(INK, W.joinery, PAPER)} />

    {/* Engine room: generator, main engine with gearbox, exhaust, tank below. */}
    <g style={line(INK, W.gear, "hsl(var(--paper-2))")}>
      <rect x="290" y="270" width="44" height="20" rx="1.5" />
      <rect x="296" y="262" width="30" height="8" rx="1.5" />
      <rect x="380" y="262" width="68" height="28" rx="2" />
      <rect x="388" y="253" width="52" height="9" rx="2" />
      <rect x="368" y="266" width="12" height="22" rx="1" />
      <rect x="356" y="274" width="12" height="13" rx="1" />
    </g>
    <line x1="392" y1="262" x2="440" y2="262" style={line(SOFT, W.fine)} />
    {[392, 404, 416, 428].map((x) => <line key={x} x1={x} y1="266" x2={x} y2="286" style={line(SOFT, W.fine)} />)}
    <line x1="376" y1="292" x2="452" y2="292" style={line(INK, W.gear)} />
    <path d="M394,253 L394,244 Q394,238 388,238 L360,238 L360,226" style={line(INK, W.gear)} />
    <path d="M425,309 L425,300 M420,303 L430,297 M420,297 L430,303" style={line(INK, W.joinery)} />

    {/* Saloon: companionway, settee, table, chart table; the keel-stepped mast. */}
    <path d="M462,212 L500,258" style={line(INK, W.joinery)} />
    {[221, 232, 243].map((y, k) => <line key={y} x1={469 + k * 9} y1={y} x2={483 + k * 9} y2={y} style={line(INK, W.joinery)} />)}
    <path d="M506,258 L506,229 Q506,226 509,226 L515,226 L515,244 L562,244 L562,258" style={line(INK, W.joinery, PAPER)} />
    <path d="M572,242 L628,242 M600,242 L600,258 M590,258 L610,258" style={line(INK, W.joinery)} />
    <path d="M652,240 L696,240 L696,258 M662,240 L662,258" style={line(INK, W.joinery)} />
    <rect x="664" y="223" width="26" height="13" rx="1" style={line(SOFT, W.joinery)} />
    <g style={line(SOFT, W.joinery)} strokeDasharray="4 3">
      <line x1={MAST_X - 5} y1="190" x2={MAST_X - 5} y2="296" />
      <line x1={MAST_X + 5} y1="190" x2={MAST_X + 5} y2="296" />
    </g>

    {/* Under the saloon sole: water tank aft, keel floors, battery bank forward. */}
    <rect x="462" y="264" width="42" height="40" style={line(SOFT, W.joinery, "url(#twin-hatch)")} />
    <line x1="510" y1="296" x2="662" y2="296" style={line(INK, W.gear)} />
    <rect x="666" y="266" width="32" height="18" style={line(INK, W.joinery, "hsl(var(--paper-2))")} />
    {[674, 682, 690].map((x) => <line key={x} x1={x} y1="266" x2={x} y2="284" style={line(SOFT, W.fine)} />)}

    {/* Galley: counter with sink, cupboards, lockers above. */}
    <path d="M704,238 L786,238 L786,258 M704,238 L704,258 M731,238 L731,258 M758,238 L758,258" style={line(INK, W.joinery)} />
    <path d="M736,238 L736,242 L752,242 L752,238" style={line(INK, W.joinery)} />
    <rect x="708" y="212" width="74" height="12" style={line(SOFT, W.joinery)} />
    <line x1="748" y1="242" x2="748" y2="306" style={line(SOFT, W.fine)} strokeDasharray="3 3" />

    {/* Guest cabin: berth and hanging locker. Forepeak: chain locker. */}
    <rect x="804" y="240" width="70" height="8" rx="2" style={line(INK, W.joinery, PAPER)} />
    <path d="M804,248 L804,258 M874,248 L874,258 M794,214 L794,258" style={line(INK, W.joinery)} />
    <path d="M884,262 L930,262" style={line(SOFT, W.joinery)} />
    <path d="M906,206 L906,250 M900,250 Q906,258 912,250 Q906,244 900,250" style={line(SOFT, W.joinery)} />
  </g>
);

// Keel and bulb, spade rudder, shaft, bracket and propeller.
const Appendages = () => (
  <g>
    <path d="M512,311 L660,311 L626,366 L558,366 Z" style={line(INK, W.hull, PAPER)} />
    <path d="M500,371 C530,363 600,361 646,363 C664,364 668,379 646,381 C600,383 530,380 500,371 Z" style={line(INK, W.hull, PAPER)} />
    <line x1="508" y1="371.5" x2="656" y2="371.5" style={line(SOFT, W.fine)} strokeDasharray="10 3 2 3" />
    <path d="M226,295 L266,299 C266,325 262,345 256,352 C250,356 240,356 236,352 C231,335 228,315 226,295 Z" style={line(INK, W.hull, PAPER)} />
    <line x1="263" y1="299" x2="257" y2="350" style={line(SOFT, W.fine)} strokeDasharray="6 3" />
    <line x1="356" y1="282" x2="302" y2="314" style={line(INK, W.heavy)} />
    <path d="M321,304 L309,313 M313,303 L307,312" style={line(INK, W.gear)} />
    <ellipse cx="300" cy="315" rx="2.6" ry="10" style={line(INK, W.gear, PAPER)} />
  </g>
);

// Waterline, dimensions and the sheet's own notes. The words hide on phones,
// where they would be too small to read (twin-space-label, landing.css).
const Notes = () => (
  <g className="mono" style={{ fill: SOFT, fontSize: 10 }}>
    <line x1="20" y1={WL} x2="980" y2={WL} style={line(SOFT, W.fine)} strokeDasharray="14 4 2 4" />
    <text x="22" y={WL - 5} className="twin-space-label">DWL</text>
    {/* LOA, under the boat. */}
    <g style={line(SOFT, W.fine)}>
      <line x1="90" y1="404" x2="940" y2="404" />
      <line x1="90" y1="398" x2="90" y2="410" />
      <line x1="940" y1="398" x2="940" y2="410" />
      <line x1="90" y1="272" x2="90" y2="398" strokeDasharray="2 4" />
      <line x1="940" y1="270" x2="940" y2="398" strokeDasharray="2 4" />
    </g>
    <text x="300" y="399" textAnchor="middle" className="twin-space-label">LOA 32.40 M</text>
    {/* Draft, at the bow. */}
    <g style={line(SOFT, W.fine)}>
      <line x1="972" y1={WL} x2="972" y2="381" />
      <line x1="966" y1="381" x2="978" y2="381" />
      <line x1="668" y1="381" x2="964" y2="381" strokeDasharray="2 4" />
    </g>
    <text x="964" y="330" textAnchor="end" className="twin-space-label">T 4.20 M</text>
    <text x="22" y="330" className="twin-space-label">PROFILE · GENERAL ARRANGEMENT</text>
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
      <Notes />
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

      {/* The keel bolts: the part this demo opens. One per floor, FR 14 to 22, 600 mm apart as on DWG-104. */}
      <g ref={boltsRef} className="twin-fade" style={{ opacity: open ? 1 : 0 }}>
        {Array.from({ length: 9 }, (_, i) => {
          const x = 522 + i * 16;
          const red = selected || hover;
          return (
            <g key={i}>
              <line x1={x} y1="290" x2={x} y2="324" style={line(red ? MARK : INK, red ? 1.8 : 1.2)} />
              <rect x={x - 3} y="287" width="6" height="3" style={line(red ? MARK : INK, W.joinery, PAPER)} />
            </g>
          );
        })}
        <rect x="512" y="281" width="148" height="48" rx="2" className="twin-fade"
          style={{ ...line(MARK, 1.2), opacity: hover || selected ? 1 : 0 }} strokeDasharray="4 3" />
      </g>
    </g>

    {/* The section line that sweeps the hull as it opens. */}
    {open && <line key="scan" x1="960" y1="150" x2="960" y2="410" className="twin-scan" style={line(MARK, 1.4)} />}

    {/* Hover label, outside the zoom so it keeps its size. */}
    <g className="twin-fade" style={{ opacity: hover && !selected ? 1 : 0 }}>
      <rect x={BOLTS.x - 74} y="240" width="148" height="28" rx="2" style={line(INK, 1, INK)} />
      <text x={BOLTS.x} y="259" textAnchor="middle" className="mono" style={{ fill: PAPER, fontSize: 13 }}>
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
