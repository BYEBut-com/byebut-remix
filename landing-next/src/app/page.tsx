import { Hero } from "@/components/sections/Hero";
import { Header } from "@/components/sections/Header";
import { InteractiveDemo } from "@/components/sections/InteractiveDemo";
import { Features } from "@/components/sections/Features";
import { UseCases } from "@/components/sections/UseCases";
import { Pricing } from "@/components/sections/Pricing";
import { Testimonials } from "@/components/sections/Testimonials";
import { FAQ } from "@/components/sections/FAQ";
import { Downloads } from "@/components/sections/Downloads";
import { CTAFinal } from "@/components/sections/CTAFinal";
import { Footer } from "@/components/sections/Footer";
import DataProductPricingCalculator from "@/components/sections/DataProductPricingCalculator";

export const dynamic = 'force-static';

export default function LandingPage() {
  return (
    <main>
      <Header />
      <Hero />
      <InteractiveDemo />
      <Features />
      <UseCases />
      <Pricing />
      <DataProductPricingCalculator />
      <Testimonials />
      <FAQ />
      <Downloads />
      <CTAFinal />
      <Footer />
    </main>
  );
}
