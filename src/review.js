// Client review score for a shipped job. Pure: no state, no randomness.
const OPPOSITE = { rush: 'polish', polish: 'rush' };
const PAY = [0, 0.7, 0.7, 0.7, 0.9, 0.9, 1, 1, 1.15, 1.3, 1.4];
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);

export function reviewScore({ avgSkill, focus, pref, daysEarly, hot, bugs, streak }) {
  const factors = [];
  const add = (label, value) => { if (value) factors.push({ label, value: Math.round(value * 10) / 10 }); };
  const skill = Math.max(0, Math.min(5, num(avgSkill, 2)));
  add('Team skill', (4 * skill) / 5);
  if (focus === pref) add('Focus matched the client', 1.5);
  else if (OPPOSITE[focus] === pref) add('Focus clashed with the client', -0.5);
  add('Early delivery', Math.min(1, 0.5 * Math.max(0, Math.floor(num(daysEarly)))));
  if (hot) add('Hot this week', 1);
  add('Bugs', -0.6 * Math.max(0, num(bugs)));
  if (num(streak) >= 2) add('On a streak', 0.5);
  const raw = 3 + factors.reduce((a, f) => a + f.value, 0);
  const score = Math.max(1, Math.min(10, Math.round(raw)));
  return { score, factors, payMult: PAY[score] };
}
