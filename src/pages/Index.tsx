import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import References from "@/components/landing/References";
import Services from "@/components/landing/Services";
import Method from "@/components/landing/Method";
import IntroVideo from "@/components/landing/IntroVideo";
import Projects from "@/components/landing/Projects";
import WhyYam from "@/components/landing/WhyYam";
import About from "@/components/About";
import Contact from "@/components/Contact";
import Footer from "@/components/Footer";
import "@/components/landing/landing.css";

// The public home page: the intro film, then what YAM is, what it does
// (project management first; engineering, CFD, the ontology and the concierge
// beside it), how a refit is run, the boats, how it differs, who is behind it,
// contact. The ontology and the Sardinia concierge have their own pages.

const Index = () => {
  const { hash } = useLocation();

  // Links from other pages arrive as /#section: scroll there once it exists.
  useEffect(() => {
    if (!hash) return;
    const t = setTimeout(() => document.querySelector(hash)?.scrollIntoView({ behavior: "smooth" }), 60);
    return () => clearTimeout(t);
  }, [hash]);

  return (
    <div className="landing min-h-screen">
      <IntroVideo />
      <Navbar />
      <main>
        <Hero />
        <References />
        <Services />
        <Method />
        <Projects />
        <WhyYam />
        <About />
        <Contact />
      </main>
      <Footer />
    </div>
  );
};

export default Index;
