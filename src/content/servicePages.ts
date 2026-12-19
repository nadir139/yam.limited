// Body copy for the service and case-study pages (SEO handoff, section 3).
// Titles, descriptions, sitemap dates and JSON-LD live in src/seo/pages.json;
// this file is what the page says.
//
// DRAFT COPY. Everything here restates claims the site already makes (the
// Services, Method and References sections of the home page, and the JSON-LD
// in index.html). Anything the site does not already say is left as a TODO
// for the owner, never invented: tools, fees, durations, client names, results.
// A section with `todo` set renders a visible "TODO: copy" marker, and every
// page stays `draft` in pages.json (noindex, out of the sitemap) until the copy
// is approved.

export interface ServiceSection {
  heading: string;
  paragraphs: string[];
  /** Bullet points under the paragraphs, if any. */
  points?: string[];
  /** What the owner still has to write or confirm. Shown on the page while set. */
  todo?: string;
}

export interface ServicePageContent {
  /** Small label above the title, as on the other public pages. */
  label: string;
  /** H1, as a plain part and an italic part, the site's heading style. */
  h1: [string, string];
  lead: string;
  sections: ServiceSection[];
  /** Other pages to link to at the foot of this one (internal links). */
  related: string[];
}

export const SERVICE_PAGES: Record<string, ServicePageContent> = {
  "/refit-management": {
    label: "Owner's representation",
    h1: ["Refit management, ", "on the owner's side."],
    lead:
      "We run the yard period for the owner: specification, yard selection, supervision on site, every variation checked, delivery and sea trials. The whole project is recorded in YAM, so what was decided, found and paid stays with the boat.",
    sections: [
      {
        heading: "What an owner's representative does",
        paragraphs: [
          "A refit is a contract between an owner and a yard, run by people who are not the owner. An owner's representative is the person at the yard whose only interest is the owner's: the scope that was agreed, the budget that was set, the date the boat has to leave.",
          "We do that job for refits and new builds of sailing yachts and superyachts, from the first specification to the warranty period.",
        ],
        todo: "Say who this is for (owners, family offices, captains, managers) and the size range of boats you take on.",
      },
      {
        heading: "Before the yard",
        paragraphs: [
          "Most overruns are written into the specification and the contract. We write the specification with the captain, compare yards on the same scope, read the contract for what it leaves open, and set a budget with its contingency stated rather than hidden.",
        ],
        points: [
          "Specification written with the captain and crew",
          "Yard comparison on one scope, not three different quotes",
          "Contract review: what it leaves open, who carries which risk",
          "Budget with its contingency stated",
        ],
      },
      {
        heading: "In the yard",
        paragraphs: [
          "We are on site. Every finding is recorded against the part it concerns, with photographs, severity and who found it, the day it is found.",
          "Each variation is priced, checked against the drawings and the original scope, and put to the owner with its cost and its days on the schedule. Nothing is approved in a thread.",
        ],
        todo: "How often you are on site, and how the owner hears from you (weekly report, approvals in YAM, calls).",
      },
      {
        heading: "Delivery, and after",
        paragraphs: [
          "Snag list, sea trials, warranty. Then the record stays with the boat: parts, service intervals, the logbook. The next yard period starts from what is known, not from memory.",
        ],
      },
      {
        heading: "Refits we have run",
        paragraphs: [
          "A complete J-Class mast and rigging refit, run end to end. Project management of the Aragon 72 refit programme, on the owner's side. SY Sonny through her yard period, then racing the boat that came out of it. A 115-foot sailing yacht, from keel structure to rudder bearings.",
        ],
        todo: "One or two sentences per project on what was at stake and how it ended, within what each client allows.",
      },
      {
        heading: "How an engagement works",
        paragraphs: [],
        todo: "How you are engaged (retainer, fixed fee per phase, day rate), what the first conversation covers, and how soon you can start.",
      },
    ],
    related: ["/engineering", "/cfd", "/work/j-class-rigging-refit"],
  },

  "/engineering": {
    label: "Structures · rigging · systems",
    h1: ["Yacht engineering, ", "to grand-prix standards."],
    lead:
      "Structural checks, rigging and composite work, hydraulics and electronics, done to the standards of grand-prix programmes, by engineers who have worked on America's Cup, SailGP and Volvo Ocean Race campaigns.",
    sections: [
      {
        heading: "Structures and composites",
        paragraphs: [
          "Structural checks of hull, deck and appendage structures, and the composite repairs and modifications that come out of them: the work nobody sees and everybody depends on, from keel structure to rudder bearings.",
        ],
        todo: "The kinds of structural work you take on (keel and rudder structure, chainplates, laminate repair, new structure), and the class societies you work with.",
      },
      {
        heading: "Masts and rigging",
        paragraphs: [
          "Mast and rigging engineering for refits and upgrades. Our references include a complete mast and rigging refit on a J-Class yacht, run end to end.",
        ],
        todo: "Rig types and materials (carbon, rod, composite standing rigging), load analysis, and how you work with spar makers and riggers.",
      },
      {
        heading: "Hydraulics and electronics",
        paragraphs: ["Hydraulic and electronic systems on board, specified, checked and integrated into the refit scope."],
        todo: "Which systems (deck hydraulics, keel and steering systems, instruments, power), and whether you design, specify, or supervise.",
      },
      {
        heading: "From the grand-prix circuit",
        paragraphs: [
          "Engineering on America's Cup, SailGP and Volvo Ocean Race campaigns sets a standard for load cases, tolerances and documentation that carries over to cruising and racing yachts.",
        ],
        todo: "What you can say about that work within confidentiality: the role, the discipline, what transferred.",
      },
      {
        heading: "Every result on record",
        paragraphs: [
          "Calculations, drawings and inspection findings are attached to the part they concern in the boat's YAM model, so the next yard or the next owner finds them where they belong.",
        ],
      },
    ],
    related: ["/refit-management", "/cfd", "/work/j-class-rigging-refit"],
  },

  "/cfd": {
    label: "Simulation",
    h1: ["CFD and performance prediction ", "for sailing yachts."],
    lead:
      "Free-surface CFD for resistance and appendages, and velocity prediction (VPP) for sailing yachts. Each result comes with its grid study and its stated uncertainty, so a design decision rests on a number you can check.",
    sections: [
      {
        heading: "Resistance and appendages",
        paragraphs: [
          "Free-surface CFD of the hull and its appendages: resistance across the speed range, keel and rudder performance, and the comparison of design options on the same basis.",
        ],
        todo: "Typical questions you answer (new keel or rudder, bulb, trim tabs, hull form changes), and the software you use if you are happy to name it.",
      },
      {
        heading: "Performance prediction (VPP)",
        paragraphs: [
          "A velocity prediction programme turns forces into boat speed: polars across wind angles and speeds, so a change to the boat can be judged by what it does on the water.",
        ],
        todo: "How you build the VPP (inputs, sail models, validation against sailing data) and what the owner receives.",
      },
      {
        heading: "Uncertainty, stated",
        paragraphs: [
          "Every result is delivered with its grid study and its stated uncertainty. A CFD number without one is an opinion; with one, it can carry a design decision.",
        ],
      },
      {
        heading: "When CFD is worth it",
        paragraphs: [],
        todo: "Two or three situations where a study pays for itself (appendage refit, rating optimisation, comparing yard proposals), and the typical turnaround.",
      },
    ],
    related: ["/engineering", "/refit-management"],
  },

  "/work/j-class-rigging-refit": {
    label: "Case study · J-Class",
    h1: ["A J-Class mast and rigging refit, ", "end to end."],
    lead:
      "A complete mast and rigging refit on a J-Class yacht, run end to end: owning the worklist and the deadline.",
    sections: [
      {
        heading: "The boat and the brief",
        paragraphs: [],
        todo: "What you can say about the boat and why the refit was needed (within confidentiality: the boat may stay unnamed).",
      },
      {
        heading: "Scope",
        paragraphs: [],
        todo: "Mast, standing and running rigging, deck hardware: what was replaced, inspected or re-engineered, and the main technical decisions.",
      },
      {
        heading: "Running it",
        paragraphs: [
          "Owning the worklist and the deadline meant one list of work, one person accountable for it, and every finding recorded against the part it concerned.",
        ],
        todo: "The timeline, the yard and suppliers involved (if they can be named), and what went wrong and how it was handled.",
      },
      {
        heading: "Outcome",
        paragraphs: [],
        todo: "Delivered when, against what deadline; what the owner or captain would say about it.",
      },
    ],
    related: ["/refit-management", "/engineering"],
  },
};
