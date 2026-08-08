import { Hero } from "@/components/sections/Hero";
import { Header } from "@/components/sections/Header";

export const dynamic = 'force-static';

export default function LandingPage() {
  return (
    <main>
      <Header />
      <Hero />
    </main>
  );
}
