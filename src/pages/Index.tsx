import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import References from "@/components/landing/References";
import Twin from "@/components/landing/Twin";
import Services from "@/components/landing/Services";
import Method from "@/components/landing/Method";
import Projects from "@/components/landing/Projects";
import WhyYam from "@/components/landing/WhyYam";
import About from "@/components/About";
import Contact from "@/components/Contact";
import Footer from "@/components/Footer";
import "@/components/landing/landing.css";
import { usePageMeta } from "@/seo/usePageMeta";

// The public home page, software first: the hero shows the digital twin
// working, then what the twin holds, how it differs, the services of the team
// that built it, how they run a refit, their boats, who they are, contact.
// The ontology and the Sardinia concierge have their own pages (footer).

const Index = () => {
  const { hash } = useLocation();
  usePageMeta("/");

  // Links from other pages arrive as /#section: scroll there once it exists.
  useEffect(() => {
    if (!hash) return;
    const t = setTimeout(() => document.querySelector(hash)?.scrollIntoView({ behavior: "smooth" }), 60);
    return () => clearTimeout(t);
  }, [hash]);

  return (
    <div className="landing min-h-screen">
      <Navbar />
      <main>
        <Hero />
        <Twin />
        <WhyYam />
        <Services />
        <Method />
        <References />
        <Projects />
        <About />
        <Contact />
      </main>
      <Footer />
    </div>
  );
};

export default Index;
