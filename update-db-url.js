import fs from 'fs';

const envPath = '.env';
const content = fs.readFileSync(envPath, 'utf8');
const lines = content.split('\n');

// Update DATABASE_URL
const fixedLines = lines.map(line => {
  if (line.startsWith('DATABASE_URL=')) {
    return 'DATABASE_URL=postgresql://postgres:r_g8QxQ.7V4E2cD@db.mkshoaosrtjhsxvwskxe.supabase.co:5432/postgres';
  }
  return line;
});

const fixedContent = fixedLines.join('\n');
fs.writeFileSync(envPath, fixedContent);
console.log('✅ DATABASE_URL actualizada en .env');
