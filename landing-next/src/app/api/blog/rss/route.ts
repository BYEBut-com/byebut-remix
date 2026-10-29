import { NextResponse } from 'next/server';
import { BLOG_POSTS } from '@/data/blogPosts';

export const dynamic = 'force-static';

export async function GET() {
  const siteUrl = 'https://byebut.com';
  const currentDate = new Date().toISOString();

  const rssItems = BLOG_POSTS.map((post) => {
    const postUrl = `${siteUrl}/blog/${post.slug}`;
    const content = `
      <![CDATA[
        <div style="font-family: Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #1e293b; font-size: 24px; margin-bottom: 10px;">${post.title}</h2>
          <p style="color: #64748b; font-size: 14px; margin-bottom: 20px;">
            ${post.excerpt}
          </p>
          <div style="background: #f1f5f9; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
            <p style="margin: 0; font-weight: bold; color: #0f172a;">${post.author.name}</p>
            <p style="margin: 5px 0 0 0; font-size: 12px; color: #64748b;">${post.author.role}</p>
          </div>
          <div style="background: #ecfdf5; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
            <h3 style="margin: 0 0 10px 0; font-size: 16px; color: #065f46;">Puntos Clave</h3>
            <ul style="margin: 0; padding-left: 20px;">
              ${post.keyTakeaways.map((takeaway) => `<li style="margin-bottom: 5px; color: #064e3b;">${takeaway}</li>`).join('')}
            </ul>
          </div>
          <p style="text-align: center; margin-top: 30px;">
            <a href="${postUrl}" style="background: #0f172a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">Leer artículo completo →</a>
          </p>
        </div>
      ]]>
    `;

    return `
      <item>
        <title><![CDATA[${post.title}]]></title>
        <link>${postUrl}</link>
        <description><![CDATA[${post.excerpt}]]></description>
        <content:encoded>${content}</content:encoded>
        <category><![CDATA[${post.category}]]></category>
        ${post.tags.map((tag) => `<category><![CDATA[${tag}]]></category>`).join('\n        ')}
        <pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>
        <guid isPermaLink="true">${postUrl}</guid>
        <author>${post.author.name}</author>
        <dc:creator><![CDATA[${post.author.name}]]></dc:creator>
      </item>
    `;
  }).join('\n');

  const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"
     xmlns:content="http://purl.org/rss/1.0/modules/content/"
     xmlns:dc="http://purl.org/dc/elements/1.1/"
     xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title><![CDATA[ByeBut Blog - Bienestar Digital y Seguridad Familiar]]></title>
    <link>${siteUrl}/blog</link>
    <description><![CDATA[Artículos sobre control parental seguro, bienestar digital infantil, privacidad y tecnología ética para familias.]]></description>
    <language>es-es</language>
    <copyright><![CDATA[Copyright ${new Date().getFullYear()} ByeBut. Todos los derechos reservados.]]></copyright>
    <managingEditor>contact@byebut.com (ByeBut Team)</managingEditor>
    <webMaster>contact@byebut.com (ByeBut Team)</webMaster>
    <lastBuildDate>${currentDate}</lastBuildDate>
    <atom:link href="${siteUrl}/api/blog/rss" rel="self" type="application/rss+xml" />
    <image>
      <url>${siteUrl}/logo.png</url>
      <title>ByeBut Blog</title>
      <link>${siteUrl}/blog</link>
      <width>144</width>
      <height>144</height>
    </image>
    ${rssItems}
  </channel>
</rss>`;

  return new NextResponse(rssXml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
