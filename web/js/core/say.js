// What the coach says. Direct and warm, never shaming, and serious when someone eats too little.
import { allow } from './engine.js';
const pick = (a, seed) => a[Math.abs(seed) % a.length];
const n = v => Math.round(v).toLocaleString('en-US');
export const slotOf = (h = new Date().getHours()) => (h >= 4 && h < 11 ? 'b' : h >= 11 && h < 16 ? 'l' : h >= 16 && h < 18 ? 's' : 'd');
export const SLOTS = [{ id: 'b', name: 'Breakfast' }, { id: 'l', name: 'Lunch' }, { id: 's', name: 'Snack' }, { id: 'd', name: 'Dinner' }];

/** `to` is the goal in words, like "72 kg by 1 April", when someone is on the way to one. */
export function today({ name, t, plan, hour, past, seed = 0, to }) {
  const who = name ? `, ${name}` : '';
  if (past) return t.logged ? { text: `You logged ${n(t.eat)} kcal that day. If something is missing, add it here.`, mood: 'think' } : { text: 'Nothing logged that day. Do you remember what you ate?', mood: 'think' };
  if (!t.logged) {
    const hi = hour < 5 ? 'Up late' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    return { mood: 'hello', text: pick([`${hi}${who}. The bar is empty. What have you eaten so far?`, `${hi}${who}. Log ${hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : 'today'} and I’ll do the maths.`, `${hi}${who}. Tell me what you ate and we’ll load the bar.`, ...(to ? [`${hi}${who}. At most ${n(plan.goal)} kcal today keeps ${to} on track.`] : [])], seed) };
  }
  const left = allow(plan, t.burn) - t.eat, over = t.eat - (t.limit + t.burn);
  if (plan.mode === 'teen') return { mood: 'idle', text: pick([`You’re still growing${who}. Eat well and train to get strong, not small.`, `Good food and an hour of moving. That’s the whole plan${who}.`], seed) };
  if (over > 600) return { mood: 'think', text: pick([`Heavy day${who}. One day decides nothing. The week does.`, `That’s ${n(over)} kcal over. It happens${who}. Back to normal at the next meal.`], seed) };
  if (over > 0) return { mood: 'think', text: `${n(over)} kcal over your limit. A small miss${who}, nothing to fix tonight.` };
  if (left < 0) return { mood: 'idle', text: `Past your goal, still under your limit. Keep the rest of the day light${who}.` };
  if (hour >= 21 && t.eat < plan.floor * .75) return { mood: 'think', text: `Only ${n(t.eat)} kcal today? If you forgot something, log it. If not, please eat${who}. Nobody gets strong on empty.` };
  if (plan.mode === 'under' || plan.mode === 'care') return { mood: 'idle', text: `Your body still needs about ${n(left)} kcal today${who}. Eat properly.` };
  if (t.minutes >= plan.minutes && plan.minutes) return { mood: 'flex', text: pick([`Training done${who}. ${n(left)} kcal left to your goal.`, `${n(t.minutes)} minutes in the bank. Drink some water and recover.`], seed) };
  return { mood: 'cross', text: pick([`Good pace${who}. ${n(left)} kcal left to today’s goal.`, `${n(left)} kcal to go. Put some protein in the next meal.`, `${n(left)} kcal left today${who}. Now let’s get you moving.`], seed) };
}
export function closing({ name, t, plan, to }) {
  const who = name ? `, ${name}` : '';
  if (t.eat < plan.floor * .75) return { mood: 'think', text: `You ate very little today${who}. Your body needs fuel, so eat full meals tomorrow. If most days look like this, talk to a doctor.` };
  if (plan.mode === 'teen') return { mood: 'cheer', text: `Good day${who}. Eat well and sleep well. That’s how you grow strong.` };
  if (plan.mode === 'lose' && t.eat < plan.floor) return { mood: 'think', text: `That’s on the low side${who}. You never have to go under ${n(plan.floor)} kcal${to ? ` to reach ${to}` : ' to lose weight'}. Eat a bit more tomorrow.` };
  if (to && t.eat <= allow(plan, t.burn)) return { mood: 'cheer', text: `Solid day${who}. Days like this get you to ${to}.` };
  if (t.net >= 0) return { mood: 'flex', text: `Solid day${who}. You finished under your limit.` };
  return { mood: 'cross', text: `Over your limit today, and you still logged it. That habit is what counts${who}. Fresh start tomorrow.` };
}
export const LOGGED = ['Loaded on the bar.', 'Logged.', 'Got it.', 'Added to today.'];
export const MOVED = ['Strong work.', 'That counts.', 'Nice session.'];
