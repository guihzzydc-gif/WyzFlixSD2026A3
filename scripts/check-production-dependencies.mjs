import { readFileSync } from 'node:fs';

const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
const snapshot = JSON.parse(readFileSync(new URL('../security/dependency-snapshot.json', import.meta.url), 'utf8'));
function compare(a, b) {
  const left = a.split('.').map(Number), right = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return Math.sign(left[i] - right[i]);
  return 0;
}
function affected(version, range) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Verify prerelease versions with an online dependency audit.');
  return range.trim().split(/\s+/).every(rule => {
    const match = /^(>=|<=|>|<|=)?(\d+\.\d+\.\d+)$/.exec(rule);
    if (!match) throw new Error('Unsupported cached advisory range; run an online audit: ' + range);
    const value = compare(version, match[2]);
    switch (match[1] || '=') {
      case '>=': return value >= 0;
      case '<=': return value <= 0;
      case '>': return value > 0;
      case '<': return value < 0;
      default: return value === 0;
    }
  });
}
const issues = new Set();
for (const advisory of snapshot.findings) {
  for (const [location, pkg] of Object.entries(lock.packages)) {
    if (location.endsWith('node_modules/' + advisory.name) && affected(pkg.version, advisory.range)) {
      issues.add(`${advisory.name}@${pkg.version} ${advisory.severity}: ${advisory.url}`);
    }
  }
}
if (issues.size) {
  console.error('Production startup blocked: known vulnerable dependencies remain installed.');
  for (const issue of issues) console.error('- ' + issue);
  console.error('Update dependencies, run a fresh online npm audit, rebuild, and repeat the security tests. See security_best_practices_report.md.');
  process.exitCode = 1;
} else {
  console.log('No matches in the saved advisory snapshot. A fresh online npm audit is still required before deployment.');
}
