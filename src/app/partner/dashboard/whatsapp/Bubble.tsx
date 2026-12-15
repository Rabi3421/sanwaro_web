import React from 'react';

/** A message drawn the way WhatsApp shows it. */
export default function Bubble({ text, footer }: { text: string; footer?: string | null }) {
  return (
    <div className="rounded-2xl bg-[#ECE5DD] p-4">
      <div className="max-w-[92%] rounded-xl rounded-tl-sm bg-white px-3.5 py-2.5 text-sm text-[#111B21] shadow-sm">
        <p className="whitespace-pre-wrap break-words">{text || ' '}</p>
        {footer && <p className="mt-1.5 text-xs text-[#667781]">{footer}</p>}
        <p className="mt-1 text-right text-[11px] text-[#667781]">10:30 am</p>
      </div>
    </div>
  );
}
