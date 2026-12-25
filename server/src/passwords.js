// scrypt with about 32 MB per guess (N=2^15, r=8, p=3, one of OWASP's recommended settings). The settings are stored
// with each hash, so they can be raised later without breaking old accounts.
import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
const SET = { ln: 15, r: 8, p: 3 };
const run = (pass, salt, { ln, r, p }) => new Promise((ok, no) => scrypt(pass.normalize('NFKC'), salt, 32, { N: 2 ** ln, r, p, maxmem: 256 * 2 ** ln * r }, (e, k) => (e ? no(e) : ok(k))));

// At most two at a time per process: a burst of sign-ins then waits its turn instead of eating all memory.
let busy = 0; const line = [];
async function turn(fn) { if (busy >= 2) await new Promise(r => line.push(r)); busy++; try { return await fn(); } finally { busy--; line.shift()?.(); } }
export const waiting = () => line.length;

export async function hashPassword(pass) { const salt = randomBytes(16), k = await turn(() => run(pass, salt, SET)); return `scrypt$${SET.ln}$${SET.r}$${SET.p}$${salt.toString('base64')}$${k.toString('base64')}`; }
const decoy = 'scrypt$15$8$3$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(32).toString('base64');
/** Takes as long for an unknown name as for a wrong password, so nobody can find out who has an account. */
export async function checkPassword(pass, stored) {
  const [, ln, r, p, salt, want] = (stored || decoy).split('$'), k = await turn(() => run(pass, Buffer.from(salt, 'base64'), { ln: +ln, r: +r, p: +p }));
  return timingSafeEqual(k, Buffer.from(want, 'base64')) && !!stored;
}

export const cleanName = s => String(s ?? '').normalize('NFKC').replace(/[\u200c\u200d\u200e\u200f]/g, ' ').replace(/\s+/g, ' ').trim();
/** Two spellings that look alike (Arabic and Persian letters, capitals, digits) count as one name. */
export const nameKey = s => cleanName(s).toLowerCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[۰-۹]/g, c => c.charCodeAt(0) - 1776).replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/ /g, '');
export const nameOk = s => { const n = cleanName(s); return n.length >= 3 && n.length <= 40 && /^[\p{L}\p{M}\p{N}._ @+-]+$/u.test(n) && nameKey(n).length >= 3; };
const COMMON = new Set('password password1 passw0rd 12345678 123456789 1234567890 0123456789 87654321 11111111 00000000 88888888 qwertyui qwerty123 qwertyuiop 1q2w3e4r 1qaz2wsx abc12345 abcd1234 iloveyou sunshine princess football welcome1 letmein1 admin123 administrator dragon123 ironazi1 iron-azi aziz1234 11223344 12341234 asdfghjk asdf1234 zxcvbnm1 superman trustno1'.split(' '));
export const passwordOk = (pass, name) => typeof pass === 'string' && [...pass].length >= 8 && pass.length <= 200 && !COMMON.has(pass.toLowerCase()) && nameKey(pass) !== nameKey(name);
