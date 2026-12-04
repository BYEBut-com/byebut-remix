import { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { UnfoldingHeader } from '@/components/interactive/UnfoldingHeader';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { getBlogPostBySlug, BLOG_POSTS, getRelatedBlogPosts } from '@/data/blogPosts';
import { generateMetadata as seoGenerateMetadata } from '@/lib/seo';
import { StructuredData } from '@/lib/structured-data';
import { CopyLinkButton } from '@/components/blog/CopyLinkButton';
import { TableOfContents } from '@/components/blog/TableOfContents';
import { PredictedRecommendations } from '@/components/blog/PredictedRecommendations';
import { ReadingProgress } from '@/components/blog/ReadingProgress';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Share2,
  Twitter,
  Linkedin,
  Mail,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
  Lightbulb,
  Info,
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

const CALLOUT_STYLES: Record<
  string,
  { wrapper: string; icon: ReactNode; titleClass: string }
> = {
  info: {
    wrapper: 'border-zinc-700 bg-zinc-900/60',
    icon: <Info className="w-4 h-4 text-zinc-400" />,
    titleClass: 'text-zinc-300',
  },
  warning: {
    wrapper: 'border-emerald-500/30 bg-emerald-500/5',
    icon: <AlertTriangle className="w-4 h-4 text-emerald-400" />,
    titleClass: 'text-amber-300',
  },
  tip: {
    wrapper: 'border-emerald-500/30 bg-emerald-500/5',
    icon: <Sparkles className="w-4 h-4 text-emerald-400" />,
    titleClass: 'text-emerald-300',
  },
  quote: {
    wrapper: 'border-zinc-700 bg-transparent',
    icon: null,
    titleClass: 'text-zinc-300',
  },
};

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
      <UnfoldingHeader />
      <ReadingProgress />

      <main className="public-page min-h-screen bg-[#09090b] text-zinc-100 font-sans relative">
        {/* Table of Contents - Floating Sidebar */}
        <TableOfContents sections={post.content.sections} />

        <article className="relative z-10 max-w-3xl mx-auto px-5 pt-28 sm:pt-36 pb-20">
          {/* Breadcrumbs & Back button */}
          <div className="mb-10 flex items-center justify-between">
            <Link
              href="/blog"
              className="inline-flex items-center gap-2 text-zinc-500 hover:text-emerald-400 transition-colors text-sm font-medium group"
            >
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
              Volver al blog
            </Link>

            <nav
              aria-label="Miga de pan"
              className="hidden sm:flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-zinc-600"
            >
              <Link href="/" className="hover:text-zinc-400 transition-colors">
                Inicio
              </Link>
              <span>/</span>
              <Link href="/blog" className="hover:text-zinc-400 transition-colors">
                Blog
              </Link>
              <span>/</span>
              <span className="text-emerald-400">{post.category}</span>
            </nav>
          </div>

          {/* Article header */}
          <header className="mb-10 space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold border ${post.categoryColor.bg} ${post.categoryColor.border}`}
              >
                {post.category}
              </span>
              {post.featured && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  <Sparkles className="w-3 h-3" />
                  Destacado
                </span>
              )}
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-display font-bold leading-[1.1] tracking-tight text-zinc-50">
              {post.title}
            </h1>

            <p className="text-lg md:text-xl text-zinc-400 leading-relaxed">
              {post.excerpt}
            </p>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-4 pt-2">
              <div className="flex items-center gap-3">
                <img
                  src={post.author.avatar}
                  alt={post.author.name}
                  className="w-11 h-11 rounded-full border border-zinc-700 object-cover"
                />
                <div>
                  <p className="text-sm font-semibold text-zinc-100">{post.author.name}</p>
                  <p className="text-xs text-zinc-500">{post.author.role}</p>
                </div>
              </div>

              <div className="flex items-center gap-5 text-sm text-zinc-500 ml-auto">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4" />
                  {post.date}
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  {post.readTime}
                </span>
              </div>
            </div>
          </header>

          <hr className="border-zinc-800 mb-12" />

          {/* Key takeaways */}
          <aside className="mb-12 rounded-xl border border-zinc-800 bg-zinc-900/50 p-6">
            <h2 className="text-base font-display font-semibold text-zinc-100 flex items-center gap-2 mb-4">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              Puntos clave
            </h2>
            <ul className="space-y-3">
              {post.keyTakeaways.map((takeaway, idx) => (
                <li
                  key={idx}
                  className="flex gap-3 text-sm md:text-base text-zinc-300 leading-relaxed"
                >
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-semibold text-xs font-mono">
                    {idx + 1}
                  </span>
                  <span>{takeaway}</span>
                </li>
              ))}
            </ul>
          </aside>

          {/* Article body */}
          <div className="prose prose-invert prose-zinc max-w-none text-zinc-300 leading-relaxed">
            <p className="text-lg md:text-xl text-zinc-200 font-medium border-l-2 border-emerald-500 pl-5">
              {post.content.introduction}
            </p>

            {post.content.sections.map((section, idx) => (
              <section key={idx} className="pt-4 space-y-4">
                <h2
                  id={`section-${idx}`}
                  className="text-2xl md:text-3xl font-display font-bold text-zinc-50 tracking-tight !mt-10 scroll-mt-28"
                >
                  {section.heading}
                </h2>

                {section.paragraphs.map((p, pIdx) => (
                  <p key={pIdx}>{p}</p>
                ))}

                {section.bulletPoints && (
                  <ul className="space-y-2 pl-1">
                    {section.bulletPoints.map((point, ptIdx) => (
                      <li key={ptIdx} className="flex gap-3">
                        <span className="mt-2.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-emerald-500" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {section.callout &&
                  (() => {
                    const style =
                      CALLOUT_STYLES[section.callout.type] ?? CALLOUT_STYLES.info;
                    const isQuote = section.callout.type === 'quote';
                    return (
                      <div
                        className={`my-6 rounded-xl border p-5 ${style.wrapper} ${
                          isQuote ? 'border-l-2 border-l-zinc-500' : ''
                        }`}
                      >
                        {section.callout.title && (
                          <h3
                            className={`text-xs font-semibold uppercase tracking-wider mb-2 flex items-center gap-2 ${style.titleClass}`}
                          >
                            {style.icon}
                            {section.callout.title}
                          </h3>
                        )}
                        <p
                          className={
                            isQuote
                              ? 'text-lg md:text-xl text-zinc-200 font-display italic'
                              : 'text-sm md:text-base text-zinc-300'
                          }
                        >
                          {section.callout.text}
                        </p>
                      </div>
                    );
                  })()}
              </section>
            ))}

            {post.content.conclusion && (
              <section className="pt-4">
                <h2 className="text-2xl md:text-3xl font-display font-bold text-zinc-50 tracking-tight !mt-10">
                  Conclusión
                </h2>
                <p>{post.content.conclusion}</p>
              </section>
            )}
          </div>

          <hr className="border-zinc-800 my-12" />

          {/* Share panel */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-5 rounded-xl border border-zinc-800 bg-zinc-900/50 px-6 py-5">
            <div className="text-sm text-zinc-400 flex items-center gap-2">
              <Share2 className="w-4 h-4 text-emerald-400" />
              ¿Te resultó útil? Compartilo:
            </div>

            <div className="flex items-center gap-2">
              <CopyLinkButton url={articleUrl} />
              <a
                href={`https://twitter.com/intent/tweet?url=${encodedArticleUrl}&text=${encodedTitle}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-700 text-zinc-400 transition-colors hover:text-zinc-100 hover:border-zinc-500"
                title="Compartir en X"
                aria-label="Compartir en X"
              >
                <Twitter className="w-4 h-4 fill-current" />
              </a>
              <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedArticleUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-700 text-zinc-400 transition-colors hover:text-zinc-100 hover:border-zinc-500"
                title="Compartir en LinkedIn"
                aria-label="Compartir en LinkedIn"
              >
                <Linkedin className="w-4 h-4 fill-current" />
              </a>
              <a
                href={`mailto:?subject=${encodedTitle}&body=${encodedArticleUrl}`}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-700 text-zinc-400 transition-colors hover:text-zinc-100 hover:border-zinc-500"
                title="Compartir por correo"
                aria-label="Compartir por correo"
              >
                <Mail className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Author bio */}
          {post.author.bio && (
            <div className="mt-10 flex flex-col sm:flex-row items-center sm:items-start gap-5 rounded-xl border border-zinc-800 bg-zinc-900/50 p-6">
              <img
                src={post.author.avatar}
                alt={post.author.name}
                className="w-16 h-16 rounded-full border border-zinc-700 object-cover flex-shrink-0"
              />
              <div className="text-center sm:text-left space-y-1.5">
                <h3 className="font-display font-semibold text-zinc-100">
                  {post.author.name}
                </h3>
                <p className="text-xs text-emerald-400 font-medium">{post.author.role}</p>
                <p className="text-sm text-zinc-400 leading-relaxed">{post.author.bio}</p>
              </div>
            </div>
          )}

          {/* CTA */}
          <div className="mt-14 rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 md:p-10 text-center">
            <h3 className="text-2xl md:text-3xl font-display font-bold text-zinc-50 mb-3">
              Tus datos, tus reglas.
            </h3>
            <p className="text-zinc-400 text-base md:text-lg max-w-xl mx-auto mb-8">
              Sumate a ByeBut y descubrí una forma distinta de gestionar tu vida digital — local,
              privada y sin que nadie más toque tus datos.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-3">
              <Link
                href="/signup"
                className="bg-emerald-500 text-zinc-950 hover:bg-emerald-400 font-semibold px-8 py-3.5 rounded-lg transition-colors text-sm"
              >
                Empezar gratis
              </Link>
              <Link
                href="/#pricing"
                className="border border-zinc-700 text-zinc-200 hover:border-zinc-500 hover:text-white font-medium px-8 py-3.5 rounded-lg transition-colors text-sm"
              >
                Ver planes
              </Link>
            </div>
          </div>

          {/* Related articles */}
          {relatedPosts.length > 0 && (
            <div className="mt-16">
              <h2 className="text-2xl font-display font-bold text-zinc-50 mb-6">
                Seguir leyendo
              </h2>
              <div className="grid sm:grid-cols-3 gap-4">
                {relatedPosts.map((rPost) => (
                  <Link
                    href={`/blog/${rPost.slug}`}
                    key={rPost.id}
                    className="group flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 hover:border-zinc-600 transition-colors"
                  >
                    <span
                      className={`inline-block self-start px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider mb-3 border ${rPost.categoryColor.bg} ${rPost.categoryColor.border}`}
                    >
                      {rPost.category}
                    </span>
                    <h3 className="font-display font-semibold text-zinc-100 text-sm leading-snug group-hover:text-emerald-400 transition-colors line-clamp-2 mb-2">
                      {rPost.title}
                    </h3>
                    <p className="text-xs text-zinc-500 line-clamp-2 leading-relaxed mb-4 flex-grow">
                      {rPost.excerpt}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-zinc-600 pt-3 border-t border-zinc-800/60">
                      <span>{rPost.date}</span>
                      <span>{rPost.readTime}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* AI-Powered Recommendations */}
          <PredictedRecommendations currentPost={post} allPosts={BLOG_POSTS} />
        </article>
      </main>

      <FooterPremium />
    </div>
  );
}
