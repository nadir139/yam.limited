import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import NotFound from "./NotFound";
import { SERVICE_PAGES } from "@/content/servicePages";
import pages from "@/seo/pages.json";
import { usePageMeta, type PageMeta } from "@/seo/usePageMeta";
import "@/components/landing/landing.css";

// One template for the service and case-study pages (/refit-management,
// /engineering, /cfd, /work/…). Copy comes from src/content/servicePages.ts;
// head tags and JSON-LD from src/seo/pages.json. Same drawing-office style as
// the home page: numbered notes on a ruled grid, serif titles, mono labels.

type Page = PageMeta & { breadcrumb?: string; draft?: boolean };

const byPath = (path: string) => (pages as Page[]).find((p) => p.path === path);

const ServicePage = ({ path }: { path: string }) => {
  usePageMeta(path);
  const content = SERVICE_PAGES[path];
  const meta = byPath(path);

  // A route without content is a wiring mistake; show the 404 rather than an
  // empty page (the prerender's word-count guard catches it at build time).
  if (!content || !meta) {
    console.error(`ServicePage: no content or pages.json entry for ${path}`);
    return <NotFound />;
  }

  return (
    <div className="landing min-h-screen">
      <Navbar />
      <main>
        {/* ── Hero ───────────────────────────────────────────────────────── */}
        <section className="drafting border-b rule pt-28 sm:pt-36">
          <div className="container mx-auto px-4 pb-14 sm:px-6 lg:px-8 lg:pb-20">
            {meta.draft && (
              <p className="mono mark mb-6 text-xs">DRAFT · TODO: copy · not indexed until approved</p>
            )}
            <p className="label mb-8">{content.label}</p>
            <h1 className="serif mb-8 max-w-5xl text-[2.4rem] font-semibold leading-[1.06] sm:text-6xl">
              {content.h1[0]}
              <span className="italic font-normal">{content.h1[1]}</span>
            </h1>
            <p className="soft max-w-3xl text-lg leading-relaxed">{content.lead}</p>
          </div>
        </section>

        {/* ── Sections, as numbered notes ────────────────────────────────── */}
        <section className="border-b rule">
          <div className="container mx-auto px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <ol className="border-t rule">
              {content.sections.map((s, i) => (
                <li key={s.heading} className="grid gap-4 border-b rule py-10 lg:grid-cols-12 lg:gap-6">
                  <p className="mono mark text-sm lg:col-span-3">{String(i + 1).padStart(2, "0")}</p>
                  <div className="lg:col-span-9">
                    <h2 className="serif mb-4 text-2xl font-semibold sm:text-3xl">{s.heading}</h2>
                    {s.paragraphs.map((p) => (
                      <p key={p.slice(0, 40)} className="mb-4 max-w-3xl text-[16px] leading-relaxed">
                        {p}
                      </p>
                    ))}
                    {s.points && (
                      <ul className="mb-4 max-w-3xl space-y-2 border-l rule pl-5">
                        {s.points.map((pt) => (
                          <li key={pt} className="soft text-[15px] leading-relaxed">
                            {pt}
                          </li>
                        ))}
                      </ul>
                    )}
                    {s.todo && (
                      <p className="mono mt-2 max-w-3xl border border-dashed rule p-3 text-xs leading-relaxed">
                        <span className="mark">TODO: copy</span> · {s.todo}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Related pages: internal links ──────────────────────────────── */}
        {content.related.length > 0 && (
          <section className="border-b rule">
            <div className="container mx-auto px-4 py-16 sm:px-6 lg:px-8">
              <p className="label mb-8">Related</p>
              <ul className="grid border-l border-t rule sm:grid-cols-2 lg:grid-cols-3">
                {content.related.map((r) => {
                  const rel = byPath(r);
                  const relContent = SERVICE_PAGES[r];
                  if (!rel || !relContent) return null;
                  return (
                    <li key={r} className="border-b border-r rule">
                      <Link
                        to={r}
                        className="group flex h-full flex-col p-6 transition-colors hover:bg-[hsl(var(--paper-2))]"
                      >
                        <span className="label mb-4 text-[10px]">{relContent.label}</span>
                        <span className="serif mb-6 text-xl font-semibold">{rel.breadcrumb ?? rel.title}</span>
                        <span className="mt-auto inline-flex items-center gap-2 text-[15px] font-medium">
                          Read more <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        )}

        {/* ── Call to action ─────────────────────────────────────────────── */}
        <section className="drafting border-b rule">
          <div className="container mx-auto grid gap-6 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
            <p className="label lg:col-span-3">Contact</p>
            <div className="lg:col-span-9">
              <h2 className="serif mb-6 text-3xl font-semibold leading-tight sm:text-5xl">
                Tell us about <span className="italic font-normal">the boat.</span>
              </h2>
              <Link className="btn-ink" to="/#contact">
                Tell us about the boat <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
};

export default ServicePage;
