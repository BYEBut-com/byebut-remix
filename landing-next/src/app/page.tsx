import { Header } from "@/components/sections/Header";
import { HeroPremium } from "@/components/sections/HeroPremium";
import { SegmentSelectorPremium } from "@/components/sections/SegmentSelectorPremium";
import { BenefitsPremium } from "@/components/sections/BenefitsPremium";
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
      <CTAPremium />
      <FooterPremium />
    </main>
  );
}
