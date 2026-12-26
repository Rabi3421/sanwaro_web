// The production build, asked for real pages as each kind of person. Needs `npm run build` first.
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { check, customer, done, salon, sql } from './live.mts';

// A stand-in for Supabase Storage.
const files = new Map<string, Buffer>();
const storage = createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const path = req
    .url!.replace('/storage/v1/object/authenticated/', '')
    .replace('/storage/v1/object/', '');
  if (req.headers.apikey !== 'test-key') return res.writeHead(401).end();
  if (req.method === 'POST') files.set(path, Buffer.concat(chunks));
  if (req.method === 'GET' && !files.has(path)) return res.writeHead(400).end();
  res.writeHead(200).end(req.method === 'GET' ? files.get(path) : '{}');
});
await new Promise<void>((r) => storage.listen(0, '127.0.0.1', r));

const port = 4200 + Math.floor(Math.random() * 500);
const app = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '-p', String(port), '-H', '127.0.0.1'],
  {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      CRON_SECRET: 'test-cron',
      SUPABASE_URL: `http://127.0.0.1:${(storage.address() as any).port}`,
      SUPABASE_SECRET_KEY: 'test-key',
    },
  }
);
let log = '';
app.stdout.on('data', (d) => (log += d));
app.stderr.on('data', (d) => (log += d));
const base = `http://127.0.0.1:${port}`;
for (let i = 0; ; i++) {
  if (
    await fetch(`${base}/robots.txt`).then(
      (r) => r.ok,
      () => false
    )
  )
    break;
  if (i > 100) throw new Error(`the site didn't start\n${log}`);
  await new Promise((r) => setTimeout(r, 200));
}

const a = await salon(1);
const b = await salon(2);
const person = await customer(1);
const user = async (phone: string, role: string, extra = {}) =>
  (
    await sql`insert into users ${sql({ phone, name: role, platform_role: role, ...extra })} returning id`
  )[0].id;
const login = async (id: string, mfa = false) => {
  const token = randomBytes(32).toString('base64url');
  await sql`insert into sessions (user_id, token_hash, expires_at, method, mfa_at)
            values (${id}, ${createHash('sha256').update(token).digest('hex')}, now() + interval '1 day', 'otp', ${mfa ? new Date() : null})`;
  return `sw_session=${token}`;
};
const twoStep = { totp_enabled_at: new Date(), totp_secret: 'x' };
const who: Record<string, string> = {
  nobody: '',
  customer: await login(person.id),
  owner: await login(a.owner),
  desk: await login(a.desk),
  barber: await login(a.ravi),
  executive: await login(await user('+919500000001', 'EXECUTIVE', twoStep), true),
  admin: await login(await user('+919500000002', 'SUPER_ADMIN', twoStep), true),
  'admin without two-step': await login(await user('+919500000003', 'SUPER_ADMIN', twoStep)),
  suspended: await login(await user('+919500000004', 'USER', { status: 'SUSPENDED' })),
};
const get = (path: string, as: string, init: RequestInit = {}) =>
  fetch(base + path, {
    redirect: 'manual',
    ...init,
    headers: { cookie: who[as], ...init.headers },
  });

const OWNER_PAGES = [
  '',
  '/analytics',
  '/customers',
  '/pay',
  '/staff',
  '/services',
  '/products',
  '/plan',
  '/profile',
  '/offers',
  '/whatsapp',
];
const rules: [string[], string[]][] = [
  [OWNER_PAGES.map((p) => `/partner/dashboard${p}`), ['owner']],
  [
    ['/staff', '/staff/bookings', '/staff/pay', '/staff/time-off', '/staff/clients'],
    ['desk', 'barber'],
  ],
  [['/admin', '/admin/users', '/admin/salons', '/admin/audit', '/admin/plans'], ['admin']],
  [['/admin/applications'], ['admin', 'executive']],
];
for (const [paths, allowed] of rules) {
  const wrong: string[] = [];
  await Promise.all(
    paths.flatMap((p) =>
      Object.keys(who).map(async (w) => {
        const r = await get(p, w);
        const to = r.headers.get('location') ?? '';
        await r.text();
        const ok = allowed.includes(w) ? r.status === 200 : r.status === 307 && !!to;
        if (!ok) wrong.push(`${p} as ${w}: ${r.status} ${to}`);
      })
    )
  );
  check(`${paths[0]} (${paths.length} pages): only ${allowed.join(', ')}`, !wrong.length, wrong);
}
const publicPages = [
  '/',
  '/for-business',
  '/login',
  '/salons',
  '/s/test-salon-1',
  '/partner/register',
  '/sitemap.xml',
];
const statuses = await Promise.all(
  publicPages.map(async (p) => `${p} ${(await get(p, 'nobody')).status}`)
);
check(
  'public pages load',
  statuses.every((s) => s.endsWith(' 200')),
  statuses
);

const home = await get('/', 'nobody');
for (const h of [
  'content-security-policy',
  'x-frame-options',
  'x-content-type-options',
  'referrer-policy',
  'permissions-policy',
  'strict-transport-security',
])
  check(`header ${h}`, home.headers.has(h));
check('no x-powered-by', !home.headers.has('x-powered-by'));

// A salon id in a cookie doesn't open someone else's salon.
const otherSalon = await (
  await fetch(`${base}/partner/dashboard/profile`, {
    headers: { cookie: `${who.owner}; sw_salon=${b.id}` },
  })
).text();
check(
  'a changed salon cookie still shows the owner’s own salon',
  otherSalon.includes('Test Salon 1') && !otherSalon.includes('Test Salon 2')
);

// Files.
const png = Buffer.from('89504e470d0a1a0a', 'hex');
const upload = async (as: string, priv: boolean) => {
  const form = new FormData();
  form.set('file', new File([png], 'a.png', { type: 'image/png' }));
  if (priv) form.set('private', '1');
  return get('/api/uploads', as, { method: 'POST', body: form });
};
check('upload needs sign-in', (await upload('nobody', false)).status === 401);
const doc = (await (await upload('owner', true)).json()).id;
const photo = (await (await upload('owner', false)).json()).id;
const [row] = await sql`select bytes, storage_path from uploads where id = ${doc}`;
check(
  'files go to storage, not the database',
  row.bytes === null && files.has(`uploads/private/${doc}`),
  [...files.keys()]
);
const see = async (id: string) =>
  Object.fromEntries(
    await Promise.all(
      Object.keys(who).map(async (w) => [w, (await get(`/api/uploads/${id}`, w)).status])
    )
  );
const docSeen = await see(doc);
const may = ['owner', 'admin', 'executive'];
check(
  'ID document: only the uploader and two-step staff',
  Object.entries(docSeen).every(([w, s]) => (s === 200) === may.includes(w)),
  docSeen
);
check(
  'photo: anyone',
  Object.values(await see(photo)).every((s) => s === 200)
);
check(
  'the file comes back unchanged',
  Buffer.from(await (await get(`/api/uploads/${doc}`, 'owner')).arrayBuffer()).equals(png)
);
check(
  'documents are never cached',
  (await get(`/api/uploads/${doc}`, 'owner')).headers.get('cache-control') === 'private, no-store'
);
const [old] =
  await sql`insert into uploads (mime, size, bytes) values ('image/png', 8, ${png}) returning id`;
check(
  'files still in the database work',
  (await get(`/api/uploads/${old.id}`, 'nobody')).status === 200
);

check('scheduler refuses strangers', (await get('/api/whatsapp/dispatch', 'admin')).status === 401);
const cron = await get('/api/whatsapp/dispatch', 'nobody', {
  headers: { authorization: 'Bearer test-cron' },
});
check('scheduler runs with its key', cron.status === 200, await cron.text());

if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(app.pid), '/t', '/f']);
else app.kill();
storage.close();
if (/⨯|Error:/.test(log)) check('no errors in the server log', false, log.slice(0, 1500));
await done();
