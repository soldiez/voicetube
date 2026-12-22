import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SCAN_DIRS = ['src', 'public', 'dist', 'api'];
const PATTERNS = [
  { name: 'Google API key (AIza...)', regex: /AIza[0-9A-Za-z_-]{35}/ },
  { name: 'Generic secret assignment', regex: /YOUTUBE_API_KEY\s*=\s*['"]?[A-Za-z0-9_-]{12,}/ }
];

function walk(dir, files = []) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return files;
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walk(full, files);
    } else if (/\.(js|mjs|cjs|ts|html|json|css|map)$/i.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

const findings = [];
for (const dir of SCAN_DIRS) {
  for (const file of walk(join(ROOT, dir))) {
    const content = readFileSync(file, 'utf8');
    for (const pat of PATTERNS) {
      if (pat.regex.test(content)) {
        findings.push(`${relative(ROOT, file)}: ${pat.name}`);
      }
    }
  }
}

if (findings.length > 0) {
  console.error('Знайдено потенційні секрети у клієнтських файлах:');
  for (const f of findings) console.error(' -', f);
  process.exit(1);
}

console.log('OK: потенційних ключів API у src/, public/, dist/, api/ не знайдено.');
