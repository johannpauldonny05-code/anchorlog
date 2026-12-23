// Checks the six-digit codes against the published RFC 6238 test values, and the locking of the stored key.
// Run: node tests/test-authenticator.js <repoDir>
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = process.argv[2] || '.';
const ctx = vm.createContext({ crypto: globalThis.crypto, TextEncoder, TextDecoder });
const A = vm.runInContext(['vendor/qrcode.js', 'authenticator.js'].map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n') + '\nAuthenticator;', ctx);
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (!cond && extra !== '' ? '  [' + extra + ']' : '')); };
(async () => {
  const rfc = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // "12345678901234567890", the RFC's key
  for (const [t, code] of [[59, '287082'], [1111111109, '081804'], [1111111111, '050471'], [1234567890, '005924'], [2000000000, '279037'], [20000000000, '353130']])
    ok('RFC 6238 code at ' + t, await A.codeAt(rfc, Math.floor(t / 30)) === code, await A.codeAt(rfc, Math.floor(t / 30)));
  const now = 1234567890 * 1000, step = Math.floor(now / 30000);
  ok('current code accepted', await A.check(rfc, '005924', 0, now) === step);
  ok('one step early or late accepted', await A.check(rfc, '005924', 0, now + 30000) === step && await A.check(rfc, '005924', 0, now - 30000) === step);
  ok('two steps away refused', await A.check(rfc, '005924', 0, now + 60000) === 0 && await A.check(rfc, '005924', 0, now - 60000) === 0);
  ok('a used code is refused', await A.check(rfc, '005924', step, now) === 0);
  ok('wrong code refused', await A.check(rfc, '005925', 0, now) === 0);
  const k = A.newKeys(), sealed = await A.seal(k, 'LongEnough1!');
  ok('new key is 160 bits, backup is 10 digits', /^[A-Z2-7]{32}$/.test(k.secret) && /^\d{10}$/.test(k.backup));
  ok('stored form shows neither key nor backup code', !JSON.stringify(sealed).includes(k.secret) && !JSON.stringify(sealed).includes(k.backup));
  const back = await A.open(sealed, 'LongEnough1!'); ok('right password opens it', back.secret === k.secret && back.backup === k.backup);
  ok('wrong password does not', await A.open(sealed, 'LongEnough2!').then(() => false, () => true));
  ok('link names the app and the supervisor', A.link('ABC', 'SUP-07') === 'otpauth://totp/AnchorLog:SUP-07?secret=ABC&issuer=AnchorLog');
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
