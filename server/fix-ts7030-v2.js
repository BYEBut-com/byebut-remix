const fs = require('fs');
const path = require('path');

const serverDir = 'C:\\Users\\byebu\\Desktop\\ByeBut Remix\\server';

// Lista de errores con archivo y línea
const errors = [
  { file: 'lib/device-jwt.ts', line: 188 },
  { file: 'routes/abTesting.ts', line: 32 },
  { file: 'routes/abTesting.ts', line: 96 },
  { file: 'routes/abTesting.ts', line: 142 },
  { file: 'routes/admin/abTesting.ts', line: 65 },
  { file: 'routes/admin/abTesting.ts', line: 101 },
  { file: 'routes/admin/abTesting.ts', line: 130 },
  { file: 'routes/admin/abTesting.ts', line: 160 },
  { file: 'routes/admin/abTesting.ts', line: 214 },
  { file: 'routes/admin/abTesting.ts', line: 289 },
  { file: 'routes/admin/abTesting.ts', line: 319 },
  { file: 'routes/admin/retention.ts', line: 215 },
  { file: 'routes/admin/retention.ts', line: 365 },
  { file: 'routes/agent_learning.ts', line: 916 },
  { file: 'routes/ageVerification.ts', line: 43 },
  { file: 'routes/ageVerification.ts', line: 139 },
  { file: 'routes/ageVerification.ts', line: 208 },
  { file: 'routes/ageVerification.ts', line: 261 },
  { file: 'routes/ageVerification.ts', line: 293 },
  { file: 'routes/audit.ts', line: 19 },
  { file: 'routes/audit.ts', line: 84 },
  { file: 'routes/auth.ts', line: 60 },
  { file: 'routes/auth.ts', line: 423 },
  { file: 'routes/auth.ts', line: 465 },
  { file: 'routes/auth.ts', line: 507 },
  { file: 'routes/auth.ts', line: 550 },
  { file: 'routes/auth.ts', line: 606 },
  { file: 'routes/auth.ts', line: 684 },
  { file: 'routes/autonomous.ts', line: 29 },
  { file: 'routes/autonomous.ts', line: 156 },
  { file: 'routes/autonomous.ts', line: 239 },
  { file: 'routes/autonomous.ts', line: 319 },
  { file: 'routes/autonomous.ts', line: 388 },
  { file: 'routes/autonomous.ts', line: 550 },
  { file: 'routes/autonomous.ts', line: 615 },
  { file: 'routes/bicc-monetization.ts', line: 173 },
  { file: 'routes/bicc-monetization.ts', line: 225 },
  { file: 'routes/biological_healing.ts', line: 251 },
  { file: 'routes/biological_healing.ts', line: 276 },
  { file: 'routes/biological_healing.ts', line: 345 },
  { file: 'routes/biological_healing.ts', line: 433 },
  { file: 'routes/biological_healing.ts', line: 467 },
  { file: 'routes/biological_healing.ts', line: 539 },
  { file: 'routes/biological_healing.ts', line: 617 },
  { file: 'routes/biological_healing.ts', line: 656 },
  { file: 'routes/biological_healing.ts', line: 698 },
  { file: 'routes/biological_healing.ts', line: 744 },
  { file: 'routes/biological_healing.ts', line: 798 },
  { file: 'routes/biological_healing.ts', line: 833 },
  { file: 'routes/biological_healing.ts', line: 895 },
  { file: 'routes/biological_healing.ts', line: 934 },
  { file: 'routes/biological_healing.ts', line: 1005 },
  { file: 'routes/biological_healing.ts', line: 1049 },
  { file: 'routes/biological_healing.ts', line: 1081 },
  { file: 'routes/biological_healing.ts', line: 1124 },
  { file: 'routes/biological_healing.ts', line: 1218 },
  { file: 'routes/bybotbot.ts', line: 30 },
  { file: 'routes/bybotbot.ts', line: 261 },
  { file: 'routes/challenges.ts', line: 83 },
  { file: 'routes/challenges.ts', line: 99 },
  { file: 'routes/childProfiles.ts', line: 32 },
  { file: 'routes/childProfiles.ts', line: 70 },
  { file: 'routes/childProfiles.ts', line: 156 },
  { file: 'routes/childProfiles.ts', line: 196 },
  { file: 'routes/childProfiles.ts', line: 277 },
  { file: 'routes/complianceMetrics.ts', line: 213 },
  { file: 'routes/consent.ts', line: 95 },
  { file: 'routes/consent.ts', line: 233 },
  { file: 'routes/curfew.ts', line: 33 },
  { file: 'routes/curfew.ts', line: 74 },
  { file: 'routes/curfew.ts', line: 144 },
  { file: 'routes/curfew.ts', line: 209 },
  { file: 'routes/curfew.ts', line: 263 },
  { file: 'routes/curfew.ts', line: 326 },
  { file: 'routes/curfew.ts', line: 360 },
  { file: 'routes/curfew.ts', line: 416 },
  { file: 'routes/dashboard/accounts.ts', line: 35 },
  { file: 'routes/dashboard/accounts.ts', line: 148 },
  { file: 'routes/dashboard/accounts.ts', line: 222 },
  { file: 'routes/dashboard/accounts.ts', line: 286 },
  { file: 'routes/dashboard/accounts.ts', line: 351 },
  { file: 'routes/dashboard/members.ts', line: 40 },
  { file: 'routes/dashboard/members.ts', line: 142 },
  { file: 'routes/dashboard/members.ts', line: 193 },
  { file: 'routes/dashboard/members.ts', line: 280 },
  { file: 'routes/dashboard/onboarding.ts', line: 45 },
  { file: 'routes/dashboard/onboarding.ts', line: 126 },
  { file: 'routes/dashboard/onboarding.ts', line: 202 },
  { file: 'routes/dashboard/onboarding.ts', line: 305 },
  { file: 'routes/dataOperations.ts', line: 41 },
  { file: 'routes/dataOperations.ts', line: 82 },
  { file: 'routes/dataOperations.ts', line: 112 },
  { file: 'routes/dataOperations.ts', line: 150 },
  { file: 'routes/dataOperations.ts', line: 192 },
  { file: 'routes/dataOperations.ts', line: 221 },
  { file: 'routes/deviceRules.ts', line: 37 },
  { file: 'routes/deviceRules.ts', line: 96 },
  { file: 'routes/deviceRules.ts', line: 205 },
  { file: 'routes/deviceRules.ts', line: 284 },
  { file: 'routes/deviceRules.ts', line: 344 },
  { file: 'routes/deviceRules.ts', line: 400 },
  { file: 'routes/devices-unified.ts', line: 368 },
  { file: 'routes/deviceUpdates.ts', line: 66 },
  { file: 'routes/deviceUpdates.ts', line: 142 },
  { file: 'routes/deviceUpdates.ts', line: 293 },
  { file: 'routes/dlocal.ts', line: 153 },
  { file: 'routes/dlocal.ts', line: 192 },
  { file: 'routes/dpaManagement.ts', line: 28 },
  { file: 'routes/dpaManagement.ts', line: 55 },
  { file: 'routes/dpaManagement.ts', line: 85 },
  { file: 'routes/dpaManagement.ts', line: 128 },
  { file: 'routes/energy_discovery.ts', line: 102 },
  { file: 'routes/energy_discovery.ts', line: 155 },
  { file: 'routes/energy_discovery.ts', line: 208 },
  { file: 'routes/energy_discovery.ts', line: 293 },
  { file: 'routes/energy_discovery.ts', line: 389 },
  { file: 'routes/enterpriseMetrics.ts', line: 31 },
  { file: 'routes/enterpriseMetrics.ts', line: 107 },
  { file: 'routes/enterpriseMetrics.ts', line: 199 },
  { file: 'routes/enterpriseMetrics.ts', line: 272 },
  { file: 'routes/familyAgreements.ts', line: 16 },
  { file: 'routes/familyAgreements.ts', line: 38 },
  { file: 'routes/familyAgreements.ts', line: 63 },
  { file: 'routes/familyCalendar.ts', line: 16 },
  { file: 'routes/familyCalendar.ts', line: 38 },
  { file: 'routes/familyCalendar.ts', line: 75 },
  { file: 'routes/familyCalendar.ts', line: 94 },
  { file: 'routes/gamificationEvents.ts', line: 254 },
  { file: 'routes/geoRouting.ts', line: 52 },
  { file: 'routes/geoRouting.ts', line: 89 },
  { file: 'routes/geoRouting.ts', line: 140 },
  { file: 'routes/geoRouting.ts', line: 170 },
  { file: 'routes/geoRouting.ts', line: 206 },
  { file: 'routes/geoRouting.ts', line: 272 },
  { file: 'routes/geoRouting.ts', line: 335 },
  { file: 'routes/habits.ts', line: 37 },
  { file: 'routes/image-generation.ts', line: 147 },
  { file: 'routes/image-generation.ts', line: 279 },
  { file: 'routes/image-generation.ts', line: 314 },
  { file: 'routes/image-generation.ts', line: 369 },
  { file: 'routes/kyc.ts', line: 68 },
  { file: 'routes/kyc.ts', line: 114 },
  { file: 'routes/kyc.ts', line: 178 },
  { file: 'routes/kyc.ts', line: 254 },
  { file: 'routes/kyc.ts', line: 342 },
  { file: 'routes/landingIntelligence.ts', line: 71 },
  { file: 'routes/landingIntelligence.ts', line: 102 },
  { file: 'routes/landingIntelligence.ts', line: 133 },
  { file: 'routes/learning.ts', line: 19 },
  { file: 'routes/learning.ts', line: 55 },
  { file: 'routes/learning.ts', line: 99 },
  { file: 'routes/medals.ts', line: 37 },
  { file: 'routes/medals.ts', line: 52 },
  { file: 'routes/messages.ts', line: 63 },
  { file: 'routes/messages.ts', line: 79 },
  { file: 'routes/metaverse.ts', line: 33 },
  { file: 'routes/metaverse.ts', line: 148 },
  { file: 'routes/metaverse.ts', line: 212 },
  { file: 'routes/metaverse.ts', line: 293 },
  { file: 'routes/metaverse.ts', line: 378 },
  { file: 'routes/minorDataProtection.ts', line: 44 },
  { file: 'routes/minorDataProtection.ts', line: 140 },
  { file: 'routes/minorDataProtection.ts', line: 204 },
  { file: 'routes/minorDataProtection.ts', line: 230 },
  { file: 'routes/minorDataProtection.ts', line: 260 },
  { file: 'routes/minorDataProtection.ts', line: 298 },
  { file: 'routes/minorDataProtection.ts', line: 325 },
  { file: 'routes/monitoring.ts', line: 140 },
  { file: 'routes/notifications.ts', line: 25 },
  { file: 'routes/notifications.ts', line: 142 },
  { file: 'routes/notifications.ts', line: 177 },
  { file: 'routes/oauth.ts', line: 35 },
  { file: 'routes/oauth.ts', line: 68 },
  { file: 'routes/oauth.ts', line: 101 },
  { file: 'routes/oauth.ts', line: 134 },
  { file: 'routes/organizations.ts', line: 35 },
  { file: 'routes/organizations.ts', line: 69 },
  { file: 'routes/organizations.ts', line: 125 },
  { file: 'routes/organizations.ts', line: 161 },
  { file: 'routes/organizations.ts', line: 206 },
  { file: 'routes/organizations.ts', line: 235 },
  { file: 'routes/organizations.ts', line: 269 },
  { file: 'routes/organizations.ts', line: 328 },
  { file: 'routes/payments.ts', line: 585 },
  { file: 'routes/payments.ts', line: 687 },
  { file: 'routes/payments.ts', line: 751 },
  { file: 'routes/payments.ts', line: 786 },
  { file: 'routes/payments.ts', line: 819 },
  { file: 'routes/payments.ts', line: 854 },
  { file: 'routes/payments.ts', line: 924 },
  { file: 'routes/payments.ts', line: 1013 },
  { file: 'routes/payments.ts', line: 1096 },
  { file: 'routes/payments.ts', line: 1148 },
  { file: 'routes/payments.ts', line: 1182 },
  { file: 'routes/payments.ts', line: 1213 },
  { file: 'routes/payments.ts', line: 1272 },
  { file: 'routes/payments.ts', line: 1318 },
  { file: 'routes/payments.ts', line: 1350 },
  { file: 'routes/payments.ts', line: 1380 },
  { file: 'routes/payments.ts', line: 1416 },
  { file: 'routes/payments.ts', line: 1462 },
  { file: 'routes/payments.ts', line: 1493 },
  { file: 'routes/payments.ts', line: 1532 },
  { file: 'routes/payments.ts', line: 1572 },
  { file: 'routes/payments.ts', line: 1614 },
  { file: 'routes/performance.ts', line: 16 },
  { file: 'routes/permissionRequests.ts', line: 30 },
  { file: 'routes/permissionRequests.ts', line: 66 },
  { file: 'routes/permissionRequests.ts', line: 130 },
  { file: 'routes/platform-webhooks.ts', line: 71 },
  { file: 'routes/platform-webhooks.ts', line: 154 },
  { file: 'routes/platform-webhooks.ts', line: 232 },
  { file: 'routes/prediction-learning.ts', line: 23 },
  { file: 'routes/prediction-learning.ts', line: 94 },
  { file: 'routes/prediction-learning.ts', line: 434 },
  { file: 'routes/prediction-learning.ts', line: 456 },
  { file: 'routes/prediction-learning.ts', line: 478 },
  { file: 'routes/prediction-saas.ts', line: 102 },
  { file: 'routes/prediction-saas.ts', line: 174 },
  { file: 'routes/predictions.ts', line: 21 },
  { file: 'routes/predictions.ts', line: 67 },
  { file: 'routes/predictions.ts', line: 116 },
  { file: 'routes/predictions.ts', line: 145 },
  { file: 'routes/predictions.ts', line: 164 },
  { file: 'routes/predictions.ts', line: 185 },
  { file: 'routes/publish-queue.ts', line: 51 },
  { file: 'routes/publish-queue.ts', line: 145 },
  { file: 'routes/publish-queue.ts', line: 185 },
  { file: 'routes/qualityMetrics.ts', line: 118 },
  { file: 'routes/quests.ts', line: 38 },
  { file: 'routes/quests.ts', line: 58 },
  { file: 'routes/reports.ts', line: 50 },
  { file: 'routes/reports.ts', line: 109 },
  { file: 'routes/reports.ts', line: 170 },
  { file: 'routes/reports.ts', line: 210 },
  { file: 'routes/reports.ts', line: 279 },
  { file: 'routes/reports.ts', line: 328 },
  { file: 'routes/reports.ts', line: 396 },
  { file: 'routes/reports.ts', line: 526 },
  { file: 'routes/reports.ts', line: 587 },
  { file: 'routes/reports.ts', line: 648 },
  { file: 'routes/reports.ts', line: 684 },
  { file: 'routes/reports.ts', line: 720 },
  { file: 'routes/reports.ts', line: 775 },
  { file: 'routes/reports.ts', line: 808 },
  { file: 'routes/reports.ts', line: 844 },
  { file: 'routes/reports.ts', line: 879 },
  { file: 'routes/reports.ts', line: 914 },
  { file: 'routes/reports.ts', line: 978 },
  { file: 'routes/rewards.ts', line: 51 },
  { file: 'routes/runMigrations.ts', line: 19 },
  { file: 'routes/specialModes.ts', line: 16 },
  { file: 'routes/specialModes.ts', line: 45 },
  { file: 'routes/specialModes.ts', line: 81 },
  { file: 'routes/specialModes.ts', line: 96 },
  { file: 'routes/state.ts', line: 78 },
  { file: 'routes/sustainability.ts', line: 18 },
  { file: 'routes/sustainability.ts', line: 81 },
  { file: 'routes/sustainability.ts', line: 198 },
  { file: 'routes/sustainability.ts', line: 234 },
  { file: 'routes/sustainability.ts', line: 289 },
  { file: 'routes/tampering.ts', line: 42 },
  { file: 'routes/tampering.ts', line: 75 },
  { file: 'routes/tampering.ts', line: 231 },
  { file: 'routes/training-feedback-loops.ts', line: 90 },
  { file: 'routes/training-feedback-loops.ts', line: 239 },
  { file: 'routes/training-feedback-loops.ts', line: 331 },
  { file: 'routes/training-feedback-loops.ts', line: 462 },
  { file: 'routes/training-feedback-loops.ts', line: 547 },
  { file: 'routes/training-feedback-loops.ts', line: 585 },
  { file: 'routes/training-feedback-loops.ts', line: 641 },
  { file: 'routes/upsell.ts', line: 34 },
  { file: 'routes/upsell.ts', line: 68 },
  { file: 'routes/upsell.ts', line: 125 },
  { file: 'routes/upsell.ts', line: 174 },
  { file: 'routes/upsell.ts', line: 210 },
  { file: 'routes/userProfile.ts', line: 28 },
  { file: 'routes/userProfile.ts', line: 112 },
  { file: 'routes/userProfile.ts', line: 178 },
  { file: 'routes/validation.ts', line: 33 },
  { file: 'routes/validation.ts', line: 107 },
  { file: 'routes/validation.ts', line: 163 },
  { file: 'routes/validation.ts', line: 194 },
  { file: 'routes/validation.ts', line: 224 },
  { file: 'routes/verification.ts', line: 36 },
  { file: 'routes/verification.ts', line: 133 },
  { file: 'routes/verification.ts', line: 204 },
  { file: 'routes/video.ts', line: 55 },
  { file: 'routes/video.ts', line: 107 },
  { file: 'routes/video.ts', line: 161 },
  { file: 'routes/video.ts', line: 196 },
  { file: 'routes/video.ts', line: 250 },
  { file: 'routes/video.ts', line: 299 },
  { file: 'routes/webhooks.ts', line: 21 },
  { file: 'routes/webhooks.ts', line: 75 },
  { file: 'schemas/dashboard.ts', line: 370 },
];

// Group errors by file
const errorsByFile = {};
errors.forEach(err => {
  if (!errorsByFile[err.file]) {
    errorsByFile[err.file] = [];
  }
  errorsByFile[err.file].push(err.line);
});

function fixFile(filePath, linesToFix) {
  const fullPath = path.join(serverDir, filePath);
  console.log(`Processing: ${filePath} (lines: ${linesToFix.join(', ')})`);

  let content = fs.readFileSync(fullPath, 'utf8');
  const lines = content.split('\n');
  let modified = false;

  // Sort lines in descending order to avoid offset issues
  linesToFix.sort((a, b) => b - a);

  linesToFix.forEach(lineNum => {
    const lineIndex = lineNum - 1; // Convert to 0-based
    if (lineIndex < 0 || lineIndex >= lines.length) {
      console.log(`  ⚠ Line ${lineNum} out of range`);
      return;
    }

    const line = lines[lineIndex];
    
    // Check if line is a function definition without return type
    // Pattern: function name(...) { or export function name(...) {
    const funcMatch = line.match(/^(export\s+)?(async\s+)?function\s+\w+\s*\([^)]*\)\s*\{?$/);
    if (funcMatch) {
      // Add : void return type
      const newLine = line.replace(/(\{?)$/, ': void$1');
      lines[lineIndex] = newLine;
      modified = true;
      console.log(`  ✓ Line ${lineNum}: Added : void return type`);
    }
    
    // Check if line is an arrow function without return type
    // Pattern: => {  or => async (req, res, next) => {
    const arrowMatch = line.match(/=>\s*\{?$/);
    if (arrowMatch && !line.includes(': void') && !line.includes(': Promise')) {
      // This is likely an async arrow function that needs void return type
      // Look at the previous line to see if it's async
      const prevLine = lineIndex > 0 ? lines[lineIndex - 1] : '';
      if (prevLine.includes('async')) {
        // The async is on previous line, this line just has => {
        // We need to add void before the =>
        const newLine = line.replace(/=>/, ': void =>');
        lines[lineIndex] = newLine;
        modified = true;
        console.log(`  ✓ Line ${lineNum}: Added : void to arrow function`);
      }
    }
  });

  if (modified) {
    fs.writeFileSync(fullPath, lines.join('\n'), 'utf8');
    console.log(`  ✓ Saved: ${filePath}`);
  } else {
    console.log(`  - No changes: ${filePath}`);
  }
}

// Process each file
Object.keys(errorsByFile).forEach(file => {
  fixFile(file, errorsByFile[file]);
});

console.log('\nDone! Run "npm run type-check" to verify.');
