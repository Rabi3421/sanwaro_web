'use client';

import React, { useState, useEffect, useRef } from 'react';
import Icon from '@/components/ui/AppIcon';

const faqs = [
  {
    q: 'How quickly can I get my salon listed on Sanwaro?',
    a: 'Once you submit your details, our team reviews and activates your profile within 24–48 hours. After that, you can add your services, staff and availability yourself.',
  },
  {
    q: 'Is there really no fee during the pilot?',
    a: "Yes. During our pilot phase, joining and using Sanwaro is completely free. We're focused on building the best product for salons and customers first. We'll give you advance notice before any paid plans are introduced.",
  },
  {
    q: 'Do I need technical knowledge to use Sanwaro?',
    a: 'Not at all. The salon dashboard is designed to be simple and intuitive. If you can use WhatsApp, you can manage your Sanwaro profile.',
  },
  {
    q: 'Can I control which services and times are available for booking?',
    a: 'Absolutely. You set your working hours, services, staff and availability. Customers can only book in slots you make available. You can block time, add breaks and update your schedule at any time.',
  },
  {
    q: "What happens if a customer doesn't show up?",
    a: "We send automated reminders to customers before their appointment. We're also building a no-show protection system for the future. For now, you can manage cancellations directly from your dashboard.",
  },
  {
    q: 'Which cities is Sanwaro available in?',
    a: "We're starting with Mumbai, Delhi, Bengaluru, Pune, Hyderabad, Chennai, Kolkata and a few more cities. If your city isn't listed, register anyway — we'll notify you when we expand.",
  },
];

export default function BusinessFaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.querySelectorAll('.reveal-on-scroll').forEach((el, i) => {
              setTimeout(() => el.classList.add('is-visible'), i * 80);
            });
          }
        });
      },
      { threshold: 0.1 }
    );
    if (sectionRef?.current) observer?.observe(sectionRef?.current);
    return () => observer?.disconnect();
  }, []);

  return (
    <section ref={sectionRef} className="section-padding bg-cream">
      <div className="max-w-3xl mx-auto px-5 md:px-8">
        <div className="text-center mb-12 reveal-on-scroll">
          <span
            className="text-xs font-700 uppercase tracking-widest text-primary mb-3 block"
            style={{ fontWeight: 700 }}
          >
            FAQ
          </span>
          <h2 className="font-display text-section-title text-foreground tracking-tight">
            Common questions
          </h2>
        </div>

        <div className="flex flex-col gap-3">
          {faqs?.map((faq, i) => (
            <div
              key={i}
              className={`reveal-on-scroll reveal-on-scroll-delay-${Math.min(i + 1, 4)} bg-card rounded-xl border border-border overflow-hidden transition-all duration-200`}
            >
              <button
                className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left"
                onClick={() => setOpenIndex(openIndex === i ? null : i)}
                aria-expanded={openIndex === i}
              >
                <span className="text-sm font-600 text-foreground" style={{ fontWeight: 600 }}>
                  {faq?.q}
                </span>
                <div
                  className={`flex-shrink-0 transition-transform duration-200 ${openIndex === i ? 'rotate-180' : ''}`}
                >
                  <Icon name="ChevronDownIcon" size={18} className="text-muted-foreground" />
                </div>
              </button>
              {openIndex === i && (
                <div className="px-5 pb-5">
                  <div className="h-px bg-border mb-4" />
                  <p className="text-sm text-muted-foreground leading-relaxed">{faq?.a}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
