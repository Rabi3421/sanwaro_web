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
  /** Sub-pages; the item then opens and closes instead of linking. */
  children?: NavLink[];
}

export const partnerDashboardHome = '/partner/dashboard';

/**
 * Owner sidebar, top to bottom. Pages not built yet are listed so the owner sees what is
 * coming; the layout marks them "Soon" (see PARTNER_READY_PAGES).
 */
export const partnerNav: PartnerNavItem[] = [
  { label: 'Business summary', href: '/partner/dashboard', icon: 'PresentationChartLineIcon' },
  { label: 'Walk-in queue', href: '/partner/dashboard/queue', icon: 'QueueListIcon' },
  {
    label: 'Appointments',
    href: '/partner/dashboard/bookings',
    icon: 'CalendarDaysIcon',
    children: [
      { label: 'All bookings', href: '/partner/dashboard/bookings' },
      { label: 'Calendar', href: '/partner/dashboard/calendar' },
    ],
  },
  { label: 'POS', href: '/partner/dashboard/pos', icon: 'ShoppingBagIcon' },
  { label: 'Billing', href: '/partner/dashboard/billing', icon: 'ReceiptPercentIcon' },
  {
    label: 'Catalog',
    href: '/partner/dashboard/services',
    icon: 'CubeIcon',
    children: [
      { label: 'Services', href: '/partner/dashboard/services' },
      { label: 'Products', href: '/partner/dashboard/products' },
      { label: 'Packages', href: '/partner/dashboard/packages' },
      { label: 'Memberships', href: '/partner/dashboard/memberships' },
    ],
  },
  {
    label: 'Marketing',
    href: '/partner/dashboard/offers',
    icon: 'MegaphoneIcon',
    children: [
      { label: 'Offers', href: '/partner/dashboard/offers' },
      { label: 'Loyalty points', href: '/partner/dashboard/loyalty' },
      { label: 'Reviews', href: '/partner/dashboard/reviews' },
    ],
  },
  {
    label: 'WhatsApp',
    href: '/partner/dashboard/whatsapp',
    icon: 'ChatBubbleOvalLeftEllipsisIcon',
    children: [
      { label: 'Overview', href: '/partner/dashboard/whatsapp' },
      { label: 'Inbox', href: '/partner/dashboard/whatsapp/inbox' },
      { label: 'Campaigns', href: '/partner/dashboard/whatsapp/campaigns' },
      { label: 'Templates', href: '/partner/dashboard/whatsapp/templates' },
      { label: 'Automatic messages', href: '/partner/dashboard/whatsapp/automations' },
    ],
  },
  { label: 'Clients', href: '/partner/dashboard/customers', icon: 'UsersIcon' },
  {
    label: 'Team',
    href: '/partner/dashboard/staff',
    icon: 'UserGroupIcon',
    children: [
      { label: 'Staff', href: '/partner/dashboard/staff' },
      { label: 'Staff pay', href: '/partner/dashboard/pay' },
      { label: 'Time off & hours', href: '/partner/dashboard/schedule' },
    ],
  },
  { label: 'Reports', href: '/partner/dashboard/analytics', icon: 'ChartBarIcon' },
];

/** Pinned to the bottom of the sidebar. */
export const partnerNavFooter: PartnerNavItem[] = [
  { label: 'Plan & billing', href: '/partner/dashboard/plan', icon: 'CreditCardIcon' },
  { label: 'Business profile', href: '/partner/dashboard/profile', icon: 'BuildingStorefrontIcon' },
  { label: 'Settings', href: '/partner/dashboard/settings', icon: 'Cog6ToothIcon' },
];

/** Owner pages that exist today; every other link in the sidebar shows as "Soon". */
export const PARTNER_READY_PAGES = [
  '/partner/dashboard',
  '/partner/dashboard/queue',
  '/partner/dashboard/bookings',
  '/partner/dashboard/calendar',
  '/partner/dashboard/pos',
  '/partner/dashboard/billing',
  '/partner/dashboard/services',
  '/partner/dashboard/products',
  '/partner/dashboard/packages',
  '/partner/dashboard/memberships',
  '/partner/dashboard/offers',
  '/partner/dashboard/loyalty',
  '/partner/dashboard/reviews',
  '/partner/dashboard/whatsapp',
  '/partner/dashboard/whatsapp/inbox',
  '/partner/dashboard/whatsapp/campaigns',
  '/partner/dashboard/whatsapp/templates',
  '/partner/dashboard/whatsapp/automations',
  '/partner/dashboard/customers',
  '/partner/dashboard/staff',
  '/partner/dashboard/schedule',
  '/partner/dashboard/plan',
  '/partner/dashboard/pay',
  '/partner/dashboard/analytics',
  '/partner/dashboard/profile',
  '/partner/dashboard/settings',
];
