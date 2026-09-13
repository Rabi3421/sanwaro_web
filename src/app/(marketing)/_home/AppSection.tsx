'use client';

import React, { useEffect, useRef } from 'react';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';

export default function AppSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.querySelectorAll('.reveal-on-scroll').forEach((el, i) => {
              setTimeout(() => el.classList.add('is-visible'), i * 120);
            });
          }
        });
      },
      { threshold: 0.15 }
    );
    if (sectionRef?.current) observer?.observe(sectionRef?.current);
    return () => observer?.disconnect();
  }, []);

  return (
    <section ref={sectionRef} className="section-padding bg-cream relative overflow-hidden">
      <div className="blob-accent absolute top-0 right-0 w-96 h-96 pointer-events-none opacity-60" />
      <div className="blob-primary absolute bottom-0 left-0 w-64 h-64 pointer-events-none opacity-40" />

      <div className="max-w-7xl mx-auto px-5 md:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20 items-center">
          {/* Left — Content */}
          <div className="flex flex-col gap-7">
            <div className="reveal-on-scroll">
              <span
                className="text-xs font-700 uppercase tracking-widest text-primary mb-3 block"
                style={{ fontWeight: 700 }}
              >
                Mobile app
              </span>
              <h2 className="font-display text-section-title text-foreground tracking-tight">
                Sanwaro in your pocket.
              </h2>
            </div>

            <p className="text-muted-foreground text-lg leading-relaxed reveal-on-scroll">
              Book appointments on the go, get reminders, track your stylist&apos;s availability and
              manage everything from your phone.
            </p>

            <div className="flex flex-col gap-3 reveal-on-scroll">
              <p className="text-sm font-600 text-muted-foreground" style={{ fontWeight: 600 }}>
                Available soon on
              </p>
              <div className="flex flex-wrap gap-3">
                {/* App Store */}
                <button className="flex items-center gap-3 bg-foreground text-white px-5 py-3 rounded-xl hover:bg-foreground/85 transition-colors">
                  <Icon name="DevicePhoneMobileIcon" size={22} className="text-white" />
                  <div className="text-left">
                    <p className="text-[10px] text-white/60 uppercase tracking-wide leading-none mb-0.5">
                      Download on the
                    </p>
                    <p
                      className="text-sm font-700 text-white leading-none"
                      style={{ fontWeight: 700 }}
                    >
                      App Store
                    </p>
                  </div>
                </button>
                {/* Google Play */}
                <button className="flex items-center gap-3 bg-foreground text-white px-5 py-3 rounded-xl hover:bg-foreground/85 transition-colors">
                  <Icon name="DevicePhoneMobileIcon" size={22} className="text-white" />
                  <div className="text-left">
                    <p className="text-[10px] text-white/60 uppercase tracking-wide leading-none mb-0.5">
                      Get it on
                    </p>
                    <p
                      className="text-sm font-700 text-white leading-none"
                      style={{ fontWeight: 700 }}
                    >
                      Google Play
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Mini features */}
            <div className="flex flex-wrap gap-4 reveal-on-scroll">
              {['Instant booking', 'Smart reminders', 'Saved favourites', 'Booking history']?.map(
                (f) => (
                  <div key={f} className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Icon name="CheckCircleIcon" size={16} className="text-success" />
                    {f}
                  </div>
                )
              )}
            </div>
          </div>

          {/* Right — Phone mockup */}
          <div className="flex justify-center reveal-on-scroll">
            <div className="relative w-64 md:w-72">
              {/* Phone frame */}
              <div className="bg-foreground rounded-[2.5rem] p-3 shadow-[0_32px_80px_rgba(23,23,23,0.25)]">
                <div className="bg-card rounded-[2rem] overflow-hidden aspect-[9/19]">
                  <AppImage
                    src="https://img.rocket.new/generatedImages/rocket_gen_img_119e97723-1767075064687.png"
                    alt="Mobile app interface showing salon booking screen with clean UI on a smartphone"
                    fill
                    sizes="300px"
                    className="object-cover"
                  />

                  {/* App UI overlay */}
                  <div className="absolute inset-0 flex flex-col justify-end p-4">
                    <div className="glass-warm rounded-xl p-3">
                      <p
                        className="text-xs font-700 text-foreground mb-1"
                        style={{ fontWeight: 700 }}
                      >
                        Booking confirmed!
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        Glamour Studio · Today, 3:00 PM
                      </p>
                      <div className="mt-2 flex items-center gap-1">
                        {[1, 2, 3, 4, 5]?.map((s) => (
                          <svg
                            key={s}
                            width="9"
                            height="9"
                            viewBox="0 0 24 24"
                            className="star-filled"
                          >
                            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                          </svg>
                        ))}
                        <span className="text-[10px] text-muted-foreground ml-1">4.9</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              {/* Floating badge */}
              <div className="absolute -right-8 top-16 glass-warm rounded-xl px-3.5 py-2.5 shadow-card-hover animate-float">
                <p className="text-xs font-700 text-foreground" style={{ fontWeight: 700 }}>
                  1.2 km away
                </p>
                <p className="text-[10px] text-muted-foreground">Open now</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
