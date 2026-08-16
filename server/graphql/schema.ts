/**
 * ByeBut Backend - GraphQL Schema
 *
 * GraphQL schema for enterprise dashboard analytics and core functionality.
 * Provides a unified API for querying productivity metrics, burnout detection,
 * ESG scores, and real-time metrics.
 */

import { gql } from 'graphql-tag';

export const typeDefs = gql`
  # ─── Scalars ────────────────────────────────────────────────────────────

  scalar Date
  scalar JSON

  # ─── Core Types ───────────────────────────────────────────────────────────

  type ProductivityMetrics {
    organizationId: String!
    period: String!
    totalScreenTime: Int!        # minutes
    productiveTime: Int!         # minutes
    distractedTime: Int!         # minutes
    productivityScore: Int!      # 0-100
    trend: Trend!
    topApps: [AppUsage!]!
    peakProductivityHours: [String!]!
    averageSessionLength: Int!    # minutes
  }

  type AppUsage {
    appName: String!
    time: Int!                   # minutes
    category: String!
  }

  enum Trend {
    improving
    declining
    stable
  }

  type BurnoutMetrics {
    organizationId: String!
    userId: String
    riskLevel: RiskLevel!
    score: Int!                  # 0-100, higher = higher risk
    factors: BurnoutFactors!
    recommendations: [String!]!
    alertedAt: Date
  }

  enum RiskLevel {
    low
    medium
    high
    critical
  }

  type BurnoutFactors {
    excessiveScreenTime: Boolean!
    irregularPatterns: Boolean!
    nightTimeUsage: Boolean!
    weekendOverwork: Boolean!
    lackOfBreaks: Boolean!
  }

  type ESGMetrics {
    organizationId: String!
    period: String!
    overallScore: Int!          # 0-100
    environmentalScore: Int!    # 0-100
    socialScore: Int!           # 0-100
    governanceScore: Int!       # 0-100
    carbonSavings: Float!        # kg CO2
    energySavings: Float!        # kWh
    digitalWellnessScore: Int!  # 0-100
    certificationLevel: CertificationLevel!
    trend: Trend!
  }

  enum CertificationLevel {
    Basic
    Silver
    Gold
    Platinum
  }

  type RealTimeMetrics {
    organizationId: String!
    timestamp: String!
    activeUsers: Int!
    totalDevices: Int!
    averageProductivity: Int!
    totalBurnoutAlerts: Int!
    currentESGScore: Int!
    carbonGeneratedToday: Float!  # kg CO2
  }

  # ─── Organization Types ───────────────────────────────────────────────────

  type Organization {
    id: String!
    name: String!
    plan: String!
    createdAt: Date!
    memberCount: Int!
  }

  # ─── User Types ───────────────────────────────────────────────────────────

  type User {
    id: String!
    email: String!
    displayName: String
    createdAt: Date!
  }

  # ─── Device Types ──────────────────────────────────────────────────────────

  type Device {
    id: String!
    deviceName: String!
    deviceType: String!
    isActive: Boolean!
    currentApp: String
  }

  # ─── Queries ─────────────────────────────────────────────────────────────

  type Query {
    # Dashboard Analytics
    productivityMetrics(organizationId: String!, period: Period): ProductivityMetrics!
    burnoutMetrics(organizationId: String!, userId: String, period: Period): BurnoutMetrics!
    esgMetrics(organizationId: String!, period: Period): ESGMetrics!
    realTimeMetrics(organizationId: String!): RealTimeMetrics!

    # Organization
    organization(id: String!): Organization
    organizations: [Organization!]!

    # User
    user(id: String!): User
    currentUser: User

    # Devices
    devices(organizationId: String!): [Device!]!
    device(id: String!): Device
  }

  enum Period {
    day
    week
    month
  }

  # ─── Mutations ───────────────────────────────────────────────────────────

  type Mutation {
    # Cache invalidation
    invalidateOrganizationCache(organizationId: String!): Boolean!
    invalidateUserCache(organizationId: String!, userId: String!): Boolean!
  }

  # ─── Subscriptions ───────────────────────────────────────────────────────

  type Subscription {
    realTimeMetricsUpdated(organizationId: String!): RealTimeMetrics!
  }
`;