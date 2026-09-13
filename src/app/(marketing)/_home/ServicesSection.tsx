'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import Icon from '@/components/ui/AppIcon';

const services = [
  {
    icon: 'ScissorsIcon',
    label: 'Haircut',
    href: '/services#haircuts',
    color: 'bg-primary-soft',
    iconColor: 'text-primary',
  },
  {
    icon: 'SparklesIcon',
    label: 'Hair Styling',
    href: '/services#hair-styling',
    color: 'bg-cream',
    iconColor: 'text-primary-dark',
  },
  {
    icon: 'UserIcon',
    label: 'Beard',
    href: '/services#beard-grooming',
    color: 'bg-muted',
    iconColor: 'text-foreground',
  },
  {
    icon: 'FaceSmileIcon',
    label: 'Facial',
    href: '/services#facial-skin',
    color: 'bg-primary-soft',
    iconColor: 'text-primary',
  },
  {
    icon: 'HandRaisedIcon',
    label: 'Nails',
    href: '/services#nails',
    color: 'bg-cream',
    iconColor: 'text-primary-dark',
  },
  {
    icon: 'HeartIcon',
    label: 'Spa',
    href: '/services#spa-wellness',
    color: 'bg-muted',
    iconColor: 'text-foreground',
  },
  {
    icon: 'SwatchIcon',
    label: 'Hair Colour',
    href: '/services#hair-colour',
    color: 'bg-primary-soft',
    iconColor: 'text-primary',
  },
  {
    icon: 'StarIcon',
    label: 'Makeup',
    href: '/services#makeup',
    color: 'bg-cream',
    iconColor: 'text-primary-dark',
  },
];

export default function ServicesSection() {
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
      { threshold: 0.15 }
    );
    if (sectionRef.current) observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={sectionRef} id="services" className="section-padding bg-background grid-lines-bg">
      <div className="max-w-7xl mx-auto px-5 md:px-8">
        <div className="text-center mb-12 reveal-on-scroll">
          <span
            className="text-xs font-700 uppercase tracking-widest text-primary mb-3 block"
            style={{ fontWeight: 700 }}
          >
            Browse by category
          </span>
          <h2 className="font-display text-section-title text-foreground tracking-tight">
            What are you looking for?
          </h2>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-4 md:grid-cols-8 gap-4 md:gap-5">
          {services.map((service, i) => (
            <Link
              key={service.label}
              href={service.href}
              className={`reveal-on-scroll reveal-on-scroll-delay-${Math.min(i + 1, 4)} flex flex-col items-center gap-3 group cursor-pointer`}
            >
              <div
                className={`service-icon-card w-14 h-14 md:w-16 md:h-16 rounded-2xl ${service.color} flex items-center justify-center border border-border shadow-card`}
              >
                <Icon name={service.icon as never} size={24} className={service.iconColor} />
              </div>
              <span
                className="text-xs md:text-sm font-600 text-foreground/80 group-hover:text-primary transition-colors text-center"
                style={{ fontWeight: 600 }}
              >
                {service.label}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
