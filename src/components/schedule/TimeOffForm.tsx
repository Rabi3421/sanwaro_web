'use client';

import React, { useState } from 'react';
import Button from '@/components/ui/Button';
import Toggle from '@/components/ui/Toggle';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { TIME_OFF_KINDS, type TimeOffKind } from '@/lib/schedule';

export interface TimeOffValues {
  from: string;
  to: string;
  allDay: boolean;
  startTime?: string;
  endTime?: string;
  kind: TimeOffKind;
  note: string;
}

/** Dates (or part of one day), a reason and a note. */
export default function TimeOffForm({
  today,
  submitLabel,
  pending,
  onSubmit,
  children,
}: {
  today: string;
  submitLabel: string;
  pending: boolean;
  onSubmit: (v: TimeOffValues) => void;
  /** Extra fields above, e.g. who it's for. */
  children?: React.ReactNode;
}) {
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [allDay, setAllDay] = useState(true);
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('18:00');
  const [kind, setKind] = useState<TimeOffKind>('LEAVE');
  const [note, setNote] = useState('');
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          from,
          to: allDay ? to : from,
          allDay,
          ...(allDay ? {} : { startTime, endTime }),
          kind,
          note,
        });
      }}
    >
      {children}
      <Toggle
        checked={allDay}
        onChange={setAllDay}
        label="Whole days"
        description={allDay ? 'From the first day to the last, inclusive.' : 'Part of one day.'}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label={allDay ? 'First day' : 'Day'}
          type="date"
          value={from}
          min={today}
          onChange={(e) => {
            setFrom(e.target.value);
            if (to < e.target.value) setTo(e.target.value);
          }}
          required
        />
        {allDay ? (
          <Input
            label="Last day"
            type="date"
            value={to}
            min={from}
            onChange={(e) => setTo(e.target.value)}
            required
          />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="From"
              type="time"
              step={900}
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
            <Input
              label="To"
              type="time"
              step={900}
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
            />
          </div>
        )}
      </div>
      <Select label="Reason" value={kind} onChange={(e) => setKind(e.target.value as TimeOffKind)}>
        {TIME_OFF_KINDS.map((k) => (
          <option key={k.value} value={k.value}>
            {k.label}
          </option>
        ))}
      </Select>
      <Textarea
        label="Note (optional)"
        value={note}
        maxLength={300}
        onChange={(e) => setNote(e.target.value)}
        placeholder="e.g. Sister’s wedding in Cuttack"
      />
      <Button type="submit" disabled={pending}>
        {pending ? 'Saving…' : submitLabel}
      </Button>
    </form>
  );
}
