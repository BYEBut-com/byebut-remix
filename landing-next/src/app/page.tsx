import { Header } from "@/components/sections/Header";
import { HeroPremium } from "@/components/sections/HeroPremium";
import { SegmentSelectorPremium } from "@/components/sections/SegmentSelectorPremium";
import { PricingReal } from "@/components/sections/PricingReal";
import { SocialProofReal } from "@/components/sections/SocialProofReal";
import { FooterPremium } from "@/components/sections/FooterPremium";

export const dynamic = 'auto';

export default function LandingPage() {
  return (
    <main>
      <Header />
      <HeroPremium />
      <SegmentSelectorPremium />
      <PricingReal />
      <SocialProofReal />
      <FooterPremium />
    </main>
  );
}
