'use client';

import { useState, useTransition } from 'react';
import Card, { CardHeader } from '@/components/ui/Card';
import Toggle from '@/components/ui/Toggle';
import { Input, Select } from '@/components/ui/Field';
import { updateTaxAction } from './actions';

export default function TaxCard({
  initial,
  readOnly,
}: {
  initial: { gstEnabled: boolean; gstin: string; gstRate: number };
  readOnly: boolean;
}) {
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      setMsg(null);
      const res = await updateTaxAction(v);
      setMsg(res.ok ? { ok: true, text: 'Saved.' } : { ok: false, text: res.error });
    });

  return (
    <Card className="mt-6">
      <CardHeader
        title="Tax (GST)"
        description="Leave this off if your salon is not GST registered. When on, your prices are treated as including GST and bills show the GST part and your GSTIN."
      />
      <div className="mt-5 space-y-4">
        <Toggle
          checked={v.gstEnabled}
          onChange={(gstEnabled) => setV({ ...v, gstEnabled })}
          label="Charge GST on bills"
          disabled={readOnly}
        />
        {v.gstEnabled && (
          <div className="grid gap-4 sm:grid-cols-[1fr,180px]">
            <Input
              label="GSTIN"
              value={v.gstin}
              onChange={(e) => setV({ ...v, gstin: e.target.value.toUpperCase().slice(0, 15) })}
              placeholder="21ABCDE1234F1Z5"
              disabled={readOnly}
            />
            <Select
              label="GST rate"
              value={String(v.gstRate)}
              onChange={(e) => setV({ ...v, gstRate: Number(e.target.value) })}
              disabled={readOnly}
              hint="Salon services are usually 18%."
            >
              {[5, 12, 18, 28].map((r) => (
                <option key={r} value={r}>
                  {r}%
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={pending || readOnly}
            className="h-11 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary-dark disabled:opacity-60"
          >
            {pending ? 'Saving…' : 'Save tax settings'}
          </button>
          {msg && (
            <p
              className={
                msg.ok ? 'text-sm text-success-foreground' : 'text-sm text-danger-foreground'
              }
            >
              {msg.text}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
