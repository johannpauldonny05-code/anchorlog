// Six-digit codes from an authenticator app (TOTP, RFC 6238: SHA-1, 6 digits, a new code every 30 seconds).
// Works offline: the app on the other phone and this phone hold the same key and read their own clocks.
// Nothing here touches the screen; app.js draws the steps. The QR drawing comes from vendor/qrcode.js.
const Authenticator = (() => {
  const STEP = 30, DIGITS = 6, BACKUP_DIGITS = 10, ITER = 310000;
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const hex = (b) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
  const unhex = (h) => Uint8Array.from(h.match(/../g).map((x) => parseInt(x, 16)));
  const random = (n) => crypto.getRandomValues(new Uint8Array(n));

  function toBase32(bytes) {
    let bits = 0, held = 0, out = '';
    bytes.forEach((b) => { held = (held << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; out += B32[(held >> bits) & 31]; held &= (1 << bits) - 1; } });
    return bits ? out + B32[(held << (5 - bits)) & 31] : out;
  }
  function fromBase32(text) {
    let bits = 0, held = 0; const out = [];
    for (const c of text) { held = (held << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { bits -= 8; out.push((held >> bits) & 255); held &= (1 << bits) - 1; } }
    return Uint8Array.from(out);
  }
  async function codeAt(secret, step) {
    const msg = new DataView(new ArrayBuffer(8)); msg.setUint32(0, Math.floor(step / 2 ** 32)); msg.setUint32(4, step >>> 0);
    const key = await crypto.subtle.importKey('raw', fromBase32(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
    const mac = new DataView(await crypto.subtle.sign('HMAC', key, msg.buffer)), at = mac.getUint8(19) & 15;
    return String((mac.getUint32(at) & 0x7fffffff) % 10 ** DIGITS).padStart(DIGITS, '0');
  }
  // Returns the 30-second step the code belongs to, or 0 if it is wrong. One step either side is accepted, for
  // clocks that differ a little. A code from the last step used, or an earlier one, is refused.
  async function check(secret, code, lastStep = 0, now = Date.now()) {
    const step = Math.floor(now / 1000 / STEP);
    for (const s of [step, step - 1, step + 1]) if (s > lastStep && (await codeAt(secret, s)) === code) return s;
    return 0;
  }
  // The key and the backup code are stored locked with the supervisor's password, never in plain text.
  async function lockKey(pw, salt, iter) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function seal(keys, pw) {
    const salt = random(16), iv = random(12);
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lockKey(pw, salt, ITER), new TextEncoder().encode(JSON.stringify(keys)));
    return { v: 1, iter: ITER, salt: hex(salt), iv: hex(iv), data: hex(data) };
  }
  async function open(rec, pw) {
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unhex(rec.iv) }, await lockKey(pw, unhex(rec.salt), rec.iter), unhex(rec.data));
    return JSON.parse(new TextDecoder().decode(data));
  }
  const newKeys = () => ({
    secret: toBase32(random(20)),
    backup: Array.from(crypto.getRandomValues(new Uint32Array(BACKUP_DIGITS)), (n) => n % 10).join('')
  });
  const link = (secret, id) => 'otpauth://totp/AnchorLog:' + encodeURIComponent(id) + '?secret=' + secret + '&issuer=AnchorLog';
  // Always black on white with a white edge, also in dark mode, because many cameras cannot read it reversed.
  function qrSvg(text) {
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += 'M' + x + ' ' + y + 'h1v1h-1z';
    return '<svg viewBox="-4 -4 ' + (n + 8) + ' ' + (n + 8) + '" shape-rendering="crispEdges" role="img" aria-label="QR code for the authenticator app"><path fill="#fff" d="M-4-4h' + (n + 8) + 'v' + (n + 8) + 'h-' + (n + 8) + 'z"/><path fill="#000" d="' + d + '"/></svg>';
  }
  return { DIGITS, BACKUP_DIGITS, newKeys, codeAt, check, seal, open, link, qrSvg };
})();
