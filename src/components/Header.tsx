'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import AppLogo from '@/components/ui/AppLogo';
import Icon from '@/components/ui/AppIcon';

const navLinks = [
  { label: 'Explore', href: '/explore' },
  { label: 'Services', href: '/services' },
  { label: 'For Business', href: '/for-business' },
];

export default function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (menuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [menuOpen]);

  // On explore page, header is always on a light background
  const isExplorePage = pathname === '/explore';
  const isLight = scrolled || isExplorePage;

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          isLight
            ? 'bg-white/90 backdrop-blur-md border-b border-border shadow-sm'
            : 'bg-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-5 md:px-8 h-16 md:h-18 flex items-center justify-between gap-6">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 flex-shrink-0">
            <AppLogo size={34} />
            <span
              className={`font-display font-700 text-xl tracking-tight transition-colors ${
                isLight ? 'text-foreground' : 'text-white'
              }`}
              style={{ fontWeight: 700 }}
            >
              Sanwaro
            </span>
          </Link>

          {/* Center Nav */}
          <nav className="hidden md:flex items-center gap-8">
            {navLinks?.map((link) => {
              const isActive = pathname === link?.href;
              return (
                <Link
                  key={link?.label}
                  href={link?.href}
                  className={`text-sm font-600 transition-colors relative ${
                    isActive
                      ? 'text-primary'
                      : isLight
                        ? 'text-muted-foreground hover:text-primary'
                        : 'text-white/80 hover:text-white'
                  }`}
                  style={{ fontWeight: 600 }}
                >
                  {link?.label}
                  {isActive && (
                    <span className="absolute -bottom-1 left-0 right-0 h-0.5 bg-primary rounded-full" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="hidden md:flex items-center gap-3">
            <Link
              href="#"
              className={`text-sm font-600 px-4 py-2 rounded-full transition-colors ${
                isLight
                  ? 'text-muted-foreground hover:text-foreground'
                  : 'text-white/80 hover:text-white'
              }`}
              style={{ fontWeight: 600 }}
            >
              Sign In
            </Link>
            <Link
              href="/explore"
              className="btn-primary text-sm px-5 py-2.5"
            >
              Find a Salon
            </Link>
          </div>

          {/* Mobile Hamburger */}
          <button
            className={`md:hidden p-2 rounded-lg transition-colors ${
              isLight ? 'text-foreground' : 'text-white'
            }`}
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          >
            {menuOpen ? (
              <Icon name="XMarkIcon" size={22} />
            ) : (
              <Icon name="Bars3Icon" size={22} />
            )}
          </button>
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-40 bg-white/95 backdrop-blur-lg flex flex-col pt-20 px-6 pb-10"
          onClick={(e) => { if (e?.target === e?.currentTarget) setMenuOpen(false); }}
        >
          <nav className="flex flex-col gap-2 flex-1">
            {navLinks?.map((link) => {
              const isActive = pathname === link?.href;
              return (
                <Link
                  key={link?.label}
                  href={link?.href}
                  className={`text-xl font-700 py-4 border-b border-border transition-colors ${
                    isActive ? 'text-primary' : 'text-foreground hover:text-primary'
                  }`}
                  style={{ fontWeight: 700 }}
                  onClick={() => setMenuOpen(false)}
                >
                  {link?.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex flex-col gap-3 mt-6">
            <Link
              href="#"
              className="btn-outline text-center py-3.5 text-base"
              onClick={() => setMenuOpen(false)}
            >
              Sign In
            </Link>
            <Link
              href="/explore"
              className="btn-primary text-center py-3.5 text-base"
              onClick={() => setMenuOpen(false)}
            >
              Find a Salon
            </Link>
          </div>
        </div>
      )}
    </>
  );
}