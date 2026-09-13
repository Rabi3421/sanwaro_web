import React from 'react';
import Link from 'next/link';
import AppLogo from '@/components/ui/AppLogo';
import { footerSections } from '@/config/navigation';
import { appStoreLinks, siteConfig, socialLinks } from '@/config/site';

const socialIcons: Record<(typeof socialLinks)[number]['label'], React.ReactNode> = {
  Instagram: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  ),
  'X (Twitter)': (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
    </svg>
  ),
  LinkedIn: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect width="4" height="12" x="2" y="9" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  ),
};

export default function Footer() {
  return (
    <footer className="border-t border-border bg-background">
      <div className="max-w-7xl mx-auto px-5 md:px-8 py-16 md:py-20">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-10 md:gap-8">
          {/* Brand column */}
          <div className="col-span-2 md:col-span-4 lg:col-span-2 flex flex-col gap-4 max-w-xs">
            <Link href="/" className="flex items-center gap-2.5">
              <AppLogo size={32} />
              <span
                className="font-display font-700 text-lg text-foreground"
                style={{ fontWeight: 700 }}
              >
                {siteConfig.name}
              </span>
            </Link>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {siteConfig.description}
            </p>
            {/* App download */}
            <div className="flex items-center gap-2 mt-2">
              <Link
                href={appStoreLinks.appStore.href}
                className="flex items-center gap-2 px-3 py-2 bg-foreground text-white rounded-xl text-xs font-600 hover:bg-foreground/80 transition-colors"
                style={{ fontWeight: 600 }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
                </svg>
                {appStoreLinks.appStore.label}
              </Link>
              <Link
                href={appStoreLinks.googlePlay.href}
                className="flex items-center gap-2 px-3 py-2 bg-foreground text-white rounded-xl text-xs font-600 hover:bg-foreground/80 transition-colors"
                style={{ fontWeight: 600 }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M3.18 23.76c.28.15.6.19.9.1l12.47-7.19-2.79-2.79-10.58 9.88zM.5 1.4C.19 1.7 0 2.17 0 2.78v18.44c0 .61.19 1.08.5 1.38l.07.07 10.33-10.33v-.24L.57 1.33.5 1.4zM20.37 10.23l-2.93-1.69-3.1 3.1 3.1 3.1 2.96-1.71c.84-.49.84-1.29-.03-1.8zM3.18.24L15.65 7.43l-2.79 2.79L2.28.34c.28-.19.62-.23.9-.1z" />
                </svg>
                {appStoreLinks.googlePlay.label}
              </Link>
            </div>
          </div>

          {/* Link columns */}
          {footerSections.map((section) => (
            <div key={section.title} className="flex flex-col gap-3">
              <p
                className="text-[10px] font-700 text-muted-foreground uppercase tracking-[0.15em]"
                style={{ fontWeight: 700 }}
              >
                {section.title}
              </p>
              <div className="flex flex-col gap-2.5">
                {section.links.map((link) => (
                  <Link
                    key={link.label}
                    href={link.href}
                    className="text-sm font-500 text-muted-foreground hover:text-primary transition-colors"
                    style={{ fontWeight: 500 }}
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-12 pt-6 border-t border-border flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
            <p className="text-xs text-muted-foreground/60">
              © {siteConfig.copyrightYear} {siteConfig.name}
            </p>
            <p className="text-xs text-muted-foreground/70">
              A product by{' '}
              <Link
                href={siteConfig.company.href}
                className="font-600 text-muted-foreground hover:text-primary transition-colors"
                style={{ fontWeight: 600 }}
              >
                {siteConfig.company.name}
              </Link>
              .
            </p>
          </div>
          <div className="flex items-center gap-4">
            {/* PLACEHOLDER: social profiles not created yet (src/config/site.ts) */}
            {socialLinks.map((social) => (
              <a
                key={social.label}
                href={social.href}
                className="text-muted-foreground/60 hover:text-primary transition-colors"
                aria-label={social.label}
              >
                {socialIcons[social.label]}
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
