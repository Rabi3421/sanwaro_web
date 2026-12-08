export interface NavLink {
  label: string;
  href: string;
}

/** Public header navigation. */
export const publicNav: NavLink[] = [
  { label: 'Book a Salon', href: '/salons' },
  { label: 'Services', href: '/services' },
  { label: 'For Business', href: '/for-business' },
  { label: 'About', href: '/about' },
];

export const ctaLinks = {
  getApp: { label: 'Get the App', href: '/download' },
  partnerSignIn: {
    label: 'Salon Partner Sign In',
    shortLabel: 'Partner Sign In',
    href: '/login',
  },
  joinPartner: { label: 'Join Sanwaro', href: '/partner/register' },
};

/**
 * Routes that open with a full-bleed dark photo. The header stays transparent
 * over them until the page scrolls; every other route gets the solid header.
 */
export const transparentHeaderRoutes = ['/', '/for-business', '/services'];

export interface FooterSection {
  title: string;
  links: NavLink[];
}

export const footerSections: FooterSection[] = [
  {
    title: 'Customers',
    links: [
      { label: 'Book a Salon', href: '/salons' },
      { label: 'My Bookings', href: '/bookings' },
      { label: 'Services', href: '/services' },
      { label: 'Download App', href: '/download' },
      { label: 'Help & Support', href: '/support' },
    ],
  },
  {
    title: 'For Business',
    links: [
      { label: 'Join Sanwaro', href: '/partner/register' },
      { label: 'Partner Login', href: '/login' },
      { label: 'Business Benefits', href: '/for-business' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', href: '/about' },
      { label: 'Contact', href: '/contact' },
      { label: 'RNP Tech Solutions', href: '/about#rnp-tech' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy', href: '/privacy' },
      { label: 'Terms', href: '/terms' },
      { label: 'Cancellation Policy', href: '/cancellation-policy' },
    ],
  },
];

export interface PartnerNavItem extends NavLink {
  /** Heroicons outline icon name. */
  icon: string;
}

export interface PartnerNavGroup {
  id: string;
  label?: string;
  items: PartnerNavItem[];
}

export const partnerDashboardHome = '/partner/dashboard';

export const partnerNavGroups: PartnerNavGroup[] = [
  {
    id: 'manage',
    items: [
      { label: 'Overview', href: '/partner/dashboard', icon: 'Squares2X2Icon' },
      { label: 'Walk-in queue', href: '/partner/dashboard/queue', icon: 'QueueListIcon' },
      { label: 'Calendar', href: '/partner/dashboard/calendar', icon: 'CalendarDaysIcon' },
      { label: 'Bookings', href: '/partner/dashboard/bookings', icon: 'ClipboardDocumentListIcon' },
      { label: 'Services', href: '/partner/dashboard/services', icon: 'ScissorsIcon' },
      { label: 'Staff', href: '/partner/dashboard/staff', icon: 'UserGroupIcon' },
      { label: 'Staff pay', href: '/partner/dashboard/pay', icon: 'BanknotesIcon' },
      { label: 'Customers', href: '/partner/dashboard/customers', icon: 'UsersIcon' },
      { label: 'Reviews', href: '/partner/dashboard/reviews', icon: 'StarIcon' },
      { label: 'Analytics', href: '/partner/dashboard/analytics', icon: 'ChartBarIcon' },
    ],
  },
  {
    id: 'business',
    label: 'Business',
    items: [
      {
        label: 'Business Profile',
        href: '/partner/dashboard/profile',
        icon: 'BuildingStorefrontIcon',
      },
    ],
  },
  {
    id: 'account',
    items: [{ label: 'Settings', href: '/partner/dashboard/settings', icon: 'Cog6ToothIcon' }],
  },
];
