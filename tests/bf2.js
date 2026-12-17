const crypto=require('crypto');
const target='Summer2026!', id='SUP-07', iter=310000, salt=crypto.randomBytes(16);
const stored=crypto.pbkdf2Sync(target,salt,iter,32,'sha256');  // v2 record for the demo password
const words=['123456','password','qwerty','letmein','summer','Summer2026','Summer2026!','Rope1!x'];
const t0=Date.now(); let tries=0,found=null;
for(const w of words){tries++; if(crypto.pbkdf2Sync(w,salt,iter,32,'sha256').equals(stored)){found=w;break;}}
const ms=Date.now()-t0;
const per=ms/tries;
console.log(JSON.stringify({scheme:'PBKDF2-SHA256 310k, random salt',guesses:tries,found,msTotal:ms,msPerGuess:Math.round(per),guessesPerSecOneCore:Math.round(1000/per*100)/100,
  est_1M_word_list_hours: Math.round((1e6*per/1000/3600)*10)/10 }));
