import { Header } from "@/components/sections/Header";
import { HeroPremium } from "@/components/sections/HeroPremium";
import { SegmentSelectorPremium } from "@/components/sections/SegmentSelectorPremium";
import { BenefitsPremium } from "@/components/sections/BenefitsPremium";
import { Sustainability } from "@/components/sections/Sustainability";
import { PricingReal } from "@/components/sections/PricingReal";
import { SocialProofReal } from "@/components/sections/SocialProofReal";
import { CTAPremium } from "@/components/sections/CTAPremium";
import { FooterPremium } from "@/components/sections/FooterPremium";

export const dynamic = 'auto';

export default function LandingPage() {
  return (
    <main>
      <Header />
      <HeroPremium />
      <SegmentSelectorPremium />
      <BenefitsPremium />
      <Sustainability />
      <PricingReal />
      <SocialProofReal />
      <CTAPremium />
      <FooterPremium />
    </main>
  );
}
