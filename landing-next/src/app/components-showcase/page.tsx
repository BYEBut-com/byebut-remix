'use client';

import React, { useState } from 'react';
import {
  Spinner,
  FullPageSpinner,
  Skeleton,
  SkeletonCard,
  SkeletonText,
  SkeletonAvatar,
  SkeletonTable,
  ProgressBar,
  CircularProgress,
  RippleButton,
  ScrollAnimatedSection,
  StaggeredList,
  ErrorIllustration,
} from '@/components/ui';
import { useScrollProgress } from '@/hooks/useScrollAnimation';

/**
 * Components Showcase Page
 *
 * Demo page showing all Phase 4 visual polish components.
 * Visit: /components-showcase
 */
export default function ComponentsShowcasePage() {
  const [progress, setProgress] = useState(45);
  const [showFullPageSpinner, setShowFullPageSpinner] = useState(false);
  const scrollProgress = useScrollProgress();

  return (
    <div className="min-h-screen bg-zinc-950 dark:bg-gray-900">
      {/* Scroll Progress Bar */}
      <div className="fixed top-0 left-0 right-0 z-50">
        <ProgressBar progress={scrollProgress} size="sm" color="accent" />
      </div>

      <div className="container mx-auto px-4 py-20">
        <h1 className="text-5xl font-bold text-center mb-4">Component Library Showcase</h1>
        <p className="text-center text-zinc-400 dark:text-gray-400 mb-16">
          Illustrations, Animations, and Micro-interactions
        </p>

        {/* Illustrations Section */}
        <ScrollAnimatedSection animation="fade-in-up" className="mb-20">
          <h2 className="text-3xl font-bold mb-8">🎨 Custom Illustrations</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-6 text-center">
              <ErrorIllustration type="404" className="mb-4" />
              <h3 className="font-semibold">404 Not Found</h3>
            </div>

            <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-6 text-center">
              <ErrorIllustration type="500" className="mb-4" />
              <h3 className="font-semibold">500 Server Error</h3>
            </div>

            <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-6 text-center">
              <ErrorIllustration type="no-connection" className="mb-4" />
              <h3 className="font-semibold">No Connection</h3>
            </div>

            <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-6 text-center">
              <ErrorIllustration type="empty" className="mb-4" />
              <h3 className="font-semibold">Empty State</h3>
            </div>

            <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-6 text-center">
              <ErrorIllustration type="success" className="mb-4" />
              <h3 className="font-semibold">Success</h3>
            </div>
          </div>
        </ScrollAnimatedSection>

        {/* Spinners Section */}
        <ScrollAnimatedSection animation="slide-in-left" className="mb-20">
          <h2 className="text-3xl font-bold mb-8">⏳ Loading Spinners</h2>
          <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-8">
            <div className="flex items-center justify-around gap-8">
              <div className="text-center">
                <Spinner size="sm" />
                <p className="mt-2 text-sm">Small</p>
              </div>
              <div className="text-center">
                <Spinner size="md" />
                <p className="mt-2 text-sm">Medium</p>
              </div>
              <div className="text-center">
                <Spinner size="lg" />
                <p className="mt-2 text-sm">Large</p>
              </div>
              <div className="text-center">
                <Spinner size="xl" label="Loading..." />
                <p className="mt-2 text-sm">Extra Large</p>
              </div>
            </div>

            <div className="mt-8 text-center">
              <button
                onClick={() => setShowFullPageSpinner(true)}
                className="px-6 py-2 bg-accent text-white rounded-lg hover:bg-accent/90"
              >
                Show Full Page Spinner
              </button>
            </div>
          </div>
        </ScrollAnimatedSection>

        {showFullPageSpinner && (
          <div onClick={() => setShowFullPageSpinner(false)}>
            <FullPageSpinner label="Processing..." />
          </div>
        )}

        {/* Skeletons Section */}
        <ScrollAnimatedSection animation="slide-in-right" className="mb-20">
          <h2 className="text-3xl font-bold mb-8">💀 Skeleton Screens</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h3 className="font-semibold mb-4">Card Skeleton</h3>
              <SkeletonCard />
            </div>

            <div>
              <h3 className="font-semibold mb-4">Text Skeleton</h3>
              <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-6">
                <SkeletonText lines={5} />
              </div>
            </div>

            <div>
              <h3 className="font-semibold mb-4">Avatar Skeleton</h3>
              <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-6 flex items-center gap-4">
                <SkeletonAvatar size={60} />
                <div className="flex-1">
                  <Skeleton className="h-4 w-3/4 mb-2" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-semibold mb-4">Table Skeleton</h3>
              <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-6">
                <SkeletonTable rows={4} cols={3} />
              </div>
            </div>
          </div>
        </ScrollAnimatedSection>

        {/* Progress Bars Section */}
        <ScrollAnimatedSection animation="scale-in" className="mb-20">
          <h2 className="text-3xl font-bold mb-8">📊 Progress Indicators</h2>
          <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-8 space-y-6">
            <div>
              <h3 className="font-semibold mb-2">Linear Progress</h3>
              <ProgressBar progress={progress} showLabel />
            </div>

            <div>
              <h3 className="font-semibold mb-2">Animated Stripes</h3>
              <ProgressBar progress={75} animated color="success" />
            </div>

            <div>
              <h3 className="font-semibold mb-2">Different Colors</h3>
              <div className="space-y-3">
                <ProgressBar progress={90} color="success" size="sm" />
                <ProgressBar progress={60} color="warning" size="sm" />
                <ProgressBar progress={30} color="error" size="sm" />
              </div>
            </div>

            <div className="flex items-center justify-around">
              <div className="text-center">
                <h3 className="font-semibold mb-4">Circular Progress</h3>
                <CircularProgress progress={progress} />
              </div>
            </div>

            <div className="flex gap-4">
              <button
                onClick={() => setProgress(Math.max(0, progress - 10))}
                className="px-4 py-2 bg-gray-200 dark:bg-gray-700 rounded"
              >
                -10%
              </button>
              <button
                onClick={() => setProgress(Math.min(100, progress + 10))}
                className="px-4 py-2 bg-gray-200 dark:bg-gray-700 rounded"
              >
                +10%
              </button>
            </div>
          </div>
        </ScrollAnimatedSection>

        {/* Ripple Buttons Section */}
        <ScrollAnimatedSection animation="fade-in-up" className="mb-20">
          <h2 className="text-3xl font-bold mb-8">🌊 Ripple Effect Buttons</h2>
          <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-8">
            <div className="flex flex-wrap gap-4">
              <RippleButton className="px-6 py-3 bg-accent text-white rounded-lg">
                Primary Button
              </RippleButton>

              <RippleButton
                className="px-6 py-3 bg-green-500 text-white rounded-lg"
                rippleColor="rgba(255, 255, 255, 0.7)"
              >
                Success Button
              </RippleButton>

              <RippleButton
                className="px-6 py-3 bg-red-500 text-white rounded-lg"
                rippleColor="rgba(255, 255, 255, 0.7)"
              >
                Danger Button
              </RippleButton>

              <RippleButton
                className="px-6 py-3 border-2 border-accent text-accent rounded-lg"
                rippleColor="rgba(99, 102, 241, 0.3)"
              >
                Outline Button
              </RippleButton>
            </div>
          </div>
        </ScrollAnimatedSection>

        {/* Scroll Animations Section */}
        <div className="mb-20">
          <h2 className="text-3xl font-bold mb-8">🎬 Scroll Animations</h2>

          <StaggeredList className="space-y-4">
            <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-6">
              <h3 className="font-semibold">Item 1 - Staggered Animation</h3>
              <p className="text-zinc-400 dark:text-gray-400">
                Each item animates in sequence as you scroll
              </p>
            </div>

            <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-6">
              <h3 className="font-semibold">Item 2 - Staggered Animation</h3>
              <p className="text-zinc-400 dark:text-gray-400">Creates a smooth cascading effect</p>
            </div>

            <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-6">
              <h3 className="font-semibold">Item 3 - Staggered Animation</h3>
              <p className="text-zinc-400 dark:text-gray-400">Perfect for lists and card grids</p>
            </div>

            <div className="bg-zinc-900 dark:bg-gray-800 rounded-lg p-6">
              <h3 className="font-semibold">Item 4 - Staggered Animation</h3>
              <p className="text-zinc-400 dark:text-gray-400">Enhances perceived performance</p>
            </div>
          </StaggeredList>
        </div>

        {/* Footer */}
        <ScrollAnimatedSection animation="fade-in" className="text-center py-12">
          <h2 className="text-2xl font-bold mb-4">Showcase complete</h2>
          <p className="text-zinc-400 dark:text-gray-400">
            All visual polish components are ready for production use.
          </p>
        </ScrollAnimatedSection>
      </div>
    </div>
  );
}
