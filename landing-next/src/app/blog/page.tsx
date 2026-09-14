import { Header } from "@/components/sections/Header";
import { FooterPremium } from "@/components/sections/FooterPremium";
import { BlogListContainer } from "@/components/sections/BlogListContainer";
import { BLOG_POSTS } from "@/data/blogPosts";
import { generateMetadata as seoGenerateMetadata } from "@/lib/seo";
import { Metadata } from "next";

export const dynamic = 'force-static';

export async function generateMetadata(): Promise<Metadata> {
  return seoGenerateMetadata({
    title: "Blog & Recursos sobre Crianza Digital | ByeBut",
    description: "Artículos, guías y recursos prácticos sobre control parental, bienestar digital infantil y ciberseguridad familiar con arquitectura híbrida flexible.",
    keywords: ["blog de control parental", "bienestar digital", "seguridad en internet", "crianza consciente", "byebut recursos"],
    canonical: "/blog",
  });
}

export default function BlogPage() {
  return (
    <main className="public-page min-h-screen text-slate-900 font-sans">
      <Header />

      {/* Main hero section */}
      <div className="public-section pt-32 pb-20">
        <div className="max-w-7xl mx-auto px-5">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-6">
            <h1 className="text-4xl md:text-6xl font-bold text-slate-900 leading-none tracking-tight">
              Blog de Crianza Digital
            </h1>
            <p className="text-lg md:text-xl text-slate-600 leading-relaxed">
              Artículos prácticos, análisis de ciberseguridad y guías de bienestar digital familiar creados por profesionales para acompañar el crecimiento de tus hijos.
            </p>
          </div>

          {/* Render client component list container */}
          <BlogListContainer posts={BLOG_POSTS} />
        </div>
      </div>

      <FooterPremium />
    </main>
  );
}