// Admin console navigation, shared by the dashboard and the web sidebar.
export type AdminNavItem = { href: string; icon: any; title: string; sub: string };
export type AdminNavGroup = { group: string; items: AdminNavItem[] };

export const ADMIN_NAV: AdminNavGroup[] = [
  {
    group: 'Operations',
    items: [
      { href: '/admin/applications', icon: 'document-text', title: 'Applications', sub: 'Review · approve · reject' },
      { href: '/admin/registration-forms', icon: 'clipboard', title: 'Registration Forms', sub: 'Paid & new forms, share link' },
      { href: '/admin/candidates', icon: 'person', title: 'Candidates', sub: 'Search, filter, export' },
      { href: '/admin/events', icon: 'calendar', title: 'Events', sub: 'Create or edit events' },
      { href: '/admin/judging', icon: 'trophy', title: 'Judging & Scores', sub: 'Score and rank candidates' },
    ],
  },
  {
    group: 'Auditions & Fans',
    items: [
      { href: '/admin/auditions', icon: 'git-network', title: 'Rounds & Auditions', sub: 'Rounds, call letters, updates' },
      { href: '/admin/voting', icon: 'heart', title: 'Fan Voting', sub: "Free People's Choice polls" },
      { href: '/admin/results', icon: 'medal', title: 'Results', sub: 'Announce winners, schedule' },
      { href: '/admin/stories', icon: 'star', title: 'Star Stories', sub: 'Winners & alumni stories' },
    ],
  },
  {
    group: 'Finance',
    items: [
      { href: '/admin/ledger', icon: 'book', title: 'Ledger', sub: 'Income, expenses, refunds' },
      { href: '/admin/fees', icon: 'cash', title: 'Fee Collection', sub: 'Record cash / UPI fees, refunds' },
      { href: '/admin/payments', icon: 'card', title: 'Online Payments', sub: 'Razorpay transactions' },
      { href: '/admin/payment-settings', icon: 'key', title: 'Payment Settings', sub: 'Razorpay keys, UPI, bank, cash' },
    ],
  },
  {
    group: 'People & Engagement',
    items: [
      { href: '/admin/users', icon: 'people', title: 'Users & Roles', sub: 'Participants, judges, admins' },
      { href: '/admin/campaigns', icon: 'rocket', title: 'Campaigns & Banners', sub: 'Schedule push, in-app, email' },
      { href: '/admin/broadcast', icon: 'megaphone', title: 'Quick Broadcast', sub: 'Send a notification now' },
      { href: '/admin/deletion-requests', icon: 'trash', title: 'Deletion Requests', sub: 'Account deletion (website)' },
    ],
  },
  {
    group: 'Configuration',
    items: [
      { href: '/admin/content', icon: 'image', title: 'Content & Videos', sub: 'Founder, reality show, stars' },
      { href: '/admin/settings', icon: 'call', title: 'Contact & Social', sub: 'WhatsApp, phone, address, links' },
      { href: '/admin/audit-log', icon: 'shield-checkmark', title: 'Audit Log', sub: 'Who changed what, when' },
    ],
  },
];
