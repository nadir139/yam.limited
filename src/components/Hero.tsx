import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import TwinDemo from "@/components/landing/TwinDemo";

// The first screen. In five seconds a visitor should know what YAM is (a
// digital twin of a yacht), who it is for (owners, managers, captains) and see
// it work: the line above the headline says it, the demonstration shows it.

const scrollTo = (id: string) => document.querySelector(id)?.scrollIntoView({ behavior: "smooth" });

const Hero = () => (
  <section className="relative overflow-hidden border-b rule pt-24 sm:pt-28">
    <div className="container mx-auto px-4 pb-14 sm:px-6 lg:px-8 lg:pb-16">
      <p className="label mb-5">Digital twin software for yachts · For owners, managers and captains</p>

      <div className="mb-8 grid gap-6 lg:mb-8 lg:grid-cols-12 lg:items-end">
        <h1 className="serif text-[2.9rem] font-semibold leading-[1.02] sm:text-6xl lg:col-span-6 lg:text-[4.6rem]">
          Your yacht, <span className="italic font-normal">built twice.</span>
        </h1>
        <div className="lg:col-span-6">
          <p className="soft mb-5 max-w-2xl text-lg leading-relaxed">
            Once at the yard, and once in YAM: a digital twin where every part of the boat sits where it
            is on board, with its drawings, findings, costs and history attached. Owner, captain, manager
            and yard work from the same record, and it stays with the boat.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {/* A private, fictional refit to try without signing up (/demo, migration 049).
                The hero's demonstration uses the same boat. */}
            <Link to="/demo" className="btn-ink">
              Try the live demo <ArrowRight className="h-4 w-4" />
            </Link>
            <button type="button" onClick={() => scrollTo("#contact")} className="btn-line">
              Book a walkthrough
            </button>
            <span className="label text-[10px]">No sign-up · a fictional 32 m sloop</span>
          </div>
        </div>
      </div>

      <TwinDemo />
    </div>
  </section>
);

export default Hero;
