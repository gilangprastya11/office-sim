// Static game data: departments, their heads, names, contracts, missions, upgrades.

export const DEPT_KEYS = ['ENG', 'SALES', 'MKT', 'HR', 'FIN', 'FAC', 'RND', 'SUP'];

const SKIN = ['#f3d2b3', '#e8b48f', '#c98d63', '#9a6440', '#6e4428', '#f6dcc6'];
const HAIR = ['#2a2230', '#4a3328', '#7a4f2c', '#c8913c', '#e3c27a', '#a33b2a', '#8b8790', '#1f1a24'];
const SHIRT = ['#6a9fd8', '#e8603c', '#4f9a6a', '#d9b44a', '#9b6fc4', '#e9e4da', '#3f6fa8', '#c0566e', '#5aa6a0', '#8c6b52'];
const PANTS = ['#3b3446', '#4a5470', '#5c4a3c', '#2e3a4a', '#6b6470'];
export const HAIR_STYLES = ['short', 'bob', 'long', 'bun', 'bald', 'curly', 'spiky', 'slick'];
export const PALETTE = { SKIN, HAIR, SHIRT, PANTS };

export const DEPTS = {
  ENG: {
    name: 'Engineering', short: 'ENG', color: '#6a8fc4', unlock: 0, screen: 'code',
    desc: 'Builds the products your contracts ask for.',
    titles: ['Junior Dev', 'Developer', 'Senior Dev', 'Lead Dev', 'Staff Engineer'],
    head: {
      name: 'Priya Nakamura', title: 'Head of Engineering', trait: 'Perfectionist',
      traitDesc: '+15% Engineering output. Strict: her team slacks less.', strict: true,
      look: { skin: '#e8b48f', hair: '#1f1a24', style: 'bob', shirt: '#3d8f8a', pants: '#3b3446', glasses: true },
    },
  },
  SALES: {
    name: 'Sales', short: 'SAL', color: '#d9a441', unlock: 0, screen: 'chart',
    desc: 'Finds new contract offers and builds reputation.',
    titles: ['Sales Intern', 'Sales Rep', 'Account Exec', 'Senior AE', 'Sales Lead'],
    head: {
      name: 'Marcus Bell', title: 'Head of Sales', trait: 'Smooth talker',
      traitDesc: '+30% Sales leads. Easygoing: his team slacks more.', strict: false,
      look: { skin: '#6e4428', hair: '#1f1a24', style: 'short', shirt: '#e9e4da', pants: '#2e3a4a', tie: '#3f6fa8' },
    },
  },
  MKT: {
    name: 'Marketing', short: 'MKT', color: '#d9746a', unlock: 8000, screen: 'design',
    desc: 'Runs launch campaigns and grows reputation.',
    titles: ['Marketing Intern', 'Copywriter', 'Designer', 'Brand Lead', 'Creative Director'],
    head: {
      name: 'Zoe Lindqvist', title: 'Head of Marketing', trait: 'Trendsetter',
      traitDesc: 'Reputation gains x1.5.', strict: false,
      look: { skin: '#f6dcc6', hair: '#e3c27a', style: 'bun', shirt: '#e8603c', pants: '#4a5470' },
    },
  },
  HR: {
    name: 'People', short: 'HR', color: '#a27cc9', unlock: 10000, screen: 'people',
    desc: 'Keeps morale up and finds better candidates.',
    titles: ['HR Assistant', 'Recruiter', 'HR Generalist', 'People Partner', 'People Lead'],
    head: {
      name: 'Gwen Okafor', title: 'Head of People', trait: 'Empath',
      traitDesc: '+8 morale for the whole company.', strict: false,
      look: { skin: '#9a6440', hair: '#2a2230', style: 'curly', shirt: '#9b6fc4', pants: '#3b3446' },
    },
  },
  FIN: {
    name: 'Finance', short: 'FIN', color: '#5fa37a', unlock: 12000, screen: 'sheet',
    desc: 'Earns interest, bills clients faster and trims payroll.',
    titles: ['Bookkeeper', 'Accountant', 'Analyst', 'Controller', 'Finance Lead'],
    head: {
      name: 'Harold Pratt', title: 'Head of Finance', trait: 'Penny pincher',
      traitDesc: 'Payroll -10%. Strict: his team slacks less.', strict: true,
      look: { skin: '#f3d2b3', hair: '#8b8790', style: 'bald', shirt: '#6b6470', pants: '#3b3446', glasses: true, tie: '#a33b2a' },
    },
  },
  FAC: {
    name: 'Facilities', short: 'FAC', color: '#d98a3c', unlock: 9000, screen: 'dash',
    desc: 'Fixes broken printers and coffee machines automatically.',
    titles: ['Handy Intern', 'Technician', 'IT Support', 'Ops Engineer', 'Ops Lead'],
    head: {
      name: 'Rico Alvarez', title: 'Head of Facilities', trait: 'Handyman',
      traitDesc: 'Repairs take half the time.', strict: false,
      look: { skin: '#c98d63', hair: '#4a3328', style: 'spiky', shirt: '#d98a3c', pants: '#4a5470' },
    },
  },
  RND: {
    name: 'R&D', short: 'R&D', color: '#4fa8b0', unlock: 15000, screen: 'lab', wing: true,
    desc: 'Earns research points you spend on technologies.',
    titles: ['Lab Assistant', 'Researcher', 'Scientist', 'Senior Scientist', 'Principal'],
    head: {
      name: 'Amara Osei', title: 'Head of R&D', trait: 'Visionary',
      traitDesc: '+25% research points.', strict: false,
      look: { skin: '#6e4428', hair: '#2a2230', style: 'long', shirt: '#f4f1ea', pants: '#4a5470', glasses: true },
    },
  },
  SUP: {
    name: 'Support', short: 'SUP', color: '#c9678f', unlock: 12000, screen: 'ticket', wing: true,
    desc: 'Answers client tickets. Shipped work becomes a paying retainer.',
    titles: ['Support Trainee', 'Support Agent', 'Specialist', 'Senior Specialist', 'Support Lead'],
    head: {
      name: 'Tomas Reyes', title: 'Head of Support', trait: 'Patient',
      traitDesc: 'Client satisfaction falls half as fast. Strict: his team slacks less.', strict: true,
      look: { skin: '#c98d63', hair: '#1f1a24', style: 'curly', shirt: '#c9678f', pants: '#2e3a4a' },
    },
  },
};

export const CEO_LOOK = { skin: '#f3d2b3', hair: '#2a2230', style: 'slick', shirt: '#2f3550', pants: '#2f3550', tie: '#c8443a' };
export const VISITOR_LOOK = { skin: '#e8b48f', hair: '#8b8790', style: 'short', shirt: '#4a4f5c', pants: '#4a4f5c', tie: '#d9b44a', glasses: true };

export const FIRST_NAMES = [
  'Alex', 'Sam', 'Jordan', 'Taylor', 'Casey', 'Riley', 'Morgan', 'Jamie', 'Avery', 'Quinn',
  'Noah', 'Mia', 'Leo', 'Ava', 'Ethan', 'Zara', 'Omar', 'Lena', 'Kai', 'Nina',
  'Theo', 'Ivy', 'Felix', 'Ruby', 'Hugo', 'Maya', 'Owen', 'Elif', 'Ravi', 'Sofia',
  'Ben', 'Yuki', 'Dev', 'Iris', 'Max', 'Ana', 'Luca', 'Nora', 'Tariq', 'Wren',
];
export const LAST_INITIALS = 'ABCDEFGHJKLMNOPRSTVWY';

// Legacy perks: bought with points from selling a company; they apply to every new company.
export const LEGACY_PERKS = [
  { id: 'rep10', name: 'Known name', desc: 'Start with +10 reputation.', cost: 4 },
  { id: 'cheapHires', name: 'Talent network', desc: 'Hiring fees are 1.5x salary instead of 2x.', cost: 5 },
  { id: 'coffee', name: 'Good beans', desc: 'Coffee breaks recharge people fully from day 1.', cost: 3 },
  { id: 'loyal', name: 'Old friend', desc: 'One client is already loyal to you (better pay, bigger jobs).', cost: 6 },
  { id: 'canteen', name: 'Hot lunch', desc: 'Start with the canteen.', cost: 6 },
  { id: 'startMkt', name: 'Brought the studio', desc: 'Marketing is open from day 1, head included.', cost: 8 },
];
export const GORDON_LOOK = { skin: '#efc9a8', hair: '#c9c4cc', style: 'slick', shirt: '#2f4a3a', pants: '#2f4a3a', tie: '#d9b44a' };
export const SPECIAL_TRAITS = [{ id: 'reformed', name: 'Reformed', desc: 'Knows every trick in the book. Never skims, and keeps others honest.' }];
export const STAFF_TRAITS = [
  { id: 'none', name: 'Steady', desc: 'No quirks.' },
  { id: 'workaholic', name: 'Workaholic', desc: 'Rarely slacks.' },
  { id: 'slacker', name: 'Procrastinator', desc: 'Slacks off more often.' },
  { id: 'coffee', name: 'Coffee addict', desc: 'Needs more coffee breaks.' },
  { id: 'cheerful', name: 'Cheerful', desc: 'Higher morale.' },
  { id: 'shady', name: 'Sticky fingers', desc: 'Has been known to fiddle the books.' },
];

export const PROJECTS = [
  'Website', 'Mobile App', 'Booking System', 'Online Store', 'Inventory Tool', 'Chatbot',
  'Game Prototype', 'Data Dashboard', 'Payment Portal', 'Smart Home App', 'Learning Platform', 'CRM Integration',
];
export const CLIENTS = [
  'Bloom Bakery', 'Ironpeak Gym', 'Nordic Freight', 'Sunvale Bank', 'Pixel Pals', 'Greenleaf Grocers',
  'Orbit Air', 'Maple Clinic', 'Copperline Hotels', 'Tidewater Logistics', 'Brightpath School', 'Lumen Studios',
];

// Job focus chosen when accepting a contract.
export const FOCUS = {
  rush: { work: 0.75, bug: 2, quality: 0.9, label: 'Rush', desc: 'Less work, more bugs' },
  balanced: { work: 1, bug: 1, quality: 1, label: 'Balanced', desc: 'The usual' },
  polish: { work: 1.3, bug: 0.7, quality: 1.25, label: 'Polish', desc: 'More work, fewer bugs' },
};
export const FOCUS_KEYS = ['rush', 'balanced', 'polish'];
export const TREND_WEEK_DAYS = 5;

// What clients say on the review card, by score band.
export const REVIEW_QUOTES = {
  low: [
    'It crashed during our demo. In front of the board.',
    'We asked for a bicycle and got three wheels.',
    'Our intern found the bugs before lunch.',
    'We will be talking to other agencies.',
  ],
  mid: [
    'It works. Mostly. We are happy enough.',
    'Solid job, a few rough edges.',
    'Does what it says. Nobody cried.',
    'Fine work. We might come back.',
  ],
  high: [
    'Our customers keep asking who built it.',
    'Faster than we hoped and nicer than we pictured.',
    'We framed the launch email. Literally.',
    'You are our agency now. Sorry, everyone else.',
  ],
};

// Three small goals are rolled each morning. progress() reads today's counters.
// at: 'end' goals are judged when the day ends.
const avgMorale = (s) => { const p = s.workers.filter((w) => !w.fired); return p.length ? p.reduce((a, w) => a + w.morale, 0) / p.length : 0; };
export const DAILY_GOALS = [
  { id: 'catch', n: (s, r) => 2 + Math.floor(r() * 3), can: () => true,
    text: (s, n) => `Catch ${n} slackers`, progress: (s) => s.today.caught, reward: { cash: 400 } },
  { id: 'ship8', n: () => 1, can: (s) => s.active.length > 0 || s.offers.length > 0,
    text: () => 'Ship a job that scores 8 or more', progress: (s) => ((s.today.best || 0) >= 8 ? 1 : 0), reward: { cash: 600, rep: 2 } },
  { id: 'morale', n: (s, r) => (r() < 0.5 ? 60 : 65), can: () => true, at: 'end',
    text: (s, n) => `Average morale ${n}+ at closing`, progress: (s) => Math.round(avgMorale(s)), reward: { cash: 500 } },
  { id: 'fix', n: () => 1, can: (s) => s.day >= 2,
    text: () => 'Fix a breakdown', progress: (s) => s.today.fixed || 0, reward: { cash: 300 } },
  { id: 'hire', n: () => 1, can: (s) => Object.keys(s.candidates).some((d) => (s.candidates[d] || []).length && s.workers.filter((w) => w.dept === d && !w.fired).length < s.depts[d].desks),
    text: () => 'Hire someone', progress: (s) => s.today.hired || 0, reward: { cash: 300 } },
  { id: 'revenue', n: (s) => Math.max(1000, Math.round(s.quarter.target / 5 / 500) * 500), can: (s) => s.active.length > 0,
    text: (s, n) => `Earn $${n.toLocaleString('en-US')} from contracts today`, progress: (s) => s.today.revenue, reward: { cash: 800 } },
  { id: 'tickets', n: (s, r) => 4 + Math.floor(r() * 5), can: (s) => s.depts.SUP.unlocked && s.accounts.length > 0,
    text: (s, n) => `Solve ${n} support tickets`, progress: (s) => s.today.resolved, reward: { cash: 500 } },
  { id: 'noburn', n: () => 1, can: (s) => s.day >= 3, at: 'end',
    text: () => 'Nobody burns out today', progress: (s) => (s.today.burnouts ? 0 : 1), reward: { cash: 400 } },
  { id: 'investor', n: () => 1, can: (s) => !!s.visitor,
    text: () => 'Meet the investor in your office', progress: (s) => (s.today.investor > 0 ? 1 : 0), reward: { rep: 2 } },
];

export const UPGRADES = [
  { id: 'plants', name: 'Office plants', cost: 1500, desc: '+6 morale. More greenery everywhere.' },
  { id: 'espresso', name: 'Espresso machine', cost: 3000, desc: '+4 morale, coffee breaks fully recharge.' },
  { id: 'pcs', name: 'Fast computers', cost: 6000, desc: '+20% output for every desk.' },
  { id: 'lounge', name: 'Game lounge', cost: 8000, desc: '+10 morale and breaks melt stress, but people slack a bit more.' },
  { id: 'canteen', name: 'Canteen', cost: 6000, desc: 'Lunch in the kitchen from 12:00. Full energy, -10 stress, +3 morale.' },
];

// Company policies: toggled any time from the Office tab.
export const POLICIES = [
  { id: 'crunch', name: 'Crunch mode', desc: '+25% output. Stress builds almost twice as fast, -6 morale.' },
  { id: 'flex', name: 'Flexible hours', desc: '+6 morale and better overnight rest, but people arrive later.' },
  { id: 'lunch', name: 'Free lunch', desc: '$20 per person a day. +5 morale, energy drains 20% slower.' },
  { id: 'reviews', name: 'Performance reviews', desc: 'Slacking -40% and +20% XP, but -5 morale.' },
];

// Technologies bought with research points from R&D.
export const TECH = [
  { id: 'agile', name: 'Agile sprints', cost: 30, desc: '+10% Engineering output and a 4th contract slot.' },
  { id: 'crm', name: 'CRM system', cost: 35, desc: 'Sales finds leads 25% faster. Up to 6 open offers.' },
  { id: 'ergo', name: 'Ergonomic chairs', cost: 45, desc: 'Stress builds 25% slower.' },
  { id: 'mentor', name: 'Mentorship program', cost: 55, desc: '+50% XP from work and training.' },
  { id: 'cloud', name: 'Cloud servers', cost: 60, desc: 'Breakdowns are 40% rarer, tickets 20% rarer.' },
  { id: 'brand', name: 'Brand playbook', cost: 70, desc: 'Marketing output +25%, reputation gains +20%.' },
  { id: 'billing', name: 'Automated billing', cost: 80, desc: 'Finance income and retainers +25%.' },
  { id: 'enterprise', name: 'Enterprise suite', cost: 110, req: 'agile', desc: 'Unlocks tier 4 contracts at 70 reputation.' },
  { id: 'ai', name: 'AI copilots', cost: 150, req: 'enterprise', desc: '+20% Engineering and Marketing output.' },
];

// Missions are checked against the live state. progress() returns [current, goal].
const staff = (s) => s.workers.filter((w) => !w.fired).length;
const friendPairs = (s) => { let n = 0; for (const w of s.workers) for (const [id, v] of Object.entries(w.rel || {})) if (v >= 40 && w.id < Number(id)) n++; return n; };
export const MISSIONS = [
  { title: 'Take a walk', desc: 'Click the floor to walk over to the Engineering desks.',
    progress: (s) => [s.flags.visitedEng ? 1 : 0, 1], reward: { cash: 500 } },
  { title: 'Land a client', desc: 'Accept a contract offer in the Jobs tab.',
    progress: (s) => [s.counters.accepted, 1], reward: { rep: 2 } },
  { title: 'Ship it', desc: 'Finish your first contract.',
    progress: (s) => [s.counters.shipped, 1], reward: { cash: 2000 } },
  { title: 'Grow the team', desc: 'Hire a new employee in the Hire tab.',
    progress: (s) => [s.counters.hired, 1], reward: { cash: 1000 } },
  { title: 'Caught in the act', desc: 'Walk near slacking employees to catch 3 of them.',
    progress: (s) => [s.counters.caught, 3], reward: { rep: 3 } },
  { title: 'Make some noise', desc: 'Unlock the Marketing department.',
    progress: (s) => [s.depts.MKT.unlocked ? 1 : 0, 1], reward: { cash: 2000 } },
  { title: 'Moving up', desc: 'Promote an employee. A gold arrow over someone means they are ready.',
    progress: (s) => [s.counters.promoted, 1], reward: { cash: 1500 } },
  { title: 'Word of mouth', desc: 'Reach 15 reputation.',
    progress: (s) => [Math.floor(s.rep), 15], reward: { cash: 3000 } },
  { title: 'House rules', desc: 'Switch on a company policy in the Office tab.',
    progress: (s) => [Object.values(s.policies).some(Boolean) ? 1 : 0, 1], reward: { cash: 1000 } },
  { title: 'People first', desc: 'Unlock the People (HR) department.',
    progress: (s) => [s.depts.HR.unlocked ? 1 : 0, 1], reward: { cash: 2500 } },
  { title: 'Keep the lights on', desc: 'Fix 2 breakdowns, yourself or with Facilities.',
    progress: (s) => [s.counters.fixed, 2], reward: { cash: 3000 } },
  { title: 'Follow the money', desc: 'Unlock the Finance department.',
    progress: (s) => [s.depts.FIN.unlocked ? 1 : 0, 1], reward: { cash: 4000 } },
  { title: 'Shake hands', desc: 'Meet an investor in your office.',
    progress: (s) => [s.counters.investors, 1], reward: { rep: 5 } },
  { title: 'Room to grow', desc: 'Expand into the East Wing.',
    progress: (s) => [s.expanded ? 1 : 0, 1], reward: { cash: 5000 } },
  { title: 'Mad science', desc: 'Open the R&D department in the East Wing.',
    progress: (s) => [s.depts.RND.unlocked ? 1 : 0, 1], reward: { cash: 4000 } },
  { title: 'Eureka', desc: 'Research 2 technologies in the Tech tab.',
    progress: (s) => [Object.keys(s.research.owned).length, 2], reward: { rep: 5 } },
  { title: 'Here to help', desc: 'Open the Support department.',
    progress: (s) => [s.depts.SUP.unlocked ? 1 : 0, 1], reward: { cash: 4000 } },
  { title: 'School is in', desc: 'Send 2 employees to the training room.',
    progress: (s) => [s.counters.trained, 2], reward: { cash: 3000 } },
  { title: 'Lunch is served', desc: 'Open the canteen (Office tab).',
    progress: (s) => [s.upgrades.canteen ? 1 : 0, 1], reward: { cash: 2500 } },
  { title: 'Case closed', desc: 'Solve a fraud case. Watch for red ledgers, or run an audit with Finance.',
    progress: (s) => [s.counters.fraudSolved || 0, 1], reward: { rep: 5 } },
  { title: 'Desk buddies', desc: 'Have 2 pairs of friends sitting side by side. Swap seats from a worker card.',
    progress: (s) => [friendPairs(s), 2], reward: { cash: 4000 } },
  { title: 'Big league', desc: 'Finish a tier 3 contract (needs 40 reputation).',
    progress: (s) => [s.counters.tier3, 1], reward: { cash: 10000 } },
  { title: 'Happy clients', desc: 'Have 5 retainer clients at once with satisfaction of 75 or more.',
    progress: (s) => [s.support.csat >= 75 ? s.accounts.length : 0, 5], reward: { cash: 12000 } },
  { title: 'Full house', desc: 'Have 32 people on staff.',
    progress: (s) => [staff(s), 32], reward: { cash: 15000 } },
  { title: 'Moving up', desc: 'Buy the second floor (Office tab) and rent a team pod (Hire tab).',
    progress: (s) => [(s.floor2 ? 1 : 0) + (Object.keys(s.pods || {}).length ? 1 : 0), 2], reward: { cash: 10000 } },
  { title: 'Top of the market', desc: 'Overtake Crane & Partners in reputation.',
    progress: (s) => [s.rival && s.rival.appeared && s.rep > s.rival.rep ? 1 : 0, 1], reward: { cash: 15000 } },
  { title: 'Enterprise', desc: 'Finish a tier 4 contract (Enterprise suite and 70 reputation).',
    progress: (s) => [s.counters.tier4, 1], reward: { cash: 25000 } },
  { title: 'Unicorn', desc: 'Have $500,000 in the bank.',
    progress: (s) => [Math.max(0, Math.floor(s.cash)), 500000], reward: {} },
];
