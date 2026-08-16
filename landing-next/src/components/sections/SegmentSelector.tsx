'use client';

import { useState } from 'react';
import Link from 'next/link';

const segments = [
  {
    id: 'tech-startups',
    title: 'Tech Startups',
    description: 'Digital wellness for engineering teams',
    icon: '🚀',
    color: 'from-blue-600 to-indigo-600',
    link: '/tech-startups',
    features: [
      'Engineering productivity focus',
      'ESG compliance for funding',
      'Energy cost optimization',
      'Developer-first approach'
    ]
  },
  {
    id: 'families',
    title: 'Families',
    description: 'Healthy digital habits for happy homes',
    icon: '👨‍👩‍👧‍👦',
    color: 'from-green-600 to-emerald-600',
    link: '/families',
    features: [
      'Academic performance support',
      'Family harmony & peace of mind',
      'Sleep optimization',
      'Parent-friendly controls'
    ]
  },
  {
    id: 'schools',
    title: 'Schools',
    description: 'Productive digital learning environments',
    icon: '🏫',
    color: 'from-purple-600 to-pink-600',
    link: '/schools',
    features: [
      'Teacher empowerment',
      'Student safety & compliance',
      'Parent partnership portal',
      'Grant-ready reporting'
    ]
  }
];

export function SegmentSelector() {
  const [selectedSegment, setSelectedSegment] = useState<string | null>(null);

  return (
    <section className="py-20 bg-gradient-to-b from-gray-50 to-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold text-gray-900 mb-4">
            Choose Your Segment
          </h2>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">
            ByeBut is designed for different needs. Select the segment that best describes you
            to see tailored features, pricing, and solutions.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {segments.map((segment) => (
            <Link
              key={segment.id}
              href={segment.link}
              className="group"
              onMouseEnter={() => setSelectedSegment(segment.id)}
              onMouseLeave={() => setSelectedSegment(null)}
            >
              <div
                className={`h-full bg-white rounded-2xl shadow-lg hover:shadow-2xl transition-all duration-300 border-2 ${
                  selectedSegment === segment.id
                    ? 'border-indigo-500 transform scale-105'
                    : 'border-transparent hover:border-gray-200'
                }`}
              >
                <div className={`p-6 bg-gradient-to-r ${segment.color} rounded-t-2xl`}>
                  <div className="text-5xl mb-4">{segment.icon}</div>
                  <h3 className="text-2xl font-bold text-white">{segment.title}</h3>
                  <p className="text-white/90 mt-2">{segment.description}</p>
                </div>

                <div className="p-6">
                  <ul className="space-y-3">
                    {segment.features.map((feature, index) => (
                      <li key={index} className="flex items-start">
                        <svg
                          className="w-5 h-5 text-green-500 mr-2 mt-0.5 flex-shrink-0"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                        <span className="text-gray-700">{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-6 pt-6 border-t border-gray-200">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-500">Learn more</span>
                      <svg
                        className="w-5 h-5 text-indigo-600 group-hover:translate-x-2 transition-transform"
                        fill="none"
                        stroke="currentColor"
                          viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M17 8l4 4m0 0l-4 4m4-4H3"
                        />
                      </svg>
                    </div>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>

        <div className="mt-12 text-center">
          <p className="text-gray-600">
            Not sure which segment is right for you?{' '}
            <Link href="/contact" className="text-indigo-600 hover:text-indigo-700 font-medium">
              Contact us
            </Link>{' '}
            for personalized guidance.
          </p>
        </div>
      </div>
    </section>
  );
}