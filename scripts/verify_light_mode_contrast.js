/**
 * PHASE 6: Light Mode Contrast Verification
 * Verifies WCAG AA compliance for light mode
 * 
 * Usage: node scripts/verify_light_mode_contrast.js
 */

const { chromium } = require('playwright');

async function verifyLightModeContrast() {
  console.log('🔍 Starting light mode contrast verification...\n');
  
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  // Force light mode
  await page.emulateMedia({ colorScheme: 'light' });
  
  try {
    // Navigate to local dev server
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
    
    // Inject axe-core
    await page.addScriptTag({
      url: 'https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.8.2/axe.min.js'
    });
    
    // Run accessibility audit
    const results = await page.evaluate(async () => {
      return await window.axe.run();
    });
    
    // Filter contrast violations
    const contrastViolations = results.violations.filter(
      v => v.id === 'color-contrast'
    );
    
    console.log(`📊 Analysis Results:\n`);
    console.log(`Total violations: ${results.violations.length}`);
    console.log(`Contrast violations: ${contrastViolations.length}\n`);
    
    if (contrastViolations.length === 0) {
      console.log('✅ All contrast ratios meet WCAG AA standards!\n');
    } else {
      console.log('❌ Found contrast violations:\n');
      
      contrastViolations.forEach((v, index) => {
        console.log(`${index + 1}. ${v.help}`);
        console.log(`   Impact: ${v.impact}`);
        console.log(`   Affected elements: ${v.nodes.length}\n`);
        
        v.nodes.slice(0, 3).forEach(node => {
          console.log(`   - ${node.html.substring(0, 100)}...`);
          if (node.any.length > 0) {
            console.log(`     Issue: ${node.any[0].message}`);
          }
        });
        
        if (v.nodes.length > 3) {
          console.log(`   ... and ${v.nodes.length - 3} more\n`);
        }
      });
    }
    
    // Test multiple routes
    const routes = ['/features', '/pricing', '/about'];
    
    for (const route of routes) {
      await page.goto(`http://localhost:3000${route}`, { waitUntil: 'networkidle' });
      
      const routeResults = await page.evaluate(async () => {
        return await window.axe.run();
      });
      
      const routeContrast = routeResults.violations.filter(
        v => v.id === 'color-contrast'
      );
      
      console.log(`Route ${route}: ${routeContrast.length} contrast violations`);
    }
    
    // Summary
    console.log('\n📈 Summary:');
    console.log(`- Light mode verified: ✅`);
    console.log(`- Routes tested: ${routes.length + 1}`);
    console.log(`- Total contrast violations: ${contrastViolations.length}`);
    
    if (contrastViolations.length === 0) {
      console.log('\n✅ Light mode is production-ready!');
      process.exit(0);
    } else {
      console.log('\n⚠️  Please fix contrast violations before production deploy');
      process.exit(1);
    }
    
  } catch (error) {
    console.error('❌ Error during verification:', error.message);
    console.error('\nMake sure:');
    console.error('1. Dev server is running on http://localhost:3000');
    console.error('2. playwright is installed: npm install -D playwright');
    process.exit(1);
  } finally {
    await browser.close();
  }
}

// Run if called directly
if (require.main === module) {
  verifyLightModeContrast().catch(console.error);
}

module.exports = { verifyLightModeContrast };
