import { Header } from "@/components/sections/Header";
import { Footer } from "@/components/sections/Footer";
import { BlogListContainer } from "@/components/sections/BlogListContainer";
import { BLOG_POSTS } from "@/data/blogPosts";
import { generateMetadata as seoGenerateMetadata } from "@/lib/seo";
import { Metadata } from "next";

export const dynamic = 'force-static';

export async function generateMetadata(): Promise<Metadata> {
  return seoGenerateMetadata({
    title: "Blog & Recursos sobre Crianza Digital | ByeBut",
    description: "Artículos, guías y recursos prácticos sobre control parental, bienestar digital infantil y ciberseguridad familiar con privacidad local-first.",
    keywords: ["blog de control parental", "bienestar digital", "seguridad en internet", "crianza consciente", "byebut recursos"],
    canonical: "/blog",
  });
}

export default function BlogPage() {
  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans noise-overlay relative">
      <Header />
      
      {/* Glow ambient meshes */}
      <div className="absolute top-20 left-1/4 w-96 h-96 bg-blue-400/10 dark:bg-blue-600/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/3 right-1/4 w-96 h-96 bg-violet-400/10 dark:bg-violet-600/5 rounded-full blur-3xl pointer-events-none" />

      {/* Main hero section */}
      <div className="relative pt-32 pb-20">
        <div className="max-w-7xl mx-auto px-5 relative z-10">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-6">
            <h1 className="text-4xl md:text-6xl font-black font-display text-slate-950 dark:text-white leading-none tracking-tight">
              Blog de <span className="text-gradient">Crianza Digital</span>
            </h1>
            <p className="text-lg md:text-xl text-slate-600 dark:text-slate-400 leading-relaxed font-light">
              Artículos prácticos, análisis de ciberseguridad y guías de bienestar digital familiar creados por profesionales para acompañar el crecimiento de tus hijos.
            </p>
          </div>

          {/* Render client component list container */}
          <BlogListContainer posts={BLOG_POSTS} />
        </div>
      </div>
      
      <Footer />
    </main>
  );
}