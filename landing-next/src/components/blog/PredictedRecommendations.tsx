'use client';

import { useState, useEffect } from 'react';
import { BlogPost } from '@/data/blogPosts';
import { Sparkles, TrendingUp, Brain, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';

interface PredictedRecommendationsProps {
  currentPost: BlogPost;
  allPosts: BlogPost[];
}

interface Recommendation extends BlogPost {
  predictionScore?: number;
  predictionReason?: string;
}

export function PredictedRecommendations({ currentPost, allPosts }: PredictedRecommendationsProps) {
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [source, setSource] = useState<'rust-sidecar' | 'fallback' | 'local'>('local');

  useEffect(() => {
    const fetchRecommendations = async () => {
      try {
        const response = await fetch('/api/blog/recommendations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            currentPostId: currentPost.id,
            currentPostCategory: currentPost.category,
            currentPostTags: currentPost.tags,
            currentPostAuthor: currentPost.author.name,
            readTime: currentPost.readTime,
          }),
        });

        if (response.ok) {
          const data = await response.json();
          setRecommendations(data.recommendations);
          setSource(data.source || 'fallback');
        } else {
          throw new Error('Failed to fetch recommendations');
        }
      } catch (error) {
        console.log('Using local fallback for recommendations:', error);
        // Fallback to local scoring
        const scoredPosts = allPosts
          .filter((post) => post.id !== currentPost.id)
          .map((post) => {
            let score = 0;

            if (post.category === currentPost.category) score += 30;
            const commonTags = post.tags.filter((tag) => currentPost.tags.includes(tag));
            score += commonTags.length * 15;
            if (post.author.name === currentPost.author.name) score += 20;

            const currentReadTime = parseInt(currentPost.readTime) || 5;
            const postReadTime = parseInt(post.readTime) || 5;
            const timeDiff = Math.abs(currentReadTime - postReadTime);
            if (timeDiff <= 1) score += 10;
            else if (timeDiff <= 2) score += 5;

            const currentDate = new Date();
            const postDate = new Date(post.publishedAt);
            const daysDiff = Math.floor(
              (currentDate.getTime() - postDate.getTime()) / (1000 * 60 * 60 * 24)
            );
            if (daysDiff <= 30) score += 15;
            else if (daysDiff <= 90) score += 10;
            else if (daysDiff <= 180) score += 5;

            return {
              ...post,
              predictionScore: score,
              predictionReason: 'Recomendación local',
            } as Recommendation;
          })
          .sort((a, b) => (b.predictionScore || 0) - (a.predictionScore || 0))
          .slice(0, 3);

        setRecommendations(scoredPosts);
        setSource('local');
      } finally {
        setIsLoading(false);
      }
    };

    fetchRecommendations();
  }, [currentPost, allPosts]);

  if (isLoading) {
    return (
      <div className="mt-20">
        <div className="flex items-center gap-2 mb-8">
          <Brain className="w-6 h-6 text-emerald-400" />
          <h3 className="text-2xl font-bold font-display text-zinc-50">Recomendado para vos</h3>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 bg-zinc-800 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (recommendations.length === 0) {
    return null;
  }

  return (
    <div className="mt-20">
      <div className="flex items-center gap-2 mb-8">
        <Brain className="w-6 h-6 text-emerald-400" />
        <h3 className="text-2xl font-bold font-display text-zinc-50">Recomendado para vos</h3>
        <span className="ml-auto flex items-center gap-1 text-xs font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 rounded-full">
          <Sparkles className="w-3 h-3" />
          {source === 'rust-sidecar'
            ? 'IA Predictor'
            : source === 'fallback'
              ? 'IA Fallback'
              : 'Algoritmo Local'}
        </span>
      </div>
      <div className="grid md:grid-cols-3 gap-6">
        {recommendations.map((rPost) => (
          <Link
            href={`/blog/${rPost.slug}`}
            key={rPost.id}
            className="group flex flex-col h-full bg-zinc-900 rounded-xl border border-zinc-800 hover:border-emerald-500/30 transition-colors overflow-hidden"
          >
            <div className="p-6 flex flex-col justify-between flex-grow space-y-4">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${rPost.categoryColor.bg} ${rPost.categoryColor.border}`}
                  >
                    {rPost.category}
                  </span>
                  {rPost.predictionScore && (
                    <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                      <CheckCircle2 className="w-3 h-3" />
                      {rPost.predictionScore}% match
                    </span>
                  )}
                </div>
                <h4 className="font-semibold font-display text-zinc-100 text-base group-hover:text-emerald-400 transition-colors line-clamp-2">
                  {rPost.title}
                </h4>
                <p className="text-xs text-zinc-500 mt-2 line-clamp-3 leading-relaxed">
                  {rPost.excerpt}
                </p>
                {rPost.predictionReason && (
                  <p className="text-[10px] text-emerald-400/80 mt-2 font-medium">
                    {rPost.predictionReason}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between text-zinc-500 text-[10px] pt-4 border-t border-zinc-800">
                <span>{rPost.date}</span>
                <span>{rPost.readTime}</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
