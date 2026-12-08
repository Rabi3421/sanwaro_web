import Link from 'next/link';
import Card from '@/components/ui/Card';
import { requirePlatformRole } from '@/server/auth/session';
import { sql } from '@/server/db';
import { formatDateTime } from '@/lib/datetime';
import { describeAction } from './describe';

export const metadata = { title: 'Audit log' };

export default async function AuditPage() {
  await requirePlatformRole(['SUPER_ADMIN'], '/admin/audit');
  const rows = await sql<
    {
      id: number;
      action: string;
      created_at: Date;
      actor: string | null;
      target_type: string | null;
      target_id: string | null;
      ip: string | null;
      meta: Record<string, unknown>;
    }[]
  >`
    select l.id, l.action, l.created_at, l.target_type, l.target_id, l.ip, l.meta,
           coalesce(u.name, u.email, u.phone) as actor
    from audit_log l left join users u on u.id = l.actor_id
    order by l.created_at desc limit 200`;

  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-foreground">Audit log</h1>
      <p className="mt-1 text-muted-foreground">
        Every sign in and every decision, newest first. Entries can’t be edited.
      </p>
      <Card padding="none" className="mt-8 overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-5 py-3 font-semibold">When</th>
              <th className="px-5 py-3 font-semibold">Who</th>
              <th className="px-5 py-3 font-semibold">What</th>
              <th className="px-5 py-3 font-semibold">Note</th>
              <th className="px-5 py-3 font-semibold">IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap px-5 py-3 text-muted-foreground">
                  {formatDateTime(r.created_at)}
                </td>
                <td className="px-5 py-3 font-semibold text-foreground">
                  {r.actor ?? (r.target_type === 'login' ? r.target_id : '—')}
                </td>
                <td className="px-5 py-3 text-foreground">
                  {r.target_type === 'application' && r.target_id ? (
                    <Link
                      href={`/admin/applications/${r.target_id}`}
                      className="hover:text-primary"
                    >
                      {describeAction(r.action)}
                    </Link>
                  ) : (
                    describeAction(r.action)
                  )}
                </td>
                <td className="max-w-xs truncate px-5 py-3 text-muted-foreground">
                  {typeof r.meta?.note === 'string' ? r.meta.note : ''}
                </td>
                <td className="px-5 py-3 text-muted-foreground">{r.ip ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
