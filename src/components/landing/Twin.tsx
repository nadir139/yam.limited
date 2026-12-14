import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

// What the twin holds. The model leads; every other cell is something that
// hangs off it. Each line describes something the app does today (3D file
// import: migration 031; drawings opened on the part: DrawingViewer; offline:
// migration 038; bank feed: migration 041). Keep it that way: no roadmap here.

interface Cell {
  name: string;
  kind: string;
  text: string;
  lead?: boolean;
  // Closes the grid: the full width of the last row.
  wide?: boolean;
}

const CELLS: Cell[] = [
  {
    name: "The model",
    kind: "Parts · spaces · systems",
    text: "Every part, space and system of the boat, placed where it is on board. Start from your 3D file or from the drawn hull; parts come in from the equipment list and the drawings.",
    lead: true,
  },
  {
    name: "Drawings and documents",
    kind: "Opened on the part",
    text: "A drawing opens on the part it shows, at the revision that applies. Manuals, certificates and invoices are filed against what they concern, not in a folder tree.",
  },
  {
    name: "Refits and yard periods",
    kind: "Findings · variations · approvals",
    text: "A finding is recorded against the part, priced against the original scope and put to the owner, who decides from a phone. The schedule moves by itself.",
  },
  {
    name: "Maintenance and logbook",
    kind: "On board · without signal",
    text: "Service intervals, running hours, the logbook, hours of rest and the oil record book. It works offline and catches up when the boat has signal.",
  },
  {
    name: "Costs",
    kind: "Every euro to its part",
    text: "Each cost traced to the part and the decision behind it, with payment milestones and the bank feed alongside.",
  },
  {
    name: "An agent that reads the record",
    kind: "Notices · briefs · answers",
    text: "It notices what a change touches, tells each person what is theirs to decide, and answers questions from the record rather than from memory.",
    wide: true,
  },
];

const Twin = () => (
  <section id="twin" className="border-b rule">
    <div className="container mx-auto px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
      <div className="mb-14 grid gap-6 lg:grid-cols-12">
        <p className="label lg:col-span-3">The twin</p>
        <div className="lg:col-span-9">
          <h2 className="serif mb-5 text-3xl font-semibold leading-tight sm:text-5xl">
            One model of the boat. <span className="italic font-normal">Everything else hangs off it.</span>
          </h2>
          <p className="soft max-w-2xl text-lg leading-relaxed">
            A maintenance system, a refit tracker and a shared drive each know part of the boat. YAM
            starts from the boat itself, and every record is attached to the part it concerns.
          </p>
        </div>
      </div>

      <ul className="grid border-l border-t rule sm:grid-cols-2 lg:grid-cols-3">
        {CELLS.map((c, i) => (
          <li key={c.name} className={`border-b border-r rule ${c.lead ? "sm:col-span-2" : ""} ${c.wide ? "sm:col-span-2 lg:col-span-3" : ""}`}>
            <div className={`flex h-full flex-col p-6 lg:p-8 ${c.lead ? "bg-ink" : ""}`}>
              <div className="mb-10 flex items-baseline justify-between gap-4">
                <span className={`mono text-xs ${c.lead ? "opacity-70" : "mark"}`}>{String(i + 1).padStart(2, "0")}</span>
                <span className={`label text-right text-[10px] ${c.lead ? "!text-[hsl(var(--paper)/0.7)]" : ""}`}>{c.kind}</span>
              </div>
              <h3 className={`serif mb-3 font-semibold ${c.lead ? "text-3xl sm:text-4xl" : "text-2xl"}`}>{c.name}</h3>
              <p className={`max-w-xl text-[15px] leading-relaxed ${c.lead ? "opacity-80" : "soft"}`}>{c.text}</p>
              {c.lead && (
                <Link to="/demo" className="mt-8 inline-flex items-center gap-2 text-[15px] font-medium">
                  Open the demo boat <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

export default Twin;
