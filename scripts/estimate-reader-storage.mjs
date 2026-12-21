// Synthetic storage check, not a throughput benchmark or a billing forecast.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { defaultState } from "../src/services/backup.js";
import { makeEvent } from "../src/services/studyEvents.ts";
import { chinaDateKey } from "../src/studyStats.js";

const db = new DatabaseSync(":memory:");
db.exec(readFileSync("cloudflare/migrations/0001_reader.sql", "utf8"));
const account = db.prepare("INSERT INTO accounts(user_id,login,salt,verifier,created_at) VALUES(?,?,?,?,?)");
const state = db.prepare("INSERT INTO user_states(user_id,state_json,version) VALUES(?,?,?)");
const history = db.prepare("INSERT INTO history(user_id,day,part,events,object_key,totals,count) VALUES(?,?,0,?,?,?,150)");
const session = db.prepare("INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)");
const now = Date.now();
const token = () => crypto.randomUUID().replaceAll("-","") + crypto.randomUUID().replaceAll("-","");
const days = 30;
const active = 100;
const payloads = Array.from({length:days},(_,d) => {
  const at = now - d*86400000;
  const day = chinaDateKey(at);
  const events = Array.from({length:150},(_,i) => makeEvent({
    type:i<100?"word_viewed":"spelling_attempt",wordId:"word-"+(100*d+i%100),
    wordTerm:"atmosphere", bookId:"main",bookTitle:"雅思词汇真经",occurredAt:at-i*1000,
    correct:true, firstTry:true,
  }));
  return { day, data:JSON.stringify(events), totals:JSON.stringify({[day]:{views:100, attempts:50, correct:50}}) };
});
let archives=0;
let snapshots=0;
db.exec("BEGIN");
for(let i=0;i<1000;i++) {
  const owner="cf:"+crypto.randomUUID();
  account.run(owner,"user-"+i,token(),token(),now);
  session.run(token(),owner,now+86400000);
  if(i>=active) continue;
  const user=defaultState();
  user._sync={writers:{[crypto.randomUUID()]:5000},favorites:{},settings:{}};
  for(let d=days-1;d>=0;d--) {
    const {day,data,totals}=payloads[d];
    const archived=d>7;
    if(archived) archives+=Buffer.byteLength(data);
    history.run(owner,day,archived?null:data,archived?"users/"+encodeURIComponent(owner)+"/history/"+(i*days+d)+".json":null,totals);
    for(let j=0;j<100;j++) user.viewed["word-"+(100*d+j)] = now-d*86400000;
    for(let j=0;j<50;j++) user.spellingRecords["word-"+j] = {total:days-d,correct:days-d,wrong:0,lastAttemptAt:now-d*86400000};
    snapshots+=Buffer.byteLength(JSON.stringify(user));
  }
  state.run(owner,JSON.stringify(user),days*100);
}
db.exec("COMMIT");
const d1=db.prepare("SELECT page_count*page_size AS bytes FROM pragma_page_count,pragma_page_size").get().bytes;
const mb=bytes=>Number((bytes/1e6).toFixed(2));
console.log({ registered:1000, active, days, events:active*days*150, sqliteMB:mb(d1), archiveJSON_MB:mb(archives), snapshotJSON_MB:mb(snapshots) });
db.close();
