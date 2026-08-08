import { Header } from "@/components/sections/Header";
import { Hero } from "@/components/sections/Hero";
import { Problem } from "@/components/sections/Problem";
import { Solution } from "@/components/sections/Solution";
import { Features } from "@/components/sections/Features";
import { Sustainability } from "@/components/sections/Sustainability";
import { UseCases } from "@/components/sections/UseCases";
import { Comparison } from "@/components/sections/Comparison";
import { Testimonials } from "@/components/sections/Testimonials";
import { Pricing } from "@/components/sections/Pricing";
import { Downloads } from "@/components/sections/Downloads";
import { FAQ } from "@/components/sections/FAQ";
import { CTAFinal } from "@/components/sections/CTAFinal";
import { Footer } from "@/components/sections/Footer";
import { ScrollToTop } from "@/components/ui/ScrollToTop";

export const dynamic = 'force-static';

export default function LandingPage() {
  return (
    <>
      <ScrollToTop />
      <Header />
      <main>
        <Hero />
        <Problem />
        <Solution />
        <Features />
        <Sustainability />
        <UseCases />
        <Comparison />
        <Testimonials />
        <Pricing />
        <Downloads />
        <FAQ />
        <CTAFinal />
      </main>
      <Footer />
    </>
  );
}
