const fs = require('fs');
const path = require('path');

const serverDir = 'C:\\Users\\byebu\\Desktop\\ByeBut Remix\\server';

// Files with TS7030 errors
const filesToFix = [
  'lib/device-jwt.ts',
  'routes/abTesting.ts',
  'routes/admin/abTesting.ts',
  'routes/admin/retention.ts',
  'routes/agent_learning.ts',
  'routes/ageVerification.ts',
  'routes/audit.ts',
  'routes/auth.ts',
  'routes/autonomous.ts',
  'routes/bicc-monetization.ts',
  'routes/biological_healing.ts',
  'routes/bybotbot.ts',
  'routes/challenges.ts',
  'routes/childProfiles.ts',
  'routes/complianceMetrics.ts',
  'routes/consent.ts',
  'routes/curfew.ts',
  'routes/dashboard/accounts.ts',
  'routes/dashboard/members.ts',
  'routes/dashboard/onboarding.ts',
  'routes/dataOperations.ts',
  'routes/deviceRules.ts',
  'routes/devices-unified.ts',
  'routes/deviceUpdates.ts',
  'routes/dlocal.ts',
  'routes/dpaManagement.ts',
  'routes/energy_discovery.ts',
  'routes/enterpriseMetrics.ts',
  'routes/familyAgreements.ts',
  'routes/familyCalendar.ts',
  'routes/gamificationEvents.ts',
  'routes/geoRouting.ts',
  'routes/habits.ts',
  'routes/image-generation.ts',
  'routes/kyc.ts',
  'routes/landingIntelligence.ts',
  'routes/learning.ts',
  'routes/medals.ts',
  'routes/messages.ts',
  'routes/metaverse.ts',
  'routes/minorDataProtection.ts',
  'routes/monitoring.ts',
  'routes/notifications.ts',
  'routes/oauth.ts',
  'routes/organizations.ts',
  'routes/payments.ts',
  'routes/performance.ts',
  'routes/permissionRequests.ts',
  'routes/platform-webhooks.ts',
  'routes/prediction-learning.ts',
  'routes/prediction-saas.ts',
  'routes/predictions.ts',
  'routes/publish-queue.ts',
  'routes/qualityMetrics.ts',
  'routes/quests.ts',
  'routes/reports.ts',
  'routes/rewards.ts',
  'routes/runMigrations.ts',
  'routes/specialModes.ts',
  'routes/state.ts',
  'routes/sustainability.ts',
  'routes/tampering.ts',
  'routes/training-feedback-loops.ts',
  'routes/upsell.ts',
  'routes/userProfile.ts',
  'routes/validation.ts',
  'routes/verification.ts',
  'routes/video.ts',
  'routes/webhooks.ts',
  'schemas/dashboard.ts',
];

function fixFile(filePath) {
  const fullPath = path.join(serverDir, filePath);
  console.log(`Processing: ${filePath}`);

  let content = fs.readFileSync(fullPath, 'utf8');
  let modified = false;

  // Pattern 1: res.status(X).json(...) without return - add return
  // This pattern: catches res.status().json() at end of line or followed by semicolon
  const pattern1 = /(\s+)res\.status\((\d+)\)\.json\(([^)]+)\);/g;
  content = content.replace(pattern1, (match, indent, status, jsonContent) => {
    // Check if this line already has a return before it
    const lines = content.split('\n');
    const matchIndex = content.indexOf(match);
    const lineStart = content.lastIndexOf('\n', matchIndex) + 1;
    const lineEnd = content.indexOf('\n', matchIndex);
    const line = content.substring(lineStart, lineEnd);
    
    // Skip if already has return
    if (line.trim().startsWith('return')) {
      return match;
    }
    
    modified = true;
    return `${indent}return res.status(${status}).json(${jsonContent});`;
  });

  // Pattern 2: res.json(...) without return - add return
  const pattern2 = /(\s+)res\.json\(([^)]+)\);/g;
  content = content.replace(pattern2, (match, indent, jsonContent) => {
    // Check if this line already has a return before it
    const lines = content.split('\n');
    const matchIndex = content.indexOf(match);
    const lineStart = content.lastIndexOf('\n', matchIndex) + 1;
    const lineEnd = content.indexOf('\n', matchIndex);
    const line = content.substring(lineStart, lineEnd);
    
    // Skip if already has return
    if (line.trim().startsWith('return')) {
      return match;
    }
    
    // Skip if it's part of a return statement already
    if (line.includes('return ')) {
      return match;
    }
    
    modified = true;
    return `${indent}return res.json(${jsonContent});`;
  });

  // Pattern 3: next() without return - add return
  const pattern3 = /(\s+)next\(\);/g;
  content = content.replace(pattern3, (match, indent) => {
    // Check if this line already has a return before it
    const lines = content.split('\n');
    const matchIndex = content.indexOf(match);
    const lineStart = content.lastIndexOf('\n', matchIndex) + 1;
    const lineEnd = content.indexOf('\n', matchIndex);
    const line = content.substring(lineStart, lineEnd);
    
    // Skip if already has return
    if (line.trim().startsWith('return')) {
      return match;
    }
    
    // Skip if it's part of a return statement already
    if (line.includes('return ')) {
      return match;
    }
    
    modified = true;
    return `${indent}return next();`;
  });

  // Pattern 4: In catch blocks: res.status(X).json(...) without return on its own line
  // More careful: find catch blocks and fix the error response
  const pattern4 = /catch\s*\([^)]+\)\s*\{[\s\S]*?res\.status\((\d+)\)\.json\(([^)]+)\);/g;
  content = content.replace(pattern4, (match, status, jsonContent) => {
    // Check if the res.status line already has return
    const lines = match.split('\n');
    const lastLine = lines[lines.length - 1];
    
    if (lastLine.trim().startsWith('return')) {
      return match;
    }
    
    modified = true;
    return match.replace(/res\.status\((\d+)\)\.json\(([^)]+)\);/, 'return res.status($1).json($2);');
  });

  if (modified) {
    fs.writeFileSync(fullPath, content, 'utf8');
    console.log(`  ✓ Fixed: ${filePath}`);
  } else {
    console.log(`  - No changes needed: ${filePath}`);
  }
}

// Process all files
filesToFix.forEach(fixFile);

console.log('\nDone! Run "npm run type-check" to verify.');
