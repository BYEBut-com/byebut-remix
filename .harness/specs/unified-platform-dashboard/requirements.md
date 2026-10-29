# Requirements Document: ByeBut Unified Platform Dashboard

**Feature Name:** unified-platform-dashboard  
**Version:** 1.0.0  
**Created:** 2026-09-01  
**Status:** Requirements Phase  
**Workflow:** Design-First (Design → Requirements → Tasks)  
**Design Reference:** `design.md` v1.0.0

---

## Introduction

The ByeBut Unified Platform Dashboard is an enterprise-grade, multi-tenant Progressive Web Application that provides comprehensive digital wellness monitoring, carbon footprint tracking, and NFT marketplace integration. This document formalizes the functional and non-functional requirements derived from the approved technical design.

The system supports five distinct account types (Individual, Family, Enterprise, School, Government) with customizable widget-based dashboards, real-time device monitoring, and gamification features.

---

## Glossary

- **Account**: The top-level tenant entity representing an organization or family unit
- **Account_Member**: A user who belongs to an account with a specific role
- **Account_Owner**: The user who created and owns an account with full administrative privileges
- **Agent**: The device-side software (Python) that monitors and reports telemetry
- **Carbon_Log**: A record of energy-saving activity that reduced CO₂ emissions
- **Challenge**: A gamified goal that account members can participate in to earn rewards
- **Dashboard**: The main user interface displaying widgets and account information
- **Device**: A monitored endpoint (phone, tablet, computer, smart TV, console) registered to an account
- **Eco_Points**: Virtual currency earned through carbon-saving activities
- **NFT**: Non-fungible token representing achievements, skins, power-ups, or carbon credits
- **Onboarding_Session**: A temporary authentication mechanism (QR/PIN) for device registration
- **PWA**: Progressive Web Application with offline capabilities and installability
- **RLS**: Row-Level Security policies enforcing multi-tenant data isolation
- **Service_Worker**: Background script enabling PWA features (caching, sync, notifications)
- **Subscription_Tier**: Account pricing level (free, basic, premium, enterprise)
- **System**: The ByeBut Unified Platform Dashboard backend and frontend collectively
- **Telemetry**: Usage data collected from devices (screen time, active apps, carbon metrics)
- **User**: An authenticated person using the platform via Supabase Auth
- **WebSocket_Server**: Real-time communication server (Rust sidecar on port 8080)
- **Widget**: A modular dashboard component displaying specific data or functionality
- **Widget_Layout**: Configuration defining which widgets are visible and their positions

---

## Requirements

### Requirement 1: Account Management

**User Story:** As a platform user, I want to create and manage accounts of different types, so that I can use the platform for my specific use case (individual, family, enterprise, school, or government).

#### Acceptance Criteria

1. WHEN a user registers with valid credentials, THE System SHALL create an authenticated user account via Supabase Auth
2. WHEN a user creates an account, THE System SHALL require selection of one account type from: individual, family, enterprise, school, or government
3. THE System SHALL assign the creating user as the account owner with full administrative privileges
4. WHEN an account is created, THE System SHALL initialize a default widget layout based on the account type
5. THE System SHALL enforce that each user can own multiple accounts but each account has exactly one owner
6. WHEN an account is created, THE System SHALL assign the free subscription tier by default
7. THE System SHALL persist account creation timestamp, last active timestamp, and update timestamp
8. WHEN an account owner views their account list, THE System SHALL display all accounts they own or are members of
9. WHEN an account is deleted by the owner, THE System SHALL cascade delete all associated members, devices, and data

### Requirement 2: Multi-Tenant Data Isolation

**User Story:** As a system architect, I want complete data isolation between accounts, so that no user can access data from accounts they don't belong to.

#### Acceptance Criteria

1. THE System SHALL enforce Row-Level Security policies on all tables to prevent cross-tenant data access
2. WHEN a user queries any table, THE System SHALL only return rows where the account_id matches an account the user is an active member of
3. WHEN a user attempts to access data from an account they are not a member of, THE System SHALL return a 403 Forbidden error
4. THE System SHALL validate account membership on every API request before processing the request
5. WHEN a user is removed from an account, THE System SHALL immediately revoke their access to that account's data
6. THE System SHALL ensure that SQL queries cannot bypass RLS policies even with service role credentials
7. WHEN viewing devices, THE System SHALL filter results to only show devices assigned to the user's accounts
8. WHEN viewing carbon logs, THE System SHALL filter results to only show logs from devices in the user's accounts
9. WHEN viewing NFTs, THE System SHALL filter results to only show NFTs owned by members of the user's accounts

### Requirement 3: Account Member Management

**User Story:** As an account owner or administrator, I want to invite and manage members in my account, so that I can control who has access to account data.

#### Acceptance Criteria

1. WHEN an account owner invites a member, THE System SHALL create an account_member record with status = pending
2. THE System SHALL support the following member roles: owner, admin, parent, child, employee, manager, teacher, student, staff, public_user
3. WHEN a member accepts an invitation, THE System SHALL update their status to active and set joined_at timestamp
4. WHEN an admin or owner views members, THE System SHALL display member_id, display_name, role, status, and last_active_at
5. WHERE an account is of type family, THE System SHALL allow parent roles to manage child members
6. WHERE an account is of type enterprise, THE System SHALL allow manager roles to view employee data
7. WHERE an account is of type school, THE System SHALL allow teacher roles to view student data
8. THE System SHALL enforce that only owner, admin, parent, manager, and teacher roles can add new members
9. WHEN a member is suspended, THE System SHALL set status = suspended and block their access to account data
10. THE System SHALL store member metadata in a JSONB field for extensibility (department, grade, permissions)

### Requirement 4: Device Registration and Onboarding

**User Story:** As a parent or administrator, I want to easily register new devices to my account using QR codes or PIN codes, so that I can quickly onboard devices without complex setup.

#### Acceptance Criteria

1. WHEN a user requests a QR code, THE System SHALL generate an onboarding_session with status = pending and expires_at = NOW() + 5 minutes
2. THE System SHALL generate a unique session_token and encode it in the QR code payload
3. WHEN a device scans the QR code, THE System SHALL verify the session_token is valid and not expired
4. IF the session is valid, THEN THE System SHALL return the device_agent_download_url and account_id
5. WHEN a user requests a PIN code, THE System SHALL generate a 6-digit numeric PIN with expires_at = NOW() + 24 hours
6. THE System SHALL ensure PIN codes are cryptographically random and not predictable
7. WHEN a device submits a PIN, THE System SHALL verify it matches an active session and mark the session as active
8. WHEN a device completes registration, THE System SHALL create a devices_unified record with account_id, device_id, and device_type
9. THE System SHALL update the onboarding_session status to completed and set linked_device_id
10. WHEN an onboarding session expires, THE System SHALL automatically mark it as expired and reject verification attempts
11. THE System SHALL support device_platform values: windows, macos, linux, ios, android, smart_tv

### Requirement 5: Widget System and Customization

**User Story:** As a dashboard user, I want to customize which widgets are displayed and where they are positioned, so that I can see the information most relevant to me.

#### Acceptance Criteria

1. THE System SHALL provide at least 15 distinct widget types including: device-status, screen-time, active-apps, carbon-footprint, nft-collection, children-overview, employees-overview, heatmap, weekly-report, rewards, leaderboard
2. WHEN a user first accesses the dashboard, THE System SHALL load a default widget layout based on their account type
3. THE System SHALL allow users to drag and drop widgets to reposition them on the dashboard
4. WHEN a user saves a widget layout, THE System SHALL persist the configuration to the widget_layouts table with user_id and account_id
5. THE System SHALL store widget configuration as JSON including: widget id, type, position (x, y), size (w, h), enabled status, and custom config
6. WHEN a user disables a widget, THE System SHALL hide it from the dashboard but preserve its configuration
7. THE System SHALL cache widget layouts in Redis with a 15-minute TTL to improve load performance
8. WHEN cached layout is stale, THE System SHALL fetch from Supabase and update the cache
9. THE System SHALL validate widget configuration JSON against a Zod schema before saving
10. WHERE a widget requires real-time updates, THE System SHALL subscribe to WebSocket events for that widget type

### Requirement 6: Carbon Footprint Tracking

**User Story:** As an environmentally-conscious user, I want to track how much CO₂ my devices save through efficient usage, so that I can see my environmental impact and optimize further.

#### Acceptance Criteria

1. WHEN a device reports an energy-saving activity, THE System SHALL calculate CO₂ saved using predefined carbon factors
2. THE System SHALL support activity types: screen_off, low_brightness, wifi_off, sleep_mode, cloud_sync_optimized, efficient_usage
3. THE System SHALL apply device-type multipliers: phone (0.3), tablet (0.4), computer (1.0), smart_tv (1.5), console (1.8)
4. THE System SHALL apply time-of-day multipliers: peak (1.2 for 6PM-9PM), standard (1.0 for 9AM-6PM), off_peak (0.8 for 9PM-9AM)
5. THE System SHALL calculate CO₂ saved as: base_factor × device_multiplier × time_multiplier × duration_hours
6. WHEN a carbon log is created, THE System SHALL store the calculation factors for audit and transparency
7. THE System SHALL aggregate carbon logs into carbon_stats records by period: daily, weekly, monthly, yearly
8. THE System SHALL calculate an efficiency score (0-100) by comparing user's CO₂ per hour to a benchmark of 0.01 kg/hour
9. WHEN a user views carbon stats, THE System SHALL display total CO₂ saved, duration, activity breakdown, and efficiency score
10. THE System SHALL calculate equivalents: trees_planted = co2_kg / (21/365), km_not_driven = co2_kg / 0.12

### Requirement 7: Real-Time Synchronization

**User Story:** As a user with multiple devices, I want dashboard updates to appear instantly across all my devices, so that I always see current information.

#### Acceptance Criteria

1. THE System SHALL establish a WebSocket connection to the Rust sidecar server on port 8080 for each active dashboard session
2. WHEN a user connects to WebSocket, THE System SHALL require authentication with a valid Supabase JWT and account_id
3. THE System SHALL maintain separate broadcast channels for each account to isolate events
4. WHEN a device status changes, THE System SHALL broadcast a device_status_update event to all clients in that account
5. WHEN carbon data is logged, THE System SHALL broadcast a carbon_update event to all clients in that account
6. WHEN a challenge progress updates, THE System SHALL broadcast a challenge_progress event to all clients in that account
7. WHEN an NFT is purchased, THE System SHALL broadcast an nft_purchased event to all clients in that account
8. THE System SHALL automatically reconnect WebSocket connections if they are dropped
9. THE System SHALL use a 5-second reconnection interval with exponential backoff
10. WHEN a WebSocket connection is idle for 60 seconds, THE System SHALL send a ping to keep the connection alive

### Requirement 8: NFT Marketplace and Collection

**User Story:** As a user, I want to earn, purchase, and trade NFTs including achievement badges, premium skins, power-ups, and carbon credits, so that I can personalize my experience and participate in the platform economy.

#### Acceptance Criteria

1. THE System SHALL support four NFT types: achievement_badge, premium_skin, power_up, carbon_credit
2. THE System SHALL assign rarity levels: common, rare, epic, legendary based on acquisition difficulty or value
3. WHEN a user achieves a milestone, THE System SHALL automatically award an achievement_badge NFT
4. WHEN a user purchases an NFT, THE System SHALL deduct eco_points from the buyer and add them to the seller
5. THE System SHALL verify the buyer has sufficient eco_points before completing the purchase
6. WHEN an NFT is purchased, THE System SHALL transfer ownership by updating account_id and owner_member_id
7. THE System SHALL mark marketplace listings as sold and record sold_at timestamp and buyer_member_id
8. WHEN a user equips an NFT, THE System SHALL unequip any previously equipped NFT of the same type
9. THE System SHALL allow only one NFT of each type to be equipped per user at a time
10. WHEN a premium_skin NFT is equipped, THE System SHALL apply the theme to the user's dashboard
11. WHEN a power_up NFT is used, THE System SHALL apply the effect and decrement remaining_uses
12. THE System SHALL support tradeable and non-tradeable NFTs based on the is_tradeable flag

### Requirement 9: Eco Points and Gamification

**User Story:** As a user, I want to earn eco points through carbon-saving activities and spend them in the marketplace, so that I am incentivized to use my devices efficiently.

#### Acceptance Criteria

1. WHEN a user logs carbon-saving activity, THE System SHALL award eco_points proportional to CO₂ saved
2. THE System SHALL support transaction types: earned_carbon, earned_challenge, earned_achievement, spent_nft, spent_power_up, spent_offset, gifted, admin_adjustment
3. WHEN an eco_points transaction is created, THE System SHALL record the new balance_after value
4. THE System SHALL enforce that balance_after is always >= 0 (no negative balances)
5. WHEN a user views their eco points, THE System SHALL display current balance, earned today, earned this week, and total earned
6. WHEN a user spends eco points, THE System SHALL create a transaction with negative points and update balance_after
7. WHERE account type is family, THE System SHALL allow parents to transfer eco points to children
8. THE System SHALL store transaction metadata including challenge_id, nft_id, or co2_kg for audit trail
9. WHEN calculating member rankings, THE System SHALL order by total eco points earned

### Requirement 10: Family Challenges

**User Story:** As a family account member, I want to participate in challenges to collectively achieve goals and earn rewards, so that I can engage with other family members in fun competitions.

#### Acceptance Criteria

1. THE System SHALL support challenge types: daily, weekly, monthly, special_event
2. THE System SHALL support goal types: screen_time_reduction, co2_saved, device_usage, app_blocking
3. WHEN a challenge is created, THE System SHALL require challenge_name, challenge_type, goal_type, goal_target, start_date, and end_date
4. THE System SHALL enforce that end_date is after start_date
5. WHEN a member joins a challenge, THE System SHALL add them to the participants JSONB array with initial contribution = 0
6. WHEN a member performs an action contributing to the goal, THE System SHALL update their contribution in the progress JSONB
7. THE System SHALL calculate progress percentage as: (current_value / goal_target) × 100
8. WHEN a challenge reaches 100% completion, THE System SHALL mark status = completed and set completed_at timestamp
9. WHEN a challenge completes, THE System SHALL award reward_eco_points to all participants proportional to their contribution
10. IF a challenge has an associated reward_nft_id, THEN THE System SHALL award that NFT to the top contributor
11. WHEN a challenge end_date passes without completion, THE System SHALL mark status = expired

### Requirement 11: Progressive Web App Features

**User Story:** As a mobile or desktop user, I want to install the dashboard as an app and use it offline, so that I can access my data even without internet connectivity.

#### Acceptance Criteria

1. THE System SHALL provide a valid web app manifest at /manifest.json with name, short_name, icons, start_url, display, and theme_color
2. THE System SHALL include icons in sizes: 72x72, 96x96, 128x128, 144x144, 152x152, 192x192, 384x384, 512x512
3. THE System SHALL register a service worker to enable offline functionality
4. WHEN the service worker installs, THE System SHALL precache essential assets including /, /dashboard, /offline, CSS, JS, and icons
5. WHEN the user is offline and requests a page, THE System SHALL serve cached content if available
6. WHEN the user is offline and requests an API endpoint, THE System SHALL serve cached API responses if available
7. THE System SHALL use a network-first strategy for API requests and cache-first for static assets
8. WHEN the user makes changes offline, THE System SHALL queue them in IndexedDB for later sync
9. WHEN network connectivity is restored, THE System SHALL automatically sync queued changes via background sync API
10. THE System SHALL support push notifications for device alerts, challenge updates, and NFT purchases
11. WHEN a push notification is received, THE System SHALL display it with icon, badge, title, body, and action buttons

### Requirement 12: Performance and Caching

**User Story:** As a user, I want the dashboard to load quickly and respond smoothly, so that I can efficiently monitor my devices and access information.

#### Acceptance Criteria

1. THE System SHALL achieve a Largest Contentful Paint (LCP) of less than 2.5 seconds
2. THE System SHALL achieve a First Input Delay (FID) of less than 100 milliseconds
3. THE System SHALL achieve a Cumulative Layout Shift (CLS) of less than 0.1
4. THE System SHALL cache dashboard configuration in Redis with a 15-minute TTL
5. THE System SHALL cache device status in Redis with a 30-second TTL
6. WHEN cache is hit, THE System SHALL serve the response without querying Supabase
7. WHEN cache is missed, THE System SHALL query Supabase, return the result, and populate the cache
8. THE System SHALL use Next.js automatic code splitting to reduce initial bundle size to less than 200KB
9. THE System SHALL lazy-load widgets below the fold to improve initial page load
10. THE System SHALL optimize images using Next.js Image component with WebP format
11. THE System SHALL enable gzip or brotli compression for all API responses

### Requirement 13: Security and Authentication

**User Story:** As a system administrator, I want robust security measures to protect user data and prevent unauthorized access, so that the platform is secure and trustworthy.

#### Acceptance Criteria

1. THE System SHALL authenticate users via Supabase Auth with JWT tokens
2. THE System SHALL authenticate devices via custom JWT signed with DEVICE_JWT_SECRET
3. THE System SHALL expire user access tokens after 1 hour and refresh tokens after 30 days
4. THE System SHALL support optional two-factor authentication (2FA) via authenticator app
5. THE System SHALL hash passwords using bcrypt with salt rounds = 12
6. THE System SHALL enforce HTTPS (TLS 1.3) for all API communication
7. THE System SHALL implement rate limiting of 100 requests per minute per user
8. THE System SHALL implement strict rate limiting of 10 requests per minute for sensitive operations
9. THE System SHALL validate all API inputs using Zod schemas to prevent injection attacks
10. THE System SHALL use parameterized queries exclusively to prevent SQL injection
11. THE System SHALL implement Content Security Policy headers to prevent XSS attacks
12. THE System SHALL use SameSite cookies and CSRF tokens to prevent CSRF attacks
13. THE System SHALL store sensitive fields encrypted in JSONB columns
14. WHEN a user requests data export, THE System SHALL provide all their data in JSON format (GDPR compliance)
15. WHEN a user requests data deletion, THE System SHALL permanently delete all their data (GDPR compliance)

### Requirement 14: Internationalization

**User Story:** As a non-English speaker, I want to use the platform in my preferred language, so that I can understand and navigate the interface.

#### Acceptance Criteria

1. THE System SHALL support at least three languages: English (en), Spanish (es), and Portuguese (pt)
2. WHEN a user selects a language, THE System SHALL persist the preference and apply it to all subsequent sessions
3. THE System SHALL translate all UI text including buttons, labels, headings, tooltips, and error messages
4. THE System SHALL translate dashboard widget titles and descriptions
5. THE System SHALL format dates and times according to the user's locale
6. THE System SHALL format numbers and currency according to the user's locale
7. THE System SHALL support right-to-left (RTL) layouts for future language additions
8. WHEN a translation is missing, THE System SHALL fall back to English and log the missing key

### Requirement 15: Accessibility

**User Story:** As a user with disabilities, I want the platform to be accessible via screen readers and keyboard navigation, so that I can use it without barriers.

#### Acceptance Criteria

1. THE System SHALL conform to WCAG 2.1 Level AA accessibility standards
2. THE System SHALL provide text alternatives for all non-text content (images, icons, charts)
3. THE System SHALL ensure all interactive elements are keyboard accessible with visible focus indicators
4. THE System SHALL provide ARIA labels for all interactive components
5. THE System SHALL maintain a logical heading hierarchy (h1 → h2 → h3)
6. THE System SHALL ensure color contrast ratios meet WCAG AA standards (4.5:1 for normal text, 3:1 for large text)
7. THE System SHALL provide skip navigation links to bypass repetitive content
8. THE System SHALL announce dynamic content changes to screen readers using ARIA live regions
9. THE System SHALL support keyboard shortcuts for common actions
10. THE System SHALL provide captions and transcripts for any audio or video content

### Requirement 16: Account Type Specific Features

**User Story:** As an account owner, I want features tailored to my account type, so that the dashboard meets my specific needs (family, enterprise, school, or government).

#### Acceptance Criteria

1. WHERE account_type = family, THE System SHALL display children-overview, family-challenges, and leaderboard widgets
2. WHERE account_type = enterprise, THE System SHALL display employees-overview, departments, and productivity-analytics widgets
3. WHERE account_type = school, THE System SHALL display students, classrooms, and attendance widgets
4. WHERE account_type = government, THE System SHALL display institutions and public-areas widgets
5. WHERE account_type = family, THE System SHALL allow parent roles to set screen time limits for child members
6. WHERE account_type = enterprise, THE System SHALL allow manager roles to view aggregated employee productivity
7. WHERE account_type = school, THE System SHALL allow teacher roles to view student device usage by classroom
8. THE System SHALL customize the navigation menu based on account_type to show relevant sections
9. THE System SHALL apply different default widget layouts based on account_type

### Requirement 17: Subscription Tiers and Billing

**User Story:** As an account owner, I want to subscribe to premium tiers to unlock additional features and capacity, so that I can scale the platform to my needs.

#### Acceptance Criteria

1. THE System SHALL support subscription tiers: free, basic, premium, enterprise
2. WHERE subscription_tier = free, THE System SHALL limit accounts to 5 devices and 3 members
3. WHERE subscription_tier = basic, THE System SHALL limit accounts to 20 devices and 10 members
4. WHERE subscription_tier = premium, THE System SHALL limit accounts to 100 devices and 50 members
5. WHERE subscription_tier = enterprise, THE System SHALL allow unlimited devices and members
6. THE System SHALL store subscription_status: active, cancelled, expired, trial
7. WHEN subscription_status = cancelled, THE System SHALL allow access until subscription_expires_at
8. WHEN subscription_expires_at passes, THE System SHALL update subscription_status to expired and restrict access
9. THE System SHALL display a billing page where owners can view current tier, usage, and upgrade options
10. THE System SHALL enforce feature flags based on subscription_tier (e.g., carbon tracking requires basic+)

### Requirement 18: Data Export and Audit Logging

**User Story:** As an account owner, I want to export my data and view audit logs, so that I can analyze usage patterns and maintain compliance.

#### Acceptance Criteria

1. WHEN a user requests a data export, THE System SHALL generate a JSON file containing all account data
2. THE System SHALL include in the export: account details, members, devices, carbon logs, carbon stats, NFTs, eco points, challenges
3. THE System SHALL provide the export file as a downloadable link valid for 24 hours
4. THE System SHALL log all sensitive operations including: member additions/removals, device registrations, subscription changes, data exports, data deletions
5. WHEN an audit log entry is created, THE System SHALL record: timestamp, user_id, action, resource_type, resource_id, old_value, new_value
6. THE System SHALL allow account owners to view audit logs filtered by date range, user, or action type
7. THE System SHALL retain audit logs for a minimum of 90 days

### Requirement 19: Error Handling and User Feedback

**User Story:** As a user, I want clear error messages and feedback when something goes wrong, so that I can understand and resolve issues.

#### Acceptance Criteria

1. WHEN an API request fails, THE System SHALL return a structured error response with status code and message
2. THE System SHALL use HTTP status codes appropriately: 200 (success), 400 (bad request), 401 (unauthorized), 403 (forbidden), 404 (not found), 500 (server error)
3. WHEN validation fails, THE System SHALL return specific field-level error messages
4. WHEN a user action succeeds, THE System SHALL display a success toast notification
5. WHEN a user action fails, THE System SHALL display an error toast notification with a user-friendly message
6. THE System SHALL log all server errors with stack traces for debugging
7. THE System SHALL never expose sensitive information (tokens, secrets, internal paths) in error messages
8. WHEN a network request fails, THE System SHALL provide a retry button
9. WHEN the backend is unavailable, THE System SHALL display a maintenance page

### Requirement 20: Device Agent Integration

**User Story:** As a device agent, I want to register with the platform and send telemetry securely, so that the dashboard can display real-time device status.

#### Acceptance Criteria

1. WHEN a device agent registers, THE System SHALL validate the onboarding session_token
2. THE System SHALL create a devices_unified record with device_id, account_id, device_type, and assigned_member_id
3. THE System SHALL generate a device JWT signed with DEVICE_JWT_SECRET
4. WHEN a device sends a heartbeat, THE System SHALL validate the device JWT
5. THE System SHALL update device last_seen timestamp and status to online
6. WHEN a device has not sent a heartbeat for 5 minutes, THE System SHALL mark status as offline
7. THE System SHALL accept telemetry including: screen_time, active_apps, battery_level, network_status
8. WHEN a device sends carbon-saving activity, THE System SHALL create a carbon_log record
9. THE System SHALL support storage modes: local (no cloud sync), cloud (immediate sync), hybrid (periodic sync)
10. WHERE storage_mode = local, THE System SHALL not accept telemetry uploads
11. WHERE storage_mode = cloud, THE System SHALL immediately store telemetry in Supabase
12. WHERE storage_mode = hybrid, THE System SHALL accept batched telemetry every 15 minutes

### Requirement 21: Smart Age-Based Configuration

**User Story:** As a parent setting up a family account, I want the system to automatically suggest age-appropriate settings for my children, so that I can quickly configure safe defaults without manual research.

#### Acceptance Criteria

1. THE System SHALL support age-based preset categories: early_childhood (0-5 years), elementary (6-12 years), teen (13-17 years), adult (18+ years)
2. WHEN a parent adds a child member with age 0-5, THE System SHALL suggest early_childhood presets including: max 1 hour screen time daily, educational apps only, bedtime restrictions 7PM-7AM
3. WHEN a parent adds a child member with age 6-12, THE System SHALL suggest elementary presets including: max 2 hours screen time daily, homework helper apps allowed, bedtime restrictions 8PM-6AM
4. WHEN a parent adds a child member with age 13-17, THE System SHALL suggest teen presets including: max 4 hours screen time daily, social media with monitoring, bedtime restrictions 10PM-6AM
5. THE System SHALL allow parents to accept, modify, or reject suggested presets
6. WHEN presets are accepted, THE System SHALL automatically configure screen time limits, app restrictions, and time-based rules
7. THE System SHALL store the applied preset type in member_metadata for tracking
8. WHEN a child's age changes (crosses a category boundary), THE System SHALL offer to update settings to the new age-appropriate preset

### Requirement 22: Carbon Offset Marketplace

**User Story:** As an environmentally conscious user, I want to purchase carbon offset credits using my eco points, so that I can actively contribute to climate action beyond just tracking my savings.

#### Acceptance Criteria

1. WHEN a user browses the carbon offset marketplace, THE System SHALL display available offset projects with project_name, project_location, co2_kg amount, and eco_points price
2. THE System SHALL support payment methods: eco_points and nft_trade
3. WHEN a user purchases a carbon offset, THE System SHALL deduct the eco_points_spent from their balance
4. THE System SHALL generate a carbon_credit NFT with attributes including: co2_offset_kg, certificate_id, issuer, project_name, project_location, verification_standard, vintage_year
5. THE System SHALL add the carbon_credit NFT to the user's nft_collection
6. WHEN a purchase completes, THE System SHALL return a certificate_url pointing to a downloadable PDF certificate
7. THE System SHALL display the total CO₂ offset by a user across all their carbon_credit NFTs
8. WHERE payment_method = nft_trade, THE System SHALL allow users to trade their tradeable NFTs for carbon credits
9. THE System SHALL track and display carbon offset projects with real-world impact (tree planting, renewable energy, etc.)
10. THE System SHALL aggregate total platform-wide CO₂ offset across all users

### Requirement 23: NFT Peer-to-Peer Trading

**User Story:** As an NFT collector, I want to trade my NFTs with other users in my account or across accounts, so that I can exchange items I don't need for ones I want.

#### Acceptance Criteria

1. WHEN a user creates a trade offer, THE System SHALL require: offered_nft_id, requested_nft_id or requested_eco_points
2. THE System SHALL verify the user owns the offered_nft and it has is_tradeable = true
3. THE System SHALL create a trade_offer record with status = pending
4. WHEN the recipient views the trade offer, THE System SHALL display the offered NFT details and requested item
5. WHEN the recipient accepts the trade, THE System SHALL verify they own the requested NFT or have sufficient eco_points
6. THE System SHALL atomically transfer ownership of both NFTs or transfer eco_points
7. THE System SHALL update the trade_offer status to completed and record completed_at timestamp
8. WHEN a trade fails (insufficient balance, NFT no longer owned), THE System SHALL update status to failed with reason
9. THE System SHALL allow users to cancel pending trade offers they created
10. WHERE account_type = family, THE System SHALL allow parent roles to approve or deny trades involving child members
11. THE System SHALL log all trades in an audit trail with from_member_id, to_member_id, nft_id, and eco_points values

### Requirement 24: Cross-Platform Desktop Applications

**User Story:** As a desktop user, I want native applications for Windows, macOS, and Linux, so that I can access the dashboard with better performance and OS integration than a web browser.

#### Acceptance Criteria

1. THE System SHALL provide downloadable desktop applications for Windows (exe), macOS (dmg), and Linux (AppImage/deb)
2. THE System SHALL use a cross-platform framework (.NET MAUI, Electron, or Tauri) for consistent behavior
3. WHEN a desktop app launches, THE System SHALL authenticate using the same Supabase Auth flow as the web app
4. THE System SHALL persist authentication state locally using secure OS credential storage (Windows Credential Manager, macOS Keychain, Linux Secret Service)
5. THE System SHALL display the same widget-based dashboard UI as the PWA
6. THE System SHALL support push notifications via OS notification centers
7. THE System SHALL sync widget layouts and settings across web and desktop via the same API
8. WHEN the desktop app detects an update, THE System SHALL prompt the user to download the new version
9. THE System SHALL allow users to set the desktop app to launch on OS startup
10. THE System SHALL integrate with OS system tray (Windows/Linux) or menu bar (macOS) for quick access

### Requirement 25: QR Code Onboarding Time Target

**User Story:** As a parent onboarding multiple devices, I want the QR code flow to complete in under 10 seconds per device, so that I can quickly set up my family's devices.

#### Acceptance Criteria

1. THE System SHALL generate a QR code in less than 500 milliseconds after the user clicks "Add Device"
2. THE System SHALL encode minimal data in the QR code: session_token, account_id, and server_url
3. WHEN a device scans the QR code, THE System SHALL verify the session in less than 1 second
4. THE System SHALL return the device agent download URL in the verification response within 1 second
5. THE System SHALL pre-generate device agent download links to avoid build-time delays
6. WHEN the device completes registration, THE System SHALL notify the parent browser via WebSocket within 2 seconds
7. THE System SHALL display a success message and the new device in the parent's device list within 10 seconds total
8. THE System SHALL measure and log the onboarding duration for performance monitoring
9. IF onboarding exceeds 10 seconds, THE System SHALL log a performance warning
10. THE System SHALL optimize QR code rendering using canvas or SVG for instant display

### Requirement 26: Notification System

**User Story:** As a user, I want to receive notifications about important events (device offline, challenge completed, NFT purchased), so that I stay informed without constantly checking the dashboard.

#### Acceptance Criteria

1. THE System SHALL support notification types: device_alert, challenge_update, nft_purchase, carbon_milestone, screen_time_limit, system_announcement
2. WHEN a device goes offline, THE System SHALL send a notification to the account owner and assigned member
3. WHEN a challenge completes, THE System SHALL send notifications to all participants
4. WHEN an NFT is purchased, THE System SHALL send notifications to both buyer and seller
5. WHEN a user reaches a carbon milestone (1kg, 10kg, 100kg saved), THE System SHALL send a congratulatory notification
6. WHERE notification_type = device_alert, THE System SHALL include device_name, alert_reason, and timestamp
7. THE System SHALL deliver notifications via: push notifications (PWA/desktop), WebSocket (live dashboard), and in-app notification center
8. WHEN a user clicks a notification, THE System SHALL navigate to the relevant page (device detail, challenge page, marketplace)
9. THE System SHALL allow users to configure notification preferences: all, important only, or none
10. THE System SHALL store notifications in a notifications table for 30 days for historical viewing
11. WHEN a user views a notification, THE System SHALL mark it as read
12. THE System SHALL display an unread notification count badge in the navigation

### Requirement 27: Widget Marketplace and Extensions

**User Story:** As a power user, I want to install additional widgets from a marketplace, so that I can extend the dashboard with specialized functionality for my needs.

#### Acceptance Criteria

1. THE System SHALL provide a widget marketplace accessible from the dashboard settings
2. WHEN a user browses the marketplace, THE System SHALL display available widgets with name, description, preview image, author, rating, and install count
3. THE System SHALL categorize widgets: productivity, wellness, entertainment, education, custom
4. WHEN a user installs a widget, THE System SHALL add it to their available_widgets list
5. THE System SHALL verify widget compatibility with the user's subscription tier before installation
6. WHERE subscription_tier = free, THE System SHALL limit users to 5 custom widgets
7. WHERE subscription_tier = premium or enterprise, THE System SHALL allow unlimited custom widgets
8. WHEN a widget is installed, THE System SHALL automatically add it to the user's widget layout in a default position
9. THE System SHALL sandbox custom widgets to prevent access to sensitive data or APIs
10. THE System SHALL allow users to uninstall widgets from the marketplace or widget settings

### Requirement 28: Analytics Dashboard

**User Story:** As an account owner, I want to view analytics about usage patterns, screen time trends, and carbon savings over time, so that I can make data-driven decisions.

#### Acceptance Criteria

1. THE System SHALL provide an analytics dashboard accessible to account owners and admin roles
2. THE System SHALL display screen time trends as line charts showing daily, weekly, and monthly averages
3. THE System SHALL display device usage distribution as pie charts showing percentage by device type
4. THE System SHALL display carbon savings trends as area charts showing cumulative CO₂ saved over time
5. THE System SHALL calculate and display period-over-period changes: % increase/decrease vs last week/month
6. WHERE account_type = family, THE System SHALL provide per-child analytics with comparative views
7. WHERE account_type = enterprise, THE System SHALL provide department-level aggregations
8. WHERE account_type = school, THE System SHALL provide classroom-level aggregations
9. THE System SHALL allow exporting analytics data as CSV for further analysis
10. THE System SHALL cache analytics calculations in Redis with a 1-hour TTL
11. THE System SHALL provide date range filters: last 7 days, last 30 days, last 90 days, last year, custom range
12. THE System SHALL highlight anomalies: sudden spikes in screen time, devices offline for extended periods, unusual app usage

### Requirement 29: AI Recommendations Engine

**User Story:** As a user, I want AI-generated recommendations for improving my digital wellness and carbon footprint, so that I can optimize my usage without manual analysis.

#### Acceptance Criteria

1. WHEN a user views the carbon dashboard, THE System SHALL display at least 3 AI-generated recommendations
2. THE System SHALL analyze the user's device usage patterns over the last 30 days to generate recommendations
3. THE System SHALL categorize recommendations by difficulty: easy, medium, hard
4. THE System SHALL estimate potential_savings_kg_per_day for each recommendation
5. THE System SHALL support recommendation types: enable_auto_brightness, schedule_sleep_times, optimize_cloud_sync, power_down_monitors, reduce_background_apps
6. WHEN a user accepts a recommendation, THE System SHALL create a challenge or automatically apply the setting
7. THE System SHALL track which recommendations were accepted and their actual impact
8. THE System SHALL deprioritize recommendations that were previously rejected or ignored
9. THE System SHALL generate family-wide recommendations comparing usage across all family members
10. THE System SHALL update recommendations weekly based on new usage data

---

## Non-Functional Requirements

### NFR-1: Scalability

1. THE System SHALL support at least 100,000 concurrent users without degradation
2. THE System SHALL support at least 1,000,000 registered devices
3. THE System SHALL handle at least 10,000 WebSocket connections simultaneously
4. THE System SHALL process at least 1,000 carbon logs per second
5. THE System SHALL use horizontal scaling for the Express backend
6. THE System SHALL use connection pooling for Supabase (PgBouncer)

### NFR-2: Availability

1. THE System SHALL maintain 99.9% uptime (excluding planned maintenance)
2. THE System SHALL use health checks to detect backend failures
3. THE System SHALL automatically restart failed services
4. THE System SHALL use database replication for fault tolerance
5. THE System SHALL use Redis clustering for cache availability

### NFR-3: Maintainability

1. THE System SHALL use TypeScript for all frontend and backend code
2. THE System SHALL maintain at least 80% unit test coverage for critical modules
3. THE System SHALL use consistent code formatting with Prettier
4. THE System SHALL use ESLint for code quality enforcement
5. THE System SHALL document all API endpoints with examples
6. THE System SHALL use semantic versioning for releases

### NFR-4: Observability

1. THE System SHALL log all errors with severity levels
2. THE System SHALL report Web Vitals (LCP, FID, CLS) to analytics
3. THE System SHALL track API response times and alert on slow endpoints
4. THE System SHALL monitor Redis cache hit rate
5. THE System SHALL monitor WebSocket connection count
6. THE System SHALL monitor database query performance

### NFR-5: Compatibility

1. THE System SHALL support modern browsers: Chrome 90+, Firefox 88+, Safari 14+, Edge 90+
2. THE System SHALL support mobile browsers: iOS Safari 14+, Android Chrome 90+
3. THE System SHALL support screen sizes from 320px (mobile) to 3840px (4K desktop)
4. THE System SHALL provide responsive layouts for mobile, tablet, and desktop
5. THE System SHALL be installable as a PWA on iOS, Android, Windows, macOS, and Linux

---

## Integration Requirements

### INT-1: Supabase Integration

1. THE System SHALL use Supabase Auth for user authentication
2. THE System SHALL use Supabase Postgres for persistent data storage
3. THE System SHALL use Supabase Storage for avatar uploads and NFT images
4. THE System SHALL use Supabase Realtime for database change notifications
5. THE System SHALL use RLS policies for tenant isolation

### INT-2: Redis Integration

1. THE System SHALL use Redis for caching dashboard configurations
2. THE System SHALL use Redis for caching device status
3. THE System SHALL use Redis for rate limiting
4. THE System SHALL use Redis for session storage
5. THE System SHALL gracefully degrade if Redis is unavailable

### INT-3: WebSocket Integration

1. THE System SHALL connect to the Rust sidecar WebSocket server on port 8080
2. THE System SHALL authenticate WebSocket connections with Supabase JWT
3. THE System SHALL subscribe to account-specific broadcast channels
4. THE System SHALL handle WebSocket disconnections and reconnect automatically

### INT-4: Device Agent Integration

1. THE System SHALL accept device registrations from Python agents
2. THE System SHALL accept heartbeats and telemetry from Python agents
3. THE System SHALL provide device JWT tokens for agent authentication
4. THE System SHALL accept carbon activity logs from agents

### INT-5: Analytics Integration

1. THE System SHALL send page views to analytics (Plausible or PostHog)
2. THE System SHALL send custom events (widget interactions, NFT purchases)
3. THE System SHALL anonymize user data before sending to analytics
4. THE System SHALL respect Do Not Track headers

---

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

### Property 1: Multi-Tenant Isolation Invariant

_For any_ database query executed by a user, all returned rows SHALL have an account_id that matches an account where the user is an active member

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9**

### Property 2: RLS Policy Enforcement

_For any_ table with RLS enabled, attempting to query rows from an account the user is not a member of SHALL return zero rows

**Validates: Requirements 2.1, 2.2**

### Property 3: Account Ownership Uniqueness

_For any_ account, there SHALL be exactly one account_member with member_role = owner

**Validates: Requirements 1.3, 1.5**

### Property 4: Widget Layout Round Trip

_For any_ valid widget layout configuration, saving then loading the layout SHALL produce an equivalent configuration

**Validates: Requirements 5.4, 5.9**

### Property 5: Carbon Calculation Consistency

_For any_ carbon log input with the same activity_type, duration, device_type, and timestamp, the calculated co2_saved_kg SHALL be identical

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5**

### Property 6: Carbon Calculation Non-Negative

_For any_ carbon calculation, the resulting co2_saved_kg SHALL be greater than or equal to zero

**Validates: Requirements 6.5**

### Property 7: Eco Points Balance Non-Negative

_For any_ eco_points_transaction, the balance_after SHALL be greater than or equal to zero

**Validates: Requirements 9.4**

### Property 8: NFT Ownership Transfer

_For any_ NFT purchase, after the transaction completes, the owner_member_id SHALL equal the buyer's member_id AND the buyer's eco_points balance SHALL be decreased by the purchase price

**Validates: Requirements 8.4, 8.5, 8.6**

### Property 9: Single Equipped NFT Per Type

_For any_ member and NFT type, the count of NFTs with is_equipped = true AND nft_type = T SHALL be at most one

**Validates: Requirements 8.8, 8.9**

### Property 10: Onboarding Session Validity

_For any_ onboarding session verification, if current_time > expires_at, THEN the verification SHALL fail

**Validates: Requirements 4.3, 4.10**

### Property 11: Challenge Progress Bounds

_For any_ challenge participant, the contribution value SHALL be greater than or equal to zero AND less than or equal to the goal_target

**Validates: Requirements 10.6, 10.7**

### Property 12: Device Status Offline Detection

_For any_ device where last_seen < (NOW() - 5 minutes), the status SHALL be offline

**Validates: Requirements 20.6**

### Property 13: WebSocket Account Channel Isolation

_For any_ WebSocket event broadcast, only clients connected with the same account_id SHALL receive the event

**Validates: Requirements 7.3, 7.4, 7.5, 7.6, 7.7**

### Property 14: Subscription Tier Device Limit

_For any_ account with subscription_tier = free, the count of devices SHALL be at most 5

**Validates: Requirements 17.2**

### Property 15: JWT Token Expiry

_For any_ user access token, if current_time > token.exp, THEN authentication SHALL fail

**Validates: Requirements 13.3**

### Property 16: Widget Enabled Rendering

_For any_ widget in a layout, if widget.enabled = true, THEN the widget SHALL be rendered; if widget.enabled = false, THEN the widget SHALL NOT be rendered

**Validates: Requirements 5.6**

### Property 17: Challenge Completion Reward

_For any_ challenge that reaches 100% completion, when status transitions to completed, ALL participants SHALL receive reward_eco_points proportional to their contribution

**Validates: Requirements 10.8, 10.9**

### Property 18: Data Export Completeness

_For any_ data export request, the generated export SHALL include all account data: account, members, devices, carbon_logs, carbon_stats, nft_collection, eco_points_transactions, family_challenges

**Validates: Requirements 18.2**

### Property 19: Rate Limit Enforcement

_For any_ user making API requests, if the request count exceeds 100 in a 60-second window, THEN subsequent requests SHALL be rejected with status 429

**Validates: Requirements 13.7**

### Property 20: Input Validation Rejection

_For any_ API request with invalid input according to the Zod schema, the request SHALL be rejected with status 400 and field-level error messages

**Validates: Requirements 13.9, 19.3**

### Property 21: Age-Based Preset Application

_For any_ child member added with an age value, the system SHALL suggest presets matching the age category (0-5 → early_childhood, 6-12 → elementary, 13-17 → teen, 18+ → adult)

**Validates: Requirements 21.1, 21.2, 21.3, 21.4**

### Property 22: Carbon Offset NFT Generation

_For any_ carbon offset purchase that completes successfully, an NFT of type carbon_credit SHALL be created with co2_offset_kg matching the purchased amount

**Validates: Requirements 22.4, 22.5**

### Property 23: NFT Trade Atomicity

_For any_ accepted NFT trade, both ownership transfers (or eco_points transfer) SHALL complete successfully OR both SHALL fail, ensuring atomicity

**Validates: Requirements 23.6**

### Property 24: Trade Offer Ownership Validation

_For any_ trade offer creation, the offered_nft SHALL have owner_member_id matching the creator's member_id AND is_tradeable = true

**Validates: Requirements 23.2**

### Property 25: QR Onboarding Time Bound

_For any_ QR code onboarding flow, the total time from QR generation to device appearing in the dashboard SHALL be measured and logged

**Validates: Requirements 25.7, 25.8**

### Property 26: Notification Delivery Guarantee

_For any_ critical event (device offline, challenge completed, carbon milestone), a notification SHALL be created and delivered via at least one channel (push, WebSocket, or in-app)

**Validates: Requirements 26.2, 26.3, 26.4, 26.5**

### Property 27: Recommendation Difficulty Classification

_For any_ AI recommendation generated, it SHALL have a difficulty value of easy, medium, or hard AND an estimated potential_savings_kg_per_day >= 0

**Validates: Requirements 29.3, 29.4**

---

## Traceability Matrix

| Requirement                       | Design Section                                   | Correctness Properties |
| --------------------------------- | ------------------------------------------------ | ---------------------- |
| Req 1: Account Management         | §3.1 Core Schema (accounts table)                | Property 3             |
| Req 2: Multi-Tenant Isolation     | §3.2 RLS Policies                                | Properties 1, 2        |
| Req 3: Member Management          | §3.1 Core Schema (account_members)               | Property 3             |
| Req 4: Device Onboarding          | §5.3 QR/PIN Flow, §3.1 onboarding_sessions       | Property 10            |
| Req 5: Widget System              | §4.1 Component Architecture, §3.1 widget_layouts | Properties 4, 16       |
| Req 6: Carbon Tracking            | §8 Carbon Calculation Engine                     | Properties 5, 6        |
| Req 7: Real-Time Sync             | §7 Real-Time Architecture                        | Property 13            |
| Req 8: NFT Marketplace            | §9 NFT Marketplace Integration                   | Properties 8, 9        |
| Req 9: Eco Points                 | §3.1 eco_points_transactions                     | Property 7, 17         |
| Req 10: Challenges                | §3.1 family_challenges                           | Properties 11, 17      |
| Req 11: PWA Features              | §5 PWA Implementation                            | N/A (infrastructure)   |
| Req 12: Performance               | §13 Performance Strategy                         | N/A (non-functional)   |
| Req 13: Security                  | §12 Security & Privacy, §6.2 Auth                | Properties 15, 19      |
| Req 14: i18n                      | §11.1 Design Tokens (implicitly)                 | N/A (UI)               |
| Req 15: Accessibility             | §11 Design System                                | N/A (UI)               |
| Req 16: Account Type Features     | §3.1 account_type enum                           | N/A (conditional)      |
| Req 17: Subscription Tiers        | §3.1 subscription_tier                           | Property 14            |
| Req 18: Data Export               | §12.1 GDPR Compliance                            | Property 18            |
| Req 19: Error Handling            | §6.1 API Design                                  | Property 20            |
| Req 20: Device Agent              | §3.1 devices_unified, §6.1 Device API            | Property 12            |
| Req 21: Age-Based Presets         | §1 Overview (Smart Automation)                   | Property 21            |
| Req 22: Carbon Offset Marketplace | §6.1 Carbon API, §9 NFT Integration              | Property 22            |
| Req 23: P2P NFT Trading           | §9 NFT Marketplace, §4.1 marketplace/trading     | Properties 23, 24      |
| Req 24: Desktop Applications      | §2.1 System Architecture (Desktop Apps)          | N/A (infrastructure)   |
| Req 25: QR Onboarding Performance | §5.3 QR/PIN Flow                                 | Property 25            |
| Req 26: Notifications             | §5.1 Service Worker (Push), §7 Real-time         | Property 26            |
| Req 27: Widget Marketplace        | §5 Widget System (extensibility)                 | N/A (marketplace)      |
| Req 28: Analytics Dashboard       | §6.1 API Design (implicit)                       | N/A (analytics)        |
| Req 29: AI Recommendations        | §8.2 Carbon Calculator (recommendations)         | Property 27            |

---

## Requirements Summary

### Functional Requirements Coverage

- **29 Functional Requirements** covering all major system capabilities
- **5 Account Types** supported: Individual, Family, Enterprise, School, Government
- **15+ Widget Types** with customizable layouts and marketplace extensions
- **4 NFT Types**: Achievement Badges, Premium Skins, Power-Ups, Carbon Credits
- **2 Onboarding Methods**: QR Code (5-min expiry), PIN Code (24-hour expiry)
- **3 Storage Modes**: Local, Cloud, Hybrid
- **4 Challenge Types**: Daily, Weekly, Monthly, Special Event
- **6 Carbon Activity Types**: Screen off, Low brightness, WiFi off, Sleep mode, Cloud sync optimized, Efficient usage
- **8 Notification Types**: Device alert, Challenge update, NFT purchase, Carbon milestone, Screen time limit, System announcement, System announcement
- **4 Subscription Tiers**: Free (5 devices, 3 members), Basic (20/10), Premium (100/50), Enterprise (unlimited)

### Non-Functional Requirements Coverage

- **Performance**: LCP < 2.5s, FID < 100ms, CLS < 0.1, QR onboarding < 10s
- **Scalability**: 100K concurrent users, 1M devices, 10K WebSocket connections
- **Availability**: 99.9% uptime with health checks and auto-restart
- **Security**: JWT auth, RLS policies, rate limiting (100 req/min), HTTPS, input validation
- **Compliance**: GDPR (data export/deletion), COPPA (parental consent), WCAG 2.1 AA
- **Compatibility**: Chrome 90+, Firefox 88+, Safari 14+, iOS/Android, PWA installable
- **Observability**: Logging, Web Vitals tracking, performance monitoring, audit logs

### Correctness Properties Coverage

- **27 Correctness Properties** for automated testing and formal verification
- **Multi-Tenant Isolation**: Properties 1, 2, 13 (account channel isolation, RLS enforcement)
- **Data Integrity**: Properties 3, 7, 8, 9 (ownership uniqueness, non-negative balances, atomic transfers)
- **Functional Correctness**: Properties 4, 5, 6, 16 (round-trip preservation, calculation consistency, rendering logic)
- **Security**: Properties 15, 19, 20 (JWT expiry, rate limiting, input validation)
- **Business Logic**: Properties 10, 11, 12, 14, 17 (session expiry, challenge bounds, device offline detection, subscription limits)
- **New Features**: Properties 21-27 (age presets, carbon offsets, P2P trading, QR performance, notifications, AI recommendations)

### Integration Points

- **Supabase**: Auth, Postgres, Storage, Realtime
- **Redis**: Caching (dashboard config 15min TTL, device status 30s TTL), rate limiting, session storage
- **WebSocket**: Rust sidecar on port 8080 with account-based broadcast channels
- **Device Agents**: Python agents sending heartbeats, telemetry, carbon logs
- **Analytics**: Plausible/PostHog for anonymized event tracking
- **Push Notifications**: Web Push API for PWA/desktop notifications

### Cross-References to Design

All 29 functional requirements trace back to specific sections in the 161KB design document:

- Multi-tenant architecture (§3 Data Model, §3.2 RLS Policies)
- Widget system (§4 Component Architecture, §5 Widget Implementation)
- Carbon tracking (§8 Carbon Calculation Engine)
- NFT marketplace (§9 NFT Integration)
- Real-time sync (§7 Real-Time Architecture)
- PWA features (§5 PWA Implementation)
- Security (§12 Security & Privacy)
- Performance (§13 Performance Strategy)

---

**End of Requirements Document**
