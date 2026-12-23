import { failure, json } from "./auth.js";
import { chinaDateKey } from "../src/studyStats.js";

export async function studioRequest(env,user,input) {
  if(!input || input.owner!==user.userId) return failure("请重新确认账号",403);
  const {action,id,kind,version,title,body,live}=input;
  const sql=(query,...args)=>env.DB.prepare(query).bind(...args);
  const one=(...args)=>sql(...args).first();
  const rows=async(...args)=>(await sql(...args).all()).results;
  const uid=user.userId, now=Date.now();
  const admin=!!await one("SELECT 1 FROM studio_operators WHERE user_id=?",uid);
  if(action==="versions" || action==="retrieve") {
    const root="users/"+encodeURIComponent(uid)+"/", prefix=root+"snapshots/";
    if(action==="versions") {
      let cursor;
      const versions=[];
      do {
        const page=await env.BOOKS.list({prefix,cursor,limit:1000});
        versions.push(...page.objects.map(item=>item.key.slice(prefix.length,-5)));
        cursor=page.truncated ? page.cursor : undefined;
      } while(cursor);
      return json({versions:versions.sort().reverse().slice(0,30)});
    }
    if(typeof id!=="string" || !/^\d{4}-\d{2}-\d{2}-\d+$/.test(id)) return failure("版本编号无效");
    const file=await env.BOOKS.get(prefix+id+".json");
    if(!file) return failure("找不到此版本",404);
    const saved=await file.json();
    if(saved.owner!==uid) return failure("账号不一致",403);
    const data=saved.state;
    delete data._sync;
    data.customBooks=[];
    for(const entry of saved.books) {
      if(!entry.object_key.startsWith(root+"books/")) return failure("词书归属错误",403);
      const object=await env.BOOKS.get(entry.object_key);
      if(!object) return failure("词书备份不完整",409);
      const book=await object.json();
      if(book.id!==entry.id) return failure("词书版本不符",409);
      data.customBooks.push(book);
    }
    return json({data});
  }
  if(action==="voices") {
    const items=await rows(`SELECT id,title,live,version FROM studio_publications p
      WHERE kind='voice' AND version=(SELECT max(version) FROM studio_publications WHERE id=p.id)
      AND (live=1 OR ?=1)`,Number(admin));
    return json({items});
  }
  if(action==="index") {
    const items=await rows(`SELECT id,title,kind,live,updated,version FROM studio_publications p
      WHERE kind<>'voice' AND version=(SELECT max(version) FROM studio_publications WHERE id=p.id)
      AND (live=1 OR ?=1) ORDER BY updated DESC LIMIT 100`,Number(admin));
    return json({admin,items});
  }
  if(action==="read") {
    const item=await one(`SELECT * FROM studio_publications p WHERE id=? AND version=? AND
      (?=1 OR (live=1 AND version=(SELECT max(version) FROM studio_publications WHERE id=p.id)))`,id,version,Number(admin));
    return item ? json(item) : failure("版本已变化，请刷新",404);
  }
  if(action==="feedback") {
    if(typeof body!=="string" || !body.trim() || body.length>1000) return failure("请填写 1–1000 字反馈");
    const result=await sql(`INSERT INTO studio_feedback(id,author,body,created)
      SELECT ?,?,?,? WHERE (SELECT count(*) FROM studio_feedback WHERE author=? AND created>?)<10`,
      crypto.randomUUID(),uid,body,now,uid,now-86400000).run();
    return result.meta.changes ? json({saved:true}) : failure("每天最多提交 10 条",429);
  }
  if(!admin) return failure("需要运营权限",403);
  if(action==="publish") {
    if(!/^[a-z0-9-]{1,64}$/.test(id)||typeof id!=="string"||!Number.isSafeInteger(version)||version<0 ||
      !["notice","book","log","voice"].includes(kind)||typeof title!=="string"||!title.trim()||title.length>80||
      typeof body!=="string"||!body.trim()||new TextEncoder().encode(body).length>480000||typeof live!=="boolean") return failure("发布内容无效");
    if(kind==="voice" && (!/^voice-[a-f0-9]{40}$/.test(id) || !/^(us|uk):.+$/u.test(title) ||
      (live && (body.length>256000 || !/^[a-zA-Z0-9+/]+=*$/.test(body))))) return failure("录音格式无效");
    const result=await sql(`INSERT OR IGNORE INTO studio_publications(id,version,title,body,kind,live,updated)
      SELECT ?,?,?,?,?,?,? WHERE (SELECT coalesce(max(version),0) FROM studio_publications WHERE id=?)=?
      AND NOT EXISTS(SELECT 1 FROM studio_publications WHERE id=? AND kind<>?)`,
      id,version+1,title,body,kind,Number(live),now,id,version,id,kind).run();
    return result.meta.changes ? json({saved:true}) : failure("版本冲突，请刷新后重试",409);
  }
  if(action==="resolve") {
    await sql("UPDATE studio_feedback SET resolved=? WHERE id=?",Number(input.resolved===true),id).run();
    return json({saved:true});
  }
  if(action==="usage") {
    const {metric,used,quota}=input;
    if(!["数据库 MB","对象存储 MB","流量 GB","请求次数","资源点"].includes(metric)||!Number.isFinite(used)||used<0||!Number.isFinite(quota)||quota<=0) return failure("用量无效");
    await sql("INSERT OR REPLACE INTO studio_usage VALUES (?,?,?,?)",metric,used,quota,now).run();
    return json({saved:true});
  }
  if(action==="stats") {
    const total=await sql(`SELECT (SELECT count(*) FROM accounts) AS users,
      (SELECT count(DISTINCT user_id) FROM history WHERE day=?) AS active,
      (SELECT count(*) FROM user_states WHERE backup_version>0) AS backups,
      (SELECT count(*) FROM reader_art WHERE scope='public') AS images`,chinaDateKey()).all();
    const accounts=await rows(`SELECT substr(a.user_id,-8) AS code,s.updated_at AS updated,s.version,
      s.backup_day AS backup FROM accounts a LEFT JOIN user_states s USING(user_id)
      ORDER BY s.updated_at DESC LIMIT 100`);
    const feedback=await rows("SELECT id,body,created,resolved FROM studio_feedback ORDER BY resolved,created DESC LIMIT 100");
    const usage=await rows("SELECT * FROM studio_usage");
    return json({...total.results[0],size:total.meta.size_after,accounts,feedback,usage});
  }
  return failure("未知操作");
}