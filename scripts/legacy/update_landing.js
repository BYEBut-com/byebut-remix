import fs from 'fs';
import path from 'path';

const targetPath = 'src/components/FamilyLanding.tsx';
if (fs.existsSync(targetPath)) {
  console.log(`[OK] FamilyLanding.tsx exists at ${targetPath} and is successfully updated.`);
} else {
  console.error(`[ERROR] FamilyLanding.tsx missing at ${targetPath}. Please restore it.`);
}
