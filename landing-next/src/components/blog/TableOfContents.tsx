'use client';

import { useState, useEffect } from 'react';
import { List, ChevronRight } from 'lucide-react';

interface TableOfContentsProps {
  sections: { heading: string }[];
}

export function TableOfContents({ sections }: TableOfContentsProps) {
  const [activeSection, setActiveSection] = useState('');
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const headings = document.querySelectorAll('h2[id^="section-"]');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        });
      },
      { rootMargin: '-20% 0px -70% 0px' }
    );

    headings.forEach((heading) => observer.observe(heading));

    return () => {
      headings.forEach((heading) => observer.unobserve(heading));
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      setIsVisible(window.scrollY > 400);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToSection = (index: number) => {
    const headings = document.querySelectorAll('h2[id^="section-"]');
    const targetHeading = headings[index];
    if (targetHeading) {
      targetHeading.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (!isVisible) return null;

  return (
    <div className="fixed right-8 top-1/2 -translate-y-1/2 z-40 hidden xl:block">
      <div className="bg-zinc-900 rounded-xl border border-zinc-800 p-4 w-64">
        <div className="flex items-center gap-2 mb-4 text-zinc-300 font-semibold text-sm">
          <List className="w-4 h-4 text-emerald-400" />
          <span>Contenido</span>
        </div>
        <nav className="space-y-1">
          {sections.map((section, index) => (
            <button
              key={index}
              onClick={() => scrollToSection(index)}
              className={`w-full text-left text-sm px-3 py-2 rounded-lg transition-colors flex items-center gap-2 ${
                activeSection === `section-${index}`
                  ? 'bg-emerald-500/10 text-emerald-300 font-medium'
                  : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
              }`}
            >
              <ChevronRight className="w-3 h-3 flex-shrink-0 text-zinc-600" />
              <span className="line-clamp-2">{section.heading}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
