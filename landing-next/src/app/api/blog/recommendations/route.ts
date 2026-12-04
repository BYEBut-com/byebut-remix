import { NextRequest, NextResponse } from 'next/server';
import { BLOG_POSTS, BlogPost } from '@/data/blogPosts';

export const dynamic = 'force-dynamic';

interface PredictionRequest {
  currentPostId: string;
  currentPostCategory: string;
  currentPostTags: string[];
  currentPostAuthor: string;
  readTime: string;
}

interface PredictionResponse {
  recommendations: {
    postId: string;
    score: number;
    reason: string;
  }[];
}

export async function POST(request: NextRequest) {
  try {
    const body: PredictionRequest = await request.json();

    // Try to call Rust prediction sidecar
    const predictionSidecarUrl = process.env.PREDICTION_SIDECAR_URL || 'http://localhost:8087';

    let recommendations: PredictionResponse;
    let source: 'rust-sidecar' | 'fallback' = 'fallback';

    try {
      const response = await fetch(
        `${predictionSidecarUrl}/api/v1/predictions/blog-recommendations`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(2000), // 2 second timeout
        }
      );

      if (response.ok) {
        recommendations = await response.json();
        source = 'rust-sidecar';
      } else {
        throw new Error('Prediction sidecar unavailable');
      }
    } catch (error) {
      // Fallback to local scoring if sidecar is unavailable
      console.log('Using fallback recommendation algorithm:', error);

      const scoredPosts = BLOG_POSTS.filter((post) => post.id !== body.currentPostId)
        .map((post) => {
          let score = 0;
          const reasons: string[] = [];

          // Same category boost
          if (post.category === body.currentPostCategory) {
            score += 30;
            reasons.push('Misma categoría');
          }

          // Tag overlap boost
          const commonTags = post.tags.filter((tag) => body.currentPostTags.includes(tag));
          if (commonTags.length > 0) {
            score += commonTags.length * 15;
            reasons.push(`Tags en común: ${commonTags.join(', ')}`);
          }

          // Same author boost
          if (post.author.name === body.currentPostAuthor) {
            score += 20;
            reasons.push('Mismo autor');
          }

          // Read time proximity
          const currentReadTime = parseInt(body.readTime) || 5;
          const postReadTime = parseInt(post.readTime) || 5;
          const timeDiff = Math.abs(currentReadTime - postReadTime);
          if (timeDiff <= 1) {
            score += 10;
            reasons.push('Duración similar');
          } else if (timeDiff <= 2) {
            score += 5;
          }

          // Recent posts boost
          const currentDate = new Date();
          const postDate = new Date(post.publishedAt);
          const daysDiff = Math.floor(
            (currentDate.getTime() - postDate.getTime()) / (1000 * 60 * 60 * 24)
          );
          if (daysDiff <= 30) {
            score += 15;
            reasons.push('Artículo reciente');
          } else if (daysDiff <= 90) {
            score += 10;
          } else if (daysDiff <= 180) {
            score += 5;
          }

          return {
            postId: post.id,
            score,
            reason: reasons.slice(0, 2).join(', ') || 'Recomendación basada en popularidad',
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);

      recommendations = { recommendations: scoredPosts };
    }

    // Map post IDs to full post objects
    const recommendedPosts = recommendations.recommendations
      .map((rec) => {
        const post = BLOG_POSTS.find((p) => p.id === rec.postId);
        if (!post) return null;
        return {
          ...post,
          predictionScore: rec.score,
          predictionReason: rec.reason,
        };
      })
      .filter(
        (p): p is BlogPost & { predictionScore: number; predictionReason: string } => p !== null
      );

    return NextResponse.json({
      recommendations: recommendedPosts,
      source,
    });
  } catch (error) {
    console.error('Error in blog recommendations:', error);
    return NextResponse.json({ error: 'Failed to generate recommendations' }, { status: 500 });
  }
}
