'use client';

import Button from '@/components/ui/Button';

export default function PrintButton() {
  return (
    <Button size="sm" icon="PrinterIcon" onClick={() => window.print()}>
      Print or save as PDF
    </Button>
  );
}
