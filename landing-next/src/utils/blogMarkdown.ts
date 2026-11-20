import type { BlogPost } from '@/data/blogPosts';

export function postToMarkdown(post: BlogPost): string {
  const parts: string[] = [`# ${post.title}`, '', post.content.introduction, ''];
  for (const section of post.content.sections) {
    parts.push(`## ${section.heading}`, '');
    for (const paragraph of section.paragraphs) {
      parts.push(paragraph, '');
    }
    if (section.bulletPoints?.length) {
      for (const point of section.bulletPoints) {
        parts.push(`- ${point}`);
      }
      parts.push('');
    }
    if (section.callout) {
      parts.push(
        `> **${section.callout.title ?? section.callout.type}**: ${section.callout.text}`,
        ''
      );
    }
  }
  parts.push('## Conclusion', '', post.content.conclusion, '');
  return parts.join('\n');
}
