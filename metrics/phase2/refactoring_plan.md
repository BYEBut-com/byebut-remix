# Component Deduplication Refactoring Plan

Generated: 2026-11-08T22:17:01.675Z

## Summary

- **Total Components**: 430
- **Duplicate Groups**: 76
- **Total Duplicates**: 260
- **Potential Savings**: 1422.37 KB

## Exact Duplicates (0 groups)

## Similar Components (76 groups)

### Group 1: 4 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\admin\index.ts` (index, 14 lines)
- `src\components\brand\index.ts` (index, 14 lines)
- `src\components\privacy\index.ts` (index, 13 lines)
- `src\components\upsell\index.ts` (index, 14 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 2: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\admin\PaymentsModule.tsx` (PaymentsModule, 438 lines)
- `src\components\payment\SubscriptionManager.tsx` (SubscriptionManager, 425 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 3: 6 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\agent\ActionsPopover.tsx` (CATEGORIES, 252 lines)
- `src\components\dashboard\dashboard\StorageModeSelector.tsx` (StorageModeSelector, 255 lines)
- `src\components\sections\BenefitsPremium.tsx` (BenefitsPremium, 242 lines)
- `src\components\sections\ByeButLiveFeed.tsx` (ByeButLiveFeed, 337 lines)
- `src\components\sections\SegmentSelectorPremium.tsx` (segments, 250 lines)
- `src\components\segments\SegmentSelector.tsx` (SegmentSelector, 253 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 4: 18 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\agent\AgentActionCard.tsx` (AgentActionCard, 63 lines)
- `src\components\atoms\Input.tsx` (Input, 52 lines)
- `src\components\brand\QuantumHandAtomLogo.tsx` (QuantumHandAtomLogo, 181 lines)
- `src\components\dashboard\DashboardButton.tsx` (DashboardButton, 92 lines)
- `src\components\dashboard\DashboardCard.tsx` (DashboardCard, 76 lines)
- `src\components\dashboard\DashboardModeToggle.tsx` (DashboardModeToggle, 58 lines)
- `src\components\dashboard\DisruptiveStatCard.tsx` (colorStyles, 116 lines)
- `src\components\dashboard\ErrorAlert.tsx` (ErrorAlert, 87 lines)
- `src\components\ide\FloatingPanel\components\FAB.tsx` (FAB_DESCRIPTION_ID, 102 lines)
- `src\components\landings\VerticalPricingCards.tsx` (VerticalPricingCards, 79 lines)
- `src\components\landings\VerticalTrustBenefits.tsx` (VerticalTrustBenefits, 45 lines)
- `src\components\LanguageSwitcher.tsx` (locales, 75 lines)
- `src\components\sections\AcquisitionSystem.tsx` (AcquisitionSystem, 105 lines)
- `src\components\sections\HeaderSegmentedTheme.tsx` (DEFAULT_SEGMENT_COLORS, 94 lines)
- `src\components\sections\Solution.tsx` (steps, 110 lines)
- `src\components\sectors\CrossSectorNavigation.tsx` (CrossSectorNavigation, 135 lines)
- `src\components\sectors\SectorInnovationHub.tsx` (SectorInnovationHub, 114 lines)
- `src\components\ui\skeleton.tsx` (Skeleton, 100 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 5: 10 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\agent\AgentTasksPanel.tsx` (REGISTERED_AGENTS, 216 lines)
- `src\components\archived\FAQ.tsx` (FAQ, 167 lines)
- `src\components\dashboard\dashboard\ContextSelector.tsx` (ContextSelector, 206 lines)
- `src\components\dashboard\dashboard\FamilyCalendarManager.tsx` (FamilyCalendarManager, 202 lines)
- `src\components\dashboard\dashboard\OrganizationSynchronyPanel.tsx` (OrganizationSynchronyPanel, 307 lines)
- `src\components\dashboard\dashboard\SpecialModesManager.tsx` (SpecialModesManager, 236 lines)
- `src\components\dashboard\PaywallContextual.tsx` (PaywallContextual, 281 lines)
- `src\components\innovation\InnovationHub.tsx` (InnovationHub, 265 lines)
- `src\components\onboarding\company-setup.tsx` (companySetupSchema, 211 lines)
- `src\components\sections\PricingReal.tsx` (PricingReal, 262 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 6: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\agent\AgentWorkspace.tsx` (controlItems, 494 lines)
- `src\components\dashboard\AllDashboardSimplified.tsx` (GamificationPanel, 395 lines)
- `src\components\sections\InnovationMotorsShowcase.tsx` (INNOVATION_ENGINES, 488 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 7: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\agent\ChatBuildPanel.tsx` (pct, 719 lines)
- `src\components\ide\BiologicalHealingPanel\HistoricalMetricsChart.tsx` (HistoricalMetricsChart, 316 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 8: 9 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\agent\VoiceAgentInterface.tsx` (VoiceAgentInterface, 319 lines)
- `src\components\archived\InteractiveDemo.tsx` (InteractiveDemo, 403 lines)
- `src\components\auth\WebAuthnAuth.tsx` (WebAuthnAuth, 373 lines)
- `src\components\dashboard\ExecutiveDashboard.tsx` (ExecutiveDashboard, 359 lines)
- `src\components\kyc\SelfieCapture.tsx` (SelfieCapture, 304 lines)
- `src\components\sections\EcosystemShowcase.tsx` (validCategories, 420 lines)
- `src\components\security\DownloadSecurityReport.tsx` (DownloadSecurityReport, 424 lines)
- `src\components\security\SecurityDashboard.tsx` (SecurityDashboard, 315 lines)
- `src\components\video\SovereignTimelineAndMotionBrush.tsx` (SovereignTimelineAndMotionBrush, 303 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 9: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\agent\VoiceWaveVisualizer.tsx` (VoiceWaveVisualizer, 67 lines)
- `src\components\ui\ScrollReveal.tsx` (ScrollReveal, 76 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 10: 16 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\archived\Comparison.tsx` (Comparison, 148 lines)
- `src\components\archived\Features.tsx` (features, 214 lines)
- `src\components\archived\UseCases.tsx` (useCases, 179 lines)
- `src\components\brand\brand\Logo.examples.tsx` (LogoExamples, 142 lines)
- `src\components\dashboard\dashboard\NativeSetupModal.tsx` (NativeSetupModal, 128 lines)
- `src\components\dashboard\dashboard\NotificationSettingsModal.tsx` (MODAL_BACKDROP_CLASS, 143 lines)
- `src\components\dashboard\predictions\PredictionStats.tsx` (PredictionStats, 137 lines)
- `src\components\error-boundaries\RustSidecarErrorBoundary.tsx` (message, 177 lines)
- `src\components\ide\NeuralMediaStudioPanel\BatchTab.tsx` (BatchTab, 183 lines)
- `src\components\ide\NeuralMediaStudioPanel\ImageGenerator.tsx` (ImageGenerator, 194 lines)
- `src\components\ide\NeuralMediaStudioPanel\VideoGenerator.tsx` (VideoGenerator, 191 lines)
- `src\components\landings\ArchitectureSection.tsx` (ArchitectureSection, 183 lines)
- `src\components\sections\FooterPremium.tsx` (FooterPremium, 279 lines)
- `src\components\sections\Problem.tsx` (Problem, 182 lines)
- `src\components\sections\TrustBuilders.tsx` (TrustBuilders, 239 lines)
- `src\components\ui\DashboardMockup.tsx` (DashboardMockup, 394 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 11: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\archived\CTAFinal.tsx` (CTAFinal, 95 lines)
- `src\components\auth\google-oauth-button.tsx` (GoogleOAuthButton, 79 lines)
- `src\components\ide\SidebarGroup.tsx` (ChevronDown, 72 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 12: 5 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\archived\Downloads.tsx` (downloads, 183 lines)
- `src\components\dashboard\dashboard\NftSummaryPanel.tsx` (NftSummaryPanel, 171 lines)
- `src\components\dashboard\InstallWizard.tsx` (InstallWizard, 402 lines)
- `src\components\ide\FloatingPanel\components\FloatingAgentPanel.tsx` (PANEL_DESCRIPTION_ID, 200 lines)
- `src\components\upsell\upsell-modal.tsx` (UpsellModal, 222 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 13: 5 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\archived\SegmentSelector.tsx` (segments, 146 lines)
- `src\components\ide\generator\GenerationComplete.tsx` (GenerationComplete, 103 lines)
- `src\components\ide\QuantumSwarmPanel\index.tsx` (API_BASE, 572 lines)
- `src\components\landings\VerticalROICalculator.tsx` (VerticalROICalculator, 124 lines)
- `src\components\ui\VolumetricCTAButton.tsx` (VolumetricCTAButton, 112 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 14: 4 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\archived\SegmentSelectorGamified.tsx` (SegmentSelectorGamified, 308 lines)
- `src\components\dashboard\CalendarIntegration.tsx` (CalendarIntegration, 464 lines)
- `src\components\payment\CardPaymentForm.tsx` (CardPaymentForm, 308 lines)
- `src\components\sections\ImpactCounter.tsx` (startTime, 254 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 15: 7 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\archived\Testimonials.tsx` (testimonials, 139 lines)
- `src\components\dashboard\dashboard\ConnectivityAlerts.tsx` (ConnectivityAlerts, 92 lines)
- `src\components\ide\NeuralMediaStudioPanel\TemplatesTab.tsx` (TemplatesTab, 134 lines)
- `src\components\kyc\TierSelector.tsx` (TierSelector, 126 lines)
- `src\components\marketplace\NFTCard.tsx` (NFTCard, 150 lines)
- `src\components\molecules\PredictionCard.tsx` (PredictionCard, 113 lines)
- `src\components\ui\PricingCard.tsx` (gradientMap, 155 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 16: 12 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\atoms\Badge.tsx` (badgeVariants, 55 lines)
- `src\components\atoms\Button.tsx` (buttonVariants, 91 lines)
- `src\components\atoms\Icon.tsx` (iconVariants, 55 lines)
- `src\components\dashboard\dashboard\ActivityLogSection.tsx` (ActivityLogSection, 31 lines)
- `src\components\dashboard\widgets\LoadingSkeleton.tsx` (LoadingSkeleton, 58 lines)
- `src\components\ide\FloatingPanel\components\PanelHeader.tsx` (HEADER_TITLE_ID, 71 lines)
- `src\components\ide\IDEResizeHandle.tsx` (IDEResizeHandle, 54 lines)
- `src\components\molecules\StatusIndicator.tsx` (statusConfig, 38 lines)
- `src\components\ui\alert.tsx` (Alert, 31 lines)
- `src\components\ui\button.tsx` (Button, 45 lines)
- `src\components\ui\loading.tsx` (Loading, 27 lines)
- `src\components\ui\Spinner.tsx` (Spinner, 73 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 17: 8 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\atoms\Card.tsx` (cardVariants, 56 lines)
- `src\components\dashboard\DashboardTable.tsx` (DashboardTable, 77 lines)
- `src\components\dashboard\SystemHealthIndicator.tsx` (SystemHealthIndicator, 73 lines)
- `src\components\ide\NeuralMediaStudioPanel\MediaGallery.tsx` (MediaGallery, 72 lines)
- `src\components\interactive\HoverCardTilt.tsx` (HoverCardTilt, 70 lines)
- `src\components\molecules\PanelHeader.tsx` (statusConfig, 56 lines)
- `src\components\sections\RiskDisclaimer.tsx` (RiskDisclaimer, 72 lines)
- `src\components\ui\DigitalWellbeingIcon.tsx` (DigitalWellbeingIcon, 97 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 18: 18 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\atoms\index.ts` (index, 12 lines)
- `src\components\auth\index.ts` (index, 16 lines)
- `src\components\dashboard\shared\index.ts` (index, 5 lines)
- `src\components\dashboard\widgets\index.ts` (index, 8 lines)
- `src\components\ide\editorTabs.test.ts` (tabs, 24 lines)
- `src\components\ide\FloatingPanel\components\index.ts` (index, 10 lines)
- `src\components\ide\FloatingPanel\index.ts` (index, 19 lines)
- `src\components\ide\VoiceCommandRegistry.test.ts` (VoiceCommandRegistry.test, 17 lines)
- `src\components\index.ts` (index, 23 lines)
- `src\components\interactive\index.ts` (index, 17 lines)
- `src\components\kyc\index.ts` (index, 7 lines)
- `src\components\marketplace\MarketplaceBrowserWrapper.tsx` (MarketplaceBrowserWrapper, 20 lines)
- `src\components\molecules\index.ts` (index, 10 lines)
- `src\components\payment\index.ts` (index, 4 lines)
- `src\components\ScrollToTop.tsx` (ScrollToTop, 20 lines)
- `src\components\security\index.ts` (index, 17 lines)
- `src\components\ui\index.ts` (index, 40 lines)
- `src\components\video\index.ts` (index, 14 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 19: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\auth\auth-modal.tsx` (loginSchema, 578 lines)
- `src\components\privacy\PrivacyCenter.tsx` (LegalVersionHistory, 491 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 20: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\auth\authentication-form.tsx` (loginSchema, 672 lines)
- `src\components\ide\AppGeneratorPanel.tsx` (AppGeneratorPanel, 535 lines)
- `src\components\payment\GlobalUniversalCheckoutModal.tsx` (GlobalUniversalCheckoutModal, 580 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 21: 4 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\auth\facebook-oauth-button.tsx` (FacebookOAuthButton, 64 lines)
- `src\components\dashboard\WidgetContainer.tsx` (WidgetContainer, 60 lines)
- `src\components\interactive\InteractivePanels.tsx` (InteractivePanels, 67 lines)
- `src\components\interactive\MorphingButton.tsx` (MorphingButton, 72 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 22: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\blog\BlogSearch.tsx` (BlogSearch, 245 lines)
- `src\components\sections\SocialProofReal.tsx` (SocialProofReal, 445 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 23: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\blog\CopyLinkButton.tsx` (CopyLinkButton, 30 lines)
- `src\components\interactive\ThemeSwitcher.tsx` (ThemeSwitcher, 58 lines)
- `src\components\upsell\upsell-provider.tsx` (UpsellProvider, 39 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 24: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\blog\PredictedRecommendations.tsx` (PredictedRecommendations, 178 lines)
- `src\components\dashboard\dashboard\AnalyticsReports.tsx` (AnalyticsReports, 238 lines)
- `src\components\ide\MultiversePanel.tsx` (MultiversePanel, 232 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 25: 9 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\brand\icons\ByeButIcons.tsx` (BRAND_COLORS, 177 lines)
- `src\components\dashboard\carbon\RecommendationsSection.tsx` (RecommendationsSection, 140 lines)
- `src\components\dashboard\dashboard\ActivitySection.tsx` (ActivitySection, 120 lines)
- `src\components\dashboard\dashboard\ChildrenListSection.tsx` (ChildrenListSection, 101 lines)
- `src\components\dashboard\predictions\PredictionList.tsx` (PredictionList, 60 lines)
- `src\components\ecosystem\PredictorMetricsCard.tsx` (PredictorMetricsCard, 126 lines)
- `src\components\marketplace\RarityBreakdown.tsx` (RarityBreakdown, 145 lines)
- `src\components\sections\CTAPremium.tsx` (CTA_SEGMENTS, 147 lines)
- `src\components\ui\animations.tsx` (FadeIn, 121 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 26: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\AllDashboard.tsx` (GamificationPanel, 672 lines)
- `src\components\ide\BiologicalSystemsPanel.tsx` (BiologicalSystemsPanel, 951 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 27: 5 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\carbon\ActivityBreakdown.tsx` (COLORS, 129 lines)
- `src\components\dashboard\carbon\CarbonChart.tsx` (date, 136 lines)
- `src\components\swarm-intelligence\AgentMeshVisualizer.tsx` (AgentMeshVisualizer, 120 lines)
- `src\components\swarm-intelligence\FeedbackLoopMonitor.tsx` (FeedbackLoopMonitor, 113 lines)
- `src\components\ui\LoadingStates.tsx` (LoadingState, 166 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 28: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\carbon\CarbonEnterpriseDashboard.tsx` (CarbonEnterpriseDashboard, 290 lines)
- `src\components\swarm-intelligence\DecisionHistory.tsx` (DecisionHistory, 84 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 29: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\carbon\CarbonOverview.tsx` (animate, 154 lines)
- `src\components\payment\PaymentStatusCard.tsx` (PaymentStatusCard, 177 lines)
- `src\components\ui\TechnicalTermTooltip.tsx` (TechnicalTermTooltip, 175 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 30: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\carbon\DeviceBreakdown.tsx` (name, 114 lines)
- `src\components\layout\ThemeToggle.tsx` (sizeClasses, 168 lines)
- `src\components\web3\WalletConnectButton.tsx` (WalletConnectButton, 226 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 31: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\carbon\VerifiableCredentials.tsx` (VerifiableCredentials, 423 lines)
- `src\components\dashboard\dashboard\WellnessHeroPanel.tsx` (hour, 341 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 32: 4 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\ActivityItem.tsx` (ActivityItem, 31 lines)
- `src\components\interactive\ScrollReveal.tsx` (ScrollReveal, 27 lines)
- `src\components\ui\landing-components.tsx` (DashboardMockup, 40 lines)
- `src\components\video\OptimizedThumbnail.tsx` (OptimizedThumbnail, 49 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 33: 5 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\AIInsightsPanel.tsx` (AIInsightsPanel, 160 lines)
- `src\components\dashboard\dashboard\PrivacyConsentManager.tsx` (CONSENT_CATEGORIES, 147 lines)
- `src\components\dashboard\dashboard\SwarmSection.tsx` (SwarmSection, 166 lines)
- `src\components\navigation\CrossSectorNav.tsx` (CrossSectorNav, 166 lines)
- `src\components\onboarding\OnboardingPaywall.tsx` (OnboardingPaywall, 186 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 34: 7 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\ByeButEcosystemGateway.tsx` (ByeButEcosystemGateway, 292 lines)
- `src\components\dashboard\dashboard\DeviceRulesManager.tsx` (RULE_TYPES, 259 lines)
- `src\components\dashboard\dashboard\LinkDeviceModal.tsx` (LinkDeviceModal, 264 lines)
- `src\components\dashboard\dashboard\SmartTvControlPanel.tsx` (SmartTvControlPanel, 294 lines)
- `src\components\ide\ElectroGravitationalTopology3D.tsx` (ElectroGravitationalTopology3D, 403 lines)
- `src\components\sections\Sustainability.tsx` (MINERS, 266 lines)
- `src\components\security\SecurityCompliancePanel.tsx` (SecurityCompliancePanel, 288 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 35: 4 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\ChildDeviceCard.tsx` (ChildDeviceCard, 227 lines)
- `src\components\dashboard\dashboard\DashboardHeader.tsx` (DEFAULT_USERNAME, 322 lines)
- `src\components\dashboard\predictions\PredictionCard.tsx` (PredictionCard, 193 lines)
- `src\components\marketplace\PurchaseModal.tsx` (PurchaseModal, 226 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 36: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\ChildDeviceManager.tsx` (useChildDeviceManager, 93 lines)
- `src\components\dashboard\dashboard\DeviceManager.tsx` (useDeviceManager, 121 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 37: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\ChildDevicesSection.tsx` (ChildDevicesSection, 225 lines)
- `src\components\shared\VoiceRecorder.tsx` (VoiceRecorder, 247 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 38: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\ChildrenSection.tsx` (ChildrenSection, 174 lines)
- `src\components\kyc\KYCFlow.tsx` (KYCFlow, 453 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 39: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\ConnectivityManager.tsx` (useConnectivityManager, 78 lines)
- `src\components\I18nProvider.tsx` (I18nProvider, 50 lines)
- `src\components\ui\ExitIntentModal.tsx` (ExitIntentModal, 99 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 40: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\DataAnalyticsDashboard.tsx` (DataAnalyticsDashboard, 154 lines)
- `src\components\dashboard\widgets\DeviceStatusWidget.tsx` (DeviceStatusWidget, 191 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 41: 11 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\DeviceManager.test.ts` (mockDevices, 162 lines)
- `src\components\dashboard\index.ts` (index, 78 lines)
- `src\components\ide\BiologicalHealingPanel\types.ts` (types, 199 lines)
- `src\components\ide\FloatingPanel\constants.ts` (BREAKPOINTS, 228 lines)
- `src\components\ide\FloatingPanel\types.ts` (types, 247 lines)
- `src\components\ide\localRust.contract.test.ts` (controlPlane, 98 lines)
- `src\components\ide\predictionLearning.test.ts` (result, 70 lines)
- `src\components\ide\QuantumSwarmPanel\types.ts` (types, 161 lines)
- `src\components\ide\techRadar.e2e.test.ts` (bullish, 152 lines)
- `src\components\ui\dialog.tsx` (DIALOG_OVERLAY_CLASS, 104 lines)
- `src\components\ui\select.tsx` (Select, 141 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 42: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\FamilyAgreementsSystem.tsx` (FamilyAgreementsSystem, 189 lines)
- `src\components\ide\LocalRustPanel.tsx` (LocalRustPanel, 161 lines)
- `src\components\interactive\UnfoldingHeader.tsx` (UnfoldingHeader, 158 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 43: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\FamilyChatSystem.tsx` (FamilyChatSystem, 366 lines)
- `src\components\ide\VoiceCommandRegistry.tsx` (matchVoiceCommand, 282 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 44: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\RewardNotificationSystem.tsx` (RewardNotificationSystem, 382 lines)
- `src\components\sections\HeroQuantumCanvas.tsx` (result, 295 lines)
- `src\components\video\VideoPlayer.tsx` (VideoPlayer, 389 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 45: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\SISIntegration.tsx` (SISIntegration, 160 lines)
- `src\components\ui\image.tsx` (OptimizedImage, 74 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 46: 8 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\SwarmAIDashboard.tsx` (SwarmAIDashboard, 372 lines)
- `src\components\ide\DRPSmokeTestPanel.tsx` (PlayIcon, 318 lines)
- `src\components\ide\FullStackPanel.tsx` (FullStackPanel, 313 lines)
- `src\components\ide\QuantumSpeculativePanel.tsx` (QuantumSpeculativePanel, 333 lines)
- `src\components\sections\GamificationPreview.tsx` (GamificationPreview, 289 lines)
- `src\components\video\ImageGenerator.tsx` (ImageGenerator, 331 lines)
- `src\components\video\NeuralStudioSovereign.tsx` (TimelineTab, 516 lines)
- `src\components\video\VideoComposerAdvanced.tsx` (ASPECT_RATIOS, 401 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 47: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\dashboard\ToastNotification.tsx` (ToastNotification, 30 lines)
- `src\components\errors\ErrorIllustration.tsx` (ErrorIllustration, 44 lines)
- `src\components\ide\FloatingPanel\components\PanelContent.tsx` (PanelContent, 41 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 48: 10 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\DashboardForm.tsx` (DashboardForm, 69 lines)
- `src\components\dashboard\EnforcementLevelIndicator.tsx` (EnforcementLevelIndicator, 78 lines)
- `src\components\dashboard\shared\CarbonCertificateCard.tsx` (CarbonCertificateCard, 76 lines)
- `src\components\dashboard\shared\EnergyMetricsCard.tsx` (EnergyMetricsCard, 69 lines)
- `src\components\dashboard\widgets\StatusIndicator.tsx` (StatusIndicator, 91 lines)
- `src\components\ecosystem\CarbonCreditsCard.tsx` (CarbonCreditsCard, 77 lines)
- `src\components\ecosystem\TokensEarnedCard.tsx` (TokensEarnedCard, 80 lines)
- `src\components\ecosystem\WellbeingScoreCard.tsx` (WellbeingScoreCard, 81 lines)
- `src\components\ui\CTAButton.tsx` (CTAButton, 102 lines)
- `src\components\ui\ScrollAnimatedSection.tsx` (ScrollAnimatedSection, 80 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 49: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\LoadingSkeleton.tsx` (CardSkeleton, 111 lines)
- `src\components\dashboard\shared\WellbeingMetricsCard.tsx` (WellbeingMetricsCard, 92 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 50: 4 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\shared\ESGMetricsCard.tsx` (ESGMetricsCard, 89 lines)
- `src\components\dashboard\widgets\MetricCard.tsx` (MetricCard, 111 lines)
- `src\components\ide\KnowledgeSynthesizerPanel\CostTracker.tsx` (CostTracker, 89 lines)
- `src\components\ui\ProgressBar.tsx` (ProgressBar, 134 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 51: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\SimplifiedDashboard.tsx` (GamificationPanel, 729 lines)
- `src\components\sections\HeroPremium.tsx` (SPEECH_TEXT, 586 lines)
- `src\components\security\ComplianceConfigWizard.tsx` (COMPLIANCE_LEVELS, 554 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 52: 7 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\WidgetGrid.tsx` (WidgetGrid, 231 lines)
- `src\components\ide\generator\GeneratorForm.tsx` (GeneratorForm, 241 lines)
- `src\components\ide\NeuralMediaStudioPanel\index.tsx` (ImageGenerator, 345 lines)
- `src\components\kyc\DocumentUpload.tsx` (DocumentUpload, 243 lines)
- `src\components\kyc\SOWSOFUpload.tsx` (SOWSOFUpload, 284 lines)
- `src\components\sections\DataProductPricingCalculator.tsx` (DataProductPricingCalculator, 241 lines)
- `src\components\sections\FamilySchemeSection.tsx` (FamilySchemeSection, 282 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 53: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\widgets\CarbonFootprintWidget.tsx` (CarbonFootprintWidget, 139 lines)
- `src\components\ide\ScientificCalculatorWidget.tsx` (RUST_SIDECAR_URL, 606 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 54: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\dashboard\widgets\ScreenTimeWidget.tsx` (h, 120 lines)
- `src\components\OrgSelector.tsx` (OrgSelector, 128 lines)
- `src\components\PWAInstallPrompt.tsx` (PWAInstallPrompt, 127 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 55: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\AutonomousAgentPanel.tsx` (AutonomousAgentPanel, 484 lines)
- `src\components\sections\Header.tsx` (HOME_NAVIGATION_CONFIG, 513 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 56: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\BiologicalHealingPanel\AlertToast.tsx` (AlertToast, 80 lines)
- `src\components\ide\generator\GenerationProgress.tsx` (GenerationProgress, 91 lines)
- `src\components\mobile\CollapsibleSearch.tsx` (CollapsibleSearch, 126 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 57: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\ContinuousLearningPanel.tsx` (ContinuousLearningPanel, 201 lines)
- `src\components\ide\MetricsDashboard.tsx` (MetricsDashboard, 177 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 58: 12 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\editorPreferences.test.ts` (editorPreferences.test, 30 lines)
- `src\components\ide\editorTabs.ts` (reorderEditorTabs, 20 lines)
- `src\components\ide\FloatingPanel\hooks\index.ts` (index, 28 lines)
- `src\components\ide\FloatingPanel\hooks\useFloatingPanel.ts` (useFloatingPanel, 68 lines)
- `src\components\ide\ideSearch.test.ts` (consecutiveScore, 59 lines)
- `src\components\ide\NeuralMediaStudioPanel\timeline-types.ts` (timeline-types, 87 lines)
- `src\components\ide\sidebarWidth.test.ts` (sidebarWidth.test, 22 lines)
- `src\components\ide\sidebarWidth.ts` (IDE_SIDEBAR_WIDTH, 19 lines)
- `src\components\ide\terminalSessions.test.ts` (sessions, 41 lines)
- `src\components\ide\useFeedbackLoop.test.ts` (stats, 75 lines)
- `src\components\sections\index.ts` (index, 27 lines)
- `src\components\ui\slider.tsx` (Slider, 26 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 59: 5 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\editorPreferences.ts` (IDE_EDITOR_PREFERENCES_KEY, 75 lines)
- `src\components\ide\EnergyDiscoveryLabPanel\types.ts` (types, 122 lines)
- `src\components\ide\ideSearch.ts` (fuzzyMatchScore, 68 lines)
- `src\components\ide\localRust.ts` (ingestLocalRustEvidence, 85 lines)
- `src\components\ide\workflowAnalytics.test.ts` (values, 108 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 60: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\FloatingPanel\FloatingPanelContext.tsx` (getInitialState, 253 lines)
- `src\components\ide\useCodeAnalysisAgent.ts` (useCodeAnalysisAgent, 308 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 61: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\FloatingPanel\FloatingPanelManager.ts` (newBreakpoint, 358 lines)
- `src\components\security\HeatmapVisualizer.tsx` (DAYS, 269 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 62: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\FloatingPanel\FloatingPanelManager.tsx` (FloatingPanelManager, 143 lines)
- `src\components\ide\FloatingPanel\hooks\usePanelPersistence.ts` (usePanelPersistence, 163 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 63: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\FloatingPanel\hooks\useBreakpoint.ts` (useBreakpoint, 145 lines)
- `src\components\ide\FloatingPanel\hooks\useReducedMotion.ts` (useReducedMotion, 115 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 64: 4 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\FloatingPanel\utils\screenReaderAnnouncements.ts` (DEFAULT_ANNOUNCEMENT_DURATION, 280 lines)
- `src\components\ide\KnowledgeSynthesizerPanel\types.ts` (types, 227 lines)
- `src\components\ide\NeuralMediaStudioPanel\types.ts` (types, 261 lines)
- `src\components\ide\predictionLearning.ts` (parsePredictionLearningSnapshot, 180 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 65: 3 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\generator\TemplateSelector.tsx` (TemplateSelector, 108 lines)
- `src\components\ide\NeuralMediaStudioPanel\GifGenerator.tsx` (GifGenerator, 341 lines)
- `src\components\ui\HighContrastToggle.tsx` (HIGH_CONTRAST_STORAGE_KEY, 96 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 66: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\RelevanceBasedPanelOrdering.tsx` (useRelevanceBasedOrdering, 391 lines)
- `src\components\sections\SmartQuiz.tsx` (QUIZ_MAX_TIME_SECONDS, 544 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 67: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\SettingsPanel.tsx` (SettingsPanel, 188 lines)
- `src\components\landings\VerticalLandingTemplate.tsx` (VerticalLandingTemplate, 227 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 68: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\TerminalCommandPrediction.tsx` (useTerminalCommandPrediction, 290 lines)
- `src\components\marketplace\CollectionGrid.tsx` (CollectionGrid, 336 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 69: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\terminalSessions.ts` (IDE_TERMINAL_SCROLLBACK_LIMIT, 51 lines)
- `src\components\ui\card.tsx` (CARD_BASE_CLASS, 59 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 70: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\useFeedbackLoop.ts` (calculateFeedbackStats, 344 lines)
- `src\components\ide\usePatternDetection.ts` (usePatternDetection, 382 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 71: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ide\useMetaLearningEngine.ts` (useMetaLearningEngine, 266 lines)
- `src\components\ide\useUserStyleLearning.ts` (useUserStyleLearning, 342 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 72: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\interactive\WheelPhysics.tsx` (WheelPhysics, 92 lines)
- `src\components\ui\StateTransition.tsx` (FadeIn, 76 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 73: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\mobile\BottomNav.tsx` (navItems, 66 lines)
- `src\components\molecules\DataMetric.tsx` (DataMetric, 57 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 74: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\sections\FAQ.tsx` (FAQ, 196 lines)
- `src\components\swarm-intelligence\ApprovalQueuePanel.tsx` (ApprovalQueuePanel, 130 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 75: 2 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ServiceWorkerRegistration.tsx` (ServiceWorkerRegistration, 70 lines)
- `src\components\theme-provider.tsx` (ThemeProvider, 39 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization

### Group 76: 6 similar components

**Action**: Extract common logic/structure

**Files**:

- `src\components\ui\badge.tsx` (badgeVariants, 33 lines)
- `src\components\ui\input.tsx` (INPUT_BASE_CLASS, 22 lines)
- `src\components\ui\label.tsx` (labelVariants, 20 lines)
- `src\components\ui\progress.tsx` (Progress, 26 lines)
- `src\components\ui\textarea.tsx` (Textarea, 22 lines)
- `src\components\web3\Web3ConditionalProvider.tsx` (DynamicWeb3Providers, 34 lines)

**Steps**:

1. Identify common props and logic
2. Create base component in `src/components/shared/`
3. Refactor each to use base component with variations
4. Add props for customization
