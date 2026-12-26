// Every server action can be called by anyone on the internet, so each must check who is asking.
// This reads the code: an exported action must call a guard itself, or through a local helper.
import { readFile, readdir } from 'node:fs/promises';

const OPEN: Record<string, string> = {
  activateAccount: 'needs the one-time link',
  resetPasswordAction: 'needs the one-time link',
  forgotPasswordAction: 'signed out by nature; limited',
  sendLoginCode: 'signed out by nature; limited',
  verifyLoginCode: 'signed out by nature; limited',
  passwordLogin: 'signed out by nature; limited',
  rateVisitAction: 'needs the private receipt code',
};
const GUARD = /\b(requireMembership|requireStaff|requireUser|requirePlatformRole|getCurrentUser)\(/;
const files = (await readdir('src', { recursive: true }))
  .map((f) => `src/${f.replaceAll('\\', '/')}`)
  .filter((f) => /\.tsx?$/.test(f));
let actions = 0;
const bad: string[] = [];
for (const f of files) {
  const code = (await readFile(f, 'utf8')).replaceAll('\r\n', '\n');
  if (!/^['"]use server['"];/.test(code)) continue;
  // Split into top-level pieces, then see which local helpers contain a guard.
  const parts = code.split(/\n(?=(?:export )?(?:async )?function |(?:export )?const )/);
  const helpers = parts
    .filter((p) => !p.startsWith('export') && GUARD.test(p))
    .map((p) => p.match(/(?:function|const) (\w+)/)?.[1])
    .filter(Boolean);
  const helper = helpers.length ? new RegExp(`\\b(${helpers.join('|')})\\(`) : null;
  for (const p of parts) {
    const name = p.match(/^export (?:async )?(?:function|const) (\w+)/)?.[1];
    if (!name) continue;
    actions++;
    if (!OPEN[name] && !GUARD.test(p) && !helper?.test(p)) bad.push(`${f}: ${name}`);
  }
}
console.log(actions, 'server actions checked');
if (bad.length || actions < 80) {
  console.log('NO GUARD:', bad);
  process.exit(1);
}
console.log('ALL CHECKS PASSED');
