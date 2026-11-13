import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { getBlogPostBySlug, BLOG_POSTS, getRelatedBlogPosts } from '@/data/blogPosts';
import { generateMetadata as seoGenerateMetadata } from '@/lib/seo';
import { StructuredData } from '@/lib/structured-data';
import { CopyLinkButton } from '@/components/blog/CopyLinkButton';
import { TableOfContents } from '@/components/blog/TableOfContents';
import { PredictedRecommendations } from '@/components/blog/PredictedRecommendations';
import {
  ArrowLeft,
  Calendar,
  Clock,
  User,
  Share2,
  Twitter,
  Linkedin,
  Mail,
  BookOpen,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
  TrendingUp,
  Lightbulb,
} from 'lucide-react';

export const dynamic = 'force-static';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({
    slug: post.slug,
  }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);

  if (!post) {
    return {
      title: 'Artículo no encontrado',
    };
  }

  return seoGenerateMetadata({
    title: `${post.title} | Blog ByeBut`,
    description: post.excerpt,
    keywords: post.seo.keywords,
    canonical: `/blog/${post.slug}`,
  });
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const relatedPosts = getRelatedBlogPosts(post.slug, post.category, 3);
  const articleUrl = `https://byebut.com/blog/${post.slug}`;
  const encodedArticleUrl = encodeURIComponent(articleUrl);
  const encodedTitle = encodeURIComponent(post.title);

  // JSON-LD structured data for article
  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    datePublished: post.publishedAt,
    dateModified: post.publishedAt,
    author: {
      '@type': 'Person',
      name: post.author.name,
      jobTitle: post.author.role,
    },
    publisher: {
      '@type': 'Organization',
      name: 'ByeBut',
      logo: {
        '@type': 'ImageObject',
        url: 'https://byebut.com/logo.png',
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `https://byebut.com/blog/${post.slug}`,
    },
  };

  return (
    <div className="dark">
      <StructuredData schema={articleSchema} />
      <Header />

      {/* Reading progress bar */}
      <div className="fixed top-0 left-0 w-full h-1 bg-slate-100 dark:bg-slate-800 z-50">
        <div
          className="h-full bg-gradient-to-r from-slate-600 to-slate-700"
          style={{ width: '0%' }} // Will be controlled dynamically if client scripts run, fallback to static
          id="scroll-indicator"
        />
      </div>

      <main className="public-page min-h-screen bg-[#070A12] text-slate-100 font-sans noise-overlay relative py-24">
        {/* Glow ambient meshes */}
        <div className="absolute top-20 left-1/4 w-96 h-96 bg-blue-400/10 dark:bg-blue-600/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-1/3 right-1/4 w-96 h-96 bg-violet-400/10 dark:bg-violet-600/5 rounded-full blur-3xl pointer-events-none" />

        {/* Table of Contents - Floating Sidebar */}
        <TableOfContents sections={post.content.sections} />

        <div className="max-w-4xl mx-auto px-5 relative z-10">
          {/* Breadcrumbs & Back button */}
          <div className="mb-8 flex items-center justify-between">
            <Link
              href="/blog"
              className="inline-flex items-center gap-2 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition-colors text-sm font-semibold group"
            >
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
              Volver al Blog
            </Link>

            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <span>Inicio</span>
              <span>/</span>
              <span>Blog</span>
              <span>/</span>
              <span className="text-blue-600 dark:text-blue-400">{post.category}</span>
            </div>
          </div>

          {/* Hero Header Card */}
          <article className="glass-light dark:glass rounded-3xl p-8 md:p-12 mb-12 shadow-2xl border border-slate-200/50 dark:border-slate-800/50 relative overflow-hidden">
            {/* Category badge */}
            <div className="inline-flex mb-6">
              <span
                className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest border ${post.categoryColor.bg} ${post.categoryColor.border}`}
              >
                {post.category}
              </span>
            </div>

            {/* Title */}
            <h1 className="text-3xl md:text-5xl font-extrabold font-display leading-tight tracking-tight text-slate-950 dark:text-white mb-6">
              {post.title}
            </h1>

            {/* Excerpt description */}
            <p className="text-lg md:text-xl text-slate-600 dark:text-slate-300 leading-relaxed font-light mb-8">
              {post.excerpt}
            </p>

            <hr className="border-slate-200 dark:border-slate-800 mb-8" />

            {/* Metadata and Author */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <img
                  src={post.author.avatar}
                  alt={post.author.name}
                  className="w-12 h-12 rounded-full border-2 border-blue-500/20 shadow-md object-cover"
                />
                <div>
                  <h3 className="font-bold text-slate-950 dark:text-white text-base">
                    {post.author.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{post.author.role}</p>
                </div>
              </div>

              <div className="flex items-center gap-6 text-slate-500 dark:text-slate-400 text-sm">
                <span className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-500" />
                  {post.date}
                </span>
                <span className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-violet-500" />
                  {post.readTime}
                </span>
                <span className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-500" />
                  {post.keyTakeaways.length} puntos clave
                </span>
              </div>
            </div>
          </article>

          {/* Table of Contents & Key Takeaways */}
          <div className="glass-light dark:glass rounded-3xl p-6 md:p-8 mb-12 border border-blue-500/10 dark:border-blue-500/20 bg-blue-500/5 glow-pulse relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-10 dark:opacity-20 pointer-events-none">
              <BookOpen className="w-24 h-24 text-blue-500" />
            </div>
            <h3 className="text-xl font-bold font-display text-blue-900 dark:text-blue-400 flex items-center gap-2 mb-4">
              <ShieldCheck className="w-5 h-5 text-blue-500" />
              Puntos Clave del Artículo
            </h3>
            <ul className="space-y-3">
              {post.keyTakeaways.map((takeaway, idx) => (
                <li
                  key={idx}
                  className="flex gap-3 text-slate-700 dark:text-slate-300 leading-relaxed text-sm md:text-base"
                >
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-xs">
                    {idx + 1}
                  </span>
                  <span>{takeaway}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Main Content Flow */}
          <div className="prose prose-slate dark:prose-invert max-w-none text-slate-800 dark:text-slate-200 leading-extra-relaxed space-y-8 text-base md:text-lg">
            <p className="font-medium text-slate-900 dark:text-slate-100 text-lg md:text-xl border-l-4 border-blue-500 pl-4 py-1">
              {post.content.introduction}
            </p>

            {post.content.sections.map((section, idx) => (
              <section key={idx} id={`section-${idx}`} className="space-y-6 pt-4 scroll-mt-32">
                <h2 className="text-2xl md:text-3xl font-bold font-display text-slate-950 dark:text-white tracking-tight">
                  {section.heading}
                </h2>

                {section.paragraphs.map((p, pIdx) => (
                  <p key={pIdx}>{p}</p>
                ))}

                {section.bulletPoints && (
                  <ul className="space-y-3 pl-6 list-disc text-slate-700 dark:text-slate-300">
                    {section.bulletPoints.map((point, ptIdx) => (
                      <li key={ptIdx}>{point}</li>
                    ))}
                  </ul>
                )}

                {section.callout && (
                  <div
                    className={`p-6 rounded-2xl border my-8 relative overflow-hidden ${
                      section.callout.type === 'warning'
                        ? 'bg-amber-500/5 border-amber-500/20 text-amber-900 dark:text-amber-300'
                        : section.callout.type === 'tip'
                          ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-900 dark:text-emerald-300'
                          : section.callout.type === 'quote'
                            ? 'bg-slate-500/5 border-slate-500/20 italic text-slate-700 dark:text-slate-300'
                            : 'bg-blue-500/5 border-blue-500/20 text-blue-900 dark:text-blue-300'
                    }`}
                  >
                    {section.callout.title && (
                      <h4 className="font-bold text-sm md:text-base uppercase tracking-wider mb-2 flex items-center gap-2">
                        {section.callout.type === 'warning' && (
                          <AlertTriangle className="w-5 h-5 text-amber-500" />
                        )}
                        {section.callout.type === 'tip' && (
                          <Sparkles className="w-5 h-5 text-emerald-500" />
                        )}
                        {section.callout.title}
                      </h4>
                    )}
                    <p
                      className={
                        section.callout.type === 'quote'
                          ? 'text-xl font-light'
                          : 'text-sm md:text-base'
                      }
                    >
                      {section.callout.text}
                    </p>
                  </div>
                )}
              </section>
            ))}
          </div>

          <hr className="border-slate-200 dark:border-slate-800 my-12" />

          {/* Social Share & Interaction Panel */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-6 p-6 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-slate-600 dark:text-slate-400 text-sm font-semibold flex items-center gap-2">
              <Share2 className="w-4 h-4 text-blue-500" />
              ¿Te resultó útil este artículo? Compartilo con otros:
            </div>

            <div className="flex items-center gap-3">
              <CopyLinkButton url={articleUrl} />
              <a
                href={`https://twitter.com/intent/tweet?url=${encodedArticleUrl}&text=${encodedTitle}`}
                target="_blank"
                rel="noopener noreferrer"
                className="premium-control flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm transition-colors hover:text-blue-500 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-blue-400"
                title="Compartir en X"
                aria-label="Compartir en X"
              >
                <Twitter className="w-4 h-4 fill-current" />
              </a>
              <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedArticleUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="premium-control flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm transition-colors hover:text-blue-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-blue-600"
                title="Compartir en LinkedIn"
                aria-label="Compartir en LinkedIn"
              >
                <Linkedin className="w-4 h-4 fill-current" />
              </a>
              <a
                href={`mailto:?subject=${encodedTitle}&body=${encodedArticleUrl}`}
                className="premium-control flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm transition-colors hover:text-emerald-500 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-emerald-400"
                title="Compartir por correo"
                aria-label="Compartir por correo"
              >
                <Mail className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Author Biography box */}
          {post.author.bio && (
            <div className="mt-12 p-8 rounded-3xl glass-light dark:glass border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-center md:items-start gap-6 shadow-lg">
              <img
                src={post.author.avatar}
                alt={post.author.name}
                className="w-20 h-20 rounded-full border-4 border-white dark:border-slate-800 shadow-xl object-cover"
              />
              <div className="text-center md:text-left space-y-2">
                <div className="flex items-center justify-center md:justify-start gap-2">
                  <h4 className="font-bold text-lg text-slate-950 dark:text-white">
                    Acerca de {post.author.name}
                  </h4>
                  <span className="bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 text-xxs font-black px-2 py-0.5 rounded-full">
                    AUTOR VERIFICADO
                  </span>
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
                  {post.author.role}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {post.author.bio}
                </p>
              </div>
            </div>
          )}

          {/* CTA Box */}
          <div className="mt-16 bg-gradient-to-r from-slate-700 to-slate-800 text-white rounded-3xl p-8 md:p-12 text-center relative overflow-hidden shadow-2xl">
            <div className="absolute inset-0 opacity-10 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-white via-slate-900 to-black pointer-events-none" />
            <h3 className="text-2xl md:text-3xl font-extrabold font-display mb-4 relative z-10">
              ¿Querés proteger a tu familia hoy mismo?
            </h3>
            <p className="text-slate-100 text-base md:text-lg max-w-xl mx-auto mb-8 relative z-10 font-light">
              Descargá ByeBut y configurá alertas de seguridad inteligentes en menos de 3 minutos.
              Privacidad por diseño con arquitectura híbrida flexible.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-4 relative z-10">
              <Link
                href="/#downloads"
                className="bg-white text-blue-700 hover:bg-slate-100 font-bold px-8 py-4 rounded-full transition-all shadow-lg text-base"
              >
                Descargar Gratis
              </Link>
              <Link
                href="/#pricing"
                className="bg-blue-700/50 hover:bg-blue-700/80 text-white border border-white/20 font-bold px-8 py-4 rounded-full transition-all text-base"
              >
                Ver Planes Premium
              </Link>
            </div>
          </div>

          {/* Related Articles Carousel/Grid */}
          <div className="mt-20">
            <h3 className="text-2xl font-bold font-display text-slate-950 dark:text-white mb-8">
              Artículos Relacionados
            </h3>
            <div className="grid md:grid-cols-3 gap-6">
              {relatedPosts.map((rPost) => (
                <Link
                  href={`/blog/${rPost.slug}`}
                  key={rPost.id}
                  className="group flex flex-col h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/50 dark:border-slate-800/50 hover:border-blue-500/30 dark:hover:border-blue-500/30 shadow-md hover:shadow-xl transition-all overflow-hidden"
                >
                  <div className="p-6 flex flex-col justify-between flex-grow space-y-4">
                    <div>
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded text-xxs font-bold uppercase tracking-wider mb-3 border ${rPost.categoryColor.bg} ${rPost.categoryColor.border}`}
                      >
                        {rPost.category}
                      </span>
                      <h4 className="font-bold font-display text-slate-900 dark:text-white text-base group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-2">
                        {rPost.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 line-clamp-3 leading-relaxed">
                        {rPost.excerpt}
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-slate-400 text-xxs pt-4 border-t border-slate-100 dark:border-slate-800/50">
                      <span>{rPost.date}</span>
                      <span>{rPost.readTime}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* AI-Powered Recommendations */}
          <PredictedRecommendations currentPost={post} allPosts={BLOG_POSTS} />
        </div>
      </main>

      <FooterPremium />

      {/* Scroll indicator controller client script */}
      <script
        dangerouslySetInnerHTML={{
          __html: `
        (function() {
          window.addEventListener('scroll', function() {
            var winScroll = document.body.scrollTop || document.documentElement.scrollTop;
            var height = document.documentElement.scrollHeight - document.documentElement.clientHeight;
            var scrolled = (winScroll / height) * 100;
            var indicator = document.getElementById('scroll-indicator');
            if (indicator) {
              indicator.style.width = scrolled + '%';
            }
          });
          
          var copyBtn = document.getElementById('copy-link-btn');
          if (copyBtn) {
            copyBtn.addEventListener('click', function() {
              navigator.clipboard.writeText(window.location.href);
              alert('¡Enlace copiado al portapapeles!');
            });
          }
        })();
      `,
        }}
      />
    </div>
  );
}
