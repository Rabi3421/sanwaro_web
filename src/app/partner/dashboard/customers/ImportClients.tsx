'use client';

import React, { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Icon from '@/components/ui/AppIcon';
import Modal from '@/components/ui/Modal';
import { importCustomersAction } from './actions';

const SAMPLE =
  'Name,Mobile,Notes\r\nAsha Patel,9876543210,Prefers Sonu\r\nRavi Kumar,+91 98765 43211,\r\n';

type Result = Awaited<ReturnType<typeof importCustomersAction>>;

/** Upload a CSV of clients (name, mobile, notes). Existing clients keep their details. */
export default function ImportClients() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, start] = useTransition();

  const close = () => {
    setOpen(false);
    setFile(null);
    setResult(null);
  };

  const run = () =>
    start(async () => {
      if (!file) return;
      if (file.size > 1_000_000)
        return setResult({ ok: false, error: 'The file is larger than 1 MB.' });
      const res = await importCustomersAction(await file.text());
      setResult(res);
      if (res.ok) router.refresh();
    });

  return (
    <>
      <Button variant="secondary" icon="ArrowUpTrayIcon" onClick={() => setOpen(true)}>
        Import
      </Button>
      <Modal
        open={open}
        onClose={close}
        title="Import clients"
        description="Bring your client list from a spreadsheet, your phone contacts or another salon app."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={close}>
              {result?.ok ? 'Done' : 'Cancel'}
            </Button>
            {!result?.ok && (
              <Button onClick={run} disabled={!file || pending}>
                {pending ? 'Importing…' : 'Import'}
              </Button>
            )}
          </div>
        }
      >
        {result?.ok ? (
          <div className="space-y-3 text-sm">
            <p className="rounded-xl bg-success-soft px-4 py-3 font-semibold text-success-foreground">
              {result.added} new client{result.added === 1 ? '' : 's'} added
              {result.updated > 0 && `, ${result.updated} already on your list`}.
            </p>
            {result.skipped.length > 0 && (
              <div>
                <p className="font-semibold text-foreground">Skipped rows</p>
                <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto text-muted-foreground">
                  {result.skipped.map((s) => (
                    <li key={s.line}>
                      Line {s.line}: {s.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>
                A CSV file with the columns <b className="text-foreground">Name</b> and{' '}
                <b className="text-foreground">Mobile</b> (Notes is optional).
              </li>
              <li>Indian mobile numbers, with or without +91. Up to 5,000 rows.</li>
              <li>Clients already on your list keep their name and notes.</li>
            </ul>
            <a
              href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`}
              download="sanwaro-clients-sample.csv"
              className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
            >
              <Icon name="ArrowDownTrayIcon" size={16} /> Download a sample file
            </a>
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-border px-4 py-8 text-muted-foreground transition-colors hover:border-primary hover:text-primary"
            >
              <Icon name="DocumentArrowUpIcon" size={32} />
              <span className="font-semibold">{file ? file.name : 'Choose a CSV file'}</span>
            </button>
            <input
              ref={input}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setResult(null);
              }}
            />
            {result && !result.ok && (
              <p
                role="alert"
                className="rounded-xl bg-danger-soft px-4 py-3 font-medium text-danger-foreground"
              >
                {result.error}
              </p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
