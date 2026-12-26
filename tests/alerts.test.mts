// Error emails must be useful without carrying anyone's personal details.
const { buildAlert } = await import('../src/server/error-alert.ts');
const err = Object.assign(
  new Error(
    'Key (phone)=(+919876543210) for asha@example.com "Asha Rani" 1b4e28ba-2fa1-41d2-883f-0016d3cca427 exists'
  ),
  { code: '23505', digest: '123' }
);
const a = buildAlert(err, 'POST /reset-password/[token] (action)');
const leaks = ['9876543210', 'asha@', 'Asha Rani', '1b4e28ba'].filter((x) =>
  (a.text + a.subject + a.key).includes(x)
);
console.log(a.text);
if (leaks.length || !a.text.includes('23505')) {
  console.log('LEAKED', leaks);
  process.exit(1);
}
console.log('ALL CHECKS PASSED');
