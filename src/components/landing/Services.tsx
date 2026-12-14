import { ArrowRight } from "lucide-react";

// The people behind the software, and the work they take on with it. The twin
// leads the page; this says it was built by a practice that runs refits, and
// that the practice can be hired. The Sardinia concierge is linked from the
// footer only.

const UNITS = [
  {
    name: "Refit and new-build management",
    kind: "Owner's representation",
    text: "We run the yard period for the owner, on YAM: specification, yard selection, supervision on site, every variation checked, delivery and sea trials.",
    cta: "How we run a refit",
    id: "#method",
  },
  {
    name: "Engineering",
    kind: "Structures · rigging · systems",
    text: "Structural checks, rigging and composite work, hydraulics and electronics, to the standards of grand-prix programmes.",
    cta: "Ask about a project",
    id: "#contact",
  },
  {
    name: "CFD and performance",
    kind: "Simulation",
    text: "Free-surface CFD for resistance and appendages, and performance prediction for sailing yachts, each result with its grid study and stated uncertainty.",
    cta: "Ask for a study",
    id: "#contact",
  },
];

const scrollTo = (id: string) => document.querySelector(id)?.scrollIntoView({ behavior: "smooth" });

const Services = () => (
  <section id="services" className="border-b rule">
    <div className="container mx-auto px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div className="mb-12 grid gap-6 lg:grid-cols-12">
        <p className="label lg:col-span-3">Services</p>
        <div className="lg:col-span-9">
          <h2 className="serif mb-5 text-3xl font-semibold leading-tight sm:text-5xl">
            Built by people who run refits, <span className="italic font-normal">and still do.</span>
          </h2>
          <p className="soft max-w-2xl text-lg leading-relaxed">
            YAM came out of our own yard periods. The same team can run yours with it.
          </p>
        </div>
      </div>

      <ul className="grid border-l border-t rule md:grid-cols-3">
        {UNITS.map((u) => (
          <li key={u.name} className="border-b border-r rule">
            <button type="button" onClick={() => scrollTo(u.id)}
              className="group flex h-full w-full flex-col p-6 text-left transition-colors hover:bg-[hsl(var(--paper-2))] lg:p-8">
              <span className="label mb-6 text-[10px]">{u.kind}</span>
              <h3 className="serif mb-3 text-2xl font-semibold">{u.name}</h3>
              <p className="soft mb-8 text-[15px] leading-relaxed">{u.text}</p>
              <span className="mt-auto inline-flex items-center gap-2 text-[15px] font-medium">
                {u.cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

export default Services;
