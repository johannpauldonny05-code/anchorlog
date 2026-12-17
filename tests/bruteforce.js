// Offline guessing test against the demo's stored hash scheme (demo data only).
const crypto = require('crypto');
const id = process.argv[2], target = process.argv[3], mode = process.argv[4] || 'legacy';
const legacyHash = (pw, id) => crypto.createHash('sha256').update('anchorlog|' + id + '|' + pw).digest('hex');
const common = ['123456','password','12345678','qwerty','123456789','12345','1234','111111','1234567','dragon','123123','baseball','abc123','football','monkey','letmein','shadow','master','666666','qwertyuiop','123321','mustang','1234567890','michael','654321','superman','1qaz2wsx','7777777','fuckyou','121212','000000','qazwsx','123qwe','killer','trustno1','jordan','jennifer','zxcvbnm','asdfgh','hunter','buster','soccer','harley','batman','andrew','tigger','sunshine','iloveyou','2000','charlie','robert','thomas','hockey','ranger','daniel','starwars','klaster','112233','george','asshole','computer','michelle','jessica','pepper','1111','zxcvbn','555555','11111111','131313','freedom','777777','pass','maggie','159753','aaaaaa','ginger','princess','joshua','cheese','amanda','summer','love','ashley','6969','nicole','chelsea','biteme','matthew','access','yankees','987654321','dallas','austin','thunder','taylor','matrix','mobilemail','mom','monitor','monitoring','montana','moon','moscow'];
const words = [...common, ...Array.from({length:300},(_,i)=>'Rope'+(i*37%1000)+'!x')];
words.splice(Math.floor(words.length/2), 0, target); // target placed mid-list
const hashFn = mode === 'legacy' ? legacyHash : null;
const stored = legacyHash(target, id); // what localStorage holds today
const t0 = process.hrtime.bigint(); let tries = 0, found = null;
for (const w of words) { tries++; if (legacyHash(w, id) === stored) { found = w; break; } }
const ms = Number(process.hrtime.bigint() - t0) / 1e6;
console.log(JSON.stringify({scheme:'sha256(anchorlog|id|pw), salt=public id, no iterations', id, guesses: tries, found, ms: Math.round(ms*10)/10, guessesPerSec: Math.round(tries/(ms/1000))}));
