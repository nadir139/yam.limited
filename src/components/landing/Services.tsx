import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

// What YAM does. Owner's representation and project management lead; the
// other units (engineering, CFD and simulation, the ontology, the Sardinia
// concierge) sit beside it as parts of the same practice. The ontology is one
// of them, not the whole story: its detail lives on /ontology.

type Target = { kind: "section"; id: string } | { kind: "page"; to: string };

interface Unit {
  name: string;
  kind: string;
  text: string;
  cta: string;
  target: Target;
  lead?: boolean;
}

const UNITS: Unit[] = [
  {
    name: "Project management",
    kind: "Core · owner's representation",
    text: "Refits and new builds run from the owner's side of the table: specification, yard selection, on-site supervision, every variation checked, delivery and sea trials.",
    cta: "How we run a refit",
    target: { kind: "section", id: "#method" },
    lead: true,
  },
  {
    name: "YAM Engineering",
    kind: "Structures · rigging · systems",
    text: "Structural checks, rigging and composite work, hydraulics and electronics, from the standards of grand-prix programmes.",
    cta: "Ask about a project",
    target: { kind: "section", id: "#contact" },
  },
  {
    name: "YAM Sim",
    kind: "CFD · performance prediction",
    text: "Free-surface CFD for resistance and appendages, and performance prediction for sailing yachts. Every result comes with its grid study and stated uncertainty.",
    cta: "Ask for a study",
    target: { kind: "section", id: "#contact" },
  },
  {
    name: "YAM Ontology",
    kind: "The project record",
    text: "The software behind our projects: each finding, change, decision and log entry linked to the part it concerns, and kept with the boat after delivery.",
    cta: "See the ontology",
    target: { kind: "page", to: "/ontology" },
  },
  {
    name: "YAM Concierge",
    kind: "Sardinia",
    text: "Holiday and yacht services on the island, from planning before you arrive to help during the stay.",
    cta: "Sardinia concierge",
    target: { kind: "page", to: "/sardinia" },
  },
];

const scrollTo = (id: string) => document.querySelector(id)?.scrollIntoView({ behavior: "smooth" });

const Services = () => (
  <section id="services" className="border-b rule">
    <div className="container mx-auto px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
      <div className="mb-14 grid gap-6 lg:grid-cols-12">
        <p className="label lg:col-span-3">What we do</p>
        <div className="lg:col-span-9">
          <h2 className="serif mb-5 text-3xl font-semibold leading-tight sm:text-5xl">
            Project management first. <span className="italic font-normal">Engineering, simulation and the record behind it.</span>
          </h2>
          <p className="soft max-w-2xl text-lg leading-relaxed">
            One practice, several parts. Each can be taken on its own, and all of them work for the owner.
          </p>
        </div>
      </div>

      <ul className="grid border-l border-t rule sm:grid-cols-2 lg:grid-cols-3">
        {UNITS.map((u, i) => {
          const body = (
            <>
              <div className="mb-10 flex items-baseline justify-between gap-4">
                <span className={`mono text-xs ${u.lead ? "opacity-70" : "mark"}`}>{String(i + 1).padStart(2, "0")}</span>
                <span className={`label text-right text-[10px] ${u.lead ? "!text-[hsl(var(--paper)/0.7)]" : ""}`}>{u.kind}</span>
              </div>
              <h3 className={`serif mb-3 font-semibold ${u.lead ? "text-3xl sm:text-4xl" : "text-2xl"}`}>{u.name}</h3>
              <p className={`mb-8 max-w-xl text-[15px] leading-relaxed ${u.lead ? "opacity-80" : "soft"}`}>{u.text}</p>
              <span className="mt-auto inline-flex items-center gap-2 text-[15px] font-medium">
                {u.cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </span>
            </>
          );
          const cls = `group flex h-full flex-col p-6 text-left lg:p-8 ${u.lead ? "bg-ink" : "transition-colors hover:bg-[hsl(var(--paper-2))]"}`;
          return (
            <li key={u.name} className={`border-b border-r rule ${u.lead ? "sm:col-span-2" : ""}`}>
              {u.target.kind === "page" ? (
                <Link to={u.target.to} className={cls}>
                  {body}
                </Link>
              ) : (
                <button type="button" onClick={() => scrollTo((u.target as { id: string }).id)} className={`${cls} w-full`}>
                  {body}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  </section>
);

export default Services;
