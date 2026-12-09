# Inventario de strings en inglés visibles — landing-next

> Generado 2026-12-08T21:49:57.857Z por `scripts/audit-english-strings.mjs`.
> Heurística: >=2 palabras del diccionario inglés por string.
> **NO es exacto** — hay falsos positivos (nombres propios, siglas,
> términos técnicos). Sirve para priorizar la purga; la meta es 0
> strings visibles en inglés. Regla: `.agents/rules/espanol-unico.md`.

## Resumen

- Archivos con strings sospechosos: **575**
- Strings sospechosos: **3131**

## Por archivo (ordenado por cantidad)

| #   | Archivo                                                                                   | Strings | Hits |
| --- | ----------------------------------------------------------------------------------------- | ------- | ---- |
| 1   | `landing-next/src/data/i18n.ts`                                                           | 128     | 461  |
| 2   | `landing-next/src/components/ide/IDEDashboard.tsx`                                        | 44      | 100  |
| 3   | `landing-next/src/app/dashboard/nft/page.tsx`                                             | 32      | 75   |
| 4   | `landing-next/src/app/developers/CarbonApiDocs.tsx`                                       | 32      | 86   |
| 5   | `landing-next/src/types/sector-shared.ts`                                                 | 32      | 75   |
| 6   | `landing-next/src/app/developers/MediaForgeDocs.tsx`                                      | 29      | 90   |
| 7   | `landing-next/src/components/dashboard/UnifiedMonitoringDashboard.tsx`                    | 29      | 65   |
| 8   | `landing-next/src/app/privacy-updated/page.tsx`                                           | 28      | 84   |
| 9   | `landing-next/src/app/contact/page.tsx`                                                   | 26      | 58   |
| 10  | `landing-next/src/components/ide/BiologicalHealingPanel/index.tsx`                        | 24      | 49   |
| 11  | `landing-next/src/app/onboarding/enterprise/page.tsx`                                     | 23      | 52   |
| 12  | `landing-next/src/components/identity/components/AdvancedArchitectureSuite.tsx`           | 23      | 59   |
| 13  | `landing-next/src/app/factcheck/FactCheckLanding.tsx`                                     | 22      | 53   |
| 14  | `landing-next/src/components/dashboard/carbon/OrgEmissionsPanel.tsx`                      | 22      | 52   |
| 15  | `landing-next/src/components/ide/casino/CasinoPanel.tsx`                                  | 22      | 46   |
| 16  | `landing-next/src/components/ide/DisruptiveAppGenerator.tsx`                              | 22      | 54   |
| 17  | `landing-next/src/app/admin/internal/org-admin/page.tsx`                                  | 21      | 51   |
| 18  | `landing-next/src/app/onboarding/school/page.tsx`                                         | 21      | 51   |
| 19  | `landing-next/src/components/energy/EnergyExperimentalLabPanel.tsx`                       | 21      | 47   |
| 20  | `landing-next/src/components/dashboard/dashboard/ESGDashboard.tsx`                        | 20      | 44   |
| 21  | `landing-next/src/components/ide/PredictionsPanel.tsx`                                    | 20      | 43   |
| 22  | `landing-next/src/components/ide/KnowledgeSynthesizerPanel/index.tsx`                     | 19      | 41   |
| 23  | `landing-next/src/app/admin/internal/automation/page.tsx`                                 | 18      | 42   |
| 24  | `landing-next/src/app/terms-updated/page.tsx`                                             | 18      | 46   |
| 25  | `landing-next/src/components/real-estate/RealEstateHubDashboard.tsx`                      | 18      | 43   |
| 26  | `landing-next/src/contexts/i18n-store.ts`                                                 | 18      | 64   |
| 27  | `landing-next/src/components/video/ScheduledVideoUploader.tsx`                            | 17      | 43   |
| 28  | `landing-next/src/app/onboarding/government/page.tsx`                                     | 16      | 33   |
| 29  | `landing-next/src/app/signup/page.tsx`                                                    | 16      | 39   |
| 30  | `landing-next/src/app/tv/page.tsx`                                                        | 16      | 38   |
| 31  | `landing-next/src/components/energy/EnergyEacsFleetPanel.tsx`                             | 16      | 43   |
| 32  | `landing-next/src/lib/verticalSuites.ts`                                                  | 16      | 34   |
| 33  | `landing-next/src/components/dashboard/CompassPanel.tsx`                                  | 15      | 40   |
| 34  | `landing-next/src/components/dashboard/dashboard/EnterpriseDashboard.tsx`                 | 15      | 31   |
| 35  | `landing-next/src/lib/app-generator-taxonomy.ts`                                          | 15      | 31   |
| 36  | `landing-next/src/lib/design-system-v2.ts`                                                | 15      | 30   |
| 37  | `landing-next/src/lib/service-worker.test.ts`                                             | 15      | 42   |
| 38  | `landing-next/src/app/dashboard/casino/page.tsx`                                          | 14      | 30   |
| 39  | `landing-next/src/app/lab/page.tsx`                                                       | 14      | 39   |
| 40  | `landing-next/src/app/onboarding/healthcare/page.tsx`                                     | 14      | 28   |
| 41  | `landing-next/src/app/onboarding/office/page.tsx`                                         | 14      | 28   |
| 42  | `landing-next/src/app/tasacion/TasacionLanding.tsx`                                       | 14      | 36   |
| 43  | `landing-next/src/components/agent/AgentWorkspace.tsx`                                    | 14      | 30   |
| 44  | `landing-next/src/components/marketplace/MarketplaceBrowser.tsx`                          | 14      | 40   |
| 45  | `landing-next/src/app/admin/internal/devices/[id]/page.tsx`                               | 13      | 30   |
| 46  | `landing-next/src/app/admin/internal/metrics/page.tsx`                                    | 13      | 34   |
| 47  | `landing-next/src/app/onboarding/casino/page.tsx`                                         | 13      | 26   |
| 48  | `landing-next/src/app/onboarding/family/page.tsx`                                         | 13      | 30   |
| 49  | `landing-next/src/components/agent/ChatBuildPanel.tsx`                                    | 13      | 28   |
| 50  | `landing-next/src/components/agro/AgroHubDashboard.tsx`                                   | 13      | 30   |
| 51  | `landing-next/src/components/agro/AgroYieldPanel.tsx`                                     | 13      | 32   |
| 52  | `landing-next/src/components/dashboard/dashboard/ChildProfileManager.tsx`                 | 13      | 29   |
| 53  | `landing-next/src/components/ide/FullStackPanel.tsx`                                      | 13      | 30   |
| 54  | `landing-next/src/components/payment/GlobalUniversalCheckoutModal.tsx`                    | 13      | 29   |
| 55  | `landing-next/src/hooks/useOrganization.test.ts`                                          | 13      | 27   |
| 56  | `landing-next/src/app/admin/internal/asset-tracker/AssetTrackerClient.tsx`                | 12      | 29   |
| 57  | `landing-next/src/app/admin/internal/guardian/page.tsx`                                   | 12      | 25   |
| 58  | `landing-next/src/app/carbon/CarbonLanding.tsx`                                           | 12      | 36   |
| 59  | `landing-next/src/app/checkout/CheckoutContent.tsx`                                       | 12      | 26   |
| 60  | `landing-next/src/app/onboarding/retail/page.tsx`                                         | 12      | 24   |
| 61  | `landing-next/src/components/manufacturing/ManufacturingHubDashboard.tsx`                 | 12      | 26   |
| 62  | `landing-next/src/components/marketplace/PurchaseModal.tsx`                               | 12      | 35   |
| 63  | `landing-next/src/components/nonprofit/NonprofitDashboard.tsx`                            | 12      | 27   |
| 64  | `landing-next/src/components/privacy/PrivacyCenter.tsx`                                   | 12      | 30   |
| 65  | `landing-next/src/components/video/NeuralStudioSovereign.tsx`                             | 12      | 29   |
| 66  | `landing-next/src/lib/design-constants.test.ts`                                           | 12      | 27   |
| 67  | `landing-next/src/app/carbon/page.tsx`                                                    | 11      | 26   |
| 68  | `landing-next/src/app/dashboard/family/children/page.tsx`                                 | 11      | 29   |
| 69  | `landing-next/src/app/dashboard/page.tsx`                                                 | 11      | 28   |
| 70  | `landing-next/src/components/agent/ByeButAgentConsole.tsx`                                | 11      | 25   |
| 71  | `landing-next/src/components/agro/AgroUruguayPanel.tsx`                                   | 11      | 24   |
| 72  | `landing-next/src/components/energy/EnergyHubDashboard.tsx`                               | 11      | 23   |
| 73  | `landing-next/src/components/ide/NeuralMediaStudioPanel/TimelineMultiTrack.tsx`           | 11      | 31   |
| 74  | `landing-next/src/components/ide/QuantumSwarmPanel/index.tsx`                             | 11      | 22   |
| 75  | `landing-next/src/app/admin/internal/ui-optimization/page.tsx`                            | 10      | 24   |
| 76  | `landing-next/src/app/dashboard/family/community/page.tsx`                                | 10      | 22   |
| 77  | `landing-next/src/app/dashboard/wallet/page.tsx`                                          | 10      | 24   |
| 78  | `landing-next/src/app/energy-discovery/page.tsx`                                          | 10      | 28   |
| 79  | `landing-next/src/app/video-studio/page.tsx`                                              | 10      | 26   |
| 80  | `landing-next/src/components/admin/OverviewModule.tsx`                                    | 10      | 27   |
| 81  | `landing-next/src/components/carbon/CarbonCredentialsPanel.tsx`                           | 10      | 20   |
| 82  | `landing-next/src/components/dashboard/dashboard/AnalyticsReports.tsx`                    | 10      | 23   |
| 83  | `landing-next/src/components/dashboard/dashboard/GamificationPanel.tsx`                   | 10      | 25   |
| 84  | `landing-next/src/components/ide/AppGeneratorPanel.tsx`                                   | 10      | 27   |
| 85  | `landing-next/src/components/ide/StudioPanel.tsx`                                         | 10      | 20   |
| 86  | `landing-next/src/components/ide/TechnicalDebtPanel.tsx`                                  | 10      | 26   |
| 87  | `landing-next/src/components/identity/components/ZkVaultPlayground.tsx`                   | 10      | 23   |
| 88  | `landing-next/src/components/innovation/InnovationHub.tsx`                                | 10      | 25   |
| 89  | `landing-next/src/components/video/VideoComposerAdvanced.tsx`                             | 10      | 20   |
| 90  | `landing-next/src/hooks/useOrganization.ts`                                               | 10      | 29   |
| 91  | `landing-next/src/lib/mfa/service.ts`                                                     | 10      | 27   |
| 92  | `landing-next/src/lib/rust-sidecar-api.ts`                                                | 10      | 22   |
| 93  | `landing-next/src/app/api/download/agent/windows/route.ts`                                | 9       | 20   |
| 94  | `landing-next/src/app/dashboard/family/challenges/page.tsx`                               | 9       | 19   |
| 95  | `landing-next/src/app/developers/page.tsx`                                                | 9       | 30   |
| 96  | `landing-next/src/app/energy/EnergyLanding.tsx`                                           | 9       | 22   |
| 97  | `landing-next/src/app/pricing/page.tsx`                                                   | 9       | 22   |
| 98  | `landing-next/src/components/admin/PaymentsModule.tsx`                                    | 9       | 19   |
| 99  | `landing-next/src/components/carbon/CarbonHubDashboard.tsx`                               | 9       | 22   |
| 100 | `landing-next/src/components/carbon/CarbonProductsPanel.tsx`                              | 9       | 21   |
| 101 | `landing-next/src/components/dashboard/carbon/RecommendationsSection.tsx`                 | 9       | 21   |
| 102 | `landing-next/src/components/dashboard/dashboard/DeviceRulesManager.tsx`                  | 9       | 19   |
| 103 | `landing-next/src/components/dashboard/dashboard/SmartTvControlPanel.tsx`                 | 9       | 21   |
| 104 | `landing-next/src/components/dashboard/SystemPulsePanel.tsx`                              | 9       | 21   |
| 105 | `landing-next/src/components/ide/BiologicalHealingPanel/PoliciesPanel.tsx`                | 9       | 19   |
| 106 | `landing-next/src/components/ide/DRPStatusPanel.tsx`                                      | 9       | 19   |
| 107 | `landing-next/src/components/interactive/UnfoldingHeader.tsx`                             | 9       | 24   |
| 108 | `landing-next/src/components/sections/ProblemDark.tsx`                                    | 9       | 21   |
| 109 | `landing-next/src/lib/cache/bicc-cache-handler.test.ts`                                   | 9       | 22   |
| 110 | `landing-next/src/lib/seo.ts`                                                             | 9       | 42   |
| 111 | `landing-next/src/app/admin/internal/incidents/IncidentDashboard.tsx`                     | 8       | 18   |
| 112 | `landing-next/src/app/admin/internal/marketing/page.tsx`                                  | 8       | 21   |
| 113 | `landing-next/src/app/blog/[slug]/page.tsx`                                               | 8       | 18   |
| 114 | `landing-next/src/app/checkout/success/page.tsx`                                          | 8       | 18   |
| 115 | `landing-next/src/app/dashboard/billing/BillingContent.tsx`                               | 8       | 16   |
| 116 | `landing-next/src/app/dashboard/esg/page.tsx`                                             | 8       | 18   |
| 117 | `landing-next/src/app/qr/[slug]/page.tsx`                                                 | 8       | 21   |
| 118 | `landing-next/src/components/avatar3d/avatarLocalBrain.ts`                                | 8       | 21   |
| 119 | `landing-next/src/components/dashboard/carbon/CarbonEnterpriseDashboard.tsx`              | 8       | 20   |
| 120 | `landing-next/src/components/dashboard/dashboard/CO2TrackingPanel.tsx`                    | 8       | 16   |
| 121 | `landing-next/src/components/fintech/FintechHubDashboard.tsx`                             | 8       | 17   |
| 122 | `landing-next/src/components/ide/ElectroGravitationalTopology3D.tsx`                      | 8       | 17   |
| 123 | `landing-next/src/components/ide/SettingsPanel.tsx`                                       | 8       | 22   |
| 124 | `landing-next/src/components/ide/TechRadarPanel.tsx`                                      | 8       | 18   |
| 125 | `landing-next/src/components/identity/components/VerificationSection.tsx`                 | 8       | 19   |
| 126 | `landing-next/src/components/sections/HeroInnovation.tsx`                                 | 8       | 20   |
| 127 | `landing-next/src/components/service/ServiceDashboard.tsx`                                | 8       | 19   |
| 128 | `landing-next/src/hooks/useRealtime.test.ts`                                              | 8       | 21   |
| 129 | `landing-next/src/app/about/page.tsx`                                                     | 7       | 15   |
| 130 | `landing-next/src/app/admin/internal/predictions/page.tsx`                                | 7       | 17   |
| 131 | `landing-next/src/app/admin/internal/predictions/validation/page.tsx`                     | 7       | 17   |
| 132 | `landing-next/src/app/admin/internal/valuation/ValuationDashboard.tsx`                    | 7       | 15   |
| 133 | `landing-next/src/app/admin/page.tsx`                                                     | 7       | 15   |
| 134 | `landing-next/src/app/api/referrals/route.ts`                                             | 7       | 22   |
| 135 | `landing-next/src/app/checkout/failure/page.tsx`                                          | 7       | 15   |
| 136 | `landing-next/src/app/dashboard/casino/marketplace/page.tsx`                              | 7       | 19   |
| 137 | `landing-next/src/app/dashboard/esg-certificates/page.tsx`                                | 7       | 15   |
| 138 | `landing-next/src/app/dashboard/family/page.tsx`                                          | 7       | 19   |
| 139 | `landing-next/src/app/dashboard/referrals/page.tsx`                                       | 7       | 16   |
| 140 | `landing-next/src/app/dashboard/tv-fleet/page.tsx`                                        | 7       | 18   |
| 141 | `landing-next/src/app/dashboard/zkp/page.tsx`                                             | 7       | 15   |
| 142 | `landing-next/src/app/failure/page.tsx`                                                   | 7       | 16   |
| 143 | `landing-next/src/app/families/page.tsx`                                                  | 7       | 20   |
| 144 | `landing-next/src/app/for-business/page.tsx`                                              | 7       | 17   |
| 145 | `landing-next/src/app/mobile/page.tsx`                                                    | 7       | 14   |
| 146 | `landing-next/src/app/pending/page.tsx`                                                   | 7       | 16   |
| 147 | `landing-next/src/app/schools/page.tsx`                                                   | 7       | 18   |
| 148 | `landing-next/src/components/auth/authentication-form.tsx`                                | 7       | 15   |
| 149 | `landing-next/src/components/dashboard/dashboard/ByeButEcosystemGateway.tsx`              | 7       | 17   |
| 150 | `landing-next/src/components/dashboard/dashboard/PermissionRequestSystem.tsx`             | 7       | 17   |
| 151 | `landing-next/src/components/ide/EnergyDiscoveryLabPanel/index.tsx`                       | 7       | 15   |
| 152 | `landing-next/src/components/ide/generator/GeneratorForm.tsx`                             | 7       | 17   |
| 153 | `landing-next/src/components/ide/IDEDesignSystem.tsx`                                     | 7       | 16   |
| 154 | `landing-next/src/components/kyc/SOWSOFUpload.tsx`                                        | 7       | 16   |
| 155 | `landing-next/src/components/marketplace/RarityBreakdown.tsx`                             | 7       | 18   |
| 156 | `landing-next/src/components/sections/BlogListContainer.tsx`                              | 7       | 16   |
| 157 | `landing-next/src/components/swarm-intelligence/RecentAgentRuns.tsx`                      | 7       | 15   |
| 158 | `landing-next/src/components/video/ImageGenerator.tsx`                                    | 7       | 21   |
| 159 | `landing-next/src/lib/cache/bicc-webpack-artifact-plugin.test.ts`                         | 7       | 17   |
| 160 | `landing-next/src/app/admin/internal/ai/page.tsx`                                         | 6       | 14   |
| 161 | `landing-next/src/app/admin/internal/component-library/page.tsx`                          | 6       | 16   |
| 162 | `landing-next/src/app/admin/internal/predictions/components/DomainMetricsCard.tsx`        | 6       | 12   |
| 163 | `landing-next/src/app/api/checkout/route.ts`                                              | 6       | 12   |
| 164 | `landing-next/src/app/blog/page.tsx`                                                      | 6       | 12   |
| 165 | `landing-next/src/app/components-showcase/page.tsx`                                       | 6       | 16   |
| 166 | `landing-next/src/app/dashboard/marketplace/page.tsx`                                     | 6       | 15   |
| 167 | `landing-next/src/app/partners/page.tsx`                                                  | 6       | 13   |
| 168 | `landing-next/src/app/roi/RoiSimulator.tsx`                                               | 6       | 17   |
| 169 | `landing-next/src/app/security/page.tsx`                                                  | 6       | 12   |
| 170 | `landing-next/src/components/avatar3d/avatarForge.test.ts`                                | 6       | 15   |
| 171 | `landing-next/src/components/dashboard/CommandHub.tsx`                                    | 6       | 15   |
| 172 | `landing-next/src/components/dashboard/dashboard/FamilyChatSystem.tsx`                    | 6       | 14   |
| 173 | `landing-next/src/components/dashboard/DashboardShell.tsx`                                | 6       | 15   |
| 174 | `landing-next/src/components/energy/EnergyAssetsPanel.tsx`                                | 6       | 15   |
| 175 | `landing-next/src/components/games/GamesLandingClient.tsx`                                | 6       | 14   |
| 176 | `landing-next/src/components/ide/NeuralMediaStudioPanel/MotionBrush.tsx`                  | 6       | 13   |
| 177 | `landing-next/src/components/identity/components/IdentityPreview.tsx`                     | 6       | 13   |
| 178 | `landing-next/src/components/kyc/DocumentUpload.tsx`                                      | 6       | 13   |
| 179 | `landing-next/src/components/marketplace/NFTCard.tsx`                                     | 6       | 13   |
| 180 | `landing-next/src/components/payment/CardPaymentForm.tsx`                                 | 6       | 12   |
| 181 | `landing-next/src/components/sections/TrustBuilders.tsx`                                  | 6       | 14   |
| 182 | `landing-next/src/components/sports/SportsHubDashboard.tsx`                               | 6       | 15   |
| 183 | `landing-next/src/components/swarm-intelligence/SwarmMetricsOverview.tsx`                 | 6       | 15   |
| 184 | `landing-next/src/lib/referrals.test.ts`                                                  | 6       | 17   |
| 185 | `landing-next/src/lib/solana/byeTokenSpec.ts`                                             | 6       | 14   |
| 186 | `landing-next/src/test/family-integrity.test.ts`                                          | 6       | 22   |
| 187 | `landing-next/src/app/admin/internal/debt-technical/page.tsx`                             | 5       | 13   |
| 188 | `landing-next/src/app/admin/internal/kyc/KYCContent.tsx`                                  | 5       | 11   |
| 189 | `landing-next/src/app/api/auth/login/route.ts`                                            | 5       | 14   |
| 190 | `landing-next/src/app/api/payments/family-subscription-with-card/route.ts`                | 5       | 20   |
| 191 | `landing-next/src/app/beds/onepager/page.tsx`                                             | 5       | 11   |
| 192 | `landing-next/src/app/code-clone-army/page.tsx`                                           | 5       | 12   |
| 193 | `landing-next/src/app/community/page.tsx`                                                 | 5       | 10   |
| 194 | `landing-next/src/app/dashboard/carbon/consumer/page.tsx`                                 | 5       | 10   |
| 195 | `landing-next/src/app/dashboard/school/page.tsx`                                          | 5       | 14   |
| 196 | `landing-next/src/app/dashboard/school/students/page.tsx`                                 | 5       | 10   |
| 197 | `landing-next/src/app/ide/landing-preview/[sessionId]/page.tsx`                           | 5       | 12   |
| 198 | `landing-next/src/app/manifest.ts`                                                        | 5       | 14   |
| 199 | `landing-next/src/app/roadmap/page.tsx`                                                   | 5       | 10   |
| 200 | `landing-next/src/app/tasacion/page.tsx`                                                  | 5       | 15   |
| 201 | `landing-next/src/app/verify/agro/[org]/[lot]/page.tsx`                                   | 5       | 10   |
| 202 | `landing-next/src/components/blog/PredictedRecommendations.tsx`                           | 5       | 11   |
| 203 | `landing-next/src/components/dashboard/dashboard/AIInsightsPanel.tsx`                     | 5       | 12   |
| 204 | `landing-next/src/components/dashboard/dashboard/FamilyCalendarManager.tsx`               | 5       | 11   |
| 205 | `landing-next/src/components/dashboard/dashboard/NftSummaryPanel.tsx`                     | 5       | 12   |
| 206 | `landing-next/src/components/dashboard/marketplace/TasadorPanel.tsx`                      | 5       | 13   |
| 207 | `landing-next/src/components/ide/BiologicalHealingPanel/PredictionPanel.tsx`              | 5       | 10   |
| 208 | `landing-next/src/components/ide/casino/RouletteTable.tsx`                                | 5       | 11   |
| 209 | `landing-next/src/components/ide/KnowledgeSynthesizerPanel/CostTracker.tsx`               | 5       | 11   |
| 210 | `landing-next/src/components/ide/LocalRustPanel.tsx`                                      | 5       | 10   |
| 211 | `landing-next/src/components/ide/MultiversePanel.tsx`                                     | 5       | 10   |
| 212 | `landing-next/src/components/ide/NeuralMediaStudioPanel/TimelineTab.tsx`                  | 5       | 13   |
| 213 | `landing-next/src/components/kyc/SelfieCapture.tsx`                                       | 5       | 10   |
| 214 | `landing-next/src/config/landings/casino-config.ts`                                       | 5       | 12   |
| 215 | `landing-next/src/contexts/auth-store.integration.test.ts`                                | 5       | 11   |
| 216 | `landing-next/src/contexts/auth-store.test.ts`                                            | 5       | 13   |
| 217 | `landing-next/src/contexts/AuthContext.tsx`                                               | 5       | 11   |
| 218 | `landing-next/src/hooks/useGamification.ts`                                               | 5       | 13   |
| 219 | `landing-next/src/hooks/useWebSocket.ts`                                                  | 5       | 13   |
| 220 | `landing-next/src/app/admin/internal/org-admin/create/page.tsx`                           | 4       | 9    |
| 221 | `landing-next/src/app/admin/internal/page.tsx`                                            | 4       | 10   |
| 222 | `landing-next/src/app/api/auth/mfa/challenge/route.ts`                                    | 4       | 8    |
| 223 | `landing-next/src/app/beds/badge/BadgeIssuer.tsx`                                         | 4       | 9    |
| 224 | `landing-next/src/app/brand/page.tsx`                                                     | 4       | 9    |
| 225 | `landing-next/src/app/dashboard/enterprise/departments/page.tsx`                          | 4       | 12   |
| 226 | `landing-next/src/app/dashboard/identity/page.tsx`                                        | 4       | 8    |
| 227 | `landing-next/src/app/dashboard/school/classrooms/page.tsx`                               | 4       | 9    |
| 228 | `landing-next/src/app/enterprise/page.tsx`                                                | 4       | 11   |
| 229 | `landing-next/src/app/games/page.tsx`                                                     | 4       | 10   |
| 230 | `landing-next/src/app/LandingPageClient.tsx`                                              | 4       | 8    |
| 231 | `landing-next/src/app/resources/page.tsx`                                                 | 4       | 10   |
| 232 | `landing-next/src/app/tech-startups/page.tsx`                                             | 4       | 9    |
| 233 | `landing-next/src/components/admin/FinanceModule.tsx`                                     | 4       | 10   |
| 234 | `landing-next/src/components/admin/ReportsModule.tsx`                                     | 4       | 9    |
| 235 | `landing-next/src/components/admin/RetentionModule.tsx`                                   | 4       | 11   |
| 236 | `landing-next/src/components/agent/AgentTasksPanel.tsx`                                   | 4       | 9    |
| 237 | `landing-next/src/components/auth/auth-modal.tsx`                                         | 4       | 9    |
| 238 | `landing-next/src/components/carbon/CarbonMarketplacePanel.tsx`                           | 4       | 8    |
| 239 | `landing-next/src/components/dashboard/AntiBurnsRadarCard.tsx`                            | 4       | 9    |
| 240 | `landing-next/src/components/dashboard/dashboard/DataAnalyticsDashboard.tsx`              | 4       | 10   |
| 241 | `landing-next/src/components/dashboard/dashboard/DeviceEnrollmentWizard.tsx`              | 4       | 9    |
| 242 | `landing-next/src/components/dashboard/dashboard/FamilyAgreementsSystem.tsx`              | 4       | 9    |
| 243 | `landing-next/src/components/dashboard/InnovationHubPanel.tsx`                            | 4       | 9    |
| 244 | `landing-next/src/components/dashboard/VerticalItemsDashboard.tsx`                        | 4       | 9    |
| 245 | `landing-next/src/components/ide/ContinuousLearningPanel.tsx`                             | 4       | 9    |
| 246 | `landing-next/src/components/ide/IDEPredictorBar.tsx`                                     | 4       | 9    |
| 247 | `landing-next/src/components/ide/localRust.contract.test.ts`                              | 4       | 9    |
| 248 | `landing-next/src/components/ide/RepairApprovalsPanel.tsx`                                | 4       | 8    |
| 249 | `landing-next/src/components/ide/SelfPlayPanel.tsx`                                       | 4       | 8    |
| 250 | `landing-next/src/components/kyc/KYCFlow.tsx`                                             | 4       | 8    |
| 251 | `landing-next/src/components/landings/VerticalLandingTemplate.tsx`                        | 4       | 10   |
| 252 | `landing-next/src/components/marketplace/CollectionGrid.tsx`                              | 4       | 11   |
| 253 | `landing-next/src/components/OrgSelector.tsx`                                             | 4       | 10   |
| 254 | `landing-next/src/components/payment/PaymentStatusCard.tsx`                               | 4       | 8    |
| 255 | `landing-next/src/components/revenue/RevenueDashboard.tsx`                                | 4       | 9    |
| 256 | `landing-next/src/components/sections/FAQ.tsx`                                            | 4       | 12   |
| 257 | `landing-next/src/components/sections/PricingExplorer.tsx`                                | 4       | 9    |
| 258 | `landing-next/src/components/sections/SocialProofReal.tsx`                                | 4       | 10   |
| 259 | `landing-next/src/components/seo/StructuredData.tsx`                                      | 4       | 10   |
| 260 | `landing-next/src/components/video/SovereignTimelineAndMotionBrush.tsx`                   | 4       | 9    |
| 261 | `landing-next/src/components/video/VideoPlayer.tsx`                                       | 4       | 8    |
| 262 | `landing-next/src/hooks/useAgentTasks.ts`                                                 | 4       | 8    |
| 263 | `landing-next/src/hooks/useSwarmIntelligence.ts`                                          | 4       | 8    |
| 264 | `landing-next/src/lib/marketplace-client.ts`                                              | 4       | 12   |
| 265 | `landing-next/src/lib/metrics.test.ts`                                                    | 4       | 10   |
| 266 | `landing-next/src/lib/pricing-view.test.ts`                                               | 4       | 12   |
| 267 | `landing-next/src/app/admin/internal/settings/page.tsx`                                   | 3       | 7    |
| 268 | `landing-next/src/app/api/auth/mfa/challenge/sms/route.ts`                                | 3       | 6    |
| 269 | `landing-next/src/app/api/devices/route.ts`                                               | 3       | 6    |
| 270 | `landing-next/src/app/api/ide/file/route.test.ts`                                         | 3       | 8    |
| 271 | `landing-next/src/app/api/payments/family-subscription/route.ts`                          | 3       | 8    |
| 272 | `landing-next/src/app/api/v1/nft/marketplace/route.ts`                                    | 3       | 8    |
| 273 | `landing-next/src/app/api/v1/nft/my-miners.spec.ts`                                       | 3       | 9    |
| 274 | `landing-next/src/app/api/v1/nft/stats/route.ts`                                          | 3       | 6    |
| 275 | `landing-next/src/app/api/v1/settings/profile/route.ts`                                   | 3       | 8    |
| 276 | `landing-next/src/app/api/v1/settings/route.ts`                                           | 3       | 6    |
| 277 | `landing-next/src/app/beds/badge/badgeData.ts`                                            | 3       | 6    |
| 278 | `landing-next/src/app/coppa/page.tsx`                                                     | 3       | 7    |
| 279 | `landing-next/src/app/dashboard/carbon/activities/page.tsx`                               | 3       | 7    |
| 280 | `landing-next/src/app/dashboard/enterprise/page.tsx`                                      | 3       | 7    |
| 281 | `landing-next/src/app/dashboard/family/components/InactiveRewardsPanel.tsx`               | 3       | 6    |
| 282 | `landing-next/src/app/energy/page.tsx`                                                    | 3       | 6    |
| 283 | `landing-next/src/app/ide/preview/[sessionId]/page.tsx`                                   | 3       | 6    |
| 284 | `landing-next/src/app/resonance/page.tsx`                                                 | 3       | 6    |
| 285 | `landing-next/src/app/verify/[kind]/[ref]/page.tsx`                                       | 3       | 6    |
| 286 | `landing-next/src/components/admin/ExperimentsModule.tsx`                                 | 3       | 8    |
| 287 | `landing-next/src/components/admin/OperationsModule.tsx`                                  | 3       | 8    |
| 288 | `landing-next/src/components/agro/AgroAlertsPanel.tsx`                                    | 3       | 11   |
| 289 | `landing-next/src/components/auth/authentication-form.test.tsx`                           | 3       | 8    |
| 290 | `landing-next/src/components/avatar3d/DashboardAvatar.tsx`                                | 3       | 6    |
| 291 | `landing-next/src/components/dashboard/carbon/CarbonOverview.tsx`                         | 3       | 6    |
| 292 | `landing-next/src/components/dashboard/ClientVerticals.tsx`                               | 3       | 8    |
| 293 | `landing-next/src/components/dashboard/CommandPalette.tsx`                                | 3       | 6    |
| 294 | `landing-next/src/components/dashboard/CompassSummaryCard.tsx`                            | 3       | 6    |
| 295 | `landing-next/src/components/dashboard/dashboard/OrganizationSynchronyPanel.tsx`          | 3       | 6    |
| 296 | `landing-next/src/components/dashboard/dashboard/SpecialModesManager.tsx`                 | 3       | 7    |
| 297 | `landing-next/src/components/dashboard/OfficeMetricsPanel.tsx`                            | 3       | 9    |
| 298 | `landing-next/src/components/dashboard/SystemOpsPanels.tsx`                               | 3       | 6    |
| 299 | `landing-next/src/components/dashboard/VerticalSpecificsPanel.tsx`                        | 3       | 8    |
| 300 | `landing-next/src/components/dashboard/widgets/DeviceStatusWidget.tsx`                    | 3       | 6    |
| 301 | `landing-next/src/components/dashboard/widgets/ScreenTimeWidget.tsx`                      | 3       | 6    |
| 302 | `landing-next/src/components/ide/AutoDiscoveryPanel.tsx`                                  | 3       | 8    |
| 303 | `landing-next/src/components/ide/BiologicalHealingPanel/AuditLogTab.tsx`                  | 3       | 8    |
| 304 | `landing-next/src/components/ide/casino/MinesGame.tsx`                                    | 3       | 7    |
| 305 | `landing-next/src/components/ide/DRPSmokeTestPanel.tsx`                                   | 3       | 6    |
| 306 | `landing-next/src/components/ide/ideSearch.test.ts`                                       | 3       | 7    |
| 307 | `landing-next/src/components/ide/MetricsDashboard.tsx`                                    | 3       | 6    |
| 308 | `landing-next/src/components/ide/RelevanceBasedPanelOrdering.tsx`                         | 3       | 7    |
| 309 | `landing-next/src/components/ide/SemanticSidebar.tsx`                                     | 3       | 9    |
| 310 | `landing-next/src/components/ide/TerminalCommandPrediction.tsx`                           | 3       | 6    |
| 311 | `landing-next/src/components/ide/useFeedbackLoop.test.ts`                                 | 3       | 10   |
| 312 | `landing-next/src/components/ide/useFeedbackLoop.ts`                                      | 3       | 8    |
| 313 | `landing-next/src/components/ide/useUserStyleLearning.ts`                                 | 3       | 9    |
| 314 | `landing-next/src/components/landings/VerticalROICalculator.tsx`                          | 3       | 8    |
| 315 | `landing-next/src/components/logistics/LogisticsHubDashboard.tsx`                         | 3       | 8    |
| 316 | `landing-next/src/components/payment/InvoiceGenerator.tsx`                                | 3       | 6    |
| 317 | `landing-next/src/components/sections/FamilySchemeSection.tsx`                            | 3       | 7    |
| 318 | `landing-next/src/components/sections/FooterPremium.tsx`                                  | 3       | 7    |
| 319 | `landing-next/src/components/sections/PricingExplorer.test.tsx`                           | 3       | 7    |
| 320 | `landing-next/src/components/sections/VerticalPricingSection.tsx`                         | 3       | 7    |
| 321 | `landing-next/src/components/swarm-intelligence/ApprovalQueuePanel.tsx`                   | 3       | 7    |
| 322 | `landing-next/src/components/tasacion/ForecastPanel.tsx`                                  | 3       | 8    |
| 323 | `landing-next/src/components/verticals/TierBHubDashboard.tsx`                             | 3       | 8    |
| 324 | `landing-next/src/components/video/VideoSearch.tsx`                                       | 3       | 7    |
| 325 | `landing-next/src/contexts/auth-store.ts`                                                 | 3       | 8    |
| 326 | `landing-next/src/data/blogPosts.ts`                                                      | 3       | 6    |
| 327 | `landing-next/src/data/commercialExecution.ts`                                            | 3       | 8    |
| 328 | `landing-next/src/hooks/useLandingPredictor.ts`                                           | 3       | 6    |
| 329 | `landing-next/src/hooks/useRustAuth.test.ts`                                              | 3       | 11   |
| 330 | `landing-next/src/lib/agentRouter.ts`                                                     | 3       | 6    |
| 331 | `landing-next/src/lib/api.test.ts`                                                        | 3       | 11   |
| 332 | `landing-next/src/lib/api.ts`                                                             | 3       | 8    |
| 333 | `landing-next/src/lib/identity/client.ts`                                                 | 3       | 6    |
| 334 | `landing-next/src/lib/leadAttribution.test.ts`                                            | 3       | 12   |
| 335 | `landing-next/src/app/(auth)/layout.tsx`                                                  | 2       | 4    |
| 336 | `landing-next/src/app/admin/internal/devices/page.tsx`                                    | 2       | 4    |
| 337 | `landing-next/src/app/admin/internal/monitoring/page.tsx`                                 | 2       | 4    |
| 338 | `landing-next/src/app/admin/internal/swarm-intelligence/page.tsx`                         | 2       | 6    |
| 339 | `landing-next/src/app/api/auth/login/login-mfa.test.ts`                                   | 2       | 6    |
| 340 | `landing-next/src/app/api/auth/logout/route.ts`                                           | 2       | 4    |
| 341 | `landing-next/src/app/api/auth/oauth/complete/oauth-complete-mfa.test.ts`                 | 2       | 7    |
| 342 | `landing-next/src/app/api/auth/oauth/complete/route.ts`                                   | 2       | 6    |
| 343 | `landing-next/src/app/api/auth/session/session-handler.test.ts`                           | 2       | 7    |
| 344 | `landing-next/src/app/api/blog/rss/route.ts`                                              | 2       | 4    |
| 345 | `landing-next/src/app/api/checkout/route.test.ts`                                         | 2       | 6    |
| 346 | `landing-next/src/app/api/child-devices/route.ts`                                         | 2       | 6    |
| 347 | `landing-next/src/app/api/download/agent/windows/version/route.ts`                        | 2       | 7    |
| 348 | `landing-next/src/app/api/leads/route.ts`                                                 | 2       | 4    |
| 349 | `landing-next/src/app/api/payments/invoices/generate/route.ts`                            | 2       | 4    |
| 350 | `landing-next/src/app/api/payments/invoices/route.ts`                                     | 2       | 4    |
| 351 | `landing-next/src/app/api/screen-time/route.ts`                                           | 2       | 5    |
| 352 | `landing-next/src/app/api/v1/nft/mint/route.ts`                                           | 2       | 4    |
| 353 | `landing-next/src/app/api/v1/nft/my-miners/route.ts`                                      | 2       | 4    |
| 354 | `landing-next/src/app/api/v1/settings/password/route.ts`                                  | 2       | 4    |
| 355 | `landing-next/src/app/api/v1/solana/token-info/route.ts`                                  | 2       | 4    |
| 356 | `landing-next/src/app/auth/callback/page.tsx`                                             | 2       | 5    |
| 357 | `landing-next/src/app/code-clone-army/success/page.tsx`                                   | 2       | 5    |
| 358 | `landing-next/src/app/dashboard/enterprise/employees/page.tsx`                            | 2       | 5    |
| 359 | `landing-next/src/app/dashboard/esg/components/EsgStandardsBanner.tsx`                    | 2       | 6    |
| 360 | `landing-next/src/app/dashboard/esg/components/MerkleRootDisplay.tsx`                     | 2       | 6    |
| 361 | `landing-next/src/app/dashboard/esg/unified/page.tsx`                                     | 2       | 5    |
| 362 | `landing-next/src/app/dashboard/marketplace/nft/page.tsx`                                 | 2       | 12   |
| 363 | `landing-next/src/app/dashboard/pricing-intelligence/page.tsx`                            | 2       | 5    |
| 364 | `landing-next/src/app/healthcare/page.tsx`                                                | 2       | 4    |
| 365 | `landing-next/src/app/layout.tsx`                                                         | 2       | 4    |
| 366 | `landing-next/src/app/office/page.tsx`                                                    | 2       | 5    |
| 367 | `landing-next/src/app/offline/page.tsx`                                                   | 2       | 6    |
| 368 | `landing-next/src/app/retail/page.tsx`                                                    | 2       | 4    |
| 369 | `landing-next/src/app/status/page.tsx`                                                    | 2       | 4    |
| 370 | `landing-next/src/app/studio/gallery/page.tsx`                                            | 2       | 6    |
| 371 | `landing-next/src/components/admin/LandingContentModule.tsx`                              | 2       | 5    |
| 372 | `landing-next/src/components/admin/SubscriptionsModule.tsx`                               | 2       | 5    |
| 373 | `landing-next/src/components/atoms/Badge.tsx`                                             | 2       | 6    |
| 374 | `landing-next/src/components/atoms/Button.tsx`                                            | 2       | 4    |
| 375 | `landing-next/src/components/atoms/Card.test.tsx`                                         | 2       | 4    |
| 376 | `landing-next/src/components/atoms/Card.tsx`                                              | 2       | 6    |
| 377 | `landing-next/src/components/avatar3d/avatarMint.ts`                                      | 2       | 8    |
| 378 | `landing-next/src/components/dashboard/carbon/ActivityBreakdown.tsx`                      | 2       | 5    |
| 379 | `landing-next/src/components/dashboard/carbon/DeviceBreakdown.tsx`                        | 2       | 4    |
| 380 | `landing-next/src/components/dashboard/casino/CasinoFloor.tsx`                            | 2       | 6    |
| 381 | `landing-next/src/components/dashboard/dashboard/HabitsProgressVisual.tsx`                | 2       | 4    |
| 382 | `landing-next/src/components/dashboard/DevicesList.tsx`                                   | 2       | 4    |
| 383 | `landing-next/src/components/dashboard/InnovationFeedbackLoop.tsx`                        | 2       | 4    |
| 384 | `landing-next/src/components/dashboard/RecentActivityFeed.tsx`                            | 2       | 4    |
| 385 | `landing-next/src/components/dashboard/SystemAgentsPanel.tsx`                             | 2       | 5    |
| 386 | `landing-next/src/components/dashboard/WidgetGrid.tsx`                                    | 2       | 6    |
| 387 | `landing-next/src/components/dashboard/widgets/DeviceStatusWidget.test.tsx`               | 2       | 8    |
| 388 | `landing-next/src/components/dashboard/widgets/LoadingSkeleton.tsx`                       | 2       | 5    |
| 389 | `landing-next/src/components/dashboard/widgets/MetricCard.tsx`                            | 2       | 4    |
| 390 | `landing-next/src/components/dashboard/widgets/ScreenTimeWidget.test.tsx`                 | 2       | 8    |
| 391 | `landing-next/src/components/error-boundary.tsx`                                          | 2       | 5    |
| 392 | `landing-next/src/components/ide/BiologicalHealingPanel/AlertToast.tsx`                   | 2       | 6    |
| 393 | `landing-next/src/components/ide/BiologicalHealingPanel/HistoricalMetricsChart.tsx`       | 2       | 4    |
| 394 | `landing-next/src/components/ide/BiologicalHealingPanel/TrendingAnalysisPanel.tsx`        | 2       | 4    |
| 395 | `landing-next/src/components/ide/casino/CrashGame.tsx`                                    | 2       | 4    |
| 396 | `landing-next/src/components/ide/casino/gameFeel.ts`                                      | 2       | 4    |
| 397 | `landing-next/src/components/ide/editorTabs.test.ts`                                      | 2       | 5    |
| 398 | `landing-next/src/components/ide/EvolutionLedgerPanel.tsx`                                | 2       | 5    |
| 399 | `landing-next/src/components/ide/generator/GenerationProgress.tsx`                        | 2       | 4    |
| 400 | `landing-next/src/components/ide/KnowledgeSynthesizerPanel/KnowledgeGraph.tsx`            | 2       | 5    |
| 401 | `landing-next/src/components/ide/QuantumSpeculativePanel.tsx`                             | 2       | 4    |
| 402 | `landing-next/src/components/ide/SemanticSidebar.test.tsx`                                | 2       | 5    |
| 403 | `landing-next/src/components/ide/terminalSessions.test.ts`                                | 2       | 8    |
| 404 | `landing-next/src/components/ide/useMetaLearningEngine.ts`                                | 2       | 4    |
| 405 | `landing-next/src/components/ide/usePatternDetection.ts`                                  | 2       | 4    |
| 406 | `landing-next/src/components/ide/VoiceCommandRegistry.test.ts`                            | 2       | 7    |
| 407 | `landing-next/src/components/ide/workflowAnalytics.test.ts`                               | 2       | 7    |
| 408 | `landing-next/src/components/ide/WorkflowBuilderPanel.test.tsx`                           | 2       | 5    |
| 409 | `landing-next/src/components/ide/WorkflowExecution.tsx`                                   | 2       | 4    |
| 410 | `landing-next/src/components/identity/components/KeyManagementSection.tsx`                | 2       | 4    |
| 411 | `landing-next/src/components/identity/core/client.ts`                                     | 2       | 4    |
| 412 | `landing-next/src/components/kyc/TierSelector.tsx`                                        | 2       | 5    |
| 413 | `landing-next/src/components/molecules/PanelHeader.tsx`                                   | 2       | 6    |
| 414 | `landing-next/src/components/PWAInstallPrompt.tsx`                                        | 2       | 5    |
| 415 | `landing-next/src/components/sections/BenefitsPremium.tsx`                                | 2       | 5    |
| 416 | `landing-next/src/components/sections/HowItWorks.tsx`                                     | 2       | 5    |
| 417 | `landing-next/src/components/sections/LandingFAQ.tsx`                                     | 2       | 7    |
| 418 | `landing-next/src/components/sectors/SectorInnovationHub.tsx`                             | 2       | 5    |
| 419 | `landing-next/src/components/ServiceWorkerRegistration.tsx`                               | 2       | 5    |
| 420 | `landing-next/src/components/sports/SportsCard.tsx`                                       | 2       | 4    |
| 421 | `landing-next/src/components/swarm-intelligence/AgentMeshVisualizer.tsx`                  | 2       | 4    |
| 422 | `landing-next/src/components/swarm-intelligence/DecisionHistory.tsx`                      | 2       | 4    |
| 423 | `landing-next/src/components/swarm-intelligence/SwarmArchitectureDiagram.tsx`             | 2       | 5    |
| 424 | `landing-next/src/components/ui/select.tsx`                                               | 2       | 6    |
| 425 | `landing-next/src/components/video/OptimizedThumbnail.tsx`                                | 2       | 5    |
| 426 | `landing-next/src/components/web3/WalletConnectButton.tsx`                                | 2       | 6    |
| 427 | `landing-next/src/hooks/swarmCapacity.test.ts`                                            | 2       | 6    |
| 428 | `landing-next/src/hooks/useDashboardState.ts`                                             | 2       | 4    |
| 429 | `landing-next/src/lib/carbon-client.ts`                                                   | 2       | 4    |
| 430 | `landing-next/src/lib/crmIntegration.ts`                                                  | 2       | 5    |
| 431 | `landing-next/src/lib/local-ports.test.ts`                                                | 2       | 5    |
| 432 | `landing-next/src/lib/mfa/crypto.test.ts`                                                 | 2       | 4    |
| 433 | `landing-next/src/lib/pricing-view.ts`                                                    | 2       | 5    |
| 434 | `landing-next/src/lib/supabase.ts`                                                        | 2       | 13   |
| 435 | `landing-next/src/lib/voiceService.ts`                                                    | 2       | 5    |
| 436 | `landing-next/src/lib/zkp/schnorr.test.ts`                                                | 2       | 4    |
| 437 | `landing-next/src/types/index.ts`                                                         | 2       | 4    |
| 438 | `landing-next/src/app/admin/internal/agent-tasks/page.tsx`                                | 1       | 2    |
| 439 | `landing-next/src/app/admin/internal/kyc/page.tsx`                                        | 1       | 2    |
| 440 | `landing-next/src/app/admin/internal/predictions/components/PredictionMetricsGrid.tsx`    | 1       | 4    |
| 441 | `landing-next/src/app/admin/internal/subagent-executor/page.tsx`                          | 1       | 2    |
| 442 | `landing-next/src/app/admin/internal/swarm-intelligence/page.test.tsx`                    | 1       | 2    |
| 443 | `landing-next/src/app/admin/internal/system/page.tsx`                                     | 1       | 2    |
| 444 | `landing-next/src/app/api/auth/register/route.ts`                                         | 1       | 2    |
| 445 | `landing-next/src/app/api/download/agent/windows/route.test-docs.ts`                      | 1       | 2    |
| 446 | `landing-next/src/app/api/ide/upload/route.ts`                                            | 1       | 2    |
| 447 | `landing-next/src/app/api/orbita/weather/route.ts`                                        | 1       | 2    |
| 448 | `landing-next/src/app/api/payments/solana-pay/route.ts`                                   | 1       | 2    |
| 449 | `landing-next/src/app/api/payments/subscription/status/route.test.ts`                     | 1       | 3    |
| 450 | `landing-next/src/app/api/payments/subscription/status/subscription-status-proxy.test.ts` | 1       | 3    |
| 451 | `landing-next/src/app/api/v1/nft/claim-yield/route.ts`                                    | 1       | 3    |
| 452 | `landing-next/src/app/api/v1/nft/stats.spec.ts`                                           | 1       | 3    |
| 453 | `landing-next/src/app/api/v1/smart-tv/my-tvs/route.ts`                                    | 1       | 2    |
| 454 | `landing-next/src/app/api/v1/smart-tv/org/[orgId]/fleet/route.ts`                         | 1       | 2    |
| 455 | `landing-next/src/app/auth/page.tsx`                                                      | 1       | 2    |
| 456 | `landing-next/src/app/auth/reset-password/page.tsx`                                       | 1       | 3    |
| 457 | `landing-next/src/app/beds/badge/page.tsx`                                                | 1       | 2    |
| 458 | `landing-next/src/app/checkout/page.tsx`                                                  | 1       | 3    |
| 459 | `landing-next/src/app/code-clone-army/failure/page.tsx`                                   | 1       | 3    |
| 460 | `landing-next/src/app/code-clone-army/pending/page.tsx`                                   | 1       | 3    |
| 461 | `landing-next/src/app/dashboard/api/page.tsx`                                             | 1       | 4    |
| 462 | `landing-next/src/app/dashboard/billing/page.tsx`                                         | 1       | 2    |
| 463 | `landing-next/src/app/dashboard/carbon/page.tsx`                                          | 1       | 3    |
| 464 | `landing-next/src/app/dashboard/content/page.tsx`                                         | 1       | 3    |
| 465 | `landing-next/src/app/dashboard/data/page.tsx`                                            | 1       | 4    |
| 466 | `landing-next/src/app/dashboard/esg/components/AuditabilityInfo.tsx`                      | 1       | 2    |
| 467 | `landing-next/src/app/dashboard/esg/components/Co2TrendChart.tsx`                         | 1       | 2    |
| 468 | `landing-next/src/app/dashboard/esg/components/EsgCertificatesTable.tsx`                  | 1       | 2    |
| 469 | `landing-next/src/app/dashboard/esg/components/EsgMetricsGrid.tsx`                        | 1       | 4    |
| 470 | `landing-next/src/app/dashboard/esg/components/EsgRadarChart.tsx`                         | 1       | 2    |
| 471 | `landing-next/src/app/dashboard/esg/components/KeyAchievementsSection.tsx`                | 1       | 2    |
| 472 | `landing-next/src/app/dashboard/ide/layout.tsx`                                           | 1       | 2    |
| 473 | `landing-next/src/app/dashboard/layout.tsx`                                               | 1       | 2    |
| 474 | `landing-next/src/app/dashboard/marketing/page.tsx`                                       | 1       | 3    |
| 475 | `landing-next/src/app/dashboard/marketplace/collection/page.tsx`                          | 1       | 6    |
| 476 | `landing-next/src/app/dashboard/revenue/page.tsx`                                         | 1       | 2    |
| 477 | `landing-next/src/app/enroll/page.tsx`                                                    | 1       | 2    |
| 478 | `landing-next/src/app/games/casino/page.tsx`                                              | 1       | 3    |
| 479 | `landing-next/src/app/government/page.tsx`                                                | 1       | 2    |
| 480 | `landing-next/src/app/ide/layout.tsx`                                                     | 1       | 2    |
| 481 | `landing-next/src/app/offline/layout.tsx`                                                 | 1       | 4    |
| 482 | `landing-next/src/app/offline.tsx`                                                        | 1       | 3    |
| 483 | `landing-next/src/app/orbita/OrbitaExperience.tsx`                                        | 1       | 2    |
| 484 | `landing-next/src/app/press/page.tsx`                                                     | 1       | 2    |
| 485 | `landing-next/src/app/privacy/page.tsx`                                                   | 1       | 2    |
| 486 | `landing-next/src/app/privacy-center/page.tsx`                                            | 1       | 2    |
| 487 | `landing-next/src/app/resources/parenting-guide/page.tsx`                                 | 1       | 2    |
| 488 | `landing-next/src/app/success/page.tsx`                                                   | 1       | 3    |
| 489 | `landing-next/src/app/success/SuccessContent.tsx`                                         | 1       | 3    |
| 490 | `landing-next/src/app/web3-dev/page.tsx`                                                  | 1       | 2    |
| 491 | `landing-next/src/components/agent/ActionsPopover.tsx`                                    | 1       | 2    |
| 492 | `landing-next/src/components/agent/AgentActionCard.tsx`                                   | 1       | 2    |
| 493 | `landing-next/src/components/agent/CodeInspectionPanel.tsx`                               | 1       | 2    |
| 494 | `landing-next/src/components/agent/SecuritySentryBadge.tsx`                               | 1       | 2    |
| 495 | `landing-next/src/components/agro/AgroCard.tsx`                                           | 1       | 2    |
| 496 | `landing-next/src/components/atoms/Badge.test.tsx`                                        | 1       | 2    |
| 497 | `landing-next/src/components/atoms/Button.test.tsx`                                       | 1       | 2    |
| 498 | `landing-next/src/components/atoms/Input.tsx`                                             | 1       | 4    |
| 499 | `landing-next/src/components/auth/mfa-challenge-step.tsx`                                 | 1       | 2    |
| 500 | `landing-next/src/components/avatar3d/avatarChat.ts`                                      | 1       | 2    |
| 501 | `landing-next/src/components/avatar3d/avatarCodeState.ts`                                 | 1       | 2    |
| 502 | `landing-next/src/components/brand/brand/Logo.tsx`                                        | 1       | 2    |
| 503 | `landing-next/src/components/brand/QuantumHandAtomLogo.tsx`                               | 1       | 4    |
| 504 | `landing-next/src/components/concierge/ConciergeLayer.tsx`                                | 1       | 2    |
| 505 | `landing-next/src/components/dashboard/carbon/CarbonChart.tsx`                            | 1       | 3    |
| 506 | `landing-next/src/components/dashboard/dashboard/WellnessHeroPanel.tsx`                   | 1       | 3    |
| 507 | `landing-next/src/components/dashboard/SquarePanel.tsx`                                   | 1       | 2    |
| 508 | `landing-next/src/components/dashboard/SystemCodePanel.tsx`                               | 1       | 2    |
| 509 | `landing-next/src/components/dashboard/WidgetContainer.tsx`                               | 1       | 2    |
| 510 | `landing-next/src/components/dashboard/widgets/CarbonFootprintWidget.test.tsx`            | 1       | 3    |
| 511 | `landing-next/src/components/dashboard/widgets/CarbonFootprintWidget.tsx`                 | 1       | 2    |
| 512 | `landing-next/src/components/energy/EnergyCard.tsx`                                       | 1       | 2    |
| 513 | `landing-next/src/components/esg/ESGReportDocument.tsx`                                   | 1       | 2    |
| 514 | `landing-next/src/components/fintech/FintechCard.tsx`                                     | 1       | 2    |
| 515 | `landing-next/src/components/games/GameCard.tsx`                                          | 1       | 3    |
| 516 | `landing-next/src/components/games/gamesData.ts`                                          | 1       | 2    |
| 517 | `landing-next/src/components/ide/casino/BaccaratTable.tsx`                                | 1       | 2    |
| 518 | `landing-next/src/components/ide/casino/PlinkoGame.tsx`                                   | 1       | 2    |
| 519 | `landing-next/src/components/ide/ContinuousLearningPanel.test.tsx`                        | 1       | 2    |
| 520 | `landing-next/src/components/ide/generator/TemplateSelector.tsx`                          | 1       | 3    |
| 521 | `landing-next/src/components/ide/IDEResizeHandle.test.tsx`                                | 1       | 3    |
| 522 | `landing-next/src/components/ide/localRust.ts`                                            | 1       | 2    |
| 523 | `landing-next/src/components/ide/predictionLearning.test.ts`                              | 1       | 3    |
| 524 | `landing-next/src/components/ide/SettingsPanel.test.tsx`                                  | 1       | 5    |
| 525 | `landing-next/src/components/ide/sidebarWidth.test.ts`                                    | 1       | 2    |
| 526 | `landing-next/src/components/ide/SmartHoverDecorations.tsx`                               | 1       | 2    |
| 527 | `landing-next/src/components/ide/techRadar.e2e.test.ts`                                   | 1       | 2    |
| 528 | `landing-next/src/components/ide/useCodeAnalysisAgent.ts`                                 | 1       | 4    |
| 529 | `landing-next/src/components/ide/WorkflowBuilderPanel.tsx`                                | 1       | 2    |
| 530 | `landing-next/src/components/identity/context/IdentityContext.tsx`                        | 1       | 2    |
| 531 | `landing-next/src/components/identity/core/crypto/crypto.ts`                              | 1       | 3    |
| 532 | `landing-next/src/components/identity/core/did/parser.ts`                                 | 1       | 2    |
| 533 | `landing-next/src/components/landings/ArchitectureSection.tsx`                            | 1       | 2    |
| 534 | `landing-next/src/components/landings/VerticalPricingCards.tsx`                           | 1       | 2    |
| 535 | `landing-next/src/components/landings/VerticalTrustBenefits.tsx`                          | 1       | 2    |
| 536 | `landing-next/src/components/legal/LegalCard.tsx`                                         | 1       | 2    |
| 537 | `landing-next/src/components/legal/LegalTable.tsx`                                        | 1       | 2    |
| 538 | `landing-next/src/components/logistics/LogisticsDashboard.tsx`                            | 1       | 4    |
| 539 | `landing-next/src/components/marketing/AnnouncementSlot.tsx`                              | 1       | 3    |
| 540 | `landing-next/src/components/marketing/MarketingCard.tsx`                                 | 1       | 2    |
| 541 | `landing-next/src/components/real-estate/RealEstateDashboard.tsx`                         | 1       | 4    |
| 542 | `landing-next/src/components/sales/SalesCard.tsx`                                         | 1       | 2    |
| 543 | `landing-next/src/components/sections/PricingReal.tsx`                                    | 1       | 2    |
| 544 | `landing-next/src/components/sectors/CrossSectorNavigation.tsx`                           | 1       | 3    |
| 545 | `landing-next/src/components/swarm-intelligence/SmokeStatusCard.tsx`                      | 1       | 2    |
| 546 | `landing-next/src/components/ui/badge.tsx`                                                | 1       | 5    |
| 547 | `landing-next/src/components/ui/button.tsx`                                               | 1       | 2    |
| 548 | `landing-next/src/components/ui/dialog.tsx`                                               | 1       | 6    |
| 549 | `landing-next/src/components/ui/ScrollAnimatedSection.tsx`                                | 1       | 2    |
| 550 | `landing-next/src/components/ui/skeleton.tsx`                                             | 1       | 2    |
| 551 | `landing-next/src/components/ui/slider.tsx`                                               | 1       | 2    |
| 552 | `landing-next/src/components/ui/Spinner.tsx`                                              | 1       | 2    |
| 553 | `landing-next/src/components/ui/tabs.tsx`                                                 | 1       | 4    |
| 554 | `landing-next/src/components/ui/toaster.tsx`                                              | 1       | 3    |
| 555 | `landing-next/src/config/design-tokens.ts`                                                | 1       | 2    |
| 556 | `landing-next/src/config/landings/enterprise-config.ts`                                   | 1       | 2    |
| 557 | `landing-next/src/config/landings/family-config.ts`                                       | 1       | 2    |
| 558 | `landing-next/src/config/landings/government-config.ts`                                   | 1       | 3    |
| 559 | `landing-next/src/config/landings/healthcare-config.ts`                                   | 1       | 2    |
| 560 | `landing-next/src/config/landings/retail-config.ts`                                       | 1       | 3    |
| 561 | `landing-next/src/data/acquisitionSystem.ts`                                              | 1       | 2    |
| 562 | `landing-next/src/hooks/useBiologicalWebSocket.ts`                                        | 1       | 3    |
| 563 | `landing-next/src/hooks/useDeviceEnrollment.ts`                                           | 1       | 3    |
| 564 | `landing-next/src/hooks/useRustAuth.ts`                                                   | 1       | 4    |
| 565 | `landing-next/src/lib/casinoAudio.ts`                                                     | 1       | 2    |
| 566 | `landing-next/src/lib/chart-utils.tsx`                                                    | 1       | 2    |
| 567 | `landing-next/src/lib/design-constants.ts`                                                | 1       | 3    |
| 568 | `landing-next/src/lib/metrics.ts`                                                         | 1       | 4    |
| 569 | `landing-next/src/lib/mfa/challenge.test.ts`                                              | 1       | 2    |
| 570 | `landing-next/src/lib/mfa/challenge.ts`                                                   | 1       | 3    |
| 571 | `landing-next/src/lib/OrgContext.tsx`                                                     | 1       | 2    |
| 572 | `landing-next/src/lib/web3/eip712Signer.test.ts`                                          | 1       | 2    |
| 573 | `landing-next/src/lib/web3/wagmi.config.ts`                                               | 1       | 2    |
| 574 | `landing-next/src/proxy.ts`                                                               | 1       | 2    |
| 575 | `landing-next/src/test/manifest-routes.test.ts`                                           | 1       | 4    |

## Muestras por archivo

### `landing-next/src/data/i18n.ts` (128 strings)

- `panel, datos, control` → "Panel de bienestar digital para directivos, docentes y familias — todo en un mismo lugar, con los datos bajo tu control institucional."
- `datos, real` → "Comparte datos de uso real en el aula para crear alianzas con padres basadas en información objetiva."
- `real, locales, datos` → "Cumplimiento real con GDPR, LGPD, COPPA y leyes locales de protección de datos de menores."
- `datos, plan` → "Para redes de colegios o instituciones con requisitos de soberanía de datos (Plan Ceibal, Conectar Igualdad, etc.)."
- `home, office, real` → "La competencia ya ofrece home office. Necesitás un diferencial real: bienestar medible."
- `datos, esg` → "Paneles para gerentes, reportes para C-suite, datos agregados para ESG."
- `enterprise, dashboard` → "Enterprise & Gov Dashboard"
- `corporate, dashboard` → "Corporate Dashboard"

### `landing-next/src/components/ide/IDEDashboard.tsx` (44 strings)

- `system, health` → "Toggle System Health"
- `open, recent` → "Open Recent"
- `save, workspace` → "Save Workspace"
- `select, all` → "Select All"
- `open, agent` → "Open Agent Console"
- `error, workspace` → "Error al explorar workspace"
- `failed, agent, capabilities` → "[IDE] Failed to load agent capabilities:"
- `error, agent` → "Error devuelto por /agent/inspect"

### `landing-next/src/app/dashboard/nft/page.tsx` (32 strings)

- `error, loading, nft, data` → "Error loading NFT data:"
- `wallet, nft` → "Conectá tu wallet para mintear el NFT"
- `error, nft` → "Error de red al mintear el NFT"
- `wallet, nft` → "Conectá tu wallet para comprar el NFT"
- `carbon, nfts` → "La compra de Carbon NFTs aún no está disponible."
- `error, nft` → "Error de red al comprar el NFT"
- `items, between` → "max-w-7xl mx-auto mb-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-6"
- `blockchain, chain` → "Minería de CO₂ verificada mediante Proof of Disconnection (PoD) y bienestar digital. Blockchain on-chain próximamente."

### `landing-next/src/app/developers/CarbonApiDocs.tsx` (32 strings)

- `api, keys` → "POST /api-keys"
- `api, keys` → "POST /api-keys/rotate"
- `datos, api` → "El reporte agrega las emisiones brutas de la organización por scope y por categoría, con cobertura explícita: si un scope no tiene datos declarados, la API lo d"
- `api, key` → "1. Conseguí tu API key"
- `get, api, public` → "GET /api/v1/public/v1/ devuelve el catálogo JSON de endpoints disponibles: sirve para verificar conectividad y descubrir la superficie sin credenciales."
- `get, api, public, carbon, report, start` → "GET /api/v1/public/v1/carbon/report?period_start=...&period_end=... con header X-API-Key. Si omitís el período, devuelve los últimos 12 meses."
- `api, base, carbon, report, start` → "${API_BASE}/carbon/report?period_start=2026-01-01&period_end=2026-12-31"
- `api, key` → "X-API-Key: bb_tu_api_key"

### `landing-next/src/types/sector-shared.ts` (32 strings)

- `dashboard, enterprise` → "Dashboard Enterprise"
- `esg, automation, energy, savings` → "Burnout reduction + ESG automation + energy savings"
- `esg, reporting` → "ESG Reporting"
- `energy, savings` → "Energy Savings"
- `team, analytics` → "Team Analytics"
- `dashboard, schools` → "Dashboard Schools"
- `parent, engagement, esg, reporting` → "Wellbeing estudiantil + parent engagement + ESG reporting"
- `parent, engagement` → "Parent Engagement"

### `landing-next/src/app/developers/MediaForgeDocs.tsx` (29 strings)

- `image, real` → "POST /generate con type:"image" devuelve la imagen real en la misma respuesta (~7s típico). Motor BSRE (Sovereign Render) procedural — PNG/JPG bytes reales, no "
- `api, keys` → "API keys bb_* con quota mensual"
- `public, api, key, monthly, limit` → "Misma credencial que la Public API: X-API-Key org-scoped, quota mensual configurable por clave (monthly_request_limit) y metering atómico. 429 QUOTA_EXCEEDED co"
- `api, key, real` → "Límite por organización (1000 req/min) más un límite fino por API key en /generate (30 generaciones/min) porque cada render consume CPU real del motor de genera"
- `carbon, footprint, grid, real` → "Cada generación devuelve carbon_footprint_g y carbon_source. Ojo: es una ESTIMACIÓN por tiempo de CPU (65W × grid promedio), no una medición real de energía."
- `get, models, real` → "GET /models lista providers, tamaños y resoluciones que el motor soporta hoy, derivado de su contrato real — sin endpoints ficticios."
- `api, key` → "1. Conseguí tu API key"
- `dashboard, api, carbon, keys` → "Las claves bb_* se emiten por organización desde el dashboard o con POST /api/v1/carbon/org/:id/api-keys (owner/admin). Sirven tanto para la Carbon API como par"

### `landing-next/src/components/dashboard/UnifiedMonitoringDashboard.tsx` (29 strings)

- `base, datos` → "Base de Datos"
- `error, loading` → "Error loading metrics:"
- `system, health` → "System Health Critical"
- `more, are` → "One or more components are unhealthy"
- `system, health` → "System Health Critical"
- `more, are` → "One or more components are unhealthy"
- `some, data` → "Some data retention policies need attention"
- `some, data` → "Some data retention policies need attention"

### `landing-next/src/app/privacy-updated/page.tsx` (28 strings)

- `device, data` → "Device Usage Data:"
- `your, data` → "2. How We Use Your Data"
- `your, data, for, the` → "We use your data for the following purposes:"
- `and, our, services` → "Provide and improve our digital wellness services"
- `insights, and` → "Generate personalized insights and recommendations"
- `create, benchmarks, with, your` → "Create aggregated, anonymized benchmarks (with your explicit consent)"
- `our, and, models` → "Improve our algorithms and AI models"
- `with, legal` → "Comply with legal obligations"

### `landing-next/src/app/contact/page.tsx` (26 strings)

- `enterprise, school` → "Enterprise / School Prospect"
- `contact, submit, error` → "[Contact Form] Submit error after retries:"
- `public, screen` → "public-page min-h-screen bg-[#09090b] text-zinc-100 py-16 px-4 sm:px-6 lg:px-8"
- `from, items, between` → "mb-10 rounded-2xl bg-zinc-900 from-[#161B22] via-[#1C2530] to-[#161B22] border border-[#238636]/40 p-6 flex flex-col sm:flex-row items-center justify-between ga"
- `grid` → "grid grid-cols-1 lg:grid-cols-12 gap-8"
- `items, between` → "p-3.5 rounded-xl bg-amber-950/40 border border-amber-800/60 text-amber-200 text-xs flex items-center justify-between gap-3"
- `grid` → "grid grid-cols-1 sm:grid-cols-2 gap-4"
- `focus` → "w-full bg-[#09090b] border border-zinc-800 focus:border-[#10B981] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none transition-colors"

### `landing-next/src/components/ide/BiologicalHealingPanel/index.tsx` (24 strings)

- `health, data` → "No health data available"
- `energy, production` → "Energy Gradient (ATP Production)"
- `system, status` → "Immune System Status"
- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between mb-2"
- `grid` → "grid grid-cols-3 gap-2 text-xs"
- `items, start` → "bg-red-950/30 border border-red-800/60 rounded-lg p-4 flex items-start gap-3"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/app/onboarding/enterprise/page.tsx` (23 strings)

- `employee, access` → "Setup Employee Access"
- `organization, failed` → "[EnterpriseOnboarding] organization creation failed:"
- `organization, error` → "[EnterpriseOnboarding] organization creation error:"
- `screen, from` → "min-h-screen bg-zinc-900 from-indigo-50 to-purple-100 py-12 px-4"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 gap-4"
- `carbon, data` → "Carbon neutrality data"
- `energy, savings` → "Energy Savings"

### `landing-next/src/components/identity/components/AdvancedArchitectureSuite.tsx` (23 strings)

- `api, keys` → "2. Cero Riesgo de API Keys:"
- `grid, items, start` → "grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fadeIn"
- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between mb-3"
- `items, between` → "p-3 bg-zinc-950/80 border border-zinc-800 rounded-xl flex items-center justify-between"
- `items, between` → "pt-4 border-t border-zinc-800/80 flex items-center justify-between text-xs font-mono text-zinc-500"
- `grid, items, start` → "grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fadeIn"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/app/factcheck/FactCheckLanding.tsx` (22 strings)

- `get, api` → "Docs JSON en GET /api/v1/factcheck"
- `plan, free` → "Todo lo del plan Free"
- `plan, business` → "Todo lo del plan Business"
- `api, key` → "x-api-key: TU_API_KEY"
- `enterprise` → "mailto:enterprise@byebut.com?subject=FACtCHEC%20Enterprise"
- `public, screen` → "public-page antialiased bg-[#09090b] min-h-screen text-white"
- `grid` → "grid sm:grid-cols-2 lg:grid-cols-4 gap-6"
- `grid` → "grid md:grid-cols-2 gap-6"

### `landing-next/src/components/dashboard/carbon/OrgEmissionsPanel.tsx` (22 strings)

- `get, api, public, carbon, report` → "GET /api/public/v1/carbon/report"
- `focus` → "w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
- `items, between` → "flex flex-col md:flex-row md:items-center justify-between gap-3"
- `break, all` → "text-xs text-slate-400 break-all"
- `break, all` → "text-xs text-slate-400 break-all"
- `items, start` → "text-xs text-slate-400 flex items-start gap-1.5"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-4"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/ide/casino/CasinoPanel.tsx` (22 strings)

- `more, bets` → "NO MORE BETS"
- `more, bets` → "NO MORE BETS"
- `casino, view` → "casino-view-wipe pointer-events-none absolute inset-0 z-50"
- `items, between` → "flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/20 pb-4"
- `casino, items` → "casino-glass hidden items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-mono text-zinc-400 md:flex"
- `play, real` → "Recarga demo valorada en BTC (play-money, sin dinero real)"
- `focus` → "w-36 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-amber-400/60 focus:outline-none sm:w-44"
- `focus` → "rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400 focus:border-amber-400/60 focus:outline-n"

### `landing-next/src/components/ide/DisruptiveAppGenerator.tsx` (22 strings)

- `items, between` → "flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800"
- `grid` → "grid grid-cols-5 gap-2"
- `items, between` → "text-xs font-bold uppercase tracking-wider flex items-center justify-between"
- `between, items` → "flex flex-col md:flex-row gap-4 justify-between items-center bg-slate-900/60 p-4 rounded-2xl border border-slate-800"
- `focus` → "w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-purple-500 text-white placeholder-slate-500"
- `grid` → "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5"
- `items, start, between` → "flex items-start justify-between mb-3"
- `between, items` → "bg-slate-900/40 p-4 rounded-2xl border border-slate-800 flex justify-between items-center"

### `landing-next/src/app/admin/internal/org-admin/page.tsx` (21 strings)

- `items, screen` → "flex items-center justify-center min-h-screen"
- `items, between` → "flex items-center justify-between"
- `dark` → "p-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800"
- `dark` → "rounded-lg border border-white/[0.08] dark:border-gray-700 bg-[#151B2E] dark:bg-gray-900 p-6"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-6"
- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-4"
- `dark` → "rounded-lg border border-white/[0.08] dark:border-gray-700 bg-[#151B2E] dark:bg-gray-900 p-6"
- `dark, items` → "text-xl font-bold text-slate-100 dark:text-white mb-6 flex items-center gap-2"

### `landing-next/src/app/onboarding/school/page.tsx` (21 strings)

- `account, failed` → "[SchoolOnboarding] account creation failed:"
- `account, error` → "[SchoolOnboarding] account creation error:"
- `screen, from` → "min-h-screen bg-zinc-900 from-green-50 to-teal-100 py-12 px-4"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 gap-4"
- `parent, engagement` → "Parent Engagement"
- `energy, savings` → "Energy Savings"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"

### `landing-next/src/components/energy/EnergyExperimentalLabPanel.tsx` (21 strings)

- `get, api, energy` → "GET /api/v1/energy/discoveries"
- `api, energy` → "POST /api/v1/energy/discover"
- `api, energy` → "POST /api/v1/energy/analyze-molecular"
- `api, energy` → "POST /api/v1/energy/simulate"
- `api, energy` → "POST /api/v1/energy/code-to-energy"
- `focus` → "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus-visible:outline focus-visible:outline-2 focus-vi"
- `get, api, energy` → "GET /api/v1/energy/discoveries"
- `api, energy` → "POST /api/v1/energy/discover"

### `landing-next/src/components/dashboard/dashboard/ESGDashboard.tsx` (20 strings)

- `datos, esg` → "Datos ESG no disponibles"
- `datos, esg` → "Sin datos ESG"
- `failed, esg, data` → "Failed to fetch ESG data"
- `error, esg, data` → "Error fetching ESG data:"
- `datos, esg` → "No se pudieron cargar los datos ESG desde el backend."
- `items, between` → "flex items-center justify-between mb-4"
- `grid` → "grid grid-cols-4 gap-4"
- `from, all` → "h-full bg-gradient-to-r from-green-400 to-blue-400 rounded-full transition-all duration-500"

### `landing-next/src/components/ide/PredictionsPanel.tsx` (20 strings)

- `items, start` → "bg-red-950/30 border border-red-800/60 rounded-lg p-3 flex items-start gap-2.5"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid-cols-2 md:grid-cols-4"
- `items, start` → "bg-slate-800/50 border border-slate-700 rounded-lg p-3 flex items-start gap-3"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid-cols-1 lg:grid-cols-2"
- `items, start, between` → "flex items-start justify-between mb-3"
- `grid` → "grid grid-cols-2 gap-3 mb-4"

### `landing-next/src/components/ide/KnowledgeSynthesizerPanel/index.tsx` (19 strings)

- `items, start` → "bg-red-950/30 border border-red-800/60 rounded-xl p-3 flex items-start gap-3 text-xs"
- `sync, failed` → "IAEA sync failed"
- `items, between` → "flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3"
- `focus` → "w-full h-24 bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-purple-500 font-mono re"
- `items, between` → "flex flex-wrap items-center justify-between gap-3 pt-1"
- `items, between` → "flex items-center justify-between mb-2"
- `grid` → "grid grid-cols-1 md:grid-cols-2 gap-4"
- `items, between` → "bg-slate-900/60 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"

### `landing-next/src/app/admin/internal/automation/page.tsx` (18 strings)

- `automation, dashboard` → "Automation Dashboard"
- `prediction, accuracy` → "Prediction Accuracy"
- `real, alerts, from, the, automation, system` → "Real-time alerts from the automation system"
- `for, autonomous` → "Learning thresholds for autonomous optimization"
- `automation, system` → "Comprehensive automation system statistics"
- `prediction, system` → "Prediction System"
- `insights, from, failures` → "Insights recorded from failures"
- `system, health` → "System Health"

### `landing-next/src/app/terms-updated/page.tsx` (18 strings)

- `terms, service` → "Terms of Service"
- `screen, and` → "Screen time tracking and management"
- `insights, and` → "Digital wellness insights and recommendations"
- `analytics, and, with` → "Aggregated analytics and benchmarking (with consent)"
- `users, are, for` → "Users are responsible for:"
- `the, security, account` → "Maintaining the security of their account credentials"
- `with, all, and` → "Complying with all applicable laws and regulations"
- `not, the, service, for` → "Not using the service for illegal or harmful purposes"

### `landing-next/src/components/real-estate/RealEstateHubDashboard.tsx` (18 strings)

- `real, estate` → "Hub Real Estate & Tasación"
- `api, datos` → "API de Tasación & Datos Inmobiliarios"
- `api, key` → "Nombre de API key"
- `api, keys` → "No hay API keys activas."
- `error, real, estate` → "Error de red cargando Real Estate."
- `api, key` → "API key creada."
- `error, api, key` → "Error creando API key."
- `api, key` → "API key revocada."

### `landing-next/src/contexts/i18n-store.ts` (18 strings)

- `enterprise, government, dashboard` → "Enterprise & Government Dashboard"
- `corporate, dashboard` → "Corporate Dashboard"
- `for, companies, governments, and, families` → "Integrated Digital Wellbeing for Companies, Governments, and Families"
- `focus, and, healthy, habits, corporate, teams` → "Reduce burnout, increase deep focus, and promote healthy digital habits in corporate teams, medical staff, and households."
- `get, with` → "Get Quote with Mercado Pago"
- `download, free` → "Download Free"
- `for, families` → "For Families"
- `for, companies` → "For Companies"

### `landing-next/src/components/video/ScheduledVideoUploader.tsx` (17 strings)

- `video, upload` → "Scheduled Video Upload"
- `upload, video` → "Upload Video"
- `please, select, video` → "Please select a valid video file"
- `please, select, image` → "Please select a valid image file"
- `please, select, video` → "Please select a video file"
- `please, video` → "Please enter a video title"
- `please, select, and` → "Please select both date and time"
- `select, video` → "Click or drag to select a video file (max 5GB)"

### `landing-next/src/app/onboarding/government/page.tsx` (16 strings)

- `public, dashboard` → "Setup Public Dashboard"
- `enable, public, access` → "Enable Public Access"
- `screen, from` → "min-h-screen bg-zinc-900 from-blue-50 to-cyan-100 py-12 px-4"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 gap-4"
- `public, health` → "Public Health"
- `energy, savings` → "Energy Savings"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-blue-500"

### `landing-next/src/app/signup/page.tsx` (16 strings)

- `screen, between` → "min-h-screen bg-[#050811] text-zinc-100 flex flex-col justify-between relative overflow-hidden font-sans"
- `items, between` → "relative z-10 max-w-6xl mx-auto w-full px-6 py-6 flex items-center justify-between"
- `items, focus` → "text-xs sm:text-sm text-zinc-400 hover:text-emerald-300 transition-colors flex items-center gap-1 font-medium focus-visible:outline-none focus-visible:ring-2 fo"
- `items, between` → "p-3 rounded-2xl bg-[#090D1A] border border-emerald-500/25 flex items-center justify-between mb-6"
- `items, between` → "flex items-center justify-between mb-1.5"
- `focus` → "text-[11px] text-emerald-300 hover:text-emerald-300 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-40"
- `focus` → "absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 "
- `items, between` → "flex items-center justify-between text-[10px] text-zinc-400"

### `landing-next/src/app/tv/page.tsx` (16 strings)

- `slot, casino` → "Slot Terminal #142 (Casino Central)"
- `gaming, display` → "Commercial Gaming Display 4K"
- `active, screen` → "Active Screen"
- `items, between` → "flex items-center justify-between border-b border-zinc-800/80 pb-6"
- `base, items` → "text-sm md:text-base text-zinc-400 flex items-center gap-2"
- `grid, items` → "my-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center max-w-7xl mx-auto w-full"
- `items, between` → "flex items-center justify-between"
- `items, between` → "p-4 rounded-2xl bg-zinc-900/90 border border-zinc-800 flex items-center justify-between text-xs"

### `landing-next/src/components/energy/EnergyEacsFleetPanel.tsx` (16 strings)

- `get, api, carbon, report` → "GET /api/v1/carbon/org/:id/report"
- `get, api, fleet` → "GET /api/v1/smart-tv/org/:orgId/fleet"
- `focus` → "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus-visible:outline focus-visible:outline-2 focus-vi"
- `between, items` → "flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
- `items, between` → "flex flex-wrap items-center justify-between gap-2"
- `items, base` → "flex items-center gap-2 text-base font-semibold text-white"
- `grid` → "grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
- `grid` → "grid gap-3 sm:grid-cols-2 xl:grid-cols-4"

### `landing-next/src/lib/verticalSuites.ts` (16 strings)

- `media, gaming` → "Media & Gaming"
- `corporate, esg` → "Incluido en Corporate + Certificados ESG"
- `plan, pricing` → "Plan Hospitalidad en preparación (ver /pricing)"
- `plan, pricing` → "Plan Salud en preparación (ver /pricing)"
- `api, keys` → "API Keys + Mercado Pago Checkout Pro"
- `data, api` → "Incluido en Data API"
- `media, gaming` → "Media & Gaming"
- `media, gaming` → "Media & Gaming"

### `landing-next/src/components/dashboard/CompassPanel.tsx` (15 strings)

- `mode, agents, data` → "mode override: .agents/data/compass/mode.json"
- `items, between` → "flex items-center justify-between"
- `items, start` → "flex items-start gap-2 text-xs"
- `items, between` → "flex items-center justify-between flex-wrap gap-4"
- `grid` → "grid grid-cols-1 lg:grid-cols-3 gap-4"
- `grid` → "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4"
- `grid` → "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4"
- `grid` → "grid grid-cols-1 xl:grid-cols-2 gap-4"

### `landing-next/src/components/dashboard/dashboard/EnterpriseDashboard.tsx` (15 strings)

- `items, between` → "flex items-center justify-between"
- `items, start, between` → "flex items-start justify-between mb-4"
- `grid` → "grid grid-cols-3 gap-4"
- `failed, members` → "Failed to load members"
- `failed, members` → "Failed to load members"
- `failed, member` → "Failed to remove member"
- `error, member` → "Error removing member:"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/lib/app-generator-taxonomy.ts` (15 strings)

- `finance, commerce` → "Finance & Commerce"
- `finance, commerce` → "Finance & Commerce"
- `finance, commerce` → "Finance & Commerce"
- `finance, commerce` → "Finance & Commerce"
- `delivery, api` → "Food Delivery API"
- `finance, commerce` → "Finance & Commerce"
- `finance, commerce` → "Finance & Commerce"
- `finance, commerce` → "Finance & Commerce"

### `landing-next/src/lib/design-system-v2.ts` (15 strings)

- `system` → "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
- `system` → "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
- `system` → "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
- `system` → "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
- `system` → "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
- `system` → "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
- `system` → "'Inter', system-ui, -apple-system, sans-serif"
- `system` → "'Inter', system-ui, -apple-system, sans-serif"

### `landing-next/src/lib/service-worker.test.ts` (15 strings)

- `this, status` → "= 200 && this.status"
- `private, data` → "stale private data"
- `the, service, not, api` → "The service worker did not handle the API request"
- `active, service, api` → "active PWA service worker API caching"
- `not, api` → "does not cache successful API %s responses"
- `not, api, the` → "does not replay a cached API response when the network is unavailable"
- `error, offline` → ""error":"offline""
- `private, image` → "private image"

### `landing-next/src/app/dashboard/casino/page.tsx` (14 strings)

- `casino, dashboard` → "Casino Dashboard"
- `items, between` → "flex items-center justify-between py-2 border-b border-white/5 last:border-0"
- `datos, casino` → "No se pudieron obtener los datos del casino — el servicio no está disponible"
- `screen, items` → "min-h-screen flex items-center justify-center"
- `items, between` → "max-w-7xl mx-auto flex items-center justify-between"
- `items, all` → "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-white/10 hover:border-white/25 transition-all"
- `items, all` → "inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-white/10 hover:border-white/25 transition-all"
- `grid` → "grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6"

### `landing-next/src/app/lab/page.tsx` (14 strings)

- `your, choose` → "Your journey awaits. Choose your path."
- `your, the` → "Your intent shapes the experience"
- `items, between` → "max-w-7xl mx-auto px-6 py-4 flex items-center justify-between"
- `from, all` → "px-6 py-2 rounded-full bg-zinc-900 from-emerald-500 to-pink-500 font-semibold shadow-lg hover:shadow-purple-500/50 transition-all duration-300"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-4"
- `screen, items` → "relative min-h-screen flex items-center justify-center px-6 pt-20"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-6 mb-16"
- `from, all` → "px-12 py-4 bg-zinc-900 from-emerald-500 to-pink-500 rounded-full text-xl font-semibold shadow-lg hover:shadow-purple-500/50 transition-all duration-300"

### `landing-next/src/app/onboarding/healthcare/page.tsx` (14 strings)

- `datos, hospital` → "Ingresa los datos básicos de tu hospital."
- `screen, from` → "min-h-screen bg-zinc-900 from-pink-50 to-red-100 py-12 px-4"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 gap-4"
- `energy, savings` → "Energy Savings"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-pink-500"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-pink-500"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-pink-500"

### `landing-next/src/app/onboarding/office/page.tsx` (14 strings)

- `datos, office` → "Ingresa los datos básicos de tu office."
- `screen, from` → "min-h-screen bg-zinc-900 from-indigo-50 to-purple-100 py-12 px-4"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 gap-4"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500"

### `landing-next/src/app/tasacion/TasacionLanding.tsx` (14 strings)

- `get, accuracy, real, datos` → "GET /accuracy devuelve la precisión real del motor por dominio, calculada sobre predicciones ejecutadas vs resultados observados. Si un dominio no tiene datos, "
- `forecast, base, revenue` → "POST /forecast evalúa segmento, base de usuarios, revenue y regulación de tu negocio, y devuelve un lote de proyecciones de optimización priorizadas con confian"
- `start, status` → "Si el motor está en cold start responde 503 engine_unavailable — nunca un mock silencioso. Si ningún método puede predecir un dominio, devuelve status:"no_backe"
- `api, key` → "Emití tu API key"
- `api, features` → "POST /api/v1/tasacion/predict con tu dominio y features. La respuesta trae la fusión del ensemble por dimensión."
- `accuracy, get, api` → "Porque el accuracy se publica. GET /api/v1/tasacion/accuracy devuelve métricas medidas sobre resultados reales por dominio — podés verificar la calidad antes de"
- `forecast, revenue, features, roadmap` → "No hoy. /forecast evalúa contexto de negocio (segmento, usuarios, revenue, regulación). /predict evalúa un dominio con features numéricas. La proyección de seri"
- `api, datos` → "La API responde 503 engine_unavailable de forma honesta y el motor despierta on-demand — la primera llamada tras reposo puede tardar más. Nunca devuelve datos i"

### `landing-next/src/components/agent/AgentWorkspace.tsx` (14 strings)

- `agent, workspace` → "BYEBUT / AGENT WORKSPACE"
- `next, dashboard` → "Next Dashboard"
- `agent, workspace` → "agent-workspace h-[calc(100vh-32px)] min-h-[680px] overflow-hidden rounded-[18px] border border-white/[0.09] bg-[#0b0f14] text-zinc-100 shadow-black/40"
- `items, between` → "flex h-10 items-center justify-between border-b border-white/[0.08] bg-[#10151c] px-3"
- `grid, items` → "grid h-6 w-6 place-items-center rounded-md bg-emerald-400/10 text-emerald-300"
- `grid, items, not` → "grid h-7 w-7 place-items-center rounded-md text-zinc-600 cursor-not-allowed"
- `grid, items, not` → "grid h-7 w-7 place-items-center rounded-md text-zinc-600 cursor-not-allowed"
- `grid, items` → "grid h-7 w-7 place-items-center rounded-md hover:bg-rose-400/10 hover:text-rose-300"

### `landing-next/src/components/marketplace/MarketplaceBrowser.tsx` (14 strings)

- `your, balance` → "Your eco points balance"
- `items, between` → "flex items-center justify-between pt-2"
- `items, between` → "flex items-center justify-between rounded-lg border bg-muted/40 px-4 py-2"
- `items, dark` → "flex items-center gap-1 text-sm font-bold text-green-700 dark:text-green-400"
- `items, start, dark` → "flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-900/20 dark:text-ambe"
- `items, start` → "flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
- `marketplace, filters` → "Marketplace filters"
- `sort, listings` → "Sort listings"

### `landing-next/src/app/admin/internal/devices/[id]/page.tsx` (13 strings)

- `device, data, from, api` → "[DeviceDetailPage] Polling device data from REST API"
- `failed, device, data` → "[DeviceDetailPage] Failed to fetch device data:"
- `from, api` → "[DeviceDetailPage] Updating metrics from REST API:"
- `from, api` → "[DeviceDetailPage] Updating sentiment from REST API:"
- `error, device, data` → "[DeviceDetailPage] Error fetching device data:"
- `screen, items` → "min-h-screen flex items-center justify-center"
- `screen, items` → "min-h-screen flex items-center justify-center"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/app/admin/internal/metrics/page.tsx` (13 strings)

- `grid` → "mb-8 grid grid-cols-1 gap-6 md:grid-cols-3"
- `dark` → "rounded-lg border border-gray-200 bg-white p-6 shadow dark:border-gray-700 dark:bg-gray-800 md:col-span-1"
- `dark` → "w-full rounded-md border px-3 py-2 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
- `dark` → "w-full rounded-md border px-3 py-2 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
- `dark` → "w-full rounded-md border px-3 py-2 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
- `dark` → "w-full rounded-md border px-3 py-2 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
- `between, dark` → "flex flex-col justify-between rounded-lg border border-gray-200 bg-white p-6 shadow dark:border-gray-700 dark:bg-gray-800 md:col-span-2"
- `dark` → "mb-4 rounded border border-red-400 bg-red-100 p-4 text-red-700 dark:bg-red-900/30 dark:text-red-300"

### `landing-next/src/app/onboarding/casino/page.tsx` (13 strings)

- `datos, casino` → "Ingresa los datos básicos de tu casino."
- `screen, from` → "min-h-screen bg-zinc-900 from-yellow-50 to-orange-100 py-12 px-4"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 gap-4"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-yellow-500"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-yellow-500"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-yellow-500"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-yellow-500"

### `landing-next/src/app/onboarding/family/page.tsx` (13 strings)

- `screen, from` → "min-h-screen bg-zinc-900 from-blue-50 to-indigo-100 py-12 px-4"
- `items, between` → "flex items-center justify-between"
- `items, start` → "flex items-start"
- `grid` → "grid grid-cols-2 gap-4"
- `focus` → "flex-1 px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
- `items, between` → "flex items-center justify-between bg-zinc-950 p-3 rounded-lg"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"

### `landing-next/src/components/agent/ChatBuildPanel.tsx` (13 strings)

- `from, all` → "h-full bg-zinc-900 from-emerald-500 to-emerald-500 rounded-full transition-all duration-500"
- `items, between` → "flex items-center justify-between px-3 py-2 border-b border-white/5"
- `items, start` → "flex items-start gap-2 group"
- `items, start, between` → "flex items-start justify-between gap-2"
- `items, all` → "flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-all duration-200 border"
- `items, between` → "flex items-center justify-between px-3 py-2 border-b border-emerald-500/20"
- `dashboard, analytics` → "Crea un dashboard SaaS con analytics, gestión de usuarios y billing"
- `items, between` → "flex items-center justify-between px-4 py-3 border-b border-white/5 flex-shrink-0"

### `landing-next/src/components/agro/AgroHubDashboard.tsx` (13 strings)

- `open, data` → "Fuente: World Bank Open Data"
- `between, items` → "flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center"
- `grid` → "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6"
- `grid` → "grid grid-cols-1 gap-4 lg:grid-cols-3"
- `grid` → "grid grid-cols-3 gap-2 text-xs text-slate-400"
- `items, start, between` → "flex items-start justify-between gap-3"
- `items, between` → "flex items-center justify-between rounded-lg bg-slate-950/60 px-3 py-2 text-sm"
- `grid` → "grid grid-cols-2 gap-2"

### `landing-next/src/components/agro/AgroYieldPanel.tsx` (13 strings)

- `between, items, start` → "flex flex-col md:flex-row justify-between items-start md:items-center gap-4"
- `dark` → "px-3 py-2 border rounded-md dark:bg-zinc-800 dark:border-zinc-700 text-sm w-full md:w-64"
- `dark` → "p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 rounded-md text-sm"
- `grid` → "grid grid-cols-1 md:grid-cols-4 gap-4"
- `dark` → "p-4 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border dark:border-zinc-800"
- `dark` → "p-4 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border dark:border-zinc-800"
- `dark` → "p-4 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border dark:border-zinc-800"
- `dark, between` → "p-4 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border dark:border-zinc-800 flex flex-col justify-between"

### `landing-next/src/components/dashboard/dashboard/ChildProfileManager.tsx` (13 strings)

- `items, between` → "flex items-center justify-between mb-4"
- `items, between` → "flex items-center justify-between gap-4 bg-red-500/10 px-6 py-4 text-sm text-red-300"
- `update, failed` → "update failed"
- `create, failed` → "create failed"
- `items, start` → "flex items-start gap-4"
- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between py-2 border-b border-white/[0.05]"
- `items, between` → "flex items-center justify-between py-2 border-b border-white/[0.05]"

### `landing-next/src/components/ide/FullStackPanel.tsx` (13 strings)

- `please, and` → "Please fill in goal and app name"
- `failed, start` → "Failed to start workflow"
- `failed, start` → "Failed to start workflow"
- `failed, get, status` → "Failed to get status"
- `grid` → "grid grid-cols-1 md:grid-cols-2 gap-4 mb-4"
- `create, with, analytics` → "e.g., Create wellness app with analytics"
- `focus` → "w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-2 text-gray-100 focus:outline-none focus:border-indigo-500"
- `focus` → "w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-2 text-gray-100 focus:outline-none focus:border-indigo-500"

### `landing-next/src/components/payment/GlobalUniversalCheckoutModal.tsx` (13 strings)

- `esg, chain` → "Certificados ESG con prueba Merkle on-chain"
- `error, pay` → "Error fetching Solana Pay:"
- `grid` → "grid grid-cols-2 sm:grid-cols-4 gap-2 mb-6"
- `items, between` → "flex items-center justify-between w-full mb-1"
- `all, items, not` → "flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-not-allowed opacity-50"
- `all, items, not` → "flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-not-allowed opacity-50"
- `items, between` → "flex items-center justify-between text-xs text-zinc-300"
- `grid` → "grid grid-cols-1 gap-2 text-[11px] text-zinc-300 py-2 border-y border-zinc-800"

### `landing-next/src/hooks/useOrganization.test.ts` (13 strings)

- `create, organization` → "should create organization successfully"
- `create, errors` → "should handle create errors"
- `get, organization` → "should get organization by id"
- `get, errors` → "should handle get errors"
- `update, organization` → "should update organization successfully"
- `delete, organization` → "should delete organization successfully"
- `delete, errors` → "should handle delete errors"
- `delete, failed` → "Delete failed"

### `landing-next/src/app/admin/internal/asset-tracker/AssetTrackerClient.tsx` (12 strings)

- `error, loading` → "Error loading assets:"
- `error, loading` → "Error loading scorecard:"
- `error, loading` → "Error loading gaps:"
- `error, loading` → "Error loading milestones:"
- `screen, items` → "min-h-screen flex items-center justify-center bg-[#0B0F19]"
- `grid` → "grid grid-cols-1 md:grid-cols-4 gap-4"
- `revenue, verified` → "Revenue Verified"
- `grid` → "grid grid-cols-1 md:grid-cols-4 gap-4"

### `landing-next/src/app/admin/internal/guardian/page.tsx` (12 strings)

- `items, start, between` → "flex flex-wrap items-start justify-between gap-3"
- `items, base` → "flex items-center gap-2 text-base font-semibold text-amber-200"
- `items, between` → "flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/20 p-3"
- `items, base` → "flex items-center gap-2 text-base font-semibold text-slate-200"
- `items, base` → "flex items-center gap-2 text-base font-semibold text-slate-200"
- `items, start` → "flex items-start gap-2 text-sm"
- `items, between` → "flex w-full items-center justify-between p-4 text-left"
- `items, base` → "flex items-center gap-2 text-base font-semibold text-slate-200"

### `landing-next/src/app/carbon/CarbonLanding.tsx` (12 strings)

- `api, keys` → "API keys por organización"
- `forecast, real` → "Importación CSV de actividades con errores por línea, catálogo público de factores de emisión y forecast honesto sobre tu serie real."
- `api, key, dashboards` → "Un endpoint REST con X-API-Key devuelve el reporte agregado de tu organización. Integración en minutos, sin dashboards."
- `api, key` → "Emití tu API key"
- `get, api, public, carbon, report, key` → "GET /api/public/v1/carbon/report con header X-API-Key. Recibí scopes, intensidad y provenance en JSON."
- `api, key` → "X-API-Key: bb_tu_clave"
- `api, base, public, carbon, report, start` → "${API_BASE}/api/public/v1/carbon/report?period_start=2026-01-01&period_end=2026-12-31"
- `base, roadmap` → "No. La atestación es self-attestation criptográfica (accredited:false). Es la base de MRV propio; la verificación por tercero ISO 14065 es el siguiente paso del"

### `landing-next/src/app/checkout/CheckoutContent.tsx` (12 strings)

- `screen, items, from` → "min-h-screen flex items-center justify-center bg-zinc-900 from-orange-50 to-emerald-50"
- `screen, from` → "min-h-screen bg-zinc-900 from-orange-50 to-emerald-50 py-12 px-4"
- `items, start` → "bg-orange-50 border border-orange-200 rounded-lg p-4 mb-6 flex items-start gap-3"
- `grid` → "grid md:grid-cols-2 gap-8"
- `between, items` → "flex justify-between items-center py-3 border-b"
- `between, items` → "flex justify-between items-center py-3 border-b"
- `between, items` → "flex justify-between items-center py-3 border-b"
- `between, items` → "flex justify-between items-center py-3"

### `landing-next/src/app/onboarding/retail/page.tsx` (12 strings)

- `screen, from` → "min-h-screen bg-zinc-900 from-orange-50 to-red-100 py-12 px-4"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 gap-4"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-orange-500"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-orange-500"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-orange-500"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-orange-500"
- `items, between` → "flex items-center justify-between p-4 bg-zinc-950 rounded-lg"

### `landing-next/src/components/manufacturing/ManufacturingHubDashboard.tsx` (12 strings)

- `api, keys` → "API Keys Org"
- `api, keys` → "API Keys de Carbono / Manufactura"
- `api, key` → "Nombre API key"
- `api, key` → "API key creada."
- `api, key` → "API key revocada."
- `api, keys` → "API Keys & Planes"
- `items, between` → "flex flex-col gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-center md:justify-between"
- `grid` → "grid grid-cols-1 gap-4 sm:grid-cols-3"

### `landing-next/src/components/marketplace/PurchaseModal.tsx` (12 strings)

- `the, your, purchase` → "Review the details before completing your purchase."
- `your, balance` → "Your balance"
- `purchase, failed, please, try` → "Purchase failed. Please try again."
- `items, start, between` → "flex items-start justify-between gap-3"
- `items, between` → "flex items-center justify-between border-t pt-3"
- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between border-t pt-3"
- `items, start` → "flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"

### `landing-next/src/components/nonprofit/NonprofitDashboard.tsx` (12 strings)

- `compliance, esg` → "Compliance ESG"
- `grid` → "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
- `items, between` → "flex items-center justify-between"
- `items, between` → "mt-4 flex items-baseline justify-between"
- `items, between` → "flex items-center justify-between"
- `items, between` → "mt-4 flex items-baseline justify-between"
- `items, between` → "flex items-center justify-between"
- `items, between` → "mt-4 flex items-baseline justify-between"

### `landing-next/src/components/privacy/PrivacyCenter.tsx` (12 strings)

- `error, loading, status` → "Error loading deletion status:"
- `your, data, and` → "Complete management of your data and consents"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-4"
- `grid` → "grid grid-cols-1 md:grid-cols-2 gap-3"
- `grid` → "grid grid-cols-1 md:grid-cols-2 gap-3"
- `items, start` → "flex items-start gap-3"
- `items, start` → "flex items-start gap-3"
- `items, start` → "flex items-start gap-3"

### `landing-next/src/components/video/NeuralStudioSovereign.tsx` (12 strings)

- `items, between` → "flex flex-col md:flex-row md:items-center justify-between gap-4"
- `grid` → "grid grid-cols-1 md:grid-cols-4 gap-4"
- `grid` → "grid grid-cols-1 lg:grid-cols-2 gap-6"
- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3"
- `grid` → "grid grid-cols-1 lg:grid-cols-3 gap-6"
- `focus` → "w-full p-3.5 rounded-2xl bg-zinc-950/80 border border-zinc-800 text-white text-xs focus:ring-2 focus:ring-cyan-500 outline-none resize-none"

### `landing-next/src/lib/design-constants.test.ts` (12 strings)

- `for, all` → "should have gradients for all 8 segments"
- `families, with` → "should have families gradient with emerald colors"
- `casino, with, energy` → "should have casino gradient with cyan energy colors"
- `for, all` → "should have colors for all 8 segments"
- `families, with` → "should have families colors with emerald palette"
- `casino, with` → "should have casino colors with orange palette"
- `retail, with` → "should have retail colors with red palette"
- `for, all` → "should have brand-colored CTAs for all segments"

### `landing-next/src/app/carbon/page.tsx` (11 strings)

- `carbon, api` → "Carbon API \| Inventario de emisiones Scope 1/2/3 por API — ByeBut"
- `carbon, api` → "carbon API"
- `api, reporting` → "API sustainability reporting"
- `carbon, api` → "Carbon API \| Emisiones Scope 1/2/3 por API — ByeBut"
- `api, key` → "Reporte de carbono por organización vía API key. ESRS E1, atestación criptográfica y provenance de factores de emisión."
- `carbon, api` → "ByeBut Carbon API"
- `api, blockchain, keys` → "API B2B de inventario de emisiones Scope 1/2/3 por organización. Reportes ESRS E1, atestación criptográfica con anclaje blockchain y API keys con quota."
- `carbon, api` → "¿Qué scopes cubre la Carbon API?"

### `landing-next/src/app/dashboard/family/children/page.tsx` (11 strings)

- `select, items, from` → "inline-flex h-10 w-10 shrink-0 select-none items-center justify-center rounded-full border border-cyan-500/30 bg-gradient-to-br from-cyan-500/20 to-blue-600/20 "
- `items, start, between` → "flex items-start justify-between gap-3"
- `grid` → "grid grid-cols-2 gap-2 text-xs"
- `items, between` → "flex items-center justify-between gap-2 text-xs"
- `grid` → "grid grid-cols-2 gap-2"
- `items, between` → "flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
- `items, not` → "inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-cyan-500 disabled:cur"
- `grid` → "grid grid-cols-1 gap-5 md:grid-cols-3"

### `landing-next/src/app/dashboard/page.tsx` (11 strings)

- `dashboard, devices, carbon, footprint, and, your` → "ByeBut Unified Platform Dashboard - Monitor devices, track carbon footprint, and manage your digital wellness"
- `items, between` → "flex flex-row items-center justify-between space-y-0 pb-2"
- `items, between` → "flex flex-row items-center justify-between space-y-0 pb-2"
- `grid` → "grid gap-4 md:grid-cols-2 lg:grid-cols-4"
- `grid` → "grid grid-cols-2 gap-2"
- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between"
- `all, active` → "px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-all duration-200 hover:scale-105 active:scale-95"

### `landing-next/src/components/agent/ByeButAgentConsole.tsx` (11 strings)

- `roadmaps, blockchain` → "Ejecutar roadmaps de Blockchain L1, CO2 y Ecosistema en paralelo con subagentes"
- `base, datos` → "Base de Datos"
- `error, loading, history` → "Error loading history:"
- `error, saving, history` → "Error saving history:"
- `failed, back` → "Speech synthesis failed, falling back to default"
- `items, between` → "w-full px-3 py-1.5 text-left text-[11px] text-zinc-300 hover:bg-white/5 flex items-center justify-between"
- `items, between` → "w-full px-3 py-1.5 text-left text-[11px] text-zinc-300 hover:bg-white/5 flex items-center justify-between"
- `grid` → "grid grid-cols-4 gap-3"

### `landing-next/src/components/agro/AgroUruguayPanel.tsx` (11 strings)

- `open, data` → "Open Data Uruguay"
- `datos, balance` → "Sin datos de balance hídrico para esta zona."
- `error, datos` → "Error cargando datos de suelo"
- `items, between` → "mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
- `grid` → "grid grid-cols-1 gap-4 lg:grid-cols-2"
- `items, between` → "mb-1 flex items-baseline justify-between text-xs"
- `grid` → "grid grid-cols-1 gap-4 lg:grid-cols-3"
- `items, between` → "mb-3 flex items-center justify-between"

### `landing-next/src/components/energy/EnergyHubDashboard.tsx` (11 strings)

- `api, datos` → "API de Datos & Carbono"
- `between, items` → "flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 lg:flex-row lg:items-center"
- `grid` → "grid grid-cols-2 gap-4 lg:grid-cols-4"
- `grid` → "grid gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-2"
- `grid` → "grid gap-4 md:grid-cols-2"
- `grid` → "grid gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-4"
- `grid` → "grid gap-6 lg:grid-cols-2"
- `grid` → "grid grid-cols-3 gap-2"

### `landing-next/src/components/ide/NeuralMediaStudioPanel/TimelineMultiTrack.tsx` (11 strings)

- `items, between` → "flex items-center justify-between px-2 py-1 h-full"
- `focus` → "w-16 text-xs bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500"
- `items, not` → "ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-700 hover:bg-violet-600 text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-"
- `focus` → "text-xs bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-32"
- `focus` → "text-xs bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-48"
- `focus` → "text-xs bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-20"
- `focus` → "text-xs bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-20"
- `focus` → "text-xs bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-14"

### `landing-next/src/components/ide/QuantumSwarmPanel/index.tsx` (11 strings)

- `agent, system` → "Bio-Inspired Multi-Agent System"
- `items, between` → "flex items-center justify-between px-4 py-2 border-b border-slate-700/50"
- `focus` → "flex-1 px-3 py-1.5 bg-slate-800/50 border border-slate-700/50 rounded focus:outline-none focus:border-blue-500"
- `items, between` → "flex items-center justify-between mb-2"
- `focus` → "flex-1 px-3 py-1.5 bg-slate-800/50 border border-slate-700/50 rounded focus:outline-none focus:border-blue-500"
- `grid` → "grid grid-cols-4 gap-2"
- `items, between` → "flex items-center justify-between mb-1"
- `focus` → "flex-1 px-3 py-1.5 bg-slate-800/50 border border-slate-700/50 rounded focus:outline-none focus:border-blue-500"

### `landing-next/src/app/admin/internal/ui-optimization/page.tsx` (10 strings)

- `error, predictions` → "Error fetching predictions:"
- `error, prediction` → "Error generating prediction:"
- `screen, items` → "min-h-screen flex items-center justify-center"
- `grid` → "grid grid-cols-1 md:grid-cols-4 gap-6 mb-8"
- `between, items` → "mb-6 flex justify-between items-center"
- `between, items, start` → "flex justify-between items-start"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-4 mb-6"
- `items, start` → "flex items-start gap-3 p-3 bg-[#0B0F19] rounded-lg"

### `landing-next/src/app/dashboard/family/community/page.tsx` (10 strings)

- `items, between` → "flex flex-col md:flex-row md:items-center justify-between gap-4"
- `items, start` → "flex items-start gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30"
- `grid` → "grid grid-cols-1 lg:grid-cols-3 gap-6"
- `base, items` → "text-base flex items-center gap-2 text-white"
- `items, between` → "flex items-center justify-between gap-2"
- `base, items` → "text-base flex items-center gap-2 text-white"
- `items, between` → "flex items-center justify-between gap-2"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/app/dashboard/wallet/page.tsx` (10 strings)

- `error, loading, wallet` → "Error loading wallet:"
- `items, between` → "flex flex-col md:flex-row md:items-center justify-between gap-4"
- `break, all` → "text-xs font-mono text-slate-200 break-all"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5"
- `grid` → "grid grid-cols-1 lg:grid-cols-2 gap-6"
- `focus` → "w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-cyan-500 outline-none font-mono"
- `focus` → "w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-cyan-500 outline-none"
- `focus` → "w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-cyan-500 outline-none"

### `landing-next/src/app/energy-discovery/page.tsx` (10 strings)

- `new, renewable, and, energy` → "Discover new renewable and quantum energy sources"
- `energy, systems, with` → "Simulate energy systems with custom parameters"
- `error, energy` → "Error discovering energy:"
- `public, screen, from` → "public-page min-h-screen bg-zinc-900 from-zinc-900 via-zinc-800 to-zinc-900"
- `grid` → "grid w-full grid-cols-3 bg-zinc-700"
- `grid` → "grid grid-cols-1 md:grid-cols-2 gap-4 mt-6"
- `items, start, between` → "flex items-start justify-between mb-2"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-4"

### `landing-next/src/app/video-studio/page.tsx` (10 strings)

- `screen, items` → "min-h-screen bg-[#09090b] flex items-center justify-center"
- `public, screen` → "public-page min-h-screen bg-[#09090b]"
- `grid` → "grid grid-cols-1 lg:grid-cols-3 gap-6"
- `video, items` → "bg-black rounded-lg overflow-hidden shadow-lg aspect-video flex flex-col items-center justify-center gap-3 text-gray-400"
- `videos, video, schedule` → "Todavía no tenés videos. Generá uno en la pestaña «Video Generator» o subilo desde «Schedule Publishing»."
- `error, video` → "Error desconocido al generar el video."
- `focus` → "w-full border border-white/15 rounded-lg p-4 text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transpa"
- `grid` → "grid grid-cols-2 gap-4"

### `landing-next/src/components/admin/OverviewModule.tsx` (10 strings)

- `overview, error, loading, data` → "[Overview] Error loading data:"
- `error, datos` → "Error cargando datos"
- `items, between` → "flex items-center justify-between"
- `items, start` → "bg-amber-900/20 border border-amber-700/40 rounded-xl p-4 flex items-start gap-3"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-6"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-4"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-3"

### `landing-next/src/components/carbon/CarbonCredentialsPanel.tsx` (10 strings)

- `api, key` → "API key *"
- `api, keys` → "API keys de la organización"
- `carbon, api` → "Docs de la Carbon API"
- `between, items` → "flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
- `grid` → "mt-4 grid gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-2"
- `grid` → "mt-4 grid gap-3 sm:grid-cols-2"
- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/dashboard/dashboard/AnalyticsReports.tsx` (10 strings)

- `failed, reports` → "Failed to load reports"
- `failed, reports` → "Failed to load reports"
- `error, loading, reports` → "Error loading reports:"
- `failed, report` → "Failed to generate report"
- `error, report` → "Error generating report:"
- `failed, delete, report` → "Failed to delete report"
- `error, report` → "Error deleting report:"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/dashboard/dashboard/GamificationPanel.tsx` (10 strings)

- `items, between` → "flex items-center justify-between mb-5 relative z-10"
- `grid` → "grid grid-cols-1 sm:grid-cols-3 gap-3.5 relative z-10"
- `grid` → "grid grid-cols-1 sm:grid-cols-3 gap-3"
- `items, between` → "bg-slate-800/40 rounded-2xl p-3.5 border border-slate-700/50 flex items-center justify-between"
- `items, start, between` → "flex items-start justify-between gap-4"
- `items, between` → "bg-slate-800/40 rounded-2xl p-4 border border-slate-700/50 mb-3 flex items-center justify-between"
- `items, start, between` → "bg-slate-800/40 rounded-2xl p-4 border border-slate-700/50 flex items-start justify-between gap-4"
- `grid` → "grid grid-cols-1 sm:grid-cols-2 gap-3"

### `landing-next/src/components/ide/AppGeneratorPanel.tsx` (10 strings)

- `are, you, delete, this` → "Are you sure you want to delete this app?"
- `delete, failed` → "Delete failed"
- `delete, failed` → "Delete failed"
- `download, failed` → "Download failed"
- `download, failed` → "Download failed"
- `between, items` → "flex justify-between items-center mb-8"
- `grid` → "grid gap-2 sm:grid-cols-2"
- `grid` → "mb-6 grid gap-3 rounded-lg border border-gray-700 bg-gray-800 p-4 sm:grid-cols-2"

### `landing-next/src/components/ide/StudioPanel.tsx` (10 strings)

- `focus` → "w-full h-28 bg-slate-950 border border-slate-700 rounded-lg p-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50"
- `dark, mode` → "Estilo opcional (ej: minimalista, dark mode)"
- `focus` → "flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-emerald-500/50"
- `not, items` → "px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-semibold flex items-center gap-2 transitio"
- `items, start` → "bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-start gap-3"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid sm:grid-cols-2 gap-4 text-sm"
- `grid` → "grid sm:grid-cols-3 gap-3 text-sm"

### `landing-next/src/components/ide/TechnicalDebtPanel.tsx` (10 strings)

- `screen, select` → "h-full min-h-screen overflow-y-auto bg-[#0B0F19] text-slate-100 select-text"
- `items, between, select` → "flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-950/60 p-3 select-text"
- `grid` → "grid grid-cols-2 gap-2 sm:grid-cols-4"
- `items, between` → "flex items-center justify-between border-b border-slate-800 pb-2"
- `items, between` → "mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/60 pt-2 text-[11px] text-slate-400"
- `items, between, select` → "flex flex-wrap items-center justify-between gap-y-2 border-y border-slate-800 py-3 text-xs text-slate-400 select-text"
- `items, start, select` → "flex items-start gap-2 border border-slate-800 bg-slate-900/40 p-3 text-xs text-slate-400 select-text"
- `base, select` → "mt-3 text-base font-semibold text-white select-text pr-16"

### `landing-next/src/components/identity/components/ZkVaultPlayground.tsx` (10 strings)

- `grid, items, start` → "grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
- `items, between` → "flex items-center justify-between"
- `between, items` → "flex justify-between items-center text-zinc-400"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 gap-3"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 gap-2 text-[11px] font-mono bg-zinc-950/70 p-2.5 rounded border border-zinc-900"
- `break, all` → "text-emerald-400 break-all"

### `landing-next/src/components/innovation/InnovationHub.tsx` (10 strings)

- `esg, reporting` → "ESG Reporting Automatizado"
- `esg, real, compliance` → "Generación automática de reportes ESG certificados con métricas en tiempo real y compliance integrado."
- `offline, tokens` → "Sistema de gamificación que incentiva tiempo offline positivo con tokens $BYE canjeables."
- `from, items` → "w-12 h-12 rounded-xl bg-zinc-900 from-emerald-500 to-indigo-600 flex items-center justify-center"
- `focus` → "px-3 py-2 border border-zinc-700 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
- `focus` → "px-3 py-2 border border-zinc-700 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
- `grid` → "grid md:grid-cols-2 lg:grid-cols-3 gap-6"
- `items, start, between` → "flex items-start justify-between mb-4"

### `landing-next/src/components/video/VideoComposerAdvanced.tsx` (10 strings)

- `grid` → "grid grid-cols-4 gap-2"
- `between, items` → "flex justify-between items-center"
- `grid` → "grid grid-cols-2 gap-4"
- `focus` → "w-full px-3 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-blue-500"
- `focus` → "w-full px-3 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-blue-500"
- `focus` → "w-full px-2 py-1 border border-zinc-700 rounded text-sm focus:ring-2 focus:ring-blue-500"
- `grid` → "grid grid-cols-3 gap-2 text-sm"
- `focus` → "px-2 py-1 border border-zinc-700 rounded focus:ring-2 focus:ring-blue-500"

### `landing-next/src/hooks/useOrganization.ts` (10 strings)

- `failed, organizations` → "Failed to load organizations"
- `failed, create, organization` → "Failed to create organization"
- `failed, get, organization` → "Failed to get organization"
- `failed, update, organization` → "Failed to update organization"
- `failed, delete, organization` → "Failed to delete organization"
- `failed, get, organization` → "Failed to get organization metrics"
- `failed, get, esg, report` → "Failed to get ESG report"
- `failed, invite, member` → "Failed to invite member"

### `landing-next/src/lib/mfa/service.ts` (10 strings)

- `next, error` → "[MFA Next] getMfaStatus error:"
- `next, key` → "[MFA Next] ENCRYPTION_KEY ausente — TOTP no verificable"
- `next, verification, error` → "[MFA Next] TOTP verification error:"
- `next, verification, error` → "[MFA Next] SMS verification error:"
- `next, verification, error` → "[MFA Next] Recovery code verification error:"
- `service, not` → "SMS service not configured"
- `not, for, this, account` → "SMS 2FA is not enabled for this account"
- `next, send, failed` → "[MFA Next] Twilio send failed:"

### `landing-next/src/lib/rust-sidecar-api.ts` (10 strings)

- `api, failed` → "Rust API request failed"
- `error, predictions` → "[RustAPI] Error generating predictions:"
- `predictions, failed` → "Comprehensive predictions failed"
- `error, predictions` → "[RustAPI] Error generating comprehensive predictions:"
- `error, predictions` → "[RustAPI] Error fetching predictions by priority:"
- `error, insights` → "[RustAPI] Error fetching insights:"
- `error, agent, status` → "[RustAPI] Error fetching agent status:"
- `error, agent, capabilities` → "[RustAPI] Error fetching agent capabilities:"

### `landing-next/src/app/api/download/agent/windows/route.ts` (9 strings)

- `download, failed` → "[Download] Failed to parse auth cookie:"
- `download, failed` → "[Download] Non-blocking auth check failed:"
- `download, failed, analytics` → "[Download] Failed to log analytics:"
- `download, public` → "[Download] No installer binary found in public/installers/"
- `download, user` → "[Download] Streaming binary to user directly:"
- `download, error` → "[Download] Unexpected error:"
- `server, error` → "Internal server error"
- `failed, download` → "Failed to process download request"

### `landing-next/src/app/dashboard/family/challenges/page.tsx` (9 strings)

- `items, start, between` → "flex items-start justify-between gap-4"
- `failed, create` → "Failed to create challenge"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 gap-4"
- `grid` → "grid grid-cols-3 gap-4"
- `grid` → "grid gap-4 md:grid-cols-3"
- `items, between` → "flex flex-row items-center justify-between space-y-0 pb-2"
- `items, between` → "flex flex-row items-center justify-between space-y-0 pb-2"

### `landing-next/src/app/developers/page.tsx` (9 strings)

- `carbon, api, apis` → "Carbon API + MediaForge API — Documentación \| APIs públicas B2B de ByeBut"
- `carbon, api` → "carbon accounting API"
- `reporting, api` → "CSRD reporting API"
- `carbon, api` → "Carbon API \| ByeBut — Emisiones Scope 1/2/3 por API"
- `carbon, api` → "Carbon API — Documentación"
- `api, reporting, export` → "API pública de ByeBut para reportes de emisiones de carbono Scope 1/2/3 a nivel organización, con factores trazables, dual reporting location/market y export ES"
- `api, key, carbon` → "¿Cómo obtengo una API key para la Carbon API?"
- `dashboard, panel, api, keys, carbon` → "Desde el dashboard de la organización (panel de emisiones → API keys) o con POST /api/v1/carbon/org/:id/api-keys siendo owner o admin. La clave cruda se muestra"

### `landing-next/src/app/energy/EnergyLanding.tsx` (9 strings)

- `feature, marketing` → "Samsung, LG y compañía regalan el ahorro de brillo como feature de marketing: sin telemetría exportable, sin deduplicación y sin un solo número verificable. No "
- `grid` → "grid sm:grid-cols-2 lg:grid-cols-3 gap-6"
- `grid` → "grid sm:grid-cols-2 lg:grid-cols-4 gap-6"
- `items, start` → "mt-8 flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5 max-w-3xl"
- `grid` → "grid sm:grid-cols-2 lg:grid-cols-3 gap-6"
- `grid` → "grid sm:grid-cols-2 lg:grid-cols-4 gap-6"
- `grid` → "mt-8 grid sm:grid-cols-3 gap-4 max-w-4xl"
- `grid` → "grid md:grid-cols-3 gap-8"

### `landing-next/src/app/pricing/page.tsx` (9 strings)

- `api, keys` → "API Keys Activas"
- `carbon, api` → "100 req/día de Carbon API"
- `carbon, api` → "10,000 req/día de Carbon API"
- `carbon, api` → "100,000 req/día de Carbon API"
- `screen, from, items` → "min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center"
- `screen, from` → "min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12"
- `items, start` → "flex items-start gap-2 text-sm text-slate-300"

### `landing-next/src/components/admin/PaymentsModule.tsx` (9 strings)

- `error, loading` → "[Payments] Error loading payments:"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-1 md:grid-cols-4 gap-4"
- `focus` → "w-full pl-10 pr-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
- `focus` → "px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500"
- `focus` → "px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500"
- `items, between` → "flex items-center justify-between mb-2"
- `items, between` → "flex items-center justify-between mb-6"

### `landing-next/src/components/carbon/CarbonHubDashboard.tsx` (9 strings)

- `between, items` → "flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 lg:flex-row lg:items-center"
- `grid` → "grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
- `grid` → "grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
- `balance, marketplace` → "Balance en el marketplace"
- `items, between` → "mb-4 flex items-center justify-between"
- `grid` → "grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
- `grid` → "grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
- `carbon, api` → "Carbon API B2B, suscripciones y créditos"

### `landing-next/src/components/carbon/CarbonProductsPanel.tsx` (9 strings)

- `between, items` → "flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
- `grid` → "grid gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:grid-cols-2 lg:grid-cols-3"
- `grid` → "grid grid-cols-2 gap-2"
- `grid` → "grid gap-4 lg:grid-cols-[280px_1fr]"
- `items, start, between` → "flex flex-wrap items-start justify-between gap-3"
- `grid` → "mt-4 grid gap-3 sm:grid-cols-3"
- `items, between` → "mb-3 flex items-center justify-between"
- `grid` → "mb-4 grid gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-2 lg:grid-cols-3"

### `landing-next/src/components/dashboard/carbon/RecommendationsSection.tsx` (9 strings)

- `screen, sleep` → "Set Screen Sleep Timer"
- `screen, setting, sleep` → "Reduce screen time by setting a 5-minute sleep timer when idle."
- `disable, not, power, consumption` → "Disable WiFi when not needed to reduce power consumption."
- `dark` → "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
- `dark` → "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200"
- `dark` → "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200"
- `dark` → "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200"
- `items, start` → "flex items-start gap-3"

### `landing-next/src/components/dashboard/dashboard/DeviceRulesManager.tsx` (9 strings)

- `failed, device` → "Failed to load device rules"
- `failed, device` → "Failed to load device rules"
- `error, loading, device` → "Error loading device rules:"
- `failed, delete` → "Failed to delete rule"
- `failed, update` → "Failed to update priorities"
- `error, device` → "Error reordering device rules:"
- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/dashboard/dashboard/SmartTvControlPanel.tsx` (9 strings)

- `items, between` → "flex items-center justify-between"
- `items, all` → "flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 rounded-xl transition-all cursor-poin"
- `focus` → "flex-1 px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500/50 fo"
- `items, all` → "flex items-center justify-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl transition-all cursor-pointer di"
- `grid` → "grid grid-cols-1 md:grid-cols-2 gap-4"
- `items, start, between` → "flex items-start justify-between mb-3"
- `items, all` → "mb-3 flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transi"
- `grid` → "grid grid-cols-3 gap-2 mt-3"

### `landing-next/src/components/dashboard/SystemPulsePanel.tsx` (9 strings)

- `items, between` → "flex items-center justify-between flex-wrap gap-4"
- `items, between` → "flex items-center justify-between flex-wrap gap-4"
- `items, between` → "flex items-center justify-between mb-4 flex-wrap gap-2"
- `items, between` → "flex items-center justify-between mb-4 flex-wrap gap-2"
- `grid` → "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3"
- `items, between` → "flex items-center justify-between mb-2"
- `items, between` → "flex items-center justify-between mb-4 flex-wrap gap-2"
- `error, real` → "Error absoluto medio entre el score predicho por el orquestador y el impacto real (0 = perfecto, 1 = peor caso)"

### `landing-next/src/components/ide/BiologicalHealingPanel/PoliciesPanel.tsx` (9 strings)

- `create, new` → "Create New Policy"
- `items, start` → "bg-red-950/30 border border-red-800/60 rounded-lg p-4 flex items-start gap-3"
- `items, between` → "flex items-center justify-between gap-2"
- `between, and` → "Threshold must be between 0 and 100"
- `failed, create` → "Failed to create policy"
- `focus` → "w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
- `items, between` → "w-full px-4 py-3 flex items-center justify-between hover:bg-slate-700/50 transition"
- `delete, failed` → "Delete failed"

### `landing-next/src/components/ide/DRPStatusPanel.tsx` (9 strings)

- `system, health` → "System Health"
- `items, between` → "mb-3 flex items-center justify-between"
- `items, between` → "mb-2 flex items-center justify-between"
- `grid` → "grid grid-cols-1 gap-2 sm:grid-cols-2"
- `items, between` → "mb-0.5 flex items-center justify-between text-[9px]"
- `items, between` → "mb-1 flex items-center justify-between text-[10px]"
- `items, between` → "flex items-center justify-between text-[11px]"
- `items, between` → "flex items-center justify-between text-[11px]"

### `landing-next/src/components/interactive/UnfoldingHeader.tsx` (9 strings)

- `video, studio` → "Video Studio"
- `grid` → "grid grid-cols-1 sm:grid-cols-2 gap-1.5"
- `items, start, between` → "flex items-start justify-between gap-3 p-3 rounded-xl hover:bg-zinc-800 transition-colors group"
- `grid, items` → "grid grid-cols-[1fr_auto_1fr] items-center gap-4 py-3.5"
- `items, focus` → "flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-zinc-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-40"
- `focus` → "hidden sm:inline-flex px-4 py-2 text-sm font-medium text-zinc-300 hover:text-zinc-100 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring"
- `items, between` → "flex items-center justify-between px-3 py-2.5 rounded-lg text-sm text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
- `items, between` → "flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-semibold text-emerald-300 hover:bg-zinc-800 transition-colors"

### `landing-next/src/components/sections/ProblemDark.tsx` (9 strings)

- `base, light` → "mt-5 text-base sm:text-lg text-zinc-300 font-light leading-relaxed"
- `grid` → "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
- `display, base` → "font-display text-base font-bold text-zinc-100 mb-2 tracking-tight"
- `grid` → "relative mt-14 grid grid-cols-1 md:grid-cols-2 gap-5"
- `display, base` → "font-display text-base font-bold text-zinc-300 tracking-tight"
- `items, start` → "flex items-start gap-2.5 text-sm text-zinc-400 leading-relaxed"
- `display, base` → "font-display text-base font-bold text-zinc-100 tracking-tight"
- `items, start` → "flex items-start gap-2.5 text-sm text-zinc-300 leading-relaxed"

### `landing-next/src/lib/cache/bicc-cache-handler.test.ts` (9 strings)

- `error, not` → "should throw error if BICC_CACHE_URL is not configured"
- `error, token` → "should throw error if non-loopback URL missing token"
- `token, for, service` → "BICC_CACHE_TOKEN is required for a non-loopback BICC cache service"
- `for, token` → "should allow HTTP for localhost without token"
- `crypto, api, for` → "should use Web Crypto API for SHA-256 hashing"
- `crypto, api, not` → "Web Crypto API is not available"
- `crypto, api` → "Web Crypto API Requirement"
- `crypto, api` → "should require Web Crypto API to be available"

### `landing-next/src/lib/seo.ts` (9 strings)

- `your, habits` → "ByeBut - Transform Your Digital Habits"
- `the, screen, and, healthy, habits, for` → "The smartest way to manage screen time and build healthy digital habits for your family."
- `access, your, account, family's, screen` → "Access your ByeBut account to manage your family's screen time."
- `panel, control` → "panel de control"
- `your, family's, screen, devices, and, habits` → "Manage your family's screen time, devices, and digital habits."
- `control, panel` → "control panel"
- `guides, and, control, children's, with, privacy` → "Expert articles, guides and analysis on parental control, children's digital wellness and cybersecurity with local-first privacy."
- `try, intelligence, agent, and, device, data` → "Try live how ByeBut's parental intelligence agent detects grooming, addiction and digital risks directly on-device without uploading data to the cloud."

### `landing-next/src/app/admin/internal/incidents/IncidentDashboard.tsx` (8 strings)

- `screen, items` → "min-h-screen bg-[#0B0F19] flex items-center justify-center"
- `items, between` → "flex flex-col md:flex-row md:items-center justify-between border-b border-slate-800 pb-4 mb-6 gap-4"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-4 mb-6"
- `grid` → "grid grid-cols-1 lg:grid-cols-3 gap-6"
- `items, between` → "p-5 cursor-pointer hover:bg-slate-800/50 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
- `items, between` → "flex items-center justify-between sm:justify-end gap-4 text-sm text-slate-400"
- `focus` → "flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
- `items, start` → "p-4 flex items-start gap-3"

### `landing-next/src/app/admin/internal/marketing/page.tsx` (8 strings)

- `focus` → "w-full max-w-xs px-4 py-2 border border-white/[0.15] bg-[#0F1422] text-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
- `grid` → "grid grid-cols-2 md:grid-cols-5 gap-4"
- `api, keys` → "API keys"
- `grid` → "mt-4 grid grid-cols-2 md:grid-cols-4 gap-4"
- `grid` → "grid grid-cols-1 md:grid-cols-4 gap-4"
- `grid` → "grid grid-cols-1 md:grid-cols-2 gap-6"
- `between, items` → "flex justify-between items-center mb-2"
- `grid` → "grid grid-cols-3 gap-2 text-sm"

### `landing-next/src/app/blog/[slug]/page.tsx` (8 strings)

- `public, screen` → "public-page min-h-screen bg-[#09090b] text-zinc-100 font-sans relative"
- `items, between` → "mb-10 flex items-center justify-between"
- `base, display, items` → "text-base font-display font-semibold text-zinc-100 flex items-center gap-2 mb-4"
- `items, between` → "flex flex-col sm:flex-row items-center justify-between gap-5 rounded-xl border border-zinc-800 bg-zinc-900/50 px-6 py-5"
- `items, start` → "mt-10 flex flex-col sm:flex-row items-center sm:items-start gap-5 rounded-xl border border-zinc-800 bg-zinc-900/50 p-6"
- `grid` → "grid sm:grid-cols-3 gap-4"
- `display, line` → "font-display font-semibold text-zinc-100 text-sm leading-snug group-hover:text-emerald-400 transition-colors line-clamp-2 mb-2"
- `items, between` → "flex items-center justify-between text-[11px] text-zinc-600 pt-3 border-t border-zinc-800/60"

### `landing-next/src/app/checkout/success/page.tsx` (8 strings)

- `screen, items` → "min-h-screen bg-green-50 flex items-center justify-center py-12 px-4"
- `items, start` → "flex items-start"
- `items, start` → "flex items-start"
- `items, start` → "flex items-start"
- `items, start` → "flex items-start"
- `focus` → "flex-1 bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-green-500 tr"
- `focus` → "flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-gray-500 tr"
- `screen, items` → "min-h-screen bg-green-50 flex items-center justify-center"

### `landing-next/src/app/dashboard/billing/BillingContent.tsx` (8 strings)

- `error, status` → "Error fetching subscription status:"
- `error, plan` → "Error al cambiar plan"
- `plan, error` → "Change plan error:"
- `cancel, error` → "Cancel subscription error:"
- `screen, items` → "min-h-screen flex items-center justify-center bg-[#0B0F19]"
- `plan, free` → "Plan Free"
- `grid` → "grid md:grid-cols-3 gap-6 mb-8"
- `items, start` → "flex items-start gap-2"

### `landing-next/src/app/dashboard/esg/page.tsx` (8 strings)

- `error, datos, esg` → "Error al cargar datos ESG"
- `datos, esg` → "No hay datos ESG disponibles."
- `screen, items` → "min-h-screen flex items-center justify-center"
- `esg, dashboard` → "ESG Dashboard"
- `items, between` → "relative flex flex-col md:flex-row md:items-center justify-between gap-6"
- `items, start` → "flex items-start gap-4"
- `items, all` → "flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 border border-white/20 text-white text-xs font-semibold hover:bg-white/20 transition-all disabled:opaci"
- `grid` → "grid grid-cols-1 lg:grid-cols-2 gap-6"

### `landing-next/src/app/qr/[slug]/page.tsx` (8 strings)

- `screen, items, from` → "min-h-screen bg-[#070d18] text-white flex flex-col items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#0e2a47]"
- `items, between` → "flex items-center justify-between text-xs font-bold text-zinc-400"
- `screen, items, from` → "min-h-screen bg-[#070d18] text-white flex flex-col items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#144e5d]"
- `screen, items, from` → "min-h-screen bg-[#070d18] text-white flex flex-col items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#1b859d]"
- `screen, items, from` → "min-h-screen bg-[#070d18] text-white flex flex-col items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#0a3828]"
- `items, between` → "flex items-center justify-between text-xs font-bold text-zinc-400"
- `grid` → "grid grid-cols-2 gap-2 text-center pt-2"
- `screen, items, from` → "min-h-screen bg-[#070d18] text-white flex flex-col items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#281347]"

### `landing-next/src/components/avatar3d/avatarLocalBrain.ts` (8 strings)

- `retail` → "Para retail hay experiencia en punto de venta. Está en Soluciones → Retail."
- `gaming, casino` → "ByeBut tiene una vertical de gaming responsable para casino: herramientas de juego seguro. Está en Soluciones → Casino."
- `esg, energy` → "Medimos huella de carbono y ahorro energético de dispositivos y equipos — hay certificados ESG y un Energy Discovery en Producto."
- `apis, api` → "Para developers está la sección Developers con APIs y documentación. También hay un FactCheck API en Producto."
- `roadmap` → "El Roadmap público está en Recursos → Roadmap."
- `video, studio` → "ByeBut tiene un Video Studio con generación de video por agentes — está en Producto → Video Studio."
- `wallet, nfts, home` → "Hay exploración Web3: wallet, NFTs y mineros con micro-yield. Mirá el segmento Tecnología e impacto en la home."
- `plan` → "Hay un plan gratuito para empezar — los detalles de cada plan están en Precios."

### `landing-next/src/components/dashboard/carbon/CarbonEnterpriseDashboard.tsx` (8 strings)

- `carbon, enterprise, dashboard` → "Carbon Enterprise Dashboard"
- `items, between` → "flex flex-col md:flex-row md:items-center justify-between gap-4"
- `focus` → "px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs focus:ring-2 focus:ring-emerald-500 outline-none"
- `items, all` → "flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
- `items, between` → "relative flex flex-col md:flex-row md:items-center justify-between gap-6"
- `grid` → "grid grid-cols-3 gap-3 md:gap-6 bg-black/20 p-4 rounded-2xl border border-white/10 backdrop-blur"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-5"

### `landing-next/src/components/dashboard/dashboard/CO2TrackingPanel.tsx` (8 strings)

- `error, data` → "Error fetching CO₂ data:"
- `items, between` → "flex items-center justify-between mb-4"
- `grid` → "grid grid-cols-2 gap-4"
- `grid` → "grid grid-cols-2 gap-3"
- `items, between` → "flex items-center justify-between bg-white/[0.03] rounded-lg p-3"
- `error, data` → "Error fetching comparison data:"
- `from, items` → "w-8 h-8 rounded-full bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center text-white font-bold text-sm"
- `from, all` → "h-full bg-gradient-to-r from-green-400 to-emerald-500 transition-all duration-500"

### `landing-next/src/components/fintech/FintechHubDashboard.tsx` (8 strings)

- `between, items` → "flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 lg:flex-row lg:items-center"
- `grid` → "grid grid-cols-2 gap-4 lg:grid-cols-4"
- `grid` → "grid gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-2"
- `grid` → "grid gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-5 sm:grid-cols-4"
- `between, items` → "flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
- `items, base` → "flex items-center gap-2 text-base font-semibold text-white"
- `items, between` → "rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200 flex items-center justify-between gap-2"
- `items, between` → "flex items-center justify-between py-2.5"

### `landing-next/src/components/ide/ElectroGravitationalTopology3D.tsx` (8 strings)

- `items, between` → "flex flex-wrap items-center justify-between gap-4 mb-4 border-b border-slate-800/80 pb-4"
- `grid` → "grid grid-cols-1 lg:grid-cols-3 gap-6"
- `items, active` → "lg:col-span-2 relative bg-slate-950/70 border border-slate-800 rounded-lg overflow-hidden flex items-center justify-center min-h-[380px] cursor-grab active:curs"
- `between, items` → "flex justify-between items-center text-slate-300"
- `between, items` → "flex justify-between items-center text-slate-300 pt-1"
- `between, items` → "flex justify-between items-center text-slate-300"
- `between, items` → "flex justify-between items-center text-slate-300"
- `grid` → "grid grid-cols-3 gap-1.5"

### `landing-next/src/components/ide/SettingsPanel.tsx` (8 strings)

- `not, select` → "button:not(:disabled), input:not(:disabled), select:not(:disabled)"
- `items, between, from` → "flex items-center justify-between border-b border-slate-800 bg-gradient-to-r from-slate-900 to-transparent px-4 py-3"
- `focus` → "rounded p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400"
- `items, between` → "mb-4 flex items-center justify-between gap-4 text-xs text-slate-300"
- `grid` → "grid grid-cols-1 gap-2 sm:grid-cols-2"
- `items, between` → "flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800/70"
- `items, between` → "flex items-center justify-between gap-4 text-xs text-slate-300"
- `focus` → "rounded bg-blue-600 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:o"

### `landing-next/src/components/ide/TechRadarPanel.tsx` (8 strings)

- `items, between` → "flex items-center justify-between h-8 px-3 border-b border-white/[0.08] bg-[#0F1422] shrink-0"
- `items, between` → "flex items-center justify-between mb-2"
- `items, start` → "flex items-start justify-around gap-1"
- `items, start, between` → "flex items-start justify-between gap-2 mb-1.5"
- `items, start` → "flex items-start gap-1.5"
- `items, start` → "flex items-start gap-1.5"
- `items, start, between` → "flex items-start justify-between gap-1"
- `items, between` → "shrink-0 flex items-center justify-between px-3 py-1 border-t border-slate-800/60 bg-[#090D16]"

### `landing-next/src/components/identity/components/VerificationSection.tsx` (8 strings)

- `public, key` → "PUBLIC KEY FINGERPRINT:"
- `items, start, between` → "flex items-start justify-between gap-4"
- `grid` → "grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono bg-zinc-950/70 p-3 rounded-lg border border-zinc-900"
- `break, all` → "text-emerald-400 break-all"
- `break, all` → "text-zinc-300 break-all"
- `break, all` → "text-zinc-300 break-all"
- `items, between` → "flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/60"
- `items, start, from` → "relative mt-6 p-4 rounded-lg bg-red-950/20 border border-red-900/50 flex items-start gap-3 animate-enter-from-top"

### `landing-next/src/components/sections/HeroInnovation.tsx` (8 strings)

- `control, datos` → "Conoce cómo ByeBut aborda la seguridad y el control de datos."
- `grid, items` → "grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center"
- `items, start` → "pt-2 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4"
- `items, start` → "pt-6 flex flex-wrap items-center justify-center lg:justify-start gap-x-4 gap-y-2 text-xs text-zinc-500"
- `items, focus` → "text-xs font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1.5 transition-colors rounded focus-visible:outline-none focus-visible:"
- `items, between` → "flex items-center justify-between border-b border-zinc-800 pb-3 mb-4"
- `items, between` → "flex items-center justify-between text-xs text-zinc-400 mb-3"
- `grid` → "grid grid-cols-3 gap-2.5 text-center"

### `landing-next/src/components/service/ServiceDashboard.tsx` (8 strings)

- `items, between` → "flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-zinc-900/50 border border-zinc-800 p-6 rounded-2xl"
- `grid` → "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
- `between, all` → "bg-zinc-900/40 border border-zinc-800/80 p-5 rounded-2xl flex flex-col justify-between hover:border-zinc-700 transition-all"
- `items, between` → "flex items-center justify-between"
- `items, between` → "mt-4 flex items-baseline justify-between"
- `grid` → "grid grid-cols-1 lg:grid-cols-3 gap-6"
- `items, between` → "flex items-center justify-between mb-4"
- `items, between` → "mt-6 flex items-center justify-between text-xs text-zinc-500 pt-4 border-t border-zinc-800/60"

### `landing-next/src/hooks/useRealtime.test.ts` (8 strings)

- `property, and` → "property: exponential backoff is monotonic and bounded"
- `create, message, with, fields` → "should create authentication message with required fields"
- `not, data, token, and, account` → "should not include sensitive data beyond token and account_id"
- `with, fields` → "should structure events with required fields"
- `property, real` → "property: real-time events have consistent structure"
- `data` → "should accept diverse data payloads in event data"
- `connect, server` → "should connect to Rust sidecar server on port 8080"
- `support, connected` → "should support connected state"

### `landing-next/src/app/about/page.tsx` (7 strings)

- `public, screen` → "public-page min-h-screen bg-[#09090b] py-20"
- `grid` → "grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-12"
- `items, between` → "flex items-center justify-between mb-3"
- `items, between` → "flex items-center justify-between mb-3"
- `items, between` → "flex items-center justify-between mb-3"
- `items, between` → "flex items-center justify-between mb-3"
- `grid` → "grid md:grid-cols-2 gap-6 mb-8"

### `landing-next/src/app/admin/internal/predictions/page.tsx` (7 strings)

- `screen, items` → "min-h-screen flex items-center justify-center"
- `items, not` → "flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
- `items, not` → "flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-4"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
- `items, between` → "flex items-center justify-between p-4 bg-[#0B0F19] rounded-xl"

### `landing-next/src/app/admin/internal/predictions/validation/page.tsx` (7 strings)

- `items, start, between` → "flex items-start justify-between mb-4"
- `grid` → "grid grid-cols-2 md:grid-cols-5 gap-4 mb-4"
- `items, not` → "flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 border border-white/[0.08] disabled:bg-white/5 text-white rounded-xl transition-colors text-sm f"
- `screen, items` → "min-h-screen flex items-center justify-center"
- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-4"
- `items, between` → "flex items-center justify-between mb-4"
- `items, between` → "flex items-center justify-between px-4 py-3 bg-[#0B0F19] rounded-xl text-sm"

### `landing-next/src/app/admin/internal/valuation/ValuationDashboard.tsx` (7 strings)

- `items, between` → "flex flex-wrap items-center justify-between gap-4"
- `grid` → "grid grid-cols-2 gap-4 lg:grid-cols-4"
- `grid` → "grid gap-4 lg:grid-cols-3"
- `items, between` → "flex items-center justify-between text-xs"
- `items, between` → "flex items-center justify-between text-xs"
- `items, between` → "flex items-center justify-between text-xs"
- `items, between` → "flex items-center justify-between text-xs"

### `landing-next/src/app/admin/page.tsx` (7 strings)

- `error, access` → "[Admin] Error checking admin access:"
- `screen, items` → "min-h-screen flex items-center justify-center bg-slate-900"
- `screen, items` → "min-h-screen flex items-center justify-center bg-slate-900"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-3"
- `items, between` → "flex items-center justify-between mb-4"
- `items, between` → "flex items-center justify-between p-3 bg-slate-700 rounded-lg"

### `landing-next/src/app/api/referrals/route.ts` (7 strings)

- `api, referrals, get, error` → "[API Referrals GET Error]:"
- `error, datos` → "Error al obtener datos de referidos"
- `api, referrals, error` → "[API Referrals claim insert error]:"
- `trial, status` → "id, trial_ends_at, trial_end_date, current_period_ends_at, status"
- `api, referrals, trial, failed` → "[API Referrals] trial extension failed:"
- `api, referrals, failed` → "[API Referrals] eco points grant failed:"
- `api, referrals, error` → "[API Referrals POST Error]:"

### `landing-next/src/app/checkout/failure/page.tsx` (7 strings)

- `screen, items` → "min-h-screen bg-red-50 flex items-center justify-center py-12 px-4"
- `items, start` → "flex items-start"
- `items, start` → "flex items-start"
- `items, start` → "flex items-start"
- `items, start` → "flex items-start"
- `focus` → "flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-gray-500 tr"
- `screen, items` → "min-h-screen bg-red-50 flex items-center justify-center"

### `landing-next/src/app/dashboard/casino/marketplace/page.tsx` (7 strings)

- `screen, from, items` → "min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center"
- `screen, from, items` → "min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center"
- `screen, from, items` → "min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center"
- `screen, from` → "min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
- `items, between` → "flex items-center justify-between mb-2"
- `grid` → "grid grid-cols-2 gap-2 text-sm"

### `landing-next/src/app/dashboard/esg-certificates/page.tsx` (7 strings)

- `error, esg` → "Error al generar certificado ESG"
- `screen, items` → "min-h-screen flex items-center justify-center"
- `screen, items` → "min-h-screen flex items-center justify-center"
- `items, start, between` → "flex items-start justify-between mb-4"
- `grid` → "grid grid-cols-2 gap-4 mb-4"
- `break, all` → "text-xs font-mono text-slate-300 break-all"
- `grid` → "grid grid-cols-2 gap-4 text-sm"

### `landing-next/src/app/dashboard/family/page.tsx` (7 strings)

- `items, between` → "flex flex-col md:flex-row md:items-center justify-between gap-4"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5"
- `grid` → "grid grid-cols-1 xl:grid-cols-2 gap-6"
- `grid` → "grid grid-cols-1 xl:grid-cols-2 gap-6"
- `items, between` → "flex items-center justify-between mb-5"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-4"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/app/dashboard/referrals/page.tsx` (7 strings)

- `items, between` → "flex items-center justify-between mb-2"
- `from, all` → "h-full bg-gradient-to-r from-[#238636] to-[#10B981] rounded-full transition-all duration-500"
- `screen, items` → "min-h-screen flex items-center justify-center bg-[#0D1117]"
- `grid` → "grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6"
- `from, items, all` → "shrink-0 bg-gradient-to-r from-[#1A5F1A] to-[#10B981] hover:opacity-90 text-white font-bold text-sm px-4 py-2.5 rounded-xl flex items-center gap-2 transition-al"
- `items, between` → "flex items-center justify-between p-3 rounded-xl bg-slate-800/50 border border-slate-700/40"
- `from, items` → "w-8 h-8 rounded-full bg-gradient-to-br from-slate-600 to-slate-800 flex items-center justify-center"

### `landing-next/src/app/dashboard/tv-fleet/page.tsx` (7 strings)

- `error, fleet` → "Error obteniendo el fleet de la organización"
- `error, fleet` → "Error inesperado obteniendo el fleet"
- `get, api, fleet` → "GET /api/v1/smart-tv/org/:orgId/fleet + /api/v1/smart-tv/:id/stats"
- `error, export` → "Error generando el export"
- `items, between` → "flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
- `focus` → "bg-[#151B2E] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-emerald-500/40"
- `grid` → "grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3"

### `landing-next/src/app/dashboard/zkp/page.tsx` (7 strings)

- `items, between` → "flex items-center justify-between"
- `grid` → "max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8"
- `focus` → "w-full bg-slate-900/60 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
- `items, between` → "flex items-center justify-between mb-6"
- `break, all` → "text-indigo-300 break-all"
- `break, all` → "text-emerald-300 break-all"
- `break, all` → "text-amber-300 break-all"

### `landing-next/src/app/failure/page.tsx` (7 strings)

- `screen, items` → "min-h-screen bg-red-50 flex items-center justify-center py-12 px-4"
- `items, start` → "flex items-start"
- `items, start` → "flex items-start"
- `items, start` → "flex items-start"
- `items, start` → "flex items-start"
- `focus` → "flex-1 bg-red-600 text-white py-3 rounded-lg font-semibold hover:bg-red-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-red-500 transiti"
- `focus` → "flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-gray-500 tr"

### `landing-next/src/app/families/page.tsx` (7 strings)

- `focus` → "bg-emerald-500 text-zinc-950 px-8 py-4 rounded-lg font-semibold hover:bg-emerald-400 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald"
- `focus` → "border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white "
- `grid` → "grid sm:grid-cols-2 lg:grid-cols-3 gap-6"
- `grid` → "grid md:grid-cols-2 lg:grid-cols-4 gap-6"
- `grid` → "grid md:grid-cols-4 gap-6 text-center"
- `focus` → "bg-emerald-500 text-zinc-950 px-8 py-4 rounded-lg font-semibold hover:bg-emerald-400 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald"
- `focus` → "border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white "

### `landing-next/src/app/for-business/page.tsx` (7 strings)

- `for, business, esg` → "ByeBut for Business \| Eficiencia energética + ESG + Bienestar digital"
- `esg, reporting` → "ESG reporting"
- `for, business` → "ByeBut for Business"
- `esg, reporting, nfts, dashboards` → "Bienestar de equipos, ESG reporting y NFTs de reconocimiento para empleados. Dashboards por rol ya en producción."
- `grid` → "mt-6 grid gap-4 sm:grid-cols-3"
- `items, between` → "flex items-center justify-between"
- `grid` → "mt-8 grid gap-6 lg:grid-cols-3"

### `landing-next/src/app/mobile/page.tsx` (7 strings)

- `recent, alerts` → "Recent Alerts"
- `failed, devices` → "[Mobile] Failed to fetch devices:"
- `items, between` → "sticky top-0 z-50 bg-[#09090b] border-b border-gray-800 px-4 py-3 flex items-center justify-between"
- `items, between` → "w-full flex items-center justify-between bg-gray-900 px-3 py-2 rounded-lg text-sm touch-target"
- `select, device` → "Select Device"
- `grid` → "grid grid-cols-2 gap-3"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/app/pending/page.tsx` (7 strings)

- `screen, items` → "min-h-screen bg-yellow-50 flex items-center justify-center py-12 px-4"
- `items, start` → "flex items-start"
- `items, start` → "flex items-start"
- `items, start` → "flex items-start"
- `items, start` → "flex items-start"
- `focus` → "flex-1 bg-yellow-600 text-white py-3 rounded-lg font-semibold hover:bg-yellow-700 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-yellow-500"
- `focus` → "flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-gray-500 tr"

### `landing-next/src/app/schools/page.tsx` (7 strings)

- `control, esg` → "ByeBut Escuelas \| Control de Dispositivos + Bienestar Estudiantil + ESG"
- `focus` → "bg-emerald-500 text-zinc-950 px-8 py-4 rounded-lg font-semibold hover:bg-emerald-400 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald"
- `focus` → "border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white "
- `grid` → "grid md:grid-cols-3 gap-8"
- `grid` → "grid md:grid-cols-2 lg:grid-cols-4 gap-6"
- `grid` → "grid md:grid-cols-4 gap-6 text-center"
- `focus` → "border-2 border-white text-white px-8 py-4 rounded-lg font-semibold hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-white "

### `landing-next/src/components/auth/authentication-form.tsx` (7 strings)

- `screen, between, select` → "min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between p-4 relative overflow-hidden font-sans select-none"
- `items, between` → "relative z-10 max-w-4xl mx-auto w-full py-4 flex items-center justify-between"
- `items, start` → "flex items-start gap-3"
- `grid` → "grid grid-cols-2 gap-2"
- `items, between` → "flex items-center justify-between w-full mb-1"
- `items, between` → "flex items-center justify-between mb-1.5"
- `items, between` → "flex items-center justify-between text-[10px] text-zinc-400"

### `landing-next/src/components/dashboard/dashboard/ByeButEcosystemGateway.tsx` (7 strings)

- `items, between` → "relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800/80"
- `grid` → "relative z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-6"
- `items, between` → "flex items-center justify-between mb-3"
- `all, items, between` → "w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all flex items-center justify-between group-hover:bg-[#1"
- `items, between` → "relative z-10 mt-6 p-4 rounded-2xl bg-[#161B22]/80 border border-[#1A5F1A]/30 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs"
- `all, items` → "px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold transition-all flex items-center gap-1.5"
- `all, items` → "px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black transition-all flex items-center gap-1.5"

### `landing-next/src/components/dashboard/dashboard/PermissionRequestSystem.tsx` (7 strings)

- `items, between` → "flex items-center justify-between"
- `items, not` → "bg-white/20 rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2 opacity-60 cursor-not-allowed"
- `items, start, between` → "flex items-start justify-between"
- `items, start` → "flex items-start gap-3"
- `items, between` → "flex items-center justify-between mb-6"
- `focus` → "w-full px-3 py-2 border border-white/[0.12] rounded-lg bg-white/[0.04] text-white placeholder:text-slate-500 focus:ring-2 focus:ring-indigo-500 focus:border-tra"
- `focus` → "w-full px-3 py-2 border border-white/[0.12] rounded-lg bg-white/[0.04] text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"

### `landing-next/src/components/ide/EnergyDiscoveryLabPanel/index.tsx` (7 strings)

- `esg, export, failed` → "ESG export failed"
- `grid` → "grid grid-cols-2 gap-2"
- `grid` → "grid grid-cols-2 gap-2"
- `grid` → "grid grid-cols-2 gap-2"
- `your, energy` → "Paste your code here to analyze energy patterns..."
- `grid` → "grid grid-cols-2 gap-1 text-[10px] text-slate-400"
- `break, all` → "font-mono text-[9px] break-all"

### `landing-next/src/components/ide/generator/GeneratorForm.tsx` (7 strings)

- `customize, your` → "Customize Your App"
- `between, items` → "flex justify-between items-center mb-6"
- `focus` → "w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:border-transparent"
- `your, and` → "Describe your app's purpose and goals"
- `focus` → "w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:border-transparent"
- `focus` → "w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-600 focus:border-transparent"
- `grid` → "grid grid-cols-2 gap-4"

### `landing-next/src/components/ide/IDEDesignSystem.tsx` (7 strings)

- `all, select` → "transition-all duration-100 select-none"
- `focus` → "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500/60"
- `all, select` → "font-medium transition-all duration-100 select-none"
- `focus` → "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500/60"
- `items, between` → "flex items-center justify-between h-8 px-3 border-b border-white/[0.08] bg-[#0F1422] shrink-0"
- `items, select` → "relative z-30 flex items-center h-6 px-3 pl-8 gap-3 border-t border-white/[0.08] bg-[#0A0E18] text-[10px] font-mono text-slate-400 select-none shrink-0 overflow"
- `items, select` → "flex flex-col items-center justify-center gap-3 p-6 text-center select-none"

### `landing-next/src/components/kyc/SOWSOFUpload.tsx` (7 strings)

- `focus` → "w-full px-4 py-2 border border-zinc-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-emerald-500"
- `items, between` → "flex items-center justify-between mb-4"
- `focus` → "w-full px-4 py-2 border border-zinc-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-emerald-500"
- `items, start` → "flex items-start gap-2"
- `items, start` → "flex items-start gap-2"
- `items, start` → "flex items-start gap-2"
- `items, start` → "flex items-start gap-2"

### `landing-next/src/components/marketplace/RarityBreakdown.tsx` (7 strings)

- `your, nfts` → "Rarity breakdown of your NFTs"
- `dark` → "bg-zinc-900 text-gray-700 border border-zinc-700 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600"
- `dark` → "bg-blue-100 text-blue-700 border border-blue-300 dark:bg-blue-900 dark:text-blue-300 dark:border-blue-700"
- `dark` → "bg-purple-100 text-purple-700 border border-purple-300 dark:bg-purple-900 dark:text-purple-300 dark:border-purple-700"
- `dark` → "bg-yellow-100 text-yellow-700 border border-yellow-400 dark:bg-yellow-900 dark:text-yellow-300 dark:border-yellow-600"
- `items, between` → "flex items-center justify-between rounded-md bg-muted/50 px-3 py-2"
- `items, between` → "flex items-center justify-between px-1"

### `landing-next/src/components/sections/BlogListContainer.tsx` (7 strings)

- `grid, items` → "grid md:grid-cols-12 gap-6 p-8 md:p-12 items-center"
- `base, line` → "text-zinc-400 text-base md:text-lg leading-relaxed line-clamp-3"
- `items, between` → "flex flex-col md:flex-row gap-6 items-center justify-between p-6 rounded-xl bg-zinc-900 border border-zinc-800"
- `grid` → "grid md:grid-cols-2 lg:grid-cols-3 gap-8"
- `items, between` → "flex items-center justify-between"
- `display, line` → "text-xl font-bold font-display text-zinc-50 group-hover:text-emerald-400 transition-colors leading-tight line-clamp-2"
- `items, between` → "flex items-center justify-between text-zinc-500 text-[10px] font-semibold"

### `landing-next/src/components/swarm-intelligence/RecentAgentRuns.tsx` (7 strings)

- `grid` → "mt-4 grid gap-3 lg:grid-cols-2"
- `grid` → "mt-2 grid grid-cols-2 gap-2 text-xs"
- `grid` → "mt-2 grid grid-cols-2 gap-2 text-xs"
- `grid` → "mt-3 grid gap-x-5 gap-y-2 sm:grid-cols-2 xl:grid-cols-3"
- `items, between` → "flex items-center justify-between gap-3 text-xs"
- `items, between` → "mb-4 flex flex-wrap items-end justify-between gap-3"
- `items, between` → "flex flex-wrap items-center justify-between gap-2"

### `landing-next/src/components/video/ImageGenerator.tsx` (7 strings)

- `quality, marketing, images` → "Generate high-quality marketing images using AI"
- `failed, delete, image` → "Failed to delete image"
- `failed, delete, image` → "Failed to delete image"
- `the, image, you` → "Describe the image you want to generate..."
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-4"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
- `items, between` → "flex items-center justify-between text-xs text-zinc-400"

### `landing-next/src/lib/cache/bicc-webpack-artifact-plugin.test.ts` (7 strings)

- `was, not` → "Webpack plugin was not applied"
- `not, register` → "Webpack plugin did not register a processAssets hook"
- `stores, content, and` → "stores content-addressed assets and a build manifest, deduplicating identical assets"
- `failed, reporting` → "rejects a failed BICC write instead of reporting a successful cache operation"
- `with, warning` → "skips unreadable SizeOnlySource assets with a warning"
- `content, and, this, not` → "Content and Map of this Source is not available"
- `and, for` → "requires HTTPS and bearer auth for a non-loopback cache endpoint"

### `landing-next/src/app/admin/internal/ai/page.tsx` (6 strings)

- `items, between` → "flex flex-col md:flex-row md:items-center justify-between gap-4"
- `grid` → "grid grid-cols-1 md:grid-cols-4 gap-4"
- `grid` → "grid grid-cols-1 lg:grid-cols-3 gap-6"
- `focus` → "w-full p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 text-white text-xs focus:ring-2 focus:ring-cyan-500 outline-none resize-none"
- `items, between` → "flex items-center justify-between"
- `items, between` → "p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between text-xs"

### `landing-next/src/app/admin/internal/component-library/page.tsx` (6 strings)

- `screen, base` → "min-h-screen bg-bg-base text-text-primary p-lg"
- `items, between` → "flex items-center justify-between gap-lg"
- `grid` → "grid grid-cols-1 md:grid-cols-2 gap-lg"
- `grid` → "grid grid-cols-1 lg:grid-cols-2 gap-lg"
- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-lg"
- `grid` → "grid grid-cols-2 md:grid-cols-3 gap-md"

### `landing-next/src/app/admin/internal/predictions/components/DomainMetricsCard.tsx` (6 strings)

- `items, between` → "flex items-center justify-between mb-4"
- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/app/api/checkout/route.ts` (6 strings)

- `monthly, annual` → "billingCycle debe ser monthly o annual."
- `service, error` → "Payment service error"
- `failed, create` → "Failed to create checkout preference"
- `from, service` → "Invalid response from payment service"
- `please, try` → "Request timeout - Please try again"
- `server, error` → "Internal server error"

### `landing-next/src/app/blog/page.tsx` (6 strings)

- `video, studio` → "Video Studio"
- `public, screen` → "public-page min-h-screen bg-[#09090b] text-zinc-100 font-sans relative"
- `grid` → "grid md:grid-cols-3 gap-4"
- `items, all` → "mt-4 flex items-center gap-2 text-emerald-400 text-sm font-medium group-hover:gap-3 transition-all"
- `items, all` → "mt-4 flex items-center gap-2 text-emerald-400 text-sm font-medium group-hover:gap-3 transition-all"
- `items, all` → "mt-4 flex items-center gap-2 text-emerald-400 text-sm font-medium group-hover:gap-3 transition-all"

### `landing-next/src/app/components-showcase/page.tsx` (6 strings)

- `server, error` → "500 Server Error"
- `for, and, grids` → "Perfect for lists and card grids"
- `screen, dark` → "min-h-screen bg-zinc-950 dark:bg-gray-900"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8"
- `grid` → "grid grid-cols-1 md:grid-cols-2 gap-8"
- `dark, items` → "bg-zinc-900 dark:bg-gray-800 rounded-lg p-6 flex items-center gap-4"

### `landing-next/src/app/dashboard/marketplace/page.tsx` (6 strings)

- `reporting, esg` → "Capacidades de reporting ESG y MRV"
- `screen, from, items` → "min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center"
- `screen, from` → "min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
- `items, between` → "flex items-center justify-between mb-2"
- `items, between` → "flex items-center justify-between text-sm"

### `landing-next/src/app/partners/page.tsx` (6 strings)

- `public, screen` → "public-page min-h-screen bg-zinc-950"
- `between, items` → "flex justify-between items-center h-16"
- `grid` → "grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2"
- `items, start` → "flex items-start space-x-4"
- `between, items` → "flex justify-between items-center"
- `grid` → "grid grid-cols-2 gap-4"

### `landing-next/src/app/roi/RoiSimulator.tsx` (6 strings)

- `grid, items, start` → "grid lg:grid-cols-5 gap-6 items-start"
- `grid` → "grid grid-cols-2 gap-3"
- `items, start` → "bg-red-500/10 border border-red-500/30 rounded-2xl p-4 text-red-300 text-sm flex items-start gap-2"
- `grid` → "grid grid-cols-2 md:grid-cols-3 gap-3"
- `items, start, between` → "bg-[#111827] border border-zinc-800 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
- `items, start` → "text-[11px] text-zinc-500 leading-relaxed flex items-start gap-1.5"

### `landing-next/src/app/security/page.tsx` (6 strings)

- `public, screen` → "public-page min-h-screen bg-zinc-900 py-20"
- `items, start` → "flex items-start gap-3"
- `items, start` → "flex items-start gap-3"
- `items, start` → "flex items-start gap-3"
- `items, start` → "flex items-start gap-3"
- `grid` → "grid md:grid-cols-2 gap-4 mb-8"

### `landing-next/src/components/avatar3d/avatarForge.test.ts` (6 strings)

- `catalog, and` → "3D avatar catalog and forge"
- `the, new` → "includes the 3D character in new mint metadata only"
- `new, its, identity` → "gives each new 3D character its own conversational identity"
- `back, from` → "falls back safely from retired skin identifiers"
- `with, for, the, catalog` → "builds compact 3D rigs with expressive eyes for the full selection catalog"
- `version, for` → "preserves version 2 face geometry for existing mints"

### `landing-next/src/components/dashboard/CommandHub.tsx` (6 strings)

- `nft, blockchain` → "nft web3 miners blockchain"
- `health, status` → "sistema health status"
- `grid` → "grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5"
- `items, all` → "group relative flex items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 hover:border-white/[0.1] hover:bg-white/[0.04] transition-all duration-2"
- `items, between` → "flex items-center justify-between gap-2"
- `items, start` → "fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-sm pt-[12vh] px-4"

### `landing-next/src/components/dashboard/dashboard/FamilyChatSystem.tsx` (6 strings)

- `items, between` → "flex items-center justify-between mb-3"
- `focus` → "w-full pl-10 pr-4 py-2 bg-white/[0.06] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
- `items, between` → "p-4 border-b border-white/[0.08] flex items-center justify-between"
- `focus` → "flex-1 px-4 py-2 bg-white/[0.06] rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
- `items, start` → "flex items-start gap-3"
- `items, between` → "flex items-center justify-between mb-1"

### `landing-next/src/components/dashboard/DashboardShell.tsx` (6 strings)

- `video, studio` → "Video Studio"
- `panel, esg` → "Panel ESG"
- `supports, filter` → "sticky top-0 z-50 w-full border-b border-white/[0.08] bg-[#0A0E18]/95 backdrop-blur supports-[backdrop-filter]:bg-[#0A0E18]/60"
- `items, between` → "flex items-center justify-between px-4 h-14 border-b border-white/[0.08] shrink-0"
- `items, start, grid` → "container flex-1 items-start md:grid md:grid-cols-[220px_minmax(0,1fr)] md:gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-10"
- `video, studio` → "Video Studio"

### `landing-next/src/components/energy/EnergyAssetsPanel.tsx` (6 strings)

- `focus` → "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus-visible:outline focus-visible:outline-2 focus-vi"
- `api, energy, items` → "La respuesta de /api/v1/energy/items no tiene un formato válido."
- `between, items` → "flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
- `items, start` → "flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs text-slate-400"
- `grid` → "grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 md:grid-cols-3"
- `focus` → "overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400"

### `landing-next/src/components/games/GamesLandingClient.tsx` (6 strings)

- `server` → "Publicamos server_seed_commit = blake3(server_seed) antes de la primera jugada. El seed queda sellado."
- `items, all` → "inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold uppercase tracking-wider text-zinc-950 transition-all group-hover:brightness-110"
- `items, between` → "mb-8 flex items-end justify-between gap-4"
- `grid` → "grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
- `grid` → "grid gap-4 sm:grid-cols-3"
- `items, base` → "mt-2 flex items-center gap-2 text-base font-bold text-white"

### `landing-next/src/components/ide/NeuralMediaStudioPanel/MotionBrush.tsx` (6 strings)

- `items, between` → "flex items-center justify-between px-5 py-3 border-b border-slate-800 shrink-0"
- `grid` → "grid grid-cols-4 gap-1.5"
- `items, between` → "flex items-center justify-between mb-2"
- `items, between` → "flex items-center justify-between mb-2"
- `focus` → "flex-1 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200 text-[11px] focus:outline-none focus:ring-1 focus:ring-violet-500"
- `items, between` → "flex items-center justify-between px-5 py-3 border-t border-slate-800 shrink-0 bg-slate-900/40"

### `landing-next/src/components/identity/components/IdentityPreview.tsx` (6 strings)

- `items, start` → "flex items-center justify-center lg:justify-start gap-4 text-xs text-zinc-500 font-mono"
- `between, items, start` → "relative z-20 flex justify-between items-start"
- `items, between` → "relative z-20 flex items-center justify-between mt-4"
- `from, items` → "w-12 h-9 rounded bg-zinc-900 from-yellow-200 to-yellow-600 opacity-80 border border-yellow-400/50 flex items-center justify-center overflow-hidden"
- `between, items` → "flex justify-between items-end"
- `break, all` → "font-mono text-[9px] text-white/50 max-w-[200px] break-all"

### `landing-next/src/components/kyc/DocumentUpload.tsx` (6 strings)

- `focus` → "w-full px-4 py-2 border border-zinc-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-emerald-500"
- `items, start` → "flex items-start gap-2"
- `items, start` → "flex items-start gap-2"
- `items, start` → "flex items-start gap-2"
- `items, start` → "flex items-start gap-2"
- `items, start` → "flex items-start gap-2"

### `landing-next/src/components/marketplace/NFTCard.tsx` (6 strings)

- `dark` → "bg-zinc-900 text-gray-700 border-zinc-700 dark:bg-gray-800 dark:text-gray-300"
- `dark` → "bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-900 dark:text-blue-300"
- `dark` → "bg-purple-100 text-purple-700 border-purple-300 dark:bg-purple-900 dark:text-purple-300"
- `dark` → "bg-yellow-100 text-yellow-700 border-yellow-400 dark:bg-yellow-900 dark:text-yellow-300"
- `items, select` → "flex h-full w-full items-center justify-center text-4xl select-none"
- `items, start, between` → "flex items-start justify-between gap-1"

### `landing-next/src/components/payment/CardPaymentForm.tsx` (6 strings)

- `error, token` → "[CardForm] Error creating card token:"
- `items, between` → "flex items-center justify-between mb-6"
- `between, items` → "flex justify-between items-center"
- `items, start` → "bg-red-50 border border-red-200 rounded-lg p-4 mb-6 flex items-start gap-3"
- `items, start` → "bg-green-50 border border-green-200 rounded-lg p-4 mb-6 flex items-start gap-3"
- `loaded, the` → "Mercado Pago SDK can only be loaded in the browser"

### `landing-next/src/components/sections/TrustBuilders.tsx` (6 strings)

- `panel, datos` → "El panel familiar está en demostración y todavía no muestra datos de dispositivos."
- `control, real` → "La conexión y el control real de dispositivos aún no están disponibles en esta vista."
- `control, datos` → "Disponible self-hosted para control total de datos corporativos"
- `real, display` → "Métricas en tiempo real por display y zona"
- `pay, per, savings` → "Modelo pay-per-savings: se factura según la energía medida como ahorrada"
- `grid` → "grid md:grid-cols-2 lg:grid-cols-4 gap-5"

### `landing-next/src/components/sports/SportsHubDashboard.tsx` (6 strings)

- `error, sports` → "Error cargando Sports."
- `items, between` → "flex flex-col gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-center md:justify-between"
- `grid` → "grid grid-cols-1 gap-4 sm:grid-cols-3"
- `grid` → "grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-5"
- `grid` → "grid grid-cols-1 gap-6 md:grid-cols-2"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/swarm-intelligence/SwarmMetricsOverview.tsx` (6 strings)

- `items, between` → "mb-5 flex flex-wrap items-end justify-between gap-3"
- `grid` → "grid grid-cols-2 gap-3 xl:grid-cols-4"
- `grid` → "mt-5 grid gap-4 xl:grid-cols-2"
- `grid, items` → "grid grid-cols-[minmax(105px,150px)_1fr_auto] items-center gap-3"
- `grid, items` → "grid grid-cols-[minmax(105px,150px)_1fr_auto] items-center gap-3"
- `items, between` → "mb-3 flex flex-wrap items-end justify-between gap-2"

### `landing-next/src/lib/referrals.test.ts` (6 strings)

- `sends, and` → "sends an authenticated claim and accepts a successful response"
- `the, server, referral` → "returns invalid when the server rejects an unknown referral code"
- `for, referral` → "returns invalid for a malformed referral code"
- `not, referral` → "does not treat an unrelated missing route as an invalid referral"
- `referral, failed, with, status` → "Referral claim failed with status 404"
- `referral, failed, with, status` → "Referral claim failed with status 503"

### `landing-next/src/lib/solana/byeTokenSpec.ts` (6 strings)

- `token, verified, the` → "Utility token earned through verified Proof of Disconnect (PoD) — the digital wellness standard."
- `buy, back` → "Automated buy-back via Jupiter DEX + SPL burn instruction."
- `token` → "Inicializa el token $BYE con extensiones Token-2022."
- `buy, back, tokens` → "Ejecuta buy-back semanal con fondos del treasury y quema los tokens."
- `the, tokens` → "Only the PoD Verifier can mint $BYE tokens."
- `balance, for` → "Insufficient $BYE balance for staking."

### `landing-next/src/test/family-integrity.test.ts` (6 strings)

- `family, profile, integration` → "family profile integration"
- `child, profiles, the, not` → "routes child profiles to the Express backend, not the Rust sidecar"
- `profiles, the` → "renders profiles returned by the authenticated backend endpoint"
- `api, error, children` → "shows an API error instead of substituting sample children"
- `the, family, dashboard, with, real, status` → "renders the family dashboard with real DRP status"
- `failures, system, status` → "shows backend failures instead of inventing a system status"

### `landing-next/src/app/admin/internal/debt-technical/page.tsx` (5 strings)

- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"
- `grid` → "grid grid-cols-1 lg:grid-cols-2 gap-4"
- `break, all` → "font-mono text-xs break-all"
- `break, all` → "font-mono text-xs break-all"
- `break, all` → "font-mono text-xs break-all"

### `landing-next/src/app/admin/internal/kyc/KYCContent.tsx` (5 strings)

- `error, kyc, status` → "Error fetching KYC status:"
- `screen, items` → "min-h-screen flex items-center justify-center bg-[#0B0F19]"
- `screen, items` → "min-h-screen flex items-center justify-center bg-[#0B0F19]"
- `items, start` → "flex items-start gap-4"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/app/api/auth/login/route.ts` (5 strings)

- `login, service, key` → "[Login Route] MFA admin client no configurado (SUPABASE_SERVICE_ROLE_KEY/SUPABASE_SECRET_KEY) — no se puede determinar MFA; login sin challenge (degradado)"
- `login, device` → "[Login Route] Usuario con MFA habilitado pero MFA_CHALLENGE_SECRET/DEVICE_JWT_SECRET ausente — login rechazado (fail-closed)"
- `login` → "[Login Route] No se pudo crear el challenge MFA para usuario con MFA habilitado — login rechazado (fail-closed):"
- `login` → "[Login Route] MFA check falló (no se pudo determinar si el usuario tiene MFA); login continúa sin segundo factor:"
- `login, error` → "[Login Route] Error:"

### `landing-next/src/app/api/payments/family-subscription-with-card/route.ts` (5 strings)

- `family, with, token` → "[Frontend] Processing family subscription with card token:"
- `failed, create, family, with, token` → "Failed to create family subscription with card token"
- `family, with, token` → "[Frontend] Family subscription with card token created successfully"
- `error, family, with, token` → "[Frontend] Error creating family subscription with card token:"
- `failed, create, family, with, token` → "Failed to create family subscription with card token"

### `landing-next/src/app/beds/onepager/page.tsx` (5 strings)

- `carbon, apis` → "Las carbon APIs estiman; BEDS mide, reporta y verifica por dispositivo."
- `power, real` → "eco_dim, eco_bright, lock, power_off y curfew por horario. Atenuación real, no solo reporte."
- `grid` → "mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4"
- `grid` → "mt-3 grid grid-cols-3 gap-3 text-center"
- `items, between` → "flex flex-col gap-2 text-xs text-zinc-400 print:text-neutral-600 sm:flex-row sm:items-center sm:justify-between"

### `landing-next/src/app/code-clone-army/page.tsx` (5 strings)

- `online, offline` → "Validación online de licencia (30 días offline)"
- `screen, from` → "min-h-screen bg-zinc-900 from-zinc-950 via-zinc-900 to-emerald-950 text-white"
- `grid, items, start` → "grid md:grid-cols-2 gap-8 items-start"
- `items, start` → "flex items-start gap-3 text-zinc-200"
- `focus` → "w-full px-4 py-3 rounded-xl bg-zinc-900 border border-white/10 text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"

### `landing-next/src/app/community/page.tsx` (5 strings)

- `connect, sector` → "Connect con profesionales y organizaciones del sector de salud para privacidad y bienestar digital."
- `video, studio` → "Comunidad Video Studio"
- `public, screen` → "public-page min-h-screen bg-[#F7F8F7]"
- `video, studio` → "🎬 Video Studio"
- `items, start` → "flex items-start gap-3"

### `landing-next/src/app/dashboard/carbon/consumer/page.tsx` (5 strings)

- `failed, carbon` → "Failed to load carbon stats:"
- `items, between` → "flex items-center justify-between"
- `dark` → "border-red-200 bg-red-50 dark:bg-red-950 dark:border-red-800"
- `grid` → "grid gap-6 lg:grid-cols-2"
- `dark` → "bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800"

### `landing-next/src/app/dashboard/school/page.tsx` (5 strings)

- `items, between` → "flex flex-col md:flex-row md:items-center justify-between gap-4"
- `plan` → "} · plan ${institution.plan ??"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/app/dashboard/school/students/page.tsx` (5 strings)

- `items, between` → "flex items-center justify-between"
- `grid` → "grid gap-4 md:grid-cols-3"
- `items, between` → "flex flex-row items-center justify-between space-y-0 pb-2"
- `items, between` → "flex flex-row items-center justify-between space-y-0 pb-2"
- `items, between` → "flex flex-row items-center justify-between space-y-0 pb-2"

### `landing-next/src/app/ide/landing-preview/[sessionId]/page.tsx` (5 strings)

- `screen, items` → "min-h-screen bg-[#0B0F19] text-white flex flex-col items-center justify-center p-6"
- `screen, items` → "min-h-screen bg-[#0B0F19] text-white flex flex-col items-center justify-center p-6 text-center"
- `items, between` → "sticky top-0 z-50 bg-black/60 backdrop-blur-md border-b border-white/10 px-4 py-2 flex items-center justify-between text-xs"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-6"
- `grid` → "grid grid-cols-1 md:grid-cols-2 gap-6"

### `landing-next/src/app/manifest.ts` (5 strings)

- `dashboard, for, carbon, and, controls` → "Multi-tenant dashboard for digital wellness, carbon tracking, and parental controls"
- `view, dashboard, overview` → "View dashboard overview"
- `carbon, footprint` → "Carbon Footprint"
- `nft, marketplace` → "Browse NFT marketplace"
- `add, device` → "Add Device"

### `landing-next/src/app/roadmap/page.tsx` (5 strings)

- `panel, verify` → "Capa de identidad soberana: credenciales verificables, comprobantes privados y llaves de repuesto. Disponible en el panel y verificable en /verify."
- `public, screen` → "public-page min-h-screen bg-[#09090b] text-zinc-100"
- `display, base` → "font-display text-base font-semibold text-zinc-100"
- `display, base` → "font-display text-base font-semibold text-zinc-200"
- `display, base` → "font-display text-base font-semibold text-zinc-100 mb-1"

### `landing-next/src/app/tasacion/page.tsx` (5 strings)

- `accuracy, api` → "accuracy medido ML API"
- `api, key, accuracy` → "Proyecciones de dominio y evaluación de contexto de negocio por API key. Accuracy publicado y auditable, ensemble con aprendizaje por dimensión."
- `api, accuracy` → "API B2B de proyección y evaluación de dominio con accuracy medido. Predict one-shot por dominio, evaluación de contexto de negocio y métricas de precisión por d"
- `accuracy, real` → "¿El accuracy publicado es real?"
- `api, key, keys, service, panel, real` → "Por API key con quota mensual configurable. Las keys se emiten self-service desde la plataforma o el panel de organización. El uso se mide por clave en tiempo r"

### `landing-next/src/app/verify/agro/[org]/[lot]/page.tsx` (5 strings)

- `items, between` → "flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
- `items, between` → "flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2"
- `break, all` → "bg-neutral-950 p-3 rounded border border-neutral-800 text-emerald-400 break-all"
- `break, all` → "bg-neutral-950 p-3 rounded border border-neutral-800 text-neutral-300 break-all text-xs"
- `break, all` → "bg-neutral-950 p-3 rounded border border-neutral-800 text-neutral-400 break-all text-xs"

### `landing-next/src/components/blog/PredictedRecommendations.tsx` (5 strings)

- `grid` → "grid md:grid-cols-3 gap-6"
- `grid` → "grid md:grid-cols-3 gap-6"
- `items, between` → "flex items-center justify-between mb-3"
- `display, base, line` → "font-semibold font-display text-zinc-100 text-base group-hover:text-emerald-400 transition-colors line-clamp-2"
- `items, between` → "flex items-center justify-between text-zinc-500 text-[10px] pt-4 border-t border-zinc-800"

### `landing-next/src/components/dashboard/dashboard/AIInsightsPanel.tsx` (5 strings)

- `error, insights` → "Error al obtener insights. Por favor intenta nuevamente."
- `focus` → "flex-1 px-4 py-3 border border-white/[0.12] rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
- `not, items` → "px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
- `items, start` → "mb-4 p-4 bg-red-500/10 border border-red-500/30 rounded-lg flex items-start gap-3"
- `items, start, between` → "flex items-start justify-between mb-2"

### `landing-next/src/components/dashboard/dashboard/FamilyCalendarManager.tsx` (5 strings)

- `items, between` → "flex items-center justify-between"
- `items, not` → "bg-white/20 rounded-lg px-3 py-2 text-sm font-medium transition-colors flex items-center gap-2 opacity-60 cursor-not-allowed"
- `items, not` → "bg-white/20 rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2 opacity-60 cursor-not-allowed"
- `items, between` → "flex items-center justify-between mb-6"
- `items, start, between` → "flex items-start justify-between"

### `landing-next/src/components/dashboard/dashboard/NftSummaryPanel.tsx` (5 strings)

- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-4"
- `items, between, all` → "flex items-center justify-between p-4 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-slate-700 transition-all"
- `from, items` → "w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center text-lg"
- `items, all` → "inline-flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm rounded-xl transition-all"
- `all, items` → "flex-1 py-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-sm font-bold rounded-2xl text-center transition-all flex items-center ju"

### `landing-next/src/components/dashboard/marketplace/TasadorPanel.tsx` (5 strings)

- `focus` → "flex-1 rounded-xl bg-slate-900 border border-slate-700 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:ring-2 focus:ring-cyan-500 outline-none"
- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-3"
- `items, start` → "flex items-start gap-2 rounded-xl border border-emerald-900/40 bg-emerald-950/20 p-3"
- `items, between` → "flex items-center justify-between mb-1"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3"

### `landing-next/src/components/ide/BiologicalHealingPanel/PredictionPanel.tsx` (5 strings)

- `items, start` → "flex items-start gap-4"
- `items, start` → "bg-red-950/30 border border-red-800/60 rounded-lg p-4 flex items-start gap-3"
- `grid` → "grid grid-cols-2 gap-4"
- `grid` → "grid grid-cols-2 gap-4"
- `items, start` → "bg-orange-900/20 border border-orange-700 rounded-lg p-4 flex items-start gap-3"

### `landing-next/src/components/ide/casino/RouletteTable.tsx` (5 strings)

- `more, bets` → "no more bets"
- `grid` → "mb-1 grid grid-cols-12 gap-px"
- `grid` → "row-span-3 grid grid-rows-3 gap-px"
- `grid` → "mt-1 grid grid-cols-6 gap-px"
- `casino, more, bets` → "casino-no-more-bets rounded-xl border-2 border-red-400 bg-red-950/85 px-6 py-2.5 text-lg font-black uppercase tracking-[0.3em] text-red-200 shadow-[0_0_40px_rgb"

### `landing-next/src/components/ide/KnowledgeSynthesizerPanel/CostTracker.tsx` (5 strings)

- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-3"
- `items, between` → "flex items-center justify-between text-xs text-slate-400 mb-1"
- `items, between` → "flex items-center justify-between text-xs text-emerald-300/80 mb-1"
- `items, between` → "flex items-center justify-between text-xs text-purple-300/80 mb-1"
- `items, between` → "flex items-center justify-between text-xs text-slate-400 mb-1"

### `landing-next/src/components/ide/LocalRustPanel.tsx` (5 strings)

- `items, between` → "flex items-center justify-between gap-2"
- `grid` → "grid grid-cols-2 gap-3"
- `items, between` → "mb-3 flex items-center justify-between gap-3"
- `items, start` → "flex items-start gap-2 text-sm text-slate-200"
- `items, between` → "flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"

### `landing-next/src/components/ide/MultiversePanel.tsx` (5 strings)

- `items, between` → "flex items-center justify-between pb-4 border-b border-emerald-800/30"
- `grid` → "grid grid-cols-3 gap-3 my-4"
- `items, between` → "text-xs font-semibold text-slate-300 uppercase tracking-wide mb-2 flex items-center justify-between"
- `focus` → "flex-1 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
- `items, between` → "flex items-center justify-between p-2 rounded bg-slate-950/60 border border-slate-800/60 text-[11px] font-mono"

### `landing-next/src/components/ide/NeuralMediaStudioPanel/TimelineTab.tsx` (5 strings)

- `focus` → "flex-1 text-xs bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500"
- `focus` → "w-full text-xs bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 resize-none"
- `focus` → "w-full text-xs bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 resize-none"
- `video, items` → "aspect-video bg-slate-900 rounded-lg flex items-center justify-center text-xs text-slate-600"
- `video, items` → "aspect-video bg-slate-900 rounded-lg flex flex-col items-center justify-center gap-1 text-xs text-slate-600"

### `landing-next/src/components/kyc/SelfieCapture.tsx` (5 strings)

- `items, start` → "flex items-start gap-2"
- `items, start` → "flex items-start gap-2"
- `items, start` → "flex items-start gap-2"
- `items, start` → "flex items-start gap-2"
- `items, start` → "flex items-start gap-2"

### `landing-next/src/config/landings/casino-config.ts` (5 strings)

- `displays, casinos` → "Los displays 4K en casinos consumen enormes cantidades de energía. Eco-dimming inteligente reduce costos y huella de carbono sin afectar la experiencia."
- `displays, casinos` → "Los displays 4K en casinos consumen 150-200W cada uno, generando facturas energéticas masivas para operadores."
- `real, display` → "Métricas en tiempo real de consumo energético por display y por zona"
- `pay, per, savings` → "Modelo pay-per-savings según la energía medida como ahorrada"
- `pay, per, savings` → "Modelo pay-per-savings: pagás según la energía medida como ahorrada"

### `landing-next/src/contexts/auth-store.integration.test.ts` (5 strings)

- `store, integration` → "Auth Store (integration flow)"
- `with, user` → "should initialize with no user"
- `user, login` → "should set user on login"
- `user, logout` → "should clear user on logout"
- `update, user, profile` → "should update user profile"

### `landing-next/src/contexts/auth-store.test.ts` (5 strings)

- `login, with` → "should login successfully with valid credentials"
- `login, failure, with` → "should handle login failure with invalid credentials"
- `register, with, data` → "should register successfully with valid data"
- `not, real` → "does not authenticate until email confirmation provides a real session"
- `update, user, profile` → "should update user profile successfully"

### `landing-next/src/contexts/AuthContext.tsx` (5 strings)

- `sign, failed` → "Sign in failed"
- `sign, failed` → "Sign up failed"
- `sign, failed` → "Sign out failed"
- `update, failed` → "Password update failed"
- `profile, update, failed` → "Profile update failed"

### `landing-next/src/hooks/useGamification.ts` (5 strings)

- `failed, data` → "Failed to load gamification data"
- `failed, create` → "Failed to create challenge:"
- `failed, create` → "Failed to create reward request:"
- `failed, update, status` → "Failed to update reward status:"
- `failed, create, family, message` → "Failed to create family message:"

### `landing-next/src/hooks/useWebSocket.ts` (5 strings)

- `failed, send, message` → "[useWebSocket] Failed to send message:"
- `send, message, not, connected` → "[useWebSocket] Cannot send message, not connected. State:"
- `failed, message` → "[useWebSocket] Failed to parse message:"
- `connection, error` → "[useWebSocket] Connection error:"
- `failed, create` → "[useWebSocket] Failed to create WebSocket:"

### `landing-next/src/app/admin/internal/org-admin/create/page.tsx` (4 strings)

- `dark` → "p-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800"
- `dark` → "rounded-lg border border-white/[0.08] dark:border-gray-700 bg-[#151B2E] dark:bg-gray-900 p-6"
- `dark` → "rounded-lg border border-white/[0.08] dark:border-gray-700 bg-[#151B2E] dark:bg-gray-900 p-6"
- `dark` → "px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800 text-slate-100 dark:text-white font-medium transition-"

### `landing-next/src/app/admin/internal/page.tsx` (4 strings)

- `incident, error` → "Incident command: error rate, deploys correlacionados y timelines de triage."
- `swarm, intelligence` → "Swarm Intelligence"
- `agent, swarm, dashboard` → "AI Sovereign Orchestrator — multi-agent swarm dashboard."
- `grid` → "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"

### `landing-next/src/app/api/auth/mfa/challenge/route.ts` (4 strings)

- `login, sign` → "Login challenge expired — sign in again"
- `login, sign` → "Login challenge expired — sign in again"
- `service, not` → "MFA service not configured"
- `login, sign` → "Login challenge expired — sign in again"

### `landing-next/src/app/beds/badge/BadgeIssuer.tsx` (4 strings)

- `focus` → "w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-emerald-500/50 focus:outline-none"
- `grid` → "grid grid-cols-2 gap-3 text-sm sm:grid-cols-4"
- `break, all` → "mt-1 block break-all rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 font-mono text-xs text-cyan-300 hover:bg-emerald-500/10"
- `items, between` → "flex items-center justify-between gap-2"

### `landing-next/src/app/brand/page.tsx` (4 strings)

- `grid` → "grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8"
- `items, all` → "flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-white transition-all"
- `items, all` → "flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-orange-500 text-white hover:bg-orange-600 transition-all"
- `grid` → "grid grid-cols-3 gap-6"

### `landing-next/src/app/dashboard/enterprise/departments/page.tsx` (4 strings)

- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-3"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
- `items, start, between` → "flex items-start justify-between gap-2"

### `landing-next/src/app/dashboard/identity/page.tsx` (4 strings)

- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between rounded bg-slate-800/60 px-3 py-2 text-sm"
- `grid` → "grid gap-2 sm:grid-cols-2"
- `break, all` → "break-all font-mono text-cyan-200 underline"

### `landing-next/src/app/dashboard/school/classrooms/page.tsx` (4 strings)

- `items, between` → "flex items-center justify-between"
- `grid` → "grid gap-4 md:grid-cols-2 lg:grid-cols-3"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 gap-4"

### `landing-next/src/app/enterprise/page.tsx` (4 strings)

- `enterprise, esg, reporting, compliance` → "ByeBut Enterprise \| Bienestar Corporativo + ESG Reporting + Compliance"
- `esg, reporting` → "ESG reporting"
- `enterprise, esg` → "ByeBut Enterprise \| Bienestar Corporativo + ESG"
- `esg, reporting, compliance` → "Bienestar corporativo que mejora productividad con ESG reporting automático y compliance integrado."

### `landing-next/src/app/games/page.tsx` (4 strings)

- `games, play` → "Vitrina de ByeBut Games: tragamonedas, ruleta y crash games con RNG comprometido (commit-reveal), skins por tema y exportación en paquete para plataformas licen"
- `casino, games` → "casino games B2B"
- `slots, games` → "slots ruleta crash games"
- `slots, export, play` → "Slots, ruleta y crash con fairness verificable, skins por tema y export B2B. Play-money, para operadores licenciados."

### `landing-next/src/app/LandingPageClient.tsx` (4 strings)

- `items, between` → "flex items-center justify-between mb-3 pl-2"
- `display, base` → "font-display text-base font-bold text-zinc-100 mb-1.5 pl-2 tracking-tight group-hover:text-emerald-300 transition-colors"
- `items, all` → "mt-4 pl-2 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 opacity-80 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all"
- `public, screen` → "public-page antialiased relative bg-[#09090b] min-h-screen text-zinc-100"

### `landing-next/src/app/resources/page.tsx` (4 strings)

- `grid` → "grid md:grid-cols-2 lg:grid-cols-4 gap-5 mb-20"
- `items, all` → "mt-4 flex items-center gap-1.5 text-xs font-semibold text-emerald-400 opacity-0 group-hover:opacity-100 group-hover:gap-2.5 transition-all"
- `grid` → "grid sm:grid-cols-2 lg:grid-cols-3 gap-4"
- `items, all` → "group flex items-center gap-4 p-5 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-white/25 hover:bg-white/[0.05] transition-all"

### `landing-next/src/app/tech-startups/page.tsx` (4 strings)

- `grid` → "grid md:grid-cols-3 gap-8"
- `grid` → "grid md:grid-cols-2 lg:grid-cols-4 gap-6"
- `grid` → "grid md:grid-cols-4 gap-6 text-center"
- `grid` → "grid md:grid-cols-2 gap-8"

### `landing-next/src/components/admin/FinanceModule.tsx` (4 strings)

- `items, between` → "flex items-center justify-between"
- `items, start` → "bg-amber-900/20 border border-amber-700/40 rounded-xl p-4 flex items-start gap-3"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-4"
- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-3"

### `landing-next/src/components/admin/ReportsModule.tsx` (4 strings)

- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-4"
- `items, between` → "flex items-center justify-between text-sm"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/admin/RetentionModule.tsx` (4 strings)

- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-4"
- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-3"
- `items, start, between` → "bg-slate-900/60 rounded-lg p-4 flex items-start justify-between gap-4"

### `landing-next/src/components/agent/AgentTasksPanel.tsx` (4 strings)

- `cancel, failed` → "Cancel failed:"
- `grid` → "grid grid-cols-2 gap-2 sm:grid-cols-3"
- `focus` → "w-full rounded-lg border border-white/10 bg-[#0b0f14] px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/auth/auth-modal.tsx` (4 strings)

- `grid` → "grid gap-2 sm:grid-cols-3"
- `items, start, between` → "flex items-start justify-between gap-2"
- `items, between` → "flex items-center justify-between mb-1"
- `items, between` → "flex items-center justify-between text-[10px] text-zinc-400"

### `landing-next/src/components/carbon/CarbonMarketplacePanel.tsx` (4 strings)

- `between, items` → "flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
- `items, between` → "mb-3 flex flex-wrap items-center justify-between gap-2"
- `grid` → "mb-4 grid gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-3"
- `items, between` → "mb-3 flex flex-wrap items-center justify-between gap-2"

### `landing-next/src/components/dashboard/AntiBurnsRadarCard.tsx` (4 strings)

- `failed, data` → "Failed to load Anti-Burns Radar data:"
- `items, between` → "flex items-center justify-between border-b border-white/[0.08] pb-4 mb-4"
- `grid` → "grid grid-cols-1 md:grid-cols-2 gap-4 text-sm"
- `items, between` → "mt-4 pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"

### `landing-next/src/components/dashboard/dashboard/DataAnalyticsDashboard.tsx` (4 strings)

- `error, loading` → "[DataAnalyticsDashboard] Error loading metrics:"
- `items, between` → "flex items-center justify-between mb-6"
- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6"
- `items, between` → "flex items-center justify-between mb-2"

### `landing-next/src/components/dashboard/dashboard/DeviceEnrollmentWizard.tsx` (4 strings)

- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-4"
- `grid` → "grid grid-cols-2 gap-4"
- `items, between` → "flex items-center justify-between mb-6"
- `items, between` → "flex items-center justify-between mb-8"

### `landing-next/src/components/dashboard/dashboard/FamilyAgreementsSystem.tsx` (4 strings)

- `items, between` → "flex items-center justify-between"
- `items, not` → "bg-white/20 rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2 opacity-60 cursor-not-allowed"
- `items, start, between` → "flex items-start justify-between mb-3"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/dashboard/InnovationHubPanel.tsx` (4 strings)

- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between p-3 bg-background/50 rounded-lg border"
- `items, start, between` → "flex items-start justify-between"
- `items, start` → "flex items-start gap-4"

### `landing-next/src/components/dashboard/VerticalItemsDashboard.tsx` (4 strings)

- `between, items` → "flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center"
- `items, not` → "inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50"
- `grid` → "grid grid-cols-1 gap-4 sm:grid-cols-3"
- `grid` → "grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-5 md:grid-cols-2"

### `landing-next/src/components/ide/ContinuousLearningPanel.tsx` (4 strings)

- `api, predictions` → "Métricas observadas desde /api/v1/predictions/metrics."
- `items, start, between` → "flex items-start justify-between gap-3"
- `items, between` → "flex flex-wrap items-center justify-between gap-2"
- `grid` → "grid grid-cols-2 gap-2"

### `landing-next/src/components/ide/IDEPredictorBar.tsx` (4 strings)

- `items, between` → "px-3 py-2 border-b border-slate-700 flex items-center justify-between"
- `items, start` → "px-3 py-2 border-b border-slate-800 last:border-0 flex items-start gap-2"
- `items, select` → "flex items-center h-8 gap-2.5 px-3 bg-[#0C1020] border-b border-white/[0.07] select-none overflow-x-auto"
- `from, all` → "text-[10px] font-bold font-mono tracking-widest bg-gradient-to-r from-violet-400 to-blue-400 bg-clip-text text-transparent uppercase group-hover:from-violet-300"

### `landing-next/src/components/ide/localRust.contract.test.ts` (4 strings)

- `not, the` → "must not enter the evidence summary"
- `not, capability` → "does not claim read-only when a mutating capability is reported"
- `data, and` → "ignores malformed payload data and bounds imported text"
- `control, the, agent` → "routes control-plane through Express before the Rust agent wildcard"

### `landing-next/src/components/ide/RepairApprovalsPanel.tsx` (4 strings)

- `screen, select` → "h-full min-h-screen overflow-y-auto bg-[#0B0F19] text-slate-100 select-text"
- `items, between` → "flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-950/60 p-3"
- `items, start` → "m-3 flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-[12px] text-red-300"
- `items, between` → "mt-2 flex w-full items-center justify-between rounded bg-slate-950/60 px-2 py-1.5 text-left text-[11px] text-slate-400 hover:text-slate-200"

### `landing-next/src/components/ide/SelfPlayPanel.tsx` (4 strings)

- `items, between` → "flex items-center justify-between"
- `items, between` → "mb-2 flex items-center justify-between"
- `grid` → "mb-2 grid grid-cols-4 gap-1.5 text-center"
- `items, between` → "mb-2 flex items-center justify-between"

### `landing-next/src/components/kyc/KYCFlow.tsx` (4 strings)

- `error, kyc` → "Error submitting KYC:"
- `items, between` → "flex items-center justify-between mb-2"
- `items, between` → "flex items-center justify-between mb-2"
- `items, between` → "flex items-center justify-between mb-4"

### `landing-next/src/components/landings/VerticalLandingTemplate.tsx` (4 strings)

- `public, dark` → "public-page dark bg-[#09090b]"
- `focus` → "bg-emerald-500 text-zinc-950 px-8 py-4 rounded-lg font-semibold hover:bg-emerald-400 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald"
- `grid` → "grid md:grid-cols-3 gap-8"
- `grid` → "grid md:grid-cols-2 lg:grid-cols-4 gap-6"

### `landing-next/src/components/marketplace/CollectionGrid.tsx` (4 strings)

- `grid` → "grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
- `items, between` → "flex items-center justify-between"
- `grid` → "grid gap-6 xl:grid-cols-4"
- `grid` → "grid gap-4 sm:grid-cols-2 md:grid-cols-3"

### `landing-next/src/components/OrgSelector.tsx` (4 strings)

- `select, organization` → "Select organization"
- `items, dark` → "inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-900 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
- `dark` → "absolute top-full left-0 mt-2 w-64 rounded-lg border border-zinc-800 dark:border-gray-700 bg-zinc-900 dark:bg-gray-900 shadow-lg z-50"
- `dark` → "block w-full text-center px-3 py-2 rounded text-sm font-medium bg-zinc-900 dark:bg-gray-800 text-zinc-100 dark:text-gray-100 hover:bg-gray-200 dark:hover:bg-gra"

### `landing-next/src/components/payment/PaymentStatusCard.tsx` (4 strings)

- `error, status` → "Error fetching payment status:"
- `items, between` → "flex items-center justify-between mb-4"
- `grid` → "grid grid-cols-2 gap-4 text-sm"
- `grid` → "grid grid-cols-2 gap-4 text-sm"

### `landing-next/src/components/revenue/RevenueDashboard.tsx` (4 strings)

- `items, between` → "flex items-center justify-between"
- `items, between` → "h-48 flex items-end justify-between gap-2 pt-4"
- `from, all` → "w-full bg-zinc-900 from-emerald-600/30 to-emerald-400 rounded-t-sm transition-all duration-300 group-hover:from-emerald-600 group-hover:to-emerald-300"
- `grid` → "grid grid-cols-3 gap-3 pt-4 border-t border-zinc-800"

### `landing-next/src/components/sections/FAQ.tsx` (4 strings)

- `plan, free` → "¿El plan Free dura para siempre o tiene límite?"
- `items, between` → "mb-8 flex items-end justify-between gap-6"
- `grid` → "grid gap-2 md:grid-cols-2"
- `items, start, between, focus` → "flex w-full cursor-pointer items-start justify-between gap-4 rounded-xl px-5 py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-["

### `landing-next/src/components/sections/PricingExplorer.tsx` (4 strings)

- `grid` → "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
- `grid` → "grid-cols-1 md:grid-cols-3"
- `grid` → "grid-cols-1 md:grid-cols-2"
- `items, start` → "flex items-start gap-2.5"

### `landing-next/src/components/sections/SocialProofReal.tsx` (4 strings)

- `datos, control` → "Tus Datos, Tu Control"
- `datos, control` → "Datos de pacientes bajo tu control"
- `grid` → "grid grid-cols-1 sm:grid-cols-3 gap-5 mb-12"
- `grid` → "grid grid-cols-2 sm:grid-cols-4 gap-4"

### `landing-next/src/components/seo/StructuredData.tsx` (4 strings)

- `esg, reporting, compliance` → "Bienestar corporativo con ESG reporting y compliance"
- `plan, offline` → "El plan familiar incluye límites inteligentes, filtros de contenido, reportes de bienestar, recompensas por tiempo offline y soporte para hasta 4 niños."
- `esg, reporting` → "¿Ofrecen ESG reporting?"
- `enterprise, esg, compliance` → "Sí, ByeBut Enterprise incluye reportes ESG automáticos certificados, medición de CO₂ por dispositivo y compliance con frameworks internacionales."

### `landing-next/src/components/video/SovereignTimelineAndMotionBrush.tsx` (4 strings)

- `grid` → "grid grid-cols-1 lg:grid-cols-3 gap-6"
- `items, between` → "flex items-center justify-between"
- `items, between` → "flex items-center justify-between mb-3 text-xs text-zinc-400"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/video/VideoPlayer.tsx` (4 strings)

- `video, error` → "Video Load Error"
- `video, the` → "Unable to load video. The source may be unavailable or blocked by CORS."
- `play, video` → "Play video"
- `items, between` → "flex items-center justify-between text-white"

### `landing-next/src/hooks/useAgentTasks.ts` (4 strings)

- `failed, submit` → "Failed to submit task"
- `submit, error` → "[AgentTasks] submit error:"
- `failed, submit` → "Failed to submit engine task"
- `submit, error` → "[AgentTasks] engine submit error:"

### `landing-next/src/hooks/useSwarmIntelligence.ts` (4 strings)

- `error, status` → "Error fetching mesh status:"
- `error, status` → "Error fetching router status:"
- `error, agent` → "Error fetching agent metrics:"
- `error, panel` → "Error desconocido al actualizar el panel."

### `landing-next/src/lib/marketplace-client.ts` (4 strings)

- `dark` → "bg-gray-100 text-gray-700 border-gray-300 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600"
- `dark` → "bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700"
- `dark` → "bg-purple-100 text-purple-700 border-purple-300 dark:bg-purple-900/40 dark:text-purple-300 dark:border-purple-700"
- `dark` → "bg-yellow-100 text-yellow-700 border-yellow-400 dark:bg-yellow-900/40 dark:text-yellow-300 dark:border-yellow-600"

### `landing-next/src/lib/metrics.test.ts` (4 strings)

- `status, success` → "byebut_leads_submissions_total{status="success"}"
- `status, failure` → "byebut_leads_submissions_total{status="failure"}"
- `status, success` → "byebut_checkout_intents_total{status="success",method="mercadopago"}"
- `enterprise, corporate, plan` → "byebut_enterprise_inquiries_total{segment="corporate",plan="enterprise-startup"}"

### `landing-next/src/lib/pricing-view.test.ts` (4 strings)

- `family, plans, prices, pricing` → "family plans show chargeable prices (FAMILY_PRICING SSOT)"
- `family, prices` → "UYU uses native family prices"
- `schools, plans, from` → "schools plans from SSOT"
- `organizations, seat` → "organizations has seat tiers"

### `landing-next/src/app/admin/internal/settings/page.tsx` (3 strings)

- `screen, items` → "min-h-screen flex items-center justify-center bg-[#0B0F19]"
- `items, between` → "flex items-center justify-between"
- `focus` → "w-full mt-1 px-3 py-2 border border-white/[0.15] rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-[#0B0F19] text-slate-100"

### `landing-next/src/app/api/auth/mfa/challenge/sms/route.ts` (3 strings)

- `login, sign` → "Login challenge expired — sign in again"
- `service, not` → "MFA service not configured"
- `service, not` → "SMS service not configured"

### `landing-next/src/app/api/devices/route.ts` (3 strings)

- `failed, devices` → "Failed to fetch devices"
- `error, devices` → "Error fetching devices:"
- `failed, devices` → "Failed to fetch devices"

### `landing-next/src/app/api/ide/file/route.test.ts` (3 strings)

- `not, save, the` → "does not save when Nervio rejects the write intent"
- `not, saved` → "must not be saved"
- `workspace, and, the` → "reads workspace files and refuses paths outside the repository"

### `landing-next/src/app/api/payments/family-subscription/route.ts` (3 strings)

- `failed, create, family` → "Failed to create family subscription"
- `error, family` → "Error creating family subscription:"
- `failed, create, family` → "Failed to create family subscription"

### `landing-next/src/app/api/v1/nft/marketplace/route.ts` (3 strings)

- `error, marketplace, listings` → "Error fetching marketplace listings"
- `marketplace, error` → "[Marketplace POST] Error:"
- `marketplace, transaction, failed` → "Marketplace transaction failed"

### `landing-next/src/app/api/v1/nft/my-miners.spec.ts` (3 strings)

- `get, api, nft` → "GET /api/v1/nft/my-miners"
- `the, not, user, wallet` → "uses the authenticated owner, not caller-supplied user or wallet ids"
- `the, nft` → "returns unavailable instead of demo miners when the NFT schema is missing"

### `landing-next/src/app/api/v1/nft/stats/route.ts` (3 strings)

- `nft, data` → "[NFT Stats] Required data unavailable"
- `nft, error` → "[NFT Stats] Error:"
- `error, nft` → "Error fetching NFT stats"

### `landing-next/src/app/api/v1/settings/profile/route.ts` (3 strings)

- `failed, update, profile` → "Failed to update profile"
- `error, profile` → "Error updating profile:"
- `failed, update, profile` → "Failed to update profile"

### `landing-next/src/app/api/v1/settings/route.ts` (3 strings)

- `failed, settings` → "Failed to fetch settings"
- `error, settings` → "Error fetching settings:"
- `failed, settings` → "Failed to fetch settings"

### `landing-next/src/app/beds/badge/badgeData.ts` (3 strings)

- `energy, device` → "ENERGY EFFICIENCY DEVICE STANDARD"
- `energy, device` → "ENERGY EFFICIENCY DEVICE STANDARD"
- `energy, device` → "ENERGY EFFICIENCY DEVICE STANDARD"

### `landing-next/src/app/coppa/page.tsx` (3 strings)

- `datos, control` → "Acceder a todos los datos de control parental en cualquier momento"
- `children's, online, privacy` → "COPPA (Children's Online Privacy Protection Act - EE.UU.)"
- `public, screen` → "public-page min-h-screen bg-zinc-900 py-20"

### `landing-next/src/app/dashboard/carbon/activities/page.tsx` (3 strings)

- `carbon, enterprise, dashboard` → "Carbon Enterprise Dashboard"
- `items, between` → "flex items-center justify-between"
- `focus` → "px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"

### `landing-next/src/app/dashboard/enterprise/page.tsx` (3 strings)

- `items, between` → "flex flex-col md:flex-row md:items-center justify-between gap-4"
- `items, between` → "flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800/80"
- `grid` → "grid grid-cols-1 xl:grid-cols-2 gap-6"

### `landing-next/src/app/dashboard/family/components/InactiveRewardsPanel.tsx` (3 strings)

- `items, between` → "flex items-center justify-between mb-4"
- `grid` → "grid md:grid-cols-3 gap-4"
- `items, between` → "flex items-center justify-between text-sm bg-[#151B2E] p-2 rounded border border-white/[0.08]"

### `landing-next/src/app/energy/page.tsx` (3 strings)

- `energy, api` → "energy efficiency API"
- `device, carbon` → "device-level carbon accounting"
- `device, reporting` → "Scope 2 device reporting"

### `landing-next/src/app/ide/preview/[sessionId]/page.tsx` (3 strings)

- `the, mode` → "Live preview of the app being generated in Build Mode"
- `screen, items` → "min-h-screen bg-[#0B0F19] flex flex-col items-center justify-center text-slate-100 font-sans"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/app/resonance/page.tsx` (3 strings)

- `between, items` → "flex justify-between items-center mb-8 border-b border-white/10 pb-6"
- `grid` → "grid grid-cols-12 gap-8 flex-1 min-h-0"
- `mode, prediction` → "MODE: NON_LINEAR_PREDICTION"

### `landing-next/src/app/verify/[kind]/[ref]/page.tsx` (3 strings)

- `break, all` → "mt-2 text-zinc-400 font-mono text-sm break-all"
- `break, all` → "font-mono text-xs break-all text-cyan-300"
- `break, all` → "mt-2 block break-all rounded bg-black/40 p-3 text-xs text-cyan-300"

### `landing-next/src/components/admin/ExperimentsModule.tsx` (3 strings)

- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-4"
- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-3 mb-3 text-xs text-slate-400"

### `landing-next/src/components/admin/OperationsModule.tsx` (3 strings)

- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-4"
- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-2"

### `landing-next/src/components/agro/AgroAlertsPanel.tsx` (3 strings)

- `between, items, start` → "flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4"
- `focus` → "rounded-md border border-gray-300 px-3 py-1.5 text-sm bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
- `between, items, start` → "flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 rounded-lg border border-gray-200 bg-white shadow-sm hover:border-gray-300 transition-"

### `landing-next/src/components/auth/authentication-form.test.tsx` (3 strings)

- `error, for` → "should show validation error for invalid email"
- `error, for` → "should show validation error for short password"
- `select, user, register, mode` → "should select user type in register mode"

### `landing-next/src/components/avatar3d/DashboardAvatar.tsx` (3 strings)

- `dashboard, retail` → "el dashboard de retail y comercio"
- `dashboard, esg` → "el dashboard de sostenibilidad y reportes ESG"
- `dashboard, wallet` → "el dashboard de wallet y cripto"

### `landing-next/src/components/dashboard/carbon/CarbonOverview.tsx` (3 strings)

- `grid` → "grid grid-cols-3 gap-4"
- `items, between` → "flex items-center justify-between p-3 bg-muted rounded-lg"
- `grid` → "grid grid-cols-3 gap-3"

### `landing-next/src/components/dashboard/ClientVerticals.tsx` (3 strings)

- `video, studio` → "Video Studio"
- `grid` → "grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
- `items, between` → "flex items-center justify-between gap-2"

### `landing-next/src/components/dashboard/CommandPalette.tsx` (3 strings)

- `datos, dashboard` → "Recargar datos del dashboard"
- `items, start` → "fixed inset-0 z-50 flex items-start justify-center pt-[20vh]"
- `items, between` → "flex items-center justify-between px-4 py-2 border-t bg-muted/30"

### `landing-next/src/components/dashboard/CompassSummaryCard.tsx` (3 strings)

- `items, between` → "flex items-center justify-between mb-3"
- `grid` → "grid grid-cols-4 gap-2"
- `items, between` → "mt-3 flex items-center justify-between text-[11px]"

### `landing-next/src/components/dashboard/dashboard/OrganizationSynchronyPanel.tsx` (3 strings)

- `items, between` → "flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6"
- `items, between` → "flex items-center justify-between mb-4"
- `items, between` → "flex items-center justify-between mb-2"

### `landing-next/src/components/dashboard/dashboard/SpecialModesManager.tsx` (3 strings)

- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-2 md:grid-cols-3 gap-4"
- `items, between` → "flex items-center justify-between bg-amber-500/10 border border-amber-500/30 rounded-lg p-3"

### `landing-next/src/components/dashboard/OfficeMetricsPanel.tsx` (3 strings)

- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-3"
- `items, between` → "flex items-center justify-between mb-4"
- `grid` → "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3"

### `landing-next/src/components/dashboard/SystemOpsPanels.tsx` (3 strings)

- `items, between` → "flex items-center justify-between mb-4"
- `items, between` → "flex items-center justify-between mb-4 flex-wrap gap-2"
- `items, between` → "flex items-center justify-between mb-4 flex-wrap gap-2"

### `landing-next/src/components/dashboard/VerticalSpecificsPanel.tsx` (3 strings)

- `ticket, datos` → "Tiendas, ventas y ticket promedio — datos reales"
- `grid` → "mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4"
- `grid` → "mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4"

### `landing-next/src/components/dashboard/widgets/DeviceStatusWidget.tsx` (3 strings)

- `api, error` → "API error"
- `error, devices` → "[DeviceStatusWidget] Error fetching devices:"
- `items, between` → "flex items-center justify-between text-xs mb-3 px-1 py-1"

### `landing-next/src/components/dashboard/widgets/ScreenTimeWidget.tsx` (3 strings)

- `api, error` → "API error"
- `error, data` → "[ScreenTimeWidget] Error fetching data:"
- `items, between` → "flex items-end justify-between"

### `landing-next/src/components/ide/AutoDiscoveryPanel.tsx` (3 strings)

- `between, items` → "flex justify-between items-center mb-8"
- `grid` → "grid grid-cols-1 md:grid-cols-5 gap-4 mb-8"
- `between, items, start` → "flex justify-between items-start mb-4"

### `landing-next/src/components/ide/BiologicalHealingPanel/AuditLogTab.tsx` (3 strings)

- `next, public, enable` → "Set NEXT_PUBLIC_ENABLE_AUDIT=true to enable audit logs"
- `items, start` → "flex items-start gap-2"
- `items, between` → "flex items-center justify-between mb-4 px-4 pt-4"

### `landing-next/src/components/ide/casino/MinesGame.tsx` (3 strings)

- `items, between` → "flex flex-wrap items-center justify-between gap-3"
- `casino, active` → "casino-chip-pop rounded-xl border-2 px-6 py-3 text-sm font-black uppercase tracking-widest text-emerald-300 transition hover:brightness-125 active:scale-95"
- `casino, grid` → "casino-glass relative grid grid-cols-5 gap-2 rounded-2xl p-3"

### `landing-next/src/components/ide/DRPSmokeTestPanel.tsx` (3 strings)

- `items, between` → "mb-2 flex items-center justify-between"
- `items, start` → "flex items-start gap-1.5 text-[11px] text-red-300"
- `items, between` → "flex items-center justify-between rounded bg-slate-800/40 px-2.5 py-1.5 text-[10px]"

### `landing-next/src/components/ide/ideSearch.test.ts` (3 strings)

- `matches, and` → "matches ordered characters and favors consecutive matches"
- `and, parent` → "retains matching descendants and expands their parent folders"
- `the` → "returns the original tree when the query is empty"

### `landing-next/src/components/ide/MetricsDashboard.tsx` (3 strings)

- `items, between` → "flex items-center justify-between gap-2"
- `grid` → "grid grid-cols-2 gap-2"
- `grid` → "grid grid-cols-2 gap-2"

### `landing-next/src/components/ide/RelevanceBasedPanelOrdering.tsx` (3 strings)

- `failed, history` → "Failed to load usage history:"
- `failed, save, history` → "Failed to save usage history:"
- `items, between` → "flex items-center justify-between px-3 py-2 border-b border-slate-700"

### `landing-next/src/components/ide/SemanticSidebar.tsx` (3 strings)

- `items, select` → "flex w-full items-center gap-1.5 px-3 py-[5px] text-[10px] font-semibold uppercase tracking-widest text-slate-500 hover:text-slate-300 transition-colors select-"
- `between, items, select` → "flex h-full w-12 flex-col justify-between items-center py-2 bg-[#0B0F19] border-r border-white/[0.08] select-none shrink-0"
- `items, focus` → "flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors focus-visible:outline focus-visible:"

### `landing-next/src/components/ide/TerminalCommandPrediction.tsx` (3 strings)

- `prediction, error` → "Command prediction error:"
- `items, between` → "flex items-center justify-between px-3 py-2 border-b border-slate-700"
- `items, start` → "flex items-start gap-2"

### `landing-next/src/components/ide/useFeedbackLoop.test.ts` (3 strings)

- `prediction, accuracy, and` → "calculates prediction accuracy and helpfulness using only their own votes"
- `from, prediction, accuracy` → "keeps suggestion decisions separate from prediction accuracy"
- `for, and, per, feature` → "returns zero for unobserved categories and calculates per-feature rates"

### `landing-next/src/components/ide/useFeedbackLoop.ts` (3 strings)

- `failed, history` → "Failed to load feedback history:"
- `failed, save, history` → "Failed to save feedback history:"
- `submit, user, for` → "Submit user feedback for learning"

### `landing-next/src/components/ide/useUserStyleLearning.ts` (3 strings)

- `failed, user, profile` → "Failed to load user style profile:"
- `failed, save, user, profile` → "Failed to save user style profile:"
- `user, from` → "Analyze user coding style from samples"

### `landing-next/src/components/landings/VerticalROICalculator.tsx` (3 strings)

- `grid` → "grid md:grid-cols-2 gap-6 mb-8"
- `focus` → "w-full px-4 py-3 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
- `focus` → "w-full px-4 py-3 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"

### `landing-next/src/components/logistics/LogisticsHubDashboard.tsx` (3 strings)

- `items, between` → "flex flex-col gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-center md:justify-between"
- `grid` → "grid grid-cols-1 gap-4 sm:grid-cols-3"
- `grid` → "grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-4"

### `landing-next/src/components/payment/InvoiceGenerator.tsx` (3 strings)

- `error, loading` → "[InvoiceGenerator] Error loading invoices:"
- `items, start` → "bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3"
- `items, between` → "bg-zinc-900 border border-zinc-800 rounded-lg p-4 flex items-center justify-between"

### `landing-next/src/components/sections/FamilySchemeSection.tsx` (3 strings)

- `grid, items` → "relative z-10 grid lg:grid-cols-[1.3fr_1fr] gap-10 items-center"
- `grid` → "grid grid-cols-2 gap-3 pt-3 border-t border-zinc-800"
- `between, items` → "mt-6 pt-4 border-t border-zinc-800 flex justify-between items-center"

### `landing-next/src/components/sections/FooterPremium.tsx` (3 strings)

- `grid` → "grid grid-cols-1 md:grid-cols-6 gap-12 mb-16"
- `focus` → "bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500/50"
- `items, between` → "flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-400 font-mono mb-6"

### `landing-next/src/components/sections/PricingExplorer.test.tsx` (3 strings)

- `family, plans` → "renders family plans by default"
- `organizations, for, enterprise` → "renders organizations tables for enterprise segment"
- `schools, plans` → "renders schools plans"

### `landing-next/src/components/sections/VerticalPricingSection.tsx` (3 strings)

- `grid` → "md:grid-cols-2 xl:grid-cols-4"
- `items, start` → "flex items-start text-sm text-zinc-300"
- `grid` → "grid md:grid-cols-2 lg:grid-cols-4 gap-6"

### `landing-next/src/components/swarm-intelligence/ApprovalQueuePanel.tsx` (3 strings)

- `items, between` → "mb-4 flex items-center justify-between gap-3"
- `items, start, between` → "flex flex-wrap items-start justify-between gap-3"
- `break, all` → "mt-1 break-all text-xs text-zinc-500"

### `landing-next/src/components/tasacion/ForecastPanel.tsx` (3 strings)

- `items, between` → "flex items-center justify-between border-b border-zinc-800 pb-4"
- `grid` → "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
- `between, all` → "flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-zinc-950/40 p-4 transition-all hover:border-zinc-700"

### `landing-next/src/components/verticals/TierBHubDashboard.tsx` (3 strings)

- `items, between` → "flex flex-col gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-center md:justify-between"
- `grid` → "grid grid-cols-1 gap-4 sm:grid-cols-3"
- `grid` → "grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-4"

### `landing-next/src/components/video/VideoSearch.tsx` (3 strings)

- `focus` → "w-full pl-10 pr-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
- `focus` → "w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-blue-500"
- `grid` → "grid grid-cols-2 gap-4"

### `landing-next/src/contexts/auth-store.ts` (3 strings)

- `logout, failed` → "Logout failed"
- `profile, update, failed` → "Profile update failed"
- `profile, update, failed` → "Profile update failed"

### `landing-next/src/data/blogPosts.ts` (3 strings)

- `base, datos` → "Almacenamiento Cifrado Local: Base de datos local blindada con claves protegidas por el hardware de seguridad del dispositivo."
- `device, datos` → "Análisis profundo sobre la arquitectura Local-First de ByeBut: cómo protegemos a los menores con IA on-device sin almacenar datos en la nube."
- `device, real` → "Un modelo de lenguaje compacto on-device comprende el significado contextual: sabe si "estoy muriendo" se refiere a una expresión de risa o a una señal real de "

### `landing-next/src/data/commercialExecution.ts` (3 strings)

- `families, schools, enterprise, for` → "families first, then schools, then enterprise for early acquisition."
- `and` → "Track source, segment and CTA outcome. If CRM is off, keep local lead and mark as pending retention."
- `and, not` → "Nurture by intent and activation, not by volume alone."

### `landing-next/src/hooks/useLandingPredictor.ts` (3 strings)

- `families, control` → "Segmento families detectado - enfocar en control parental y bienestar"
- `enterprise, esg` → "Segmento enterprise detectado - enfocar en ESG y productividad"
- `failed, send` → "Failed to send feedback"

### `landing-next/src/hooks/useRustAuth.test.ts` (3 strings)

- `are, not, the, active` → "Rust auth endpoints are not mounted in the active runtime"
- `with, the, active` → "useRustAuth with the active runtime"
- `and, not, report, success` → "marks password validation unavailable and does not report a Rust success"

### `landing-next/src/lib/agentRouter.ts` (3 strings)

- `quality, and` → "Code quality analysis and technical debt tracking"
- `api, health` → "API health checks"
- `security, and` → "Security audit and vulnerability remediation"

### `landing-next/src/lib/api.test.ts` (3 strings)

- `the, api, for` → "keeps the API prefix for configured absolute backend URLs"
- `the, for, api` → "avoids duplicating the prefix for the same-origin API rewrite"
- `sends, the, api, with` → "sends authenticated IDE requests through the configured API with cookie credentials"

### `landing-next/src/lib/api.ts` (3 strings)

- `api, token, failed` → "[API] Token refresh failed:"
- `api, token, error` → "[API] Token refresh error:"
- `api, token` → "[API] 401 received, attempting token refresh..."

### `landing-next/src/lib/identity/client.ts` (3 strings)

- `identity, not` → "identity not found"
- `create, failed` → "create persona failed"
- `status, failed` → "reclaim status failed"

### `landing-next/src/lib/leadAttribution.test.ts` (3 strings)

- `and, campaign, from` → "extracts utm and campaign metadata from a url string"
- `campaign, parent, content, family, guide` → "?utm_source=linkedin&utm_medium=social&utm_campaign=parent-wellbeing&utm_content=hero-cta&ref=family-guide"
- `data, and, creates, campaign` → "summarizes source data and creates a stable campaign map"

### `landing-next/src/app/(auth)/layout.tsx` (2 strings)

- `dark, screen` → "dark relative min-h-screen flex flex-col bg-[#09090b] text-zinc-100 overflow-hidden"
- `items, between` → "relative z-10 max-w-6xl mx-auto w-full px-6 py-5 flex items-center justify-between"

### `landing-next/src/app/admin/internal/devices/page.tsx` (2 strings)

- `control, tvs` → "Control de Smart TVs"
- `items, between` → "flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"

### `landing-next/src/app/admin/internal/monitoring/page.tsx` (2 strings)

- `screen, items` → "min-h-screen flex items-center justify-center bg-[#0B0F19]"
- `screen, items` → "min-h-screen flex items-center justify-center bg-[#0B0F19]"

### `landing-next/src/app/admin/internal/swarm-intelligence/page.tsx` (2 strings)

- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-4 mb-8"
- `grid` → "grid grid-cols-1 lg:grid-cols-2 gap-6"

### `landing-next/src/app/api/auth/login/login-mfa.test.ts` (2 strings)

- `api, login` → "POST /api/auth/login — MFA gate"
- `service, key, login, open` → "sin service-role key → degrada a login normal (fail-open documentado)"

### `landing-next/src/app/api/auth/logout/route.ts` (2 strings)

- `logout, failed` → "[Logout Route] Session revocation failed:"
- `logout, error` → "[Logout Route] Error:"

### `landing-next/src/app/api/auth/oauth/complete/oauth-complete-mfa.test.ts` (2 strings)

- `access, token, settings` → "access token inválido → 401 y no consulta mfa_settings"
- `service, key, login, open` → "sin service-role key → degrada a login normal (fail-open documentado)"

### `landing-next/src/app/api/auth/oauth/complete/route.ts` (2 strings)

- `service, key, login` → "[OAuth Complete] MFA admin client no configurado (SUPABASE_SERVICE_ROLE_KEY/SUPABASE_SECRET_KEY) — no se puede determinar MFA; login OAuth sin challenge (degrad"
- `device, login` → "[OAuth Complete] Usuario con MFA habilitado pero MFA_CHALLENGE_SECRET/DEVICE_JWT_SECRET ausente — login rechazado (fail-closed)"

### `landing-next/src/app/api/auth/session/session-handler.test.ts` (2 strings)

- `the, access, token` → "sets an HTTP-only cookie only after Supabase verifies the access token"
- `not, the, access, token` → "does not set a cookie when Supabase rejects the access token"

### `landing-next/src/app/api/blog/rss/route.ts` (2 strings)

- `contact, team` → "contact@byebut.com (ByeBut Team)"
- `contact, team` → "contact@byebut.com (ByeBut Team)"

### `landing-next/src/app/api/checkout/route.test.ts` (2 strings)

- `the, family, api` → "calls the live family-subscription endpoint exposed by the Express API"
- `plan, and` → "rejects missing plan and invalid billing cycle"

### `landing-next/src/app/api/child-devices/route.ts` (2 strings)

- `child, devices, error` → "[child-devices] error:"
- `failed, child, devices` → "Failed to fetch child devices"

### `landing-next/src/app/api/download/agent/windows/version/route.ts` (2 strings)

- `version, api, error` → "[Version API] Error generating version manifest:"
- `failed, agent, version` → "Failed to retrieve agent version manifest"

### `landing-next/src/app/api/leads/route.ts` (2 strings)

- `api, failed` → "[Lead API] Backend persist failed"
- `api, error` → "[Lead API] Error capturing lead"

### `landing-next/src/app/api/payments/invoices/generate/route.ts` (2 strings)

- `api, error` → "[API] Error generating invoice:"
- `server, error` → "Internal server error"

### `landing-next/src/app/api/payments/invoices/route.ts` (2 strings)

- `api, error` → "[API] Error fetching invoices:"
- `server, error` → "Internal server error"

### `landing-next/src/app/api/screen-time/route.ts` (2 strings)

- `failed, screen, data` → "Failed to fetch screen time data"
- `error, screen` → "Error fetching screen time:"

### `landing-next/src/app/api/v1/nft/mint/route.ts` (2 strings)

- `nft, failed` → "[NFT Mint] DB query failed, using fallback params:"
- `nft, error` → "[NFT Mint] Error:"

### `landing-next/src/app/api/v1/nft/my-miners/route.ts` (2 strings)

- `carbon, nft` → "[MyMiners] Carbon NFT query unavailable"
- `error, user` → "Error fetching user miners"

### `landing-next/src/app/api/v1/settings/password/route.ts` (2 strings)

- `failed, update` → "Failed to update password"
- `failed, update` → "Failed to update password"

### `landing-next/src/app/api/v1/solana/token-info/route.ts` (2 strings)

- `token` → "SPL Token-2022 (Token Extensions)"
- `error, token` → "Error fetching token info"

### `landing-next/src/app/auth/callback/page.tsx` (2 strings)

- `screen, items, select` → "min-h-screen bg-[#0D1117] text-slate-100 flex items-center justify-center p-4 relative overflow-hidden font-sans select-none"
- `screen, items` → "min-h-screen bg-[#0D1117] flex items-center justify-center text-slate-400"

### `landing-next/src/app/code-clone-army/success/page.tsx` (2 strings)

- `key` → "cca license --key TU_KEY"
- `screen, from, items` → "min-h-screen bg-zinc-900 from-zinc-950 via-zinc-900 to-emerald-950 text-white flex items-center justify-center px-6"

### `landing-next/src/app/dashboard/enterprise/employees/page.tsx` (2 strings)

- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-1 md:grid-cols-4 gap-3"

### `landing-next/src/app/dashboard/esg/components/EsgStandardsBanner.tsx` (2 strings)

- `items, between` → "flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6"
- `grid` → "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3"

### `landing-next/src/app/dashboard/esg/components/MerkleRootDisplay.tsx` (2 strings)

- `items, between` → "flex items-center justify-between flex-wrap gap-3 mb-5"
- `break, all, select` → "flex-1 text-xs font-mono text-slate-300 break-all leading-relaxed select-all"

### `landing-next/src/app/dashboard/esg/unified/page.tsx` (2 strings)

- `error, datos, esg` → "Error al ingerir datos ESG"
- `grid` → "grid grid-cols-2 gap-4"

### `landing-next/src/app/dashboard/marketplace/nft/page.tsx` (2 strings)

- `your, power, and, carbon, for, nfts` → "Spend your eco points on achievement badges, premium skins, power-ups, and carbon credits. For carbon-miner NFTs priced in USD, see Verdes NFT (/dashboard/nft)."
- `items, start` → "flex items-start gap-3"

### `landing-next/src/app/dashboard/pricing-intelligence/page.tsx` (2 strings)

- `pricing, intelligence` → "Hub Pricing Intelligence"
- `pricing, intelligence` → "Módulo Pricing Intelligence disponible en planes corporativos. Ver /pricing."

### `landing-next/src/app/healthcare/page.tsx` (2 strings)

- `healthcare, staff` → "ByeBut Healthcare \| Bienestar Digital en Salud + Staff Burnout"
- `staff, analytics` → "Mejora el bienestar de pacientes y reduce el burnout del staff con bienestar digital especializado. Solución de salud con monitoreo y analytics."

### `landing-next/src/app/layout.tsx` (2 strings)

- `control` → "bienestar digital, control de uso, familias, empresas, escuelas, parental control"
- `control` → "bienestar digital, control de uso, familias, empresas, escuelas, parental control"

### `landing-next/src/app/office/page.tsx` (2 strings)

- `office, balance` → "ByeBut Office \| Productividad Office + Work-Life Balance"
- `office` → "ByeBut Office \| Productividad Office"

### `landing-next/src/app/offline/page.tsx` (2 strings)

- `your, connection, and, try` → "Check your connection and try again"
- `items, screen` → "flex flex-col items-center justify-center min-h-screen bg-[#09090b] text-white p-4"

### `landing-next/src/app/retail/page.tsx` (2 strings)

- `retail` → "ByeBut Retail \| Bienestar Digital Retail + Productividad"
- `retail` → "ByeBut Retail \| Bienestar Digital Retail"

### `landing-next/src/app/status/page.tsx` (2 strings)

- `items, between` → "flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-5 py-4"
- `break, all` → "font-mono text-xs break-all text-zinc-300"

### `landing-next/src/app/studio/gallery/page.tsx` (2 strings)

- `grid` → "grid sm:grid-cols-2 lg:grid-cols-3 gap-4"
- `items, start, between` → "flex items-start justify-between gap-2"

### `landing-next/src/components/admin/LandingContentModule.tsx` (2 strings)

- `items, between` → "flex flex-wrap items-center justify-between gap-3"
- `grid` → "grid grid-cols-2 md:grid-cols-4 gap-3"

### `landing-next/src/components/admin/SubscriptionsModule.tsx` (2 strings)

- `items, between` → "flex items-center justify-between"
- `grid` → "grid grid-cols-1 md:grid-cols-4 gap-4"

### `landing-next/src/components/atoms/Badge.tsx` (2 strings)

- `success` → "bg-success/20 text-success border border-success/30"
- `warning` → "bg-warning/20 text-warning border border-warning/30"

### `landing-next/src/components/atoms/Button.tsx` (2 strings)

- `all, base` → "transition-all duration-base"
- `focus` → "focus-visible:outline-2 focus-visible:outline-offset-2"

### `landing-next/src/components/atoms/Card.test.tsx` (2 strings)

- `with, children` → "renders card with children"
- `with, and` → "renders card with title and subtitle"

### `landing-next/src/components/atoms/Card.tsx` (2 strings)

- `all, base` → "transition-all duration-base"
- `items, start, between, light` → "flex items-start justify-between gap-md border-b border-border-light p-md"

### `landing-next/src/components/avatar3d/avatarMint.ts` (2 strings)

- `status, chain, contract, token` → "spec_hash,name,status,chain,contract,token_id,spec,created_at"
- `status, chain, contract, token` → "spec_hash,name,status,chain,contract,token_id,spec,created_at"

### `landing-next/src/components/dashboard/carbon/ActivityBreakdown.tsx` (2 strings)

- `activity, data` → "No activity data available"
- `grid` → "grid grid-cols-1 sm:grid-cols-2 gap-2"

### `landing-next/src/components/dashboard/carbon/DeviceBreakdown.tsx` (2 strings)

- `device, data` → "No device data available"
- `items, between` → "flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors"

### `landing-next/src/components/dashboard/casino/CasinoFloor.tsx` (2 strings)

- `items, start, between` → "mb-5 flex flex-wrap items-start justify-between gap-3"
- `grid` → "grid gap-3 sm:grid-cols-2 xl:grid-cols-4"

### `landing-next/src/components/dashboard/dashboard/HabitsProgressVisual.tsx` (2 strings)

- `items, between` → "flex items-center justify-between mb-4"
- `items, between` → "flex items-center justify-between mb-2"

### `landing-next/src/components/dashboard/DevicesList.tsx` (2 strings)

- `error, devices` → "Error fetching devices:"
- `items, between` → "bg-white/[0.03] px-6 py-2 border-b border-white/[0.08] flex items-center justify-between"

### `landing-next/src/components/dashboard/InnovationFeedbackLoop.tsx` (2 strings)

- `items, between` → "flex items-center justify-between"
- `grid` → "grid gap-4 md:grid-cols-3"

### `landing-next/src/components/dashboard/RecentActivityFeed.tsx` (2 strings)

- `items, start` → "flex items-start gap-3 rounded-md border px-4 py-3"
- `items, start` → "flex items-start gap-3 rounded-md border border-white/[0.08] bg-[#0F1422] px-4 py-3"

### `landing-next/src/components/dashboard/SystemAgentsPanel.tsx` (2 strings)

- `items, between` → "flex items-center justify-between mb-4 flex-wrap gap-2"
- `grid` → "grid grid-cols-1 lg:grid-cols-3 gap-4"

### `landing-next/src/components/dashboard/WidgetGrid.tsx` (2 strings)

- `grid` → "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
- `items, start` → "flex items-start gap-1"

### `landing-next/src/components/dashboard/widgets/DeviceStatusWidget.test.tsx` (2 strings)

- `devices, from, the, user, and` → "fetches devices from the user-scoped list endpoint and renders them"
- `the, user, devices` → "shows an honest empty state when the user has no devices"

### `landing-next/src/components/dashboard/widgets/LoadingSkeleton.tsx` (2 strings)

- `between, items` → "flex justify-between items-center mb-4"
- `grid` → "grid grid-cols-1 lg:grid-cols-2 gap-6"

### `landing-next/src/components/dashboard/widgets/MetricCard.tsx` (2 strings)

- `items, between` → "flex items-center justify-between mb-3"
- `items, between` → "flex items-center justify-between mt-3 text-xs"

### `landing-next/src/components/dashboard/widgets/ScreenTimeWidget.test.tsx` (2 strings)

- `user, dashboard, and, screen` → "fetches user-scoped dashboard stats and renders screen time"
- `the, api, screen, data` → "shows an honest unavailable state when the API omits screen-time data"

### `landing-next/src/components/error-boundary.tsx` (2 strings)

- `screen, items, dark` → "min-h-screen flex items-center justify-center bg-zinc-950 dark:bg-zinc-900 px-4"
- `dark, items` → "w-16 h-16 bg-red-100 dark:bg-red-900/20 rounded-full flex items-center justify-center mx-auto mb-4"

### `landing-next/src/components/ide/BiologicalHealingPanel/AlertToast.tsx` (2 strings)

- `system, alerts` → "System alerts"
- `focus` → "shrink-0 opacity-70 hover:opacity-100 transition-opacity focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-current rounded"

### `landing-next/src/components/ide/BiologicalHealingPanel/HistoricalMetricsChart.tsx` (2 strings)

- `items, start` → "bg-red-950/30 border border-red-800/60 rounded-lg p-4 flex items-start gap-3"
- `error, datos` → "Error al cargar los datos históricos"

### `landing-next/src/components/ide/BiologicalHealingPanel/TrendingAnalysisPanel.tsx` (2 strings)

- `items, start` → "bg-red-950/30 border border-red-800/60 rounded-lg p-4 flex items-start gap-3"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/ide/casino/CrashGame.tsx` (2 strings)

- `items, between` → "mb-1 flex items-end justify-between px-2"
- `items, between` → "mt-2 flex items-center justify-between rounded-lg bg-zinc-900 px-3 py-2 text-sm"

### `landing-next/src/components/ide/casino/gameFeel.ts` (2 strings)

- `more, bets` → "NO MORE BETS"
- `more, bets` → "NO MORE BETS"

### `landing-next/src/components/ide/editorTabs.test.ts` (2 strings)

- `the, data` → "moves the dragged tab to the target position without changing tab data"
- `the, for` → "leaves the tabs unchanged for missing or identical paths"

### `landing-next/src/components/ide/EvolutionLedgerPanel.tsx` (2 strings)

- `items, between` → "flex items-center justify-between"
- `items, start, between` → "flex items-start justify-between gap-2"

### `landing-next/src/components/ide/generator/GenerationProgress.tsx` (2 strings)

- `failed, status` → "Failed to fetch status"
- `failed, status` → "Failed to fetch status"

### `landing-next/src/components/ide/KnowledgeSynthesizerPanel/KnowledgeGraph.tsx` (2 strings)

- `items, between` → "flex items-center justify-between border-b border-white/[0.08] pb-3"
- `items, start, between` → "bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex items-start justify-between gap-4"

### `landing-next/src/components/ide/QuantumSpeculativePanel.tsx` (2 strings)

- `from, its` → "Run a simulation first — dimensions come from its metrics"
- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/ide/SemanticSidebar.test.tsx` (2 strings)

- `selects, panel, and` → "selects an excellence panel and exposes selected state accessibly"
- `panel, the` → "keeps every panel reachable when the sidebar is collapsed"

### `landing-next/src/components/ide/terminalSessions.test.ts` (2 strings)

- `and, between` → "keeps input and output isolated between terminal tabs"
- `selects, the, active, closes, and, open` → "selects a remaining tab when the active terminal closes and keeps one terminal open"

### `landing-next/src/components/ide/useMetaLearningEngine.ts` (2 strings)

- `sync, error` → "Meta-learning sync error:"
- `prediction, for` → "Record prediction feedback for meta-learning"

### `landing-next/src/components/ide/usePatternDetection.ts` (2 strings)

- `these, items` → "Address or track these items"
- `for, data` → "Check for memory leaks or optimize data structures"

### `landing-next/src/components/ide/VoiceCommandRegistry.test.ts` (2 strings)

- `the, wake, and, matches, spanish` → "requires the wake phrase and matches Spanish commands without accent sensitivity"
- `not, match` → "does not match partial or unrelated commands"

### `landing-next/src/components/ide/workflowAnalytics.test.ts` (2 strings)

- `stores, and, history` → "stores only actual completed results and bounds browser history"
- `the, capability, and, failed` → "requests the registered workflow-analysis capability and rejects failed execution"

### `landing-next/src/components/ide/WorkflowBuilderPanel.test.tsx` (2 strings)

- `and, the, real` → "requires explicit confirmation before submitting and polls the real workflow task"
- `that, the` → "rejects dependencies that the workflow endpoint would silently ignore"

### `landing-next/src/components/ide/WorkflowExecution.tsx` (2 strings)

- `items, between` → "flex items-center justify-between gap-2"
- `items, between` → "flex items-center justify-between text-[10px] text-emerald-200"

### `landing-next/src/components/identity/components/KeyManagementSection.tsx` (2 strings)

- `grid` → "grid grid-cols-1 gap-4 pt-4 animate-enter"
- `break, all` → "font-mono text-xs text-red-400 break-all flex-1"

### `landing-next/src/components/identity/core/client.ts` (2 strings)

- `private, key` → "Invalid private key format. Must be 0x followed by 64 hexadecimal characters."
- `active, identity` → "Must have an active master identity before creating sub-personas"

### `landing-next/src/components/kyc/TierSelector.tsx` (2 strings)

- `grid` → "grid md:grid-cols-2 lg:grid-cols-4 gap-4"
- `items, start` → "flex items-start gap-1"

### `landing-next/src/components/molecules/PanelHeader.tsx` (2 strings)

- `items, start, between, light` → "flex items-start justify-between gap-md border-b border-border-light p-md"
- `items, start` → "flex items-start gap-md flex-1"

### `landing-next/src/components/PWAInstallPrompt.tsx` (2 strings)

- `items, start, between` → "flex items-start justify-between"
- `items, between` → "flex items-center justify-between gap-2"

### `landing-next/src/components/sections/BenefitsPremium.tsx` (2 strings)

- `base, light` → "mt-4 text-base sm:text-lg text-zinc-300 font-light leading-relaxed"
- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8"

### `landing-next/src/components/sections/HowItWorks.tsx` (2 strings)

- `grid` → "grid sm:grid-cols-2 lg:grid-cols-3 gap-5"
- `items, between` → "flex items-center justify-between mb-5"

### `landing-next/src/components/sections/LandingFAQ.tsx` (2 strings)

- `items, between, focus` → "w-full flex items-center justify-between gap-4 px-6 py-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
- `display, base` → "font-display text-base font-semibold text-zinc-100"

### `landing-next/src/components/sectors/SectorInnovationHub.tsx` (2 strings)

- `media, studio` → "MEDIA STUDIO"
- `grid` → "grid md:grid-cols-2 lg:grid-cols-3 gap-6"

### `landing-next/src/components/ServiceWorkerRegistration.tsx` (2 strings)

- `mode, service, and` → "[SW] Development mode: purging stale service workers and caches"
- `service, not` → "[SW] Service Worker not supported"

### `landing-next/src/components/sports/SportsCard.tsx` (2 strings)

- `items, between` → "flex items-center justify-between"
- `items, between` → "mt-4 flex items-baseline justify-between"

### `landing-next/src/components/swarm-intelligence/AgentMeshVisualizer.tsx` (2 strings)

- `grid` → "grid grid-cols-3 gap-4 mb-6"
- `items, between` → "flex items-center justify-between p-3 bg-zinc-950 rounded-lg"

### `landing-next/src/components/swarm-intelligence/DecisionHistory.tsx` (2 strings)

- `between, items` → "flex justify-between items-center mb-4"
- `items, between` → "flex items-center justify-between p-3 bg-zinc-950 rounded-lg"

### `landing-next/src/components/swarm-intelligence/SwarmArchitectureDiagram.tsx` (2 strings)

- `grid, items` → "grid items-stretch gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr]"
- `grid` → "mt-4 grid gap-3 md:grid-cols-2"

### `landing-next/src/components/ui/select.tsx` (2 strings)

- `data` → "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1"
- `select` → "h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)]"

### `landing-next/src/components/video/OptimizedThumbnail.tsx` (2 strings)

- `data, image, base` → "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgZmlsbD"
- `failed, image` → "Failed to load image:"

### `landing-next/src/components/web3/WalletConnectButton.tsx` (2 strings)

- `wallet, error` → "wallet-btn wallet-btn--error"
- `wallet, connect` → "wallet-btn wallet-btn--connect"

### `landing-next/src/hooks/swarmCapacity.test.ts` (2 strings)

- `and, from, the` → "preserves measured execution and latency metrics from the sidecar"
- `not, success, for` → "does not invent a success rate for executions without an outcome"

### `landing-next/src/hooks/useDashboardState.ts` (2 strings)

- `failed, save` → "Failed to save state"
- `failed, sync` → "Failed to sync state"

### `landing-next/src/lib/carbon-client.ts` (2 strings)

- `error, carbon` → "Error fetching carbon stats:"
- `sleep, mode` → "Sleep Mode"

### `landing-next/src/lib/crmIntegration.ts` (2 strings)

- `failed, send` → "[CRM] Failed to send lead:"
- `api, key, not` → "HubSpot API key not configured"

### `landing-next/src/lib/local-ports.test.ts` (2 strings)

- `selects, the` → "selects an alternative without disturbing a listener on the preferred port"
- `for, the, and` → "assigns distinct ports for the frontend, backend, and Rust sidecar"

### `landing-next/src/lib/mfa/crypto.test.ts` (2 strings)

- `key, with` → "test-encryption-key-with-at-least-32-chars!"
- `key, with` → "test-encryption-key-with-at-least-32-chars!"

### `landing-next/src/lib/pricing-view.ts` (2 strings)

- `carbon, api` → "Carbon API"
- `api, key` → "API REST con API key por organización"

### `landing-next/src/lib/supabase.ts` (2 strings)

- `add, next, public, and, key, your` → "Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to your .env file."
- `failed, create, user, public, profiles` → "Failed to create user in public.profiles:"

### `landing-next/src/lib/voiceService.ts` (2 strings)

- `api, not, this` → "SpeechRecognition API is not supported in this browser"
- `failed, start` → "Failed to start recording"

### `landing-next/src/lib/zkp/schnorr.test.ts` (2 strings)

- `creates, from` → "creates distinct proofs from ephemeral local witnesses"
- `matches, the` → "matches the Rust Ristretto verifier test vector"

### `landing-next/src/types/index.ts` (2 strings)

- `sync, health` → "Mobile Sync & Health"
- `analytics, compliance` → "Analytics & Compliance"

### `landing-next/src/app/admin/internal/agent-tasks/page.tsx` (1 strings)

- `agent, real` → "Agent Tasks · Delegación en tiempo real"

### `landing-next/src/app/admin/internal/kyc/page.tsx` (1 strings)

- `screen, items` → "min-h-screen flex items-center justify-center bg-[#0B0F19]"

### `landing-next/src/app/admin/internal/predictions/components/PredictionMetricsGrid.tsx` (1 strings)

- `grid` → "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"

### `landing-next/src/app/admin/internal/subagent-executor/page.tsx` (1 strings)

- `error, swarm` → "Error consultando el swarm"

### `landing-next/src/app/admin/internal/swarm-intelligence/page.test.tsx` (1 strings)

- `with, loading` → "should initialize with loading state"

### `landing-next/src/app/admin/internal/system/page.tsx` (1 strings)

- `screen, items` → "min-h-screen flex items-center justify-center bg-[#0B0F19]"

### `landing-next/src/app/api/auth/register/route.ts` (1 strings)

- `register, error` → "[Register Route] Error:"

### `landing-next/src/app/api/download/agent/windows/route.test-docs.ts` (1 strings)

- `download, agent` → "Unauthorized - Authentication required to download agent"

### `landing-next/src/app/api/ide/upload/route.ts` (1 strings)

- `upload, error` → "[ide/upload] Error:"

### `landing-next/src/app/api/orbita/weather/route.ts` (1 strings)

- `open, forecast` → "[Orbita] Open-Meteo forecast returned"

### `landing-next/src/app/api/payments/solana-pay/route.ts` (1 strings)

- `pay, chain` → "Solana Pay no está disponible todavía: falta verificación on-chain del pago. Usá Mercado Pago."

### `landing-next/src/app/api/payments/subscription/status/route.test.ts` (1 strings)

- `the, status, success` → "returns the backend subscription status on success"

### `landing-next/src/app/api/payments/subscription/status/subscription-status-proxy.test.ts` (1 strings)

- `the, status, success` → "returns the backend subscription status on success"

### `landing-next/src/app/api/v1/nft/claim-yield/route.ts` (1 strings)

- `carbon, nft, chain` → "El claim de yield del Carbon NFT no está implementado on-chain. No se devuelven transacciones simuladas."

### `landing-next/src/app/api/v1/nft/stats.spec.ts` (1 strings)

- `get, api, nft` → "GET /api/v1/nft/stats"

### `landing-next/src/app/api/v1/smart-tv/my-tvs/route.ts` (1 strings)

- `error, tvs` → "Error obteniendo Smart TVs"

### `landing-next/src/app/api/v1/smart-tv/org/[orgId]/fleet/route.ts` (1 strings)

- `error, fleet` → "Error obteniendo fleet de la organización"

### `landing-next/src/app/auth/page.tsx` (1 strings)

- `screen, items` → "min-h-screen bg-[#0D1117] flex items-center justify-center text-emerald-400"

### `landing-next/src/app/auth/reset-password/page.tsx` (1 strings)

- `screen, items, select` → "min-h-screen bg-[#0D1117] text-slate-100 flex flex-col items-center justify-center p-4 relative overflow-hidden font-sans select-none"

### `landing-next/src/app/beds/badge/page.tsx` (1 strings)

- `grid` → "mx-auto grid max-w-6xl gap-8 px-5 pb-16 md:grid-cols-3"

### `landing-next/src/app/checkout/page.tsx` (1 strings)

- `screen, items, from` → "min-h-screen flex items-center justify-center bg-zinc-900 from-orange-50 to-emerald-50"

### `landing-next/src/app/code-clone-army/failure/page.tsx` (1 strings)

- `screen, from, items` → "min-h-screen bg-zinc-900 from-zinc-950 via-zinc-900 to-red-950 text-white flex items-center justify-center px-6"

### `landing-next/src/app/code-clone-army/pending/page.tsx` (1 strings)

- `screen, from, items` → "min-h-screen bg-zinc-900 from-zinc-950 via-zinc-900 to-amber-950 text-white flex items-center justify-center px-6"

### `landing-next/src/app/dashboard/api/page.tsx` (1 strings)

- `api, data, pricing` → "Acceso API por volumen y planes Data API disponibles en /pricing."

### `landing-next/src/app/dashboard/billing/page.tsx` (1 strings)

- `screen, items` → "min-h-screen flex items-center justify-center bg-[#0B0F19]"

### `landing-next/src/app/dashboard/carbon/page.tsx` (1 strings)

- `carbon, enterprise, dashboard` → "Carbon Enterprise Dashboard"

### `landing-next/src/app/dashboard/content/page.tsx` (1 strings)

- `content, studio, pricing` → "Planes MediaForge & Content Studio disponibles en /pricing."

### `landing-next/src/app/dashboard/data/page.tsx` (1 strings)

- `data, analytics, api, pricing` → "Planes Data Analytics & API disponibles en /pricing."

### `landing-next/src/app/dashboard/esg/components/AuditabilityInfo.tsx` (1 strings)

- `items, start` → "flex items-start gap-3"

### `landing-next/src/app/dashboard/esg/components/Co2TrendChart.tsx` (1 strings)

- `items, between` → "flex items-center justify-between mb-5"

### `landing-next/src/app/dashboard/esg/components/EsgCertificatesTable.tsx` (1 strings)

- `items, between` → "flex items-center justify-between"

### `landing-next/src/app/dashboard/esg/components/EsgMetricsGrid.tsx` (1 strings)

- `grid` → "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"

### `landing-next/src/app/dashboard/esg/components/EsgRadarChart.tsx` (1 strings)

- `items, between` → "flex items-center justify-between mb-5"

### `landing-next/src/app/dashboard/esg/components/KeyAchievementsSection.tsx` (1 strings)

- `items, start` → "flex items-start gap-3 p-3 rounded-xl transition-colors hover:bg-white/[0.04]"

### `landing-next/src/app/dashboard/ide/layout.tsx` (1 strings)

- `screen` → "min-h-screen w-screen"

### `landing-next/src/app/dashboard/layout.tsx` (1 strings)

- `dark, contents` → "dark contents"

### `landing-next/src/app/dashboard/marketing/page.tsx` (1 strings)

- `marketing, corporate, pricing` → "Herramientas de marketing incluidas en planes Growth/Corporate. Ver /pricing."

### `landing-next/src/app/dashboard/marketplace/collection/page.tsx` (1 strings)

- `view, and, your, nft, power` → "View and manage your NFT collection — equip badges, skins, and power-ups."

### `landing-next/src/app/dashboard/revenue/page.tsx` (1 strings)

- `revenue, pricing` → "Módulo de Revenue Ops incluido en planes corporativos. Ver /pricing."

### `landing-next/src/app/enroll/page.tsx` (1 strings)

- `screen, items` → "min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6"

### `landing-next/src/app/games/casino/page.tsx` (1 strings)

- `games, casino, play` → "ByeBut Games — Casino play-money"

### `landing-next/src/app/government/page.tsx` (1 strings)

- `government, compliance` → "ByeBut Government \| Bienestar Digital Gubernamental + Compliance"

### `landing-next/src/app/ide/layout.tsx` (1 strings)

- `screen` → "min-h-screen w-screen"

### `landing-next/src/app/offline/layout.tsx` (1 strings)

- `connection, please, your` → "Connection lost. Please check your internet connection."

### `landing-next/src/app/offline.tsx` (1 strings)

- `screen, items, from` → "min-h-screen flex items-center justify-center bg-zinc-900 from-zinc-900 to-zinc-800 p-4"

### `landing-next/src/app/orbita/OrbitaExperience.tsx` (1 strings)

- `datos, open` → "Datos meteorológicos y ubicaciones: Open-Meteo."

### `landing-next/src/app/press/page.tsx` (1 strings)

- `grid` → "grid md:grid-cols-2 gap-4 mb-8"

### `landing-next/src/app/privacy/page.tsx` (1 strings)

- `public, screen` → "public-page min-h-screen bg-zinc-900 py-20"

### `landing-next/src/app/privacy-center/page.tsx` (1 strings)

- `screen, items` → "min-h-screen flex items-center justify-center"

### `landing-next/src/app/resources/parenting-guide/page.tsx` (1 strings)

- `grid` → "grid md:grid-cols-2 gap-6"

### `landing-next/src/app/success/page.tsx` (1 strings)

- `screen, items, from` → "min-h-screen flex items-center justify-center bg-zinc-900 from-emerald-50 to-orange-50"

### `landing-next/src/app/success/SuccessContent.tsx` (1 strings)

- `screen, items, from` → "min-h-screen flex items-center justify-center bg-zinc-900 from-emerald-50 to-orange-50"

### `landing-next/src/app/web3-dev/page.tsx` (1 strings)

- `system` → "system-ui, -apple-system, sans-serif"

### `landing-next/src/components/agent/ActionsPopover.tsx` (1 strings)

- `grid` → "grid grid-cols-2 gap-1.5"

### `landing-next/src/components/agent/AgentActionCard.tsx` (1 strings)

- `items, all` → "group flex items-center gap-3 px-4 py-3 rounded-xl border text-left w-full transition-all duration-200"

### `landing-next/src/components/agent/CodeInspectionPanel.tsx` (1 strings)

- `items, between` → "flex items-center justify-between px-5 py-4 flex-shrink-0"

### `landing-next/src/components/agent/SecuritySentryBadge.tsx` (1 strings)

- `items, between` → "flex items-center justify-between pb-2 border-b border-zinc-800 mb-3"

### `landing-next/src/components/agro/AgroCard.tsx` (1 strings)

- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/atoms/Badge.test.tsx` (1 strings)

- `with, not` → "renders with default color when not specified"

### `landing-next/src/components/atoms/Button.test.tsx` (1 strings)

- `with, loading` → "renders button with loading state"

### `landing-next/src/components/atoms/Input.tsx` (1 strings)

- `items, light, focus, base` → "flex items-center gap-md p-md bg-surface border border-border-light rounded-lg focus-within:border-primary transition-colors duration-base"

### `landing-next/src/components/auth/mfa-challenge-step.tsx` (1 strings)

- `items, between` → "flex items-center justify-between text-xs"

### `landing-next/src/components/avatar3d/avatarChat.ts` (1 strings)

- `video, studio` → "Video Studio"

### `landing-next/src/components/avatar3d/avatarCodeState.ts` (1 strings)

- `offline, learn` → "El sidecar de predicción (:8087) está offline. Verificar su estado y el loop predict→execute→learn."

### `landing-next/src/components/brand/brand/Logo.tsx` (1 strings)

- `system` → "'Inter', 'Outfit', system-ui, -apple-system, sans-serif"

### `landing-next/src/components/brand/QuantumHandAtomLogo.tsx` (1 strings)

- `you, are, the, control` → "YOU ARE THE CONTROL"

### `landing-next/src/components/concierge/ConciergeLayer.tsx` (1 strings)

- `items, start` → "flex items-start gap-3"

### `landing-next/src/components/dashboard/carbon/CarbonChart.tsx` (1 strings)

- `data, for, this` → "No data available for this period"

### `landing-next/src/components/dashboard/dashboard/WellnessHeroPanel.tsx` (1 strings)

- `items, start` → "relative z-10 flex flex-col md:flex-row items-start md:items-center gap-6"

### `landing-next/src/components/dashboard/SquarePanel.tsx` (1 strings)

- `items, between` → "flex items-center justify-between flex-wrap gap-4"

### `landing-next/src/components/dashboard/SystemCodePanel.tsx` (1 strings)

- `items, between` → "flex items-center justify-between mb-4 flex-wrap gap-2"

### `landing-next/src/components/dashboard/WidgetContainer.tsx` (1 strings)

- `items, between` → "flex flex-row items-center justify-between space-y-0 py-3 px-4 border-b border-white/[0.08]"

### `landing-next/src/components/dashboard/widgets/CarbonFootprintWidget.test.tsx` (1 strings)

- `the, dashboard, and` → "fetches the authenticated dashboard stats route and refreshes on CarbonUpdate"

### `landing-next/src/components/dashboard/widgets/CarbonFootprintWidget.tsx` (1 strings)

- `grid` → "grid grid-cols-2 gap-3"

### `landing-next/src/components/energy/EnergyCard.tsx` (1 strings)

- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/esg/ESGReportDocument.tsx` (1 strings)

- `carbon, nft` → "ByeBut Carbon NFT Platform"

### `landing-next/src/components/fintech/FintechCard.tsx` (1 strings)

- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/games/GameCard.tsx` (1 strings)

- `items, start, between` → "flex items-start justify-between gap-3"

### `landing-next/src/components/games/gamesData.ts` (1 strings)

- `under, over` → "Under/Over determinista con roll 0-9999 y target ajustable"

### `landing-next/src/components/ide/casino/BaccaratTable.tsx` (1 strings)

- `more, bets` → "NO MORE BETS"

### `landing-next/src/components/ide/casino/PlinkoGame.tsx` (1 strings)

- `items, between` → "mt-2 flex items-center justify-between text-xs"

### `landing-next/src/components/ide/ContinuousLearningPanel.test.tsx` (1 strings)

- `prediction, and` → "renders measured prediction metrics and labels unconnected loops"

### `landing-next/src/components/ide/generator/TemplateSelector.tsx` (1 strings)

- `grid` → "grid grid-cols-1 md:grid-cols-3 gap-6"

### `landing-next/src/components/ide/IDEResizeHandle.test.tsx` (1 strings)

- `and, with, keys` → "exposes separator dimensions and resizes with arrow keys"

### `landing-next/src/components/ide/localRust.ts` (1 strings)

- `datos, control` → "Los datos reflejan lo reportado por el control-plane; no son una validación independiente."

### `landing-next/src/components/ide/predictionLearning.test.ts` (1 strings)

- `accuracy, data, and` → "handles null overall_accuracy when has_sufficient_data is false and parses domain metrics"

### `landing-next/src/components/ide/SettingsPanel.test.tsx` (1 strings)

- `updates, real, and, closes, with` → "updates real editor preferences and closes with Escape"

### `landing-next/src/components/ide/sidebarWidth.test.ts` (1 strings)

- `and, user` → "clamps and rounds user-resized widths"

### `landing-next/src/components/ide/SmartHoverDecorations.tsx` (1 strings)

- `get, for` → "Get hover information for code symbol"

### `landing-next/src/components/ide/techRadar.e2e.test.ts` (1 strings)

- `crypto, warning` → "Crypto Crackdown Warning"

### `landing-next/src/components/ide/useCodeAnalysisAgent.ts` (1 strings)

- `for, errors, warnings, and` → "Analyze code for errors, warnings, and suggestions"

### `landing-next/src/components/ide/WorkflowBuilderPanel.tsx` (1 strings)

- `items, start` → "flex items-start gap-2 text-[10px] text-slate-300"

### `landing-next/src/components/identity/context/IdentityContext.tsx` (1 strings)

- `failed, identity` → "Failed to initialize Identity Vault:"

### `landing-next/src/components/identity/core/crypto/crypto.ts` (1 strings)

- `api, not, this` → "Web Cryptography API is not available in this environment."

### `landing-next/src/components/identity/core/did/parser.ts` (1 strings)

- `not, the` → "DID does not conform to the 'did:<method>:<id>' specification"

### `landing-next/src/components/landings/ArchitectureSection.tsx` (1 strings)

- `grid` → "grid md:grid-cols-2 gap-8"

### `landing-next/src/components/landings/VerticalPricingCards.tsx` (1 strings)

- `grid` → "grid md:grid-cols-3 gap-8"

### `landing-next/src/components/landings/VerticalTrustBenefits.tsx` (1 strings)

- `grid` → "grid md:grid-cols-4 gap-6 text-center"

### `landing-next/src/components/legal/LegalCard.tsx` (1 strings)

- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/legal/LegalTable.tsx` (1 strings)

- `compliance, datos` → "Compliance GDPR - Plataforma de datos"

### `landing-next/src/components/logistics/LogisticsDashboard.tsx` (1 strings)

- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"

### `landing-next/src/components/marketing/AnnouncementSlot.tsx` (1 strings)

- `focus` → "shrink-0 rounded-full p-1 text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-zinc-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ri"

### `landing-next/src/components/marketing/MarketingCard.tsx` (1 strings)

- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/real-estate/RealEstateDashboard.tsx` (1 strings)

- `grid` → "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"

### `landing-next/src/components/sales/SalesCard.tsx` (1 strings)

- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/sections/PricingReal.tsx` (1 strings)

- `base, light` → "mt-4 text-base sm:text-lg text-zinc-300 font-light leading-relaxed"

### `landing-next/src/components/sectors/CrossSectorNavigation.tsx` (1 strings)

- `grid` → "grid md:grid-cols-2 lg:grid-cols-4 gap-6"

### `landing-next/src/components/swarm-intelligence/SmokeStatusCard.tsx` (1 strings)

- `items, between` → "flex items-center justify-between"

### `landing-next/src/components/ui/badge.tsx` (1 strings)

- `items, focus` → "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-of"

### `landing-next/src/components/ui/button.tsx` (1 strings)

- `from` → "bg-zinc-900 from-emerald-500 to-emerald-500 text-white hover:from-blue-700 hover:to-purple-700 shadow-lg shadow-blue-500/50"

### `landing-next/src/components/ui/dialog.tsx` (1 strings)

- `data, open` → "fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"

### `landing-next/src/components/ui/ScrollAnimatedSection.tsx` (1 strings)

- `this, and` → "This will fade in and slide up"

### `landing-next/src/components/ui/skeleton.tsx` (1 strings)

- `dark` → "bg-zinc-900 dark:bg-gray-800 rounded-2xl border border-zinc-800 dark:border-gray-700 p-5 space-y-4"

### `landing-next/src/components/ui/slider.tsx` (1 strings)

- `select, items` → "relative flex w-full touch-none select-none items-center"

### `landing-next/src/components/ui/Spinner.tsx` (1 strings)

- `items, dark` → "fixed inset-0 flex items-center justify-center bg-white/80 dark:bg-gray-900/80 z-50"

### `landing-next/src/components/ui/tabs.tsx` (1 strings)

- `focus` → "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"

### `landing-next/src/components/ui/toaster.tsx` (1 strings)

- `items, start, between` → "flex items-start justify-between gap-3"

### `landing-next/src/config/design-tokens.ts` (1 strings)

- `system` → "'Inter Variable', system-ui, -apple-system, sans-serif"

### `landing-next/src/config/landings/enterprise-config.ts` (1 strings)

- `esg, real` → "Métricas ESG y productividad en tiempo real"

### `landing-next/src/config/landings/family-config.ts` (1 strings)

- `tokens, offline` → "Gana tokens por tiempo offline positivo"

### `landing-next/src/config/landings/government-config.ts` (1 strings)

- `pay, per, savings` → "Modelo pay-per-savings: pagás según CO₂ evitado y energía medida"

### `landing-next/src/config/landings/healthcare-config.ts` (1 strings)

- `datos` → "Los sistemas de salud manejan datos de pacientes altamente sensibles. La seguridad y la minimización de datos son críticas en este rubro."

### `landing-next/src/config/landings/retail-config.ts` (1 strings)

- `pay, per, savings` → "Modelo pay-per-savings: pagás según la energía medida como ahorrada"

### `landing-next/src/data/acquisitionSystem.ts` (1 strings)

- `engagement, referral` → "Engagement qualificado y referral rate"

### `landing-next/src/hooks/useBiologicalWebSocket.ts` (1 strings)

- `connection, failed, back` → "WebSocket connection failed, falling back to polling"

### `landing-next/src/hooks/useDeviceEnrollment.ts` (1 strings)

- `error, device, status` → "Error checking device status:"

### `landing-next/src/hooks/useRustAuth.ts` (1 strings)

- `are, not, the, active` → "Rust auth endpoints are not mounted in the active runtime"

### `landing-next/src/lib/casinoAudio.ts` (1 strings)

- `more, bets` → "no more bets"

### `landing-next/src/lib/chart-utils.tsx` (1 strings)

- `items, between` → "flex items-center justify-between mb-5"

### `landing-next/src/lib/design-constants.ts` (1 strings)

- `focus` → "focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-500"

### `landing-next/src/lib/metrics.ts` (1 strings)

- `enterprise, and, school, plan` → "Enterprise and school lead inquiries segmented by plan"

### `landing-next/src/lib/mfa/challenge.test.ts` (1 strings)

- `create, verify` → "create → verify → peek → consume (una sola vez)"

### `landing-next/src/lib/mfa/challenge.ts` (1 strings)

- `device, for, login` → "MFA_CHALLENGE_SECRET (o DEVICE_JWT_SECRET) environment variable is required for MFA login challenges"

### `landing-next/src/lib/OrgContext.tsx` (1 strings)

- `error, organizations` → "Unknown error fetching organizations"

### `landing-next/src/lib/web3/eip712Signer.test.ts` (1 strings)

- `the, key` → "fails explicitly when the notary key is missing"

### `landing-next/src/lib/web3/wagmi.config.ts` (1 strings)

- `carbon, nft` → "ByeBut Carbon NFT"

### `landing-next/src/proxy.ts` (1 strings)

- `failed, from` → "Failed to resolve tenant from Rust Sidecar:"

### `landing-next/src/test/manifest-routes.test.ts` (1 strings)

- `dashboard, casino, public` → "keeps dashboard casino internal while /casino is public"
